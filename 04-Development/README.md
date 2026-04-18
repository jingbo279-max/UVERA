# Uvera — Frontend

AI-powered music streaming & content production platform · Frontend codebase.

---

## Tech Stack

| | |
|---|---|
| Framework | React 19 + Vite 7 |
| Styling | Tailwind CSS 4 |
| Icons | Phosphor Icons (`@phosphor-icons/react`) |
| Typography | Inter + Noto Sans SC/TC |
| Design System | Custom token system — `src/design-system/` |
| Planned migration | Next.js (SSR/SSG) |

---

## Quick Start

```bash
npm install
npm run dev      # Dev server → http://127.0.0.1:5176
npm run build    # Production build
npm run preview  # Preview build → http://127.0.0.1:4173
```

> **Ports are permanently fixed** (5176 / 4173, `strictPort: true`). Do not modify `vite.config.js`.

---

## Project Structure

```
04-Development/
├── src/
│   ├── components/          # Page-level UI components
│   ├── pages/               # Auth, Studio, Subscription pages
│   ├── design-system/
│   │   ├── tokens/          # CSS tokens (index.css, glass.css, buttons.css…)
│   │   ├── primitives/      # GlassSurface, GlassButton, Toggle, TextField…
│   │   └── composites/      # NavigationBar, TabBar, BottomTabBar, SearchField…
│   ├── data/
│   │   ├── mediaItems.js    # Media content config (placeholder, to be replaced by API)
│   │   └── channels.js      # Channel definitions
│   ├── hooks/               # useMediaQuery, useSidebarState
│   └── utils/               # colorExtractor, mediaParser
├── public/
│   ├── brand/               # Logo assets
│   └── assets/              # Media & covers (gitignored — managed by backend)
├── deploy/                  # Nginx config + deploy scripts
├── scripts/                 # Notion sync, token export, color tools
└── index.jsx                # App entry point
```

---

## Design System

Three-layer token architecture: **Primitive → Semantic → Component**

- Tokens defined in `src/design-system/tokens/index.css` (`@theme` block)
- Dark mode via `.dark` class — zero JS overhead
- Glass system: `liquid-glass`, `liquid-glass-clear`, `liquid-glass-dark`, etc.
- **Rule**: no raw Tailwind colors in components — semantic tokens only

### Breakpoints

| Name | Width | Sidebar Mode |
|---|---|---|
| Phone | < 792px | Overlay + BottomTabBar |
| Tablet | 792–1311px | Mini |
| Desktop | ≥ 1312px | Full |

---

## Channels

| ID | Name | Content Types |
|----|------|--------------|
| `clip-flow` | Clips | Short video, AI-generated clips |
| `story` | Story | AI stories, short dramas |
| `sound` | Sound | Single, Album, MV |
| `live` | Live | Live performance, digital concerts |

---

## Branch Strategy

| Branch | Purpose |
|--------|---------|
| `main` | Production — PR only |
| `dev` | Active development |
| `feature/*` | Feature branches → PR to `dev` |

---

## Links

- **Production**: https://u.mutao.xyz
- **Local dev**: http://127.0.0.1:5176
- **Figma**: https://www.figma.com/design/lKatfXIfgAii0NHTXenM71/UVERA.ai
- **Backend handoff**: [`../09-Documentation/Backend-Technical-Handoff.md`](../09-Documentation/Backend-Technical-Handoff.md)

---

*Last updated: 2026-04-18*
