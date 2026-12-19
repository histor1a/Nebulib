# Running and recovering the workflow

Use an isolated Python 3.10+ environment and install `python -m pip install -r requirements.txt` with permission. In these examples N means `python -B -X utf8 scripts/nebulib_cli.py` from the skill folder. V is an existing vault. Quote paths containing spaces. Start with `N survey --vault V` and select records by ID with `--key`.

Preview writes first. Inspect changes, warnings and duplicates before using `--apply` within the authorized scope. Only use `--all` for an explicitly requested full library. Preserve backup mappings in receipts. After interruption inspect ingest.lock, current files and ingest-history before restoring individual files. Keep later manual edits. Check status and warnings even after exit code zero.

# 运行与恢复

命令示例中的 `N` 代表 `python -B -X utf8 /path/to/nebulib-ingest/scripts/nebulib_cli.py`。替换为实际路径并为含空格的路径加引号。`V` 是已存在的 Obsidian 库根目录。用 Agent 运行时由 Agent 处理这些步骤。

- 在独立的 Python 3.10+ 环境中安装 `python -m pip install -r requirements.txt`。依赖为 PyYAML 和 pypdf。无需 Zotero、远程 API 或私有技能。未获网络授权时先检查本地依赖，不自行上传论文、OCR 或调用远程服务。
- `N survey --vault V` 返回当前目录、星系名称设置、分类规则、分支定义、每篇文献的 ID 和摘要值。`--key` 可用文献 ID、父条目键、DOI 或笔记相对路径。优先使用文献 ID。定向操作时可只查询该篇。
- 默认目录依次为 `literature`、`fulltext`、`reports` 和 `nebulib-data`。自动读取 `.obsidian/plugins/nebulib/data.json` 中的目录。其他安装位置可在每条命令附加 `--paths paths.json`，内容示例如下。目录不能相互嵌套，需与插件实际设置一致，全部为库内相对路径。

```json
{"notes_roots":["papers"],"fulltext_dir":"texts","reports_dir":"reports","nebulib_dir":"map-data"}
```

- 除 `--apply` 外均预览。核对 `changes`、重复文献和警告。用户明确要求的正常新建入库和沿用既有分类可在核对后直接加 `--apply`。只读问题不写入。写入 `enrich`、`auto` 或验证回执时指定 `--key`，只有明确覆盖全库才用 `--all`。`wizard` 影响全库规则，始终需要确认。
- 不向源 PDF、Zotero、人工侧录、布局注册表写入。重写已有受管文件前，旧字节按内容摘要保存到数据目录的 `ingest-history`。保留命令回执中 `backups` 的原路径映射。恢复前核对没有后续编辑，按回执选择性恢复，保留更新过的人工笔记。每条命令加写锁、校验读过的文件并在普通写入异常时尝试回退。意外断电或进程中断后检查 `ingest.lock`、当前文件与备份，再决定如何继续。库同步和其他软件不共享此锁。
- 退出码 0 代表该命令完成，仍须读 `status`、`next`、`issues` 与 `warnings`。退出码 2 表示输入被阻止或验收未通过，3 表示精读阶段可用但后续步骤延期，检查 `applied` 后单独重试。`validate --key ID --write-receipt --apply` 可保留逐篇回执。零条目不能通过验证。新笔记可用 `validate --stage reading --vault V --key ID` 单独核验精读、逐字原句与本地 PDF。既有外部笔记没有本技能生成的分析记录时，人工复核其精读质量，无需为了过关而重写。
- 内容哈希按原始字节计算，换行变化也会使旧证据过期。请勿手工刷新哈希绕过复核。修改笔记、全文或规则后先检查 `queue`。库内证据有变动时，复查对应材料和引用，不静默替换用户判断。
