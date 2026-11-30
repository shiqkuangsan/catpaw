# ADR-0046: Checks On A File Set, And Views For Several Sessions

Status: Deferred

Deferred by the user on 2026-11-30 ("同意"), on this reasoning: the admission
conditions are met (see Admission), but they answer whether a failure was
recorded, not whether the addition is worth its cost. On the first real order
CatPaw caught nothing the project's own routine would have missed; the
friction this ADR removes exists only because a snapshot designed for one
Agent was taken into a shared worktree; one project with one way of working
would benefit, while every user would carry a second kind of Check scope.
Lanes in a shared worktree keep to the project's own routine and do not use
CatPaw per lane. Reopen when a second project meets the same problem or a
delivery defect is missed for lack of it. Nothing here is implemented.

The Atlas lead session reviewed the first version on 2026-11-30 and its
points are worked in (see Review). It takes the part of ADR-0043 (Deferred)
that the trial and the Atlas lead both point at.

Date: 2026-11-30

## Context

A Check is bound to a snapshot: for every repository of the Work, `HEAD` plus
a hash of the uncommitted changes. A Check counts only while that snapshot is
the current one.

That is right for one Agent in one worktree. It does not hold when several
sessions share a worktree:

- Trial round 2 in this repository (ADR-0045, Trial): one lane's Checks left
  the current snapshot as soon as the other lane wrote a file; the lead's
  commit does the same.
- The Atlas lead, asked on 2026-11-30 how its work would fit, reported its
  routine: two or three lanes have files in flight in one worktree, each file
  belongs to one lane, the executor reports a blob per file, the lead compares
  them with `git hash-object`, stages only those files and commits as reports
  arrive. Builds run in a copy outside the worktree, made from a commit plus
  the lane's files, so that other lanes' files are not built in. By its
  account a whole-repository snapshot changes there every hour, and "review
  after every writer has stopped" (policy 5.6.1) cannot be followed.

The same reply listed twelve requests. Four of them are one mechanism: bind a
Check to a set of files (1), say what it ran on (2), let the tool compute the
file list of a report (5), and keep a Check valid across the lead's own commit
(12). Four are read-only views (6, 7, 10, 11). The others are handled under
"Not adopted" and "Deferred".

What already works and needs no change (run on 2026-11-30):

- `--repos` takes several paths and a Git worktree is one of them; each gets
  its own `HEAD` and diff in the snapshot.
- A run Check executes in the caller's directory with the caller's
  environment. `catpaw check <id> "<summary>" --project <root> -- <command>`
  run from a build copy outside the worktree works today. What it cannot do
  is bind the result to the files that were built.

## Decision

### A Check may name the files it is about

```text
catpaw check <id> ... --paths <path>[,<path>...]
```

- Paths are relative to the project root and must lie inside a repository of
  the Work; otherwise the command is refused as a malformed argument. A path
  may be a file or a directory. A directory stands for every file under it
  that Git does not ignore.
- CatPaw computes the manifest when the Check is recorded: for each file its
  path and the blob id Git would store for it, or `absent` for a named file
  that does not exist. The Agent does not type blob ids.
- "The blob Git would store" means: hashed by path, so that clean filters and
  line-ending conversion from `.gitattributes` apply; a symbolic link is
  hashed as its link text and marked as a link in the manifest. Otherwise
  "committed" below would be wrong. Paths are stored as bytes, unaffected by
  `core.quotepath`.
- The Check stores `scope`: the paths as given and the manifest. It still
  stores the whole snapshot and the per-repository detail as today, for the
  record.
- The command prints the manifest: path, short blob, and lines added and
  removed against `HEAD`.

Without `--paths` nothing changes.

### When a scoped Check counts

A scoped Check is current while every file in its manifest has the same blob
in the worktree, and each directory it named holds the same set of files. A
commit does not change a blob, so the Check stays current across a commit of
those files or of anything else. Another session writing other files does
not affect it.

The completion rules are unchanged and apply to the Checks that are current:
whole-repository Checks on the current snapshot, and scoped Checks whose
manifest still matches. The latest decisive one per `by` must be passed;
`risk: high` needs a passed self Check and a passed independent Check among
them.

`finish` records the blobs of every file named by the scoped Checks it relied
on. `gate` re-checks a done Work against those, as it does today against the
finish snapshot.

### What a scoped Check does not say

The scope is declared by the Agent, like the summary of what a Check covers.
The CLI guarantees that the named files are unchanged since the Check. It
does not know whether those are all the files the Work changed. A Work that
changed five files and scoped its Checks to three can finish.

It also says nothing about what is not in the manifest: the executable bit,
ignored or generated files, and anything a build fetches from elsewhere. A
manifest that still matches does not mean a build would give the same result
today.

To keep that visible and not silent:

- `finish` prints the files its Checks covered when any of them was scoped.
- `status <id>` lists, for the Work's repositories, changed or untracked
  files that no current scoped Check names. Files named by a current scoped
  Check of another unfinished Work on the board are listed apart, with that
  Work's id; what remains is change of unknown origin.
- Next to "manifest matches", `status <id>` says how many commits `HEAD` has
  moved since the Check and whether the rest of the repository differs from
  what it was then.

These are output, not refusals.

### Status of a manifest

`status <id>` shows for each current or recent scoped Check, per file:
unchanged, changed since the Check, or committed (the blob equals the one at
`HEAD`). This is the comparison the Atlas lead does by hand, and it serves
receiving a report: the executor's self Check carries the manifest, and the
lead sees whether the files still match before recording its own.

### Views

No new record type. Each is generated from records that exist.

- `status <id>` for a Work that has children lists them: id, status, time of
  the latest record and its first line, first line of Next, number of open
  Gaps. The five most recently finished children are listed after the active
  ones; older ones are counted.
- `status <id> --full [n]` prints the whole text of the latest `n` records
  (default 5), so a dispatch can be read without opening `LOG.md`.
- The session-start brief shows in full the Work whose repositories contain
  the session's directory, then the others as one line each. Where every
  lane shares one repository this changes nothing; see Open Question 3.
- Where the brief says Next was edited outside `catpaw next` or is over the
  limit, it prints the command that repairs it.

### Not adopted

- Marking a path read-only and refusing commands there (request 3, second
  half). It is access control, which CatPaw does not do, and it could only
  stop commands run through `catpaw check`.
- Structured provenance on a note: which session said it, whether relayed,
  whether verified (request 8). These are statements an Agent makes about
  itself and others, which the CLI cannot establish (ADR-0044). The policy
  already says relayed words are not the user's authorization; how a project
  records provenance stays in the note text and in the project's own files.
- `dispatch`, `report` and `ask` commands or markers (ADR-0043). A note on a
  child Work did the job in the trial; `--full` removes the main annoyance.
- A field for where a Check ran (request 2, as a field). An unverified field
  is a claim. See Open Question 1 for a verifiable form.

### Deferred

- Gaps inherited from a parent Work (request 4). The cost it names is real:
  the same few unverified items recur on every order, and only the user may
  accept a Gap. For now the standing Gaps stay open on the parent and the
  child's report names them. A reference from a child to a parent's Gap is a
  new relation between records; decide after the first real orders show how
  the note-only form reads.
- Everything else in ADR-0043.

## Consequences

- A lead can review and commit lane by lane in a shared worktree without the
  Checks expiring, and the file list of a report is computed, not typed.
- The whole-repository default stays. A single Agent sees no change and no
  new option it has to use.
- The guarantee for a scoped Check is narrower than for a whole one: "these
  files are as they were", not "the code is as it was". An unscoped change
  elsewhere in the Work is shown by `status` and `finish`, not refused.
- Format: Check records gain an optional `scope`; done records gain an
  optional file list. Older readers ignore both. Minor version bump.
- The policy gains a few sentences: use `--paths` in a shared worktree and
  not when alone in one; do not scope a file that several sessions edit
  (say in the note which part was changed); name a narrow directory, not one
  several lanes add files to; record the Check before changing the files
  again. The trial observation behind them is recorded in ADR-0045.

## No New Refusals

The user, 2026-11-30: "catpaw 更多的是指导, 我不希望每一步卡的太死. 到时候做任务的时候,
看了一堆东西发现是 catpaw 卡住了, 导致还得处理 catpaw."

Nothing in this ADR stops an Agent that is doing its task. `--paths` adds
information to a Check and to `status`; where the tool sees something
doubtful it prints it and goes on. The only errors added are for arguments
it cannot use at all, such as a path outside the Work's repositories, and
those say what to pass instead. `finish` and `gate` refuse exactly what they
refuse today.

## Admission

ADR-0045 (Proposed) asks three things of an addition. Stated plainly for this
one:

1. It concerns verification of a delivery in flight. Yes.
2. The CLI establishes it from files and Git. Yes: blob ids and `HEAD`.
3. A recorded failure under existing commands. Yes, since 2026-11-30: the
   first real order (Atlas, one small change by lane S4, run on 5.6.0 while
   lane S6 worked in the same worktree). The executor's two run Checks left
   the current snapshot three times while the checked file never changed:
   when the other lane wrote its files, when the lead committed that lane's
   files, and when the executor wrote its own handoff file. The lead's
   independent Check and `finish` landed on one snapshot only because no
   other lane was writing at that moment. The readable `status` did not show
   which Checks were still on the current snapshot; the lead compared
   snapshot ids in `--json`. The order was completed all the same.

The same order showed things this ADR does not answer: a Check that reads a
repository the Work does not register is not affected when that repository
changes; a done record does not carry the commit that followed it; Next is
left stale after `finish`; and neither side found anything through Next or
opened a run log, since session messages told them where to look. On the
deliverable, the order caught nothing the project's existing routine would
have missed, at a cost of about thirty extra commands and an estimated ten
to fifteen minutes for the lead.

The user has said, in the Atlas lead session and relayed here, that the
design comes first and the user triggers the real trial afterwards. That
leaves two orders of work, and the choice is the user's:

- Implement first, then trial on the new option.
- Run the first order on 5.6.0 as it is, record what fails, then implement.
  One small order is enough to get the record, and it also tests the views.
  The Atlas lead prefers this one, and adds that the order should run while
  another lane has files in flight and the lead commits as usual, not at a
  quiet moment, or it avoids the failure it is meant to record.

The views need a recorded case of someone lacking them; the Atlas lead's
hand-kept table of lanes and its request are that case.

## Open Questions

1. A Check built in a copy outside the worktree. Proposal for a later step,
   not this one: `--root <dir>` computes the manifest from the same relative
   paths under `<dir>`, so the Check is bound to what was built, and it is
   current while the worktree files match those blobs. If the worktree
   already differs from `<dir>` when the Check is recorded, the Check is
   recorded and marked as such, not refused; if `<dir>` is a Git checkout its `HEAD` is recorded. Until then
   such a Check uses `--paths` on the worktree files, says in its text where
   it was built, and is recorded before the files change again.
2. Should `risk: high` Work be allowed to finish on scoped Checks alone, or
   must its independent Check be whole-repository? Proposal: allowed. When the
   files of the independent Check do not include every file of the self
   Check, `finish` and `status` say so and name the files the review did not
   cover. The Atlas lead proposed refusing here; by the user's rule below it
   is a warning.
3. Focus for the brief when all lanes share one repository. Proposal: none
   now. The dispatch message names the Work, and `status <id>` is one
   command. An environment variable naming a Work was considered and needs
   someone to set it per session.
4. Directories in `--paths`: keep, or files only in the first version?
   Proposal: keep; a lane that adds a file under its directory should not
   pass unnoticed.

## Review

Atlas lead session, 2026-11-30, on the first version. It found the mechanism
fits its routine of reconciling by blob and committing as reports arrive.
Worked in from its reply: how links, filters and non-ASCII paths are hashed;
what a matching manifest does not say about a build; the informational line
on `HEAD` and the rest of the repository; other Works' files listed apart;
recently finished children listed; the coverage condition for `risk: high`;
the check of `--root` against the worktree; the policy sentences on shared
files and narrow directories. It agreed with everything under "Not adopted"
and "Deferred", and noted that ordering the brief by repository does help it:
the other Works on its board belong to other repositories. For the deferred
Gap inheritance it noted that the standing unverified items would first have
to be added as Gaps on the parent Work, which needs the user.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0043](0043-lanes-dispatches-and-reports-on-the-board.md): path-scoped
  snapshot and report manifest, of which this is the reduced form
- [ADR-0044](0044-review-is-a-policy-rule-not-session-enforcement.md)
- [ADR-0045](0045-board-guidance-and-completion-proof.md): trial and the gate
