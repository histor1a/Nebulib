"""Synthetic, offline acceptance tests for the public skill packages."""
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zipfile

from tools.skill_package import BASE, package

sys.path[:0] = [str(BASE / "skills/nebulib-ingest/scripts"), str(BASE / "skills/variants/nutstore/scripts")]
import zotero_check as z
import nutstore_check as dav


class Distribution(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.raw = (BASE / "skills/nebulib-ingest/assets/samples/01-rhythm.pdf").read_bytes()
        pdf = self.root / "storage/BBBB2222/sample.pdf"
        pdf.parent.mkdir(parents=True)
        pdf.write_bytes(self.raw)
        db = sqlite3.connect(self.root / "zotero.sqlite")
        db.executescript("""
        CREATE TABLE items(itemID,libraryID,key);
        INSERT INTO items VALUES (1,1,'AAAA1111'), (2,1,'BBBB2222');
        CREATE TABLE libraries(libraryID,type);
        INSERT INTO libraries VALUES (1,'user');
        CREATE TABLE deletedItems(itemID);
        CREATE TABLE itemAttachments(itemID,parentItemID,contentType,path);
        INSERT INTO itemAttachments VALUES (2,1,'application/pdf','storage:sample.pdf');
        CREATE TABLE itemData(itemID,fieldID,valueID);
        CREATE TABLE fields(fieldID,fieldName);
        CREATE TABLE itemDataValues(valueID,value);
        INSERT INTO fields VALUES (1,'title');
        INSERT INTO itemData VALUES (1,1,1);
        INSERT INTO itemDataValues VALUES (1,'Demo');
        CREATE TABLE creators(creatorID,firstName,lastName);
        CREATE TABLE creatorTypes(creatorTypeID,creatorType);
        CREATE TABLE itemCreators(itemID,creatorID,creatorTypeID,orderIndex);
        """)
        db.close()
        self.args = SimpleNamespace(zotero_dir=self.root, parent="AAAA1111", attachment=None, setup=False, web=True, dav=True)
        env = patch.dict(os.environ, dict(ZOTERO_USER_ID="123", ZOTERO_API_KEY="MockSecret",
                                          NUTSTORE_USERNAME="demo", NUTSTORE_APP_PASSWORD="MockDav"), clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.remote = self.raw
        self.parent = "AAAA1111"

    def fake(self, url, headers, *args):
        if url.startswith("https://api.zotero.org/users/123/items/"):
            self.assertNotIn("Authorization", headers)
            key = url.split("/")[-1]
            data = {"title": "Demo"} if key == "AAAA1111" else dict(
                parentItem=self.parent, contentType="application/pdf", itemType="attachment", linkMode="imported_file")
            return json.dumps(dict(key=key, library=dict(id=123, type="user"), data=data)).encode()
        self.assertEqual(url, "https://dav.jianguoyun.com/dav/zotero/BBBB2222.zip")
        self.assertNotIn("Zotero-API-Key", headers)
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as f:
            f.writestr("file", self.remote)
        return buf.getvalue()

    def test_readback(self):
        with patch.object(z, "fetch", self.fake):
            r = z.check(self.args, dav.compare)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["webdav"], "remote_pdf_matches")
        self.assertNotIn("Mock", json.dumps(r))
        self.assertEqual(set(r), {"local", "webdav", "zotero_web", "ok"})

    def test_independent_checks(self):
        with patch.object(z, "fetch", self.fake):
            self.remote = self.raw[:-1] + b"X"
            r = z.check(self.args, dav.compare)
            self.assertFalse(r["ok"])
            self.assertEqual(r["webdav"], "different_bytes")
            self.assertEqual(r["zotero_web"], "parent_attachment_confirmed")
            self.remote = self.raw
            self.parent = "WRONG123"
            r = z.check(self.args, dav.compare)
            self.assertFalse(r["ok"])
            self.assertEqual(r["webdav"], "remote_pdf_matches")

    def test_private_by_default(self):
        with patch.object(z, "fetch") as call:
            self.args.web = self.args.dav = False
            self.assertTrue(z.check(self.args, dav.compare)["ok"])
            self.args.web = self.args.dav = True
            with patch.dict(os.environ, {}, clear=True):
                self.assertFalse(z.check(self.args, dav.compare)["ok"])
            call.assert_not_called()

    def test_unauthorized(self):
        with patch.object(z, "fetch", side_effect=z.urllib.error.HTTPError("", 403, "MockSecret", None, None)):
            r = z.check(self.args, dav.compare)
            self.assertFalse(r["ok"])
            self.assertNotIn("MockSecret", str(r))
            self.assertEqual(r["webdav"], "unverified_http_403")

    def test_both_packages(self):
        for nutstore in (False, True):
            name = "nebulib-ingest" + ("-nutstore" if nutstore else "")
            archive = package("test", nutstore=nutstore, output=self.root)
            package("test", verify=True, nutstore=nutstore, output=self.root)
            with zipfile.ZipFile(archive) as f:
                self.assertEqual(f"{name}/scripts/nutstore_check.py" in f.namelist(), nutstore)
                self.assertIn("name: " + name + "\n", f.read(name + "/SKILL.md").decode().replace("\r", ""))
                self.assertIn("自己的 Zotero API Key", f.read(name + "/SKILL.md").decode())
                for path in f.namelist():
                    if not path.endswith(".pdf"):
                        self.assertNotRegex(f.read(path).decode(), r"(?i)D:[/\\]|C:[/\\]Users|MockSecret|MockDav|ZOTERO_API_KEY\s*=\s*\S+")
                self.assertEqual((BASE / "LICENSE").read_bytes(), f.read(name + "/LICENSE"))
                f.extractall(self.root)
            scripts = self.root / name / "scripts"
            script = scripts / ("nutstore_check.py" if nutstore else "zotero_check.py")
            out = subprocess.check_output([sys.executable, "-B", str(script), "--setup"])
            self.assertNotIn(b"MockSecret", out)
            self.assertEqual("sync_setup" in json.loads(out), nutstore)
            info = json.loads(subprocess.check_output([sys.executable, "-B", str(script), "--zotero-dir",
                                                       str(self.root), "--parent", "AAAA1111"]))
            self.assertEqual(info["local"], "readable")
            self.assertEqual(info["webdav"], "not_checked")
            self.assertEqual(set(info), {"local", "webdav", "zotero_web", "ok"})
            for tool in (script, scripts / "nebulib_cli.py"):
                result = subprocess.run([sys.executable, "-B", str(tool), "--PrivateTestValue"],
                                        capture_output=True)
                self.assertEqual(result.returncode, 2)
                self.assertNotIn(b"PrivateTestValue", result.stderr + result.stdout)
            missing = self.root / "PrivateTestFolder" / "PrivateTestPaper.pdf"
            result = subprocess.run([sys.executable, "-B", str(scripts / "nebulib_cli.py"),
                                     "ingest", "--vault", str(self.root), "--pdf", str(missing)],
                                    capture_output=True)
            self.assertEqual(result.returncode, 2)
            self.assertEqual(json.loads(result.stdout)["status"], "blocked")
            self.assertNotIn(b"PrivateTest", result.stdout + result.stderr)
            self.assertNotIn(self.root.name, json.loads(result.stdout)["error"])
