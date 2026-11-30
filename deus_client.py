import subprocess
import tempfile
import os
import re
from pathlib import Path


def _parse_deus_url(deus_input: str) -> tuple[str, str]:
    """
    Parse Deus URL or short form to extract project_id and page_id.

    Accepts:
    - Full URL: https://deus.toss.im/project/abc123?page=xyz
    - URL form: deus.toss.im/project/abc123?page=xyz
    - Short form: abc123/xyz or abc123?page=xyz

    Returns: (project_id, page_id)
    """
    # Remove protocol and domain if present
    url = deus_input.replace('https://', '').replace('http://', '').replace('deus.toss.im/', '')

    # Handle query string format: abc123?page=xyz
    if '?page=' in url:
        parts = url.split('?page=')
        project_id = parts[0].replace('project/', '')
        page_id = parts[1]
    # Handle path format: abc123/xyz or project/abc123/xyz
    elif '/' in url:
        parts = url.split('/')
        if 'project' in parts:
            idx = parts.index('project')
            project_id = parts[idx + 1]
            page_id = parts[idx + 2] if len(parts) > idx + 2 else None
        else:
            project_id = parts[0]
            page_id = parts[1] if len(parts) > 1 else None
    else:
        raise ValueError(f"Invalid Deus URL format: {deus_input}")

    if not project_id or not page_id:
        raise ValueError(f"Could not extract project_id and page_id from: {deus_input}")

    return project_id, page_id


def export_image(deus_input: str) -> str:
    """
    Export a Deus design screen as PNG.

    Args:
        deus_input: Deus URL or short form (e.g., "abc123?page=xyz")

    Returns:
        Path to the saved PNG file in a temporary directory

    Raises:
        RuntimeError: If deus CLI command fails
    """
    project_id, page_id = _parse_deus_url(deus_input)

    # Create temporary file
    tmp_fd, tmp_path = tempfile.mkstemp(suffix='.png')
    os.close(tmp_fd)

    try:
        result = subprocess.run(
            ['deus', 'export', 'image', project_id, '--page-id', page_id, '--output', tmp_path],
            capture_output=True,
            text=True,
            timeout=60
        )

        if result.returncode != 0:
            raise RuntimeError(f"deus export image failed: {result.stderr}")

        # Verify file was created
        if not os.path.exists(tmp_path) or os.path.getsize(tmp_path) == 0:
            raise RuntimeError("deus export created empty or missing file")

        return tmp_path

    except subprocess.TimeoutExpired:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise RuntimeError("deus export image timed out after 60 seconds")
    except Exception as e:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise


def describe_screen(deus_input: str) -> str:
    """
    Get LLM-optimized node tree text from Deus.

    Args:
        deus_input: Deus URL or short form

    Returns:
        Text description of the screen structure (empty string if failed)
    """
    try:
        project_id, page_id = _parse_deus_url(deus_input)

        result = subprocess.run(
            ['deus', 'describe', project_id, '--page-id', page_id],
            capture_output=True,
            text=True,
            timeout=30
        )

        if result.returncode == 0:
            return result.stdout.strip()
        else:
            # Return empty string if describe fails (not critical)
            return ""

    except Exception:
        # describe is optional - return empty string on any error
        return ""


def cleanup_temp_file(file_path: str) -> None:
    """Remove temporary file if it exists."""
    try:
        if file_path and os.path.exists(file_path):
            os.remove(file_path)
    except Exception:
        pass  # Silently ignore cleanup errors
