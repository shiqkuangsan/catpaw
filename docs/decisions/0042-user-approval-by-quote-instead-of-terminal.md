# ADR-0042: User Approval By Quote Instead Of Terminal

Status: Accepted; session enforcement removed by ADR-0044

Date: 2026-11-29

## Context

ADR-0040 let a person approve risk high Work only by running `catpaw approve`
in an interactive terminal, so that an Agent could not record a user's remark
as a review. The user rejected this the same day: nobody opens a terminal for
every high-risk Work. Their intent is that another Agent reviews by default, and
that the user's own active decision always prevails over that default.

The independent review of W-007 (session `claude:a4c20d54a2b0`) also found that
`check` printed its finish verdict from the unstamped in-memory entry, so the
verdict right after a write was wrong in both directions, and confirmed that a
Claude Code sub-agent inherits its parent's `CLAUDE_CODE_SESSION_ID`. It noted
that a Codex agent may get a real PTY through unified exec, which would have
defeated the terminal check anyway.

## Decision

- `catpaw approve <id> --quote "<user's words>"` records the user's explicit
  approval as a passed independent Check with `attest: user` and the quote. It
  needs no terminal and may be run by the implementing Agent; it refuses
  without a non-empty quote.
- The interactive terminal flow and terminal `reject` are removed. Existing
  `attest: human` records still qualify.
- Policy: arranging review by another session is the default. An approval is
  recorded only when the user actively says the Work may finish without review;
  the Agent does not ask whether to skip review, and "I looked at it" without
  permission to finish is not an approval.
- `recordEntry` returns the stamped entry and callers keep that in memory, so
  verdicts printed after a write match what `finish` will see.

## Consequences

Approval follows the same trust model as Gap acceptance: the Agent records the
user's words and the record stays reviewable. An Agent can still invent a
quote; that is the same deliberate bypass as rewriting records, which the model
of mistaken rather than adversarial Agents already accepts. The W-084 pattern
(an implementer marking its own check independent with a user actor) stays
refused, and the user's approval is visible as such in `LOG.md`.

Still open: whether Codex sub-agents share their parent's `CODEX_THREAD_ID`.
The lock takeover in `removeStale` has a narrow remaining window: a third
process can take the lock between rename-aside and link-back.

## References

- [ADR-0040](0040-risk-high-review-needs-another-session-or-a-person.md)
- [ADR-0036](0036-captured-checks-board-lock-and-format-integrity.md)
