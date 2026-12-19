"""Read an explicitly selected source. Keep extraction and interpretation separate."""
from __future__ import annotations

import datetime as dt
import io
import re
import sqlite3
from contextlib import closing
from pathlib import Path

from core import (FRONT, KEY, Paper, Problem, doi, front, header, load, paper_id,
                  require, sha, string)

META_FIELDS = ("zotero_key", "pdf_key", "title", "author", "year", "doi", "journal",
               "paper_type", "publication_format", "collection", "tags")


def zotero(folder, parent, attachment=None):
    """Read just one parent in the local personal library and its stored PDF."""
    require(KEY.fullmatch(parent or ""), "Provide the Zotero parent item key")
    if attachment:
        require(KEY.fullmatch(attachment), "Invalid PDF attachment key")
    folder = Path(folder).resolve(strict=True)
    db = folder / "zotero.sqlite"
    require(db.is_file() and db.resolve() == db, "Select a Zotero data directory")
    with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=2)) as conn:
        conn.execute("PRAGMA query_only=ON")
        conn.execute("BEGIN")
        item = conn.execute("""
            SELECT i.itemID FROM items i JOIN libraries l USING(libraryID)
            WHERE i.key=? AND l.type='user'
            AND NOT EXISTS (SELECT 1 FROM deletedItems d WHERE d.itemID=i.itemID)
        """, (parent,)).fetchall()
        require(len(item) == 1, "Zotero parent missing, trashed or ambiguous")
        item_id = item[0][0]
        fields = dict(conn.execute("""
            SELECT f.fieldName,v.value FROM itemData d JOIN fields f USING(fieldID)
            JOIN itemDataValues v USING(valueID) WHERE d.itemID=?
        """, (item_id,)))
        names = [" ".join(filter(None, row)) for row in conn.execute("""
            SELECT c.firstName,c.lastName FROM itemCreators x JOIN creators c USING(creatorID)
            JOIN creatorTypes t USING(creatorTypeID)
            WHERE x.itemID=? AND t.creatorType='author' ORDER BY x.orderIndex
        """, (item_id,))]
        pdfs = conn.execute("""
            SELECT i.key, a.path FROM itemAttachments a JOIN items i USING(itemID)
            WHERE a.parentItemID=? AND a.contentType='application/pdf'
            AND NOT EXISTS (SELECT 1 FROM deletedItems d WHERE d.itemID=i.itemID)
        """, (item_id,)).fetchall()
        if attachment:
            pdfs = [r for r in pdfs if r[0] == attachment]
        require(len(pdfs) == 1, "Select exactly one attached PDF with --attachment")
        key, path = pdfs[0]
        require(KEY.fullmatch(key) and path and path.startswith("storage:"),
                "Linked or missing attachment. Supply the verified file and metadata instead.")
        name = path[len("storage:"):]
        require(name.lower().endswith(".pdf") and not re.search(r"[/\\:\x00]", name),
                "Unexpected attachment filename")
        pdf = folder / "storage" / key / name
        require(pdf.is_file() and pdf.resolve() == pdf, "Stored PDF unavailable")
        year = re.search(r"\b(?:1[5-9]|20)\d\d\b", fields.get("date", ""))
        meta = {"zotero_key": parent, "pdf_key": key, "title": fields.get("title", ""),
                "year": year[0] if year else "", "author": "; ".join(names),
                "journal": fields.get("publicationTitle", ""), "doi": fields.get("DOI", "")}
        return pdf, meta


def metadata(data):
    require(not set(data) - set(META_FIELDS), f"Allowed metadata fields: {META_FIELDS}")
    out = {}
    for key, value in data.items():
        if value is None or value == "":
            continue
        if key == "tags":
            require(isinstance(value, list), "tags must be an array")
            out[key] = [string(v, "tag") for v in value]
            continue
        value = string(str(value) if key == "year" else value, key)
        require("\n" not in value and "\r" not in value, "Metadata must fit on one line")
        if key in ("zotero_key", "pdf_key"):
            require(KEY.fullmatch(value), f"Invalid {key}")
        if key == "doi":
            value = doi(value)
            require(re.fullmatch(r"10\.\d{4,9}/\S+", value), "Invalid DOI")
        if key == "year":
            require(re.fullmatch(r"\d{4}", value), "Invalid year")
        out[key] = value
    if "pdf_key" in out:
        require("zotero_key" in out and out["pdf_key"] != out["zotero_key"],
                "Specify distinct Zotero parent and attachment keys")
    return out


def read_pdf(raw, text=None):
    require(b"%PDF-" in raw[:1024], "Not a PDF")
    if text:
        source = Path(text)
        require(source.suffix.lower() in (".md", ".txt"), "Supply verified OCR as Markdown or text")
        content = source.read_text(encoding="utf-8-sig")
        require(not FRONT.match(content), "Provide plain transcription without frontmatter")
        pages, method = [content], "provided_transcription"
    else:
        try:
            from pypdf import PdfReader
        except ImportError as e:
            raise Problem("Install pypdf for direct PDF extraction") from e
        try:
            reader = PdfReader(io.BytesIO(raw))
            require(not reader.is_encrypted, "Encrypted PDF. Supply an accessible copy or verified transcription.")
            pages = [page.extract_text() or "" for page in reader.pages]
            method = "pypdf"
        except Problem:
            raise
        except Exception as exc:
            raise Problem(f"PDF extraction failed ({type(exc).__name__}). Supply a verified transcription.") from exc
    require(pages, "No pages")
    normalized = []
    for i, page in enumerate(pages, 1):
        content = "\n".join(line.rstrip() for line in page.splitlines()).strip()
        require(sum(c.isalnum() for c in content) >= 8 and "\x00" not in content
                and content.count("\ufffd") < max(1, len(content) // 100),
                f"Insufficient text in section {i}. Check scans, blank pages or OCR before ingest.")
        normalized.append(content)
    return normalized, method


def transcript(p, pages, method, digest):
    # Fences keep article text inert in Markdown, including embedded links and HTML.
    fm = {"paper_id": p.id, "source_pdf_sha256": digest, "extraction": method}
    for k in ("zotero_key", "pdf_key", "doi"):
        if p.fm.get(k):
            fm[k] = p.fm[k]
    blocks = []
    for i, text in enumerate(pages, 1):
        fence = "~" * max(3, 1 + max((len(m) for m in re.findall(r"~+", text)), default=0))
        label = f"PDF page {i}" if method == "pypdf" else "Provided transcription"
        blocks.append(f"## {label}\n\n{fence}text\n{text}\n{fence}")
    return header(fm) + ("\n\n".join(blocks) + "\n").encode()


def locate(v, meta, digest, pdf_path):
    found = []
    for p in v.papers():
        fm = p.fm
        source = fm.get("pdf_sha256") or fm.get("source_pdf_sha256")
        if ((source and source == digest) or (pdf_path and fm.get("pdf_path") == pdf_path)
                or any(meta.get(k) and fm.get(k) == meta[k] for k in ("pdf_key", "zotero_key"))
                or (meta.get("doi") and doi(fm.get("doi")) == meta["doi"])):
            v.unambiguous(p)
            found.append(p)
    require(len(found) <= 1, "Conflicting PDF, DOI or Zotero identities. Resolve duplicates first.")
    if not found:
        return None
    p = found[0]
    for k in ("zotero_key", "pdf_key", "doi"):
        if p.fm.get(k) and meta.get(k):
            require((doi(p.fm[k]) if k == "doi" else p.fm[k]) == meta[k], f"Conflicting {k}")
    for k in ("pdf_sha256", "source_pdf_sha256"):
        require(not p.fm.get(k) or p.fm[k] == digest, "Different PDF version for existing record")
    if p.fm.get("pdf_path"):
        stored = v.read(p.fm["pdf_path"])
        require(stored and sha(stored) == digest, "Existing PDF changed or moved. Reconcile manually.")
    return p


def supplement(p, additions):
    """Fill only missing scalar properties. Preserve comments and the note body byte for byte."""
    text = p.raw.decode("utf-8")
    m = FRONT.match(text)
    require(m, "Expected an existing YAML note")
    newline = "\r\n" if "\r\n" in m[0] else "\n"
    block = m[1]
    for key, value in additions.items():
        if p.fm.get(key) or not value:
            continue
        line = header({key: value}).decode()[4:-5].rstrip("\n").replace("\n", newline)
        if key in p.fm:
            pattern = re.compile(r"^" + re.escape(key) + r""":[ \t]*(?:''|""|null|~)?[ \t]*(?=\r?$)""", re.M)
            require(len(pattern.findall(block)) == 1, f"Cannot safely fill {key}")
            block = pattern.sub(lambda _: line, block)
        else:
            block += newline + line
    raw = (text[:m.start(1)] + block + text[m.end(1):]).encode()
    updated = Paper(p.path, raw, front(raw))
    require(updated.id == p.id, "Adding this identity would change the paper ID. Reconcile manually.")
    return updated


def ingest(v, args):
    if args.zotero_dir:
        require(not args.metadata, "Use Zotero metadata or a metadata file, not both")
        path, supplied = zotero(args.zotero_dir, args.parent, args.attachment)
    else:
        require(not args.parent and not args.attachment, "Use --parent and --attachment with --zotero-dir")
        path = Path(args.pdf).resolve(strict=True)
        supplied = load(args.metadata) if args.metadata else {}
    require(path.is_file() and path.suffix.lower() == ".pdf", "Select a PDF")
    meta = metadata(supplied)
    raw = path.read_bytes()
    digest = sha(raw)
    rel_pdf = path.relative_to(v.root).as_posix() if path.is_relative_to(v.root) else None
    if rel_pdf:
        require(v.path(rel_pdf) == path, "Invalid vault PDF")
    old = locate(v, meta, digest, rel_pdf)
    if old and old.ft:
        full = v.text(old)
        require(any(old.fm.get(k) == digest for k in ("pdf_sha256", "source_pdf_sha256"))
                or old.fm.get("pdf_path") or front(full).get("source_pdf_sha256") == digest,
                "Existing DOI or Zotero record without verified PDF bytes. Reuse it or reconcile the version.")
        require(front(full).get("source_pdf_sha256", digest) == digest,
                "Existing full text belongs to another PDF version")
        return {**old.info(), "status": "existing", "fulltext_sha256": sha(full),
                "next": "Check existing analysis and classification. No files rewritten."}
    pages, method = read_pdf(raw, args.text)
    now = dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    digest_field = ("pdf_sha256" if (old and old.fm.get("pdf_sha256")) or
                    (not old and not meta.get("zotero_key")) else "source_pdf_sha256")
    meta[digest_field] = digest
    pid = old.id if old else paper_id(meta, "")
    meta["fulltext_path"] = f"{v.full}/{pid}.md"
    if not old or not old.fm.get("pdf_path"):
        meta["pdf_path"] = rel_pdf or f"{v.full}/pdf/{pid}.pdf"
        if not rel_pdf:
            v.stage(meta["pdf_path"], raw)
    if old:
        meta["nebulib_ingest"] = 1
        p = supplement(old, meta)
    else:
        fm = {"title": path.stem, "author": "", "year": "", "doi": "", **meta,
              "ingested_at": now, "created": now, "nebulib_ingest": 1}
        p = Paper(f"{v.roots[0]}/{pid}.md", header(fm), fm)
    full = transcript(p, pages, method, digest)
    v.stage(p.ft, full)
    v.save_note(p)
    return {**p.info(), "status": "linked" if old else "extracted",
            "fulltext_sha256": sha(full), "extraction": method,
            "pdf_pages": len(pages) if method == "pypdf" else None,
            "next": "Read the entire text and prepare an evidence-backed analysis."}


def content_lines(raw):
    text = raw.decode("utf-8-sig")
    match = FRONT.match(text)
    skip = len(match[0].splitlines()) if match else 0
    return [(i, s) for i, s in enumerate(text.splitlines(), 1) if i > skip]


def exact(raw, quote, line=None, article=False):
    quote = string(quote, "verbatim quote")
    require(len(quote) >= 4 and "\n" not in quote, "Supply an exact excerpt from one line")
    if line is not None:
        require(type(line) is int and line >= 1, "Line numbers start at one")
    hits = []
    for i, s in content_lines(raw):
        if article and BIBLIOGRAPHY.fullmatch(s.strip()):
            break
        if s.startswith(("~~~", "## PDF page ", "## Provided transcription")):
            continue
        if (line is None or line == i) and quote in s:
            hits.append(i)
    require(hits and (len(hits) == 1 or not article),
            "Quote missing or ambiguous. Check the source and specify its exact line.")
    return hits[0]


BIBLIOGRAPHY = re.compile(r"(?:#{1,6}\s*)?(?:\d+[.)]?\s+)?(?:References|Bibliography|参考文献|引用文献)\s*[:：]?", re.I)


def check_text(v, p, spec):
    raw = v.text(p)
    quote = string(spec.get("quote"), "quote")
    return {"path": p.ft, "source_sha256": sha(raw),
            "line": exact(raw, quote, spec.get("line"), article=True), "quote": quote}


def read_paper(v, p, start, limit):
    require(start > 0 and limit > 0, "Use positive --start and --limit")
    raw = v.text(p)
    lines = raw.decode("utf-8-sig").splitlines()
    require(start <= len(lines), "Requested range is past the end of the text")
    last = min(len(lines), start + limit - 1)
    return {**p.info(), "fulltext_sha256": sha(raw), "lines": len(lines),
            "next_start": last + 1 if last < len(lines) else None,
            "text": {i: lines[i-1] for i in range(start, last+1)}}


BEGIN = "<!-- nebulib:analysis:v1 -->"
END = "<!-- /nebulib:analysis -->"


def one_line(s, name):
    s = string(s, name)
    require(not re.search(r"[\n\r\x00]", s) and BEGIN not in s and END not in s,
            f"Use a single line for {name}")
    return s


def literal(text):
    # Keep a quote verbatim for the plugin's note hash/substring checks.
    ticks = chr(96) * (1 + max((len(t) for t in re.findall(chr(96) + "+", text)), default=0))
    return f"{ticks} {text} {ticks}"


def analyze(v, p, spec, revise=False, language="en"):
    v.unambiguous(p)
    require(spec.get("id") == p.id, "Analysis paper ID mismatch")
    full = v.text(p)
    require(spec.get("fulltext_sha256") == sha(full), "Full text changed. Read it again.")
    side = f"{v.store}/analyses/{p.id}.json"
    old = v.json(side)
    if old and old.get("analysis") == spec and old.get("note_sha256") == p.digest:
        return {"status": "existing", **p.info()}, p
    require(spec.get("note_sha256") == p.digest, "Note changed. Read it again.")
    if spec.get("metadata"):
        p = supplement(p, metadata(spec["metadata"]))
    claims = spec.get("findings")
    require(isinstance(claims, list) and claims, "At least one evidence-backed finding is required")
    fields = ("summary", "question", "method", "method_limits", "data", "data_limits", "assessment")
    values = {k: one_line(spec.get(k), k) for k in fields}
    def label(en, zh):
        return zh if language == "zh" else en

    parts = [BEGIN, label("## Summary", "## 一句话摘要"), values["summary"], label("## Research question", "## 研究对象与问题"), values["question"],
             label("## Methods", "## 研究方法"), values["method"], label("Method limitations · ", "方法局限 · ") + values["method_limits"],
             label("## Data sources", "## 数据来源"), values["data"], label("Data limitations · ", "数据局限 · ") + values["data_limits"], label("## Findings", "## 研究结论")]
    checks = []
    for i, claim in enumerate(claims, 1):
        require(isinstance(claim, dict), "Each finding needs a claim and quote")
        check = check_text(v, p, claim)
        checks.append(check)
        location = label(f"Full text, line {check['line']}", f"全文第 {check['line']} 行")
        parts += [f"**{i}.** " + one_line(claim.get("claim"), "claim"),
                  f"> {literal(one_line(check['quote'], 'quote'))}\n>\n> {location}"]
    parts.extend([label("## Assessment", "## 我的判断"), values["assessment"], END])
    block = "\n\n".join(parts)
    body = p.raw.decode("utf-8")
    if old or BEGIN in body or END in body:
        require(revise and old and body.count(BEGIN) == body.count(END) == 1,
                "Analysis already present. Use --revise only for an intact generated block.")
        a, b = body.index(BEGIN), body.index(END) + len(END)
        require(sha(body[a:b].encode()) == old.get("block_sha256"),
                "Analysis has manual edits. Preserve and reconcile them first.")
        body = body[:a] + block + body[b:]
    else:
        body = body + ("" if body.endswith("\n\n") else "\n\n") + block + "\n"
    updated = Paper(p.path, body.encode(), p.fm)
    v.save_note(updated)
    v.set_json(side, {"schema_version": 1, "id": p.id, "note_sha256": updated.digest,
                      "block_sha256": sha(block.encode()), "analysis": spec, "checks": checks})
    return {"status": "analyzed", **updated.info(), "findings": len(checks)}, updated
