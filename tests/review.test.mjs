import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { addEntry } from "../src/runtime/lib/log.mjs";
import { project, review, run, runAs, runError } from "./helpers.mjs";

async function highRiskWithSelfCheck() {
  const dir = await project();
  await run(dir, "start", "Release", "--risk", "high");
  await run(dir, "check", "W-001", "passed", "tests");
  return dir;
}

test("the implementer session cannot record an independent check", async () => {
  const dir = await highRiskWithSelfCheck();
  const error = await runError(dir, "check", "W-001", "passed", "user looked at it", "--independent", "--actor", "user (human review)");
  assert.equal(error.code, "ERR_RULES");
  assert.match(error.message, /this session implemented the Work/);
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
});

test("an independent check from another session satisfies review", async () => {
  const dir = await highRiskWithSelfCheck();
  await review(dir, "check", "W-001", "passed", "read-only review", "--independent", "--actor", "codex");
  await run(dir, "finish", "W-001");
  const log = await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8");
  assert.match(log, /"kind":"done"[^\n]*"review":1/);
  assert.match(log, /"session":"codex:[0-9a-f]{12}"/);
  assert.doesNotMatch(log, /reviewer-thread|implementer-session/);
});

test("an independent check without a host session is kept but does not count", async () => {
  const dir = await highRiskWithSelfCheck();
  const result = await runAs({}, dir, "check", "W-001", "passed", "review", "--independent");
  assert.match(result.text, /does not count as risk high review/);
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
});

test("a failure from an unqualified reviewer still blocks", async () => {
  const dir = await highRiskWithSelfCheck();
  await review(dir, "check", "W-001", "passed", "review", "--independent");
  await runAs({}, dir, "check", "W-001", "failed", "found a bug", "--independent");
  assert.match((await runError(dir, "finish", "W-001")).message, /latest independent check on this snapshot is failed/);
});

test("a reviewer that later implements loses its review", async () => {
  const dir = await highRiskWithSelfCheck();
  await review(dir, "check", "W-001", "passed", "review", "--independent");
  await review(dir, "check", "W-001", "passed", "fixed and reran tests");
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
});

test("check prints the verdict of the record it just wrote", async () => {
  const dir = await highRiskWithSelfCheck();
  const reviewed = await review(dir, "check", "W-001", "passed", "read-only review", "--independent");
  assert.match(reviewed.text, /\nfinishable$/);
  assert.match(reviewed.data.entry.session, /^codex:[0-9a-f]{12}$/);
  const implemented = await review(dir, "check", "W-001", "passed", "fixed and reran tests");
  assert.match(implemented.text, /needs review on this snapshot/);
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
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

test("the user's quoted approval satisfies review, even from the implementer session", async () => {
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

test("the user's approval is bound to the snapshot", async () => {
  const dir = await highRiskWithSelfCheck();
  await run(dir, "approve", "W-001", "--quote", "ship it");
  await writeFile(path.join(dir, "a.txt"), "changed\n");
  await run(dir, "check", "W-001", "passed", "tests after change");
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
});

test("a 5.4.0 terminal approval still counts", async () => {
  const dir = await highRiskWithSelfCheck();
  const snap = (await run(dir, "status", "W-001", "--json")).data.snapshot;
  await addEntry(path.join(dir, ".catpaw/work/W-001/LOG.md"), { at: "2026-11-29T00:00:00Z", kind: "check", result: "passed", by: "independent", actor: "human", attest: "human", snapshot: snap.id, repos: snap.detail }, "Approved by a person at an interactive terminal.", true);
  await run(dir, "finish", "W-001");
});

test("done records written before review qualification stay valid", async () => {
  const dir = await highRiskWithSelfCheck();
  await runAs({}, dir, "check", "W-001", "passed", "self-declared review", "--independent");
  const snap = (await run(dir, "status", "W-001", "--json")).data.snapshot;
  const work = path.join(dir, ".catpaw/work/W-001/WORK.md");
  await writeFile(work, (await readFile(work, "utf8")).replace("status: open", "status: done"));
  await addEntry(path.join(dir, ".catpaw/work/W-001/LOG.md"), { at: "2026-11-20T00:00:00Z", kind: "done", snapshot: snap.id, repos: snap.detail }, "old finish", true);
  assert.equal((await run(dir, "gate")).exitCode, 0);
  await run(dir, "reopen", "W-001", "more work");
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
});
