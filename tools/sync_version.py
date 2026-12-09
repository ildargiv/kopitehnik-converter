"""Keep the program version in one place: core/version.py.

    python tools/sync_version.py           # write it into server.json and docs/index.html
    python tools/sync_version.py --check   # exit 1 if any file disagrees (CI and tests)

CHANGELOG.md gets a row for a version that has none yet (today's date); the row text is a
link only, the notes themselves stay manual. The text of a release lives in
.github/RELEASE_NOTES.md and is never touched here.
"""
from __future__ import annotations

import argparse
import datetime
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION_FILE = ROOT / "core" / "version.py"
SERVER_JSON = ROOT / "server.json"
INDEX_HTML = ROOT / "docs" / "index.html"
CHANGELOG = ROOT / "CHANGELOG.md"

# The value syntax is JSON, so the same regex works for server.json and the HTML head.
VERSION_FIELDS = (
    (SERVER_JSON, re.compile(r'("version"\s*:\s*")([^"]+)(")')),
    (INDEX_HTML, re.compile(r'("softwareVersion"\s*:\s*")([^"]+)(")')),
)
CHANGELOG_HEAD = re.compile(r"^\| Version \| Date \|\r?\n\|---\|---\|\r?\n", re.MULTILINE)


def current_version() -> str:
    """Read VERSION without importing the package (no Qt, no side effects)."""
    text = VERSION_FILE.read_text(encoding="utf-8")
    match = re.search(r'^VERSION\s*=\s*"([^"]+)"', text, re.MULTILINE)
    if not match:
        raise SystemExit(f"no VERSION in {VERSION_FILE}")
    return match.group(1)


def check_version(version: str) -> list[str]:
    """Every version field in the listed files must equal `version`."""
    problems: list[str] = []
    for path, pattern in VERSION_FIELDS:
        values = [m.group(2) for m in pattern.finditer(path.read_text(encoding="utf-8"))]
        if not values:
            problems.append(f"{path.name}: no version field")
        problems += [f"{path.name}: {value} (expected {version})" for value in values if value != version]
    if not re.search(rf"^\| \[{re.escape(version)}\]\(", CHANGELOG.read_text(encoding="utf-8"), re.MULTILINE):
        problems.append(f"{CHANGELOG.name}: no row for {version}")
    return problems


def write_version(version: str) -> list[str]:
    """Rewrite the generated files; return the names that changed."""
    changed: list[str] = []
    for path, pattern in VERSION_FIELDS:
        text = path.read_text(encoding="utf-8")
        new, n = pattern.subn(rf"\g<1>{version}\g<3>", text)
        if n and new != text:
            path.write_text(new, encoding="utf-8", newline="\n")
            changed.append(path.name)

    text = CHANGELOG.read_text(encoding="utf-8")
    if not re.search(rf"^\| \[{re.escape(version)}\]\(", text, re.MULTILINE):
        row = (
            f"| [{version}](https://github.com/ildargiv/kopitehnik-converter/releases/"
            f"tag/v{version}) | {datetime.date.today().isoformat()} |\n"
        )
        new, n = CHANGELOG_HEAD.subn(lambda m: m.group(0) + row, text, count=1)
        if not n:
            raise SystemExit(f"no table header in {CHANGELOG}")
        CHANGELOG.write_text(new, encoding="utf-8", newline="\n")
        changed.append(CHANGELOG.name)
    return changed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="report drift instead of writing")
    args = parser.parse_args(argv)
    version = current_version()

    if args.check:
        problems = check_version(version)
        if problems:
            print(f"version drift (core/version.py has {version}):", file=sys.stderr)
            for problem in problems:
                print(f"  {problem}", file=sys.stderr)
            print("run: python tools/sync_version.py", file=sys.stderr)
            return 1
        print(f"version {version}: files agree")
        return 0

    changed = write_version(version)
    print(f"version {version}: " + (", ".join(changed) if changed else "already in sync"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
