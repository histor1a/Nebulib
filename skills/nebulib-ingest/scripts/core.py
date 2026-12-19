"""Vault paths, public plugin identities, change detection and guarded writes."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import tempfile
from dataclasses import dataclass
from pathlib import Path

try:
    import yaml
except ImportError:
    raise SystemExit("Install dependencies: python -m pip install -r requirements.txt")

DEFAULTS = {"notes_roots": ["literature"], "fulltext_dir": "fulltext",
            "reports_dir": "reports", "nebulib_dir": "nebulib-data"}
FRONT = re.compile(r"\A(?:\ufeff)?---\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|$)", re.S)
DIGEST = re.compile("[0-9a-f]{64}")
KEY = re.compile("[A-Z0-9]{8}")


class Problem(ValueError):
    """A condition that needs a decision or a corrected input."""


class PrivateParser(argparse.ArgumentParser):
    """Argument errors can include private values and local paths."""

    def error(self, message):
        self.exit(2, "Invalid arguments. Check the command and required options with --help.\n")


def safe_error(exc):
    """Never serialize text from the OS, database or input parsers."""
    if isinstance(exc, Problem):
        return str(exc)
    if isinstance(exc, FileNotFoundError):
        return "File or directory not found. Check the selected input and vault."
    if isinstance(exc, PermissionError):
        return "Access denied. Check file permissions."
    if isinstance(exc, OSError):
        return "File operation failed. Check paths, free space and access."
    return "Cannot process the input. Check the format and required fields."


def require(ok, reason):
    if not ok:
        raise Problem(reason)


def string(value, field):
    require(isinstance(value, str) and value.strip(), f"Missing or invalid {field}")
    return value.strip()


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def dump(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()


def fingerprint(obj):
    return sha(json.dumps(obj, sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode())


def unique(pairs):
    out = {}
    for k, v in pairs:
        require(k not in out, "Duplicate JSON key")
        out[k] = v
    return out


def obj(raw):
    value = json.loads(raw, object_pairs_hook=unique)
    require(isinstance(value, dict), "Expected a JSON object")
    return value


def load(path):
    return obj(Path(path).read_bytes())


def front(raw):
    m = FRONT.match(raw.decode("utf-8"))
    if not m:
        return {}
    try:
        fm = yaml.safe_load(m[1]) or {}
    except yaml.YAMLError as exc:
        raise Problem("Malformed YAML frontmatter") from exc
    require(isinstance(fm, dict), "Expected a frontmatter mapping")
    return fm


def header(values):
    return ("---\n" + yaml.safe_dump(values, allow_unicode=True, sort_keys=False,
                                     width=100000) + "---\n\n").encode()


def identity(fm, path):
    # Keep this in sync with plugin/main.js. source_pdf_sha256 is provenance only.
    digest = str(fm.get("pdf_sha256", ""))
    if DIGEST.fullmatch(digest):
        return digest
    return str(fm.get("zotero_key") or str(fm.get("doi") or "").lower() or path)


def paper_id(fm, path):
    return sha(identity(fm, path).encode())[:24]


def doi(value):
    return re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "",
                  str(value or "").strip().lower())


def rel(value):
    value = string(value, "vault-relative path")
    parts = value.split("/")
    require(not re.search(r'[\\:*?"<>|\x00-\x1f]', value) and ".." not in value and
            all(p and not p.startswith(".") and not p.endswith((" ", ".")) and
                not re.fullmatch(r"(?i)(?:con|nul|prn|aux|com\d|lpt\d)(?:\..*)?", p)
                for p in parts), "Unsafe or hidden vault path")
    return value


def within(path, folder):
    return path.startswith(folder + "/")


def read_bytes(path):
    return path.read_bytes() if path.is_file() else None


@dataclass
class Paper:
    path: str
    raw: bytes
    fm: dict

    @property
    def id(self):
        return paper_id(self.fm, self.path)

    @property
    def digest(self):
        return sha(self.raw)

    @property
    def ft(self):
        return str(self.fm.get("fulltext_path") or "").strip().replace("\\", "/")

    def info(self):
        return {"id": self.id, "note_path": self.path, "note_sha256": self.digest,
                "title": str(self.fm.get("title") or Path(self.path).stem),
                "zotero_key": str(self.fm.get("zotero_key") or ""),
                "doi": str(self.fm.get("doi") or ""), "fulltext_path": self.ft}


class Vault:
    def __init__(self, folder, paths=None):
        self.root = Path(folder).resolve(strict=True)
        require(self.root.is_dir(), "Select an existing vault folder")
        self.observed = {}
        self.changes = {}
        self._notes = None
        self._dupes = set()
        self.warnings = []
        cfg = self.root / ".obsidian/plugins/nebulib/data.json"
        require(cfg.resolve().is_relative_to(self.root), "Plugin settings leave the vault")
        settings = load(cfg) if cfg.is_file() else {}
        keys = {"roots": "notes_roots", "fulltextDir": "fulltext_dir",
                "reportsDir": "reports_dir", "nebulibDir": "nebulib_dir"}
        actual = {key: settings[k] for k, key in keys.items() if k in settings}
        self.topic = settings.get("researchTopic", "")
        overrides = load(paths) if paths else {}
        require(not set(overrides) - set(DEFAULTS), "Unexpected key in --paths")
        for key in actual.keys() & overrides.keys():
            require(actual[key] == overrides[key], f"Plugin path mismatch: {key}")
        self.paths = {**DEFAULTS, **actual, **overrides}
        self.store = rel(self.paths["nebulib_dir"])
        self.tax_path = self.store + "/taxonomy.v1.json"
        self.tax = self.json(self.tax_path)
        if self.tax is not None:
            require(self.tax.get("schema_version") == 1 and
                    isinstance(self.tax.get("clusters"), list), "Invalid taxonomy.v1.json")
            for key, val in self.tax.get("paths", {}).items():
                if key in DEFAULTS and val != self.paths[key]:
                    raise Problem(f"Taxonomy path differs from settings: {key}. Align settings or pass --paths.")
        self.roots = self.paths["notes_roots"]
        require(isinstance(self.roots, list) and self.roots, "Missing notes_roots")
        self.full = rel(self.paths["fulltext_dir"])
        dirs = [rel(s) for s in self.roots + [self.full, self.store, self.paths["reports_dir"]]]
        for i, a in enumerate(dirs):
            self.path(a)
            for b in dirs[i+1:]:
                x, y = a.casefold(), b.casefold()
                require(x != y and not within(x, y) and not within(y, x),
                        "Vault directories overlap")
        self.cat_path = self.catalog_path(self.tax or {})
        self.catalog = self.json(self.cat_path)
        if self.catalog is not None:
            require(self.catalog.get("schema_version") == 1 and
                    isinstance(self.catalog.get("branches"), list), "Invalid constellation catalog")
        else:
            self.catalog = {"schema_version": 1, "branches": []}

    def catalog_path(self, tax):
        filename = rel(tax.get("constellations", {}).get("catalog_path", "constellations/v1.json"))
        require(filename.startswith("constellations/") and filename.endswith(".json"),
                "Use a catalog under constellations/")
        return self.store + "/" + filename

    def path(self, name):
        p = self.root / rel(name)
        require(p.resolve() == p and p.is_relative_to(self.root),
                "Linked or external path refused")
        return p

    def read(self, name):
        if name in self.changes:
            return self.changes[name]
        raw = read_bytes(self.path(name))
        digest = sha(raw) if raw is not None else None
        require(self.observed.setdefault(name, digest) == digest, "File changed, retry")
        return raw

    def json(self, name):
        raw = self.read(name)
        return obj(raw) if raw is not None else None

    def stage(self, name, raw, replace=False):
        old = self.read(name)
        if old == raw:
            return
        require(old is None or replace, "Refusing to overwrite")
        self.changes[name] = raw

    def set_json(self, name, content):
        if self.json(name) != content:
            self.stage(name, dump(content), replace=True)

    def papers(self):
        if self._notes is None:
            self._notes = {}
            for root in self.roots:
                for f in sorted(self.path(root).rglob("*.md")):
                    name = f.relative_to(self.root).as_posix()
                    if any(s.startswith(".") for s in name.split("/")):
                        continue
                    raw = self.read(name)
                    try:
                        fm = front(raw)
                    except (Problem, UnicodeDecodeError) as e:
                        raise Problem("Cannot index a note. Check UTF-8 and YAML frontmatter.") from e
                    if not (fm.get("doi") or fm.get("author") or fm.get("zotero_key")
                            or DIGEST.fullmatch(str(fm.get("pdf_sha256", "")))):
                        continue
                    p = Paper(name, raw, fm)
                    if p.id in self._notes:
                        self._dupes.add(p.id)
                        self.warnings.append({"duplicate_id": p.id,
                                              "notes": [self._notes[p.id].path, name]})
                        continue
                    self._notes[p.id] = p
        return list(self._notes.values())

    def select(self, keys=None):
        notes = self.papers()
        if not keys:
            return notes
        selected = {}
        for k in keys:
            require(isinstance(k, str) and k.strip(), "Empty --key")
            matches = [p for p in notes if k in (p.id, p.path, p.fm.get("zotero_key"))
                       or (doi(k) and doi(k) == doi(p.fm.get("doi")))]
            require(len(matches) == 1, "Missing or ambiguous paper")
            selected[matches[0].id] = matches[0]
        return list(selected.values())

    def unambiguous(self, p):
        require(p.id not in self._dupes, "Resolve duplicate notes before writing")

    def save_note(self, p):
        self.unambiguous(p)
        require(front(p.raw) == p.fm, "Note metadata changed during rendering")
        self.stage(p.path, p.raw, replace=p.id in self._notes)
        self._notes[p.id] = p

    def text(self, p):
        require(within(p.ft, self.full) and p.ft.endswith(".md"),
                "Missing or invalid fulltext_path")
        raw = self.read(p.ft)
        require(raw is not None, "Full text not found")
        fm = front(raw)
        if fm.get("source_pdf_sha256") and p.fm.get("pdf_sha256"):
            require(fm["source_pdf_sha256"] == p.fm["pdf_sha256"], "Full text PDF digest mismatch")
        for k in ("zotero_key", "pdf_key", "doi", "pdf_sha256", "source_pdf_sha256", "paper_id"):
            left, right = fm.get(k), p.id if k == "paper_id" else p.fm.get(k)
            if left and right:
                require((doi(left) == doi(right)) if k == "doi" else left == right,
                        "Full text identity mismatch")
        return raw

    def human(self, p):
        raw = self.read(f"{self.store}/{p.id}.md")
        if raw is None:
            return {}
        state = front(raw)
        require(state and all(isinstance(state.get(k, {}), dict) for k in ("human", "rejected")),
                "Unreadable human record")
        return state

    def commit(self):
        if not self.changes:
            return []
        root = self.path(self.store)
        root.mkdir(exist_ok=True, parents=True)
        lock = self.path(self.store + "/ingest.lock")
        try:
            handle = lock.open("xb")
        except FileExistsError as e:
            raise Problem("Another import may be running. Check ingest.lock before retrying.") from e
        try:
            with handle:
                handle.write(str(os.getpid()).encode())
            return self._commit()
        finally:
            lock.unlink(missing_ok=True)

    def _commit(self):
        backups, written = [], []
        for name, digest in self.observed.items():
            ensure_unchanged(self.path(name), digest)
        try:
            for name, raw in self.changes.items():
                target = self.path(name)
                old = read_bytes(target)
                expected = self.observed[name]
                ensure_unchanged(target, expected)
                if old is not None:
                    backup = f"{self.store}/ingest-history/{expected}.bak"
                    dest = self.path(backup)
                    if not dest.exists():
                        write_file(dest, old, None)
                    require(read_bytes(dest) == old, "Backup mismatch")
                    backups.append({"file": name, "copy": backup})
                write_file(target, raw, expected)
                written.append((target, old, sha(raw)))
        except Exception:
            for target, old, digest in reversed(written):
                ensure_unchanged(target, digest)
                if old is None:
                    target.unlink()
                else:
                    write_file(target, old, digest)
            raise
        return backups


def ensure_unchanged(path, digest):
    current = read_bytes(path)
    require((sha(current) if current is not None else None) == digest and not path.is_dir(),
            "File changed or blocked by directory")


def write_file(path, raw, expected):
    path.parent.mkdir(exist_ok=True, parents=True)
    name = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, suffix=".tmp") as f:
            name = f.name
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        ensure_unchanged(path, expected)
        if expected is None:
            try:
                os.link(name, path)
            except OSError:
                # Volumes without hard links still need exclusive creation.
                with path.open("xb") as f:
                    try:
                        f.write(raw)
                    except Exception:
                        f.close()
                        path.unlink(missing_ok=True)
                        raise
        else:
            os.replace(name, path)
    finally:
        if name:
            Path(name).unlink(missing_ok=True)
