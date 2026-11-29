#!/usr/bin/env python3
"""Read native CatPaw 5 Work statistics; emit anonymous, deterministic JSON."""

import datetime as dt
import hashlib
import json
import re
import sys
from pathlib import Path

CUTOFF = dt.date(2026, 11, 2)
STATUSES = ("open", "blocked", "done", "dropped")
RESULTS = ("passed", "failed", "blocked", "not-run")
MARKER = re.compile(r'^<!-- catpaw (\{.*\}) -->$')


def label(index):
    result = ""
    while index >= 0:
        index, digit = divmod(index, 26)
        result = chr(65 + digit) + result
        index -= 1
    return result


def frontmatter(text):
    match = re.match(r'\A---\n(.*?)\n---(?:\n|$)', text, re.S)
    if not match:
        raise ValueError("missing frontmatter")
    data = {}
    for line in match[1].splitlines():
        if not line or line[0].isspace() or ":" not in line:
            continue
        key, value = line.split(":", 1)
        value = value.strip()
        if value == "":
            value = None
        else:
            try:
                value = json.loads(value)
            except ValueError:
                pass
        data[key] = value
    return data


def records(text):
    entries = []
    for line in text.splitlines():
        if not line.startswith("<!-- catpaw "):
            continue
        match = MARKER.fullmatch(line)
        if not match:
            raise ValueError("malformed record marker")
        entry = json.loads(match[1])
        if not isinstance(entry, dict):
            raise ValueError("record must be an object")
        entries.append(entry)
    return entries


def date(value):
    if not isinstance(value, str):
        raise ValueError("missing or invalid date")
    if len(value) == 10:
        return dt.date.fromisoformat(value)
    instant = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if instant.tzinfo is None:
        raise ValueError("timestamp needs a timezone")
    return instant.astimezone(dt.timezone.utc).date()


def empty():
    return dict(works=0, status=dict.fromkeys(STATUSES, 0), same_day_done=0,
                parent=0, risk_high=0, checks=0, run=0,
                result=dict.fromkeys(RESULTS, 0), independent=0,
                gap=dict.fromkeys(("add", "accept", "close"), 0), next_notes=0)


def measure(data, entries):
    counts = empty()
    created = date(data.get("created"))
    if created < CUTOFF or any(e.get("imported") is True for e in entries):
        return counts
    status = data.get("status")
    if status not in STATUSES:
        raise ValueError("unknown Work status")
    counts["works"] = 1
    counts["status"][status] = 1
    counts["parent"] = int(bool(data.get("parent")))
    counts["risk_high"] = int(data.get("risk") == "high")
    if status == "done":
        done = [e["at"] for e in entries if e.get("kind") == "done"]
        if not done:
            raise ValueError("done Work has no done record")
        # Select by instant, not physical order (both log orders exist).
        latest = max(done, key=lambda v: dt.datetime.fromisoformat(v.replace("Z", "+00:00")))
        counts["same_day_done"] = int(date(latest) == created)
    for entry in entries:
        kind = entry.get("kind")
        if kind == "check":
            result = entry.get("result")
            if result not in RESULTS:
                raise ValueError("unknown Check result")
            counts["checks"] += 1
            counts["run"] += int(bool(entry.get("run")))
            counts["result"][result] += 1
            counts["independent"] += int(entry.get("by") == "independent")
        elif kind == "gap":
            action = entry.get("action")
            if action not in counts["gap"]:
                raise ValueError("unknown Gap action")
            counts["gap"][action] += 1
        elif kind == "note" and "next" in entry:
            counts["next_notes"] += 1
    return counts


def add(total, counts):
    for key, value in counts.items():
        if isinstance(value, dict):
            add(total[key], value)
        else:
            total[key] += value


def scan(path):
    work_dir = path / "work"
    if not work_dir.is_dir():
        raise ValueError("missing work directory")
    counts = empty()
    digest = hashlib.sha256()
    for directory in sorted(work_dir.iterdir()):
        if not directory.is_dir():
            continue
        if directory.is_symlink():
            raise ValueError("symlinked Work directory is not supported")
        texts = []
        for name in ("WORK.md", "LOG.md"):
            file = directory / name
            if file.is_symlink():
                raise ValueError("symlinked Work file is not supported")
            content = file.read_bytes()
            # Length framing makes this fingerprint unambiguous.
            for part in (file.relative_to(path).as_posix().encode(), content):
                digest.update(len(part).to_bytes(8, "big"))
                digest.update(part)
            texts.append(content.decode("utf-8").replace("\r\n", "\n"))
        add(counts, measure(frontmatter(texts[0]), records(texts[1])))
    return {"input_sha256": digest.hexdigest(), **counts}


def main(args):
    if not args:
        print("Usage: python3 usage-stats.py <.catpaw directory>...", file=sys.stderr)
        return 2
    boards, seen, total = {}, set(), empty()
    for index, arg in enumerate(args):
        alias = label(index)
        try:
            original = Path(arg).absolute()
            path = original.resolve()
            if ".worktrees" in original.parts or ".worktrees" in path.parts:
                raise ValueError("worktree boards are excluded")
            if path in seen:
                raise ValueError("duplicate board")
            seen.add(path)
            boards[alias] = scan(path)
            add(total, {k: v for k, v in boards[alias].items() if k != "input_sha256"})
        except (OSError, ValueError, KeyError, TypeError):
            # Never echo record content, names, or exception strings.
            print(f"Board {alias}: cannot read valid board input", file=sys.stderr)
            return 1
    print(json.dumps({"cutoff": CUTOFF.isoformat(), "boards": boards, "total": total},
                     indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
