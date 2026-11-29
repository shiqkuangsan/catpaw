# ADR-0039: Plain Policy Without Numbered Rules

Status: Accepted

Date: 2026-11-25

## Context

ADR-0035 framed the agent-facing model as four nouns and five rules. The same
five rules were repeated in `policy.md`, the `AGENTS.md` snippet and both
READMEs, and `policy.md` grew to 68 lines of dense "must/never" phrasing.

Two of the five rules do not change what an agent does:

- Rule 1 (records and output never grant permission) restates what every host
  already enforces. CatPaw's own boundary is one sentence in the policy intro.
- Rule 5 (one writer per mutable scope) is general multi-agent advice that
  CatPaw neither records nor checks. Its useful half, that an independent
  checker is not the implementer, already belongs to the independent Check
  description.

The snippet repeated four of the policy's points in a host instruction file,
where every line costs context in every session.

## Decision

- `policy.md` keeps only what agents do not do by default: record a failure
  before fixing it, map every unverified statement to a Gap, leave Gap
  acceptance to the user, use captured checks, keep Next current, and do not
  rewrite records when `finish` refuses. It is written in plain sentences,
  without numbered rules.
- The `AGENTS.md` snippet becomes one line: run `catpaw status`, then follow
  `catpaw policy`.
- The READMEs describe what `finish` and `gate` refuse instead of listing five
  rules.

No CLI behavior or board format changes. `rules.mjs` still enforces the same
completion conditions.

## Consequences

The policy is about half as long and has one source. Permission and
single-writer guidance now rely on the host's own rules. If a trial shows
agents treating CatPaw records as authorization, restore an explicit sentence.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0038](0038-forward-and-record-check-stdin.md)
