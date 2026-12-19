# Nebulib

[English](../README.md) · 简体中文

首次运行默认英文。在设置 → Nebulib → Language / 语言选择「简体中文」。切换前请保存正在编辑的内容，切换不会改写笔记或自定义标签。

在 Obsidian 里把文献笔记排成一张星图。按研究领域找一组论文，点亮其中一颗星，沿着引用线读到下一篇。

**桌面版 · 中英文切换 · 本地运行**　星图插件无需 Python、模型密钥或 Zotero。可选的入库向导使用 Python 和你自己的 Agent。

**0.7.39 预览版**　下方 0.7.38 链接是已发布的中文版本。体验双语版请使用相同版本的预览包，或从本分支构建。命令面板和侧边图标提示如未刷新，请重新启用插件。

**[下载插件](https://github.com/histor1a/Nebulib/releases/download/0.7.38/nebulib-0.7.38.zip) · [体验示例库](https://github.com/histor1a/Nebulib/releases/download/0.7.38/nebulib-demo-0.7.38.zip) · [入库与分类指南](guide.zh.md) · [版本说明](https://github.com/histor1a/Nebulib/releases/latest)**

![在原生 Obsidian 搜索 Scaling Laws，打开精读笔记和全文，再返回星图](demo.gif)

## 先用示例库体验

1. 下载 [nebulib-demo-0.7.38.zip](https://github.com/histor1a/Nebulib/releases/download/0.7.38/nebulib-demo-0.7.38.zip)，完整解压，保留隐藏目录。GitHub 自动生成的 Source code 压缩包只含源码和示例数据。
2. 在 Obsidian 选择「打开本地仓库」，选中解压后的 **Nebulib Demo**，这一层应直接看到 literature 和 fulltext。
3. 检查插件来源和代码，确认信任后允许第三方插件。在「设置 → 第三方插件」开启 **Nebulib**。示例包已放入插件文件，默认不替你启用。
4. 按 Ctrl+P（macOS 用 Cmd+P），搜索 Nebulib，运行「打开 Nebulib 文献星图」。

看到 **10 篇文献、10 篇笔记、4 个领域、14 条引用** 就可以开始了。点击左下角「方法与工具」筛选 4 篇，点「总览」返回。在底部搜索 **Scaling Laws**，点击唯一结果，再点 **全文** 查看正文。「总览」退出阅读，「清除」清空搜索。

示例的作者、论文、DOI 和引用均为演示数据。星云颜色表示领域，星色表示年份，形态表示文献类型。多领域论文只画一颗星。星座虚线表示组织关系，引用线来自已有的引用数据。

将鼠标悬停在中央黑洞上可查看当前星系名称，点击黑洞即可改名。保存后，已打开的星图会同步显示新名称。未设置时先读分类体系里的研究主题，两处都没填时显示 Nebulib。十字星芒标记全星系最近纳入的 10 篇，按 ingested_at、created、文件创建时间依次取值。同一时间按文件创建时间、文献标识排序。无可用时间的不参与。筛选不会递补。旧库复制或迁移可能改变文件创建时间。想找特定年份的文献，请用「出版年份」。

## 安装到自己的库

先备份。下载 [nebulib-0.7.38.zip](https://github.com/histor1a/Nebulib/releases/download/0.7.38/nebulib-0.7.38.zip)，将解压后的 main.js、manifest.json、styles.css 直接放到 `<库目录>/.obsidian/plugins/nebulib/`。重启 Obsidian 并按上面第 3、4 步启用。若列表为空，检查有无多套一层目录。自定义配置目录请替换 .obsidian。升级时仅覆盖这三个文件。

## 添加文献

把 PDF 放进库，右击文件，选择「纳入 Nebulib 星系」。插件保留原件并新建一篇待分类的笔记。可手动分团，也可以让 Agent 整理全文、精读笔记和分类建议。

[手动入库与分团](guide.zh.md#先把文献放进来) · [安装可选的入库向导](guide.zh.md#安装一次)

<details>
<summary>手动建笔记、对接已有文献库及备份</summary>

默认扫描 literature 及子目录。也可在插件设置里修改笔记目录，保存后刷新。试着在 literature 下新建一篇 Markdown 笔记，文件第一行开始写入以下内容。

```markdown
---
title: My first paper
author: Demo Author
year: 2025
tags: [reading]
---

这篇论文解决了什么问题？
```

手工建笔记时至少填写 zotero_key、doi、author 中的一项。插件按 Zotero 键、转小写的 DOI、笔记路径依次选择身份标识。同一标识只显示一次。只靠路径识别时，改名或移动会改变身份。

- 普通笔记可直接搜索。分团和引用数据可以由配套 Skill 准备，插件本身不会自动分析全文或同步 Zotero。参考 [示例数据](../demo-vault/nebulib-data/) 和 [分类模板](../presets/general-academic/taxonomy.v1.json)。笔记内容变化会使原有分类哈希失效。
- fulltext 存放只读 Markdown 全文，笔记里用 fulltext_path 指向库内文件。reports 存放简报。nebulib-data 保存分类、布局、标签、关系和简记，请一同备份。请勿使用以点开头的隐藏数据目录。
- 在阅读器中保存正文编辑会写回原笔记。点击 Zotero 链接会尝试打开本机客户端。
- 禁用插件后可移除插件目录。原笔记和 nebulib-data 会保留。

底部「文献」按当前星系的文献标识去重，跨星团只计一次，包含基础与共性和待分类文献。筛选只改变高亮范围。「笔记」统计收录的笔记文件，同一篇文献可以有多份笔记。

</details>

## 切换星空风格

在「设置 → Nebulib → 星空风格」直接选择，或在命令面板运行「Nebulib · 切换星空风格」循环预览。当前库会记住你的选择。

- **星潮**（默认）在起伏的星云中铺开细光流，中央黑洞周围有旋转的金色星尘。
- **深空**保留云气流动和黑洞，收起星团光流与中央星尘。
- **经典**沿用原来的星云、背景与黑洞画法。

拖动画布平移，滚轮缩放。悬停在文献星上可查看引用，选中文献时背景动效会暂停。也可开启系统的减少动态效果。星云里的细弧是装饰，不能点击，只有连接文献星的引用线表示引用关系。星团按所含文献数量留出间距，待核文献在外围单独成团。总览会避开左上角图例和底部控件。三种风格共用布局，切换时保持当前取景、所属星团与引用数据。

星云的范围和亮度随所属文献数逐渐增加。小星团留出更多星间空隙，外围流线更少。

从第五个星团开始，新星团优先插入与它共用文献或有引用关系的星团旁边。相邻星团会沿圆周让位，中央的「基础与共性」星云随星团增多而扩大。保留 `nebulib-data/layout/cluster-slots.v1.json` 可延续布局。视野缩放和团内文献的位置仍会调整。

## 阅读入口

点击「全文」优先用笔记的 `pdf_key` 在 Zotero 打开 PDF。没有有效附件键时，依次使用库内 PDF 和已关联的 Markdown 全文。三者都没有时按钮置灰。可用「Zotero 条目」查看父项。PDF 与文本不会自动互相转换。 全文 Markdown 路径由 fulltext_path 指定，doi 用于打开 DOI 页面。

右栏先展示所属星团和分类依据，其他标签集中在简记之后。原笔记中的常见重复链接行只在预览中隐藏。

<details>
<summary>期刊指标与 Zotero Style 设置</summary>

## 哪些功能需要额外配置

| 功能 | 需要什么 | 数据去向 |
| --- | --- | --- |
| 浏览、搜索、分类、右键 PDF 建笔记 | 桌面版 Obsidian 和库内文件 | 本地运行。右键建笔记只关联文件，不提取正文 |
| 影响因子、JCR 四分位、中科院分区 | 笔记字段或可选的本机 Zotero Style 缓存 | 缺刊名时可用条目键查询本机 Zotero，不联网查询指标 |
| 打开附件或 DOI | Zotero 桌面端和有效键，或有效 DOI | Zotero 自行管理同步。点击 DOI 会把标识发给 doi.org，可能转到出版商 |
| 引用连线 | 笔记中的 references_dois 或入库工具匹配的参考文献 | 只匹配库内文献，不联网抓取引用 |
| 可选的全文提取 | Python 3.10+、pypdf、PyYAML | 本地解析，无需 PyMuPDF。扫描件需自行 OCR 并校对，数据去向取决于 OCR 工具 |
| 精读和分类向导 | 支持 Skill 的 Agent，两个版本任选其一 | 云端 Agent 可能接收全文和笔记，使用前先核对权限 |
| 在线核验 Zotero 个人库 | 自己的只读 API Key、数字用户 ID 和 `--web` | 向 Zotero 请求条目和附件元数据 |
| 坚果云副本核验 | 坚果云版、账户、应用密码和 `--dav` | 经 HTTPS 下载指定附件压缩包到本地比对，核验工具不上传 PDF |

不要把密钥或密码写入聊天、笔记、命令参数或公开问题。库同步和其他插件有各自的数据处理方式。

## 期刊信息

右栏优先读取笔记属性。下例的刊名、影响因子和分区均为虚构演示。只填写已核实的值，年份按对应指标的来源填写。JCR 与中科院分区独立显示，不相互换算。只显示有数据的指标和年份。添加属性会改变笔记哈希，已有分类需复核。

```yaml
journal: "Journal of Stellar Networks (Demo)"
impact_factor: 6.8
impact_factor_year: 2024
jcr_quartile: Q1
jcr_year: 2024
cas_zone: 2区
cas_year: 2025
```

### 可选的 Zotero Style 本机缓存

公开版默认关闭「读取本机期刊指标」。开启后，选择文献时若笔记没有刊名，插件按 zotero_key 向本机 127.0.0.1 的 23119 端口查询个人库条目，需要 Zotero 已启动并开放本地 API。双方 DOI 均存在却不一致时停止匹配。插件只读用户主目录下的 Zotero/zoterostyle.json，按刊名匹配已有缓存，不写回笔记，不访问远程指标服务。自定义数据目录暂不支持。

缓存中的 sciif、sci 和 sciUp 分别用于影响因子、JCR 分区和中科院升级版大类。缓存可能过期，未提供年份时省略年份。无匹配时隐藏缺失项。

</details>

## 撤回分类移除

标签文字只供查看。点击旁边的 × 后，5 秒内再单击「确认移除」才会生效。选中同一篇文献，点击右栏「撤回移除」即可恢复该项。记录保存在库内，支持重新打开后撤回。仅适用于本版开始记录的移除操作。

<details>
<summary>开发者 · 构建与测试</summary>

## 从源码构建

使用干净的源码副本，保持 LF 换行。需要 Python 3.10+ 和 Node.js 22+。在仓库根目录运行以下命令。

```sh
python tools/build_plugin.py
python tools/verify_release.py
node --check release/nebulib/main.js
node --test
```

额外检验配套技能时，在独立 Python 环境执行以下命令。

```sh
python -m pip install -r skills/nebulib-ingest/requirements.txt
python -B -X utf8 -m unittest discover -s tests
```

插件、示例库和可选技能分别输出到 release/。打包脚本会读取 demo-vault，请勿向发行用的示例目录添加个人内容。

</details>

[MIT License](../LICENSE) · [首版说明](https://github.com/histor1a/Nebulib/releases/tag/0.7.38)
