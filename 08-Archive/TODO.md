# TODO — 待开发功能

> 记录已占位但暂未实现的功能，包含入口位置和对应页面规划。

---

## 🎵 播放列表 Playlist

**入口位置**
- `LightboxPlayer.jsx` → Remote 进度条下方 `播放列表` 按钮（当前仅样式，无 onClick）

**功能规划**
- 点击按钮展开一个播放列表面板（drawer 或 sheet 形式）
- 列表内容：当前同类型媒体的全部条目（即 `sameTypeItems`，已在 `index.jsx` 计算）
- 高亮当前播放项
- 点击列表项直接跳转到对应媒体（调用 `setLightboxItem`）
- 支持拖拽排序（可选，后期）

**对应页面 / 组件**
| 文件 | 说明 |
|---|---|
| `src/components/LightboxPlayer.jsx` | 按钮入口，需接收列表数据和切换回调 |
| `index.jsx` | 传入 `sameTypeItems` 和 `onNavigate` prop |
| `src/components/PlaylistDrawer.jsx` | 新建组件，列表 UI |

**涉及数据**
- `sameTypeItems`：同类型媒体数组（已在 `index.jsx` 的 lightbox prev/next 逻辑中计算）
- `lightboxItem.id`：用于高亮当前项
- `setLightboxItem`：切换播放项的回调

---

_最后更新：2026-02-22_
