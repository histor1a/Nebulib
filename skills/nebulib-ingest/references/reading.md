# Reading a paper

Run the ingest commands below with a verified local PDF or a stored Zotero attachment. Check metadata against the primary source. Preview before applying. Use `N read --vault V --key ID --start 1 --limit 120` and follow next_start until finished. Check page order, tables, figures and gaps. Stop and report unreadable sections.

Use the current hashes and exact single-line quotes for each finding. Distinguish source claims, method and data limitations, and your own assessment. Preview `N analyze --vault V --input analysis.json` and use `--apply` for authorized notes. Use `--language zh` for Chinese headings. Preserve manual edits. Check reference matches before reporting counts.

# 原件与精读

## 取得原件

在技能目录下使用 `N` 代表 `python -B -X utf8 scripts/nebulib_cli.py`。已确认的库和文件分别记为 `V`、`P`。按来源选一条。

```sh
N ingest --vault V --pdf P --metadata metadata.json
N ingest --vault V --zotero-dir Z --parent ABCD1234 --attachment EFGH1234
```

- `--metadata` 可选，参照 [虚构题录](../assets/metadata.json)。可先检查 PDF 首页、原文及可信题录，尽量在入库时把准确标题、年份、作者、DOI、文献类型填齐。没有题录时用文件名暂代标题。已核实的 Zotero 可提供 `zotero_key` 和 `pdf_key`。不要照抄示例。
- `Z` 为用户给定的 Zotero 数据目录。只读查询个人库中的指定父条目及其未删除的存储型 PDF。唯一附件可省略 `--attachment`。多附件先确认主文与补充材料。外链、群组或数据库锁定时，使用用户提供的 PDF 和可核对的题录，勿猜附件路径。
- 预览通过再加 `--apply`。外部 PDF 将复制到库的全文目录下，若库会同步，应让用户了解副本的保存范围。原件已在库内时复用。题名相同不代表同一篇，需核对父条目、DOI 或文件内容。遇到已有题录或全文但没有可验证的 PDF 身份时，先核对已有笔记，再决定是否继续，勿创建第二篇。对右键导入的记录按内容摘要接续，已有题录和全文优先。不同版本、同 DOI 多条及身份冲突需核对后再处理。
- pypdf 读取文字层，按 PDF 页分段，不执行 OCR，也不能保证图表、公式和多栏顺序。低质量、加密或无正文时先解决来源问题。可提供 `--text verified.md`，只接受与该 PDF 逐篇核对过的 UTF-8 正文转录，不含 YAML。此前提由 Agent 核验，程序不证明转录忠实。不要给转录推算 PDF 页码。
- 已有完整笔记时，查阅笔记及 `fulltext_path`，直接进入分类。已有手写格式、无全文的文献可用受限的笔记证据进行暂定分类。不要为了匹配新模板重建一篇。

## 写精读

1. `N read --vault V --key ID --start 1 --limit 120`。按 `next_start` 读完所有分段。核对身份、页面顺序、正文边界、图表和限制。材料不可读时保留原件和诊断，不声称已读完。
2. 参考 [虚构精读输入](../assets/analysis.json) 建立真实 JSON。复制该次返回的 `id`、`note_sha256`、`fulltext_sha256`。由 Agent 根据全文写一句话摘要、研究问题、方法与局限、数据与局限、结论和综合判断。定性与理论文章可说明材料或论证范围，未报告的信息明确写明，不虚构数字。需要补空题录字段时可附 `metadata` 对象。
3. 每项 `findings` 必须有 `claim` 和 `quote`。结论与原文语言可不同，原句必须在本篇全文正文中逐字出现。原句跨行时选择能够独立支持结论的连续片段，必要时拆分结论，不能把两段拼成一句。重复句加 `line` 指定从 1 开始的 Markdown 行号。检查否定、样本、单位与对照，正文片段匹配无法替代语义核对。
4. `N analyze --vault V --input analysis.json`，预览后加 `--apply`。只追加受管段落，人工内容保留。用户要求修订时，仅对未人工改动的生成区使用 `--revise`。已有完整手写精读不再追加。自动步骤只处理本篇。首批补引文用 `N enrich --vault V --key ID1 --key ID2 --apply`。
5. 引文只在明确的参考文献段落内用完整 DOI 或规范化长标题匹配目标，目标必须有唯一 DOI。跨行或无法确认的条目可能漏掉。没有书目区时标为延期，不能推断没有引用。分析完成后转入 [分类](classification.md)。
