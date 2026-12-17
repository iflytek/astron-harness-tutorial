# From AstronClaw to Loomy: deliver a market brief locally

This exercise links three steps. AstronClaw gathers public sources, Loomy previews and renders Markdown in a designated workspace, and the terminal verifies changes. Use Python 3.10+, Git, and signed-in AstronClaw and Loomy clients. Start with the repository's sample report in a dedicated directory.

## Gather sources in the cloud

Give [AstronClaw](https://www.xfyun.cn/doc/spark/Agent-AstronClaw使用指南.html) a task like this:

> Find two or three recent public industry indicators. For each finding, state the observation, reference period, and scope, and cite the original HTTPS URL. Return JSON with title and findings at the top level. Each finding has only claim and source_url. Flag missing figures and keep the relevant source links.

Verify each claim and link, then save the JSON as `report.json` in the Loomy-authorized practice directory. You can also start the follow-up through a configured [Wow messaging channel](https://loomy.xunfei.cn/docs/user-guide/wow), then check and save the JSON on the desktop. Save it directly if the channel cannot carry the attachment. Keep the computer online and Loomy running for remote tasks. The message or file is the handoff, and the result is available in the desktop task.

## Preview and deliver on the desktop

Copy the [example directory](https://github.com/iflytek/astron-harness-tutorial/tree/main/examples/cloud-desktop) to a dedicated workspace. It includes sample JSON and a runnable renderer. In Loomy, select that directory and ask it to inspect the two known files, preview the report, and show the destination and input SHA-256. Review the content, then authorize the write using the displayed SHA-256 and run the output check. The same steps work in a terminal:

```sh
python report.py inspect
python report.py preview
python report.py write --expect-sha256 "PASTE_SHA256_FROM_PREVIEW"
python report.py check
```

For MCP, register a local stdio server using the [Toolbox guide](./toolbox). Run `python -m pip install -r requirements.txt`, then set `command` to that interpreter's absolute path. In `args`, specify the absolute path to `mcp_server.py` followed by the absolute path to the practice workspace. The preview tool provides the text and input digest. The write tool requires the digest, and the check tool verifies the result. Open `market-report.md` to inspect its entries and links, or paste the reviewed text into Word and save it there.

## Review edits in the terminal

In the dedicated practice directory, run `git init`, `git add report.json`, and `git commit -m "Record source report"` to create a baseline. Share the current JSON with AstronClaw and ask it to propose a unified diff limited to `report.json`. Save the result as `improve.patch`, inspect it, and run:

```sh
git apply --check --include=report.json improve.patch
git apply --include=report.json improve.patch
git diff -- report.json
python report.py preview
```

Archive the old brief under an unused name, then generate and check the revised brief using the new preview digest. If the patch check fails, send the Git error and an authorized excerpt of the current JSON back to AstronClaw. Review the revised patch before retrying. The renderer reports invalid JSON, a changed input digest, or an existing output file. Share only the status, error, and fields needed to correct the problem.

In Bash or Zsh, use `alias market-preview='python report.py preview'` from the workspace. In PowerShell, use `function market-preview { python report.py preview }`. Both commands invoke the local exercise script.

## Ask the companion for concise updates

In a [custom Loomy companion](./companions), try this instruction: “Lead with the result, then give the file name and next action. On failure, show the necessary error and a proposed fix. Before writing, show the destination and SHA-256, then wait for approval.” Compare the default and concise profiles on the same preview. Record elapsed time and token usage if the runtime exposes it, and check both for source links and write confirmation.
