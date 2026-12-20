# Nebulib 入库与分类向导

独立入库工具不读取插件语言设置。新增精读笔记的标题默认英文，使用中文标题时在 `analyze` 后加 `--language zh`。已有笔记和引文保持原文。

[English](guide.md) · 简体中文

[安装插件](zh.md#安装到自己的库)后即可浏览星图。希望有 Agent 帮你读论文和组织星团时，再安装可选的 **nebulib-ingest**。两者可以分开使用，通过 Obsidian 库里的文件交换结果。

| 你想做的事 | 入口 | 会得到什么 |
| --- | --- | --- |
| 把库内 PDF 放到图里 | 在文件列表右击 PDF，选择「纳入 Nebulib 星系」 | 原件链接和待整理的笔记 |
| 处理 PDF 或 Zotero 文献 | 在支持 Skill 的 Agent 中指定资料和目标库 | 全文、精读笔记和有依据的引文 |
| 设计第一套规则 | 让 Agent 比较样本文献，讨论检索习惯 | 试分预览，确认后保存星团、星座和标签规则 |
| 持续新增 | 让 Agent 沿用本库规则入库 | 可判断的直接归类，证据不足的单独列出 |

![合成练习在原生 Obsidian 中的效果，左侧精读、右侧星团、星座与分类原句](skill-example.png)

## 先把文献放进来

需要自动整理全文、生成有原句依据的精读笔记、设计并沿用分类规则时，请使用 [Nebulib 入库与分类向导](#安装一次)。以下为插件内的手动入口。

1. 把一份 PDF 放在 Obsidian 库内可见的文件夹里。已经有 Zotero 文献笔记时，请沿用那份笔记，避免再建一条。
2. 在文件列表右击 PDF，选择「纳入 Nebulib 星系」。插件只读原件，在设置中第一个文献目录创建一份 Markdown 笔记。用文件名搜索即可找到它，左栏 PDF 按钮打开原件。
3. 打开新笔记，在属性中核对 title、author、year、doi，按需要补 journal、paper_type 和 fulltext_path。标题初值取文件名，未核实的字段留空。正文可摘录支持分组的原句和页码。
4. 在星图右栏下方「添加标签」选择「所属星团」。有配置时从列表选，没有配置时可直接输入稳定的组名。跨组文献可重复添加，文献总数只算一次。分团前在「待核归属」中查看。普通主题、研究对象和方法可作为标签，无需各建一个星团。

原 PDF 移动后请同步修改 pdf_path，使用库内相对路径。pdf_sha256 是此入口的稳定身份，补 DOI 不改变它。ingested_at 是首次纳入时间。请保留这两个字段。相同文件的副本按内容哈希检查，同路径已有记录也会拦截。不同版本的 PDF 或旧 Zotero 笔记可能代表同一篇文章，仍需人工核对。右键操作不做 OCR、全文抽取、在线查题录或 Zotero 写入。

## 让分类跟着课题走

- **星系**对应研究主题。没有自定义名称时显示分类主题，两处都留空时显示 Nebulib，点击黑洞即可命名。
- **星团**是长期需要分开浏览的研究方向。先用少数样本文献试分。为每个方向写下名称、稳定代码、纳入条件和排除条件。可从[通用模板](../examples/presets/general-academic/taxonomy.v1.json)复制到空库的 nebulib-data/taxonomy.v1.json 后修改。已有分类时先备份，保留正在使用的代码。自由输入的旧组名也要作为代码保留，否则无法匹配。
- **星座**是星团内更具体的问题。例如在「理论与机制」下细分「网络增长模型」。仅提到网络的论文不自动加入。没有合适的星座就留在星团。
- **待核归属**用于尚未判断或证据不足。「基础与共性」用于已经复核、确实跨方向的基础文献。不要把暂时拿不准的论文都放到共性区。

## 已有工作流如何对接

有自己的入库脚本时，可直接生成 [README 所述文献笔记](zh.md)，写入带时区的 ingested_at。已有笔记无需再点 PDF 入库。把检索、抽取和模型建议留在上游，先让人确认分类与原文依据，再生成[分类侧录和星座目录](../examples/demo-vault/nebulib-data/)。现有侧录优先，修改笔记后需重新核验。

高级用户可参照[星座示例](../examples/demo-vault/nebulib-data/constellations/v1.json)。每个分支指定 parent、definition、include、exclude。成员记录包含文献 id、源笔记原始字节的 SHA-256、角色、证据路径和原句。右键导入的文献 id 是对 pdf_sha256 的小写十六进制字符串再取 SHA-256 后的前 24 位。只有实际核对过原文，才可设置 evidence_verified。配套 Skill 可以根据你确认的规则维护星座目录。插件会复核成员的精读笔记摘要与摘录。

## 安装一次

**两个版本任选一个**。标准版 [nebulib-ingest-0.7.39.zip](https://github.com/histor1a/Nebulib/releases/download/0.7.39/nebulib-ingest-0.7.39.zip) 面向本地 PDF 或 Zotero。坚果云版 [nebulib-ingest-nutstore-0.7.39.zip](https://github.com/histor1a/Nebulib/releases/download/0.7.39/nebulib-ingest-nutstore-0.7.39.zip) 包含标准功能，另有[个人库 WebDAV 引导和远端比对](../skills/variants/nutstore/references/nutstore.md)。使用后者时，下文目录名和技能名改为 `nebulib-ingest-nutstore`。不要同时启用两版。

**仅在线核验题录时需要自己的 Zotero Web API Key 和数字 User ID**，见[账号设置](../skills/nebulib-ingest/references/zotero.md)。本地模式和示例无需联网。坚果云版另用个人应用密码。密钥只在本机配置，不要发送给 Agent。工具通过 Zotero 桌面端登记，脚本只读核验，无后台上传。

1. 下载 [nebulib-ingest-0.7.39.zip](https://github.com/histor1a/Nebulib/releases/download/0.7.39/nebulib-ingest-0.7.39.zip)，解压得到 `nebulib-ingest` 目录。也可从源码的 `skills/` 中取得同名目录。请检查来源、技能说明和脚本。不要把这个目录装进 Obsidian 的插件文件夹。
2. 将整个目录放进 Agent 的技能目录。例如 Codex 可放在 `~/.codex/skills/nebulib-ingest/`。完成后应能直接打开里面的 `SKILL.md`。如已有同名技能，先检查差异并备份。也可直接请支持读取文件、运行 Python 的 Agent 打开该文件执行。
3. 在 Agent 使用的 Python 3.10+ 环境，从该技能目录运行 `python -m pip install -r requirements.txt`。仅需要 pypdf 和 PyYAML。可以让 Agent 在独立环境完成这一步。新开会话，确认它能找到 `$nebulib-ingest`。
4. 指定现有 Obsidian 库的根目录，如需先试用，请新建一个空库。可让 Agent 先运行只读命令 `python -B -X utf8 scripts/nebulib_cli.py survey --vault "库目录"` 核对路径。

脚本不自带模型，也不会后台监控目录。阅读、讨论和语义分类由你选择的 Agent 负责。如果 Agent 使用云模型，发给它的材料可能离开本机。请先确认论文和笔记的使用范围。外部 PDF 会复制到目标库，库同步服务也可能同步这些副本。

## 用三份示例从头体验

技能的 [assets/samples](../skills/nebulib-ingest/assets/samples/) 内有三篇一页的虚构音乐研究论文。人名、数字、DOI 均为演示，不能用于研究。先打开空的测试库，再把下面的话交给 Agent，换掉库路径即可。

> 用 $nebulib-ingest 把技能示例里的 01-rhythm.pdf、02-timbre.pdf 放进「我的测试库路径」。请先完成全文、中文精读和引文核对，然后比较按研究问题与按音乐要素组织星图的区别。让我看到试分结果，先别保存规则。

你可以先检查两篇的精读笔记，展开原文对照。第二篇引用第一篇。听众对音色的判断和演奏者的同步表现属于不同的研究问题。若你认可按问题组织的方案，可以这样回复。

> 星系叫「音乐研究」。采用音乐表演和音乐感知两个星团。把合奏同步放在表演下，把音色听辨放在感知下。按这个方案保存规则并归类。

如果回复修改了刚才的方案，Agent 会展示新预览，等你确认。接着试一次日常入库。

> 把同目录 03-violin.pdf 也纳入刚才的库，沿用已确认的规则，完成后告诉我归属、判断依据和待核项。

这时应能看到 **3 篇文献、2 个星团、2 条引用**。第三篇虽然换成小提琴，实际测量的仍是听众对音色的判断，适合「音乐感知 → 音色听辨」。点开它，在左侧切换精读、Markdown 全文和原 PDF，在右侧展开分类原句。星系名优先采用插件里已保存的名称，设置留空时使用向导的主题。

## 换成自己的研究

- **有 PDF**　直接给出文件或批次范围。已用右键导入的，提供同一份文件就可以续做。无需重新建笔记。纯扫描件、公式密集页面或错乱的多栏文本需要另行核对。可提供与原件一一对应的 OCR 文本。
- **有 Zotero**　提供明确的父条目键和本机数据目录。支持只读访问个人库的本地存储型 PDF。多附件时要分清主文和补充材料。群组库、外链附件或锁定数据库，可改用已核实的 PDF 和题录。不会修改 Zotero。
- **已有精读笔记**　说明只做分类。Agent 可以复用笔记与全文。只有笔记证据时明确标为暂定。核对同一论文的多个版本，不按标题强行合并。
- **已有规则**　沿用已批准的定义、纳入与排除条件。文字规则由 Agent 执行，符合已确认的精确短语组合时也可脚本归类。新增分支先讨论。仅靠题名或一个词不直接定组。跨团文献只占一个节点。
- **日后复核**　让 Agent 查询待核队列。可分别验证精读和分类。原件与笔记要与分类记录一起备份，旧文件备份位于数据目录的 `ingest-history`。不要将私人库、工作 JSON 或历史备份提交到公开仓库。

[操作与恢复](../skills/nebulib-ingest/references/operation.md) · [精读要求](../skills/nebulib-ingest/references/reading.md) · [分类向导](../skills/nebulib-ingest/references/wizard.md) · [分类证据](../skills/nebulib-ingest/references/classification.md)
