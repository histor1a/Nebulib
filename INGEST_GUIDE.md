# Nebulib 入库与分类向导

[安装插件](README.md#安装到自己的库)后即可浏览星图。希望有 Agent 帮你读论文和组织星团时，再安装可选的 **nebulib-ingest**。两者可以分开使用，通过 Obsidian 库里的文件交换结果。

| 你想做的事 | 入口 | 会得到什么 |
| --- | --- | --- |
| 把库内 PDF 放到图里 | 在文件列表右击 PDF，选择「纳入 Nebulib 星系」 | 原件链接和待整理的笔记 |
| 处理 PDF 或 Zotero 文献 | 在支持 Skill 的 Agent 中指定资料和目标库 | 全文、精读笔记和有依据的引文 |
| 设计第一套规则 | 让 Agent 比较样本文献，讨论检索习惯 | 试分预览，确认后保存星团、星座和标签规则 |
| 持续新增 | 让 Agent 沿用本库规则入库 | 可判断的直接归类，证据不足的单独列出 |

![合成练习在原生 Obsidian 中的效果，左侧精读、右侧星团、星座与分类原句](skill-example.png)

## 安装一次

**两个版本任选一个**。标准版 `nebulib-ingest-0.7.38.zip` 面向本地 PDF 或 Zotero。坚果云版 `nebulib-ingest-nutstore-0.7.38.zip` 包含标准功能，另有[个人库 WebDAV 引导和远端比对](variants/nutstore/references/nutstore.md)。使用后者时，下文目录名和技能名改为 `nebulib-ingest-nutstore`。不要同时启用两版。

**首次使用请配置自己的 Zotero Web API Key 和数字 User ID**，见[账号设置](skills/nebulib-ingest/references/zotero.md)。本地模式和示例无需联网。坚果云版另用个人应用密码。密钥只在本机配置，不要发送给 Agent。工具通过 Zotero 桌面端登记，脚本只读核验，无后台上传。

1. 下载 `nebulib-ingest-0.7.38.zip`，解压得到 `nebulib-ingest` 目录。也可从源码的 `skills/` 中取得同名目录。请检查来源、技能说明和脚本。不要把这个目录装进 Obsidian 的插件文件夹。
2. 将整个目录放进 Agent 的技能目录。例如 Codex 可放在 `~/.codex/skills/nebulib-ingest/`。完成后应能直接打开里面的 `SKILL.md`。如已有同名技能，先检查差异并备份。也可直接请支持读取文件、运行 Python 的 Agent 打开该文件执行。
3. 在 Agent 使用的 Python 3.10+ 环境，从该技能目录运行 `python -m pip install -r requirements.txt`。仅需要 pypdf 和 PyYAML。可以让 Agent 在独立环境完成这一步。新开会话，确认它能找到 `$nebulib-ingest`。
4. 指定现有 Obsidian 库的根目录，如需先试用，请新建一个空库。可让 Agent 先运行只读命令 `python -B -X utf8 scripts/nebulib_cli.py survey --vault "库目录"` 核对路径。

脚本不自带模型，也不会后台监控目录。阅读、讨论和语义分类由你选择的 Agent 负责。如果 Agent 使用云模型，发给它的材料可能离开本机。请先确认论文和笔记的使用范围。外部 PDF 会复制到目标库，库同步服务也可能同步这些副本。

## 用三份示例从头体验

技能的 [assets/samples](skills/nebulib-ingest/assets/samples/) 内有三篇一页的虚构音乐研究论文。人名、数字、DOI 均为演示，不能用于研究。先打开空的测试库，再把下面的话交给 Agent，换掉库路径即可。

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

[操作与恢复](skills/nebulib-ingest/references/operation.md) · [精读要求](skills/nebulib-ingest/references/reading.md) · [分类向导](skills/nebulib-ingest/references/wizard.md) · [分类证据](skills/nebulib-ingest/references/classification.md)
