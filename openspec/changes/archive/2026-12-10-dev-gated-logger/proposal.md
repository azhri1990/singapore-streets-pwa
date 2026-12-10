# Change: dev-gated console logger (level gate, zero call-site churn)

## Why
Bead dai (P3): 356 console calls repo-wide (112 in reachable graph at
audit time), zero per-frame, all boot/agent chatter. Rewriting every
call-site to a logger is churn; instead gate at the source: a small
`Log` module installed by the entry point that drops `console.log`
unless dev mode is on (localStorage `sg_dev_logs=1` or `?dev=1`).
`console.warn`/`console.error` always pass — errors stay visible.
Default production behavior: silence boot chatter, keep warnings.

## What Changes
- New `src/core/Log.js`: `installLogGate()` wraps console.log with a
  level check (dev flag from localStorage/URL), idempotent.
- `src/main.js`: import + call `installLogGate()` before game init.
- No call-site edits anywhere (356 calls untouched).

## Impact
- New: `src/core/Log.js`, this change folder. Modified: `src/main.js`.
- Gates: `npm test` (reachable +1 file for Log.js via main import),
  build passes, node-level unit check of gate behavior.
