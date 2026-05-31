---
title: Reference Images
type: doc
status: active
owner: Leon
created: 2026-05-09
updated: 2026-05-09
tags: [design-system, refs]
---

# Reference Images

> **Purpose**: 上传给 Claude design tool 的视觉参考图打包目录。
> Claude design 进入项目后通过 `docs/design/iterations/DESIGN_SYSTEM_CONTEXT.md`
> 索引到这里读取参考图。

## 文件清单

### Reference inspiration
- `ref-orriso-browser-window.png` — orriso.com 浏览器窗口背景（Leon 第一张参考）
- `ref-gemini-fog-stage.png` — Gemini 生成的雾化舞台 ref

### Baseline (current build, mobile iPhone-class viewport)
- `baseline-mobile-discover-light.png` — `/discover` mobile light
- `baseline-mobile-discover-dark.png` — `/discover` mobile dark
- `baseline-mobile-create-light.png` — `/create` mobile light
- `baseline-mobile-create-dark.png` — `/create` mobile dark
- `baseline-mobile-library-light.png` — `/library` mobile light
- `baseline-mobile-library-dark.png` — `/library` mobile dark
- `baseline-mobile-profile-light.png` — `/profile` (SelfProfilePage) mobile light
- `baseline-mobile-profile-dark.png` — `/profile` mobile dark

## 使用流程

1. **Leon 把 ref 图保存到此目录** + commit
2. 上传到 Claude design 时，**只勾选 GitHub URL** + 这些 ref 图（不上传 .fig — Figma stale）
3. 在 Claude design 对话开头说："参考 `docs/design/iterations/DESIGN_SYSTEM_CONTEXT.md` 和 `docs/design/iterations/refs/` 中的图"

## 各图用途速查

| 文件 | 用途 |
|---|---|
| `ref-orriso-browser-window.*` | Task A 背景：light 高调灰 + atmospheric (Leon 最初理想方向) |
| `ref-gemini-fog-stage.*` | Task A 背景：冷蓝灰 + warm cream spotlight + horizon (Leon 后续 ref) |
| `baseline-create-*.*` | 当前实测，Claude design 调试时对比 before/after |

## 当前已落地的 spec (Task A)

`backgrounds.css` 已参数化为 8 个 CSS vars (在 `[data-channel="create"]`):
- `--create-corner-vignette-alpha`
- `--create-spotlight-y` / `-w` / `-h`
- `--create-spotlight-alpha`
- `--create-top-light-alpha`
- `--create-fog-start` / `-end-alpha`

详见 `DESIGN_SYSTEM_CONTEXT.md` Task A section。

## Task B (Layout 重构) — 待 Leon 提供 mock-up sketch

Create 频道 layout 改造 (3 大块 → SegmentedControl-card pattern + 中上 / 中下分区) 没有现成视觉 ref，
建议 Leon 在 Claude design 对话内 sketch / describe 目标 layout，让 Claude 输出实现 candidate。
