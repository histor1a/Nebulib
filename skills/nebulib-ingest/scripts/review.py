"""Create and independently verify classification-v4 and constellation memberships."""
from __future__ import annotations

import re
from collections import Counter

from core import safe_error, identity, require, sha, string
from ingest import check_text, exact, one_line
from rules import (FACETS, basis, checks, current, definitions, human_constraints,
                   strings, suggestions, validate_rules)

REVIEW = re.compile(r"综述|系统综述|系统性综述|范围综述|荟萃分析|meta[ -]?分析|review|review article|"
                    r"systematic review|scoping review|meta[ -]?analysis", re.I)


def record(v, p):
    for version, folder in ((4, "classification-v4"), (3, "classification-v3"), (2, "classification")):
        path = f"{v.store}/{folder}/{p.id}.json"
        c = v.json(path)
        if c is not None:
            require(c.get("schema_version") == version and c.get("id") == p.id,
                    "Classification identity/schema mismatch")
            return c
    return None


def role(v, p, facets):
    state = v.human(p)
    rejected = state.get("rejected", {})
    values = (state.get("human", {}).get("paper_type") or
              [x["value"] for x in facets.get("paper_type", [])] or
              p.fm.get("paper_type") or p.fm.get("tags") or [])
    if isinstance(values, str):
        values = [values]
    denied = rejected.get("paper_type", []) + rejected.get("tags", [])
    return "coverage" if any(REVIEW.fullmatch(x.strip()) for x in values if x not in denied) else "contribution"


def facet_values(v, p, spec, quote):
    scalar = spec.get("facets", {})
    paired = spec.get("paired_facets", {})
    require(isinstance(scalar, dict) and isinstance(paired, dict), "Invalid facets")
    defs = {d["key"]: d for d in v.tax.get("custom_facets", [])}
    state = v.human(p)
    out = {}
    for key, values in scalar.items():
        require(key in FACETS or defs.get(key, {}).get("kind") == "scalar", "Unknown facet")
        denied = state.get("rejected", {}).get(key, [])
        values = strings(values, key)
        require(not set(values).intersection(denied), "Manual rejection")
        out[key] = [{"value": x, "verification": "见分类依据", "source": p.path, "evidence": quote}
                    for x in values]
    for key, rows in paired.items():
        d = defs.get(key)
        require(d and d["kind"] == "paired" and isinstance(rows, list), "Unknown paired facet")
        for row in rows:
            allowed = {f["key"] for f in d["subfields"]} | {d.get("context_field", "context")}
            require(isinstance(row, dict) and set(row) <= allowed, "Invalid paired row")
            for field in d["subfields"]:
                k = field["key"]
                if field.get("multi"):
                    strings(row.get(k), k)
                else:
                    string(row.get(k), k)
    return out, paired


def membership(v, p):
    return [(branch, entry) for branch in v.catalog["branches"]
            for entry in branch["members"] if entry["id"] == p.id]


def assign(v, p, spec, replace=False, mode="agent"):
    v.unambiguous(p)
    valid = validate_rules(v.tax, v.catalog)
    require(spec.get("id") == p.id and spec.get("note_sha256") == p.digest, "Note identity or hash changed")
    require(spec.get("rules_sha256") == current(v), "Rules changed since review")
    existing = record(v, p)
    disposition = spec.get("disposition")
    require(disposition in ("assigned", "common", "needs_source_check"), "Unknown disposition")
    reason = one_line(spec.get("reason"), "reason")
    groups = spec.get("assignments", [])
    branches = spec.get("branches", [])
    require(isinstance(groups, list) and isinstance(branches, list), "Expected lists of assignments and branches")
    codes = strings([g["code"] for g in groups], "cluster codes", False)
    require(set(codes) <= valid, "Unknown cluster code")
    require((disposition == "assigned") == bool(codes), "Only assigned papers must have clusters")
    human = human_constraints(v, p)
    require(not set(codes).intersection(human["rejected"]), "Manual rejection blocks this assignment")
    require(not human["manual"] or set(human["manual"]) == set(codes), "Manual grouping takes priority")
    require(not branches or v.tax.get("constellations", {}).get("enabled", True), "Constellations disabled")
    proof = []
    excerpts = []
    supports = []
    by_branch = {b["id"]: b for b in v.catalog["branches"]}
    entries = {}

    def verify(item, target, in_note=False):
        q = one_line(item.get("quote"), "quote")
        source = item.get("source", "fulltext")
        require(source in ("note", "fulltext"), "Unknown evidence source")
        if source == "fulltext":
            require(p.ft and sha(v.text(p)) == spec.get("fulltext_sha256"), "Full text changed or missing")
            check = check_text(v, p, item)
            if check not in proof:
                proof.append(check)
        if source == "note" or in_note:
            exact(p.raw, q)
            if q not in excerpts:
                excerpts.append(q)
        supports.append({"target": target, "quote": q, "source": source})
        return q

    for item in groups:
        verify(item, item["code"])
    if disposition == "common":
        verify(spec.get("evidence", {}), "common")
    for b in branches:
        bid = b["id"]
        require(bid in by_branch and bid not in entries and by_branch[bid]["parent"] in codes,
                "Unknown, duplicate or unrelated branch")
        require(bid not in human["rejected_branches"], "Manual rejection blocks this branch")
        entries[bid] = verify(b, bid, in_note=True)
    if disposition == "needs_source_check":
        require(not spec.get("facets") and not spec.get("paired_facets"), "Do not guess facets for a pending paper")
    facets, paired = facet_values(v, p, spec, supports[0]["quote"] if supports else "")
    confidence = "confirmed" if proof and all(s["source"] == "fulltext" for s in supports) else "provisional"
    row = {"schema_version": 4, "taxonomy_id": v.tax["taxonomy_id"], "id": p.id,
           "identity_key": identity(p.fm, p.path), "zotero_key": p.fm.get("zotero_key", ""),
           "source_sha256": p.digest, "disposition": disposition, "clusters": codes,
           "rules_sha256": current(v), "basis_sha256": basis(v, codes, entries),
           "classification_mode": mode, "branch_ids": list(entries),
           "reviewed": {"primary_reason": reason, "confidence": confidence, "supports": supports,
                        "unknowns": [reason] if disposition == "needs_source_check" else [],
                        "literal_excerpt_support": excerpts, "fulltext_checks": proof, "paired_facets": paired},
           "facets": facets}
    if existing and existing != row and existing.get("disposition") != "needs_source_check":
        require(replace and mode == "agent", "Existing review protected. Inspect it before using --replace.")
    if not existing and membership(v, p):
        require(replace and mode == "agent", "Existing branch records need explicit reconciliation")
    v.set_json(f"{v.store}/classification-v4/{p.id}.json", row)
    member_role = role(v, p, facets)
    dirty = False
    for branch in v.catalog["branches"]:
        before = branch["members"]
        after = [m for m in before if m["id"] != p.id]
        if branch["id"] in entries:
            member = {"id": p.id, "source_sha256": p.digest, "role": member_role,
                      "evidence_verified": True,
                      "evidence": {"source": p.path, "quote": entries[branch["id"]]}}
            at = next((i for i, m in enumerate(before) if m["id"] == p.id), len(after))
            after.insert(at, member)
        if before != after:
            branch["members"] = after
            dirty = True
    if dirty:
        v.set_json(v.cat_path, v.catalog)
    if disposition != "needs_source_check":
        verify_record(v, p, row)
    return {"id": p.id, "disposition": disposition, "clusters": codes,
            "branches": list(entries), "confidence": confidence, "reason": reason}


def auto(v, p):
    v.unambiguous(p)
    if not v.tax:
        return {"id": p.id, "next": "wizard"}
    validate_rules(v.tax, v.catalog)
    existing = record(v, p)
    if existing and (existing.get("disposition") != "needs_source_check" or
                     existing.get("classification_mode") != "rule"):
        status = inspect(v, p)
        return {"id": p.id, "next": "preserved" if status["status"] == "reviewed" else "agent_review",
                "reasons": status["reasons"]}
    if human_constraints(v, p)["manual"] or membership(v, p):
        return {"id": p.id, "next": "preserve_manual_or_existing_memberships"}
    hits, branches = suggestions(v, p, v.tax, v.catalog)
    human = human_constraints(v, p)
    if set(hits).intersection(human["rejected"]) or set(branches).intersection(human["rejected_branches"]):
        return {"id": p.id, "next": "manual_rejection"}
    if not hits:
        return {"id": p.id, "next": "agent_review", "reason": "No approved rule matched verified evidence"}
    spec = {"id": p.id, "note_sha256": p.digest, "rules_sha256": current(v),
            "fulltext_sha256": sha(v.text(p)), "disposition": "assigned",
            "reason": "全文结论命中已确认的规则 · " + "、".join(
                c["label"] for c in v.tax["clusters"] if c["code"] in hits),
            "assignments": [{"code": k, **c} for k, c in hits.items()],
            "branches": [{"id": k, **c} for k, c in branches.items()]}
    return assign(v, p, spec, mode="rule")


def verify_record(v, p, c):
    require(c is not None, "classification_missing")
    require(c.get("schema_version") in (3, 4), "legacy_review_required")
    require(c.get("id") == p.id and
            c.get("identity_key", identity(p.fm, p.path)) == identity(p.fm, p.path) and
            c.get("zotero_key", p.fm.get("zotero_key", "")) == p.fm.get("zotero_key", ""),
            "classification_identity_mismatch")
    require(c.get("source_sha256") == p.digest and not c.get("stale"), "classification_source_changed")
    valid = validate_rules(v.tax, v.catalog)
    require(c.get("taxonomy_id", v.tax["taxonomy_id"]) == v.tax["taxonomy_id"], "classification_taxonomy_mismatch")
    codes = strings(c.get("clusters", c.get("strategies")), "cluster codes", False)
    require(set(codes) <= valid, "invalid_cluster_codes")
    if "basis_sha256" in c:
        require(not c.get("branch_ids") or v.tax.get("constellations", {}).get("enabled", True),
                "rules_changed")
        require(c["basis_sha256"] == basis(v, codes, c.get("branch_ids", [])), "rules_changed")
    elif "rules_sha256" in c:
        require(c["rules_sha256"] == current(v), "rules_changed")
    disposition = c.get("disposition")
    require((disposition == "assigned" and codes) or (disposition == "common" and not codes),
            "classification_review_required")
    human = human_constraints(v, p)
    require(not human["manual"] or set(human["manual"]) == set(codes), "manual_priority")
    require(not set(codes).intersection(human["rejected"]), "manual_rejection")
    reviewed = c["reviewed"]
    string(reviewed.get("primary_reason"), "primary_reason")
    excerpts = strings(reviewed.get("literal_excerpt_support", []), "excerpts", False)
    refs = reviewed.get("fulltext_checks", [])
    require(isinstance(refs, list) and (refs or excerpts), "classification_evidence_missing")
    for text in excerpts:
        exact(p.raw, text)
    for ref in refs:
        require(ref["path"] == p.ft and ref["source_sha256"] == sha(v.text(p)), "fulltext_evidence_changed")
        require(check_text(v, p, ref)["line"] == ref["line"], "fulltext_quote_invalid")
    memberships = membership(v, p)
    bids = []
    for b, e in memberships:
        require(b["id"] not in bids and b["id"] not in human["rejected_branches"] and
                b["parent"] in codes and e["role"] == role(v, p, c.get("facets", {})), "branch_conflict")
        require(e.get("source_sha256") == p.digest and e.get("evidence_verified") is True and
                e["evidence"]["source"] == p.path, "branch_source_changed")
        exact(p.raw, e["evidence"]["quote"])
        bids.append(b["id"])
    require(sorted(c.get("branch_ids", bids)) == sorted(bids), "branch_membership_changed")
    if "rules_sha256" in c:
        support = reviewed["supports"]
        require({e["target"] for e in support} == (set(codes + bids) or {"common"}), "incomplete_evidence")
        for e in support:
            quotes = excerpts if e["source"] == "note" else [q["quote"] for q in refs]
            require(e["quote"] in quotes, "unverified_evidence")
    return codes


def inspect(v, p, reading_only=False):
    row = {**p.info(), "reasons": [], "status": "needs_review", "stage": "note_only"}
    try:
        v.unambiguous(p)
        if p.ft:
            raw = v.text(p)
            row["fulltext_sha256"] = sha(raw)
            row["stage"] = "fulltext"
        if checks(v, p):
            row["stage"] = "analyzed"
        if reading_only:
            require(row["stage"] == "analyzed", "No verified analysis block. Check the existing note manually.")
            source = p.fm.get("pdf_sha256") or p.fm.get("source_pdf_sha256")
            if source:
                pdf = v.read(p.fm["pdf_path"])
                require(pdf and sha(pdf) == source, "source_pdf_changed")
                row["original_verified"] = True
            row["status"] = "reviewed"
            return row
        row["human"] = human_constraints(v, p)
        c = record(v, p)
        if c is not None:
            row["disposition"] = c.get("disposition")
        row["clusters"] = verify_record(v, p, c)
        row["branches"] = [b["id"] for b, _ in membership(v, p)]
        row["status"] = "reviewed"
    except (ValueError, KeyError, AttributeError, TypeError, OSError) as e:
        row["reasons"].append(safe_error(e))
    return row


def audit(v, papers, action, receipt=False, stage="classification"):
    rows = [inspect(v, p, stage == "reading") for p in papers]
    issues = []
    if stage == "classification":
        try:
            if v.tax:
                validate_rules(v.tax, v.catalog)
            all_ids = {p.id for p in v.papers()}
            for b in v.catalog["branches"]:
                for entry in b["members"]:
                    if entry["id"] not in all_ids:
                        issues.append(f"Orphan member {entry['id']} in {b['id']}")
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            issues.append(safe_error(e))
    pending = []
    stats = Counter()
    for row in rows:
        if row["status"] != "reviewed":
            reason = " ".join(row["reasons"])
            state = ("missing" if "classification_missing" in reason else
                     "stale" if "changed" in reason else "needs_source_check")
            stats[state] += 1
            row["queue_state"] = state
            pending.append(row)
        if receipt:
            v.set_json(f"{v.store}/{stage}-intake/{row['id']}.json", row)
    result = {"checked_stage": stage, "verified_analyses": sum(r["stage"] == "analyzed" and
              (stage != "reading" or r["status"] == "reviewed") for r in rows),
              "total": len(rows), "ready": len(rows) - len(pending), "pending_count": len(pending),
              "missing": stats["missing"], "stale": stats["stale"],
              "needs_source_check": stats["needs_source_check"], "issues": issues,
              "rules_sha256": current(v), "items": pending if action == "queue" else rows}
    if action == "survey":
        result.update({"paths": v.paths, "plugin_topic": v.topic, "taxonomy": v.tax,
                       "branches": definitions(v.catalog), "base_sha256": current(v),
                       "next": "use_current_rules" if v.tax else "discuss_first_taxonomy"})
    if action == "validate":
        result["status"] = "ok" if rows and not pending and not issues else "needs_review"
        if stage == "classification" and not v.tax and rows and len(pending) == stats["missing"]:
            result["status"] = "awaiting_taxonomy"
            result["next"] = "validate --stage reading, then discuss a taxonomy"
    return result
