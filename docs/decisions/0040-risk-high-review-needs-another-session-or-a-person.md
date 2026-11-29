# ADR-0040: Risk High Review Needs Another Session Or A Person

Status: Superseded by ADR-0042 (approval) and ADR-0044 (session enforcement)

Date: 2026-11-29

## Context

Rule 4 required a passed `independent` Check for `risk: high` Work, but any
writer could mark a Check independent. In ergouzi-space W-084 the user said in
chat that they had looked at the change and authorized closing it; the
implementing Agent recorded `--independent --actor "user (human review)"` itself
and `finish` passed. The user asked that high-risk Work close only after review
by another Agent or by a person, either one or both, and decided that a
sub-agent inside the implementing session does not count as another Agent.

ADR-0035 kept checker identity out of scope and ADR-0038 rejected a mandatory
`--actor` because a name proves nothing. Two signals the CLI can observe do
separate parties in practice:

- Claude Code and Codex expose a per-session id to the commands an Agent runs
  (`CLAUDE_CODE_SESSION_ID`, `CODEX_THREAD_ID`).
- Commands run by Agents have no terminal on stdin and stdout; a person running
  CatPaw in their own shell does.

## Decision

- Every record written by the CLI carries `session`: the host name plus a
  12-hex sha256 of the session id. Raw ids are never stored.
- Implementer sessions of a Work are those that wrote its `started` Note, a self
  Check, a Gap change, a status change or a Next rewrite. Plain Notes and
  independent Checks do not make a session an implementer.
- `check --independent` from an implementer session is refused. Without a
  recognizable session it is recorded with a warning and does not count.
- `catpaw approve <id>` runs only with a terminal on stdin and stdout. It shows
  the snapshot, Acceptance, checks and other blockers, and records a passed
  (Work id typed) or failed (`reject` plus reason) Check with `attest: human`.
  A snapshot change during review aborts the write.
- Rule 4 for `risk: high`: the latest self Check on the snapshot is passed, and
  the latest qualified review on the snapshot is passed. A qualified review is a
  human attestation or an independent Check from a non-implementer session.
  Failed independent Checks of any origin still block (rule 2).
- `finish` writes `review: 1` on the done record. Done records without it are
  audited under the previous rule 4, so existing Work stays valid; a reopened
  Work finishes under the new rule.

## Consequences

An implementer can no longer satisfy rule 4 by declaration, and a user's remark
in chat is no longer recordable as a human review. Review needs a second Claude
Code or Codex session (including `cc`/`cx` style read-only sessions run as
their own process) or the user's own terminal.

Limits, stated rather than hidden:

- The model assumes mistaken Agents, not adversarial ones. An Agent can still
  forge a terminal (`script`), set another session id, or edit `LOG.md`; each is
  a deliberate bypass the policy forbids, like rewriting records.
- Whether a host gives sub-agents their own session id is host behavior. If it
  does, those sub-agents would count as another session, contrary to the user's
  decision. This was not verified for Claude Code sub-agents or Codex sub-agents
  when this ADR was written.
- Hosts other than Claude Code and Codex record no session, so their
  independent Checks never qualify; review there goes through `approve`.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0038](0038-forward-and-record-check-stdin.md)
