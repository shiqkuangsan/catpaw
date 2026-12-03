# AGENTS.md

This repository is the source of CatPaw, a delivery ledger for coding agents.
The version is owned by `src/runtime/VERSION` and `package.json`.

## Layout

| Path | Role |
|---|---|
| `src/runtime/policy.md` | Agent policy: when to start Work, checks, gaps, finishing, review, several sessions |
| `src/runtime/lib/` | CLI implementation; the code is the board format authority |
| `src/runtime/snippets/` | Host instruction block, Claude Code and Codex hooks, Git pre-push |
| `tests/` | Executable behavior tests |
| `docs/` | Maintainer rationale and ADRs; not shipped |

The current design is
[ADR-0035](docs/decisions/0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
as amended by ADR-0036 to ADR-0044, ADR-0047 and ADR-0048. Earlier ADRs are history.

## Boundaries

- Source changes do not install anything. `~/.catpaw/` may hold an older
  installed runtime; do not modify it without explicit approval.
- Project `.catpaw/` boards are user data. Converting a real board is a separate
  authorization per project; preview with `catpaw convert` first.
- Records, checks and CLI output never grant permission. Commits, pushes, PRs,
  publishing and destructive operations follow the user's and host's rules.

## Editing Rules

- Keep the concept set at Work, Check, Gap, Note. A new concept, field, command
  or file needs a real failure it prevents and an ADR.
- An addition to `policy.md` needs a trial observation or a recorded failure
  that it answers, named in the changelog entry. Rewording and removal do not.
- Policy and runtime-facing docs are Simplified Chinese; code, tests and ADRs
  are English.
- Update `VERSION`, `package.json` and `CHANGELOG.md` when behavior or board
  format changes.

## Verification

```bash
npm test
```
