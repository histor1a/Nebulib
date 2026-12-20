"""Bundle the shared renderer into Obsidian's single CommonJS entrypoint."""
from pathlib import Path
import shutil
import json
import zipfile
from skill_package import package
root = Path(__file__).resolve().parents[1]
src = root / 'src'
out = root / 'release' / 'nebulib'
out.mkdir(parents=True, exist_ok=True)
main = (src / 'main.js').read_text(encoding='utf-8')
ui = (src / 'nebulib-ui.js').read_text(encoding='utf-8')
sky = (src / 'nebulib-sky.js').read_text(encoding='utf-8')
graph = (src / 'nebulib-graph.js').read_text(encoding='utf-8')
draft = (src / 'nebulib-draft.js').read_text(encoding='utf-8')
slots = (src / 'nebulib-slots.js').read_text(encoding='utf-8')
graph = graph.replace("require('./nebulib-slots')", "(()=>{const module={exports:{}};\n" + slots + "\nreturn module.exports;})()")
ui = ui.replace("require('./nebulib-sky')", "(()=>{const module={exports:{}};\n" + sky + "\nreturn module.exports;})()")
ui = ui.replace("require('./nebulib-draft')", "(()=>{const module={exports:{}};\n" + draft + "\nreturn module.exports;})()")
ui = ui.replace("require('./nebulib-graph')", "(()=>{const module={exports:{}};\n" + graph + "\nreturn module.exports;})()")
main = main.replace("require('./nebulib-graph')", "(()=>{const module={exports:{}};\n" + graph + "\nreturn module.exports;})()")
main = main.replace("require('./nebulib-ui')", "(()=>{const module={exports:{}};\n" + ui + "\nreturn module.exports;})()")
# Share the language selection across both graph instances and the view.
lang = (src / 'nebulib-i18n.js').read_text(encoding='utf-8')
main = main.replace("require('./nebulib-i18n')", "sharedLocale")
main = "const sharedLocale=(()=>{const module={exports:{}};\n" + lang + "\nreturn module.exports;})();\n" + main
(out / 'main.js').write_bytes(main.encode('utf-8'))
manifest = root / 'manifest.json'
shutil.copy2(manifest, out / 'manifest.json')
shutil.copy2(src / 'styles.css', out / 'styles.css')
version = json.loads(manifest.read_text(encoding='utf-8'))['version']
with zipfile.ZipFile(root / 'release' / f'nebulib-{version}.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for name in ('main.js', 'manifest.json', 'styles.css'):
        info = zipfile.ZipInfo(name)
        info.create_system = 3
        archive.writestr(info, (out / name).read_bytes())
print(out)
print(package(version))
print(package(version, nutstore=True))

# Package only the synthetic example and the same three plugin files.
with zipfile.ZipFile(root / 'release' / f'nebulib-demo-{version}.zip', 'w') as archive:
    demo = root / 'examples/demo-vault'
    entries = {}
    for pattern in ('literature/*.md', 'fulltext/*.md', 'reports/*.md',
                    'nebulib-data/taxonomy.v1.json', 'nebulib-data/constellations/v1.json', 'nebulib-data/classification-v4/*.json',
                    'nebulib-data/enrichment/*.json'):
        for path in demo.glob(pattern):
            entries[path.relative_to(demo).as_posix()] = path
    assert len(entries) == 43
    for name in ('main.js', 'manifest.json', 'styles.css'):
        entries['.obsidian/plugins/nebulib/' + name] = out / name
    for path, source in sorted(entries.items()):
        info = zipfile.ZipInfo('Nebulib Demo/' + path)
        info.create_system = 3
        archive.writestr(info, source.read_bytes())
