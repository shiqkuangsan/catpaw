import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { main } from "../src/runtime/lib/cli.mjs";
import { addEntry } from "../src/runtime/lib/log.mjs";
import { project, review, run, runAs, runError } from "./helpers.mjs";

function approve(dir, answers, env = {}) {
  const queue = [...answers];
  return main(["approve", "W-001"], { cwd: dir, env, terminal: true, prompt: async () => queue.shift() ?? "", print: () => {} });
}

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

test("approve refuses without an interactive terminal", async () => {
  const dir = await highRiskWithSelfCheck();
  const error = await runError(dir, "approve", "W-001");
  assert.equal(error.code, "ERR_STATE");
  assert.match(error.message, /ask the user to run 'catpaw approve W-001'/);
});

test("a person approving at a terminal satisfies review", async () => {
  const dir = await highRiskWithSelfCheck();
  const result = await approve(dir, ["W-001"]);
  assert.match(result.text, /check passed \(human review\)/);
  assert.match(result.text, /finishable/);
  await run(dir, "finish", "W-001");
  assert.equal((await run(dir, "gate")).exitCode, 0);
});

test("a person can reject or cancel at the terminal", async () => {
  const dir = await highRiskWithSelfCheck();
  assert.match((await approve(dir, ["no"])).text, /nothing recorded/);
  assert.match((await runError(dir, "finish", "W-001")).message, /needs review on this snapshot/);
  await approve(dir, ["reject", "rollback plan missing"]);
  assert.match((await runError(dir, "finish", "W-001")).message, /latest independent check on this snapshot is failed/);
  const log = await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8");
  assert.match(log, /Rejected by a person at an interactive terminal: rollback plan missing/);
});

test("approval is refused when the code changes during review", async () => {
  const dir = await highRiskWithSelfCheck();
  const prompt = async () => {
    await writeFile(path.join(dir, "a.txt"), "changed\n");
    return "W-001";
  };
  await assert.rejects(main(["approve", "W-001"], { cwd: dir, env: {}, terminal: true, prompt, print: () => {} }), /changed while you were reviewing/);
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
