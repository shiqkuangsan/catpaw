// Completion rules 2–4 from ADR-0035, evaluated against one snapshot.

import { createHash } from "node:crypto";
import { GAP_LINE, RISKS, STATUSES } from "./board.mjs";
import { BY, KINDS, RESULTS } from "./log.mjs";

const DECISIVE = new Set(["passed", "failed", "blocked"]);

function latestDecisive(checks, by) {
  return checks.find((c) => c.by === by && DECISIVE.has(c.result)) ?? null;
}

const HOST_SESSIONS = [
  ["claude", "CLAUDE_CODE_SESSION_ID"],
  ["codex", "CODEX_THREAD_ID"],
];

// The host session a command runs in, hashed so boards never store raw ids.
export function hostSession(env) {
  for (const [host, name] of HOST_SESSIONS) {
    if (env[name]) return `${host}:${createHash("sha256").update(env[name]).digest("hex").slice(0, 12)}`;
  }
  return null;
}

// Sessions that worked on the Work: started it, recorded self checks, Gaps,
// status changes or Next rewrites. Plain notes and independent checks do not
// make a session an implementer.
export function implementerSessions(work) {
  const sessions = new Set();
  for (const e of work.log) {
    if (!e.session) continue;
    const reviewing = e.kind === "check" && e.by === "independent";
    const noting = e.kind === "note" && !e.started && !e.next;
    if (!reviewing && !noting) sessions.add(e.session);
  }
  return sessions;
}

// A review the CLI can tell came from someone other than the implementer: the
// user's quoted approval (or a 5.4.0 terminal approval), or a host session that
// never implemented.
export function qualifiedReview(check, implementers) {
  if (check.by !== "independent") return false;
  if (check.attest === "user" || check.attest === "human") return true;
  return Boolean(check.session) && !implementers.has(check.session);
}

export const REVIEW_HINT =
  "a passed independent check from another session, or 'catpaw approve <id> --quote \"<user's words>\"' when the user explicitly approves finishing without one";

// WORK.md is hand-editable. Anything the rules cannot read must block
// completion instead of being skipped, or a mistyped Gap would vanish.
export function formatProblems(work) {
  const problems = [];
  const { data } = work;
  if (data.id !== work.id) problems.push(`frontmatter id '${data.id}' does not match directory ${work.id}`);
  if (!STATUSES.has(data.status)) problems.push(`unknown status '${data.status}'`);
  if (data.risk != null && !RISKS.has(data.risk)) problems.push(`unknown risk '${data.risk}'`);
  const repos = data.repos;
  if (repos != null && !(Array.isArray(repos) && repos.length && repos.every((r) => typeof r === "string" && r))) {
    problems.push("repos must be a JSON array of paths");
  }
  const seen = new Set();
  for (const line of (work.sections.get("Gaps") ?? "").split("\n")) {
    if (!line.trim()) continue;
    const match = line.match(GAP_LINE);
    if (!match) problems.push(`unreadable Gaps line: ${line.trim().slice(0, 120)}`);
    else if (seen.has(match[2])) problems.push(`duplicate gap ${match[2]}`);
    else seen.add(match[2]);
  }
  work.log.forEach((entry, index) => {
    const number = work.schema === 3 ? work.log.length - index : index + 1;
    if (!KINDS.has(entry.kind)) problems.push(`unreadable LOG.md entry ${number}`);
    else if (entry.kind === "check" && !(RESULTS.has(entry.result) && BY.has(entry.by) && entry.snapshot)) {
      problems.push(`malformed check in LOG.md entry ${number}`);
    }
  });
  return problems;
}

// legacy: done records written before review qualification use the old rule 4.
export function evaluate(work, snapshotId, { legacy = false } = {}) {
  const problems = formatProblems(work);
  for (const gap of work.gaps) {
    if (gap.state === "open") problems.push(`open gap ${gap.id}: ${gap.text}`);
  }
  const checks = work.log.filter((e) => e.kind === "check" && e.snapshot === snapshotId);
  for (const by of ["self", "independent"]) {
    const latest = latestDecisive(checks, by);
    if (latest && latest.result !== "passed") {
      problems.push(`latest ${by} check on this snapshot is ${latest.result} (${latest.at})`);
    }
  }
  if (work.data.risk === "high") {
    if (!latestDecisive(checks, "self")) problems.push("risk high needs a passed self check on this snapshot");
    if (legacy) {
      if (!latestDecisive(checks, "independent")) problems.push("risk high needs a passed independent check on this snapshot");
    } else {
      const implementers = implementerSessions(work);
      const review = checks.find((c) => DECISIVE.has(c.result) && qualifiedReview(c, implementers));
      if (!review) problems.push(`risk high needs review on this snapshot: ${REVIEW_HINT}`);
      else if (review.result !== "passed") problems.push(`latest review on this snapshot is ${review.result} (${review.at})`);
    }
  }
  return problems;
}

// A done Work must carry a finish record whose snapshot still satisfies the
// rules, including failures recorded after it on that same snapshot.
export function auditDone(work) {
  if (work.data.status !== "done") return [];
  const done = work.log.find((e) => e.kind === "done");
  if (!done) return ["status is done without a finish record"];
  if (done.imported) return formatProblems(work);
  return evaluate(work, done.snapshot, { legacy: !done.review });
}
