import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseFrontmatter } from "../src/runtime/lib/frontmatter.mjs";
import { formatEntry, parseLog } from "../src/runtime/lib/log.mjs";
import { project, run, runError } from "./helpers.mjs";

const BIN = fileURLToPath(new URL("../src/runtime/bin/catpaw.mjs", import.meta.url));

function hook(dir) {
  return execFileSync("node", [BIN, "hook", "session-start"], { cwd: dir, input: JSON.stringify({ cwd: dir }), encoding: "utf8" });
}

function workFile(dir, id, name = "WORK.md") {
  return path.join(dir, ".catpaw/work", id, name);
}

// Pin a Work's activity to one instant: frontmatter updated and a single log entry.
async function pinActivity(dir, id, at) {
  const file = workFile(dir, id);
  await writeFile(file, (await readFile(file, "utf8")).replace(/^updated: .*$/m, "updated: 2026-01-01"));
  await writeFile(workFile(dir, id, "LOG.md"), formatEntry({ at, kind: "note" }, `activity of ${id}`));
}

async function setNextByHand(dir, id, text) {
  const file = workFile(dir, id);
  const current = await readFile(file, "utf8");
  await writeFile(file, current.replace(/## Next\n[\s\S]*$/, `## Next\n\n${text}\n`));
}

test("hook orders Work by activity and keeps overflow as one line", async () => {
  const dir = await project();
  for (let i = 1; i <= 7; i += 1) await run(dir, "start", `task ${i}`);
  const days = { "W-001": 3, "W-002": 9, "W-003": 1, "W-004": 7, "W-005": 5, "W-006": 2, "W-007": 8 };
  for (const [id, day] of Object.entries(days)) await pinActivity(dir, id, `2026-11-0${day}T10:00:00Z`);
  const out = hook(dir);
  const order = [...out.matchAll(/^- (W-\d+)/gm)].map((m) => m[1]);
  assert.deepEqual(order, ["W-002", "W-007", "W-004", "W-005", "W-001", "W-006", "W-003"]);
  assert.match(out, /most recently active first/);
  assert.match(out, /Other active Work \(2\):\n- W-006 \[open\] task 6 · active 2026-11-02T10:00 UTC\n- W-003/);
  assert.match(out, /- W-002 \[open\] task 2\n  Active: 2026-11-09T10:00 UTC/);
});

test("briefs never clip Next or open Gaps and collapse accepted Gaps", async () => {
  const dir = await project();
  const tail = "then deploy; do NOT merge before W-023 is ready";
  const next = `${"context ".repeat(40)}${tail}`;
  await run(dir, "start", "Short next", "--next", next, "--parent", "W-000");
  const gap = `${"edge ".repeat(60)}student dialog unverified`;
  await run(dir, "gap", "W-001", "add", gap);
  for (const n of [2, 3, 4, 5]) {
    await run(dir, "gap", "W-001", "add", `env ${n}`);
    await run(dir, "gap", "W-001", "accept", `G${n}`, "same reason");
  }
  await run(dir, "start", "Long next");
  await setNextByHand(dir, "W-002", `- 2026-11-08 old state\n${"x".repeat(1300)}`);
  const out = hook(dir);
  assert.ok(out.includes(tail), "the end of a short Next is visible");
  assert.ok(out.includes(`Gap G1 (open): ${gap}`), "open Gap in full");
  assert.match(out, /Accepted gaps: 4 \(G2, G3, G4, G5\)/);
  assert.doesNotMatch(out, /Gap G2 \(accepted\)/);
  assert.match(out, /- W-001 \[open\] Short next \(parent W-000\)/);
  assert.match(out, /Next: 1323 characters, over 1200; not shown/);
  assert.doesNotMatch(out, /old state/);
  assert.match(out, /W-002 .*\n  Active: .* · Next set: unknown \(edited outside 'catpaw next'\)/);
  const status = await run(dir, "status");
  assert.match(status.text, /Next: 1323 characters, over 1200/);
  assert.deepEqual(status.data.active.map((w) => w.id).sort(), ["W-001", "W-002"]);
});

test("next rewrites Next under the lock and keeps the previous Next", async () => {
  const dir = await project();
  await run(dir, "start", "x", "--next", "step one");
  await setNextByHand(dir, "W-001", "- 2026-11-08 deployed 0.11.1\n- 2026-11-10 deployed 0.15.6");
  const before = await run(dir, "status", "W-001");
  assert.match(before.text, /Next set: unknown/);
  const hash = before.data.nextHash;
  await run(dir, "check", "W-001", "passed", "smoke ok");
  const stale = await runError(dir, "next", "W-001", "nope", "--if-unchanged", "000000000000");
  assert.equal(stale.code, "ERR_CONFLICT");
  const result = await run(dir, "next", "W-001", "Production runs 0.15.6. Next: verify G2.", "--if-unchanged", hash);
  assert.match(result.text, /previous Next kept in LOG.md/);
  const { body } = parseFrontmatter(await readFile(workFile(dir, "W-001"), "utf8"));
  assert.match(body, /## Next\n\nProduction runs 0\.15\.6\. Next: verify G2\.\n$/);
  const log = parseLog(await readFile(workFile(dir, "W-001", "LOG.md"), "utf8"));
  assert.equal(log[0].kind, "note");
  assert.equal(log[0].next, result.data.next);
  assert.match(log[0].body, /Previous Next:\n\n- 2026-11-08 deployed 0\.11\.1\n- 2026-11-10 deployed 0\.15\.6/);
  await run(dir, "note", "W-001", "parallel session finding");
  const after = await run(dir, "status", "W-001");
  assert.match(after.text, /Next set .* UTC, 1 entry since/);
  assert.equal(after.data.entriesSinceNext, 1);
  assert.equal(after.data.nextHash, result.data.next);
  assert.match(hook(dir), /Latest:\n    .* note: parallel session finding\n/);
  assert.equal((await runError(dir, "next", "W-001")).code, "ERR_ARGS");
});

test("next from a body file and the length warning", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  const file = path.join(dir, "next.md");
  await writeFile(file, `${"y".repeat(1250)}\n`);
  const result = await run(dir, "next", "W-001", "--body-file", file);
  assert.match(result.text, /nothing replaced\n  warning: Next is 1250 characters/);
});

test("status lists every entry since Next was set, up to 20", async () => {
  const dir = await project();
  await run(dir, "start", "x", "--next", "current");
  for (let i = 0; i < 8; i += 1) await run(dir, "note", "W-001", `finding ${i}`);
  const status = await run(dir, "status", "W-001");
  assert.match(status.text, /Recent \(8 of 9\):/);
  assert.doesNotMatch(status.text, /Started: x/);
});

test("note with only --body-file uses the first non-empty line as summary", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  const file = path.join(dir, "handoff.md");
  await writeFile(file, "\n\nHandoff: W-024 waits for W-023\n\n- do NOT merge #227\n");
  await run(dir, "note", "W-001", "--body-file", file);
  const log = parseLog(await readFile(workFile(dir, "W-001", "LOG.md"), "utf8"));
  assert.match(log[0].body, /^Handoff: W-024 waits for W-023\n\n- do NOT merge #227$/);
  const status = await run(dir, "status", "W-001");
  assert.match(status.text, /note: Handoff: W-024 waits for W-023/);
  assert.equal((await runError(dir, "note", "W-001")).code, "ERR_ARGS");
});

test("updated is a full UTC timestamp and missing repos are warned", async () => {
  const dir = await project();
  await run(dir, "start", "x", "--repos", ".,../gone-worktree");
  const { data } = parseFrontmatter(await readFile(workFile(dir, "W-001"), "utf8"));
  assert.match(data.updated, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.match(data.created, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(hook(dir), /Warning: repo '\.\.\/gone-worktree' not found/);
  assert.deepEqual((await run(dir, "status", "W-001")).data.missingRepos, ["../gone-worktree"]);
});

test("check warns about outputs outside the project or ignored by Git", async () => {
  const dir = await project({ "a.txt": "a\n", ".gitignore": "output/\n" });
  await run(dir, "start", "x");
  await mkdir(path.join(dir, "output"));
  await writeFile(path.join(dir, "output/results.json"), "{}");
  await writeFile(path.join(dir, "kept.json"), "{}");
  const result = await run(
    dir, "check", "W-001", "passed", "lab run",
    "--output", "output/results.json", "--output", "kept.json", "--output", "/tmp/elsewhere.json",
  );
  assert.deepEqual(result.data.warnings, [
    "--output output/results.json is ignored by Git and may be cleaned up; keep a copy if it is evidence",
    "--output /tmp/elsewhere.json is outside the project; it may not survive for review",
  ]);
  assert.match(result.text, /warning: --output output\/results.json is ignored by Git/);
});
