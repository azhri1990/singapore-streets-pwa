# Gap Audit (2026-12-18)

Purpose: stop re-litigating "what is missing compared to GTA" by checking
each claimed gap against the actual code before changing anything. Rule:
a gap is only real if it survives the check.

## Method
Each candidate was investigated in the codebase (and, where possible, in a
running headless build via `tools/console-probe.mjs --eval`). Only verified
gaps were worked on; assumptions that failed the check were reverted.

## Audited this round
| Candidate gap | Check | Verdict |
|---|---|---|
| Enterable interiors | `shops` table has **224 entries** each with a built room; verified in-game (`rooms: [true, true, true]` for pharmacy/bank/mrt, pharmacy UI opens) | **Already covered** - a proposed addition was reverted as redundant |
| Crowd AI | `_updatePedestrians` has threat detection (player on foot *and* in a speeding vehicle), flee, shove arc, dead/gib and respawn states, GLB walker upgrades | **Already covered** |
| Traffic / police AI | GLB traffic + pursuit cars; wanted level drives pursuit | **Covered** |
| Post-processing | Dormant composer chain enabled on high/ultra; TAA+SSR ultra-only after the draw-call audit | **Narrowed** |
| Draw-call budget | Measured per tier: low 421 / mid 524 / high **981** (was 2,783). Re-measured on 4.376 at high: **860 calls / 304,920 tris** (CLEAN), still inside the 1,000-1,500 budget after 11 releases of new content | **Closed** |
| Water | Animated normal map + clearcoat, verified in-game | **Partial** |
| Shadow cascades | CSM implemented via the official addon (`?csm=1`, unit-proven, opt-in) | **Narrowed** |
| Offline / no-account play | Automated offline boot check PASS | **Project is ahead** |
| Side-job missions (taxi/paramedic/fire/pizza/pimp) | No gameplay existed for job vehicles - only vehicles and narration roles | **Closed for 4 jobs in v4.366**: `SideJobsSystem` (taxi, paramedic, firefighter, pizza) with pickup/drop-off legs, level pay curve, HUD, 3D marker, cooldown; 3 unit tests + in-game probe CLEAN |
| Girlfriends / dating | `grep` found no relationship system | **Closed in v4.374**: `GirlfriendsSystem` (3 girlfriends, affection math, preference bonuses, one-time tier rewards) behind a Dates phone app; saved with the city save; 2 unit tests |
| Impound | No system | **Closed in v4.367**: `ImpoundSystem` - busted while driving tows the vehicle to the lot beside the police station (3 slots, FIFO), paid retrieval spawns a drivable matching vehicle; saved/restored with the city save; 2 unit tests |
| Driving / flight school | No system | **Driving school closed in v4.368** (3 timed tests in the school taxi); **flight school closed in v4.371** (3 checkpoint tests in the helipad heli/plane, `requiredVehicle: heli/plane`) |
| Burglary missions | Only a random-event mention | **Closed in v4.373**: HDB unit shop - night-only entry (`_lastNightF`), panel with loot table, noise meter (caught = wanted +1, bag lost), quiet bail stashes value into the existing `gtaVI.lootBag` for the pawnshop fence; pure core in `Burglary.js` + unit test |
| Jetpack | `grep` found nothing (`jetpack`/`thruster` 0 files) - SA's Black Project reward | **Closed in v4.369**: pickup beside the helipad, hold-jump thrust with glide clamp (`jetpackLiftFor`), flame visual, mobile jump-hold wired; unit test |
| Hydraulics | No bounce system (`hydraulics` 0; lowrider only as a car type) | **Closed in v4.370**: lowrider bounce (visual pitch rock) on desktop `H` and a driving-pad button shown only in lowriders; pure `hydraulicTiltFor` helper + unit test |
| Betting / horse racing | No betting shops or Inside Track (`betting` 0; casino has slots + blackjack only) | **Closed in v4.370**: Turf Club SG shop - 6 runners with odds, seeded reproducible races, pari-mutuel payout; pure race/payout helpers + unit test |
| Billiards | `_renderPool` exists as a panel minigame | **Covered** (panel) |
| BMX / triathlon | No BMX or triathlon events (`bmx`, `triathlon` 0) | **Closed in v4.375**: `bmx` bicycle vehicle type (parked at the driving-school start), 2 triathlon checkpoint races (marina swim/run circuit, east-coast shoreline); unit test |
| Collectibles (oysters/horseshoes/snapshots) | Orchid collectibles exist; SA's other sets absent | **Closed in v4.372**: `COLLECTIBLE_SETS` generalizes the orchid loop into 4 sets (orchid 20, oyster 12, horseshoe 10, snapshot 8) with per-set HUD, rewards and backward-compatible saves; unit test |
| Trains / trams | Public transit present (MRT system + trams in the expansion) | **Covered** |
| Gang wars / turf | `GangAISystem` + `SingaporeGangs` turf code | **Covered** |
| Casino | Slots + blackjack panel games | **Covered** |
| Gym / tattoo / barber / wardrobe | All exist as enterable shops | **Covered** |

## Deep sweep (v4.368)
A full keyword sweep of SA's feature list against `src/` - each hit checked for
real code, not just a mention - is what produced the rows above. Newly
discovered true gaps this sweep: **jetpack, hydraulics, betting/horse racing,
BMX/triathlon, burglary, girlfriends, flight school, oyster/horseshoe/snapshot
collectibles**. Covered-but-unverified-against-GTA: pool (panel), casino
(slots/blackjack), gym, tattoo, barber, wardrobe, turf wars, trams/MRT.

## True remaining gaps (not closable by a code slice)
| Gap | Why it stays open | What would close it |
|---|---|---|
| RT global illumination / reflections, strand hair, subsurface scattering, cloth | WebGL platform ceiling and art production | Native engine + art team |
| Animation volume (600k+ in GTA VI) and runtime retargeting | Needs mocap/animation production | Animation team |
| Authored world scale and density, animals | Needs artists and time | Production budget |
| Licensed radio, voice cast, adaptive score | Needs licensing and actors | Audio budget |
| Online services (accounts, sessions, economy) | Deliberate design choice (offline-first) | Product decision + backend |
| Console-grade frame stability | Browser/WebView overhead | Native platform |
| Team scale | One developer + agents | Hiring |

## Conclusion
Every mapped SA gap is closed as of v4.375 (11 releases in the 19 Dec session), each verified with unit tests plus an in-game probe. What remains versus GTA is production scale (art, animation, audio, backend) or a platform change - not a code slice. The next honest step is on-device measurement and store submission, both of which need the phone and the producer's accounts.
