"""Check the distributable allowlist, root manifest parity, and bundled runtime without accessing a Vault."""
import json
import zipfile
from skill_package import package
from pathlib import Path

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'plugin' / 'manifest.json').read_text(encoding='utf-8'))
root_manifest_path = root / 'manifest.json'
assert root_manifest_path.is_file(), 'Missing root manifest.json for Obsidian/BRAT distribution'
assert json.loads(root_manifest_path.read_text(encoding='utf-8')) == manifest, 'Root manifest.json drifted from plugin/manifest.json'

version = manifest['version']
assert json.loads((root / 'versions.json').read_text(encoding='utf-8'))[version] == manifest['minAppVersion'], 'Compatibility map drift'

release_dir = root / 'release' / 'nebulib'
for name in ('main.js', 'manifest.json', 'styles.css'):
    assert (release_dir / name).is_file(), f'Missing {name} in release/nebulib/'

with zipfile.ZipFile(root / 'release' / f'nebulib-{version}.zip') as archive:
    assert sorted(archive.namelist()) == ['main.js', 'manifest.json', 'styles.css'], 'Unexpected release content'
    assert json.loads(archive.read('manifest.json'))['version'] == version
    main = archive.read('main.js').decode('utf-8')
    assert "require('./nebulib-" not in main, 'Unbundled local module'
    for name in archive.namelist():
        assert archive.read(name) == (release_dir / name).read_bytes()
print(f'Nebulib {version}: three-file package and root manifest validated')

import hashlib
demo = root / 'demo-vault'
with zipfile.ZipFile(root / 'release' / f'nebulib-demo-{version}.zip') as archive:
    assert len(archive.namelist()) == 46
    for entry in archive.namelist():
        rel = entry.removeprefix('Nebulib Demo/')
        assert rel != entry
        path = release_dir / Path(rel).name if rel.startswith('.obsidian/plugins/nebulib/') else demo / rel
        assert archive.read(entry) == path.read_bytes()
    for file in (demo / 'nebulib-data/classification-v4').glob('*.json'):
        c = json.loads(file.read_bytes())
        for check in c['reviewed']['fulltext_checks']:
            f = demo / check['path']
            assert hashlib.sha256(f.read_bytes()).hexdigest() == check['source_sha256']
            assert check['quote'] in f.read_text(encoding='utf8').splitlines()[check['line']-1]
            assert hashlib.sha256((demo / 'literature' / f.name).read_bytes()).hexdigest() == c['source_sha256']
    catalog = json.loads((demo / "nebulib-data/constellations/v1.json").read_bytes())
    for branch in catalog["branches"]:
        for m in branch["members"]:
            evidence = m["evidence"]
            note = (demo / evidence["source"]).read_bytes()
            row = json.loads((demo / "nebulib-data/classification-v4" / (m["id"] + ".json")).read_bytes())
            assert m["source_sha256"] == row["source_sha256"] == hashlib.sha256(note).hexdigest()
            assert m["evidence_verified"] and evidence["quote"].encode() in note
            assert branch["parent"] in row["clusters"]
print("Demo archive and evidence verified")
print("Skill checked", package(version, verify=True))
print("Nutstore skill checked", package(version, verify=True, nutstore=True))
