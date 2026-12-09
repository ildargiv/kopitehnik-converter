"""Optional fallback: develop a RAW with the LightCraft command line.

Used only when ``rawpy`` cannot read a file (a camera newer than the bundled
LibRaw) or when the user chooses the LightCraft engine.  LightCraft is a separate
program; if it is not installed, nothing here runs.
"""
from __future__ import annotations

import io
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

EXE_NAME = "lightcraft-cli.exe"
# Where the ArtCraft installer puts it on Windows.
DEFAULT_PATHS = (
    Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "ArtCraft" / "LightCraft" / EXE_NAME,
    Path(os.environ.get("PROGRAMFILES", "")) / "ArtCraft" / "LightCraft" / EXE_NAME,
)


class LightCraftError(Exception):
    pass


def find_cli() -> Path | None:
    for env in ("LIGHTCRAFT_CLI", "LIGHTCRAFT_EXE"):
        value = os.environ.get(env)
        if value and Path(value).is_file():
            return Path(value)
    found = shutil.which(EXE_NAME) or shutil.which("lightcraft-cli")
    if found:
        return Path(found)
    for candidate in DEFAULT_PATHS:
        if candidate.is_file():
            return candidate
    return None


def available() -> bool:
    return find_cli() is not None


def render(path, preview_size: int | None = None, quality: int = 95,
           timeout: float = 180.0) -> Image.Image:
    """Develop ``path`` with LightCraft and return an RGB image."""
    exe = find_cli()
    if exe is None:
        raise LightCraftError("LightCraft CLI не найден (lightcraft-cli.exe)")
    work = Path(tempfile.mkdtemp(prefix="kt_lightcraft_"))
    out = work / "developed.jpg"
    cmd = [str(exe), "render", str(path), "-o", str(out), "--quality", str(max(1, min(100, quality)))]
    if preview_size:
        cmd += ["--size", str(int(preview_size))]
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    try:
        res = subprocess.run(cmd, capture_output=True, creationflags=flags, timeout=timeout)
        if res.returncode != 0 or not out.is_file():
            err = (res.stderr or res.stdout or b"").decode("utf-8", "replace").strip()
            raise LightCraftError(err.splitlines()[-1] if err else f"код {res.returncode}")
        data = out.read_bytes()
    except subprocess.TimeoutExpired as exc:
        raise LightCraftError("LightCraft не успел обработать файл") from exc
    finally:
        shutil.rmtree(work, ignore_errors=True)
    img = Image.open(io.BytesIO(data))
    img.load()
    return img.convert("RGB")
