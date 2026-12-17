"""Render a source-attributed market report in a dedicated local workspace."""

import argparse
import hashlib
import html
import json
from pathlib import Path
from urllib.parse import urlsplit


def workspace_file(workspace, name):
    path = workspace / name
    if path.is_symlink() or path.resolve().parent != workspace:
        raise ValueError(f'{name} must be a regular file in the workspace')
    return path


def read_report(workspace):
    source = workspace_file(workspace, 'report.json')
    if not source.is_file() or source.stat().st_size > 64 * 1024:
        raise ValueError('Provide a report.json file of at most 64 KiB')
    data = source.read_bytes()
    report = json.loads(data)
    if not isinstance(report, dict) or set(report) != {'title', 'findings'}:
        raise ValueError('Expected title and findings')
    findings = report['findings']
    if not isinstance(findings, list) or not 1 <= len(findings) <= 20:
        raise ValueError('Provide between 1 and 20 findings')

    def clean(value):
        if not isinstance(value, str) or not value.strip() or len(value) > 2000:
            raise ValueError('Expected nonempty text of at most 2,000 characters')
        return html.escape(' '.join(value.split()))

    parts = ['# ' + clean(report['title']), '']
    for finding in findings:
        if not isinstance(finding, dict) or set(finding) != {'claim', 'source_url'}:
            raise ValueError('Each finding needs claim and source_url')
        link = clean(finding['source_url'])
        url = urlsplit(finding['source_url'])
        if url.scheme != 'https' or not url.hostname or url.username or url.password or any(c.isspace() for c in finding['source_url']):
            raise ValueError('Use an HTTPS source URL without credentials or spaces')
        parts.append(f'- {clean(finding["claim"])} — <a href="{link}">Source</a>')
    return '\n'.join(parts) + '\n', hashlib.sha256(data).hexdigest()


def execute(workspace, action, expected_sha256=None):
    workspace = workspace.resolve(strict=True)
    output = workspace_file(workspace, 'market-report.md')
    if action == 'inspect':
        return json.dumps({'report.json': workspace_file(workspace, 'report.json').is_file(),
                           'market-report.md': output.is_file()})
    report, digest = read_report(workspace)
    if action == 'preview':
        return f'Target: {output}\nInput SHA-256: {digest}\n\n{report}'
    if action == 'write':
        if expected_sha256 != digest:
            raise ValueError('Input does not match the approved preview SHA-256')
        with output.open('x', encoding='utf-8', newline='\n') as handle:
            handle.write(report)
        return f'Wrote {output.name} ({len(report.encode("utf-8"))} bytes)'
    if output.read_text(encoding='utf-8') != report:
        raise ValueError('Output differs from the report generated from report.json')
    return 'Report matches the approved input format'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', type=Path, default=Path.cwd())
    parser.add_argument('action', choices=('inspect', 'preview', 'write', 'check'))
    parser.add_argument('--expect-sha256', help='SHA-256 copied from the reviewed preview')
    args = parser.parse_args()
    try:
        print(execute(args.workspace, args.action, args.expect_sha256))
    except (ValueError, OSError) as error:
        parser.exit(1, f'{error}\n')


if __name__ == '__main__':
    main()
