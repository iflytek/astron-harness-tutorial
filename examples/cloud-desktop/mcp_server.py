"""Expose only the report exercise operations over local MCP stdio."""

from pathlib import Path
import subprocess
import sys

from mcp.server.fastmcp import FastMCP

workspace = Path(sys.argv[1]).resolve(strict=True)
renderer = Path(__file__).with_name('report.py')
mcp = FastMCP('market-brief')


def run_report(action, *args):
    result = subprocess.run(
        [sys.executable, '-X', 'utf8', str(renderer), '--workspace', str(workspace), action, *args],
        capture_output=True, encoding='utf-8', timeout=10,
    )
    if result.returncode:
        raise ValueError(result.stderr.strip())
    return result.stdout.strip()


@mcp.tool()
def inspect_report() -> str:
    """Check the two named report files in the configured workspace."""
    return run_report('inspect')


@mcp.tool()
def preview_report() -> str:
    """Return the report, destination, and SHA-256 for the user to review."""
    return run_report('preview')


@mcp.tool()
def write_report(reviewed_sha256: str) -> str:
    """Write after user approval of this input SHA-256."""
    return run_report('write', '--expect-sha256', reviewed_sha256)


@mcp.tool()
def check_report() -> str:
    """Validate the generated Markdown against the current report JSON."""
    return run_report('check')


if __name__ == '__main__':
    mcp.run(transport='stdio')
