# MERGE AUDIT - mined mechanics -> Singapore Streets

Every mechanic mined in this chat and where it landed. "Open" means mined but not
merged; "covered" means the build already had it when mined.

| Mined mechanic | Source | Status | Where / commit |
|---|---|---|---|
| Open-world core loop (missions, jobs, wanted, radio, property) | GTA | merged | whole game |
| Disguise social stealth | Hitman | rewired | opened from the Activities app (loaded on click); panel renders |
| Mission letter rating (S-D) | Hitman | merged | 4492ad9 |
| Escalations (layered reruns) | Hitman | merged | 008eacb |
| Hacking as core verb | Watch Dogs | rewired | opened from the Activities app (loaded on click) |
| Substories / side stories | Yakuza | merged | city jobs 8bf7070 |
| Minigames with progression | Yakuza | merged | lowrider bounce, basketball aa275e8 |
| HEAT gauge -> specials | Yakuza | covered | flow meter + combo (CombatStylesSystem) |
| Face meter (temp combat buffs) | Sleeping Dogs | rewired | flow meter now fed by live melee (registerHit); special-move spend still unwired |
| Counter-centric melee | Sleeping Dogs | covered | CombatStylesSystem attack types |
| Environmental finishers | Sleeping Dogs | rewired | a downed target near a vehicle is slammed into it for a cash bonus, once (CombatSystem._environmentalFinisher) |
| Death ages you | Sifu | open | - |
| Shrine upgrades | Sifu | partial | gym training (Activities) |
| Climbing / traversal verbs | Tomb Raider, Uncharted | partial | authored climb wall + stair towers + platforms; roof mantle from the ground, chained roof-to-roof ascent (jump held), ledge hang with shimmy (climb with jump, drop with X) and Matrix-style wall-run along building walls; no dedicated climb animation |
| Interrogations | Punisher | rewired | a downed melee suspect talks once for cash + heat drop (CombatSystem._interrogate) |
| Tiered stealth executions | Manhunt | partial | combat attack types (takedown/submission) |
| Police pursuit heat | Need for Speed | covered | EnhancedWantedSystem heat |
| Nitrous | Need for Speed | covered | nitroCharges |
| Tuning / customization | Need for Speed | covered | ModPacks + expansion tuning |
| Speedtrap race scoring | Need for Speed | merged | d84adb3 |
| Speedbreaker bullet-time | Need for Speed | covered | Focus (same 0.35x slow-mo) |
| Bullet Time resource | Max Payne | covered | Focus meter + HUD |
| Shootdodge dive | Max Payne | rewired | functional evasive dive with i-frames and cooldown (C key); no dedicated dive clip |
| Painkillers (delayed heal) | Max Payne | partial | medkit/bandage kits |
| Graphic-novel storytelling | Max Payne | covered | chapter cast scenes |
| Focus meter | Matrix | covered | Focus |
| Hacking codes unlock secrets | Matrix | covered | cheats 5bb9af5 |
| Checkpoints, retry, weapon/radio wheels, classic lighting | SA:DE | merged | fc50c26 + wheels + classic lighting |

## Open items, ranked
1. Dedicated animation clips for mantle, roof hold, drop and dive (all states are functional; poses are procedural). The hero walker is a 55-joint skinned GLB whose bones could be posed procedurally, but it is not attached in the headless build (`player._walker` is null), so that work cannot be verified in this environment and remains art-dependent.

## Notes
- Bullet time appears in four titles (NFS, Max Payne, Matrix, plus Focus in our combat) and is one system here: `Focus`.
- Combat meters appear in two (Yakuza HEAT, Sleeping Dogs Face) and are one system here: the flow meter.
