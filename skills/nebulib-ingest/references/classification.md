# Classifying papers

Preview `N auto --vault V --key ID` against approved rules. Review the remaining papers individually. Respect manual overrides. Use current hashes, the [decision example](../assets/decision.json) and exact evidence for each assignment. Choose a cluster alone when no branch fits. Leave shared and pending records without invented memberships.

Preview `N classify --vault V --input decision.json` before applying. Use `--replace` only after reviewing the old decision with explicit permission. Run validate and queue for each affected ID. Report stale evidence and unresolved cases.

# 按已确认规则归类

`N` 代表本技能的 Python 入口。`N survey --vault V --key ID` 读取当前规则和人工约束。用 `N auto --vault V --key ID` 预览已启用的明确匹配规则，再按授权加 `--apply`。检查每条结论能否支持命中项，发现歧义时停止自动采纳并报告。既有正式判断不会被 `auto` 覆盖。规则之外的语义判断由你在这次入库中完成。

## 如何判断

- 阅读精读与全文，逐个对照已批准的纳入与排除条件。不要仅凭文件夹、题名、作者、关键词或引言背景决定归属。多项核心贡献可以跨团，同一文献只占一个节点。
- `assigned` 有至少一个星团。逐个给出相符的原句。星座只在父团成立、分支条件也满足时加入。星座的摘录还必须存在于该文献的精读笔记。综述在星座中记为覆盖，原始研究记为贡献。
- `common` 用于明确符合用户所定共性范围且有证据的文献。没有合适类别、无法核实或证据冲突时使用 `needs_source_check`。不要臆造新代码。将真正的新研究方向整理成候选供下轮讨论。
- 人工指定、否决优先。不改人工侧录。用户指定的分组与原文判断冲突时保留人工选择并报告分歧，不自动撤销。

## 写入与核验

按 [决策样例](../assets/decision.json) 提供该篇 `id`、`note_sha256`、`fulltext_sha256`、`rules_sha256`、`disposition` 与 `reason`。所有摘要取自最新 `survey`。用 `N classify --vault V --input decision.json` 预览并在授权范围内加 `--apply`。

- `assignments` 每项含 `code`、`quote`，可加 `line` 定位重复句。`branches` 每项含 `id` 和 `quote`。默认从本篇全文核对。只有源笔记可用时在相应项注明 `"source":"note"`，摘录须逐字来自笔记正文，适用于暂定归属，不能称为原文核验。
- 共性文献将 `assignments`、`branches` 留空，另用 `"evidence":{"quote":"逐字证据"}`。待核文献只写身份、摘要、处置态和待核原因，不加归属或猜测标签。
- 可选的 `facets` 按字段给出值数组，例如 `{"objects":["街道"],"paper_type":["原始研究"]}`。仅使用插件字段与当前分类定义。需要保留配对关系时按当前 `custom_facets` 的 `subfields` 在 `paired_facets` 中按行给出，不要将两个不同案例的属性拼接。
- 只有当前用户已授权重审特定文献且看过既有依据时才能用 `--replace`。先核对旧标签、成员、旧证据和现行规则，新的决定完整取代该篇原自动判断。若规则变动，报告需复核的范围。不要更改其他文献。
- 用 `N validate --vault V --key ID` 检查。未通过时查 `reasons` 并处理来源或保留待核。此检查验证可追溯性，不能判断作者的结论是否成立。展示自动处理后仍需用户决定的边界情况。
