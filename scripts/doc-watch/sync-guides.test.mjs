import assert from 'node:assert/strict';
import test from 'node:test';
import {section} from './sync-guides.mjs';
import {createDraftClient, probeMoark} from './draft.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {hash, stripTags, extractMain} from './lib.mjs';

test('refreshing one source preserves hand-written text and other source updates', () => {
  const original = '# FAQ\n\nManual advice.\n';
  const both = section(section(original,'terms','Old terms'),'privacy','Privacy changes');
  const next = section(both,'terms','New terms');
  assert.ok(next.includes('Manual advice.'));
  assert.ok(next.includes('Privacy changes'));
  assert.ok(next.includes('New terms'));
  assert.ok(!next.includes('Old terms'));
  assert.equal(section(next,'terms','New terms'),next);
  assert.throws(()=>section('<!-- doc-watch:terms -->','terms','update'), /Incomplete/);
});

const draft = {zh: ['导出报告'], en: ['Export the report.'], captions: ['Export button']};
const article = 'Select Export to download the report.';
const change = {newHeadings: ['Export']};
const images = [{alt: 'Export button'}];
const moarkResponse = (value = draft, finishReason = 'stop') => Response.json({
  choices: [{finish_reason: finishReason, message: {content: JSON.stringify(value)}}],
});

test('separates Spark prose and captions for a small illustrated article', async t => {
  const photoLabels = ['Overview', 'Conversation list', 'Usage record', 'Credits'];
  const selections = photoLabels.map(alt => ({alt}));
  const captions = photoLabels.map(label => 'View ' + label);
  const response = (output_text, status = 'completed') => Response.json({status, output_text});
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://maas-api.cn-huabei-1.xf-yun.com/v1/responses');
    assert.equal(options.headers.Authorization, 'Bearer spark');
    assert.equal(options.redirect, 'error');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'spark-x2.6-4b');
    assert.deepEqual(payload.reasoning, {effort: 'none'});
    if (payload.instructions.startsWith('Summarize')) {
      assert.equal(payload.max_output_tokens, 2048);
      assert.equal(payload.text, undefined);
      assert.deepEqual(JSON.parse(payload.input), {article, change});
      return response(draft.zh[0]);
    }
    if (payload.instructions.startsWith('Translate')) {
      assert.equal(payload.input, draft.zh[0]);
      return response(draft.en[0]);
    }
    assert.match(payload.instructions, /one brief English image caption/);
    assert.deepEqual(payload.text, {format: {type: 'json_object'}});
    assert.equal(payload.max_output_tokens, 1024);
    assert.deepEqual(JSON.parse(payload.input), photoLabels);
    return response(JSON.stringify({captions}));
  });
  const request = createDraftClient({SPARK_API_KEY: 'spark', OPENAI_API_KEY: 'primary', MOARK_API_KEY: 'backup'});
  assert.deepEqual(await request(article, change, selections), {...draft, captions});
  assert.equal(fetch.mock.callCount(), 3);
  fetch.mock.mockImplementationOnce(async () => response(JSON.stringify({captions: []})), 5);
  await assert.rejects(request(article, change, selections), /Spark draft returned incomplete captions/);
  fetch.mock.mockImplementationOnce(async () => response('', 'incomplete'), 6);
  await assert.rejects(request(article, change, selections), /Spark returned an incomplete bilingual draft/);
  assert.deepEqual(await request(article, change, []), {...draft, captions: []});
  fetch.mock.mockImplementationOnce(async (_url, options) => {
    assert.match(JSON.parse(options.body).instructions, /reading guide.*section topics/);
    return response(draft.zh[0]);
  }, 9);
  const agreement = {...change, url: 'https://agent.xfyun.cn/studio-guide/agreements/privacy-client'};
  assert.deepEqual(await request(article, agreement, []), {...draft, captions: []});
  assert.equal(fetch.mock.callCount(), 11);
});

test('keeps OpenAI primary and does not call Moark on a successful draft', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.headers.Authorization, 'Bearer primary');
    assert.deepEqual(JSON.parse(JSON.parse(options.body).input), {article, change, images: ['Export button']});
    return Response.json({status: 'completed', output: [{content: [{type: 'output_text', text: JSON.stringify(draft)}]}]});
  });
  const request = createDraftClient({OPENAI_API_KEY: 'primary', MOARK_API_KEY: 'backup'});
  assert.deepEqual(await request(article, change, images), draft);
  assert.equal(fetch.mock.callCount(), 1);
});

for (const status of [401, 402, 403, 429]) {
  test(`falls back to Moark after OpenAI HTTP ${status} for the remainder of the run`, async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (url === 'https://api.openai.com/v1/responses') return new Response(null, {status});
      assert.equal(url, 'https://api.moark.com/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer backup');
      assert.equal(options.redirect, 'error');
      const payload = JSON.parse(options.body);
      assert.equal(payload.model, 'GLM-5.2');
      assert.deepEqual(JSON.parse(payload.messages[1].content), {article, change, images: ['Export button']});
      return moarkResponse();
    });
    const request = createDraftClient({OPENAI_API_KEY: 'primary', MOARK_API_KEY: 'backup'});
    assert.deepEqual(await request(article, change, images), draft);
    assert.deepEqual(await request(article, change, images), draft);
    assert.equal(fetch.mock.callCount(), 3);
  });
}

test('the probe uses the selected Moark model even when OpenAI is configured', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.moark.com/v1/chat/completions');
    assert.equal(JSON.parse(options.body).model, 'alternate');
    return moarkResponse();
  });
  await probeMoark(article, {OPENAI_API_KEY: 'primary', MOARK_API_KEY: 'backup', MOARK_MODEL: 'alternate'});
  assert.equal(fetch.mock.callCount(), 1);
});

test('retries a truncated Moark draft once with the complete input and validates the replacement', async t => {
  const payloads = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    payloads.push(JSON.parse(options.body));
    return payloads.length === 1 ? moarkResponse({zh: ['partial']}, 'length') : moarkResponse();
  });
  const request = createDraftClient({MOARK_API_KEY: 'backup'});
  assert.deepEqual(await request(article, change, images), draft);
  assert.deepEqual(payloads.map(p => p.max_tokens), [8192, 16384]);
  assert.deepEqual(payloads[1], {...payloads[0], max_tokens: 16384});
});

test('rejects invalid captions on retry and never retries other finish reasons', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => moarkResponse(draft, 'length'));
  const request = createDraftClient({MOARK_API_KEY: 'backup'});
  fetch.mock.mockImplementationOnce(async () => moarkResponse({...draft, captions: []}), 1);
  await assert.rejects(request(article, change, images), /incomplete captions/);
  assert.equal(fetch.mock.callCount(), 2);
  fetch.mock.mockImplementation(async () => moarkResponse(draft, 'content_filter'));
  await assert.rejects(request(article, change, images), /incomplete bilingual draft/);
  assert.equal(fetch.mock.callCount(), 3);
});

test('reports missing credentials, truncated Moark output and mismatched captions', async t => {
  const missing = createDraftClient({});
  await assert.rejects(missing(article, change, images), /MOARK_API_KEY is required/);
  t.mock.method(globalThis, 'fetch', async () => moarkResponse(draft, 'length'));
  const request = createDraftClient({MOARK_API_KEY: 'backup'});
  await assert.rejects(request(article, change, images), /incomplete bilingual draft \(length\)/);
  assert.equal(globalThis.fetch.mock.callCount(), 2);
  globalThis.fetch.mock.mockImplementation(async () => moarkResponse({...draft, captions: []}));
  await assert.rejects(request(article, change, images), /incomplete captions/);
  globalThis.fetch.mock.mockImplementation(async () => moarkResponse({...draft, zh: []}));
  await assert.rejects(request(article, change, images), /missing zh paragraphs/);
});

test('changed agreement updates both FAQs from the captured article and rejects source drift', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'doc-watch-sync-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(cwd,file)),{recursive:true});
    fs.writeFileSync(path.join(cwd,file),value);
  };
  const git = (...args)=>execFileSync('git',args,{cwd,stdio:'pipe'});
  git('init');
  const url='https://loomy.xunfei.cn/docs/Safe/Loomy-user';
  const html='<main><h1>授权接入</h1><p>通过官网使用服务。</p></main>';
  const digest=hash(stripTags(extractMain(html)));
  write('docs/public/astudio/assets.json','{"images":[]}');
  git('add','docs');
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture');
  const files=['docs/guide/loomy/faq.md','docs/en/guide/loomy/faq.md'];
  files.forEach(file=>write(file,'# FAQ\n\nManual advice.\n'));
  const snapshot=textHash=>JSON.stringify({pages:{[url]:{textHash,images:[]}}});
  write('scripts/doc-watch/baseline/loomy.json',snapshot(digest));
  write('changes.json',JSON.stringify([{source:'loomy',changes:{newPages:[],removedPages:[],changedPages:[{url}]}}]));
  const output={zh:['官网接入'],en:['Use the official website.'],captions:[]};
  const response={status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]};
  write('fixture.mjs','globalThis.fetch=async url=>url.includes("api.openai.com")?Response.json('+JSON.stringify(response)+'):new Response('+JSON.stringify(html)+');');
  const script=fileURLToPath(new URL('./sync-guides.mjs',import.meta.url));
  const run=()=>execFileSync(process.execPath,['--import','./fixture.mjs',script,'changes.json'],{cwd,env:{...process.env,SPARK_API_KEY:'',OPENAI_API_KEY:'fixture'},stdio:'pipe'});
  run();
  const read=file=>fs.readFileSync(path.join(cwd,file),'utf8');
  assert.match(read(files[0]),/官网接入/);
  assert.match(read(files[1]),/Use the official website/);
  const previous=files.map(read);
  run();
  assert.deepEqual(files.map(read),previous);
  write('scripts/doc-watch/baseline/loomy.json',snapshot('stale'));
  assert.throws(run,/Source changed during drafting/);
  assert.deepEqual(files.map(read),previous);
});


test('drafts a screenshot-heavy Spark article in ordered, validated caption batches', async t => {
  const pictureLabels = Array.from({length: 18}, (_, i) => ({alt: 'Screen ' + (i + 1)}));
  const fetched = t.mock.method(globalThis, 'fetch', async (_url, {body}) => {
    const options = JSON.parse(body);
    const input = options.input;
    if (options.instructions.startsWith('Summarize')) {
      assert.equal(JSON.parse(input).images, undefined);
      return Response.json({status: 'completed', output_text: '导出报告'});
    }
    if (options.instructions.startsWith('Translate')) {
      return Response.json({status: 'completed', output_text: 'Export the report.'});
    }
    const labels = JSON.parse(input);
    assert.equal(labels.length, 6);
    return Response.json({
      status: 'completed',
      output_text: JSON.stringify({captions: labels.map(label => 'Caption for ' + label)}),
    });
  });
  const request = createDraftClient({SPARK_API_KEY: 'spark'});
  assert.deepEqual(await request(article, change, pictureLabels), {
    zh: ['导出报告'],
    en: ['Export the report.'],
    captions: pictureLabels.map(picture => 'Caption for ' + picture.alt),
  });
  assert.equal(fetched.mock.callCount(), 5);
  fetched.mock.mockImplementationOnce(async () => Response.json({
    status: 'completed', output_text: JSON.stringify({captions: ['Only one caption']}),
  }), 7);
  await assert.rejects(request(article, change, pictureLabels), /Spark draft returned incomplete captions/);
});
