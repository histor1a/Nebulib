"""Optional personal-library check. Never upload or extract a remote archive."""
import base64
import hashlib
import io
import os
import re
import zipfile

from zotero_check import main


def compare(key, raw, fetch):
    name = os.environ.get("NUTSTORE_USERNAME", "").strip()
    password = os.environ.get("NUTSTORE_APP_PASSWORD", "")
    if not name or ":" in name or not password or not re.fullmatch("[A-Z0-9]{8}", key):
        raise ValueError("missing personal WebDAV credentials or invalid attachment")
    auth = base64.b64encode((name + ":" + password).encode("utf8")).decode("ascii")
    url = "https://dav.jianguoyun.com/dav/zotero/" + key + ".zip"
    archive = fetch(url, {"Authorization": "Basic " + auth}, min(len(raw) + 16_777_216, 268_435_456))
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        entries = [i for i in z.infolist() if not i.is_dir()]
        if len(entries) != 1:
            return "unverified_archive_layout"
        if entries[0].file_size != len(raw):
            return "different_bytes"
        with z.open(entries[0]) as source:
            digest = hashlib.sha256(source.read(len(raw) + 1)).digest()
        return "remote_pdf_matches" if digest == hashlib.sha256(raw).digest() else "different_bytes"


if __name__ == "__main__":
    raise SystemExit(main(compare))
