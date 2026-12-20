# Adding papers and organizing a library

English · [Simplified Chinese](guide.zh.md) · [Installation](../README.md#installation) · [Data sources and privacy](../README.md#what-needs-an-external-service)

## Add a PDF

Place a PDF in the vault. Right-click it in the file explorer and choose **Add to Nebulib**. The plugin creates a note in your first literature folder with the file name as a provisional title. It keeps the PDF in place and checks its content hash and path to avoid duplicates. Check other editions and pre-existing Zotero records separately. Keep `pdf_sha256` and `ingested_at` intact.

A new record starts unassigned. Open the paper, select **Clusters** in the tag form and choose an existing cluster. If no taxonomy exists, start with the [general academic preset](../examples/presets/general-academic/taxonomy.v1.json). Review the definitions before placing a copy in `nebulib-data/taxonomy.v1.json`. Preserve any existing taxonomy. A constellation groups related papers within a cluster. Its outlines describe membership, not citations.

## Use existing notes

By default the plugin searches `literature/` and its subfolders. Change **Literature folders** in settings and refresh. A manually created note needs at least one of `author`, `doi` or `zotero_key`. Start at the first line of a Markdown file with

```markdown
---
title: My first paper
author: Example Researcher
year: 2025
tags: [reading]
---

What question did this paper answer?
```

A Zotero item key, normalized DOI or note path identifies an ordinary record, in that order. Renaming a note identified by its path can change its identity. Use `references_dois` for the DOIs cited by this paper. A valid `pdf_key` identifies a Zotero attachment, `pdf_path` a vault PDF, and `fulltext_path` a Markdown transcription. Set `journal` and verified [journal indicators](../README.md#journal-metrics) in the same note.

Back up notes, PDFs, `fulltext/`, `reports/` and `nebulib-data/` together. The data folder includes the taxonomy, layout, classification evidence, tags, links and memos. Keep its path visible to Obsidian. Changes to a note can make its evidence stale. Review the affected records before assigning them again. Removing the plugin leaves your notes and data in place.

## Install one skill

The optional skills let a compatible agent read a paper and propose classifications. Use one variant per workflow. Download the matching ZIP from [Releases](https://github.com/histor1a/Nebulib/releases) and extract it into your agent's skills directory. Keep `SKILL.md` at the root of the extracted skill. Reload the agent. Do not put these files in the Obsidian plugins directory.

- **nebulib-ingest** handles local PDFs and personal Zotero libraries.
- **nebulib-ingest-nutstore** adds [Nutstore WebDAV setup and verification](../skills/variants/nutstore/references/nutstore.md). Zotero manages uploads and synchronization.

In a dedicated Python 3.10+ environment, run `python -m pip install -r requirements.txt` inside the extracted folder. PyYAML reads note properties. pypdf extracts selectable PDF text. If extraction fails or pages contain no usable text, supply a checked transcription with `--text`. No OCR engine, model, API key or journal data subscription is included.

The plugin language and the standalone skill are independent. The skill defaults to English headings for new reading notes. For Chinese headings pass `--language zh` to `analyze`. Existing notes and quotations retain their original text.

## Try the workflow

Use an empty test vault with the [three synthetic papers](../skills/nebulib-ingest/assets/samples/). Start with the first two and reserve the third for testing the agreed rules. Replace the skill name below if using Nutstore.

> Use $nebulib-ingest to read these two PDFs in my test vault. Preserve each original. Prepare full text and a reading note with source evidence. Show me a trial classification and wait for approval before saving a taxonomy.

Check the source text for every finding. Agree on the scope, inclusion criteria, exclusions and examples for each field. Once approved, ingest the third paper using the same rules. A paper can belong to multiple clusters. Leave unsupported decisions pending.

## Work with your own papers

Check for duplicate records and confirm the destination vault and any Zotero collection. A local personal-library import uses a read-only database connection and stored attachments. For a locked database, group library or linked attachment, provide a verified PDF and metadata directly. Check which attachment is the main article.

Online Zotero checks are optional and require a personal read-only key. See [Zotero setup](../skills/nebulib-ingest/references/zotero.md). Keep credentials outside your vault and chat. Confirm the scope of any data sent to a hosted agent. Verification receipts contain status only. Ingestion results and backup records can contain paper identifiers, excerpts, relative paths and hashes. Keep those files private.

[Operations and recovery](../skills/nebulib-ingest/references/operation.md) · [Reading](../skills/nebulib-ingest/references/reading.md) · [Taxonomy wizard](../skills/nebulib-ingest/references/wizard.md) · [Classification](../skills/nebulib-ingest/references/classification.md) · [Example constellation data](../examples/demo-vault/nebulib-data/constellations/v1.json)
