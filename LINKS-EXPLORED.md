# Shared links - exploration catalog

Every link shared in this session, what it is, and whether anything from it
could honestly be brought into the Singapore Streets build. Most are closed
Play apps: the only real integration point is a pattern, not code.

| Link (package) | What it is | Verdict for this build |
|---|---|---|
| `dev.controllerhome.launche` (Controller Home / Tokumo) | Gamepad-first Android launcher | Pattern only: the game already ships ControllerSupport.js with full gamepad mapping; a "controller-first" console mode could reuse it later. |
| `ai.text.humanizer.undetectable` | AI text "humanizer" | Not applicable - prose tool, nothing to wire into a game. |
| `com.linkmanager.app` | Link manager | Not applicable - generic utility. |
| `jp.co.celsys.clipstudiopaint.googleplay` | Clip Studio Paint | Not applicable - closed drawing app (the game has 224 shop interiors of its own). |
| `com.luma_touch.lumafusion` | LumaFusion video editor | Not applicable to the APK; the trailer pipeline (tools/snippet.sh + ffmpeg) already covers cutting. |
| `jp.ne.ibis.ibispaint.app` | ibisPaint X drawing app | Not applicable. |
| `appmania.launcher.jarvis` | Jarvis sci-fi launcher | Pattern only: the phone already has its own in-game app shell (GTAVISystems) with a Singapore-flavoured look; nothing to copy from a closed launcher. |
| `com.g19mobile.gameboosterplus` | Game booster / GFX tool | Its own store page states it cannot measure another app's FPS. The game already has QualityManager + an in-app Benchmark panel; no need for a booster. |
| `uplayer.video.player` | Video player | Not applicable. |
| `ai.perplexity.app.android` | Perplexity AI app | Not applicable. |
| `com.anthropic.aibo` | Claude Duet (Anthropic) | Not applicable. |
| `com.abacusai.chatllm` | ChatLLM (Abacus) | Not applicable. |
| `dev.netlob.spotistats` | stats.fm for Spotify | Pattern only: the game's Music tab already plays its own radio stations; a listened-tracks stats screen could be added from existing data if wanted. |
| `sh.paseo` | Paseo - open-source multi-agent coding app (Claude Code, Codex, OpenCode...) | Open source. It manages coding agents from the phone; this session already runs inside OpenCode, so nothing to merge - but it confirms the "run agents from mobile" pattern the user's setup follows. |
| `com.amazon.avod.thirdpartyclient` | Prime Video | Not applicable. |
| `com.tcl.browser` | TCL BrowseHere TV browser | Not applicable (Android TV browser). |
| `https://f-droid.org/packages/zed.rainxch.githubstore` | Komi Store (open-source GitHub-release app catalog) | Open source (Apache-2.0). Relevant pattern: update channel - already covered by the in-app update checker reading version.json. |

## Large Play Store batch (2026-12-20)

~90 Play Store links were shared in one message. They are almost all closed
apps from these families: AI chat assistants (Mistral, MiniMax, Kimi, Qwen,
Cici, Venice, Sider, Speechify, Tripo 3D...), video players and streaming
services (VLC, Jellyfin, Crunchyroll, Disney+, Max, TIDAL, Apple TV, WeTV,
iQIYI, Megogo, VivaMax/VivaOne, Hayu, OSN+, Canal+, JustWatch, Letterboxd,
Dropout...), video/photo editors (Alight Motion, NodeVideo, AirBrush, Stop
Motion Studio, PRISM Live), productivity (XMind, SimpleMind, Deepstash,
ManaBox, Replit, Base44), IPTV players (implayer, Zen IPTV) and gaming
(Bikii, JoyArk, Backbone, GearUP).

Only two are open source: `org.videolan.vlc` (GPL) and
`org.jellyfin.mobile` (GPL). Neither offers code this game needs - the PWA
already plays its own media through the browser stack - so nothing from the
batch was merged. Several are direct competitors of features the game
already ships (IPTV in the Others tab, radio stations in the Music tab,
photo spots, mission studio); the catalog is kept as a reference of what
the user likes rather than as code sources.

Note: the WebView inside the APK can reach a Termux listener on
127.0.0.1 (see tools/device-bench.mjs), which is how real device numbers are
collected without adb.
