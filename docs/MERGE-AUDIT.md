# MERGE AUDIT - mined mechanics -> Singapore Streets

Every mechanic mined in this chat and where it landed. "Open" means mined but not
merged; "covered" means the build already had it when mined.

| Mined mechanic | Source | Status | Where / commit |
|---|---|---|---|
| Open-world core loop (missions, jobs, wanted, radio, property) | GTA | merged | whole game |
| Disguise social stealth | Hitman | unwired | DisguiseStealthSystem exists but is never instantiated (loadDisguise has no callers) |
| Mission letter rating (S-D) | Hitman | merged | 4492ad9 |
| Escalations (layered reruns) | Hitman | merged | 008eacb |
| Hacking as core verb | Watch Dogs | unwired | SmartNationHackingSystem exists but is never instantiated |
| Substories / side stories | Yakuza | merged | city jobs 8bf7070 |
| Minigames with progression | Yakuza | merged | lowrider bounce, basketball aa275e8 |
| HEAT gauge -> specials | Yakuza | covered | flow meter + combo (CombatStylesSystem) |
| Face meter (temp combat buffs) | Sleeping Dogs | rewired | flow meter now fed by live melee (registerHit); special-move spend still unwired |
| Counter-centric melee | Sleeping Dogs | covered | CombatStylesSystem attack types |
| Environmental finishers | Sleeping Dogs | partial | gore/combat hooks |
| Death ages you | Sifu | open | - |
| Shrine upgrades | Sifu | partial | gym training (Activities) |
| Climbing / traversal verbs | Tomb Raider, Uncharted | partial | authored climb wall + stair towers + standable platforms (GTAExpansionSystem); general building climbing open; collider heights + ledge query as foundation (2227c20) |
| Interrogations | Punisher | open | - |
| Tiered stealth executions | Manhunt | partial | combat attack types (takedown/submission) |
| Police pursuit heat | Need for Speed | covered | EnhancedWantedSystem heat |
| Nitrous | Need for Speed | covered | nitroCharges |
| Tuning / customization | Need for Speed | covered | ModPacks + expansion tuning |
| Speedtrap race scoring | Need for Speed | merged | d84adb3 |
| Speedbreaker bullet-time | Need for Speed | covered | Focus (same 0.35x slow-mo) |
| Bullet Time resource | Max Payne | covered | Focus meter + HUD |
| Shootdodge dive | Max Payne | open | needs dive animation |
| Painkillers (delayed heal) | Max Payne | partial | medkit/bandage kits |
| Graphic-novel storytelling | Max Payne | covered | chapter cast scenes |
| Focus meter | Matrix | covered | Focus |
| Hacking codes unlock secrets | Matrix | covered | cheats 5bb9af5 |
| Checkpoints, retry, weapon/radio wheels, classic lighting | SA:DE | merged | fc50c26 + wheels + classic lighting |

## Open items, ranked
1. General building climbing (multi-ledge ascent) - needs a dynamic platform/roof system on top of the ledge query.
2. Opt-in aging on death (Sifu) - needs coordination with gym max-health effects.
3. Shootdodge dive (Max Payne) - animation-dependent.
4. Interrogations (Punisher) - combat flavour, medium.
5. Environmental finishers + full execution tiers - combat internals.
6. Rewire the remaining lazy systems (disguise, smart-nation hacking, NPC living world) or delete them - they are never instantiated in the shipped game. The living-world loader resolves when awaited from the console but not from the frame path (unresolved), so it is wired into the loop with an 8-NPC cap ready for when it loads.

## Notes
- Bullet time appears in four titles (NFS, Max Payne, Matrix, plus Focus in our combat) and is one system here: `Focus`.
- Combat meters appear in two (Yakuza HEAT, Sleeping Dogs Face) and are one system here: the flow meter.
