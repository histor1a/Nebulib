"""Directed citations are limited to unambiguous bibliography matches in this vault."""
import re
import unicodedata
from collections import defaultdict

from core import doi, require, sha
from ingest import BIBLIOGRAPHY, content_lines

END = re.compile(r"(?:#{1,6}\s*)?(?:acknowledg(?:e)?ments?|supplement(?:ary material)?|"
                 r"appendix(?: [A-Z])?|author contributions|致谢|附录|补充材料)\s*[:：]?", re.I)
TOKEN = re.compile(r"(?<![\w./])10\.\d{4,9}/[^\s<>\"，。；]+", re.I)


def normalize(text):
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold() if c.isalnum())


def identifiers(line):
    # A DOI embedded in a different DOI or a longer numeric prefix is not a match.
    line = re.sub(r"(?i)https?://(?:dx\.)?doi\.org/", " ", line)
    for token in TOKEN.findall(line):
        token = token.rstrip(".,;:]}").lower()
        while token.endswith(")") and token.count(")") > token.count("("):
            token = token[:-1]
        yield token


def enrich(v, papers):
    library = v.papers()
    by_doi = defaultdict(list)
    by_title = defaultdict(list)
    for other in library:
        key = doi(other.fm.get("doi"))
        if not re.fullmatch(r"10\.\d{4,9}/\S+", key):
            continue
        by_doi[key].append(other)
        title = normalize(str(other.fm.get("title", "")))
        if len(title) >= 40:
            by_title[title].append(other)

    results = []
    for p in papers:
        v.unambiguous(p)
        if not p.ft:
            results.append({"id": p.id, "status": "fulltext_missing"})
            continue
        full = v.text(p)
        ft_hash = sha(full)
        refs = {}
        seen_heading = False
        for num, line in content_lines(full):
            line = line.strip()
            if BIBLIOGRAPHY.fullmatch(line):
                seen_heading = True
                continue
            if not seen_heading or not line or line.startswith(("~~~", "## PDF page ")):
                continue
            if END.fullmatch(line) or line.startswith("# "):
                break
            keys = set(identifiers(line))
            targets = []
            if keys:
                targets = [by_doi[k][0] for k in sorted(keys) if len(by_doi.get(k, [])) == 1]
                method = "exact_doi_in_bibliography"
            else:
                norm = normalize(line)
                targets = [items[0] for name, items in by_title.items()
                           if len(items) == 1 and name in norm and
                           len(by_doi[doi(items[0].fm.get("doi"))]) == 1]
                if len(targets) != 1:
                    continue
                method = "exact_title_in_bibliography"
            for t in targets:
                if t.id == p.id or t.id in v._dupes:
                    continue
                refs.setdefault(t.id, {"doi": doi(t.fm["doi"]), "target_id": t.id,
                                       "target_key": t.fm.get("zotero_key", ""),
                                       "method": method, "evidence": line, "line": num,
                                       "source": p.ft, "source_sha256": ft_hash})
        name = f"{v.store}/enrichment/{p.id}.json"
        old = v.json(name) or {}
        require(not old or old.get("paper_id") == p.id, "Enrichment identity mismatch")
        status = "bibliography_scanned" if seen_heading else "references_deferred_no_bibliography"
        if not seen_heading and old.get("references"):
            results.append({"id": p.id, "status": "bibliography_missing_existing_links_preserved"})
            continue
        row = {**old, "paper_id": p.id, "zotero_key": p.fm.get("zotero_key", ""),
               "note_path": p.path, "authors": old.get("authors", []),
               "author_source": old.get("author_source", "frontmatter"),
               "author_display": p.fm.get("author", ""), "references": list(refs.values()),
               "status": status, "source_sha256": ft_hash}
        v.set_json(name, row)
        results.append({"id": p.id, "status": status, "references": len(refs),
                        "targets": list(refs)})
    return results
