"""The version lives in core/version.py; the generated files must agree with it."""
from __future__ import annotations

import importlib.util
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from core.version import VERSION

_spec = importlib.util.spec_from_file_location("sync_version", ROOT / "tools" / "sync_version.py")
sync_version = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(sync_version)  # noqa: SLF001 - a plain script, not a package


class VersionTests(unittest.TestCase):
    def test_version_looks_like_a_release(self):
        self.assertRegex(VERSION, r"^\d+\.\d+(\.\d+)?$")

    def test_generated_files_agree(self):
        self.assertEqual(sync_version.check_version(VERSION), [],
                         "run: python tools/sync_version.py")

    def test_release_notes_are_for_this_version(self):
        first = (ROOT / ".github" / "RELEASE_NOTES.md").read_text(encoding="utf-8").splitlines()[0]
        self.assertEqual(first.strip(), f"## v{VERSION}",
                         "the text published with the release is for another version")

    def test_version_is_not_repeated_in_python_sources(self):
        """A second hard-coded copy in core/ui is how drift starts."""
        for path in list((ROOT / "core").glob("*.py")) + list((ROOT / "ui").glob("*.py")):
            if path.name == "version.py":
                continue
            found = re.findall(r'^\s*VERSION\s*=\s*["\']', path.read_text(encoding="utf-8"), re.MULTILINE)
            self.assertFalse(found, f"{path.name} defines VERSION; use core.version")


if __name__ == "__main__":
    unittest.main()
