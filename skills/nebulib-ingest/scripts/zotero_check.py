"""Read-only checks. Credentials are never accepted as CLI arguments."""
import json
import os
import re
import sys
import urllib.error
import urllib.request

from core import PrivateParser
from ingest import zotero


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(url, headers, limit=2_000_000):
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=25) as response:
        if response.status != 200:
            raise ValueError("unexpected status")
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("response too large")
        return data


def account():
    uid = os.getenv("ZOTERO_USER_ID", "").strip()
    token = os.getenv("ZOTERO_API_KEY", "").strip()
    if not re.fullmatch(r"[1-9][0-9]*", uid) or not token or not token.isascii() or not token.isalnum():
        raise ValueError("configure personal API credentials")
    return uid, {"Zotero-API-Key": token, "Zotero-API-Version": "3"}


def verify_web(meta):
    uid, headers = account()
    root = "https://api.zotero.org/users/" + uid + "/items/"
    parent, attachment = meta["zotero_key"], meta["pdf_key"]
    for key in (parent, attachment):
        item = json.loads(fetch(root + key, headers))
        data = item["data"]
        if item["key"] != key or item["library"]["type"] != "user" or str(item["library"]["id"]) != uid or data.get("deleted"):
            raise ValueError("item mismatch")
        if key == attachment:
            if (data.get("itemType") != "attachment" or data.get("parentItem") != parent
                    or data.get("contentType") != "application/pdf"
                    or data.get("linkMode") not in ("imported_file", "imported_url")):
                raise ValueError("attachment mismatch")
        elif meta.get("doi"):
            if data.get("DOI", "").strip().casefold() != meta["doi"].strip().casefold():
                raise ValueError("doi mismatch")
        elif not meta.get("title") or data.get("title") != meta["title"]:
            raise ValueError("title mismatch")
    return "parent_attachment_confirmed"


def check(args, dav=None):
    out = dict(local="not_checked", zotero_web="not_checked", webdav="not_checked")
    if args.setup:
        try:
            account()
            out["web_config"] = "present_not_verified"
        except ValueError:
            out["web_config"] = "Set your own ZOTERO_USER_ID and ZOTERO_API_KEY for online checks only."
        if dav:
            out["sync_setup"] = "Set up Nutstore WebDAV with your own app password in Zotero. See references/nutstore.md"
        return out
    try:
        pdf, meta = zotero(args.zotero_dir, args.parent, args.attachment)
        raw = pdf.read_bytes()
        if b"%PDF-" not in raw[:1024]:
            raise ValueError("not a PDF")
        out["local"] = "readable"
    except Exception:
        out.update(local="unverified", ok=False)
        return out
    for field, fn in (("zotero_web", lambda: verify_web(meta) if args.web else "not_checked"),
                      ("webdav", lambda: dav(meta["pdf_key"], raw, fetch) if dav and args.dav else "not_checked")):
        try:
            out[field] = fn()
        except urllib.error.HTTPError as exc:
            exc.close()
            out[field] = "unverified_http_" + str(exc.code)
        except Exception:
            out[field] = "unverified"
    out["ok"] = ((not args.web or out["zotero_web"] == "parent_attachment_confirmed")
                 and (not dav or not args.dav or out["webdav"] == "remote_pdf_matches"))
    return out


def main(dav=None):
    p = PrivateParser(description=__doc__)
    p.add_argument("--setup", action="store_true", help="Show local configuration status only")
    p.add_argument("--zotero-dir")
    p.add_argument("--parent")
    p.add_argument("--attachment")
    p.add_argument("--web", action="store_true", help="Read item metadata from your Zotero Web API")
    if dav:
        p.add_argument("--dav", action="store_true", help="Download and compare one remote attachment")
    args = p.parse_args()
    if args.setup and (args.web or getattr(args, "dav", False)):
        p.error("Use --setup separately")
    if not args.setup and not (args.zotero_dir and args.parent):
        p.error("Provide --zotero-dir and --parent")
    result = check(args, dav)
    print(json.dumps(result, ensure_ascii=not sys.stdout.isatty()))
    return 0 if result.get("ok", True) else 2


if __name__ == "__main__":
    raise SystemExit(main())
