# Agree on a taxonomy

Survey existing groups and constraints. Compare at least two plausible arrangements using real overlaps, sample counts and ambiguous cases. Clusters represent fields and constellations represent narrower branches. Preserve stable identifiers. Put trial assignments in sample and distinguish unassessed branches from explicit empty arrays.

Preview `N wizard --vault V --proposal draft.json`. Show the user proposed rules, affected records and unresolved cases. Wait for explicit approval of this exact preview. Then repeat with `--accept TOKEN --apply` using the returned token. Preview changes again if the inputs change.

# 首次建库和调整

## 先看已有材料

运行 `N survey --vault V`，其中 `N` 代表本技能的 Python 入口。检查主题名、分类文件和现有人工标签，先问用户是否沿用其已表达的分类意图。已有明确指示就照做。分类方案影响整个库，不能把一次分组请求自动扩为全库改造。

阅读授权范围内有代表性的精读笔记与证据。覆盖主要方向、跨界文章和最难放置的反例，说明抽样范围。没有样本时先完成指定文献入库，或在用户明确希望先建空体系时只讨论边界，不编造分布。

## 主持讨论

1. 弄清用户打开星图时最想找什么，优先问会改变一级分类的问题。例如日常按研究问题找论文，还是先定位方法和工具？星系名称可暂留 Nebulib。
2. 根据文献提出适合的方案。有真正的取舍时比较两套，分别说明典型文章、各团篇数、跨团和暂未归属篇数。不要把论文类型、年份、方法、对象都堆为同级星团。适合交叉筛选的属性留给标签。
3. 星团使用长期稳定的代码和易读名称。写清定义、纳入条件、排除条件、反例。星座对应团内更具体的问题，使用 `父代码.小写分支名`，分支名可含数字和短横线。没有充分依据时可以没有星座。星体位置交给插件，不手写坐标。
4. 就边界让用户做真实选择，例如某篇同时研究方法和应用，是否跨团，还是方法只作标签。不要反复追问能从原文直接核实的事实。

## 试分、确认与生效

参照 [城市研究示例](../assets/proposal.json) 在库外写方案。必须按实际研究改写，勿套用样例学科。`base_sha256` 取本次 `survey` 结果。已有体系时保留 `taxonomy_id`，沿用原代码，更新完整 `clusters` 和不含成员的 `branches`。原有星座成员由程序保留。可省略不变的字段。`custom_facets` 支持标量和配对维度。

- 文字规则由 Agent 执行，无需配置关键词。可选 `match` 仅在用户同意用明确的短语组合自动判断时启用。`all` 至少两个独立正信号，必须同在一条已核验的全文结论摘录中；`any` 如非空则至少命中一个，`exclude` 在任一结论摘录出现即否决该规则。明确列出否定表达和典型假阳性。分支还需要命中父团。只检查原句，无法识别所有语义反转，复杂规则留给 Agent。
- 在 `sample` 填入本轮 Agent 语义试分，按 `{"文献ID":{"clusters":["SHADE"],"branches":["SHADE.streets"]}}` 组织。明确评估后无归属时用空数组，未评估星座时省略 branches。计数为 null 表示尚未评估，0 表示参与评估但没有命中，结合 assessed_counts 和 assessed_branch_counts 报告样本量。缺少语义试分时只模拟已启用的明确规则。`N wizard --vault V --proposal draft.json` 返回 `trial_counts`、`overlap`、`unmatched` 和逐篇依据类型。试分不等于已核验分类。跨团文献会出现在多组计数中，总数按 ID 去重。
- 给用户展示方案和会改变的内容，包括触发词组、未归类样本及已有结果需复核的范围。等用户明确同意后才执行 `N wizard --vault V --proposal draft.json --accept TOKEN --apply`。`TOKEN` 取用户刚审核的那一次 `approval_token`，出现变化要重新预览。令牌只能防止误用旧预览，不能代替用户确认。
- 规则保存后，运行授权范围内的 `auto` 与 [语义分类](classification.md)。试分结果不会自动转正。已有分组未被重写，实际用到的星团或星座条件、全局核对标准变动时，相应的受管分类会在 `queue` 中提示复核。需要拆分时先并列新旧代码并展示影响，确认后逐篇核验。删除或重命名稳定代码属于显式迁移，向导不会自动执行。
