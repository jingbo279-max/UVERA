# Dev Log Policy

> **Status**: Live policy effective **2026-05-13**.
> **Authority**: 费 (project lead) — confirmed with Leon (产品).
> **Scope**: All UVERA developers (current: 费 + Leon + Claude;
> future: contractors, new hires).

## What it is

A **daily team activity log** living in the admin backend, surfaced
under Admin Dashboard → **Dev Log** tab. Each entry covers one day
and captures what shipped, what broke, what we decided, and what we
did operationally.

Think of it as the team's diary — searchable, cross-author, durable,
and visible to non-engineering team members (Leon) without git access.

## Why we have it

1. **Cross-team visibility** — Leon (产品 / 甲方接口) can see what
   the engineering team is doing without reading git log.
2. **Audit trail** — every entry has `created_by` + `updated_by`.
   When something breaks 6 weeks later we can trace context fast.
3. **Onboarding** — future contractors / new hires read the log
   instead of asking "what happened in May?"
4. **Post-mortem aid** — production incidents are easier to diagnose
   when you can see what changed in the days leading up.
5. **Release notes seed** — when we tag the next version, the dev
   log entries from the period are the source material for
   `public/release-notes.json`.

## The discipline

### Who writes

**Everyone who shipped code or did ops work that day.** Specifically:
- 费 (full-stack)
- Leon (frontend / design, when contributing code or making decisions)
- Future contractors / employees — onboarded with this doc as required reading

If multiple people contributed, the entry can have multiple authors;
add yourself to the `authors` array on edit.

### When to write

**By end-of-day on any non-trivial activity day.** Triggers:

- ✅ **Release tagged** (e.g. v1.1.2) — write a release-level summary
- ✅ **Feature shipped to production** — even if it's a small one
- ✅ **Bug fixed** that was visible to users or ops
- ✅ **Ops action** — ran a migration, changed an env var, debugged a tester report
- ✅ **Decision made** that affects future work (e.g. "Lite plan pivoted from trial to one-time")
- ✅ **Investigation** — even if it didn't reach a conclusion, log the hypotheses

**You can skip a day if:**
- Truly no work happened (weekend, holiday, sick day)
- Pure code refactor with no functional change AND no decision change
  (still leave a one-liner so the gap isn't suspicious)

### What goes in

**Required fields:**

| Field | Purpose |
|---|---|
| `entry_date` | The day the entry covers (UTC) |
| `title` | Short headline — e.g. "v1.1.2 released, upload triage" |
| `body` | Markdown body — see structure below |
| `authors` | Who contributed today |
| `tags` | Categorization for filtering |

### Body structure (recommended template)

Markdown free-form, but most days fit this shape. **Use headings.**

```markdown
### Released v1.x.x   <!-- if a release went out -->

- Bullet of what shipped
- Bullet 2

### Bug fixes / hot patches

- What broke, what we did, what to watch for next

### Ops

- Migrations run
- Env vars changed
- External services touched (Stripe, Resend, Cloudflare, Supabase, ...)

### Decisions

- Anything affecting future work
- Link to relevant decision docs (docs/decisions/YYYY-MM-DD-*.md)

### Investigations

- Tester reports, debugging threads
- Even if unresolved — log the hypotheses + next-step

Commits: short-sha1 short-sha2 ...
```

End with a line listing relevant commit SHAs so future readers can
jump straight to `git show`.

### Tag taxonomy

Use lowercase, comma-separated. Conventional tags:

| Tag | When to use |
|---|---|
| `release` | A new version was tagged |
| `feature` | New functionality shipped |
| `fix` | Bug fix |
| `refactor` | Code rework without behavior change |
| `devops` | Build, deploy, CI, infra |
| `ops` | Manual production work (SQL, env vars, external service config) |
| `ux` | Design polish |
| `pricing` | Price/billing change |
| `compliance` | Legal / privacy / safety |
| `investigation` | Debugging or research without conclusion |

Multiple tags per entry are fine. The admin UI lets you filter by tag.

## How to access

### Read

Admin Dashboard → left sidebar → **Dev Log**. Entries sorted newest
first. Tag chips filter the list.

### Write

Click **+ New entry** in the Dev Log tab.
- Date defaults to today
- Authors defaults to `fei` (we should make this dynamic later but
  this gets us started — just type yours)
- Body is a markdown textarea
- Save → appears in the list immediately

To edit an existing entry, click **Edit** on that entry's row. Edits
are tracked via `updated_by` + `updated_at` so we can see who
modified what.

### Backup / export

The entries live in `public.dev_log_entries`. Standard Supabase
backups include them. For ad-hoc export:

```sql
SELECT entry_date, title, authors, tags, body
  FROM dev_log_entries
 ORDER BY entry_date DESC;
```

## Anti-patterns

❌ **Skipping days because "nothing happened"** — if anything reached
production (commits, deploys, env changes), write a line.

❌ **Catch-up entries weeks later** — the discipline only works if it
happens within ~24 hours. If you fall behind, write one entry
summarizing the gap rather than fabricating per-day entries.

❌ **Marketing-style copy** — this is for the team, not users. Be
direct: "fixed checkout 500 error because Stripe rotated keys" not
"enhanced our payment infrastructure for greater reliability."

❌ **Pasting commit messages verbatim** — commits already exist. Use
the log to add CONTEXT: why we shipped, what we tried first, what we
deferred.

❌ **Linking only to commits** — anyone reading the log should be able
to understand the day WITHOUT clicking through to git.

## Future improvements (not yet decided)

- Auto-generate first draft from `git log --since='1 day'` + LLM summarization
- Show on user-facing public timeline for transparency (separate from
  release notes)
- Slack/Discord webhook on new entries (notify team)
- "@mention" syntax so reading another author's entry surfaces in
  notifications

If you want any of these, file an issue or write up the proposal in
`docs/decisions/` and discuss.

## Initial seed

The migration `migrations/20260513_dev_log.up.sql` seeded entries for
**2026-05-11, 2026-05-12, 2026-05-13** covering the v1.1.1 → v1.1.2
work and the upload-regression triage. Subsequent days are everyone's
responsibility to fill in.

---

## TL;DR for new contributors

1. You did work today → write an entry in Admin → Dev Log → New entry
2. Date = today, authors = your handle, tags = pick from list above
3. Body = markdown bullets, use the recommended structure
4. End with commit SHAs
5. ~3 minutes a day. Skip days only if no production-relevant work happened.
