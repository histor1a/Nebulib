# Personal Zotero setup

Local reads require no web credentials. For optional online verification create a dedicated personal read-only key in [Zotero settings](https://www.zotero.org/settings/keys). Set ZOTERO_USER_ID and ZOTERO_API_KEY privately in the process environment. Never paste secrets into messages, files in the vault or command arguments.

Use the setup and verification commands below. Check duplicates before authorized registration in Zotero desktop. Z denotes the data directory, P the parent key and A the attachment key. Use --web only with permission. Verify metadata and attachment availability separately. A metadata match alone cannot confirm file synchronization.

# 使用自己的 Zotero 账号

首次使用时先说明选项。只用 PDF、示例或本机已存的个人库附件时，无须配置 Web API。需要在线核验题录时，请在[自己的 Zotero 账号](https://www.zotero.org/settings/keys)创建专用 API Key，仅授权读取个人文库。把该页的数字 User ID 和新建的密钥分别配置在本机私有环境变量 `ZOTERO_USER_ID` 和 `ZOTERO_API_KEY` 中，重启相应 Agent 后运行以下命令。

```text
python -B -X utf8 scripts/zotero_check.py --setup
```

此命令只看配置是否存在，不验证联网权限。Windows 用户可以在“编辑账户的环境变量”中为自己新建这两个变量，其他系统可通过 Agent 的本机私密配置传入。仅在可信的本机进程中使用。不要将密钥、密码或设置截图发给 Agent，不要把密钥写进笔记、命令行、插件、项目配置或共享文件。不要向模型展示环境变量。每个用户使用自己的专用密钥，泄漏后在账号页撤销并重建。

## 将论文登记到 Zotero

1. 先按 DOI 查 Zotero 和目标库，标题、作者、年份补查。已有记录只补缺项。多版本先核对主文与补充材料。确认个人库和目标合集。
2. 对尚未登记的论文，在用户明确授权后用 Zotero 桌面端的标识符导入或保存题录，再将 PDF 以**存储副本**挂到正确父项。先查是否已有正确附件，不重复添加。不直接写 SQLite。没有桌面操作能力时，明确说明待用户在 Zotero 完成哪一步，不把仅写入 Obsidian 记成 Zotero 成功。
3. 从经授权的 Zotero 工具或条目链接核对父项标识，确认真实附件。下例 Z 是本机 Zotero 数据目录，P 是父项 key，A 是附件 key。将示例参数替换为实际值。只有一个 PDF 时可省略 --attachment。只读检查本地附件时省略 --web。

```text
python -B -X utf8 scripts/zotero_check.py --zotero-dir "Z" --parent P --attachment A --web
```

4. 本地文件必须可读，提供源 PDF 时还要核对其 SHA-256。在线选项只向 Zotero 官方 API 查询当前两条元数据，通过后表示父子关系和题录身份吻合。用户授权在线核验后才用 --web。鉴权、限流、网络、版本或数据库锁定问题只标待核，不新建重复项。确认后按 [原件与精读](reading.md) 用相同的 Z、P、A 执行入库。保持已有全文和精读的版本关联。

`zotero_key` 和 `pdf_key` 是两条记录的标识，均不能用于 API 身份认证。Web 核验不代表附件已上传。同步状态单列。此版本的文献证据流程仍在目标库内生成可检索全文 Markdown 和附件副本，留意目标库自己的共享与同步范围。

核验脚本只输出各步骤状态，不输出条目标识、附件摘要、账号或本地路径。若要比对原件，请在本机直接比较两个文件的 SHA-256，只报告是否一致。入库、精读和恢复命令的工作结果仍含文献内容、标识、库内相对路径或摘要，供本地工作流使用，请勿直接公开。
