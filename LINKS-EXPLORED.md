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
