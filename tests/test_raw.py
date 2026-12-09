"""Tests for camera RAW support: the development pipeline and its wiring.

Run from the repository root:  python -m unittest discover -s tests
RAW decoding itself needs rawpy (LibRaw); the tests that develop a picture are
skipped on machines without it, the rest still run.
"""
from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from PIL import Image

from core import raw
from core.imaging import JobSettings, RawSettings
from core.loaders import SUPPORTED_EXTS, is_photo, load_pages


def _linear_ramp(width: int = 96, height: int = 48, peak: float = 1.0):
    """A dull linear ramp, the way undeveloped sensor data looks."""
    import numpy as np
    x = np.linspace(0.0, peak, width, dtype="float32")[None, :, None]
    lin = np.repeat(np.repeat(x, height, axis=0), 3, axis=2)
    return np.clip(lin * 65535.0, 0, 65535).astype("uint16")


class FormatTests(unittest.TestCase):
    def test_modern_camera_formats_are_supported(self):
        for ext in (".dng", ".cr3", ".nef", ".arw", ".raf", ".orf", ".rw2", ".pef"):
            self.assertIn(ext, raw.RAW_EXTS, ext)
            self.assertIn(ext, SUPPORTED_EXTS, ext)

    def test_is_raw_ignores_case_and_lookalikes(self):
        self.assertTrue(raw.is_raw(Path("shot.DNG")))
        self.assertTrue(raw.is_raw(Path("a/b/photo.Cr3")))
        self.assertFalse(raw.is_raw(Path("photo.jpg")))
        self.assertFalse(raw.is_raw(Path("drawing.svg")))

    def test_raw_files_get_photo_crop_presets(self):
        self.assertTrue(is_photo(Path("shot.dng")))
        self.assertTrue(is_photo(Path("shot.NEF")))
        self.assertFalse(is_photo(Path("scan.pdf")))


class SettingsTests(unittest.TestCase):
    def test_defaults_develop_automatically(self):
        s = RawSettings()
        self.assertGreater(s.auto, 0)
        self.assertEqual(s.engine, "native")
        self.assertFalse(s.is_neutral())

    def test_job_settings_carry_raw_and_restore_like_the_ui_does(self):
        s = JobSettings(raw=RawSettings(auto=0, sharpen=0, denoise=0, engine="lightcraft"))
        self.assertTrue(s.raw.is_neutral())
        restored = RawSettings(**{k: v for k, v in {"auto": 40, "engine": "native", "unknown": 1}.items()
                                  if k in RawSettings.__dataclass_fields__})
        self.assertEqual(restored.auto, 40)
        self.assertEqual(restored.sharpen, RawSettings().sharpen)   # unknown keys are dropped


@unittest.skipUnless(raw.available(), "rawpy (LibRaw) is not installed")
class DevelopTests(unittest.TestCase):
    def test_auto_look_turns_flat_linear_data_into_a_photo(self):
        import numpy as np
        img = raw.develop(_linear_ramp(), auto=85, sharpen=0, denoise=0)
        arr = np.asarray(img)
        self.assertEqual(img.mode, "RGB")
        self.assertEqual(img.size, (96, 48))
        self.assertGreater(float(arr.mean()), 60)   # not the dark, flat original

    def test_auto_look_lifts_underexposed_data_above_a_neutral_decode(self):
        import numpy as np
        lin = _linear_ramp(peak=0.12)   # dark, as an undeveloped sensor frame is
        auto = float(np.asarray(raw.develop(lin, auto=85, sharpen=0, denoise=0)).mean())
        neutral = float(np.asarray(raw.develop(lin, auto=0, sharpen=0, denoise=0)).mean())
        self.assertGreater(auto, neutral)

    def test_auto_look_is_monotonic_and_clipped_to_8_bits(self):
        import numpy as np
        arr = np.asarray(raw.develop(_linear_ramp(), auto=100, sharpen=0, denoise=0))
        self.assertLessEqual(int(arr.max()), 255)
        self.assertGreaterEqual(int(arr.min()), 0)
        row = arr.mean(axis=(0, 2))
        self.assertTrue(bool(np.all(np.diff(row) >= -2)), "a brighter input must not become darker")

    def test_sharpening_and_colour_noise_reduction_keep_the_size(self):
        img = raw.develop(_linear_ramp(), auto=60, sharpen=50, denoise=40)
        self.assertEqual(img.size, (96, 48))


class EmbeddedRenderTests(unittest.TestCase):
    def test_embedded_engine_returns_camera_render_without_native_development(self):
        from unittest.mock import patch

        from core.loaders import _raw_pages

        img = Image.new("RGB", (8, 8), (12, 34, 56))
        settings = RawSettings(engine="embedded")
        with patch("core.raw.render_embedded", return_value=img) as rendered, patch("core.loaders.load_raw") as native:
            pages = _raw_pages(Path("shot.CR2"), None, settings)
        self.assertEqual(pages, [img])
        rendered.assert_called_once_with(Path("shot.CR2"), preview_size=None)
        native.assert_not_called()

    def test_embedded_engine_falls_back_to_native_when_no_embedded_render(self):
        from unittest.mock import patch

        from core.loaders import _raw_pages

        img = Image.new("RGB", (8, 8), (1, 2, 3))
        settings = RawSettings(auto=40, sharpen=10, denoise=5, engine="embedded")
        with patch("core.raw.render_embedded", side_effect=raw.RawError("no thumb")), \
                patch("core.loaders.raw_available", return_value=True), \
                patch("core.loaders.load_raw", return_value=[img]) as native:
            pages = _raw_pages(Path("shot.CR2"), None, settings)
        self.assertEqual(pages, [img])
        native.assert_called_once_with(Path("shot.CR2"), preview_size=None, auto=40, sharpen=10, denoise=5)


class LoaderTests(unittest.TestCase):
    def test_scan_skips_android_trash_and_office_locks(self):
        from core.batch import scan_folder
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            Image.new("RGB", (16, 16), (1, 2, 3)).save(root / "keep.jpg")
            Image.new("RGB", (16, 16), (1, 2, 3)).save(root / ".trashed-123.jpg")
            (root / "~$draft.docx").write_bytes(b"lock")
            names = [s.path.name for s in scan_folder(root)]
            self.assertEqual(names, ["keep.jpg"])

    def test_raw_settings_do_not_disturb_ordinary_photos(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "plain.jpg"
            Image.new("RGB", (120, 80), (90, 120, 150)).save(path, quality=90)
            pages = load_pages(path, preview_size=64, raw=RawSettings())
            self.assertEqual(len(pages), 1)
            self.assertEqual(pages[0].mode, "RGB")
            self.assertLessEqual(max(pages[0].size), 64)


if __name__ == "__main__":
    unittest.main()
