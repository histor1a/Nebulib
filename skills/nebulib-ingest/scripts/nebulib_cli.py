"""Nebulib companion for agents. Vault changes require --apply. JSON results go to stdout."""
from __future__ import annotations

import copy
import json
import sqlite3
import sys

from citations import enrich
from core import PrivateParser, safe_error, Problem, Vault, load, require
from ingest import analyze, ingest, read_paper
from review import assign, audit, auto
from rules import current, wizard


def parser():
    cli = PrivateParser(description=__doc__)
    sub = cli.add_subparsers(dest="command", required=True)

    def command(name, help_text, write=False, select=False):
        p = sub.add_parser(name, help=help_text)
        p.add_argument("--vault", required=True, help="Existing Obsidian vault")
        p.add_argument("--paths", help="Optional JSON path settings for a custom vault")
        if write:
            p.add_argument("--apply", action="store_true", help="Commit staged changes")
        if select:
            scope = p.add_mutually_exclusive_group()
            scope.add_argument("--key", action="append", help="Paper ID, Zotero parent key, DOI or note path")
            scope.add_argument("--all", action="store_true", help="Explicitly select all indexed notes")
        return p

    source = command("ingest", "Extract one PDF and create or reuse its record", write=True)
    source_choice = source.add_mutually_exclusive_group(required=True)
    source_choice.add_argument("--pdf", help="PDF inside or outside the vault")
    source_choice.add_argument("--zotero-dir", help="Zotero data directory, read only")
    source.add_argument("--parent", help="Zotero parent item key")
    source.add_argument("--attachment", help="PDF attachment key if more than one")
    source.add_argument("--metadata", help="Verified metadata JSON for --pdf")
    source.add_argument("--text", help="Verified text or Markdown transcription paired with the PDF")

    read = command("read", "Read numbered full text for one paper")
    read.add_argument("--key", required=True)
    read.add_argument("--start", type=int, default=1)
    read.add_argument("--limit", type=int, default=120)

    note = command("analyze", "Validate agent findings, render a reading note and run follow-up stages", True)
    note.add_argument("--input", required=True, help="Analysis JSON")
    note.add_argument("--language", choices=("en", "zh"), default="en", help="Headings for new analysis blocks")
    note.add_argument("--revise", action="store_true", help="Replace only a previously generated, intact block")

    command("survey", "Inspect the current topic, rules, evidence, and paper inventory", select=True)
    plan = command("wizard", "Preview proposed rules; activate only after user approval", True)
    plan.add_argument("--proposal", required=True, help="Proposal JSON including the current base_sha256")
    plan.add_argument("--accept", help="Approval token of the exact reviewed preview")

    command("enrich", "Find verified, directed references in bibliographies", True, True)
    command("auto", "Run approved evidence rules without changing the rulebook", True, True)
    classify = command("classify", "Verify an agent decision and stage cluster and branch records", True)
    classify.add_argument("--input", required=True, help="Classification decision JSON")
    classify.add_argument("--replace", action="store_true", help="Reconcile an existing review after inspection")

    command("queue", "List pending and stale papers", select=True)
    validate = command("validate", "Check identity, rules, evidence and branch membership", True, True)
    validate.add_argument("--stage", choices=["classification", "reading"], default="classification")
    validate.add_argument("--write-receipt", action="store_true", help="Stage per-paper receipts")
    return cli


def run(args):
    v = Vault(args.vault, args.paths)
    op = args.command
    apply = getattr(args, "apply", False)
    if op == "ingest":
        result = ingest(v, args)
    elif op == "read":
        result = read_paper(v, v.select([args.key])[0], args.start, args.limit)
    elif op == "wizard":
        result = wizard(v, load(args.proposal), args.accept, apply)
    elif op in ("analyze", "classify"):
        spec = load(args.input)
        p = v.select([spec["id"]])[0]
        if op == "classify":
            result = assign(v, p, spec, args.replace)
        else:
            result, p = analyze(v, p, spec, args.revise, args.language)
            result["rules_sha256"] = current(v)
            result["fulltext_sha256"] = spec["fulltext_sha256"]
            for stage, task in [("enrichment", lambda: enrich(v, [p])[0]),
                                ("classification", lambda: auto(v, p))]:
                saved = v.changes.copy(), copy.deepcopy(v.catalog)
                try:
                    result[stage] = task()
                except (ValueError, KeyError, TypeError, AttributeError, OSError) as exc:
                    v.changes, v.catalog = saved
                    result[stage] = {"status": "deferred", "reason": safe_error(exc)}
    else:
        if apply:
            require(args.key or args.all, "Select --key or explicitly authorize --all")
        papers = v.select(args.key)
        if op in ("survey", "queue", "validate"):
            receipt = getattr(args, "write_receipt", False)
            require(not apply or receipt, "Use --write-receipt to write validation results")
            result = audit(v, papers, op, receipt, getattr(args, "stage", "classification"))
        elif op == "enrich":
            result = {"items": enrich(v, papers)}
        elif op == "auto":
            result = {"items": [auto(v, p) for p in papers]}
        else:
            raise Problem("Unknown operation")
    result["changes"] = list(v.changes)
    result["applied"] = apply
    result["warnings"] = v.warnings
    if apply:
        result["backups"] = v.commit()
    return result


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    args = parser().parse_args()
    try:
        output = run(args)
        print(json.dumps(output, ensure_ascii=False, indent=2))
        if args.command == "validate" and output["status"] != "ok":
            return 2
        if args.command == "analyze" and any(output[k].get("status") == "deferred"
                                             for k in ("enrichment", "classification")):
            return 3
        return 0
    except (ValueError, TypeError, KeyError, AttributeError, OSError, sqlite3.Error) as exc:
        print(json.dumps({"status": "blocked", "error": safe_error(exc)}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
