"""Explicit, deterministic distribution list for the optional agent skill."""
from pathlib import Path
import zipfile

BASE = Path(__file__).resolve().parents[1]
FOLDER = "nebulib-ingest"
FILES = (
    "assets/samples/01-rhythm.pdf", "assets/samples/02-timbre.pdf", "assets/samples/03-violin.pdf",
    "SKILL.md", "agents/openai.yaml", "requirements.txt",
    "references/zotero.md", "scripts/zotero_check.py",
    "assets/analysis.json", "assets/metadata.json", "assets/decision.json", "assets/proposal.json",
    "references/operation.md", "references/reading.md", "references/wizard.md",
    "references/classification.md", "scripts/nebulib_cli.py", "scripts/core.py", "scripts/ingest.py",
    "scripts/citations.py", "scripts/rules.py", "scripts/review.py",
)


def package(version, verify=False, *, nutstore=False, output=None):
    folder = FOLDER + ("-nutstore" if nutstore else "")
    dest = (output or BASE / "release") / f"{folder}-{version}.zip"
    if not verify:
        dest.parent.mkdir(exist_ok=True, parents=True)
    skill = BASE / "skills" / FOLDER
    sources = {name: skill / name for name in FILES}
    sources["LICENSE"] = BASE / "LICENSE"
    if nutstore:
        for name in ("scripts/nutstore_check.py", "references/nutstore.md"):
            sources[name] = BASE / "skills/variants/nutstore" / name
    assert all(p.resolve() == p for p in sources.values())
    with zipfile.ZipFile(dest, "r" if verify else "w") as z:
        for name, path in sorted(sources.items()):
            entry = f"{folder}/{name}"
            body = path.read_bytes()
            if nutstore and name == "references/nutstore.md":
                body = body.replace(b"../../../nebulib-ingest/references/zotero.md", b"zotero.md")
            if nutstore and name == "references/operation.md":
                body = body.replace(b"/nebulib-ingest/", b"/nebulib-ingest-nutstore/")
            if nutstore and name in ("SKILL.md", "agents/openai.yaml"):
                text = body.decode("utf-8").replace(FOLDER, folder).replace(
                    "Nebulib 入库与分类向导", "Nebulib 坚果云入库与分类向导").replace(
                    "Nebulib reading and classification", "Nebulib reading and classification with Nutstore")
                if name == "SKILL.md":
                    marker = "用户明确要求坚果云同步核验时使用同版本坚果云版。"
                    assert text.count(marker) == 1
                    text = text.replace('description: "', 'description: "For personal Zotero libraries using Nutstore WebDAV. ')
                    text = text.replace("Use the Nutstore edition only for requested WebDAV checks.",
                                        "Follow [Nutstore setup](references/nutstore.md) before verifying sync.")
                    text = text.replace(marker, "处理真实个人文库时，先按 [坚果云配置](references/nutstore.md) 引导用户在 Zotero 配置自己的坚果云应用密码。同步后分别核验题录、附件和远端状态，不额外上传。")
                else:
                    text = text.replace("Read papers and design evidence-based groups in Obsidian", "Verify Nutstore copies and organize Zotero papers")
                body = text.encode("utf-8")
            if verify:
                assert z.read(entry) == body, name
            else:
                info = zipfile.ZipInfo(entry)
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                z.writestr(info, body)
        assert sorted(z.namelist()) == sorted(f"{folder}/{p}" for p in sources)
    return dest


if __name__ == "__main__":
    import json
    version = json.loads((BASE / "manifest.json").read_bytes())["version"]
    for variant in (False, True):
        print(package(version, nutstore=variant))
        package(version, verify=True, nutstore=variant)
