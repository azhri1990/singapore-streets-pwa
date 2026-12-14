#!/usr/bin/env python3
"""Deterministic pre-review scope + secret-pattern scan (stdlib only).

Reports changed files, diff size, discovered check commands, and
secret-pattern hits as (pattern, file, line) — never matched values.
"""
import argparse
import json
import re
import subprocess
import sys

PATTERNS = {
    "private_key": re.compile(r"BEGIN [A-Z ]*PRIVATE KEY"),
    "aws_access_key": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "github_token": re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}"),
    "openai_style_key": re.compile(r"\bsk-[A-Za-z0-9_-]{20,}"),
    "generic_secret_assignment": re.compile(
        r"(?i)\b(api[_-]?key|password|passwd|secret|token)\b\s*[:=]\s*['\"][^'\"]{8,}['\"]"
    ),
    "bearer_token": re.compile(r"\bBearer\s+[A-Za-z0-9._-]{16,}"),
}


def git(repo, *args):
    r = subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=".")
    ap.add_argument("--mode", choices=["working", "staged", "base"], default="working")
    ap.add_argument("--base", default="HEAD~1")
    a = ap.parse_args()

    if a.mode == "staged":
        name_args, diff_args = ["diff", "--cached"], ["diff", "--cached", "-U0"]
    elif a.mode == "base":
        name_args, diff_args = ["diff", "--name-only", a.base], ["diff", "-U0", a.base]
    else:
        name_args, diff_args = ["diff", "--name-only"], ["diff", "-U0"]

    files = [f for f in git(a.repo, *name_args, "HEAD").splitlines() if f] if a.mode == "working" else [
        f for f in git(a.repo, *name_args).splitlines() if f
    ]
    diff = git(a.repo, *diff_args, "HEAD") if a.mode == "working" else git(a.repo, *diff_args)

    hits = []
    cur_file, new_line = None, 0
    for line in diff.splitlines():
        if line.startswith("+++ b/"):
            cur_file = line[6:]
        elif line.startswith("@@"):
            m = re.search(r"\+(\d+)", line)
            new_line = int(m.group(1)) if m else 0
        elif line.startswith("+") and not line.startswith("+++"):
            body = line[1:]
            for pname, rx in PATTERNS.items():
                if rx.search(body):
                    hits.append({"pattern": pname, "file": cur_file, "line": new_line})
            new_line += 1
        elif not line.startswith("-"):
            new_line += 1

    checks = {}
    try:
        pkg = json.load(open(f"{a.repo}/package.json"))
        checks["package_scripts"] = sorted(pkg.get("scripts", {}).keys())
    except Exception:
        pass
    import os

    if os.path.exists(f"{a.repo}/Cargo.toml"):
        checks["cargo"] = True
    if os.path.exists(f"{a.repo}/pyproject.toml"):
        checks["pyproject"] = True

    added = sum(1 for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++"))
    removed = sum(1 for l in diff.splitlines() if l.startswith("-") and not l.startswith("---"))
    print(json.dumps({
        "mode": a.mode, "base": a.base if a.mode == "base" else None,
        "files_changed": len(files), "files": files[:100],
        "added_lines": added, "removed_lines": removed,
        "secret_hits": hits, "secret_hit_count": len(hits),
        "discovered_checks": checks,
    }, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
