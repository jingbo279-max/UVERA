# 延期决策记录（Deferred Decisions Log）

> 每一条都是**当前不做、但将来可能做**的设计决策。  
> 包含触发条件、所在文件、恢复成本，避免后续遗忘或重复讨论。  
>
> **查看方式**：Leon 询问「TODO」「待办」「有啥没做」「延期决策」等任一时，Claude 列出此文件条目 + 触发条件状态。  
> 不主动 session 开头扫描（避免噪音）。

---

## D-001 · 卡片 #tag 徽章变可点击

**记录日期**：2026-04-21  
**当前状态**：徽章纯展示，`rounded` (4px) 矩形，display-only  
**触发条件**（同时满足 3 条）：
- [ ] 内容量 > **50 条**（filter 后结果有意义）
- [ ] IA 里存在「标签聚合页」或「过滤态 feed」（如 `/tag/:tag`）或搜索复用可用
- [ ] 运营明确要求 tag-driven discovery（而非算法推荐主导）

**触发后的动作**（按 "Shape = Function" 规则）：
1. `src/components/MasonryGrid.jsx` 徽章 `rounded` → `rounded-full`（capsule）
2. 加 hover 态 + tap 态视觉反馈
3. 徽章热区扩至 ≥44×44pt（Apple HIG 点按最小值）
4. 整卡 tap 路径保持，tag 区域 `stopPropagation`
5. 实现点击行为（3 档可选）：
   - **A. 轻量**：复用顶部 search，点击 → 自动填入 tag 值 + 触发搜索（~30 行）
   - **B. 中等**：bottom sheet 弹出同 tag 的 6 条卡片（~100 行 + 新组件）
   - **C. 完整**：建 `/tag/:tag` 页面（~200 行 + 新路由 + SEO）

**相关讨论原文**：2026-04-21 recommended_content v2 milestone 收尾  
**相关规则**：`docs/DESIGN-SHAPE-RULES.md`（Shape = Function）

---

## 未来条目占位

<!-- 新的延期决策按 D-00X 格式加在下面 -->
