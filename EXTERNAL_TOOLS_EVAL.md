# External Game-Dev Tools Evaluation

Source: X post by @Liyana_Coder (2026-12-09) listing 10 GitHub repos pitched as
"build AAA-style games with Claude Code / Codex". Every repo below was verified
against the GitHub API on 2026-12-09 (stars pushed dates at time of check).

Context for relevance: Singapore Streets is a Three.js/WebView build
(APK 792,520 B, procedural assets, no native code). A tool only counts as
*adoptable* if it runs in that stack within the size budget.

| # | Repo | Stars | Lang / License | What it is | Verdict for Singapore Streets |
|---|------|-------|----------------|------------|-------------------------------|
| 1 | jrouwe/JoltPhysics | 12,948 | C++ / MIT | Rigid-body physics (Horizon Forbidden West, Death Stranding 2) | **Reference only.** WASM builds exist but native-scale integration blows the 792 KB APK budget; our arcade vehicle controller is deliberately lightweight. |
| 2 | TokisanGames/Terrain3D | 5,131 | C++ / MIT | Godot terrain sculpting + foliage LOD | **Not applicable.** Godot editor plugin; our ground is flat procedural planes. Useful only for a hypothetical Godot rebuild. |
| 3 | RodZill4/material-maker | 6,440 | GDScript / MIT | Procedural texture authoring (Godot) | **Concept already covered.** We generate grass/road/concrete canvas textures in `src/systems/ProceduralTextures.js` at runtime — zero shipped texture bytes, which beats authored assets for our size budget. |
| 4 | effekseer/Effekseer | 2,458 | C / MIT | Particle effects editor/player | **Reference only.** Our `ParticleEffects.js` + sprite smoke already cover the effects we ship; Effekseer .efk assets would add binary payload. |
| 5 | Zylann/godot_voxel | 4,269 | C++ / MIT | Voxel terrain streaming for Godot | **Not applicable.** Godot-only; destructible voxel worlds conflict with our fixed city grid. |
| 6 | recastnavigation/recastnavigation | 8,583 | C++ / Zlib | Navmesh generation + crowd pathfinding | **Concept already covered.** `src/improvements/NPCPathfinding.js` does grid A* (noted as based on Pathfinding.js / A* Star project). Recast-quality navmesh would need baked geometry we don't have. |
| 7 | guillaumeblanc/ozz-animation | 3,282 | C++ / NOASSERTION | Skeletal animation runtime | **Not applicable.** No skeletal meshes in our build (procedural limb-swing animation). License also non-SPDX — extra diligence needed if ever used. |
| 8 | ConfettiFX/The-Forge | 5,889 | C++ / Apache-2.0 | Cross-platform rendering framework (~2.5 GB repo) | **Not applicable.** Replacing Three.js with a C++ framework is a rewrite, not an upgrade. |
| 9 | zeux/meshoptimizer | 9,396 | C++ / MIT (+ JS/WASM package verified) | Mesh simplify/quantize/compress | **Adoptable later, low value now.** The JS encoder/decoder exists, but our geometry is procedural boxes already merged via BufferGeometryUtils (`HDBBuildings.js`, `ProceduralCBD.js`). Revisit only if we ship modelled assets. |
| 10 | Auburn/FastNoise2 | 1,665 | C++ / MIT | Node-graph fractal noise (C++17/SIMD) | **Adopt the idea, not the code.** No JS target in-repo. A small self-contained fractal value/simplex noise inside `ProceduralTextures.js` would enrich ground/road/asphalt variation at zero shipped-asset cost — queued as a v1.37 candidate. |

## Bottom line

- **0 of 10 are drop-in upgrades** for a Three.js WebView APK. The list is
  oriented at Godot/C++ engine development (the post's actual audience).
- **3 concepts are already implemented natively** in this project:
  procedural materials (#3 → ProceduralTextures), navmesh-style pathfinding
  (#6 → grid A*), and merged-geometry draw-call reduction (#9 → BufferGeometryUtils).
- **1 idea is worth adopting in-stack:** FastNoise2-style fractal noise for
  procedural surface textures (#10) — candidate for the next build.
- **2 have usable JS/WASM parts if modelled assets ever ship:** meshoptimizer
  (#9) and, at much larger cost, Jolt physics (#1).
- The rest (#2, #4, #5, #7, #8) only become relevant under a Godot/native
  rebuild — a path already represented in the skill vault (godogen) and
  deliberately not taken for the 792 KB sideload target.

This evaluation does not change the standing comparison in `COMPARISON.md`:
GTA Mobile still leads on content volume and licensed audio/mocap; none of
these ten repos closes that gap inside a sub-megabyte Three.js APK.

---

## Second source: @hervenivon "GameDev OS" (scenario-labs/skills)

X post 2026-12-09: "We just open-sourced an entire game studio... 9 specialists
and 173 skills." Hidden t.co link resolved to `scenario-labs/skills`.

Verified via GitHub API 2026-12-09: 4,965 stars, 477 forks, MIT, created
2026-08-12, pushed 2026-12-08, repo size ~51 MB (111 MB on disk cloned).

Local clone: `~/.config/opencode/skill-vault/gamedev-os/` — 192 SKILL.md
files confirmed (post claims 173; actual count is higher), no embedded
secrets found by pattern scan at install. Pointer skill created:
`~/.config/opencode/skills/vault-gamedev-os/SKILL.md` (valid frontmatter;
loads after OpenCode restart — mid-session registration is not picked up).

Composition:
- `skills/game-engines/` — 52 skills (godot/unity/unreal/roblox): genuinely
  expert, generically readable engine docs. Most reusable part of the pack.
- `skills/dcc/` — 47 skills (blender/maya/zbrush/3dsmax): reference-only here.
- `skills/scenario/` + ~92 `scenario-*` singles: generation pipelines run
  through Scenario's MCP/API (image/video/audio/3D model bake-offs:
  Seedance, GPT, Meshy, Rodin, Veo, Kling, Runway...). Require a Scenario
  account + API credits per generation.

**Verdict:** installed into the vault as reference (same pattern as
awesome-gamedev / godogen / Claude-Code-Game-Studios), **not adopted into
the game**. The generation skills conflict with Singapore Streets'
zero-shipped-asset procedural design and need paid external services this
device doesn't have; the engine/DCC skills overlap vaults we already hold.
No change to `COMPARISON.md` standings.

## RoundtableSpace post (2026-12-10) — "5 game dev GitHub repos heating up"

Source: X post 2130690182550556680 by @RoundtableSpace reposting
@0xMarioNawfal. Fetched via public page (agent-reach skill loaded; no
agent-reach MCP mounted, own webfetch sufficed). All five `t.co` links
resolved and every repo verified on the GitHub API 2026-12-10:

| Repo | Stars (API) | Lang | License | Created / pushed | Fit verdict |
|---|---|---|---|---|---|
| HKUDS/Game-Anything | 4,475 | JS | MIT | 2026-12-06 / 12-09 | Reject as engine; reference only |
| xbox/cli | 770 | C# | MIT | 2026-10-21 / 12-09 | Reject — wrong ecosystem entirely |
| NotHGM/save-garage | 364 | Python | GPL-3.0 | 2026-11-24 / 12-09 | Reject — console save editor, copyleft |
| JaySpiffy/GameAssetStudio | 252 | Python | MIT (see note) | 2026-11-22 / 12-08 | Reject — 2D GPU pipeline vs 3D procedural |
| nexu-io/opengame | 6,454 | TS | Apache-2.0 | 2026-11-25 / 12-09 | Skills branch vaulted; studio rejected |

Post claims check: "+3.8K/+647/+262/+247/+1.5K stars this week" — totals
(4,475 / 770 / 364 / 252 / 6,454) are consistent with a hot week on very
young repos (all created Oct-Dec 2026); not independently re-derivable
from the API, but nothing contradicts them.

Per repo:

1. **HKUDS/Game-Anything** (311 MB repo) — AI-generated *educational*
   browser mini-games ("Play Games. Learn Anything", agx.cool): algorithm
   sorters, chord games, courtroom quizzes. Node 20+ / Python 3.10.
   Singapore Streets already ships 173 interiors/mini-games natively;
   curated 2D learning games don't transfer to an open-world 3D city.
   Reference only (mini-game variety ideas), no adoption.
2. **xbox/cli** (Microsoft, 6 MB) — build/release/operate Xbox games from
   terminal/agents via Partner Center + PlayFab. Requires an Xbox
   developer account and the Xbox ecosystem; we ship a sideloaded Android
   APK. Irrelevant however good it is.
3. **NotHGM/save-garage** (90 MB, GPL-3.0) — save editor for GTA VI story
   mode on PS5 (via console Data Transfer) + experimental Xbox saves, in
   browser/desktop. GPL-3.0 copyleft, console-save formats, and a game
   whose saves we must not touch anyway (our game is original; our own
   save export/import already exists). Reject on license + relevance.
4. **JaySpiffy/GameAssetStudio** (26 MB) — local **2D** asset studio:
   sprites, Wan 2.2 4/8-dir animations, autotiles, audio, Godot live-sync,
   126 MCP tools, Docker/ComfyUI custom nodes. License note: GitHub API
   reports NOASSERTION, but the LICENSE file itself is plain MIT
   (verified by reading it) — API detection artifact, corrected here.
   Still rejected: needs a local GPU/ComfyUI stack for video-model
   animation, produces 2D sprites for our 3D procedural world, and
   would break the zero-shipped-bytes asset design.
5. **nexu-io/opengame** (1,794 MB main repo) — "Super Game Agent": turn
   Claude Code/Codex/DeepSeek into a game studio; 25 playable templates
   (16:9 3D/voxel/anime/pixel + 9:16), headless playtesting, playable-ad
   export (9 networks), publish to TapTap/WeChat/Douyin/Telegram/itch.
   The entry skill is only a router into an OpenDesign Kernel MCP +
   locally built Studio (Node 22.18+, `npm ci`, `build:studio`) — the
   templates/ads pipeline doesn't fit a bespoke open-world APK, and our
   build+smoke+diagnostics loop already covers validate/playtest.
   **Adopted (reference):** the `skills` branch only — 82 files, 5
   SKILL.md, 2.3 MB on disk — shallow-cloned to
   `~/.config/opencode/skill-vault/opengame-skills/` with pointer skill
   `vault-opengame` (loads after OpenCode restart). Secret-pattern scan
   at install: 0 hits. Main repo/templates deliberately NOT cloned.

**Verdict:** 0 of 5 are drop-in upgrades for Singapore Streets (same
pattern as both earlier X evaluations); 1 partial adoption (OpenGame
skills branch into the vault, reference-only). No game code changed, no
`COMPARISON.md` standings change.

## Kensei post (2026-12-10) — "12 free github repos" (Unreal/AI stack)

Source: X post 2130676295730155525 by @0xKense1: "claude opus 5.5 can build
the first playable version overnight... 12 free github repos to build your
own" (its own game: night-vision street fight, reactive walls/cars/puddles).
Fetched via public page (agent-reach skill loaded; own webfetch sufficed —
no MCP mounted, no login). 11 of 12 t.co links resolved directly; the
meshoptimizer link 404'd both spellings tried, identified from the post
text and verified on the API. All 12 verified on GitHub API 2026-12-10:

| Repo | Stars | Lang | License | Verdict |
|---|---|---|---|---|
| chongdashu/unreal-mcp | 2,149 | C++ | none detected | Reject — Unreal Editor MCP |
| tranek/GASShooter | 1,175 | C++ | MIT | Reject — UE4 GAS sample (295 MB) |
| ProjectBorealis/PBCharacterMovement | 1,498 | C++ | MIT | Reject — UE C++ movement |
| tomlooman/ActionRoguelike | 4,687 | C++ | none detected | Reject — UE5 course game (1.2 GB) |
| CesiumGS/cesium-unreal | 1,272 | C++ | Apache-2.0 | Reject — geospatial Unreal plugin |
| zju3dv/GVHMR | 2,374 | Jupyter | NOASSERTION | Reject — research paper code (Siggraph/TPAMI) |
| spotify/pedalboard | 6,544 | C++/Py | GPL-3.0 | Reject — copyleft Python audio FX |
| librosa/librosa | 9,840 | Python | ISC | Reject — analysis lib, not a runtime |
| alexirae/unreal-audio-dsp-collection-UE5 | 29 | C++ | MIT | Reject — UE5 MetaSound plugin |
| wolfpld/tracy | 17,247 | C++ | NOASSERTION (BSD-3 + custom) | Reject — native frame profiler |
| zeux/meshoptimizer | 9,409 | C++ | MIT | **Concept adopted (offline)** |
| NVIDIA-RTX/Streamline | 1,568 | C | NOASSERTION | Reject — DLSS SDK integration |

Per repo, briefly:

1. **unreal-mcp** (230 KB): MCP server letting Claude/Cursor drive the
   Unreal Editor (place objects, build blueprints). We tested this class
   in the v1.83 Godot MCP evaluation: editor-control MCPs only pay off
   inside their editor; our Three.js source-editing workflow already
   covers it. No license file detected by the API either.
2. **GASShooter** (295 MB): UE4 GameplayAbilitySystem sample. Reference
   lineage noted only — Singapore Streets is a web/Three.js open world,
   combat is bespoke. Not cloned.
3. **PBCharacterMovement** (95 MB): Source-engine-style FPS movement in
   UE C++. Our ArcadeVehicleController + CharacterController already
   implement snappy movement natively; porting UE C++ is a non-starter.
4. **ActionRoguelike** (1.2 GB): Tom Looman's co-op course game — the
   "read line by line" claim is fair for learners, but it's a full UE5
   project; nothing portable to a 180-module web bundle. Not cloned.
5. **cesium-unreal** (99 MB, Apache-2.0): real globe + 3D Tiles streaming
   inside Unreal. Our world is a hand-built 500x500m Singapore diorama —
   Cesium's own-web sibling (cesiumjs) was already covered by the
   "real cities" idea in REBUILD_TEMPLATE; streaming tiles would break
   the zero-asset offline APK design. Reject.
6. **GVHMR** (9.5 MB): research code recovering skeletal motion from a
   phone video (gravity-view coordinates). Genuinely interesting for
   mocap capture, but it needs GPU inference + a paper codebase to run;
   our peds are procedural capsule rigs with authored walk cycles.
   Concept noted for a future animation pass; no adoption.
7. **Pedalboard** (Spotify, GPL-3.0): Python audio FX (reverb/EQ/distance)
   — GPL copyleft plus a Python runtime we don't ship. Our AudioDSP.js
   (WebAudio) already does generative radio/engine/skid/fx natively.
8. **librosa** (ISC): audio *analysis* (beat/onset detection). Useful for
   offline analysis of reference audio, but we ship zero recorded audio;
   nothing to align. Reject.
9. **unreal-audio-dsp-collection-UE5** (29 stars, 1.4 MB, MIT): MetaSound
   DSP effects for UE5. Tiny and MIT, but UE-only; concepts (source/
   submix effect chains) already exist in our SpatialAudio compressor/
   reverb graph. Not cloned.
10. **Tracy** (17k stars): excellent native frame profiler — but it's for
    C++ engines with client instrumentation. Our equivalent is the
    in-game Benchmark panel (avg/p95 ms, calls, tris) + DIAGNOSTICS.md,
    which is the right tool for a WebGL build. Reject (wrong platform).
11. **meshoptimizer** (9,409 stars, MIT, 6.3 MB) — **concept adopted**:
    offline vertex/index optimization + compression. On this device the
    practical form is build-time only (preprocessing GLBs that don't
    exist yet in our fully-procedural pipeline), so no code change this
    round; recorded as the designated optimizer if/when authored meshes
    enter the pipeline. Its core ideas (vertex cache optimization,
    overdraw reduction) echo what ModelLODManager + instancing already
    do at runtime.
12. **Streamline** (NVIDIA, NOASSERTION): DLSS/FrameGen SDK integration
    for native engines. WebGL has no DLSS path; our equivalent is the
    dynamic-resolution scaler + 150% supersample (v2.04/v2.05). Reject.

**Overarching note:** the post's premise ("Claude builds your first
playable overnight") is the same agentic-workflow thesis we've already
evaluated three times (Godot MCP, GameDev OS, OpenGame skills). The
12-repo list is an Unreal-centric stack; Singapore Streets is a
single-file-web-build Three.js game where the equivalent tools either
already exist natively (pedalboard→AudioDSP, tracy→Benchmark panel,
meshoptimizer→instancing/LOD, streamline→dyn-res scaler) or don't
survive contact with a 530 KB offline APK. **0 of 12 adopted into the
game; 1 concept recorded (meshoptimizer, offline-first).** No code
changed for this post; COMPARISON.md standings unchanged.


---

# Addendum 2026-12-10: four X posts (user-supplied)

All four post bodies were read via public web fetch (no login). Hidden
t.co links were resolved with curl. Verdicts per post:

## 1. @Maxdkhye — OpenDCAI/GameFactory-3A (~1.8K stars, Apache-2.0)

AI asset factory: image/3D/motion/audio/CG generation via Meshy +
Hunyuan3D generation services, Mixamo motion, Puppeteer+MoMask
rigging/motion, VFX effect-tree recovery from text/video (UE5/Unity/
Godot native compile). **Not adoptable on this device:** generation
requires external AI APIs (keys, cost) and/or GPU pipelines; rigging
chains target desktop engines. Recorded as research reference only —
its editable-effect-tree concept independently validates our
procedural VFX approach. 0 adopted.

## 2. @dapeng667 — gamedev-skills/awesome-gamedev-agent-skills (8.2K stars)

77 game-dev SKILLS (49 engine / 15 systems / 9 genres / 4 publishing).
**Already in our vault** since the v2.x skill-vault installs
(`skill-vault/awesome-gamedev/`, 79 skills + router, pointer skill
`vault-awesome-gamedev`). No new content; no action.

## 3. @renproton — 18-tool anime factory list

Mostly mature known repos (three.js, Blender, Rapier, Theatre.js,
Tone.js, Howler.js, Playwright, Remotion, FFmpeg, spec-kit...).
On-device relevance triage: **glTF-Transform (donmccurdy) ADOPTED**
in v3.17 — the 13 Grab3D/Mint GLBs were re-encoded pivot-preserving
(`webp` + `meshopt` commands only; the `optimize` preset's
instance/flatten/palette steps destroyed wheel pivots and renamed
paint materials, verified by node-graph diff and rejected). Raw
21.8 MB -> 6.8 MB, all node/material names byte-identical. sharp has
no android-arm64 build; @img/sharp-wasm32 works. Everything else
rejected for this stack: Howler/Tone (native WebAudio already),
Rapier (no rigid-body need), Theatre.js/Motion Canvas/Remotion
(video pipeline, not a game), Playwright (headless Chrome GPU is
wedged on this device), Blender (no binary on Termux).

## 4. @_made_by_joy — 5 AI x Blender skill repos

EL4CTEO/blender-skills, scenario-labs/skills, zkhCreator/blender-
character-goal, oh-ashen-one/blender-agent-skills, MPFB (Blender
addon). **scenario-labs is already vaulted** (gamedev-os, 192
skills). The rest are Blender-agent skill packs / a Blender addon:
no Blender binary exists on this Android/Termux device, so there is
nothing to execute them against. Reference only; MPFB human-gen
concept noted for the ped-mocap gap if a desktop pipeline ever
appears. 0 adopted.
