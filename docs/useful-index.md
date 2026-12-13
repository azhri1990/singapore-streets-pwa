# Useful Index — skills, tools, ideas (verified before install)

> Rule (user directive, S398): review by content not title; compare against
> what is already installed; verify (existence, license, activity, fit)
> BEFORE installing anything. Provenance: whole-chat sweep 2026-12-13.

## Already adopted & in use

| Item | Where | Status |
|---|---|---|
| improve-system skill | `~/.config/opencode/skills/improve-system/` | Active: log audits → rule updates |
| memory-lite / sysmon / live-data / device-sweep skills | skills dir | Active |
| agent-reach skill + CLI | skills dir | Used to read the 6 X posts (S398) |
| Headless QA harness | `tools/headless-qa.mjs` (`npm run qa:headless`, `QA_DRIVE=1`, `--night`) | Verified: boots, sims, screenshots via Mesa llvmpipe |
| Failure-guard test pattern | `test/unit.test.mjs` guards | Every failure class became a regression test |
| Vault pointers (12+) | `~/.config/opencode/skills/vault-*/` | brahma-evo, awesome-*, subagent vaults, evoskill, ohmygame |

## Candidates from X posts (12 Dec 2026) — compared & verified via gh API

| Candidate | Verified facts | Local equivalent | Verdict |
|---|---|---|---|
| EvoSkill (sentient-agi/EvoSkill) | Apache-2.0, 1,364★, Python, pushed 2026-10-26; paper arXiv:2610.25931 (+15.7 SealQA / +11.4 OfficeQA claimed) | improve-system + test guards | **Patterns adopted** (vault-evoskill pointer; synthesize only from verified failures w/ held-out checks). Framework install deferred: harness-integration cost vs existing loop. License clean if ever adopted. |
| OhMyGame (WhiteTowerAI/ohmygame) | Apache-2.0, 6,275★, TypeScript/Electron, pushed 2026-12-13 | tools/headless-qa.mjs playtest loop | **Reference only** — Electron desktop app cannot run on Termux/Android. Patterns adopted (vault-ohmygame pointer). |
| PageIndex (VectifyAI/PageIndex) | MIT, 41,157★, pushed 2026-12-13; MCP sibling 416★ | ctx_search + grep over COMPARISON.md | **Deferred.** Vectorless tree-RAG shines on long structured docs; needs LLM API calls per query (OmniRoute local gateway untested as endpoint). Revisit if cross-entry synthesis questions outgrow grep. No install blind. |
| SkillClaw (AMAP-ML/SkillClaw) | MIT, 2,817★, pushed 2026-10-21 | skill vault pointers | Defer: overlaps vault system; no concrete gap it fills today. |
| AutoSkill / CoEvoSkills / Penguin Harness | AutoSkill top hits license NOASSERTION/none (identity muddy); CoEvoSkills 96★ Apache; Penguin search API-errored (unverified) | — | **Rejected pending clarity** (license/identity unverified = do not install). |
| Huawei DevEco Code free DeepSeek V4.1 Flash + GLM 5.3 (500M tok/day claim) | Post only; requires Huawei account + real-name developer auth | OmniRoute free routes / free-models skill | User-only action if quota needed. Not installed. |
| Claude free-courses listicle (@AiwithDharmik) | All 16 links collapse to one repeated t.co shortlink | — | Skip: low signal, unverifiable list. |
| GPT-6.3 Astra + Blender/Unreal “indistinguishable” (@mark_k) | Post + replies debunking (“last mile is 90% of cost”) | This repo's S358–S397 shipping record | No action. Hype pattern noted. |

## Operational lessons (hard-won, keep)

- **Headless rendering that works here:** raw CDP against cached Chromium with `--use-angle=gles-egl --enable-unsafe-swiftshader --disable-dev-shm-usage`, unique debug port + fresh profile per run. `--use-gl=angle/swiftshader`, `--use-gl=egl`, `--use-angle=vulkan`, `--disable-vulkan` all fail three.js shader VALIDATE_STATUS on SwiftShader Vulkan. Playwright registry rejects android — bypass via raw CDP.
- **Stale-process traps:** zombie Chromes squat debug ports (connect to dead GPU forever); zombie node servers squat :8907. Kill by argv0+cmdline scan before probe runs; never `pkill -f` with patterns matching your own shell.
- **Termux has no `ss`/`/proc/net/tcp` access** (SELinux) — socket/port discovery from app UID is impossible.
- **GitHub unverified-email gate** blocks git push AND Git Data API AND key addition (needs `admin:public_key` scope via browser refresh). Fix is user clicking the verification link for azhri1990@gmail.com. No technical bypass exists (probed all three).
- **APK install without root:** tap-installer only, until one-time Wireless ADB pairing (code read from phone screen). `~/install-via-adb.sh` does pair→connect→install→hash-verify, with Python mDNS connect-endpoint discovery.
- **Media generation:** image = Invalid credential, video = Permission.Declined (provider-side, probed twice). Menu media remain placeholders.
