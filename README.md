# Uvera

AI-powered music streaming & content production platform.

**Created**: 2026-02-05 · **Owner**: Sun Jingbo · **Contact**: leonsuen@gmail.com

---

## Overview

Uvera is an AI-driven multimedia content creation and streaming platform, enabling everyone to produce professional-quality audio-visual content.

---

## Repository Structure

| Directory | Contents |
|-----------|----------|
| `01-Brand` | Brand identity, voice & tone guidelines |
| `02-Design-System` | Design tokens, component specs, mobile rules |
| `03-Product` | PRD, SRS, WBS, feature backlog |
| `04-Development` | Frontend source code (React + Vite) |
| `05-Research` | Market research, pricing references |
| `06-Meetings` | Meeting notes |
| `07-Decisions` | Architecture & product decision records |
| `08-Archive` | Archived documents |
| `09-Documentation` | Technical handoff docs for backend |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend Framework | React 19 + Vite 7 |
| Styling | Tailwind CSS 4 |
| Design System | Custom token system (Primitive → Semantic → Component) |
| Icons | Phosphor Icons (`@phosphor-icons/react`) |
| Typography | Inter (Latin) + Noto Sans SC/TC (Chinese) |
| Deployment | Nginx on Alibaba Cloud → Cloudflare (planned) |

---

## Branch Strategy

| Branch | Purpose | Push Policy |
|--------|---------|-------------|
| `main` | Production baseline | PR only |
| `dev` | Active development | Direct push (Leon) / PR (team) |
| `feature/*` | New features | PR → `dev` |
| `hotfix/*` | Urgent fixes | PR → `main` + `dev` |

---

## Frontend Setup

See [`04-Development/README.md`](04-Development/README.md) for local development instructions.

---

## Production

- **URL**: https://u.mutao.xyz
- **Server**: Alibaba Cloud · 47.102.201.142
- **SSL**: Valid until 2026-05-13

---

## Links

- Figma Design: https://www.figma.com/design/lKatfXIfgAii0NHTXenM71/UVERA.ai
- Backend Handoff: [`09-Documentation/Backend-Technical-Handoff.md`](09-Documentation/Backend-Technical-Handoff.md)

---

*Last updated: 2026-04-18*
