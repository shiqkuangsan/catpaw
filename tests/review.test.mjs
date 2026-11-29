import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { addEntry } from "../src/runtime/lib/log.mjs";
import { project, run, runError } from "./helpers.mjs";

async function highRiskWithSelfCheck() {
  const dir = await project();
  await run(dir, "start", "Release", "--risk", "high");
  await run(dir, "check", "W-001", "passed", "tests");
  return dir;
}

test("risk high needs a passed independent check or the user's approval", async () => {
  const dir = await highRiskWithSelfCheck();
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
  const reviewed = await run(dir, "check", "W-001", "passed", "sub-agent read-only review", "--independent", "--actor", "sub-agent");
  assert.match(reviewed.text, /\nfinishable$/);
  await run(dir, "finish", "W-001");
  const log = await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8");
  assert.doesNotMatch(log, /"session"/);
});

test("a failed review blocks until a later review passes", async () => {
  const dir = await highRiskWithSelfCheck();
  await run(dir, "check", "W-001", "failed", "found a bug", "--independent");
  assert.match((await runError(dir, "finish", "W-001")).message, /latest independent check on this snapshot is failed/);
  await run(dir, "check", "W-001", "passed", "re-review after fix", "--independent");
  await run(dir, "finish", "W-001");
});

test("approve needs the user's quoted words", async () => {
  const dir = await highRiskWithSelfCheck();
  for (const argv of [["approve", "W-001"], ["approve", "W-001", "--quote", "  "]]) {
    const error = await runError(dir, ...argv);
    assert.equal(error.code, "ERR_ARGS");
    assert.match(error.message, /--quote with the user's own words/);
  }
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
});

test("approve only applies to open Work", async () => {
  const dir = await highRiskWithSelfCheck();
  await run(dir, "block", "W-001", "waiting on release window");
  const error = await runError(dir, "approve", "W-001", "--quote", "ship it");
  assert.equal(error.code, "ERR_STATE");
  assert.match(error.message, /only open Work can be approved/);
});

test("the user's quoted approval satisfies review", async () => {
  const dir = await highRiskWithSelfCheck();
  const result = await run(dir, "approve", "W-001", "--quote", "不用复核了，直接关");
  assert.match(result.text, /check passed \(user approval\)/);
  assert.match(result.text, /\nfinishable$/);
  await run(dir, "finish", "W-001");
  assert.equal((await run(dir, "gate")).exitCode, 0);
  const log = await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8");
  assert.match(log, /"attest":"user","quote":"不用复核了，直接关"/);
  assert.match(log, /User's words: "不用复核了，直接关"/);
});

test("review and approval are bound to the snapshot", async () => {
  const dir = await highRiskWithSelfCheck();
  await run(dir, "approve", "W-001", "--quote", "ship it");
  await writeFile(path.join(dir, "a.txt"), "changed\n");
  await run(dir, "check", "W-001", "passed", "tests after change");
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
});

test("records written by 5.4 and 5.5 stay valid", async () => {
  const dir = await highRiskWithSelfCheck();
  const snap = (await run(dir, "status", "W-001", "--json")).data.snapshot;
  const log = path.join(dir, ".catpaw/work/W-001/LOG.md");
  await addEntry(log, { at: "2026-11-29T00:00:00Z", kind: "check", result: "passed", by: "independent", actor: "human", attest: "human", snapshot: snap.id, repos: snap.detail, session: "claude:0123456789ab" }, "Approved by a person at an interactive terminal.", true);
  await run(dir, "finish", "W-001");
  assert.equal((await run(dir, "gate")).exitCode, 0);
  const work = path.join(dir, ".catpaw/work/W-001/WORK.md");
  assert.match(await readFile(work, "utf8"), /status: done/);
  await addEntry(log, { at: "2026-11-29T01:00:00Z", kind: "done", snapshot: snap.id, repos: snap.detail, review: 1 }, "5.4 finish", true);
  assert.equal((await run(dir, "gate")).exitCode, 0);
});
