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
| Draw-call budget | Measured per tier: low 421 / mid 524 / high **981** (was 2,783) | **Closed** |
| Water | Animated normal map + clearcoat, verified in-game | **Partial** |
| Shadow cascades | CSM implemented via the official addon (`?csm=1`, unit-proven, opt-in) | **Narrowed** |
| Offline / no-account play | Automated offline boot check PASS | **Project is ahead** |
| Side-job missions (taxi/paramedic/fire/pizza/pimp) | No gameplay existed for job vehicles - only vehicles and narration roles | **Closed for 4 jobs in v4.366**: `SideJobsSystem` (taxi, paramedic, firefighter, pizza) with pickup/drop-off legs, level pay curve, HUD, 3D marker, cooldown; 3 unit tests + in-game probe CLEAN |
| Girlfriends / dating | `grep` finds no relationship system | **Open** - content-scale |
| Impound | No system | **Closed in v4.367**: `ImpoundSystem` - busted while driving tows the vehicle to the lot beside the police station (3 slots, FIFO), paid retrieval spawns a drivable matching vehicle; saved/restored with the city save; 2 unit tests |
| Driving / flight school | No system | **Open** |
| Burglary missions | Only a random-event mention | **Open** |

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
The engineering-shaped gaps have been closed or narrowed; what remains is
production scale (art, animation, audio, backend) or a platform change.
Further code slices add features, not GTA parity. The next honest step is
on-device measurement and store submission, both of which need the phone
and the producer's accounts.
