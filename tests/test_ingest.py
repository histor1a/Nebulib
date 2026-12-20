"""End-to-end checks on generated PDFs and synthetic vaults. No user configuration."""
import contextlib
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, DecodedStreamObject, NameObject

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills/nebulib-ingest"
sys.path.insert(0, str(SKILL / "scripts"))
import core
import nebulib_cli
from core import Vault, Problem, dump, front, header, load, sha
from rules import current


def pdf(path, *pages):
    writer = PdfWriter()
    for lines in pages:
        page = writer.add_blank_page(width=780, height=840)
        font = DictionaryObject({NameObject("/Type"): NameObject("/Font"),
                                 NameObject("/Subtype"): NameObject("/Type1"),
                                 NameObject("/BaseFont"): NameObject("/Helvetica")})
        fonts = DictionaryObject({NameObject("/F1"): font})
        page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): fonts})
        commands = ["BT /F1 10 Tf 18 TL 30 800 Td"]
        for line in lines:
            commands.append("<" + line.encode("ascii").hex() + "> Tj T*")
        stream = DecodedStreamObject()
        stream.set_data(("\n".join(commands) + "\nET").encode())
        page[NameObject("/Contents")] = writer._add_object(stream)
    writer.write(path)
    return path


def hashes(root):
    return {p.relative_to(root).as_posix(): sha(p.read_bytes()) for p in root.rglob("*") if p.is_file()}


def example(name):
    return load(SKILL / f"assets/{name}.json")


def make_source(path, claim=None, refs=None):
    return pdf(path, ["Synthetic paper on urban comfort",
                      "We compared shaded and sunny points along 12 street segments at noon on one day.",
                      claim or example("analysis")["findings"][0]["quote"],
                      "Pavement materials varied.", "References", *(refs or ["No external citations."])])


class Ingestion(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name).resolve()
        self.vault = self.root / "Study space 中文"
        self.vault.mkdir()
        self.store = self.vault / "nebulib-data"
        self.source = make_source(self.root / "synthetic article.pdf")
        self.meta = self.file("metadata", example("metadata"))

    def file(self, name, data):
        dest = self.root / (name + ".json")
        dest.write_bytes(dump(data))
        return dest

    def execute(self, op, *args, fail=False):
        command = nebulib_cli.parser().parse_args([op, "--vault", str(self.vault), *map(str, args)])
        before = hashes(self.vault)
        if fail:
            with self.assertRaises((Problem, ValueError, OSError)):
                nebulib_cli.run(command)
            self.assertEqual(before, hashes(self.vault))
            return
        result = nebulib_cli.run(command)
        if "--apply" not in args:
            self.assertEqual(before, hashes(self.vault))
        return result

    def extract(self, source=None, **kwargs):
        flags = ["--pdf", source or self.source]
        if not source:
            flags += ["--metadata", self.meta]
        return self.execute("ingest", *flags, "--apply", **kwargs)

    def test_chinese_headings(self):
        p = self.extract()
        self.execute("analyze", "--language", "zh", "--input", self.analysis(p), "--apply")
        self.assertIn("## 研究结论", (self.vault / p["note_path"]).read_text("utf8"))

    def analysis(self, data, claim=None, **kwargs):
        spec = example("analysis")
        if claim:
            spec["findings"][0]["quote"] = claim
        for key in ("id", "fulltext_sha256", "note_sha256"):
            spec[key] = data[key]
        spec.update(kwargs)
        return self.file("analysis", spec)

    def complete(self):
        data = self.extract()
        return self.execute("analyze", "--input", self.analysis(data), "--apply")

    def plan(self, proposal=None):
        draft = proposal or example("proposal")
        draft["base_sha256"] = current(Vault(self.vault))
        return self.file("proposal", draft)

    def approve(self, plan=None):
        file = plan or self.plan()
        receipt = self.execute("wizard", "--proposal", file)
        return self.execute("wizard", "--proposal", file, "--accept", receipt["approval_token"], "--apply")

    def decision(self, p):
        spec = example("decision")
        spec.update({k: p[k] for k in ["id", "note_sha256", "fulltext_sha256"]})
        spec["rules_sha256"] = current(Vault(self.vault))
        return spec

    def test_fresh_vault_through_incremental_admission(self):
        dry = self.execute("ingest", "--pdf", self.source)
        self.assertEqual(len(dry["changes"]), 3)
        p = self.extract()
        self.assertEqual(p["id"], sha(sha(self.source.read_bytes()).encode())[:24])
        self.assertFalse((self.store / "taxonomy.v1.json").exists())
        self.assertEqual(self.extract()["changes"], [])
        body = self.execute("read", "--key", p["id"], "--limit", 2)
        self.assertIsNotNone(body["next_start"])
        analysis = self.analysis(p)
        done = self.execute("analyze", "--input", analysis, "--apply")
        self.assertEqual(done["classification"]["next"], "wizard")
        self.assertEqual(self.execute("analyze", "--input", analysis, "--apply")["changes"], [])
        note = self.vault / p["note_path"]
        self.assertIn("## Findings", note.read_text("utf8"))
        self.assertNotIn(str(self.root), note.read_text("utf8"))
        self.assertEqual(self.execute("queue")["missing"], 1)
        plan = self.plan()
        preview = self.execute("wizard", "--proposal", plan)
        self.assertEqual(preview["trial_counts"], {"SHADE": 1, "TRAVEL": None})
        self.assertEqual(preview["branch_counts"], {"SHADE.streets": 1})
        self.execute("wizard", "--proposal", plan, "--apply", fail=True)
        self.approve(plan)
        self.assertEqual(self.execute("queue")["pending_count"], 1)
        self.execute("auto", "--apply", fail=True)
        first = self.execute("auto", "--all", "--apply")["items"][0]
        self.assertEqual(first["branches"], ["SHADE.streets"])
        self.assertEqual(self.execute("validate")["status"], "ok")
        second = make_source(self.root / "new.pdf", refs=["1. https://doi.org/10.1000/nebulib.example.shade."])
        next_item = self.extract(second)
        outcome = self.execute("analyze", "--input", self.analysis(next_item), "--apply")
        self.assertEqual(outcome["classification"]["clusters"], ["SHADE"])
        self.assertEqual(outcome["enrichment"]["targets"], [p["id"]])
        self.assertEqual(self.execute("validate")["ready"], 2)
        self.assertEqual(self.execute("auto", "--all", "--apply")["changes"], [])
        self.assertEqual(self.execute("enrich", "--all", "--apply")["changes"], [])
        members = load(self.store / "constellations/v1.json")["branches"][0]["members"]
        self.assertEqual(len(members), 2)

    def test_real_cli_readonly_and_demo_validation(self):
        for folder, expected in [(ROOT / "examples/demo-vault", 0), (self.vault, 2)]:
            cmd = [sys.executable, "-B", str(SKILL / "scripts/nebulib_cli.py"), "validate", "--vault", str(folder)]
            test = subprocess.run(cmd, cwd=self.root, capture_output=True, timeout=25)
            self.assertEqual(test.returncode, expected, (test.stdout, test.stderr))
            self.assertEqual(json.loads(test.stdout)["ready"], 10 if expected == 0 else 0)
        self.execute("validate", "--key", "DOESNOTEXIST", fail=True)
        shutil.copytree(ROOT / "examples/demo-vault", self.vault, dirs_exist_ok=True)
        result = self.execute("enrich", "--key", "DEMO0003")
        self.assertEqual(result["items"][0]["references"], 2)

    def test_adopt_right_click_note_and_keep_user_work(self):
        raw = self.source.read_bytes()
        dest = self.vault / "Library.pdf"
        dest.write_bytes(raw)
        digest = sha(raw)
        folder = self.vault / "literature"
        folder.mkdir()
        note = folder / f"pdf-{digest[:24]}.md"
        note.write_bytes(header({"title": "My title", "pdf_path": dest.name, "pdf_sha256": digest,
                                 "author": "", "year": "", "doi": "", "created": "2024-03-01"})
                         + "## 阅读笔记\r\n\r\nKeep my observations.\r\n".encode())
        original = note.read_bytes()
        p = self.complete()
        self.assertEqual(len(list(folder.glob("*.md"))), 1)
        self.assertEqual(p["note_path"], note.relative_to(self.vault).as_posix())
        self.assertEqual(p["title"], "My title")
        self.assertEqual(front(note.read_bytes())["doi"], example("metadata")["doi"])
        self.assertIn(b"Keep my observations.\r\n", note.read_bytes())
        self.assertEqual((self.store / "ingest-history" / (sha(original) + ".bak")).read_bytes(), original)
        self.assertEqual(dest.read_bytes(), raw)
        self.assertEqual(self.execute("ingest", "--pdf", dest, "--apply")["changes"], [])

    def test_invalid_and_incomplete_pdf_fail_closed(self):
        self.source.write_bytes(b"not a PDF")
        self.extract(fail=True)
        pdf(self.source, ["An image would appear on the next page."], [])
        self.extract(fail=True)
        text = self.root / "verified.txt"
        text.write_text("Verified text from both pages.\n~~~\n# Synthetic section", "utf8")
        p = self.execute("ingest", "--pdf", self.source, "--text", text, "--apply")
        self.assertIsNone(p["pdf_pages"])
        self.assertIn("~~~~text", (self.vault / p["fulltext_path"]).read_text("utf8"))


    def test_approval_invalidated_by_source_or_proposal_change(self):
        p = self.complete()
        file = self.plan()
        token = self.execute("wizard", "--proposal", file)["approval_token"]
        self.file("proposal", {**load(file), "research_topic": "Rewritten topic"})
        self.execute("wizard", "--proposal", file, "--accept", token, "--apply", fail=True)
        file = self.plan()
        with (self.vault / p["note_path"]).open("ab") as stream:
            stream.write(b"\nChanged after preview\n")
        self.execute("wizard", "--proposal", file, "--accept", token, "--apply", fail=True)
        self.assertFalse((self.store / "taxonomy.v1.json").exists())

    def test_unknown_or_overlapping_codes_and_preserve_old_taxonomy(self):
        self.approve()
        file = self.plan()
        for key, bad in [
            ("clusters", []),
            ("clusters", example("proposal")["clusters"][:1]),
            ("clusters", example("proposal")["clusters"] * 2),
            ("branches", [{"id": "X.invalid", "parent": "Y"}]),
            ("branches", []),
            ("taxonomy_id", "hijack"),
        ]:
            proposal = {**example("proposal"), "base_sha256": current(Vault(self.vault)), key: bad}
            self.execute("wizard", "--proposal", self.file("bad", proposal), fail=True)
        self.assertEqual(self.approve(file)["changes"], [])

    def test_agent_decision_evidence_conflicts_and_review(self):
        p = self.complete()
        self.approve()
        decision = self.decision(p)
        bad_fields = [
            {"rules_sha256": "f"*64},
            {"note_sha256": "0"*64},
            {"fulltext_sha256": "1"*64},
            {"assignments": [{"code": "UNKNOWN", "quote": "Unsupported"}]},
            {"assignments": [dict(decision["assignments"][0], line=1)]},
            {"assignments": [{"code": "SHADE", "quote": "Fake proof"}]},
            {"branches": [{"id": "SHADE.fake", "quote": "None"}]},
            {"branches": [dict(decision["branches"][0], quote="Pavement materials varied.")]},
            {"facets": {"undeclared": ["value"]}},
            {"disposition": "common"},
            {"reason": " "},
        ]
        for update in bad_fields:
            with self.subTest(update=update):
                self.execute("classify", "--input", self.file("bad", {**decision, **update}), "--apply", fail=True)
        file = self.file("decision", decision)
        result = self.execute("classify", "--input", file, "--apply")
        self.assertEqual(result["branches"], ["SHADE.streets"])
        self.assertEqual(self.execute("classify", "--input", file, "--apply")["changes"], [])
        self.assertEqual(self.execute("validate")["ready"], 1)
        self.assertEqual(self.execute("validate", "--key", p["id"], "--write-receipt", "--apply")["status"], "ok")
        changed = self.file("change", {**decision, "reason": "Updated", "branches": []})
        self.execute("classify", "--input", changed, "--apply", fail=True)
        self.execute("classify", "--input", changed, "--replace", "--apply")
        self.assertEqual(load(self.store / "constellations/v1.json")["branches"][0]["members"], [])

    def test_pending_common_and_note_only(self):
        self.approve()
        self.vault.joinpath("literature").mkdir()
        self.vault.joinpath("literature/n.md").write_bytes(header({"author": "A. Author"}) +
            b"All three groups used the same framework for interpreting the measurements.\n")
        info = self.execute("survey")["items"][0]
        base = {"id": info["id"], "note_sha256": info["note_sha256"], "rules_sha256": current(Vault(self.vault))}
        self.execute("classify", "--input", self.file("spec", {**base, "disposition": "needs_source_check",
                     "reason": "Insufficient evidence"}), "--apply")
        self.assertEqual(self.execute("validate")["status"], "needs_review")
        self.assertEqual(self.execute("auto", "--all", "--apply")["changes"], [])
        decision = {**base, "disposition": "common", "reason": "Cross-cutting framework",
                    "evidence": {"source": "note", "quote": "All three groups used the same framework"}}
        self.execute("classify", "--input", self.file("spec", decision), "--apply")
        self.assertEqual(self.execute("validate")["status"], "ok")
        self.assertEqual(load(self.store / f"classification-v4/{info['id']}.json")["reviewed"]["confidence"], "provisional")

    def test_stale_note_text_catalog_and_rules(self):
        self.approve()
        p = self.complete()
        for file in (self.vault / p["note_path"], self.vault / p["fulltext_path"]):
            raw = file.read_bytes()
            file.write_bytes(raw + b"\nappend\n")
            self.assertEqual(self.execute("queue")["stale"], 1)
            self.assertEqual(self.execute("auto", "--all", "--apply")["changes"], [])
            file.write_bytes(raw)
        catalog = self.store / "constellations/v1.json"
        data = load(catalog)
        data["branches"][0]["members"][0]["source_sha256"] = "a"*64
        catalog.write_bytes(dump(data))
        self.assertEqual(self.execute("queue")["stale"], 1)
        data["branches"][0]["members"][0]["source_sha256"] = p["note_sha256"]
        catalog.write_bytes(dump(data))
        spec = example("proposal")
        spec["clusters"][0]["include_criteria"] = ["Stricter boundary"]
        self.approve(self.plan(spec))
        self.assertEqual(self.execute("queue")["items"][0]["reasons"], ["rules_changed"])

    def test_human_priority_and_manual_note_preservation(self):
        p = self.complete()
        self.approve()
        human = self.store / (p["id"] + ".md")
        for state in [{"human": {"clusters": ["TRAVEL"]}}, {"rejected": {"clusters": ["SHADE"]}},
                      {"rejected": {"constellations": ["SHADE.streets"]}}]:
            human.write_bytes(header({**state, "memos": ["Keep this text"]}))
            self.assertEqual(self.execute("auto", "--all", "--apply")["changes"], [])
            self.execute("classify", "--input", self.file("decision", self.decision(p)), "--apply", fail=True)
        note = self.vault / p["note_path"]
        note.write_bytes(note.read_bytes().replace(b"**1.**", b"**human edit**"))
        updated = self.execute("read", "--key", p["id"])
        self.execute("analyze", "--input", self.analysis(updated), "--revise", "--apply", fail=True)

    def test_paired_facet_and_review_role(self):
        result = self.complete()
        draft = example("proposal")
        draft["custom_facets"].append({"key": "design", "label": "Paired", "kind": "paired",
                                        "subfields": [{"key": "method", "label": "Method"},
                                                      {"key": "sites", "label": "Sites", "multi": True}]})
        self.approve(self.plan(draft))
        d = self.decision(result)
        d["facets"]["paper_type"] = ["综述"]
        d["paired_facets"] = {"design": [{"method": "survey", "sites": ["A", "B"]}]}
        self.execute("classify", "--input", self.file("decision", d), "--apply")
        row = load(self.store / f"classification-v4/{result['id']}.json")
        self.assertEqual(row["reviewed"]["paired_facets"], d["paired_facets"])
        member = load(self.store / "constellations/v1.json")["branches"][0]["members"][0]
        self.assertEqual(member["role"], "coverage")

    def test_ambiguity_no_unreviewed_keyword_classification(self):
        self.approve()
        claim = "Tree shade did not reduce heat. The model reduced only surface temperature."
        p = self.extract(make_source(self.root / "neutral.pdf", claim))
        result = self.execute("analyze", "--input", self.analysis(p, claim), "--apply")
        self.assertEqual(result["classification"]["next"], "agent_review")
        self.assertEqual(self.execute("queue")["missing"], 1)

    def test_fabricated_ambiguous_or_bibliography_findings(self):
        claim = example("analysis")["findings"][0]["quote"]
        p = self.extract(pdf(self.root / "test.pdf", [claim, claim, "References", "A source only cited here."]))
        for value in [claim, "A source only cited here.", "Fabricated claim", "source_pdf_sha256"]:
            self.execute("analyze", "--input", self.analysis(p, value), "--apply", fail=True)
        payload = load(self.analysis(p))
        raw = (self.vault / p["fulltext_path"]).read_text("utf8")
        payload["findings"][0]["line"] = raw.splitlines().index(claim) + 1
        self.execute("analyze", "--input", self.file("spec", payload), "--apply")

    def test_conflicting_identity_and_unsafe_or_mismatched_paths(self):
        self.extract()
        self.extract(make_source(self.root / "different.pdf", "Another outcome."))
        self.execute("ingest", "--pdf", self.root / "different.pdf", "--metadata", self.meta,
                     "--apply", fail=True)
        for path in ["../escape", "/root", self.root.drive + "/private", ".obsidian", "literature/nested", "fulltext"]:
            self.execute("survey", "--paths", self.file("paths", {"nebulib_dir": path}), fail=True)
        settings = self.vault / ".obsidian/plugins/nebulib/data.json"
        settings.parent.mkdir(parents=True)
        settings.write_bytes(dump({"roots": ["Library Notes"], "nebulibDir": "map", "fulltextDir": "texts"}))
        p = self.extract()
        self.assertTrue(p["note_path"].startswith("Library Notes/"))
        self.assertTrue(p["fulltext_path"].startswith("texts/"))
        self.execute("survey", "--paths", self.file("paths", {"notes_roots": ["other"]}), fail=True)

    def test_corrupt_sidecar_never_falls_back_to_older_classification(self):
        self.approve()
        p = self.complete()
        c = self.store / "classification-v4" / (p["id"] + ".json")
        old = self.store / "classification-v3" / c.name
        old.parent.mkdir()
        old.write_bytes(dump({**load(c), "schema_version": 3}))
        c.write_text("bad json", "utf8")
        self.assertEqual(self.execute("validate")["ready"], 0)
        self.execute("auto", "--all", "--apply", fail=True)
        self.assertEqual(c.read_text("utf8"), "bad json")


    def test_semantic_trial_respects_unassessed_and_rejects_invalid_branches(self):
        p = self.extract()
        plan = example("proposal")
        for c in plan["clusters"] + plan["branches"]:
            c.pop("match", None)
        pending = self.execute("wizard", "--proposal", self.plan(plan))
        self.assertEqual(pending["unresolved"], 1)
        self.assertEqual(pending["unmatched"], 0)
        self.assertEqual(pending["branch_counts"], {"SHADE.streets": None})
        plan["sample"] = {p["id"]: {"clusters": ["SHADE", "TRAVEL"], "branches": ["SHADE.streets"]}}
        preview = self.execute("wizard", "--proposal", self.plan(plan))
        self.assertEqual(preview["branch_counts"], {"SHADE.streets": 1})
        self.assertEqual(preview["overlap"], 1)
        plan["sample"][p["id"]]["clusters"] = ["TRAVEL"]
        self.execute("wizard", "--proposal", self.plan(plan), fail=True)
        plan["sample"][p["id"]] = []
        preview = self.execute("wizard", "--proposal", self.plan(plan))
        self.assertEqual(preview["unmatched"], 1)
        self.assertEqual(preview["unresolved"], 0)

    def test_personal_zotero_database_readonly_and_duplicate_attachments(self):
        folder = self.root / "Sample library"
        folder.mkdir()
        db = folder / "zotero.sqlite"
        with contextlib.closing(sqlite3.connect(db)) as connection:
            connection.executescript("""
                CREATE TABLE items (itemID, libraryID, key);
                CREATE TABLE libraries (libraryID, type);
                CREATE TABLE deletedItems (itemID);
                CREATE TABLE fields (fieldID, fieldName);
                CREATE TABLE itemData (itemID, fieldID, valueID);
                CREATE TABLE itemDataValues (valueID, value);
                CREATE TABLE creators (creatorID, firstName, lastName);
                CREATE TABLE itemCreators (itemID, creatorID, orderIndex, creatorTypeID);
                CREATE TABLE creatorTypes (creatorTypeID, creatorType);
                CREATE TABLE itemAttachments (itemID, parentItemID, contentType, path);
                INSERT INTO libraries VALUES (1, 'user'),(2, 'group');
                INSERT INTO items VALUES (1,1,'ITEM0001'),(2,1,'FILE0001'),(3,1,'FILE0002'),
                    (4,1,'FILE0003'),(5,2,'ITEM0001');
                INSERT INTO deletedItems VALUES (4);
                INSERT INTO fields VALUES (1,'title'),(2,'date'),(3,'DOI');
                INSERT INTO itemData VALUES (1,1,1),(1,2,2),(1,3,3);
                INSERT INTO itemDataValues VALUES (1,'A sample'),(2,'2023-04-04'),(3,'10.1000/Example');
                INSERT INTO creators VALUES (1,'A.','Author'),(2,'B.','Editor');
                INSERT INTO creatorTypes VALUES (1,'author'),(2,'editor');
                INSERT INTO itemCreators VALUES (1,1,1,1),(1,2,2,2);
                INSERT INTO itemAttachments VALUES
                    (2,1,'application/pdf','storage:example.pdf'),
                    (3,1,'application/pdf','storage:another.pdf'),
                    (4,1,'application/pdf','storage:deleted.pdf');
            """)
        file = folder / "storage/FILE0001/example.pdf"
        file.parent.mkdir(parents=True)
        shutil.copyfile(self.source, file)
        before = hashes(folder)
        cmd = ["--zotero-dir", folder, "--parent", "ITEM0001", "--apply"]
        self.execute("ingest", *cmd, fail=True)
        self.execute("ingest", *cmd, "--attachment", "FILE0003", fail=True)
        result = self.execute("ingest", *cmd, "--attachment", "FILE0001")
        self.assertEqual(hashes(folder), before)
        self.assertEqual(result["id"], sha(b"ITEM0001")[:24])
        fm = front((self.vault / result["note_path"]).read_bytes())
        self.assertEqual((fm["author"], fm["year"], fm["doi"]), ("A. Author", "2023", "10.1000/example"))
        self.assertEqual(fm["pdf_key"], "FILE0001")
        self.assertNotIn("pdf_sha256", fm)
        self.assertEqual(self.extract(self.source)["changes"], [])

    def test_preflight_conflict_locks_and_recovery(self):
        v = Vault(self.vault)
        v.stage("literature/a.md", b"stage one")
        v.stage("literature/b.md", b"stage two")
        self.store.mkdir()
        (self.store / "ingest.lock").write_text("owned", "utf8")
        with self.assertRaises(Problem):
            v.commit()
        self.assertFalse((self.vault / "literature/a.md").exists())
        (self.store / "ingest.lock").unlink()
        write = core.write_file

        def interrupt(path, raw, expected):
            if path.name == "b.md":
                raise OSError("interrupted")
            write(path, raw, expected)

        with patch.object(core, "write_file", interrupt), self.assertRaises(OSError):
            v.commit()
        self.assertFalse((self.vault / "literature/a.md").exists())
        (self.vault / "literature/b.md").write_bytes(b"human")
        with self.assertRaises(Problem):
            v.commit()
        self.assertEqual((self.vault / "literature/b.md").read_bytes(), b"human")
        self.assertFalse((self.store / "ingest.lock").exists())

    def test_titles_and_doi_only_in_real_bibliographies(self):
        title = "An exact and very long title about street surface temperature"
        (self.vault / "literature").mkdir()
        (self.vault / "literature/t.md").write_bytes(header({"title": title, "doi": "10.1000/example"}))
        data = pdf(self.root / "test.pdf", ["A real looking phrase 10.1000/example", "References",
                                            "10.1000/example.3", "10.1000/example-extra",
                                            "Appendix", "10.1000/example"])
        item = self.extract(data)
        self.assertEqual(self.execute("enrich", "--key", item["id"])["items"][0]["references"], 0)
        match = self.extract(make_source(self.root / "title.pdf", refs=[title]))
        self.assertEqual(self.execute("enrich", "--key", match["id"])["items"][0]["references"], 1)


    def test_packaged_exercise_pdfs_and_separate_reading_gate(self):
        titles = ["Pulse cues in ensemble rehearsal", "Perceived timbre in short piano samples",
                  "Overtones in recorded violin tones"]
        ids = []
        for i, (file, name) in enumerate(zip(sorted((SKILL / "assets/samples").glob("*.pdf")), titles)):
            raw = file.read_bytes()
            self.assertNotIn(b"/JavaScript", raw)
            from pypdf import PdfReader
            text = PdfReader(file).pages[0].extract_text()
            self.assertIn("fictional", text)
            self.assertIn(name, text)
            identifier = text.split("10.1000/synth.", 1)[1].splitlines()[0].strip()
            meta = {"title": name, "doi": "10.1000/synth." + identifier}
            p = self.execute("ingest", "--pdf", file, "--metadata", self.file("meta", meta), "--apply")
            result = self.execute("enrich", "--key", p["id"])
            self.assertEqual(result["items"][0]["targets"], ids[-1:])
            ids.append(p["id"])
        self.assertEqual(len(ids), 3)
        self.assertEqual(self.execute("validate", "--stage", "reading")["ready"], 0)
        item = self.complete()
        self.assertEqual(self.execute("validate")["status"], "awaiting_taxonomy")
        self.assertEqual(self.execute("validate", "--stage", "reading", "--key", item["id"])["status"], "ok")
        path = front((self.vault / item["note_path"]).read_bytes())["pdf_path"]
        (self.vault / path).write_bytes(b"replaced")
        self.assertEqual(self.execute("validate", "--stage", "reading", "--key", item["id"])["ready"], 0)


    def test_visual_changes_and_new_category_keep_old_assignments_valid(self):
        self.approve()
        p = self.complete()
        draft = example("proposal")
        draft["clusters"][0].update(color="#0f2812", label="Tree shade")
        draft["clusters"][1]["include_criteria"] = ["An unrelated change"]
        draft["clusters"].append({**draft["clusters"][1], "code": "NEW", "label": "Extra"})
        self.approve(self.plan(draft))
        self.assertEqual(self.execute("queue")["pending_count"], 0)
        self.assertEqual(self.execute("auto", "--key", p["id"], "--apply")["changes"], [])
        draft["branches"][0]["exclude"] = "Changed boundary"
        self.approve(self.plan(draft))
        self.assertEqual(self.execute("queue")["stale"], 1)

    @unittest.skipUnless(shutil.which("node"), "Optional JavaScript runtime unavailable")
    def test_plugin_accepts_python_decision_and_detects_rule_drift(self):
        self.approve()
        result = self.complete()
        js = """
        const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
        const entry={exports:{}};
        vm.runInNewContext(fs.readFileSync('src/main.js','utf8'), {
         module:entry,require:n=>n==='obsidian'?{Plugin:class{},ItemView:class{}}:
          n.startsWith('./')?{}:require(n)
        });
        const plugin=new entry.exports(), root=process.argv[1]+'/', id=process.argv[2];
        const json=path=>JSON.parse(fs.readFileSync(root+'nebulib-data/'+path,'utf8'));
        plugin.app={vault:{getAbstractFileByPath:path=>({path}),read:f=>fs.readFileSync(root+f.path,'utf8')}};
        const classification=json('classification-v4/'+id+'.json');
        const n={classification,fulltext_available:true,fulltext_path:'fulltext/'+id+'.md',state:{}};
        const taxonomy=json('taxonomy.v1.json'), catalog=json('constellations/v1.json');
        (async()=>{
         await plugin.checkSkillEvidence(n,taxonomy,catalog);
         assert.ok(!n.classification.stale);
         taxonomy.clusters[1].label='Unrelated change';
         await plugin.checkSkillEvidence(n,taxonomy,catalog);
         assert.ok(!n.classification.stale);
         taxonomy.clusters[0].exclude_criteria=['Different standard'];
         await plugin.checkSkillEvidence(n,taxonomy,catalog);
         assert.ok(n.classification.stale);
        })().catch(e=>{console.error(e);process.exitCode=1;});
        """
        out = subprocess.run(["node", "-e", js, str(self.vault), result["id"]],
                             cwd=ROOT, timeout=20, capture_output=True)
        self.assertEqual(out.returncode, 0, out.stderr)
