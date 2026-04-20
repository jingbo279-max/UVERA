# 致费 · recommended_content.type 列清理征询

> 发起人：Leon（前端团队） · 日期：2026-04-21  
> 状态：**征询中，等你拍板**  
> 紧迫度：低（不 block 当前工作，现状可无限期保持）

## 背景

上周落地的 recommended_content v2 给表加了 `media_kind`（Video / Image / Live）+ `tags text[]`（#MV / #Trailer / #Vlog / #TVC / #Promo / #ShortDrama）之后，旧的 `type` 列（enum：`VIDEO / IMAGE / MUSIC / AUDIO / DESIGN / LIVE / STORY / ALBUM / FILM`）在内容分类维度上已经和新体系**功能重叠**。

admin `/admin/dashboard` 编辑器里当前的 **Classification Type** 下拉（`legacy — also fill Classification below`）正是 `type` 列的写入入口。运营反馈：双填一次内容要点两个下拉，冗余感明显。

## 但 `type` 不是纯 legacy —— 它还在活跃消费中

代码调研结果（前端侧）：

| 位置 | 消费 `type` 做什么 | 迁移到 media_kind 的阻力 |
|---|---|---|
| `src/utils/normalizeRecommended.js` DB_TYPE_MAP | 派生 slug / category label / **aspectRatio 默认值**（9 档各异） | 9 → 3 失粒度，AR 会默认错 |
| `src/components/MasonryGrid.jsx:305` TypeIcon | 9 个 slug 各对应独立 Phosphor 图标 | 失粒度，所有 Video 变同一个图标 |
| `src/components/MasonryGrid.jsx:625` on-chain 徽章 | `['clip','story','film','parallel'].includes(type)` 过滤 | 条件需要显式迁移到 media_kind + tags |
| `src/api/adminService.js:87` INSERT payload | 写 `type` 到 DB | 需你确认 DB 约束 |

结论：**`type` 不能无条件删**，它在视觉层（图标 + 默认 AR）和业务层（上链条件）都还有真实价值。

## 我们准备的 3 条路径

### A. 改名（零风险，前端独立做）
- 下拉保留 9 档不变，标签从 **"Classification Type (legacy — also fill Classification below)"** 改为 **"Visual Preset (icon + default AR)"**
- 向运营明确：这是"视觉预设"，不是"内容类型"
- 内容分类权威明确是 `media_kind` + `tags`
- **无 DB / API 改动，无需你审阅**

### B. 改名 + 折叠（小风险，前端独立做）
- A 基础上，把该下拉放进 `<details>Advanced</details>` 默认折叠
- 默认值根据 `media_kind` 自动推（Video→VIDEO / Image→IMAGE / Live→LIVE），运营要精调才展开
- 主表单视觉干净

### C. 真删掉（需你拍板）
- 删除 admin UI + 服务端自动派生 `type`
- 需要你回答三个问题才能落地：

  1. **`recommended_content.type` 在 schema 上是否 NOT NULL？是否有 CHECK 约束或 enum？**
     - 若 NOT NULL，前端继续写入；若可空，可 INSERT 时省略
  2. **后端（worker / 分析脚本 / 推荐算法 / 同步任务）有没有读 `type`？**
     - 若有，得先迁移读端到 `media_kind`
  3. **是否可以加一个 BEFORE INSERT trigger，按 `media_kind` + `tags[0]` 自动派生 `type`？**
     - 例如：`media_kind=Video + tags[0]=#MV → type=MUSIC`
     - 这样 admin UI 删干净，DB 数据仍保留 `type` 兼容存量消费方

## 我们的倾向

Leon 暂时倾向 **B**（视觉干净 + 保全功能 + 给 C 预留路径），但**没有时间压力**。你现在忙其他事的话 **A 或现状**都 fine，你有空拍板 C 的时候我们再动。

**不动 = 不会有任何负面影响**，只是运营每次创建内容多点一个下拉。

## 关联

- 落地计划：`/Users/sunjingbo/.claude/plans/polished-bubbling-yao.md`
- 延期决策记录：`docs/DEFERRED-DECISIONS.md`
- 现场列表数据：12 条 recommended_content 均已通过新体系标注 `media_kind` + `tags`（6 种 tag 全覆盖）

---

*@费 看到后回复 A / B / C + 三问答即可，或者说"保持现状"都行。不用赶。*
