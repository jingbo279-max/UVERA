# Animation Guidelines

**最后更新**: 2026-03-21
**Source of Truth**: `src/design-system/tokens/animations.css`

---

## 动画系统

### Heartbeat（点赞心型）

```css
@keyframes heartbeat {
  0%   { transform: scale(1); }
  15%  { transform: scale(1.3); }
  30%  { transform: scale(1); }
  45%  { transform: scale(1.15); }
  60%  { transform: scale(1); }
}
```

- 用途：Heart 图标点赞动画
- Class: `.animate-heartbeat`
- 触发：`isLiked` 状态切换时

### Nav Icon Spring（导航弹跳）

```css
@keyframes navIconSpring {
  0%   { transform: scale(1); }
  20%  { transform: scale(1.32); }
  40%  { transform: scale(0.88); }
  60%  { transform: scale(1.16); }
  80%  { transform: scale(0.97); }
  100% { transform: scale(1); }
}
```

- 用途：Sidebar 导航图标 hover 弹跳
- Class: `.animate-nav-spring`
- 时长：0.45s ease-out
- 触发模式：`bouncingId` state + `onMouseEnter` + `onAnimationEnd` 清除

### Rainbow Glow（彩虹光晕）

- 用途：升级 CTA 按钮光晕效果
- Class: `.upgrade-glow`

### Background Breathe（背景呼吸）

```css
@keyframes bgBreathe {
  0%, 100% { opacity: 0.8; transform: scale(1); }
  50%      { opacity: 1;   transform: scale(1.05); }
}
```

- 用途：背景 mesh gradient 微动
- 时长：20s ease-in-out infinite

---

## Glass 过渡

所有 glass 变体共享统一过渡：

```css
transition: background 0.5s ease, box-shadow 0.5s ease, border-color 0.5s ease;
```

确保主题切换和状态变化平滑过渡。

---

## 设计原则

1. **物理感**：使用 spring/bounce 曲线模拟真实物理反馈
2. **克制**：只在关键交互点添加动画，避免过度装饰
3. **性能**：仅动画 `transform` 和 `opacity`（GPU 合成层），避免触发 layout/paint
4. **可访问性**：`prefers-reduced-motion` 下禁用非必要动画
