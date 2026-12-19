"""The dialog belongs to the agent. Only a reviewed proposal can change the vault rules."""
from __future__ import annotations

import re
import unicodedata
from collections import Counter

from core import safe_error, fingerprint, require, string, sha
from ingest import check_text, exact

RESERVED = {"__proto__", "prototype", "constructor", "__common__", "__unclassified__"}
FACETS = {"themes", "routes", "objects", "endpoints", "paper_type", "publication_format",
          "uses", "teams", "sources", "topics", "status", "scope"}


def definitions(catalog):
    return [{k: v for k, v in branch.items() if k != "members"}
            for branch in catalog["branches"]]


def rules_hash(tax, catalog):
    return fingerprint({"taxonomy": tax, "branches": definitions(catalog)})


def basis(v, codes, branches):
    # Hash only criteria used for this decision. Changes in labels, colors or unrelated
    # branches should not send an entire library back to review. Synced with plugin/main.js.
    clusters = {c["code"]: c for c in v.tax["clusters"]}
    catalog = {b["id"]: b for b in v.catalog["branches"]}

    def take(d, keys):
        return {k: d.get(k) for k in keys}

    return fingerprint({
        "id": v.tax["taxonomy_id"],
        "checklist": v.tax.get("review_checklist", []),
        "clusters": [take(clusters[c], ("code", "description", "include_criteria", "exclude_criteria", "match"))
                     for c in sorted(codes)],
        "branches": [take(catalog[b], ("id", "parent", "definition", "include", "exclude", "match"))
                     for b in sorted(branches)],
    })


def current(v):
    return rules_hash(v.tax, v.catalog)


def strings(values, field, required=True):
    require(isinstance(values, list) and (values or not required), f"Expected a list for {field}")
    for value in values:
        require(string(value, field) == value, f"Remove extra whitespace in {field}")
    require(len(set(values)) == len(values), f"Duplicates in {field}")
    return values


def valid_match(rule):
    if "match" not in rule:
        return
    match = rule["match"]
    require(isinstance(match, dict) and set(match) <= {"all", "any", "exclude"},
            "match accepts all, any and exclude")
    must = strings(match.get("all"), "match.all")
    strings(match.get("any", []), "match.any", False)
    strings(match.get("exclude", []), "match.exclude", False)
    require(len({norm(s) for s in must}) >= 2 and all(len(norm(s)) >= 2 for s in must),
            "Require two distinct, specific signals for automatic rules")


def validate_rules(tax, catalog):
    require(tax and tax.get("schema_version") == 1, "No active taxonomy. Run the wizard first.")
    string(tax.get("taxonomy_id"), "taxonomy_id")
    clusters = tax.get("clusters")
    require(isinstance(clusters, list) and clusters, "Define at least one cluster")
    codes = set()
    for c in clusters:
        code = string(c.get("code"), "cluster code")
        require(code == c["code"], "Remove whitespace around cluster code")
        require(code not in RESERVED and re.fullmatch(r"[A-Za-z0-9_-]+", code)
                and code not in codes, "Invalid or duplicate cluster code")
        codes.add(code)
        for key in ("label", "description"):
            string(c.get(key), key)
        for k in ("include_criteria", "exclude_criteria"):
            strings(c.get(k), k)
        require(re.fullmatch(r"#[0-9a-fA-F]{6}", c.get("color", "")), "Invalid color")
        valid_match(c)
    paths = set()
    for branch in catalog["branches"]:
        key = string(branch.get("id"), "branch ID")
        parent = branch.get("parent")
        require(parent in codes and re.fullmatch(re.escape(parent) + r"\.[a-z0-9-]+", key)
                and key not in paths, "Invalid or duplicate branch")
        for k in ("label", "definition", "include", "exclude"):
            string(branch.get(k), k)
        require(isinstance(branch.get("members"), list), "Invalid branch members")
        paths.add(key)
        valid_match(branch)
    used = FACETS | RESERVED | {"manual_tags", "clusters", "tags", "disposition", "confidence"}
    for facet in tax.get("custom_facets", []):
        key = string(facet.get("key"), "facet key")
        require(key not in used and re.fullmatch("[A-Za-z][A-Za-z0-9_]*", key), "Invalid facet key")
        used.add(key)
        string(facet.get("label"), "facet label")
        require(facet.get("kind") in ("scalar", "paired"), "Expected scalar or paired facet")
        if facet["kind"] == "paired":
            subs = facet.get("subfields", [])
            require(len(subs) >= 2, "Paired facets require at least two subfields")
            strings([sub.get("key") for sub in subs], "paired keys")
            for sub in subs:
                string(sub.get("label"), "paired label")
                require(sub["key"] not in RESERVED, "Reserved paired key")
        elif "values" in facet:
            strings(facet["values"], "facet values", False)
    return codes


def proposal(v, proposed):
    require(proposed.get("base_sha256") == current(v), "Rules changed or missing base_sha256. Run survey.")
    allowed = {"base_sha256", "research_topic", "taxonomy_id", "clusters", "branches",
               "custom_facets", "review_checklist", "sample"}
    require(not set(proposed) - allowed, "Unknown proposal fields")
    tax = {"schema_version": 1, "paths": v.paths,
           "constellations": {"enabled": True, "catalog_path": "constellations/v1.json"},
           "custom_facets": [], "mapped_manual_tags": [], "review_checklist": [],
           "dispositions": {"assigned": "已归属星团", "common": "基础与共性", "needs_source_check": "待核归属"},
           "confidence_labels": {"confirmed": "证据已核实", "provisional": "暂定归属", "stale": "源笔记已变化"},
           **(v.tax or {})}
    for k in allowed - {"base_sha256", "branches", "sample"}:
        if k in proposed:
            tax[k] = proposed[k]
    string(tax.get("research_topic"), "research_topic")
    require(len(tax["research_topic"]) <= 80, "Research topic too long")
    strings(tax["review_checklist"], "review_checklist", False)
    require(not v.tax or tax["taxonomy_id"] == v.tax.get("taxonomy_id"), "Keep the existing taxonomy ID")
    old = {b["id"]: b for b in v.catalog["branches"]}
    branches = []
    for d in proposed.get("branches", definitions(v.catalog)):
        require("members" not in d, "Do not put members in a rule proposal")
        branches.append({**d, "members": old.get(d["id"], {}).get("members", [])})
    catalog = {**v.catalog, "branches": branches}
    codes = validate_rules(tax, catalog)
    require(not branches or tax["constellations"].get("enabled", True), "Constellations disabled")
    require({c["code"] for c in (v.tax or {}).get("clusters", [])} <= codes,
            "Removing or renaming stable codes needs a separate migration")
    require(set(old) <= {b["id"] for b in branches}, "Preserve existing branches and their members")
    return tax, catalog


def norm(text):
    return unicodedata.normalize("NFKC", text).casefold().strip()


def contains(text, phrase):
    word = norm(phrase)
    if re.fullmatch(r"[a-z0-9][a-z0-9 ._-]*[a-z0-9]", word):
        return bool(re.search(r"(?<![a-z0-9])" + re.escape(word) + r"(?![a-z0-9])", text))
    return word in text


def match(rule, quotes):
    m = rule.get("match")
    if not m or any(contains(norm(q["quote"]), term) for term in m.get("exclude", []) for q in quotes):
        return None
    for q in quotes:
        sentence = norm(q["quote"])
        if all(contains(sentence, term) for term in m["all"]) and (
                not m.get("any") or any(contains(sentence, term) for term in m["any"])):
            return q
    return None


def checks(v, p):
    data = v.json(f"{v.store}/analyses/{p.id}.json")
    if not data:
        return []
    require(data.get("id") == p.id and data.get("note_sha256") == p.digest,
            "Analysis note changed")
    require(data["analysis"]["fulltext_sha256"] == sha(v.text(p)), "Full text changed")
    for c in data["checks"]:
        require(check_text(v, p, c) == c, "Analysis proof changed")
        exact(p.raw, c["quote"])
    return data["checks"]


def suggestions(v, p, tax, catalog, quotes=None):
    if quotes is None:
        quotes = checks(v, p)
    hits, branches = {}, {}
    for rule in tax["clusters"]:
        hit = match(rule, quotes)
        if hit:
            hits[rule["code"]] = hit
    if tax.get("constellations", {}).get("enabled", True):
        for b in catalog["branches"]:
            hit = match(b, quotes) if b["parent"] in hits else None
            if hit:
                branches[b["id"]] = hit
    return hits, branches


def human_constraints(v, p):
    state = v.human(p)
    h, r = state.get("human", {}), state.get("rejected", {})
    return {"manual": h.get("clusters") or h.get("strategies") or [],
            "rejected": list(dict.fromkeys(r.get("clusters", []) + r.get("strategies", []))),
            "rejected_branches": r.get("constellations", []),
            "paper_type": h.get("paper_type", [])}


def wizard(v, proposed, accept=None, apply=False):
    tax, catalog = proposal(v, proposed)
    sample = proposed.get("sample", {})
    require(isinstance(sample, dict), "sample maps paper IDs to candidate group codes")
    counts, bcounts, examples = Counter(), Counter(), []
    papers = v.papers()
    codes = {c["code"] for c in tax["clusters"]}
    require(set(sample) <= {p.id for p in papers}, "Unknown paper in trial assignments")
    changes = []
    prior = {c["code"]: c for c in (v.tax or {}).get("clusters", [])}
    for c in tax["clusters"]:
        if prior.get(c["code"]) != c:
            changes.append(c["code"])
    manual_codes = set()
    parents = {b["id"]: b["parent"] for b in catalog["branches"]}
    checked, checked_branches = Counter(), Counter()
    for p in papers:
        restrictions = human_constraints(v, p)
        manual_codes.update(restrictions["manual"])
        status = "not_assessed"
        assessed, branch_assessed = set(), set()
        trial, branches = [], []
        try:
            evidence = checks(v, p)
            if evidence:
                hits, matched = suggestions(v, p, tax, catalog, evidence)
                trial, branches = list(hits), list(matched)
                assessed = {c["code"] for c in tax["clusters"] if c.get("match")}
                if assessed:
                    status = "rule_preview"
                branch_assessed = {b["id"] for b in catalog["branches"]
                                   if b["parent"] in hits and b.get("match")}
        except ValueError as exc:
            status = safe_error(exc)
        if p.id in sample:
            entry = sample[p.id]
            if isinstance(entry, list):
                entry = {"clusters": entry}
            require(isinstance(entry, dict) and set(entry) <= {"clusters", "branches"},
                    "Use clusters and optionally branches for each trial")
            trial = strings(entry.get("clusters"), "sample codes", False)
            require(set(trial) <= codes, "Unknown trial code")
            assessed = codes
            status = "agent_preview"
            if "branches" in entry:
                branches = strings(entry["branches"], "trial branches", False)
                require(all(parents.get(b) in trial for b in branches), "Unknown or unrelated trial branch")
                branch_assessed = {k for k, parent in parents.items() if parent in trial}
        if restrictions["manual"]:
            trial, status, assessed = restrictions["manual"], "manual", codes
        trial = [c for c in trial if c not in restrictions["rejected"]]
        group = [b for b in branches if parents[b] in trial and b not in restrictions["rejected_branches"]]
        counts.update(trial)
        bcounts.update(group)
        checked.update(assessed)
        checked_branches.update(b for b in branch_assessed if parents[b] in trial)
        examples.append({"id": p.id, "title": p.info()["title"], "trial": trial,
                         "branches": group, "basis": status, "assessed": sorted(assessed),
                         "unassessed_branches": sorted(b for b in parents
                                                       if parents[b] in trial and b not in branch_assessed)})
    require(not manual_codes - codes, "Retain manually used codes")
    token = fingerprint([current(v), tax, definitions(catalog), examples, sample,
                         sorted((p.id, p.digest) for p in papers)])
    if apply:
        require(accept == token, "Preview again and supply the approved --accept token")
        if catalog["branches"] or v.read(v.cat_path) is not None:
            v.set_json(v.cat_path, catalog)
        v.set_json(v.tax_path, tax)
    return {"status": "approved" if apply else "preview_only", "approval_token": token,
            "new_rules_sha256": rules_hash(tax, catalog), "changed_clusters": changes,
            "trial_counts": {k: counts[k] if checked[k] else None for k in sorted(codes)},
            "branch_counts": {k: bcounts[k] if checked_branches[k] else None for k in parents},
            "assessed_counts": dict(checked), "assessed_branch_counts": dict(checked_branches),
            "overlap": sum(len(r["trial"]) > 1 for r in examples),
            "unmatched": sum(not r["trial"] and set(r["assessed"]) == codes for r in examples),
            "unresolved": sum(not r["trial"] and set(r["assessed"]) != codes for r in examples),
            "papers": examples,
            "note": "Trial assignments are never published. Re-evaluate evidence after approval."}
