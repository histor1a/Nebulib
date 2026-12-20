# Nebulib

English · [Simplified Chinese](docs/zh.md)

Explore your research library as a star map in Obsidian. Each paper is a star. Select a cluster to explore a field, follow a citation to a related paper, or open the note behind a star.

**[Releases](https://github.com/histor1a/Nebulib/releases) · [Installation](#installation) · [PDF and classification guide](docs/guide.md) · [Data sources](#what-needs-an-external-service)**

The desktop plugin runs locally. You can browse notes and add PDFs without Python, Zotero, an AI account or an API key.

![The English star map with ten fictional papers](docs/map-en.png)

## Installation

**[Try the demo vault](https://github.com/histor1a/Nebulib/releases/download/0.7.39/nebulib-demo-0.7.39.zip) · [Download the plugin](https://github.com/histor1a/Nebulib/releases/download/0.7.39/nebulib-0.7.39.zip) · [Release notes](https://github.com/histor1a/Nebulib/releases/tag/0.7.39)**

English is the default. Switch in **Settings → Nebulib → Language**. Save edits first. The map reopens in your selected language. Your notes, classification rules and custom names stay unchanged. Re-enable the plugin if command names or the ribbon tooltip still use the previous language.

1. Download the **demo vault** (`nebulib-demo-<version>.zip`) or the **plugin** (`nebulib-<version>.zip`) from the same release. GitHub's source archives are for development.
2. **To try the demo**, extract the archive including hidden folders. Open `Nebulib Demo` as a vault in Obsidian. You should see `literature` and `fulltext` at the top level.
3. **To use your own vault**, back it up first. Extract `main.js`, `manifest.json` and `styles.css` directly into `<vault>/.obsidian/plugins/nebulib/`. Use your custom configuration folder if applicable. Restart Obsidian. For upgrades, replace only these three files.
4. Review the plugin before enabling it in **Settings → Community plugins**. Open the command palette with Ctrl+P or Cmd+P and search for **Nebulib**.

The demo contains 10 fictional papers, 10 notes, four fields and 14 citations. Search for **Scaling Laws**, select the result and open **Full text**. Return to the overview and clear the search to explore the entire map.

## What needs an external service?

| Feature | What you need | What leaves the computer |
| --- | --- | --- |
| Browse, search, tag and group papers | Obsidian desktop and local notes | Nothing from Nebulib |
| Add a PDF from the file explorer | A PDF inside the vault | Nothing. This creates a linked note without extracting text. |
| Display impact factor, JCR quartile or CAS tier | Verified note properties or an optional local Zotero Style cache | No online metrics request. The optional local lookup can pass an item key to Zotero on this computer. |
| Open a Zotero item or attachment | Zotero desktop, a valid item or attachment key and access to the file | Nebulib opens a local Zotero link. Zotero manages its own sync. |
| Open a DOI | A valid DOI and a browser | Clicking the link sends the DOI to doi.org and may redirect to a publisher. Access depends on the publisher. |
| Show citation lines | Reference DOIs in notes or bibliography matches from the optional skill | No online citation database is queried. Only papers in this library can be linked. |
| Extract PDF text with the optional skill | Python 3.10+, `pypdf` and `PyYAML` | Extraction runs locally. Installing dependencies normally downloads packages. |
| Process a scanned PDF | A separately verified transcription or OCR output | Depends on the OCR tool you choose. No OCR service is bundled. |
| Write reading notes and propose classifications | A compatible agent and one [optional skill](docs/guide.md#install-one-skill) | A hosted agent may receive paper text, metadata and notes. Check its privacy settings first. |
| Verify a personal Zotero record online | Your own read-only Zotero Web API key and numeric user ID, plus `--web` | Zotero receives authenticated requests for the parent item and attachment metadata. |
| Check a Nutstore copy | Nutstore variant, account name, dedicated app password and `--dav` | The checker downloads the selected attachment archive over HTTPS for local comparison. It does not upload the PDF. |

Vault sync, other Obsidian plugins and your chosen agent have separate data policies. Never paste keys or passwords into chat, notes, issue reports or command arguments.

### Journal metrics

Add verified values to the note's YAML properties. These values are fictional. Omit any field you cannot verify.

```yaml
journal: Example Journal
impact_factor: 6.8
impact_factor_year: 2024
jcr_quartile: Q1
jcr_year: 2024
cas_zone: 2
cas_year: 2025
```

Note values take priority. For missing values, optionally enable **Read local journal metrics** in Nebulib settings. This is off by default. Nebulib reads `~/Zotero/zoterostyle.json` and matches the journal title. The cache must already exist. Its `sciif`, `sci` and `sciUp` fields supply the impact factor, JCR quartile and CAS tier respectively. These are separate indicators. Cached values may be outdated. Nebulib does not infer a reporting year or write these values back to notes.

If the journal title is missing, the plugin can ask a running Zotero desktop client for the title using `zotero_key` and the local API on `127.0.0.1:23119`. A DOI mismatch stops the lookup. The local API supplies the journal name only. Nebulib has no live JCR or CAS subscription and does not search the web for missing values.

## Read the map

- Cloud color identifies the field. Star color represents publication year. Star shape represents paper type. Cross-shaped flares mark the ten most recently added papers, using `ingested_at`, `created` and file creation time in that order. Copying old files can change the fallback dates.
- A paper in several clusters appears once. The paper total counts distinct records, including shared and unassigned papers. The note total counts files. Filters change the highlights.
- The central cloud holds shared research. Click the black hole to name the galaxy. Larger collections produce larger clouds. New clusters usually appear near related fields, with neighboring clusters making room.
- Drag to pan and scroll to zoom. Choose a sky style in settings. Motion pauses while reading. Decorative light trails are distinct from citation lines and dashed constellation links.
- **Full text** prefers a valid Zotero attachment key, then a vault PDF, then linked Markdown. A disabled button indicates a missing resource. Editing a note writes to the original file.
- To remove a classification, click the × and confirm within five seconds. Reopen the same paper to undo the removal.

## Working with your own library

Right-click a PDF in the file explorer to create a record. For existing Markdown notes, set the literature folders in Nebulib settings and refresh. See the [guide](docs/guide.md) for note formats, backups, optional skills and classification rules.

<details>
<summary>Build and test from source</summary>

The plugin source lives in `src/`. The build copies the root `manifest.json` into the plugin package. The [demo vault](examples/demo-vault/) and [classification presets](examples/presets/) live in `examples/`. The [standard skill](skills/nebulib-ingest/) and [Nutstore extension](skills/variants/nutstore/) share the same packaging tools.

Use Python 3.10+ and Node.js 22+ with LF line endings. From the repository root, in an isolated Python environment, run

```sh
python -m pip install -r skills/nebulib-ingest/requirements.txt
python tools/build_plugin.py
python tools/verify_release.py
node --check release/nebulib/main.js
node --test
python -B -X utf8 -m unittest discover -s tests
```

The build writes to `release/` and packages the contents of `examples/demo-vault/`. Keep personal material out of that directory. PyMuPDF is not required by the plugin or either skill.

</details>

[MIT License](LICENSE)
