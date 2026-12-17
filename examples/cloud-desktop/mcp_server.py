"""Expose only the report exercise operations over local MCP stdio."""

from pathlib import Path
import sys

from mcp.server.fastmcp import FastMCP
from report import execute

workspace = Path(sys.argv[1]).resolve(strict=True)
mcp = FastMCP('market-brief')


@mcp.tool()
def inspect_report() -> str:
    """Check the two named report files in the configured workspace."""
    return execute(workspace, 'inspect')


@mcp.tool()
def preview_report() -> str:
    """Return the report, destination, and SHA-256 for the user to review."""
    return execute(workspace, 'preview')


@mcp.tool()
def write_report(reviewed_sha256: str) -> str:
    """Write after user approval of this input SHA-256."""
    return execute(workspace, 'write', reviewed_sha256)


@mcp.tool()
def check_report() -> str:
    """Validate the generated Markdown against the current report JSON."""
    return execute(workspace, 'check')


if __name__ == '__main__':
    mcp.run(transport='stdio')
