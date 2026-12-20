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

Every link of the batch, identified. All are closed Play apps except where
noted; the game already ships its own versions of the media/IPTV/radio ideas
(Others and Music tabs), so none was merged.

| Package | App |
|---|---|
| `ai.mistral.chat` | Mistral AI chat |
| `com.cuyikeji.popmaker` | PopMaker |
| `tech.butterfly.app` | Manus AI (Butterfly Effect Pte Ltd) |
| `to.freedom.android2` | Freedom |
| `skilldevs.com.manabox` | ManaBox (MTG collection) |
| `com.replit.app` | Replit |
| `com.minimax.ai` | MiniMax AI |
| `com.kmplayer` | KMPlayer |
| `com.base44.android` | Base44 |
| `com.wb.goog.dcuniverse` | DC Universe |
| `com.globalcomix.mobileapp` | GlobalComix |
| `com.collegehumor.chdropout` | Dropout |
| `com.kick.mobile` | Kick |
| `dk.mymovies.mymovies4forandroidfree` | MyMovies |
| `com.sondo.music.ai` | Sondo AI music |
| `it.spaace.app` | Spaace |
| `com.cliffweitzman.speechify2` | Speechify |
| `com.getmimo` | Mimo (learn to code) |
| `ai.holymolly.tripo3daimodel` | Tripo 3D AI |
| `com.apple.atve.androidtv.appletv` | Apple TV |
| `com.prism.live` | PRISM Live Studio |
| `com.wbd.stream` | Max (Warner Bros. Discovery) |
| `com.adobe.firefly` | Adobe Firefly |
| `com.aspiro.tidal` | TIDAL |
| `com.gearup.booster` | GearUP Booster |
| `de.radio.android` | radio.de |
| `com.cateater.stopmotionstudio` | Stop Motion Studio |
| `com.disney.disneyplus` | Disney+ |
| `com.alightcreative.motion` | Alight Motion |
| `com.scaleup.chatai` | Chat & Ask AI |
| `com.moonshot.kimichat` | Kimi |
| `com.shenguangyuan.android.personalhotspot` | Personal hotspot |
| `com.deepstash` | Deepstash |
| `org.videolan.vlc` | VLC (GPL, open source) |
| `com.eklip.se` | Eklip |
| `com.myiptvonline.implayerm` | imPlayer (IPTV) |
| `app.zeniptv.mobile` | Zen IPTV |
| `com.airbrush.video` | AirBrush video |
| `com.shallwaystudio.nodevideo` | NodeVideo |
| `com.zhiyun.cama` | Zhiyun CamA |
| `com.modelmakertools.simplemindpro` | SimpleMind Pro |
| `ai.sider.ChatGPT.android` | Sider AI |
| `com.tongyi.intl` | Qwen (Alibaba Tongyi) |
| `ai.orionarm.toki` | Toki (AI assistant, OrionArm) |
| `com.sobrr.agnes` | Agnes - Your AI for life |
| `ai.migoo.app` | Migoo (AI video agent) |
| `so.fabric.mobile` | Fabric |
| `com.foyer.merlin` | Merlin |
| `com.askroi.app` | AskROI |
| `com.accio.android.app` | Accio |
| `co.appnation.geniechat` | GenieChat |
| `net.xmind.doughnut` | XMind |
| `vincen.ai` | Vincen AI |
| `com.ecogpt.app` | EcoGPT |
| `com.larus.wolf` | Cici (ByteDance) |
| `com.ai.venice` | Venice AI |
| `ai.okudu.read` | Okudu |
| `com.vsphone.overseas` | VSPhone |
| `com.funnyai.chatplay` | ChatPlay |
| `com.studiolaganne.lengendarylens` | Legendary Lens |
| `com.tencent.qqlivei18n` | WeTV (Tencent) |
| `com.magicai.android` | Magic AI |
| `com.viva.vivamax` | VivaMax |
| `com.bikii.game` | Bikii cloud gaming |
| `com.bstar.intl` | iQIYI (Bstar) |
| `com.iqiyi.i18n` | iQIYI |
| `com.megogo.application` | Megogo |
| `com.viva.vivaone` | VivaOne |
| `com.justwatch.justwatch` | JustWatch |
| `com.joyark.cloudgames.community` | JoyArk cloud gaming |
| `com.customuse.customuse` | Customuse |
| `eu.hetko.xbplayer` | XBPlayer |
| `ai.botify.app` | Botify AI |
| `com.rollerbush.games` | RollerBush Games |
| `com.wavvy.tvplus` | Wavvy TV+ |
| `com.upst.hayu` | Hayu |
| `com.ntathome` | NTA Home |
| `com.playbackbone.android` | Backbone (controller) |
| `com.osn.go` | OSN+ |
| `com.ifriend.app` | iFriend |
| `com.letterboxd.letterboxd` | Letterboxd |
| `com.crunchyroll.crunchyroid` | Crunchyroll |
| `com.offshore.picasso` | Picasso |
| `org.jellyfin.mobile` | Jellyfin (GPL, open source) |
| `com.canal.android.canal` | Canal+ |

Only `org.videolan.vlc` (VLC, GPL) and `org.jellyfin.mobile` (Jellyfin, GPL)
are open source, and neither offers code this PWA needs - media playback is
already the browser stack. The catalog is kept as a reference of what the
user likes rather than as code sources.

## Deep dives (content level)

- **VLC (org.videolan.vlc, GPL)** - layered Gradle project: `libvlc` embeds the
  multimedia engine (decode, streaming, network browsing, casting);
  `PlaybackService` owns the long-lived playback session; `PlayerController`
  builds the LibVLC MediaPlayer; a separate `medialibrary` module is the media
  database. Nothing transferable - this PWA plays media through <video>/WebAudio.
- **Jellyfin (org.jellyfin.mobile, GPL)** - native Android shell around the
  Jellyfin web client in a WebView, with Media3/ExoPlayer playback,
  DownloadService offline media and a MediaLibraryService for Android Auto.
  Architecture-wise it is the same WebView-shell shape this APK uses.
- **Komi Store (zed.rainxch.githubstore, Apache-2.0)** - forge-agnostic app
  catalog (GitHub, Codeberg, Forgejo, Gitea, self-hosted): release discovery,
  install/update tracking with notifications, Obtainium import/export,
  optional Shizuku/Dhizuku/root silent install. Only the update-channel idea
  maps here, and the game already checks its own version.json.
- **Paseo (getpaseo/paseo, Apache-2.0)** - local-first client/server agent
  orchestrator: a Node daemon on the machine with the code, a WebSocket API,
  and Expo/CLI/web/Electron clients; it wraps installed agent CLIs (including
  OpenCode) instead of replacing them, normalizes their events into a shared
  timeline protocol and keeps credentials and MCP servers on the host. It is
  the pattern this OpenCode-on-Termux setup already follows; nothing to
  merge into the game.

## GitHub/ACode/Instagram batch (2026-12-20)

~200 links shared in two messages. Dived through the ones with real content
(deepwiki + web); grouped verdicts:

**Agent tooling / harnesses (open source, useful as references or tools)**
- `droidrun/mobile-harness` + `techjarves/Mobile-Harness` + `Sanuu7/AndroidHarness` -
  harnesses (Markdown instruction sets / native apps) for AI agents to drive Android.
- `mobile-next/mobile-mcp` - MCP server giving agents one interface to native
  iOS/Android apps on emulators or real devices.
- `deepseek-ai/deepseek-harness` - DeepSeek's plugin-everything agent harness.
- `ApodexAI/FrontierAgent`, `Untrivial-ai/agent-orchestrator` - agent runtime /
  multi-agent worktree orchestrator.
- `black-hole/ai-memory`, `DeusData/codebase-memory-mcp` - persistent memory
  (Rust app / local MCP knowledge graph) for coding agents.
- `Twigpine/openclaude`, `Kolevans/FreeClaudeCode` - open coding-agent CLIs.
- `MultiCAI/andrej-karpathy-skills` - behavioral guidelines for AI coding assistants.
- `xerj-org/xerj` - local-first hybrid search engine for agent retrieval.
- `laicode/leanrea` - compact reverse-engineering skill for agents.
- `hkuDS/CLI-Anything`, `hkuDS/RAG-Anything` - agent-usable CLI harnesses / RAG.

**OpenCode / OmniRoute ecosystem**
- `slkiser/opencode-quota` - provider quota + token-usage panel plugin for OpenCode.
- `lidge-jun/opencodex`, `jasonxu114514/opencode2api` - local proxies exposing many
  LLM providers behind OpenAI/Anthropic-compatible APIs.
- `jenslys/opencode-gemini-auth`, `Nomadcxx/opencode-cursor` - provider auth plugins.
- `anomalyco/opentui` - the terminal-UI library (Zig core, TS API) behind TUIs.
- `diegosouzapw/OmniCopilot`, `diegosouzapw/OmniGlyph` - Copilot chat <-> OmniRoute bridge,
  glyph tooling.
- `Cognivanta-AI/self-hosted-OmniRoute`, `Godde3s/omnirouter`, `MiguelFAraujo/omniroute-resilience`,
  `md-riaz/omniroute-agent-extension`, `oscar-haha/omniroute-pi-extension`,
  `Alph4d0g/opencode-omniroute-auth`, `47thtechcorner/RayCodes_OmniRoute-Explorer` - self-hosting
  and client integrations for the OmniRoute gateway this device already runs.

**MCP servers** - `semgrep/mcp` (SAST), `LaurieWired/GhidraMCP` (RE), `BeehiveInnovations/pal-mcp-server`
(multi-model orchestration), `mobile-next/mobile-mcp`, `apify/apify-mcp-server`,
`elevenlabs/elevenlabs-mcp`, `MarkusPfundstein/mcp-obsidian`, `srbhptl39/MCP-SuperAssistant`
(browser extension bringing MCP to web chat UIs), `DeusData/codebase-memory-mcp`.

**Termux ecosystem** - the official `termux/*` repos (api, x11, boot, widget, tasker, float,
gui, tools, docker, ndk, exec-package, root-packages, termux.github.io, termux-pacman
glibc/termux-packages) plus community collections (`T4P4N/Awesome-Termux`,
`mayTermux/myTermux`, `termuxvoid/TermuxVoid-Theme`, `adi1090x/termux-style`,
`MasterDevX/Termux-ADB`, `Hax4us/Nethunter-In-Termux`, `mumumusuc/termux-flutter`,
`Happ1ness-dev/bun-termux`, `pkgforge-dev/Termux-Packages`, ...). Mostly tooling
collections; this device already runs the official Termux stack.

**"Anything" ML family (reference only)** - `facebookresearch/segment-anything`,
`IDEA-Research/Grounded-Segment-Anything`, `DepthAnything/Depth-Anything-V2`,
`ByteDance-Seed/Depth-Anything-3`, `LiheYoung/Depth-Anything`, `Track-Anything`,
`Inpaint-Anything`, `map-anything`, `Ask-Anything`, `EditAnything`, `QAnything`,
`EmbedAnything`, `Recognize-Anything`, `MeshAnything`, `RelateAnything`, `FastSAM`,
`zackees/transcribe-anything`, `harness-anything`. Research/AI pipelines; none
maps onto the game.

**Awesome lists / references** - `awesome-agentic-ai-zh`, `awesome-llm-apps`,
`awesome-ai-agents`, `awesome-ai-engineering`, `awesome-ai-agents-2026`,
`awesome-freellm-apis`, `awesome-ChatGPT-repositories`, `how-to-secure-anything`,
`the-practical-linux-hardening-guide`.

**Other notables** - `pkgxdev/pkgx` (run any tool anywhere), `pocketbase/pocketbase`
(self-contained backend), `qdrant/qdrant` (vector DB), `scrapy/scrapy`, `microsoft/playwright`,
`huggingface/transformers`, `stanfordnlp/dspy`, `microsoft/FSQ`, `voideditor/void`,
`cline/cline`, `wandb/openui`, `activepieces/activepieces` (workflow automation),
`openchamber/openchamber` (agent workspace across desktop/web/VS Code/mobile),
`entireio/cli` + `entire-brain` (git forge for human-AI collaboration),
`Toloka/tolokaforge`, `realworld/agent-qa`, `NVIDIA/Model-Optimizer`.

**ACode** - `acode.app/plugins`, `docs.acode.app/global-apis` - the Acode code editor
for Android; plugins are JS against its global API. Nothing needed here (OpenCode
is this session's editor).

**Instagram share links (~40)** - social shares; opaque short links with no
readable content from this environment, and not something to scrape. Not used.

## Play Store batch 2 + GitHub "Open*" batch (2026-12-20)

**Play apps (~78)** - all closed. Identified by package: Claude, Find My Device,
Google Earth, Intellect, Alexa, Obsidian, Threads (instagram.barcelona),
Android Device Policy, ChatGPT, Snapseed, Replit, TalkBack, Gitmux, Wispr Flow,
DeepSeek, DevCheck, Fig, myENV (sg.gov.nea - the NEA data source the game's weather
already uses), Gemini (bard), Voice Access, GitHub, Google Assistant, IP Tools,
Cisco cloud, Acode, Adobe Express, FlutterPilot, Incognito, Web Dev Studio,
MyIP, Singapore GP, Grok, FF macro, TeamSpeak, phone finder, Perplexity, wifi
analyzer, phyphox, Fing, Instabridge, Asus AI Home, Jarvis launcher, Kaion,
Onion Services, ISS tracker, live earth map, MikroTik tool, GeForce NOW, Tuya,
Sony headphones + 360 audio, Remote Desktop, SmartThings, Whisk, Family Link,
Android Auto, TIDAL. Nothing mergeable; the only game-relevant one (myENV) is
already the upstream of the game's NEA data.

**GitHub (new in this batch)**
- `alibaba/open-code-review` - AI code-review CLI with line-level comments.
- `Gaurav-Gosain/tuios` - Go terminal multiplexer/window manager (vim-like, daemon).
- `rohitg00/ai-engineering-from-scratch` - hands-on AI engineering curriculum.
- `debpalash/VoiceStudio` - local-first voice cloning/dubbing/transcription (646 languages).
- `OpenHands/OpenHands` - self-hosted developer control center for coding agents.
- `Fission-AI/OpenSpec` - spec framework coordinating developers and AI assistants
  (the OpenSpec skills installed in this session come from it).
- `myshell-ai/OpenVoice` - open voice cloning with tone-color transfer.
- `volcengine/OpenViking` - context database for agents (`viking://` VFS).
- `jackwener/OpenCLI` - CLI browser automation driving your logged-in Chrome.
- `calesthio/OpenMontage` - agent-orchestrated video production pipeline.
- `THU-MAIC/OpenMAIC` - AI classroom/learning platform.
- `B16f00t/whapa` - WhatsApp forensic toolkit (db parsing).
- `NationalSecurityAgency/ghidra` - the RE suite (already known).
- `cursor/plugins`, `OAI/OpenAPI-Specification`, `opensearch-project/OpenSearch`,
  `openai/openai-cookbook`, `PKU-Alignment/align-anything`, `luca-medeiros/lang-segment-anything`,
  `HelpCode-ai/anythingmcp`, `goodnight000/api-anything`, `KeJunMao/ai-anything`,
  `ziqi-jin/finetune-anything`, `Gen-Verse/RSI-Anything`, `peachananr/autofix_anything`,
  `B16f00t/py-window-styles`, `B16f00t/API-dnsdumpster.com`, `SumantxD/shrike`,
  `terabyte101/TeraCore`, `vijaygupta18/NodeSage`, `matthewaveryusa/dev_random_fix`,
  `TheDogOfChaos/team-changer`, `Vincentwei1021/anything2explainer`, `covert-encryption/covert` -
  libraries, specs and small tools; the `anything2explainer` one is by the video-shotcraft
  author (structural HTML explanation).

## Repeat batch (2026-12-20, mostly duplicates)

The batch re-sent many already-cataloged items (Termux collections, anyclaw
repos, GitHub search pages, Instagram/Facebook shares) plus these new ones:

- **Own repos** (`azhri1990/*`): NAS-ROUTE, JARVIS-gateway, Jarvis-mobile,
  orchestrator, NAS-EXTRA, project-genesis, NAS-HARNESS, NAS-LAPIS, NAS-GET,
  NAS-SKILLZ, NAS-SCRAPLING, PROJECT-NAS, OmniRoute, codexskills, jarvis-monorepo.
  Not on DeepWiki; private/unindexed. They are the user's own agent-infra
  projects - nothing to merge into the game.
- `opencode-ai/opencode` - archived Go TUI coding assistant (the predecessor
  lineage of the OpenCode running this session).
- `musistudio/claude-code-router` - local gateway routing Claude Code/Codex
  requests to many providers (same idea as OmniRoute).
- `Acode-Foundation/Acode` - the Android code editor installed on the phone.
- `iamr0s/Dhizuku`, `MetaCubeX/ClashMetaForAndroid`, `ViscousPot/GitSync`,
  `teamclouday/AndroidMic`, `nellogan/AwakeOnLANMobile`, `cryptrr/AutoPie`,
  `NeatCode-Labs/fixupxer`, `eatenlamp/adbcaptain`, `RisorseArtificiali/anti-vocale`,
  `codeberg.org/gitnex/GitNex` - Android/desktop utilities.
- Claude-ecosystem collections: `anthropics/claude-cookbooks`, `anthropics/skills`,
  `anthropics/claude-plugins-official`, `hesreallyhim/awesome-claude-code`,
  `travisvn/awesome-claude-skills`, `VoltAgent/awesome-claude-code-subagents`,
  `davila7/claude-code-templates`, `SuperClaude-Org/SuperClaude_Framework`,
  `smtg-ai/claude-squad`, `thedotmack/claude-mem`, `jarrodwatts/claude-hud`,
  `SnailSploit/Claude-Red`, `alirezarezvani/claude-skills`, `Jeffallan/claude-skills`,
  `AgriciDaniel/claude-seo`, `AgriciDaniel/claude-obsidian`, `sourcery-ai/action`.
  Many are already installed here as skills (ECC, mattpocock/skills, ponytail, ...).
- Prompt marketplaces and misc sites: promptgather.io, nanoprompts.org,
  promptbase.com, bananaprompts.org, gptimage2-prompts.com, gpt-image2.canghe.ai,
  serpapi.com, novita.ai, ssstik.io, docs.cloud.google.com pages,
  android-developers.googleblog.com (Tinder R8 cold-start post).
- GitHub search pages (`github.com/search?q=Repo...`) and the Facebook/Instagram
  share links - opaque, not readable here, not scraped.

## Repeat batch 3 (2026-12-20, new items only)

Mostly duplicates again. Newly seen and worth a line:
- Agent/LLM infrastructure: `tailcallhq/forgecode`, `NVIDIA/SkillSpector`,
  `agent-substrate/substrate`, `strands-agents/harness-sdk`,
  `BuilderIO/agent-native`, `google/ax`, `opencyvis/opencyvis-phone`,
  `ZJU-REAL/ClawGUI`, `browser-use/browser-use`, `RooCodeInc/Roo-Code`,
  `Mcpasi/AGENTCODI`, `superdesigndev/treg`.
- Mobile security/RE: `mvt-project/mvt` (Pegasus-class forensics),
  `SimoneAvogadro/android-reverse-engineering-skill`.
- References: `awesome-selfhosted/awesome-selfhosted`,
  `trimstray/the-book-of-secret-knowledge`, `avelino/awesome-go`,
  `Hack-with-Github/Revoke_API_Keys`, `VoltAgent/awesome-openclaw-skills`,
  `hesreallyhim/awesome-claude-code`.
- Tools: `dream-num/univer` (spreadsheet/docs engine), `ggml-org/llama.cpp`,
  `cline/cline`, `QuantumNous/new-api` (LLM gateway, same niche as OmniRoute),
  `JuliusBrussee/caveman`, `robinEBers/openusage`.
- Termux: `termux-styling`, `termux-desktop`, `oh-my-termux`,
  `SocialBox-Termux`, `zai-org/Open-AutoGLM` - collections, nothing needed.
- Again the GitHub search pages and Facebook/Instagram shares (opaque).

## Deep pass on batch 3 repos (2026-12-20)

Read through deepwiki; the ones with real substance:
- `mvt-project/mvt` - Mobile Verification Toolkit: consensual Android/iOS forensics
  for spyware traces (Pegasus-class). Usable here against this phone's own data.
- `dream-num/univer` - SDK for embedding spreadsheet/document/presentation editing
  into products (plugin architecture).
- `browser-use/browser-use` - Python library letting AI agents drive a browser.
- `tailcallhq/forgecode` - "Forge", a terminal-native AI coding environment.
- `google/ax` - Kubernetes-like manifest orchestrator for sandboxed agent tasks
  on Agent Substrate.
- `strands-agents/harness-sdk` - Strands Agents monorepo (Python/TS agent toolkit).
- `ggml-org/llama.cpp` - local LLM inference (llama library, OpenAI-compatible server).
- `RooCodeInc/Roo-Code` - open-source AI coding assistant for VS Code.
- `ZJU-REAL/ClawGUI` - research framework for GUI agents (training/eval/deploy).
- `opencyvis/opencyvis-phone` - open-source Android AI agent operating apps from
  natural-language instructions.
- `agent-substrate/substrate` - Kubernetes platform multiplexing many agent actors
  over worker pods.
- `NVIDIA/SkillSpector` - security scanner for AI-agent skill files before install.
- `superdesigndev/treg` - tools registry exposing ~2,600 endpoints to agents via one API.
- `JuliusBrussee/caveman` - token-reduction toolkit for coding agents (already
  installed here as a skill).
- `robinebers/openusage` - macOS menu-bar AI-subscription usage tracker.

None is mergeable into the game itself; the ones that matter to this workstation
(caveman, mvt for auditing this phone) are already usable or installable on request.

## Own repos (azhri1990) - what is publicly visible

Checked with the GitHub API: the account hosts ~40 repos, most without a
description. Readable ones:
- `singapore-streets-pwa` / `singapore-streets` - this game (public).
- `jarvis-monorepo` - "Unified JARVIS AI assistant - mobile app, gateway,
  orchestrator and skill system".
- `jarvis-agent` - "Local-first Personal JARVIS agent (Termux/Android)".
- `OmniRoute` - fork/mirror of the MIT AI gateway used on this device.
- `PROJECT-NAS` - "Operating system for life and work".
- `anything-llm`, `Understand-Anything` - mirrors of the upstream projects.
- `Acode`, `acode-ai-agent`, `acode-opencode`, `acode-launch` - Acode editor work.
- `omniroute-config`, `llama-cpp-config`, `termux-config` - this device's configs.
- `jarvis-keys-v2` - "Sealed JARVIS key material" (private; never opened).
- NAS-* family, `orchestrator`, `jarvis-gateway-node`, `jarvis-boot`,
  `jarvis-plugins`, `jarvis-scripts`, `jarvis-unified`, `project-genesis`,
  `PocketStrike-AI`, `my-automator`, `jarvis-roadmap`, `jarvis-backup`,
  `jarvis-runtime-backup`, `my-app` - no description or private.

No wiki exists for any of them, and I did not open private ones. Nothing from
them merges into the game.

## Predecessor repo: azhri1990/singapore-streets (public)

The older game repo (last pushed 2026-11-05), predecessor of the current PWA.
Contents: same `src`/`public`/`index.html` shape, many build guides
(APK_BUILD*, BUILD_APK, CLOUD_BUILD, WEBVIEW_APK_BUILD, GET_APK),
GAME_DESIGN.md + GAME_MECHANICS_DESIGN.md, OMNIROUTE_FREE_MODELS.md, and a
`capacitor.config.json` (`appId com.singapore.streets`, webDir dist,
SplashScreen plugin). The Capacitor config is the only forward-relevant
piece: it is the path an iOS build would take (needs macOS + Xcode), whereas
the current Android build uses the custom WebView APK wrapper. Nothing here
was merged - the current repo is far ahead - but it is the historical base.

## Social share links: readable after all

The Instagram/Facebook share links earlier marked "unreadable" CAN be read
through `agent-reach read <url>` (web channel, jina backend). Verified on two:
- facebook.com/share/r/19U7fvyZJc - a reel: "Different domains. Different
  needs. One right OS." (7.2K views).
- instagram.com/reel/Dcy54Lrq1Yp - Kayvon Jafarzadeh promoting "Graphify",
  a tool claiming to cut Claude Code tokens by 70x.
They are social media reels (memes, tool promos) - readable, but carry no
code or feature for the build. A full pass over every share link is possible
with the same command if their content is ever wanted.

## APK mirror sites

`https://apkmb.com/` - a closed APK mirror (1,032 listing pages) distributing
modified builds labelled "Premium Unlocked", "Unlimited Coins", "Mod Menu".
Nothing to merge into this build; it is recorded because it is one of the
channels where repackaged APKs of shipping apps (including this one) circulate.
Repacked builds carry a different signer cert, which is exactly why
STORE-COMPLIANCE.md pins `fa2a9b2a…e0de` as the only official signature -
anything else claiming to be Singapore Streets is not ours.

Note: the WebView inside the APK can reach a Termux listener on
127.0.0.1 (see tools/device-bench.mjs), which is how real device numbers are
collected without adb.
