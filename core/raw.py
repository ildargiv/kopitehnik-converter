"""RAW files from modern cameras: decoding (LibRaw via rawpy) and a photographic auto look.

A camera RAW holds linear sensor data, so it looks flat and dark until it is
developed.  This module decodes with the camera's own white balance, then applies
an automatic development: exposure from the picture itself, a soft highlight
shoulder, gentle neutralisation of a colour cast, vibrance and sharpening.  Every
step is one LUT per channel, so even 45-megapixel files are processed quickly and
without several full-size float copies in memory.

If ``rawpy`` is not installed, the optional LightCraft command line is used when
it can be found (``core.lightcraft``); otherwise the file is reported as not
supported instead of guessing.
"""
from __future__ import annotations

import io
import math
import threading
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter, ImageOps

# LibRaw formats that are worth offering in a photo lab.  The list is a superset
# of what any one LibRaw build supports; a file that cannot be read is reported
# with the decoder's own message.
RAW_EXTS = frozenset({
    ".3fr", ".ari", ".arw", ".bay", ".cap", ".cr2", ".cr3", ".crw", ".dcr", ".dcs",
    ".dng", ".drf", ".eip", ".erf", ".fff", ".gpr", ".iiq", ".k25", ".kdc", ".mdc",
    ".mef", ".mos", ".mrw", ".nef", ".nrw", ".obm", ".orf", ".pef", ".ptx", ".pxn",
    ".r3d", ".raf", ".raw", ".rw2", ".rwl", ".rwz", ".sr2", ".srf", ".srw", ".x3f",
})

DEFAULT_AUTO = 85       # strength of the automatic development, 0..100
DEFAULT_SHARPEN = 25    # unsharp mask amount, 0..100
DEFAULT_DENOISE = 0     # chroma noise reduction, 0..100

_RAWPY = None
_RAWPY_TRIED = False
_RAWPY_LOCK = threading.Lock()


class RawError(Exception):
    """The file is RAW but cannot be decoded."""


def rawpy():
    """The rawpy module, or None when it is not installed (imported once)."""
    global _RAWPY, _RAWPY_TRIED
    if not _RAWPY_TRIED:
        with _RAWPY_LOCK:
            if not _RAWPY_TRIED:
                try:
                    import rawpy as module
                except ImportError:  # pragma: no cover - depends on the environment
                    module = None
                _RAWPY, _RAWPY_TRIED = module, True
    return _RAWPY


def available() -> bool:
    return rawpy() is not None


def is_raw(path) -> bool:
    return Path(path).suffix.lower() in RAW_EXTS


# --------------------------------------------------------------------------- metadata

def _shutter_text(seconds: float) -> str:
    if not seconds or seconds <= 0:
        return ""
    if seconds >= 0.5:
        return f"{seconds:g} s"
    return f"1/{round(1 / seconds):g} s"


def metadata(path) -> dict:
    """Camera settings and the developed size, without decoding the sensor data."""
    module = rawpy()
    if module is None:
        raise RawError("нет библиотеки rawpy (pip install rawpy)")
    try:
        with module.imread(str(path)) as raw:
            return _metadata_from_raw(raw)
    except Exception as exc:  # a damaged file, or a camera this LibRaw does not know
        raise RawError(str(exc)) from exc


# --------------------------------------------------------------------------- tone mapping

def _sample(lin, limit: int = 1_000_000):
    """A strided view small enough for statistics, whatever the sensor size."""
    h, w = lin.shape[:2]
    step = max(1, int(math.ceil(math.sqrt(h * w / limit))))
    return lin[::step, ::step]


def _auto_look(lin, strength: int) -> tuple[list[float], float, float, float]:
    """Exposure, black point, channel gains and the ACES mix for this picture.

    ``lin`` is linear RGB in 0..1 (camera white balance already applied).
    Statistics come from percentiles, so a few specular highlights or a dark
    corner do not decide the exposure of the whole frame.
    """
    import numpy as np

    sample = _sample(lin).astype("float32", copy=False)
    if lin.dtype == np.uint16:
        sample = sample / 65535.0   # linear 16-bit -> 0..1
    lum = 0.2126 * sample[..., 0] + 0.7152 * sample[..., 1] + 0.0722 * sample[..., 2]
    p_low = float(np.percentile(lum, 0.3))
    p_high = float(np.percentile(lum, 99.7))
    median = float(np.percentile(lum, 50))

    target = 0.90
    exposure = target / p_high if p_high > 1e-6 else 1.0
    # Do not over-brighten a frame that is already bright: keep its mid-tones
    # where they are instead of washing the picture out.
    if median > 1e-6:
        exposure = min(exposure, max(0.6, 0.12 / median))
    exposure = max(0.05, min(12.0, exposure))

    # Neutralise a colour cast with the medians of mid-tones, only partly:
    # golden hour and neon light must survive, a green or magenta cast must not.
    raw_medians = np.array([float(np.median(sample[..., i])) for i in range(3)], dtype="float32")
    raw_medians = np.maximum(raw_medians, 1e-6)
    neutral = raw_medians.mean() / raw_medians
    t = max(0, min(100, int(strength))) / 100.0
    # Strength blends the automatic look with the decoder's own data: 0 leaves
    # the picture dark and flat (only decoded), 100 is the full development.
    # The square keeps the default (85) close to the full look while making the
    # slider honest at the bottom.
    k = 1.0 - (1.0 - t) ** 2
    gains = 1.0 + (neutral - 1.0) * (0.28 * t)
    return [float(g) for g in gains], exposure ** k, p_low * k, t


def _srgb_encode(x):
    """Linear 0..1 -> sRGB-encoded 0..1 (numpy array or scalar)."""
    import numpy as np
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def _build_lut(gain: float, exposure: float, black: float, mix: float):
    """65536-entry uint8 LUT: linear 16-bit value -> developed sRGB value."""
    import numpy as np
    v = np.arange(65536, dtype="float32") / 65535.0
    x = np.maximum(v * (exposure * gain) - black * exposure, 0.0)
    # ACES filmic curve: soft shoulder, no clipped highlights, natural mid-tones.
    aces = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0)
    plain = np.clip(x, 0.0, 1.0)
    y = plain * (1.0 - mix) + aces * mix
    return np.round(_srgb_encode(y) * 255.0).astype("uint8")


def develop(lin, auto: int = DEFAULT_AUTO, sharpen: int = DEFAULT_SHARPEN,
            denoise: int = DEFAULT_DENOISE) -> Image.Image:
    """Linear RGB array (uint16 or float) -> finished 8-bit sRGB picture."""
    import numpy as np
    if lin.dtype != np.uint16:
        lin = np.clip(np.asarray(lin) * 65535.0, 0, 65535).astype(np.uint16)
    h, w = lin.shape[:2]
    gains, exposure, p_low, mix = _auto_look(lin, auto)

    out = np.empty((h, w, 3), dtype=np.uint8)
    for i in range(3):
        out[..., i] = np.take(_build_lut(gains[i], exposure, p_low, mix), lin[..., i])
    del lin

    img = Image.fromarray(out)   # uint8 HxWx3 -> RGB
    if mix:
        img = ImageEnhance.Color(img).enhance(1.0 + 0.08 * mix)
    if denoise > 0:
        img = _denoise_chroma(img, int(denoise))
    if sharpen > 0:
        img = img.filter(ImageFilter.UnsharpMask(radius=1.0, percent=int(sharpen), threshold=3))
    return img


def _denoise_chroma(img: Image.Image, amount: int) -> Image.Image:
    """Blur only the colour channels: removes colour noise, keeps detail sharp."""
    amount = max(0, min(100, amount))
    if not amount:
        return img
    y, cb, cr = img.convert("YCbCr").split()
    smooth = Image.merge("YCbCr", (y, cb.filter(ImageFilter.MedianFilter(3)),
                                   cr.filter(ImageFilter.MedianFilter(3)))).convert("RGB")
    return Image.blend(img, smooth, amount / 100.0)


# --------------------------------------------------------------------------- embedded render

def render_embedded(path, preview_size: int | None = None) -> Image.Image:
    """Return the camera's own embedded JPEG rendering, when the RAW file carries one.

    No LibRaw development is applied. This is useful for bodies whose in-camera
    rendering is preferred, and for Canon CR2 files, which usually embed a full
    size JPEG. ``preview_size`` shrinks the returned picture for previews.
    """
    module = rawpy()
    if module is None:  # pragma: no cover - depends on the environment
        raise RawError("нет библиотеки rawpy (pip install rawpy)")
    try:
        with module.imread(str(path)) as raw:
            meta = _metadata_from_raw(raw)
            thumb = raw.extract_thumb()
            if thumb.format == module.ThumbFormat.JPEG:
                img = Image.open(io.BytesIO(thumb.data))
                img.load()
            elif thumb.format == module.ThumbFormat.BITMAP:
                img = Image.fromarray(thumb.data)
            else:  # pragma: no cover - LibRaw versions expose only JPEG/BITMAP today
                raise RawError("встроенный предпросмотр камеры не в формате JPEG")
            img = ImageOps.exif_transpose(img).convert("RGB")
    except RawError:
        raise
    except Exception as exc:
        raise RawError(f"встроенный JPEG камеры не читается: {exc}") from exc

    emb_size = (img.width, img.height)
    source_size = (int(meta.get("width") or emb_size[0]), int(meta.get("height") or emb_size[1]))
    if preview_size:
        img.thumbnail((preview_size, preview_size), Image.Resampling.LANCZOS)
    meta["developed_px"] = [img.width, img.height]
    img.info["raw_meta"] = meta
    img.info["source_size"] = source_size
    return img


# --------------------------------------------------------------------------- loading

def load_raw(path, preview_size: int | None = None, max_pages: int | None = None,
             auto: int = DEFAULT_AUTO, sharpen: int = DEFAULT_SHARPEN,
             denoise: int = DEFAULT_DENOISE) -> list[Image.Image]:
    """Develop a RAW file into a list with one RGB page.

    ``preview_size`` decodes at half resolution (LibRaw skips demosaicing) and
    shrinks the result, which keeps thumbnail browsing fast on 45-100 MP files.
    """
    module = rawpy()
    if module is None:
        raise RawError("нет библиотеки rawpy (pip install rawpy)")
    half = bool(preview_size)
    try:
        with module.imread(str(path)) as raw:
            meta = _metadata_from_raw(raw)
            lin = raw.postprocess(
                use_camera_wb=True,
                half_size=half,
                no_auto_bright=True,
                output_bps=16,
                output_color=module.ColorSpace.sRGB,
                gamma=(1, 1),                 # linear; the tone curve is ours
                highlight_mode=module.HighlightMode.Blend,
                fbdd_noise_reduction=module.FBDDNoiseReductionMode.Off,
                user_flip=None,               # camera orientation, as shot
            )
    except RawError:
        raise
    except Exception as exc:
        raise RawError(f"RAW не читается: {exc}") from exc

    img = develop(lin, auto=auto, sharpen=sharpen, denoise=denoise)
    meta["developed_px"] = [img.width, img.height]
    img.info["raw_meta"] = meta
    img.info["source_size"] = (int(meta.get("width") or img.width), int(meta.get("height") or img.height))
    if preview_size:
        img.thumbnail((preview_size, preview_size), Image.Resampling.LANCZOS)
    return [img]


def _metadata_from_raw(raw) -> dict:
    """Camera settings and the developed size of an open LibRaw handle."""
    sizes = raw.sizes
    out = {
        "width": int(sizes.iwidth or sizes.width),
        "height": int(sizes.iheight or sizes.height),
        "raw_width": int(sizes.width),
        "raw_height": int(sizes.height),
        "orientation": int(getattr(sizes, "flip", 0)),
    }
    other = getattr(raw, "other", None)
    if other is not None:
        iso = float(getattr(other, "iso_speed", 0) or 0)
        shutter = float(getattr(other, "shutter_speed", 0) or 0)
        aperture = float(getattr(other, "aperture", 0) or 0)
        focal = float(getattr(other, "focal_length", 0) or 0)
        taken = getattr(other, "timestamp", None)
        out.update({
            "iso": round(iso) if iso else None,
            "shutter_s": round(shutter, 6) if shutter else None,
            "shutter": _shutter_text(shutter),
            "aperture_f": round(aperture, 1) if aperture else None,
            "focal_mm": round(focal, 1) if focal else None,
            "taken": taken.isoformat(sep=" ", timespec="seconds") if taken else None,
        })
    return {k: v for k, v in out.items() if v is not None}
