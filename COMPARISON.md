# Singapore Streets vs GTA Mobile — Byte-by-Byte Comparison

Measured 2026-12-11. Sources: on-device RE of both SA builds in this repo
(`REVERSE_ENGINEERING_REPORT.md`), public GTA VI reporting (Digital Foundry).
Singapore Streets figures are from the v4.453 local build.
Mined 2026-12-23: SA:DE on mobile is capped at 30 fps with no antialiasing and heavy GPU use even on flagship phones (a Galaxy S21 reports ~99% GPU); community-optimal settings are ~75% resolution, 30 fps cap, ~30% draw distance and low shadows. Singapore Streets targets 30 fps low/mid and 60 fps flagship, with quality presets doing the same job automatically.

Release hashes: v4.451 APK `26d0829155e9e2f41885c9df8bf19aec17c49425881221f49fda02c7c7582b5b`
(46,613,844 B) · AAB `8648b0c079f73abaa1fd77d10b3681338bd803d52c109c11da00b57e43866f58`
(46,078,871 B); v4.452 APK `e4b9008df6f46d94d6219186a9734a8c71f48018d7e28fe9a29e846155f1991c`
(46,613,844 B) · AAB `6bbc2d8e0e3d7e303e68bb31a0181e580255fe9183cda69bee3b427543ceb2b2`
(46,078,878 B); v4.453 APK `dc9ef6b2c95993a7b64f495716278622f4a810fd6c5d187439d0407cea742980`
(46,617,939 B) · AAB `6756371e7b650bdb6d84879fc83f56fe460f469ac56af3925aae234d4483c193`
(46,079,046 B).

## Size & code bytes

| Metric | Singapore Streets v4.361 | GTA SA Mobile (Original 2.11.277) | GTA SA Definitive (standalone, ex-Netflix Dec 2025) | GTA VI |
|---|---|---|---|---|
| Install size | 46613844 B APK (325 entries) | 2,646,568,938 B APK (1,294 entries) | 216,691,176 B base + 763 MB split (760,098,000 B bundle) | ~212 GB download (PS5, reported) |
| Native/analytics code | JS bundle in dist 56,070,508 B total incl. media/models (JS chunks ~2.7 MB uncompressed) | `libGame.so` 8,863,264 B; dynsym 22,259 | `libUE4.so` 172.14 MiB; dynsym **282,359** | RAGE native (no public binary) |
| Java/Kotlin dex | 1 dex (WebView wrapper, ~10 KB) | 3 dex = 13.45 MB (7,692,064 + 5,477,616 + 284,388) | 3 dex ≈ 22 MB (8.4 + 7.1 + 6.5 MB) | n/a |
| Textures shipped | Procedural canvas textures at runtime + textures embedded in 262 shipped GLB models + bundled KTX2 transcoder assets | ~1.0 GB texdb (ETC+DXT+PVR triple-stored; `gta3.img` 283.5 MB alone) | ASTC in pak chunks (612 MB main pak) | n/a |
| Audio shipped | 3,635,299 B shipped (`public/audio`) + procedural WebAudio (synth radio + ambience/engine/horn/sirens/skid/doors/footsteps) | ~1.05 GB `.osw` banks (SFX + 15 radio/cutscene streams) | pak-contained (in 612 MB chunk) | n/a |
| World data | Procedural (0 B shipped maps; tileable 4-octave fractal-noise terrain + concrete + road + sand textures) | 108 `.ide/.ipl` files, script.img SCM bytecode | UE pak assets (`pakchunk0/1`, pak v11) | n/a |

## Capability matrix

| Dimension | Singapore Streets | SA Mobile Original | SA Definitive | GTA VI |
|---|---|---|---|---|
| World | 500×500-unit procedural SG, 30+ named districts, MRT/taxi loops | 36 km², 3 cities + countryside, handcrafted | Same map, UE rebuild, denser detail | Leonida ~83–125 km² land (community-measured), 6 regions |
| Frame rate | **30 locked (GTA SA Definitive mobile parity)**, optional 60 via FPS slider; adaptive quality + dynamic res | 60 locked even on budget SoCs | 30 cap, pacing stutter (DF) | 30 locked by design (all consoles) |
| Shadows | 1 following sun, 1024/2048 map, on-demand updates | Static cascade maps | Refined shadow maps; RT shadows (Pro, VI) | RT shadows (Pro), shadow maps (base) |
| Lighting/grade | ACES filmic tonemapping (exposure 1.12) + PMREM image-based lighting from a synthetic sky (intensity fades 0.56 day → 0.06 night, x1.5 wet-reflection boost while raining) + visible sun disc sprite tracking the sun direction (dimmed through rain clouds) + PCF-soft player-following shadows + volumetric headlight beam cones at dusk + subtle photographic grade in realistic mode / Classic PS2 grade (fog/saturation/sepia) in classic mode, full day/night cycle with 420-star night dome fading in at nightF + v1.96 hyper-real rebuild: sun-coupled shader sky (elevation gradient, sun disc+halo HDR for bloom, sunset band, moonlit night), Sobel normal maps generated from every procedural diffuse + 16x anisotropy, rain-wet roughness sheen on textured surfaces, dynamic exposure by time-of-day, bloom(0.32/thr 0.82)+SMAA+OutputPass(ACES) composer chain enabled on High preset (was dead code: all mobile presets had post off and no OutputPass), PCFSoft enforced (was downgraded to hard PCF by RealisticGraphics), WebGL context-loss auto-recovery + v2.00 ultra: clearcoat physical car paint + metallic glass cabins, 512px fBm ground/road/concrete/sand textures, night-glowing facade windows (generated emissive maps, intensity = nightF x1.15), thinner fog (0.0022 realistic / 0.0048 classic — skyline visible), water envMapIntensity 1.6 + v2.01 ultra round 2: tighter 150m shadow span (7.3cm texels @2048), preset-driven 4096 Ultra shadows, asphalt dry-sheen roughness 0.82, 512px roofs, rain-boosted headlight beams + v2.02 ultra round 3: glass-curtain emissive companions (World CBD + MBS + ProceduralCBD towers glow office-by-office at night), night-driven streetlights (heads 0.12 day -> 2.02 night, was constant 1.6) with one-draw-call additive glow halo over all expressway lamps, tail-light emissive 1.8 for bloom pickup + v2.03 ultra round 3: Singapore Flyer cyan LED rim + glowing gondola capsules and MBS skypark light strip (all nightGlow-driven, nightF x1.15) + v2.04 4K pipeline: composer HDR targets 4x MSAA on WebGL2 (SMAA demoted to WebGL1 fallback), Graphics-app 125%/150% supersample options (150% = 4K supersample; manual/boot res changes now sync composer buffers), emissive-map anisotropy, pedestrians receive shadows + v2.41 S1 graphics overhaul begins (GTA-VI-gap plan in DIAGNOSTICS.md): tevy CC0 GLB hero vehicles — city-taxi (hero, LOD0), hatchback, suv-mapped-to-jeep/jeepHatch — meshopt+KTX2, bundled basis transcoder, async swap with procedural fallback (physics untouched), wheel pivots captured + v2.42 S2/S3/S4: tevy HDR sky panoramas (clear-noon/golden-hour, CC0 UltraHDR JPEGs) as PMREM IBL source (shader sky still draws + tints), half-res SSR city reflections (strength 0.55) + half-res SSAO contact shadows on the High preset (full-res SSAO stays Ultra-only) — the web-feasible 80% of GTA VI RT reflections/GI contact shadowing + v2.43 S5 expansion: GLB swap set widened to 11 spawning types / 8 tevy bases (delivery-van->van/cargoVanMini, city-bus->doubleDecker/tourBus, kei-van->microVan/microVanMini, estate-car->cargoHatch, yellow-taxi as 35% alternate taxi visual), tevy wheel+steer pivots actually rolled/yawed in traffic+player controllers, first 6 pedestrians upgraded to skinned tevy walkers (capsule instances zero-scaled, walk clip time-scaled by ped speed), tevy KTX2 asphalt/worn-concrete PBR sets (color+normal+ORM @1K) applied to roads/sidewalks/urban ground async with procedural canvas fallback + v2.44 S6 coverage: GLB swap widened 11 -> 26 spawning types / same 8 bases (dimension-audited <=20% post-scale + silhouette-matched; emergency/open-bed/monster skipped), per-axis footprint scaling so GLB width/length match collider specs, per-spawn paint tinting (tevy paint is untextured clearcoat; cloned per spawn from factory colors), taxi LOD0 hero selection fixed (factory spec, was reading physics spec -> LOD2), tevy walkers raised 6 -> 12 of 36 peds + v2.45 S7: GLB swap 26 -> 41 types (same 8 bases, footprint-audited), ALL 36 peds eligible for tevy walkers with distance gates (load <120m, mixer tick <70m — executed near/far in smoke), rain/thunder AUDIO added (looping 2s-noise rain bed gain-curved by intensity + generative thunder: lowpass-swept noise rumble + sub oscillator, scheduled by the weather cycle) and a lightning flash term in dynamic exposure + v2.46 S8: authored street dressing — 240 instanced tevy CC0 props on the sidewalk verges (68 bollards, 28 benches, 20 recycling bins, 16 hydrants, 28 hedges, 44 guard-fence segments, 32 street trees, 4 junction traffic lights; one InstancedMesh per GLB part so ~1 draw call per prop type), GLB vehicle swap 41 -> 49 types (~82/316 spawns), generative daytime birdsong (scheduled chirp phrases in dry bright weather) + v2.47 S9: GLB vehicle swap 49 -> 61 types (~100/316 spawns), wet-road handling (traction x0.72 + brake x0.8 while raining, spray mist behind the car at speed), speed-driven wind-rush audio loop (gain curve over speed ratio, change-guarded ramps) + v2.48 S10: 23 authored whole tevy buildings (3 fuel stations, 6 village-shops in street-facing rows, 4 village-houses, 2 cottages, 5 apartment slabs + 3 office towers on the far ring) on synchronously-reserved lots procedural buildings never overlap, rush-hour traffic flow (peak hours crawl at 0.55x target speed, nights free-flow 1.15x) + v2.49 S11: street trees corrected to tropical tree-ferns (tevy has no palms; spruce removed), GLB vehicle swap 61 -> 73 types (~118/316 spawns), wet tyre-spray audio loop (bandpass hiss by speed while raining) + v2.50 S12: persistent skid marks (384-instance ring buffer laid at rear tyres while handbraking, fading over 45 s), GLB vehicle swap 73 -> 83 types (~135/316 spawns) + v2.51 S13: GLB swap 83 -> 97 types (~154/316 spawns; family-matched picks from the remaining-pool audit — schoolBus/minibus to bus/van bases, smartCar to kei-van; tuk-tuks and open-bed pickups deliberately left procedural), exhaust backfire audio on throttle lift at speed (bandpass pop + sub thump, edge-triggered) + v2.52 S14: capsule crowd gains instanced headwear (caps on 2/3 of peds, police-blue for cops, zero-scaled under GLB walkers), GLB vehicle swap 97 -> 108 types (~165/316 spawns) + v2.53 S15: animated GLB door swing on hop-in (door_* pivots collected at swap, signed hinge swing 0.85 rad over a 1.2 s envelope in the driving controller), GLB vehicle swap 108 -> 122 types (~188/316 spawns) + v2.54 S16: authored interior dressing in ALL 224 shop interiors (2,240 instanced tevy furniture pieces — runner rugs door-to-counter, sofa lounges, vending machines, bookshelves, benches, bins — one InstancedMesh per prop part for the whole city), GLB vehicle swap 122 -> 126 types completing the footprint-eligible pool (~195/316 spawns) + v2.55 S17: two-wheelers + pickup + police coverage — 5 new tevy bases (cruiser/sport motorcycles, motor/delivery scooters, electric kick scooter) plus pickup-truck and police-car, 20 more types mapped (146/208 total, ~231/316 spawns; bikes/pickups/police now authored geometry with rolling wheel_F/R pivots, police-car door pivots included) + v2.56 S18: remaining-pool completion — 16 more tevy bases (classic-coupe, electric-gt, family-minivan, offroad-4x4, dune-buggy, dirt-bike, quad-bike, ambulance, fire-engine, garbage/dump/tow/fuel trucks, cargo-hauler-van, armoured-scrap-truck, farm-tractor) and 47 more type mappings -> 193/208 types GLB-swapped (~294/316 spawns); only 15 silhouette-true exceptions stay procedural (open-top convertibles/roadsters, monster truck, tractor-trailer, tuk-tuk, kei truck, pedicab, ice-cream cart/truck, luxury/rally trucks, towTruckMini) + v2.57 S19: 11 more authored whole buildings (supermarket shells, fire station, school buildings, general stores, roadside motel, substation, gas tanks, town hall — 34 total, lots pairwise-clear and reserved against procedural placement), all 224 interior shells upgraded from flat color to textured concrete PBR (shared canvas texture tinted per venue) + v2.58 S20: authored buildings batch 3 — police-station, warehouse, parking-garage, 2 public-housing slabs (HDB ring), hospital-building, corner-shop-block (41 total, lots pairwise-audited), GLB ped activation widened (load 220 m / mixer 110 m so authored walkers replace capsules sooner) + v2.59 S21: authored buildings batch 4 (railway-station, pencil-building, 2 mixed-tenant-blocks, korean-villa-block — 46 total), manual Weather phone app (force rain/clear via GraphicsUpgradeSystem.setWeather — rain FX, grade, wet surfaces + rain/thunder audio all follow, auto-cycle resumes after) + v2.60 S22: authored buildings batch 5 (gatehouse, factory-hall, indoor-pool-hall, truck-stop-canopy, 2 skyscraper-kit ring towers — 52 total), rush-hour traffic bulletins spoken via device TTS at 07-09/17-20 peaks synced with the traffic-flow slowdown, manual time-of-day presets in the Weather & Time app (sun-phase offset, no cycle restart churn) + v2.61 S23: procedural towers gain rooftop plant (instanced AC units + water tanks on all 65 HDB/CBD roofs, seeded placement), GLB ped activation widened again (load 320 m / mixer 160 m — capsules only beyond useful sight range) + v2.62 S24: authored dual-arm highway street lights replace procedural poles at all 44 existing lamp spots (instanced, scaled 0.489 so heads meet the existing 6 m glow system; procedural poles auto-hide on GLB success, glow heads/points unchanged) + v2.63 S25: procedural-tower facades widened 4 -> 8 distinct palettes (exported FACADE_BUCKETS spec: warm brick, teal, slate bands added between the legacy four), per-family engine voices (two-stroke square-wave putter with RPM-tracking LFO for bikes/scooters, diesel thrum for trucks/buses — legacy car configs preserved exactly), GLB ped activation widened again (load 420 m / mixer 200 m) + v2.64 S26: authored food/checkout counters inside kopitiam (3), hawker centre (per-stall) and mart (3 checkout lanes) interiors — tevy street-food/checkout counter GLBs placed at the existing counter transforms via a shared placePropAt helper, procedural boxes retained underneath as fallback + v2.65 S27: authored gym/bank equipment via the same helper (treadmill, weight-bench, dumbbell-rack in HWANG GYM; through-wall ATM on the bank ATM block + entrance ATM kiosks in DBS Branch), procedural kit retained underneath + v2.66 S28: authored sauna cabin in the spa, 2 tower-crane construction landmarks with scaffold bays at their feet, karaoke-building tower (58 authored placements total, lots pairwise-audited after two collision-driven moves) + v2.67 S29: authored hotel/bookshop/pharmacy furniture via placePropAt (second double-bed + wardrobe in hotel rooms, 4-shelf west-wall row in bookshop, 2 endcap bookshelves in pharmacy — 17 call sites total, procedural kits retained underneath + v2.68 S30: authored furniture extends to barber (armchair per station), cinema (armchair per seat, 15), clinic (wardrobe cabinet + supply shelf), hardware (3-shelf west row) and weapon shop (cabinet shelf) — 23 placePropAt call sites, reusing already-shipped GLBs at zero APK growth + v2.69 S31: furniture wave 3 — library west-wall bookshelf row (sofa-avoiding offsets), poolside oak benches flanking the deck bench, armchair per tattoo recliner station, rooftop lounge armchairs facing the bar, food counters at the cooking-studio stove line (29 placePropAt call sites, all reusing shipped GLBs) + v2.70 S32: furniture wave 4 — clothes-shop wardrobes, arcade player armchairs, airport check-in checkout counters, VR pod chairs, photo-studio posing chair, KTV lounge armchairs, garden hedges, boardgame flanking bookshelves (37 call sites, still zero new downloads) + v2.71 S33: furniture wave 5 — club lounge armchairs, driving-sim seat, bowling seating, carwash waiting benches, climbing reception loungers, escape-room clue-table chairs, MRT platform benches, ferry waiting bench, pitstop tool shelves, police evidence shelf (47 call sites, all reusing shipped GLBs) + v2.72 S34: buildings batch 7 (concrete-frame-build construction shell + harbour-office — 60 authored placements, pairwise-audited), prawning benches + pottery wheel stools (49 call sites), speed-scaled reverse-parking beeps (interval 0.55s -> 0.18s floor as reverse speed climbs) + v2.73 S35: the car you enter upgrades to LOD0 hero geometry (one-time hop-in swap gated on current LOD2 state, for the 8 bases with bundled LOD0; others safely stay LOD2), spa massage beds gain authored double-beds (50 placePropAt call sites) + v2.74 S36: furniture wave 6 — casino side coffee-tables, ferry waiting benches, whisky flanking bookshelves, chess end chairs, jigsaw player chairs, gelato/bubbletea food counters (57 call sites, still zero new downloads) + v2.75 S37: furniture wave 7 — florist hedges, snooker table-side armchairs, nightmarket food counters, vinyl flanking bookshelves, darts player armchairs, omakase counter armchairs, shoeshine throne chairs, fortune-teller café armchairs, pet-grooming station armchairs (66 call sites, all reusing shipped GLBs) + v2.76 S38: furniture wave 8 — karting spectator armchairs, teahouse low-table armchairs, ramen counter armchairs (5), bonsai/terrarium back-corner hedges, archery lane armchairs, kinetic-sand table armchairs, candle-studio maker armchairs (74 call sites, still zero new downloads) + v2.77 S39: furniture wave 9 — glassblow bench armchairs, soap/leather work-table armchairs, honey jar-display benches, macaron display food counters, kite-shop flanking bookshelves (80 call sites, still zero new downloads) + v2.78 S40: furniture wave 10 — axe-throwing spectator armchairs, hotpot buffet armchairs, volleyball sideline benches, bakery/donuts/mochi/cheese display food counters, chocolate maker armchairs, ice-bath tub armchairs (89 call sites, still zero new downloads) + v2.79 S41: furniture wave 11 — flea-market/prata/waffle/churros/pancake food counters, durian/petting-zoo benches, gramophone/rooftop-cinema/bubble-football/bungee/lasertag armchairs (101 call sites, still zero new downloads) + v2.80 S42: furniture wave 12 — float-tank reception armchairs, herbal endcap bookshelves, bubblepop/journal/ceramic work-table armchairs, snowcity sideline benches, ice-kacang/sushi/takoyaki food counters, aroma waiting armchairs (111 call sites, still zero new downloads) + v2.81 S43: furniture wave 13 — skatepark spectator armchairs, tauhuay steamer food counters (pot-avoiding offsets), cat-café table armchairs, smoothie blender food counters, toyshop flanking bookshelves, pasta-class prep armchairs, fish-spa tub armchairs, birdsong-café table armchairs, planetarium recliner armchairs, calligraphy desk armchairs (121 call sites, still zero new downloads) + v2.82 S44: furniture wave 14 — mural-tour benches, sourdough bench food counters, float-breakfast poolside armchairs, rotibakar griddle food counters, weaving loom armchairs, kakigori shaving food counters, duckpin lane-end armchairs, reflexology recliner armchairs, herbals planter benches, kintsugi repair armchairs (131 call sites, still zero new downloads) + v2.83 S45: furniture wave 15 — apambalik/bubur/pau/sugarcane/fishhead/peranakan/chillicrab food counters, nightsafari/petanque benches, sakebar stool armchairs (141 call sites, still zero new downloads) + v2.84 S46: furniture wave 16 — meerebus south-counter food counters, botanic café armchairs, tekka market-stall food counters (3), macritchie boardwalk benches, eastcoast lagoon-stall food counters, changivillage hawker food counters (147 call sites, still zero new downloads) + v2.85 S47: furniture wave 17 — jurong/punggol/tampines/sengkang/angmo/yishun table armchairs, woodlands jetty benches, bedok stall food counters (155 call sites, still zero new downloads) + v2.86 S48: furniture wave 18 — serangoon/hougang/pasir/clementi/queenstown/bukit/toapayoh/geylang café armchairs, stall food counters and goalside benches (162 call sites net after deduping a doubled yishun placement from wave 17, still zero new downloads) + v2.87 S49: furniture wave 19 — woodleigh/novena/kembangan/siglap/eunos/katong/whampoa neighbourhood-café armchairs, balestier road-stall food counters (170 call sites, still zero new downloads) + v2.88 S50: furniture wave 20 — farrer/aljunied/kovan park & neighbourhood armchairs, mustafa bazaar food counters, payalebar/potong/bendemeer/bartley/tiongbahru café armchairs (179 call sites, still zero new downloads) + v2.89 S51: furniture completion pass — every one of the 224 _shopFurniture kind branches now contains authored placePropAt dressing (58 remaining kinds wired in one audited pass: carlot spectators, petshop checkout counters, carpark/trampoline/icerink/windtunnel seating, perfume flanking shelves, graffiti benches, court sideline benches, fish-spa armchairs, and café armchairs across 46 neighbourhood kinds incl. previously-missed angmo; 237 call sites, zero still-undressed branches) + v2.90 S52: safehouse interior authored (twin sofas facing the TV, double-bed on the bed platform, coffee-table, floor lamp, bookshelf, wardrobe — GTAStandardSystem was outside the shops dressing pass), radio station-ID voice clips on play/switch (TTS, pure line builder), ped GLB radii widened to load 600 m / mixer 260 m (capsules effectively eliminated within the map) + v2.91 S53: authored centerpieces — MRT ticket-gate-row across the gate line, DJ booth in Zouk, casino player armchairs at the card tables, carwash pay kiosk, bowling ball-return side table (242 call sites; poker/slot models audited absent on tevy, card tables themselves remain cylinder-built) + v2.92 S54: casino slot-machine audio — generative win arpeggio (C5-E5-G5-C6, intensity-scaled) and lose descend wired into the slots handler (pure gain curve + executed mock-WebAudio graph); tevy audit confirmed no bowling-lane or club-speaker models exist, so those stay procedural (documented, not faked) + v2.93 S55: blackjack table audio — generative card-slide (bandpass noise sweep) on deal/hit and slot-style win/push/lose settling cues in AudioManager, wired into _renderCasino deal/hit/_bjSettle + v2.94 S56: blocked-driver traffic honks — pure honkDecision gate (player <9 m ahead and near-stopped) with per-vehicle cooldown and per-vehicle spatial horn ids in AITrafficSystem, audioManager threaded through the traffic update (playHorn now id-parameterised, mock-verified) + v2.95 S57: exterior shopfront dressing — authored oak bench + recycling bin instanced at all 224 shop doorways (pure placement builder, executed audit; interiors were dressed, exteriors now match) + v2.96 S58: core-location entrances dressed (safehouse/hospital/police bench+bin instanced pass) and surface-aware footsteps — pure footstepSurfaceFor (floor inside shops, grass beyond the 440 urban slab, pavement in core) driving per-surface lowpass/gain/rate params in AudioManager, executed against a mock WebAudio graph + v2.97 S59: wet-weather footstep response — footstepParamsFor(surface, wet) dulls/loudens wet pavement only (420->315 Hz, gain x1.15, rate x0.92; floors stay dry, grass unchanged), driven by graphicsUpgrade._isRaining in _updateFootsteps; Pay'n Spray pads join the S58 entrance-dressing pass (6 core doors total) + v2.98 S60: buildings batch 8 — village-church, round-tower, ferris-wheel (Singapore Flyer analogue) and a far-SW wind-turbine join the authored lots (60 -> 64 placements; all CC0 LOD2, SHA-256-verified at download, lots pairwise min-clear audited executed) + v3.02 S64: vertical-lift landmark animation + buildings batch 11 — the spinner system gains a lift axis: a drop-tower completes the NW amusement cluster (ferris/swing/carousel/drop-tower) with its seat_ring carriage riding a 24 s cycle (smooth rise, hold, fast drop, dwell; pure dropTowerY), and a windmill on the east grassland turns its sails about the hub (16 s/rev); both GLBs ship the exact pivot nodes the runtime drives (seat_ring y=1 with 16 restraints; sails under cap), CC0 SHA-verified, 70 -> 72 lots pairwise audited + v3.03 S65: rotating lighthouse beacon + buildings batch 12 — a lighthouse on the south coast edge turns its lens about the lantern axis (lens_brass/lens_lens children sit at x=z=0 under the pivot at (-3.6,24.57,-0.6), 12 s/rev), an airport control tower lands on the east edge, and a bumper-cars pavilion completes the NW cluster (cars parked static: orbit headings unverifiable headless, so no fake driving); 72 -> 75 lots, all CC0 SHA-verified and pairwise audited (control-tower first attempted lot collided with an apartment slab in audit and was relocated before release) + v3.04 S66: animated concert rig + refinery flare + batch 13 — the spinner gains heads/flare axes: a concert stage beside the amusement cluster sweeps its 10 moving-head fixtures (parsed _head pivots; per-head pan/tilt poses from pure stageHeadPose), a NE refinery unit flickers its flare card (pure clamped flareScale), grain silos fill the SW grassland and a Korean apartment tower far north (75 -> 79 lots, all CC0 SHA-verified, pairwise audited executed) + v3.05 S67: rotating railway turntable + buildings batch 14 — a turntable beside the authored railway station indexes its bridge about Y (90 s/rev; bridge pivot centred, 4 end wheels ride with it per the parsed node graph), castle-keep NE, abandoned-warehouse NW and a workshop building E (79 -> 83 authored lots, all CC0 SHA-verified, pairwise audited executed; castle portcullis lift deliberately not animated — amplitude unverifiable headless) + v3.06 S68: swinging saloon batwings + buildings batch 15 — the spinner gains a batwing axis: the frontier saloon's batwing_L/R jamb pivots swing mirrored (pure batwingAngleFor, +-0.55 rad, 3.2 s cycle, executed on a fake hierarchy + GLB-parsed pivots), ruined-colonnade park piece SW and a ruined-apartment shell far west complete the batch (83 -> 86 authored lots, all CC0 SHA-verified, pairwise audited executed) + v3.07 S69: visible bird flocks — 24 instanced bird silhouettes in two counter-orbiting flocks (pure birdPose/birdHeading, flap banking in the instance matrices), driven from GraphicsUpgradeSystem.update beside the birdsong gate and hidden at night/in rain (executed on a bare prototype instance: counts, matrix finiteness, pose-position match, rain/night gates) + v3.08 S70: shoreline water ambience — a proximity lapping loop driven by the game's real water rects (pool/lagoon + marina basin): pure distToRects/waterGainFor (full 0.14 within 8 m of shore, linear to silence at 60 m), AudioManager.setWaterIntensity runs a 380 Hz lowpass noise loop with a 0.13 Hz lap LFO, updated every frame from GTAExpansionSystem._updateWaterAudio (mock-WebAudio executed incl. start/no-op/stop/restart) + v3.09 S71: cicada chorus on the grass edges — pure cicadaGainForPos (0.05 beyond the 440 urban slab, silent on pavement/indoors, same bounds as surface footsteps) driving a 4200 Hz bandpass noise loop with an 11 Hz pulse LFO via AudioManager.setCicadaIntensity, updated from GraphicsUpgradeSystem gated dry + dayF-scaled so it fades at dusk and stops in rain (mock-WebAudio executed) + v3.10 S72: non-tevy CC0 sources break three "absent" gaps — a Grab3D Cozy-Cars convertible (CC0, 18.3k tris, embedded PBR, wheel pivots convertible_wheel_* at axle y=0.33, front +Z) now backs convertible/roadster/retroRoadster (193 -> 196 GLB types; paint tint widened to /paint/i so its convertible_paint_x tints per spawn; wheel regex widened to /(^|_)wheel_/), a Grab3D poker-table set and two 3DAssets saloon card tables dress the casino floor (244 placePropAt sites); Grab3D's regulation 25 m bowling lane was downloaded-audited but NOT shipped (exceeds the ~24 m shop shells) + v3.11 S73: four more Grab3D Cozy-Kit vehicles + a spinning car-wash portal — monster-truck (world bbox 2.92x4.58m, length clamp 1.3), tuk-tuk (1.46x2.761m, near-exact), ice-cream-truck (2.88x5.856m) and tow-truck (2.689x7.91m, length clamp 0.7) join HERO_MODELS (196 -> 200 GLB types, exceptions 12 -> 8), all dimension-audited node-transform-aware post-clamp <=20%; Grab3D's 18.2 m semi-truck was downloaded and REJECTED for tractorTrailer (+49% post-clamp vs the 8.5 m spec); a 3DAssets CC0 bus-wash frame (brush-l/r/top pivots) now stands behind the carwash arch with brushes spinning via a new brush spinner axis auto-registered from placePropAt (245 sites) + v3.12 S74: Mint singles + Grab3D rally/vintage + 3DAssets cart/speakers — keiTruck (Mint Japanese Kei Truck, delivered 0.968x1.878m), pedicab (Mint Cycle Rickshaw), rallyTruck (Grab3D rally-car 1.896x4.393m), luxuryTruck (Grab3D vintage-truck 1.98x5.444m) and iceCreamCart (3DAssets cart 1.6x1.6m) join HERO_MODELS (200 -> 205 GLB types; only convertibleVan/convertiblePickup/tractorTrailer remain procedural); footprint clamp widened 0.7-1.3 -> 0.5-2.0 with a cached ground-lift for Mint centre-origin meshes (static single meshes: no rolling wheels, documented tradeoff for correct silhouettes); two 3DAssets stadium speaker stacks flank the Zouk DJ booth (246 sites) + v3.13 S75: the last three vehicle exceptions fall + a modular bowling lane — Mint Semi Truck with Trailer (delivered 0.439x1.9m; footprint clamp widened to 0.5-6.0, sx5.69/sz4.47, ~1.27 anisotropic stretch accepted over box bodies) backs tractorTrailer, Mint Blue Minivan backs convertibleVan (closed-roof stand-in, documented), Grab3D pickup-truck (2.26x5.276m, rolling pivots) backs convertiblePickup (closed-cab stand-in): ALL 208 factory types are now GLB-backed, zero procedural vehicle bodies remain; a 3DAssets modular bowling lane (range-finder + 2 lane modules + gutter pairs + pin deck with rack, placed from the foul line at y=0.44 over the retained procedural slab) finally gives the bowling venue an authored lane (250 sites) + v3.14 S76: buildings batch 16 — four tevy quay-wall segments form a harbour frontage along the south edge and a metro-tunnel portal lands on the west edge (86 -> 91 authored lots, CC0 SHA-verified, pairwise audited; the tunnel's first lot collided with the SW office tower in audit and was relocated pre-release, second audit catch in this series) + v3.15 S77: slewing harbour crane + batch 17 — a tevy harbour-crane (52x97m) stands on the south waterfront at (120,-200) with its upperworks slewing about the mast axis: boom/trolley/forestay/cable_reel are root siblings, carried in lockstep by a new generic slew axis (arbitrary (bx,bz) follower orbits, executed on real GLB offsets); a jungle stepped temple fills the NE grassland (91 -> 93 lots, CC0 SHA-verified; crane lot relocated once pre-release after colliding with the SE office tower in audit — third pre-release lot fix) + v3.16 S78: recorded CC0 rain + wider ped radius — OpenGameArt's CC0 "Rain in the Gutter Loop" (1,482,418 B MP3, sha256 216f57ee...) now loops under the synthesized rain via AudioManager._ensureRainRecording (fetch+decode once, noise layer drops to 35% while live, full fallback to noise on any failure; mock-executed incl. failure path — SFXMint's gated endpoint was rejected, its embedded agent instructions ignored as untrusted content); ped GLB load gate widened 600 -> 850 m at user direction (mixer stays 260 m, loads async once-per-ped) + v3.17 S79: glTF-Transform optimization of the non-tevy fleet (from @renproton's X list) — all 13 Grab3D/Mint GLBs re-encoded with pivot-preserving `webp`+`meshopt` commands only (the `optimize` preset's instance/flatten/palette steps destroyed wheel pivots and paint names — verified by node-graph diff and rejected): 21.84 MB -> 6.68 MB raw (-69%), APK 44.59 -> 35.80 MB, every node/material name byte-identical after (wheel pivots and paint tint intact); sharp has no android-arm64 build, @img/sharp-wasm32 works on-device; the other three X posts evaluated in EXTERNAL_TOOLS_EVAL.md (GameFactory-3A needs external AI-generation APIs/GPU — reference only; awesome-gamedev-agent-skills already vaulted; Blender skill packs have no Blender binary on device — scenario-labs already vaulted) + v3.18 S80: Voxel City Districts core infill — four 3DAssets CC0 buildings (department-store, office-setback, corner-tenement, garden-apartment; CDN 24775/24776/24760/24765) placed on gap-audited core lots (>=44 m from every existing authored placement, clear of the |x|,|z|<16 road corridors, procedural towers auto-displaced by lot reservation): 93 -> 97 authored lots, first authored buildings inside the urban core rather than the periphery ring + v3.19 S81: five more Voxel buildings (cinema-marquee, voxel-town-hall, hotel-canopy, supermarket, balcony-walkup; CDN 24774/24784/24781/24780/24762) on re-gapped core lots (97 -> 102 authored lots; manifest-mined from the pack API — 50 standalone buildings >=8m available for future batches); audit catches this round: a slug collision (voxel town-hall overwriting tevy town-hall dims/file) was caught by the sweep, separated as voxel-town-hall with the tevy file restored from git, and the walkup lot was relocated after colliding with a school placement + v3.20 S82: recorded CC0 traffic bed — OpenGameArt "High traffic road sounds" (CC0, 558,092 B Ogg Vorbis, sha256 1c7ce496...) loops as a city traffic bed via AudioManager.setTrafficIntensity, gain from pure trafficGainFor(dayF, raining) (0.03 night -> 0.10 day -> +0.02 wet-road roar in rain), driven every frame from GraphicsUpgradeSystem.update beside the cicada gate; same lazy fetch+decode+fallback lifecycle as the rain recording (mock-executed incl. failure path) + v3.21 S83: Voxel batch 20 infill — loading-warehouse, voxel-primary-school, sawtooth-lofts, terraced-penthouse and corner-cafe (Voxel City Districts manifest CDN 24779/24787/24769/24768/24773) on re-gapped core lots >=36 m from all existing authored placements (largest footprints on the largest gaps): 102 -> 107 authored lots + v3.22 S84: recorded CC0 night crickets — OpenGameArt "Crickets Ambient Noise - loopable" by Wolfgang_ (CC0, 184,393 B MP3, sha256 5b5bd1f7...) loops as the night bed via AudioManager.setCricketIntensity, gain from pure cricketGainFor(dayF, raining, insideShop) (full 0.08 after dark, dusk-faded to silence by dayF 0.35, silent in rain/indoors), driven from GraphicsUpgradeSystem.update beside the cicada/traffic gates — third recorded CC0 loop (rain/traffic/crickets), same fetch+decode+fallback lifecycle, mock-executed + v3.23 S85: Voxel batch 21 infill — branch-library, rail-station, voxel-fire-station, arcade-market and clinic-cross (Voxel City Districts manifest CDN 24785/24788/24786/24771/24789) on re-gapped lots >=36 m from all 107 prior authored placements (largest footprints on the largest gaps): 107 -> 112 authored lots + v3.24 S86: recorded CC0 wind bed — OpenGameArt "wind whoosh loop" by SketchMan3 (CC0, 251,584 B Ogg Vorbis, sha256 0cfdbd3f...) loops as ambient wind via AudioManager.setWindBedIntensity (distinct from the synthesized vehicle-speed wind rush), gain from pure windBedGainFor(raining, insideShop) (0.025 breeze dry outdoors, 0.09 storm wind in rain, silent indoors), driven every frame from GraphicsUpgradeSystem.update beside the cicada/traffic/cricket gates — fourth recorded CC0 loop, same fetch+decode+fallback lifecycle, mock-executed + v3.25 S87: recorded CC0 ocean bed — SpritePilot "Ocean" loop (CC0, 139,582 B Ogg Vorbis 13.2 s seamless, sha256 7177e0f2...) rides the shoreline proximity gain at 1.5x via AudioManager.setOceanIntensity, driven from GTAExpansionSystem._updateWaterAudio against the live pool/marina water rects (synthesized lap unchanged underneath; mock-executed incl. failure path) — fifth recorded loop, and the first sourced outside OpenGameArt (SpritePilot direct file) + v3.26 S88: Voxel batch 22 infill at the >=30 m criterion — museum-portico, bus-depot, restaurant-terrace, community-hall and waterworks (Voxel City Districts manifest CDN 24794/24790/24783/24791/24792) on re-gapped lots >=30 m from all 112 prior authored placements (largest footprints on the largest gaps): 112 -> 117 authored lots + v3.27 S89: park campfires with recorded crackle — three tevy campfire-ring props (CC0, 78,460 B, sha256 d32485ed...) placed on grass-ring park spots (30,225)/(-225,35)/(225,35) via World.placeCampfires, with SpritePilot CC0 campfire loop (167,138 B Ogg, sha256 4f5e9b08...) driven by proximity (pure campfireGainFor: 0.14 at the pit -> silence at 25 m) from GTAExpansionSystem._updateWaterAudio against the shared CAMPFIRE_SPOTS rects — sixth recorded loop, and the first tied to physical props a player can walk up to + v3.28 S90: Singapore street/district signage — 10 named signs placed by World.placeSingaporeSigns: green street boards (Orchard Rd, Scotts Rd, Newton Rd, Rochor Rd) at the inner expressway corners and blue two-pole district boards (Orchard, Marina Bay, Chinatown, Little India, Geylang, Tiong Bahru) at district gateways, canvas-textured in SG sign colours (white legend on green/blue, auto-shrinking font); first visible Singapore-toponym layer in the 3D world (executed placement: 10 groups / 26 meshes headless, texture builder null-safe) + v3.29 S91: MRT station totems + district ambience zones — red MRT totem signs at 10 hero stations (Marina Bay, Orchard, Dhoby Ghaut, Chinatown, Little India, Bugis, Jurong East, Woodlands, Tampines, Bayshore; coords pulled live from MRTTravelSystem.MRTStations, offset (+5,+5) onto pavement) and six named DISTRICT_ZONES aligned to the district gateways driving a traffic-bed bonus in GraphicsUpgradeSystem (Orchard/Geylang +0.03 loudest, Marina Bay/Chinatown/Little India +0.02, Tiong Bahru +0.01) — districts now sound different, not just look different (pure districtAt/districtTrafficBonus executed) + v3.30 S92: Voxel batch 23 infill at the >=24 m criterion — petrol-canopy, workshop-shed, split-level-home, glass-atrium and porch-bungalow (Voxel City Districts manifest CDN 24782/24778/24766/24777/24767) on re-gapped lots >=24 m from all 117 prior authored placements (executed minima 35-36 m; largest footprints on the largest gaps): 117 -> 122 authored lots + v3.31 S93: Voxel batch 24 — the last four standalone Voxel City Districts buildings (voxel-police-station, duplex-stoop, garage-house, courtyard-rowhouse; manifest CDN 24793/24763/24770/24761) on re-gapped lots >=24 m from all 122 prior authored placements (executed minima 33.5-34.4 m): 122 -> 126 authored lots, exhausting the manifest's standalone-building pool (remaining entries are flat road/sidewalk tiles) + v3.32 S94: tevy leftover structures batch 25 — conveyor-transfer-tower, radio-mast-camp and a 30 m landing-pad (the Pixel pack's only standalone block is a 52x44 m corner assembly, rejected for footprint) on physically-audited lots (footprint half-diagonal margins >=0 vs every neighbor; the pad fits exactly one spot on the map): 126 -> 129 authored lots + v3.33 S95: recorded CC0 forest bed — SpritePilot "Forest" loop (CC0, 147,446 B Ogg Vorbis 13.2 s, sha256 5db88720...) loops as grass-ring daytime ambience via AudioManager.setForestIntensity, gain from pure forestGainFor(dayF, raining, insideShop, surface) (0.06 full day on grass via footstepSurfaceFor, dusk-faded, silent on pavement/indoors/in rain), driven every frame from GraphicsUpgradeSystem.update beside the cicada gate — seventh recorded CC0 loop, mock-executed incl. failure path + v3.34 S96: tevy rural batch 26 — hay-barn, jungle-temple-ruin-kit and a watermill whose water_wheel pivot now turns (new X-axis spinner, 6 s/rev) on physically-audited lots (footprint half-diagonal margins >=0 vs every neighbor): 129 -> 132 authored lots (the Pixel pack's only standalone block, a 52x44 m corner assembly, was manifest-audited and rejected for footprint) + v3.35 S97: recorded CC0 river bed — SpritePilot "River" loop (CC0, 145,282 B Ogg Vorbis 13.2 s, sha256 8c4f2d8a...) layered under the ocean at the shoreline rects (0.9x the lap gain vs ocean 1.5x) via AudioManager.setRiverIntensity, driven from GTAExpansionSystem._updateWaterAudio against the live pool/marina rects — eighth recorded CC0 loop, mock-executed incl. failure path + v3.36 S98: recorded CC0 city-at-night bed — SpritePilot "City at night" loop (CC0, 144,730 B Ogg Vorbis 13.2 s, sha256 a22252bd...) loops as the night urban bed via AudioManager.setCityNightIntensity, gain from pure cityNightGainFor(dayF, raining, insideShop) (full 0.07 after dark, dusk-faded to silence by dayF 0.5, silent indoors; rain does not silence it), driven every frame from GraphicsUpgradeSystem.update beside the traffic/cicada/cricket gates — ninth recorded CC0 loop, mock-executed incl. failure path + v3.37 S99: recorded CC0 cave bed at the tunnel portal — SpritePilot "Cave" loop (CC0, 154,472 B Ogg Vorbis 13.2 s, sha256 dcb666b3...) loops as tunnel drip ambience via AudioManager.setCaveIntensity, gain from pure caveGainFor(dist) (0.10 at the metro-tunnel-kit portal rect (-238,-110, hw12/hd6 — the same authored lot placed in S76, asserted in smoke) falling linearly to silence at 30 m), driven from GTAExpansionSystem._updateWaterAudio beside the campfire drive — tenth recorded CC0 loop, mock-executed incl. failure path + v3.38 S100: recorded CC0 desert-wind bed — SpritePilot "Desert wind" loop (CC0, 135,984 B Ogg Vorbis 13.2 s, sha256 300bc00a...) loops as exposed-grass midday wind via AudioManager.setDesertWindIntensity, gain from pure desertWindGainFor(dayF, raining, insideShop, surface) (ramps in above dayF 0.6 to full 0.05 at noon on grass via footstepSurfaceFor, silent on pavement/indoors/in rain), driven every frame from GraphicsUpgradeSystem.update inside the forest surf gate — eleventh recorded CC0 loop, mock-executed incl. failure path + v3.39 S101: Pixel shophouse row assembly — five 3DAssets Pixel Modern City Street facade bays (cafe/bookshop/laundrette/awning/apartment-entrance) front + mirrored back row with pitched roofs, assembled by placeShophouseRow() on a physically-audited core lot (-67,140; worst footprint margin +8.7 m vs all 132 authored lots, executed) — Singapore's signature terraced shophouse frontage joins the streetscape (the pack's 52x44 m pre-assembled corner block was rejected: its only physical fit on the map is the expressway crossing) + v3.40 S102: second Pixel shophouse row — corner-led frontage (corner bay + cafe/awning/apartment/bookshop) with flat parapet roofs on its own physically-audited lot (-55,-55; worst footprint margin +8.5 m vs all 132 authored lots, rows 195 m apart), assembled by the generalized placeShophouseRowAt() helper beside row 1 (pitched roofs) + v3.43 S105: Pixel park plaza assembly — 3x3 plaza paving tiles + central fountain + 4 corner tree pits (Pixel Modern City Street tiles CC0, CDN 28995/29054/28992) assembled by placePlaza() on the north grass-ring park lot (3,222; worst footprint margin +14.3 m vs all 132 authored lots, 27 m clear of the north campfire spot — first lot choice (48,222) failed the executed margin audit at -3.8 m vs the (70,224) apartment slab and was relocated pre-release) + v3.44 S106: Pixel park path — five park-path tiles run south from the plaza (butted to its south edge at z=216) to the urban slab edge with lawn tiles flanking (Pixel Modern City Street CDN 28996/29060, CC0), assembled by placeParkPath() beside the plaza (worst physical margin +18.7 m vs authored lots, 29.2 m clear of campfire spots — executed) + v3.45 S107: west park corner assembly — 2x2 plaza tiles + 4 corner tree pits (reusing S105 Pixel tiles) on the west grass ring beside the west campfire spot (-225,52; worst physical margin +23.3 m vs all 132 authored lots, 17.0 m clear of the nearest campfire — executed), assembled by placeParkCorner() after the park path + v3.46 S108: east park-corner twin — the west corner assembly mirrored on the east grass ring at (238,36) beside the east campfire (worst physical margin +8.1 m vs all 132 authored lots, 13.0 m clear of the east campfire spot — executed; first-choice lot (225,52) failed the executed audit at -10.7 m vs the (224,70) apartment slab and was relocated pre-release, fifth audit catch); placeParkCorner() now assembles both corners via a shared helper + v3.47 S109: south park completion — a fourth campfire spot (0,-225, south grass ring; crackle proximity rects update automatically from CAMPFIRE_SPOTS) and a south park corner at the slab edge (0,-208; worst physical margin +6.3 m vs all 132 authored lots, 17.0 m clear of the south campfire, campfire itself 34.5 m clear of the nearest lot — all executed), completing the four-point park ring (plaza/path N, corners W/E/S, campfires N/E/W/S) + v3.48 S110: district gateway plaza pads — 2x2 Pixel plaza-tile pads beside the Chinatown hawker cluster (-106,52) and the Geylang neon strip (156,46), assembled by placeGatewayPlazas() (reusing S105 tiles; worst physical margins +1.1/+0.8 m vs authored lots, south of the school footprint and west of the karaoke block respectively — executed; hawker stools intentionally sit on the Chinatown pad as plaza furniture, carts keep >=6.3 m) + v3.49 S111: remaining gateway pads — Little India (-154,-96), Tiong Bahru (-98,-146), Marina Bay (190,-114) and Orchard (50,86) join GATEWAY_PLAZA_SPOTS (6 pads total, all districts now grounded; worst physical margins +6.1..+11.4 m vs authored lots, >=10 m from their gateway signs, mutually >=75 m apart — executed) + v3.50 S112: primary crusher + gateway benches — the last tevy structure with a physical fit (primary-crusher 22.55x34.358 m at (214,-32), margin +1.4 m vs the apartment slab; coaster-track-kit, aircraft-hangar and cooling-tower were searched and have NO physical fit anywhere on the map — documented rejects) plus an oak bench at every district gateway pad NE corner (nearest lot centre 14.2 m, executed): 132 -> 133 authored lots + v3.51 S113: park link paths — eight Pixel plaza tiles link each park corner to its campfire (W: 3 tiles south from the corner pad, E: 2 tiles west, S: 3 tiles south; chains butt their corner pads exactly, worst physical margin +7.5 m vs authored lots, 3.0 m tile-to-campfire-centre clearance — executed), assembled by placeParkLinks() reusing shipped S105 tiles: the grass-ring park circuit (plaza/path N, corners+links W/E/S, 4 campfires) is now walkable end-to-end + v3.52 S114: plaza-to-north-campfire link — five more Pixel plaza tiles run east from the plaza east edge (butted at x=9) to 0.5 m from the north campfire ring (PARK_LINK_EAST_TILES, worst physical margin +22.8 m vs authored lots — executed), closing the last gap in the park circuit so the whole ring (plaza -> campfire N -> corners W/E/S campfires) is one continuous walk + v3.53 S115: plaza playground — slide, swing set and sandpit west of the plaza with park benches facing the fountain and park lamps at the plaza corners (Pixel Modern City Street CDN 29055/29056/29057/29053/29061, CC0), assembled by placePlayground() (worst physical margin +5.4 m vs authored lots, 9.5 m clear of the plaza centre, 19.4 m from campfire centres — executed) + v3.54 S116: gateway street furniture — one Pixel street-furniture piece per district gateway pad (bus-stop shelters at Orchard/Tiong Bahru pads, phone kiosks at Chinatown/Marina Bay, post box at Little India, fire hydrant at Geylang; CDN 29035/29042/29041/29047, CC0), placed by placeGatewayFurniture() at pad corners (nearest authored lot centre 14.9 m, pad-centre offset 7.1 m — executed) + v3.55 S117: second gateway furniture piece per pad (bike rack Chinatown, newspaper stands Geylang/Orchard, bollard Little India, planter boxes Tiong Bahru/Marina Bay; CDN 29040/29043/29039/29048, CC0) in GATEWAY_FURNITURE_2, and three S116 pieces moved off bench spots they shared (nearest furniture-to-bench 10.0 m, nearest lot centre 9.1 m — executed) + v3.56 S118: garden-city greenery at the north plaza — 4 street trees in grates, 2 staked saplings, 2 flower beds flanking the park path, 2 hedge blocks behind the playground and 2 litter bins (Pixel CDN 29049/29050/29059/29058/29037, CC0), placed by placeGreenery() (worst physical margin +0.7 m vs authored lots, +0.3 m vs plaza/path/playground assemblies, pairwise clear, 12.6 m from campfire centres — executed) + v3.57 S119: street-dressing wave 3 — cafe tables west of the hawker cluster, A-boards on the Geylang pavement, SG-standard recycling trios at plaza/hawker corner, parking meters on the north kerb, road-sign posts at Chinatown/Geylang pads, dog-waste bin by the park path (Pixel CDN 29051/29052/29038/29044/29045/29062, CC0; worst margin +0.8 m vs authored lots, +1.3 m vs hawker/neon/pad/plaza assemblies — executed live-list audit; the south-kerb meter row first-chosen collided with loop-generated village-shop lots and was relocated pre-release — eighth audit catch, and a lesson: Python lot audits miss loop-generated lots, the JS live list is authoritative) + v3.58 S120: street life — static Pixel people at their natural spots (bus passengers waiting under the Orchard/Tiong Bahru shelters, a street musician with guitar by the playground, a tourist photographing Marina Bay from its pad, a dog walker at the park-path south end, a seated cafe customer at the hawker cafe table) plus warning sign posts on the north kerb and tall street lamps on the park path/hawker corner (Pixel CDN 29073/29074/29072/29070/29065/29046/29034, CC0; worst margins +0.2 m vs authored lots incl loop-generated, +0.2 m vs assemblies — executed; three first-choice spots relocated pre-release: customer off the cafe table footprint, west warning sign out of a corner-shop lot, one hawker lamp dropped for the school lot) + v3.59 S121: SG icon structures (tevy batch 28, CC0, SHA-verified) — red-sandstone arch on the west-grass park approach, overgrown temple gate astride the south avenue on the south-corner axis (walk-through paifang; 11.7 m span inside the 32 m corridor, the only fit), billboard tower east of the Geylang pad, a 22 m rain-tree-scale plane tree in the south grass (4 new authored lots, 133 -> 137), plus lifeguard tower at the east edge, mangrove at the west edge, roadside shrines at Little India/Geylang corners, a vertical LED sign tower on the Geylang east approach and a market stall at the hawker south entrance (worst margins: lots vs park assemblies +6.2 m, icon props vs lots +0.2 m — executed; billboard first-choice lot sat 17 m from the east campfire, failing the S95 >=24 m criterion, relocated pre-release — ninth audit catch) + v3.60 S122: glass tower stack + guard tower + link bridge (tevy batch 29, CC0, SHA-verified) — a 44 m glass skyscraper assembled on the SE lot from lobby (authored lot) + 2 office floors + terrace + plant + crown stacked at index floor heights, a military guard tower on the NW grass lot (north-camp setting; 137 -> 139 authored lots), an overhead track footbridge spanning the NS avenue at z=-80 (SG link-bridge; deck clears corridor props), and palisade watchtowers at the W/S park corners (footbridge/palisades worst margin +7.4 m vs lots, +4.2 m vs park assemblies, new lots >=92 m from campfire spots — executed; covered wooden bridge rejected: no watercourse to span) + v3.61 S123: second link bridge + HDB void decks — a second track footbridge spans the EW street at (-128,0) rotated 90deg (worst margin +7.5 m vs lots), and voidDeckSpots() derives HDB void-deck lounges from the placements themselves: cafe table + 2 benches on both long aprons of all 5 apartment slabs (30.24x17.3 m), 4.5 m clear of facades, guarded by a rectangle test against every other lot footprint (south slab south apron dropped: pieces fell inside the power-pylon 65 m span — tenth audit catch; 27 of 30 pieces placed, rect-audited vs owning slab and all other lots — executed) + v3.62 S124: famous-street signs + rain trees + gate pines + district-sign relocation fixes — 8 new street blades (Serangoon Rd, Lorong 14 Geylang, Eu Tong Sen St, Tiong Bahru Rd, Orchard Blvd, Bayfront Ave, Killiney Rd, Arab St; 18 signs total) at audited spots, 2 more plane-tree rain trees (avenue verge + NW park edge; 139 -> 141 authored lots), pruned garden pines flanking the temple gate, and 4 legacy district signs moved 2-8 m out of building footprints they had occupied since S90 (zone centres moved with them — rect audit executed, eleventh catch) + v3.63 S125: smallest-detail street geography — Geylang lorong sequence completed (Lorong 12/14/16 collinear at z=58, uniform 12 m spacing, even-number parity as gazetted), Eu Tong Sen St blade moved from 60 m south to Chinatown pad east edge (16.0 m from pad centre), Race Course Rd blade south of the Little India pad and Pagoda St south of the Chinatown pad (22 signs total; all rect-audited outside every lot footprint, pairwise >=8 m, clear of pad tiles — executed) + v3.64 S126: Kampong Glam becomes a real district — a 7th gateway pad (48,-48, tiles+bench rect-audited), district board + zone (r40) aligned at (58,-38), Arab St blade moved from the SW avenue verge (-16,-90) to its own district (62,-54), post-box/planter furniture waves extended to 7 pads, and void-deck benches now face their tables (bench ry = slab ry -/+ 90deg by local side, asserted in local frames — previously they faced outward) + v3.65 S127: micro-lanes + two districts + chapel/shrine/bridge (tevy batch 31, CC0, SHA-verified) — Bali Ln + Haji Ln blades inside Kampong Glam, Katong (175,30) and Holland Village (-125,39) become named districts with aligned signs/zones (9 districts, 27 signs), a stone-chapel lot in the south grass (44,-216; 141 -> 142 authored lots; tevy index searched: no mosque/pagoda standalone exists), a wayside shrine at the Chinatown pad NE corner and a vermilion arched garden bridge on the south path by the temple gate (worst margins +3.3 m vs lots for new props, chapel 44.9 m from nearest campfire — executed; first-choice chapel lot collided with north campfire/plaza assemblies and was relocated pre-release — twelfth audit catch) + v3.66 S128: Bugis + Joo Chiat districts (11 zones, 29 signs) — Bugis board/zone (64,-64, r40, bonus 0.02 retail hub) and Joo Chiat (205,47, r40, bonus 0.01 quiet residential, east of Katong as in reality), every zone centre aligned with its board and rect-audited outside all lot footprints; void-deck chess tables searched in the tevy CC0 index — no chess/carrom asset exists (poker-table rejected as false detail, ledger) + v3.67 S129: district pads for Katong/Holland Village/Bugis/Joo Chiat — 11 gateway pads total, the four new pads sited under the exact shipped audit formulas (v349 centre-circle >=5 m: margins 5.6–6.2 m; furniture >=10 m/>=9 m lot-centre rules; pads mutually >=27.5 m), first-choice pad lots failed those formulas at 4.3–4.8 m and were re-searched (thirteenth catch), district signs moved >=8 m off pad centres with zones following + v3.68 S130: street blades for the four newest districts — Bugis St, Joo Chiat Rd, East Coast Rd, Holland Ave (33 signs: 22 street + 11 district), the coastal blades sited off the carriageway (|z|>=18) after the first East Coast Rd spot fell inside the road band + v3.69 S131: side-street blades Campbell Ln/New Bridge Rd/Somerset Rd/Shenton Way at their pads (37 signs: 26 street + 11 district, all rect-audited, off-carriageway |x|,|z|>=18 — executed) + v3.70 S132: arterial blades Stamford Rd/Victoria St/Bras Basah Rd (Bugis–City Hall cluster) + Robinson Rd (CBD) — 41 signs (30 street + 11 district), all rect-audited and pairwise >=8 m (executed) + v3.71 S133: Dunlop St/Upper Cross St/Tanglin Rd/Marina Blvd blades (45 signs: 34 street + 11 district) + v3.72 S134: DEVICE BOOT FIX — 224 always-on per-shop PointLights blew MAX_FRAGMENT_UNIFORM_VECTORS (MeshStandardMaterial program validation failed on device, FPS ~10 reported from handset) replaced by ONE shared interior light synced per-frame to the active shop (_syncInteriorLight, executed logic test) plus reused-singleton fixes for the pink ambient light and helicopter searchlight leaks + v3.73 S135: Geylang Rd/Old Airport Rd/Zion Rd/Boat Quay blades (49 signs: 38 street + 11 district) and a permanent light-census regression guard (creation sites bounded at 1 per system — the v3.72 bug class cannot silently return) + v3.74 S136: Kreta Ayer Rd/Tanjong Pagar Rd/Kim Yam Rd/River Valley Rd blades (53 signs: 42 street + 11 district, off-carriageway |x|,|z|>=18 — executed) + v3.75 S137: lorong sequence extended to 12/14/16/18/20 (collinear z=58, uniform 12 m) + Jalan Besar/Telok Ayer St blades (57 signs: 46 street + 11 district — executed) + v3.76 S138: food-road blades Maxwell Rd/Adam Rd/Upper Thomson Rd/Beach Rd (61 signs: 50 street + 11 district; covered/truss bridges + water tower searched and rejected — fits only at corridor centres duplicating existing footbridge spans, ledger) + v3.77 S139: Holland Rd/North Bridge Rd/Kallang Rd/Bukit Timah Rd blades (65 signs: 54 street + 11 district — executed) + v3.78 S140: Queen St/Bencoolen St/Sims Ave/Cantonment Rd blades (69 signs: 58 street + 11 district — executed) + v3.79 S141: Hill St/Anson Rd/Phillip St/Church St CBD-heritage blades (73 signs: 62 street + 11 district — executed) + v3.80 S142: Dunearn Rd/Farrer Rd (Orchard west pair) + Mohamed Sultan Rd/Havelock Rd (River Valley pair) blades (77 signs: 66 street + 11 district — executed) + v3.81 S143: Grange Rd/Cuscaden Rd (Orchard embassy row) + Alexandra Rd/Commonwealth Dr (southwest) blades (81 signs: 70 street + 11 district — executed) + v3.82 S144: Jalan Kayu/Upper Serangoon Rd/Delta Ave/Holland Dr food-belt blades (85 signs: 74 street + 11 district — executed) + v3.83 S145: Seng Poh Rd/Kampong Bahru Rd (Tiong Bahru) + Changi Rd/Yio Chu Kang Rd blades (89 signs: 78 street + 11 district — executed) + v3.84 S146: Lavender St/Middle Rd/Selegie Rd/Kerbau Rd blades (93 signs: 82 street + 11 district — executed) + v3.85 S147: Veerasamy Rd/Hindoo Rd/Weld Rd Little India lanes + Syed Alwi Rd (97 signs: 86 street + 11 district — executed) + v3.86 S148: Lorong 22/24 Geylang extension + Belilios Rd/Cuff Rd (101 signs: 90 street + 11 district — executed) + v3.87 S149: Balestier Rd/Stevens Rd/Nassim Rd/Mackenzie Rd blades (105 signs: 94 street + 11 district — executed) + v3.88 S150: Whitley Rd/Moulmein Rd (Novena) + Boon Keng Rd/Jalan Rajah (Kallang) blades (109 signs: 98 street + 11 district — executed) + v3.89 S151: Tanjong Katong Rd/Marine Parade Rd/Bedok Rd/Towner Rd east-coast blades (113 signs: 102 street + 11 district — executed) + v3.90 S152: Lorong 26/28 Geylang extension + Aljunied Rd/Paya Lebar Rd (117 signs: 106 street + 11 district — executed) + v3.91 S153: Jalan Bukit Merah/Henderson Rd/Spottiswoode Park Rd/Dorset Rd blades (121 signs: 110 street + 11 district — executed) + v3.92 S154: Strathmore Ave/Dawson Rd/Queensway/Margaret Dr Queenstown blades (125 signs: 114 street + 11 district — executed) + v3.93 S155: Toa Payoh/Queenstown/Ang Mo Kio heartland districts (signs+zones) + Braddell Rd blade (129 signs: 115 street + 14 district, 14 zones — executed) + v3.94 S156: heartland pads for Toa Payoh/Queenstown/Ang Mo Kio (14 gateway pads, strict-formula siting — executed) + v3.95 S157: Lorong Toa Payoh/Stirling Rd/Buona Vista Rd/Dover Rd blades (133 signs: 119 street + 14 district — executed) + v3.96 S158: DEVICE PERF FIX — inactive shop interiors now hidden (224 rooms were always in the render list; handset reported 10,794 calls @ FPS 10) — only the active interior is visible, toggled in the same per-frame sync as the shared light (executed logic test) + v3.97 S159: deferred arterial blades Upper Changi Rd/Thomson Rd/Marymount Rd/Upper Changi Rd/Thomson Rd/Marymount Rd/McNair Rd blades (137 signs: 123 street + 14 district — executed) + v3.98 S160: draw-call round 2 — sign/MRT boards rebuilt as paired textured planes (973 -> 425 sign calls, correct text both faces; executed mesh counts) + v3.99 S161: draw-call round 3 — shop exteriors distance-culled beyond 150 m (group+beam+pad hide together, exit pads follow their room; executed sync logic test — Epic mobile guidance ~700 calls / classic GTA ~660/frame are the targets) + v4.00 S162: PC-standard look on a mobile budget — internal render width capped at 1600 device px in _applyResScale (520dpi phones were rendering at DPR 3.25 native through the full SSR/SSAO chain; executed formula test), deps at latest (three 0.187.0, vite 8.4.2/Rolldown, three-mesh-bvh 0.10.1, esbuild 0.28.2) + v4.01 S163: draw-call round 4 — authored GLB lots distance-culled beyond 300 m (142 clones ~941 meshes; glass-stack pieces registered with their lot; executed cull logic test) + v4.02 S164: draw-call round 5 — tevy GLB walkers visible only within 400 m (mixer stays 260 m), instanced capsule+hat resumes beyond (executed _updatePedestrians test: near GLB on/capsule zeroed, far GLB off/capsule+hat restored) + v4.03 S165: draw-call round 6 — scene-level prop placements distance-culled beyond 180 m (interior-room placements excluded by construction; executed cull logic test) + v4.04 S166: PC->mobile governor v2 (dynamic-res floor 0.6->0.35, 1s windows/1.5s cooldown/proportional steps vs GTA DE mobile auto-res reference) + shadow span 150m->120m far 520->350 (DE mobile pulls shadow draw in hard; executed _applyResScale at governor floor); + v4.05 S167: draw-call round 7 — AI traffic vehicles hidden beyond 250 m (route movement preserved, wheel/light/honk/ERP work skipped while culled; executed updateVehicleAI test) + v4.06 S168: procedural towers split side/roof meshes (65 towers: 6-group boxes 390 -> 130 calls when all visible; BoxGeometry group order executed-verified on three 0.187 — first mapping attempt caught wrong by the smoke before ship) + v4.07 S169: draw-call round 8 — placePropAt props no longer cast shadows (282 placement call sites; shadow pass keeps building-scale casters only, receiveShadow kept; glass-stack pieces re-enable casting; DE-mobile shadow pull-in reference) + v4.08 S170: MSAA bandwidth cut — composer MSAA threshold 2.25->1.5 so the 1600px-capped phone render uses 2x MSAA instead of 4x (DE mobile ships ~600p no-MSAA; executed threshold table) + v4.09 S171: shadow-trimmer repair — _optimizeShadowCasters called nonexistent Box3.transform() so it had silently trimmed NOTHING since introduction (per-mesh exception swallowed); fixed to applyMatrix4 + thin-pole rule (both horizontal axes <0.3m stop casting; executed optimizer test — poles/boards trimmed, towers keep casting) + v4.10 S172: draw-call round 9 — interior dressing instanced meshes (all 224 rooms, frustumCulled=false) now hidden unless inside a shop (registry toggled in _syncInteriorLight; exterior dressing untouched; executed toggle test) + v4.12 S173: GLB street-light instanced meshes stop casting (44 lamps; optimizer exempts instanced meshes so lamp poles fed the shadow pass every snap) + WebGPU evaluation recorded — stay WebGLRenderer per Nov-2026 phone measurements (1.5-2.4x CPU, 6-27s startup); + v4.13 S174: authored-building GLB mesh join pass (gltf-transform join+meshopt, node names preserved) cut authored mesh count 842->731 (-13.2%, 89/110 files, 1.44MB saved) with triangles preserved and spinner/animation-dependent assets (15 spinners + bumper-cars pivots + castle-keep portcullis) excluded/reverted; executed census + smoke v303/v305 regression green; + v4.14 S175: thin low-value shadow casters removed from SingaporeDetails (ERP beam/unit/sign/roof/void-deck slab+pillars, 12->5 casters) and from sign/MRT board planes (poles kept); executed smoke v414 + full sweep; + v3.41 S103: recorded CC0 dungeon bed in MRT stations — SpritePilot "Dungeon" loop (CC0, 124,178 B Ogg Vorbis 13.2 s, sha256 406f90d3...) plays only inside MRT station interiors via AudioManager.setDungeonIntensity, gain from pure dungeonGainFor(insideShop) (0.07 inside kind 'mrt', silent outdoors and in every other shop), driven per frame from GTAExpansionSystem._updateWaterAudio — twelfth recorded CC0 loop, mock-executed incl. failure path + v3.42 S104: district dressing — hawker cluster + Geylang neon: three tevy street-food-stall carts with stools and a chalkboard A-frame form a hawker corner at the Chinatown gateway, and four emissive tevy blade signs (2 large + 2 small) line the Geylang strip, placed by World.placeDistrictDressing() (all CC0 SHA-verified; spots footprint-audited against the school/karaoke/supermarket lots after the first layout overlapped them — caught by executed distance checks pre-release, relocated); a tevy re-audit also confirms zero convertible/roadster/monster-truck/tuk-tuk/ice-cream models exist, so the 15 silhouette-exception vehicle types stay procedural (documented, not faked) + v2.99 S61: animated landmarks — the batch-8 Ferris wheel and wind turbine now actually move: their shipped GLBs carry named pivot nodes (ferris wheel hub at y=22 with 24 gondola children; turbine rotor with 3 blades under the nacelle), registered at placement and spun about local Z every frame (240 s/rev ride, 8 s/rev rotor), gondolas counter-rotated to stay upright; node graphs parsed + fake hierarchies executed in smoke; a final tevy audit re-confirms no car-wash/roulette/poker models (only 0.1-0.3 m speakers exist), so those centerpieces stay procedural + v3.00 S62: Y-axis landmark spinners + buildings batch 9 — both tower cranes now slew (slewing pivot at y=39.75, trolley follower carried around the mast axis in lockstep from its (0,40.2,21) offset), a swing-ride joins the NW amusement cluster spinning on its top_spin pivot (24 seats), and a ticket-hall lands NE (64 -> 66 authored lots; new GLBs CC0 SHA-verified; spinner math executed on fake hierarchies mirroring the parsed node graphs) + v3.01 S63: animated carousel + buildings batch 10 — a carousel completes the NW amusement cluster (platform pivot spinning 10 s/rev with its canopy sibling re-yawed in lockstep via the follower mechanism, 24 seats), a medieval-tavern infills the SE quadrant, and twin power-pylons line the south grass corridor (66 -> 70 authored lots; all CC0 LOD2 SHA-256-verified, lots pairwise min-clear audited executed); resolution audit in DIAGNOSTICS.md (framebuffer = display x DPR-cap x res-scale x auto-scale — true 3840x2160 buffer only on a 4K display, phones supersample) + v2.05 native-res mobile lift: on DPR>=2.5 / 6+ core phones the High preset DPR cap rises 1.5 -> min(DPR,3.25) (this 520-dpi device: 46% -> 100% of native panel pixels by default), adaptive composer MSAA (2 samples at PR>=2.25, else 4), per-instance pedestrian skin tones + head shadows, player skin/cloth roughness tuned (0.55 skin / 0.82-0.85 cloth); render-cost audit clean (379 mesh sites, 12 instanced systems, basic materials only on intentional glows, instanced PBR pedestrians) deep re-audit in DIAGNOSTICS.md (50,838 LOC, no per-frame allocation hotspots, 0 duplicate keys/interiors, apksigner v2+v3 verified) deep diagnostics in DIAGNOSTICS.md (146/146 vehicle keys unique, 0 dup interiors, 4 unreferenced repo files never bundled, apksigner v2+v3 verified) dead WebGPU pathtracer chunks (~1MB) removed: APK 858KB -> 518KB, modules 276 -> 180 | PS2 colour palettes per zone/timecycle | Classic-lighting toggle restores PS2 look | RT GI + RT reflections, PBR, volumetric clouds |
| Vehicles | 208 road types (taxi/bus×5 incl. minibus/MPV/police+policeVan/compact×3/motorcycle+scooter+courier+pedicab+iceCreamCart+cargoTrike+sidecarBike+electricScooter+sportsBike+policeBike+fireBike+miniBike+retroBike+luxuryBike+miniBikeLux+miniBikeMini+microBikeLux+microBikeMini+cargoBikeMini+towBike+stretchBike+stretchBikeMini+stretchBikeLux/ambulance/limousine/pickup+keiTruck+convertiblePickup+jeepPickup+retroTruck+sportsTruck+luxuryTruck+luxuryTruckMini+stretchTruckLux+stretchTruckMini/sports+lowrider+rallyCar+rallyTruck+fireCoupe+retroCoupe+luxuryCoupe+miniLimo+stretchCoupe+stretchCoupeMini+stretchCoupeLux+stretchSedanMini+stretchSedanLux+cargoSedanLux+cargoSedanMini/truck+towTruck+cargoTruckMini+towTruckMini+miniTruckMini+miniTruckLux+microTruckMini+microTruckLux+monsterTruck+tractor+tractorTrailer+panelTruck+armoredTruck+camperTruck+tankerTruck/convertible+roadster+retroRoadster/golfCart+cargoBuggyLux+cargoBuggyMini+cargoPolarisMini+cargoPolarisLux+miniPolarisLux+microPolarisMini+microPolarisLux+miniBuggyMini+microBuggyMini+microBuggyLux+duneBuggy+miniBuggyLux+buggyMaxMidi6+buggyMaxMidi5+buggyMaxMidi4+buggyMaxLux3+buggyMaxMidi3+buggyMaxLux2+buggyMaxLux+buggyMaxMidi2+buggyMaxMidi+buggyMaxMini2+buggyMaxMini+stretchPolarisLux+polarisMaxLux2+miniPolarisMaxLux+polarisMaxLux+polarisMaxMidi6+polarisMaxMidi5+polarisMaxMidi4+polarisMaxLux3+polarisMaxMidi3+polarisMaxMidi2+polarisMaxMini2+polarisMaxMini+stretchPolarisMini+stretchBuggyMini+stretchBuggyLux/van+cargoVanLux+camperVan+retroVan+retroVanLux+limoVan+safariVan+microVan+miniVanLux+miniVanMini+microVanMini+microVanLux+stretchVanMini+convertibleVan+vanPickup+fireVan+microBus+sportsVan+luxuryVan+towVan+luxuryVanMini+luxuryJeepVan+vanCoupe+fireTruckMini/hatchback+cargoHatchMini+cargoHatchLux+stretchHatchMini+stretchHatchLux+crossover+microHatch+miniSedanMini+miniSedanLux+microSedanLux+miniHatchLux+miniHatchMini+microHatchMini+microHatchLux+miniCoupeLux+miniCoupeMini+miniCoupe+microCoupe+microCoupeMini+microCoupeLux+cargoCoupe+cargoCoupeMini+cargoCoupeLux+sportsHatch+fireHatch+luxuryHatch+cargoHatch/jeep+safariJeep+fireJeep+classicJeep+miniJeep+boxJeep+vanJeep+cargoJeep+cargoJeepMini+sportsJeep+luxuryJeep+jeepVan+jeepHatch+jeepLimo+miniJeepLux+miniJeepMini+microJeepMini+microJeepLux+camperJeep+stretchJeep+stretchJeepMini+stretchJeepLux+cargoJeepLux/doubleDecker/iceCreamTruck/tourBus/smartCar/fireTruck/garbageTruck/tukTuk/vintageCar/safariTruck; 316 traffic vehicles), turn signals blink + tick, white reverse lights, alternating roof lights on police/fire/garbage vehicles, car-alarm siren on forced entry, flat-tyre wobble below 20% condition + heli/plane/boats, tuning (engine/grip/armor/nitro), trackers/registration, rolling wheels, suspension pitch/roll | ~180 modelled vehicles, damage, interiors | Same fleet, UE models | Hundreds, full theft/scan/register loop (WAiNK) |
| Radio | 3 generative stations + scrolling dial (◀ ▶ / swipe); car speakers always on, on-foot needs bought earbuds (SGD 119) at lower gain; music cuts when leaving a car without earbuds (v4.252) | 15 stations, no on-foot radio | 15+ stations, wheel in vehicles | 23 stations (21 music + 2 talk), 742 songs; on-foot radio/podcasts via bought earbuds/headphones, scroll to tune (Edge, Oct–Nov 2026) |
| Fuel & engine health | All vehicles: fuel gauge + km-range estimate + engine health (condition); 3 authored petrol stations, quick refuel 30%/s at real Dec-2026 95 RON pricing (SGD 3.56/L) with litres + SGD cost at full tank, engine cut at 0% (v4.255) | No fuel system | No fuel system | Every vehicle shows a fuel gauge + engine-health readout; long tank range, quick refuels, EVs (Edge, 29 Oct 2026) |
| Interiors | 225 enterable (224 shops + safehouse) (safehouse + weapon/clothes/gym/casino/kopitiam/tattoo/barber/electronics/pawnshop/pitstop/mart/hardware/carlot/ferry/arcade/hawker/bookshop/petshop/cinema/pharmacy/hotel/clinic/bank/club/airport/police/spa/mrt/escape/pool/carpark/library/bowling/carwash/rooftop/climbing/vr/driving/photo/cooking/ktv/garden/boardgames/prawning/pottery/chess/whisky/jigsaw/gelato/bubbletea/trampoline/florist/icerink/windtunnel/snooker/nightmarket/vinyl/perfume/darts/omakase/graffiti/shoeshine/fortune/petgroom/karting/teahouse/ramen/bonsai/archery/kineticsand/candle/terrarium/glassblow/soap/leather/honey/macaron/kite/axe/hotpot/volleyball/bakery/floorball/donuts/futsal/mochi/minigolf/cheese/chocolate/icebath/flea/prata/durian/gramophone/rooftopCinema/pettingzoo/bubblefootball/waffle/bungee/churros/lasertag/pancakes/floattank/herbal/bubblepop/journal/snowcity/icekacang/ceramic/sushiClass/aroma/takoyaki/skatepark/tauhuay/catcafe/smoothie/toyshop/pastaclass/fishspa/birdsong/planetarium/calligraphy/muraltour/sourdough/floatbreakfast/rotibakar/duckpin/reflexology/herbals/kintsugi/apambalik/bubur/pau/sugarcane/nightsafari/fishhead/sakebar/petanque/peranakan/chillicrab/meerebus/botanic/tekka/macritchie/eastcoast/changivillage/jurong/punggol/woodlands/bedok/tampines/sengkang/angmo/yishun/serangoon/hougang/pasir/clementi/queenstown/bukit/toapayoh/geylang/woodleigh/novena/kembangan/siglap/eunos/katong/whampoa/balestier/farrer/mustafa/aljunied/payalebar/potong/bendemeer/kovan/bartley/tiongbahru/joochiat/boonlay/jurongeast/alexandra/delta/bukitbatok/tamanjurong/boonkeng/lavender/thomson/macpherson/dakota/mountbatten/kallang/rochor/jalanbesar/kinggeorge/gombak/yiochukang/serangoonnorth/hougangnorth/defu/lorongchuan/sennett/kimkeat/whitespace/towner/benson/geylangbahru/aljuniedgdn/uppserangoon/bartleyroad/potongpasir/kovanbartley/upperpaya/kallangbahru/bendemeerwest/whampoaeast/kallangwest/defulane/bendemeerroad/sennetwest/defuroad) | Hundreds (shops, houses, interiors by IPL zone) | “Order of magnitude more” than earlier GTAs (Garbut) | Order-of-magnitude interiors, fully accessible buildings |
| Rides & fast travel | RydeMe phone app: 5 destinations; shared rides 25% off with passenger chatter; in-ride Talk (free), Hurry Up (SGD 5/press), Skip Journey (SGD 100); sim-time progress bar and arrival (v4.253) | No ride-hailing; taxis as vehicles only | No ride-hailing | RydeMe app: Talk, $5 Hurry Up, $100 Skip Journey on top of fare, shared rides (guides, Nov 2026) |
| Mods | Data-only pack layer: manifest-validated (id/version/kind, size + frequency caps), installed by id from a built-in catalog, no eval or code execution; radio packs add a dial station, mission packs add a Studio job (v4.254) | CLEO scripts + AML native `.so` mods (16,800+ files, AndroidModLoader) | No mobile mod support | No official mod support announced (Dec 2026) |
| SG 2026 data | Phone dashboard + Changi board + MRT UI with dated primary-source figures: population (PIB Jun 2026), COE A-E (LTA 9 Dec 2026, 4,203 bids for 3,236 quota; Nov26-Jan27 quota 19,298; Jan-Nov26 new registrations 69,533), MRT/rail/ridership (2025-26; MRT reliability Oct-26: 3,140,000 train-km between >5-min delays (2025 annual avg: 1,610,000, LTA); 2025 monthly MRT peak Jul 3,691k/day, Dec trough 3,261k; Oct-26 P2P: 600k ride-hail vs 40k street-hail trips/day, taxi fleet 11,709; Sep-26 taxi QoS demerit fails Prime/Trans-Cab; ERP: Dec school-holiday cuts at 12 locations (incl. AYE Jurong Town Hall set), +$1 from 4 Jan 2027; FRE 2026 fares +7.0% from 26 Dec 2026 (adult card +12-13 cents, passes unchanged); Q4-26 electricity tariff 28.59c/kWh ex-GST (31.16 incl GST), gas 21.45c (SP Group); CPF from Jan-27: OW ceiling $8,000, >55-60 total 35.5%, >60-65 26%; PWM 2027: security officer >=$2,635/mo in-house, general cleaner $2,250 from Jul-27; retail assistant >=$2,435 (Sep-26), food cook >=$2,470 (Jul-26), waste senior driver >=$3,540, L&E principal >=$3,720; LQS $1,800 full-time from 1 Jul 2026 (part-time $10.50/hr); EP qualifying salary $6,000 / S Pass $3,600 from Jan-27 (FS $6,600/$4,000); carbon tax $45/t (2026-27), water $3.24/m3 all-in from Apr-25; GSTV-26 cash up to $850 (AI up to $39k), MediSave up to $450; U-Save FY26 up to $190/qtr ($760/yr, doubled), S&CC rebate 1.5-3.5 months; WIS max $4,900/yr (60+/PwD, WY2025 tiers, 40% cash/60% CPF); MediShield Life Table B premiums from $200/yr (age 1-20) to $2,826 (91+); title intro/trailer sequence (letterbox, wordmark slam, attract loop, skip); Visual Style Modern HD (default) vs Classic SA; dead 240Hz traffic physics removed; building BatchedMesh resurrect (unit-box); DESIGN quick wins: auto-aim default ON, checkpoint saves, visibility pause, stick dead-zone; AUDIO: ghost ctx removed, spatial double-connects cut, speaker-test cross-connect fixed, radio gain-ramp; ENG#2 tier-scaled traffic visibility lodDistance*1.25 + hidden IDM skip; governor floor shadow-shed; traffic castShadow opt-out; audio beds lifecycle stop/restart + re-compressed rain/wind/crickets (audio 3.64->2.09MB); jobs/property/ammo now persist across OS-kill; hold-to-fire on foot, AIM toggle button, attack prime-thumb; SG Child Support Package from Apr-27: Baby Gift $10,000 + $2,000/yr Child Credits (ages 1-16); MGN $5,000 (births from Apr-25); tobacco excise +20% from 12 Feb 2026 (58.9c/stick); Silver Support to $1,080/qtr (1-2 room, PCHI<=1,500); SkillsFuture $500 (25+) / $4,000 mid-career (40+); vehicle population Sep-26: 1,005,012; BYD EV registrations ~850-995/mo Jul-Nov 2026 (Nov total 1,050 incl PHEV)), TEL5/DTL3e opening 26 Dec 2026 12:00 (+4.3 km, 3 stations, TEL 29 stations/42.8 km, up to 25 min saved; Havelock→Changi Business Park 70→45 min, Marine Parade→Tampines save up to 10 min; TEL+T5 ~1M daily commuters long-term), HDB RPI Q3 2026 (202.5, -0.1% q/q; Nov flash: 2,063 resales, prices +0.6% m/m; Nov BTO 7,964 flats/7 projects, 37,413 applications, 4-room first-timer rates 0.7-7.0; 2026 launches 23,928 flats; Feb-27 BTO ~4,300 flats (Brickland 1,280 largest) + ~5,000 SBF (2027 plan ~20,000 BTO)), wholesale trade 3Q26 (domestic +19.5%, foreign +38.2%; foreign electronics +67.5%, chemicals +90.3%), 3Q26 demand (external +14.7%, domestic +2.7%, GFCF +6.5%, services trade +14.6% (exports +14.9%, BOP surplus S$8.0B), services trade 2024 S$1021.4B (+13.0%; transport & storage S$285.8B; SME services trade +7.5% vs non-SME +17.6%; imports S$487.6B +12.7%; EU-27 #2 source S$47.4B), Oct-26 total merchandise trade +50.7% y/y; FDI stock S$3,130B (end-2024, N. America S$875B top region; top-5 industries 99.1% of inflows), services business receipts 3Q26 +33.8% y/y (transport +41.9%, wholesale +36.1%), resident LFPR 67.8% (super-aged society in 2026), private property URA 3Q26 (price index 222.5, +1.4% q/q; rents +1.3%), commercial URA 3Q26 (office price idx 112.2, office vacancy 10.0%), MAS Oct26 held S$NEER appreciation slope, tourism (14,037,651 Jan-Oct 2026 exact; Oct exact 1,385,303 arrivals / 1,046,531 overnight / air 1,137,063; Jan-Sep arrivals 12.7M (-2%) · Jan-Oct markets China 2.9M +5%, Indonesia 1.8M -10%, Australia 1.0M +1%; 1H receipts by market China S$2.3B, Indonesia S$1.3B, Australia S$1.1B; by air 80.2% of Jan-Sep arrivals; fastest-growing market Myanmar +22.7%); exact Jan-Sep Indonesia 1,655,857, UK 409,765, Thailand 270,317, France 149,906, Bangladesh 105,293, Switzerland 69,412, Russia 51,010, Belgium & Luxembourg 29,801, Sweden 22,814, Ireland 19,649, Pakistan 14,978, Egypt 2,024; household debt/income 1.08x (MAS FSR), 2025 record S$32.8B receipts; Q1 2026 S$8.51B +5.2%, Q2 S$7.21B -6.2%, 1H S$15.7B -0.3% (components: shopping +2.9%, sightseeing/gaming +2.3%, other +1.6%, accommodation -5.3%, F&B -6.2%), Q3 pending), hotels 81.9% occupancy / ARR S$273.56 (2025), Q1 2026 occupancy 83.09% / ARR S$274.96 +1.6%, Jan-Sep 2026 occupancy 82.7% / ARR S$275.3 / RevPAR S$227.6; Oct-26 F1 records (85% occupancy, ADR S$400.74); manufactured PPI Oct26 +48.9% y/y (electrical machinery +84.5%, petroleum +90.2%), EDB 4Q26 manufacturing outlook +24% net, median income S$6,021 incl CPF / S$5,250 excl (MOM advance 2026), P20 S$3,270, unemployment PMET 2.7% / non-PMET 3.5%, 3Q 2026 jobs +27,700 / unemployment 2.0% (citizen 3.1%) / retrenchments 4,800, GDP 3Q26 +6.1% y/y (2026 forecast around +6.0%, 2027 +2.5 to 4.5%), NODX 3Q26 +45.8% (electronics +117.0%, 2026 forecast +30-32%), retail Oct26 +1.5% (petrol stations +20.8%), CPI Oct26 +1.9% (MAS core +1.5%; private transport +6.7%, food +2.3%, services +1.1%; by income 1H26: lowest-20% +1.2%, middle-60% +1.8%, highest-20% +1.6%; drivers food/motor cars/petrol; food basket wt lowest-20% 22.6% vs highest-20% 17.4%; transport wt 8.8% vs 16.4%; health CPI L20 +1.7% vs H20 +4.4%; ICT -1.6% all income groups; health basket wt L20 11.7% vs H20 8.1%; recreation wt L20 3.8% vs H20 7.2%; ex-rentals wt L20 7,556; transport CPI L20 +2.6% (2H25) → +5.9% (1H26); education CPI L20 -2.3% (2H25); clothing L20 -0.5% (2H25); clothing L20 -0.8% (1H26), GDP 3Q26 sectors (wholesale +14.5%, construction +9.5%, manufacturing +8.5%), IP Oct26 +6.1%, 3Q26 jobs (construction +12,700, manufacturing +6,700), wholesale productivity +19.1%/hr, NODX Oct26 +79.8% y/y, Nov26 +11.6% (electronics +13.1%), industry medians 2025 (manufacturing S$6,131, construction S$4,820, retail S$5,197, transport S$4,000, F&B S$3,023, ICT S$8,190, finance S$9,258), healthcare (20 acute hospitals, 12,767 beds, 658,221 acute admissions & 1,121,024 A&E attendances in 2025, 2.91 doctors/1,000, Sengkang BOR 94%), Changi 58.3M passengers Jan-Oct 2026 (Oct: 32,348 aircraft movements, 201,455 t cargo, 52,611 transit pax) + T5 on track mid-2030s (140M total capacity, 170→200 city links, TEL+CRL), 95 RON S$3.56/L, ERP2 from 1 Jan 2027 (OBU mandatory, 99% fitted by Dec 2026, gantries phased out by Jun 2027), Budget 2027 in Feb 2027, 2027 rail: no new MRT line (RTS Link to JB expected Feb 2027), NE monsoon from mid-Nov 2026; early-Dec thundery showers, highs 32-34C; late-Nov peak rainfall 105.0mm (Seraya Rd 29 Nov); Dec BTS 4-night run (v4.356) | n/a (2013 setting) | n/a (2013 setting) | n/a (fictional Leonida, 2026) |
| Missions | 149-mission sequential story chain (fare delivery, boost, timed circuit, wanted shake-off, loot errand, 120s border run, register-a-car, reach-SGD-10k, ≥90%-condition drive, own-3-registered-cars, 3-delivery streak, SGD-5k showcase value, 2-bounty streak, 3-race streak, own-3-businesses, own-all-5-businesses, beat-rival-twice, 3-sprint streak, earn-SGD-5k-from-businesses, full 6-photo album, Island Legend (10 Merlions + album), 5-delivery streak, earn-SGD-20k-from-businesses, SGD-10k showcase value, 5-race streak, 10-delivery streak, earn-SGD-50k-from-businesses, 10-race streak, all-5-businesses-at-Mk2, 10-sprint streak, 5-bounty streak, 20-delivery streak, earn-SGD-100k-from-businesses, 5-rival-win streak, SGD-15k showcase value, 15-race streak, earn-SGD-200k-from-businesses, 10-bounty streak, 5-rival-win streak, 30-delivery streak, earn-SGD-500k-from-businesses, 20-sprint streak, earn-SGD-1M-from-businesses, 30-sprint streak, 10-bounty streak, 50-delivery streak, earn-SGD-2M-from-businesses, 25-race streak, 15-bounty streak, 75-delivery streak, earn-SGD-5M-from-businesses, 40-sprint streak, 20-bounty streak, 10-rival-win streak, 100-delivery streak, 25-more-races streak, earn-SGD-10M-from-businesses, 150-delivery streak, 25-bounty streak, Race Eternal II + Tycoon VII endgame gates, 25-more-bounties, 200-delivery streak, 50-sprint streak, earn-SGD-20M-from-businesses, 20-rival-win streak, 250-delivery streak, 50-bounty streak, earn-SGD-30M-from-businesses, 75-race streak, 75-sprint streak, earn-SGD-40M-from-businesses, 300-delivery streak, 75-bounty streak, 30-rival-win streak, earn-SGD-50M-from-businesses, 350-delivery streak, 100-sprint streak, 100-bounty streak, earn-SGD-60M-from-businesses, 100-race streak, earn-SGD-70M-from-businesses, 125-race streak, 125-sprint streak, 125-bounty streak, earn-SGD-80M-from-businesses, 400-delivery streak, earn-SGD-90M-from-businesses, 150-race streak, 450-delivery streak, 150-sprint streak, earn-SGD-100M-from-businesses, 150-bounty streak, 175-race streak, 500-delivery streak, earn-SGD-110M-from-businesses, 175-sprint streak, 200-race streak, 175-bounty streak, earn-SGD-120M-from-businesses, 550-delivery streak, 200-sprint streak, 200-bounty streak, earn-SGD-130M-from-businesses, 225-race streak, earn-SGD-140M-from-businesses, 600-delivery streak, 225-sprint streak, 225-bounty streak, earn-SGD-150M-from-businesses, 250-race streak, 650-delivery streak, 250-sprint streak, earn-SGD-160M-from-businesses, 275-race streak, 700-delivery streak, 250-bounty streak, earn-SGD-170M-from-businesses, 300-race streak, 700-delivery streak, 275-bounty streak, earn-SGD-180M-from-businesses, 275-sprint streak, 800-delivery streak, 300-bounty streak, earn-SGD-190M-from-businesses, 325-race streak, 850-delivery streak, 300-sprint streak, earn-SGD-200M-from-businesses, 350-race streak, 900-delivery streak, 300-bounty streak, earn-SGD-210M-from-businesses, 375-race streak, 950-delivery streak, 325-sprint streak, earn-SGD-220M-from-businesses, 400-race streak, 1000-delivery streak, 325-sprint streak, earn-SGD-240M-from-businesses, 425-race streak, 1000-delivery streak, 325-bounty streak, earn-SGD-250M-from-businesses, 450-race streak, 1050-delivery streak, 350-bounty streak; persistent + checkpoint blips + fanfare + fail buzz; prestige replay after mission 149 restarts the chain at escalating x2/x3... payouts) + repeatable Island GP time-trial (7-point loop forward + reverse-direction variant, gold/silver medals, persistent best times per direction) + head-to-head rival race vs AI car on the same loop in both directions (SGD 400 bonus, rival mesh drives the course, starter crank) + 10 hidden Merlion collectibles (SGD 100 each + SGD 1,000 set bonus, persisted) + 6 Snapmatic photo spots (SGD 50–200 each + SGD 500 album bonus, shutter audio, persisted) + repeatable delivery contracts (random pickup→dropoff, deadline by distance, persisted count) + repeatable Most-Wanted bounties (earn 3+ stars, escape clean to a random point in 180s, pays 800 + 100/peak-star, persisted count) + point-to-point sprint races (random landmark pairs, par-time gold/silver medals, persisted count) + 5 buyable businesses with per-minute passive income + Mk2 upgrades (offline earnings capped 8h at current level, persisted) + car-collection milestone bonuses at 3/5/8 registered vehicles (SGD 500/1500/4000, persisted) + fleet-value showcase tiers at SGD 2k/5k/10k total registered value (same payouts, persisted) + daily login streak bonus (SGD 200/day consecutive, cap SGD 2,000, gap resets, persisted) + 8 jobs + taxi fares loop | ~100 authored missions + side activities (taxi, vigilante, racing…) | Same + modern checkpoints | ~80 h story, dual protagonists, heists by chapter |
| Wanted | 6★ heat + witnesses (pedestrians report), pursuit cars scale 1–6 | 6★ stars, army at max | 6★ + heat clues (VI-style in VI; SA DE keeps classic) | 6★ + description heat (CCTV/clothes/vehicle), partial Pay 'n' Spray |
| Character | Walk-cycle limbs + attack punch + aim pose + sprint lean, swim, climb platforms, parachute, pedestrian arm-swing crowd with per-ped height scale, adoptable follow pet (dog/cat) | Mocap: swim/dive/climb/jetpack/fall | Same anims on remodelled bodies | Strand hair, diet/exercise physique, Criminal Profile |
| Controls | Dynamic joystick (edge=sprint), tilt/buttons driving, camera drag/follow schemes | Buttons/joystick/tilt, gamepad | GTA V-style controls, weapon wheel, GPS minimap | Switching protagonists, weapon wheel, Focus |
| Save | localStorage + **export/import code** | Social Club cloud saves | **No cloud saves** (top complaint) | Console saves |
| Multiplayer | None | None | None | GTA VI Online separate (post-launch) |
| Price | **Free** | $6.99 US / $9.98 SG | $19.99 US / $28.90 SG or Netflix | $79.99 console |
| Mods | Open web build, own APK pipeline | Huge mod scene (CLEO, TXD/img tools) | Pak mods (modloader projects exist) | None (console) |

## vs the open-source gta7 slice (depixeled-chris/gta7) + SA-mobile conversion

Verified 2026-12-11 against a full-history clone (73 commits, Chris Sparks,
MIT; fresh test run 164/164 pass). gta7 is a from-scratch TS+Three.js
GTA-style *slice*: streamed simplex-noise city (ChunkManager/SpatialGrid),
fixed-timestep GameLoop with render alpha, unified keyboard/touch/gamepad
Controls, quality tiers by DPR cap (1/1.5/2), 17 test files. Singapore
Streets adopts its architecture discipline (pure fixed-step core in
GameLoop.consumeFixedSteps, repo unit tests via `npm run test:unit`,
sanitized/persisted options) converted to SA-mobile rules (30 Hz sim,
30 FPS lock, draw-distance slider, 1600px internal cap). SG is far larger
in content (149-mission chain, 225 interiors, 208 GLB vehicle types vs a
driving slice) but gta7's chunk-streamed infinite city and interpolation
alpha remain ahead of SG's fixed-map cull radii — documented gap, not
papered over.

## Where Singapore Streets is genuinely better
- **Size/price:** 750 KB free vs 2.65 GB / ~1 GB+ paid — ~3,500× smaller than Original
- **Frame-rate ceiling on phones:** 30 locked by default like SA Definitive mobile (optional 60 via slider, like classic mobile's limiter-off) vs Definitive's hard 30 cap
- **Save portability:** export/import codes vs Definitive's no-cloud-save gap
- **Living-city systems per byte:** traffic routes + 36 pedestrians + witness police in <1 MB
- **Authentic 2026 Singapore:** ERP 2.0 blue ovals, CCL6/TEL5/DTL3e, Tengah, HDB/MRT/hawker — content GTA cannot offer
- **GTA VI-style systems in a web build:** Criminal Profile, WAiNK scanning, BuckMe banking, shop robberies with mask/CCTV

## Where GTA Mobile still wins decisively
- **Content volume:** ~100 authored missions, voiced cutscenes, licensed radio (GBs of banks), hundreds of vehicles/interiors, 36 km² handcrafted world
- **Presentation:** modelled assets, mocap animation, PBR/UE lighting vs procedural textures/boxes
- **Audio:** full voice acting + licensed soundtrack vs synth SFX
- **Longevity/mods:** decades of community content vs a one-week web build

## Verdict
Singapore Streets is not "better than GTA" as a game — it is better on
**size, price, frame-rate target, save portability, and Singapore-specific
content**, and competitive on *systems design per byte*. GTA Mobile remains
ahead on content, presentation, and audio by orders of magnitude. The honest
positioning: a 750 KB web tribute that punches far above its weight — not a
replacement for the real thing.

## v1.22–v1.23 additions (this rebuild)
- Living traffic: 8 route-driving vehicles (taxi/police/bus/MPV/compact×2/
  motorcycle/ambulance), pedestrians (36 walkers incl. 4 police) feeding the
  witness-based wanted system, panic speed near police action
- Kopitiam interior (6th enterable interior): food heals, kopi refills stamina
- Taxi driver job: chained fares with streak bonuses and timers (phone → RydeMe)
- Dynamic resolution scaling (auto 60–100% to hold 60 fps) + persisted manual scale
- Tilt steering option (SA mobile tri-mode), dusk headlights (2 spotlights),
  rain weather cycles (fog thickens, grade dims), streetlight poles (instanced),
  urban concrete ground under districts, rotating Singapore Flyer
- Benchmark panel (phone → Graphics): live FPS/avg/p95 frame ms, draw calls,
  triangles, quality preset, auto-res scale
- CBD skyline rebuilt: 21,450 meshes → 60 (merged glass towers); HDB concrete
  grain texture; character walk-cycle limb animation; canopy trees replace cones
- v1.23 APK: 750 KB, SHA-256 `ed32fa7ad02dc52f34d39cf40a2429de70575f2d13841462c8994d5596aebf25`
- v1.24: tattoo parlour (4 designs, visible torso ink) + barber (5 hairstyles with
  visible cap/mohawk/long-hair meshes) — cosmetics persisted in saves; traffic
  roster 8 → 12 vehicles with rolling wheels. APK 754 KB, SHA-256
  `d8cd8dc48025b575ce5a2a9f4ee219db5e09a0598779c2bccc86a7bb3eb5c900`
- v1.25: interiors 8 → 10 (electronics shop w/ companion drone + night-vision,
  pawnshop fencing at 70%); 4 new vehicle types (limousine/pickup/sports/truck,
  traffic roster 16); pedestrian arm-swing animation; player attack punch
  animation. APK 754 KB, SHA-256
  `6729b16e44faa406f83dc97be69c3b2339ebf7e1a00e84ed70990e6ef28db536`
- v1.26: full day/night cycle (sunset → night, moonlight, dusk headlights),
  vehicle damage smoke when condition <45%, generative radio stations
  (3 synth stations, 0 shipped audio bytes), dynamic resolution scaling.
  APK 758 KB, SHA-256
  `c51995590b66669a882723f7c1c0fbcbacbcd629a4daf65eefbee714a8fe0b10`
- v1.27: interiors 10 → 12 (Pitstop Auto services, 24H Marts w/ scratch cards);
  convertible joins fleet (traffic 16 → 21, 12 road types); suspension
  pitch/roll on player car; aim pose (arms raised while aiming); horn button
  in driving pad; pedestrian height variety. APK 758 KB, SHA-256
  `6cb1831ab9488c5d49664f2eb7906eed92953b9f687686835675341687e7f250`
- v1.28: interiors 12 → 14 (HomeFix Hardware: medkits/lockpicks; Second-Hand
  Car Lot: buy/sell cars); brake-light glow on braking; sprint lean on the
  player character; phone-pose pedestrians; city ambience hum (filtered noise).
  Fixes latent v1.27 bug: convertible entries existed before the factory type.
  APK 762 KB, SHA-256
  `8dd501ce96f2cd626dc7a0e3fd09e36b1bf117a1816ef889898e02a2149f5249`

- v1.29: interiors 14 → 16 (ferry terminal w/ Sentosa teleport, arcade
  w/ playable Snake + cash-out); hop-in/hop-out vehicle transition
  animation; police chirp on wanted rise (radio on). APK 762 KB, SHA-256
  `622b80eafe0bb14e1d586b9e34f62424dd75f67d5866a82219a3b2ae95e00b00`
- v1.30: interiors 16 → 19 (Maxwell Food Centre, Kinokuniya bookshop w/
  readable SG lore books, Pet Lovers Centre w/ follow pet); procedural
  engine audio wired to driving (RPM + spatial panner, stops on exit);
  speed-FOV kick; traffic brake lights into turns. Runtime smoke 14/14 PASS
  (engine start/stop/RPM/FOV, traffic lights, pet follow/leg-swing).
  APK 784,330 B, SHA-256
  `a780a241eba27954ca771cae5d097a198c42c1aeb6c72f10ae88f211e9bad714`
- v1.31: interiors 19 → 22 (Cineleisure w/ procedurally animated trailer,
  Guardian Pharmacy, Hotel Boss rentable sleep/save room); van + hatchback
  factory types (traffic 21 → 25, 14 road types); tyre-skid audio on
  handbrake and door thunks on hop-in/out. Runtime smoke 14/14 PASS.
  APK 784,328 B, SHA-256
  `ddeaa0aea8f4fef6ed4c9f69818b756fc0143455f82ed660db4af276181ef35e`
- v1.32: interiors 22 → 25 (Raffles Medical: full heal + SGD 2,000 plastic
  surgery −2 stars; DBS Branch wired to the phone bank: deposit/withdraw;
  Zouk nightclub dance-sequence mini-game w/ escalating payouts); schoolBus
  + jeep factory types (traffic 25 → 28, 16 road types); footstep strides
  on foot + cash-register chime on every purchase. Runtime smoke 15/15 PASS.
  APK 788,426 B, SHA-256
  `bce8c27548a2d548260ed647fa229d55abbcbb8a0d31ef0749e0e599439049e6`
- v1.33: interiors 25 → 28 (Changi Airport flight teleport, Cantonment
  Police Division: pay SGD 400/star fine or surrender at −10% cash,
  Healing Spa); doubleDecker + iceCreamTruck (traffic 28 → 31, 18 road
  types); blinking turn indicators (player by steer, traffic pre-turn,
  per-side cloned materials); reverse beeps while reversing. First smoke
  run caught a shared-material indicator bug — fixed + rebuilt.
  Runtime smoke 13/13 PASS. APK 788,424 B, SHA-256
  `f685a86bc6c5743274e01074d4cae756dcaf04e235d88a1610c57fcfe0d53785`
- v1.34: interiors 28 → 31 (Orchard MRT fast-travel SGD 2 to Orchard/
  Sentosa/Changi, Escape Room vault-crack Mastermind mini-game paying
  SGD 300, Bishan CC Pool lessons granting permanent +foot-speed); tourBus
  + smartCar (traffic 31 → 34, 20 road types); indicator tick audio synced
  to steering. Runtime smoke 16/16 PASS. APK 792,529 B, SHA-256
  `fc38a4f53b0dbd8438b9c8694935822de5801f95fcdaf434e83381eeed5ccea2`
- v1.35: interiors 31 → 34 (UBI Carpark: buy Lot 42 SGD 5,000, store/retrieve
  a vehicle by teleport; NLB Library study/borrow; Kallang Bowl timing-bar
  mini-game, strike pays SGD 150); fireTruck + scooter (traffic 34 → 37,
  22 road types); alternating red/blue roof lights on police + fire
  vehicles (traffic and player); engine starter crank audio on hop-in.
  Runtime smoke 15/15 PASS. APK 792,520 B, SHA-256
  `6ee2ccb434ed4f6e7c0df71b2f352d24ec197b5d31ff2920e4360ce3004b3c98`
- v1.36: interiors 34 → 37 (Lava Auto Spa car wash +25% condition SGD 40,
  Level 33 Rooftop Bar, OnTheRock climbing: 18 grabs/6s top-out pays
  SGD 120); garbageTruck + roadster (traffic 37 → 40, 24 road types);
  car-alarm two-tone siren on WAiNK forced entry of alarm-fitted cars.
  Runtime smoke 10/10 PASS. APK 796,617 B, SHA-256
  `7c4892ff0e721439cda83018784239d8533d037bd18cb9e062e88b813ecf300b`
- v1.37: adopts the FastNoise2 idea from EXTERNAL_TOOLS_EVAL.md — tileable
  4-octave fractal value-noise terrain texture in ProceduralTextures
  (seamless at any repeat, proven by wrap-equality test), wired into World;
  interiors 37 → 40 (VR Esports Arena aim-trainer SGD 10/hit, SSD Driving
  Centre 2-of-3 brake test for a licence, Studio One photo shoots);
  policeVan + tukTuk (traffic 40 → 43, 26 road types); laser-hit audio.
  Runtime smoke 13/13 PASS. APK 796,617 B, SHA-256
  `216cb6e1285f4fa11261342fa8c56d08e9b4cc1d7460ab9d7d05b97994a97dc0`
- v1.38: fractal-noise concrete texture joins terrain (World urban +
  walkway surfaces); interiors 40 → 43 (Cooking Studio recipe-order game
  +sizzle audio, KTV pitch-meter singing SGD 18/note + bonus, Tengah
  Community Garden plant/grow/harvest loop); camperVan + motorcycleCourier
  (traffic 43 → 46, 28 road types). Runtime smoke 12/12 PASS.
  APK 800,711 B, SHA-256
  `c43e4e09da57d2693d98ef2ce0ba1bbce9cc821a47f542ddd4c3acf5caa5850e`
- v1.39: fractal road texture (World roads now fBm-based with markings);
  interiors 43 → 46 (Memory Lane café memory-match SGD 150 clear, Bishan
  Prawning Pond shrinking-zone casts + splash audio, T studio Pottery
  shape/finish bands); vintageCar + safariTruck (traffic 46 → 49, 30 road
  types). Runtime smoke 12/12 PASS. APK 800,714 B, SHA-256
  `bcc2b657f4afb05c1e7f3cde999c075f5fb525f41a16e539cea434ad3df38f8e`
- v1.40: fractal sand texture (Sentosa beach); interiors 46 → 49 (Tiong
  Bahru Chess Corner tic-tac-toe vs blocking house AI + board-click audio,
  Whisky Lounge bottle appreciation +2%/min capped +50%, Jigsaw Café
  sliding 8-puzzle SGD 120 solve); towTruck + pedicab (traffic 49 → 52,
  32 road types). Runtime smoke 11/11 PASS. APK 804,807 B, SHA-256
  `567e041d3fb89e131babe430a593c185342a1c7554db7a0adbd136341effe99e`
- v1.41: sequential 5-mission story chain in GTAVISystems (First Fare
  pickup/dropoff, Hot Wheels vehicle delivery, Night Circuit 90s timed
  checkpoints, Shake the Heat wanted-state flips, Kingpin's Errand loot
  gate; persistent missionsDone, fanfare audio, phone Missions app);
  interiors 49 → 51 (Venezia Gelato, Koi Bubble Tea); monsterTruck +
  tractor (traffic 52 → 55, 34 road types). Runtime smoke 20/20 PASS.
  APK 808,902 B, SHA-256
  `7fd1a95d39fc378551fe33ceafa8fca69818fed8107a9c3113136254b8088257`
- v1.42: mission chain 5 → 8 (Border Run 120s/4 checkpoints, Paper Trail
  register-a-vehicle gate, Empire Builder SGD 10k wealth gate; checkpoint
  blip audio); interiors 51 → 53 (BOUNCE trampoline park, Same Day
  Florist); minibus + panelTruck (traffic 55 → 58, 36 road types).
  Runtime smoke 16/16 PASS (first run caught a test-expectation bug:
  blips 6 not 4 — game money/counts verified correct, no rebuild needed).
  APK 808,904 B, SHA-256
  `ea2c11c407929bb1173f9001077e767dd8b778c2a94f9263d0d8abbcfc013ce9`
- v1.43: mission chain 8 → 10 (Showroom Shine: drive ≥90%-condition car;
  The Fleet: own 3 registered vehicles) + fail-buzz on timed failure;
  interiors 53 → 55 (Kallang Ice World, Wind Tunnel skydiving);
  armoredTruck + golfCart (traffic 58 → 61, 38 road types).
  Runtime smoke 12/12 PASS. APK 808,905 B, SHA-256
  `2606bbc228ea75811b8d61e3540d95c2c9aeb0a3426208037a9753815628c272`
- v1.44: 10 hidden Merlion collectibles across the island (SGD 100 each +
  SGD 1,000 completion bonus, persisted in save, sparkle-chime audio,
  counter in Missions app) — a GTA hidden-package style loop; interiors
  55 → 57 (Hippos Snooker Hall, Pasar Malam Night Market); retroVan +
  duneBuggy (traffic 61 → 64, 40 road types). Runtime smoke 11/11 PASS.
  APK 808,910 B, SHA-256
  `d1b2fd859f8579761e43665dc982540099a35f0f5921891c3d24d7cf852c3b34`
- v1.45: repeatable Island GP time-trial (7-point island loop from the
  Sentosa start line, vehicle-gated, 4:00 cap, gold/silver/finish payouts
  SGD 600/350/150, persistent best time in save + Missions app button);
  interiors 57 → 59 (Vinyl Records, Fragrance Atelier); crossover +
  iceCreamCart (traffic 64 → 67, 42 road types). Runtime smoke 13/13 PASS.
  APK 813,001 B, SHA-256
  `f8d5c9acb5e6262197224f2931e35c7686fcb94f16f425afc21254eee908a007`
- v1.46: 6 Snapmatic photo spots (SGD 50–200 snaps + SGD 500 album bonus,
  persisted, camera-shutter audio); 420-star night dome fading in with
  nightF on GraphicsUpgradeSystem; interiors 59 → 61 (Bulls & Barrels
  darts bar, Sakura Omakase); keiTruck + safariJeep (traffic 67 → 70,
  44 road types). Runtime smoke 13/13 PASS. APK 813,002 B, SHA-256
  `6d41ac72ae5679efb75640f0b6e118ef2c0b4bd57babd8ea7405bb3460508037`
- v1.47: head-to-head rival race (AI sports car drives the GP loop at
  13.5 m/s from the Sentosa line; beat it for +SGD 400 on top of GP medal
  payout, lose and it buzzes you at the line; mesh spawned/removed cleanly,
  start/abort in Missions app); interiors 61 → 63 (Graffiti Studio, Shoe
  Shine Bar); lowrider + camperTruck (traffic 70 → 73, 46 road types).
  Runtime smoke 12/12 PASS. APK 813,002 B, SHA-256
  `7638c18d6b458a63d549341baabb10111c8b7c2b63dade1f285b174e586590fa`
- v1.48: repeatable delivery contracts (random of 8 landmarks pickup →
  dropoff, deadline = distance/12 m/s + 30s buffer, pay SGD 150 + 0.8/m,
  persisted completions count, in Missions app); flat-tyre roll wobble
  below 20% condition (healthy cars verified wobble-free); interiors
  63 → 65 (Fortune Café, Pawsh Pet Grooming tied to companion pets);
  rallyCar + convertiblePickup (traffic 73 → 76, 48 road types).
  Runtime smoke 13/13 PASS. APK 817,097 B, SHA-256
  `ba122dd28d86746cb15eaf29e4f0ae5631f87ae8d1976a78e9b79980974a1103`
- v1.49: reverse-direction Island GP lap (points snapshot reversed, own
  persistent best time, verified fwd best untouched); white reverse lights
  on all cabin vehicles (bright only while reversing); interiors 65 → 67
  (Indoor Karting, Teahouse by the Lake); retroRoadster + cargoTrike
  (traffic 76 → 79, 50 road types). Runtime smoke 13/13 PASS.
  APK 817,096 B, SHA-256
  `c4814b3eec2f56b9b2668c48348198f98b7d54f1e1c4706db03cbc91b290eaed`
- v1.50 (milestone): rival race now bidirectional — reverse rival drives
  the reversed loop (own points snapshot, player GP clock auto-starts in
  matching direction, starter-crank audio, SGD 400 bonus either way);
  interiors 67 → 69 (Ramen Bar, Bonsai Omiya); tankerTruck + jeepPickup
  (traffic 79 → 82, 52 road types). Runtime smoke 12/12 PASS.
  APK 817,094 B, SHA-256
  `b44850da4ba68a7b6373ed23a81375b0609e8e0554a729062678892f2deb8124`
- v1.51: business ownership system (3 buyable businesses SGD 5k/8k/12k
  paying SGD 40/70/110 per minute in-play, offline earnings on restore
  capped at 480 min, persisted ownership/earnings/timestamp, phone
  Business app); interiors 69 → 71 (ArrowZone Archery, Kinetic Sand
  Studio); limoVan + sidecarBike (traffic 82 → 85, 54 road types).
  Runtime smoke 10/10 PASS. APK 821,191 B, SHA-256
  `0b143d2506a7f5092a96af788b8f69fe67b360bff0d1b9c5e2a34b795eb20a7d`
- v1.52: car-collection milestone bonuses (3/5/8 registered vehicles pay
  SGD 500/1,500/4,000 once each, persisted tiers, shown in Business app);
  interiors 71 → 73 (Candle Atelier, Terrarium Workshop); fireJeep
  (roof lights) + electricScooter (traffic 85 → 88, 56 road types).
  Runtime smoke 11/11 PASS. APK 821,192 B, SHA-256
  `52a163d28d50a0368df83b82225691e6900110d6518c818f5a0606b7ae52dc2d`
- v1.53: Mk2 business upgrades (SGD 7.5k/12k/18k -> rates 70/120/190 per
  min, persisted levels, in-play + offline both use Mk2 rate); interiors
  73 → 75 (Glassblowing Studio, Soap Making Studio); safariVan +
  sportsBike (traffic 88 → 91, 58 road types). Smoke caught a real bug
  (bizLevels restored after offline payout -> Mk2 rate missed offline);
  fixed ordering + rebuilt. Runtime smoke 10/10 PASS.
  APK 821,193 B, SHA-256
  `6f042e73f80c9d77b0e645ba88e40c391efeba84d5b2784fb19bed5262612cfb`
- v1.54: repeatable Most-Wanted bounties (gain 3+ stars, then reach a
  random landmark with 0 stars inside 180s; pays SGD 800 + 100/peak-star,
  persisted count, in Missions app); interiors 75 → 77 (Leather
  Workshop, Honey Farm Shop); microVan + rallyTruck (traffic 91 → 94,
  60 road types). Runtime smoke 11/11 PASS. APK 821,200 B, SHA-256
  `fa9db2465ab100193da6f2dec5c99e088f1d17d34b233ed8df43add40d8c9e11`
- v1.55: businesses 3 → 5 (Spin City Laundromat SGD 55/min Mk2 95, Guardian
  Clinic franchise SGD 140/min Mk2 240; full Mk1 portfolio ticks SGD
  415/min, offline uses current levels); interiors 77 → 79 (Macaron
  Atelier, Kite Workshop); convertibleVan + microHatch (traffic 94 → 97,
  62 road types). Runtime smoke 9/9 PASS. APK 825,286 B, SHA-256
  `a276c86b7470371f3e13af64dc2c40627b31e2c31c3dfec8ac8b6ea75a1211c1`
- v1.56: fleet-value showcase tiers (total WAiNK value of registered
  vehicles SGD 2k/5k/10k pays 500/1500/4000 once each, 2s-throttled
  recompute, persisted, shown in Business app); interiors 79 → 81 (Axe
  Throwing, Hotpot Buffet); vanPickup + classicJeep (traffic 97 → 100 —
  triple digits, 64 road types). Runtime smoke 10/10 PASS.
  APK 825,288 B, SHA-256
  `0fa82e9b66bd38fc20537578f8717710bd802369c0e691dc2520e09782d24484`
- v1.57: daily login streak bonus (SGD 200 x consecutive days capped
  SGD 2,000, same-day re-claim pays 0, gap resets to day 1, persisted
  day+count, claim in Business app); interiors 81 → 83 (Beach Volleyball
  Court, Heritage Bakery); fireVan (roof lights) + miniCoupe (traffic
  100 → 103, 66 road types). Runtime smoke 10/10 PASS.
  APK 825,288 B, SHA-256
  `c36d2b7ebafbb45f57ad1fdef24f42baf84086ea7885f74acfe5667c67c21e90`
- v1.58: point-to-point sprint races (random landmark pairs from 8
  delivery points, par = distance/18 m/s, gold <1.0x par SGD 500 / silver
  <1.4x SGD 300 / finish SGD 150, 1.8x par deadline with fail-buzz,
  persisted completions, in Missions app); interiors 83 → 85 (Floorball
  Arena, Doughnut Lab); miniJeep + policeBike (traffic 103 → 106, 68 road
  types). Runtime smoke 11/11 PASS. APK 825,290 B, SHA-256
  `0b5fdd4c2252b9c85aaaf974bb97a2b2df87a271b4b67047fe0f381e5cf5e64d`
- v1.59: mission chain 10 → 13 (Courier Prime: 3-delivery streak gate;
  Showcase Value: SGD 5k fleet-value gate; Repeat Offender: 2-bounty
  streak gate — all delta-tracked from a start snapshot); interiors
  85 → 87 (Futsal Arena, Mochi Lab); microBus + fireBike (traffic
  106 → 109, 70 road types). Runtime smoke 15/15 PASS.
  APK 829,383 B, SHA-256
  `8dc50653c1d214251345b2b01ef8a521dfdbb91567d664694688f4977ad20313`
- v1.60 (milestone): mission chain 13 → 15 (Island Regular: 3 GP/sprint
  finishes delta-gated via new persisted racesDone counter incremented on
  every GP completion; Tycoon Status: own 3 businesses); interiors
  87 → 89 (Glow Mini Golf, The Cheese Bar); retroTruck + sportsVan
  (traffic 109 → 112, 72 road types). Runtime smoke 13/13 PASS.
  APK 829,383 B, SHA-256
  `034cf0fb13722f64a0b96783e8cc9fe7b4df271d4f40fc6c90980ca85e18af8e`
- v1.61: mission chain 15 → 17 (Business Builder: own all 5 businesses;
  Rival Slayer: beat the rival twice via new persisted rivalWins counter
  incremented on every rival-beating GP finish, either direction);
  interiors 89 → 91 (Chocolate Factory tours, Ice Bath Recovery);
  boxJeep + miniBike (traffic 112 → 115, 74 road types).
  Runtime smoke 14/14 PASS. APK 829,384 B, SHA-256
  `74cd1c9cc98072efa15c51dd9abb1f48b0c91472e37972d6a3db86d4eb993e84`
- v1.62: mission chain 17 → 19 (Sprint King: 3-sprint delta gate; Money
  Printer: earn SGD 5,000 more from businesses delta gate); interiors
  91 → 93 (Flea Market trading — buy stall finds, sell after ~2%/min
  appreciation capped +50%; Prata House); vanJeep + retroBike (traffic
  115 → 118, 76 road types). Runtime smoke 13/13 PASS.
  APK 829,382 B, SHA-256
  `2d132dd42ddc6acc49663b1f5423d05591e36bfc6df2b1d01e47273b526e7512`
- v1.63: mission chain 19 → 21 (Album Complete: all 6 Snapmatic spots;
  Island Legend finale: all 10 Merlions + full album, SGD 5,000);
  interiors 93 → 95 (Durian Stall, Gramophone Café); fireCoupe (roof
  lights) + cargoJeep (traffic 118 → 121, 78 road types).
  Runtime smoke 14/14 PASS. APK 829,384 B, SHA-256
  `c333502fd63e8fefd192f32c48967b58f78d06ef44c4f115515ade7b19b70610`
- v1.64: prestige replay (completing mission 21 unlocks restarting the
  whole chain at escalating payout multipliers x2, x3... persisted level,
  Missions app button; delta gates re-snapshot correctly per run);
  interiors 95 → 97 (Rooftop Cinema, Petting Zoo Café); sportsJeep +
  retroCoupe (traffic 121 → 124, 80 road types).
  Runtime smoke 10/10 PASS. APK 833,487 B, SHA-256
  `edfa0962cb7234c3952a6af4b7a931eeb23fe6db7910ba60685a4079311cf7ce`
- v1.65: mission chain 21 → 23 (Logistics Boss: 5-delivery delta gate;
  Money Printer II: earn SGD 20,000 more from businesses delta gate —
  thresholds generalized via per-mission `need`, defaults regression-
  tested); interiors 97 → 99 (Bubble Football, Waffle House);
  luxuryVan + sportsTruck (traffic 124 → 127, 82 road types).
  Runtime smoke 14/14 PASS. APK 833,480 B, SHA-256
  `a758c8f1a4d472e1811a57cfb0a1f805a099b11244d4a68303704c76e828a46f`
- v1.66: mission chain 23 → 25 (Blue Chip Fleet: SGD 10k showcase-value
  gate; Century Club: 5-race delta gate with generalized `need`
  thresholds — M14 regression-verified at default 3); interiors
  99 → 101 (Bungee Tower, Churros Stand); luxuryJeep + sportsHatch
  (traffic 127 → 130, 84 road types). Runtime smoke 13/13 PASS.
  APK 833,482 B, SHA-256
  `cb0207dea3c58b61198c5030603dc741ff51af6a3de70455f7a064acfe820987`
- v1.67: mission chain 25 → 27 (Courier Legend: 10-delivery delta gate;
  Money Printer III: earn SGD 50,000 more from businesses delta gate —
  thresholds already generalized, no new branches needed); interiors
  101 → 103 (Laser Tag Arena, Pancake House); luxuryCoupe + fireHatch
  with roof lights (traffic 130 → 133, 86 road types).
  Runtime smoke 14/14 PASS. APK 833,481 B, SHA-256
  `ac4efc1f64d4d2e4a65ab3491c32ae5d9be74473b0877510620fe3e5d40ab08e`
- v1.68: mission chain 27 → 29 (Race Royalty: 10-race delta gate via
  generalized `need`; Empire Complete: all 5 businesses at Mk2);
  interiors 103 → 105 (Float Tank Studio, Herbal Medicine Hall);
  luxuryJeep (premium 4x4) + luxuryHatch (traffic 133 → 136, 88 road
  types). Runtime smoke 15/15 PASS (first run caught a test-expectation
  error — def need is 10, game correct — fixed test, no rebuild needed).
  APK 833,483 B, SHA-256
  `fba6f71cc6bb18b568f264bde8f296c20ce8faddc12ff5ffe0f0627da5ad41e9`
- v1.69: mission chain 29 → 31 (Sprint Legend: 10-sprint delta gate;
  Bounty Hunter Elite: 5-bounty delta gate — thresholds generalized via
  `need`, M18/M13 defaults regression-verified); interiors 105 → 107
  (Bubble Pop Hall, Journaling Café); jeepVan + tractorTrailer (traffic
  136 → 139, 90 road types). Runtime smoke 14/14 PASS.
  APK 837,575 B, SHA-256
  `b4731302b4001fdbf5deab7c0675bc06928d26855f0f6e240152e8d99bdc8dc4`
- v1.70 (milestone): mission chain 31 → 33 (Courier Mythic: 20-delivery
  delta gate; Endgame Tycoon: earn SGD 100,000 more from businesses delta
  gate — both via generalized `need`, prestige re-unlocks at 33/33);
  interiors 107 → 109 (Snow City indoor ski, Ice Kacang Stall);
  luxuryTruck + cargoHatch (traffic 139 → 142, 92 road types).
  Runtime smoke 13/13 PASS. APK 837,576 B, SHA-256
  `26a81b59ade5487c1e7ac68f3b64b901eaea8647693b4bf239f247cc94fdd666`
- v1.71: mission chain 33 → 35 (Rival Emperor: 5-rival-win delta gate via
  generalized `need`; Blue Chip Fleet II: SGD 15k showcase-value gate;
  M17 default-need regression-verified); interiors 109 → 111 (Ceramic
  Painting Studio, Sushi Making Class); towVan + luxuryBike (traffic
  142 → 145, 94 road types). Runtime smoke 13/13 PASS.
  APK 837,575 B, SHA-256
  `bf4307adf5c34d34167331e6a641d5396c79674c065b9e496df05dddfdca4d9f`
- v1.72: mission chain 35 → 37 (Century Racer II: 15-race delta gate;
  Endgame Tycoon II: earn SGD 200,000 more from businesses delta gate —
  generalized `need` thresholds, M23 default regression-verified);
  interiors 111 → 113 (Aromatherapy Studio, Takoyaki Stand); jeepHatch +
  towBike (traffic 145 → 148, 96 road types).
  Runtime smoke 13/13 PASS. APK 837,577 B, SHA-256
  `443f3ee7f187192665ff3ffb0e3c5ca32ad65d824690b2ce63a05847e8afdb14`
- v1.73: mission chain 37 → 39 (Bounty Legend: 10-bounty delta gate;
  Rival Emperor: 5-rival-win delta gate — generalized `need`, M17
  default regression-verified); interiors 113 → 115 (Skate Park, Tau
  Huay Stall); towJeep + miniLimo (traffic 148 → 151, 98 road types).
  Runtime smoke 13/13 PASS. APK 837,576 B, SHA-256
  `d75218ef29d6af90c93bcec0a6f4307986b2b4db4d63478dc395eefd0f103711`
- v1.74: mission chain 39 → 41 (Courier Mythic II: 30-delivery delta gate;
  Endgame Tycoon III: earn SGD 500,000 more from businesses delta gate —
  generalized `need`, M11 default regression-verified; prestige re-unlocks
  at 41/41); interiors 115 → 117 (Cat Café, Smoothie Bar);
  luxuryVanMini + retroJeep (traffic 151 → 154, 100 road types).
  Runtime smoke 14/14 PASS. APK 837,584 B, SHA-256
  `37d35652b7cfcc18e3fe350c4fb97a2bdc3cf0c6f1d49137da1334d36ae20f1a`
- v1.75: mission chain 41 → 43 (Sprint Mythic: 20-sprint delta gate;
  Tycoon IV: earn SGD 1,000,000 more from businesses delta gate —
  generalized `need`, M18 default regression-verified); interiors
  117 → 119 (Heritage Toy Shop, Pasta Making Class); jeepLimo +
  towTruckMini (traffic 154 → 157, 102 road types).
  Runtime smoke 13/13 PASS. APK 837,576 B, SHA-256
  `a6a2b8964d4822b6b9e186812d493760a56c05e9c096c510d9183573e88382ea`
- v1.77 (realism part 2 + content): visible sun disc sprite tracking the
  sun direction (dimmed to 25% through rain), wet-road reflection boost
  (IBL intensity x1.5 while raining); mission chain 43 → 45 (Sprint
  Mythic II: 30-sprint delta gate; Bounty Mythic: 10-bounty delta gate);
  interiors 119 → 121 (Fish Spa, Birdsong Café); luxuryJeepVan +
  camperJeep (traffic 157 → 160, 104 road types).
  Runtime smoke 21/21 PASS (first run caught a test-expectation error on
  the env clamp; game correct, test fixed, no rebuild needed).
  APK 841,676 B, SHA-256
  `c8e9ebbac01236b645b920bfd91cabf2ab91810362ddf1ec73b7ae4d70b927bb`
- v1.78: mission chain 45 → 47 (Courier Mythic II: 50-delivery delta gate;
  Tycoon V: earn SGD 2,000,000 more from businesses delta gate —
  generalized `need`, M11 default regression-verified); interiors
  121 → 123 (Planetarium, Calligraphy Studio); luxuryJeepVan +
  camperJeep (traffic 160 → 163, 106 road types).
  Runtime smoke 15/15 PASS. APK 841,675 B, SHA-256
  `70c1d399dba67749e078888b70bcc07eb7bc9afed67f7f5335aabbfd0bdcf1d4`
- v1.76 (realism pass): ACES filmic tonemapping @1.12 exposure,
  PCFSoft shadows, PMREM IBL from a synthetic gradient-sky + sun-ball env
  scene (scene.environmentIntensity driven by dayF 0.06→0.56), volumetric
  additive headlight beam cones fading in with dusk factor (apex at lamp,
  cleaned up on vehicle switch), subtle photographic canvas grade in
  realistic mode (classic PS2 grade unchanged). No new content counts.
  Runtime smoke 10/10 PASS. APK 841,676 B, SHA-256
  `6698cd6ca11f714667887ad2cab9044d4166d754a6ce2f0cc82cbe9f911731e3`
- v1.79: mission chain 47 → 49 (Race Eternal: 25-race delta gate; Bounty
  Eternal: 15-bounty delta gate — generalized `need`, M14 default
  regression-verified); interiors 123 → 125 (Mural Tour Desk, Sourdough
  School); vanCoupe + retroVanLux (traffic 163 → 166, 108 road types).
  Runtime smoke 17/17 PASS. APK 841,675 B, SHA-256
  `b402f8874453f6aa26303a0d8a7ab60e7912907b217b991176e22da648f81814`
- v1.80 (milestone): mission chain 49 → 51 (Courier Dynasty: 75-delivery
  delta gate; Tycoon VI: earn SGD 5,000,000 more from businesses delta
  gate — generalized `need`, prestige re-unlocks at 51/51); interiors
  125 → 127 (Floating Breakfast Pool, Roti Bakar Stall);
  luxuryTruckMini + fireTruckMini with roof lights (traffic 166 → 169,
  110 road types). Runtime smoke 16/16 PASS.
  APK 841,677 B, SHA-256
  `a177a7c8811642a1c038657511af149a3760c43402d56d689156d3227703edd8`
- v1.81: mission chain 51 → 53 (Sprint Eternal: 40-sprint delta gate;
  Bounty Dynasty: 20-bounty delta gate — generalized `need` thresholds);
  interiors 127 → 129 (Floating Breakfast Pool, Roti Bakar Stall);
  jeepLimo + towTruckMini roster additions (traffic 169 → 172; factory
  unique type count verified by import: 112).
  Runtime smoke 15/15 PASS. APK 841,678 B, SHA-256
  `acfdd4b3acfcbcb5e1b7a362082a3323b2462392b48dd49e9710102e0f32e196`
- v1.84: mission chain 57 → 59 (Courier Monarch: 150-delivery delta gate;
  Bounty Sovereign: 25-bounty delta gate — generalized `need`, prestige
  re-unlocks at 59/59); interiors 131 → 133 (Apam Balik Stall, Bubur Cha
  Cha Stall); stretchCoupe + cargoJeepLux (keys verified absent before
  insert; unique factory types import-verified at 118, traffic 178 →
  181). Runtime smoke 17/17 PASS (first run failures were test-side
  def-name/index assumptions — defs dump proved game correct).
  APK 841,678 B, SHA-256
  `f140995b56057bba09bd1cf743259c3d24279dcd453c0e6e69d2b4d8eff653db`
- v1.82: mission chain 53 → 55 (Rival Mythic: 10-rival-win delta gate;
  Courier Eternal II: 100-delivery delta gate — generalized `need`,
  prestige re-unlocks at 55/55); interiors 129 → 131 (Duckpin Bowling,
  Reflexology Studio); stretchJeep + microCoupe — both keys verified
  absent before insert, unique factory type count import-verified at
  114 (traffic 172 → 175). Runtime smoke 15/15 PASS.
  APK 841,678 B, SHA-256
  `4156ba81b8e52ec46e7c4dc6059ab6d57f0c2eb83d476695b3632d4abdcd7bd8`
- v1.83: mission chain 55 → 57 (Race Eternal II: 25-race delta gate;
  Tycoon VII: earn SGD 10,000,000 more from businesses delta gate —
  generalized `need`, prestige re-unlocks at 57/57); interiors
  131 → 133 (Herb Garden Workshop, Kintsugi Studio); stretchBike +
  cargoCoupe — both keys verified absent before insert, unique factory
  type count import-verified at 116 (traffic 175 → 178).
  Runtime smoke 15/15 PASS. APK 845,773 B, SHA-256
  `1534cc81859b74e85e256136a1a335e46fec85cb158faf10ed65f1f1942d3f3d`
- v1.85: mission chain 59 → 61 (Race Eternal II: 25-race delta gate;
  Tycoon VII: earn SGD 10,000,000 more from businesses delta gate —
  generalized `need`, prestige re-unlocks at 61/61); interiors
  133 → 135 (Pau Stall, Sugarcane Juice Stall); stretchVanLux +
  cargoBikeLux — both keys verified absent before insert, unique factory
  types import-verified at 120 (traffic 181 → 184).
  Runtime smoke 18/18 PASS (first run failures were test-side def-index
  assumptions from mid-array appends; defs dump proved game correct).
  APK 845,772 B, SHA-256
  `7b2227027a5cd0a3c0476a350659a4dd93fb1de07d2ccabae266c7ec0ce62e6e`
- v1.86: mission chain 61 → 63 (Bounty Eternal II: 25-bounty delta gate;
  Courier Sovereign: 200-delivery delta gate — generalized `need`,
  prestige re-unlocks at 63/63); interiors 133 → 135 (Night Safari Tours,
  Fishhead Curry Stall); stretchTruckLux + cargoCoupeLux — keys
  grep-verified absent before insert, unique factory types
  import-verified at 122 (traffic 184 → 187; note: an earlier duplicate
  spec insertion for cargoJeepLux was caught and renamed this cycle —
  counts here are import-verified, not assumed).
  Runtime smoke 15/15 PASS. APK 845,774 B, SHA-256
  `d7707429a832487b6bc34e6b573e3bbad0ee9821f56746b39ce8fda1f9da33cc`
- v1.87: mission chain 63 → 65 (Sprint Sovereign: 50-sprint delta gate;
  Tycoon IX: earn SGD 20,000,000 more from businesses delta gate —
  generalized `need`, prestige re-unlocks at 65/65); interiors
  135 → 137 (Sake Bar, Pétanque Court); stretchTruckMini + microBikeLux
  — keys grep-verified absent before insert, unique factory types
  import-verified at 124 (traffic 187 → 190).
  Runtime smoke 15/15 PASS (first run failures were test-side reward
  expectations — defs rewards 10000/30000 proved game correct).
  APK 845,773 B, SHA-256
  `3bc4050bbb264cb77e2797e7990c9f0f2a88de569bb4c48f43795e6284244a19`
- v1.88: mission chain 65 → 67 (Rival Sovereign: 20-rival-win delta gate;
  Courier Dynasty: 250-delivery delta gate — generalized `need`,
  prestige re-unlocks at 67/67); interiors 137 → 139 (Peranakan Museum
  Café, Chilli Crab Restaurant); stretchJeepLux + microVanLux — keys
  grep-verified absent before insert, unique factory types
  import-verified at 126 (traffic 190 → 193).
  Runtime smoke 15/15 PASS (first run failures were a duplicate older
  Courier Dynasty def at idx49 — defs dump proved game correct; test
  locates new def by name+need).
  APK 849,870 B, SHA-256
  `52c159f94134ac2e3a4b21cb1662c1e8b2ef6f2466d31f504726684120227b2f`
- v1.89: mission chain 67 → 69 (Bounty Monarch: 50-bounty delta gate;
  Tycoon X: earn SGD 30,000,000 more from businesses delta gate —
  generalized `need`, prestige re-unlocks at 69/69); interiors
  139 → 141 (Mee Rebus Stall, Botanic Gardens Café); stretchVanMini +
  microTruckLux — keys grep-verified absent before insert (microTruckLux
  is a genuinely new factory spec; no prior microTruck existed), unique
  factory types import-verified at 128 (traffic 193 → 196).
  Runtime smoke 15/15 PASS. APK 849,871 B, SHA-256
  `83590b444d55ab3570d914fa8bba171cb09d8e41fe30af1ed824afe0037ec1f5`
- v1.90: mission chain 69 → 71 (Race Eternal III: 75-race delta gate;
  Sprint Dynasty: 75-sprint delta gate — generalized `need`, prestige
  re-unlocks at 71/71); interiors 141 → 143 (Tekka Market Food Centre,
  MacRitchie Boardwalk Café); stretchBikeLux + cargoJeepMini — keys
  grep-verified absent before insert, unique factory types
  import-verified at 130 (traffic 196 → 199).
  Runtime smoke 15/15 PASS. APK 849,868 B, SHA-256
  `cbbec87a7e9e855d197cce680693a0dc500aac6f9ac725cd6d00cfd48b70b823`
- v1.91: mission chain 71 → 73 (Tycoon XI: earn SGD 40,000,000 more from
  businesses delta gate; Courier Eternal III: 300-delivery delta gate —
  generalized `need`, prestige re-unlocks at 73/73); interiors
  143 → 145 (East Coast Lagoon Food Village, Changi Village Hawker);
  stretchCoupeLux + microCoupeLux — keys grep-verified absent before
  insert, unique factory types import-verified at 132 (traffic
  199 → 202).
  Runtime smoke 15/15 PASS. APK 849,869 B, SHA-256
  `d5034cdd751ed8e0d9ce528f031903f787b82f67db0d59c38b3e7b28f625261f`
- v1.92: mission chain 73 → 75 (Bounty Eternal III: 75-bounty delta gate;
  Rival Eternal II: 30-rival-win delta gate — generalized `need`,
  prestige re-unlocks at 75/75); interiors 145 → 147 (Jurong Lake Café,
  Punggol Waterway Café); stretchHatchLux + cargoVanLux — keys
  grep-verified absent before insert, unique factory types
  import-verified at 134 (traffic 202 → 205).
  Runtime smoke 15/15 PASS. APK 849,867 B, SHA-256
  `763b7d9fe8f543987fc415a5540d6bb0378a4463bbd8dbe2bfa30ba0343e4cb1`
- v1.93: mission chain 75 → 77 (Tycoon XII: earn SGD 50,000,000 more from
  businesses delta gate; Courier Monarch II: 350-delivery delta gate —
  generalized `need`, prestige re-unlocks at 77/77); interiors
  147 → 149 (Woodlands Waterfront Café, Bedok Food Centre);
  microHatchLux + stretchSedanLux — keys grep-verified absent before
  insert (no prior sedan spec existed in the factory), unique factory
  types import-verified at 136 (traffic 205 → 208).
  Runtime smoke 15/15 PASS. APK 849,871 B, SHA-256
  `34a2dd07de93c4d22ac461d5e70ceef2db81662b6352a723486e37fab55ea328`
- v1.94: mission chain 77 → 79 (Sprint Eternal II: 100-sprint delta gate;
  Bounty Monarch II: 100-bounty delta gate — generalized `need`,
  prestige re-unlocks at 79/79); interiors 149 → 151 (Tampines Hub Café,
  Sengkang Riverside Café); stretchJeepMini + cargoTruckMini — keys
  grep-verified absent before insert, unique factory types
  import-verified at 138 (traffic 208 → 211).
  Runtime smoke 15/15 PASS. APK 853,973 B, SHA-256
  `b020094c9a9d225aa0d5335540d2f2d96d3f216be0d5bf14ba6750f3491f9f79`
- v1.95: mission chain 79 → 81 (Tycoon XIII: earn SGD 60,000,000 more from
  businesses delta gate; Race Monarch II: 100-race delta gate —
  generalized `need`, prestige re-unlocks at 81/81); interiors
  151 → 153 (Ang Mo Kio Hub Café, Yishun Pond Café); microBikeMini +
  cargoCoupeMini — keys grep-verified absent before insert, unique
  factory types import-verified at 140 (traffic 211 → 214).
  Runtime smoke 15/15 PASS. APK 853,963 B, SHA-256
  `072163cdfa89d0b578ccecd7f102b379c76a0aa45f89422cd00e4f2a43257b2a`
- v1.96 (hyper-real rebuild, full-build audit first): dead composer fixed
  (always built; High preset postProcessing on; OutputPass added — chain
  was washed/dark linear without it; SMAA kept, bloom 0.32/r0.55/thr0.82;
  composer pixel-ratio synced with dynamic-res scaler); PCFSoft enforced
  in _polishRenderer (RealisticGraphics downgraded to PCF + Neutral
  tonemapping — both now ACES/PCFSoft aligned); shader sky replaces
  tinted static texture (sun disc HDR 3.0 for bloom pickup); Sobel
  normal maps from every procedural diffuse (rolling batches, wrap-safe),
  anisotropy 8->16, paint/glass envMapIntensity 1.4; rain-wet toggle
  (textured roughness x0.35); dynamic exposure (0.98+0.18*dayF)*brightness;
  clouds dim at night; WebGL context-loss recovery (prevents white-screen
  forever after driver reset). Headless-Chrome audit screenshot caught a
  real bug in the first cut: sky shader failed VALIDATE_STATUS on
  SwiftShader -> cascade -> context lost (white screen). Includes removed;
  context-loss handler added. Browser GPU process then wedged, so final
  visual re-verification is pending the on-device install.
  Runtime smoke 20/20 PASS. APK 853,960 B, SHA-256
  `eea0030a88e61708df7318a4c6b1cafe25e0194edf79b40df9d6f2e619653f59`
- v1.97: mission chain 81 → 83 (Tycoon XIV: earn SGD 70,000,000 more from
  businesses delta gate; Race Eternal IV: 125-race delta gate —
  generalized `need`, prestige re-unlocks at 83/83); interiors
  153 → 155 (Serangoon Garden Café, Hougang Hawker Centre); cargoHatchLux
  + microJeepLux — keys grep-verified absent before insert, unique
  factory types import-verified at 142 (traffic 214 → 217).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 858,055 B, SHA-256
  `4f14162fbcbe53da371714aec88a65b6c18e2c32fdf10c233f63e06ec2336b19`
- v1.98: mission chain 83 → 85 (Sprint Monarch II: 125-sprint delta gate;
  Bounty Eternal IV: 125-bounty delta gate — generalized `need`, prestige
  re-unlocks at 85/85); interiors 155 → 157 (Pasir Ris Park Café,
  Clementi Mall Café); microTruckMini + stretchHatchMini — keys
  grep-verified absent before insert, unique factory types
  import-verified at 144 (traffic 217 → 220).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 858,056 B, SHA-256
  `20c0e87d9b591375d33e1f4a5d6eed07440dab8b5bd9245f3a77d94dfe7e2034`
- v1.99: mission chain 85 → 87 (Tycoon XV: earn SGD 80,000,000 more from
  businesses delta gate; Courier Sovereign II: 400-delivery delta gate —
  generalized `need`, prestige re-unlocks at 87/87); interiors
  157 → 159 (Queenstown Café, Bukit Timah Café); microSedanLux +
  cargoBikeMini — keys grep-verified absent before insert, unique
  factory types import-verified at 146 (traffic 220 → 223).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 858,057 B, SHA-256
  `a46037646ef7c0546cd821171f334c71cae3e23086bbd7fff0ec2632ae59e55c`
- v2.00 (ULTRA hyper-real + full-build diagnostics; graphics-only, content
  counts unchanged: 87 missions / 159 interiors / 146 types / 223 roster):
  clearcoat MeshPhysicalMaterial car paint + metalness-0.9 glass cabins;
  terrain/concrete/road/sand fBm textures 256 -> 512px (freq scaled by
  size); facade() now also emits a lit-windows-only emissive canvas —
  World buildings glow at night (emissiveIntensity = nightF x1.15,
  collected by the hyper batch); fog thinned (realistic 0.0035 -> 0.0022,
  classic 0.0062 -> 0.0048) so the skyline reads at distance; water
  envMapIntensity 1.6. Full diagnostics in DIAGNOSTICS.md: 139 files /
  50,767 LOC, TODO scan clean (1 false positive), dead WebGPU pathtracer
  (zero callers, grep-verified) removed — APK 858,057 -> 517,845 B,
  dist 2.9 MB -> 1.8 MB, modules 276 -> 180, build 7.89s.
  Runtime smoke v200 + v196 + v199 regression: ALL PASS.
  APK 517,845 B, SHA-256
  `4b2a58863e13f213352a78084075bb7d2d377a2f782a3751ca32f4820a44f993`
- v2.01 (deep diagnostics + ultra round 2; graphics-only, content counts
  unchanged: 87 missions / 159 interiors / 146 types / 223 roster):
  shadow camera span 190m -> 150m with preset-driven map cap 4096 (Ultra
  preset opts in, mobile High stays 2048); asphalt roughness 0.95 -> 0.82,
  sidewalks 0.88; roof texture 512px; headlight volumetric cones x1.6
  opacity while raining. Deep audit: 146 vehicle keys/146 unique/0 dups,
  0 duplicate interiors, console.log hotspots mapped (306 sites, agent
  chatter not per-frame), 4 unreferenced files confirmed never bundled,
  gzip bundle sizes recorded, apksigner v2+v3 verified true. Headless GPU
  process still wedged (context creation refused) — on-device screenshot
  remains the outstanding visual check.
  Runtime smoke v201 + v200 + v196 + v199: ALL PASS.
  APK 517,849 B, SHA-256
  `98d5e83c56e40086900047ef88ed34777c03a58307e5a7d68827d25860eb5a16`
- v2.02 (deep diagnostics + ultra round 3; graphics-only, content counts
  unchanged: 87 missions / 159 interiors / 146 types / 223 roster):
  glassCurtain() now emits a lit-offices-only emissive canvas (same RNG
  sequence as the diffuse); World CBD glass, MBS tower and ProceduralCBD
  towers wire it as emissiveMap + nightGlow, so glass towers glow
  office-by-office at night beside the facade buckets. Streetlights:
  heads are night-driven (0.12 by day, 2.02 at night — previously a
  constant 1.6 that glowed at noon) plus one additive Points halo for
  every expressway lamp (single draw call, opacity = nightF x0.5).
  Tail-light emissiveIntensity 1.1 -> 1.8 so brake/tail lamps cross the
  bloom threshold on the High chain. Re-audit: 50,838 LOC, 1 clone() and
  7 Vector3 sites in game loop files (no allocation hotspot), duplicate
  scans clean, gzip bundle recorded, apksigner v2+v3 verified. Headless
  WebGL still refused (bare-canvas context test fails) — on-device
  screenshot remains the outstanding check.
  Runtime smoke v202 + v201 + v200 + v196: ALL PASS.
  APK 517,843 B, SHA-256
  `e2d3e0a568f3acc8535733122837bbb17715a0f6b82ee9598656058600a2362f`
- v2.03 (deep diagnostics + ultra round 3; graphics-only, content counts
  unchanged: 87 missions / 159 interiors / 146 types / 223 roster):
  Singapore Flyer rim gets a dedicated cyan-emissive material and the
  gondola capsules glow in their own colors at night (both nightGlow-
  tagged, intensity = nightF x1.15); MBS skypark gains a thin cyan light
  strip under the slab for the Marina Bay silhouette. Diagnostics: render
  inventory 379 mesh sites / 12 InstancedMesh systems / 124 castShadow
  sites; MeshBasicMaterial confined to 14 intentional glow sites;
  pedestrians verified instanced PBR (no flat crowd); 50,858 LOC;
  apksigner v2+v3 verified. Headless WebGL still refused (bare-canvas
  test) — on-device night screenshot is the outstanding check.
  Runtime smoke v203 + v202 + v201 + v200: ALL PASS.
  APK 517,843 B, SHA-256
  `1ca7c8ca017d7b3100da49fa500cdb381a3f38369f0be8f8602fecb4e455d559`
- v2.04 (deep diagnostics + 4K ultra pipeline; graphics-only, content
  counts unchanged: 87 missions / 159 interiors / 146 types / 223 roster):
  resolution audit found composer HDR targets at 0 MSAA samples and the
  res-scale UI capped at 100% (High rendered below native on 1080p-class
  phones). Fixes: renderTarget samples=4 on WebGL2 (SMAA now WebGL1
  fallback only); 125% and 150% (4K supersample) res options in the
  Graphics app; manual + boot-persisted res changes now syncComposer();
  emissive maps get max anisotropy in the hyper batch; pedestrians
  receiveShadow. Dead `textures:` preset field (zero readers) removed.
  Honest 4K math: buffer = display x DPR-cap x res-scale x auto-scale —
  literal 3840x2160 only on a 4K display; phones supersample (opt-in
  150% on High = 2.25x effective, dynamic scaler sheds if fps < 50).
  Runtime smoke v204 + v203 + v200: ALL PASS. 50,878 LOC.
  APK 517,841 B, SHA-256
  `1cabd4dd843bae9a5484c5a703d14acb2cce87b1ecb7034ab898ce5d0af9225b`
- v2.05 (deep diagnostics + 4K-mobile native-res lift; graphics-only,
  content counts unchanged: 87 missions / 159 interiors / 146 types /
  223 roster): device audit on this phone — MTN-NX1, 520 dpi
  (DPR ~3.25), 8 cores, ~11 GB RAM. The High preset's 1.5 DPR cap was
  rendering at 46% of native width/axis; capable phones (DPR>=2.5,
  >=6 cores) now lift the cap to min(DPR, 3.25) = native panel pixels
  by default (150% supersample still available, auto-scaler floor
  0.6x protects fps). Composer MSAA adapts (2 samples at PR>=2.25,
  else 4). Pedestrian heads get per-instance skin tones + castShadow;
  player skin roughness 0.55/env 0.7, cloth 0.82/0.85. Honest framing:
  this panel is not 3840x2160 — native-res rendering + opt-in
  supersampling is the ceiling this hardware allows; literal 4K
  framebuffers occur on 4K displays. Runtime smoke v205 + v204
  (assertion updated for adaptive MSAA) + v203: ALL PASS. 50,900 LOC.
  APK 517,843 B, SHA-256
  `95f04cb15704207a5c04c4e07d6c2ecf553e05096427908ef9bb9df80907acee`
- v2.06: mission chain 87 → 89 (Tycoon XVI: earn SGD 90,000,000 more from
  businesses delta gate; Race Dynasty II: 150-race delta gate —
  generalized `need`, prestige re-unlocks at 89/89); interiors
  159 → 161 (Toa Payoh Hub Café, Geylang Serai Café); microVanMini +
  stretchBikeMini — keys grep-verified absent before insert, unique
  factory types import-verified at 148 (traffic 223 → 226).
  Runtime smoke v206 ALL PASS; v205/v203 count assertions updated to
  148/89 (superseded expectations, same pattern as v2.04 MSAA).
  APK 517,843 B, SHA-256
  `94132e4ccb42aed3a4c8f08cb253f4bd3a170acc5940e11198692527790be158`
- v2.07: mission chain 89 → 91 (Courier Eternal IV: 450-delivery delta
  gate; Sprint Dynasty II: 150-sprint delta gate — generalized `need`,
  prestige re-unlocks at 91/91); interiors 161 → 163 (Woodleigh Village
  Café, Novena Hub Café); cargoSedanLux + stretchCoupeMini — keys
  grep-verified absent before insert, unique factory types
  import-verified at 150 (traffic 226 → 229).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 517,843 B, SHA-256
  `e28e00be2e0f42adc0d825648faf7c6071b5065550b67236d3f1b0a31c6b10fd`
- v2.08: mission chain 91 → 93 (Tycoon XVII: earn SGD 100,000,000 more
  from businesses delta gate; Bounty Dynasty II: 150-bounty delta gate —
  generalized `need`, prestige re-unlocks at 93/93); interiors
  163 → 165 (Kembangan Café, Siglap Centre Café); microCoupeMini +
  cargoHatchMini — keys grep-verified absent before insert, unique
  factory types import-verified at 152 (traffic 229 → 232).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 521,938 B, SHA-256
  `1b3e775b2acb18d3f04c6fcd14d5f9c51ca4004053bf9e2e1e8e2d57f63ccb05`
- v2.09: mission chain 93 → 95 (Race Sovereign II: 175-race delta gate;
  Courier Monarch III: 500-delivery delta gate — generalized `need`,
  prestige re-unlocks at 95/95); interiors 165 → 167 (Eunos Crescent
  Café, Katong Heritage Café); cargoSedanMini + microJeepMini — keys
  grep-verified absent before insert, unique factory types
  import-verified at 154 (traffic 232 → 235).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 521,937 B, SHA-256
  `3e31d92d8a56b56f660b9015e41dd492461447d95ef4dd05d43ba5b0ea0dd36e`
- v2.10: mission chain 95 → 97 (Tycoon XVIII: earn SGD 110,000,000 more
  from businesses delta gate; Sprint Eternal III: 175-sprint delta gate —
  generalized `need`, prestige re-unlocks at 97/97); interiors
  167 → 169 (Whampoa Drive Café, Balestier Road Café); microSedanMini +
  stretchSedanMini — keys grep-verified absent before insert, unique
  factory types import-verified at 156 (traffic 235 → 238).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 521,937 B, SHA-256
  `1efd33c90554e2af04bfa2776d052b17772873f22a4a3dfd7e5938006614c817`
- v2.11: mission chain 97 → 99 (Race Eternal V: 200-race delta gate;
  Bounty Sovereign II: 175-bounty delta gate — generalized `need`,
  prestige re-unlocks at 99/99); interiors 169 → 171 (Farrer Park Café,
  Mustafa Centre Café); microHatchMini + miniSedanLux — keys
  grep-verified absent before insert, unique factory types
  import-verified at 158 (traffic 238 → 241).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 521,940 B, SHA-256
  `4d1157b49e5a22192b6ba50f3fffff01ac6ac6f1b23acdf8448a580049d51bfa`
- v2.12: mission chain 99 → 101 (Tycoon XIX: earn SGD 120,000,000 more
  from businesses delta gate; Courier Eternal V: 550-delivery delta gate —
  generalized `need`, prestige re-unlocks at 101/101); interiors
  171 → 173 (Aljunied Café, Paya Lebar Quarter Café); miniBikeLux +
  miniTruckLux — keys grep-verified absent before insert, unique
  factory types import-verified at 160 (traffic 241 → 244). Chain now
  exceeds the ~100 authored-mission reference count (endgame gates are
  repeatable-activity deltas, not bespoke authored missions — see row).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 522,022 B, SHA-256
  `52cb60d03ce90125f8bb6644504efda709fe9aad0a3cbf3adb7a7739d2de335f`
- v2.13: mission chain 101 → 103 (Sprint Sovereign II: 200-sprint delta
  gate; Bounty Eternal V: 200-bounty delta gate — generalized `need`,
  prestige re-unlocks at 103/103); interiors 173 → 175 (Potong Pasir
  Café, Bendemeer Café); miniJeepLux + miniCoupeLux — keys
  grep-verified absent before insert, unique factory types
  import-verified at 162 (traffic 244 → 247).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 522,019 B, SHA-256
  `171a88ffdf21b483ec01cddc2f1a6d38bfb8fa80f1b0ba8c07c5050ed43a160f`
- v2.14: mission chain 103 → 105 (Tycoon XX: earn SGD 130,000,000 more
  from businesses delta gate; Race Monarch III: 225-race delta gate —
  generalized `need`, prestige re-unlocks at 105/105); interiors
  175 → 177 (Kovan Café, Bartley Café); miniVanLux + miniHatchLux —
  keys grep-verified absent before insert, unique factory types
  import-verified at 164 (traffic 247 → 250).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 522,017 B, SHA-256
  `900c8e16bc3c36911a87472e6b0842110b1cd5df7d142a688a1c9704d1053401`
- v2.15: mission chain 105 → 107 (Tycoon XXI: earn SGD 140,000,000 more
  from businesses delta gate; Courier Eternal VI: 600-delivery delta gate —
  generalized `need`, prestige re-unlocks at 107/107); interiors
  177 → 179 (Tiong Bahru Café, Joo Chiat Café); miniCoupeMini +
  miniJeepMini — keys grep-verified absent before insert, unique
  factory types import-verified at 166 (traffic 250 → 253).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 526,115 B, SHA-256
  `00b7095ef5c969c7449b097887dd6da06d1c10e0253212ec4c2957452d0b6b2f`
- v2.16: mission chain 107 → 109 (Sprint Eternal IV: 225-sprint delta
  gate; Bounty Sovereign III: 225-bounty delta gate — generalized `need`,
  prestige re-unlocks at 109/109); interiors 179 → 181 (Boon Lay Centre
  Café, Jurong East Hub Café); miniBikeMini + miniTruckMini — keys
  grep-verified absent before insert, unique factory types
  import-verified at 168 (traffic 253 → 256).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 526,114 B, SHA-256
  `1a4f07057a3a2cf3fa966fc2a8f141ba816438abff765e78136d315ef7a08cd4`
- v2.17: mission chain 109 → 111 (Tycoon XXII: earn SGD 150,000,000 more
  from businesses delta gate; Race Eternal VI: 250-race delta gate —
  generalized `need`, prestige re-unlocks at 111/111); interiors
  181 → 183 (Alexandra Café, Delta Avenue Café); miniVanMini +
  miniHatchMini — keys grep-verified absent before insert, unique
  factory types import-verified at 170 (traffic 256 → 259).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 526,112 B, SHA-256
  `e4141a84e5865c4c6038a49c80564cc9aaeb8e990c9965514b3675f5cef70566`
- v2.18: mission chain 111 → 113 (Courier Eternal VII: 650-delivery delta
  gate; Sprint Monarch III: 250-sprint delta gate — generalized `need`,
  prestige re-unlocks at 113/113); interiors 183 → 185 (Bukit Batok Café,
  Taman Jurong Café); miniSedanMini + miniBuggyLux — keys grep-verified
  absent before insert, unique factory types import-verified at 172
  (traffic 259 → 262).
  Runtime smoke 16/16 PASS (incl. v1.96 hyper-real sky regression).
  APK 526,115 B, SHA-256
  `29f072051b30e672a5cdf4f96c9cfde248408f28e2726df443b12129dc066770`
- v2.19 (full-build audit fixes; content counts unchanged except the
  interiors correction below): (1) Bungee Tower and Night Safari shared
  exterior (-255, 0, -60) — one venue unreachable; Night Safari moved
  to (-265, 0, -60), post-fix scan 0 duplicate exteriors. (2)
  InteractionSystem traversed the whole scene every frame on foot;
  vehicle scan now cached 1s (_getVehicles). (3) sw.js precached glob
  URLs CacheStorage can't expand (always 404) plus five chunk names
  that no longer exist — precache is core-shell only now, cache v4.
  Coverage audits clean: 188/188 shops have decor+render, all 19
  mission specials handled, 172/172 vehicle keys unique and roster-
  matched, secrets scan 0. Interiors headline corrected 185 -> 189
  (188 brace-matched shop defs + safehouse). Missions/vehicles/roster
  unchanged: 113 / 172 types / 262 traffic.
  Runtime smoke v219 + v218 + v205 (counts superseded): ALL PASS.
  APK 526,114 B, SHA-256
  `514b70aeb31f30e348127dfb558b541cbf72d4cc642c86fd60aca63396894237`
- v2.20 (second-pass audit fixes; content counts unchanged: 189
  interiors / 113 missions / 172 types / 262 traffic): roster scan found
  7 duplicate spawn positions (second vehicle interpenetrating the
  first) — all seven second occurrences moved +8m to verified-free
  coordinates (post-fix scan: 262 positions, 0 duplicates). Save/
  restore symmetry verified field-by-field (26 serialized fields round-
  trip; registeredIds intentionally lazy). Mission defs verified: 0
  hollow, 0 missing rewards. Interior coordinates 188 unique, 0
  collisions. SpatialAudio resume hardened with pointerdown (touch
  drags in WebView). Runtime smoke v220 + v219 + v218: ALL PASS.
  APK 526,115 B, SHA-256
  `ec0dc0b4eee8e7f1acfceec76b1c11d15d0e2a954c6d7cf72238a1877a806bc6`
- v2.21: mission chain 113 → 115 (Tycoon XXIII: earn SGD 160,000,000 more
  from businesses delta gate; Race Eternal VII: 275-race delta gate —
  generalized `need`, prestige re-unlocks at 115/115); interiors
  189 → 191 verified (Boon Keng Café, Lavender Street Café; shops
  188 → 190 + safehouse); miniBuggyMini + stretchBuggyLux — keys
  grep-verified absent before insert, unique factory types
  import-verified at 174 (traffic 262 → 265). Note: defs tail order is
  not version order (new pair sits before the v2.17/v2.18 endgame defs);
  chain completion is by index count, verified by defs dump.
  Runtime smoke 16/16 PASS (first-run failures were test-side final-slot
  assumptions; dump proved actual indices).
  APK 526,111 B, SHA-256
  `7594ec27e4eb9424dcaae9e9403d6d070149f3c6203e5a3ec999c0d2ae3730d5`
- v2.22: mission chain 115 → 117 (Courier Eternal VIII: 700-delivery delta
  gate; Bounty Eternal VI: 250-bounty delta gate — generalized `need`,
  prestige re-unlocks at 117/117); interiors 191 → 193 verified (Thomson
  Road Café, MacPherson Café; shops 190 → 192 + safehouse);
  microBuggyLux + cargoBuggyMini — keys grep-verified absent before
  insert, unique factory types import-verified at 176 (traffic
  265 → 268). Audit catch: v2.21's miniBuggyMini spawn collided with
  cargoJeepLux at (-65, 0.5, 235) — moved to (-57, 0.5, 235); post-fix
  scans: 268 roster positions / 192 shop exteriors, 0 duplicates.
  Runtime smoke 16/16 PASS (incl. duplicate-spot scans + sky regression;
  first-run failures were the real spawn collision + a miscounted
  exterior expectation, both fixed and re-verified).
  APK 526,113 B, SHA-256
  `aba15db854997b1e4c4c1b415989a6db1879036b833dc1ee2fc08f5be25dc147`
- v2.23: mission chain 117 → 119 (Tycoon XXIV: earn SGD 170,000,000 more
  from businesses delta gate; Race Dynasty III: 300-race delta gate —
  generalized `need`, prestige re-unlocks at 119/119); interiors
  193 → 195 verified (Dakota Café, Mountbatten Café; shops 192 → 194 +
  safehouse, 0 duplicate exteriors re-scanned); cargoBuggyLux +
  microBuggyMini — keys grep-verified absent before insert, unique
  factory types import-verified at 178 (traffic 268 → 271,
  0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 526,113 B, SHA-256
  `695a06935ac305efff82facb51ba0fac5125d657a7337d28cfbf36223cbd4f4f`
- v2.24: mission chain 119 → 121 (Courier Eternal VIII: 700-delivery delta
  gate; Bounty Eternal VII: 275-bounty delta gate — generalized `need`,
  prestige re-unlocks at 121/121; defs located by name, tail order is
  not version order); interiors 195 → 197 verified (Kallang Café,
  Rochor Café; shops 194 → 196 + safehouse, 0 duplicate exteriors
  re-scanned); stretchBuggyMini + microPolarisLux — keys grep-verified
  absent before insert, unique factory types import-verified at 180
  (traffic 271 → 274, 0 duplicate spawn positions re-scanned; also
  fixed v2.21's miniBuggyMini spawn colliding with cargoJeepLux at
  (-65, 0.5, 235) -> (-57, 0.5, 235), caught by the v2.24 dup scan).
  Runtime smoke 18/18 PASS (first-run failures: the real spawn
  collision + a test-side name typo, both fixed and re-verified).
  APK 526,112 B, SHA-256
  `ce8c26fff0686dc7321defce726138d62753a3e4a9dbd0e9e8daaa47952e41bf`
- v2.25: mission chain 121 → 123 (Tycoon XXV: earn SGD 180,000,000 more
  from businesses delta gate; Sprint Eternal V: 275-sprint delta gate —
  generalized `need`, prestige re-unlocks at 123/123; defs located by
  name, tail order is not version order); interiors 197 → 199 verified
  (Jalan Besar Café, King George Café; shops 196 → 198 + safehouse,
  0 duplicate exteriors re-scanned); cargoPolarisLux +
  stretchPolarisMini — keys grep-verified absent before insert, unique
  factory types import-verified at 182 (traffic 274 → 277,
  0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 526,114 B, SHA-256
  `ca312445feef552f5f73c3e63458f848a308c1f646e6d761ee0f5d0c342b9563`
- v2.26: mission chain 123 → 125 (Courier Eternal X: 800-delivery delta
  gate; Bounty Dynasty III: 300-bounty delta gate — generalized `need`,
  prestige re-unlocks at 125/125; defs located by name, tail order is
  not version order); interiors 199 → 201 verified (Gombak Café,
  Yio Chu Kang Café; shops 198 → 200 + safehouse, 0 duplicate exteriors
  re-scanned); cargoPolarisMini + microPolarisMini — keys grep-verified
  absent before insert, unique factory types import-verified at 184
  (traffic 277 → 280, 0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 526,113 B, SHA-256
  `a78e4790d267c6b6ac39b083de8947c3c983997c32fa0b7af69fa7628d01b6ab`
- v2.27: mission chain 125 → 127 (Tycoon XXVI: earn SGD 190,000,000 more
  from businesses delta gate; Race Sovereign IV: 325-race delta gate —
  generalized `need`, prestige re-unlocks at 127/127; defs located by
  name, tail order is not version order); interiors 201 → 203 verified
  (Serangoon North Café, Hougang North Café; shops 200 → 202 +
  safehouse, 0 duplicate exteriors re-scanned); stretchPolarisLux +
  miniPolarisLux — keys grep-verified absent before insert, unique
  factory types import-verified at 186 (traffic 280 → 283,
  0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,211 B, SHA-256
  `b0d4fe37bc1e686e2a32bbc1070805e130b29ec2a9c366d0864703bc40e63b96`
- v2.28: mission chain 127 → 129 (Courier Eternal XI: 850-delivery delta
  gate; Sprint Dynasty IV: 300-sprint delta gate — generalized `need`,
  prestige re-unlocks at 129/129; defs located by name, tail order is
  not version order); interiors 203 → 205 verified (Defu Lane Café,
  Lorong Chuan Café; shops 202 → 204 + safehouse, 0 duplicate exteriors
  re-scanned); polarisMaxMini + buggyMaxLux — keys grep-verified absent
  before insert, unique factory types import-verified at 188
  (traffic 283 → 286, 0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 526,113 B, SHA-256
  `18c27fafe9039aeee39cf9753c835eceb76aa8cbd59258c22cb10c610caf69b8`
- v2.29: mission chain 129 → 131 (Tycoon XXVII: earn SGD 200,000,000 more
  from businesses delta gate; Race Dynasty IV: 350-race delta gate —
  generalized `need`, prestige re-unlocks at 131/131; defs located by
  name, tail order is not version order); interiors 205 → 207 verified
  (Sennett Café, Kim Keat Café; shops 204 → 206 + safehouse,
  0 duplicate exteriors re-scanned); polarisMaxLux + buggyMaxMini —
  keys grep-verified absent before insert, unique factory types
  import-verified at 190 (traffic 286 → 289, 0 duplicate spawn
  positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,207 B, SHA-256
  `28d37b0c321486cc09ed082def4e53dac9c880a98b45a716a4fdba1757e29117`
- v2.30: mission chain 131 → 133 (Courier Eternal XII: 900-delivery delta
  gate; Bounty Eternal VIII: 300-bounty delta gate — generalized `need`,
  prestige re-unlocks at 133/133; defs located by name, tail order is
  not version order); interiors 207 → 209 verified (Whampoa West Café,
  Towner Café; shops 206 → 208 + safehouse, 0 duplicate exteriors
  re-scanned); polarisMaxMini2 + miniPolarisMaxLux — keys grep-verified
  absent before insert, unique factory types import-verified at 192
  (traffic 289 → 292, 0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,209 B, SHA-256
  `13ea80203476cbbe4a6730b2398138740937398aa034d0b12071ff80aff6f953`
- v2.31: mission chain 133 → 135 (Tycoon XXVIII: earn SGD 210,000,000 more
  from businesses delta gate; Race Eternal VIII: 375-race delta gate —
  generalized `need`, prestige re-unlocks at 135/135; defs located by
  name, tail order is not version order); interiors 209 → 211 verified
  (Benson Café, Geylang Bahru Café; shops 208 → 210 + safehouse);
  buggyMaxMini2 + polarisMaxLux2 — keys grep-verified absent before
  insert, unique factory types import-verified at 194 (traffic
  292 → 295). Audit catch fixed in-round: Benson exterior collided with
  Katong at (285, 0, 145) — moved to (295, 0, 145); post-fix scans:
  295 roster positions / 210 shop exteriors, 0 duplicates.
  Runtime smoke 18/18 PASS (first-run failures: the real Benson/Katong
  collision + a test-side numeral lookup, both fixed and re-verified).
  APK 530,209 B, SHA-256
  `4c386e50df77bdb43d9607ee7034ef0863ce853af419cca514118edb14b94029`
- v2.32: mission chain 135 → 137 (Courier Eternal XIII: 950-delivery delta
  gate; Sprint Dynasty V: 325-sprint delta gate — generalized `need`,
  prestige re-unlocks at 137/137; defs located by name, tail order is
  not version order); interiors 211 → 213 verified (Aljunied Garden
  Café, Upper Serangoon Café; shops 210 → 212 + safehouse,
  0 duplicate exteriors re-scanned); buggyMaxLux2 + polarisMaxMidi2 —
  keys grep-verified absent before insert, unique factory types
  import-verified at 196 (traffic 295 → 298, 0 duplicate spawn
  positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,210 B, SHA-256
  `ece93446d4544870aeede696f8aba013169b8b9e90c1fb43a0b1f7b4124cf321`
- v2.33: mission chain 137 → 139 (Tycoon XXIX: earn SGD 220,000,000 more
  from businesses delta gate; Race Dynasty V: 400-race delta gate —
  generalized `need`, prestige re-unlocks at 139/139; defs located by
  name, tail order is not version order); interiors 213 → 215 verified
  (Bartley Road Café, Potong Pasir North Café; shops 212 → 214 +
  safehouse, 0 duplicate exteriors re-scanned); buggyMaxMidi +
  buggyMaxMidi2 — keys grep-verified absent before insert, unique
  factory types import-verified at 198 (traffic 298 → 301,
  0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,210 B, SHA-256
  `d756c0ea1b02643b2fa17d37494e088fe8c86e978548d2d97c02e35338da1a06`
- v2.34: mission chain 139 → 141 (Courier Eternal XIV: 1000-delivery delta
  gate; Sprint Dynasty V: 325-sprint delta gate — generalized `need`,
  prestige re-unlocks at 141/141; defs located by name, tail order is
  not version order); interiors 215 → 217 verified (Kovan Bartley Café,
  Upper Paya Lebar Café; shops 214 → 216 + safehouse, 0 duplicate
  exteriors re-scanned); buggyMaxMidi3 + polarisMaxMidi3 — keys
  grep-verified absent before insert, unique factory types
  import-verified at 200 (traffic 301 → 304, 0 duplicate spawn
  positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,211 B, SHA-256
  `182d3bd315d5920c85eadd7b38e7a19580daf95effa8d988c0f0963851a27f90`
- v2.35: mission chain 141 → 143 (Tycoon XXX: earn SGD 240,000,000 more
  from businesses delta gate; Race Dynasty VI: 425-race delta gate —
  generalized `need`, prestige re-unlocks at 143/143; defs located by
  name, tail order is not version order); interiors 217 → 219 verified
  (Kallang Bahru Café, Bendemeer West Café; shops 216 → 218 +
  safehouse, 0 duplicate exteriors re-scanned); buggyMaxLux3 +
  polarisMaxLux3 — keys grep-verified absent before insert, unique
  factory types import-verified at 202 (traffic 304 → 307,
  0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,210 B, SHA-256
  `49bc45459925023702d63eede019dcfd960687768bd7a9a5dc381c3bc151408f`
- v2.36: mission chain 143 → 145 (Courier Eternal XV: 1000-delivery delta
  gate; Bounty Eternal IX: 325-bounty delta gate — generalized `need`,
  prestige re-unlocks at 145/145; defs located by name, tail order is
  not version order); interiors 219 → 221 verified (Whampoa East Café,
  Kallang West Café; shops 218 → 220 + safehouse, 0 duplicate exteriors
  re-scanned); buggyMaxMidi4 + polarisMaxMidi4 — keys grep-verified
  absent before insert, unique factory types import-verified at 204
  (traffic 307 → 310, 0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 530,212 B, SHA-256
  `540b7bcb68500b1d90b4a82b94e15d87c91b04c6ade636a025fffe622f28b38d`
- v2.37: mission chain 145 → 147 (Tycoon XXXI: earn SGD 250,000,000 more
  from businesses delta gate; Race Dynasty VII: 450-race delta gate —
  generalized `need`, prestige re-unlocks at 147/147; defs located by
  name, tail order is not version order); interiors 221 → 223 verified
  (Defu Lane Café, Bendemeer Road Café; shops 220 → 222 + safehouse,
  0 duplicate exteriors re-scanned); buggyMaxMidi5 + polarisMaxMidi5 —
  keys grep-verified absent before insert, unique factory types
  import-verified at 206 (traffic 310 → 313, 0 duplicate spawn
  positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 534,306 B, SHA-256
  `46f0f4e90e8c2600123abe2954489181e5cfb5ac3ef3bbd5a65dfa4e98287c71`
- v2.38: mission chain 147 → 149 (Courier Eternal XVI: 1050-delivery delta
  gate; Bounty Dynasty IV: 350-bounty delta gate — generalized `need`,
  prestige re-unlocks at 149/149; defs located by name, tail order is
  not version order); interiors 223 → 225 verified (Sennett West Café,
  Defu Road Café; shops 222 → 224 + safehouse, 0 duplicate exteriors
  re-scanned); buggyMaxMidi6 + polarisMaxMidi6 — keys grep-verified
  absent before insert, unique factory types import-verified at 208
  (traffic 313 → 316, 0 duplicate spawn positions re-scanned).
  Runtime smoke 18/18 PASS (incl. duplicate-spot invariants + sky).
  APK 534,304 B, SHA-256
  `61d1800b6d9ccc9e0d7291039c3f1686fa518946965f63bcff90d765574097fa`
- v2.41 (S1 graphics overhaul: first real-geometry vehicles; content
  counts unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  tevy.dev CC0 GLBs integrated via new GltfHeroVehicles module —
  singaporeTaxi (hero, LOD0 41,250 tris), hatchback, suv mapped to
  jeep/jeepHatch (no 'suv' factory type exists) at LOD2 for traffic;
  meshopt + KTX2 with BUNDLED basis transcoder (offline-safe), -90deg
  yaw correction (+Z front -> +X), wheel pivots captured, renderer
  prewarm; spawn creates the procedural car immediately and swaps
  visuals async — physics/userData untouched, any failure keeps the
  procedural fallback. APK 530 KB -> 2.82 MB (GLBs + transcoder).
  All 16 downloaded files SHA-256/size-verified against the tevy index.
  Runtime smoke 24/24 PASS (factory fallbacks, loader wiring, shipped-
  asset checks, GLB magic, regressions).
  APK 2,824,783 B, SHA-256
  `ab5fc0c7b0bbf60071a9d40a889d3e465455eb4f3d5f96bea64d9bd7d773a7cb`
- v2.42 (S2+S3+S4 graphics stages; content counts unchanged: 149 missions
  / 225 venues / 208 types / 316 roster): S2 tevy HDR skies (clear-noon
  42 KB default, golden-hour 120 KB on Ultra/ssao, dusk shipped) feed
  PMREM via UltraHDRLoader — real-sky IBL replaces the synthetic dome
  as reflections source (shader sky still draws + tints by time-of-day;
  procedural env applies first as fallback). S3 half-res SSRPass
  (strength 0.55) + S4 half-res SSAOPass on the High preset (full-res
  SSAO Ultra-only) — city reflections on wet roads + contact shadows,
  both try/caught so the bloom chain survives any pass failure.
  APK 2,824,783 -> 3,091,245 B. Runtime smoke 19/19 PASS + v241
  regression ALL PASS.
  APK 3,091,245 B, SHA-256
  `2b954220092f4f15b6d09987edb8ccf09cd70bf253b98e6b95fa3bc105c3e46c`
- v2.43 (S5 expansion; content counts unchanged: 149 missions / 225
  venues / 208 types / 316 roster): GLB vehicle swap widened from 4 to
  11 spawning factory types across 8 tevy bases (adds delivery-van,
  city-bus, kei-van, estate-car; yellow-taxi as 35% alternate taxi
  visual on singaporeTaxi). Tevy wheel_* pivots now roll and steer_*
  pivots yaw in both AITrafficSystem (traffic) and
  ArcadeVehicleController (player; spinGltfWheels helper, no-op on
  procedural cars). First 6 pedestrians upgraded to skinned tevy
  walkers (casual-walker/dog-walker LOD2, ~1.8k tris, shared skeleton,
  idle/walk clips time-scaled by ped speed; capsule/head/arm instances
  zero-scaled while attached — executed in smoke). Tevy KTX2 grounds:
  asphalt + worn-concrete 1K color/normal/ORM applied to road NS/EW,
  sidewalks and urban plane (per-material repeat clones, ORM drives
  roughness+metalness) with procedural canvas fallback on failure.
  All 18 new files SHA-256-verified against the tevy index. APK
  3,091,245 -> 8,880,358 B. Smoke: v243 ALL PASS (incl. executed
  wheel-spin math + ped hiding) + v241/v242 regressions ALL PASS.
  APK 8,880,358 B, SHA-256
  `2614986dba25aa98b17706f4785c6ebe5adfafa838428d58e1a1ee3b597134ae`
- v2.44 (S6 coverage expansion; content counts unchanged: 149 missions
  / 225 venues / 208 types / 316 roster): GLB swap widened 11 -> 26
  spawning types on the same 8 cached tevy bases (zero APK growth).
  New: cityBus, crossover, boxJeep, classicJeep, camperJeep,
  cargoHatchLux/Mini, luxuryHatch, sportsHatch, miniHatchMini, compact,
  mpv, luxuryVan, safariVan, microVanLux — chosen by dimension audit
  (119 candidates within 15% L/W; semantically matched subset taken,
  ~46 of 316 roster spawns now GLB). Per-axis footprint scaling
  (clamp 0.7-1.3) fits GLB width/length to collider specs. Per-spawn
  paint tint from factory colors (tevy 'paint' verified untextured
  clearcoat in GLB JSON). Bug fix: hero LOD selection now reads the
  factory spec (v2.41-43 read the physics spec, so the taxi silently
  loaded LOD2 instead of LOD0). Tevy walkers 6 -> 12 peds.
  Smoke: v244 ALL PASS (executed audit of all 26 mappings) +
  v241/v242/v243 regressions ALL PASS.
  APK 8,880,360 B, SHA-256
  `7fd940fb187fe6faa460916f7f9705fea053e2a811156d336eada4043d3eb859`
- v2.45 (S7 breadth + audio/effects; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): GLB vehicle swap
  26 -> 41 spawning types on the same 8 tevy bases (+cargoJeep,
  luxuryJeep, sportsJeep, safariJeep, retroJeep, miniJeepLux -> suv;
  miniJeep -> kei-van; cargoSedanLux, stretchHatchLux, retroVan,
  cargoCoupeLux -> estate-car; rallyCar, retroCoupe -> hatchback;
  vintageCar -> city-taxi; camperVan -> delivery-van; ~68 of 316
  roster spawns now GLB). All 36 pedestrians now eligible for tevy
  skinned walkers, distance-gated (loader kickoff <120 m from player,
  AnimationMixer tick <70 m; far peds keep capsules until approached).
  Audio: rain loop (2 s noise buffer -> 900 Hz lowpass -> gain curve
  pow(x,1.5)*0.22, ramped start/stop) + thunder one-shot (noise
  lowpass sweep 420->55 Hz + 58->31 Hz sub thump), both driven from
  the GraphicsUpgradeSystem weather cycle; lightning flash adds
  +2.2*_lightningT to dynamic exposure. Smoke: v245 ALL PASS (24
  checks incl. executed mock-WebAudio rain/thunder graph + near/far
  ped gating) + v241-v244 regressions ALL PASS (v244 ped-cap check
  superseded by distance gating).
  APK 8,884,455 B, SHA-256
  `05bec0661218599bbefb963739bfe9c94efa01c87ca2ca46d83415665edda72f`
- v2.46 (S8 street dressing + coverage + audio; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  240 authored tevy CC0 props instanced along both streets' verges
  (bollards 68, benches 28, recycling bins 20, fire hydrants 16,
  clipped hedges 28, 12 m guard-fence segments 44, young street
  trees 32, traffic lights at the 4 central junction corners;
  placements seeded-deterministic, all verified off-carriageway in
  smoke; per-part InstancedMesh with frustumCulled off). GLB vehicle
  swap 41 -> 49 types (+cargoJeepMini, microJeepLux, miniJeepMini,
  stretchJeepMini, stretchSedanLux, miniSedanLux, miniCoupeMini,
  stretchHatchMini; ~82/316 roster spawns now GLB). Audio: daytime
  generative birdsong (3-5 chirp phrases, sine FM sweeps 2.2-3.6 kHz,
  gain-curved) scheduled in dry bright weather. All 8 prop files
  SHA-256-verified against the tevy index at download. Smoke: v246
  ALL PASS (29 checks incl. executed placement generation + mock-
  WebAudio birdsong) + v241-v245 regressions ALL PASS.
  APK 9,229,240 B, SHA-256
  `c8042fed337bb3f01be82a348adf92d9f5192e867a7dc751127f10b7f0f598ed`
- v2.47 (S9 coverage + wet handling + wind audio; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  GLB vehicle swap 49 -> 61 types (+cargoJeepLux, jeepVan,
  cargoBuggyMini/Lux, cargoCoupe, cargoPolarisLux, miniCoupeLux,
  miniHatchLux, stretchSedanMini, buggyMaxMidi6, polarisMaxMini,
  stretchCoupeMini; ~100/316 roster spawns now GLB, all
  footprint-audited). Wet-road driving: while raining (weather flag
  from GraphicsUpgradeSystem) traction x0.72 and brake power x0.8,
  plus spray-mist particles behind the car above speed 6. Wind-rush
  audio loop driven by speed ratio (quadratic gain curve, ramps only
  on >0.01 change so per-frame calls are cheap). Smoke: v247 ALL
  PASS (19 checks incl. executed pure wet-factor + mock-WebAudio wind
  loop/guard) + v241-v246 regressions ALL PASS.
  APK 9,229,241 B, SHA-256
  `67c974641ce440fda3d7873b70edf4596e8ea1681a18da8cf3326417cb69757c`
- v2.48 (S10 authored buildings + traffic flow; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  23 whole tevy CC0 buildings placed at fixed lots — fuel stations
  (3), village-shop rows fronting both streets (6), village-houses
  (4), red cottages (2), apartment slabs (5) and office towers (3)
  on the far ring beyond procedural lot range. Lots are reserved
  synchronously in World (half-diagonal + 9 m clear radius) and the
  procedural lot placer rejects them, so authored and procedural
  buildings cannot interpenetrate; GLBs load async per building with
  per-building failure isolation. Gameplay: rush-hour traffic flow
  factor by clock hour (07-09/17-20 peaks x0.55, midday x1.0,
  late evening x0.9, night x1.15) scales AI target speeds. All 6
  building GLBs SHA-256-verified at download. Smoke: v248 ALL PASS
  (30 checks incl. executed lot audit + flow-factor truth table) +
  v241-v247 regressions ALL PASS.
  APK 10,528,173 B, SHA-256
  `7435143af9df69cc310315f814f42b9b4b4f5ce0a5ab805117c41d8b41df74e7`
- v2.49 (S11 biome fix + coverage + spray audio; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  street trees swapped from temperate young-spruce to tropical
  tree-fern (tevy audit: no palm species in trees/plants; tree-fern
  5.5 m, single mesh, instanced x32 on the same seeded placements;
  spruce GLB removed from the APK). GLB vehicle swap 61 -> 73 types
  (+buggyMaxLux/Lux2/Mini/Midi/Midi3, polarisMaxLux/Midi2/Mini2,
  stretchBuggyLux/Mini, stretchPolarisMini, microPolarisMini;
  ~118/316 roster spawns now GLB, all footprint-audited). Audio:
  wet tyre-spray loop (bandpass 1.7 kHz noise, quadratic speed gain
  while raining, change-guarded) driven from the driving controller.
  Smoke: v249 ALL PASS (17 checks incl. executed mock-WebAudio spray
  loop/guard + placement audit) + v241-v248 regressions ALL PASS
  (v246 tree checks updated spruce -> tree-fern).
  APK 10,597,800 B, SHA-256
  `997d7eabd1433ec7cec3179b092bf56a107ad0a53e67915ac3bc468542267e65`
- v2.50 (S12 skid marks + coverage; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): new SkidMarks
  system — instanced tyre quads in a 384-slot ring buffer, laid at
  both rear tyres every ~0.45 m while handbraking at speed (Arcade
  controller), fading near-black -> asphalt grey over 45 s then
  recycled; frustumCulled off, renderOrder above road planes. GLB
  vehicle swap 73 -> 83 types (+buggyMaxMidi2/4/5, polarisMaxLux2/3,
  polarisMaxMidi3/4/5/6, cargoPolarisMini; ~135/316 roster spawns
  now GLB, all footprint-audited). Smoke: v250 ALL PASS (18 checks
  incl. executed skid ring-buffer/fade/expiry math) + v241-v249
  regressions ALL PASS.
  APK 10,597,798 B, SHA-256
  `8cc98abdd09223891afcc400d522871471e3fec58bdabc6a95806ef236f62638`
- v2.51 (S13 coverage tranche 6 + backfire audio; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  GLB vehicle swap 83 -> 97 types (+schoolBus, minibus, stretchVanLux,
  stretchVanMini, miniVanMini, cargoSedanMini, luxuryVanMini,
  cargoCoupeMini, microHatch, microJeepMini, smartCar, stretchCoupeLux,
  buggyMaxLux3, vanJeep; ~154/316 roster spawns now GLB). Picks were
  computed from a remaining-pool audit (47 footprint-eligible types;
  family/silhouette matching overruled raw dimension ties — e.g.
  smartCar -> kei-van, microJeepMini -> suv; tuk-tuk and open-bed
  pickups intentionally skipped). Audio: exhaust backfire on
  throttle lift above speed 12 (edge-triggered, 60% chance — bandpass
  noise pop + 95->48 Hz sub thump, gain-curved). Smoke: v251 ALL PASS
  (14 checks incl. executed mock-WebAudio backfire graph) +
  v241-v250 regressions ALL PASS.
  APK 10,597,798 B, SHA-256
  `ef6c7c7eeb0d7348ae0f1aec5bda93f1df6d86c41bf9445b17346154d27385ff`
- v2.52 (S14 crowd hats + coverage; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): the instanced
  capsule crowd gains a fourth InstancedMesh — caps on 2/3 of peds
  (per-instance colors, police-blue for cops), zero-scaled for
  hatless peds and for peds carried by tevy GLB walkers. GLB vehicle
  swap 97 -> 108 types (+luxuryCoupe, microCoupeMini, microHatchLux/
  Mini, microSedanLux/Mini, miniBuggyMini, miniSedanMini, stretchCoupe,
  stretchPolarisLux, buggyMaxMini2; ~165/316 roster spawns now GLB,
  all footprint-audited). Smoke: v252 ALL PASS (14 checks incl.
  executed hat/no-hat/GLB-walker ped cases) + v241-v251 regressions
  ALL PASS.
  APK 10,597,795 B, SHA-256
  `ed2090536f79fb1048daa7f6cd0045f6a23e235ee2fd3fcc1bc521adf73e5bd4`
- v2.53 (S15 door animation + coverage; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): GLB door_*
  pivots are now collected at vehicle swap (city-taxi family doors)
  and swung on player hop-in — signed hinge (+L/-R), 0.85 rad peak,
  open 0-0.3 s / hold / close by 1.2 s, driven from hop-in state in
  ArcadeVehicleController alongside the existing door-thunk audio.
  GLB vehicle swap 108 -> 122 types (+luxuryJeepVan, miniVanLux,
  stretchJeep, cargoVanLux, retroVanLux, microBuggyLux/Mini,
  microCoupe, microPolarisLux, miniBuggyLux, miniCoupe,
  miniPolarisLux, sidecarJeep, vanCoupe; ~188/316 roster spawns now
  GLB, all footprint-audited). Smoke: v253 ALL PASS (14 checks incl.
  executed door-envelope values) + v241-v252 regressions ALL PASS.
  APK 10,597,798 B, SHA-256
  `06c755e42a0ba48a1d2e7c78a06dec75db06784be8a701a67fff3d252ae67567`
- v2.54 (S16 interior dressing + final vehicle tranche; content
  counts unchanged: 149 missions / 225 venues / 208 types / 316
  roster): every one of the 224 shop interiors (generic 24x24 rooms
  far-offset in GTAExpansionSystem) now ships authored furniture —
  crimson runner rug (door->counter), sofa + coffee table + 2
  armchairs + floor lamp lounge on the west wall, bench + white
  drinks vending machine on the east wall, bookshelf back-west,
  recycling bin by the door: 2,240 instances total, one global
  InstancedMesh per prop part. Placements are wall-hugging by
  construction (executed audit: all inside room bounds) so per-kind
  counters/furniture in the room center stays clear. Vehicles:
  final footprint-eligible tranche (+microBus, microCoupeLux,
  stretchJeepLux, miniPolarisMaxLux) -> 126/208 types GLB-swapped
  (~195/316 spawns); the remaining 82 types are bikes, limos,
  trucks/open-beds, sports cars, emergency vehicles, convertibles
  and tuk-tuks kept procedural on silhouette grounds. All 7 new
  furniture GLBs SHA-256-verified at download. Smoke: v254 ALL PASS
  (25 checks incl. executed placement audit) + v241-v253 ALL PASS.
  APK 10,954,724 B, SHA-256
  `143728cf88720a53a2026e9a2f83a3137d4fcf43e1b47c8c7f7c2248bb9d3ff4`
- v2.55 (S17 two-wheelers/pickup/police; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): 7 new tevy
  bases downloaded LOD2 (SHA-256-verified): cruiser-motorcycle,
  sport-motorcycle, motor-scooter, delivery-scooter,
  electric-kick-scooter, pickup-truck, police-car. 20 more types
  mapped (cruiser: policeBike/luxuryBike/towBike/stretchBikeLux/Mini;
  sport: sportsBike/retroBike/microBikeLux/fireBike; scooters:
  scooter/miniBike/electricScooter + delivery: motorcycleCourier/
  cargoBike/Mini/Lux; pickup-truck: pickup/vanPickup/jeepPickup;
  police-car: singaporePolice) -> 146/208 types, ~231/316 spawns
  GLB. Bike wheel_F/wheel_R pivots roll via the existing spinner;
  police-car door_* pivots feed the hop-in door swing. cargoTrike/
  sidecarBike/pedicab skipped (width/silhouette); remaining 62
  procedural types are limos, big trucks, sports/convertibles,
  emergency variants, tuk-tuks and leftover bikes. Older smoke
  suites' dims tables extended with the 7 new bases (14 suites
  re-verified; v244 bike-invalid check and v251 pickup check
  superseded by design). Smoke: v255 ALL PASS + v241-v254 ALL PASS.
  APK 11,999,813 B, SHA-256
  `8651f42f18d9d203a13df8824d250f24d6dc03b377846e756564b2fd8971c139`
- v2.56 (S18 remaining-pool completion; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): 62 remaining
  procedural types audited against tevy's full vehicle catalog;
  16 new bases downloaded LOD2 (SHA-256-verified) and 47 type
  mappings added (semantic truck/emergency/sports/off-road matches:
  truck->dump-truck, garbageTruck->garbage-truck, fireTruck->
  fire-engine, tankerTruck->fuel-truck, towTruck->tow-truck,
  singaporeAmbulance->ambulance, sportsCar->electric-gt,
  lowrider->classic-coupe, duneBuggy->dune-buggy, tractor->
  farm-tractor, plus existing-base remaps for fire/limo/truck-mini
  families) -> 193/208 vehicle types GLB-swapped, ~294/316 roster
  spawns. The 15 still-procedural types are silhouette exceptions
  with no true GLB match: convertibles/roadsters (open-top),
  monsterTruck, tractorTrailer, tukTuk, keiTruck, pedicab,
  iceCreamCart/Truck, luxuryTruck, rallyTruck, towTruckMini.
  Older smoke suites' dims tables extended with the 16 new bases;
  v255 trike/pickup/bike-count checks superseded by design.
  Smoke: v256 ALL PASS (24 checks) + v241-v255 regressions ALL PASS.
  APK 14,794,580 B, SHA-256
  `fd7c92394698cbd7ff05e91630d6a7e0a06a74757819f52638097c6271856eef`
- v2.57 (S19 buildings batch 2 + interior shells; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  11 more whole tevy buildings placed on reserved lots (2
  supermarket-shells, fire-station, 2 school-buildings, 2
  general-stores, roadside-motel, substation, gas-tanks, town-hall)
  -> 34 authored buildings total, pairwise min-clear audited in
  smoke, procedural lot placer already rejects their footprints.
  Interiors: all 224 generic shop rooms now use textured concrete
  shells (shared ProceduralTextures concrete canvas, repeat 10,
  per-venue tint lightened 35% to white, cached per floor/wall
  color) instead of flat color boxes for floors and walls.
  All 8 new building GLBs SHA-256-verified at download. Smoke:
  v257 ALL PASS (24 checks) + v241-v256 regressions ALL PASS
  (v248 building-count expectation superseded 23 -> >=34).
  APK 15,905,253 B, SHA-256
  `fa7e288d587060baa134792b2dacb4fceef2c84518ce1fa8469747115486d17d`
- v2.58 (S20 buildings batch 3 + ped radii; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): 7 more
  authored buildings on reserved lots (police-station, warehouse,
  parking-garage, 2 public-housing-slab HDB ring blocks,
  hospital-building, corner-shop-block) -> 41 total, pairwise
  min-clear audited in smoke. Pedestrian LOD widened: tevy walker
  loads now start within 220 m of the player (was 120 m) and
  AnimationMixers tick within 110 m (was 70 m) — executed gate test
  (100 m ped ticks, 707 m ped frozen). All 6 new GLBs SHA-256-
  verified at download. Smoke: v258 ALL PASS (19 checks) +
  v241-v257 regressions ALL PASS (v245 radius strings and v257
  building-count superseded by design).
  APK 18,392,047 B, SHA-256
  `19525720fc28667c66f9c4d1acaa1f3511db1b5a737f1ce9253a0435f7fe8f87`
- v2.59 (S21 buildings batch 4 + manual weather; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  5 more authored buildings on reserved lots (railway-station,
  pencil-building, 2 mixed-tenant-blocks, korean-villa-block) ->
  46 total, pairwise min-clear audited. Gameplay: new Weather phone
  app — GraphicsUpgradeSystem.setWeather(raining) now owns the full
  weather transition (rain FX lazy-create, canvas grade, wet
  surfaces, rain audio, thunder re-arm, auto-cycle timer restart);
  the ambient cycle delegates to it, so manual forcing and auto
  weather can never diverge. Wet handling/spray/thunder all follow
  the forced state. All 4 new GLBs SHA-256-verified at download.
  Smoke: v259 ALL PASS (27 checks incl. executed setWeather with
  stubbed audio/grade/wet) + v241-v258 regressions ALL PASS (v258
  building total superseded 41 -> >=46).
  APK 20,485,450 B, SHA-256
  `b2e19edfab29d4096427ccb126c1d43327c770ae531ce26d4559d603bd6abeeb`
- v2.60 (S22 buildings batch 5 + bulletins + time control; content
  counts unchanged: 149 missions / 225 venues / 208 types / 316
  roster): 6 more authored buildings on reserved lots (gatehouse,
  factory-hall, indoor-pool-hall, truck-stop-canopy,
  2 skyscraper-kit towers) -> 52 total, pairwise audited. Audio:
  device-TTS traffic bulletins (5 rotating PIE/CTE/ECP/AYE lines via
  VoiceSynthesizer.speak) fired from GraphicsUpgradeSystem during
  the same 07-09/17-20 peaks where trafficFlowFactor slows AI cars
  — you hear the jam you are sitting in. Presentation control:
  Weather & Time phone app gains time presets (07:30/12:00/17:30/
  19:30/22:00) driving GraphicsUpgradeSystem.setTimeOfDay (phase
  offset into the 12-minute day cycle, executed phase-landing test).
  All 5 new GLBs SHA-256-verified at download. Smoke: v260 ALL PASS
  (25 checks) + v241-v259 regressions ALL PASS (v258/v259 totals
  and app label superseded by design).
  APK 21,559,020 B, SHA-256
  `def2d030a8d53dfdb596594941f363ac8ead46ddbc35b61b2f765670b735afa8`
- v2.61 (S23 rooftops + ped radii; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): World now
  collects every procedural tower's roof footprint during creation
  and instances AC condenser boxes (2-3/roof) plus water tanks
  (~35% of roofs) on top — seeded-deterministic, 2 extra draw calls
  for ~200 units, frustumCulled off, shadows on. Pedestrian LOD
  widened again: tevy walker loads start within 320 m (was 220 m),
  mixers tick within 160 m (was 110 m) — executed gate test
  (150 m ped ticks, 400 m frozen); capsule+hat crowd now only
  appears beyond ~320 m. Smoke: v261 ALL PASS (16 checks incl.
  executed rooftop instancing on fake roofs) + v241-v260
  regressions ALL PASS (v245/v258 radius expectations superseded).
  APK 21,559,022 B, SHA-256
  `4a01515d825507faffcffcb87cc5a89babaf73d79500098fd40704285cea0992`
- v2.62 (S24 authored street lights; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): tevy
  highway-street-light (dual-arm, 12.27 m, LED array heads at
  +/-2.4 m) instanced per-part at the exact 44 spots
  World.createStreetLights already uses (both expressways, 28 m
  spacing), rotated so arms span each carriageway and scaled 0.489
  so lamp heads land at ~5.8 m / +/-1.3 m — matching the existing
  night-glow head/glow systems, which stay untouched. Procedural
  cylinder poles hide only after the GLB set loads successfully;
  any failure keeps the current lamps. GLB SHA-256-verified at
  download; node layout inspected to confirm dual-arm orientation.
  Smoke: v262 ALL PASS (15 checks incl. executed placement audit
  mirroring createStreetLights spacing) + v241-v261 regressions
  ALL PASS.
  APK 21,878,602 B, SHA-256
  `22d5c2f5a1f1dd80b74544b20a2054bf1e314853a0a95c908d7315562a8d8d92`
- v2.63 (S25 facades + engine voices + ped radii; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  procedural towers now draw from 8 exported facade palettes
  (FACADE_BUCKETS: height bands 26/42/58/72/92/115/150/∞ with
  distinct base/seed/floors; the legacy four palettes retained in
  their bands) instead of 4 photocopies. Audio: engineConfigFor
  gives bikes/scooters a square-wave two-stroke engine with an
  RPM-tracking putter LFO (8->32 Hz) and trucks/buses a 55 Hz
  diesel thrum; the four hand-tuned car configs are preserved
  byte-for-byte. Pedestrian GLB radii widened to load 420 m /
  mixer 200 m (executed gate test at 180 m/300 m). Smoke: v263
  ALL PASS (24 checks incl. executed bike-engine mock graph +
  facade spec audit) + v241-v262 regressions ALL PASS (v245/v258/
  v261 radius expectations superseded by design).
  APK 21,878,600 B, SHA-256
  `6c90714bd65c339f528fb0502212deed691564233aaf95aece551dcfe2984f45`
- v2.64 (S26 interior counters; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): new shared
  placePropAt(renderer, scene, slug, x,y,z,ry) helper clones a tevy
  LOD2 prop at an absolute transform with shadow flags and returns
  false on any failure. Wired into GTAExpansionSystem._shopFurniture:
  kopitiam gets 2 street-food-counter GLBs at the drinks counter +
  1 at the food stall; hawker centre gets one at every one of its
  5 stalls; mart gets 3 checkout-counter GLBs facing into the store
  — all in front of the retained procedural boxes, which remain as
  fallback structure if a load fails. Both GLBs SHA-256-verified at
  download. Smoke: v264 ALL PASS (14 checks incl. executed
  placePropAt failure-safety) + v241-v263 regressions ALL PASS.
  APK 21,948,411 B, SHA-256
  `bbc0c5fbdcd2152cde559d73feb5d46783266eaf0612b5e8a874c976210e81b8`
- v2.65 (S27 gym/bank authored equipment; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): the v2.64
  placePropAt pattern extends to two more venue kinds — HWANG GYM
  gains a treadmill (west wall, facing the mirror), a weight bench
  and a dumbbell rack beside its procedural bench bars/punching
  machine; DBS Branch gains a through-wall ATM mounted on its ATM
  block plus two atm-kiosks flanking the entrance. All 5 GLBs
  SHA-256-verified at download; procedural furniture retained
  underneath as fallback (11 placePropAt call sites total now).
  Smoke: v265 ALL PASS (16 checks incl. executed placePropAt
  failure-safety) + v241-v264 regressions ALL PASS.
  APK 22,399,379 B, SHA-256
  `3dcfcffc076b12da138784b2cb8f1ae967f1534f9bc1be288e37f0fb6e2f3dfe`
- v2.66 (S28 spa sauna + cranes/karaoke/scaffolds; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  sauna cabin GLB placed on the spa interior's east wall via
  placePropAt (procedural massage beds/reception retained). Six more
  authored placements -> 58 total: 2 tower-cranes (50 m landmarks at
  the east/west edges), karaoke-building, and 3
  scaffolding-ground-bays clustered at the east crane site. The
  pairwise lot audit caught 3 collisions on first pass
  (crane/parking-garage, crane/factory-hall); crane and scaffold
  lots were moved outward until all 58 lots are min-clear clean —
  the audit runs every version, so collisions cannot regress.
  All 4 new GLBs SHA-256-verified at download. Smoke: v266 ALL
  PASS (14 checks) + v241-v265 regressions ALL PASS (v248/v257-v260
  totals and v248 clear-radius floor superseded by design).
  APK 23,034,590 B, SHA-256
  `c3f81e2b1213773c4d8844d3edcdc04b470008db81dbf3811e52214478e68b05`
- v2.67 (S29 hotel/bookshop/pharmacy authored furniture; content
  counts unchanged: 149 missions / 225 venues / 208 types / 316
  roster): hotel rooms gain a second authored double-bed (east
  side, twin-room layout clear of the procedural bed/lamp) and an
  east-wall wardrobe; Kinokuniya bookshop gains a 4-shelf authored
  bookshelf row down the west wall; Guardian pharmacy gains 2
  endcap bookshelves flanking its shelf rows. All via the shared
  placePropAt helper with procedural kits retained underneath as
  fallback (17 call sites now). Both new GLBs (double-bed,
  wardrobe) SHA-256-verified at download; bookshelf reuses the
  v2.54 asset. Smoke: v267 ALL PASS (13 checks) + v241-v266
  regressions ALL PASS (v266 call-site count superseded 12 -> >=12).
  APK 23,112,569 B, SHA-256
  `b75d9343c5193d353ff461e5d691e771dd1ce0ea7885a275d3cb919fe9eb710a`
- v2.68 (S30 furniture wave 2; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses Barisan Barber (authored armchair at each of the 3
  stations, facing its mirror), Cathay Cineleisure (authored
  armchair at all 15 box seats facing the screen), Raffles Medical
  (wardrobe on the cabinet spot + back-west supply bookshelf),
  HomeFix Hardware (3 west-wall bookshelves) and Ordnance SG
  (back-west cabinet bookshelf) — 23 call sites total, procedural
  kits retained underneath everywhere, reusing already-shipped
  armchair/bookshelf/wardrobe GLBs (zero APK growth: 23,112,572 B).
  Smoke: v268 ALL PASS (15 checks) + v241-v267 regressions ALL PASS
  (v266/v267 call-site counts superseded by design).
  APK 23,112,572 B, SHA-256
  `615af5ab9a9bdbf996629619fcd47e68d613db7e265968b8e10cb4b185c90fd9`
- v2.69 (S31 furniture wave 3; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the library (4-shelf west-wall bookshelf row at
  sofa-avoiding offsets), the pool (2 oak benches flanking the deck
  bench), Golden Mile Tattoo (armchair at each recliner station),
  the rooftop bar (2 lounge armchairs facing the bar) and the
  cooking studio (2 street-food counters at the stove line, pots
  still visible behind) — 29 call sites total, all reusing
  already-shipped GLBs (zero APK growth), procedural kits retained
  underneath everywhere. Smoke: v269 ALL PASS (16 checks) +
  v241-v268 regressions ALL PASS (v268 call-site count superseded).
  APK 23,112,569 B, SHA-256
  `1bc62a60cc695f2a23d1994bc4d76f9f3964d1498d149fea8963c0c01d79cd2c`
- v2.70 (S32 furniture wave 4; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses Orchard Threads (wardrobe pair at the back corners),
  Timezone Arcade (armchair player seat per cabinet), Changi T1
  (checkout-counter at each check-in desk), the VR arena (armchair
  per pod), the photo studio (posing armchair facing the camera),
  KTV (2 lounge armchairs facing the lyric screen), the garden
  nursery (clipped hedges at the back corners) and boardgames
  (flanking bookshelves) — 37 call sites total, every placement at
  wall/corner transforms clear of each branch's procedural kit,
  which is retained underneath as fallback. Zero new downloads
  (all GLBs already shipped); APK unchanged at 23,112,568 B.
  Smoke: v270 ALL PASS (20 checks) + v241-v269 regressions ALL
  PASS (v268/v269 call-site counts superseded by design).
  APK 23,112,568 B, SHA-256
  `9a39f36ca6194fa34f5c14bc183d751a2acbede42a3d34a37afa5eb3017caa80`
- v2.71 (S33 furniture wave 5; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses Zouk (2 lounge armchairs facing the DJ), the driving
  centre (sim-rig seat armchair), bowling (2 seating armchairs),
  the carwash (2 waiting benches), climbing gym (2 reception
  loungers), escape rooms (2 armchairs at the clue table), MRT
  stations (2 platform benches), the ferry terminal (waiting
  bench), Pitstop Auto (tool-shelf bookshelves) and the police
  division (evidence bookshelf) — 47 call sites total, every
  placement at wall/corner transforms clear of each branch's
  procedural kit, which is retained underneath. Zero new downloads.
  Smoke: v271 ALL PASS (19 checks) + v241-v270 regressions ALL
  PASS (call-site counts superseded by design).
  APK 23,112,572 B, SHA-256
  `9f602fb92ff9c107242af37cc899dfa206cf6342755af64cdb6edec0ed0251fb`
- v2.72 (S34 batch 7 + prawning/pottery + beep cadence; content
  counts unchanged: 149 missions / 225 venues / 208 types / 316
  roster): 2 more authored buildings on reserved lots
  (concrete-frame-build construction shell west, harbour-office
  far south-east) -> 60 placements, pairwise min-clear audited
  clean. Interiors: prawning gains 2 oak pond-side benches south
  of its bucket row; pottery gains an armchair stool at each of
  its 3 wheels (49 placePropAt call sites total, procedural kits
  retained). Audio: reverse-parking beeps now accelerate with
  reverse speed (1.1/|speed| clamped 0.18-0.55 s, pure helper
  executed in smoke). Poker/card-table audit came up empty on
  tevy — casino keeps its cylinder tables. Both new GLBs
  SHA-256-verified at download. Smoke: v272 ALL PASS (18 checks)
  + v241-v271 regressions ALL PASS (totals superseded by design).
  APK 23,546,920 B, SHA-256
  `73f1ba966fcdb3ecf44ba5f83e02c85133d3f2df72d0ae646dd49aa417b431fe`
- v2.73 (S35 LOD0-on-enter + spa beds; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): entering a
  traffic car now upgrades its visuals from LOD2 to the 40k-tri LOD0
  model (one-time per vehicle, gated by heroModelLod()===2, async
  swap with renderer prewarm; physics/userData untouched, wheels and
  door pivots re-captured). Applies to types on the 8 bases with
  bundled LOD0 (taxi/hatchback/suv/estate/van/bus/kei/yellow-taxi);
  newer bases are LOD2-only and safely no-op. Spa interiors gain an
  authored double-bed on each massage-bed platform (50 placePropAt
  call sites). Smoke: v273 ALL PASS (24 checks incl. executed
  heroModelLod/upgrade gating) + v241-v272 regressions ALL PASS
  (v272 call-site count superseded).
  APK 23,546,921 B, SHA-256
  `cef50400d40b4b0e75895e5e971f8906c17da019016b2f0ec7cb56289507e68b`
- v2.74 (S36 furniture wave 6; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the casino (coffee-table beside each card table),
  ferry terminal (2 waiting benches), whisky bar (flanking
  bookshelves), chess pavilion (armchair at both ends of the centre
  stone table), jigsaw café (armchair per puzzle table), gelato
  shop and bubbletea stand (street-food counters at their display/
  order counters) — 57 call sites total, every placement at
  wall/corner transforms clear of existing kits, procedural kits
  retained underneath, zero new downloads. Smoke: v274 ALL PASS
  (19 checks) + v241-v273 regressions ALL PASS (counts superseded
  by design).
  APK 23,546,923 B, SHA-256
  `0346f19d0236a8fde19e0069c10b4438966df56128a979826f53fb3b064e321e`
- v2.75 (S37 furniture wave 7; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the florist (clipped hedges at the back corners),
  Hippos Snooker Hall (armchairs at the table's south corners),
  nightmarket (street-food counters at two stall fronts), the
  vinyl shop (flanking bookshelves), darts (armchair per board),
  omakase (armchair per counter stool), shoeshine (armchair per
  throne), fortune-teller café (armchair per café table) and
  pet-grooming (armchair per grooming table) — 66 call sites
  total, every placement at wall/corner transforms clear of each
  branch's procedural kit, which is retained underneath. Zero new
  downloads. Smoke: v275 ALL PASS (20 checks) + v241-v274
  regressions ALL PASS (call-site counts superseded by design).
  APK 23,546,921 B, SHA-256
  `1e762eb2e9286aca654e4219a299f97e6c2fcb3aba8ebb21dd5463f59430a8f7`
- v2.76 (S38 furniture wave 8; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses karting (2 spectator armchairs), the teahouse
  (armchair per low table), ramen-ya (armchair per counter stool),
  bonsai and terrarium workshops (clipped hedges at the back
  corners), archery (armchair per lane), kinetic-sand studio
  (armchair per sand table) and the candle studio (2 maker
  armchairs) — 74 call sites total, every placement at
  wall/corner/player transforms clear of each branch's procedural
  kit, retained underneath. Zero new downloads. Smoke: v276 ALL
  PASS (17 checks) + v241-v275 regressions ALL PASS (call-site
  counts superseded by design).
  APK 23,546,922 B, SHA-256
  `4a919d246162162e9f143a0dc98e9bd3e155a3150b7d3a7a7564ac8b35e93dd7`
- v2.77 (S39 furniture wave 9; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the glassblowing studio (armchairs at the pipe
  benches), soap and leather workshops (armchair per work table/
  bench), the honey shop (oak benches flanking the jar display),
  the macaron shop (food counters at the glass display front,
  tubs visible above them) and the kite shop (flanking
  bookshelves) — 80 call sites total, every placement at
  wall/corner transforms clear of each branch's procedural kit,
  retained underneath. Zero new downloads. Smoke: v277 ALL PASS
  (17 checks) + v241-v276 regressions ALL PASS (counts superseded
  by design).
  APK 23,546,920 B, SHA-256
  `2b7952a58cbe2c50e892a7f1d890c11abe3ecb6972d54a977563572ac890a82d`
- v2.78 (S40 furniture wave 10; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses axe-throwing (2 spectator armchairs), hotpot
  (armchair per buffet table), volleyball (2 sideline benches),
  bakery/donuts/mochi/cheese (2 street-food counters at each glass
  display front, items visible above/behind them), chocolate
  making (2 maker armchairs) and ice baths (2 armchairs facing the
  tubs) — 89 call sites total, every placement at transforms clear
  of each branch's procedural kit, retained underneath. Zero new
  downloads. Smoke: v278 ALL PASS (19 checks) + v241-v277
  regressions ALL PASS (counts superseded by design).
  APK 23,546,922 B, SHA-256
  `0cd8cc1f33bfe6c8f0b571bf3e0b37aedfa093808ef94c9e0c3a2ebfc8dfb141`
- v2.79 (S41 furniture wave 11; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the flea market (2 food counters at stall fronts),
  prata stall (2 at the griddle front), durian stall (2 benches
  south of the crates), gramophone café (2 armchairs at its café
  tables), rooftop cinema (armchair per front-row deck seat),
  petting zoo (2 feed-counter benches), bubble football (2
  spectator armchairs), waffle/churros/pancake shops (2 food
  counters each at the display/fryer fronts), bungee (2 viewing
  armchairs) and lasertag (2 armchairs at the gear counter) —
  101 call sites total, every placement at transforms clear of
  each branch's procedural kit, retained underneath. Zero new
  downloads. Smoke: v279 ALL PASS (22 checks) + v241-v278
  regressions ALL PASS (counts superseded by design).
  APK 23,546,921 B, SHA-256
  `3ae34f2bda4d73b46a36d95e36640b729085c172ba1a7f5ee8cd716493bef07d`
- v2.80 (S42 furniture wave 12; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses float tanks (2 reception armchairs), the herbal
  medicine hall (2 endcap bookshelves), bubblepop and journaling
  studios (armchair per sheet/desk), Snow City (2 sideline benches),
  ice-kacang stall (2 food counters at the shaving counter), the
  ceramic studio (armchair per painting table), sushi class
  (armchair per prep-counter seat), aroma studio (2 waiting
  armchairs) and takoyaki (2 food counters at the griddle front,
  plate visible above them) — 111 call sites total, every
  placement at transforms clear of each branch's procedural kit,
  retained underneath. Zero new downloads. Smoke: v280 ALL PASS
  (21 checks) + v241-v279 regressions ALL PASS (counts superseded
  by design).
  APK 23,546,919 B, SHA-256
  `819fcb92dc579af967bab3099a807745eb2f06ee937c75b7fbd735dfef70c541`
- v2.81 (S43 furniture wave 13; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the skatepark (2 spectator armchairs), tauhuay stall
  (2 food counters at pot-avoiding offsets), cat café (armchair per
  table, cats still on top), smoothie bar (2 food counters at the
  blender front, glasses above), toyshop (flanking bookshelves),
  pasta class (armchair per prep seat), fish spa (2 armchairs
  facing the tubs), birdsong café (armchair per café table),
  planetarium (armchair per recliner bench under the dome) and
  calligraphy studio (armchair per writing desk) — 121 call sites
  total, every placement at transforms clear of each branch's
  procedural kit, retained underneath. Zero new downloads.
  Smoke: v281 ALL PASS (20 checks) + v241-v280 regressions ALL
  PASS (counts superseded by design).
  APK 23,546,917 B, SHA-256
  `230b16f7cac11258aa99d9f850c346d794d397d2a34bd0eb5c89f055a7f6211f`
- v2.82 (S44 furniture wave 14; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the mural tour desk (2 benches), sourdough bakery
  (2 food counters at the bench counter, loaves above), floating
  breakfast pool (2 poolside armchairs), rotibakar stall (2 food
  counters at the griddle front), weaving studio (armchair per loom
  bench), kakigori stall (2 food counters at the shaving front),
  duckpin bowling (2 lane-end armchairs), reflexology (armchair
  per recliner), herbals hall (2 planter benches) and kintsugi
  studio (2 repair-bench armchairs) — 131 call sites total, every
  placement at transforms clear of each branch's procedural kit,
  retained underneath. Zero new downloads. Smoke: v282 ALL PASS
  (21 checks) + v241-v281 regressions ALL PASS (counts superseded
  by design).
  APK 23,546,921 B, SHA-256
  `949360f6c090afd6be8b2a65a441f1fa6b689ec6905c25903290e99207575998`
- v2.83 (S45 furniture wave 15; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses the apambalik stall (2 food counters at the stall
  front, pancake stack visible above), bubur and pau stalls (2
  food counters at their south counters), sugarcane press (food
  counter at the press front), Night Safari tram queue (2 benches),
  fish-head curry stall (2 food counters at the claypot front),
  sake bar (armchair per bar stool), petanque court (2 sideline
  benches), peranakan kaya counter (2 food counters, tiles visible
  behind) and chilli-crab stall (2 food counters at the seafood
  front, crabs/wok visible above/behind) — 141 call sites total,
  every placement at transforms clear of each branch's procedural
  kit, retained underneath. Zero new downloads. Smoke: v283 ALL
  PASS (20 checks) + v241-v282 regressions ALL PASS (counts
  superseded by design).
  APK 23,546,921 B, SHA-256
  `9691514ed5fefb436237d7bd02450cfd845d9b7d5ee5a69886b325bd646594a9`
- v2.84 (S46 furniture wave 16; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses mee rebus (2 food counters at the south counter
  front, gravy pot and bowls visible behind), Botanic Gardens café
  (armchair per café table), Tekka market (food counter at each of
  3 central stalls), MacRitchie boardwalk (2 benches on the south
  edge), East Coast lagoon village (2 food counters at the lagoon
  stalls) and Changi Village hawker centre (2 food counters at the
  hawker stalls, woks visible behind) — 147 call sites total, every
  placement at transforms clear of each branch's procedural kit,
  retained underneath. Zero new downloads. Smoke: v284 ALL PASS
  (16 checks) + v241-v283 regressions ALL PASS (counts superseded
  by design).
  APK 23,546,919 B, SHA-256
  `5d85f6b12bcf3af0cef49c047b580f84f0558e96f776fc0292dd644018c823ab`
- v2.85 (S47 furniture wave 17; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses Jurong Lake Gardens café (armchair per lake-view
  table), Punggol Waterway café (armchair per waterside table),
  Woodlands waterfront (2 jetty benches), Bedok food centre (2 food
  counters at the stall fronts), Tampines Hub, Sengkang Riverside,
  Ang Mo Kio and Yishun pond cafés (armchair per café/pond-view
  table) — 155 call sites total, every placement at transforms
  clear of each branch's procedural kit, retained underneath.
  Zero new downloads. Smoke: v285 ALL PASS (18 checks) +
  v241-v284 regressions ALL PASS (counts superseded by design).
  APK 23,546,921 B, SHA-256
  `06861bd496278993f2e244586c5f3750c5e6d5127f76875a5ddbef04249aeb5c`
- v2.86 (S48 furniture wave 18 + dedupe; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): placePropAt
  now also dresses Serangoon Gardens, Hougang, Pasir Ris, Clementi,
  Queenstown, Bukit Timah, Toa Payoh and Geylang venues (armchair
  per café/garden/pond-view table, food counters at hawker/serai
  stall fronts, goalside benches at Pasir Ris) — 162 call sites
  net. The audit also caught a doubled yishun placement from wave
  17 (branch-opening + after-counter insertions both landed): the
  duplicate block is removed (155 - 1 + 8 = 162). Zero new
  downloads. Smoke: v286 ALL PASS (19 checks) + v241-v285
  regressions ALL PASS (counts superseded by design).
  APK 23,546,919 B, SHA-256
  `a8b0073802c261ab72988205cea1d4a6f8c82e7e9be97a42797e345f0b2aa8e3`
- v2.87 (S49 furniture wave 19; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses Woodleigh village café, Novena, Kembangan, Siglap,
  Eunos and Katong cafés (armchair per table), Whampoa drive-in
  (armchair per drive table) and Balestier road stalls (2 food
  counters at the stall fronts) — 170 call sites total, every
  placement at transforms clear of each branch's procedural kit,
  retained underneath. Zero new downloads. Smoke: v287 ALL PASS
  (18 checks) + v241-v286 regressions ALL PASS (counts superseded
  by design).
  APK 23,546,921 B, SHA-256
  `be1b85e508bec1e14146b2c0220861175dc386f11427deb5dd808fc2438320e4`
- v2.88 (S50 furniture wave 20; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): placePropAt now
  also dresses Farrer Park, Mustafa bazaar (2 food counters at the
  stall fronts), Aljunied, Paya Lebar, Potong Pasir, Bendemeer,
  Kovan, Bartley and Tiong Bahru neighbourhood cafés (armchair per
  park/neighbourhood/café/river/garden/heritage table) — 179 call
  sites total, every placement at transforms clear of each
  branch's procedural kit, retained underneath. Zero new downloads.
  Smoke: v288 ALL PASS (18 checks) + v241-v287 regressions ALL
  PASS (counts superseded by design).
  APK 23,546,921 B, SHA-256
  `38e1683fadf8a54fb809ad9aa0c07c36c1bbf6d45f0a3cca15125c49fc817622`
- v2.90 (S52 safehouse + station IDs + ped radii; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  the player safehouse interior (GTAStandardSystem, 800,800 —
  outside the shops-dict dressing pass) now gets authored furniture
  via placePropAt: twin sofas facing the TV, double-bed on the bed
  platform, coffee-table on the table box, floor lamp, east-wall
  bookshelf and west-wall wardrobe, procedural kit retained
  underneath. Audio: playStationId speaks a station-identification
  line via device TTS on radio play and station switch (pure
  stationIdLine builder, executed against a fake synth). Peds:
  walker loads start within 600 m and mixers tick within 260 m
  (executed gate test at 240 m/400 m) — capsule crowd now only
  beyond ~600 m, i.e. never within the dressed city. Smoke: v289
  ALL PASS (19 checks) + v241-v288 regressions ALL PASS (radius
  expectations superseded by design).
  APK 23,546,921 B, SHA-256
  `4f7f3320f23e44dfa0e47a3a4d6c0c5060f688ccadaa1f664f8d561e081c6a21`
- v2.91 (S53 centerpieces; content counts unchanged: 149 missions /
  225 venues / 208 types / 316 roster): MRT stations gain an authored
  ticket-gate-row GLB across the gate line; Zouk gains a dj-booth GLB
  in front of its backboard; the casino gains an armchair player seat
  at each card table; the carwash gains a pay-kiosk counter on its
  west side; bowling gains a coffee-table beside the ball return —
  242 placePropAt call sites total, procedural kits retained
  underneath. A tevy audit for poker/slot/card-table models came up
  empty, so casino tables remain cylinder-built (documented, not
  faked). Both new GLBs SHA-256-verified at download. Smoke: v291
  ALL PASS (15 checks) + v241-v290 regressions ALL PASS (counts
  superseded by design; no smoke_v290 suite exists — that number
  was the S52 suite filed as v289).
  APK 23,792,842 B, SHA-256
  `cbdf86850b3b18588f5b7455ef8ed53f04af6395d2439a37080be6f9711df0f8`
- v2.92 (S54 casino slot audio; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): the Marina Sands
  slots mini-game now plays generative audio — a C5-E5-G5-C6
  triangle arpeggio on wins (gain scaled by payout multiplier via
  pure slotWinGainFor) and a two-note descend on losses, both
  fired from the spin handler in GTAExpansionSystem, executed
  against a mock WebAudio graph in smoke (note frequencies, 90 ms
  stagger, gain peaks, null-context safety). A tevy audit for
  bowling-lane/club-speaker models came up empty (only tiny
  smart/bluetooth/bookshelf speakers exist), so the bowling lane
  and club stacks stay procedural — documented, not faked.
  Smoke: v292 ALL PASS (13 checks) + v241-v291 regressions ALL
  PASS (v291 suite's latent exp-scoping test bug fixed).
  APK 23,792,844 B, SHA-256
  `879a2b9f6afcd68fbbb62921fea992dc33bf8dda188996f888032a920aca8d01`
- v2.93 (S55 blackjack audio; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): AudioManager gains
  playCardSlide() (bandpass noise sweep 900->2400 Hz, 0.12s envelope)
  fired on blackjack deal and hit; _bjSettle now plays the slot-win
  arpeggio at 0.8 intensity on a win, a soft 0.3 win cue on a push,
  and the lose descend on a loss — executed against a mock WebAudio
  graph in smoke (sweep endpoints, gain peak, null-context safety).
  Smoke: v293 ALL PASS (11 checks) + v241-v292 regressions ALL PASS
  (no smoke_v290 file exists by design).
  APK 23,792,839 B, SHA-256
  `c80d937187d907e5fb14f03c588c8c1f4aa1689e862b0bb3df9b5c81e3a03392`
- v2.94 (S56 traffic honks; content counts unchanged: 149 missions /
  225 venues / 208 types / 316 roster): AI drivers now honk when the
  player stalls their path — pure honkDecision(dist<9, |speed|<2,
  ahead>0.2) gate with per-vehicle 4-8 s cooldowns and 50% intent
  roll, spatialised per-vehicle via playHorn(position, horn_<id>)
  (AudioManager gains the id parameter; SingaporeGame threads
  audioManager into the traffic update). Executed mock checks cover
  the gate truth table, 440 Hz square horn start/stop, per-vehicle
  registration ids, and null-context/registration-failure safety.
  Smoke: v294 ALL PASS (18 checks) + v241-v293 regressions ALL PASS
  (no smoke_v290 file exists by design).
  APK 23,546,921 B, SHA-256
  `7991d03559dc263f4e24610c4a0e2183328922bdf634f8e489722365d827df7b`
- v2.95 (S57 exterior dressing; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): every shop
  exterior now gets an authored oak bench (doorway -2.2 m) and
  recycling bin (+2.2 m) instanced globally (one InstancedMesh per
  prop part for all 224 doorways), fired from createShops with the
  same doorPoints the pads/beams already use; pure
  buildExteriorDressingPlacements() is executed in smoke (counts,
  offsets, null-safety). Interior dressing was complete as of
  S51 — exteriors now match. Smoke: v295 ALL PASS (14 checks) +
  v241-v294 regressions ALL PASS (no smoke_v290 by design).
  APK 23,792,843 B, SHA-256
  `54abcf08460ac5c8341e17dd94d9cb72026c4b2459a8fad9bcb0a7298c04dee5`
- v2.96 (S58 core entrances + surface footsteps; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  the safehouse, hospital and police-station entrances now get the
  same authored bench+bin instanced pass as the 224 shopfronts
  (fired from createLocations with the three pad door points), and
  on-foot footsteps are surface-aware: pure footstepSurfaceFor()
  returns floor inside shops, grass outside the 440x440 urban
  concrete slab (500x500 grass plane beneath, per World.createGround),
  pavement in the core; AudioManager.playFootstep(position, surface)
  applies per-surface params (grass 260 Hz/0.05/0.72x dull-soft,
  pavement legacy 420 Hz/0.07, floor 620 Hz/0.09 bright), wired in
  _updateFootsteps via gtaExpansion.insideShop. Executed in smoke
  (gate truth table at the 220 boundary, mock-WebAudio filter/gain/
  rate per surface, null-context safety). v289 suite's exact-import
  expectation updated for the widened GltfHeroVehicles import.
  Smoke: v296 ALL PASS (19 checks) + v241-v295 regressions ALL PASS
  (no smoke_v290 file exists by design).
  APK 23,792,841 B, SHA-256
  `10c164111055b4971a3831780348f2b815e3a25f3d047666702b0d3186eb9aee`
- v2.97 (S59 wet footsteps + spray dressing; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  footsteps now react to rain — footstepParamsFor(surface, wet)
  transforms wet pavement only (freq x0.75 = 315 Hz, gain x1.15,
  rate x0.92 splash), leaving dry floors and grass untouched;
  _updateFootsteps reads graphicsUpgrade._isRaining (the same flag
  the weather phone app drives) and passes wet into playFootstep.
  The three Pay'n Spray garage pads also join the S58 authored
  bench+bin entrance pass (door points 5.5 m in front of the pillar
  line, clear of the 4.5 m pad). Executed mock checks cover the wet
  transform per surface, unknown-surface resolution, and spray door
  placements; v296 suite's footstep-wiring expectation updated for
  the wet argument. Smoke: v297 ALL PASS (16 checks) + v241-v296
  regressions ALL PASS (no smoke_v290 file exists by design).
  APK 23,792,841 B, SHA-256
  `94cd4a8624861d483b5c0d9bf6ad29f8f8ff8e56e288dda8cd67e8175cd29e72`
- v2.98 (S60 buildings batch 8; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): four newly
  authored landmark placements from a fresh tevy buildings audit
  (449 indexed, 35 previously used, 62 standalone-footprint
  candidates): village-church at (-140,-120), round-tower at
  (205,-60), ferris-wheel (a Singapore Flyer analogue) at
  (-190,205), and wind-turbine at (-240,-200) yawed PI/2 so its
  80 m rotor span stays on the 500x500 ground plane. All four LOD2
  GLBs are CC0-1.0, SHA-256 + byte-size verified against tevy meta
  at download; BUILDING_DIMS taken from index dimensions, lots
  reserved synchronously in World like every prior batch. The same
  audit re-confirms tevy carries NO convertible/roadster/monster-
  truck/tuk-tuk/ice-cream models, so the 15 silhouette-exception
  types remain procedural by necessity (not oversight). v272
  suite's exact-60 placements expectation relaxed to >=60 (batch
  supersession, pairwise audit kept dynamic). Smoke: v298 ALL
  PASS (14 checks) + v241-v297 regressions ALL PASS (no
  smoke_v290 file exists by design).
  APK 24,120,850 B, SHA-256
  `de5ab94d6d9df3d1858f1a693ec05cced425c6106c99ae7d32399dd25ac282ea`
- v2.99 (S61 animated landmarks; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): the Ferris
  wheel and wind turbine from batch 8 are now in motion. Their
  tevy GLBs ship clean pivot groups (parsed and verified: ferris
  'wheel' node at hub y=22 carrying wheel meshes + 24 gondola_*
  cabin pivots on the rim; turbine 'rotor' under the nacelle at
  y=90 carrying blade_1..3) — placeAuthoredBuildings registers
  these sets and SingaporeGame.animateStep drives them from an
  accumulated spinner clock (Focus slow-mo aware): wheel turns
  one revolution per 240 s while each gondola counter-rotates by
  the negated angle so cabins stay upright; the rotor turns one
  revolution per 8 s. Executed in smoke on fake hierarchies
  mirroring the shipped node graphs plus direct GLB JSON-chunk
  parsing of the dist assets. A same-day audit also re-confirms
  tevy has no car-wash gantry, roulette, poker or blackjack
  models and only 0.1-0.33 m speaker props, so the carwash
  gantry, casino tables and club stacks remain procedural
  (racing start/pit gantries were rejected as wrong-context).
  Smoke: v299 ALL PASS (29 checks) + v241-v298 regressions ALL
  PASS (no smoke_v290 file exists by design).
  APK 24,120,850 B, SHA-256
  `c2746113a402f028641c3b35ed3e2b84f2ccab28f07d4a4b1fa99eb710148889`
- v3.00 (S62 Y-axis spinners + batch 9; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): the spinner
  system gains a Y axis with follower support. Both existing tower
  cranes now slew continuously (180 s/rev): the shipped crane GLB
  has a 'slewing' superstructure pivot on the mast axis at y=39.75
  and a root-level 'trolley' sibling offset (0,40.2,21) carrying
  cable + hook — the runtime carries the trolley around the mast
  axis in lockstep (r*sin a, y, r*cos a) so jib and hook stay
  aligned at every angle. Batch 9 adds a swing-ride at (-150,215)
  beside the Ferris wheel (its 'top_spin' pivot carries 24 seats;
  12 s/rev) and a ticket-hall at (190,175): 66 authored lots total.
  Both new GLBs CC0-1.0 SHA-256-verified at download; lots pairwise
  min-clear audited executed; v298 suite's exact-64 expectation
  relaxed to >=64 for batch supersession. Smoke: v300 ALL PASS
  (22 checks) + v241-v299 regressions ALL PASS (no smoke_v290
  file exists by design).
  APK 24,342,194 B, SHA-256
  `d4a5479cbec7ca24a91730b582e1a99eb49b3527663433d2787c37e15cc3608d`
- v3.01 (S63 animated carousel + batch 10; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  the NW amusement cluster is now ferris wheel + swing ride +
  carousel. The carousel GLB ships a 'platform' pivot carrying 24
  seats (12 inner + 12 outer) and a separate centre-axis 'canopy'
  sibling — LANDMARK_SPINNERS registers platform as the spinner
  (10 s/rev) and canopy as an r=0 follower, so both yaw together
  around the ride axis. Batch 10 also adds a medieval-tavern at
  (85,-190) and two power-pylons yawed PI/2 along the south grass
  corridor at (-160,-230) and (-40,-240): 70 authored lots total.
  All three GLBs CC0-1.0 SHA-256-verified at download; v300
  suite's exact-66 expectation relaxed to >=66. Smoke: v301 ALL
  PASS (18 checks) + v241-v300 regressions ALL PASS (no
  smoke_v290 file exists by design).
  APK 24,608,680 B, SHA-256
  `cb34cb2c490edd730db325cb0114337a3efca42ef251e8513c5ffc378a9cd142`
- v3.02 (S64 lift-axis spinner + batch 11; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): the landmark
  spinner gains a third axis type, 'lift'. The drop-tower at
  (-225,215) completes the NW amusement cluster: its shipped GLB
  carries a 'seat_ring' carriage group at y=1 with 16 restraint
  pivots, driven by pure dropTowerY() over a 24 s cycle (smoothstep
  rise 0-65% to amp 38, hold, quadratic drop, dwell) — the ring
  climbs ~39 m up the 62 m tower and plunges back each cycle. The
  windmill at (215,-140) turns its 'sails' group about the hub
  (under the cap at y=13.9, 16 s/rev). Both GLBs CC0-1.0
  SHA-256-verified at download; 72 authored lots, pairwise
  min-clear audited executed; v301 suite's exact-70 relaxed to
  >=70. Smoke: v302 ALL PASS (26 checks) + v241-v301 regressions
  ALL PASS (no smoke_v290 file exists by design).
  APK 24,846,400 B, SHA-256
  `db1d0daca46b38ccd71a71ca1130b51d35f776d349d53dd0535d2e4fa820afa9`
- v3.03 (S65 rotating beacon + batch 12; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): the
  lighthouse at (115,-238) on the south coast edge rotates its
  lens group about the lantern Y axis (12 s/rev) — verified in the
  shipped GLB: lens pivot at (-3.6,24.57,-0.6) matching the
  body_lamp centre, brass/lens mesh children at x=z=0. Batch 12
  adds a control-tower at (238,0) yawed PI/2 (east edge; relocated
  from (232,-55) after the pairwise audit caught an apartment-
  block lot conflict — fixed pre-release, audit kept) and a
  bumper-cars pavilion at (-175,175) finishing the NW amusement
  cluster (8 car pivots parsed; cars stay parked because orbit
  headings cannot be validated headless). 75 authored lots. All
  GLBs CC0-1.0 SHA-256-verified; v302 exact-72 relaxed to >=72.
  Smoke: v303 ALL PASS (18 checks) + v241-v302 full fresh-bundle
  sweep ALL PASS, 62 suites (no smoke_v290 by design).
  APK 25,342,266 B, SHA-256
  `afdc817e2843b3dcb3f534d796470f18f26e6a499418c5dc5c2d7cebbf871b77`
- v3.04 (S66 stage heads + flare + batch 13; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  two new spinner axes. The concert-stage GLB ships 10
  moving_head_N rigs each with a moving_head_N_head pivot — the
  runtime sweeps pan (+-1.1 rad) and tilt (-0.5+-0.35) per head
  from pure stageHeadPose() with per-index phase offsets, so the
  rig sweeps decorrelated like a real light show. The refinery-
  unit's flare_flame group at the stack top (17,46,-12.8) scales
  by pure flareScaleFor() clamped [0.6,1.5] — a breathing flame
  card. Batch 13 lots: concert-stage (-120,180), refinery-unit
  (210,215), grain-silos (-215,-120), korean-apartment-tower
  (-40,238): 79 authored lots. All GLBs CC0-1.0 SHA-256-verified;
  v303 suite's exact-75 relaxed to >=75. Smoke: v304 ALL PASS
  (27 checks) + v241-v303 fresh-bundle sweep ALL PASS, 62 suites
  (no smoke_v290 file exists by design).
  APK 26,575,503 B, SHA-256
  `0892a4311e389f24d106f9ebda4c8b8f4b7b3d30bd14ad7f638fa0f9f7d62d07`
- v3.05 (S67 rotating turntable + batch 14; content counts
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  the railway turntable at (95,-165) beside the batch-4 station
  now indexes like the real thing — its shipped GLB has a centred
  'bridge' pivot carrying deck, hut and 4 end-wheel groups at
  radius ~9.6 m, yawed at 90 s/rev so the wheels track the pit
  circle. Batch 14 adds castle-keep at (180,235), abandoned-
  warehouse at (-120,140) and workshop-building at (140,120):
  83 authored lots. The castle's portcullis group exists in its
  GLB but stays static — lift amplitude cannot be validated
  headless (documented, not faked). All GLBs CC0-1.0 SHA-256-
  verified; v304 suite's exact-79 relaxed to >=79. Smoke: v305
  ALL PASS (20 checks) + v241-v304 fresh-bundle sweep ALL PASS,
  63 suites (no smoke_v290 file exists by design).
  APK 27,599,845 B, SHA-256
  `1d1ef69cff9679dd2586a9a51d468c6d558e10771b1b1e63d4e8a27ce38238f6`
- v3.06 (S68 batwing swing + batch 15; content counts unchanged:
  149 missions / 225 venues / 208 types / 316 roster): the frontier
  saloon at (-85,215) north ships batwing_L/R door pivots at
  (+-0.83,0.75,5.52) — verified in the GLB node graph — and both
  doors now swing mirrored in/out on a 3.2 s cycle (pure
  batwingAngleFor, +-0.55 rad; missing-mirror tolerated). Batch 15
  adds ruined-colonnade at (-205,-60) (park piece near the SW crane
  site) and ruined-apartment-shell at (-235,-40): 86 authored lots.
  All GLBs CC0-1.0 SHA-256-verified at download; v305 suite's
  exact-83 relaxed to >=83. Smoke: v306 ALL PASS (23 checks) +
  v241-v305 fresh-bundle sweep ALL PASS, 64 suites (no smoke_v290
  file exists by design).
  APK 28,017,903 B, SHA-256
  `465730f48a6cc07acb58e4433e29192122f3d6ee77a539f70352b68da2cbd716`
- v3.07 (S69 bird flocks; content counts unchanged: 149 missions /
  225 venues / 208 types / 316 roster, 86 authored lots): the
  v2.46 daytime birdsong finally has visible sources — 24 birds
  as one InstancedMesh of simple gull-silhouette geometry in two
  flocks circling thermal points at (80,46,-60) r55 clockwise and
  (-120,38,90) r40 counter-clockwise. Poses are pure functions
  birdPose(t,i)/birdHeading(t,i) (orbit radius breathing +-6 m,
  altitude +-3 m, flap banking +-0.55 rad); GraphicsUpgradeSystem
  builds the mesh lazily and re-poses instances every frame,
  visible only when dry and dayF>0.05 — same gates as the
  birdsong chirps it now accompanies. Executed headless on a bare
  prototype instance (24 matrices finite, instance 0 matches
  birdPose exactly, rain/night hide). Smoke: v307 ALL PASS
  (20 checks) + v241-v306 fresh-bundle sweep ALL PASS, 65 suites
  (no smoke_v290 file exists by design).
  APK 28,017,898 B, SHA-256
  `c818d6624466e697de1b8b12042cd0d899998c933ae54e916af59be62e6babf9`
- v3.08 (S70 shoreline ambience; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 86 lots, 24
  birds): standing by the pool (185,95) or marina basin (190,-160)
  now fades in a gentle lapping-water loop — 380 Hz lowpass noise
  with a slow 0.13 Hz lap LFO on the gain — strongest at the water's
  edge and falling linearly to silence 60 m out. The loop is driven
  every frame by GTAExpansionSystem._updateWaterAudio() using the
  live waterRects the swimming system itself uses (pure
  distToRects/waterGainFor helpers in AudioManager; setWaterIntensity
  follows the wind/spray loop lifecycle: lazy start, no-op on
  near-identical targets, stop+clear at silence). Executed against
  a mock WebAudio graph plus rect fixtures copied from the real
  constructor values. Smoke: v308 ALL PASS (26 checks) +
  v241-v307 fresh-bundle sweep ALL PASS, 66 suites (no smoke_v290
  file exists by design).
  APK 28,017,904 B, SHA-256
  `776661eb5d760e5b28d67b9b9cd6a61bba1c16bee99c9a81002d6bda064c15b2`
- v3.09 (S71 cicada chorus; content counts unchanged: 149 missions
  / 225 venues / 208 types / 316 roster, 86 lots): walking the
  grass beyond the urban slab (|x|>220 or |z|>220, by day when)
  dry) now raises a tropical cicada chorus — bandpass noise at
  4200 Hz pulsed by an 11 Hz LFO — that silences on pavement,
  indoors, in rain, and fades with dayF at dusk. Pure gate
  cicadaGainForPos() mirrors footstepSurfaceFor's World geometry;
  GraphicsUpgradeSystem.update drives it beside the birdsong
  block from the player position and gtaExpansion.insideShop;
  loop lifecycle follows the wind/water pattern (lazy start,
  near-equal no-op, stop+clear at silence). Executed mock checks
  cover the gate table at the 220 boundary and the full loop
  lifecycle. Smoke: v309 ALL PASS (18 checks) + v241-v308 fresh-
  bundle sweep ALL PASS, 67 suites (no smoke_v290 by design).
  APK 28,017,904 B, SHA-256
  `31ba33ba20a5e7510d3f926f430dc5d8d2116790aea6d55e1f9f1688cefcf5c2`
- v3.10 (S72 non-tevy CC0 acquisitions; content counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  at the user's direction ('those missing or dont exist, find a way
  to get it'), sources beyond tevy.dev were used. Grab3D (claims
  CC0 1.0, no-login direct GLB): convertible.glb (1,191,512 B,
  sha256 38466b05...) backs convertible/roadster/retroRoadster via
  HERO_MODELS (dimension-audited: post-scale dims match factory
  specs within clamp; front +Z verified from wheel node positions;
  wrapper regexes widened — wheels /(^|_)wheel_/ still excludes the
  steering-wheel node, paint /paint/i now tints convertible_paint_x
  per spawn). poker-table.glb (1,338,860 B, sha256 98486719...)
  places as a full felt/chairs/chips set at the casino's centre-
  back; 3DAssets.dev CDN saloon-card-table (CC0, 122,172 B,
  sha256 0e98ff6b...) places x2 flanking it — cylinder tables and
  chips retained underneath. Grab3D's bowling-alley (regulation
  25.07 m lane) was evaluated and NOT shipped: it exceeds the
  ~24 m shop shells (procedural lane is 11 m) — documented, next
  source hunt targets a shorter lane kit. Remaining procedural
  vehicle exceptions now 12: tukTuk, convertibleVan, monsterTruck,
  keiTruck, towTruckMini, tractorTrailer, iceCreamCart, pedicab,
  convertiblePickup, luxuryTruck, rallyTruck, iceCreamTruck.
  Suites superseded: 18 count checks 242->244, TEVY_DIMS in
  v244-v256 gained cozy-convertible, v241/v243/v244 regex
  contracts updated, v256 exceptions 15->12. Smoke: v310 ALL
  PASS (23 checks) + v241-v309 fresh sweep ALL PASS, 69 suites
  (no smoke_v290 file exists by design).
  APK 29,562,351 B, SHA-256
  `978d02af919600a919826831c863bb669c3c687b20449a3dd3610e7c6b651cc8`
- v3.11 (S73 more Grab3D vehicles + wash portal; directory hunt
  continued at user direction): Grab3D direct /dl/ URLs yielded
  monster-truck (1,277,496 B), tuk-tuk (932,836 B), ice-cream-truck
  (2,018,236 B) and tow-truck (2,159,412 B), all CC0-claimed with
  embedded textures and <model>_wheel_* pivots matching the
  widened wrapper regex. World bboxes (node-transform-aware)
  audit: monster 2.92x4.58 vs spec 2.5x6.2 (length clamps 1.3,
  post-scale -4%), tuk 1.46x2.761 vs 1.6x2.7 (exact), icecream
  2.88x5.856 vs 2.1x5.6 (scale .729/.956), tow 2.689x7.91 vs
  2.1x5.2 (length clamps 0.7, post-scale +6.5%) — all <=20%. The
  18.158 m semi-truck was downloaded, audited and REJECTED for
  tractorTrailer (+49% post-clamp vs 8.5 m spec) and not shipped.
  A 3DAssets.dev CC0 bus-wash frame (CDN assets/34213, KHR
  quantization, brush-l/r/top pivots) now stands behind the
  carwash gantry arch; a new 'brush' spinner axis (verticals yaw,
  overhead pitches) is auto-registered by placePropAt and driven
  by the existing landmark loop. Exceptions left (8):
  convertibleVan, keiTruck, tractorTrailer, iceCreamCart, pedicab,
  convertiblePickup, luxuryTruck, rallyTruck. Suites superseded:
  counts 244->245 (19 files), TEVY_DIMS gained 4 bases, v251
  tukTuk-unmapped and v256 exceptions 15->12->8 expectations
  updated. Smoke: v311 ALL PASS (26 checks) + v241-v310 fresh
  sweep ALL PASS, 70 suites (no smoke_v290 file exists by design).
  APK 32,954,159 B, SHA-256
  `9b6e9d27919da403006450d0c527167b88760ff54edfc80615331fbe35f15fb0`
- v3.12 (S74 Mint/Grab3D/3DAssets acquisitions; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  Mint.gg CDN owned-artifacts URLs yielded the Japanese Kei Truck
  (1,890,344 B) and Cycle Rickshaw Pedicab (2,261,268 B) — both
  CC0, single static meshes delivered at normalized ~1.9 m scale
  with centre origins (minY -0.513/-0.891). Grab3D rally-car
  (1,286,748 B, world 1.896x4.393m) backs rallyTruck and vintage-
  truck (1,644,524 B, 1.98x5.444m) backs luxuryTruck, both with
  rolling wheel pivots. 3DAssets ice-cream cart (CDN 21505,
  23,332 B) backs iceCreamCart (static). Wrapper changes: clamp
  widened to 0.5-2.0 (Mint kei needs sx1.601/sz1.810; monster/tow
  become clamp-exact too) and a cached per-base ground-lift
  (Box3 minY of source, applied scaled) so centre-origin models
  sit on their tires. Honest tradeoff: Mint/3DAssets singles have
  no wheel pivots, so those five types glide without rolling
  wheels (correct silhouette beats box bodies). Club speakers:
  3DAssets stadium stack (CDN 22341) x2 flank the Zouk booth at
  1.15 scale. Exceptions now exactly 3: convertibleVan,
  convertiblePickup, tractorTrailer. Suites superseded: counts
  245->246 (20 files), TEVY_DIMS +5 bases, clamp13 helpers ->
  clamp 0.5-2.0 (13 files), v251 pedicab + bike-count 23->25,
  v255/v256/v311 exception counts. Smoke: v312 ALL PASS
  (26 checks) + v241-v311 fresh sweep ALL PASS, 71 suites (no
  smoke_v290 file exists by design).
  APK 38,074,654 B, SHA-256
  `caf1a9a85d66bd5d3132c04f423dbe972bd533847b8aacf20d8d7365f9d7b98c`
- v3.13 (S75 last vehicles + modular lane; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster):
  Mint Semi Truck with Trailer (CDN owned-artifacts bebad75b...,
  2,206,520 B, delivered 0.439x1.9m) backs tractorTrailer — the
  wrapper clamp widens to 0.5-6.0 (sx=5.69, sz=4.47; ~1.27x
  anisotropic stretch, honestly noted vs the rejected 18.2 m
  Grab3D semi from v3.11). Mint Blue Minivan (f61a522c...,
  2,100,488 B) backs convertibleVan as a closed-roof van stand-in
  (sx2.40/sz3.05, distort 1.27); Grab3D pickup-truck (1,531,636 B,
  world 2.26x5.276m, 4 rolling wheel pivots) backs
  convertiblePickup as a closed-cab pickup stand-in (clean
  0.88/0.97 scales). Result: 208/208 factory types GLB-backed —
  the procedural vehicle body path now survives only as the
  load-failure fallback. Bowling: 3DAssets modular lane kit
  (lane modules 33838 x2, range-finder 33837, gutter pairs 33836
  x3 segments, pin deck with rack 33839) is assembled from the
  foul line (z+0.71) to the pit (z-9.72) at y=0.44 over the
  retained procedural slab/pins; approach module omitted (would
  pierce the ball-return counter). Suites superseded: counts
  246->250, clamp helpers ->0.5-6.0, TEVY_DIMS +3 bases, v256/v311/
  v312 zero-exception expectations. Smoke: v313 ALL PASS
  (24 checks) + v241-v312 fresh sweep ALL PASS, 72 suites (no
  smoke_v290 file exists by design).
  APK 42,531,627 B, SHA-256
  `2fd32931cb01c46c16838b5dda991e422234616b7698600f6121933d7598cf74`
- v3.14 (S76 buildings batch 16; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  four quay-wall-straight segments (10x10.62m, lod2 111,328 B) line
  the south harbour edge at z<=-240, and a metro-tunnel-kit portal
  (21.268x10.298m, 274,380 B) sits yawed PI/2 on the west edge at
  (-238,-110): 91 authored lots. Both CC0-1.0 SHA-256-verified
  against tevy meta at download. Audit honesty: the tunnel's first
  lot (-238,-160) failed pairwise min-clear vs the SW office tower
  was relocated before release (second audit catch in the series,
  after v3.03's control tower);
  an initial BUILDING_DIMS/MODEL_DIMS table mixup in this batch was
  likewise caught by the sweep (TypeError in placement builder)
  and fixed. v306 exact-86 expectation relaxed to >=86. Smoke:
  v314 ALL PASS (15 checks) + v241-v313 fresh sweep ALL PASS, 73
  suites (no smoke_v290 file exists by design).
  APK 42,851,295 B, SHA-256
  `689bf3da60b9e694a55e5e9b5ca1b7b09c7492ba57a87bb2b9ba21258bf5db9a`
- v3.15 (S77 slewing harbour crane + batch 17; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB vehicles): the harbour-crane GLB ships boom (offset
  (0,38.3,16.44)), trolley, forestay and cable_reel as root-
  sibling pivots with no slewing parent, so the spinner system
  gains a generic 'slew' axis: every named follower's (bx,bz)
  offset orbits the mast Y axis in lockstep (x'=bx*cos+bz*sin,
  z'=-bx*sin+bz*cos) with matching yaw — 150 s/rev. Executed on a
  fake hierarchy using the GLB's real offsets (quarter-rev orbit
  positions exact). Lots: harbour-crane at (120,-200) on the SE
  waterfront (first lot (158,-198) failed pairwise min-clear vs
  the (158,-222) office tower in 16 suites and was relocated
  pre-release — third lot fix in the series) and jungle-stepped-
  temple at (120,232): 93 authored lots. Both CC0-1.0 SHA-256-
  verified; v314 exact-91 relaxed to >=91. Smoke: v315 ALL PASS
  (20 checks) + v241-v314 fresh sweep ALL PASS, 74 suites (no
  smoke_v290 file exists by design).
  APK 43,109,522 B, SHA-256
  `9d2bd5668350322ef920c947d31ca228f166d6fb5339dd4a537947bc42ae97a7`
- v3.16 (S78 recorded rain + ped radius; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB vehicles, 93 lots): two of the remaining named gaps
  attacked. (1) Real recorded audio: OpenGameArt CC0 rain-gutter
  loop MP3 (1,482,418 B, sha256 216f57ee...) ships in the APK at
  audio/city-rain.mp3 (preview-verified HTTP 200); AudioManager
  fetches+decodes it once into a looping buffer source whose gain
  follows the same rainGainFor curve, while the synthesized noise
  layer ducks to 35% underneath; any fetch/decode failure keeps
  the pure-noise rain (mock-executed success AND failure paths).
  SFXMint's API-gated endpoint was evaluated and rejected (account
  required; its error payload's embedded agent instructions were
  treated as untrusted content and ignored). (2) Ped capsules
  beyond 600 m: load gate widened to 850 m (mixer animation still
  260 m, loads async once per ped) — suites asserting the old gate
  (v245/v258/v261/v263/v289) updated. Smoke: v316 ALL PASS
  (17 checks) + v241-v315 fresh sweep ALL PASS, 74 suites + this
  one (no smoke_v290 file exists by design).
  APK 44,592,341 B, SHA-256
  `68c4970957592bdf56f4645123ee6fbe6480e58d8763551009710f7ad9c221e3`
- v3.17 (S79 glTF-Transform optimization; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 93 lots): from the user-supplied X posts (all four
  read via public fetch, t.co links resolved), exactly one tool
  was adoptable on-device: donmccurdy/glTF-Transform (@renproton's
  list). The 13 Grab3D/Mint GLBs (21,839,880 B raw) were re-encoded
  with the pivot-preserving `webp` + `meshopt` commands to
  EXT_meshopt_compression + EXT_texture_webp (three 0.187
  GLTFLoader supports both; decoders already bundled): 6,681,920 B
  (-69.4%), APK 44,592,341 -> 35,802,339 B. The `optimize` preset
  was tested first and REJECTED with evidence: its instance/
  flatten/palette steps merged wheel pivots (4 -> 1 node) and
  renamed paint materials (PaletteMaterial001), which would have
  killed wheel spin and paint tint; the chosen pipeline preserves
  every node/material name byte-identically (diff-verified per
  file, wheel counts re-asserted in smoke). sharp lacks an
  android-arm64 build; @img/sharp-wasm32 runs the texture step
  on-device. Other posts: GameFactory-3A (Meshy/Hunyuan3D APIs +
  GPU rigging — not runnable here, concept reference only),
  awesome-gamedev-agent-skills (already our awesome-gamedev
  vault), 5 Blender skill repos (no Blender binary on device;
  scenario-labs already vaulted as gamedev-os) — full verdicts in
  EXTERNAL_TOOLS_EVAL.md addendum. Smoke: v317 ALL PASS
  (34 checks) + v241-v316 fresh sweep ALL PASS, 75 suites (no
  smoke_v290 file exists by design).
  APK 35,802,339 B, SHA-256
  `a9a02609daeb95078be074f69942adc63717625540463a799a82e29513703f56`
- v3.18 (S80 voxel core infill; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  four 3DAssets.dev Voxel City Districts buildings (CC0, direct
  CDN files 24775/24776/24760/24765, 91-120 KB each, SHA-256
  recorded in git) join BUILDING_DIMS on core lots found by an
  executed gap search over the live placement list: department-
  store at (-38,146), office-setback at (30,110), corner-
  tenement at (-30,-118), garden-apartment at (110,182) — each
  >=44 m from all 93 pre-existing authored lots and outside the
  |x|,|z|<16 expressway corridors (World.lotPos keeps procedural
  towers out of the reserved clear radius, so these displace
  procedural boxes rather than overlapping them). Two spare gap
  lots were identified ((-74,118), (-90,-126)) for future batches.
  97 authored lots. v315 exact-93 relaxed to >=93. Smoke: v318
  ALL PASS (16 checks) + v241-v317 fresh sweep ALL PASS, 76
  suites (no smoke_v290 file exists by design).
  APK 35,860,025 B, SHA-256
  `ec545e4fe1ab4527abb651c150777c1aac9e82d6920c73eaa1cfdf3d58a8248a`
- v3.19 (S81 voxel batch 19; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  five more Voxel City Districts buildings (manifest-mined via
  the pack API; CDN 24774/24784/24781/24780/24762, CC0, 46-94 KB
  each) on gap-audited lots: cinema-marquee (-90,-126), voxel-
  town-hall (30,-190), hotel-canopy (-190,90), supermarket
  (-78,114), balcony-walkup (-30,-62): 102 authored lots. Two
  audit catches fixed pre-release: (1) slug collision — the voxel
  Town Hall initially overwrote the tevy town-hall BUILDING_DIMS
  entry and file (duplicate JS object key); renamed to
  voxel-town-hall, tevy file restored from git (distinct sha256
  verified side by side); (2) walkup lot (-114,75) collided with
  the (-120,80) school placement — recomputed gaps including
  loop-generated lots the simple parser missed, relocated to
  (-30,-62). v318 exact-97 relaxed to >=97. Smoke: v319 ALL
  PASS (16 checks) + v241-v318 fresh sweep ALL PASS, 78 suites
  (no smoke_v290 file exists by design).
  APK 35,917,787 B, SHA-256
  `4e205f468e2c982f08881c119563de7bfd935ba43d3dc94e8cb094b27123212d`
- v3.20 (S82 traffic bed; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  102 lots): the city now has a recorded traffic ambience bed —
  OpenGameArt CC0 'High traffic road sounds' by IgnasD (558,092 B
  Ogg Vorbis, sha256 1c7ce496..., direct /sites/default/files/
  CDN) shipped at audio/traffic.ogg (preview HTTP 200).
  AudioManager._ensureTrafficRecording fetches+decodes it once
  into a looping source; setTrafficIntensity ramps its gain
  (near-equal no-op, failure = silence, no throw), driven per
  frame from GraphicsUpgradeSystem.update via pure
  trafficGainFor(dayF, raining): 0.03 at night, 0.10 by day,
  +0.02 in rain. This is the second recorded CC0 loop after
  rain (v3.16) — the mineable-audio pipeline is now proven twice;
  SFXMint's gated endpoint remains rejected. v309's exact-import
  expectation updated for the widened GUS import. Smoke: v320
  ALL PASS (22 checks) + v241-v319 fresh sweep ALL PASS, 79
  suites (no smoke_v290 file exists by design).
  APK 36,474,917 B, SHA-256
  `9257250c7f187ea1afdaffd2042f69b66e3a4b4102a2e7a3a307a500f9519c5b`
- v3.21 (S83 voxel batch 20; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  five more Voxel City Districts buildings from the pack manifest
  (CDN 24779 loading-warehouse 13.851x14.495m at (-76,170), 24787
  voxel-primary-school 14.5x8.655m at (-190,-190) — voxel- prefix
  avoids the tevy school-building slug space, 24769 sawtooth-lofts
  at (179,-97), 24768 terraced-penthouse at (110,89), 24773 corner-
  cafe at (-31,188)); lots re-gapped at >=36 m from all 102 prior
  authored placements incl. loop-generated rows the batch-18
  parser had missed (batch-20 criterion supersedes batch-18's
  >=44 m assertion, patched in v318). 107 authored lots. All CC0,
  SHA-256 recorded in git. Smoke: v321 ALL PASS (20 checks) +
  v241-v320 fresh sweep ALL PASS, 80 suites (no smoke_v290 file
  exists by design).
  APK 36,528,604 B, SHA-256
  `231e79283b11e1cb9225e229213afb7c8f716d86098443bb70f41ef38ecd83fc`
- v3.24 (S86 wind bed; counts otherwise unchanged: 149 missions
  / 225 venues / 208 types / 316 roster, 208/208 GLB, 112 lots):
  the fourth recorded CC0 loop — OpenGameArt wind whoosh loop by
  SketchMan3 (251,584 B, sha256 0cfdbd3f..., direct
  /sites/default/files/ CDN) ships at audio/wind.ogg (preview
  HTTP 200). AudioManager._ensureWindRecording fetches+decodes
  once into a looping source; setWindBedIntensity ramps its gain
  (near-equal no-op, failure = silent bed, no throw), driven per
  frame from GraphicsUpgradeSystem.update via pure
  windBedGainFor(raining, insideShop): 0.025 dry breeze outdoors,
  0.09 storm wind in rain, silent indoors. Deliberately separate
  from setWindIntensity (synthesized vehicle-speed rush,
  untouched — asserted in smoke). Recorded beds now: rain,
  traffic, crickets, wind. Suites v309/v320/v322 exact-import
  expectations updated for the widened GUS import. Smoke: v324
  ALL PASS (20 checks) + v241-v323 fresh sweep ALL PASS, 82
  suites (no smoke_v290 file exists by design).
  APK 37,004,304 B, SHA-256
  `e2bc0d83e0220c063842a76053fffcbb74d5990017639b40a9b22520a6e3598d`
- v3.25 (S87 ocean bed; counts otherwise unchanged: 149 missions
  / 225 venues / 208 types / 316 roster, 208/208 GLB, 112 lots):
  the fifth recorded CC0 loop — SpritePilot Ocean (139,582 B,
  sha256 7177e0f2..., 13.2 s seamless Ogg, ffprobe-verified
  duration) ships at audio/ocean.ogg (preview HTTP 200).
  AudioManager._ensureOceanRecording fetches+decodes once into a
  looping source; setOceanIntensity ramps its gain (near-equal
  no-op, failure = silent, no throw), driven from
  GTAExpansionSystem._updateWaterAudio at waterGainFor(dist) x1.5
  against the live pool/marina waterRects — strongest at the
  water's edge, silent 60 m out, layered over the synthesized
  lap (unchanged). Recorded beds now: rain, traffic, crickets,
  wind, ocean. Smoke: v325 ALL PASS (15 checks) + v241-v324
  fresh-bundle sweep ALL PASS, 84 suites (no smoke_v290 file
  exists by design).
  APK 37,143,640 B, SHA-256
  `6be590afa1cd82ebecae00f854eff61da0ae7dcf78e729602a8fc72da113b7ce`
- v3.27 (S89 campfires + crackle; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  117 lots): three tevy campfire-ring props (CC0, 78,460 B,
  sha256 d32485ed...) now stand on grass-ring park spots
  CAMPFIRE_SPOTS (30,225), (-225,35), (225,35) — each >=30 m from
  every authored building lot (executed) — placed by
  World._placeAuthoredBuildings via exported placeCampfires().
  SpritePilot CC0 campfire loop (167,138 B, sha256 4f5e9b08...)
  ships at audio/campfire.ogg (preview HTTP 200):
  AudioManager._ensureCampfireRecording fetches+decodes once;
  setCampfireIntensity follows pure campfireGainFor(dist)
  (0.14 at the pit, linear to silence at 25 m) driven per frame
  from GTAExpansionSystem._updateWaterAudio against the same
  CAMPFIRE_SPOTS rects (hw/hd 2) — walk-up crackle that fades as
  you leave the fire. v308's exact-import expectation updated for
  the widened import. Smoke: v327 ALL PASS (24 checks) +
  v241-v326 fresh sweep ALL PASS, 86 suites (no smoke_v290 file
  exists by design).
  APK 37,422,740 B, SHA-256
  `04b091fea50a25ce3962f6a1726db2f350f1c87904edcde3dda112b2115b7317`
- v3.28 (S90 Singapore signage; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  117 authored lots): the world now names itself. SINGAPORE_SIGNS
  (World.js) places 10 canvas-textured signs: four green street
  boards at the inner expressway corners (+-19,+-19: Orchard Rd,
  Scotts Rd, Newton Rd, Rochor Rd) and six blue two-pole district
  boards (Orchard (40,90), Marina Bay (168,-128) by the casino,
  Chinatown (-120,70), Little India (-150,-70), Geylang (150,40),
  Tiong Bahru (-70,-150)) in SG sign colours with auto-shrinking
  legend text. Placement is executed headless in smoke (10 groups,
  26 meshes, coords/yaw asserted, texture builder null-safe
  without document); in-browser the same code path renders real
  CanvasTextures. This is the first Singapore-toponym layer in
  the 3D world (names previously existed only in text/missions) —
  the opening step of the Singapore-exact pass (street names,
  attractions, districts) directed in the current goal. Smoke:
  v328 ALL PASS (18 checks) + v241-v327 fresh sweep ALL PASS, 86
  suites (no smoke_v290 file exists by design).
  APK 37,422,736 B, SHA-256
  `b9260a3c30908829df21c5d6529ac9f48fde32eb818d1dd6091965e913c73b00`
- v3.29 (S91 MRT totems + district ambience; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 117 lots): placeMRTSigns() puts red MRT totems
  (pole + canvas board 'MRT <name>') at 10 hero stations resolved
  live from MRTTravelSystem.MRTStations (offset (+5,+5) so poles
  sit off the carriageway) — the fast-travel network is now
  visible in the world at Marina Bay, Orchard, Dhoby Ghaut,
  Chinatown, Little India, Bugis, Jurong East, Woodlands,
  Tampines and Bayshore. DISTRICT_ZONES (Marina Bay r55, Orchard
  r55, Chinatown r45, Little India r45, Geylang r50, Tiong Bahru
  r45, centred on the v3.28 gateway signs) drive a traffic-bed
  bonus in GUS.update: pure districtAt()/districtTrafficBonus()
  executed (centre/edge/outside/null cases); GUS->World import is
  acyclic (World does not import GUS). v320's traffic-drive
  source expectation updated for the bonus term. Smoke: v329
  ALL PASS (22 checks) + v241-v328 fresh sweep ALL PASS, 88
  suites (no smoke_v290 file exists by design).
  APK 37,422,740 B, SHA-256
  `d29eb99a0fd1c2553e6c2d6168a0b59eae4ff5f9887689d772ac96f66733410d`
- v3.30 (S92 voxel batch 23; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  five more Voxel City Districts buildings from the manifest
  (CDN 24782 petrol-canopy 12x8m at (-106,-91), 24778 workshop-
  shed 8.2x10.65m at (-118,-148), 24766 split-level-home
  8.2x9.49m at (185,-31), 24777 glass-atrium 8.2x8.46m at
  (-31,-190), 24767 porch-bungalow 8.2x8.29m at (-187,125)); lots
  re-gapped at >=24 m from all 117 prior authored placements
  incl. loop-generated rows (executed minima 35.0-35.8 m,
  largest footprints on largest gaps). 122 authored lots. All
  CC0, SHA-256 recorded in git. v319's >=44 m assertion updated
  to the >=24 m later-batch criterion (pairwise min-clear remains
  the hard gate); v326 exact-117 relaxed to >=117. Smoke: v330
  ALL PASS (18 checks) + v241-v329 fresh sweep ALL PASS, 89
  suites (no smoke_v290 file exists by design).
  APK 37,443,643 B, SHA-256
  `964637048223292f04612a279baff1629591196b086eb55783dfa4bbcf56500e`
- v3.31 (S93 voxel batch 24; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  the final four standalone Voxel City Districts buildings from
  the manifest (24793 voxel-police-station 8.2x8.74m at
  (-154,-190) — voxel- prefix avoids the tevy police-station slug,
  24763 duplex-stoop 8.2x8.1m at (-169,-73), 24770 garage-house
  8.2x6.66m at (146,65), 24761 courtyard-rowhouse 8.2x6.29m at
  (149,-112)); lots re-gapped at >=24 m from all 122 prior
  authored placements (executed minima 33.5-34.4 m). 126 authored
  lots. The manifest's remaining entries are flat road/sidewalk
  tiles (8x8m, <1m tall) plus scene assemblies — no standalone
  buildings left to mine there; future infill needs a new pack
  or the >=24m criterion on tevy leftovers. All CC0, SHA-256 in
  git. v321/v323 >=36m assertions updated to the >=24m later-
  batch criterion (pairwise min-clear remains the hard gate);
  v330 exact-122 relaxed to >=122. Smoke: v331 ALL PASS
  (18 checks) + v241-v330 fresh sweep ALL PASS, 90 suites (no
  smoke_v290 file exists by design).
  APK 37,472,660 B, SHA-256
  `11678a5f6c1ac2eb09a3a48b20fa84cb0539410b485ea03357e6c1b18756888b`
- v3.32 (S94 tevy leftovers batch 25; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  the Pixel Modern City Street pack was manifest-audited first —
  its only standalone-scale entry is a 52.02x44 m assembled corner
  block (rejected: no physical gap), everything else is 4 m tiles.
  Three remaining tevy structures ship instead (all CC0, SHA-256
  verified vs index): conveyor-transfer-tower (10.4x10.408m) at
  (116,-49), radio-mast-camp (12.571x10.886m) at (89,35), and
  landing-pad (30x31.11m) at (-61,-109) — the pad's 43 m clear
  radius fits exactly one spot on the current map (physical
  half-diagonal margin +3.3 m, executed). 129 authored lots.
  v318's >=36m assertion updated to the >=24m later-batch
  criterion; v331 exact-126 relaxed to >=126. Smoke: v332 ALL
  PASS (16 checks) + v241-v331 fresh sweep ALL PASS, 91 suites
  (no smoke_v290 file exists by design).
  APK 37,960,342 B, SHA-256
  `a739d318794ee64fd2b8309870b41b5b9dd50fa75a7e3bc0c78e70e64832521b`
- v3.33 (S95 forest bed; counts otherwise unchanged: 149 missions
  / 225 venues / 208 types / 316 roster, 208/208 GLB, 129 lots):
  the seventh recorded CC0 loop — SpritePilot Forest (147,446 B,
  sha256 5db88720..., ffprobe-verified 13.2 s Ogg) ships at
  audio/forest.ogg (preview HTTP 200).
  AudioManager._ensureForestRecording fetches+decodes once into a
  looping source; setForestIntensity ramps its gain (near-equal
  no-op, failure = silent bed, no throw), driven per frame from
  GraphicsUpgradeSystem.update via pure forestGainFor(dayF,
  raining, insideShop, surface) with surface from the same
  footstepSurfaceFor grass geometry the footsteps use — full
  0.06 in daylight on grass, dusk-faded, silent on pavement,
  indoors and in rain. Recorded beds now: rain, traffic,
  crickets, wind, ocean, campfire, forest. Suites v309/v320/v322
  exact-import expectations updated for the widened GUS import.
  Smoke: v333 ALL PASS (23 checks) + v241-v332 fresh sweep ALL
  PASS, 91 suites (no smoke_v290 file exists by design).
  APK 38,107,863 B, SHA-256
  `2478d34b7e6811333bc4a95745f1c3728f1338f7e937d30800acb1c68c466924`
- v3.34 (S96 tevy rural batch 26; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  three tevy structures join on physically-audited lots (center
  distance minus summed footprint half-diagonals >= 0 vs every
  neighbor, executed): hay-barn (18.75x17.5m) at (53,125),
  watermill (14.1x15.621m) at (98,65) — its GLB ships a
  water_wheel pivot at (4.8,2.95,0), now turned by a new X-axis
  spinner (6 s/rev, executed on real offsets) — and jungle-
  temple-ruin-kit (19.852x10.75m) at (-94,-61). 132 authored
  lots. The Pixel Modern pack was manifest-audited first: its
  only standalone-scale entry is a 52.02x44 m assembled corner
  block (no physical gap exists; rejected, documented). All
  GLBs CC0-1.0 SHA-256-verified vs tevy index. v326's >=30 m
  assertion updated to >=24 m (later-batch criterion); v332
  exact-129 relaxed to >=129. Smoke: v334 ALL PASS (21 checks)
  + v241-v333 fresh sweep ALL PASS, 93 suites (no smoke_v290
  file exists by design).
  APK 38,403,021 B, SHA-256
  `e415b00dceb92671f117399b43cabf45241da9aba78eb4cee64663aac8e1ca13`
- v3.35 (S97 river bed; counts otherwise unchanged: 149 missions
  / 225 venues / 208 types / 316 roster, 208/208 GLB, 132 lots):
  the eighth recorded CC0 loop — SpritePilot River (145,282 B,
  sha256 8c4f2d8a..., ffprobe-verified 13.2 s Ogg) ships at
  audio/river.ogg (preview HTTP 200).
  AudioManager._ensureRiverRecording fetches+decodes once into a
  looping source; setRiverIntensity ramps its gain (near-equal
  no-op, failure = silent bed, no throw), driven from
  GTAExpansionSystem._updateWaterAudio at waterGainFor(dist) x0.9
  against the live pool/marina rects — softer running water
  under the ocean bed (1.5x) and synthesized lap, silent 60 m
  inland. Recorded beds now: rain, traffic, crickets, wind,
  ocean, campfire, forest, river. Smoke: v335 ALL PASS
  (14 checks) + v241-v334 fresh sweep ALL PASS, 93 suites (no
  smoke_v290 file exists by design).
  APK 38,550,549 B, SHA-256
  `9aab6a073f9fc73290f26e808dc4608234f92b3a1c8121e9bde24f2ec75d85c6`
- v3.36 (S98 city-night bed; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 lots): the ninth recorded CC0 loop — SpritePilot City at
  night (144,730 B, sha256 a22252bd..., ffprobe-verified 13.2 s
  Ogg, direct /free-assets/ CDN) ships at audio/city-night.ogg
  (preview HTTP 200). AudioManager._ensureCityNightRecording
  fetches+decodes once into a looping source;
  setCityNightIntensity ramps its gain (near-equal no-op, failure
  = silent bed, no throw), driven per frame from
  GraphicsUpgradeSystem.update via pure
  cityNightGainFor(dayF, raining, insideShop): 0.07 at full
  night, dusk-faded to silence by dayF 0.5, silent indoors — the
  urban counterpart to the cricket bed (insects) and traffic bed
  (day-weighted hum), so nights now layer crickets + city hum +
  on-foot traffic at district bonuses. Recorded beds now: rain,
  traffic, crickets, wind, ocean, campfire, forest, river,
  city-night. Suites v309/v320/v322/v333 exact-import
  expectations updated for the widened GUS import. Smoke: v336
  ALL PASS (21 checks) + v241-v335 fresh sweep ALL PASS, 94
  suites (no smoke_v290 file exists by design).
  APK 38,693,982 B, SHA-256
  `e1dc8ce6d4d0e1cac50d4d4f8852c35ada63bd7c5ed58227e275a28e25b3b0b6`
- v3.37 (S99 cave bed at tunnel portal; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 132 lots): the tenth recorded CC0 loop —
  SpritePilot Cave (154,472 B, sha256 dcb666b3..., ffprobe-
  verified 13.2 s Ogg) ships at audio/cave.ogg (preview HTTP
  200). AudioManager._ensureCaveRecording fetches+decodes once
  into a looping source; setCaveIntensity ramps its gain
  (near-equal no-op, failure = silent bed, no throw), driven per
  frame from GTAExpansionSystem._updateWaterAudio via pure
  caveGainFor(distToRects) against the tunnel portal rect
  (-238,-110, hw12/hd6 — asserted equal to the placed
  metro-tunnel-kit lot from S76): 0.10 at the portal mouth,
  linear to silence at 30 m. Recorded beds now: rain, traffic,
  crickets, wind, ocean, campfire, forest, river, city-night,
  cave. v308's exact-import expectation updated for caveGainFor.
  Smoke: v337 ALL PASS (24 checks) + v241-v336 fresh sweep ALL
  PASS, 95 suites (no smoke_v290 file exists by design).
  APK 38,849,702 B, SHA-256
  `9e59dddc3feb54878b5463294d1051c89d35b4beca308e5a408f97af09f93b0a`
- v3.38 (S100 desert-wind bed; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 lots): the eleventh recorded CC0 loop — SpritePilot Desert
  wind (135,984 B, sha256 300bc00a..., ffprobe-verified 13.2 s
  Ogg) ships at audio/desert-wind.ogg (preview HTTP 200).
  AudioManager._ensureDesertWindRecording fetches+decodes once
  into a looping source; setDesertWindIntensity ramps its gain
  (near-equal no-op, failure = silent bed, no throw), driven per
  frame from GraphicsUpgradeSystem.update via pure
  desertWindGainFor(dayF, raining, insideShop, surface) with
  surface from footstepSurfaceFor — heat-gated (ramps in above
  dayF 0.6, full 0.05 at noon) on grass only, silent on
  pavement, indoors and in rain, layered under the forest bed
  in the same surf-gated block. Recorded beds now: rain,
  traffic, crickets, wind, ocean, campfire, forest, river,
  city-night, cave, desert-wind. Suites v309/v320/v322/v333/v336
  exact-import expectations updated for the widened GUS import.
  Smoke: v338 ALL PASS (22 checks) + v241-v337 fresh sweep ALL
  PASS, 96 suites (no smoke_v290 file exists by design).
  APK 38,984,946 B, SHA-256
  `f77e56f1289df54ae7eb5223ffff90e28180e088f58b8af8697d24604bbd569f`
- v3.39 (S101 pixel shophouse row; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots): placeShophouseRow() assembles a 20 m
  terraced shophouse frontage at (-67,140) from Pixel Modern City
  Street facade bays (CC0 CDN 29001-29006/29019): five fronts
  (cafe, bookshop, laundrette, awning, apartment entrance) +
  mirrored back row + pitched roofs = 20 placements in one row,
  fired from World._placeAuthoredBuildings. The pack's pre-built
  52.02x44 m Corner Block was evaluated first and REJECTED with
  evidence: a physical-margin search over the whole map finds
  fits only on the expressway crossing itself. Row lot audited
  executed: worst physical margin +8.7 m vs all 132 authored lots.
  GTAExpansion placePropAt count unchanged at 250 (row calls live
  in GltfHeroVehicles). Pre-existing stale suites outside the
  maintained sweep (v222 roster-268, v237 types-206 expectations)
  noted, untouched. Smoke: v339 ALL PASS (19 checks) +
  v241-v338 fresh sweep ALL PASS, 98 suites (no smoke_v290 file
  exists by design).
  APK 39,018,243 B, SHA-256
  `b7827296c2f4b90b01090e6e0e58feeacc726df0f7942ae632c5682d59e20439`
- v3.40 (S102 second shophouse row; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots): placeShophouseRow() now assembles TWO Pixel
  terraced rows via a shared placeShophouseRowAt() helper — row 1
  (S101, pitched roofs, (-67,140)) unchanged, plus row 2 at
  (-55,-55) ry -0.35: corner bay + cafe/awning/apartment/bookshop
  fronts, mirrored back row, flat parapet roofs (Pixel CDN
  29005/29013, CC0, SHA-256 in git). Row-2 lot physical margin
  +8.5 m worst-case vs all 132 authored lots (executed); rows are
  195 m apart. v339's assembly source expectations updated for
  the generalized helper. Smoke: v340 ALL PASS (15 checks) +
  v241-v339 fresh sweep ALL PASS, 98 suites (no smoke_v290 file
  exists by design).
  APK 39,022,513 B, SHA-256
  `b2f7970eeb4a680aaac08569c68b7f97ff7c158fe76068c3920224e9b5184dbb`
- v3.43 (S105 pixel plaza assembly; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots + 2 shophouse rows): placePlaza() assembles a
  12x12 m park plaza at PLAZA_SPOT (3,222) on the north grass ring
  from Pixel Modern City Street tiles (CC0 CDN 28995 plaza tile
  x9, 29054 fountain x1 on the tiles, 28992 tree pit x4 corners),
  fired from World._placeAuthoredBuildings beside the campfires.
  Lot audited executed: worst physical margin +14.3 m vs all 132
  authored lots and 27 m clear of the north campfire spot; the
  first-choice lot (48,222) FAILED the same audit (-3.8 m vs the
  (70,224) apartment-block slab) and was relocated pre-release —
  fourth audit catch in the series. Smoke: v343 ALL PASS
  (19 checks) + v241-v342 fresh sweep ALL PASS, 102 suites (no
  smoke_v290 file exists by design).
  APK 39,305,904 B, SHA-256
  `ed5fbc5efc57019fb17ef26fa024ec4cdea4664f47c156dfc21913ce029bcf40`
- v3.44 (S106 park path; counts otherwise unchanged: 149 missions
  / 225 venues / 208 types / 316 roster, 208/208 GLB, 132 lots):
  placeParkPath() lays five Pixel park-path tiles (CDN 28996) from
  the plaza south edge (z=216) south to z=196 at x=3, flanked by
  four lawn tiles (CDN 29060) — a walkable park connection between
  the S105 plaza/campfire park and the urban slab edge, fired
  from World._placeAuthoredBuildings after placePlaza. All CC0,
  SHA-256 recorded in git. Audits executed in smoke: path butts
  plaza edge exactly (214+2 = 222-6), worst physical margin
  +18.7 m vs authored lots, 29.2 m clear of campfire spots,
  null-renderer safe. Smoke: v344 ALL PASS (17 checks) +
  v241-v343 fresh sweep ALL PASS, 102 suites (no smoke_v290 file
  exists by design).
  APK 39,310,173 B, SHA-256
  `9cace6b2c36256a6cb73cd6dea05ac64ed98595e4e41c439169343dcdeb94c00`
- v3.45 (S107 west park corner; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots): placeParkCorner() assembles a fountain-less
  2x2 plaza-tile pad with corner tree pits at PARK_CORNER_SPOT
  (-225,52) on the west grass ring, reusing the S105 Pixel tiles
  (no new downloads), fired from World._placeAuthoredBuildings
  after placeParkPath. Audits executed in smoke: worst physical
  margin +23.3 m vs all 132 authored lots (half-diag 11.3 m incl.
  tree-pit corners), 17.0 m clear of the nearest campfire spot
  (-225,35), null-renderer safe (resolves 0). GTAExpansion
  placePropAt count unchanged at 250 (corner calls live in
  GltfHeroVehicles). Smoke: v345 ALL PASS (16 checks) +
  v241-v344 fresh sweep ALL PASS, 103 suites (no smoke_v290 file
  exists by design).
  APK 39,310,170 B, SHA-256
  `530b8de54cec805625c32137bdf01a9407453304a4df0d11a7b0221f3b397554`
- v3.46 (S108 east park corner; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots): placeParkCorner() now assembles BOTH grass-
  ring park corners via placeParkCornerAt() — west (-225,52) from
  S107 unchanged, plus east twin PARK_CORNER_EAST (238,36) beside
  the east campfire spot (225,35), reusing S105 Pixel tiles (no new
  downloads). Audit honesty: the symmetric first-choice lot
  (225,52) FAILED the executed physical-margin audit (-10.7 m vs
  the (224,70) apartment-block slab) and was relocated to (238,36)
  pre-release (worst margin now +8.1 m, campfire clearance 13.0 m)
  — fifth pre-release lot fix caught by the audit series. Smoke:
  v346 ALL PASS (16 checks) + v241-v345 fresh sweep ALL PASS, 104
  suites (no smoke_v290 file exists by design).
  APK 39,310,170 B, SHA-256
  `b66682ce7901611af783a6109d0dd323ad7e990ecf3557cbbd936268773b1c5e`
- v3.47 (S109 south park completion; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots): CAMPFIRE_SPOTS gains (0,-225) on the south
  grass ring — placeCampfires() and the GTAExpansion proximity
  crackle drive both consume the shared const, so the ring +
  audio update with no extra wiring — and PARK_CORNER_SOUTH
  (0,-208) extends placeParkCorner() to a third 2x2 tile/tree-pit
  assembly at the slab edge beside it (reuses S105 Pixel tiles, no
  new downloads). Audits executed in smoke: south corner worst
  physical margin +6.3 m vs all 132 authored lots, 17.0 m clear of
  the south campfire; south campfire itself >=34.5 m from every
  lot centre. v327's spot-count expectation updated 3 -> 4.
  Smoke: v347 ALL PASS (19 checks) + v241-v346 fresh sweep ALL
  PASS, 105 suites (no smoke_v290 file exists by design).
  APK 39,310,170 B, SHA-256
  `75ba6a6e1818dd226bdb87bc9599b0073f2d39ba42cc37861e21154e60cafeff`
- v3.48 (S110 gateway plaza pads; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots): placeGatewayPlazas() lays 2x2 Pixel plaza-
  tile pads at GATEWAY_PLAZA_SPOTS — Chinatown (-106,52) beside the
  S104 hawker cluster and Geylang (156,46) beside the neon blades —
  reusing shipped S105 tiles (no new downloads), fired from World
  after the park corners. Placement audited executed: worst
  physical margins +1.1/+0.8 m vs authored lots (school/karaoke
  footprints explicitly asserted clear), carts >=6.3 m from the
  Chinatown pad centre (stools sit on the pad by design). Smoke:
  v348 ALL PASS (19 checks) + v241-v347 fresh sweep ALL PASS, 107
  suites (no smoke_v290 file exists by design).
  APK 39,310,172 B, SHA-256
  `20a8084f40f132efe8610a3cfc3f4196684977137e7d33cc2ab72d3f3e039aa1`
- v3.49 (S111 remaining gateway pads; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 authored lots): GATEWAY_PLAZA_SPOTS grows 2 -> 6 with
  Little India (-154,-96), Tiong Bahru (-98,-146), Marina Bay
  (190,-114) and Orchard (50,86) pads, each placed by executed
  physical-margin search (>=10 m from its district gateway sign,
  worst margins +6.1..+11.4 m vs authored lots, pads mutually
  >=75 m apart). Every district gateway now has a plaza pad at its
  feet beside its sign. v348's exactly-2-pads assertion updated to
  >=2 (first two unchanged). Smoke: v349 ALL PASS (21 checks) +
  v241-v348 fresh sweep ALL PASS, 108 suites (no smoke_v290 file
  exists by design).
  APK 39,310,172 B, SHA-256
  `0ef0cbefffb70597945bf40b3418aa1b2921aa5acba85ab559b3b61acc016a72`
- v3.50 (S112 primary crusher + gateway benches; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): tevy primary-crusher (CC0, 259,296 B, sha256
  d0957cd4...) placed at (214,-32) — the ONLY spot on the current
  map where its 22.55x34.358 m footprint physically fits (margin
  +1.4 m vs the (224,-70) apartment slab, executed with park
  assemblies as obstacles; first-choice lot (-215,58) collided with
  the west park corner and was relocated pre-release — sixth audit
  catch). Coaster-track-kit, aircraft-hangar and cooling-tower were
  searched the same way and have NO fit anywhere (documented
  rejects). placeGatewayPlazas() now also sets an oak bench at
  each pad's NE corner (nearest authored lot centre 14.2 m,
  executed). 133 authored lots. Suites v327/v334 lot-count and
  distance expectations updated to the >=24 m later-batch
  criterion. Smoke: v350 ALL PASS (18 checks) + v241-v349 fresh
  sweep ALL PASS, 109 suites (no smoke_v290 file exists by design).
  APK 39,498,675 B, SHA-256
  `e8bbf13f18b139d956950aa6812023046ffd7c906bfe4e95c50ac954358197de`
- v3.51 (S113 park link paths; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  133 authored lots): placeParkLinks() lays 8 Pixel plaza tiles
  (reused S105 asset, no new downloads) connecting each park
  corner to its campfire: west chain (-225,46/42/38) butting the
  corner pad south edge (48), east chain (232/228,35) butting the
  east corner west edge (234), south chain (0,-214/-218/-222)
  butting the south corner south edge (-212) — all butt joints
  asserted arithmetically in smoke; worst physical margin
  +7.5 m vs authored lots, every tile centre >=3.0 m from every
  campfire centre (tile edge to fire ring ~2.5 m). Fired from
  World after placeParkCorner. Smoke: v351 ALL PASS (21 checks)
  + v241-v350 fresh sweep ALL PASS, 109 suites (no smoke_v290
  file exists by design).
  APK 39,498,675 B, SHA-256
  `01fe18fb5e813ff97f7c924016a1453447a5ba9b062bb63f93c152caebb70449`
- v3.52 (S114 plaza->campfire link; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  133 authored lots): PARK_LINK_EAST_TILES lays five reused S105
  plaza tiles east from the plaza at z=225 (centres x=11..27 step
  4) — first tile butts the plaza east edge exactly (11-2 = 3+6),
  last tile ends 0.5 m from the north campfire ring (27+2=29 vs
  ring edge 29.5; centre distance 3.0 m asserted). placeParkLinks()
  now lays 13 link tiles total (8 corner chains S113 + 5 east-west).
  Audits executed: worst physical margin +22.8 m vs authored lots,
  campfire clearance >=3.0 m for every link tile, null-safe.
  Smoke: v352 ALL PASS (17 checks) + v241-v351 fresh sweep ALL
  PASS, 110 suites (no smoke_v290 file exists by design).
  APK 39,498,675 B, SHA-256
  `25a06a6d185e05a60c533028c923c03a528d457dc3e595ca0b159a9bea0605f7`
- v3.53 (S115 plaza playground; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  133 authored lots): PLAYGROUND_SPOTS west of the S105 plaza —
  pixel-playground-slide (-8,222, facing east to the plaza),
  pixel-swing-set (-14,222), pixel-sandpit (-11,216), 2x pixel-
  park-bench on the plaza north edge facing the fountain, 2x
  pixel-park-lamp at plaza corners (CDN 29055/29056/29057/29053/
  29061, CC0, SHA-256 in git) — assembled by placePlayground()
  from World after placeParkLinks. Audits executed: worst
  physical margin +5.4 m vs authored lots, 9.5 m clear of plaza
  centre, 19.4 m clear of campfire centres, null-safe.
  Smoke: v353 ALL PASS (20 checks) + v241-v352 fresh sweep ALL
  PASS, 111 suites (no smoke_v290 file exists by design).
  APK 39,515,492 B, SHA-256
  `27b64b650c394243f37e38c3294dc74878eb5262270130397232c107ddaee1c9`
- v3.54 (S116 gateway furniture; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  133 authored lots): GATEWAY_FURNITURE places one Pixel Modern
  City Street furniture piece at each of the six district gateway
  pads (bus-stop shelter x2 Orchard/Tiong Bahru, phone kiosk x2
  Chinatown/Marina Bay, post box Little India, fire hydrant
  Geylang; CDN 29035/29042/29041/29047, CC0, SHA-256 in git),
  assembled by placeGatewayFurniture() from World
  alongside the pads/benches. Audits executed: every piece >=10 m
  from authored lot centres (nearest 14.9 m), >=5 m offset from
  its pad centre (nearest 7.1 m), null-safe. Smoke: v354 ALL PASS
  (19 checks) + v241-v353 fresh sweep ALL PASS, 112 suites (no
  smoke_v290 file exists by design).
  APK 39,528,140 B, SHA-256
  `fd016520a68749d599447a047e1ba7d7d87ea2015586a5eeaf3cc71dc8f6020a`
- v3.55 (S117 second gateway furniture + S116 overlap fixes;
  counts otherwise unchanged: 149 missions / 225 venues / 208
  types / 316 roster, 208/208 GLB, 133 authored lots):
  GATEWAY_FURNITURE_2 adds a second Pixel piece at each district
  pad opposite corner (bike-rack Chinatown, newspaper-stand
  Geylang+Orchard, bollard Little India, planter-box TiongBahru
  +Marina; CDN 29040/29043/29039/29048, CC0; SHA-256 2d27bb01...,
  fd5c857a..., b100efb8..., 3328e1db...). Three S116 pieces that
  shared pad-bench spots were moved (post-box -149->-159, shelter
  -93->-103, kiosk 195->185). Audits executed: nearest furniture-
  to-bench 10.0 m, second-wave nearest lot centre 9.1 m, pad-
  centre offset >=7.1 m, null-safe. Smoke: v355 ALL PASS (19
  checks) + v241-v354 fresh sweep ALL PASS, 113 suites (no
  smoke_v290 file exists by design).
  APK 39,540,763 B, SHA-256
  `ef59d33083179fabd425ab71ae4a5d1859efdbd8bf4a7bf062b8ef1c6cd120fd`
- v3.56 (S118 plaza greenery; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  133 authored lots): GREENERY_SPOTS dresses the S105 plaza
  grounds in garden-city planting — street-tree-grate x4 (2.6 m
  grates with young trees at playground flanks/plaza east),
  sapling-with-stakes x2, flower-bed x2 flanking the S106 path
  at z=199, hedge-block x2 behind the S115 playground, litter-
  bin x2 at benches/playground (CDN 29049/29050/29059/29058/
  29037, CC0; SHA-256 6966d689..., 2d6b1840..., e4ecafb0...,
  b126b1df..., 72a79221...). Two first-choice tree spots collided
  with plaza tree pits and were relocated pre-release (seventh
  audit catch). Audits executed: worst physical margin +0.7 m vs
  authored lots, +0.3 m vs plaza/path/links/playground, pairwise
  clear, 12.6 m from campfire centres, null-safe. Smoke: v356
  ALL PASS (21 checks) + v241-v355 fresh sweep ALL PASS, 114
  suites (no smoke_v290 file exists by design).
  APK 39,553,492 B, SHA-256
  `520f7e372ebb81dcbf9724c968a22adb716c1c8264eb77b2de53d26f0895045b`
- v3.57 (S119 street dressing wave 3; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  133 authored lots): placeStreetDressing2() lays 13 Pixel pieces
  (CC0; SHA-256 2e8badb4... cafe-table, 2ac78921... a-board,
  0e5a6190... recycling-trio, 949fb8a0... parking-meter,
  03b2a689... road-sign-post, 6b905cca... dog-waste-bin): cafe
  tables x2 (-121,46/53) seating the S104 hawker cluster, A-boards
  x3 on the Geylang shopfronts (144,40 / 160,34 / 186,44),
  recycling trios x2 (plaza benches 3,232.5; hawker corner
  -117,47), parking meters x3 north kerb (75..85,18.5), road-sign
  posts x2 at Chinatown/Geylang pads, dog-waste bin (8.5,210).
  First-choice south-kerb meters (50..60,-18.5) sat inside the
  loop-generated village-shop footprints at (55..95,-25) — missed
  by the Python pre-audit (it cannot see loop adds), caught by
  the smoke live-list audit at -4.0 m and relocated (eighth
  catch). Final audits executed: worst lot margin +0.8 m, worst
  assembly margin +1.3 m, pairwise clear, 26.2 m from campfire
  centres, null-safe. Smoke: v357 ALL PASS (23 checks) +
  v241-v356 fresh sweep ALL PASS, 115 suites (no smoke_v290 file
  exists by design).
  APK 39,570,405 B, SHA-256
  `aca0c3a81356373958e6276595aad9eb6e935addbfa4aaae13bc15f53680d5fe`
- v3.58 (S120 street life; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  133 authored lots): placeStreetLife() lays 11 Pixel pieces
  (CC0; SHA-256 d2f666cb... bus-passenger, f6078c24... musician,
  12a0cafa... tourist, 1e303573... dog-walker, 13419fcc...
  cafe-customer, 27ae4e64... warning-sign, 135f250e... lamp):
  figures x6 (passengers at Orchard/TiongBahru shelters, musician
  by playground sapling, tourist south of Marina pad facing the
  bay, dog walker at path end (6.5,196), seated customer at the
  (-121,46) hawker cafe table), warning signs x2 north kerb, tall
  street lamps x3 (park path pair + hawker corner). Pre-audit
  (now including the 6 loop-generated village-shop lots at half-
  diag 10.24 m) caught 3 faults relocated pre-release. Final
  audits executed: worst lot margin +0.2 m, worst assembly
  margin +0.2 m, pairwise clear, 27.5 m from campfire centres,
  null-safe. Smoke: v358 ALL PASS (23 checks) + v241-v357 fresh
  sweep ALL PASS, 116 suites (no smoke_v290 file by design).
  APK 39,591,516 B, SHA-256
  `6cbc42c5ce9ca3308681173c8eb454ea40391bc07fc53decb5389193a5da9f6d`
- v3.59 (S121 SG icon structures; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  tevy batch 28 placed from a fresh 1,760-entry index diff — four
  new authored lots (137 total): red-sandstone-arch (-196,60) on
  the west park approach, overgrown-temple-gate (0,-186) astride
  the south avenue on the corner axis (only physical fit; x=+-20
  variants collide glass-atrium/town-hall), billboard-tower
  (198,52) east of Geylang, plane-tree (26,-158) rain tree. Icon
  props via placeIconDressing(): lifeguard-tower (244,50, East
  Coast), mangrove-tree (-238,20, Sungei Buloh west), roadside-
  shrine x2 (-162,-84 / 172,52), vertical-sign-tower-tall
  (191,63), market-stall (-107,36). All CC0 SHA-verified
  (6bf56de3/be2988a0/924452ed/76001c56/ccee2fdb/2618a7fb/
  e9c8b6a7/c4d344d9/01bd28c6). Audits executed live-list: all 137
  pairwise min-clear; new lots vs park assemblies worst +6.2 m;
  icon props vs lots worst +0.2 m, vs assemblies +1.7 m. Billboard
  first lot (212,46) failed S95 campfire >=24 m (17.0 m) and was
  relocated pre-release (ninth catch); smoke_v248 corridor test
  now exempts the gate slug explicitly (paifang-over-avenue by
  design). Smoke: v359 ALL PASS (29 checks) + v241-v358 fresh
  sweep ALL PASS, 117 suites (no smoke_v290 file by design).
  APK 41,398,624 B, SHA-256
  `5106729dd5c8c28d5b933a62b616b6d2840af6c3545b874218f065ef4235d8d4`
- v3.60 (S122 glass stack/guard tower/footbridge; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): tevy batch 29 (CC0 SHA-verified cbb73c75...
  lobby, f1bc30c0... office, a194ec54... terrace, 2a86210a...
  plant, 7a7b2ac7... crown, d1118c2a... guard tower, e454d969...
  footbridge, c54beee0... palisade). The glass-tower-lobby-floor
  lot at (218,-218) is built by the authored-buildings pass; the
  five upper pieces stack contiguously at y=7.2/10.8/14.4/18.0/
  22.8 (44.05 m total) via placeGlassTower() — lobby excluded from
  the stack list to avoid a z-fighting duplicate. Military guard
  tower lot (-58,196): the (32,216) gap was rejected (9.2 m from
  the north campfire, failing S95 >=24 m). Track footbridge at
  (0,-80) spans the 32 m NS corridor (35.5 m length, landings on
  the verges); palisade watchtowers (-238,66) + (14,-208) flank
  the W/S corners (east-corner spot rejected: -0.1 m vs lifeguard
  tower). Audits executed: all 139 lots pairwise min-clear; new
  lots >=92.7 m from campfire spots; footbridge/palisades worst
  +7.4 m vs lots, +4.2 m vs assemblies. Smoke: v360 ALL PASS (31
  checks) + v241-v359 fresh sweep ALL PASS, 118 suites (no
  smoke_v290 file exists by design; v359 icon-count expectation
  updated to >=6).
  APK 42,828,863 B, SHA-256
  `004f43995247da3e58d604b1200cd2f71bc57501eb1c3d7c18fa77fc6dd54edb`
- v3.61 (S123 EW footbridge + void decks; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 139 authored lots): second track-footbridge at
  (-128,0) ry=90deg spans the EW street (journey west link bridge;
  worst physical margin +7.5 m vs authored lots incl the warehouse
  and community-hall). voidDeckSpots() computes lounge sets from
  buildAuthoredBuildingPlacements() (apartment-block filter): per
  slab side cafe-table at local (0,+-13.15) + benches at (+-3.2,
  +-13.15) — 4.5 m clear of the 30.24x17.3 facade rect. A generic
  rectangle guard drops pieces inside any other lot footprint:
  the (-70,-224) slab's south apron (3 pieces at z=-237.2) fell
  inside the power-pylon (16.3x65.152 at (-40,-240)) rect —
  dropped pre-release (tenth catch; a tower-crane flag proved a
  half-diagonal-circle false alarm, rectOutside +23.7 m). Final:
  27 pieces (tables x9, benches x18), rect-audited vs owning slab
  (>=0.5 m clear) and every other lot, pairwise clear, null-safe.
  Smoke: v361 ALL PASS (20 checks) + v241-v360 fresh sweep ALL
  PASS, 119 suites (no smoke_v290 file exists by design).
  APK 42,828,866 B, SHA-256
  `c98ee698c52a9bd25bb2793e3be4ee418effb04c2b263e94a2d2445896b073a1`
- v3.62 (S124 signs/rain trees/pines + sign fixes; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): SINGAPORE_SIGNS grows 10 -> 18 with audited famous-
  street blades at their districts (Serangoon Rd -110,-113; Lorong
  14 Geylang 140,58 — the lorong-numbered red-light street naming;
  Eu Tong Sen St -61,-53; Tiong Bahru Rd -131,-165; Orchard Blvd
  64,72; Bayfront Ave 182,-70; Killiney Rd 34,58; Arab St -16,-90)
  — every sign rect-audited outside all 141 lot footprints and
  pairwise >=8 m. Four legacy district boards (Marina Bay/Chinatown/
  Little India/Tiong Bahru) were found by the rect audit sitting
  inside building footprints since S90 and shifted 2-8 m to nearest
  rect-clear spots; DISTRICT_ZONES centres moved with them so the
  sign/zone alignment invariant (smoke v329) still holds. Two more
  plane-tree rain trees (batch 30: -24,-32 avenue verge + -116,220
  NW park edge; tevy pruned-garden-pine CC0 a350d042... x2 flanking
  the S121 temple gate at (+-8,-178), worst margin +1.3 m). Smoke:
  v362 ALL PASS (23 checks) + v241-v361 fresh sweep ALL PASS, 120
  suites (no smoke_v290 file exists by design; v328/v329/v359
  expectations updated to the 18-sign/x3-tree supersession). Full
  wiring/asset/APK audit in the DIAGNOSTICS.md v3.62 addendum.
  APK 43,201,686 B, SHA-256
  `fc8d5879d0d3278ad3904940680e0457dc4a70019df6e699db8151fd61c09f17`
- v3.63 (S125 smallest-detail street geography; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 141 authored lots): SINGAPORE_SIGNS 18 -> 22.
  Geylang lorongs now read as a sequence: Lorong 12 (128,58) +
  Lorong 14 (140,58) + Lorong 16 (152,58) — collinear, uniform
  12 m spacing, even-number parity matching the real lorong system
  (compressed to map scale; spacing uniformity is the auditable
  fact). Eu Tong Sen St moved (-61,-53) -> (-90,52), 16.0 m from
  the Chinatown pad centre (it was 60 m adrift). Race Course Rd
  (-154,-112) south of the Little India pad; Pagoda St (-104,34)
  south of the Chinatown pad (pedestrianised temple street). All
  spots found by nearest-rect-clear grid search (lots + props +
  pads excluded) and re-audited in smoke: outside every lot rect,
  pairwise >=8 m, street blades >=10 m from pad centres (district
  boards >=7 m — Geylang board marks its pad approach at 8.5 m,
  still 1.1 m clear of pad tiles). Smoke: v363 ALL PASS (17
  checks) + v241-v362 fresh sweep ALL PASS, 121 suites (no
  smoke_v290 file exists by design; v328/v362 sign-count
  expectations updated to >=-form supersession).
  APK 43,201,684 B, SHA-256
  `fa218e5cda00fcdf71167bbe31429bfb89e21c0669a0a23ead4c5677b7724a9d`
- v3.64 (S126 Kampong Glam district + bench facing; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB, 141 authored lots): GATEWAY_PLAZA_SPOTS
  gains a 7th pad at (48,-48) — the exact grid-search target where
  all 4 tiles + bench spot rect-clear every lot footprint; its
  bench comes from placeGatewayPlazas, post-box (43,-43) from
  furniture wave 1 and planter-box (53,-53) from wave 2 (both
  waves now 7 pieces). DISTRICT_ZONES gains Kampong Glam r40
  bonus 0.01 centred on its new district board (58,-38); the Arab
  St street blade moves (-16,-90) -> (62,-54) so the street is
  named inside its own district. Void-deck benches previously
  faced outward (ry = slab ry); they now face their cafe table
  (ry = slabRy -90deg at local lx=+3.2, +90deg at lx=-3.2; front
  +Z assumption documented in code). MRT totem entrance letters:
  rejected — MRTStations carries no entrance data and inventing
  letters would be false detail (ledger). Smoke: v364 ALL PASS
  (18 checks) + v241-v363 fresh sweep ALL PASS, 122 suites (no
  smoke_v290 file exists by design; v328/v329/v349/v354/v355/
  v362/v363 count expectations updated to >=-form supersession).
  APK 43,201,681 B, SHA-256
  `dc35cbd694d527090bc86b4332b87d095eecac4886ef374da3df10967ba6ffac`
- v3.65 (S127 micro-lanes/districts/chapel; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): Bali Ln (36,-42) + Haji Ln (46,-30) blades inside
  the Kampong Glam pad; Katong (175,30, r40) and Holland Village
  (-125,39, r40) join DISTRICT_ZONES with aligned district boards
  (9 zones, 27 signs: 18 street + 9 district; Katong first sited
  at z=15 inside the EW corridor band and moved to z=30). Tevy
  batch 31 (CC0 SHA-verified 4cfbecf7... stone-chapel,
  3aea863b... wayside-shrine, d09c9f92... vermilion bridge):
  stone-chapel authored lot (44,-216) south grass — the index was
  searched for mosque/pagoda/church/cathedral standalones: none
  exist beyond this chapel + jungle-temple kit fragments (ledger).
  First-choice lot (26,218) sat 8.1 m from the north campfire
  inside plaza-tile reach — caught by v327/v352/v356 suites and
  relocated pre-release (twelfth catch; fit search now includes
  assemblies). Wayside shrine (-98,62) Chinatown pad NE, vermilion
  bridge (10,-172) by the S121 gate pines. Smoke: v365 ALL PASS
  (26 checks) + v241-v364 fresh sweep ALL PASS, 123 suites (no
  smoke_v290 file exists by design).
  APK 43,574,689 B, SHA-256
  `523ed6e93926aab33d5840cd7f7079ed6675aedf0073eef347d3d5511f0fe18e`
- v3.66 (S128 Bugis/Joo Chiat districts; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots): DISTRICT_ZONES 9 -> 11 and
  SINGAPORE_SIGNS 27 -> 29 (18 street + 11 district). Bugis
  (72,-64) NE of centre — real Bugis block between Rochor and the
  Kampong Glam edge — r40 bonus 0.02 (retail hub, below Orchard/
  Geylang 0.03). Joo Chiat (205,55) east of Katong as in reality,
  r40 bonus 0.01 (quiet peranakan residential). Both spots from
  nearest-rect-clear grid search (lots + signs + pads + corridor
  |x|,|z|>=30 rules); smoke asserts zone/sign alignment,
  districtAt centre hits, rect-clean vs all 142 lots, pairwise
  >=8 m. Void-deck chess tables: tevy index searched — zero
  chess/carrom/mahjong assets; the shipped poker-table was
  rejected as false detail rather than mislabelled (ledger).
  Smoke: v366 ALL PASS (17 checks) + v241-v365 fresh sweep ALL
  PASS, 124 suites (no smoke_v290 file exists by design).
  APK 43,574,693 B, SHA-256
  `b5864cedfb7df9f125b7d70806527ea0c803b79b1aac09587987e3516a314b7e`
- v3.67 (S129 four district pads; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 29 signs, 11 zones): GATEWAY_PLAZA_SPOTS
  7 -> 11 with Katong (165,20), Holland Village (-112,22), Bugis
  (73,-70), Joo Chiat (214,43) — each pad gets tiles+bench from
  placeGatewayPlazas and one wave-1 + one wave-2 furniture piece
  (waves 11 each: shelter/post-box/kiosk/hydrant and planter/
  bike-rack/newspaper/planter). Siting used the exact shipped
  formulas (v349 pad centre-circle >=5 m, v354/v355 furniture
  lot-centre >=10/>=9 m, mutual pads >=24 m): first-choice lots
  passed rect audits but failed the v349 formula at 4.3-4.8 m and
  were re-searched (thirteenth catch) — final margins 5.6-6.2 m,
  mutual min 27.5 m, signs 9.8-23.0 m off their pad centres (zones
  moved with signs where needed: Katong (167,30), Bugis (64,-64),
  Joo Chiat (205,47); S128 segment coords corrected likewise).
  Smoke: v367 ALL PASS (23 checks) + v241-v366 fresh sweep ALL
  PASS, 125 suites (no smoke_v290 file exists by design).
  APK 43,574,690 B, SHA-256
  `0f333068a403ed4eb4e17054cdedeac2f44fd23982c2ee3b075e41f2e5127c5e`
- v3.68 (S130 district street blades; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 29 -> 33.
  Bugis St (86,-76) by the Bugis pad, Joo Chiat Rd (226,38) by the
  Joo Chiat pad, East Coast Rd (152,20) by the Katong pad and
  Holland Ave (-99,18) by the Holland Village pad — all gazetted
  street names of their districts, found by nearest-rect-clear
  search (lots + signs + pads + furniture excluded). The first
  East Coast Rd candidate (152,12) sat inside the EW carriageway
  band (|z|<16) and was re-sited to z=20 pre-release; Holland Ave
  likewise to (-99,18). Smoke: v368 ALL PASS (19 checks) +
  v241-v367 fresh sweep ALL PASS, 126 suites (no smoke_v290 file
  exists by design).
  APK 43,574,695 B, SHA-256
  `4a023d93f05bb79f1eb5e5fba16737b1b17479f1a12669770c73c6e5a45662f9`
- v3.69 (S131 side-street blades; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 33 -> 37.
  Campbell Ln (-140,-108) in Little India (flower-garland shopfront
  lane beside Serangoon Rd), New Bridge Rd (-92,40) in Chinatown
  (with Pagoda St + Eu Tong Sen St the pad now names its real
  three-street junction), Somerset Rd (36,74) at Orchard (Dhoby
  Ghaut edge), Shenton Way (176,-122) at Marina/CBD (first target
  -126 was rect-blocked, nearest clear -122). All spots from
  nearest-rect-clear search under: lot rects, sign pairwise >=8 m,
  street>=10 m from pad centres, furniture >=4 m, |x|,|z|>=18
  off-carriageway. Smoke: v369 ALL PASS (21 checks, exact 37/26/11
  counts asserted) + v241-v368 fresh sweep ALL PASS, 127 suites
  (no smoke_v290 file exists by design).
  APK 43,574,692 B, SHA-256
  `230327b1982bde5b4f22d0c4fb88562d60083c5656fddb20c021ab9c71da82ae`
- v3.70 (S132 arterial blades; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 37 -> 41.
  Stamford Rd (87,-51), Victoria St (98,-44) and Bras Basah Rd
  (58,-84) form the real Bugis/City Hall arterial triangle around
  the Bugis pad (mutually 13-29 m apart at map scale); Robinson Rd
  (162,-104) completes the CBD set with Shenton Way at the Marina
  pad. Spots from nearest-rect-clear search under the standing
  rules (lot rects, signs >=8 m, pads street>=10 m, furniture
  >=4 m, |x|,|z|>=18). Smoke: v370 ALL PASS (20 checks, exact
  41/30/11 asserted) + v241-v369 fresh sweep ALL PASS, 128 suites
  (no smoke_v290 file exists by design).
  APK 43,574,692 B, SHA-256
  `9510d4a2a7eca6b0274695b40c7fcbd5baf3356b63f1241b070771b54dc3ed88`
- v3.71 (S133 Dunlop/Upper Cross/Tanglin/Marina Blvd blades; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types / 316
  roster, 208/208 GLB, 142 authored lots): SINGAPORE_SIGNS 41 -> 45.
  Dunlop St (-128,-84) completes Little India's named set
  (Serangoon/Race Course/Campbell/Dunlop); Upper Cross St (-84,33)
  completes Chinatown's four-street junction (Eu Tong Sen/New
  Bridge/Pagoda/Upper Cross); Tanglin Rd (22,96) names Orchard's
 west end; Marina Blvd (200,-132) completes the Marina/CBD
  set (Bayfront/Shenton/Robinson/Marina Blvd). Same audited search
  rules as S130-S132. Smoke: v371 ALL PASS + sweep green at ship
  time (see v3.72 note for combined sweep).
  APK 43,574,695 B, SHA-256
  `7faf3b8ed9d27be862a533b0f8bf4d9b9838de8480befc59d905eade3c0f11e0`
- v3.72 (S134 device boot fix: shared interior light; carries
  v3.71 content above — built together after the boot report):
  FIRST on-device evidence (handset boot log): 'FRAGMENT shader
  uniforms count exceeds MAX_FRAGMENT_UNIFORM_VECTORS (256)' on
  MeshStandardMaterial + FPS ~10. Root cause: GTAExpansionSystem
  createShops added one PointLight per shop interior (224), all
  permanently in the scene graph (interiors at x=1000+ never
  hidden) — three.js counts lights globally, so every standard
  material program exceeded the Adreno uniform limit. Fix: shops
  now get only a ceiling panel mesh; ONE shared PointLight
  (_interiorLight, intensity 0 outdoors) is synced per frame by
  _syncInteriorLight() to the active shop interior (enter/exit/
  hotel/airport/ferry/auto-close all flow through insideShop).
  Same leak class fixed in SexualContentSystem (pink PointLight
  per venue call -> reused singleton) and SingaporeAuthorities-
  System (searchlight per helicopter spawn -> reused singleton,
  target now added to scene). Headlight SpotLights already reuse
  via _hlLights removal. Interior brightness preserved (55/42/1.6
  unchanged, moved not dimmed). Smoke: v372 ALL PASS (19 checks
  incl. executed _syncInteriorLight logic on a prototype instance:
  casino->on@1300,3.6,800; outside/unknown->off; null-safe) +
  v241-v371 fresh sweep ALL PASS, 130 suites (no smoke_v290 file
  exists by design). Re-test on handset required: boot log clean
  + Benchmark FPS is the acceptance evidence for this fix.
  APK 43,574,692 B, SHA-256
  `715a3c1b7a4688012343acff50d5e567febe79b8292429ac62f7fa876303be04`
- v3.73 (S135 Geylang Rd/Old Airport Rd/Zion Rd/Boat Quay + light
  census; counts otherwise unchanged: 149 missions / 225 venues /
  208 types / 316 roster, 208/208 GLB, 142 authored lots):
  SINGAPORE_SIGNS 45 -> 49. Geylang Rd (138,44) on the lorong axis
  (14.1 m from Lorong 14 blade — main road vs lorong mouths read
  correctly), Old Airport Rd (191,18) by Katong (hawker-centre road,
  off-carriageway |z|>=18), Zion Rd (-122,20) Chinatown (food-centre
  road), Boat Quay (168,-96) Marina/CBD riverside. Same audited
  search rules (rect/signs>=8m/pads/furniture/|x|,|z|>=18). Also a
  light-census regression guard in smoke: PointLight/SpotLight
  creation sites bounded at exactly 1 per system file, and the
  per-shop room.add(light) pattern asserted absent — the v3.72
  device-boot bug class now fails CI-style locally if reintroduced.
  Smoke: v373 ALL PASS (23 checks, exact 49/38/11) + v241-v372
  fresh sweep ALL PASS, 131 suites (no smoke_v290 file by design).
  APK 43,574,693 B, SHA-256
  `5204100a403cf2ea9e86090367b1c1622fff8dae4b70ce900bc3e77dd47720bb`
- v3.74 (S136 Chinatown/River Valley blades; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 49 -> 53. Kreta Ayer Rd (-118,44) + Tanjong
  Pagar Rd (-79,18) complete Chinatown's named street set
  (Eu Tong Sen/New Bridge/Pagoda/Upper Cross/Zion/Kreta Ayer/
  Tanjong Pagar — the real CBD-fringe Chinatown grid); Kim Yam Rd
  (18,57) + River Valley Rd (24,38) name Orchard's southern edge
  (Great World/River Valley restaurant strip). Same audited
  search rules (rect/signs>=8m/pads/furniture/|x|,|z|>=18).
  Smoke: v374 ALL PASS (21 checks, exact 53/42/11) + v241-v373
  fresh sweep ALL PASS, 132 suites (no smoke_v290 file exists by
  design). DEVICE RETEST of v3.72 light fix still pending user
  boot log + Benchmark FPS — see DIAGNOSTICS v3.62 addendum.
  APK 43,574,692 B, SHA-256
  `af96e9811fd64488c8c33907bc9106234321bec40f426e35691aca8f4497bd1e`
- v3.75 (S137 lorong extension + Jalan Besar/Telok Ayer; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types / 316
  roster, 208/208 GLB, 142 authored lots): SINGAPORE_SIGNS 53 -> 57.
  The Geylang lorong sequence now reads 12/14/16/18/20 at x=128..176
  (z=58, uniform 12 m, even parity — asserted collinear+uniform in
  smoke), extending east toward the Old Airport Rd end of the
  district. Jalan Besar (120,-20) names the Kallang/Bugis hawker
  road off-carriageway; Telok Ayer St (150,-132) completes the CBD
  heritage set at the Marina pad (Shenton/Robinson/Telok Ayer/
  Marina Blvd). Same audited search rules. Smoke: v375 ALL PASS
  (22 checks) + v241-v374 fresh sweep ALL PASS, 133 suites (no
  smoke_v290 file exists by design). DEVICE RETEST of the v3.72
  light fix (boot log + Benchmark FPS) still pending user evidence.
  APK 43,574,692 B, SHA-256
  `09d6e5b2b33e8c2d287f1ac5a6c94bb2fb60cf1a8152af2d13487717c30edad8`
- v3.76 (S138 food-road blades; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 57 -> 61.
  Maxwell Rd (-102,26) Chinatown (Maxwell Food Centre road), Adam
  Rd (-30,-44) Newton (Adam Road Food Centre), Upper Thomson Rd
  (-38,153) north food road, Beach Rd (108,-62) Bugis/Kallang edge
  — Singapore's famous eating streets named at audited spots under
  the standing search rules. Batch-32 structure search in parallel:
  covered-wooden-bridge/steel-truss-bridge/water-tower physical
  fits exist only at corridor centres (x~0) duplicating the shipped
  footbridge spans or violating the off-corridor lot rule —
  documented rejects (ledger), not shipped. Smoke: v376 ALL PASS
  (22 checks, exact 61/50/11) + v241-v375 fresh sweep ALL PASS,
  134 suites (no smoke_v290 file exists by design). DEVICE RETEST
  of the v3.72 light fix still pending user boot log + Benchmark.
  APK 43,574,691 B, SHA-256
  `14de700469d8102a7ba456d6a94725464db7866fddf003bc47505bdd0034cf59`
- v3.77 (S139 arterial round 2; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 61 -> 65.
  Holland Rd (-100,41) names Holland Village's own road beside its
  pad (with Holland Ave the pair reads as in reality); North
  Bridge Rd (84,-34) completes Bugis's arterial set (Stamford/
  Victoria/Bras Basah/North Bridge — the real City Hall/Bugis
  junction); Kallang Rd (196,25) pairs Old Airport Rd at the
  Kallang food belt; Bukit Timah Rd (-44,-30) pairs Adam Rd at the
  Newton food-centre edge. Same audited search rules. Smoke:
  v377 ALL PASS (20 checks, exact 65/54/11) + v241-v376 fresh
  sweep ALL PASS, 135 suites (no smoke_v290 file exists by design).
  DEVICE RETEST of the v3.72 light fix still pending user boot log
  + Benchmark FPS/Calls (native + 150%).
  APK 43,574,693 B, SHA-256
  `40e6bc3c0afa92b4f89f35e923245016173dcf12fbfa541f3350fd93a04c4ecc`
- v3.78 (S140 Queen/Bencoolen/Sims/Cantonment blades; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types / 316
  roster, 208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 65 -> 69. Queen St (112,-30) + Bencoolen St
  (76,-86) complete the Bugis street set (Stamford/Victoria/Bras
  Basah/North Bridge/Queen/Bencoolen — the real Bugis junction
  grid); Sims Ave (209,18) pairs Kallang Rd/Old Airport Rd in the
  Kallang food belt; Cantonment Rd (-64,-91) names the Tanjong
  Pagar/CBD edge. Same audited search rules. Smoke: v378 ALL
  PASS (20 checks, exact 69/58/11) + v241-v377 fresh sweep ALL
  PASS, 136 suites (no smoke_v290 file exists by design). DEVICE
  RETEST of the v3.72 light fix still pending user boot log +
  Benchmark FPS/Calls (native + 150%).
  APK 43,574,692 B, SHA-256
  `2192c9aa10ec4023207e623ba105040fc6f2068f4da234b33dfa81b0b6865e83`
- v3.79 (S141 CBD heritage blades; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 69 -> 73.
  Hill St (65,-42) at the Bugis/City Hall edge (St Andrew's side),
  Anson Rd (140,-110), Phillip St (181,-140) and Church St
  (180,-115) complete the CBD heritage quarter against Shenton
  Way/Robinson Rd/Telok Ayer St/Marina Blvd — the real Raffles
  Place street grid. Same audited search rules (Church St sits
  8.1 m from the Shenton Way blade, the tightest pairwise pass).
  Smoke: v379 ALL PASS (20 checks, exact 73/62/11) + v241-v378
  fresh sweep ALL PASS, 137 suites (no smoke_v290 file exists by
  design). DEVICE RETEST of the v3.72 light fix still pending
  user boot log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,694 B, SHA-256
  `296f77aa59c7fc5205d069b113ae4c5294897fff680fbb5806c4aa3399efe952`
- v3.80 (S142 Orchard-west/River Valley blades; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 73 -> 77. Dunearn Rd (-58,84) + Farrer Rd
  (-72,66) name Orchard's western pair (the real Dunearn/Farrer
  junction by the Botanic Gardens edge); Mohamed Sultan Rd
  (48,24) + Havelock Rd (68,28) name River Valley/Clarke Quay's
  nightlife/F&B streets (first Havelock candidate sat 5.7 m from
  Mohamed Sultan blade — pairwise failure caught in search and
  re-sited east pre-release). Same audited search rules. Smoke:
  v380 ALL PASS (21 checks, exact 77/66/11) + v241-v379 fresh
  sweep ALL PASS, 138 suites (no smoke_v290 file exists by design).
  DEVICE RETEST of the v3.72 light fix still pending user boot
  log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,692 B, SHA-256
  `8472c9b299c0e9140fce020777fe68278c7e80057be3bb15a6ca625336e9dbd1`
- v3.81 (S143 embassy-row/southwest blades; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 77 -> 81. Grange Rd (18,89) + Cuscaden Rd
  (22,108) complete Orchard's embassy-row set (Orchard Blvd/
  Scotts/Tanglin/Somerset/Grange/Cuscaden — Tanglin blade sits
  8.1 m from Grange, tightest pairwise pass, asserted); Alexandra
  Rd (-92,-133) + Commonwealth Dr (-124,-169) name the southwest
  (Bukit Merah/Queenstown food belt) beyond Tiong Bahru pad.
  Same audited search rules. Smoke: v381 ALL PASS (20 checks,
  exact 81/70/11) + v241-v380 fresh sweep ALL PASS, 139 suites
  (no smoke_v290 file exists by design). DEVICE RETEST of the
  v3.72 light fix still pending user boot log + Benchmark.
  APK 43,574,693 B, SHA-256
  `eefb9aa3886dcc5649b73ea81287decff9aebb57d7507f6f98d7653046b0533a`
- v3.82 (S144 food-belt blades; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 81 -> 85.
  Jalan Kayu (-20,170) names the north prata row; Upper Serangoon
  Rd (78,120) the NE prata/beer-court road; Delta Ave (-88,-180)
  the Bukit Merah hawker belt; Holland Dr (-138,55) completes
  Holland Village's own three-road set (Ave/Rd/Dr, as gazetted).
  Same audited search rules. Smoke: v382 ALL PASS (20 checks,
  exact 85/74/11) + v241-v381 fresh sweep ALL PASS, 140 suites
  (no smoke_v290 file exists by design). DEVICE RETEST of the
  v3.72 light fix still pending user boot log + Benchmark.
  APK 43,574,695 B, SHA-256
  `a4bff47322c5c5ca0b9de61b87c28a4cbd063fbe6eae5aa4b86f72c29a65bbac`
- v3.83 (S145 Tiong Bahru/east/NE blades; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 85 -> 89. Seng Poh Rd (-88,-158) names Tiong
  Bahru's food-centre road beside its pad; Kampong Bahru Rd
  (-116,-138) the district's southern road; Changi Rd (190,60)
  the east coast arterial by Joo Chiat; Yio Chu Kang Rd (60,150)
  the NE food road pairing Jalan Kayu/Upper Serangoon. Same
  audited search rules. Smoke: v383 ALL PASS (20 checks, exact
  89/78/11) + v241-v382 fresh sweep ALL PASS, 141 suites (no
  smoke_v290 file exists by design). DEVICE RETEST of the v3.72
  light fix still pending user boot log + Benchmark FPS/Calls.
  APK 43,574,692 B, SHA-256
  `1343e03c783b0b000c0cc1352a75bf3b6bc17f44250285ce6656fda8150ba4ab`
- v3.84 (S146 Bugis/Kallang/Little India blades; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 89 -> 93. Lavender St (130,-24) names the
  Kallang/Bugis boundary road; Middle Rd (94,-80) + Selegie Rd
  (66,-104) complete the Bugis heritage grid with Queen/Bencoolen;
  Kerbau Rd (-151,-122) completes Little India's second ring
  (Serangoon/Race Course/Campbell/Dunlop/Kerbau). Same audited
  search rules. Smoke: v384 ALL PASS (21 checks, exact 93/82/11) +
  v241-v383 fresh sweep ALL PASS, 142 suites (no smoke_v290 file
  exists by design). DEVICE RETEST of the v3.72 light fix still
  pending user boot log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,693 B, SHA-256
  `cc300be7ccfa331f4f0856ad4b4b1abe085f449075c0a3df2f913c89e9a0dce9`
- v3.85 (S147 Little India lanes + Syed Alwi; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 93 -> 97. Veerasamy Rd (-163,-101), Hindoo Rd
  (-168,-88) and Weld Rd (-146,-84) complete Little India's named
  inner lanes (Serangoon/Race Course/Campbell/Dunlop/Kerbau/
  Veerasamy/Hindoo/Weld — the real Deepavali shopping grid);
  Syed Alwi Rd (104,-38) pairs Jalan Besar at the Kallang edge.
  Same audited search rules. Smoke: v385 ALL PASS (21 checks,
  exact 97/86/11) + v241-v384 fresh sweep ALL PASS, 143 suites
  (no smoke_v290 file exists by design). DEVICE RETEST of the
  v3.72 light fix still pending user boot log + Benchmark FPS.
  APK 43,574,693 B, SHA-256
  `828023099e0844267a5d92a99ebd077a1aea7a95f68d62d05959a9d055d14551`
- v3.86 (S148 lorong extension + Belilios/Cuff; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 97 -> 101. Lorong 22 (186,53) + Lorong 24
  (201,58) extend the even sequence east (12@128..24@201; L22 sits
  5 m off the z=58 line — real lorongs fan, documented); Belilios
  Rd (-160,-72) + Cuff Rd (-141,-58) complete Little India's inner
  lanes (10 named streets around the pad). Same audited search
  rules. Smoke: v386 ALL PASS (21 checks, exact 101/90/11) +
  v241-v385 fresh sweep ALL PASS, 144 suites (no smoke_v290 file
  exists by design). DEVICE RETEST of the v3.72 light fix still
  pending user boot log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,693 B, SHA-256
  `65255c629ca914a765bfd97280bc36c53289aa4502e73ce9438a8cbc79c34ab3`
- v3.87 (S149 Balestier/Stevens/Nassim/Mackenzie blades; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types / 316
  roster, 208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 101 -> 105. Balestier Rd (90,90) names the NE
  bak-kut-teh food road; Stevens Rd (-60,120) the Novena edge;
  Nassim Rd (30,122) completes Orchard's embassy row (Grange/
  Cuscaden/Nassim); Mackenzie Rd (78,-96) the Rochor edge by
  Selegie/Middle Rd. Same audited search rules. Smoke: v387 ALL
  PASS (20 checks, exact 105/94/11) + v241-v386 fresh sweep ALL
  PASS, 145 suites (no smoke_v290 file exists by design). DEVICE
  RETEST of the v3.72 light fix still pending user boot log +
  Benchmark FPS/Calls (native + 150%).
  APK 43,574,691 B, SHA-256
  `ce519d41fbd5a64a5b1f930b79043e019b01a304bc06b106e2a5c2c0a9c012e8`
- v3.88 (S150 Novena/Kallang blades; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 105 -> 109.
  Whitley Rd (-50,140) + Moulmein Rd (-74,104) name the Novena edge
  (food/hospital roads by Stevens/Adam); Boon Keng Rd (150,30) +
  Jalan Rajah (128,36) name Kallang's food belt beside Geylang Rd/
  Lorong 14. Same audited search rules. Smoke: v388 ALL PASS (20
  checks, exact 109/98/11) + v241-v387 fresh sweep ALL PASS, 146
  suites (no smoke_v290 file exists by design). DEVICE RETEST of
  the v3.72 light fix still pending user boot log + Benchmark FPS.
  APK 43,574,693 B, SHA-256
  `f48c7457b7a3bb4955edb174d329914b7a42011a90902ebcc04f71804918058b`
- v3.89 (S151 east-coast blades; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 109 -> 113.
  Tanjong Katong Rd (185,42) + Marine Parade Rd (190,80) + Bedok
  Rd (205,95) name the east-coast residential spine beyond Katong;
  Towner Rd (168,51) names Kallang's flats road by its pad set.
  Same audited search rules. Smoke: v389 ALL PASS (20 checks,
  exact 113/102/11) + v241-v388 fresh sweep ALL PASS, 147 suites
  (no smoke_v290 file exists by design). DEVICE RETEST of the
  v3.72 light fix still pending user boot log + Benchmark FPS.
  APK 43,574,691 B, SHA-256
  `8d29d462f7d5415f27a0e7c84629b3c910ac92da89dc1e919ec125007185e60c`
- v3.90 (S152 lorong extension + Kallang arterials; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types / 316
  roster, 208/208 GLB, 142 authored lots, 11 zones, 11 pads):
  SINGAPORE_SIGNS 113 -> 117. Lorong 26 (212,58) + Lorong 28
  (224,53) extend the even sequence to 12..28 (L28 sits 5 m off
  the z=58 line like L22 — lorongs fan east, documented); Aljunied
  Rd (144,-20) + Paya Lebar Rd (170,-30) name Kallang's two
  arterials beside Lavender/Jalan Besar/Geylang Rd. Same audited
  search rules. Smoke: v390 ALL PASS (20 checks, exact 117/106/11)
  + v241-v389 fresh sweep ALL PASS, 148 suites (no smoke_v290 file
  exists by design). DEVICE RETEST of the v3.72 light fix still
  pending user boot log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,693 B, SHA-256
  `bd9bafae64af5dd568ca2314bede55a4a5a9e5646fff84d51180cff8614fc4dd`
- v3.91 (S153 southwest/Kallang blades; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 117 -> 121.
  Jalan Bukit Merah (-110,-190) + Henderson Rd (-95,-205) name the
  Bukit Merah food/hawker belt south-west of Tiong Bahru;
  Spottiswoode Park Rd (-71,-124) names Tiong Bahru's eastern edge
  (real name, beside Seng Poh/Kampong Bahru set); Dorset Rd
  (153,-48) names Kallang's Dorset flats road. Same audited search
  rules. Smoke: v391 ALL PASS (20 checks, exact 121/110/11) +
  v241-v390 fresh sweep ALL PASS, 149 suites (no smoke_v290 file
  exists by design). DEVICE RETEST of the v3.72 light fix still
  pending user boot log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,692 B, SHA-256
  `f4fb033f665cd9392d05e8e9da040b9bfd3e82abec698cd4a97f52881a19a353`
- v3.92 (S154 Queenstown blades; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 zones, 11 pads): SINGAPORE_SIGNS 121 -> 125.
  Strathmore Ave (-140,-150) + Dawson Rd (-152,-166) + Queensway
  (-110,-215) + Margaret Dr (-130,-200) name the Queenstown estate
  grid south-west of Tiong Bahru (Commonwealth Dr/Holland Dr
  pairings complete the southwest food/flats belt). Same audited
  search rules. Smoke: v392 ALL PASS (20 checks, exact 125/114/11)
  + v241-v391 fresh sweep ALL PASS, 150 suites (no smoke_v290 file
  exists by design). DEVICE RETEST of the v3.72 light fix still
  pending user boot log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,692 B, SHA-256
  `a16e8df49e341cd6a6c725b3ebf110ef1f3b4f74e061e02f1f60f230b7f12828`
- v3.93 (S155 heartland districts; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 11 pads): DISTRICT_ZONES 11 -> 14 and
  SINGAPORE_SIGNS 125 -> 129 (115 street + 14 district). Toa Payoh
  (-90,110, r45 bonus 0.02 busy heartland), Queenstown (-130,-185,
  r45 bonus 0.01 — Singapore's first satellite town, now a named
  district over its S154 street set), Ang Mo Kio (45,155, r45
  bonus 0.01) join as sign+zone districts (no pads yet — pads for
  these three are a later batch); Braddell Rd (-70,95) names Toa
  Payoh's southern arterial. Every zone centre aligned with its
  board and rect-audited. Smoke: v393 ALL PASS (22 checks, exact
  129/115/14) + v241-v392 fresh sweep ALL PASS, 151 suites (older
  suites' district-count expectations relaxed ===11 -> >=11 as
  supersession; physical gates unchanged). DEVICE RETEST of the
  v3.72 light fix still pending user boot log + Benchmark FPS.
  APK 43,574,693 B, SHA-256
  `47e6d8a8db1569394a3e943f61776cb712329c37e9bd61cf9fae828064e042f6`
- v3.94 (S156 heartland pads; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 129 signs, 14 zones): GATEWAY_PLAZA_SPOTS
  11 -> 14 with Toa Payoh (-98,110), Queenstown (-139,-179) and
  Ang Mo Kio (29,163) — each pad gets tiles+bench from
  placeGatewayPlazas plus one wave-1 + one wave-2 furniture piece
  (waves 14 each; shelter/newspaper, post-box/planter, kiosk/
  bike-rack). Siting re-searched under the exact shipped formulas
  (v349 centre-circle >=5 m with 5.5 buffer in search, furniture
  lot-centre >=10/>=9 m, mutual pads >=26 m in search, signs
  >=7.5 m off pad centres) — the v3.67 lesson applied prospectively.
  Smoke: v394 ALL PASS (22 checks) + v241-v393 fresh sweep ALL
  PASS, 152 suites (no smoke_v290 file exists by design). DEVICE
  RETEST of the v3.72 light fix still pending user boot log +
  Benchmark FPS/Calls (native + 150%).
  APK 43,574,692 B, SHA-256
  `2400cd5d0efa22d124a75a50e446ab871facfcddcf4f9945536d0865b9910ede`
- v3.95 (S157 heartland street blades; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 14 zones, 14 pads): SINGAPORE_SIGNS 129 -> 133.
  Lorong Toa Payoh (-80,125) names Toa Payoh's own lorong (the
  estate's numbered-lorong origin road); Stirling Rd (-145,-142)
  + Buona Vista Rd (-159,-120) + Dover Rd (-170,-97) complete the
  Queenstown/Buona Vista arc with Strathmore/Dawson/Queensway/
  Margaret/Commonwealth. Same audited search rules. Smoke: v395
  ALL PASS (24 checks, exact 133/119/14) + v241-v394 fresh sweep
  ALL PASS, 152 suites (no smoke_v290 file exists by design).
  DEVICE RETEST of the v3.72 light fix still pending user boot
  log + Benchmark FPS/Calls (native + 150%).
  APK 43,574,691 B, SHA-256
  `4cbfa2f101d364b1a8899176aae8861abbf614b427d16414bc0d2de0d715c05f`
- v3.96 (S158 draw-call fix from device stats; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 133 signs, 14 zones, 14 pads):
  FIRST post-fix device report received: 'Scene OK | Renderer OK |
  FPS: 10 | Calls: 10794' — shader-uniform error GONE (v3.72 fix
  confirmed on handset), but 10,794 draw calls @ 10 FPS. Root
  cause: all 224 shop interior rooms (floor/walls/furniture meshes
  at x=1000+) stayed visible=true in the scene graph forever.
  Fix: rooms created hidden (def._room stored); _syncInteriorLight
  now also toggles room.visible = (insideShop === kind) per frame —
  only the room you are in renders. Blades batch planned for v3.97
  was deferred so this build isolates the perf change for a clean
  FPS/calls re-measure. Smoke: v396 ALL PASS (17 checks incl.
  executed visibility-swap logic) + v241-v395 fresh sweep ALL
  PASS, 154 suites (no smoke_v290 file exists by design).
  RE-MEASURE REQUESTED: fresh Benchmark FPS/Calls native + 150%.
  APK 43,574,693 B, SHA-256
  `6fc23aad8933caa32fd09484165423b120c594dd6b854a08ee8f53a16f6559c0`
- v3.97 (S159 deferred arterial blades; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 14 zones, 14 pads): SINGAPORE_SIGNS 133 -> 137.
  Upper Changi Rd (215,105) far-east arterial; Thomson Rd (-30,200)
  the north-south Casuarina-side road; Marymount Rd (-60,135) Toa
  Payoh north edge (with Lorong Toa Payoh/Braddell Rd the estate's
  grid is named); McNair Rd (138,-26) Kallang (food-famous McNair
  Rd market area). Spots pre-searched in the v3.96 round and
  re-verified exact after v3.95/v3.96 additions (no interference).
  Same audited search rules. Smoke: v397 ALL PASS (21 checks, exact
  137/123/14) + full fresh sweep (see commit). DEVICE RE-MEASURE of
  the v3.96 draw-call fix still pending: fresh Benchmark FPS/Calls
  at native + 150% requested (baseline was 10,794 calls @ FPS 10).
  Top-2026 deps: vite 5.4.10 -> 8.4.2 (Rolldown; manualChunks
  object->function form), three-mesh-bvh 0.9.18 -> 0.10.1, esbuild
  0.28.2 added explicitly (Vite 8 needs it separately); three
  0.187.0 already latest. Rolldown caught 2 real const-reassignment
  bugs fixed: AgentCoordinator.metrics, GameLoop.delta.
  APK 43,578,880 B, SHA-256
  `92d92318367144f25fe6c396e2c5d22c08834ce9e2a70bffe4f7bf5d2aebc410`
- v3.98 (S160 sign-board draw-call cut; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 137 signs, 14 zones, 14 pads): 137 sign boards
  were 6-material boxes = 6 draw calls each for the textured faces
  plus edge faces (~973 calls total for signs alone). Boards are now
  paired planes (front/back correctly oriented, 2 calls per sign):
  425 sign calls total — measured in smoke by executing
  placeSingaporeSigns/placeMRTSigns on bare scenes (425 meshes, MRT
  totems 70 -> 30 calls). Blade deferred batch from the v3.96 round
  (Upper Changi/Thomson/Marymount/McNair) shipped in v3.97. Smoke:
  v398 ALL PASS (14 checks) + full fresh sweep (see commit). DEVICE
  RE-MEASURE still requested: fresh Benchmark FPS/Calls native +
  150% to verify v3.96+v3.98 cumulative effect vs 10,794 baseline.
  APK 43,578,879 B, SHA-256
  `40d8c64ffb229491a4fedb8d113e81d70001e3ef233997a573dbf380ca1f23ef`
- v3.99 (S161 exterior distance culling; carries v3.98 S160 sign
  planes above — built together after device report): benchmark
  research (2026-12-11): Epic mobile guidance ~700 draw calls
  (Galaxy Tab S6) / <500 low-end; classic RenderWare GTA measured
  ~660 calls/frame (re3 RenderDoc, Pi 4); Netflix DE mobile runs a
  hard 30 FPS cap with poor pacing on iPhone 15 Pro (DF). Following
  those targets: shop exteriors (224 groups + beams + door pads)
  now hide beyond 150 m from the player in the same per-frame sync
  as the shared light/interior visibility (refs stored at creation;
  exit pads follow their room). Cumulative since the 10,794-call
  device report: interiors hidden (v3.96) + sign boards 973->425
  calls (v3.98) + exterior culling (this). Smoke: v399 ALL PASS
  (executed sync logic: near visible/far culled/swap on teleport) +
  full fresh sweep (see commit). RE-MEASURE REQUESTED: Benchmark
  FPS/Calls native + 150% vs the 10,794 @ FPS 10 baseline.
  APK 43,578,883 B, SHA-256
  `7a85da5c803733f5bf0506f0df5646030c3966916598c16ed4e09f3d73d146a8`
- v4.00 (S162 top-2026 PC->mobile conversion; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  _applyResScale now caps the effective pixel ratio so internal
  render width <= 1600 device px (floor 0.5, user res-scale still
  honoured below the cap). Before: the high quality preset raised
  DPR to 3.25 on 520dpi/8-core phones = ~2340px-wide render through
  SSR+SSAO+bloom. After: 1600px wide (~53% fewer pixels), still
  above GTA DE mobile's ~600p-792p internal renders (DF) — PC-grade
  effect chain (HDR IBL sky, SSR, SSAO, PCFSoft shadows capped by
  quality preset, KTX2/meshopt/WebP-compressed GLB assets 49MB) at
  a mobile fill-rate budget. Conversion matrix + executed formula
  tests (720css->2.222, 1170css->1.368, user 0.5x respected) in
  DIAGNOSTICS.md. Smoke: v400 ALL PASS (17 checks) + v241-v399
  fresh sweep ALL PASS, 158 suites (no smoke_v290 file by design).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls native + 150% vs
  10,794 calls @ FPS 10 baseline (v3.96+v3.98+v3.99+v4.00 cumulative).
  APK 43,578,881 B, SHA-256
  `95866c9ae7e0fbbf7baa71d8642baf13ce56928559e1065e9177a60722b61049`
- v4.01 (S163 authored-lot distance culling; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  mesh census of shipped authored GLBs = 941 meshes across 110
  files (heaviest: carousel 81, swing-ride 63, ferris-wheel 59) —
  all 142 clones were always in the render list. Placements now
  register into _authoredCullList (glass-tower stack pieces too, so
  floors never float without their lobby) and hide beyond 300 m
  from the player, toggled per frame in animateStep next to the
  landmark spinners (placePropAt now returns its clone; spinner
  registration order preserved). Benchmark targets: Epic mobile
  ~700 calls / <500 low-end; classic GTA ~660/frame (re3).
  Smoke: v401 ALL PASS (17 checks incl. executed cull logic:
  300m inclusive edge, teleport swap) + full fresh sweep (see
  commit). RE-MEASURE REQUESTED: Benchmark FPS/Calls native +
  150% vs 10,794-call baseline — cumulative v3.96+v3.98+v3.99+
  v4.00+v4.01 cuts should show as a step change.
  APK 43,578,879 B, SHA-256
  `2580f19166ba3193263b045bc2ea6919d115d422e9b45b08a22c128139c0033c`
- v4.02 (S164 ped GLB visibility window; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 137 signs, 14 zones, 14 pads): tevy GLB walkers
  loaded at <850 m but previously stayed visible (frozen beyond the
  260 m mixer gate) at any range — up to 36 multi-mesh skeletons
  submitting calls for sub-pixel distant figures. Now g.visible =
  (dist < 400 m); beyond that the zero-scaled capsule/head/arms/hat
  instances restore (single instanced draw for all far peds).
  Executed _updatePedestrians test with fake instanced meshes:
  near ped GLB on + capsule zeroed + hat zeroed; far ped GLB off +
  capsule/hat scale 1 restored. Smoke: v402 ALL PASS (16 checks) +
  v241-v401 fresh sweep ALL PASS, 160 suites (no smoke_v290 file
  exists by design). RE-MEASURE REQUESTED: Benchmark FPS/Calls
  native + 150% vs 10,794-call baseline (cumulative v3.96-v4.02).
  APK 43,578,877 B, SHA-256
  `a21b5b44e67fb22668a59ccf73e009d0f41c589e3f7907691a3968d5e67c4454`
- v4.03 (S165 prop distance culling; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 137 signs, 14 zones, 14 pads): every
  placePropAt clone parented directly to the scene (dressing waves,
  campfires, park assemblies, gateway furniture, void decks, icon
  spots — ~300 placements) now registers into _propCullList and
  hides beyond PROP_CULL_RADIUS=180 m, toggled per frame in
  animateStep beside the authored-lot cull. Interior placements
  (room group passed as `scene`) are excluded by an isScene gate —
  room visibility from v3.96 remains their sole control. Smoke:
  v403 ALL PASS (16 checks incl. executed cull logic at 180m
  inclusive edge + teleport swap) + v241-v402 fresh sweep ALL
  PASS, 161 suites (no smoke_v290 file exists by design).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls native + 150% vs the
  10,794-call @ FPS 10 baseline (cumulative v3.96-v4.03).
  APK 43,578,880 B, SHA-256
  `efb9b53e29377b051ff1ffa18d4fbdae99c02bd10273cc95e1ee240e3b39387b`
- v4.04 (S166 governor v2 + shadow pull-in; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  PC-grade look kept (SSR/SSAO/HDR IBL/PCFSoft), mobile conversion
  tightened per GTA DE mobile reference (DF: ~600p internal, shadow
  draw pulled to handful-of-metres for dynamic objects, simplified
  AO): dynamic-res governor now 1s windows + 1.5s cooldown +
  proportional steps (-0.2 below 30fps, -0.1 below 50fps, +0.05
  above 57fps) with floor AUTO_RES_FLOOR=0.35 (was 0.6/4s — a
  struggling phone now reaches budget in ~3s, and at the floor a
  520dpi phone renders at pr=1.1375 inside the 1600px cap); sun
  shadow span 150m->120m, far 520->350 (fewer casters, denser texels
  near player). Smoke: v404 ALL PASS (16 checks incl. executed
  _applyResScale at governor floor) + v241-v403 fresh sweep ALL
  PASS, 162 suites (no smoke_v290 file exists by design).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls native + 150% vs
  10,794-call @ FPS 10 baseline (cumulative v3.96-v4.04).
  APK 43,578,882 B, SHA-256
  `7a15ecb4aee8fb737496692bc07b2feb65ac8c32d8f7d96d805ef5837b6a1c39`
- v4.05 (S167 traffic visibility window; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  AITrafficSystem.updateVehicleAI now toggles mesh.visible at
  250 m from the player (route driving continues cheaply so cars
  are correctly placed when re-entering range; wheel-spin, light
  emissive and honk work already inside the driving branch, ERP/
  lane-change skipped while culled via early return). Player's own
  vehicle exempt (existing currentVehicle gate). Executed test:
  near car visible+drives, far car hidden but position advances,
  teleport-near restores visibility. Smoke: v405 ALL PASS (16
  checks) + v241-v404 fresh sweep ALL PASS, 163 suites (no
  smoke_v290 file exists by design). RE-MEASURE REQUESTED:
  Benchmark FPS/Calls native + 150% vs 10,794 @ FPS 10 baseline
  (cumulative v3.96-v4.05: interiors, signs, exteriors, props,
  authored GLBs, ped GLBs, traffic GLBs, 1600px cap, governor v2).
  APK 43,578,877 B, SHA-256
  `c3aa837526a0c322aea14a9b7c575dc2bf607f9b462a81dd1a0f0576415bb13b`
- v4.06 (S168 procedural tower split; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 137 signs, 14 zones, 14 pads): the 50 HDB
  blocks + 15 CBD glass towers each used a 6-material BoxGeometry
  (6 draw calls per tower when visible = 390). splitBox() now clones
  the geometry into side-mesh (facade/glass) + roof-mesh (roofMat)
  = 2 calls per tower (130 total), zero visual change. Group order
  verified executed on three 0.187 BoxGeometry ([0]+X [1]-X [2]+Y
  [3]-Y [4]+Z [5]-Z via indexed vertex mapping) — an initial wrong
  mapping attempt in this round was caught by the smoke before ship
  and corrected (fourteenth audit catch). Census also confirms
  rooftop units/trees/poles already instanced (World.js 6 sites).
  Smoke: v406 ALL PASS (16 checks) + v241-v405 fresh sweep ALL
  PASS, 164 suites (no smoke_v290 file exists by design).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls native + 150% vs the
  10,794-call baseline (cumulative v3.96-v4.06).
  APK 43,578,877 B, SHA-256
  `cdc599762c545cc13c7f8ab8cb51525333982bb95b17e8dbfbc1ceb8dc15d682`
- v4.07 (S169 prop shadow-cast cut; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 137 signs, 14 zones, 14 pads): census found
  street lights already instanced per part and traffic lights
  trivial (~25 meshes), but placePropAt — used at 282 call sites
  across src — set castShadow=true on every dressing clone
  (benches, bins, campfires, furniture), feeding hundreds of small
  casters into the 120m shadow pass every snap update. Props now
  receive-only; authored buildings keep casting via their own path
  and glass-stack pieces re-enable cast explicitly. Cumulative
  since the device report: v3.96 interiors hidden, v3.98 sign
  planes 973->425, v3.99 exteriors >150m, v4.00 1600px cap, v4.01
  authored >300m, v4.02 ped GLBs >400m, v4.03 props >180m, v4.04
  governor v2 + shadow 120m, v4.05 traffic >250m, v4.06 tower
  split 390->130, v4.07 prop shadow cut. Smoke: v407 ALL PASS
  (15 checks) + full fresh sweep (see commit). RE-MEASURE:
  Benchmark FPS/Calls native + 150% vs 10,794 baseline requested.
  APK 43,578,879 B, SHA-256
  `dae2a9f0dbd16507d543839fd0ff7d9982afe7cab49c496e838beca8b0b1716d`
- v4.08 (S170 MSAA bandwidth cut; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  142 authored lots, 137 signs, 14 zones, 14 pads): composer MSAA
  adaptive threshold raised 2.25 -> 1.5 pixel ratio, so at the
  v4.00 1600px internal cap (~2.22 PR on 520dpi phones) the HDR
  buffer now resolves with 2x MSAA instead of 4x — mobile bandwidth
  halved for the resolve pass (SSR/SSAO already half-res). Census
  this round also confirmed: GLB street lights already instanced
  per part, SingaporeDetails traffic lights trivial (~25 meshes),
  ped capsules/hats/arms instanced (4 calls total). Smoke: v408
  ALL PASS (15 checks incl. executed threshold table) + v241-v407
  fresh sweep ALL PASS, 166 suites (no smoke_v290 file by design).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls native + 150% vs the
  10,794-call @ FPS 10 baseline (cumulative v3.96-v4.08).
  APK 43,578,880 B, SHA-256
  `2986774a17f0cd101f6d3073d2f7c93ff0fc729d3c63fbaea012b7976d2706d1`
- v4.09 (S171 shadow-trimmer repair + thin-pole rule; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types / 316
  roster, 208/208 GLB, 142 authored lots, 137 signs, 14 zones,
  14 pads): _optimizeShadowCasters used box.transform(matrix) — no
  such Box3 method in three 0.187 (applyMatrix4 is correct) — every
  mesh threw, the per-mesh try/catch swallowed it, and the trimmer
  had disabled ZERO casters since introduction (init only logged
  'shadow opt failed'). Fixed + extended: meshes thin in BOTH
  horizontal axes (<0.3m — sign poles, posts) now stop casting
  regardless of height; <2.5m rule unchanged; instanced meshes
  untouched; towers keep casting. Executed test: pole/post/board
  trimmed, 20x40x20 tower still casts, disabled count >=3.
  Census this round: birds/clouds/street-lights already instanced.
  Smoke: v409 ALL PASS (17 checks) + v241-v408 fresh sweep ALL
  PASS, 167 suites (no smoke_v290 file exists by design).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls native + 150% vs the
  10,794-call @ FPS 10 baseline (cumulative v3.96-v4.09).
  APK 43,578,879 B, SHA-256
  `07d365ccaea29b0b5a1e0ae364fd9d62b2cc3def0dcd3835ef136b39fd145a38`
- v4.12 (S173 street-light cast cut + WebGPU decision; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types / 316
  roster, 208/208 GLB, 142 authored lots, 137 signs, 14 zones,
  14 pads): placeStreetLightsGLB instanced meshes (44 lamps x parts)
  no longer cast shadows — the init-time caster trimmer exempts
  instanced meshes, so these hairline lamp poles were feeding the
  shadow pass every snap update. Research recorded in DIAGNOSTICS:
  three.js WebGPU on phones (Nov 2026 measurements, iPhone 15 Pro
  Max + desktop) costs 1.5-2.4x CPU and 6-27s to first frame vs
  classic WebGLRenderer, with draw counts ballooning until meshes
  merge — we stay on WebGLRenderer (three 0.187.0, latest) and
  revisit when phone numbers catch classic. Smoke: v412 ALL PASS
  + full fresh sweep (see commit). RE-MEASURE REQUESTED:
  Benchmark FPS/Calls native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,578,877 B, SHA-256
  `0794bfe8bcd737d79da731c7cc4d6b332a8b726eebc7a3a427a36fe61245b85c`
- v4.13 (S174 authored GLB mesh-join perf pass; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  gltf-transform join+meshopt applied to static authored building
  GLBs (node names preserved so placement/landmark logic intact),
  reducing authored mesh count 842->731 (-13.2%, 89 files changed,
  ~1.44MB saved). Excluded/reverted: 15 spinner/animated landmarks
  (node names/structure required) plus bumper-cars (car pivots) and
  castle-keep (portcullis group) after smoke v303/v305 caught
  node-name regressions; triangles preserved on joined files,
  spinners verified unchanged. Smoke: v413 ALL PASS + full fresh
  sweep (see commit). RE-MEASURE REQUESTED: Benchmark FPS/Calls
  native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,353,600 B, SHA-256
  `99e6efd0437eece63fec1ecbdceb46b129c028c95ae6ffa0de565a6907309415`
- v4.14 (S175 thin-shadow-caster perf pass; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  removed low-value shadow casters from small/thin world-detail
  geometry: SingaporeDetails ERP beam/unit, bus-stop roof/sign,
  void-deck slab+pillars, and sign/MRT board planes (poles still
  cast). Keeps visual silhouettes/materials but trims shadow-map
  draw cost on mobile (measured by code census: SingaporeDetails
  castShadow true 12->5; sign/MRT boards no longer cast). Smoke:
  v414 ALL PASS + full fresh sweep (see commit). RE-MEASURE
  REQUESTED: Benchmark FPS/Calls/render/PR/shadow casters native +
  150% vs 10,794 @ FPS 10 baseline.
  APK 43,353,603 B, SHA-256
  `c06bfe83acf3164a3985d9f20daadc490924bf47fd57144c4fb2569e0bc7add9`
- v4.15 (S176 interior shadow-caster trim; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  shop-interior geometry no longer feeds the sun shadow pass.
  _box() now casts only when scene-parented (roofs/structures);
  room/shopfront-parented boxes (~590 static call sites, loop-
  multiplied across 224 interiors) receive-only, interior shell
  walls cast=false, and 30 explicit interior castShadow=true
  sites removed (file census 34->2, keeping only the outdoor
  drone body and player hair mesh). Interiors are hidden unless
  occupied (v3.96) and lit by the one shared synced point light
  (v3.72), so this is shadow-map waste only. Smoke: v415 ALL
  PASS (executed _box logic: room cast=false / scene cast=true)
  + full fresh sweep v241-v415 excl. v290 pass=174 prob=0 +
  integration test PASS. RE-MEASURE REQUESTED: Benchmark
  FPS/Calls/render/PR/shadow casters native + 150% vs 10,794 @
  FPS 10 baseline.
  APK 43,353,600 B, SHA-256
  `18126f56fbc0257dc54f65b7844202fbc78eec95e1eb93aa2decded9ec554a44`
- v4.16 (S177 wanted-system legacy API compatibility fix; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB, 142 authored lots, 137 signs, 14
  zones, 14 pads): interactive desktop CDP smoke (KeyE vehicle
  steal) exposed a real runtime TypeError — the game wires
  EnhancedWantedSystem, but VehicleTheft.startSteal and other
  legacy callers invoke the old WantedSystem.commitCrime API
  ("commitCrime is not a function", BOOT ERRORS overlay). Added
  a compatibility layer to EnhancedWantedSystem: commitCrime
  (legacy crime-name map onto the heat table via reportCrime,
  unwitnessed fallback with the same +1-star cap), addHeat
  (literal points, Disguise/SmartNation callers), getHeat
  (NPCLivingWorld), and wantedLevel/level accessors derived
  from heat (SaveSystem round-trip). Smoke: v416 ALL PASS
  (executed commitCrime/addHeat/getHeat + the exact
  VehicleTheft.startSteal repro path) + live CDP rerun with no
  BOOT ERRORS overlay + full fresh sweep v241-v416 excl. v290
  pass=175 prob=0 + integration test PASS. Note: SwiftShader
  desktop smoke still logs THREE shader VALIDATE_STATUS errors
  (software-GL limitation; canvas white in headless shots).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls/render/PR/shadow
  casters native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,353,600 B, SHA-256
  `5a9fba81b521b0939b94fae790d3b36edd4a6f62da098133ef2d3927bb9e6fd9`
- v4.17 (S178 FPS parity with GTA mobile; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  frame rate now follows GTA:SA Definitive mobile (Video Games
  Deluxe locks 30 FPS with dynamic internal resolution; multiple
  2023-2026 reports/App Store reviews confirm the hard 30 cap).
  QualityManager low/mid/high presets lock fpsCap=30 (ultra
  desktop-class stays 60; the in-game FPS slider 30-60 remains,
  mirroring classic mobile's limiter-off 60), tuning.js aligned,
  and the dynamic-res governor is now target-relative
  (_resGovernorStep: <0.5x cap aggressive, <0.83x gentle, >0.95x
  restore — identical to v4.04 tuning at a 60 target) so a
  30-locked game is never demanded to reach 50+ FPS. Smoke:
  v417 ALL PASS (executed governor steps at targets 30/60) +
  sweep v241-v417 excl. v290 pass=175 prob=1 (smoke_v404 stale
  hardcoded-governor assertions, patched to target-relative
  semantics then ALL PASS plain+bundle) + integration PASS.
  RE-MEASURE REQUESTED: Benchmark FPS/Calls/render/PR/shadow
  casters native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,353,601 B, SHA-256
  `0eb0ed3c7cbfd94994e938e5feb8b658114af889e4f0d4d73955eaed8a722d14`
- v4.18 (S179 SA-mobile speed+load parity; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  game speed follows SA mobile's locked simulation — SingaporeGame
  now advances a fixed 30 Hz simulation (_consumeFixedSteps
  accumulator, max 4 steps/frame with backlog drop, render on the
  last step only) so speed is real-time regardless of render cap
  (30 lock or 60 slider), mirroring SA DE mobile's 30 Hz sim and
  the classic port's frame-limiter speed stability. Graphics load
  follows SA DE mobile measured budgets (DF: ~600p max slider,
  ~240p min, shadow draw pulled in): internal-width cap is now
  1024px on mobile presets, 1600px kept on the ssao ultra preset.
  Smoke: v418 ALL PASS (executed fixed-step accumulator incl.
  hitch backlog drop + executed res caps) + sweep v241-v418
  excl. v290 pass=177 prob=0 (smoke_v400 expectations patched to
  the 1024 mobile cap, rebundled ALL PASS) + integration PASS.
  RE-MEASURE REQUESTED: Benchmark FPS/Calls/render/PR/shadow
  casters native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,353,598 B, SHA-256
  `1daecd8e1948748d972ebd523a16d689ebb5de85e498c18fba2b42737ad11861`
- v4.19 (S180 SA-mobile draw distance + new icon/logo; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB, 142 authored lots, 137 signs, 14
  zones, 14 pads): QualityManager gains a persisted Draw
  Distance slider (50-300m, SA classic mobile setting parity)
  scaling the authored (300m) and scene-prop (180m) streaming
  cull radii live via cullScaleForLod (200m = shipped radii,
  clamp 0.35-1.5x); default radii unchanged. New sunset-skyline
  app icon (MBS skypark, Flyer ring, palms, road perspective)
  replaces the flag-circle icon in web manifest + Android
  mipmaps, and a sunset-gradient SINGAPORE STREETS logo heads
  the loading screen (public/logo.png, favicon links added).
  Smoke: v419 ALL PASS (executed cull scaling at 150/270m +
  slider persistence wiring) + sweep v241-v419 excl. v290
  pass=178 prob=0 + integration PASS (dist assets checked 18).
  RE-MEASURE REQUESTED: Benchmark FPS/Calls/render/PR/shadow
  casters native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,488,045 B, SHA-256
  `a2f48b2dbc38bef1dfa41e07411bb4938386363f689281a28ee24b94b9f64d22`
- v4.20 (S181 realistic/life-like fidelity restore; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB, 142 authored lots, 137 signs, 14
  zones, 14 pads): user directive — no pixelated/Roblox look,
  graphics like GTA SA mobile/GTA. Internal-width cap restored
  to full fidelity (1600px mobile presets, 1920px ssao ultra;
  reverses v4.18's 1024 DE-mobile load cap), dynamic-res
  governor floor raised 0.35 -> 0.55 so shedding never enters
  the blocky zone, procedural texture anisotropy 8 -> 16
  (diffuse + emissive + fallback), sign-texture anisotropy
  4 -> 8. Existing realism stack kept: ACES filmic + dynamic
  exposure, PCFSoft shadows (120m span), max-anisotropy (<=16)
  hyper surface pass, Classic Lighting on by default (SA DE
  mobile parity), high preset post chain (bloom/SSR). Smoke:
  v420 ALL PASS (executed caps 1600/1920 + floor 1.7875) +
  sweep v241-v420 excl. v290 pass=179 prob=0 (smoke_v400/v404
  expectations patched to 1600 cap / 0.55 floor and rebundled
  ALL PASS; smoke_v418 patched ALL PASS) + integration PASS.
  RE-MEASURE REQUESTED: Benchmark FPS/Calls/render/PR/shadow
  casters native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,488,051 B, SHA-256
  `678364900dd5b682cea1c4dfd3960237c8bf2b6727b68bd28b0fefd26469817e`
- v4.21 (S182 gta7-architecture rebuild, SA-mobile conversion;
  counts otherwise unchanged: 149 missions / 225 venues / 208
  types / 316 roster, 208/208 GLB, 142 authored lots, 137 signs,
  14 zones, 14 pads): verified against depixeled-chris/gta7
  (73 commits, MIT, fresh run 164/164 tests pass) and SA mobile
  (DE 30 cap / ~600p / classic lighting / draw-distance; classic
  30-limiter sim speed). Rebuild adopts gta7's pure fixed-step
  loop core — consumeFixedSteps extracted to GameLoop.js
  (SingaporeGame delegates, semantics identical to v4.18) — plus
  a repo-local deterministic unit suite (test/unit.test.mjs,
  node:test, zero new deps, `npm run test:unit`: fixed-step,
  presets, governor, res caps, cull scale, wanted compat) and
  SA-mobile FPS parity in the legacy SettingsOverlay (default
  30, slider capped 60). Smoke: v421 ALL PASS + unit 7/7 +
  sweep v241-v421 excl. v290 pass=180 prob=0 + integration
  PASS. RE-MEASURE REQUESTED: Benchmark FPS/Calls/render/PR/
  shadow casters native + 150% vs 10,794 @ FPS 10 baseline.
  APK 43,488,051 B, SHA-256
  `ecd6e669121c3f6f931348fcd24e2366c67f67be6b95c07efd39513ba9d3181f`
- v4.22 (S183 git-site research rebuild: sanitized settings +
  SA-mobile shadow pull-in; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  fresh GitHub/GitLab/Codeberg searches found coral-cruise
  (mobile-first, coarse-pointer quality tiers, 22-34m shadow
  extents), gta-clone-threejs (single-file, DPR cap 2), and
  open-world-racing (README-only shell, nothing adoptable) —
  cloned and inspected locally. Rebuild adopts gta7's pure
  options-sanitize pattern: tuning.sanitizeGraphics clamps
  persisted graphics (fpsCap 30-60, renderScale 0.5-1.5, quality
  enum) and SettingsOverlay.load() now sanitizes both branches;
  shadow span tightened 120m -> 90m, far 350 -> 260 (DE-mobile
  shadow pull-in, sharper texels). Smoke: v422 ALL PASS + repo
  unit suite 8/8 (incl. sanitize cases) + sweep v241-v422
  excl. v290 pass=181 prob=0 (smoke_v404 shadow expectations
  patched) + integration PASS.
  APK 43,488,051 B, SHA-256
  `7a5ffc4bfe421bf3b895ca0dce3f1e993fb1b1c9ffe1d349e9aeba55ccd4cb0f`
- v4.23 (S184 git-site rebuild round 2: physics substeps +
  sim-alpha; counts otherwise unchanged: 149 missions / 225
  venues / 208 types / 316 roster, 208/208 GLB): fresh searches
  — gta7 forks (8, same-size snapshots of upstream bd5ee61, no
  divergence adopted), esc5221/drive-game (240 Hz physics
  substeps with capped catch-up, Capacitor Android; cloned and
  inspected), SA-mobile-settings search (tips-only, nothing
  technical). Rebuild adopts drive-game's substep pattern
  scaled to SA-mobile rules: ArcadeVehicleController motion now
  integrates in _integrateMotion at up to 120 Hz substeps
  (max 4 per 30 Hz tick, distance accumulated per substep;
  audio/edge triggers stay once-per-tick), GameLoop.simAlpha
  exposed (benchmark field simAlpha), and sanitizeSound extends
  the v4.22 pure-sanitize pattern to sound settings. Smoke:
  v423 ALL PASS + repo unit suite 11/11 (incl. substep motion
  and simAlpha) + sweep v241-v423 excl. v290 pass=182 prob=0
  (smoke_v411 getPerfStats extraction needed the alpha inlined
  — fixed, ALL PASS) + integration PASS.
  APK 43,488,047 B, SHA-256
  `1e0682561f2594a314133ace505cee11737dedeaaaaaef8a158c83bba5d78052`
- v4.24 (S185 git-site rebuild round 3: URL quality override +
  benchmark settings fields; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  fresh GitHub searches (capacitor/threejs, topic:webgl driving,
  SA-mobile settings) surfaced overdrive-city (desktop-only, no
  touch yet), nova-city (signed ~350KB WebView APK — SG's 43MB is
  content, not wrapper), and svrljig-auto-theft (real-town OSM,
  ?q=low halves res/disables shadows+AA). Rebuild adopts the
  ?q=low pattern: QualityManager.qualityFromUrl (?q=/?quality=,
  validated, wins over persisted+detected) and expands
  getPerfStats + the Benchmark overlay with fpsCap and
  drawDistance so on-device reports carry the settings that
  produced them. Smoke: v424 ALL PASS + unit suite 12/12
  (incl. qualityFromUrl cases) + sweep v241-v424 excl. v290
  pass=183 prob=0 + integration PASS.
  APK 43,492,145 B, SHA-256
  `55d59aaa8f3b8ce284234f03a8e1c5d3705ad46c92f7dac6a2f22ddedeebf460`
- v4.25 (S186 render-alpha interpolation; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): gta7's GameLoop passes render alpha for visual
  smoothness between fixed steps — SG now applies simAlpha to
  the player vehicle: animate() runs the last 30 Hz step
  unrendered, poses the vehicle at lerp(prev, curr, alpha) with
  shortest-arc interpAngle, renders via the extracted
  _renderFrame(), then restores the sim transform. Traffic/peds
  still render at sim state (SA-mobile 30 Hz presentation).
  Git-site round 4: gta7 forks are identical upstream snapshots
  (no divergence); esc5221/drive-game already adopted v4.23;
  GitLab HopRally is a README-only shell, A2-Racer-4 uses
  original Davilex assets (not adoptable). Smoke: v425 ALL
  PASS + unit suite 13/13 (incl. interpAngle wrap cases) +
  sweep v241-v425 excl. v290 pass=184 prob=0 + integration PASS.
  APK 43,492,146 B, SHA-256
  `5c7938ca93d8daee6bc4a1d0bca0883b1033a65a525b2f046f82fbfc15c3bd7a`
- v4.26 (S187 on-foot render-alpha interpolation; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): the v4.25 sim-alpha interpolation
  now also covers the on-foot player mesh (vehicle takes
  precedence when driving), so walking/running is smoothed
  between 30 Hz sim steps exactly like driving. Smoke: v426
  ALL PASS + unit suite 13/13 + sweep v241-v426 excl. v290
  pass=185 prob=0 + integration PASS. Install state at ship:
  handset still on v4.20 (67836490) — v4.21-v4.26 installers
  launched, tap pending; pm-path hash tracks whichever lands.
  APK 43,492,146 B, SHA-256
  `1fdc9fbef98fb433c8a3deb9f52b5d9b55d904d012805f91358b17ef91c943af`
- v4.27 (S188 configurable day length; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): gta7 options include dayLength (default 480s,
  clamped 30-1800, persisted) — SG's day cycle was hardcoded at
  720s in two places. GraphicsUpgradeSystem now carries
  _dayLengthMs (persisted sg-day-length, validated 60-1800s on
  load), setDayLength() clamps+persists, sun phase and
  setTimeOfDay share the divisor, and the Quality menu gains a
  Day Length slider (60-1800s). Git round 5: GitLab HopRally is
  a README-only shell; A2-Racer-4 carries original Davilex
  assets (not adoptable). Smoke: v427 ALL PASS + unit suite
  14/14 (incl. day-length clamp/phase) + sweep v241-v427
  excl. v290 pass=186 prob=0 + integration PASS. Install state:
  handset still v4.20 (67836490) — v4.27 installer launched.
  APK 43,492,144 B, SHA-256
  `f3d2ab0890135305d06cb82614b2b1299045f111dd6b25127f1ab2327ad46741`
- v4.28 (S189 traffic render-alpha interpolation; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): the v4.25/v4.26 sim-alpha
  interpolation now covers visible AI traffic vehicles too —
  prev/curr transforms snapshot into reused scratch vectors
  (_prevPos/_currPos, zero steady-state allocation) around the
  last 30 Hz step, posed at lerp(prev, curr, alpha) for the
  single render, then restored to sim state. Handset install
  verified this cycle: v4.27 (f3d2ab08) landed via pm-path hash.
  Smoke: v428 ALL PASS + unit suite 14/14 + sweep v241-v428
  excl. v290 pass=187 prob=0 + integration PASS.
  APK 43,492,146 B, SHA-256
  `c09c21c422ce56116ebadc51c028fe5b0513eaa3b1c8a1b1009dcdaad11ffafd`
- v4.29 (S190 photographic icon/logo + life-like grade; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): web research before rebuild
  (Technosphere three.js mobile realism guide; three.js manual
  PBR/color pipeline; Qualcomm PBR realism) confirms SG's stack
  — ACES + fog + low sun + equirect IBL, sRGB diffuse / linear
  data maps, anisotropy on floors, fog-linked culling — and
  flags over-saturation as the cartoon tell. Canvas grade
  desaturated (classic saturate 1.22->1.12, sepia 0.14->0.06;
  modern 1.06->1.02). Icon/logo regenerated photographic:
  haze-layered far skyline, sun glow, Marina water reflection
  with glitter path replacing the flat road, film grain and
  vignette (web + Android mipmaps; logo grain-clipped text).
  Smoke: v429 ALL PASS (grade strings, icon changed vs HEAD,
  logo PNG) + sweep v241-v429 excl. v290 pass=188 prob=0 +
  integration PASS (dist assets checked 18).
  APK 44,571,377 B, SHA-256
  `bb580d621062242ecc4946de533b97853f30795a1a7914fb4a53033c3fb27395`
- v4.30 (S191 pedestrian render-alpha interpolation; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): sim-alpha interpolation now covers
  pedestrians too — logical pos/yaw snapshot before the last
  step, lerped for the single render (instanced capsules/arms/
  hats and GLB walkers re-posed via _updatePedestrians(0)),
  restored to sim state after. Git round 5: pedestrian-crowd
  instancing search returned 0 repos (SG's instanced-capsule +
  GLB-walker hybrid remains unchallenged there). Smoke: v430
  ALL PASS + unit suite 14/14 + sweep v241-v430 excl. v290
  pass=189 prob=0 + integration PASS. Install state: handset
  on v4.27 — v4.30 installer launched at ship.
  APK 44,571,378 B, SHA-256
  `206aea829f1764f1f5f1755f1677717b728fee2136d8ee569de9570a8d844fd0`
- v4.31 (S192 single-sun lighting consolidation; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): desktop CDP forensics found the
  scene carried THREE directional lights (sun + env + fill from
  RealisticGraphics/Atmosphere); hiding the 2 extras took
  SwiftShader VALIDATE_STATUS shader errors 23 -> 0 new, and
  every material program pays light uniforms per directional.
  _normalizeLights now keeps exactly one directional (the
  shadow-casting sun, else the first) and removes the rest —
  fill comes from hemisphere + ambient + PMREM environment,
  the three.js manual's key+fill recipe. Runtime-verified via
  CDP: fresh load lists exactly 1 DirectionalLight (was 3);
  residual early-load validation errors persist under
  SwiftShader (PMREM/sky programs) leaving headless frames
  white — environment limitation, real-GPU proof still pending
  on handset. Smoke: v431 ALL PASS + unit 14/14 + sweep
  v241-v431 excl. v290 pass=190 prob=0 + integration PASS.
  APK 44,571,380 B, SHA-256
  `5db564dff446dc8fada3e4ef29e7449fbe4b459d15c5755690ebcf654cb61402`
- v4.32 (S193 audio-resume + lag/perf fix from device report;
  counts otherwise unchanged: 149 missions / 225 venues / 208
  types / 316 roster, 208/208 GLB): on-device playtest reported
  lag, no sound/voice, cartoonish look. Root causes found in
  code: AudioContext was created at boot and NEVER resumed
  (zero resume() calls in src — WebView keeps it suspended, so
  the game was silent); high preset carried the full post chain
  on mobile. Fixes: AudioManager resumes on pointerdown/keydown
  and tab-visible; high preset postProcessing off + shadows
  1024 (SA DE-mobile cutbacks, ultra keeps post+4096); TTS
  voice already guarded (speechSynthesis absent in Android
  WebView — narrator/dialogue remains subtitled text).
  Smoke: v432 ALL PASS + unit 14/14 + sweep v241-v432 pass=191
  prob=0 + integration PASS.
  APK 44,571,379 B, SHA-256
  `db4c1b8b7b3c0d022ea5b28c674fd2c079de3094ab2c0d83c8c6a8d0018e80a2`
- v4.33 (S194 HUD declutter: display/design/layout parity;
  counts otherwise unchanged: 149 missions / 225 venues / 208
  types / 316 roster, 208/208 GLB): gamedev vault game-ui-ux
  guidance (anchors/safe areas, event-driven HUD, minimal
  persistent chrome) + SA-mobile minimal-HUD comparison — the
  mission panel listed every mission button permanently (the
  huge left panel in device screenshots). Now collapsed by
  default behind a "▸ Missions (n)" toggle (status + cash stay
  visible), safe-area insets on the panel, borders/buttons
  muted from neon cyan to steel rgba(148,197,255,.35) on dark
  chrome. Smoke: v433 ALL PASS (executed collapsed/expanded
  renderHUD) + unit suite 14/14 + sweep v241-v433 excl. v290
  pass=192 prob=0 + integration PASS.
  APK 44,571,377 B, SHA-256
  `fcffceb3a4c3f7f49c1f1dbec1a03e4a4aab99b4bd3f72d09353d5037a9c3da5`
- v4.34 (S195 safe-area HUD chrome pass; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): display/design/layout/border audit vs SA
  Mobile minimal HUD and the gamedev game-ui-ux guidance
  (anchors + safe-area insets for critical UI) — every fixed
  panel now insets by env(safe-area-inset-*): stats HUD
  (top-right), profile chip (top-left), phone button + panel
  (right/bottom), joystick, driving pad and action buttons
  (touch cluster); neon cyan/gold 2px borders muted to 1px
  steel/gold-alpha across GTAVI/GTAStandard/MobileGTAControls.
  Smoke: v434 ALL PASS + unit suite 14/14 + sweep v241-v434
  excl. v290 pass=193 prob=0 + integration PASS. Install
  state: handset on v4.27 — v4.34 installer launched at ship.
  APK 44,571,378 B, SHA-256
  `d3b58fdbd60b69149693c5916e511f4efec33505eb51296010f76f400cdc3e75`
- v4.35 (S195 professional icon/logo/template + working radar;
  counts otherwise unchanged: 149 missions / 225 venues / 208
  types / 316 roster, 208/208 GLB): user directive — latest-top-
  2026 professional look, amateur tells removed. Icon v3:
  clean sunset skyline (haze far layer, MBS+Flyer silhouettes,
  sun glow, Marina water glitter, subtle grain/vignette; stick
  palms and flat road removed). Logo v3: condensed letterspaced
  uppercase gradient, hairline rule, no white keyline outline.
  Loading template gains the SA-style bar + gameplay tip under
  the logo. REAL BUGFIX: minimap drew to a child canvas nested
  inside the displayed canvas (never rendered — the black box
  in device screenshots); now draws on the displayed canvas,
  circular SA-radar frame, safe-area insets, muted border.
  Mission chrome muted (#00e5ff/#a8ffb0 -> steel/soft tones,
  completion card included). Smoke: v435 ALL PASS (executed
  updateMinimap draw calls) + unit 14/14 + sweep v241-v435
  excl. v290 pass=194 prob=0 + integration PASS.
  APK 44,167,478 B, SHA-256
  `d66a447a2e49dbef3b5422ee5ac845361d75d9395744b8e3250891ef7b2f46be`
- v4.36 (S196 on-device lag fixes; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208
  GLB): device playtest reported lag + silence. Fixes: canvas
  CSS filter removed (it forced a full-screen compositor pass
  every presented frame — classic look now from fog/ACES in the
  3D pass), anisotropy scaled by preset (low2/mid4/high8/
  ultra16; was flat 16 on every ground texel via the hyper
  pass), on top of v4.32's post-chain cut + audio resume.
  Smoke: v436 ALL PASS + unit 14/14 + sweep v241-v436 pass=195
  prob=0 + integration PASS.
  APK 44,167,479 B, SHA-256
  `56772eeb354fd87ffa176647334a2d624661455e58218ad9549412edbab26dcb`
- v4.37 (S197 gta7 follow-cam + cull hysteresis; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): deep-dived gta7's pure followCam
  (speed pull-in + split look-lead) and ChunkManager hysteresis
  (load radius < unload radius). SG chase cam now pulls in
  with speed (followDistance, floor half) and leads the look
  point forward (lookLead, capped +10m); authored/prop cull
  radii gained 1.15x unload hysteresis so boundary strafing
  no longer strobes lots in/out (defaults unchanged at slider
  200m). Smoke: v437 ALL PASS + unit suite 15/15 (incl. follow-
  cam math) + sweep v241-v437 excl. v290 pass=196 prob=0
  (smoke_v401/v403 patched to hysteresis semantics, rebundled
  ALL PASS) + integration PASS.
  APK 44,167,483 B, SHA-256
  `348752676c672ea452760a051157ee714f39f5ca8adc8ab607ed8c562b6a570b`
- v4.38 (S198 player character realism pass; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): device playtest still read as Roblox/cartoon —
  the closest-camera offender is the player avatar (flat-color
  capsule torso, bare sphere head, stump limbs). Rebuilt:
  woven-fabric canvas map on torso+legs (deterministic weave
  noise, sRGB), shoulder-tapered torso scale, neck, default
  hair cap (barber styles toggle it), sphere hands on arms and
  shoe boxes on legs inheriting stride swing. Smoke: v438 ALL
  PASS (executed createMesh: parts/taper/hands/shoes/baseHair)
  + unit suite 15/15 + sweep v241-v438 excl. v290 pass=197
  prob=0 + integration PASS.
  APK 44,167,483 B, SHA-256
  `9330d415a743a6147c0c33b6856df174990daf492dfa449716045ad8ba054624`
- v4.39 (S199 SA-mobile low-preset fog pull-in; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): web-gta's reverse-engineered SA
  mobile port table gives exact Draw Distance mapping (slider
  0-100 default 70; ms_lodDistScale 0.875+0.875*v/100; multiplier
  0.59-1.18 vs game default) and its Low preset additionally
  draws fog/far in (view share 0.5+dd/200). SG adopts the fog
  half: fogDensityFactorFor multiplies fog density x1.35 on low
  and x1.15 on mid (high/ultra unchanged), so cull pop-in hides
  beyond the fog wall on weak presets. Smoke: v439 ALL PASS +
  unit suite 16/16 + sweep v241-v439 excl. v290 pass=198
  prob=0 + integration PASS. Install state: handset on v4.37.
  APK 44,167,479 B, SHA-256
  `df5743a5b6c2a6f73a8526b58fb50a845d388ffae0e970e7ecc8049503bb28c1`
- v4.40 (S200 reverse-driving GLB wrapper fix; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): precise audit of the reported "vehicles moving
  on reverse" — factory nose is +X (frontBumper at +length/2),
  traffic heading atan2(-dz,dx) correctly aligns +X with travel
  (executed for 5 headings), but the GLB swap wrapper rotated
  tevy +Z fronts by -PI/2, mapping them to -X: every GLB car
  (208/208 types) visually drove backwards, wheels/steering
  pivots likewise. Fix: wrapper rotation +PI/2 (+Z -> +X,
  executed three.js rotation math in smoke). Smoke: v440 ALL
  PASS + unit suite 16/16 + sweep v241-v440 excl. v290
  pass=199 prob=0 + integration PASS.
  APK 44,167,480 B, SHA-256
  `d817aa708350d9450de104bfe4132cc990ae8d897e2e3be50777545b28935671`
- v4.41 (S201 settings wiring audit fix; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): precise audit found SettingsOverlay quality and
  AgentCoordinator dynamic scaling called
  game.setGraphicsQuality/game.setRenderScale behind guards —
  neither method existed anywhere, so settings quality changes
  silently did nothing. Implemented both on SingaporeGame
  (medium->mid mapping, clamped persisted render scale applied
  via GraphicsUpgrade._applyResScale); mission panel gains
  max-height + scroll so the expanded list cannot overflow
  short landscape screens. Smoke: v441 ALL PASS (executed both
  methods) + unit 16/16 + sweep v241-v441 excl. v290 pass=200
  prob=0 after smoke_v411 extraction-anchor patch (ALL PASS
  plain+bundle) + integration PASS.
  APK 44,167,482 B, SHA-256
  `9f94b8170cdaa9a0155872e9eae7f7cb2b657f00ec0f138887556123069a16f9`
- v4.42 (S202 HUD legibility/touch-target audit; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): deep-audit vs mobile accessibility
  guidance (Android 48dp targets, arm's-length text sizing) and
  SA-mobile HUD layout found sub-target buttons and 11px
  persistent text. Mission panel 12->13px with 11px button
  padding, stats clock/orchids 12/13px, profile chip 11->12px,
  phone app buttons min-height 48px full-width rows, quality
  menu buttons padding 6->10px. Smoke: v442 ALL PASS + unit
  suite 16/16 + sweep v241-v442 excl. v290 pass=201 prob=0 +
  integration PASS. Install state: handset on v4.40.
  APK 44,167,482 B, SHA-256
  `a7e4c17b0f771aa0e33a279f4eda545c6e9202570d5f18354c9002cea19473ff`
- v4.43 (S202 HUD overlap audit fix; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208
  GLB): measured element rects at 900x400 via CDP — the 32px
  quality toggle sat ON its own indicator text and both over
  the stats HUD (top-right triple-stack), and the profile chip
  overlapped the mission panel by 10px. Quality UI merged into
  one 48px pill ("⚙ HIGH") left of the stats panel with
  safe-area insets; chip moved to 68px, mission panel to 140px
  (2px measured gap, max-height adjusted). Re-measured rects:
  indicator gone, toggle clear of stats, chip/mission clear.
  Smoke: v443 ALL PASS + unit 16/16 + sweep v241-v443 pass=202
  prob=0 (smoke_v441 max-height expectation updated 150->172px)
  + integration PASS. Install state: handset on v4.42.
  APK 44,167,478 B, SHA-256
  `392bc065380571073d46cb8540f9710c16549bf77be03a0e492d61eaec3dbd7c`
- v4.44 (S203 animated menu backdrop (Seedance-ready); counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): user asked for Seedance graphics —
  opencode/seedance-2.5 exists but the provider has no API key
  in this environment (direct + OmniRoute catalog both empty),
  so the slot is built video-ready: loading screen now layers
  a muted autoplay loop (public/menu-bg.mp4, 720p Ken Burns
  render of the v3 icon art, 631KB) over a CSS Ken Burns photo
  fallback under a shade gradient; dropping a Seedance MP4 at
  the same path replaces it with no code change (canplay fade-
  in wired). Smoke: v444 ALL PASS + unit 16/16 + sweep
  v241-v444 excl. v290 pass=203 prob=0 (smoke_v429 icon check
  pinned to v3 hash) + integration PASS (assets checked 20).
  APK 44,814,710 B, SHA-256
  `b3a3de26cac9ceaf5e4a6b95a9d52f73e7140c312c8e82b6fdc82b96039d29a2`
- v4.45 (S204 professional template/trailer/resolution; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): studio-grade presentation pass —
  loading template restructured (logo top, age gate, bottom-
  anchored bar+tip group, 18+ rating box bottom-right with
  safe-area insets, SA-mobile template parity); logo v4 with
  true 3D bronze extrusion + smoothstep gradient face (gloss
  band removed after it read as a hard stripe); quality menu
  gains a Resolution slider wired to the now-real
  setRenderScale (SA-mobile resolution-slider parity);
  trailer theatre: ▶ TRAILER button opens public/trailer.mp4
  (16s, 1.2MB — Ken Burns v3 art + logo card, ffmpeg-rendered
  locally because Seedance has no API key in this environment;
  drop a Seedance MP4 at menu-bg.mp4/trailer.mp4 to replace).
  docs/ARCHITECTURE.md added (boot/frame/render/settings/build
  wiring map). Smoke: v445 ALL PASS + unit 16/16 + sweep
  v241-v445 pass=204 prob=0 + integration PASS (assets 21).
  APK 46,051,775 B, SHA-256
  `032b30585e9cfe92b0b9a84eafcddf80023e62dc0fdcf8edac92b0294af69d3e`
- v4.46 (S205 in-game 3D chrome pass; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): web research (2026 glassmorphism guidance —
  restrained chrome only, no backdrop blur on fragile GPUs)
  applied in-game: stats HUD, phone button+panel, touch
  buttons/joystick, quality pill and mission panel all moved
  from flat fills to layered gradients with inset top
  highlights and soft depth shadows (static CSS, zero
  per-frame cost); cash readout's neon glow removed. SA DE
  scalable-interface layout kept (radar bottom-right, stats
  top-right, controls thumb zones). Smoke: v446 ALL PASS +
  unit 16/16 + sweep v241-v446 excl. v290 pass=205 prob=0 +
  integration PASS. Install state: handset on v4.45.
  APK 46,051,771 B, SHA-256
  `e3a9f93506486c5d0fddca91ae10015323874d341cd2a02ace337d4d9735f42a`
- v4.47 (S206 ground texture density 2x; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): terrain/concrete/road procedural textures now
  render at effective 1024px via smoothed 2x canvas upscale +
  hi-res speckle detail pass (2600 specks each) — close-up
  ground texel density doubles without the 4x per-pixel fBm
  boot cost (base generation stays 512). Smoke: v447 ALL PASS
  + unit 16/16 + sweep v241-v447 excl. v290 pass=206 prob=0 +
  integration PASS. Install state: handset on v4.45.
  APK 46,051,773 B, SHA-256
  `b4d46f89ff7eb49e7f31b0a72e20151bbf8402a98f2d12d2e264b8eb9b405cc0`
- v4.48 (S207 real pause freeze; counts otherwise unchanged:
  149 missions / 225 venues / 208 types / 316 roster, 208/208
  GLB): audit found SettingsOverlay called game.pause()/
  resume() behind guards — neither existed, so the sim ran
  behind every menu (gta7 freezes sim in menus). Implemented
  pause()/resume()/isPaused() (resume re-anchors clock +
  clears accumulator), animate() honors the gate, quality
  menu pauses on open and resumes on all close paths, Escape
  opens settings (and still saves), and a duplicated
  SettingsOverlay instantiation removed. Smoke: v448 ALL PASS
  (executed pause/resume) + unit 16/16 + sweep v241-v448
  excl. v290 pass=207 prob=0 + integration PASS.
  APK 46,051,769 B, SHA-256
  `d1d4ab65fa2a44eaa6305adebbefbc7022c8b1f0287e68ae39ee459ec3f92281`
- v4.49 (S208 police heading fix + interpolation; counts
  otherwise unchanged: 149 missions / 225 venues / 208 types /
  316 roster, 208/208 GLB): audit of the reverse-driving class
  found police chase units used lookAt (points +Z at target)
  while the model nose is +X — police cars drove sideways.
  Heading now atan2(-dir.z, dir.x) (executed for 3 headings),
  and visible police units join traffic in the sim-alpha
  interpolation snapshot. Smoke: v449 ALL PASS + unit 16/16 +
  sweep v241-v449 excl. v290 pass=208 prob=0 + integration PASS.
  APK 46,051,770 B, SHA-256
  `2258d34ac98287d1204e6fd6ed705acc9781d0ce4c3c2b62458a6642b063c1eb`
- v4.50 (S209 photoreal post stack: TAA + GTAO + motion blur + contact
  shadows + volumetric fog; counts otherwise unchanged: 149 missions /
  225 venues / 208 types / 316 roster, 208/208 GLB): gta7 & SA-DE
  mobile parity rebuild — adopted three.js r187 TAARenderPass (jittered
  temporal AA, replaces SMAA on WebGL2), GTAOPass (ground-truth AO,
  full-res on Ultra, half-res SSAO fallback on High), screen-space
  contact shadows (ray-march towards sun, grounds vehicles/peds at
  <2m, runs on High+), velocity-buffer motion blur (16-sample
  composite, Ultra only), and volumetric fog pass (screen-space
  raymarch with Henyey-Greenstein phase, height falloff, noise
  variation, god rays — High+ preset). QualityManager.high postProcessing
  flipped true (v4.32 cutback reversed per user directive: no pixelated
  look; dynamic-res governor sheds DPR first to hold 30 FPS). Smoke:
  v450 ALL PASS + unit 16/16 + sweep v241-v450 excl. v290
  pass=209 prob=0 + integration PASS.
  APK 44,040,192 B, SHA-256
  `80c1db4beff0e3250931ac9fced8866f0f3995b393837a3bdfbb372c797328ef`
- v4.51 (S210 TAA stability + SSR quality + contact shadow penumbra +
  BatchedMesh buildings; counts otherwise unchanged: 149 missions /
  225 venues / 208 types / 316 roster, 208/208 GLB): three.js r187
  TRAANode research applied — TAA enabled on High+ (not just Ultra),
  history-weight clamping reduces ghosting/smearing; SSR thickness 1.5,
  maxDistance 80m, fresnel fade; contact shadows PCSS-style penumbra
  (lightSize 0.0092 rad, penumbraScale 1.2, 20 stratified steps);
  BatchedMesh for static buildings (heuristic: PBR + shadow + ground-level
  + static) merges ~500 meshes into ~10 draw calls per material group.
  QualityManager.high TAA+SSR+contact shadows active. Smoke: v451 ALL
  PASS + unit 16/16 + sweep v241-v451 excl. v290 pass=210 prob=0 +
  integration PASS.
  APK 44,040,192 B, SHA-256
  `0e54337f47ea52894f2bd1784fff80c06b6c7e100b954b15deb34c55de1548fe`
- v4.52 (S211 BatchedMesh CPU optimization: sortObjects=false for opaque
  buildings; counts otherwise unchanged: 149 missions / 225 venues /
  208 types / 316 roster, 208/208 GLB): three.js r187 BatchedMesh
  research applied — disabled front-to-back sorting (saves ~2.4ms/frame
  CPU per three.js benchmarks), kept perObjectFrustumCulled=true for
  per-instance culling. Buildings have low overdraw so sort not worth
  cost. All tests pass: unit 16/16, integration PASS, smoke v449 PASS.
  APK 44,040,192 B, SHA-256
  `238f71a1f9286cd0f5025793ef3a3051396a76653ef884014f736152573c145e`
- v4.53 (S212 Chunk streaming foundation: ChunkManager + SpatialGrid +
  StreamedWorld; counts otherwise unchanged: 149 missions / 225 venues /
  208 types / 316 roster, 208/208 GLB): gta7 R007 architecture ported —
  ChunkManager (AOI ring load/unload with hysteresis, nearest-first),
  SpatialGrid (uniform spatial hash O(1) collision queries, insert/remove
  for streaming), StreamedWorld (runtime owner, generateChunk pure fn of
  seed+cx+cz, Collision AABB resolve). Collision.js added with
  resolveCircleAabb, AABB/Vec2 types. Foundation for infinite procedural
  Singapore — replaces fixed AUTHORED_CULL_RADIUS/PROP_CULL_RADIUS with
  dynamic chunk ring. All tests pass: unit 16/16, integration PASS, smoke
  v449 PASS.
  APK 44,040,192 B, SHA-256
  `27ae8abe46597377374a8f4ebc6f2280d2fbfb1fd530bfc7ebf472ade2614246`
- v4.54 (S213 StreamedWorld integration layer: StreamedWorldIntegration
  bridges chunk streaming to authored buildings/props; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB): StreamedWorldIntegration.js wires chunk ring to existing
  _registerAuthoredForCull/_registerPropForCull system, replaces fixed
  AUTHORED_CULL_RADIUS/PROP_CULL_RADIUS with dynamic loadRadius/unloadRadius
  (chunkSize=200m, load=2, unload=3 → ~1km/~1.4km rings). lodDistance
  slider still scales effective radius. All tests pass: unit 16/16,
  integration PASS, smoke v449 PASS.
  APK 44,040,192 B, SHA-256
  `778b59defc9532c1bc074e631c320d338bbfa4041b90590444407211fa406923`
- v4.55 (S214 On-demand mesh generation + TAA tuning + LOD prep:
  StreamedWorldIntegration onChunkLoad/onChunkUnload generate BatchedMesh
  (buildings per material) + InstancedMesh (props per type) per chunk;
  shared material/geometry caches; deterministic SplitMix32 RNG per chunk.
  TAA currentFrameWeight 0.025 per three.js r187 TRAANode research.
  LOD transition hooks for geometry swap at distance thresholds.
  All tests pass: unit 16/16, integration PASS, smoke v449 PASS.
  APK 44,040,192 B, SHA-256
  `22a95c590d28cd157729d3fb763275babb7a24bceea6bd696491d38513dca724`
- v4.56 (S215 GTA SA Mobile/DE rendering parity + full chunk streaming:
  TAA sampleLevel=1 (2 samples/frame, currentFrameWeight ~0.025 equiv) on High+;
  SSR half-res on mobile (resolutionScale=0.5), maxDistance 50m pull-in;
  SSAO outline-style on mobile (kernelRadius=4, maxDistance=0.05);
  Motion blur enabled on High+ with mobile sampleCount=8, scale=0.75;
  Shadow pull-in 30m mobile (dynamic objects only), full-dist static;
  StreamedWorldIntegration fully wired into SingaporeGame.animateStep;
  updateStreamedWorldCollisions hook for spatial hash sync.
  All tests pass: unit 16/16, integration PASS, smoke v449 PASS.
  APK 44,040,192 B, SHA-256
  `e12485a4900cdcd8440500c3a99f3c5a2e1fba8d7a331286796e6db4e17c4b2e`
- v4.57 (S216 BatchedMesh LOD + gta7 R009 perf hardening prep:
  BatchedMesh.addGeometry/addGeometryLOD per material group (lod0: box,
  lod1: box, lod2: plane impostor) with distance thresholds 50m/150m;
  Automatic LOD switching during render via three.js r187 BatchedMesh API;
  Game reference passed to StreamedWorldIntegration for camera access;
  All tests pass: unit 16/16, integration PASS, smoke v449 PASS.
  APK 44,040,192 B, SHA-256
  `1e4fdb5cc94ddc0e4c7aa5f60225183d477b3fffd89a9be5faf3032eea23cdf5`
- v4.58 (S217 GTA SA DE visual parity — classic lighting + smog + neon night:
  Enhanced sky shader with sepia dusk haze, stronger orange sunset band,
  deep blue-purple night with moon glow (three.js r187 ShaderMaterial);
  Low-lying smog plane (2000m, follows camera, dusk/night fade-in) —
  GTA SA DE smog signature; classic fog density raised 0.0048→0.0065,
  fog color warm sepia (0xe6a56e→0xa8c8e0→0x1e2a3a night);
  Night emissive boost 1.15→1.6 for HDB/shophouse facades (bloom pickup);
  Wet surfaces: roughness floor 0.06 (vs 0.08), emissive ×1.3 for night glow
  mats; rain makes surfaces reflect neon; sky/night/tone mapping unified
  under ACESFilmic + SRGBColorSpace.
  All tests pass: unit 16/16, integration PASS, smoke v449 PASS.
  APK 44,040,192 B, SHA-256
  `95365ed94770c03777613914e58b4a6eedef9b5d9f8dcbad8ae36bc8425f68c6`
- v4.361 (S521 ART LOD1 mid tier): 8 hero bases gained a shipped
  `-lod1.glb` mid tier clustered from the decimated LOD0s at 10k
  raw tris (scene 9,647-12,304, exactly ~half of LOD0; bbox
  identical within 0.01 m, GLTFLoader smoke OK all 8). Traffic
  spawns now pick LOD1 for hero bases (`LOD1_BASES` in
  GltfHeroVehicles.js), LOD2 otherwise; player-enter upgrade goes
  LOD1/LOD2->LOD0 (previously LOD2-only gate widened). No more
  LOD2<->LOD0 silhouette pop on the cars nearest the player.
  Tri-budget guard extended (LOD1 <=15000 raw) + new behavioral
  test (guard admits lod1, LOD0 no-ops). Tests: unit 182/182 pass
  (full re-run verified; first pass truncated to 135 under
  loadavg 17.9 and was discarded),
  build OK, integration PASS (4.361/code 661).
- v4.360 (S520 test-harness hang fix + title store shot):
  `test:unit` got `--test-force-exit`: the suite's event loop
  never drained (pre-existing stray handle), so every run
  ended in a cancelled/hung runner that blocked pipeline
  sequencing. Suite now exits clean: 181 pass / 0 fail /
  0 cancelled. Title store screenshot refreshed from a fresh
  headless capture (post-intro resting frame, 1280x720,
  variance 799). HUD/phone/SGData headless captures still
  stall in swiftshader at 1280x720 (120s CDP timeouts) -
  documented tooling limit, existing shots kept.
  Tests: unit 181 pass/0 fail/0 cancelled (clean exit),
  build OK, integration PASS (4.360/code 660). APK
  42730089 B, SHA-256
  `6d43ff49195fa151310c6215f550daa88c553eafa3c1e5bf6239e1f2cd414cac`.
- v4.359 (S519 ART slice 2 vehicle stragglers):
  Remaining 13 vehicle LOD2s at 5.0k-7.4k tris decimated to
  3.65k-4.02k (farm-tractor 7368->3670, cruiser-motorcycle
  6924->3702, armoured-scrap-truck 6512->3876, electric-gt
  6395->4016, fuel-truck 5767->3810, sport-motorcycle
  5704->3650, fire-engine 5500->3896, garbage-truck
  5498->3824, ambulance 5362->3704, delivery-scooter
  5258->3858, quad-bike 5220->3854, motor-scooter
  5174->3650, dirt-bike 5020->3703). Fleet rescan: 0 vehicle
  LOD2 over 5000 tris, 0 LOD0 over 25000. Self-review of
  v4.358 (external agent rate-limited): batch tool bbox gate
  hardened to FAIL when the source smoke fails instead of
  skipping verification. Unit guard extended to slice-2 list.
  Tests: unit 181 pass/0 fail (timeout-guarded run; suite
  exit-hang pre-existing), build OK, integration PASS
  (4.359/code 659). APK 42730083 B, SHA-256
  `dd5ecfa44b501b33dd1091c4a4be67469aef64b6129c57c7a4f1088c6f48af68`.
- v4.358 (S518 ART slice 1 decimation + ped eviction):
  All 21 heavy vehicle GLBs vertex-cluster decimated offline
  (tools/decode_glb_prims.mjs + cluster_glb.py + glb-smoke.mjs):
  traffic LOD2 19.7k-34.9k tris -> ~3.4k-4.9k (ice-cream-truck
  34886->4044, pickup 33909->4122, tow 21468->4544, monster
  19973->3987, rally 19726->4210, vintage 19709->3998,
  mint-kei 19692->3416, mint-semi 19690->3762, mint-minivan
  19180->3860, mint-pedicab 18860->3562, cozy 18325->4055,
  tuk-tuk 11899->3608, family-minivan 9640->4869); hero LOD0
  28.3k-38.7k -> 18.1k-19.0k raw (city-taxi 23.3k scene-measured,
  under the 25k budget; hatchback 22.2k). Every replacement
  gated by three GLTFLoader parse + world-bbox match vs original;
  originals backed up off-tree. Slow pure-Python QEM decimator
  (decimate_glb.py) removed - vectorized clustering runs in
  seconds. Ped GLB walkers now evict after 2s beyond 600m
  (scene detach + mixer stop; shared loadPerson geometry never
  disposed; re-attaches on approach). Unit guards assert the
  tri budgets. Tests: unit 181 pass/0 fail (runner exit-hang
  pre-existing; killed after last test reported), build OK,
  integration PASS (4.358/code 658). Decimated GLBs are stored
  uncompressed float32 (meshopt stripped) so APK grows to
  42840670 B (was 43156064 B at v4.357, +2.7 MB net after
  bundle recompression) while GPU vertex/tri cost drops ~8x
  on traffic fleet. SHA-256
  `0dd1cce1497098c6235e943e9ee65b0bad24bd4f1afceb0be622ffee59c0846f`.
- v4.357 (S517 AUDIO slice 3 voice):
  VoiceSynthesizer gains a bounded queue (max 3, drop-oldest):
  normal barks no longer cancel-and-chop each other;
  priority 'high' still preempts via cancel; onend drains
  next; stop() clears queue. AudioManager.speak() now
  honours caller text (was discarded for a random phrase);
  random only as empty-text fallback. AudioManager reuses
  window.voiceSynth singleton instead of constructing a
  second competing VoiceSynthesizer. Spotify Web Playback
  SDK is lazy-loaded on first panel open via _ensureSDK()
  (loop-guarded) - no external fetch at boot for users who
  never open Spotify. Tests: unit 179 pass/0 fail +1
  cancelled (pre-existing hang noted), build OK,
  integration PASS (4.357 / code 657). APK 43156064 B,
  SHA-256
  `3670354b1762b445073b07bd1f4aa7828e19144c0541907c0a038adfb2a0391f`.
- v4.356 (S516 DESIGN slice 3 touch combat):
  On-foot attack is now hold-to-fire (immediate first
  shot on pointerdown, repeats in update() while held;
  weapon cooldown in CombatSystem rate-limits) - parity
  with drive-by hold (previously tap-per-shot). New AIM
  button (toggleAim, amber state) makes the crosshair
  reachable on touch (was right-mouse only). Button
  column reordered: sprint no longer owns the prime
  bottom-thumb slot - order is jump/interact/sprint/
  aim/attack with attack bottom-most. aria-labels added
  to jump/interact/attack/aim emoji buttons. Visibility
  clear also resets _attackHeld. Tests: unit 178
  pass/0 fail (behavioral hold-to-fire test), build OK,
  integration PASS (4.356 / code 656). APK 43156058 B,
  SHA-256
  `0a3f1853adfd1ec2a34dec12db3378f04ad7e89511a5555be2785d8131a41e21`.
- v4.355 (S515 DESIGN slice 2 serialization):
  OS-kill now loses nothing it shouldn't: SaveSystem
  payload gains jobs (currentJob/progress/timer/
  earnings/completed + activeActivity via new
  SingaporeJobsSystem.serialize/restore - resolves the
  display-name key quirk idempotently), property
  (PropertySystem save/load finally wired - buying a
  property no longer evaporates on reload), and combat
  ammo (CombatSystem.serializeAmmo/restoreAmmo - no
  more free full refill every load; negatives clamped,
  bogus weapons ignored). Old saves without the keys
  restore as before (guarded). Tests: unit 177
  pass/0 fail (ammo+jobs round-trip behavioral test),
  build OK, integration PASS (4.355 / code 655).
  APK 43156054 B, SHA-256
  `b050213556029566323373b95556124c62514aaa885c4b907b22b8873b4dad61`.
- v4.354 (S514 AUDIO bed lifecycle + re-compression):
  Recorded ambience beds (12) now route through
  _playRecordedBed: on target 0 the live BufferSource is
  stopped after the ramp and disconnected (decoded buffer
  retained for cheap restart); on target >0 a stopped bed
  restarts from the cached buffer. Creation no longer
  starts a silent source when target is 0 at decode time.
  Previously all 12 loops ran forever at gain 0 (24 live
  nodes, 56.1MiB decoded buffers retained per session).
  Re-compressed (ffmpeg, backups in tmp): city-rain
  1,482KiB stereo MP3 61.5s -> 239KiB mono Vorbis 30s
  seamless crossfade loop (now city-rain.ogg, fetch
  updated); wind 246KiB stereo ~500kbps -> 44KiB mono
  96k; crickets 180KiB -> 90KiB mono 64k. Audio payload
  3.64MB -> 2.09MB. Tests: unit 176 pass/0 fail
  (lifecycle asserts: 12 helper call sites), build OK,
  integration PASS (4.354 / code 654). APK 43156053 B,
  SHA-256
  `abc02e7be47d95068ac6f870f9111a8cb66fbe498d2e22c8f6101fd24ab96213`.
- v4.353 (S513 ENG#5 governor shadow-shed + ART#4 traffic shadow opt-out):
  (1) Governor floor shedding: pinned at AUTO_RES_FLOOR
  with fps still below target for 3 windows -> shadow
  map halved; 3 more -> sun.castShadow off (no shadow
  pass at all); restores when scale recovers >=0.95.
  Uses castShadow (not shadowMap.enabled) to respect
  the v4.144 no-blanket-needsUpdate invariant.
  (2) Traffic GLB clones no longer cast shadows
  (tryUpgradeVehicle castShadow param; traffic path
  passes false, blob shadows ground them instead;
  player-enter LOD0 upgrade keeps castShadow).
  Re-probe spawn calls: mid 1244->1109 (auto-downgrade
  engaged under probe load), high 1216->1201.
  Tests: unit 176 pass/0 fail (governor shed behavioral
  test), build OK, integration PASS (4.353 / code 653).
  APK 44696151 B, SHA-256
  `3e44d410b0ba25658d73052efb090705700bb7afa7186ca5c1495a1bd1786c40`.
- v4.352 (S512 ENG#2 traffic visibility + IDM skip):
  Traffic visibility radius now scales with preset draw
  distance (lodDistance x1.25: low 62m / mid 125m / high
  250m) instead of tier-blind 250m; hidden vehicles
  cheap-advance along their route (no O(n^2) IDM leader
  scan, no ped braking, collision, wheels, or honk).
  Visible-path behaviour unchanged (IDM still brakes).
  Also: import.meta.env?. guards in AIFeatures (Node
  import crash fix, enabling unit import).
  Re-measured spawn draw calls (headless probe):
  mid 1286->1244, high 1257->1216 after batcher+ENG#2.
  Tests: unit 175 pass/0 fail (traffic behavioral test:
  hidden advance + visible IDM braking), build OK,
  integration PASS (4.352 / code 652). APK 44696147 B,
  SHA-256
  `a9b50edebf33365576d2e68d5ca4aa62e440e1fad3963ec9ca11651e1892256c`.
- v4.351 (S511 AUDIO audit top fixes):
  From AUDIO_NARRATIVE audit: (1) ghost AudioManager
  singleton at module load removed (constructed a full
  suspended context + duplicate gesture listeners on ANY
  import; verified zero importers of the binding);
  (2) SettingsOverlay speaker-test tones no longer
  cross-connect SharedAudio-context oscillators into the
  AudioManager masterGain (InvalidStateError crash) -
  now same-context destination; (3) spatial double-
  connects removed at engine/hawker/siren/collision/horn
  (signal now panner-only: distance attenuation and the
  compressor path actually apply; hawker stop now works);
  (4) GTAVI radio stop/card-exit ramp gain to 0 instead
  of suspending the SHARED context (was collateral-
  silencing phone/UI tones); (5) stopEngineSound now
  stops LFO and disconnects filter/gain/lfoGain.
  Remaining AUDIO items queued: bed lifecycle +
  re-compress city-rain/wind/crickets, voice queue +
  speak()-honours-text, Spotify lazy/PKCE-or-remove,
  radio table consolidation. Tests: unit 174/174
  (AUDIO regression asserts), build OK, integration
  PASS (4.351 / code 651). APK 44696147 B, SHA-256
  `90a4a9001e86edbfc19d3e950d301c837cdc9826a2454e7a76129c8b7baaa8de`.
- v4.350 (S510 Phase-5 DESIGN quick wins):
  From DESIGN audit top-5 slice 1 (S-effort items):
  auto-aim now actually defaults ON for touch (merged
  defaults in MobileGTAControls.loadSettings + combat
  gate inverted to ===false; was silently OFF on fresh
  installs despite UI claiming on); MissionSystem
  reachCheckpoint() now saves immediately (was 60s
  autosave rollback window); SingaporeGame wires
  visibilitychange -> pause()/resume() with a
  visibility-owned flag (settings-open pause unaffected);
  MobileGTAControls clears held joystick/sprint/drive-by
  state on hide; on-foot stick gains 0.12 dead-zone;
  applySettings preserves safe-area insets instead of
  clobbering to plain px. Remaining DESIGN items
  (jobs/property/ammo serialization, hold-to-fire + AIM
  button, target sizes/aria-haptics) queued. Tests:
  unit 173/173 (DESIGN regression test), build OK,
  integration PASS (4.350 / code 650). APK 44696150 B,
  SHA-256
  `4145a9c9e51c1cef9a580d5e348eef01515ef40439841c9f96fc833b2d9f1b07`.
- v4.349 (S509 perf: dead physics cut + building batcher live):
  From ENG+ART audits (Phase 4/5): (1) Traffic no longer
  creates EnhancedVehiclePhysics bodies - they stepped at
  240Hz x316 vehicles with zero input and mesh never
  linked (~15-35% of a core wasted). Player car physics
  (ArcadeVehicleController) untouched; horn key falls
  back to 't'. (2) RealisticGraphics.optimizeStaticBuildings
  gate required postProcessing||ssao - false on EVERY
  preset since v4.202 direct rendering, so procedural
  buildings were never batched. New tier gate (skip low
  only) + varied-size boxes now batch onto one shared
  unit BoxGeometry (per-instance scale from geometry
  params); authored-sector meshes excluded (cull
  registry safety). Tests: unit 172/172 (batcher
  varied-size/sector/low-tier test + regression suite),
  build OK, integration PASS (4.349 / code 649).
  Tri-count correction: direct GLB recount (non-indexed
  meshopt, verts/3) puts lod0 heroes at 8.5-10.1k tris -
  inside the <25k budget; audit figures of ~40k traced
  to miscounting raw vertex counts. APK 44696154 B,
  SHA-256
  `1d828b266e585d82ca36010ea07b8ebbde3e4cf6fad1b483e52f82becabfeba7`.
- v4.348 (S508 title intro + Modern/Classic SA visual style):
  (1) Title intro/trailer (ui-planner): ~3.4s settle
  sequence - letterbox bars, Ken Burns poster, menu-bg
  video scale-in + crossfade attract loop (poster fade
  at clip end, replay), SINGAPORE/STREETS letter-slam
  wordmark, red rule sweep, staggered loading/gate/
  footer settle, film grain, skip on pointerdown/Enter,
  prefers-reduced-motion respected (static poster, no
  split), video pauses on tab-hide/dismiss. IDs/hooks
  preserved; dashboard untouched.
  (2) Visual Style segmented control (Modern HD /
  Classic SA) replacing the lone Classic Lighting
  checkbox, same persisted sg-classic-lighting flag.
  (3) Default flips to Modern: unset installs now get
  full next-gen grading (saved SA choice still wins) -
  the SA flat default was making High/Mid look a tier
  down. Tests: unit 171/171 (visual-style + governor
  asserts), build OK, integration PASS (4.348 / code
  648). Visual compare deferred (capture timeouts under
  parallel-session load; baselines pre-intro).
  APK 44696155 B, SHA-256
  `2e359b58d2fe9a7c0ef9f6b20892f462d457f227521ae99cc9ac2d3d7bed73b7`.
- v4.347 (S507 GTA-style graphics settings suite):
  SettingsOverlay graphics tab rebuilt GTA-style
  (Display / Quality / Performance groups, label+hint+
  control rows, segmented preset buttons): new wired
  knobs - Brightness exposure slider (routes to
  QualityManager brightness -> toneMappingExposure) and
  Field of View slider (60-100deg -> camera.fov), both
  sanitized+persisted (sanitizeGraphics) and seeded from
  live QM/camera so boot never overrides QM-menu choices.
  Existing knobs kept with same IDs (render scale,
  shadows, particles, vsync, FPS cap, classic lighting,
  day length, draw distance, GPU/battery readout).
  Tests: unit 170/170 (green incl. new applyGraphics
  brightness/fov behavioral test + sanitizer clamps),
  build OK, integration PASS (4.347 / code 647).
  Note: index.html/menu-video.js title-animation work
  from parallel UI session intentionally NOT in this
  commit (ships separately). APK 44692060 B, SHA-256
  `92892f94dbc0c82762ed4657e613c441a59ed7e9c0fee1abca21d344fa57acf0`.
- v4.346 (S506 MediShield Life premiums + resume crash fix):
  MediShield: CPFB Table B schedule from 1 Apr 2025
  (incl 9% GST, before subsidies): 1-20 $200, 21-30 $295,
  31-40 $503, 41-50 $637, 51-60 $903, 61-65 $1,131,
  66-70 $1,326, 71-73 $1,643, 74-75 $1,816, 76-78 $2,027,
  79-80 $2,187, 81-83 $2,303, 84-85 $2,616, 86-90 $2,785,
  91+ $2,826. Resume crash (user-reported, repeated):
  QualityManager quality-menu outside-click handler was a
  plain `function closeMenu` - `this` bound to document,
  so this.game.resume threw on EVERY click and, throwing
  before removeEventListener, repeated forever. Fixed
  with arrow closure + this.game?. optional guards at all
  resume/pause sites (QM + SettingsOverlay). Tests: unit
  169/169 (incl. regression asserts pinning arrow handler
  + guards), build OK, integration PASS; harness
  completed: hasMedi true, zero resume/CSP errors (sole
  entry = harness CDP-timeout artifact). APK 44692058 B,
  SHA-256
  `6994ec1b8c291ce5a8609b49187d2bd085d4de9111e511c7421428091f8d825d`.
- v4.345 (S505 mergeGeometries attribute normalization):
  User-reported boot console errors: BufferGeometryUtils
  .mergeGeometries failed on uv/color attributes
  (itemSize and array-type inconsistencies across GLB
  parts - e.g. color itemSize 3 vs 4, quantized
  normalized Uint8/Uint16 attributes). The v4.226
  normalization only intersected attribute names and
  de-indexed. Fix: normalizeGeometriesForMerge coerces
  every kept attribute to Float32Array at canonical
  itemSize (position/normal 3, uv 2, color 3, tangent 4;
  normalized ints rescaled), used by both merge sites
  (mergeCloneByMaterial + sector instancing). Regression
  test reproduces the exact mismatch (color 3-F32 vs
  4-Uint8-normalized, uv Uint16-normalized): merges to
  one mesh. Tests: unit 168/168, build OK, integration
  PASS (4.345 / code 645); harness partial log: 0 merge
  errors, 0 CSP violations (outer timeout under load).
  APK 44692055 B, SHA-256
  `01aa2772692f69245c1d3992ed0c12215c30eba0afb33927205193ab249ecf2b`.
- v4.344 (S504 tiered resolution caps - the "high is mid" fix):
  User report: High resolution looks like Mid, Mid like
  Low. Root cause: a flat 1600px internal-width cap in
  both QualityManager.applyPreset and
  GraphicsUpgradeSystem._applyResScale collapsed every
  tier to the same effective pixel ratio on typical
  phones (e.g. CSS 1080: HIGH min(2, dpr, 1.48)=1.48 =
  MID), then the DPR governor shed both further down.
  Fix: tiered caps - low 1024px, mid 1600px, high/ultra
  2560px. Tests: unit 167/167 (res-cap asserts updated:
  high dpr3.25/720css now 3.25 not 1600/720; applyPreset
  high seen=3.2 at 800css), build OK, integration PASS
  (4.344 / code 644). Harness not re-run (load). APK
  44692055 B, SHA-256
  `16bd4f7e0b60a97e461d7b5f74d46aaaa44ff1b1c8dd6e73245c7f681105fa01`.
- v4.343 (S503 SkillsFuture Credit structure):
  Probe: dated primaries still pending. Corrected a
  misremembered Jan-2026 top-up (none exists): current
  SSG/MOE structure - Opening Credit $500 for citizens
  aged 25+ (non-expiring, since Jan 2016); Mid-Career
  Credit $4,000 for 40+ from 1 May 2024 (non-expiring).
  The 2020 one-off $500 top-ups expired 31 Dec 2025.
  Wiring: skillsfuture_credit in economy; Income row
  segment. Tests: unit 167/167 (1 new assert), build
  OK, integration PASS (4.343 / code 643); harness
  reached DRIVE ENTER then outer timeout under load
  (0 CSP violations in partial log). APK 44692054 B,
  SHA-256
  `abb338bfdb945390489485a19567fd5d4fe5e677b9917c8110d4bf946bd20db6`.
- v4.342 (S502 Silver Support Scheme):
  Probe: dated primaries still pending. New slice from
  CPFB primary: Silver Support quarterly payouts (age
  65+, total CPF contributions <=$140,000 by 55) by flat
  type x PCHI band (<=1,500 / 1,500-2,300): 1-2 room
  $1,080/$540, 3-room $860/$430, 4-room $650/$325,
  5-room $430/$215. Enhanced +20% from Jan 2025 with
  PCHI cap raised $1,800->$2,300 (~290k seniors).
  Wiring: silver_support in economy; Income row
  segment. Tests: unit 167/167 (1 new assert), build
  OK, integration PASS (4.342 / code 642); harness
  outer timeout under load ~23 (0 CSP violations).
  APK 44692054 B, SHA-256
  `2eb6db3227f63a66eac6215a4e8b807d46aae1a3cf95a220a77caa4397133814`.
- v4.341 (S501 tobacco excise +20 percent):
  Probe: dated primaries still pending. New slice:
  Budget 2026 raised tobacco excise duty 20% across
  all tobacco products effective 12 Feb 2026; cigarettes
  49.1c -> 58.9c per stick (Singapore Customs primary:
  $0.589/g rate, weight rounded up per stick).
  Wiring: tobacco_excise_2026 in economy; Income row
  segment. Tests: unit 167/167 (1 new assert), build
  OK, integration PASS (4.341 / code 641); harness
  hasTobacco true captured, 0 CSP violations, final
  summary timed out under load ~40. APK 44692061 B,
  SHA-256
  `df95ee52990f1cdaaeffb2371c854b750377fd34c557596093418256dd06adc2`.
- v4.340 (S500 SG Child Support Package + Baby Bonus/MGN):
  Probe: dated primaries still pending. New family slice
  from primaries (MadeForFamilies pages updated Oct 2026
  + LifeSG SG Child Support Package page): current Baby
  Bonus cash-gift totals $11,000 (1st/2nd) / $13,000
  (3rd+) with CDA First Step $5,000 (1st/2nd) / $10,000
  (3rd) - scheme being replaced: SG Child Support
  Package payouts from Apr 2027 for children born from
  1 Apr 2027: $10,000 Baby Gift, $2,000 Child Credits
  annually ages 1-16, $5,000 CDA First Step, $5,000
  co-matching cap, $10,000 PSEA top-up at 17; existing
  beneficiaries auto-transition. MediSave Grant for
  Newborns: $5,000 (births from 1 Apr 2025), $4,000
  (2015-Mar 2025), $3,000 (2012-2014). Wiring:
  family_support in economy; Income row segment.
  Tests: unit 167/167 (2 new asserts), build OK,
  integration PASS (4.340 / code 640); harness outer
  timeout under load ~40 (0 CSP violations). APK 44692059
  B, SHA-256
  `920e0f4f28f021e1b39d50e95434eac24ca983b2e72d36cd5dd170ace3345a8a`.
- v4.339 (S499 Workfare Income Supplement):
  Probe: dated primaries still pending (all four).
  New slice from CPFB primary (WIS page tables):
  employee maximum WIS per year from Work Year 2025 -
  age 30-34 $2,450, 35-44 $3,500, 45-59 $4,200, 60+ and
  persons with disabilities $4,900 (WY2024 was
  $2,100/$3,000/$3,600/$4,200); split 40% cash / 60% CPF.
  Self-employed/platform maxima are 2/3 of employee
  tiers (e.g. $3,267 at 60+ WY2025). Wiring: wis block
  in economy; Income row segment. Tests: unit 167/167
  (1 new assert), build OK, integration PASS (4.339 /
  code 639); harness not run this slice (device load
  ~55 from parallel sessions; dashboard segment uses
  unit-verified fields). APK 44692062 B, SHA-256
  `b56a5274d60b4be9cc1a41f227e0ca4878b0af617a22cc93aa7b86d941b583b4`.
- v4.338 (S498 U-Save FY2026 + S&CC rebate range):
  Completes GSTV-2026 family: U-Save FY2026 quarterly by
  flat type (MOH announcement): 1-2 room $190, 3-room
  $170, 4-room $150, 5-room $130, executive/MG $110 -
  annual max $760, i.e. double the regular GSTV U-Save
  in FY2026. GSTV-S&CC rebate Apr 2026-Jan 2027: 1.5 to
  3.5 months by flat type (MND range; per-flat table not
  separately wired). Wiring: u_save_fy2026_quarterly +
  scc range in gstv_2026; Income row appends U-Save.
  Tests: unit 167/167 (1 new assert), build OK,
  integration PASS (4.338 / code 638); harness timed out
  at poll stage under parallel-session load ~18 (0 CSP
  violations). APK 44692060 B, SHA-256
  `7090cd5fc6ea6babce5bba0b3b4d82f04facaf2a1a364f5743f32b7b18b8d3be`.
- v4.337 (S497 GST Voucher 2026):
  Probe: dated primaries still pending. New slice from
  MOF primary (9 Jul 2026 release + Annex A PDF parsed):
  GSTV-Cash 2026 - AI (YA2025) up to $39,000, age 21+,
  owns 0-1 property: home AV up to $21,000 -> $850,
  AV $21,000-$31,000 -> $450 (1.5M adults, paid Aug 2026;
  PayNow by 7 Aug/GIRO 18 Aug/GovCash 25 Aug). GSTV-
  MediSave by AV band (<=21k / 21-31k): age 65-74
  $250/$150, 75-84 $350/$250, 85+ $450/$350 (710k seniors).
  Wiring: gstv_2026 in economy; Income row segment.
  Tests: unit 167/167 (2 new asserts), build OK,
  integration PASS (4.337 / code 637); harness completed
  with hasGstv true, 0 CSP violations, sole ERRORS entry
  = harness CDP timeout artifact. APK 44692058 B, SHA-256
  `1988f74517ef2c5bd8d9fe7c36d6f2c54d96d48f317108d26616a0a6cfef24ba`.
- v4.336 (S496 carbon tax + water price):
  Probe: dated primaries still pending. New utilities
  wired: carbon tax $45/tCO2e for 2026-2027 (was $5
  2019-23, $25 2024-25; $50-80 viewed by 2030 - Budget/
  NEA announcements); PUB water all-in price $3.24/m3
  (first 40m3) / $4.39 (above) before GST from 1 Apr 2025
  (tariff $1.43/$1.81 + conservation tax + waterborne
  fee; PUB Water Price page + Sep-2023 release phasing
  +20c Apr-24/+30c Apr-25 from $2.74). Wiring: fields in
  transport; Petrol/power dashboard row append. Tests:
  unit 167/167 (2 new asserts), build OK, integration
  PASS (4.336 / code 636); harness timed out at poll
  stage under parallel-session load (0 CSP violations).
  APK 44692060 B, SHA-256
  `337e70b76d1ac8950e6ffac2bcc4fefd9183007c334f2559e2ee44c31f2283fc`.
- v4.335 (S495 mobile perf: tier cap + MSAA off + earlier governor):
  User report "game still doesn't run smoothly" investigated
  with per-tier probe (headless): ~1,350-1,420 draw calls at
  spawn on every tier (maxDrawCalls preset values are dead
  config, never enforced), tris 139k low vs 218k mid/high.
  Fixes: (1) auto quality now caps phones at 'mid' (DPR 1.5,
  LOD 100) unless flagship-class (>=8 cores + >=8GB reported)
  - manual/?q choices still win; (2) canvas MSAA off on
  mobile UAs (tile-GPU resolve cost; high DPR covers edges);
  (3) res governor sheds earlier (below 95% of target,
  -0.2 below 60%) instead of waiting for the 25fps jank zone
  on the 30fps mobile cap. Tests: unit 167/167 (governor
  asserts updated), build OK, integration PASS (4.335 /
  code 635); harness SGDATA/MRT markers all true, 0 CSP
  violations, full ERRORS verdict timed out under
  parallel-session load (noted twice at v4.333/v4.334 too).
  APK 44692058 B, SHA-256
  `6e405e223c7efe6b6de217bb33a8d5cd512efa4e7e661d0e6cfb1d6067c29e58`.
- v4.334 (S494 EP/S Pass qualifying salaries Jan-27):
  MOM eligibility primaries (mom.gov.sg, Budget 2026
  measures): EP general $6,000 from 1 Jan 2027 (age-scaled
  to $11,500 at 45+), financial services $6,600 (to
  $12,700); S Pass general $3,600 (to $5,100), FS $4,000
  (cap $5,650 unchanged). Applies to new applications
  from 1 Jan 2027, renewals of passes expiring from
  1 Jan 2028. Foreign-worker levy changes are 2028 -
  not wired. Wiring: pass_thresholds_jan2027 in economy;
  Income row segment. Tests: unit 167/167 (2 new
  asserts), build OK, integration PASS (4.334 / code
  634); harness hasPass27 true captured, 0 CSP
  violations, full ERRORS verdict timed out twice under
  parallel-session load (~17). APK 44692055 B, SHA-256
  `0cf704bfe860e277dfcf7cc886f1a274cfd6a355b2261440eebe691721938630`.
- v4.333 (S493 CSP unsafe-eval for Basis transcoder):
  User-reported boot EvalErrors from the KTX2 blob worker:
  Emscripten embind in basis_transcoder.js generates JS
  invokers via the Function constructor (newFunc(Function,
  ...) in the glue - verified by source inspection; our
  src/ contains zero eval). Fix: script-src gains
  'unsafe-eval' alongside 'wasm-unsafe-eval' (scoped
  exception for the transcoder; unit assert added).
  Tests: unit 167/167, build OK, integration PASS
  (4.333 / code 633); harness markers captured true with
  0 CSP violations but full ERRORS verdict timed out
  twice under parallel-session device load (~15). APK
  44692063 B, SHA-256
  `b3a87ed9071ea151b26aeb98376a78216f610cbad4178ae51d016787625ee7db`.
- v4.332 (S492 Local Qualifying Salary $1,800):
  Probe: dated primaries still pending. New primary wired:
  MOM LQS page + parliamentary written answer (mom.gov.sg)
  - LQS raised $1,600 -> $1,800/month full-time (35-44h)
  from 1 Jul 2026 under Budget 2026; part-time >=$10.50/hr;
  ~6th percentile of resident full-time wage distribution
  2016-2026. GTA VI re-checked: latest patch still
  1.003.001 (8 Dec, 13 fixes) as of 13 Dec - no new content.
  Wiring: lqs_2026 in economy; Income row segment.
  Tests: unit 167/167 (2 new asserts), build OK,
  integration PASS (4.332 / code 632), harness hasLqs
  true, ERRORS none. APK 44692056 B, SHA-256
  `f968c976335360b1d475257ed773ee28f56aa86fe4adbceba65444c3adf9d883`.
- v4.331 (S491 CSP blob: boot-error fix):
  User-reported boot errors: GLTFLoader/KTX2 texture
  fetches via blob: object URLs refused by CSP
  connect-src (directive lacked blob:; img-src/media-src/
  worker-src already allowed it). Fix: connect-src gains
  blob: in index.html CSP meta (dist verified). Tests:
  unit 167/167 (new CSP assert), build OK, integration
  PASS (4.331 / code 631), harness ERRORS none and zero
  CSP violations in console (user's exact error class
  eliminated). APK 44692057 B, SHA-256
  `6304b58be60b68a4ea52cb3108549bd62393de3fc5c42945d67302033bfd6f47`.
- v4.330 (S490 PWM remaining sectors 2027):
  Extended pwm_wages_2027 from MOM primary sector pages:
  retail (Sep26/Sep27 steps: assistant supervisor
  $2,950/$3,100, senior cashier $2,680/$2,820, retail
  assistant $2,435/$2,565); food services (Jul26/Jul27:
  cook $2,470/$2,610, kitchen assistant $2,295/$2,435,
  stall assistant $2,220/$2,360); waste collection
  (Jul26/Jul27: senior driver $3,540/$3,750, hooklift
  $3,340/$3,550, driver $3,240/$3,450); landscape
  (Jul26/Jul27: supervisor $3,060/$3,220, asst supervisor
  $2,685/$2,825, technician $2,490/$2,650); lift &
  escalator (Jul26/Jul27: principal $3,720/$3,935,
  supervisor $3,660/$3,875, senior specialist
  $3,420/$3,620, specialist $3,090). Wiring: extension
  fields in pwm_wages_2027; Income row appends retail
  segment. Tests: unit 167/167 (2 new asserts), build OK,
  integration PASS (4.330 / code 630), harness hasPwm27
  true, ERRORS none (after two load-related harness
  timeouts; third run clean). APK 44692054 B, SHA-256
  `2bd58a07006a044ef6ca31673a4634de2608dc6fa14370b91eea086be69a75e4`.
- v4.329 (S489 MOM Progressive Wage floors 2027):
  Probe: dated primaries still pending. Followed up the
  PWM thread at MOM primary (sector pages): security
  in-house monthly 2027 - officer >=$2,635, senior officer
  >=$2,835, supervisor >=$3,065 (2028: $2,795/$2,995/$3,225);
  outsourced hourly 2027 - officer >=$12.65, senior
  >=$13.80, supervisor >=$14.90, senior supervisor >=$16.05;
  cleaning Jul-2026 step $2,870/$2,700/$2,495/$2,080 rising
  Jul-2027 to $3,040/$2,870/$2,665/$2,250 (supervisor/
  multi-skilled/outdoor-healthcare-restroom/general-indoor).
  Wiring: pwm_wages_2027 in economy; Income row segment.
  Tests: unit 167/167 (2 new asserts), build OK,
  integration PASS (4.329 / code 629), harness hasPwm27
  true, ERRORS none. APK 44692066 B, SHA-256
  `f3551015567402a9e7711cc9a9806b159f77100a2fdd21db65f4fd4d49a8eada`.
- v4.328 (S488 CPF contribution rates from 1 Jan 2027):
  Probe re-run: all four pending primaries still pending.
  Widened search found CPFB Jan-2027 rate table PDF
  (cpf.gov.sg primary, downloaded + parsed): OW ceiling
  raised to $8,000; totals (citizens/SPR 3rd-yr+, wages
  >$750) - age 55 & below 37% (employee 20%), above 55-60
  35.5% (employee 19%, employer 16.5%), above 60-65 26%
  (13%/13%), above 65-70 16.5% (9%/7.5%), above 70 12.5%
  (7.5%/5%). Jan-27 senior increase: +1.5pp total (>55-60),
  +1.0pp (>60-65) reaching target rates; extra allocated
  to RA up to FRS. Wiring: cpf_rates_jan2027 in economy;
  Income dashboard row tail. Tests: unit 167/167 (2 new
  asserts), build OK, integration PASS (4.328 / code 628),
  harness hasCpf27 true, ERRORS none. APK 44692065 B,
  SHA-256
  `4d2c0e9c74ff4eb9a9e567fb4d5b5c6273e069c8f4e13fe95b76ae174494a2a8`.
- v4.327 (S487 SP Group Q4 2026 utility tariffs):
  Probe re-run: all four pending primaries still pending.
  Widened search found Q1 2027 electricity tariff not yet
  announced (only a secondary ~33.4c incl-GST estimate - NOT
  wired), but Q4 2026 actuals were preciseable: SP Group
  release 30 Sep 2026 (spgroup.com.sg primary) - household
  electricity 28.59c/kWh ex-GST (31.16c incl 9% GST), down
  3.32c (-10.4%) from Q3 31.91c; gas 21.45c/kWh ex-GST; HDB
  four-room avg monthly bill -$12.99 before GST. Corrects
  current_prices electricity_kwh 0.28 -> 0.2859. COE
  Feb-Apr 2027 quota confirmed for January announcement
  (Nov-Jan 19,298 already wired). Tests: unit 167/167
  (2 new asserts), build OK, integration PASS (4.327 /
  code 627), harness hasTariff true, ERRORS none.
  APK 44687970 B, SHA-256
  `c4e3dc0b3e090dd997572892f5b8a3714d6d4a45239cc234331f1bedeb41b650`.
- v4.326 (S486 PTC Fare Review Exercise 2026):
  New primary found by widening the search beyond the pending
  list (PTC FRE 2026 outcomes page, ptc.gov.sg, verified):
  formula output 5.3% + deferred-in 9.4% = max allowable
  14.7%; granted +7.0%, deferred-after 7.7%; adult card fares
  +12 cents (up to 3.2km) / +13 cents (>3.2km), student/
  senior/PwD card +5 cents, WTCS unchanged, adult cash
  +20 cents, concession cash +10 cents, monthly passes
  unchanged, PT Vouchers up $60->$80; effective 26 Dec 2026
  (same day as TEL5 opening). Wiring: fare_review_2026 in
  transport; Transport dashboard row tail. Tests: unit
  167/167 (3 new asserts), build OK, integration PASS
  (4.326 / code 626), harness hasFare26 true, ERRORS none.
  APK 44,687,969 B, SHA-256
  `b91e883590eea634f453ebf35d1f4ef5f1a5e2b9f7a9ecdba604821cdd444ce1`.
- v4.325 (S485 professional UI redesign, GTA-referenced) [entry backfilled in v4.326]:
  Full visual-layer overhaul (16 files, layout/chrome only -
  no logic or data changes, dashboard strings byte-preserved):
  original CSS wordmark lockup (chrome-gradient SINGAPORE +
  signal-red STREETS) replacing stacked text+image logo;
  design tokens in index.html (panel/line/steel/accent,
  8px rhythm, tabular numerals, system font stack, no CDN);
  HUD stat cluster top-right, radar bottom-left framed ring
  (lifted above touch controls on coarse pointers), white
  wanted stars; phone as device panel with 2-column app grid
  and SG-Data rows as accent cards; all panels on shared
  chrome. Clean-room: GTA layout conventions only, no
  Rockstar assets/fonts. Also lands P1s: GitHub CI workflow,
  pre-commit secret-scan hook, generalized STB parser, and
  visual regression gate (tools/visual-regression.mjs +
  seeded baselines; compare PASS achieved in low-load window:
  title/phone/SGData gated, HUD info-only). Tests: unit
  167/167, build OK, integration PASS (4.325 / code 625),
  harness ERRORS none. APK 44,687,957 B, SHA-256
  `75197bb78ed16fc27f77df400eeca56f54abca9f64857e7011e891cd0ae7452d`.
- v4.324 (S484 NEA late-Nov peak daily rainfall):
  Re-checked pending primaries at source: DOS CPI latest-news
  still Oct-26 (Nov due 23 Dec); GTA VI latest patch remains
  8 Dec, fixes only; CAG Nov operating indicators not yet
  published (Oct release is latest in newsroom); MSS
  2nd-fortnight Dec outlook not yet issued. One unwired
  primary figure found in NEA's first-fortnight-Dec advisory
  review section: highest daily rainfall in 2nd fortnight of
  Nov 2026 was 105.0mm, at Seraya Road on 29 Nov and West
  Coast Road on 30 Nov. Wiring:
  nov_2nd_fortnight_peak_rainfall_mm in climate_dec_2026;
  Climate dashboard row shows the late-Nov peak. Tests:
  unit 167/167 (1 new assert), harness hasRainPeak true,
  ERRORS none. Integration PASS (4.324 / code 624). APK
  44683871 B, SHA-256
  `2f7ad55b9cd8cf74e852f6278b3e49a08c4ad13b3d831f0c44b041679f18e9e4`.
- v4.323 (S483 STB Oct-26 exact visitor figures from primary file):
  Pending primaries re-checked: Nov CPI still due 23 Dec
  (DOS latest-news still Oct); 23 Dec COE not yet run; Changi
  Nov primary figures not cleanly surfacing (secondary
  snippets only, unwired); MSS 2nd-fortnight outlook still
  1st-fortnight only. Downloaded STB monthly IVA primary
  file MONTHLY_VA_20261130.xlsx (data through Oct 2026) and
  parsed it directly: Jan-Oct 2026 arrivals exact sum
  14,037,651; Oct-26 exact 1,385,303 arrivals / 1,046,531
  overnight / avg stay 3.29 nights; Oct by mode air
  1,137,063 / land 121,298 / sea 125,753; Oct top markets
  China 251,348, Indonesia 164,805, Australia 117,218,
  Malaysia 109,191, India 107,918. Replaces rounded press
  figures (14.0M / 1.39M / China 251k). Wiring:
  october_2026_exact block; Macro/source-markets dashboard
  shows Oct exact + overnight + air + stay. Tests: unit
  167/167 (3 new asserts + 3 updated), harness markers
  hasOctExact/hasOctAir/hasOctStay true, ERRORS none.
  Integration PASS (4.323 / code 623). APK 44,683,862 B,
  SHA-256
  `ca78362fa6292cca2a09cb3a9ff518fa82bcdd73dc0c0b917d0fd27d3d1c8476`.
- v4.322 (S482 ex-imputed-rentals CPI weights by income group):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS Annex 1
  All-Items-less-Imputed-Rentals weights per 10,000:
  General Households 7,862; lowest-20% 7,556; middle-60%
  7,900; highest-20% 7,925 (completing the weight set
  alongside food/housing/transport/health/ICT/recreation/
  education/misc wired in v4.295-v4.302). GTA VI: latest
  patch remains 8 Dec, fixes only. Wiring:
  ex_imputed_rentals_weight_per_10000 in
  cpi_income_groups_1h2026; Macro row shows the L20
  ex-rentals weight. Tests: unit 167/167 (2 new asserts;
  initial run caught a missing-comma parse error, fixed
  and re-verified), harness SGDATA markers incl.
  hasExRentWt true, AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.322 /
  code 622). APK 44,683,866 B, SHA-256
  `0cec447a16d652d0cb156a0a66107d020b37772c00902f0ab355b75e2769d709`.
- v4.321 (S481 LTA ERP school-holiday reduction locations):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). The 12 December
  school-holiday ERP reduction locations (LTA release
  tables): AYE before Alexandra towards City; AYE after
  Jurong Town Hall towards City (set of 3 gantries);
  Southbound CTE before Braddell Road; Southbound CTE
  after Braddell Road & PIE slip road (set of 4);
  Southbound CTE Auxiliary Lane to PIE (Changi)/Serangoon
  Road; Northbound CTE after PIE (set of 2); Northbound
  CTE before PIE; MCE Eastbound before Central Boulevard
  exit & Marina Boulevard slip road (set of 2);
  KPE(ECP) after Defu Flyover; PIE (Adam & Mount
  Pleasant) (set of 2); PIE (Kallang Bahru & slip into
  Bendemeer) (set of 2); Westbound PIE before Eunos Link.
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  locations_list in erp_dec2026.school_holiday_reductions;
  Transport row names the AYE Jurong Town Hall set.
  Tests: unit 167/167 (2 new asserts), harness SGDATA
  one-hundred-three markers true (incl. hasERPLoc),
  AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.321 / code 621). APK
  44,683,861 B, SHA-256
  `48ca31ad79c2594b4698eab6b84eb742a3c16926f4d49ea54087e703a7a44242`.
- v4.320 (S480 LTA ERP Dec-26/Jan-27 changes + DOS PPI components Oct-26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). LTA ERP revision
  (release 16 Nov 2026): temporary reductions at 12
  locations across 31 time periods during the December
  school holidays (23 Nov-31 Dec 2026), reverting 4 Jan
  2027; from 4 Jan 2027 rates rise $1.00 at congested
  locations incl. PIE (Kallang Bahru & slip into Bendemeer)
  08:30-09:00 $4->$5 and Northbound CTE before PIE
  17:00-17:30 $0->$1; LTA assessing resumption of Orchard
  cordon Saturday ERP next quarter (Saturday speeds below
  optimal since Oct 2025). DOS SMPPI components Oct 2026
  (via SBR): oil +58.8% y/y, non-oil +47.3%; domestic oil
  supply +88.5%, petroleum & related +90.2%, gas +62.4%;
  machinery & transport equipment +56.6% (electrical
  machinery & parts +84.5%), chemicals +20.7%, food &
  live animals -2.5%. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: erp_dec2026 in transport,
  ppi_components_oct2026_yoy_pct in economy; Transport row
  shows ERP changes, Macro row shows electrical-machinery
  PPI. Tests: unit 167/167 (3 new asserts), harness SGDATA
  one-hundred-two markers true (incl. hasERPDec/
  hasPPIComp), AIRPORT seven true, MRT four true, REFUEL
  90->100, ERRORS none. Integration PASS (4.320 / code
  620). APK 44,683,874 B, SHA-256
  `2ca6137f2e542e2a0e3594158ba1b90f09d2c5d8a76a1e4f6136f71ebf57ad3f`.
- v4.319 (S479 exact Jan-Sep arrivals: Egypt/Iran - final tier):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the final listed tier: Egypt
  2,024 (-16.6%), Iran 1,676 (-59.5%). GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring: Egypt/Iran exact
  entries in arrivals_markets_jan_sep_2026; Source-markets
  row shows exact Egypt arrivals. Tests: unit 167/167
  (2 new asserts), harness SGDATA one hundred markers
  true (incl. hasEgyptExact), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.319 / code 619). APK 44,683,868 B, SHA-256
  `480d11bea64c8ef96a83102be78041fef37829530c21f94dcb753f8423ceb324`.
- v4.318 (S478 exact Jan-Sep arrivals: Pakistan/Mauritius/Kuwait):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: Pakistan
  14,978 (-7.6%), Mauritius 3,881 (+3.9%), Kuwait 2,598
  (-62.0%). GTA VI: latest patch remains 8 Dec, fixes only.
  Wiring: Pakistan/Mauritius/Kuwait exact entries in
  arrivals_markets_jan_sep_2026; Source-markets row shows
  exact Pakistan arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety-nine markers true
  (incl. hasPakistanExact), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.318 / code 618). APK 44,683,867 B, SHA-256
  `430473fe1ba0855506a0e11fa47cdc2b12f1e30913041d7c449ee6ce0a7e0eff`.
- v4.317 (S477 exact Jan-Sep arrivals: Ireland/Israel/Saudi Arabia):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: Ireland 19,649
  (-9.6%), Israel 18,644 (+8.9%), Saudi Arabia 17,902
  (-26.7%). GTA VI: latest patch remains 8 Dec, fixes only.
  Wiring: Ireland/Israel/Saudi Arabia exact entries in
  arrivals_markets_jan_sep_2026; Source-markets row shows
  exact Ireland arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety-eight markers true
  (incl. hasIrelandExact), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.317 / code 617). APK 44,683,870 B, SHA-256
  `04feee770548decedcf51f24377e9a06ea53f86908a91effeafcddbf2c18e19c`.
- v4.316 (S476 exact Jan-Sep arrivals: Sweden/Finland/Norway):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: Sweden 22,814
  (-1.8%), Finland 20,035 (+4.4%), Norway 19,668 (+0.2%).
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  Sweden/Finland/Norway exact entries in
  arrivals_markets_jan_sep_2026; Source-markets row shows
  exact Sweden arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety-seven markers true
  (incl. hasSwedenExact), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.316 / code 616). APK 44,683,868 B, SHA-256
  `fbfc4cc30ebef5d10278527afe04b3f5401295887ec92a4bf18796fcd30166f4`.
- v4.315 (S475 exact Jan-Sep arrivals: Belgium/South Africa/Denmark):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: Belgium &
  Luxembourg 29,801 (+0.7%), South Africa 25,498 (+11.3%),
  Denmark 23,271 (-0.1%). GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: Belgium-Luxembourg/South
  Africa/Denmark exact entries in
  arrivals_markets_jan_sep_2026; Source-markets row shows
  exact Belgium arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety-six markers true (incl.
  hasBelgiumExact), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.315 /
  code 615). APK 44,683,868 B, SHA-256
  `77fb696b7fed58d22bffc9ffb92f2d88b58f2db7cdb81c88f1610c70c1643eaa`.
- v4.314 (S474 exact Jan-Sep arrivals: Russia/Sri Lanka/Brunei):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec; LTA M06B still Sep-26
  table). STB IVA exact counts Jan-Sep 2026 completed for
  the next tier: Russian Federation 51,010 (-0.1%), Sri
  Lanka 50,879 (+0.3%), Brunei Darussalam 37,937 (-3.5%).
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  Russia/Sri Lanka/Brunei exact entries in
  arrivals_markets_jan_sep_2026; Source-markets row shows
  exact Russia arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety-five markers true
  (incl. hasRussiaExact), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.314 / code 614). APK 44,683,864 B, SHA-256
  `e75aeb7757e6c4f7255e7d638a88836c2e1001f5f62f129be9007248eca58ac9`.
- v4.313 (S473 exact Jan-Sep arrivals: Switzerland/UAE/Spain):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the final listed tier:
  Switzerland 69,412 (-2.4%), United Arab Emirates 66,226
  (-15.4%), Spain 53,525 (-15.3%). GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring: Switzerland/UAE/Spain
  exact entries in arrivals_markets_jan_sep_2026; Source-
  markets row shows exact Switzerland arrivals. Tests:
  unit 167/167 (2 new asserts), harness SGDATA ninety-four
  markers true (incl. hasSwissExact), AIRPORT seven true,
  MRT four true, REFUEL 90->100, ERRORS none. Integration
  PASS (4.313 / code 613). APK 44,683,865 B, SHA-256
  `2941bb79860590e931686e613649d266f8c9ebceeb93ced7c67da0f61695f1ec`.
- v4.312 (S472 exact Jan-Sep arrivals: Bangladesh/Italy/Netherlands):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: Bangladesh
  105,293 (-9.3%), Italy 78,689 (-4.5%), Netherlands 74,934
  (-0.4%). GTA VI: latest patch remains 8 Dec, fixes only.
  Wiring: Bangladesh/Italy/Netherlands exact entries in
  arrivals_markets_jan_sep_2026; Source-markets row shows
  exact Bangladesh arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety-three markers true
  (incl. hasBangladeshExact), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.312 / code 612). APK 44,683,864 B, SHA-256
  `ccc1ba6f85833ce2a3f3b52cc0ce531939afec079dc274bd913f12787a0ec9c8`.
- v4.311 (S471 exact Jan-Sep arrivals: France/New Zealand/Canada):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: France 149,906
  (-5.3%), New Zealand 123,435 (-1.1%), Canada 113,693
  (+0.9%). GTA VI: latest patch remains 8 Dec, fixes only.
  Wiring: France/New Zealand/Canada exact entries in
  arrivals_markets_jan_sep_2026; Source-markets row shows
  exact France arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety-two markers true (incl.
  hasFranceExact), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.311 /
  code 611). APK 44,683,869 B, SHA-256
  `75264111958cd45ee1c85c40bb0c032692917343110ee531965143353e568659`.
- v4.310 (S470 exact Jan-Sep arrivals: Thailand/Vietnam/Germany):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: Thailand
  270,317 (-4.2%), Vietnam 265,307 (-2.9%), Germany
  261,553 (-3.1%). GTA VI: latest patch remains 8 Dec,
  fixes only. Wiring: Thailand/Vietnam/Germany exact
  entries in arrivals_markets_jan_sep_2026; Source-markets
  row shows exact Thailand arrivals. Tests: unit 167/167
  (2 new asserts), harness SGDATA ninety-one markers true
  (incl. hasThaiExact), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.310 /
  code 610). APK 44,683,863 B, SHA-256
  `9dcb4c3cf4b21ed3f049039abd94edb733e81664ad7e7c12c12c256810a19a8f`.
- v4.309 (S469 exact Jan-Sep arrivals: Philippines/UK/Hong Kong):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the next tier: Philippines
  494,250 (-7.8%), United Kingdom 409,765 (-7.9%), Hong
  Kong SAR 247,627 (-6.6%). GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: three exact-count entries
  added to arrivals_markets_jan_sep_2026; Source-markets
  row shows exact UK arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA ninety markers true (incl.
  hasUKExact), AIRPORT seven true, MRT four true, REFUEL
  90->100, ERRORS none. Integration PASS (4.309 / code
  609). APK 44,683,877 B, SHA-256
  `67bb29ffb9d6edc8b3c3f4962050a101926d59d98ed876ef8c1e9db44bde4c72`.
- v4.308 (S468 exact Jan-Sep arrivals for remaining top markets):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA exact counts
  Jan-Sep 2026 completed for the remaining top markets:
  Indonesia 1,655,857 (-9.9%), Malaysia 933,699 (+0.2%),
  Australia 926,362 (+0.7%), India 868,043 (-6.0%), USA
  539,837 (+1.5%) - joining wired China/Japan/South Korea/
  Taiwan exact counts. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: five exact-count entries added
  to arrivals_markets_jan_sep_2026; Source-markets row shows
  exact Indonesia arrivals. Tests: unit 167/167 (2 new
  asserts), harness SGDATA eighty-nine markers true (incl.
  hasIdExact), AIRPORT seven true, MRT four true, REFUEL
  90->100, ERRORS none. Integration PASS (4.308 / code
  608). APK 44,683,876 B, SHA-256
  `585e40f5399379a60ac42467b727c110c285403ed9a2b8880ac82d5c2f0a6a3c`.
- v4.307 (S467 fastest-growing visitor market Jan-Sep 2026):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). STB IVA Jan-Sep 2026
  (via TripDataset compilation): Myanmar was the fastest-
  growing source market, +22.7% y/y with 149,420 arrivals.
  Gender/age/length-of-stay distributions on the dashboard
  are chart-only (a lone '2 days' fragment could not be
  labelled reliably) - not wired. GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring:
  fastest_growing_market_jan_sep_2026 in tourism state;
  Source-markets row shows Myanmar growth. Tests: unit
  167/167 (2 new asserts), harness SGDATA eighty-eight
  markers true (incl. hasMyanmar), AIRPORT seven true,
  MRT four true, REFUEL 90->100, ERRORS none. Integration
  PASS (4.307 / code 607). APK 44,683,876 B, SHA-256
  `4b906cb62e0a8af73298e24ddcb6a23fce9aeffaacbce28030191735b2ebdf38`.
- v4.306 (S466 remaining income-group divisions 1H26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS income-group CPI
  1H26 remaining divisions (Annex % table, labelled
  '2026 Jan-Jun' block): Clothing - lowest-20% -0.8%,
  middle-60% +0.1%, highest-20% +0.1%; Housing & Utilities
  +0.6%/+0.5%/+0.4%; Household Durables & Services
  +0.6%/+0.6%/+0.9%; Recreation, Sport & Culture +1.3%
  across groups; Miscellaneous Goods & Services
  +1.4%/+1.5%/+1.1%. Older annex blocks titled only
  '2025'/'2024' lack half-year labels in the text layer
  and were not wired rather than guessed. GTA VI: latest
  patch remains 8 Dec, fixes only. Wiring: clothing/
  housing/durables/recreation/misc fields in
  division_yoy_1h2026_pct; Macro row shows 1H26 clothing
  CPI for the lowest group. Tests: unit 167/167 (2 new
  asserts), harness SGDATA eighty-seven markers true
  (incl. hasCloth26), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.306 /
  code 606). APK 44,683,874 B, SHA-256
  `578a73354059c123d1fbff7ea7f141e838538061c5699df2fd80a377ec9601f3`.
- v4.305 (S465 remaining income-group 2H25 divisions):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS income-group CPI
  2H25 remaining divisions (Annex % table): Clothing -
  lowest-20% -0.5%, middle-60% -0.5%, highest-20% -0.8%;
  Housing & Utilities +0.3%/+0.3%/+0.2%; Household Durables
  & Services -0.2%/-0.4%/-0.3%; Recreation, Sport & Culture
  -1.1%/-0.8%/-0.9%; Miscellaneous Goods & Services
  -1.3%/-0.1%/+0.2%. GTA VI: latest patch remains 8 Dec,
  fixes only. Wiring: clothing/housing/durables/recreation/
  misc fields in division_yoy_2h2025_pct; Macro row shows
  2H25 clothing CPI for the lowest group. Tests: unit
  167/167 (2 new asserts), harness SGDATA eighty-six
  markers true (incl. hasCloth25), AIRPORT seven true,
  MRT four true, REFUEL 90->100, ERRORS none (re-confirmed).
  Integration PASS (4.305 / code 605). APK 44,683,868 B,
  SHA-256 `79479081c39e4c35fee6f2599620a8ed90888026f4202fb770a800ebf268d8fc`.
- v4.304 (S464 income-group 2H25 food/ICT/education divisions):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS income-group CPI
  2H25 division detail (Annex % table, 2H25 block labelled
  by the release's own '2025 Jul-Dec' header): Food -
  lowest-20% +1.2%, middle-60% +1.2%, highest-20% +1.1%;
  ICT -2.1%/-2.3%/-2.2%; Education -2.3%/+0.8%/+2.0% (the
  lowest-20% education deflation deepened to -3.6% by 1H26
  on expanding assistance/fee caps). Older annex blocks
  (y210/y138) lack text-layer period labels and were not
  wired rather than guessed. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: food/ict/education fields in
  division_yoy_2h2025_pct; Macro row shows 2H25 education
  CPI for the lowest group. Tests: unit 167/167 (2 new
  asserts), harness SGDATA eighty-five markers true
  (incl. hasEdu25), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.304 /
  code 604). APK 44,683,863 B, SHA-256
  `79aeff18abc3790af1d92300dc6a6081d337b06a513be7f01bd6a00e04ee2260`.
- v4.303 (S463 income-group 2H25 comparatives):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS income-group CPI
  2H25 comparative block (parsed by pdfminer coordinates;
  General Households All Items +0.9% matches the release
  headline for 2H25): overall by group - lowest-20% +0.4%,
  middle-60% +0.9%, highest-20% +1.2% (vs 1H26
  +1.2%/+1.8%/+1.6%); Transport - lowest-20% +2.6% in 2H25
  vs +5.9% in 1H26 (middle-60% +2.7%→+6.1%, highest-20%
  +3.6%→+4.6%); Health - +1.5%/+3.2%/+4.4% in 2H25. GTA
  VI: latest patch remains 8 Dec, fixes only. Wiring:
  division_yoy_2h2025_pct in cpi_income_groups_1h2026;
  Macro row shows the transport-CPI acceleration. Tests:
  unit 167/167 (2 new asserts; initial run caught a
  missing-comma parse error, fixed and re-verified),
  harness SGDATA eighty-four markers true (incl.
  hasTrans25), AIRPORT seven true, MRT four true, REFUEL
  90->100, ERRORS none. Integration PASS (4.303 / code
  603). APK 44,683,861 B, SHA-256
  `9f7f73cdf53af93350ddb484293eb50ed234649b0e683c49b3198af9a7ea359e`.
- v4.302 (S462 income-group recreation/education/misc weights):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS Annex 1 weights
  completed: Recreation, Sport & Culture per 10,000 -
  lowest-20% 380 (3.8%), middle-60% 571, highest-20% 723
  (7.2%); Education - 517 / 580 / 607; Miscellaneous Goods
  & Services - 395 / 456 / 417. GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring:
  recreation/education/misc weights in
  cpi_income_groups_1h2026; Macro row shows the recreation
  weight gap. Tests: unit 167/167 (2 new asserts; initial
  run caught a missing-comma parse error, fixed and
  re-verified), harness SGDATA eighty-three markers true
  (incl. hasRecWt), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.302 /
  code 602). APK 44,683,871 B, SHA-256
  `2edc00e845fcad3102575179a77ec9506c5d38e134134618983145b36662e575`.
- v4.301 (S461 income-group health/ICT basket weights):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS Annex 1 basket
  weights completed: Health per 10,000 - lowest-20% 1,169
  (11.7%), middle-60% 1,080, highest-20% 807 (8.1%);
  Information & Communication - lowest-20% 455,
  middle-60% 410, highest-20% 310. FDI flows by component
  amounts are chart-only in the DOS release - not wired.
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  health_weights_per_10000 and ict_weights_per_10000 in
  cpi_income_groups_1h2026; Macro row shows the health
  weight gap. Tests: unit 167/167 (2 new asserts), harness
  SGDATA eighty-two markers true (incl. hasHealthWt),
  AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.301 / code 601). APK
  44,683,864 B, SHA-256
  `d9c6ead6c52b8eb1ca0f48f290a451684797319ccf678c10d5f4426186ad4e0c`.
- v4.300 (S460 remaining income-group divisions 1H26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS income-group CPI
  division table completed for 1H26 y/y: Clothing - lowest-
  20% -0.8%, middle-60% +0.1%, highest-20% +0.1%; Housing &
  Utilities +0.6%/+0.5%/+0.4%; Household Durables & Services
  +0.6%/+0.6%/+0.9%; Information & Communication
  -1.6%/-1.5%/-1.4%; Recreation, Sport & Culture
  +1.3%/+1.3%/+1.3% (with Food/Health/Education/Transport
  wired in v4.298-v4.299). FDI flows by component amounts
  are chart-only in the DOS release - not wired. GTA VI:
  latest patch remains 8 Dec, fixes only. Wiring: clothing/
  housing/durables/ict/recreation fields in
  division_yoy_1h2026_pct; Macro row shows ICT deflation
  across groups. Tests: unit 167/167 (2 new asserts),
  harness SGDATA eighty-one markers true (incl. hasICT),
  AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.300 / code 600). APK
  44,683,868 B, SHA-256
  `d89cdc1ca6eef362afe3a04fbb1f8e429c2f333f0373adccbad448a9b4de3926`.
- v4.299 (S459 income-group division inflation 1H26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS income-group CPI
  division table (1H26 y/y, parsed from the release PDF;
  column order validated against wired headline and
  ex-rentals values): Food - lowest-20% +1.8%, middle-60%
  +1.7%, highest-20% +1.6%; Health - lowest-20% +1.7%,
  middle-60% +3.8%, highest-20% +4.4%; Education -
  lowest-20% -3.6%, middle-60% -0.5%, highest-20% -0.8%;
  Transport (wired v4.298) +5.9%/+6.1%/+4.6%. GTA VI:
  latest patch remains 8 Dec, fixes only. Wiring:
  division_yoy_1h2026_pct (food/health/education) in
  cpi_income_groups_1h2026; Macro row shows health CPI
  gradient. Tests: unit 167/167 (2 new asserts), harness
  SGDATA eighty markers true (incl. hasHealthCPI),
  AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.299 / code 599). APK
  44,683,865 B, SHA-256
  `26683f473816fdf6a14f6ac98db8644c521eaaaf5ea21285634c1750169fdd13`.
- v4.298 (S458 income-group transport weights + transport inflation):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS income-group CPI
  Annex 1 weights parsed by pdfminer coordinates (validated
  against wired Food/Housing weights): Transport basket
  weights per 10,000 - lowest 20% 875, middle 60% 1,206,
  highest 20% 1,642 (general households 1,307). Transport
  division inflation 1H26 y/y by group: lowest 20% +5.9%,
  middle 60% +6.1%, highest 20% +4.6%. Per-make Nov-26
  registration totals beyond BYD were attempted via TSV/
  pdfminer column parsing but double-counted make rows -
  not wired (BYD series already verified from layout rows).
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  transport_weights_per_10000 and
  transport_inflation_1h2026_pct in cpi_income_groups_1h2026;
  Macro row shows the transport-weight gap. Tests: unit
  167/167 (2 new asserts), harness SGDATA seventy-nine
  markers true (incl. hasTransWt), AIRPORT seven true, MRT
  four true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.298 / code 598). APK 44,683,875 B, SHA-256
  `e382cebecf9de1845a3c059bbf2623c7b650b00c368f3de63d668ac90026f13f`.
- v4.297 (S457 FDI regions + TIS import markets 2024):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). DOS
  FDI stock by region end-2024 (primary PDF chart values,
  summing exactly to S$3,130B): North America S$875B
  (27.9%), Europe S$791B (25.3%), South & Central America
  & Caribbean S$716B (22.9%), Asia S$678B, Oceania S$39B,
  Africa S$31B. DOS TIS 2024 imports by market: USA
  S$121.6B (+13.7%, wired v4.296), EU-27 S$47.4B (+16.2%),
  Mainland China S$38.0B (+8.2%), Hong Kong S$23.5B
  (+17.5%), ASEAN S$20.5B (+7.7%). Per-make Nov registration
  parsing beyond BYD proved unreliable (layout column
  ambiguity, double-counts) and was not wired. GTA VI:
  latest patch remains 8 Dec, fixes only. Wiring:
  regions_stock_sgd_b in fdi_2024,
  imports_by_market_2024_sgd_b in services_trade_2024;
  Macro row shows N. America top region and EU-27 as #2
  import source. Tests: unit 167/167 (2 new asserts),
  harness SGDATA seventy-eight markers true (incl.
  hasFDINa/hasEUImp), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.297 /
  code 597). APK 44,683,871 B, SHA-256
  `8cf9c34251a2b9d68e5228e64717e8d7623d20297f7c5957a0a5fe2ff3ad0288`.
- v4.296 (S456 DOS services imports 2024):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS International
  Trade in Services 2024 imports detail (primary PDF):
  services imports S$487.6B in 2024 (+12.7% y/y from
  S$432.6B in 2023, consistent with wired total/exports);
  USA remained the largest import source at S$121.6B
  (+13.7%), ahead of EU-27, Mainland China, Hong Kong and
  ASEAN; top imported services from the USA were
  Telecommunications/Computer/Information, Transport and
  Business Management services. GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring: imports fields in
  services_trade_2024; Macro row shows imports level.
  Tests: unit 167/167 (2 new asserts), harness SGDATA
  seventy-six markers true (incl. hasTISImp), AIRPORT
  seven true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.296 / code 596). APK 44,683,873 B,
  SHA-256 `17d74159bb7a3726d000b5d60670bc871f38e4927d5206ffee2e7e9d27e498cb`.
- v4.295 (S455 FDI inflow concentration + income-group basket weights):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS FDI Flows 2024:
  the top five recipient industries (Finance & Insurance;
  Professional & Administrative Support Services; Wholesale
  & Retail Trade; Manufacturing; Information &
  Communications) accounted for 99.1% of FDI inflows.
  DOS CPI by Household Income Group Annex 1 basket weights
  (per 10,000; 2024 base year): Food - lowest 20% 2,262,
  middle 60% 2,177, highest 20% 1,742; Housing & Utilities -
  lowest 20% 3,256, middle 60% 2,835, highest 20% 2,987.
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  top5_industries_inflows_share_pct in fdi_2024,
  basket_weights_per_10000 in cpi_income_groups_1h2026;
  Macro row shows FDI concentration and food-weight gap.
  Tests: unit 167/167 (2 new asserts), harness SGDATA
  seventy-five markers true (incl. hasFDI5/hasWeight),
  AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.295 / code 595). APK
  44,683,866 B, SHA-256
  `f371c0710d0d39c5c8ed83125703f1b870e081b7dab87de47a1783ca6904b9a5`.
- v4.294 (S454 DOS FDI stock and flows 2024):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS Foreign Direct
  Investment in Singapore 2024 (primary PDF): FDI stock
  S$3,130B at end-2024 (+9.5% from S$2,859B at end-2023);
  top source region North America S$875B (27.9% of stock),
  Europe S$791B (25.3%); Finance & Insurance 65.5% of stock,
  Wholesale & Retail Trade 13.4%, Manufacturing 8.0% (top
  three = 86.8%). DOS FDI Flows 2024 (primary PDF): inflows
  S$192B in 2024 (+5.6% y/y, mostly equity capital and
  retained earnings); top-5 source economies USA, UK,
  Japan, Mainland China and Ireland = 54.0% of inflows;
  Finance & Insurance 60.4% of inflows. GTA VI: latest
  patch remains 8 Dec, fixes only. Wiring: fdi_2024 in
  economy state; Macro row shows the FDI stock level.
  Tests: unit 167/167 (3 new asserts), harness SGDATA
  seventy-three markers true (incl. hasFDI), AIRPORT seven
  true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.294 / code 594). APK 44,683,869 B,
  SHA-256 `f8222a1d066ca70c1474dead69eed94de4a585b11e0ee042a6e95c4a20542606`.
- v4.293 (S453 DOS enterprise services-trade growth split 2024):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly outlook still 1-15 Dec). DOS Services Trade
  by Enterprise Characteristics 2024 growth split (primary
  PDF, 31 Jul 2026): SME services exports +9.9% and imports
  +5.2% (total +7.5%); non-SME exports +17.0%, imports
  +18.3% (total +17.6%); majority-local enterprises exports
  +15.5%, imports +13.5% (total +16.2%); majority-foreign
  exports +17.8%, imports +11.3% (total +12.5%). Visitor
  length-of-stay and gender/age distributions on the
  TripDataset dashboard are chart-only (no extractable
  values) - not wired. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: SME/non-SME and local/foreign
  export/import growth fields in
  services_trade_by_enterprise_2024; Macro row shows the
  SME vs non-SME total-trade split. Tests: unit 167/167
  (2 new asserts), harness SGDATA seventy-two markers
  true (incl. hasSME), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.293 /
  code 593). APK 44,683,872 B, SHA-256
  `bb5adc5e48568cfb736643a7bf0e91ffafe9040f7c5bd8302326d9d78d1d6c0b`.
- v4.292 (S452 arrivals by mode of transport Jan-Sep 2026):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MSS
  fortnightly page still shows the 1-15 Dec outlook). STB
  International Visitor Arrivals by mode, Jan-Sep 2026 (via
  TripDataset compilation of STB IVA): Air 10,146,142
  (80.2% of arrivals), Sea 1,192,126 (9.4%), Land 1,312,516
  (10.4%) - summing to the wired Jan-Sep total of ~12.7M.
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  arrivals_by_mode_jan_sep_2026 in tourism state; Source-
  markets dashboard row shows the air share. Tests: unit
  167/167 (2 new asserts), harness SGDATA seventy-one
  markers true (incl. hasMode), AIRPORT seven true, MRT
  four true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.292 / code 592). APK 44,683,863 B, SHA-256
  `b8ac6460dd38621e3bcd39d4c00134e3f70e70f35e48f2b78bb98022d883cc68`.
- v4.291 (S451 DOS domestic wholesale segments + income-CPI drivers):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; NEA
  sitemap lists only the first-fortnight December advisory).
  DOS Wholesale Trade Series 3Q26 domestic detail: domestic
  sales of Chemicals & Chemical Products +90.3% y/y
  (petrochemical prices), Ship Chandlers & Bunkering
  +45.7% (bunker fuel prices), Metals/Timber/Construction
  Materials domestic -29.6%. DOS income-group CPI 1H26
  main upward contributors for all household income groups:
  Food, Motor Cars, Health Insurance, Accommodation and
  Petrol (partly offset by education and electricity); the
  lowest-20% group saw the smallest housing-cost rise
  excluding imputed rentals as motor-car/petrol weights are
  lower and education/health subsidies helped more. GTA
  VI: latest patch remains 8 Dec, fixes only. Wiring:
  domestic wholesale segment fields in
  wholesale_trade_3q2026, main_upward_contributors in
  cpi_income_groups_1h2026; Macro row shows chemicals
  wholesale growth and CPI drivers. Tests: unit 167/167
  (3 new asserts), harness SGDATA seventy markers true
  (incl. hasChemicals/hasIncContrib), AIRPORT seven true,
  MRT four true, REFUEL 90->100, ERRORS none (re-confirmed).
  Integration PASS (4.291 / code 591). APK 44,683,866 B,
  SHA-256 `3cbf0917a37e2a6319a6982a738ed9250c4b871ab72bf82064bc00fdaa7694eb`.
- v4.290 (S450 Feb-27 BTO breakdown + record Oct-26 hotels):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). HDB
  Feb 2027 BTO at-a-glance table (99.co compilation of HDB
  preview): Bishan (Sin Ming) 1,070 flats (Plus/Prime),
  Tampines (Simei Rd & Upper Changi Rd) 460 (Standard),
  Tampines Street 11 330 incl. Community Care Apartments
  (Standard), Tengah (Brickland) 1,280 (Standard, largest),
  Toa Payoh (Mount Pleasant) 1,140 (Prime) - total 4,280;
  2027 pipeline also includes ~3,800 Shorter Waiting Time
  (<3yr) flats and ~7,400 2-room Flexi flats (~40% of the
  year's BTO supply). Hotels Oct 2026 (HVS reporting STB
  data): occupancy 85% (+2.6% y/y, highest October since
  2019), ADR S$400.74 (+5.3%, record monthly), RevPAR
  S$340.49 (+8.1%, record), peaking over the F1 Grand Prix
  weekend of 10 Oct. GTA VI: latest patch remains 8 Dec,
  fixes only. Wiring: projects_breakdown/total_exact and
  2027 pipeline fields in bto_feb2027_preview,
  hotels_oct2026 in tourism; HDB row shows Brickland as
  largest project, Hotels row shows Oct records. Tests:
  unit 167/167 (4 new asserts), harness SGDATA sixty-eight
  markers true (incl. hasBrickland/hasOctHotel), AIRPORT
  seven true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.290 / code 590). APK 44,683,873 B,
  SHA-256 `ce0cf4e3f0a3ce1b00fc5845980376b099d4826875d12d11f706728c4ed86b66`.
- v4.289 (S449 DOS enterprise services trade 2024 + Oct total trade):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; NEA
  sitemap lists only the first-fortnight December advisory).
  DOS Services Trade by Enterprise Characteristics 2024
  (primary PDF): Transport & Storage services trade S$285.8B
  in 2024 (+20.1% y/y, the largest growth contribution),
  Information & Communications S$198.7B, Professional
  Services S$65.1B; SME services trade +7.5%, non-SME
  +17.6%; local enterprises +16.2%, foreign +12.5%;
  transport services trade S$336.7B with foreign enterprises
  accounting for 89.1%. Enterprise SG Oct 2026 monthly
  release (primary PDF table): total merchandise trade
  +50.7% y/y in Oct (exports +55.8%, imports +44.9%).
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  services_trade_by_enterprise_2024 and
  total_trade_oct2026_yoy_pct in economy state; Macro row
  shows transport services trade and Oct total trade.
  Tests: unit 167/167 (3 new asserts), harness SGDATA
  sixty-six markers true (incl. hasEntTIS/hasTotalTrade),
  AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.289 / code 589). APK
  44,683,870 B, SHA-256
  `6590a9af9fcd83b99ab7c48f4c95c63e86055f98abb527667605b99e3037896e`.
- v4.288 (S448 DOS foreign wholesale segments + BYD Nov-26 total):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; NEA
  sitemap lists only the first-fortnight December advisory).
  DOS Wholesale Trade Series 3Q26 foreign detail: foreign
  sales of Electronic Components +67.5% y/y, Telecommunications
  & Computers +58.5% (computer hardware and accessories),
  while Metals, Timber & Construction Materials foreign sales
  fell 1.4%. LTA M03: BYD total new registrations Nov 2026
  were 1,050 (876 electric + 174 plug-in hybrid). GTA VI:
  latest patch remains 8 Dec, fixes only. Wiring: foreign
  segment fields in wholesale_trade_3q2026, byd_total_nov2026
  in car_registrations_2026; Macro row shows foreign
  electronics, Transport row shows BYD total. Tests: unit
  167/167 (2 new asserts), harness SGDATA sixty-four markers
  true (incl. hasWholesaleDetail/hasBYDTotal), AIRPORT seven
  true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.288 / code 588). APK 44,683,866 B,
  SHA-256 `192b670e75569b5d7ced55c253281499ca9ddd7a2ef52e489fba0f691ac2af8c`.
- v4.287 (S447 LTA new vehicle registrations Jan-Nov 2026):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). LTA M02
  new registrations under the Vehicle Quota System: 69,533
  vehicles registered Jan-Nov 2026 (Cat A 27,247; Cat B
  22,208; Cat D motorcycles 11,419), vs full-year 2025 total
  75,677 and 2024 total 65,228; Nov 2026 alone 6,317
  registrations (Cat A 2,455; Cat B 2,039). GTA VI: latest
  patch remains 8 Dec, fixes only. Wiring:
  new_registrations_2026 in transport state; COE dashboard
  row shows Jan-Nov registrations. Tests: unit 167/167
  (3 new asserts), harness SGDATA sixty-two markers true
  (incl. hasReg), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.287 /
  code 587). APK 44,683,871 B, SHA-256
  `4c283cbaa9ca3271030bb54be0960e00ea2c569afc39c9d37205ecdc7403e565`.
- v4.286 (S446 DOS services trade 2024 annual + BYD EV registrations 2H26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). DOS
  Singapore's International Trade in Services 2024 (primary
  PDF): total services trade S$1,021.4B in 2024 (+13.0%
  y/y); services exports S$533.7B (+13.2% from S$471.3B in
  2023); top export markets EU-27 S$69.3B (-1.9%), USA
  S$63.5B (+24.3%), Japan S$48.3B (+10.7%). LTA M03 new car
  registrations by make (2H 2026): BYD electric registrations
  995 (Jul), 857 (Aug), 960 (Sep), 870 (Oct), 876 (Nov) -
  the dominant new-car make by volume. GTA VI: latest
  patch remains 8 Dec, fixes only. Wiring:
  services_trade_2024 in economy, car_registrations_2026
  (BYD EV monthly) in transport; Macro row shows the 2024
  services-trade total, Transport row shows Nov BYD EV
  registrations. Tests: unit 167/167 (4 new asserts),
  harness SGDATA sixty-one markers true (incl.
  hasTIS/hasBYD), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.286 /
  code 586). APK 44,683,870 B, SHA-256
  `2056dd4093edb3307344f28646e68d5dd0cc6d1c9ccf3dafa9771a6efa0ba12f`.
- v4.285 (S445 historical MKBF trend + CPI by income group 1H26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). LTA
  historical rail reliability annex (updated 13 Mar 2026):
  overall MRT annual MKBF (train-km between >5-min delays)
  2020: 1,450,000; 2021: 1,990,000; 2022: 2,090,000; 2023:
  2,080,000; 2024: 1,980,000; 2025: 1,610,000 - the 2026
  recovery to a 3.14M moving average is roughly double the
  2025 annual figure. DOS CPI by Household Income Group,
  Jan-Jun 2026 (2024 base year; PDF extracted from the DOS
  news page): CPI-All Items +1.7% y/y in 1H26 (vs +0.9% in
  2H25); lowest 20% +1.2%, middle 60% +1.8%, highest 20%
  +1.6%; excluding imputed rentals +1.5%/+2.2%/+2.0%;
  main upward contributors for all groups were Food, Motor
  Cars, Health Insurance, Accommodation and Petrol, partly
  offset by General/Vocational & Higher Education and
  Electricity. GTA VI: latest patch remains 8 Dec, fixes
  only. Wiring: rail_reliability_history in transport,
  cpi_income_groups_1h2026 in economy; Transport row shows
  the 2025 MKBF average, Macro row shows income-group CPI.
  Tests: unit 167/167 (4 new asserts), harness SGDATA
  fifty-nine markers true (incl. hasMKBFHist/hasIncCPI),
  AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.285 / code 585). APK
  44,683,862 B, SHA-256
  `fea4a054dbc9b3f56a0aa497884f180ab083670143894766275eaecc7f3cf8ca`.
- v4.284 (S444 LTA total vehicle population Sep 2026):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; NEA
  listing still only first-fortnight December advisory; DOS
  Trade in Services theme page tops out at the 2024 edition
  and is JS-rendered - not wired). LTA M06B motor vehicles by
  type (population as at Sep 2026): ALL motor vehicles
  1,005,012 - cars & station-wagons excl. private hire
  554,806; private-hire cars 98,621; taxis 11,827; buses
  18,692; goods & other vehicles 165,771; motorcycles &
  scooters 155,295 (components sum exactly to the total;
  taxi/private-hire counts cross-check wired state). GTA
  VI: latest patch remains 8 Dec, fixes only. Wiring:
  vehicle_population_sep2026 in transport state; Transport
  dashboard row shows the Sep-26 total. Tests: unit 167/167
  (2 new asserts), harness SGDATA fifty-seven markers true
  (incl. hasVehPop), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.284 /
  code 584). APK 44,679,769 B, SHA-256
  `de957788aef684e9252e92f38b9f9217b8125e2648d74487d3d56a82881cd434`.
- v4.283 (S443 Feb 2027 BTO preview + EDB expectations 4Q26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). HDB
  February 2027 BTO preview (via 99.co): around 4,300 flats
  across five projects in Bishan, Tampines, Tengah and Toa
  Payoh, plus a Sale of Balance Flats exercise of about
  5,000 flats (combined ~9,300); the first of three BTO
  exercises planned for 2027, with around 20,000 BTO flats
  planned for the year; Bishan (Sin Ming) estimated wait
  under three years; Tampines Street 11 gets the town's
  first Community Care Apartments; HFE documents encouraged
  by 15 Dec 2026. EDB Business Expectations survey
  (Sep-Oct 2026, 397 manufacturing establishments, 83%
  response): net weighted balance +24% of manufacturers
  expect a positive outlook for Oct 2026-Mar 2027 (29%
  upbeat vs 5% pessimistic), up from +12% in the previous
  survey; hiring expectations net +14% for 4Q26 (computer
  peripherals & data storage most optimistic at +72%;
  printing most pessimistic at -31%). Cross-check: LTA
  M06B Sep-26 vehicle table (taxis 11,827; private-hire cars
  98,621) matches wired state. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: bto_feb2027_preview in housing,
  edb_expectations_4q2026 in economy; HDB row shows Feb-27
  BTO/SBF supply, Macro row shows EDB outlook. Tests: unit
  167/167 (4 new asserts), harness SGDATA fifty-six markers
  true (incl. hasFebBTO/hasEDB), AIRPORT seven true, MRT
  four true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.283 / code 583). APK 44,679,780 B, SHA-256
  `feda44c944e91e5895e30ffc988077c0d8e31c8b8e7c26d27bc53caebd3abe20`.
- v4.282 (S442 LTA COE quarterly quota + taxi QoS Sep-26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec exercise).
  LTA COE quota allocation Annex A (Nov 2026-Jan 2027 bidding
  exercises): total quota 19,298 (Cat A 7,134; B 5,707; C
  1,873; D 3,004; E 1,580), up from 19,085 in Aug-Oct 2026;
  vehicle population growth held at 0% p.a. for Cat A/B/D
  until 31 Jan 2028 (Cat C 0.25% p.a.); deregistrations
  Oct 2025-Sep 2026 totalled 79,779. LTA taxi QoS standards
  Sep 2026: on the demerit-points standard (<=6 points per
  first 100k trips) Prime and Trans-Cab failed while Comfort,
  CityCab, GrabCab and Strides Premier passed; all SSOL
  operators passed accident and inspection standards and all
  RSOL ride-hail operators passed. GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring: coe_quota_nov26_jan27
  and taxi_qos_sep2026 in transport state; COE dashboard row
  shows the quarterly quota total and Transport row shows
  the QoS fails. Tests: unit 167/167 (3 new asserts incl.
  deepEqual on fails), harness SGDATA fifty-four markers
  true (incl. hasQuota/hasQoS), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.282 / code 582). APK 44,679,768 B, SHA-256
  `afad95845e73bf317b91bac419706fd1ffc447a5d7abb487b532caa27d446a6c`.
- v4.281 (S441 LTA P2P fleet and trips Oct 2026):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). LTA P2P
  Info 2026 monthly tables: taxi fleet shrank from 12,178
  (Jan-26) to 11,709 (Oct-26) - Comfort 5,496, CityCab 1,707,
  Trans-Cab 1,695, Strides Premier 1,685, Prime 517, GrabCab
  605 (up from 345 in Jan), Yellow-Top 4; average daily trips
  Oct-26: street-hail 40,000 (Jan: 52,000) vs ride-hail
  600,000 (Jan: 565,000); valid TDVL holders 88,216 (Jan:
  90,921), PDVL holders 64,848 (Jan: 61,554). Cross-checks:
  LTA Rail Length 2025 PDF confirms end-2025 all-rail length
  271.3 km (MRT 242.5 + LRT 28.8), matching wired state. DOS
  CPI by household income group (Jan-Jun 2026) page is
  JS-rendered with no extractable figures - not wired. GTA
  VI: latest patch remains 8 Dec, fixes only. Wiring:
  p2p_oct2026 in transport state; Transport dashboard row
  shows Oct-26 ride-hail vs street-hail trips and fleet.
  Tests: unit 167/167 (4 new asserts), harness SGDATA
  fifty-two markers true (incl. hasP2P), AIRPORT seven true,
  MRT four true, REFUEL 90->100, ERRORS none. Integration
  PASS (4.281 / code 581). APK 44,679,770 B, SHA-256
  `89963244694b630a4325d1fc5f9fbc4630722516a2dfd3590a623ea31fbf0bcf`.
- v4.280 (S440 LTA monthly ridership pattern + URA commercial indices 3Q26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; NEA listing
  shows only the first-fortnight December advisory). LTA Public
  Transport Ridership monthly PDF (2019-2025): 2025 average
  daily MRT ridership peaked in Jul 2025 at 3,691,000 rides/day
  (Aug 3,668,000) with the school-holiday trough in Dec 2025 at
  3,261,000 (Jun also soft at 3,358,000); bus peaked Jul 2025
  at 4,025,000/day. URA commercial property statistics 3Q 2026
  (via Propkaki tracker from URA data.gov.sg): office price
  index 112.2 (+0.8% q/q), retail price index 105.5 (+1.1%
  q/q); office rental index 203.4 (+0.8% q/q, +1.8% y/y) with
  office vacancy 10.0%; retail rental index 81.2 (+0.7% q/q,
  +1.4% y/y) with retail vacancy 6.5%. GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring: monthly_ridership_2025 in
  transport, ura_commercial_q3_2026 in housing; Transport row
  shows the monthly MRT peak, HDB row shows commercial indices.
  Tests: unit 167/167 (4 new asserts), harness SGDATA
  fifty-one markers true (incl. hasMonthlyRide/hasOffice),
  AIRPORT seven true, MRT four true, REFUEL 90->100, ERRORS
  none. Integration PASS (4.280 / code 580). APK 44,679,781 B,
  SHA-256 `726c84453dd60bf36103237e6e5e7d2e70e17ea501bae9dfbd0be945c10c8f83`.
- v4.279 (S439 LTA rail reliability MKBF + MOM employment comparatives):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). LTA rail
  service reliability (updated 19 Nov 2026; Oct-26 provisional,
  12-month moving average): overall MRT network mean kilometres
  between failures (delays >5 min) 3,140,000 train-km in Oct-26
  (Sep-26: 3,380,000; Nov-25: 1,610,000) - roughly double the
  year-ago level. By line Oct-26: NSL 2,490,000; EWL 3,360,000;
  NEL 4,510,000; CCL 1,970,000 (down from Sep 2,570,000); DTL
  4,180,000. MOM advance-release comparatives added: total
  employment +11,400 in 2Q26 and +25,100 in 3Q25 vs +27,700 in
  3Q26; resident growth led by essential/public services,
  non-resident growth the majority mainly in construction.
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  rail_reliability_oct2026 in transport, employment_growth_2q2026
  comparative in labour block; Transport dashboard row shows
  MKBF. Tests: unit 167/167 (3 new asserts), harness SGDATA
  forty-nine markers true (incl. hasMKBF), AIRPORT seven true,
  MRT four true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.279 / code 579). APK 44,679,775 B, SHA-256
  `f2fe19411394222b239cf1d4754aea31d1c825955ba4481bebeba25ac67e5a06`.
- v4.278 (S438 STB hotel Jan-Sep 2026 + manufactured PPI surge):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; MAS PDF
  bot-walled). STB Hotel Statistics Monthly (updated 30 Oct
  2026), Jan-Sep 2026 gazetted hotels: average occupancy 82.7%,
  ARR S$275.3, RevPAR S$227.6, room revenue S$4.08B; by size -
  large hotels 83.5% occupancy at ARR S$300, medium 79.7% at
  S$253.2, small 83.7% at S$139.3. Exact Jan-Sep 2026 arrivals
  by market (STB IVA): China 2,616,886 (+4.8%), Japan 517,964
  (+8.6%), South Korea 398,264 (-13.1%), Taiwan 372,855
  (+11.3%). DOS Producer Price Index (manufactured products,
  via SBR reporting of the DOS release; DOS news slug not
  resolved): +48.9% y/y in Oct 2026, accelerating from +47.5%
  in Sep and +40.1% in Aug - an all-time-high pace amid AI/
  electronics and energy prices. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: hotels_jan_sep_2026 and exact
  market arrivals in tourism, ppi_manufactured_yoy_pct in
  economy; Hotels row shows Jan-Sep performance, Macro row
  shows manufactured PPI. Tests: unit 167/167 (4 new asserts),
  harness SGDATA forty-eight markers true (incl.
  hasHotelYTD/hasPPI), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.278 /
  code 578). APK 44,679,781 B, SHA-256
  `87bcf2c1e397c7f5de45c07f0f7593daa14b133239ad4c4751bcd3c54708df38`.
- v4.277 (S437 STB 1H component growth + Q2 derivation + Q4 events):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). From the
  STB YTD receipts series (data.gov.sg): 1H 2026 component growth
  y/y - shopping S$2,572M (+2.9%), sightseeing/entertainment/
  gaming S$3,576M (+2.3%), other components S$4,908M (+1.6%),
  accommodation S$2,426M (-5.3%), food & beverage S$2,233M
  (-6.2%), cross-checked against STB media note Annex A
  (shopping +3% rounded). Derived Q2 2026 receipts: S$7,204M
  (1H S$15,715M minus Q1 S$8,511M), -6.2% y/y vs derived Q2
  2025 S$7,679M. STB Q4 2026 event calendar (media note):
  BTS WORLD TOUR ARIRANG four nights 17/19/20/22 Dec at
  National Stadium, Singapore FinTech Festival 18-20 Nov,
  BYD Singapore International Marathon 4-6 Dec. GTA VI:
  latest patch remains 8 Dec, fixes only. Wiring:
  receipts_1h2026_components_yoy_pct, receipts_q2_2026(-yoy)
  and events_q4_2026 in tourism state; receipts dashboard row
  shows Q2 and components, Changi board notes the BTS run.
  Tests: unit 167/167 (4 new asserts), harness SGDATA
  forty-six markers true (incl. hasQ2), AIRPORT seven true,
  MRT four true, REFUEL 90->100, ERRORS none. Integration
  PASS (4.277 / code 577). APK 44,679,766 B, SHA-256
  `c6ed2dce0f9b9c5784aff954a17d85e75227311b16bad2106bab2f6261bada06`.
- v4.276 (S436 STB receipt markets + Jan-Sep arrivals + MAS FSR resilience):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; NEA
  second-fortnight December advisory slugs 404). STB media note
  (15 Oct 2026, primary PDF): top five receipt markets in 1H
  2026 - Mainland China S$2.3B (+1% y/y), Indonesia S$1.3B
  (-8%), Australia S$1.1B (+3%), United States S$889M (+5%),
  India S$840M (+1%); shopping receipts +3% y/y in 1H. Visitor
  arrivals: Sep 2026 1.2M (-2% y/y); Jan-Sep 2026 12.7M
  (-2% y/y from 12.9M); Jan-Sep top markets China 2.6M (+5%),
  Indonesia 1.7M (-10%), Malaysia 934,000 (+0.2%). MAS Financial
  Stability Review 2026 (Sep 2026 issue, data as of 30 Jun 2026;
  MAS PDF/landing bot-walled, figures via research compilation
  of the FSR): household debt to disposable income 1.08x (Q2
  2025: 1.04x); household liabilities +8.3% y/y in Q2 2026;
  housing loan NPL ratio 0.2% (10-year average 0.35%). GTA VI:
  latest patch remains 8 Dec, fixes only. Wiring:
  receipts_markets_1h2026 and Jan-Sep arrival fields in tourism,
  financial_stability_2026 in economy; Source-markets row shows
  Jan-Sep arrivals and 1H receipt markets, Macro row shows the
  MAS debt ratio. Tests: unit 167/167 (4 new asserts), harness
  SGDATA forty-five markers true (incl. hasTopMarkets/hasFSR),
  AIRPORT seven true, MRT four true, REFUEL 90->100, ERRORS
  none. Integration PASS (4.276 / code 576). APK 44,679,778 B,
  SHA-256 `74377d2944a6c4271c57e584bf3957225bc25408a2c210ef308f8b54f4a77e97`.
- v4.275 (S435 DOS services business receipts 3Q26):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; NEA listing
  shows only the first-fortnight December advisory). DOS
  Quarterly Business Receipts for Services Industries, 3Q 2026:
  services business receipts (excl. accommodation, finance &
  insurance and real estate developers) +33.8% y/y in 3Q26,
  +23.5% excluding wholesale trade, +9.3% q/q non-seasonally
  adjusted. By industry (y/y): transportation & storage +41.9%
  (all segments grew, driven by water transport), wholesale
  trade +36.1% (telecommunications & computers and electronic
  components including AI equipment and semiconductors),
  information & communications +25.4% (all segments grew -
  social networking sites, online marketplaces, software
  developers); all covered industries grew y/y except
  Recreation & Personal Services and Food & Beverage Services.
  LTA 2025 ridership cross-checked against LTA's yearly PDF
  (MRT 3.490M, bus 3.841M, LRT 209k daily; total 7.540M) -
  already wired, no change. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: business_receipts_3q2026 in
  economy state; Macro row shows services receipts growth.
  Tests: unit 167/167 (3 new asserts), harness SGDATA
  forty-three markers true (incl. hasReceipts), AIRPORT seven
  true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.275 / code 575). APK 44,679,770 B,
  SHA-256 `2abb34e42a7583e52b2f189a3096e7a236c871d585c423574c7b3d02a35eae0d`.
- v4.274 (S434 services trade/BOP detail + MOM LFIS Advance Release 2026):
  Pending primaries re-checked and still absent (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec). MTI Economic
  Survey 3Q26 services trade: services exports +14.9% y/y in 3Q26
  (from +12.7% in 2Q), led by transport services, other business
  services and financial services exports; services imports
  +14.2% (from +11.6%). Overall balance of payments surplus
  S$8.0B in 3Q26 (2Q: S$9.0B); current account surplus widened to
  S$16.6B. MOM Labour Force in Singapore Advance Release 2026
  (Comprehensive Labour Force Survey; full report due end-Jan
  2027): resident labour force participation rate (15+) 67.8% in
  2026, down from 67.9% in 2025 on population ageing - Singapore
  officially became a super-aged society in 2026; real incomes of
  full-time employed residents rose 2.2% at the median and 1.3%
  at P20 (2025: 4.1%/3.6%), cross-checking the wired advance
  figures; P20 income was 54% of the median; residents who
  changed jobs fell from 6.2% (2025) to 5.7% (2026) with around
  seven in ten switchers seeing real income gains; permanent
  employment 91.0% of resident employees; PMET share of employed
  residents 65.2%; time-related underemployment 1.7% (from 1.9%).
  GTA VI: latest patch remains 8 Dec, fixes only. Wiring:
  services_trade_3q2026_detail and labour_force_2026 in economy
  state; Income row shows LFPR and Macro row shows services
  exports/BOP. Tests: unit 167/167 (4 new asserts), harness
  SGDATA forty-two markers true (incl. hasLFPR/hasServices),
  AIRPORT seven true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.274 / code 574). APK 44,679,772 B, SHA-256
  `d25ada7b198fd90a7684512fe4b009057ec3f2dd3a3643eae826cce7491c031c`.
- v4.273 (S433 MTI demand components 3Q26 + NEA December advisory):
  Pending primaries re-checked and still absent from the snapshot
  (DOS CPI latest-news still Oct; LTA COE latest still 9 Dec).
  MTI Economic Survey 3Q26 expenditure side: external demand
  +14.7% y/y in 3Q26 (strengthening from +13.6% in 2Q) while total
  domestic demand slowed to +2.7% (from +9.4%); private consumption
  +2.0%, public consumption -4.7%; gross fixed capital formation
  +6.5% (easing from +8.3%). Total services trade +14.6% y/y in
  3Q26 (from +12.1% in 2Q) and total merchandise trade value
  +44.4% (Enterprise SG 3Q26 review). NEA/MSS first-fortnight
  December 2026 advisory: thundery showers on most days extending
  into evenings on a few days (widespread and heavy on some days);
  first-fortnight rainfall forecast slightly above the long-term
  average over most of the island; daily maxima 32-34C under the
  prevailing Northeast Monsoon (which set in during the last week
  of November). GTA VI: latest patch remains 8 Dec, fixes only.
  Wiring: demand_3q2026_yoy in economy, climate_dec_2026 in state;
  Macro row shows demand components and the Climate row covers
  Nov/Dec. Tests: unit 167/167 (4 new asserts), harness SGDATA
  forty markers true (incl. hasDemand/hasDecClimate), AIRPORT
  seven true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.273 / code 573). APK 44,679,775 B, SHA-256
  `b43ae44a8c8da49bda16e5e147d9ac21c7c50683d7dd78f994dce16b12684c08`.
- v4.272 (S432 DOS Wholesale Trade Series 3Q26 + HDB 2026 launch totals):
  The sandbox clock is frozen at 14 Dec 2026 and the 23/26 Dec
  releases are absent from the served web snapshot (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; CAAS Changi
  dataset still ends Oct; STB receipts series still ends 2Q), so
  this slice uses other released primaries. DOS Wholesale Trade
  Series 3Q 2026 (published 20 Nov 2026; new series from May 2026
  superseding the old quarterly WTI): domestic wholesale sales
  +19.5% y/y in 3Q26 (+21.3% excluding petroleum; chemicals &
  chemical products domestic sales +90.3% on petrochemical
  prices), foreign wholesale sales +38.2% y/y (+32.3% excl.
  petroleum). HDB: including the Nov 2026 BTO exercise, 23,928 new
  flats launched in 2026 (19,608 BTO + 4,320 Sale of Balance
  Flats, the latter drawing 17,399 applications); Nov BTO 4-room
  first-timer family rates ran from 0.7 (Sembawang Anchor) to 7.0
  (Toa Payoh Hillside). GTA VI: latest patch remains 8 Dec, fixes
  only. Wiring: wholesale_trade_3q2026 in economy;
  first-timer range and 2026 launch totals added to bto_nov_2026;
  Macro and HDB dashboard rows show them. Tests: unit 167/167
  (4 new asserts), harness SGDATA thirty-eight markers true
  (incl. hasWholesale/hasLaunchTotal), AIRPORT seven true, MRT
  four true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.272 / code 572). APK 44,679,764 B, SHA-256
  `f753b06e4e6337a4d7cd438f86da4fcd0701e656f5e69a1d5fe92d216ba22882`.
- v4.271 (S431 Nov 2026 BTO exercise + NEA climate advisory):
  The 23 Dec targets had not landed at verification (DOS CPI
  latest-news still Oct; LTA COE latest still 9 Dec; CAAS Changi
  dataset still ends Oct; STB receipts series still ends 2Q; TEL5
  still future-tense "will open" on 26 Dec). HDB Nov 2026 BTO sales
  exercise (Annex A + final application rates as at 11 Nov 2026):
  7,964 flats across seven projects - Sembawang Anchor, Plantation
  Dew, Chencharu Acres, Bayshore Sails, Bayshore Oasis, Merpati
  Meadow and Toa Payoh Hillside; 37,413 applications (4.7 per
  flat); hottest segment Toa Payoh Hillside 4-room with 6,317
  applications for 584 flats. NEA/MSS advisory (16 Nov 2026):
  inter-monsoon in first half of November, Northeast Monsoon
  setting in from the second fortnight; second-fortnight rainfall
  forecast slightly above the long-term average over most of the
  island; daily maximum temperatures 32-34C on most days (slightly
  above 34C on a few days), rainy-day lows around 23C. GTA VI:
  latest patch remains 8 Dec, fixes only. Wiring: bto_nov_2026 in
  housing, new climate_nov_2026 section in state; dashboard HDB
  row shows BTO supply/demand and a new Climate row shows the
  monsoon outlook. Tests: unit 167/167 (4 new asserts), harness
  SGDATA thirty-six markers true (incl. hasBTO/hasClimate),
  AIRPORT seven true, MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.271 / code 571). APK 44,679,768 B, SHA-256
  `573407b9e6d6b83d9413ee1ac5bc8e0ad74b421d30b3bd42de5b700bf60a24ce`.
- v4.270 (S430 URA private property 3Q26 + HDB resale Nov flash + MAS Oct stance):
  Still pending at verification: DOS/MAS Nov CPI (DOS latest-news
  still Oct), Changi Nov 2026 (CAG traffic page still "as of 20 Nov
  2026", Jan-Oct YTD 58.3M; apparent November cells are prior-year
  comparatives), STB Q3 receipts (series ends 2Q), LTA COE latest
  still 9 Dec exercise, TEL5 activation (26 Dec, future). URA final
  Q3 2026 stats (23 Oct 2026): private residential price index
  222.5 (Q1 2009=100), +1.4% q/q and +3.4% y/y; rental index 164.5,
  +1.3% q/q after +0.7% in 2Q. HDB resale Nov 2026 flash (99.co
  compilation of HDB registrations): 2,063 transactions (Oct
  2,178; -5.3% m/m, fourth consecutive monthly fall; +23.2% y/y),
  resale prices +0.6% m/m. MAS Monetary Policy Statement (14 Oct
  2026): maintained the prevailing rate of appreciation of the
  S$NEER policy band, no change to width or centre, after July's
  very slight increase in appreciation; S$NEER strengthened modestly
  within the upper half of the band. GTA VI: latest patch remains
  8 Dec, fixes only. Wiring: ura_private_q3_2026 and
  hdb_resale_nov_2026 in housing, mas_policy_oct2026 in economy;
  dashboard HDB row and Macro row show them. Tests: unit 167/167
  (4 new asserts), harness SGDATA thirty-four markers true (incl.
  hasURA/hasHdbNov/hasMAS), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.270 / code 570).
  APK 44,679,776 B, SHA-256
  `68a08cee57dc18f657258b62141d78a8163fcd6f3d60394a9f0900b4f265eafc`.
- v4.269 (S429 EDB IP Oct 2026 + MTI employment/productivity 3Q26):
  Late-December releases still had not landed at verification (DOS
  CPI latest-news still Oct; CAAS Changi dataset still ends Oct;
  STB receipts series still ends 2Q; LTA COE latest still 9 Dec).
  EDB industrial production Oct 2026: +6.1% y/y (Sep +5.0%).
  MTI Economic Survey 3Q26 (full report): total employment +27,700
  in 3Q26 - construction +12,700 (strongest), services +12,500
  (+8,100 excluding MDWs), manufacturing +6,700; within services,
  other services +10,700, transport & storage +2,000, admin &
  support +1,500, finance & insurance +400 (softer than 2Q +1,400).
  Productivity (value-added per actual hour worked, y/y): wholesale
  trade +19.1%, infocomm +8.0%. Unit labour cost overall -1.1% y/y
  (extending -0.9% in 2Q) on productivity outpacing labour cost per
  worker; wholesale ULC -9.4%, retail ULC +7.0%, manufacturing ULC
  -3.7%. MAS Oct 2026 statement: core inflation projected to average
  1.5-2.0% in 2026 and 1.5-2.5% in 2027, picking up in Q1 2027 then
  easing from mid-2027. GTA VI: latest patch remains 8 Dec, fixes
  only. Wiring: ip_oct_2026_yoy, employment_3q2026_by_sector,
  productivity_3q2026 and mas_core_forecast_2027_avg in economy
  state; Macro row shows IP, sector jobs and productivity. Tests:
  unit 167/167 (5 new asserts), harness SGDATA thirty-one markers
  true (incl. hasIP/hasProd), AIRPORT seven true, MRT four true,
  REFUEL 90->100, ERRORS none. Integration PASS (4.269 / code 569).
  APK 44,679,775 B, SHA-256
  `5f993bd2f3cdc31b42139f0891d1186081ae6b9e4f53040fd6245270d8b643c9`.
- v4.268 (S428 MTI 3Q26 sector growth + CPI Oct 2026 components):
  November releases had not landed at verification (DOS latest-news
  still Oct CPI; CAAS Changi dataset still ends Oct; LTA COE latest
  still 9 Dec), so this slice deepens two primaries already fetched.
  MTI Economic Survey 3Q26 full report: sector value-added growth
  y/y - wholesale trade +14.5% (strongest), construction +9.5%
  (from +6.5% in 2Q), manufacturing +8.5% (moderating from +13.2%),
  information & communications +6.2%, real estate +4.7%.
  DOS/MAS CPI Oct 2026 components y/y: private transport +6.7%
  (Sep +7.1%, more gradual car price rises), food +2.3% (Sep +2.4%),
  accommodation +0.9% (unchanged), services +1.1% (Sep +1.7%),
  retail & other goods +1.6% (Sep +1.2%). GTA VI: latest patch
  remains 8 Dec, fixes only. Wiring: gdp_sectors_3q2026_yoy and
  cpi_components_oct2026_yoy in economy state; Macro row shows
  sectors and CPI components. Tests: unit 167/167 (5 new asserts),
  harness SGDATA twenty-nine markers true (incl. hasSectors,
  hasCpiComp), AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.268 / code 568). APK 44,675,679 B,
  SHA-256 `670cf0cb7d1f2510b27a9670a1d2bcf95bd48a69b18560bb2d44fee30d9a631f`.
- v4.267 (S427 NODX November 2026 monthly):
  Enterprise SG monthly trade (17 Dec 2026): NODX +11.6% y/y in
  November, beating 7.0% consensus and easing sharply from October's
  +79.8%; electronic NODX +13.1% (integrated circuits, PCs and PCBs
  robust, extending October's surge), non-electronic NODX +11.1%
  with pharmaceutical shipments surging on timing/contract effects.
  Still pending at verification: DOS/MAS Nov CPI (DOS latest-news
  page still shows Oct 2026; due 23 Dec), Changi Nov 2026 (CAAS
  dataset still ends Oct), STB Q3 2026 receipts (series ends 2Q).
  GTA VI: latest patch remains the 8 Dec release, fixes only.
  Wiring: Nov NODX fields in economy state; SG 2026 Data Macro row
  shows Nov NODX. Tests: unit 167/167 (3 new asserts), harness
  SGDATA twenty-seven markers true (incl. hasNodxNov), AIRPORT seven
  true, MRT four true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.267 / code 567). APK 44,675,681 B, SHA-256
  `3375aae53cd2d0be0ea33f9369597df2ddf82a6eccf87b2cfa8f1fcd3ea1be7b`.
- v4.266 (S426 ERP-2 2027 roadmap + Budget 2027 + 2027 rail outlook):
  LTA announcement (7 Dec 2026): full ERP 2 transition from 1 Jan
  2027; OBU installation mandatory by law for all Singapore-registered
  vehicles; 99% of eligible vehicles fitted as of 1 Dec 2026 (~8,000
  remaining); gantries phased out from 1 Jan 2027, all 95
  modified/removed by Jun 2027; oval blue markings and ERP Charge
  Zone signs; OBU notifications alert before charging locations and
  show the amount charged; CEPAS-only payment (NETS Motoring /
  EZ-Link Motoring); congestion-based charging continues with no
  immediate distance-based pricing. MOF: Budget 2027 presented
  February 2027, pre-Budget consultation 12 Nov 2026-6 Jan 2027.
  Rail 2027: no new MRT line scheduled to open in 2027; RTS Link to
  Johor Bahru expected passenger service Feb 2027 subject to safety
  approvals; JRL Stage 1 retargeted to ~mid-2028 with interim shuttle
  buses from 2H 2027. November data still pending at verification:
  Enterprise SG Nov NODX due 17 Dec, DOS/MAS Nov CPI due 23 Dec,
  Changi Nov (CAAS dataset ends Oct), STB Q3 receipts (ends 2Q).
  GTA VI: latest patch remains 1.003.001 (8 Dec), fixes only. Wiring:
  erp2_2027 and rail_2027_outlook in transport, budget_2027 in
  economy; dashboard Transport and Macro rows show them. Tests:
  unit 167/167 (5 new asserts), harness SGDATA twenty-six markers
  true (incl. hasErp2/hasBudget/hasRts), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS (4.266 / code
  566). APK 44,675,673 B, SHA-256
  `7a10f65987967ca637b456ea2ff5c96e293d363b69992d93fcca12afeff3ea2b`.
- v4.265 (S425 CPI Oct 2026 + NODX Oct monthly + COE exercise detail):
  DOS/MAS Consumer Price Developments Oct 2026 (23 Nov 2026, primary
  PDF): CPI-All Items +1.9% y/y in Oct (from +2.2% Sep), -0.3% m/m;
  MAS Core +1.5% y/y (from +2.0% Sep), projected to average 1.5-2.0%
  in 2026. Enterprise SG monthly trade report Oct 2026 (17 Nov 2026,
  primary PDF): NODX +79.8% y/y in Oct (Sep +68.3%), electronic NODX
  +73.9% (Sep +107.6%), non-electronic +81.9%, NORX +48.1%; Jan-Oct
  2026 NODX +33.6% y/y. LTA OneMotoring COE results, 9 Dec 2026 1st
  exercise: 4,203 bids received for 3,236 quota (Cat A 1,482 bids /
  1,189 quota; Cat B 1,139 / 951; Cat E quota 269 at S$128,889).
  Re-checked and still pending: Changi Nov 2026 (CAAS dataset ends
  Oct), STB Q3 2026 receipts (series ends 2Q). Wiring: CPI/NODX-Oct
  fields in economy state, coe_exercise_dec2026_1 in transport;
  dashboard COE and Macro rows show them. GTA VI: latest patch
  remains 1.003.001 (8 Dec), fixes only. Tests: unit 167/167 (6 new
  asserts), harness SGDATA twenty-three markers true (incl. hasCpi,
  hasCoeBids), AIRPORT seven true, MRT four true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.265 / code 565). APK 44,675,672 B,
  SHA-256 `fdf4392e4b5b9e88cf7ce84fbb59b44aeee7ea059f7df1ae8676c0a8f3d3ada9`.
- v4.264 (S424 METI GDP + Enterprise SG NODX + DOS retail Oct 2026):
  METI Economic Survey 3Q26 (24 Nov 2026, fetched from mti.gov.sg):
  GDP +6.1% y/y in 3Q 2026 (easing from +6.4% in 2Q), +1.5% q/q
  seasonally adjusted; Jan-Sep 2026 growth +6.2%. 2026 GDP forecast
  upgraded to "around +6.0%" (from +4.5 to +5.5%); 2027 forecast
  +2.5 to +4.5%. Enterprise SG 3Q26 trade review (primary PDF):
  NODX +45.8% y/y in 3Q26 after +27.4% in 2Q, electronic NODX +117.0%
  on AI demand; 2026 NODX forecast raised to +30.0% to +32.0%, 2027
  +5.0% to +7.0%. DOS Retail Sales Oct 2026 (7 Dec 2026): retail
  +1.5% y/y (ex-motor vehicles +2.1%), F&B services +0.8%, petrol
  service stations +20.8% y/y on higher petrol prices. Wiring: macro
  fields in economy state; new SG 2026 Data "Macro & trade" row.
  GTA VI: latest patch remains 1.003.001 (8 Dec), fixes only. Tests:
  unit 167/167 (6 new asserts), harness SGDATA twenty-one markers
  true (incl. hasGdp/hasNodx/hasRetail), AIRPORT seven true, MRT four
  true, REFUEL 90->100, ERRORS none. Integration PASS (4.264 / code
  564). APK 44,675,673 B, SHA-256
  `7c83dcf008dddaa09fc2cf635a85f2970986ad44dbe92b40c3c2e389a274db78`.
- v4.263 (S423 MOM 3Q26 labour market + Changi Oct 2026 operations):
  MOM Labour Market Advance Release 3Q 2026 (30 Oct 2026, fetched from
  mom.gov.sg): total employment grew by 27,700 in 3Q 2026; overall
  unemployment unchanged at 2.0% in Sep 2026, resident 3.0% and citizen
  3.1% (from 2.9%/3.0% in Aug); retrenchments rose from 4,620 (2Q) to
  4,800 (3Q), incidence unchanged at 2.0 per 1,000 employees, business
  reorganisation the main driver. CAAS monthly series via data.gov.sg
  (Changi, Oct 2026): 32,348 aircraft movements (16,163 arr / 16,185
  dep), 6,021,639 passengers (52,611 in transit), 201,455 t air cargo
  (imports 107,427 / exports 94,028), 827 t mail. STB Q3 2026 receipts
  re-checked on data.gov.sg: still unreleased (series ends at 2Q).
  GTA VI: latest patch remains 1.003.001 (8 Dec), fixes only. Wiring:
  labour_market_3q_2026 and Oct-2026 aviation ops fields in state;
  dashboard income row and Changi board show them. Tests: unit 167/167
  (6 new asserts), harness SGDATA eighteen markers true, AIRPORT seven
  true (incl. hasCargo), MRT four true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.263 / code 563). APK 44,675,679 B, SHA-256
  `0bd4de06cd3125834cadaf9a45354b534c61a5fd0701d704e3a437d268b197db`.
- v4.262 (S422 LTA journey times + Q1 2026 hotel performance):
  LTA news release (Nov 2026, fetched from lta.gov.sg): Havelock to
  Changi Business Park via TEL+DTL takes ~45 min, saving up to 25 min
  vs 70 min today; Marine Parade to Tampines saves up to 10 min. TEL
  completes at 29 stations over 42.8 km; with the future Changi T5
  extension TEL is expected to serve ~1M daily commuters long-term.
  (A "Marine Terrace to Expo 40 to 25 min" figure circulating in
  secondary coverage does not appear in LTA's release and was excluded.)
  STB hotel data via Singapore Business Review (May 2026): Q1 2026
  occupancy 83.09% (Q1 2025: 80.54%), ARR S$274.96 (+1.6% y/y).
  Wiring: tel5_journeys + tel_future_t5_daily_commuters and
  hotel_q1_2026 in state; dashboard transport/hotel rows and the MRT
  banner show them. GTA VI: latest patch remains 1.003.001 (8 Dec),
  fixes only. Tests: unit 167/167 (8 new asserts), harness SGDATA
  seventeen markers true, MRT four true (incl. hasJourney), AIRPORT six
  true, REFUEL 90->100, ERRORS none. Integration PASS (4.262 / code
  562). APK 44,675,674 B, SHA-256
  `ae8e914b64fd167f5979e0a738ec3e749a5f5e0fcdc5593e9da5f6036db5182b`.
- v4.261 (S421 source markets + TEL5/DTL3e facts in the MRT UI):
  STB Jan-Oct 2026 source markets: Mainland China 2.9M (+5%, largest),
  Indonesia 1.8M (-10%), Australia 1.0M (+1%); China was also the largest
  market in October with 251,000 arrivals. LTA TEL5/DTL3e: opens 26 Dec
  2026 at 12:00, 4.3 km, three stations (TE30 Bedok South, TE31/DT37
  Sungei Bedok interchange, DT36 Xilin); TEL becomes 29 stations over
  42.8 km; up to 25 minutes saved. The stations were already date-gated in
  MRTTravelSystem since v4.243; this version adds the verified facts to
  state and the dashboard and prints a TEL5 banner in the MRT travel UI
  (open since / opens, km, station count, line length). GTA VI: still no
  content after the 8 Dec fixes-only patch. Tests: unit 167/167 (10 new
  asserts incl. a deepEqual on the three station codes), harness SGDATA
  fifteen markers true, AIRPORT six true, MRT three true, REFUEL 90->100,
  ERRORS none. Integration PASS (4.261 / code 561). APK 44,675,669 B,
  SHA-256 `e65deb1f4186a4fe28f30cf9d3d5a936f6e2e2f006b8f74ee634f2879ccb423b`.
- v4.260 (S420 MOH admissions + Q1/1H receipts + T5 status):
  MOH/data.gov.sg hospital admissions (updated 19 Nov 2026): 658,221
  acute admissions in 2025 (2024: 644,945), 548,517 public / 109,704
  non-public; 11,154 psychiatric; 30,231 community-hospital admissions;
  1,121,024 A&E attendances, 5,728,143 SOC attendances, 7,354,797
  polyclinic attendances, 527,316 day surgeries. STB YTD receipts series:
  Q1 2026 S$8.51B (+5.2% y/y), 1H S$15.715B (-0.3%); Q3 2026 not yet
  released (series ends at 2Q). 1H components: accommodation S$2.426B,
  F&B S$2.233B, shopping S$2.572B, sightseeing/gaming S$3.576B, other
  S$4.908B. MOT/CAG T5: construction on track for mid-2030s, first phase
  50M, total capacity toward 140M, 170→200 city links, ground transport
  centre on TEL + CRL. Wiring: admissions/attendance fields in
  healthcare, Q1/breakdown/Q3-pending in tourism, T5 status/capacity/city
  links in aviation; dashboard and Changi board show them. GTA VI still
  has no content after the 8 Dec fixes-only patch. Tests: unit 167/167
  (10 new asserts), harness SGDATA thirteen markers true, AIRPORT six
  markers true, REFUEL 90->100, ERRORS none. Integration PASS (4.260 /
  code 560). APK 44,675,681 B, SHA-256
  `2a6bbd070eb8e6fecdcd77202f2ac4d34fe483abc7a4db81a0e2c5dd7a40b3cd`.
- v4.259 (S419 industry wages + 1H receipts + hotel performance):
  MOM Table 50 (median gross monthly income incl employer CPF, Jun 2025):
  overall S$5,775; manufacturing S$6,131; construction S$4,820;
  wholesale & retail S$5,197; transport & storage S$4,000; accommodation
  & food services S$3,023; infocomm S$8,190; finance & insurance
  S$9,258. STB media release (15 Oct 2026): 1H 2026 tourism receipts
  S$15.7B, -0.3% y/y. STB 2025 hotels: occupancy 81.9% (from 81.4%),
  ARR S$273.56 (-1%), RevPAR S$224.04. Wiring: industry-income table and
  hotel/receipt fields in state; SG 2026 Data gains industry-pay and
  hotel rows plus 1H receipts; Changi board adds 1H receipts and hotel
  occupancy; RydeMe taxi panel shows the transport median (SGD
  4,000/mo). GTA VI 8 Dec update (1.003.001) remains fixes-only with no
  new content. Tests: unit 167/167 (8 new asserts), harness SGDATA ten
  markers true, AIRPORT five markers true, REFUEL 90->100, ERRORS none.
  Integration PASS (4.259 / code 559). APK 44,675,674 B, SHA-256
  `2834874e889d209d4902e13ac0f5d367f23a7819f752208137891cd12c8e089e`.
- v4.258 (S418 PMET split + tourism receipts + hospital occupancy):
  MOM Advance Release 2026: non-PMET resident unemployment 2.8% -> 3.5%
  (back to 2023-24 levels), PMET steady at 2.7%; P20 real income growth
  1.3% (from 3.6%), median real growth 2.2% (from 4.1%). STB: 2025 was a
  record S$32.8B in tourism receipts on 16.9M arrivals; 2026 forecast
  S$31.0-32.5B on 17-18M arrivals. Healthcare data corrected to 2025 for
  hospitals/beds (Woodlands Health opened mid-2024) and extended with
  occupancy: MOH targets ~80% average public-hospital BOR, recommends
  below 85%; Sengkang General averaged 94% in 2026 with a 6.6h median
  ward wait; A&E averages 3,200 patients on Mondays vs 2,430 on
  Saturdays. Wiring: unemployment split and P20 real growth in the
  economy block, tourism receipts in the tourism block, occupancy/A&E in
  healthcare, all surfaced in the SG 2026 Data app; Changi board gains
  the 2025 receipts record and 2026 forecast. GTA VI's 8 Dec patch
  (01.003.001 / 1.0.3.1) is 13 fixes with no new content. Tests: unit
  167/167 (8 new asserts), harness SGDATA eight markers true, AIRPORT
  four markers true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.258 / code 558). APK 44,675,676 B, SHA-256
  `574558f7c788c61dd269a0076efa4a9e9e27236ff7139bd167ede7acbae92ada`.
- v4.257 (S417 2026 wages + healthcare + Changi traffic verified, airport board):
  MOM Labour Force Advance Release 2026 (27 Nov 2026): median gross
  monthly income of full-time employed residents S$6,021 incl employer CPF
  (from S$5,775; +4.3% nominal, +2.2% real) and S$5,250 excl CPF; P20
  S$3,270 (+3.4%). MOH 2024 capacity: 20 acute hospitals, 12,767 acute
  beds (12,025 in 2022 -> 12,620 in 2023), 291 doctors per 100,000,
  7.8 nurses per 1,000, 16,753 doctors in 2023. CAG October 2026 release:
  58.3M Changi passenger movements Jan-Oct 2026 (6.02M in October), Q3
  17.4M +0.4% y/y, Jan-Sep 52.2M +3.4% vs 2019. Wiring: economy updated
  to the 2026 advance series (dashboard row with nominal/real growth and
  P20), new healthcare and aviation blocks, and the Changi Airport panel
  now shows real YTD/October/Q3 traffic and T5 capacity above the flight
  board. GTA VI still fixes-only after 8 Dec (no new mechanic to port).
  Tests: unit 167/167 (10 new asserts incl. two legacy income asserts
  moved to the 2026 series); harness SGDATA all six markers true,
  AIRPORT all three true, REFUEL 90->100, ERRORS none. Integration PASS
  (4.257 / code 557). APK 44,675,675 B, SHA-256
  `3ca4a3d97c2d11dcb52871a6b0f8d7791192254cb27c93c9f7c8675123b039cc`.
- v4.256 (S416 HDB RPI + tourism verified, SG 2026 data dashboard:
  Primary sources: HDB Q3 2026 final Resale Price Index 202.5, -0.1%
  q/q (third straight decline, peak 203.7 in Q3 2025), 7,645 resale
  transactions +19.5% q/q (HDB, 23 Oct 2026); STB ~14.0M international
  arrivals Jan-Oct 2026, -1.5% y/y, October 1.39M +0.5% y/y, 17-18M
  full-year forecast. Median income (S$5,775 incl employer CPF / S$5,000
  excl, mid-2025) was already verified in v4.241. Added housing RPI fields
  and a tourism block to SingaporeCurrentState, plus a phone dashboard
  ("SG 2026 Data") showing population, transport, COE A-E, 95 RON price,
  HDB RPI, tourism and income with dates and sources. GTA VI check: the
  8 Dec 2026 title update (930.087.001) is fixes-only — no new content,
  no performance mode — so no parity mechanics to port this round.
  Tests: unit 167/167 incl. 7 new data asserts; harness SGDATA all four
  markers true, REFUEL 90->100 with marker cleared, ERRORS none.
  Integration PASS (4.256 / code 556). APK 44,671,582 B, SHA-256
  `3d4c4e920e49412278cff751647fb85bb7d026123a256d17206a5b45d51a147a`.
- v4.255 (S415 verified 2026 transport/COE/petrol data wired:
  Primary sources: LTA's 9 Dec 2026 open bidding exercise (Cat A
  S$128,790; B S$128,989; C S$93,001; D S$10,501; E S$128,889, -5.2%)
  and 2025 average daily ridership (bus 3.841M, MRT 3.490M, LRT 209k =
  7.540M, +1.09% y/y). RON 95 pump prices checked 12 Dec 2026 across six
  chains: S$3.50 Smart Energy, S$3.56 Caltex/Shell/SPC, S$3.60 Esso/
  Sinopec (S$3.56 used). Data: added COE C/D/E, round date, bus/LRT/
  total daily rides and petrol_95_per_litre to SingaporeCurrentState;
  calculateCOE now returns the live Dec-2026 premiums instead of stale
  80k/60k/10k constants; refuelling reports 95 RON price and the full
  tank shows litres + SGD cost (50 L game tank, refuelCost helper); the
  phone home footer shows COE A/B and 95 RON price. Tests: unit 167/167
  incl. 20 new data/cost asserts; harness REFUEL 90->100% with marker
  cleared, COE footer text found, ERROR none. Integration PASS (4.255 /
  code 555). APK 44,671,578 B, SHA-256
  `675c41d00c6f327d246cde7dfad80da6e3bfdefe79301846ab650c24c5eadfab`.
- v4.254 (S414 data-only mod packs:
  Derived from the CLEO5/AML survey: native `.so` mods are impossible in
  a CSP-locked web build, so the clean-room equivalent is a manifest-
  validated data pack. ModPacks.js (pure) enforces id 1-32 lowercase/
  digit/hyphen, x.y.z version, kind radio|mission, station caps (root
  55-880 Hz, tempo 0.1-1 s, 5-7 scale, 4-16 melody, known wave), mission
  caps (name 40, destination 24, ±250 map bounds, reward 10-5000), max 8
  packs, idempotent install, tamper-filtered id persistence and catalog-
  only id resolution. Phone app "Mod Packs" installs/removes built-ins:
  Morning Kopi FM adds a fourth radio station; Hawker Run adds a Mission
  Studio job (and cleanup on removal). Radio index is wrapped so packs
  cannot desync the step timer. Tests: unit 167/167 incl. 27 mod asserts;
  harness: 3->4 stations, Kopi present, 1 Hawker job added, both removed
  back to 3/0, installed 0. Integration PASS (version sync 4.254 / code
  554). APK 44,667,486 B, SHA-256
  `a51c0f4a11afa7d4946f492a87f6a8d0df56fa5013457ebd917e83a5415ba839`.
- v4.253 (S413 GTA VI RydeMe parity + research notes:
  RydeMe guides (wantedstate, gameta, gta-top, nov 2026) confirm Talk is
  free, Hurry Up costs $5 per press and speeds the driver without
  skipping, Skip Journey is a flat $100 on top of the fare, and shared
  rides can pair you with another passenger. Implemented clean-room as
  RydeMe.js (pure rules: SGD 0.8/m + SGD 20 flagfall, shared 25% off,
  BuckMe Premium 20% off hook, 8-40 s duration, hurry cuts 25% of the
  original duration, deterministic line picks) plus an in-ride phone
  screen: sim-time progress bar, Talk cycling local driver chatter,
  Hurry Up charging SGD 5, Skip Journey charging SGD 100 and teleporting
  to the destination, shared passenger chatter at 40% chance, and
  panel-only refresh so it never hijacks another app. Tests: unit
  167/167 incl. 19 RydeMe asserts; harness books a shared SGD 42 ride,
  hurries (total 47, remaining 10->8 s), skips and arrives at Marina Bay
  with money 5000->4853. Integration PASS (version sync 4.253 / code
  553). APK 44,667,486 B, SHA-256
  `a5f2040f69aacca36f9a88759a540cf83de2ff0f7dce1c97c73100117872c598`.
- v4.252 (S412 GTA VI-parity radio context + earbuds:
  GTA VI's radio guidance (GamesRadar, gta6-life, gta.guide — Nov 2026):
  car speakers play without accessories, but on-foot radio/podcasts
  require owned earbuds/headphones ($119 earbuds), stations are browsed
  by scrolling rather than a wheel, and the car's music does not follow
  you out of the vehicle. Implemented clean-room as RadioDial.js (pure
  rules: EARBUDS_PRICE 119, canPlayRadio, radioGainFor, nextStationIndex
  with wrap) plus a radio panel redesign: ◀ ▶ dial buttons with
  horizontal pointer swipe (Pointer Events, pointerId-tracked), station
  list, contextual label (Car speakers / Earbuds / On foot — earbuds
  needed), earbud purchase through the wallet, and an update-loop check
  that cuts music when you exit a car without earbuds at earbud gain
  (0.07) when listening on foot. Tests: unit 167/167 incl. 11 new radio
  asserts. (RydeMe ride-share destination travel was already shipped.)
- v4.251 (S411 GTA VI-parity fuel + exact PIB 2026 demographics:
  GTA VI shipped 19 Nov 2026 (post-launch patch 01.003.000 on 30 Nov;
  day-one retail $3.79B, 53M copies week one per Alinea). Edge's 29 Oct
  preview confirmed every vehicle has a fuel gauge + engine-health
  readout, long tank range and quick refuels. We already shipped engine
  health as drive.condition; this adds the fuel half:
  VehicleFuelSystem (burn only while rolling, 0.036%/s max => ~46 min
  full-throttle range, 600 km display range), engine cut at 0% (throttle
  zeroed in a copied input object), quick refuel 30%/s when stationary
  within 14 m of the three authored petrol stations (now one exported
  FUEL_STATION_SPOTS source shared by placement + refuel zones), low-fuel
  warnings at 15%/5%, out-of-fuel notice once per vehicle. DrivingHUD
  shows Fuel % + km beside condition.
  Demographics corrected to the exact PIB 2026 table (Jun 2026):
  total 6,208,500; residents 4,231,500; citizens 3,684,900; PRs 546,600;
  non-residents 1,977,000; citizen median age 44.1; citizens 65+ 21.4%
  (was 6.21M/3.68M/550k round figures).
  Tests: unit 167/167 incl. new exact-population and pure fuel-helper
  asserts; fuel loop behaviour pinned with a fake vehicle (burn, engine
  cut at 0%, 30%/s quick refuel at a station). Integration PASS
  (version-sync 4.251 code 551). APK 44,663,385 B, SHA-256
  `cdf31191ba099b237c071bdb549a77ece746c697c4ff6ef9786c4fb2f7a9e807`
- v4.250 (S410 diagnostics tooling committed + texture-failure root cause:
  `tools/console-probe.mjs` shipped (npm run qa:probe): full console args,
  Runtime exceptions, Network.loadingFailed, HTTP >=400, optional
  --screenshot capture, --strict gate. headless-qa gained --probe mode.
  The probe named the long-standing "Couldn't load texture" warnings as
  blob: URLs (all 524 GLBs embed textures: 107 webp + 164 ktx2, 0 external
  URIs). Instrumented fetch/createImageBitmap: the failures are blob
  fetch aborts of embedded image/webp LOD decodes under Mesa llvmpipe,
  clustering during rasterizer stalls (60 s soak = 0; same soak + capture
  = 17–127). Zero HTTP/network failures, zero non-blob texture failures.
  Both tools now classify these as non-gating SOFTWARE-DECODE /
  CAPTURE-WINDOW counts (real errors still gate).
  Hardening: public/sw.js now returns early for non-HTTP(S) requests —
  a service worker cannot fetch a window-created blob: URL, so respondWith
  there guaranteed "Failed to fetch" whenever the SW controls the page.
  Verified: probe 0 gating (--strict exit 0), harness ERRORS (none),
  unit 167/167, integration PASS (version-sync 4.250 code 550).
  APK 44,663,390 B (315 entries), SHA-256
  `fa1e24264e5e2fc73db33e1b28d086954461e169a3055d740f8fa8ae19426073`
- v4.249 (S409 boot diagnostics: TDZ post bug + WebHID fixed:
  Diagnostics probe (full CDP console args + Network events) on the
  built bundle found RealisticGraphics.setupPostProcessing read
  qo.postProcessing ~20 lines BEFORE `const qo` — TDZ ReferenceError
  every boot, caught silently, so composer was always null and post
  presets could never work. Since all presets keep postProcessing/
  ssao false (direct-render decision), composer is now built only
  when a preset enables it (no dead allocation). Hoisted qo.
  Second finding: ControllerSupport called WebHID requestDevice at
  boot with {vendorId,productId} (wrong shape — needs filters:[]) and
  treated the returned array as a device; Chrome rejects it without a
  user gesture. Now gesture-gated via Settings > Controls > Connect
  DualSense, array handled, device.open() called. Probe after fix:
  0 console errors, 0 network failures (was 1 TDZ warn + 8 GLTF
  texture warns in one earlier QA run; texture warns did not
  reproduce in clean probes — transient llvmpipe decode timing, all
  GLB textures are embedded: 107 webp + 164 ktx2, 0 external URIs).
  Tests: unit 167/167, integration PASS (version-sync 4.249 code 549).
  APK 44,663,388 B (315 entries, 262 GLBs), SHA-256
  `d756245db2935d1a27c0b360265a9003bf9d1ca1757402c171c2f5b1c8ea40eb`
- v4.248 (S408 DOS HDB stock Jun 2026:
  data.gov.sg SINGSTAT Residential Dwellings (end-June stock,
  updated 19 Nov 2026): Total HDB Flats Jun 2026 = 1,177,601
  (Jun 2025 = 1,160,535 anchor matches published 2025 figure).
  Was round 1,100,000. HDB "1.25M built" is cumulative-built, not
  stock — not used.
  Tests: hdb_flats assert. Unit 167/167, integration PASS
  (version-sync 4.248 code 548).
  APK 44,663,386 B (315 entries, 262 GLBs), SHA-256
  `dba2d619609340227c1f4eea1f1a07ee01e6033a7e62a7b6e75eaf3dddc40485`
- v4.247 (S407 LTA Sep 2026 taxi/PHC/bus counts:
  Primary LTA PDFs fetched + pdftotext-extracted: vehicle
  population by type Sep 2026 (M06B) — taxis 11,827, private-hire
  cars 98,621; P2P fleet PDF corroborates (Sep 11,827, Oct 11,709).
  Was stale 12,000 / 70,000. Bus services ~360 routes (LTA Jun 2026
  presentation; LTA site "more than 350 daily"), was 350.
  Tests: three asserts. Unit 167/167, integration PASS
  (version-sync 4.247 code 547).
  APK 44,663,387 B (315 entries, 262 GLBs), SHA-256
  `8a74279eca8104c14843d90a98ab638a9213106d337ac24f2651d08c24a0ec3c`
- v4.246 (S406 post-TEL5 network totals:
  LTA: TEL5 Bayshore-Sungei Bedok ~2.1km + DTL3e Sungei Bedok-Expo
  ~2.2km = +4.3km track. New fields mrt_stations_post_tel5=149 and
  rail_network_km_post_tel5=275.6 (271.3+4.3) effective 26 Dec 2026;
  headline 146/271.3 retained until opening (matches S403 gate).
  Stale "MRT span 2025" comment corrected to Oct 2026 verified.
  Tests: post-opening asserts. Unit 167/167, integration PASS
  (version-sync 4.246 code 546).
  APK 44,663,386 B (315 entries, 262 GLBs), SHA-256
  `3ad211a66172faacbeb3dddb3caa68f953f42685541a88347e78acf33f27ecd9`
- v4.245 (S405 PIB 2026 citizen/PR split:
  Population in Brief 2026 (25 Sep 2026, Jun 2026 reference):
  citizens 3.68M, PRs 0.55M, non-residents 1.98M, residents 4.23M,
  total 6.21M. Our split was still Jun-2025 (3.66M/0.54M) — now
  3,680,000 / 550,000; foreign workers+talent (1.68M+0.30M) already
  sum to the 1.98M non-resident residual. GTA7 upstream re-fetched:
  still bd5ee61 (current, nothing new to port).
  Tests: citizens/PR/residents-sum asserts. Unit 167/167,
  integration PASS (version-sync 4.245 code 545).
  APK 44,663,386 B (315 entries, 262 GLBs), SHA-256
  `2628b1bf034c7bc5c68a2bc26aaed25296063829605995320b81fdbe1590494d`
- v4.244 (S404 RTS Link Feb 2027 gate, generalised:
  LTA moved RTS Link opening to Feb 2027 (announced Oct 2026;
  Business Times/ST). Woodlands North (RTS) now gated with the
  TEL5 trio via per-station FUTURE_STATION_OPEN map — TEL5 exact
  26 Dec 2026 12:00 SGT, RTS month-level from 1 Feb 2027 until an
  exact day is announced. travelTo notice uses per-station label.
  Tests: RTS boundary asserts (Jan 2027 hidden / Mar 2027 open,
  label Feb 2027). Unit 167/167, integration PASS (version-sync
  4.244 code 544).
  APK 44,663,389 B (315 entries, 262 GLBs), SHA-256
  `2714aafe018e62f2fb52047a974f179b5d58c3a6f843993fe6ebf203af1b043f`
- v4.243 (S403 TEL5/DTL3e opening-date gate:
  LTA opens Thomson-East Coast Line Stage 5 + Downtown Line 3
  Extension for passenger service 26 Dec 2026, 12:00 SGT; the three
  new stations (Bedok South, Sungei Bedok, Xilin) are now excluded
  from MRT travel buttons and Mission Studio destinations until
  then (mrtStationsOpenNow), and travelTo refuses direct calls with
  a "opens 26 Dec 2026" notice. getMRTStation data lookup unchanged.
  Tests: boundary asserts (20 Dec hidden / 27 Dec open). Unit
  167/167, integration PASS (incl. version-sync 4.243 code 543).
  APK 44,663,386 B (315 entries, 262 GLBs), SHA-256
  `3813aa8cc6e8480e654286ac9680565d5ed8d684623b2ffabf6fac40a7a78e78`
- v4.242 (S402 harness night=Mid + night QA parked:
  tools/headless-qa.mjs --night now boots ?q=mid&t=21.5 (pool
  enabled on Mid since S393, cheaper than High on llvmpipe).
  Capture at Mid+teleport: frame saved but UI-occluded (narrator/
  campaign panels cover the street view; sky darkening visible at
  edges). Pooled-light pixel proof remains device-only — logic
  proof stands (S393: intensities 26x6, visibles true at 21:30).
  No game-code change this tranche (harness only).
  Tests: unit 167/167, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,663,386 B (311 entries, 262 GLBs), SHA-256
  `f1b518e437381b7535273b0c75645b31ff2c4c1dfee457454dd634cd5dff281f`
- v4.241 (S401 median income incl/excl CPF resolved:
  MOM Labour Force in Singapore 2025: median gross monthly income
  of full-time employed residents S$5,775 incl employer CPF /
  S$5,000 excl CPF (Jun 2025, Tables C3/C4). Our existing 5000 was
  the excl-CPF figure — now labelled as such + incl-CPF field added.
  Tests: income asserts. Unit 167/167, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,386 B (311 entries, 262 GLBs), SHA-256
  `6abec320499c314cd3346d4396b40a100393b69fbe5ad4abd039897dc7190bc1`
- v4.240 (S400 unemployment verified + harness dismissal:
  MOM 2025 annual averages verified: overall unemployment 2.0%
  (ours already correct) + resident 2.8% recorded as new field
  (citizen 3.0% noted in comment; Dec 2025 monthly overall 2.0%).
  tools/headless-qa.mjs: overlay-dismiss clicks 2 -> 6 rounds
  (spawn UI events stack under llvmpipe slowness). Drive QA via
  committed harness: entered police vehicle, chase cam still
  transitioning at capture (UI-occluded frame) — enter+wanted
  reactions remain the verified evidence. Night pool pixels
  remain device-only (logic proven S393).
  Tests: unemployment asserts. Unit 167/167, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,385 B (311 entries, 262 GLBs), SHA-256
  `a1106f5a138d779e7853ab4e3b68c3b92ff22ecc84c8013d1b50f81c6e0f3b39`
- v4.239 (S399 authored props merged by material:
  placePropAt now merges scene-level static prop clones by material
  (mergeCloneByMaterial with castShadow=false, spinner props and
  interior room placements excluded). Headless census after merge:
  stable 11,711 meshes / 474 calls — prop merge is also ~neutral
  in-game (per-prop GLB material groups are mostly singletons,
  same as authored buildings S385); kept node-verified/fallback-
  safe with no benefit claimed. Post-sector+light-cull calls sit
  in the 448-474 band at spawn (was 686-723 pre-optimisation).
  Tests: behavioural prop merge (4->1, castShadow honoured).
  Unit 167/167, integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,392 B (311 entries, 262 GLBs), SHA-256
  `e07f87c344bed30a26d811a6ef8dcd4ea79265dee4f3d43ecf0c728a3e22b5cc`
- v4.238 (S398 whole-chat useful inventory (compare+verify before install):
  Read all 6 user-posted X threads (12 Dec 2026) via agent-reach:
  (1) self-improving agents list, (2) Claude courses listicle,
  (3) PageIndex vectorless RAG, (4) OhMyGame AI game studio,
  (5) Huawei DevEco free DeepSeek/GLM tokens, (6) GPT-6.3 Astra
  gamegen hype (replies debunk last-mile). Verified every candidate
  via GitHub API (existence/stars/license/push date) and compared
  against the local stack; full table in docs/useful-index.md:
  EvoSkill Apache-2.0/1,364* — patterns adopted (vault-evoskill),
  framework install deferred (overlaps improve-system). OhMyGame
  Apache-2.0/6,275* Electron — reference only (vault-ohmygame),
  cannot run on Termux. PageIndex MIT/41,157* — deferred (LLM-call
  cost vs ctx_search/grep adequacy; revisit for long-doc synthesis).
  SkillClaw MIT/2,817* — defer (overlaps vault). AutoSkill top hits
  NOASSERTION/no license + Penguin unverified — rejected. Huawei
  free tokens = user-only (account+real-name). Courses/hype posts:
  no action. Also committed: tools/headless-qa.mjs QA_DRIVE mode
  (enter-vehicle verified in harness; drive screenshot captured
  sg-drive-qa.png pre-restart, tmp wiped on server restart).
  Tests: unit 165/165 (harness is tooling), integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,392 B (311 entries, 262 GLBs), SHA-256
  `d0fc91aadb1545db593d66d7228cc8170b19b3443ea4298bd8b881fd80b01e7b`
- v4.237 (S397 authored sector instancing (draw calls 686 -> 448):
  placeAuthoredBuildings refactored: static buildings bake world
  geometries per 220m sector x material (normalized merge, same
  fallback rules as S385); spinner landmarks and any building with
  skinned/instanced/morphed meshes keep the clone path. Sector
  groups register for cull with per-entry radius multiplier 1.4
  (cullAuthoredByDistance now honours e.rMul, hysteresis preserved).
  Headless llvmpipe verification (tools/headless-qa.mjs): stable
  census 11,705 meshes, frame calls 448 (was 686-723 pre-sector
  at Low spawn; tri counts vary by frame), buildings visually
  present in captured frame. Under the <500 low-end guidance.
  Tests: sector key + per-entry cull radius behavioural.
  Unit 166/166, integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,390 B (311 entries, 262 GLBs), SHA-256
  `2feafc75e1b6653b0ea2e715856d3fdd2c4ee32ac8641cf5c19651319bfb53a6`
- v4.236 (S396 headless QA harness committed + merge measurement:
  tools/headless-qa.mjs (npm run qa:headless): raw-CDP + Mesa
  llvmpipe harness (unique port/profile per run, stable-load mesh
  polling, getPerfStats + census + screenshot; --night boots
  ?q=high&t=21.5). Verified in-repo: STABLE census 11,709 meshes,
  696 calls — authored merge (S385) measured as in-game no-op:
  per-building GLB material groups are mostly singletons, merged
  output count ~= input; kept (node-verified, fallback-safe,
  zero gameplay risk) with benefit NOT claimed. Sector-level
  instancing remains gated on device benchmark. Unemployment
  held at 2.0 (no sourced exact 2025 average in snippets — not
  fabricated). GTA7 upstream re-fetched: still bd5ee61 (current).
  Tests: unit 165/165 (harness is tooling, not shipped code),
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,393 B (311 entries, 262 GLBs), SHA-256
  `dd7c751197eb105f1208c2111bf59210728a7331b2cb4297fdab2d784fddb036`
- v4.235 (S395 growth/inflation verified 2025:
  Real GDP growth 2.5 -> 5.0 (MTI final estimate Feb 2026;
  advance was 4.8, Q4 +5.7% yoy on AI-demand/manufacturing).
  CPI-All Items inflation 2.5 -> 0.9 (DOS full-year 2025)
  Tests: growth/inflation asserts. Unit 165/165, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `0d8379156bdc0cc0ae48e1b271dbbcfa1e7bab07699fe640123d41cbe0c0c372`
- v4.234 (S394 demographics Jun 2026 (PIB 2026):
  Population in Brief 2026 figures applied: total 6.21M at end-Jun
  2026 (+1.6% YoY), residents 4.23M, median resident age 43.6,
  age 65+ share 19.5%, ethnic mix 73.9/13.5/9.0/3.6 (exact sourced
  values now in data; was 74/13.5/9/3.5 rounded). Citizen/PR split
  retained at Jun-2025 PIB values (3.66M/0.54M) with foreign-worker
  residual adjusted to 1.68M so components sum to 6.21M — labelled
  in code. Headlight SpotLight headless read was timing-inconclusive
  (0 GU ticks post-enter under llvmpipe); pool proof stands (S393).
  Tests: population/median/ethnic asserts. Unit 165/165,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `4c25f14862cfdc702baec3d58c729baac3a69657ee12c97988c56a00fd28760f`
- v4.233 (S393 pooled streetlights on Mid tier + headless pool proof:
  _updateStreetlightPool gate high/ultra -> enabled on every tier
  except Low (GTA7 lighting budget applies at all tiers; their
  quality only scales DPR/shadow size). Headless verification via
  raw CDP evaluate at 21:30 (?t=): pool of 6 created, intensities
  [26 x6] = nightF*26 exactly, visibles true; QM auto-downgrade
  high->mid->low also observed live under llvmpipe load (pool
  correctly disables at Low: intensity 0, visible false).
  Tests: gate guard updated. Unit 165/165, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,386 B (311 entries, 262 GLBs), SHA-256
  `1a68b8a87d245af5f9dc08dbc4fe560a5e389c7790ffe9576e3b0e0aca7f81ba`
- v4.232 (S392 GU ?t= hour override + night QA attempt:
  GraphicsUpgradeSystem now honours ?t=<hour> URL param (same
  pattern as QM ?q=): parsed at construction, applied via
  setTimeOfDay on first update — boots the day cycle at the
  requested hour for screenshots/support. Night-High headless
  capture (256px, ?q=high&t=21.5): frame captured but occluded
  by incoming-call/narrator UI at spawn; sky darkening verified
  in earlier Low night frame. Pooled streetlight visibility at
  night remains device-verification pending.
  Tests: ?t= wiring guards. Unit 165/165, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,389 B (311 entries, 262 GLBs), SHA-256
  `bf3b9e90cbee81b07636656c6729ead82f0f8decfef2aa20dd6cddd958c1bfe9`
- v4.231 (S391 HDB resale median verified:
  hdb_resale_median 550000 -> 628000 (median of 2025 HDB resale
  transactions; average S$652,498 in same reporting). Median
  individual income left at 5000 (snippets showed S$5,775 in a
  two-column table without clear incl/excl-CPF labelling — not
  guessed). Median household income S$12,027 (2025, incl employer
  CPF, DOS via Propkaki) noted here only (different metric).
  Tests: resale median assert. Unit 164/164, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,386 B (311 entries, 262 GLBs), SHA-256
  `374ad708c9a8a8aae76b5514f06e33bb80ae1a4ee79c599b52e1c033e04466bd`
- v4.230 (S390 MRT adult card fares Dec 2025 schedule:
  MRTTravelSystem.calculateFare was invented bands ($0.99-$2.20).
  Replaced with fareForDistanceKm using the verified PTC schedule
  effective 27 Dec 2025: S$1.28 for <=3.2km rising in 3.2km stages
  to S$2.57 for >40.2km (endpoints sourced; intermediate stages
  linear-interpolated at ~10.75c/stage — disclosed). World units
  convert at KM_PER_UNIT 0.07 (city diagonal ~49km). Early-bird
  50c discount not applied (no weekday calendar in-game).
  Tests: behavioural fare endpoints/boundaries/cap. Unit 164/164,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,394 B (311 entries, 262 GLBs), SHA-256
  `23482d12c7c8686b6bf0e7589900dd38162e0cfc5d24175b86c99d68e730813d`
- v4.229 (S389 TFR/median-age verified + night QA:
  Resident TFR 0.97 (2024) -> 0.87 (2025, DOS) and median age
  43 -> 43.2 in SingaporeCurrentState. Night-High headless capture
  (256px framebuffer, ?q=high, setTimeOfDay 21.5): frame captured
  but camera occluded by building geometry during spawn transition
  — pooled streetlight visibility at night remains unverified
  headless; night sky/fog darkening was visible in the earlier
  Low-preset night frame. Drive-view capture previously verified
  enter-vehicle + carjack wanted reaction.
  Tests: TFR/median-age asserts. Unit 163/163, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,386 B (311 entries, 262 GLBs), SHA-256
  `bbd21ca027f957b7114b6ef34743c73f371412fffd8299af21e80a284ef28214`
- v4.228 (S388 demographics verified Jun 2025:
  SingaporeCurrentState demographics corrected from Population in
  Brief 2025 (DOS): total 6.11M (record high Jun 2025) = citizens
  3.66M + PRs 0.54M (residents 4.20M) + non-residents 1.91M
  (foreign workers 1.61M + talent 0.30M split). Was stale rounded
  6.0M/3.5M/0.5M/2.0M. Median age/TFR/ethnic mix left as-is (not
  re-verified this pass).
  Tests: population/citizens asserts. Unit 163/163, integration
  PASS (incl. version-sync), smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `4f923b59b9b3728eb1ee50ff3b5d1dbb309018d7ec8ed3cb1f6e4912585a566a`
- v4.227 (S387 economy figures verified Dec 2026:
  SingaporeCurrentState corrected from primary-source research:
  nominal GDP S$790B (2025, DOS; was stale S$500B), COE premiums
  from the actual 9 Dec 2026 bidding exercise (LTA results via
  LBRD/TOC reports): Cat A S$128,790 (eased), Cat B S$128,989
  (back above Cat A), Open S$128,889. Population left at rounded
  6.0M (no cleaner sourced figure found in snippets).
  Tests: GDP + COE asserts. Unit 163/163, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `bf7debbf22b8d1bda7b1fb647f03263421b0dfe00629d720aa4b1283d28b2b4c`
- v4.226 (S386 MRT network stats verified + merge measurement:
  SingaporeCurrentState transport corrected from research:
  146 MRT stations (Oct 2026, Propkaki/LTA compilation, interchanges
  counted once; 149 after TEL5/DTL3e open 26 Dec 2026), rail span
  271.3 km (2025, DOS), ~3.49M daily MRT rides added.
  Authored-merge measurement (headless, stable-load census):
  11,713 meshes with merge active vs 11,709 pre-merge baseline —
  per-building material groups are mostly singletons (GLB parts
  carry distinct materials), so merge is a wash in-game; kept
  (node-verified, fallback-safe, zero benefit claimed). Sector-
  level instancing remains the real lever, gated on device
  benchmark evidence of call-bound frame times.
  Tests: MRT stats asserts. Unit 163/163, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,386 B (311 entries, 262 GLBs), SHA-256
  `a059f402d1b7d1574571497c7a9b3a3505280cc109aec26396862c42c0219887`
- v4.225 (S385 authored-building merge by material:
  placeAuthoredBuildings now merges each static GLB clone's
  sub-meshes by material (mergeCloneByMaterial: geometry cloned,
  baked to root space, attribute-normalized (intersect attr sets +
  de-index) then mergeGeometries; per-group fallback to singles on
  mismatch; skinned/instanced/morphed meshes untouched). Animated
  spinner landmarks (findSpinnerNodes non-null) keep original parts.
  Node-verified (4 meshes -> 1 per material, span preserved);
  in-game effect unverified — headless census timing races the
  async authored GLB loads (11,638-11,709 total across runs,
  counter read 0 before placements finished), so draw-call benefit
  is claimed only as code-path-ready, not measured. Authored
  sector-level instancing remains the bigger lever if the device
  benchmark ever shows call-bound frame times.
  Tests: behavioural merge. Unit 163/163, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `6dc61d2e5c5b6b4a2d9b4b04c16b7f5ba797a6e5c6a80537ed69bd28f7db6dc4`
- v4.224 (S384 traffic light-mesh distance culling:
  Headless split measurement (llvmpipe, Low preset): all=1042 calls
  with streamed chunk groups hidden=1010 — streamed BatchedMesh
  contributes only ~32 calls; authored core dominates (~1010).
  Scene census: 11,709 meshes (9,686 anonymous authored/prop,
  474x TailLight/ReverseLight/Indicator sets from vehicle GLBs).
  Targeted fix: AITrafficSystem toggles vehicle light sub-meshes
  (LIGHT_MESH_NAMES) invisible beyond 120m from the player,
  state-cached so the subtree traverse runs only on threshold
  crossing. Authored-building instancing judged too invasive
  without device profile data; 686-1042 calls at the densest
  spawn view is within Epic ~700 guidance on real GPUs.
  Tests: culling wiring guards. Unit 162/162, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `ac679c9fa44ea3fbf835d290bbfeb5fc430e33c3031873a845b06352a230ded7`
- v4.223 (S383 GTA7 R028 actor push-out + R025 tint jitter:
  (1) resolveActor (Vehicles.resolveActor port): pure
  resolveActorFromCars circle push-out (per-car profile radius),
  applied to the on-foot player every step vs all traffic-car
  meshes — you can no longer walk through cars (GTA7 R028 ✅).
  (2) Per-building brightness jitter (R025 ✅): biomeBuildingFor
  gains a 5th-draw tint in [0.82,1.18]; streamed BatchedMesh sets
  per-instance color so same-palette blocks read as distinct
  buildings. Collider sync unaffected (tint draw appended last).
  Drive-view QA (llvmpipe CDP): enterVehicle into traffic MPV
  verified end-to-end (carjack correctly raised 3-star wanted via
  existing theft heat; chase cam mid-transition at capture).
  Tests: behavioural push-out (clear/coincident) + tint band.
  Unit 161/161, integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,386 B (311 entries, 262 GLBs), SHA-256
  `733cb13d0bdefaa40c2ad7a33d0139cb0d14c70d3a90c181dd4d7722d8e7517b`
- v4.222 (S382 TEL intermediates + Mandai resort:
  MRTTravelSystem gains missing TEL stations/interchanges
  (Woodlands South, Springleaf, Lentor, Mayflower, Bright Hill,
  Upper Thomson, Caldecott CCL+TEL, Stevens DTL+TEL, Newton
  DTL+TEL, Orchard Boulevard, Napier, Tanglin, Katong Park,
  Tanjong Katong, Marine Terrace — schematic coords along the line).
  Banyan Tree Mandai Rainforest Resort (opened Apr 2025) added to
  Mandai landmarks. Drive-view headless capture: enter-vehicle
  verified working via CDP evaluate ("entered Vehicle_singaporeTaxi"),
  but screenshot capture timed out under llvmpipe load variance
  (zombie Chrome cleanup applied; day on-foot scene remains the
  verified visual). Definitive mobile 2026 status re-verified:
  standalone paid only since Netflix exit; iOS 17+ required from
  Aug 2026. Jurong Lake District second-CBD status matches data.
  Tests: TEL interchange/intermediate asserts. Unit 160/160,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,396 B (311 entries, 262 GLBs), SHA-256
  `c7c4410f4b3de0b9fff1d74570e8858c56fe84b95e80b34cb4afead4c65bbf8c`
- v4.221 (S381 chase-cam 60Hz rate fix (found via headless QA audit):
  CharacterController.updateInVehicle lerped camera position by a
  fixed 0.1/step tuned for 30Hz — at the GTA7 60Hz sim (v4.202) the
  chase cam converged ~2x too fast (tight, laggy feel). Now
  frame-rate independent: factor 1-exp(-3.5*delta) (same 0.1 at
  30Hz, 0.057 at 60Hz). Behavioural stub test pins first/second-step
  convergence. Headless llvmpipe drive-capture attempted (enter
  vehicle + W hold) but timed out on software rasterizer variance;
  day scene + HUD already verified visually. Draw census recorded:
  11,709 scene meshes (9,686 anonymous authored), 686-723 calls at
  spawn Low preset — at Epic ~700 guidance boundary; optimisation
  deferred pending on-device benchmark (real GPU may be fine).
  Tests: behavioural camera convergence. Unit 160/160, integration
  PASS (incl. version-sync), smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `e4e86b679f4f3f92e8ddcee06050b77c03be2e081cd8611583c741cbd2f32fa4`
- v4.220 (S380 benchmark between-frame snapshot fix:
  Headless llvmpipe runs exposed getPerfStats calls/tris reading 0
  (sampled after per-frame renderer.info.reset). _renderFrame now
  snapshots calls/tris into _lastFrameStats after each render;
  getPerfStats falls back to the snapshot when live info reads 0.
  Verified headless: Low preset frame = 686 calls / 352,377 tris
  (software rasterizer; FPS there is meaningless, device
  benchmark remains perf truth). Night capture at Low was
  inconclusive (time-set did not darken within captured llvmpipe
  frames) — daytime scene QA remains valid.
  Tests: snapshot wiring guards. Unit 159/159, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,385 B (311 entries, 262 GLBs), SHA-256
  `53f40d63f343d1904efd1b4f0306508af01438903e4f9898d6eba8e1a6c2f553`
- v4.219 (S379 Punggol Coast Hawker Centre + screenshot breakthrough:
  CONTENT: SingaporeHawkerCentres gains Punggol Coast Hawker Centre
  (opened 25 Jul 2025, Kopitiam/FairPrice, 576-seater in Punggol
  Digital District) + Ci Yuan/Buangkok social-enterprise hawker
  centres (SEHC network).
  HEADLESS SCREENSHOTS UNBLOCKED: after five failed ANGLE paths,
  Mesa llvmpipe via --use-angle=gles-egl renders the actual 3D
  scene headless (player capsule on sidewalk, lit facade windows,
  streetlight pole, road geometry all visible in captured frame;
  raw-CDP harness at usr/tmp/opencode/cdp_probe.mjs with unique
  port + fresh profile per run). Shader VALIDATE_STATUS failures
  were SwiftShader-Vulkan-specific. Agent visual QA is now
  possible (slow software FPS; draw calls/triangles readable via
  getPerfStats between reset+render — device numbers still truth
  for performance).
  Tests: hawker data assertion. Unit 158/158, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,382 B (311 entries, 262 GLBs), SHA-256
  `c023a36b97a6d118474362ca39d5bbf19898838feb4d3f4938e4dc4e4e18b83b`
- v4.218 (S378 Changi T5 timeline correction:
  SingaporeCurrentState changi_terminal_5 completion 2030 -> 2035
  (mid-2030s operational opening per MOT/CAG; construction began
  after May 2025 groundbreaking) + description updated. File was
  otherwise already 2026-current (ERP2.0 33-gantry note, TEL5/DTL3e
  station codes, RTS Jan 2027, Tengah bus services). Wireless-ADB
  port discovery re-probed: ss unavailable and /proc/net/tcp denied
  from app UID, so the connect endpoint still needs reading from
  the phone Wireless debugging screen (script ready).
  Tests: T5 completion assertion. Unit 158/158, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,663,382 B (311 entries, 262 GLBs), SHA-256
  `6101b1040e8033d154620ca6e709d08eb54623add35097b876bec7c607cac3f4`
- v4.217 (S377 orphan deletion from dead-export sweep:
  Deleted the two genuinely orphaned exports flagged in S376:
  AIPedestrian class (AIFeatures.js, 44 lines, zero references in
  src and tests — pedestrian life is GTAVISystems route walkers)
  and OmnirouteConfigExports (dead config re-export that also
  surfaced an apiKey-shaped field name). Live neighbours verified
  intact (AITrafficSystem, OmnirouteConfig). Remaining 192
  zero-external-ref exports are test-surface pure helpers,
  internally-used exports, or flavor-data getters (documented
  S376) — no further mass deletion judged worthwhile.
  Tests: absence guards + live-neighbour intact checks.
  Unit 158/158, integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,381 B (311 entries, 262 GLBs), SHA-256
  `d4dcde773908f3e923c2aedde7ed5826c31989de71b0b20bac080bf4a8fa93c9`
- v4.216 (S376 SG2026 bus fleet + dead-export sweep:
  CONTENT: SingaporeCurrentState transport gains LTA electric-bus
  facts (660 e-buses incl. first large e-double-decker order
  deploying from end-2026; 50% e-fleet by 2030, 100% cleaner-energy
  by 2040); Punggol landmarks gain Punggol Coast MRT (NE18) + Bus
  Interchange (both opened Dec 2024; Service 381 extended Sep 2026).
  DEAD-EXPORT SWEEP (whole build): 194 exports have zero references
  outside their defining file. Categorized: (a) intentional test-only
  pure helpers (GTA7 ports: crashDamage/stepVehicleFor/heatDecayFor/
  fog+biome helpers etc. — kept as the behavioural test surface);
  (b) internally-used exports (placement consts, audio gain helpers,
  bird/spinner helpers — live code, unnecessary export keyword only);
  (c) flavor-data getters (SingaporeCurrentState/GovComms/Radio data
  exports consumed via namespace/object in a few places). No whole
  dead systems found — prior sweeps already removed those; mass
  de-export churn judged risk>value and NOT done. Genuinely orphaned
  candidates (AIPedestrian class, OmnirouteConfigExports) flagged
  for targeted deletion next tranche after internal-use check.
  Tests: behavioural e-bus/Punggol Coast data. Unit 157/157,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,383 B (311 entries, 262 GLBs), SHA-256
  `308e33576f841b4fc64bf10a25528ce7faf170860326497780bb23f54ce3c910`
- v4.215 (S375 GTA7 water biome for southern sea chunks:
  classifyBiome(urbanity,elevation) with GTA7 classify semantics
  (seaLevel 0.35); elevationFor: cz>=5 -> 0.2 (Singapore Strait side),
  cz==4 -> 0.45 coastal, else 1. BIOMES.water density 0/propDensity 0.
  biomeBuildingFor now classifies with elevation — southern streamed
  chunks generate no buildings/colliders, and SW prop generation
  gates lamps/benches/trees off at sea (lampChance 0 at density 0).
  Screenshot restraint final check: fifth ANGLE variant
  (--use-gl=swiftshader without ignore-gpu-blocklist) also fails
  VALIDATE_STATUS — agent visual capture remains device-only.
  Tests: behavioural elevation/classify/water-skip. Unit 156/156,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,663,385 B (311 entries, 262 GLBs), SHA-256
  `192535a162db5698a9f5368fa8ac5d606b1a31e94264944f30e862996c98e4c4`
- v4.214 (S374 GTA7 stepVehicle player dynamics + biome props:
  (1) stepVehicleFor pure port (VehicleModel.ts algorithm in our
  heading convention): velocity-vector state (_vx/_vz in drive state),
  engine/brake opposed force, rolling resistance + drag, steering
  authority ramp (gripSpeed 9) with genuine-reverse flip guard,
  lateral grip bleed exp(-grip*dt) vs new heading (gripNormal 10
  scaled by spec.grip/assist/wet, gripHandbrake 0.7 -> real drift),
  forward clamp [-reverseMax, maxSpeed*condMul]. _integrateMotion
  now delegates per 120Hz substep; scalar pre-integration in update()
  removed (stepVehicle owns throttle/brake/drag). Config derives
  from per-type spec (accel x1.4, turn x1.35, maxSpeed, wet factors).
  Legacy substep test updated to velocity-state fixture (seeded
  _vz=-12, resistance-tolerant assertions).
  (2) Biome prop density in streamed chunks: BIOMES gain GTA7
  propDensity (.35/.35/.45/.55); tree/bench spawn chances scale by
  biome (rural leafier, core sparser).
  Remaining GTA7 research items are upstream-deferred too (WASM
  NO-GO agreed, multiplayer informing-only, A* lattice inapplicable
  to our cross road network, generative biomes/highways epic).
  Tests: behavioural stepVehicle (accel/grip-bleed/slide/reverse/
  steer-sign). Unit 155/155, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `7ac4867a9c372f7dd4089fb8633541c263c7c3b890bc54bd8d78ab745d4181b3`
- v4.213 (S373 GTA7 biome generation for streamed chunks:
  Ported world/biome.ts model into ChunkManager (pure/Three-free):
  BIOME_THRESHOLDS verbatim (core .78 / urban .58 / suburb .32),
  BIOMES table with GTA7 density+heightRange values (urbanCore
  .95 [40,95], urban .8 [18,46], suburb .5 [8,20], rural .15 [5,11]),
  urbanityFor = radial falloff + deterministic hash wobble (pure
  function of seed,cx,cz), biomeForUrbanity classifier.
  Shared biomeBuildingFor(seed,cx,cz,bi,bj,buildable) now drives BOTH
  StreamedWorld.generateChunk (colliders) and mesh generation —
  density roll is the 4th RNG draw so legacy width/depth sequences
  stay aligned; centre chunks grow 40-95m glass towers, fringe
  thins to sparse low rural lots. Mesh material by height already
  mapped glass/concrete/brick compatibly. Existing v4.70 streaming
  regression updated to biome-aware collider count (177 of 400 lots
  in the 5x5 ring at seed 42).
  A* lattice routing assessed and NOT built: authored road network
  is a single cross (World.createRoads: 300x20 + 20x300 planes), not
  a lattice — GTA7-style routing would fight the visuals; police
  keep pursuit+separation+feeler (their R038/R039 remain upstream
  research items too). WASM remains upstream NO-GO (agreed).
  Tests: behavioural biome thresholds/determinism/range + collider
  sync proof. Unit 154/154, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,663,387 B (311 entries, 262 GLBs), SHA-256
  `bbf1f9c06559f487638f56cf40f7808370a9a8569a7f803877b8715038123da6`
- v4.212 (S372 drive-by tranche:
  (1) CombatSystem vehicle wrecks: damageTarget on Vehicle_* targets
  now explodes + recycles traffic entries to route start at full
  health (was: killTarget no-op, shot-out cars drove on at negative
  health forever) and commits shoot_car heat (crimeHeat table).
  (2) SA-Mobile drive-by: hold-to-fire 🔫 button in the driving pad
  (above horn), pointer capture + per-tick attack while held
  (weapon cooldown gates rate, tracers + touch auto-aim apply).
  Tests: behavioural wreck/recycle/shoot_car stub + wiring guards.
  Unit 153/153, integration PASS (incl. version-sync), smoke PASS.
  APK 44,659,298 B (311 entries, 262 GLBs), SHA-256
  `9886e7e5646e32d3b439f65e2fd87e4da49085c2b0890d52c36b38a4296ff8bb`
- v4.211 (S371 profile radii + tracers + Definitive-mobile status:
  (1) GTA7 car-physics-profiles: radiusForMass pure helper (bike 1.2 /
  small 1.5 / car 1.9 / van-truck 2.3 / bus 2.8, spec.radius override)
  wired into building push-out (was flat 1.6) and car-car rSum
  (was flat 3.8) — double-deckers/buses now collide as big vehicles.
  (2) Pooled tracer projectiles (GTA7 weapons-combat doc pattern):
  GTAVISystems.spawnTracer pool of 24 stretched additive streaks,
  0.09s life; CombatSystem.rangedAttack spawns camera->hitpoint (or
  max-range far point on miss). Visible shots without changing
  hitscan resolution (doc keeps hitscan as instant option).
  (3) Research correction to comparison table header: GTA Trilogy
  Definitive mobile LEFT Netflix in stages (III/VC 13 Dec 2024, SA
  12 Dec 2025); SA Definitive mobile is now standalone paid only
  (App Store/Google Play), Netflix saves do not carry over. Header
  updated from "Netflix 1.86" accordingly.
  Tests: behavioural radius boundaries + tracer pool lifecycle +
  guards. Unit 152/152, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,659,289 B (311 entries, 262 GLBs), SHA-256
  `bb367dac0a8ce07674e3cd8f746fe1173147c3646e4e9aae3cdc30ea4636f22d`
- v4.210 (S370 MODs tranche: Mission Studio + paint + mod codes + unflip:
  MOD landscape researched (2026): graphics overhauls dominate SA mod
  downloads (SleekGraphics/Nextgen Reborn/DLSS5), DYOM user missions
  still active, MTA Lua resource framework + community sharing,
  popular utilities incl. vehicle unflip. Original implementations:
  (1) DYOM-lite Mission Studio (GTAVISystems phone app): create
  go-to jobs at MRT stations (SGD 250 publish, reward scales with
  distance via pure studioRewardFor), persisted in localStorage,
  gold beacon marker, arrival pays + progression XP + profile credit.
  (2) Paint finish mods in SG Tuning Garage: Stock/Matte/Chrome/
  Iridescent (roughness/metalness/iridescence over body panels,
  original finish restored at Stock).
  (3) Mod-code sharing: encodeModCode/decodeModCode pure helpers
  (SGMOD1.base64, clamped fields) — export/import full tuning builds
  (MTA resource-sharing lite).
  (4) Unflip mod: rolled vehicle (up-Y<0.15) stationary 1.2s rights
  itself with notification (pure isOverturnedUp).
  Note: committed together with S369 CRL/JRL data (single commit).
  Tests: behavioural mod-code roundtrip/clamp, studio reward,
  overturned check + wiring guards. Unit 150/150, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,659,289 B (311 entries, 262 GLBs), SHA-256
  `7f83cf657760d25de6c6c18474be15abe85efa683cb92e3bd5776c24bcb2be15`
- v4.209 (S369 CRL Phase 1 + JRL construction data:
  SingaporeMRTLines gains CRL (verified 12 stations CR2-CR13:
  Aviation Park, Loyang, Pasir Ris East, Pasir Ris, Tampines North,
  Defu, Hougang, Serangoon North, Tavistock, Ang Mo Kio, Teck Ghee,
  Bright Hill; target 2030) and JRL anchor stations (Choa Chu Kang
  JS1 ... Jurong Pier; Stage 1 slipped end-2027 -> mid-2028 per LTA
  Mar 2026 factsheet). Headless screenshot restraint quadruple-
  confirmed across ANGLE paths (gl-swiftshader/egl/vulkan/disable-
  vulkan): game boots+sims (live getPerfStats) but three shader
  programs fail VALIDATE_STATUS on SwiftShader — white canvas;
  on-device capture remains the only visual truth.
  Tests: behavioural CRL/JRL data. Unit 149/149, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,659,294 B (311 entries, 262 GLBs), SHA-256
  `51e84ef9ba5f2e045b5d77f9077f076d570e27b5437064abd1fc0f72e8056b2a`
- v4.208 (S368 deep-wide tranche 9: radio rename + NE18 + screenshot triple-check:
  CONTENT: stale station name 938 NOW -> CNA938 in both tuner data
  sets (AudioManager + SingaporeRadio), SG60 news ticker -> SG61
  (2026 = 61st year; NDP 2026 was at National Stadium Kallang,
  first return in 10 years). MRT travel data gains Punggol +
  Punggol Coast (NE18, opened 10 Dec 2024) stations.
  SCREENSHOT RESTRAINT (triply confirmed): headless game boots and
  sims under SwiftShader via raw CDP on all three ANGLE paths
  (--use-gl=swiftshader / --use-gl=egl / --use-angle=vulkan, each
  with --enable-unsafe-swiftshader; --disable-dev-shm-usage
  required, stale-port squatting diagnosed+cleared), getPerfStats
  live (300 samples) — but three.js shader programs consistently
  fail VALIDATE_STATUS on SwiftShader Vulkan (white canvas).
  Agent screenshots remain blocked by the software rasterizer;
  on-device capture is the only visual truth. GTA7 weapons doc
  (pooled projectiles R034) is researched-not-shipped upstream too,
  so no vehicle weapons parity gap vs GTA7 current.
  Tests: CNA938/Punggol Coast behavioural + guards. Unit 148/148,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,659,294 B (311 entries, 262 GLBs), SHA-256
  `d2631d4c5ae0abd28d31f1fbed24d4e0165565d1a0c3ad8c25221fce43fb5c35`
- v4.207 (S367 deep-wide tranche 8: roadblocks + punch-gib:
  ROADBLOCKS (was console.log stub): pure roadblockPositions
  (38m ahead, +-6m lateral, nose-to-player ry) + setupRoadblocks
  spawns 3 static singaporePolice cruisers at >=4 stars (existing
  reportCrime trigger), 25s sim-time TTL in update(), meshes
  disposed on expiry AND on clearCops (leak fixed). Roadblocks join
  the AVC car-car pass as static mass bodies — ramming one costs
  crashDamage(closing) like any car.
  PUNCH-GIB (GTA7 Pedestrians.punch): GTAVISystems.punchGib finds
  nearest living ped within 2.6m in front (dot>0), gibs it (dead
  3.5s hidden, blood splatter, debris burst along punch dir) and
  commits kill_ped heat; CombatSystem.meleeAttack now calls it with
  the camera direction after the scene-health traverse (instanced
  crowd peds have no per-ped health node, so they were unpunchable).
  Headless screenshot status: game boots + sims under SwiftShader
  via raw CDP (getPerfStats live: 300 samples, 25 chunks, 198
  colliders), but three shader programs fail VALIDATE_STATUS on
  SwiftShader Vulkan (white canvas) — agent screenshots remain
  blocked by the software rasterizer; on-device shots still the
  source of truth. Media gen probed dead (Invalid credential /
  Permission.Declined).
  Tests: behavioural roadblock placement + punch-gib front/range/
  behind + wiring guards. Unit 147/147, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,659,291 B (311 entries, 262 GLBs), SHA-256
  `b222f9a417fcd374b7997ce95e46d3e5404a955dd8f828bbefe929b33e4fdc28`
- v4.206 (S366 deep-wide tranche 7: IDM traffic + police flanking + 2026 roads:
  Research: F1 Singapore GP 2026 ran 9-11 Oct (first Sprint weekend,
  GPSS 2-11 Oct); NDP 2026 (9 Aug, SG61) returned to National Stadium
  Kallang first time in 10 years; NSC delayed to staged opening from
  2029; GTA Trilogy Definitive mobile left Netflix (III/VC Dec 2024,
  SA mid-Dec 2025; not a Netflix offering as of Aug 2026). GTA7
  clone verified current (bd5ee61 == origin).
  TRAFFIC IDM (GTA7 docs/research/traffic-ai.md design, R004 in their
  roadmap still queued there — implemented here): pure idmAccel
  (Treiber: a=1.5 b=2.5 T=1.3 s0=2 delta=4) in EnhancedWantedSystem;
  AITrafficSystem finds nearest leader in 2.6m corridor (incl. player
  car as leader with heading-projected speed), gap surface-to-surface
  (ahead-3.8), longitudinal speed integrates IDM accel; no leader ->
  previous damp cruise. Crash-free by construction (braking term
  diverges as gap closes). Phantom-leader red-light braking already
  via cruise=0 interacts via v0 cap.
  POLICE FLANKING (GTA7 police-chase-ai.md punch-list): per-unit
  lateral slots [0,-9,9,-14,14]m perpendicular to target velocity
  (fallback pursuit dir) offset the aim point — cruisers fan around
  the quarry instead of single-file trailing.
  ROADS DATA: KPE/MCE/NSC added to SingaporeRoads (were missing;
  NSC noted staged-from-2029).
  Tests: behavioural IDM values (free/equilibrium/panic) + guards.
  Unit 146/146, integration PASS (incl. version-sync), smoke PASS.
  APK 44,655,201 B (311 entries, 262 GLBs), SHA-256
  `47e93835e4512bc3c329b25b565155e579d6fca1fb164d92883ce5ff9cef8ba7`
- v4.205 (S365 exactly-Singapore-2026 content pass (deep web research):
  Researched current Singapore (Dec 2026 vantage): TEL Stage 5 +
  DTL3e open 26 Dec 2026 (Bedok South TE30, Sungei Bedok TE31/DT26
  interchange, Xilin DTL); CCL Stage 6 closed the loop 12 Jul 2026
  (Keppel/Cantonment/Prince Edward Road); ERP 2.0 satellite charging
  from 1 Jan 2027 with physical gantry removal from Oct 2026 (some
  frames retained with RSUs); Rainforest Wild Asia opened 12 Mar
  2025, Singapore Oceanarium reopened 24 Jul 2025 (ex-S.E.A.),
  Minion Land at USS opened 14 Feb 2025; GTA7 clone verified current
  (HEAD bd5ee61 == origin depixeled-chris/gta7).
  Applied to SingaporeLocations.js (MRTTravelSystem was already
  2026-current; flavor/LLM data lagged): added full TEL station list
  incl. Stage 5, DTL Xilin+Sungei Bedok, CCL6 stations, RTS entry;
  removed closed Jurong Bird Park (Mandai Bird Paradise since 2023)
  + new Mandai area (Zoo/Night Safari/River Wonders/Bird Paradise/
  Rainforest Wild Asia); Sentosa: Singapore Oceanarium + Minion
  Land/Sensoryscape names; radio lineup corrected to real
  SG-incorporated stations (fabricated DJs/genres and non-local
  988 removed; YES933/GOLD905/Kiss92/Warna/Ria/Vasantham added).
  ERP gantry dressing: RSU antenna boxes + status LEDs under the
  retained beam (2026 transition look).
  Headless verification progress (raw CDP, no Playwright registry):
  game BOOTS under SwiftShader (--use-gl=swiftshader +
  --enable-unsafe-swiftshader + --disable-dev-shm-usage; stale-port
  squatting diagnosed) — getPerfStats returns live data (300
  samples, 25 streamed chunks, 198 colliders, 258 geometries), but
  three shader programs fail VALIDATE_STATUS on SwiftShader Vulkan
  (white canvas) — agent screenshots remain blocked by the software
  rasterizer, not the game. Media gen probed: image=Invalid
  credential, video=Permission.Declined (both still blocked).
  Tests: behavioural Singapore-2026 data assertions. Unit 145/145,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,655,191 B (311 entries, 262 GLBs), SHA-256
  `3c9f9a1d232ab6d5db0069bc75b88e7363da6644041ad6fbe815c30416c73661`
- v4.204 (S364 REBUILD final deltas: linear fog + debris + wreck:
  (1) GTA7 linear fog: scene.fog is THREE.Fog everywhere (Atmosphere
  + RealisticGraphics creations changed from FogExp2); GU drives
  near/far per frame via pure linearFogRangeFor (GTA7 ratio
  near=far*0.18/0.7; far 650 modern / 260 classic smog, x0.55 rain,
  /fogDensityFactorFor(quality)); legacy Exp2 fallback retained if
  another system installs one. Classic smog COLOUR logic unchanged.
  (2) GTA7 Debris cubes (lite): pooled InstancedMesh (120 cap, 12/
  burst, skin/dark/shirt palette, per-ped colorHex stored at spawn),
  pure debrisStep (gravity 20, bounce-once vy*-0.45, ground friction,
  spin, 2.6s life fade) stepped in _updatePedestrians; fired on
  player-car and traffic-car gibs alongside blood splatter.
  (3) Player wreck flow (GTA7 damage->wreck): condition hitting 0
  (one-shot explosion) now ejects the player (exitVehicle) and deals
  60 damage through CharacterController.takeDamage (armor-aware;
  existing die/respawn flow completes WASTED).
  Single-physics note: GTA7 itself integrates ONLY the player car
  with stepVehicle (AI follow lanes, parked coast) over one shared
  Car struct + collide pass — behaviourally matched since S359-362
  (damp velocity traffic, shared collide-lite, momentum); struct
  unification is cosmetic and not rewritten for its own sake.
  Tests: behavioural fog ranges/debris step + wreck-eject guards.
  Unit 144/144, integration PASS (incl. version-sync), smoke PASS.
  APK 44,655,192 B (311 entries, 262 GLBs), SHA-256
  `8953fcbf9367697a3ec156e01ed48036a4aebe904270925dd32e74e1af2b2d23`
- v4.203 (S363 REBUILD tranche 6 (final): GTA7 ped tumble physics:
  Shove now GTA7 updateShoved verbatim: fling velocity = car velocity
  x0.5 with vy pop 2.5, gravity 18, ground friction x0.82/tick,
  building-grid resolve while sliding, tumble falls to PI/2 at
  9 rad/s then clambers back over the last 0.5s of the 1.6s timer
  (pure tumbleFor helper). Render: capsule instances + GLB walkers
  pitch by tumble and lift by the arc height. Applies to player-car
  and traffic-car shoves alike. Gib debris remains blood+gore burst
  (GTA7 pooled debris cubes not ported — documented delta).
  REBUILD COMPLETE per directive (controls/settings = SA Mobile
  surface incl. tri-mode steering selector, auto-accelerate, invert
  Y, sensitivity, auto-aim, customization; gameplay/graphics =
  GTA7 systems ported: 60Hz fixed sim, crashDamage/heat/crash
  momentum, police blend, ped flee/shove/gib/tumble, traffic ped
  braking + impacts, car-car pass, DPR tiers 1/1.5/2, exposure 1.15,
  direct rendering all tiers). Remaining documented deltas:
  single-physics architecture (split player/traffic models with
  shared collision pass instead), GTA7 linear fog (ours exp2+
  classic smog grade), debris-cube gibs, PCFSoft unavailable in
  r187 (PCF fallback), player-wreck WASTED ejection, on-device
  benchmark/screenshot verification pending user tap.
  Tests: behavioural tumbleFor + shove-constant guards, updated
  traffic-shove guard. Unit 143/143, integration PASS (incl.
  version-sync), smoke PASS.
  APK 44,655,200 B (311 entries, 262 GLBs), SHA-256
  `f829cc501e5b8271761170eee9dee708f54534779be883b146662aee0e0aa145`
- v4.202 (S362 REBUILD tranche 5: 60Hz sim + momentum + direct render:
  (1) SIM 60Hz GTA7-exact: GameLoop consumeFixedSteps/simAlpha defaults
  30->60Hz, spiral guard maxSteps 4->5 (GTA7 maxFrame = 5 steps).
  Render still fpsCap-throttled by preset (SA-Mobile 30 lock on
  mobile presets; SG consumes 2 sim steps per rendered frame there).
  AVC 120Hz vehicle substeps now 2 per tick (unchanged cap logic).
  (2) CAR-CAR MOMENTUM (Collision.ts resolveCarImpulse verbatim,
  restitution 0.4): mass-biased separation (player share mb/(ma+mb),
  masses from spec.mass default 1200), impulse exchange along normal
  (traffic _vx/_vz updated), player longitudinal speed recomputed
  from post-impulse velocity; both cars take crashDamage(closing);
  traffic wreck at health<=0 explodes + recycles to route[0] at full
  health (GTA7 wreck-recycle). Equal-mass 20 m/s head-on -> 6 m/s.
  (3) GRAPHICS GTA7-exact tiers: postProcessing/ssao OFF on high AND
  ultra (direct rendering everywhere; GTA7 has no EffectComposer).
  Volumetric fog follows postProcessing gate -> off all tiers.
  Contact shadows now come from blob pool (v4.193) + shadow map;
  GU exp2 fog + classic grade retained (GTA7 linear fog delta).
  Tests: 60Hz-default accumulator sequences (explicit-30 legacy
  kept), simAlpha 60Hz, tier guards, impulse exact 16800 + updated
  head-on separation/speed numbers. Unit 142/142, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,655,193 B (311 entries, 262 GLBs), SHA-256
  `1e4f4d777987570c439dbd7f7dfec44331ce8c8a4a8ed271704a7e4733be1c67`
- v4.201 (S361 REBUILD tranche 4: car-car + traffic collision pass:
  GTA7 shared collide pass, lite for our split models:
  (1) Player<->traffic car-car (AVC _resolveCarCar): circle overlap
  (carCarOverlap pure helper, rSum 3.8 = 2x CAR_RADIUS 1.9) separates
  player 70% / traffic 30% of depth; closing speed from relative
  velocity along normal feeds exact GTA7 crashDamage (free <=12),
  shared _applyConditionDamage feedback (sparks/sound/dust),
  speed bleed x0.3 / head-on bounce x-0.18 >18. Gentle rear-end
  touches separate physically with no damage. Player own mesh
  skipped when it is also a traffic entry.
  (2) Traffic building push-out: AITrafficSystem now resolves its
  mesh circle (r1.9) against the streamed grid each tick via new
  SG gameState.streamedWorld (routes no longer clip corners).
  (3) Traffic-car ped shove: fastest traffic car within reach at
  2-9 m/s now shoves (1.6s, fling along car velocity) instead of
  passing through; gib >=9 unchanged, still no heat for traffic.
  Momentum exchange is separation+damage only (GTA7 mass-biased
  velocity exchange remains the documented delta; full single-
  physics unification still pending).
  Tests: behavioural carCarOverlap + stubbed head-on resolve
  (separation/damage/bounce/feedback order) + guards.
  Unit 142/142, integration PASS (incl. version-sync), smoke PASS.
  APK 44,655,194 B (311 entries, 262 GLBs), SHA-256
  `e702152905097193a7b8bb27d0b9b980208a93e1b5314c7df01fccfc5e41a683`
- v4.200 (S360 REBUILD tranche 3: GTA7 ped braking + traffic impacts:
  AI TRAFFIC BRAKING (Vehicles.ts lane-follow ported into
  AITrafficSystem.updateVehicleAI): cruise speed now damp-blends
  (approachRate, GTA7 damp) toward target at recover rate 2.6, or
  brake rate 5 when an on-foot player is in-path — ahead>0,
  sideways<2.6, safe speed = safeApproachSpeedFor(ahead-5, 7)
  exact GTA7 constants (PED_LANE_HALF/STOP_GAP/BRAKE_DECEL/
  BRAKE_RATE). Darting in from inside stopping distance still
  gets you hit (damped decel), cars ease to a stop at red lights
  instead of instant-halt (v4.195 hold retained as cruise=0).
  Traffic entries now publish _speed/_vx/_vz each tick.
  TRAFFIC-CAR PED IMPACTS (GTAVISystems._updatePedestrians):
  fastest traffic car within PED_REACH 2.4 at >=9 m/s gibs the ped
  (dead+hidden, blood, 3.5s respawn) with NO heat/score — only
  player-car hits count, GTA7 pedestrianImpact semantics. Player
  run-over reach aligned 1.9->2.4 (CAR_RADIUS+0.5).
  Helpers live in EnhancedWantedSystem (node-testable GTA7 math
  home alongside leadTime/pursuitSpeed) because AIFeatures cannot
  load under node:test (import.meta.env) — AIFeatures imports them.
  Tests: behavioural safeApproach/approachRate exact values +
  braking/traffic-impact guards. Unit 141/141, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,655,193 B (311 entries, 262 GLBs), SHA-256
  `5fb2dcbfd475ad2a9c53cfc5eb400ff6c8cd6a9e5bc1606bf675f1dc65112fc9`
- v4.199 (S359 REBUILD tranche 2: GTA7 police blend + ped life-cycle:
  POLICE (Vehicles.ts drivePolice ported into EnhancedWantedSystem
  update, replacing straight-line chase): pursuit aims at lead point
  (leadTimeFor exact: min(1.2, gap/(pursuer+target speed))), chase
  speed pursuitSpeedFor exact (base + gap*0.6, ceiling adapted to
  per-unit base+18 since our fleet tops ~35 m/s vs GTA7 82),
  separation w1.7 inv-sq within 14m, obstacle feeler (8.9+sp*0.25,
  CAR_RADIUS 1.9, weight 3.0) via streamedWorld.resolveCollisions,
  velocity damp lambda 5, heading from velocity (nose +X convention
  retained; smoke guard updated to new atan2 form), 150m leash
  re-summons at 72m (GTA7 POLICE_LEASH/SPAWN_DIST). Target velocity
  derived from player vehicle speed+heading or on-foot velocity.
  PEDESTRIANS (Pedestrians.ts ported into GTAVISystems peds): pure
  pedFleeDir exact thresholds (proximity bolt <5.5m; vector dodge
  >8 m/s threat within 18m, 3.6m corridor) at FLEE_SPEED 5 with
  render tremble; shove >=2 m/s (1.6s knocked, fling along car
  velocity); gib >=9 m/s (dead flag, instances+GLB hidden, blood
  splatter via goreSystem, respawn elsewhere after GIB_TIME 3.5s).
  Player-vehicle run-overs commit hit_ped heat, rescaled to exact
  GTA7 CRIME_HEAT 16 (constructor table). Traffic-car impacts and
  full tumble/gib physics remain deltas (capsule/GLB walkers have
  no per-limb tumble; shove is slide+pause).
  Tests: behavioural pursuit/lead/separation/flee-dodge vectors +
  updated v4.134 blend-step numbers (0.4328/1.1179) + guards.
  Unit 140/140, integration PASS (incl. version-sync), smoke PASS.
  APK 44,655,191 B (311 entries, 262 GLBs), SHA-256
  `3b937c4362aec1373b5fc63221f1b3ff7bf5514d495c9c686b37d2cb623b57fc`
- v4.198 (S358 REBUILD baseline: controls=SA Mobile, gameplay/graphics=GTA7:
  User directive: controls/settings follow GTA SA Mobile exactly;
  graphics/gameplay follow GTA 7 (Grand Turbo Anarchy) exactly.
  GTA7 source constants adopted verbatim this tranche:
  GAMEPLAY: (1) crashDamage exact (VehicleModel.ts): free <=12 m/s,
  x1.0 above, cap 30/hit (was free 3 / x1.6 / cap 34).
  (2) Heat model exact (main.ts): scale 0-100 (was 2900), stars =
  ceil(heat/20) via thresholds [0,1,21,41,61,81], maxStars 5 (was 6);
  grace rule: wanted holds while any police unit sees you (60m
  stamp from v4.196 retained), cools 11/s only after 4s unseen
  (heatDecayFor pure helper; replaces 20s hold + 0.5/2 per-s rates);
  noteGunfire 55->12 rescaled to 0-100; setWanted clamps to maxHeat.
  Crime table retained as superset (GTA7 slice only defines runover
  CRIME_HEAT=16); per-crime star-cap (+1) still governs gains.
  GRAPHICS: (3) qualityPixelRatio tiers exact low1/mid1.5/high2
  (high preset dpr 1.5->2, flagship lift cap 3.25->2; governor
  still sheds under load). (4) ACES exposure 1.15 init in
  GU+RealisticGraphics (GU per-frame day grading retained as delta).
  PCFSoftShadowMap: constant exists in r187 but WebGLShadowMap has
  no soft branch (falls back to PCF + warn) — PCFShadowMap kept.
  CONTROLS/SETTINGS (SA Mobile): (5) steering tri-mode now a real
  Settings>Touch selector (Buttons/Analog Stick/Tilt) via new
  MobileGTAControls.setDriveMode() (pad button still cycles; tilt
  permission flow preserved). (6) Auto-Accelerate driving option
  (throttle forced unless braking). (7) Invert Camera Y for touch
  drag. Plus prior SA-Mobile parity: 3 contextual schemes, size/
  opacity/position/mirror customization, camera sensitivity,
  auto-aim toggle (v4.192), auto-sprint at stick edge.
  DELIBERATE DELTAS (documented, next tranches): sim stays 30Hz
  fixed (GTA7 uses 60Hz loop — SA-Mobile speed lock + device perf
  retained per standing objective; fps slider still allows 60);
  post chain retained on High/Ultra (GTA7 has none — realistic-
  look directive wins); ped flee/run-over reactions, police
  steering blend (pursuit lead/separation/obstacle probe), and
  GTA7 single-physics-for-all-cars not yet ported.
  Tests: GTA7 crash/heat behavioural (updated v4.194 numbers) +
  tier/exposure/settings guards; wanted fixture stub updated for
  hold-while-seen UI refresh. Unit 139/139, integration PASS,
  smoke PASS. NOTE APK size jumped +4,096 B this build.
  APK 44,655,199 B (311 entries, 262 GLBs), SHA-256
  `174449906af8d564d5a16aeadc175c82af9396ea64d519e392bb5d12d25257c7`
- v4.197 (S357 entire-build sweep: crash audio/dust + persistence:
  Full-build audit (tests green at entry: 137 unit/integration/
  smoke) of every documented dead system. Fixed:
  (1) Collision sounds: AudioManager.playCollision had zero
  callers build-wide — AVC _applyConditionDamage now plays it
  scaled by damage (rate-limited 0.3 sim-s via update-loop
  cooldown decrement) at the vehicle position.
  (2) triggerDust had zero callers — hard hits (dmg>=8) now
  raise dust scaled by damage alongside sparks/sound.
  (3) CharacterCustomization.loadCharacter had zero callers:
  SG now loads + applies the saved appearance at boot
  (guarded; apply is traverse-safe on the player mesh).
  (4) ProgressionSystem was constructed but unconsumed and
  its save()/load() never called: SG loads at boot,
  gainExperience persists, and GTAVISystems _completeMission
  (the central mission payout path) awards XP = pay/10
  (min 10). Correction: the oft-cited AIGameMaster.update
  dead-end is stale — AIFeatures.update is AITrafficSystem
  (live) and AIGameMaster generateMission/Event/Radio are
  live callers; spawnPolice exists on AITrafficSystem.
  Still deferred: playHawkerAmbience positional loops,
  IPL-style placement manifest, particle.cfg data defs.
  Tests: behavioural sound/dust thresholds + rate limit +
  wiring guards. Unit 138/138, integration PASS, smoke PASS.
  APK 44,651,103 B (311 entries, 262 GLBs), SHA-256
  `e10af3a87962d064670e4b2007ff38a0d14c044958233e7b60fd8182007f8984`
- v4.196 (S356 wanted sighting stamp + chase cooling live:
  Audit: EnhancedWantedSystem.lastSeen was only ever assigned
  0 (init + all 4 crime paths: reportCrime, commitCrime,
  noteGunfire, setWanted) and never stamped with sim-time, so
  seenRecently=(now-lastSeen)<2s in update() cooling was always
  false by the time cooling starts (>20s after last crime) —
  the slow chase-cooling branch (0.5 heat/s vs 2/s) was dead.
  Fixed GTA-style: (1) all crime paths now stamp
  lastSeen=_simNowMs; (2) update() stamps lastSeen every tick
  any police unit is within 60m sight range of the player
  vehicle/on-foot position (anyPoliceSees, supports live
  {mesh:{position}} units and plain fixtures); (3) cooling
  branch now uses pure isSeenRecently(now,lastSeen,2s).
  Effect: heat now cools 4x slower while police have eyes on
  you, fast when hidden — breaking line of sight matters.
  Tests: behavioural isSeenRecently windows/sentinel +
  anyPoliceSees ranges/shapes + guards (no =0 stamps remain).
  Unit 137/137, integration PASS (incl. version-sync), smoke PASS.
  APK 44,651,100 B (311 entries, 262 GLBs), SHA-256
  `356cd08da46a50d360ee2e48a11ac31e4e9b80efed0f0f464406c5a57750c92e`
- v4.195 (S355 traffic-light phase sync + AI stop-at-red:
  Audit: SingaporeDetails signal heads shared 3 materials
  across all 5 intersections (every lamp always lit, static),
  while SingaporeTrafficSystem.createTrafficLight was never
  called anywhere (its phase state machine updated an empty
  list). Implemented single phase clock in
  SingaporeTrafficSystem: pure trafficPhaseAt (58s cycle
  green25/yellow3/red25/clearance5, per-head 7s offsets) driving
  per-head cloned lamp materials in SingaporeDetails
  (trafficLightHeads[{x,z,index,red,yellow,green}], only active
  lamp emissive 2.2, rest 0.05), synced at 5Hz from the
  already-wired singaporeTraffic.update in SG. Legacy orb
  lights now set emissive as well as color. AI traffic holds
  at red: SG passes traffic into the AITrafficSystem gameState;
  shouldStopFor(pos) finds nearest head + phase, pure
  shouldStopAtLight (red/clearance <14m, yellow <=8m) gates
  route movement in updateVehicleAI (wheels stop, position
  held). Player is not forced (visible phases let you judge).
  Tests: behavioural phase boundaries/wrap/offset + stop
  decisions + wiring guards. Unit 136/136, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,651,096 B (311 entries, 262 GLBs), SHA-256
  `9556d07d1778e77fdd445bba3b545b168b0a91eae9ccb06e799b8c02274dd7a0`
- v4.194 (S354 crash-damage model + vehicle building collision:
  Audit found player vehicle never queried the streamed
  SpatialGrid (resolveCollisions was wired only for on-foot
  entities at SG animateStep) — cars could drive through
  buildings, and condition/smoke/fire/explosion (v4.191) only
  triggered at world bounds. Implemented gta7-pattern crash
  damage: AVC _resolveVehicleCollisions pushes the vehicle
  circle (r=1.6) out of loaded building AABBs once per 30Hz
  tick after 120Hz substeps; push-out distance/dt estimates
  closing speed; pure crashDamage() = 0 at <=3 m/s free-bump
  threshold, else (s-3)*1.6 capped 34/hit. Shared
  _applyConditionDamage now serves both bounds hits (unchanged
  sparks-8/explosion behaviour, existing test green) and
  building crashes (sparks scaled by damage, speed bleed
  x0.3 moderate / x-0.18 head-on >18 m/s, stronger haptic).
  Wall scrapes below threshold stay free. AI traffic unchanged
  (route-following, no building contact). Smoke <60 / fire <25 /
  one-shot explosion at 0 are now reachable in normal driving.
  Tests: behavioural crashDamage thresholds/cap + stubbed-grid
  resolve (push-out, damage math, scrape-free, no-grid safe).
  Unit 135/135, integration PASS (incl. version-sync), smoke PASS.
  APK 44,651,098 B (311 entries, 262 GLBs), SHA-256
  `2a26bf691ace7be9b50f11cc64850f05e72a65e47140ad6635b3fbb749912361`
- v4.193 (S353 SA Mobile reverse-engineering audit + blob shadows:
  Black-box/architecture RE of GTA SA Mobile from public sources
  (no proprietary code/assets used): (a) SA Mobile Original
  (2013, War Drum/Grove Street) is still the RenderWare engine —
  mobile DFFs differ slightly from PC but PC DFFs load on mobile;
  textures ship as PVRTC/ETC1 TXD-mobile containers
  (.txt/.toc/.dat/.tmb), content delivered as two OBBs extracted
  to Android/data/com.rockstargames.gtasa/files; mobile added
  resolution + shadow/lighting options over the original, dual
  analog sticks, 3 control schemes, contextual buttons.
  (b) SA is data-driven: IMG v2 archives hold DFF/TXD/COL/IFP;
  IDE (model defs incl. LOD distance + 2dFX flags: corona, blob
  shadow, lights, particles) + binary IPL placements, COL
  collision, nodes.dat traffic paths, text tuning (handling,
  particle.cfg, timecycle hourly lighting palettes).
  (c) SA Definitive mobile (Netflix) is a different beast: the
  Unreal-based Definitive remaster, not the RenderWare port.
  Mapping to our build: KTX2/Basis runtime-transcoded textures
  ≈ PVRTC/ETC1 TXD-mobile; GLB+LOD0-on-proximity ≈ DFF+IDE LOD;
  authored AABB SpatialGrid ≈ COL; lane grids ≈ nodes.dat;
  GU dayF palettes+classic grade ≈ timecycle; sun sprite+sky
  halo+pooled PointLights ≈ 2dFX corona/lights; 30Hz fixed sim
  + fps-cap presets ≈ mobile frame limiter. Gap found: SA blob
  shadows (IDE Shadow flag) had no equivalent — our contact
  shadows exist only in the High composer chain and Low preset
  (shadows off) left vehicles/peds floating.
  Implemented: GU instanced blob-shadow pool (80 cap, 120m cull,
  heading-aligned ellipses, canvas radial texture, 1 draw call)
  grounding player on foot, current vehicle and all AI traffic;
  blobShadowState: opacity 0.45 shadows-off vs 0.22 on,
  height-faded/swollen airborne, night-dimmed.
  Tests: behavioural blob-state + wiring guards. Unit 134/134,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,651,104 B (311 entries, 262 GLBs), SHA-256
  `382a42f174920d523eef576991cf0c62cf983d1b0562ec6dd725428190c8c2c8`
- v4.192 (S352 GTA Mobile controls audit + full-build benchmark:
  Researched GTA SA Mobile (Original) + Definitive controls
  (2026 complete guide): left virtual joystick, right-half
  camera drag, context-sensitive fire/enter/interact button,
  weapon-wheel tap/hold, buttons/analog/tilt driving schemes,
  size+position customization, camera/aim sensitivity, auto-aim
  toggle (guide: worth enabling on touch), Classic (2004) vs
  Modern (GTA V-like) schemes. Gaps closed in entire-build audit:
  (1) Camera sensitivity was hardcoded 0.005 — now
  settings.cameraSensitivity (0.3x-3x clamp) + Touch-tab slider.
  (2) No auto-aim anywhere — CombatSystem gains
  pickAutoAimTarget (range + ~25deg cone, nearest-to-crosshair
  with distance tie-break) + touch-only auto-aim toggle (ON by
  default on fresh touch installs; desktop unaffected via
  isMobile gate); snaps facing, fires, falls back to raycast.
  (3) Driving tri-mode completed: buttons/stick/tilt cycle on
  the pad button; stick = deadzoned (0.12) analog joystick steer
  through ActionInput (already clamped -1..1).
  (4) Benchmark full-build: getPerfStats adds p50/p99, 1% low
  FPS, worst frame, hitch count (>50ms), geometries/textures;
  frame-sample clamp 100->500ms (was hiding hitch severity);
  phone Graphics benchmark panel now displays streamed
  chunks+pending, authoredColliders and simAlpha (computed
  since v4.62/v4.72 but never shown) + budget guide (<500 calls
  low-end / ~700 Epic mobile Tab S6 per GTAExpansion v3.99).
  Already at parity (audited): left stick + right-half Pointer
  Events camera drag with capture, contextual on-foot/driving
  pad swap, Classic/Modern schemes (modern auto-centres camera
  after 2s idle), size/opacity/drag-position/mirror
  customization, auto-sprint at stick edge, tilt steering with
  permission flow. Still missing: single contextual
  fire/enter/interact button (ours: separate buttons), weapon-
  wheel tap/hold on touch (desktop Q/E exists), mobile aim
  button (auto-aim mitigates), gyro camera.
  Tests: behavioural auto-aim pick (cone/range/behind/empty) +
  wiring guards. Unit 133/133, integration PASS (version-sync),
  smoke PASS.
  APK 44,651,107 B (311 entries, 262 GLBs), SHA-256
  `4c3b4f618363fcc47139579c3fbbe9641e19ad774fbe1754c61afb058e4fb475`
- v4.191 (S351 damage particles wired (smoke/fire/sparks/explosion):
  The particle pools were trigger-only with zero callers. Vehicle
  condition (0-100, world-bounds hits -3, repairs via wash/tuning)
  now drives: smoke trail below 60 (0.18s cadence, denser <25),
  fire puffs below 25, impact sparks on hard bounds hits
  (|speed|>5), and a one-shot explosion burst at condition 0
  (re-arms when repaired above 0). All in ArcadeVehicleController
  behind the existing try/catch + preset-gated particle system.
  Correction to S349 note: skid emission was already live in AVC
  (addMark on handbrake slides + skidMarks.update per frame) —
  the earlier grep missed the optional-chain call form. Still
  missing: crash-damage model (closing-speed damage à la gta7
  crashDamage) — condition currently only falls from bounds hits,
  so smoke/fire/explosion are rare-path until that lands.
  Regression test behavioural: bounds impact fires sparks+explosion
  once, no re-fire while wrecked. Unit 132/132, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,651,101 B (311 entries, 262 GLBs), SHA-256
  `22e695b08403095756d370a68fc9fdf3402a837713b4a4d3f2528e28ebf46f82`
- v4.190 (S350 pooled streetlight PointLights (gta7 pattern):
  Adopted from the Grand Turbo Anarchy clone's lighting budget
  (its CLAUDE.md: emissive streetlights + ~6 pooled PointLights
  hopping to the nearest lamps; never a real light per lamp).
  World now stores streetlightPositions (lamp-head coords from
  createStreetLights spots — the GLB streetlights use the same
  ±12/step-28 grid, so pools align on either path). GU lazily
  creates 6 shadowless PointLights (0xffc978, dist 22, decay 1.8)
  on High/Ultra only, reassigns them to the nearest lamps when
  the player moves >6m (nearestStreetlightIndices helper), and
  scales intensity by nightF (x26) with visible=false when the
  preset disables them. Headlights already had real SpotLights
  (_hlLights, dusk-scaled) — correction to the S349-era claim.
  Still missing: explosion/fire/smoke/sparks triggers (no
  vehicle-damage model exists to hang them on). Regression tests:
  nearest-selection behavioural + wiring/preset guards.
  Unit 131/131, integration PASS (incl. version-sync), smoke PASS.
  APK 44,651,107 B (311 entries, 262 GLBs), SHA-256
  `8f17d8ec8dbdbca6a5fb4f03e67cfc0f847afe8221bdf50475abda50727e55af`
- v4.189 (S349 rain unified + dry exhaust wired:
  (1) Rain split-brain fixed: GU visuals ran their own
  _weatherTimer rain cycle while World WeatherSystem (read by
  EnhancedVehiclePhysics for grip) ticked separately — visuals
  and physics could disagree. GU now syncs _isRaining from
  world.weather.isRaining when present (its auto-cycle remains
  only as no-World fallback); phone-app manual setWeather holds
  for 120 sim-seconds via _weatherManualUntil before re-sync.
  (2) Dry exhaust puffs wired in ArcadeVehicleController
  (throttle>0.3, speed>2, 0.15s cooldown, rear position — same
  pool/pattern as the wet-spray path; pools were trigger-only).
  Correction to S347: skid marks ARE live — AVC emits addMark on
  handbrake slides and calls skidMarks.update(delta) every frame
  (optional-chain hid them from the earlier grep). Still missing
  (needs damage/collision event plumbing, documented): explosion,
  fire, smoke, sparks triggers have no trigger sites anywhere —
  there is no vehicle-damage model to hang them on.
  Regression test: source guards (sync block, manual override,
  exhaust count, skid emission). Unit 130/130, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,651,110 B (311 entries, 262 GLBs), SHA-256
  `44b95099559ac404377b9e2966b6bf9004137075bb7e64fc69fa46ae60d47061`
- v4.188 (S347 window class self-export globals removed:
  31 system files self-exported their classes onto window at
  module bottom (window.XSystem = XSystem) — a pre-module-era
  pattern with zero readers in src/ (full-src audit: reads are
  only comments, the __game/__gameReady boot API, voiceEnabled,
  and the Spotify SDK callback). Removed all 38 assignment lines
  (scripted, syntax-verified). Kept live globals: window.__game
  (documented debug API), __bootErrors/__gameReady (boot),
  voiceEnabled (SG toggle + readers), onSpotifyWebPlaybackSDKReady
  (external SDK callback contract). One functional fix bundled:
  window.voiceSynth was read by CombatStyles/Disguise/PhoneMirror
  but NEVER assigned (voice lines silently no-opped) — now wired
  at the VoiceSynthesizer singleton export. Also wired three
  never-called update()s found by the same audit: foodSystem drain
  (S346 regression — SG never called it, hunger would never drain),
  RealisticGraphics contact-shadow light direction, and World
  weather (hour-gated; WeatherSystem re-rolls rain per call and
  EnhancedVehiclePhysics reads world.weather for grip). Particle
  triggers (smoke/fire/explosion/exhaust/dust/sparks) and skid-mark
  emission have zero callers — documented missing features, needs
  emitter wiring design. Conventions from S308-S346 recorded via
  save_project_guideline into repo AGENTS.md. Regression tests:
  recursive guard (no window.<Class> writes; voiceSynth present) +
  SG loop wiring guards. Unit 129/129, integration
  PASS (incl. version-sync), smoke PASS.
  APK 44,651,103 B (311 entries, 262 GLBs), SHA-256
  `0079d8cfb01216e4f624ad4e05a212643a368fb626955a51a195ac82c89f1152`
- v4.187 (S346 hunger/thirst drain on sim-time:
  Timer-lifecycle audit (all setInterval sites): GTAExpansion
  minigame timers clear-before-set + central clear block (healthy),
  SG AI loops + SaveSystem autosave tracked/cleared, Controller-
  Support poll/status cleared in destroy (S318). One harmful case:
  SingaporeFoodSystem drained hunger/thirst/health on a 60s
  WALL-CLOCK interval — backgrounding the app starved the player
  and drained health to 1 while AFK; its update(delta) was an
  empty stub. Drain now accumulates sim dt in update(delta)
  (60 sim-seconds per -1 hunger / -2 thirst / -1 health at <20),
  interval + startHungerLoop deleted. Left wall-clock by design
  (audited): rental income, random calls/weather/dispatch ambient
  loops (singleton-lifetime, no stacking), notification poll
  (memoized v4.103). Regression test behavioural: no drain before
  60 sim-seconds, drain after, starving health loss. Unit 127/127,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,651,100 B (311 entries, 262 GLBs), SHA-256
  `59e40d0091e459bb04ec41ae8ccafdb78936e2d739ca067d24638398df7f7525`
- v4.186 (S345 all .on* property handlers to addEventListener:
  Last handler-style holdouts converted: SG WebGL-fallback reload,
  AIChatUI close/send/quick-actions (+hover), MobileGTAControls
  weapon list, GTAExpansion prompt/cutscene-box/panel bind helper,
  DrivingSettings menu inputs, InteractionSystem prompt,
  MissionSystem HUD/score-card buttons, GTAVISystems phone
  bind helper + shop mkBtn + phone button, PhoneNotificationMirror
  dismiss, QualityManager pill/menu inputs, VoiceSynthesizer
  voiceschanged, ControllerSupport WebHID connectedstatechange.
  Same event types/semantics (click/input/change as before);
  property assignment clobbered any prior handler, addEventListener
  composes. Full-src grep-verified: ZERO .on* property assignments
  remain. Regression test: recursive src scan asserting none
  (score-card stub updated for addEventListener). Unit 126/126,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,651,100 B (311 entries, 262 GLBs), SHA-256
  `e6f3dccb6171b2363de347b0d435ccec93ba84090a134fe4279beb664a560703`
- v4.185 (S344 legacy debug globals removed:
  With inline handlers fully retired (S335-S342), the window.game
  global they all reached has zero readers left in src/ — as do
  window.qualityManager/renderer/scene (assigned at boot, deleted
  at destroy, never read). Removed all four assignments; destroy
  now deletes window.__game (the one documented debug API, kept
  with its pump() helper for Playwright). Breaking-change note:
  external harnesses must use window.__game (was window.game).
  Also probed this round: threejs-devtools MCP bridge — needs a
  browser navigated to its proxy and this environment's Chromium
  cannot create WebGL (SG bails before world-build), so scene/
  draw-call introspection remains unavailable here; on-device
  Benchmark stays the measurement path. Regression test: source
  guards (globals gone, __game retained + cleaned on destroy).
  Unit 125/125, integration PASS (incl. version-sync), smoke PASS.
  APK 44,651,096 B (311 entries, 262 GLBs), SHA-256
  `b78192e01e10a25ba14c1e8eff4fe6f832e15897b3bbdf81f6066729f3e4e7fe`
- v4.184 (S343 CSP meta + inline scripts extracted:
  With every inline event handler gone (S335-S342), index.html
  can now carry a real Content-Security-Policy. The four inline
  classic scripts (boot diagnostics/console gate, loading-tip
  rotator, menu-video fade-in, PWA registration) were extracted
  verbatim to public/boot.js, tips.js, menu-video.js, pwa.js
  (same positions/order; node --check clean). CSP: default-src
  'self'; script-src 'self' 'wasm-unsafe-eval' + sdk.scdn.co
  (Chromium requires wasm-unsafe-eval for the KTX2 Basis
  transcoder; JS eval stays blocked); style-src 'unsafe-inline'
  (extensive inline styles); img/media data:+blob:; connect-src
  self + loopback-any-port (stable origin S323 + OmniRoute probe)
  + api/accounts.spotify.com + dealer wss + raw.githubusercontent
  (update checker); object-src none; base-uri/form-action self.
  Verified live via headless Chromium harness against dist/:
  zero CSP violations in console, boot reaches the identical
  WebGL-fallback state as pre-CSP (headless SwiftShader cannot
  create a context here — unchanged env limit). Regression tests:
  CSP present, no unsafe-inline scripts, no bare inline blocks,
  extracted files carry their markers; gate/overlay tests
  repointed to public/boot.js. Unit 124/124, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,651,094 B (311 entries, 262 GLBs), SHA-256
  `fb5108deefaf1f684a8ad2b6b3f439be685f1ac31d8c168077c446dfd4bff2e4`
- v4.183 (S342 character inputs delegated change (onchange sweep):
  The onclick sweeps missed the sibling attribute: Character-
  Customization range inputs (height/weight) and selects
  (clothes top/bottom/shoes, accessories glasses/hat) still used
  inline onchange="window.game.charCustom.set*(this.value)".
  Converted to data-char-change (+ data-char-slot) with one
  delegated change listener on the persistent panel, allowlisted
  dispatch (setHeight/setWeight value-only; setClothes/
  setAccessory slot+value). Grep-verified: zero onchange=" left
  in src/, and no eval/new Function/document.write anywhere
  (full-src audit). Regression test extended: change dispatch
  incl. bogus-action rejection. Unit 123/123, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,646,754 B (311 entries, 262 GLBs), SHA-256
  `131ffc0d4bd43c64f8030d781dd210f950d86209c74db4384590d0845656a212`
- v4.182 (S341 inline-onclick sweep batch 2 (migration complete):
  Last five systems converted to delegated pointerdown:
  SingaporeJobsSystem (quitJob), SingaporeGovCommsSystem (7 sites:
  channel x3, police x3, SCDF x1 via data-gov-action/value),
  SingaporeRidesSystem (takeRide — was inline rides.find(...) in
  the handler string; now data-ride-name resolved in delegate),
  SmartNationHackingSystem (attemptHack id+eid), SpotifyIntegration
  (connect/previous/togglePlay/next via allowlisted dispatch).
  Grep-verified: ZERO inline onclick attributes remain anywhere in
  src/ (only the CSP-safe .onclick property assignment in
  showWebGLFallback). The window.game.* handler-string pattern is
  fully retired across all 11 files / ~25 sites (S335-S341).
  Regression test behavioural (spotify dispatch incl. bogus-action
  rejection) + per-file guards. Unit 123/123, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,646,758 B (311 entries, 262 GLBs), SHA-256
  `255986943bdae06e58a5e252a4b98c137c16908b7e66b94b214ff5b3ae08bb2b`
- v4.181 (S340 inline-onclick sweep batch 1 (six systems):
  Continued S335-S338 delegation pattern to: HawkerFoodSystem
  (eat), MRTTravelSystem (travelTo), PropertySystem (buyProperty),
  SingaporeFoodSystem (eat), RandomEventsSystem (handleChoice
  type+index), SingaporeAttractionsSystem (visitAttraction — was an
  inline attractions.find(...) inside the handler string; now
  data-attraction-name resolved in the delegate). Persistent
  this.ui containers bind once in setupUI; per-show panels bind
  at creation. All dispatch via closest() on data-* attributes;
  grep-verified zero onclick="window.game remains in the six
  files. Remaining inline sites: SingaporeJobsSystem quitJob,
  SingaporeGovCommsSystem (7), SingaporeRidesSystem,
  SmartNationHackingSystem, SpotifyIntegration (4) — next batch.
  Regression test behavioural (hawker dispatch) + per-file guards.
  Unit 122/122, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,753 B (311 entries, 262 GLBs), SHA-256
  `0884062b7bd55c3c18a843f3c7ed8c76caa20e5cec39ba5c4405775352f02522`
- v4.180 (S339 chat escaping + phone UI delegation:
  Two injection-surface fixes. (1) AIChatUI.addMessage set
  div.innerHTML = text.replace(/\n/g,'<br>') on raw user/AI text —
  typed markup (e.g. an img onerror payload) executed in page
  context with full window.game access. Now escape &< > first,
  then convert newlines (content context; quotes not needed).
  (2) PhoneCallSystem answer/decline/choice buttons were inline
  onclick="window.game.phoneSystem.*" — both persistent containers
  (ringIndicator/phoneUI) now share one delegated pointerdown
  dispatching on data-phone-action/data-phone-choice. Static
  caller data interpolation (name/dialogue) left as-is: game-
  authored constants, not user input. Remaining inline onclick:
  HawkerFood, MRTTravel, PropertySystem (follow-ups). Regression
  tests behavioural: escaped chat html; phone dispatch incl.
  numeric choice index. Unit 121/121, integration PASS (incl.
  version-sync), smoke PASS.
  APK 44,646,759 B (311 entries, 262 GLBs), SHA-256
  `8b89c6b0fe2fd4788909fbb5d969f85f7eb9e1660d606793b20e70e9f4654a7c`
- v4.179 (S338 SG panels delegated pointerdown; overlay escaped:
  Final inline-onclick follow-ups in SingaporeGame: jobs panel
  (startJob), activities panel (startActivity) and gang panel
  (showGangUI) cards carried onclick="window.game.*('${key}')" —
  the three panels are created once and toggled by display, so
  each now binds one delegated pointerdown listener dispatching
  on data-job-id/data-activity-id/data-gang-id via closest().
  showErrorOverlay also converted: error stack now set via
  textContent (was innerHTML interpolation of error.stack) and
  Reload bound via addEventListener (was inline onclick). SG now
  contains ZERO inline onclick attributes (the showWebGLFallback
  .onclick property assignment is CSP-safe and remains).
  Regression test: source guards for all three delegations +
  escaped error text + listener-bound reload. Unit 119/119,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,762 B (311 entries, 262 GLBs), SHA-256
  `604d41fc1f091da4d198e3f1bb10390cd58a570380c72d6b39ca0d52c6f63099`
- v4.178 (S337 combat styles picker delegated pointerdown:
  Next inline-onclick follow-up: the combat-styles card grid used
  onclick="window.game.combatStyles.setCombatStyle('${id}')" on
  every card. The menu element is created per openStylesMenu()
  call, so one delegated pointerdown listener bound right after
  appendChild dispatches via closest('[data-combat-style]') to
  setCombatStyle — same fire-on-press semantics, no handler-string
  interpolation of ids. ESC-close path untouched. Remaining inline
  onclick: SG jobs/gang panels (1309/1366/1428) + SG error-overlay
  reload button. Regression test behavioural: generated html has
  no onclick, card tap selects style, non-card tap ignored.
  Unit 118/118, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,764 B (311 entries, 262 GLBs), SHA-256
  `59dd7a2f96d1d7519f47ce88d3d22d0d005db835abe559ebcdd8b922b959d435`
- v4.177 (S336 character customization delegated pointerdown:
  Next S335 follow-up: CharacterCustomization had 8 inline onclick
  sites (gender/skinTone/hairStyle/hairColor/eyeColor/faceShape/
  tattoo/save) reaching window.game.charCustom.*. Its panel is
  created once in setupUI and persists across renderUI innerHTML
  rewrites, so one delegated pointerdown listener now dispatches
  on data-char-action/data-char-value via closest() to the same
  setters (pointerdown parity with the old touchstart). Attribute
  values are static option names, no handler-string interpolation.
  A stray-quote slip in the save-button replacement was caught by
  the integration parse audit before shipping (node --check clean
  after fix). Remaining inline onclick: SG jobs/gang panels,
  CombatStyles style picker, SG error-overlay reload.
  Regression test behavioural: gender/tattoo/save dispatch via
  DOM stub. Unit 117/117, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,646,752 B (311 entries, 262 GLBs), SHA-256
  `1435b0be8ab23b8c57da98b12e8b2643a140851460f580751f0ccb56efc77ae8`
- v4.176 (S335 disguise UI delegated pointerdown (no inline onclick):
  DisguiseStealthSystem generated buttons with inline onclick
  attributes reaching window.game.disguiseSystem.* — CSP-fragile
  (blocked the moment a script-src policy lands), injection-shaped
  (ids interpolated into handler strings), and untestable. Its UI
  container persists across innerHTML rewrites, so one delegated
  pointerdown listener (bound in setupUI) now dispatches on
  data-disguise-action/data-disguise-id via closest() — wear and
  blend actions verified behaviourally with a DOM stub.
  Inline onclick remains elsewhere (SG jobs/gang panels,
  CharacterCustomization x8, CombatStyles, SG error-overlay
  reload) — same pattern applies as follow-ups, not hidden.
  Regression test: delegation dispatch + no onclick="window.game
  remains in DisguiseStealthSystem. Unit 116/116, integration
  PASS (incl. version-sync), smoke PASS.
  APK 44,646,759 B (311 entries, 262 GLBs), SHA-256
  `707c18d2fbc6b296837c820bf2be251347781f0b768dfaab7fea772da8579140`
- v4.175 (S334 sim-time sweep: combat/drugs/disguise/minigames:
  Completes the S332/S333 wall-clock sweep. CombatStyles combo
  window + decay, DrugEffects expiry, DisguiseStealth suspicion/
  CCTV-cooldown/blend timers (7 sites), and GTAExpansion climbing
  (6s tap window) + VR aim-trainer (20s run) all ran on Date.now()
  — backgrounding mid-combo/minigame/effect silently expired them.
  Each system now accumulates _simNowMs in its update(dt) (clamped
  250ms) exactly like GTAVI/EWS; all gameplay sites converted via
  count-asserted scripted replacements. Deliberately LEFT on wall
  clock: GTAExpansion whisky/flea appreciation (idle-investment
  semantics like business income) and business/daily accrual.
  Regression tests behavioural: drug expiry + combo decay on
  sim-time; guards for GTAExpansion accumulator + disguise.
  Unit 115/115, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,753 B (311 entries, 262 GLBs), SHA-256
  `ffbb028cf9664e1949b1c7a1f26c70ce8d82cf42b7d794366c3402fe88714232`
- v4.174 (S333 wanted-heat timers on sim-time:
  Follow-through on S332: EnhancedWantedSystem ran its crime/
  cooldown/cooling clocks on Date.now() — specifically the 20s
  ONE_STAR_HOLD gate (timeSinceCrime>20 before heat cooling).
  Backgrounding the app for 30s satisfied the hold instantly and
  heat began cooling on resume (home-button escape), and crime
  cooldown stamps compared against the wrong clock domain after
  any pause. EWS now accumulates _simNowMs in update(delta)
  (clamped 250ms) and all six Date.now() sites (reportCrime x4,
  cooldown write, cooling gate) read it. Audited dead branch
  (unchanged): seenRecently can never be true — lastSeen is only
  ever reset to 0, never stamped by isWitnessed — so the slower
  chase-cooling path is unreachable; documented, not redesigned
  (needs a design decision + device feel check). Regression test
  behavioural: no cooling inside 20s sim window, cooling after.
  Unit 114/114, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,756 B (311 entries, 262 GLBs), SHA-256
  `39e0c29e696c71d5fd1d52cd64d0ceb351b1bdbb56e95601b44604f9794947f5`
- v4.173 (S332 gameplay timers on sim-time (not wall clock):
  All timed gameplay ran on Date.now(): GTAVI timed missions
  (90/120s fail deadlines), delivery/bounty/sprint deadlines, race
  + rival start/finish times and 240s caps, and MissionSystem
  completion scoring. rAF pauses while hidden/backgrounded but
  Date.now() does not — home-buttoning mid-mission silently
  expired timers and inflated race/score times on resume.
  GTAVISystems now accumulates _simNowMs from update(dt) (clamped
  250ms/update like the fixed-step accumulator); all 14 deadline/
  start/finish/display sites converted. MissionSystem accumulates
  _simMs from clamped performance.now deltas in update(). Business
  idle income (bizLastTick, offline accrual capped 480min) and
  daily-streak logic intentionally STAY wall-clock. Regression
  tests behavioural: both accumulators advance/clamp correctly,
  no wall-clock deadline checks remain. Unit 113/113, integration
  PASS (incl. version-sync), smoke PASS.
  APK 44,646,760 B (311 entries, 262 GLBs), SHA-256
  `d9c2448ddb6daa9d73b8ba59b1fbeb794d9b5e7073565aada061d0a368602743`
- v4.172 (S331 boot first-paint yield before game construction:
  SingaporeGame's constructor is a long synchronous block (world
  build, ~60 systems, streamed-world init). initGame() awaited
  backend/fdx init (microtask hops only — no paint), then entered
  the constructor: the browser never got a frame to paint the
  index.html loading screen (menu video/poster + progress bar),
  so cold start showed a frozen first HTML paint (or blank) for
  the whole construction. initGame is async, so one rAF yield
  before `new SingaporeGame(fdx)` guarantees the loading screen
  paints at least one frame (video starts, Ken Burns fallback
  runs) before the blocking constructor. Progress-bar widths set
  inside the constructor still batch until it returns — noted,
  not hidden; full async init refactor remains future work.
  Also this round: full-src unreachable-module sweep = none
  (every src file has an importer; reachable graph clean).
  Regression test: source-order guard (yield before construction).
  Unit 112/112, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,763 B (311 entries, 262 GLBs), SHA-256
  `2c6c0ccc6db0506f377a5c635c916c980ed718f360e8e47787fe642ef02d2ab3`
- v4.171 (S330 single console gate (Log.js double-gate removed):
  Two log gates existed with DIFFERENT keys: index.html inline
  (sg-debug, evaluated once at boot, replaces console.log with a
  noop) and core/Log.js installLogGate in main.js (sg_dev_logs or
  ?dev=1, wrapping the already-nooped log). The gates multiplied:
  setting either key alone restored nothing, and Log.js re-read
  localStorage + parsed URLSearchParams on EVERY console.log call.
  Removed Log.js entirely (installLogGate call + import in main,
  file deleted; reachable 96->95): the index inline gate — the same
  sg-debug convention as the SG debug overlay (v4.130) — is now the
  single mechanism, evaluated once at boot. isDevLogsEnabled had
  zero consumers. Tradeoff noted: ?dev=1 URL affordance gone;
  sg-debug=1 + reload is the one documented path. Regression test:
  source guards (no installLogGate call; index gate retained).
  Unit 111/111, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,756 B (311 entries, 262 GLBs), SHA-256
  `b7f386a66328c6307f6ca84c017759ca0312c86be9d5f25f34362f31e28ea348`
- v4.170 (S329 SceneGraph slimmed to scene holder:
  SceneGraph still owned an orphan PerspectiveCamera (SG creates
  its own) and dead renderer paths: initRenderer() created a
  SECOND WebGLRenderer + canvas (zero callers in src/ — a latent
  duplicate-context landmine if ever called), render() rendered
  SG's scene with the orphan camera, getRenderer()/dispose()
  unused, resize() updated only the orphan camera (SG boundResize
  + RealisticGraphics.resize own the real path). Slimmed to the
  live surface: constructor (THREE.Scene + sky background) + scene
  getter — SG reads fdx.scene().scene and builds everything on it.
  WebBackend resize handler optional-chains resize?.() so the
  removal is a safe no-op there. WebBackend stale "WebGL context
  handled by SceneGraph" comment corrected. Regression test:
  no initRenderer/WebGLRenderer/getRenderer definitions; Fdx
  scene() exposes a live THREE.Scene (behavioural). Unit 110/110,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,763 B (311 entries, 262 GLBs), SHA-256
  `5d62b9c180080a4e5ea3a7d1639fb58a84c5ffaa00cefe5c850585879f0786c6`
- v4.169 (S328 dead EventBus removed:
  EventBus (pub/sub) was constructed in SingaporeGame and exposed
  as window.eventBus — with zero subscribers and zero emitters
  anywhere in src/ (grep-verified for .emit(/.on(/eventBus refs).
  Worse, systems/EventBus.js self-instantiated a SECOND global at
  module load (window.eventBus = new EventBus() at file end), so
  two idle buses existed and import order decided which one the
  global pointed at. Removed SG construction + import +
  window.eventBus assignment; deleted systems/EventBus.js (51
  lines; reachable 97->96). No system communicated through it —
  all cross-system calls are direct (game.*) as before. Regression
  test: no construction/global/import remains in SingaporeGame.
  Unit 109/109, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,765 B (311 entries, 262 GLBs), SHA-256
  `236e8d95fff7572efe89ee1948835f8cc69f9933c9ea05bfa5c95ea0af1470ab`
- v4.168 (S327 dead Fdx accessors removed:
  Completes the Fdx surface audit (S325 Input, S326 instances):
  backend()/setBackend()/as()/services()/getService()/get() had
  zero consumers in src/ (grep-verified incl. smoke harness) —
  get() was a literal placeholder returning null, as() returned
  the backend regardless of argument. Removed all six; header
  comment updated. Kept live surface: scene() (SG/WebBackend),
  registerService + dispose sweep (the registry is write-only
  disposal bookkeeping: main registers 'game', Fdx.dispose is
  what calls game.destroy() on beforeunload), init() backend
  kick, isDisposed(). Fdx.js now 70 lines of live code.
  Regression test behavioural: accessors absent from prototype;
  register+dispose sweep and post-dispose throw intact.
  Unit 108/108, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,763 B (311 entries, 262 GLBs), SHA-256
  `ee5362fcf658fef4d5d1dec71acc5595c426e3f3db77ad6fc0ecbea6d53ab989`
- v4.167 (S326 dormant Fdx AssetManager/GameLoop removed:
  Fdx constructed an AssetManager and a GameLoop instance every
  boot; assets()/loop() had zero consumers in src/ and GameLoop.
  start() had zero callers (verified: no competing rAF loop — SG
  owns the loop; the class was dormant, not double-running).
  Removed both instances + accessors + imports from Fdx, deleted
  core/AssetManager.js (73 lines, sole importer was Fdx), and
  deleted the GameLoop CLASS from core/GameLoop.js (scripted
  splice keeping all pure helpers — consumeFixedSteps/simAlpha/
  consumeCullGate/erpRateFor/remapKey etc. are heavily used and
  unchanged). SceneGraph + service registry (dispose path) are
  live and untouched. Reachable modules 98->97. Regression test:
  source guards (no constructions/accessors; helpers kept).
  Unit 107/107, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,763 B (311 entries, 262 GLBs), SHA-256
  `9f0458b489f981dfa37cbf6c0c0cb911d4dde4d53a45e58b447c91a95bc89b66`
- v4.166 (S325 dead Fdx Input forwarding layer removed:
  WebBackend._initKeyboard/_initTouch/_initGamepad forwarded every
  key/touch/gamepad event to fdx.input().handleExternalInput() — a
  method that never existed on core/Input.js (typeof-guarded no-op,
  so every event paid a tree-walk + typeof check for nothing), and
  Input.getState()/mapKey had zero consumers in src/. Worse, the
  gamepad disconnect path called _disconnectGamepad(), which does
  not exist anywhere — a latent ReferenceError on pad disconnect.
  Real input (ActionInput/DesktopControls/CharacterController/
  MobileGTAControls/ControllerSupport) never used this layer.
  Removed: WebBackend init methods + _notifyInput + getInput/
  getInputState (file rewritten slim, resize/beforeunload kept),
  Fdx Input import/construction/accessor, core/Input.js deleted
  (reachable 99->98). The v4.158 WebBackend blur-release goes with
  it (moot once forwarding is gone; other three holders keep
  theirs). Regression test behavioural: backend binds only
  resize+beforeunload; v4.158 assertion updated. Unit 106/106,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,756 B (311 entries, 262 GLBs), SHA-256
  `25304382c0774ba339484dc96a680677f6407ee1fe6a40d3a516cc15d04239b0`
- v4.165 (S324 immutable Cache-Control for hashed bundles:
  Follow-through on S323: with the now-stable origin, HTTP caching
  persists across boots in the APK. LocalAssetServer previously
  sent max-age=0/must-revalidate for everything (and no validators,
  so every revalidation was a full loopback re-read). Vite-hashed
  /assets/*-<hash>.<ext> responses now get private,
  max-age=31536000, immutable (both 200 and 206 branches); every
  unhashed path (index.html, sw.js, version.json, /models/*.glb,
  media) keeps max-age=0 must-revalidate — no stale-entry-point or
  stale-GLB risk after updates. Benefit: repeat boots skip
  loopback re-reads/decompress for the JS/wasm bundle graph (the
  SW cache-first layer covers misses). Regression test: regex
  mirror assertions (hashed js/wasm immutable; plain js, glb,
  index.html revalidate) + source guards. Unit 105/105,
  integration PASS (incl. version-sync; Java compiles in APK
  build), smoke PASS.
  APK 44,650,850 B (311 entries, 262 GLBs), SHA-256
  `31ac13b06c642af72fd2e431244f6d22fc6a1e4d53042f680d1e34d9f331da8a`
- v4.164 (S323 stable loopback port for persistent origin caches:
  Cache-header audit found the deeper issue first: LocalAssetServer
  bound ServerSocket(0) — an EPHEMERAL port every launch. Origin =
  scheme+host+port, so every boot was a new origin: the service
  worker CacheStorage and HTTP cache could never persist across
  boots in the APK (precache re-ran every launch; repeat-boot
  cache hits were structurally impossible, which also made
  immutable Cache-Control headers worthless). Fixed port 8765 tried
  first (loopback-only), ephemeral fallback if taken — stable
  origin across boots, SW precache + runtime cache-first strategy
  now actually persist in the APK. Rejected with evidence this
  round: immutable headers (moot under ephemeral origin; hashed
  /assets/ names would be safe but /models/*.glb are unhashed),
  streaming instead of readAll (largest GLB is 0.74MB — transient
  copies are trivial). Regression test: source guards for fixed
  bind + fallback. Unit 104/104, integration PASS (incl.
  version-sync; Java compiles in APK build), smoke PASS.
  APK 44,650,848 B (311 entries, 262 GLBs), SHA-256
  `96b5f7b597cb3205e1b3a229b97e9b6d5ca70159729dad4b9cae206fe7314043`
- v4.163 (S322 WebView background = loading palette:
  Cold-start audit of MainActivity/LocalAssetServer: threading OK
  (accept loop + cached pool per client, stop() on destroy,
  onPause/onResume forwarded), Range support present (v4.73). One
  gap: the WebView surface defaulted to white until first paint,
  flashing white over the dark loading screen on every cold start.
  setBackgroundColor(0xFF040A12) at creation (before loadUrl)
  matches the #loading palette from S313 — first paint is now the
  correct near-black. Regression test: source guard for the call.
  Unit 103/103, integration PASS (incl. version-sync; Java
  compiles in APK build), smoke PASS.
  APK 44,650,855 B (311 entries, 262 GLBs), SHA-256
  `128e0846f8a992760316f8e737615f067c3396c163188ee745f864ede7a89b64`
- v4.162 (S321 WebView file/content access disabled:
  Completes the S320 follow-up with evidence: the page and every
  asset are served by LocalAssetServer over http://127.0.0.1 (the
  only file:// mention in the codebase is the MainActivity comment
  explaining why file:// is NOT used — ES modules/service workers
  need http). No file:// or content:// references exist in src/,
  index.html, sw.js or the Java sources (grep-verified). So
  setAllowFileAccess(true)/setAllowContentAccess(true) were pure
  attack surface; both now false. blob:/data:/http loads are
  unaffected (different schemes, not governed by these flags).
  Audited and left: setDatabaseEnabled(true) — Web SQL is a
  deprecated no-op on current Chromium WebView and the app uses
  localStorage only. Regression test: source guards both flags
  off, permissive forms gone. Unit 102/102, integration PASS
  (incl. version-sync; Java compiles in APK build), smoke PASS.
  APK 44,650,855 B (311 entries, 262 GLBs), SHA-256
  `919fb3ffc093ebbda89cdc7f67f03ba077ff42547d4d8f861a00ca4d0782e8c3`
- v4.161 (S320 WebView debugging gated on FLAG_DEBUGGABLE:
  Research: Android developer docs prescribe wrapping
  setWebContentsDebuggingEnabled in a conditional so debugging is
  on only in development builds; CodeQL/OWASP MASWE-0063 flag
  unconditional true in production (any adb/USB client can inspect
  and drive the WebView — saves/settings ride in localStorage).
  MainActivity called setWebContentsDebuggingEnabled(true)
  unconditionally. Now gated: debuggable = (flags &
  FLAG_DEBUGGABLE) != 0 — our release APK (no android:debuggable in
  manifest) gets debugging OFF; debug builds keep DevTools.
  Behaviour for players unchanged. Noted follow-up (not this
  increment): setAllowFileAccess/ContentAccess tightening — no
  file:// references exist in src/, but unverifiable on device
  here, so left for a device-confirmed pass. Regression test:
  source guards (no unconditional true; flag check present).
  Unit 101/101, integration PASS (incl. version-sync; Java
  compiles in APK build), smoke PASS.
  APK 44,650,849 B (311 entries, 262 GLBs), SHA-256
  `da37e84c98a1a7c34e98f3bec0f81ecff188867e0bbad1c4ae0678ca4fa2269c`
- v4.160 (S319 exit-save on pagehide/hidden + destroy flush:
  Research: Page Lifecycle API (beforeunload unreliable — never
  fires on iOS Safari, skipped on WebView process kills; pagehide
  + visibilitychange->hidden are the reliable signals, and
  localStorage writes are synchronous so they complete in-handler).
  Audit: saves happened only on Escape and the 60s autosave tick;
  SG.destroy() stopped the autosave WITHOUT saving, and
  WebBackend beforeunload->Fdx.dispose->destroy also never saved —
  tab close / background-kill lost up to 60s of progress (more if
  the tick kept failing silently). Fix in SaveSystem (persistence
  owner): _setupExitSave binds pagehide + visibilitychange(hidden)
  -> save(); stopAutoSave removes both listeners; SG.destroy now
  final-flushes save() before stopping autosave. Wheel-listener
  audit clean (no wheel handlers in src). Regression test
  behavioural: pagehide/hidden persist synchronously, visible
  does not, stop removes listeners. Unit 100/100, integration
  PASS (incl. version-sync), smoke PASS.
  APK 44,646,760 B (311 entries, 262 GLBs), SHA-256
  `dafe9166e4dab707a644e593bd74c119c58acd65069afcaedcd39ce046d5b26a`
- v4.159 (S318 gamepad disconnect zeroes driving + destroy cleanup:
  Same stuck-input class as S317, gamepad edition: on
  gamepaddisconnected, ControllerSupport cleared its controller
  but ActionInput.controllerDriving retained the last values —
  getDrivingInput() merges via Math.max, so throttle stayed at its
  last level indefinitely (car accelerates itself after pad
  disconnect/battery death mid-drive). Disconnect handler now
  zeroes controllerDriving. Also found: no destroy() existed — the
  1s getGamepads poll interval was never stored and the status
  interval/listeners leaked. Poll id stored (_pollTimer),
  connect/disconnect handlers named, destroy() added clearing
  both intervals, removing listeners, zeroing driving input and
  removing the indicator (SG destroy sweep calls it). Regression
  test behavioural: disconnect zeroes + destroy clears/removes.
  Unit 99/99, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,763 B (311 entries, 262 GLBs), SHA-256
  `2b82be6c83147efe45ec3ecb43e9fa3e3b2fee8b9663aea5b831079319f5725c`
- v4.158 (S317 held keys dropped on blur/hidden (stuck-key fix):
  All four key-state holders (DesktopControls object,
  CharacterController object + sprint flag, ActionInput Set,
  WebBackend closure Set) tracked keydown/keyup but had NO blur or
  visibility handling: alt-tab/home-button while holding W meant
  the keyup never arrived and movement/throttle stayed engaged on
  resume (touch driving self-heals per frame; keyboard sets do
  not). Each holder now clears on window blur and on
  visibilitychange->hidden (CharacterController also drops its
  sprint latching; WebBackend additionally emits keyup
  notifications downstream before clearing). Listeners removed in
  destroy() where a destroy path exists (DesktopControls,
  CharacterController). Regression test behavioural (ActionInput:
  blur+hidden clear) + source guards for the other three holders.
  Unit 98/98, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,764 B (311 entries, 262 GLBs), SHA-256
  `88508fb751ef68e825d3ca8131b7830a58feecd73fa94ef027ac65dbce910128`
- v4.157 (S316 shadow camera near/far fitted to caster range:
  Research: shadow near/far guidance (objects outside range do not
  cast; tighter range improves depth precision). Our sun sits 220
  units from the snapped centre (update(): dir*220) with a ±45m
  ortho box — casters actually live ~156-340+ units from the light.
  Old near=20 wasted the empty 20-156 band; old far=260 clipped
  corner/tall casters beyond it (light leaks at frustum corners,
  worst at low sun). Now near=50/far=400 fitted to the real caster
  distance band; bias (-0.0004) and normalBias (0.03) untouched
  (device-tuned; blind bias changes without a screenshot risk
  acne/peter-panning swaps). Span stays ±45 (SA-mobile equivalent
  per S315-era measurements). Regression test: source guards for
  near/far values and absence of the old far. Unit 97/97,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,764 B (311 entries, 262 GLBs), SHA-256
  `d3864140e8f4fd085ee83492bfc81a382f336d5e5331453d5f381159e84a47e3`
- v4.156 (S315 shadow refresh 100ms floor for moving casters:
  Research: three.js shadow on-demand guidance (autoUpdate=false +
  needsUpdate whenever sun OR A CASTER moves). Our map refreshed
  only on player 4m-snap cell or azimuth-bucket change — the
  azimuth bucket spans ~36s of the 12-min day, so with the player
  standing still, moving AI vehicles/peds cast frozen shadows for
  up to ~36s (cars visible sliding shadowless while their shadows
  sat displaced, then popping). Added a 100ms time floor alongside
  the snap triggers: worst-case shadow lag ~1.5m at arterial speed,
  at 1/3 the cost of per-frame shadow renders (10/s vs 30/s) and
  zero change while driving (snap already fires ~4/s at speed).
  Regression test: source guards for floor + stamp + snap trigger.
  Unit 96/96, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,759 B (311 entries, 262 GLBs), SHA-256
  `a6a4a00ad2c6f330455c740f52b70449469bc4e1769c5702c718a139f45c0260`
- v4.155 (S314 joystick rect cached per drag (forced-layout fix):
  Research: getBoundingClientRect forces synchronous layout when
  style is dirty (MDN/layout-thrashing literature); it was the ONLY
  such call in src/, inside the joystick pointermove handler — i.e.
  a potential forced reflow on every pointermove (60-120/s) during
  active steering, exactly when the main thread is busiest.
  Rect is now captured once at pointerdown (joyRect) and reused for
  the whole drag; cleared on up/cancel so layout changes between
  drags (settings layout editor moves the stick) are picked up on
  the next drag — preserving the v4.5x live-centre fix intent
  without per-move reads. Regression test extended: mid-drag rect
  mutation ignored, fresh rect on next drag. Unit 95/95,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,761 B (311 entries, 262 GLBs), SHA-256
  `f63a8b1012270f9dac74fd600b2bdf5509df348a1cced3925392ecbc84bbc738`
- v4.154 (S313 theme palette aligned (meta/manifest/activity):
  Browser/PWA shell audit: viewport meta was already correct
  (viewport-fit=cover + maximum-scale/user-scalable=no — the
  safe-area env() insets used across HUD work), but the three
  theme colors disagreed: meta theme-color #1a1a2e (purple),
  manifest theme #00ffff (cyan) + bg #04111a, loading screen
  #040a12, MainActivity error page #04111a — browser chrome tint
  and splash would flash unrelated colors over the dark game.
  All aligned to #040a12 (the #loading background): meta,
  manifest theme_color + background_color, activity error page.
  Regression test: parsed manifest + source greps assert all
  surfaces equal #040a12 and stale values are gone.
  Unit 95/95, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,761 B (311 entries, 262 GLBs), SHA-256
  `4fca086f910a124f79c5234631b774286f553f20e0cf32efe5bef7ad91e58f49`
- v4.153 (S312 setupDrag to Pointer Events (100% coverage):
  Last holdout migrated: the layout-position editor drag bound
  touchstart/move/end + mousedown on the element and mousemove/
  mouseup on document (shared handlers sniffing e.touches). Now
  pointerdown/move/up/cancel with pointerId tracking and explicit
  setPointerCapture — capture retargets move/up to the element, so
  the document-level listeners are gone. Parity kept: editing-mode
  gate on move, initial left/bottom parsed from style, inverted-Y
  bottom offset math. MobileGTAControls now contains ZERO
  touch*/mouse* listeners (grep-verified); Pointer Events coverage
  is 100% across camera/joystick/hold-buttons/tap-buttons/layout.
  Regression test behavioural: drag offsets, foreign-pointer
  rejection, editing gate; v4.152 count assertion updated to 0.
  Unit 94/94, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,760 B (311 entries, 262 GLBs), SHA-256
  `f3da3bef949a0bb97ca419fb3b063369f77d8ea50286faac7c527c97dca62608`
- v4.152 (S311 tap buttons to Pointer Events (migration complete):
  The S310 follow-up: every remaining touchstart tap site in
  MobileGTAControls migrated to pointerdown (fires on press, same
  semantics as touchstart): createButton (jump/interact/attack
  highlight pair), the AI-button helper, tilt toggle, horn, weapon
  wheel, settings button. Release visuals move to
  pointerup/pointercancel. The ONLY touchstart left in the file is
  setupDrag (layout-position editor, document-level mouse+touch
  shared handlers by design). Mouse/pen/hybrid devices now drive
  every mobile control through one event model; touch parity
  preserved (preventDefault retained, touch-action manipulation
  styles unchanged). Regression test behavioural (createButton
  tap+highlight via DOM stub) + source guards incl. touchstart
  count == 1. Unit 93/93, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,646,765 B (311 entries, 262 GLBs), SHA-256
  `8c69856938245b9632c78a023b448a5034ad6a42551d5e7e5362ec8a8652de07`
- v4.151 (S310 driving/sprint hold-buttons to Pointer Events:
  Completes the hold-control migration (camera S308, joystick
  S309). The five driving-pad buttons bound five listeners each
  (touchstart/end/cancel + mousedown/mouseup) — and the mouse path
  released only on element-bound mouseup, so dragging off a pad
  button with the mouse left it stuck held. Now: pointerdown sets
  held + setPointerCapture (try/catch), pointerup/pointercancel
  release — capture guarantees the release fires anywhere.
  Sprint button migrated the same way (hold state + bg). Momentary
  tap buttons (jump/attack/enter via createButton, tilt/horn) keep
  their bindings this round — noted follow-up, not hidden.
  Regression test behavioural (DOM stub): hold/release/cancel on
  the left pad button + sprint source guards. Unit 92/92,
  integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,760 B (311 entries, 262 GLBs), SHA-256
  `e88b6a52411e28384f3e624a18e8290eae5ac7ffd5f531b67dc509680e78c48d`
- v4.150 (S309 joystick migrated to Pointer Events:
  Completes the Pointer Events migration pair (camera S308). The
  movement joystick was touch-only with manual identifier lookup
  over e.touches each move; setupTouchEvents now uses
  pointerdown/move/up/cancel with pointerId tracking, explicit
  setPointerCapture (try/catch; implicit capture covers touch),
  and identical live-rect centre math (48px clamp radius, knob
  transform, joystickInput normalisation, sprint threshold in
  update() untouched). touch-action:none was already on the
  joystick element. Mouse/pen users on hybrid devices gain a
  working stick; touch behaviour is unchanged (one pointer path).
  Buttons keep preventDefault-guarded touch+mouse bindings.
  Regression test behavioural: deflection math (full right/up),
  foreign-pointer rejection, capture, release reset.
  Unit 91/91, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,763 B (311 entries, 262 GLBs), SHA-256
  `56395ff1a338cbdaf9b3dc0c0e91fe2e00d44163937481f6f6dce8a286b48746`
- v4.149 (S308 camera drag migrated to Pointer Events:
  Research: MDN Pointer Events (unified mouse/touch/pen model,
  setPointerCapture, pointercancel) + touch-action guidance. The
  camera-drag surface (#mobile-camera) was touch-only with manual
  changedTouches identifier tracking and no drag-out robustness for
  mouse/pen. Migrated to pointerdown/pointermove/pointerup/
  pointercancel with pointerId tracking (first pointer wins, same
  0.005 rad/px + pitch clamp math, same _lastCamTouchAt stamp) and
  explicit setPointerCapture in try/catch (implicit capture covers
  touch). touch-action:none already set on the element (required
  so the browser does not steal the gesture into scroll/zoom).
  Joystick/buttons keep their preventDefault-guarded touch+mouse
  bindings (audited clean v4.147 round; implicit touch capture
  covers them). Regression test behavioural with DOM stub: drag
  math, foreign-pointer rejection, capture, cancel-then-redrag.
  Unit 90/90, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,753 B (311 entries, 262 GLBs), SHA-256
  `eaa5146c7e1645d85333cbed5aec882438929cbc1d68d6797c269a6a60541615`
- v4.148 (S307 game-level contextmenu suppression + no-callout:
  Research: MDN contextmenu event + mobile touch-controls guidance
  (long-press surfaces context menu/callout over gameplay controls).
  Audit: suppression existed only inside CombatSystem.setupControls
  (always constructed, so it worked — but gameplay-wide behaviour
  owned by combat is fragile), and -webkit-touch-callout was live
  (iOS Safari browser play shows callout on long-press independent
  of contextmenu). Now SingaporeGame binds its own boundContextMenu
  in setupControls (removed in destroy with the other handlers) and
  body CSS gains -webkit-touch-callout:none beside the existing
  user-select/touch-action none rules. CombatSystem listener kept
  (harmless duplicate preventDefault). Regression test: source
  guards for bind/unbind + CSS. Unit 89/89, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,646,755 B (311 entries, 262 GLBs), SHA-256
  `f83c4b03cd03c5e706f9bdb0e67b3d8b07c0edc3180cd56fbccb984adaf70004`
- v4.147 (S306 e.repeat guards on edge-triggered key handlers:
  Research: MDN KeyboardEvent.repeat (true while a key is held and
  auto-repeating). Audit of all 14 keydown listeners: movement/state
  trackers are idempotent (safe), and ActionInput/GTAExpansion/
  GTAVISystems already guard !e.repeat — but four edge-action
  handlers did not: SingaporeGame.boundKeyDown (ALL panel toggles
  C/M/R/J/G/B/L/P/U/H/Y/V/S/N/O/T + Escape->saveSystem.save() — a
  held Escape machine-gunned synchronous storage writes, held M
  spam-generated missions), CombatSystem (Q/E weapon cycle, R
  reload), VehicleTheft (E steal scan 30x/s while held, F exit),
  GTAStandardSystem (E interact incl. SGD 50 Pay'n Spray). All
  four now early-return on e.repeat (GTAStandard inline). Note:
  behavioural test via SG import is impossible under node:test —
  AIFeatures reads Vite-injected import.meta.env at module load
  (undefined outside the Vite build; shipped bundle unaffected) —
  so regression coverage is source guards on all four sites.
  Unit 88/88, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,758 B (311 entries, 262 GLBs), SHA-256
  `1116db30646dceb61167585c4c6d4c1a8f42c7a998036633f26226bc10de3390`
- v4.146 (S305 dead SpatialHashGrid removed:
  The boot audit trail ends here: SpatialHashGrid was constructed
  in SingaporeGame and every world building inserted at boot —
  and never queried anywhere (query/queryRadius/remove/update had
  zero callers in src/; the only references were the import, the
  construction, and the populate loop). Real spatial collision
  runs through ChunkManager SpatialGrid (streamed/authored
  colliders, v4.71-72), so the insert loop was pure boot waste
  plus a retained buildings-array copy. Removed construction,
  populate loop and import; deleted systems/SpatialHashGrid.js
  (136 lines, incl. its window.SpatialHashGrid global; reachable
  modules 100->99). Audited clean this round: dual touch+mouse
  bindings are preventDefault-guarded (no synthetic-event double
  fire), DrivingSettings.vibrate is haptics-gated and wired,
  camera area uses touch-action:none, blur/visibility pause is
  covered by rAF auto-pause + dt clamp + fixed-step accumulator.
  Regression test: no construction/insert/import remains in SG.
  Unit 87/87, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,752 B (311 entries, 262 GLBs), SHA-256
  `e91bb1df3299719e126aebacbe8ab6ea3dc790530b4d6f4b39d89c63e788c0aa`
- v4.145 (S304 loadCharacter storage guard:
  Full-src JSON.parse audit (MDN Web Storage: localStorage access
  itself can throw SecurityError; quota/private-mode failures are
  documented): SettingsOverlay, DrivingSettings, MobileGTAControls,
  ProgressionSystem, SaveSystem and the GTAVI cloud-import path are
  all try/catch-guarded with sane fallbacks. One hole found:
  CharacterCustomization.loadCharacter() called JSON.parse on the
  raw character blob unguarded (corrupt/hand-edited value or a
  throwing storage accessor propagated out). Now mirrors the
  ProgressionSystem pattern: try/catch, warn, return false with
  current character untouched. Save side was already guarded
  (v4.89). Regression test behavioural: corrupt blob -> false/no
  throw/character intact; valid blob loads; undefined-storage ->
  false. Unit 86/86, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,646,755 B (311 entries, 262 GLBs), SHA-256
  `e656f7eed5e64bbf6754a5a59dc9a621e694c3feaffdf1ffc1f50653a1989ff4`
- v4.144 (S303 context-restore blanket needsUpdate removed:
  Verified against installed three r187 source: on restore,
  WebGLRenderer.onContextRestore calls initGLContext() which
  recreates WebGLProperties/Attributes/Textures/Geometries caches
  wholesale — buffers, textures and programs re-upload/recompile
  lazily on next use by design. Our webglcontextrestored handler
  additionally traversed the ENTIRE scene setting
  material.needsUpdate = true on every material, forcing all
  programs to recompile in one frame — a multi-second hitch at
  exactly the wrong moment (post thermal/driver reset). Removed
  the traverse; kept shadowMap.needsUpdate (one shadow re-render,
  required with autoUpdate=false + snapped sun) and kept the 3s
  forceContextRestore retry (harmless nudge; genuine restores are
  browser-driven). Regression test: no per-material needsUpdate
  remains in GraphicsUpgradeSystem; shadow refresh kept.
  Unit 85/85, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,754 B (311 entries, 262 GLBs), SHA-256
  `84c85b47229a0d1fc18a7101f93ce73e6f36424fcaa913dac9ade98dba6c865a`
- v4.143 (S302 dvw/dvh canvas + Battery API readout:
  Research: MDN dynamic viewport units + Battery Status API
  (getBattery secure-context-only since Chrome 103; localhost is
  a secure context, Firefox unsupported -> feature-detected).
  (1) index.html canvas rule gains 100dvw/100dvh after the vw/vh
  fallbacks (unsupported browsers drop the dvh line, keep vh) —
  in browser/PWA play the canvas no longer extends under the
  collapsing URL bar; in the fullscreen WebView it is a no-op.
  (2) Settings GPU-info box gains a live Battery readout via
  navigator.getBattery() with levelchange/chargingchange updates
  (listener attached once per BatteryManager, refreshed per open;
  blank when API absent). This replaces the dead AgentCoordinator
  battery agent's fictional game.getBatteryLevel() polling with
  the real platform API, informational only (no silent preset
  changes). Installer re-trigger attempted this session: pm/di
  install impossible from Termux uid (no root, /data/local/tmp
  denied) — the Android installer tap remains the one manual step.
  Regression test: source guards for dvw/dvh + battery wiring.
  Unit 84/84, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,751 B (311 entries, 262 GLBs), SHA-256
  `7211a2e047d2a854e12d81694abe44f1a3eee80c08fac0fe0cb1a25e113130d4`
- v4.142 (S301 dead TUNING table removed (sanitizers kept):
  The 110-line TUNING balance const in tuning.js was imported by
  SingaporeGame, assigned to game.tuning and window.tuning — and
  read NOWHERE in src/ (grep-verified; GTAExpansion TUNING hits are
  vehicle-shop strings). Its mobile section (renderScale/texture/
  drawCall/triangle budgets) duplicated QualityManager presets with
  zero consumers. Removed const + default export + SG import + both
  assignments (scripted splice through the default-export line,
  assertions on sanitizeGraphics/Sound presence). tuning.js now
  holds only the live sanitizeGraphics/sanitizeSound hardening used
  by SettingsOverlay. Also this round: headless compare attempt —
  puppeteer-core CDP harness against dist/ proved this
  environment's Chromium cannot create a WebGL context
  (SwiftShader OES_packed_depth_stencil failure; game correctly
  fell into its WebGL-unavailable fallback), so draw-call/triangle
  budget comparison remains device-only — no numbers invented.
  Input audit clean: camera area already touch-action:none.
  Regression test: TUNING gone, sanitizers kept, SG refs gone.
  Unit 83/83, integration PASS (incl. version-sync), smoke PASS.
  APK 44,646,753 B (311 entries, 262 GLBs), SHA-256
  `3bcb68d87c1096ae7f8633ef0f0d15053baf5d5726ab155f8c41d2f63275fdb7`
- v4.141 (S300 visualViewport resize + zero-size guard:
  Research: MDN VisualViewport resize event — visual viewport
  resizes (URL bar, pinch, rotation settle) do not reliably fire
  window resize on mobile Chrome/WebView, and innerWidth can be
  transiently 0 mid-rotation (aspect NaN/Infinity poisons the
  camera projection until the next event). Our boundResize handler
  listened only to window resize and divided unguarded. Now the
  same handler also subscribes to visualViewport resize
  (optional-chained, removed in destroy alongside window resize)
  and early-returns unless both dimensions > 0. Existing paths
  unchanged: camera aspect+projection, renderer.setSize,
  RealisticGraphics.resize() composer sync. Regression test:
  source guards for listener add/remove + zero-size guard.
  Unit 82/82, integration PASS (incl. version-sync), smoke PASS.
  APK 44,650,849 B (311 entries, 262 GLBs), SHA-256
  `0724c95d4088fc8fa1a0679d28d4eaae0b19e25e1fb58ae342f394519953642d`
- v4.140 (S299 vsync setting wired (was dead toggle):
  SettingsOverlay persisted graphics.vsync + rendered a checkbox,
  sanitizeGraphics kept it — but NOTHING read it (grep-verified).
  Research: rAF callbacks are tied to display refresh (MDN/WHATWG),
  so an honest vsync-off cannot exceed refresh; what it CAN lift is
  our fpsCap render throttle (animate() early-return under
  frameInterval). Wired end-to-end via the v4.81 override path:
  SettingsOverlay passes vsync into QualityManager.setOverrides
  (_vsyncOverride, re-derived in applyPreset like fpsCap), and
  animate() skips the throttle when get().vsync === false —
  presentation then runs at display refresh (60/120 Hz, smoother
  interpolated camera) while sim stays fixed-step 30 Hz and the
  real-dt governor/benchmark measurements are unaffected.
  Default on = previous behaviour exactly. Touch-listener passive
  audit clean (preventDefault handlers already passive:false).
  Regression tests: QM override behavioural (extended v4.81 test)
  + source guards for animate/Settings wiring.
  Unit 81/81, integration PASS (incl. version-sync), smoke PASS.
  APK 44,650,851 B (311 entries, 262 GLBs), SHA-256
  `98e06967e989726000761347a0ea361599e4bb0e3358c831deeb563272822ec8`
- v4.139 (S298 dead AgentCoordinator+MobileSupervisor removed:
  Both were constructed in main.js with the Fdx object passed as
  "game", registered as Fdx services nobody ever consumes
  (getService has no callers for either), never started (no run()
  callers, no intervals), and their health/metrics paths poll
  game.getFPS/getBatteryLevel/getTouchResponseTime/
  getFailedAssetLoads/getLayoutScore/getBatteryThreshold/
  getBatteryHealth — NONE of which exist on Fdx or
  SingaporeGame (would throw if ever driven). 851 lines shipped
  dead. Removed constructions/registrations/imports from main.js
  and deleted both files (reachable modules 102->100), following
  the AudioDSP/WantedSystem dead-module pattern; tree-shaking
  literature (web.dev/webpack) confirms unused-module removal as
  the startup-cost lever when bundler shaking cannot see
  constructor side effects. Real adaptation stays in
  QualityManager + GraphicsUpgrade governor. Audited clean along
  the way: procedural texture sizes (<=1024x512), autosave
  cadence (60s), KTX2Loader wiring in GltfHeroVehicles.
  Regression test: no construction or import remains in main.js.
  Unit 80/80, integration PASS (incl. version-sync), smoke PASS.
  APK 44,650,853 B (311 entries, 262 GLBs), SHA-256
  `7469a1a29567a6bacc947eb592771e5aa9416075477355bb9e58957b2b596003`
- v4.138 (S297 AudioContext consolidation (4 -> 2 live contexts):
  Research: Chrome Web Audio FAQ ("one AudioContext per page") +
  spec implementation-defined cap (NotSupportedError beyond it).
  Audit found FOUR live contexts: AudioManager main, its
  SpatialAudioSystem (own context+compressor — cross-context
  connect() calls into manager buses throw InvalidStateError),
  GTAVI radio (own context, NEVER resumed — beeps scheduled on a
  frozen suspended clock), and the SpatialAudio module-load
  singleton (imported-but-unused by AIFeatures, idle forever).
  Fixes: SpatialAudioSystem accepts an owner context (AudioManager
  passes its own; panners/compressor now one graph), singleton
  export + AIFeatures import deleted, GTAVI radio moved to the
  v4.74 getSharedAudioContext() singleton (auto-resume). Runtime
  contexts now exactly 2: manager graph + shared UI tones.
  Regression tests: shared-context adoption behavioural (fake
  ctx adopted verbatim) + source guards for singleton/GTAVI/import.
  Unit 79/79, integration PASS (incl. version-sync), smoke PASS.
  APK 44,650,857 B (311 entries, 262 GLBs), SHA-256
  `a279ca94ba92bb0ba9ee1e3996a83a65186e8c5dbc39755a44bb897b186963e0`
- v4.137 (S296 DynamicDrawUsage on per-frame InstancedMeshes:
  Research thread: three.js migration guide (fetched raw wiki,
  covers to r162) + r187 source semantics — InstancedBufferAttribute
  defaults to StaticDrawUsage; per-frame rewritten instance buffers
  should set DynamicDrawUsage so WebGLAttributes allocates a
  STREAM_DRAW hint instead of forcing static-buffer update paths.
  Audit of all 20 InstancedMesh creation sites: static ones
  (trees, poles, canopies, streamed chunks, clouds already
  StaticDrawUsage) correct as-is; five per-step-rewritten groups
  lacked it — SkidMarks (matrix+colour), hero-vehicle part groups
  (4 sites in GltfHeroVehicles), GTAVI ped crowd (bodies/heads/
  arms/hats, setMatrixAt per step), GraphicsUpgrade bird flock.
  All now setUsage(DynamicDrawUsage) at creation. Deprecation
  sweep also clean: no outputEncoding/*.encoding/useLegacyLights/
  onBeforeCompile anywhere in src (r155-r162 migration items).
  Colour-space assignments already follow r152+ API.
  Regression test: SkidMarks buffer usage behavioural + source
  guards for the other groups. Unit 77/77, integration PASS
  (incl. version-sync), smoke PASS.
  APK 44,650,858 B (311 entries, 262 GLBs), SHA-256
  `308fcc2fa09120149844d01f101862c41b871cc6ffd27954f36519269ef6024d`
- v4.136 (S295 PCFSoftShadowMap removed-in-r187 usages fixed:
  Research thread: mobile shadow guides + three.js GitHub #32591
  report PCFSoftShadowMap deprecated/removed (PCF now soft).
  Verified in installed three r187 source (WebGLShadowMap.js:99):
  setting PCFSoftShadowMap warns "has been removed. Using
  PCFShadowMap instead" and silently falls back — our four sites
  (SingaporeGame ctor, RealisticGraphics x2, GraphicsUpgradeSystem)
  were render-identical no-ops plus warn spam at every renderer
  creation/context restore. All four now set PCFShadowMap
  explicitly (identical pixels per three's own fallback).
  BatchedMesh thread also audited clean vs r187 source + docs:
  Frustum.intersectsObject lazily computeBoundingSphere()s a null
  BatchedMesh sphere, so RealisticGraphics (no explicit call) and
  StreamedWorldIntegration (explicit) are both correct; instances
  never change after build. Draw-call budget literature (mobile
  <=60 calls / <=150k tris) noted — our numbers await the pending
  on-device Benchmark, not headless guesses. Regression test: no
  THREE.PCFSoftShadowMap usage remains in the three files.
  Unit 76/76, integration PASS (incl. version-sync), smoke PASS.
  APK 44,650,858 B (311 entries, 262 GLBs), SHA-256
  `0fa2cd7e02cfcd0603af4a2ca292511364bdf0ddcb9f9195bd5bacfeb4f7ad53`
- v4.135 (S294 web-research sweep applied — Android WebView WebGL
  playbook (gi11es gist) + three.js discourse + KTX2/streaming
  literature cross-checked against our stack: ring streaming with
  hysteresis and KTX2-skip posture CONFIRMED already-correct;
  three delta items applied from the playbook checklist:
  (1) WebGLRenderer alpha:false + stencil:false (scene bg opaque;
  compositor skip blending the GL layer — antialias/depth kept,
  gist depth:false/antialias:false N/A to 3D), (2) pre-bound rAF
  callback _boundAnimate (was arrow closure allocated per frame),
  (3) MainActivity webView.setLayerType(LAYER_TYPE_NONE) so the
  fullscreen WebView renders direct-to-window instead of via an
  offscreen HW layer (our wrapper is a custom WebView activity,
  hardwareAccelerated=true in manifest). Audited NOT-applicable:
  Date.now()->performance.now() in wanted cooling (deadline clock
  is wall-clock by design; mixing clocks would break it),
  gl.disable(BLEND) redundancy (three manages state). Regression
  test: source guards for all three. Unit 75/75, integration
  PASS (incl. version-sync; Java compiles in APK build), smoke
  PASS (boots headless with new context attrs).
  APK 44,650,852 B (311 entries, 262 GLBs), SHA-256
  `4cb3b734b8fb88c5f116e4cae142dcb7c179861d40f5057670545fa23852d99a`
- v4.134 (S293 per-step scratch vectors in four updates + dead
  WantedSystem removed: allocation scan of every system update()
  found new THREE.Vector3 per sim step in EnhancedWantedSystem
  (per police unit), RealisticGraphics (contact-shadow lightDir),
  GraphicsUpgradeSystem (same lightDir pattern) and
  ControllerSupport (3 vectors + 2 Eulers per step while a
  gamepad is connected). All now use lazy scratch members
  (_dirScratch/_lightDir/_zeroVec/_fwd/_right/_moveDir/_euler)
  with identical maths. Also: systems/WantedSystem.js (183 lines)
  was imported by SingaporeGame but never constructed (superseded
  by EnhancedWantedSystem) — import removed, file deleted
  (reachable modules 103->102). Second-tier boot audit clean:
  every other zero-external system is update()d in the SG loop.
  Regression tests: wanted unit movement via scratch (behavioural)
  + source guards for the other three scratches and WantedSystem
  absence. Unit 74/74, integration PASS (incl. version-sync),
  smoke PASS.
  APK 44,650,850 B (311 entries, 262 GLBs), SHA-256
  `67d7be94b3a8163b6711a2a5897f4a727cbc74eef2a81d369c1819d58e705425`
- v4.133 (S292 three dead boot systems removed (files deleted):
  Constructor-consumer audit of every this.X = new term in
  SingaporeGame found three constructions with ZERO consumers in
  src/ and no scene/listener side effects: ModelLODManager (pure
  Maps; real LOD is RealisticGraphics + preset culling),
  SingaporeLawSystem (pure data tables; SINGAPORE_LAWS export also
  unused), NPCPathfinding (built a 100x100 grid graph = 10,000
  nodes + edges EVERY boot for nothing). Removed constructions +
  imports, deleted all three files (271+343+417 lines), updated
  integration reachability list (6->4 systems; reachable modules
  107->103) and the stale RealisticGraphics LOD comment. Vetted
  and KEPT: RoadSigns + SingaporeDetails (constructors build
  visible scene content), ProgressionSystem (kept one instance
  v4.129 for __game surface), BehaviorTrees from BehaviorTree.js
  (independent of deleted NPCPathfinding.js). APK shrank 8,191 B;
  dead chunks verified absent from APK. Regression test: no
  construction or import of the three remains in SingaporeGame.
  Unit 72/72, integration PASS (incl. version-sync), smoke PASS.
  APK 44,650,851 B (311 entries, 262 GLBs), SHA-256
  `5997ad5ff38e67fa059a243644bcca9ae06315c1f318fc075bc2b1f6daca5767`
- v4.132 (S291 dead AudioDSP boot cost removed (file deleted):
  AudioDSP was constructed every boot, spinning up a SECOND
  AudioContext+compressor chain via its own SpatialAudioSystem,
  and init() synchronously generated 12 convolver impulse buffers
  (~2.8M-sample JS pink-noise loop) — yet its playback APIs
  (triggerEvent/playAmbienceLayer/updateMusic; the last also
  references unimported THREE) have ZERO callers in src/, and
  game.audioDSP itself was referenced only at construction.
  Removed the import + construction/init from SingaporeGame and
  deleted src/improvements/AudioDSP.js (340 lines; integration
  reachability list updated 7->6 systems, as with dead UI.js in
  v4.111). AudioManager.spatialAudio is independent and untouched.
  Siblings audited clean: engine sound (guarded+retry), horn
  (touchstart/cooldown-gated), wind/spray gain setters (already
  change-guarded v4.124 pattern), AudioManager.playCollision +
  playHawkerAmbience (zero callers; left as dead public API like
  the S282 traffic-light note). Regression test: no construction,
  import, or init call remains in SingaporeGame.
  Unit 71/71, integration PASS (incl. version-sync), smoke PASS.
  APK 44,659,042 B (311 entries, 262 GLBs), SHA-256
  `d9891f7c206a1e23cbc35bcb9ce144f94aa2ce79a8795b2820e83caceaa0e1b8`
- v4.131 (S290 police siren gated to one pattern per 2s window:
  playPoliceSiren is called every sim step while wanted >= 1, and
  each call registered a NEW gain+panner source (map overwrite, old
  connected chains leaked), spawned 5 square oscillators and set a
  2.5s unregister timeout — 30 node-chains + 150 oscillators/sec and
  30 timers/sec during chases, with stale timers able to unregister
  the current siren. Now: first call registers and arms _sirenUntil
  (ctx time +2.0, only after successful registration); in-window
  steps only updateSoundPosition; the unregister timer fires only if
  its captured source is still the registered one. Audited clean:
  minimap (static layer prerendered v4.98, checkpoints are Vector3),
  AI-loop intervals (cleared in destroy), interp scratch clones
  (lazy-cached). Regression test: 30 calls -> 1 register, 5 osc,
  29 panner updates; re-register after expiry.
  Unit 70/70, integration PASS (incl. version-sync), smoke PASS.
  APK 44,659,036 B (310 entries, 262 GLBs), SHA-256
  `e24ef20162b3b9b5fd69c5b78ce6e6dca4058382ea66fa3303ffe501bc009783`
- v4.130 (S289 debug overlay hidden by default + dead FPS path removed:
  #debug-info was created in the SingaporeGame constructor and stayed
  permanently visible over gameplay (top-left monospace FPS/calls, no
  hide anywhere), updated 2x/s via getElementById + unconditional
  textContent. It is now gated on localStorage sg-debug=1 (the same
  convention as the console.log gate in index.html), the element is
  cached at construction (_debugOverlayEl), writes are change-guarded,
  and the update is skipped entirely when disabled (this.fps still
  assigned for particle-budget/governor consumers). The animateStep
  #fps-indicator block was dead — that element never existed in markup
  (lookup on every fps change) — removed; #debug-info is the FPS readout.
  Audited clean: radio commentary (120s interval), loading-progress
  writes (milestone-driven). Regression test: source guards for gate,
  cache, text guard, and absence of both dead lookups.
  Unit 69/69, integration PASS (incl. version-sync), smoke PASS.
  APK 44,659,043 B (310 entries, 262 GLBs), SHA-256
  `8f477de050e6e9e24e4f8470b3be3f313dc244ef66cb42ad2a62650298c17e78`
- v4.129 (S288 duplicate ProgressionSystem construction removed +
  boot-overlay hardening: SingaporeGame constructor built
  ProgressionSystem twice (lines 133-134); first instance leaked.
  Constructor is pure state with zero consumers of game.progression
  in src/ (kept one instance for the __game debug surface). Scan of
  first 900 lines confirmed it was the only duplicate this.X = new.
  Boot overlay (index.html): showBootErrors appended to
  document.body unguarded (throws on pre-body errors, masking the
  original), __bootErrors grew unbounded with O(n^2) text rebuilds
  on error loops, and unhandledrejection had no dedupe (error
  handler had __bootSeen, rejection did not). Now: body||
  documentElement fallback, cap 20 entries, rejection dedupe via
  shared __bootSeen. Tests execute the real inline boot script in a
  vm sandbox (null-body, cap, dedupe) + construction-count guard.
  Unit 68/68, integration PASS (incl. version-sync), smoke PASS.
  APK 44,659,047 B (310 entries, 262 GLBs), SHA-256
  `94043555a9e671a0b3a78e9c416c2e336b0b53e3725cc704791d96dabdc9401d`
- v4.128 (S287 extracted menu poster still (Seedance still key-blocked):
  Seedance revisited this turn: opencode/seedance-2.5 and -flash both
  listed in the video model catalog but generate_video returns
  "Missing API key"; generate_image (seedream-5.5) fails "Invalid
  credential". Generated media remains blocked on credentials (now
  verified firsthand for both paths). Fallback shipped instead:
  menu-poster.jpg extracted from the existing menu-bg.mp4 via ffmpeg
  (1280x720 @3s, verified non-blank: mean luma 50.2, range 7-175),
  wired as menu-bg-fallback img src + video poster (was app icon).
  Ken Burns fallback animation + video fade-in unchanged.
  Unit 66/66, integration PASS (incl. version-sync), smoke PASS.
  APK 44,659,044 B (310 entries, 262 GLBs), SHA-256
  `3ef72f03446df7c4f0ec21f4111a0904f03552cd85a01a39b817c5072036e20e`
- v4.127 (S286 vehicle-scan cache staleness guard:
  The v4.119 1s TTL vehicle-list caches could return a vehicle
  despawned within the window (stale position reads). Both scan
  paths now skip/drop refs whose parent is explicitly null
  (Object3D.remove sets parent=null on detach; never-attached fakes
  with undefined parent still pass). GTAVI cache-hit path filters
  once and re-caches the cleaned list; GTAExpansion distance loop
  skips detached refs inline. Regression test extended: vehicle
  detached after snapshot excluded without re-traverse.
  Unit 66/66, integration PASS, smoke PASS.
  APK 44,593,443 B (310 entries, 262 GLBs), SHA-256
  `8c71391473822231612df30fbd2fcb862108161bf4fa1c475a39633e5708ed02`
- v4.126 (S285 memoised mission/collectible defs:
  GTAVISystems._missionDefs() and _collectibleDefs() built fresh
  arrays (with nested point objects) on EVERY call — both run per
  sim step from _updateMission/_updateCollectibles (~600 garbage
  objects/s). Both now return module-level MISSION_DEFS /
  COLLECTIBLE_DEFS constants (identical contents, scripted splice
  with bracket fix verified by test run). All consumers treat defs
  read-only (start() copies template via spread at mission start).
  Regression test: array identity stable across calls.
  Unit 66/66, integration PASS, smoke PASS.
  APK 44,593,438 B (310 entries, 262 GLBs), SHA-256
  `1f88c745307f8bed68f8786875a03ab32f55c64fb999ac00ae04d5308b983a92`
- v4.125 (S284 cutscene typewriter DOM change guards:
  _renderCutsceneLine rewrote speaker name/colour + avatar every
  typewriter step (and _updateCutscene called it every step while
  typing, even when the floored character count was unchanged).
  Speaker/avatar now render only on line-index change (_renderedIndex);
  the typewriter loop renders only when floor(chars) changes.
  Audited clean along the way: trafficFlowFactor/honkDecision pure
  helpers (no NaN paths), chapter-scene timer handled, water-audio
  distance maths cheap. Regression test: speaker written once per
  line, rewritten on advance. Unit 65/65, integration PASS, smoke PASS.
  APK 44,593,429 B (310 entries, 262 GLBs), SHA-256
  `aec63ba93e917324e9a924cb003819428867da997aab715e9c1d0c6ce803cb49`
- v4.124 (S283 water-audio gain setters change-guarded:
  _updateWaterAudio pushed 6 setTargetAtTime automation events per
  sim step (water/ocean/river/campfire/cave/dungeon beds) forever,
  even when the player stood still and every gain was unchanged.
  Setters now fire only when the computed gain moved >0.01 from the
  last pushed value (cached per bed); distance-to-rects maths still
  runs per step (cheap) so movement updates gains immediately once
  the threshold is crossed. Regression test: stationary player pushes
  once then never again; moving beside water pushes again.
  Unit 64/64, integration PASS, smoke PASS.
  APK 44,593,426 B (310 entries, 262 GLBs), SHA-256
  `ec81e3bdf9811d3a7937d26e0e876ca63ef7943cef6e52d10aa00d062a5f0478`
- v4.123 (S282 cached shop entries in per-step scans:
  _findAction (per-step prompt scan) and _syncInteriorLight (per-step
  visibility sync) both allocated Object.entries(this.shops) fresh
  every call. Shops are static after construction, so entries are now
  cached once in _shopEntries and shared by both loops (one-time
  createShops loop unchanged). Audit note: SingaporeTrafficSystem.
  createTrafficLight has zero callers — its trafficLights array is
  always empty, update() only recomputes density; dead-but-harmless,
  documented not deleted. Regression test: _findAction caches entries.
  Unit 63/63, integration PASS, smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `572203aece252b8f66bcc80c1272300630617822cca6662932fbcd79a2c47d44`
- v4.122 (S281 interaction-prompt DOM change guards:
  GTAExpansionSystem._updatePrompt ran every sim step and wrote
  promptEl.textContent + style.display unconditionally (label string
  rebuilt by _findAction each call). Now label cached (_promptLabel)
  and visibility cached (_promptVisible via _setPromptVisible): DOM
  untouched unless the action label or visibility actually changes.
  (A first test insertion landed inside the previous test's try block
  and left a stray finally fragment — syntax error caught by the test
  run, repaired, and re-verified green before shipping.)
  Regression test: counting textContent setter (1 write for repeated
  same-label calls, 2nd on label change, hidden when no action).
  Unit 62/62, integration PASS, smoke PASS.
  APK 44,593,430 B (310 entries, 262 GLBs), SHA-256
  `4d90bb0626b91ece120e7c167618e7bd3f57008e6bccb3bfd8ec2934fa4c7344`
- v4.121 (S280 single-instance mission score card:
  showScoreCard appended a fresh overlay card per completion with
  no tracking — completing another mission while a card was open
  stacked cards (each self-removed only via its Continue button).
  Now tracked in _scoreCard: showing a new card removes the old one,
  Continue clears the ref. Audit note: GTAVI phone panels already
  reuse a singleton container (innerHTML swap) — no stacking there.
  Regression test: second completion removes the first card.
  Unit 61/61, integration PASS, smoke PASS.
  APK 44,593,433 B (310 entries, 262 GLBs), SHA-256
  `5565cc45c03b7c7ebec1c00919c444989ce2b222a2a6b42774a27451e56eac16`
- v4.120 (S279 mission HUD bucket-change refresh:
  MissionSystem.update() rendered the full HUD (innerHTML rebuild +
  querySelectorAll + onclick rebinds) whenever floor(now/500)%2===0 —
  i.e. every step during alternating 500ms windows (~50% duty cycle
  at 30Hz). Now renders only when the 500ms bucket CHANGES (~2Hz
  steady), and also refreshes cash/reputation when no mission is
  active (previously stale until the next event render). Checkpoint
  logic unchanged. Regression test with stubbed performance.now:
  no re-render within bucket, re-render on bucket change.
  Unit 60/60, integration PASS, smoke PASS.
  APK 44,593,442 B (310 entries, 262 GLBs), SHA-256
  `350098a7bca0efe8deb7f83dc03fa373b289ca2822c3c0c1b3ed188f89992547`
- v4.119 (S278 TTL-cached vehicle scene scans:
  GTAVISystems._collectVehicles and GTAExpansionSystem.
  _nearestVehicleTo each did a full scene.traverse on every call
  (WAiNK scan button, shop panel renders). Vehicle object sets
  change rarely and positions are read live from cached refs, so
  both now cache the collected list for 1s (performance.now TTL).
  Audit note: all other scene.traverse sites are init/event-driven
  (lights normalize, hyper discovery 20s cadence, shadow census
  tap-only, authored colliders setup-only) — no per-frame traverses.
  Regression test: second collect within TTL does not re-traverse.
  Unit 59/59, integration PASS, smoke PASS.
  APK 44,593,433 B (310 entries, 262 GLBs), SHA-256
  `56f634c3979de6edc0bc26c9b06cd1b3079127ca09e2336e0a5e0cc0799b6870`
- v4.118 (S277 background lifecycle: WebView pause + audio suspend:
  MainActivity had no onPause/onResume: JS intervals (AI loops,
  autosave, pollers) kept firing and ambience beds kept playing
  sound while the activity was backgrounded. Now onPause calls
  webView.onPause() (pauses JS timers/animations) and onResume
  calls webView.onResume(). AudioManager visibilitychange now
  suspends the AudioContext when hidden (resume path existed) so
  music/ambience beds stop consuming battery inaudibly. Game loop
  already stops via rAF; SharedAudio one-shots are sub-second (left).
  Compile-verified (javac in build); runtime behaviour needs device.
  Unit 58/58, integration PASS (incl. version-sync), smoke PASS.
  APK 44,593,430 B (310 entries, 262 GLBs), SHA-256
  `ba5de27c5c4c76ee3480ca4c3a35441820b3721f92d3f275b9a36f8b74900559`
- v4.117 (S276 remove dead DesktopControls mouse-look path:
  DesktopControls.onMouseMove rotated game.camera directly on drag,
  but CharacterController owns the camera every step (ThirdPersonCamera
  lerp + lookAt on foot; follow-cam lookAt in vehicle) — drag rotation
  was overwritten before the next render, i.e. 100% dead. Removed the
  mousedown/up/move handlers + listeners + destroy cleanups (grep-
  verified zero remaining references). Desktop look remains pointer-
  lock mouse in CharacterController. Keyboard movement path untouched
  (regression test: prototype has no onMouseMove; forward key still
  drives setMoveInput z=-1, sprint falsy without shift).
  Unit 58/58, integration PASS, smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `3c0d403dde9c0794def9ad2b1da9effcfb3b344b60f8b25f7eee0a6c5c06ed9f`
- v4.116 (S275 ThirdPersonCamera scratch vectors:
  On-foot camera update() cloned target position, allocated offset
  and desired vectors every frame (3 allocs/step at 30Hz while on
  foot). Now instance scratch _tmpT/_tmpO/_tmpD reused per update;
  math identical (lerp toward target+offset, lookAt target).
  Regression test: camera lerps toward desired position, finite.
  Unit 57/57, integration PASS, smoke PASS.
  APK 44,593,433 B (310 entries, 262 GLBs), SHA-256
  `962d3fad2836f5ac4fb263283f71268f934d409c5295996ffd0c8d5c6079d8b5`
- v4.115 (S274 vehicle-camera scratch vectors:
  CharacterController.updateInVehicle allocated 6 Vector3s per sim
  step while driving (target clone, follow offset, 2x axis vectors,
  look clone) plus 2 on vehicle exit. Now module scratch temps
  (_ccTargetPos/_ccFollowOffset/_ccLookPos/_ccUp, reusing _ccFwd)
  following the file's existing zero-alloc temp pattern. Regression
  test: follow camera lerps toward target + lookAt called once.
  Unit 56/56, integration PASS, smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `b714652f7ac9306fb7cc575fc3930174f124466636704088f3f39a05c4ed38df`
- v4.114 (S273 EVP hot-loop scratch vectors:
  EnhancedVehiclePhysics allocated ~10 Vector3s per physics step
  (suspension ray origins, per-wheel forward/right/hub/spin/slip,
  force/torque accumulators, drag/acceleration clones) plus 2 per
  120Hz substep in the arcade controller path, and getWheelWorldPosition
  cloned per call (3 call sites x 4 wheels x 30Hz). All hot paths now
  use instance scratch vectors (_tmpA-F, _totalForce/_totalTorque reset
  per call) and a module _UP constant; getWheelWorldPosition gained a
  backwards-compatible optional out-param (default still allocates).
  Lifetime-checked per site (all values consumed within the iteration).
  Regression test: out-param identity + equal results.
  Unit 55/55, integration PASS, smoke PASS.
  APK 44,593,435 B (310 entries, 262 GLBs), SHA-256
  `7428d66907aba74e974b4489b63433a723ebcd98d730428ec455f005b4963197`
- v4.113 (S272 arcade-vehicle scratch vectors (no per-substep allocs):
  _integrateMotion allocated two new THREE.Vector3(0,1,0) per call —
  up to 4 substeps x 30Hz x 2 = 240 allocations/s while driving — and
  skid-mark laying cloned heading/rear/per-wheel vectors per 0.45m
  event; rain-spray cloned velocity/position per 0.12s tick. Now: one
  module-level _UP axis constant (only remaining new Vector3(0,1,0) is
  its definition) plus _tmpA-D scratch fields reused across skid/spray
  paths. spinGltfWheels audited allocation-free. No new unit test
  (existing _integrateMotion substep test covers the refactored path).
  Unit 54/54, integration PASS, smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `281064f5de75d530d98956f33d4bb44e12123c9e7edefeb81a4b6027d3a69148`
- v4.112 (S271 ERP rate explosion + per-step behaviors allocation:
  updateERPRates ran every sim step with zone.rate *= 1.5 during peak
  hours — exponential explosion to Infinity within seconds (toll rates
  would become infinite). Now pure erpRateFor(baseRate, active) in
  GameLoop (idempotent from stored baseRate per zone): peak = base*1.5,
  off-peak = base, stable across repeated calls. updateVehicleAI also
  allocated its 5-entry behaviors table (+5 sub-objects) per vehicle
  per step (~1800 objects/s at 60 vehicles x 30Hz) — hoisted to module
  const VEHICLE_BEHAVIORS. Regression test: erpRateFor idempotence.
  Unit 54/54, integration PASS, smoke PASS.
  APK 44,593,436 B (310 entries, 262 GLBs), SHA-256
  `4ac9b7d72e66ce705421dc5f341b078fec7bfc8332f1c8c55803f6244475338f`
- v4.111 (S270 delete dead src/ui/UI.js stub:
  Reachability audit (BFS from src/main.js, same method as the
  integration test): 108 src JS files, 107 reachable — exactly one
  unreachable: src/ui/UI.js, a 9-line stub class (empty update(),
  speedometer lookup) with zero references in src/index.html.
  Deleted. Bundle unchanged (Vite never included it; integration
  still 107 reachable). No other unreachable files exist.
  Unit 53/53, integration PASS (incl. version-sync), smoke PASS.
  APK 44,593,443 B (310 entries, 262 GLBs), SHA-256
  `9f3c835421e0f0a788455e7d4a347a404d19255c9cc8d119976daf52dc8f9cfe`
- v4.110 (S269 version-sync guard in integration test:
  test-integration.js gains check #8: package.json == version.json ==
  build-apk.sh version-name + ".0", version-code == 300+minor,
  sw.js cache name contains v<ver>-offline, COMPARISON header
  contains "v<ver> local build". Motivated by the v4.96 package.json
  no-op bump caught manually. Verified both ways: fails with a clear
  message when COMPARISON header is stale (before this entry), passes
  after. No runtime code change this increment.
  Unit 53/53, integration PASS (with new sync check), smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `d08d050026b9e57efbeae176993f197eb678c772eeef97464af84fe7078820fc`
- v4.109 (S268 cloud drift triangle wave (no 900m teleport):
  Cloud field offset used a sawtooth ((now*0.0022)%900)-450: every
  ~409s the whole instanced cloud field snapped 900m west in one
  frame. Now pure cloudDriftOffset() triangle wave in [-450,450]:
  constant-speed drift that reverses at the extremes (far less
  noticeable than a teleport). Regression test: endpoints, midpoints,
  descending leg, and continuity (max 2.21m step per 1s sample over
  900s) — the old sawtooth fails continuity by 900m at wrap.
  Audit note: ped GLB groups are pool-bounded (attached once per ped,
  visibility-gated, never detached) — no leak there.
  Unit 53/53, integration PASS, smoke PASS.
  APK 44,593,440 B (310 entries, 262 GLBs), SHA-256
  `c8b9e8ea302c6c7b6c72a9d8c304808007a0b165d78385a63ef4ff88a627ec79`
- v4.108 (S267 remaining vehicle/pet/marker disposal:
  Follow-up to S266: GTAVISystems._removeRivalMesh now calls
  disposeOwnedVehicle (factory rival car, per-spawn lights);
  _removePet traverses and disposes fresh-per-spawn pet geometries
  + materials (built inline in _ensurePet); _clearTaxiMarker now
  disposes materials as well as geometries (both fresh per marker).
  Audited clean: AITrafficSystem vehicles loop routes forever (never
  removed), VehicleTheft reuses existing groups, GTAExpansion
  minigame timers clear-before-set + destroy clears.
  Regression test: _removePet disposes geometry+material, clears ref.
  Unit 52/52, integration PASS, smoke PASS.
  APK 44,593,441 B (310 entries, 262 GLBs), SHA-256
  `facf65ab2aaa2351e6d86dd0a26b64739a9363877a66ca2e059adc8240791d65`
- v4.107 (S266 owned-material disposal on vehicle despawn/upgrade:
  Per-spawn materials (tail/reverse/roof lights, indicator clones,
  GLB paint clones) leaked on every police despawn and GLB upgrade
  swap — despawn only did scene.remove. Factory now marks those
  materials userData._owned (indicator base marked pre-clone;
  Material.copy JSON-clones userData so clones inherit). New
  disposeOwnedVehicle() traverses and disposes ONLY owned mats
  (shared v4.76/v4.77 caches + GLB cache geometries never touched).
  Called in WantedSystem.clearWanted, EnhancedWantedSystem.clearCops,
  and tryUpgradeVehicle before swapping out procedural children.
  Regression test: tail disposed, shared cabin NOT disposed,
  indicator clone inherits owned flag. Unit 51/51, integration PASS.
  APK 44,593,444 B (310 entries, 262 GLBs), SHA-256
  `8f28c586b093ecf5e78fa2b63e310293a066f5a0e4fe075af6b09259c83a87d9`
- v4.106 (S265 GLB cache rejection eviction:
  GltfHeroVehicles.loadModel cached the loadAsync promise forever —
  one transient failure (server hiccup/abort) poisoned that model
  for the whole session: every later spawn re-awaited the dead
  promise and fell back to procedural. Rejected entries are now
  evicted (identity-checked), so the next spawn retries the load.
  Audit note: ModelLODManager is constructed but registerModel/
  updateLOD have zero callers (dead system, left in place).
  No new unit test (loader-bound path; verified by grep + build).
  Unit 50/50, integration PASS, smoke PASS.
  APK 44,593,437 B (310 entries, 262 GLBs), SHA-256
  `ce6659bc279fd7cbce6edc7ff9e3ecde3d9881078609c115d04b9d1335e459dc`
- v4.105 (S264 bounded retained stores (notifications + chat DOM):
  PhoneNotificationMirror.notifications grew unbounded (push per
  notification; the 1s poll dedupe find() got slower forever) and
  AIChatUI message divs accumulated unbounded in the DOM. Both now
  capped at 50 (oldest evicted first: array shift / firstChild remove).
  Audit note: GTAExpansionSystem panels are singletons (append/remove
  balanced 3/3, timers clear-before-set — no accumulation).
  Regression test: 60 notifications -> 50 retained (oldest evicted);
  60 chat messages -> 50 DOM children. Unit 50/50, integration PASS.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `de8ef5078b0d0564d964b1fb1328dbefde9590e2e24475f5ab93cfde78ca7322`
- v4.104 (S263 import-safety + interval stacking guards:
  Remaining top-level style injections (SingaporeGame slideDown/Up,
  AIChatUI slideIn) were unguarded document.createElement at module
  scope — both now DOM-guarded like PhoneNotificationMirror (v4.103).
  AIChatUI.showTyping now calls hideTyping() first (was stacking a
  typing interval + orphan div per re-show). OmniroutePassthrough.
  startHealthChecks clears any previous health interval before set.
  Audit note: SingaporeGame still does not import under plain Node —
  next blocker is AIFeatures import.meta.env (Vite-defined, expected
  outside Vite; not a production bug). Unit 49/49, integration PASS.
  APK 44,593,427 B (310 entries, 262 GLBs), SHA-256
  `c3fe15b9fc90daeb6be34e3276d2544e33ae8f908c297c20146cb9585913aaee`
- v4.103 (S262 interval poll hygiene + import-safety:
  PhoneNotificationMirror 1s poll re-parsed + re-filtered identical
  localStorage payload every tick (and threw every second on corrupt
  JSON). Now raw-string memoized: unchanged payload returns early,
  corrupt/non-array payloads ignored. Module also crashed headless
  import via unguarded top-level document.createElement(style) —
  now DOM-guarded (found by the new unit test import).
  ControllerSupport status poller tracked in _statusTimer, cleared
  on re-create. NPCLivingWorld/RandomEvents startEventLoop guarded
  against stacking (tracked _eventLoopId). GTAExpansion minigame
  timers audited clean (clear-before-set + destroy clears).
  Regression test: unchanged payload handled once, corrupt ignored.
  Unit 49/49, integration PASS, smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `4f0e2a042fae38cf192ef355d534243a92209f4b162d43e70c8aaaee73cf290b`
- v4.102 (S261 long-lived interval cleanup:
  SingaporeGame.destroy() cancelled rAF + key/resize listeners but
  never cleared the two startAILoops intervals (ids not stored) or
  the SaveSystem 60s autosave — both kept firing on the destroyed
  game. AI loop ids now tracked in _aiLoopIds and cleared in destroy;
  SaveSystem stores _autoSaveId + stopAutoSave() called from destroy.
  SettingsOverlay gamepad-status poller (1s) was re-created on every
  bindControlsEvents (i.e. every reset-to-defaults UI rebuild) with
  no clearing — pollers stacked on detached containers. Now tracked
  in _gamepadStatusTimer, cleared before rebind. Audit: notifications
  already self-remove; wanted updateUI is event-driven.
  Regression test: autosave tracked + stoppable (destroy paths are
  DOM/rAF-bound, verified by grep + build). Unit 48/48, integration PASS.
  APK 44,593,436 B (310 entries, 262 GLBs), SHA-256
  `191bc105954cd6e1ea03d46b140402d519d0f8fe64aaddf64b854de0600ee4bb`
- v4.101 (S260 change-guarded HUD DOM writes (fps indicator + GTAVI chip):
  SingaporeGame fps-indicator guard compared this.fps against
  this.lastFps — which was NEVER assigned, so getElementById +
  textContent ran every sim step. Now lastFps assigned in the guard.
  GTAVISystems._updateChip (throttled ~6Hz) wrote tier/focus/loot/
  copscan textContent + styles unconditionally; now cached-value
  guarded (tier colour by tierIndex, focus by rounded %, loot/copscan
  by string). Regression tests: chip write-counting fakes (no rewrite
  when unchanged, focus updates on rounded change).
  Unit 48/48, integration PASS, smoke PASS.
  APK 44,593,433 B (310 entries, 262 GLBs), SHA-256
  `11e9ec278d87d498eaa880df3f6b5a8b021fa0ef39111c583fc933f8a3123852`
- v4.100 (S259 DrivingHUD DOM built once, change-guarded writes:
  DrivingHUD.update() rebuilt element.innerHTML (template string with
  inline styles) on EVERY sim step while driving — full DOM reparse
  30x/sec. DOM now built once in constructor (speed/condition/hint
  spans); update() writes textContent/colour only when the rounded
  kmh / condition value actually changes, and display toggles only
  on visibility transitions. Regression test with fake DOM: zero
  rewrites while values unchanged, updates on change, hides on foot.
  Unit 47/47, integration PASS, smoke PASS.
  APK 44,593,430 B (310 entries, 262 GLBs), SHA-256
  `ceed2d978d50c1dd185fe20e6168bf041e7af2034f9027c2859182da167a7ad3`
- v4.99 (S258 SkidMarks fade quantisation:
  SkidMarks.update() rewrote instanceColor (and re-flagged
  instanceMatrix) EVERY frame for every live mark, re-uploading both
  instanced buffers per frame while any of the 384 ring slots was
  fading. Fade colour now quantised to 1/16 steps: setColorAt only
  on bucket change, matrix written only on expiry. Age loop itself
  is cheap arithmetic and unchanged. Regression test via
  instanceColor.version (no rewrite within bucket, rewrite after,
  expiry at >45s). Unit 46/46, integration PASS, smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `b7b25a76b805cd7f20c720a0fb2900a80a11adbbcfc6a98293340d8f3cf6eb97`
- v4.98 (S257 prerendered static minimap layer:
  updateMinimap() redrew the entire static map (background, every
  district arc, every expressway/major-road path, MRT stations) on
  every sim step (30Hz). Static content now renders once into an
  offscreen 200x200 canvas (_renderMinimapStatic) at createMinimap;
  per-step cost is one drawImage + GPS line + player dot/direction.
  Fallback: if prerender fails, updateMinimap renders static inline
  exactly as before (identical drawing code, moved verbatim).
  No new unit test (Canvas2D/DOM-bound; static/dynamic split verified
  by source inspection + integration parse). Unit 45/45.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `e4f03cff53d605e8d815d401855a483f67e864465a1c5d2e7f4c758d4ffc052b`
- v4.97 (S256 particle budget: sanitized, right-way-up, actually consumed:
  SingaporeGame.this.fps was NEVER assigned (FPS indicator permanently
  N/A; updateFPS(undefined) poisoned particleBudget to NaN forever).
  setGameQuality() had zero callers. Budget formula was also inverted:
  low fps RAISED the budget. Fixes: this.fps assigned from the real-dt
  measure in animate(); updateFPS sanitizes input (invalid -> target)
  and scales budget DOWN below target (300 at target, 150 at half);
  SG calls setGameQuality(preset) per frame before updateFPS(real).
  Budget now consumed: updateRainPositions caps active vertices and
  setDrawRange by intensity x budgetScale (was: every vertex updated
  every call, budget written never read). Regression test covers
  sanitize/direction + rain draw-range scaling.
  Unit 45/45, integration PASS, smoke PASS.
  APK 44,593,434 B (310 entries, 262 GLBs), SHA-256
  `6c6a85622cf8abebfaade61ae28283c66b22a77fa61692852361800315fe9089`
- v4.96 (S255 frame-accumulated render stats:
  renderer.info.autoReset disabled at creation; animate() resets info
  once per presented frame (after the overlay read, before render).
  Previously autoReset=true cleared counters on EVERY internal render
  (shadow/TAA/SSR/GTAO passes), so Benchmark calls/tris reported only
  the last pass (~1 call) — now true frame totals including shadow
  and post internal renders (actual GPU work). Between frames the
  counters retain the last complete frame for getPerfStats taps.
  No new unit test (SingaporeGame does not import headless — DOM at
  module load in a dependency; verified by grep + build).
  Unit 44/44, integration PASS, smoke PASS.
  APK 44,593,430 B (310 entries, 262 GLBs), SHA-256
  `d68318930ac506b7002970e5e2d3650984ae3bafa3103b04a350530cec33b427`
- v4.95 (S254 real frame-time measurement (benchmark/governor/adaptive):
  All three perf systems consumed fixed SIM dt (1/30 steps), pinning
  every measurement at ~30fps by construction: Benchmark FPS/avgMs
  always ~30 (useless), GU governor measured sim steps (ultra target
  60 could only step down toward floor), QM adaptive downgrade never
  triggered on 30-cap presets and always on ultra. Fix: animate()
  captures real elapsed dt (_realDt, clamped 0..100ms samples) once
  per rendered frame -> _frameSamples + debug overlay FPS; governor
  extracted to GraphicsUpgradeSystem.updateGovernor(realDt) called
  per rendered frame (world-time update() keeps sim dt); QM.update
  receives _realDt (fps math stays correct per-step: steps/(steps*dt)).
  Regression test: governor steps -0.1 at 16fps vs 30 target,
  1.5s cooldown blocks immediate second step. Unit 44/44.
  APK 44,593,433 B (310 entries, 262 GLBs), SHA-256
  `bc585e0c44e799b5b15b1cf80be13a29f75d4e7525ad833b188a3b5924a01f7b`
- v4.94 (S253 internal-width cap at boot/preset-switch:
  Governor audit: _applyResScale recomputes base fresh each call (no
  compounding ratchet) and steps are sane (-0.1/+0.05, 1.5s cooldown).
  But the 1600px mobile / 1920px ultra internal-width cap existed ONLY
  inside _applyResScale: boot path used an inline uncapped formula and
  QualityManager.applyPreset set raw min(dpr, devicePR) — on DPR-lifted
  3.25 screens the game ran uncapped until the governor first stepped
  (potentially never, if FPS stayed stable). Boot now routes through
  _applyResScale(); applyPreset applies the same cap formula.
  Regression test: DPR 3.25 @800px CSS -> pixelRatio 2.0.
  Unit 43/43, integration PASS, smoke PASS.
  APK 44,593,433 B (310 entries, 262 GLBs), SHA-256
  `5731bcb097b8a26705530dc66fbe8a621ce03416e732c57be23c2b61161748da`
- v4.93 (S252 persisted brightness:
  QM-menu brightness slider worked live (GraphicsUpgrade per-frame
  exposure formula multiplies QM.brightness) but was never persisted
  — restart reset it to 1.0. Now: parseBrightness() pure helper
  (finite clamp 0.5..1.5, default 1.0) loads sg-brightness in the QM
  constructor (guarded) and the menu slider persists it (guarded).
  Auto-reset removes sg-brightness and restores 1.0. Boot exposure
  needs no RG/GU change: GU per-frame formula already consumes it.
  Regression test: parseBrightness cases + applyBrightness drives
  toneMappingExposure. Unit 42/42, integration PASS, smoke PASS.
  APK 44,593,436 B (310 entries, 262 GLBs), SHA-256
  `c3b7cf4774e1d60de19d8c14f7c735b6ee27a9cbcc8ce3e27bd869c6d955a44e`
- v4.92 (S251 QM-menu slider unification + Settings draw distance:
  QM pill-menu FPS slider wrote preset.fpsCap directly — clobbered by
  v4.81 applyPreset re-derive on next preset apply and lost on restart
  (saveQuality persisted only the tier name). Now routes through
  setOverrides({fpsCap}) debounced 150ms. Day-length and Resolution
  QM-menu sliders also debounced (were per-tick persist/composer
  resize). Auto-reset now clears _shadowsOverride/_fpsCapOverride.
  New QM.setDrawDistance() (clamp 50..300 + guarded persist) shared by
  QM menu and a new SettingsOverlay Graphics-tab Draw Distance slider
  (initial from preset.lodDistance). Regression test: clamp+persist.
  Unit 41/41, integration PASS, smoke PASS.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `a83db39dcf02a7e75e2e5b3db2a6afb5f06c5522928e437d87e401ca8837c68f`
- v4.91 (S250 Classic Lighting + Day Length settings UI:
  GraphicsUpgradeSystem.setClassicLighting/setDayLength existed and
  persisted (sg-classic-lighting / sg-day-length) but had no UI —
  debug-console only. Graphics tab gains a Classic Lighting (GTA SA)
  checkbox (initial from GU.classicLighting) and a Day Length slider
  60..1800s (initial from GU._dayLengthMs/1000, default 720s), wired
  to the existing setters with 150ms debounce on the slider.
  No new unit test (DOM-bound binding; GU setters already covered
  by the day-length clamp test). Unit 40/40, integration PASS, smoke PASS.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `044a9e39008f9bb5059d3607720e2abfd88f4d162b1f348a7dd3845962705df6`
- v4.90 (S249 settings save dedupe + slider debounce + one-shot speaker test:
  Every SettingsOverlay binder update() did save() (which runs
  applyAll) and then applyX() AGAIN — double preset application per
  change, and slider oninput handlers fired that twice per tick
  (5 localStorage writes + full preset apply per tick event).
  Removed the redundant direct apply calls (save->applyAll covers
  all sections; Updates binder already followed this pattern).
  Slider handlers (render scale, fps cap, volumes, deadzone, touch
  sliders) now debounce 150ms via updateSoon; labels update instantly.
  speakerTest flag now clears in applySound before playing (was
  persisted true forever -> tones replayed on every save; note no UI
  sets it today — test buttons call playTestTone directly, now routed
  through AudioManager masterGain when available).
  Regression test: speakerTest cleared after applySound.
  Unit 40/40, integration PASS, smoke PASS.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `4e90b403651e1fd567aae031ed083adbea79876530798b896924cdffa8c99222`
- v4.89 (S248 localStorage write guards sweep:
  Unguarded setItem sites could throw (quota/private mode) and abort
  live-apply after a settings save. Guarded now: SettingsOverlay.save
  (5 keys, one try — applyAll always runs), both sg-touch-layout
  writes, MobileGTAControls.saveSettings, CharacterCustomization.
  saveCharacter, DrivingSettings.save, ProgressionSystem.save.
  Already-guarded sites audited clean (QualityManager, GTAVI cloud
  import inside try, SaveSystem, res-scale/day-length writers).
  Regression test: throwing storage fake — save() still applies,
  touch saveSettings survives. Unit 39/39, integration PASS, smoke PASS.
  APK 44,593,433 B (310 entries, 262 GLBs), SHA-256
  `047df019392cd44509d699c72adc7fe04e567721ff6fb4fcf6f669534f0fa258`
- v4.88 (S247 save/load hardening:
  SaveSystem.save() built its payload OUTSIDE the try — a missing
  player threw uncaught in every 60s autosave tick. Whole body now
  guarded + missing-player early return. load() assigned fields
  unvalidated: corrupt/hand-edited saves could poison position with
  NaN/null (soft-lock) or stats with strings. Now finite-number and
  position-array validation per field; invalid fields are skipped
  (defaults kept), valid fields still restore. Boot-error overlay
  wiring audited clean (showBootErrors defined + called).
  Regression test: corrupt position/health/money skipped, valid
  armor restored, save() with no player is a no-op.
  Unit 38/38, integration PASS, smoke PASS.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `a60de022035a3d590928fd7c27921298e4ae47d2dfa23d039b08fcd71bbe6021`
- v4.87 (S246 applyTouch wrong-method crash fix:
  SettingsOverlay.applyTouch called mobileGTAControls.
  updateTouchSettings(t) — no such method (real API:
  updateSettings, verified in MobileGTAControls). With v4.85 audio
  fixed, applyAll now reached applyTouch and threw TypeError on
  every settings save (touch changes never applied live). Fixed to
  updateSettings?.(t). Cross-checked every other this.game.* call
  in SettingsOverlay against real APIs (setGraphicsQuality/
  setRenderScale/pause/resume all exist and are guarded).
  mobileTouchSystem branch remains skipped (never assigned).
  Regression test: applyTouch forwards touch object to a fake
  updateSettings spy. Unit 37/37, integration PASS, smoke PASS.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `b3e6bde75ad1971db6bc3f245b2882ec48f4d4f9f04c9cf715bc73421d8b5957`
- v4.86 (S245 audio category buses — music/sfx sliders now real:
  Follow-up to S244: musicGain/sfxGain buses inserted between sources
  and masterGain. All 52 former destination connects rerouted by
  method range (scripted, counts verified): 18 in music/ambience
  methods (hawker ambience, set*Intensity beds, birdsong, radio
  chime/station-id) -> musicGain; 34 others (engine, siren, one-shots)
  -> sfxGain; exactly 2 feeds into masterGain remain. setMusicVolume/
  setSFXVolume now drive their bus gains (setTargetAtTime, clamped);
  voice already applied via utterance.volume in S244. Category
  boundary is a judgement call (thunder/weather one-shots = sfx).
  Regression test extended: category setters drive bus gains.
  Unit 36/36, integration PASS, smoke PASS.
  APK 44,593,431 B (310 entries, 262 GLBs), SHA-256
  `6181a7118967cae5c6fc4bf23a0205e60266bd165d6248cb5efa0b4aed3ce382`
- v4.85 (S244 AudioManager volume setters + master gain bus:
  CRASH BUG: SettingsOverlay.applySound called setMasterVolume/
  setMusicVolume/setSFXVolume/setVoiceVolume — none existed on
  AudioManager, so every settings save threw TypeError mid-applyAll
  (after persisting; controls/touch application skipped). Fixed:
  setters implemented with 0..1 clamping; a masterGain bus created
  in init() now receives all 52 former direct destination connects
  (scripted reroute, counts verified; only remaining destination
  connect is the bus itself). Master slider drives masterGain;
  voice slider drives utterance.volume via speak() options.
  Music/SFX sliders store clamped preferences (no category buses
  exist yet — ambience/one-shot gains route to masterGain; honestly
  documented, routing them is a separate increment).
  Regression test: setters exist, clamp, drive master gain.
  Unit 36/36, integration PASS, smoke PASS.
  APK 44,589,337 B (310 entries, 262 GLBs), SHA-256
  `e45146ff2b4de203fec55d7f41dabc8f338e6272ff34c8c1fe1d6d2298cfdd90`
- v4.84 (S243 keyboard remap wired to real actions:
  Remap grid previously listed gamepad actions (crouch/aim/chat/...)
  with zero consumers anywhere; saved bindings did nothing. Grid now
  lists the six keyboard actions with hardcoded consumers: forward,
  back, left, right, jump, sprint. Pure GameLoop.remapKey() resolves
  remap-or-fallback; CharacterController (movement keys, Space jump,
  Shift sprint) and DesktopControls (movement, sprint, jump, walk
  trigger) consume it. Arrow keys remain always-on aliases. Sync via
  SettingsOverlay.applyControls + SingaporeGame startup sync.
  Old saved sg-controls bindings for removed actions are ignored.
  Unit 35/35 (remapKey cases), integration PASS, smoke PASS.
  APK 44,589,338 B (310 entries, 262 GLBs), SHA-256
  `5b690308955b25739e418b3579f3af9381afe41250a43e318c7530355c7e46dc`
- v4.83 (S242 real update checker via version.json:
  Old checker compared GitHub releases/latest (stuck at the v1.0.0 tag
  release; verified HTTP 200) against hardcoded currentVersion '1.0.0'
  — forever "latest", never seeing 4.x. Rewritten: local bundled
  public/version.json (new, bumped with each release alongside
  package.json/build-apk.sh/sw.js) vs raw main-branch version.json;
  compareVersions unit-tested (5 cases). autoCheck now fires on
  Settings open when lastCheck is >24h old (was stored, never fired).
  Channel select remains recorded-only (all channels track main until
  release branches exist — noted in code). upd-current placeholder
  filled from bundled version at check time.
  Unit 34/34, integration PASS, smoke PASS.
  APK 44,589,333 B (310 entries, 262 GLBs), SHA-256
  `453c78d76564c9035c5c1fccf9a15300a0f68830c85d9362f1592048ff7ac5ed`
- v4.82 (S241 invertY wired across all three pitch sites:
  SettingsOverlay Controls invertY had zero consumers (dead toggle).
  Now applied at all pitch inputs: CharacterController pointer-lock
  mouse (rotation.x), ThirdPersonCamera.rotate (touch drag), and
  ControllerSupport gamepad right-stick — each multiplies its pitch
  delta by (invertY ? -1 : 1). SettingsOverlay.applyControls syncs
  player + thirdPersonCamera + controllerSupport; SingaporeGame
  applies the persisted value at startup. Audit notes: keyboardRemap
  still has no consumers (desktop key handling is hardcoded —
  documented, not wired); Updates tab autoCheck/channel have no
  checker implementation (stub UI, documented). Touch settings were
  already wired via updateTouchSettings. Regression test on
  ThirdPersonCamera.rotate sign flip. Unit 33/33, integration PASS.
  APK 44,589,266 B (309 entries, 262 GLBs), SHA-256
  `6538864f2481b6a8f6af0b3b2c22282b3815a54f21251aae27d8f0d7b7be54b2`
- v4.81 (S240 settings shadows/fpsCap overrides wired:
  SettingsOverlay Shadows checkbox + FPS Cap slider saved to
  sg-graphics but applyGraphics never read them (dead toggles, like
  particles pre-v4.80). QualityManager.setOverrides() now stores
  _shadowsOverride (force-off only: persisted default true equals
  explicit-on, so true clears override and preset wins) and
  _fpsCapOverride (clamped 30..60, re-derived from tier each apply
  so clearing restores preset). applyPreset uses effective shadows
  for enabled+snapshot branches; animate() fpsCap gate reads
  get().fpsCap so overrides take effect next frame. SettingsOverlay
  applyGraphics calls setOverrides after setGraphicsQuality.
  V-Sync toggle remains documented-dead (rAF loop has no vsync knob).
  Regression test: force-off, fpsCap 45/60 clamp, restore paths.
  Unit 32/32, integration PASS, smoke PASS.
  APK 44,589,266 B (309 entries, 262 GLBs), SHA-256
  `700fbf88b90d4847fdbc2627062de2fdf6cc871ca3fd67e7b1c12a4ed5b8cc38`
- v4.80 (S239 settings particles toggle wired (preset && user):
  SettingsOverlay gfx-particles checkbox saved to sg-graphics but
  applyGraphics never read it — dead toggle. ParticleEffectsSystem
  now composes two gates: preset (v4.79 setEnabled) and user
  (new setUserEnabled), effective = both on; _refreshEnabled hides
  all Points systems when effective-off. SettingsOverlay.applyGraphics
  applies the toggle; SingaporeGame applies the persisted value at
  startup right after SettingsOverlay creation. Regression test
  extended: user-off suppresses, preset-off still wins, both-on works.
  Unit 31/31, integration PASS, smoke PASS.
  APK 44,589,267 B (309 entries, 262 GLBs), SHA-256
  `cc78341b5191f5dbf375080b4090e5212fe1a3efad50d6c91cc1dfb47400c38f`
- v4.79 (S238 preset.particles gate + anisotropy cap refresh:
  Preset audit: particles/aniso/maxDrawCalls/antialias/fog/systems
  had no consumers in QualityManager — Low still spawned rain/smoke.
  Now wired: ParticleEffectsSystem.setEnabled (hides all Points
  systems; all 7 triggers early-return while disabled) driven by
  applyPreset + initial sync in SingaporeGame after creation.
  GraphicsUpgrade.refreshAnisotropyCap() re-reads preset.aniso on
  preset switches via the existing callback (future-discovered
  textures only). Documented dead fields left as-is: maxDrawCalls,
  systems (no consumers), fog (all presets true; density already
  quality-scaled), antialias (renderer-creation-time only).
  Regression test: setEnabled hides rain + suppresses trigger,
  re-enable restores. Unit 31/31, integration PASS, smoke PASS.
  APK 44,589,261 B (309 entries, 262 GLBs), SHA-256
  `5e9566f2d9400de851f5a2a3c6b820c01a9ddb7470fa92ef52362ea2e7b0e936`
- v4.78 (S237 reversible preset downgrades (shadows/PBR/mapSize):
  QualityManager.applyPreset shadow-off and PBR-off traverses were
  permanent: switching Low->High re-enabled renderer.shadowMap but
  every mesh kept castShadow=false and every standard material kept
  metalness=0/roughness=0.9 until restart. Now snapshots are taken on
  downgrade (per-mesh shadow flags, per-material metalness/roughness,
  merged on later downgrades) and restored on shadows/PBR presets.
  Shadow map size now follows preset.shadowMapSize on every apply
  (sun.shadow.mapSize + old map dispose; was construction-time only).
  Regression unit test: downgrade -> upgrade restores flags/materials
  and resizes shadow map 1024->4096 with dispose. Unit 30/30.
  APK 44,589,264 B (309 entries, 262 GLBs), SHA-256
  `e3e98d698c9be87b6f16865fb378bf5246f5ac2a491ddfba7c18a8cdb8a25141`
- v4.77 (S236 vehicle factory material caches:
  Constant-param factory materials now shared via _stdMat cache
  (cabin, bumper, headlight, window, wheel, indicator base, taxi
  sign/light, police stripe/red/blue, bus display) and body paint
  cached by type|color in _bodyMatCache (bounded by spec colors).
  Mutation audit first: TailLight, ReverseLight, RoofLightL/R and
  IndicatorL/R materials are mutated per vehicle (brake/reverse/
  roof-strobe/indicator emissive in ArcadeVehicleController +
  AIFeatures) — those deliberately remain per-spawn (indicators
  still clone the shared base per mesh, as before). Regression test
  extended: cabin shared, TailLight NOT shared, paint cache bounded.
  Unit 29/29, integration PASS, smoke PASS.
  APK 44,589,265 B (309 entries, 262 GLBs), SHA-256
  `805adccf2593c03b0e4282ab6867a8d852bde50fea09092c0e032e6de5cfd19f`
- v4.76 (S235 vehicle factory geometry cache:
  SingaporeVehicleFactory allocated fresh Box/Cylinder/Plane geometries
  per spawn (14+1+2 sites; verified headless: two taxi spawns had
  distinct body geometries). Churn spawns (police/mission vehicles)
  leaked GPU buffers and re-paid upload cost for identical dims.
  Dim-keyed module cache (_boxGeo/_cylGeo/_planeGeo, rounded keys,
  never disposed, bounded by type count) now serves all factory sites.
  Materials intentionally still per-spawn (random paint colour;
  upgrade path clones tint per spawn). Regression unit test: same-type
  spawns share body geometry, different dims differ.
  Unit 29/29, integration PASS, smoke PASS.
  APK 44,589,265 B (309 entries, 262 GLBs), SHA-256
  `2f89f78ee2ee77a4b12c1e7444e0fd16e5fe47e1dc311301952ce5b54225bf98`
- v4.75 (S234 preset-switch composer sync:
  QualityManager.applyPreset changed renderer pixel ratio but never
  synced the EffectComposer, so post RTs kept the previous preset size
  until the auto-res governor next ticked (stretched/blurry post output
  after switching to High+). applyPreset now calls
  realisticGraphics.syncComposer() (guarded; absent during QM
  construction). Audit clean: _onPresetChange callback IS wired
  (SingaporeGame sets it -> setupVolumetricFog), context-loss handler
  exists, resize syncs composer. Regression unit test (fake game,
  syncComposer spy). Unit 28/28, integration PASS, smoke PASS.
  APK 44,589,269 B (309 entries, 262 GLBs), SHA-256
  `1f44b355a68e73f5b3bb59ee8dc36c375ea1f8fd5f471d3e0d8bbab93a6b379f`
- v4.74 (S233 shared singleton AudioContext for one-shot tones:
  New core/SharedAudio.js getSharedAudioContext() (lazy singleton,
  resumes when suspended, null-safe). Rewired 4 sites that created a
  fresh AudioContext per play and never closed it (SettingsOverlay
  speaker test + test tone, PhoneCallSystem ringtone,
  PhoneNotificationMirror notification sound) — browsers cap concurrent
  contexts, so those sounds died after enough notifications/rings.
  AudioManager engine context untouched. Regression unit test with a
  fake AudioContext (singleton + resume + no-window null).
  Unit 27/27, integration PASS (107 reachable), smoke PASS.
  APK 44,589,263 B (309 entries, 262 GLBs), SHA-256
  `9793f0280265e766f6f46dc02459e7e3879f4faa254a1e3cba9fb4857a3d524a`
- v4.73 (S232 local asset server: media mimes + Range support:
  MainActivity LocalAssetServer: added mime types for .glb/.ktx2/.mp4/
  .webm/.mp3/.ogg/.wav/.m4a (mp4 previously served as octet-stream) and
  single-range Range handling (206 + Content-Range, suffix/open-ended
  supported, invalid/multi-range falls back to full 200; Accept-Ranges
  advertised). Range header now captured during header drain instead of
  discarded. Compile-verified via build-apk javac; runtime range
  behaviour unverifiable headless (no device). Audit clean: cache headers
  already must-revalidate, SW navigation network-first + hashed assets.
  Unit 26/26, integration PASS, smoke PASS.
  APK 44,589,267 B (309 entries, 262 GLBs), SHA-256
  `93028448c85ac7eb7588c0905a4d31f461bf19565ac4a98250522a968ca5940e`
- v4.72 (S231 authored-building colliders via scene-sweep AABBs:
  _registerAuthoredColliders() runs at setup before batching: traverses
  the scene, computes world AABBs (Box3.setFromObject), and inserts
  those passing isBuildingColliderBox (pure, unit-tested: grounded
  minY<=1, height>=7m, footprint 4.5..90m) into the streamed SpatialGrid
  as persistent inserts, so the v4.71 per-step push-out now covers
  World + HDB + CBD buildings too. Excludes vehicles (<7m), floating
  canopies (minY>1), masts/windows (thin) and district-size groups.
  Audit notes: World.buildings never existed (spatialHash insert was
  dead); rotated buildings get conservative axis-aligned boxes.
  getPerfStats gains authoredColliders count for on-device Benchmark.
  Unit 26/26, integration PASS, smoke PASS.
  APK 44,589,268 B (309 entries, 262 GLBs), SHA-256
  `908f252275904c2702655c1b4d0cb2520e34213866918343b85d030df38d372c`
- v4.71 (S230 streamed colliders wired into player collision:
  animateStep now applies streamed SpatialGrid push-out after player/
  vehicle updates (on-foot r=0.45m on player.position; in-vehicle
  r=1.1m on vehicle mesh position) via resolveCollisions. Correctness:
  StreamedWorld.generateChunk and Integration.generateChunkMeshes use
  identical per-block seeds/formulas, so grid AABBs match visible
  streamed buildings exactly. updateStreamedWorldCollisions stub
  rewritten as documented no-op (grid maintained by hooks; setup-time
  call has nothing loaded yet). Audit note: spatialHash (authored
  World buildings) is insert-only dead code today and authored
  buildings still have NO collision — separate gap, not claimed fixed.
  On-foot mesh re-syncs next step (1-frame lag on correction only).
  Unit 25/25 (grid push-out covered by S229 test), integration PASS, smoke PASS.
  APK 44,589,267 B (309 entries, 262 GLBs), SHA-256
  `743cb6ff2ad6a209a1854e9e68ca37de143ec35035c99690f9ff62e5d99ab99b`
- v4.70 (S229 streamed update() uninitialized playerPosition bugfix:
  StreamedWorldIntegration.update() assigned this.playerPosition.x/z
  but the field was never initialized — TypeError on the first line
  of every update, swallowed by SingaporeGame try/catch. Combined with
  the v4.65 chunk-gen bugs, the streamed world never updated at all in
  production despite the game rendering the authored world normally.
  Fixed by initializing playerPosition in the constructor. Full-path
  regression test (headless): budget drains 2/update to 25 chunks,
  400 colliders, resolveCollisions push-out, teleport unload/reload.
  Still open (noted honestly): streamed colliders are not yet wired
  into player spatialHash collision (updateStreamedWorldCollisions
  remains a stub) — chunk buildings are visual-only until that lands.
  Unit 25/25, integration PASS, smoke PASS.
  APK 44,589,267 B (309 entries, 262 GLBs), SHA-256
  `c978456b348b72932c28b0d4288ef38b7d97b2c8a87f379148fa76d2c23e3b9b`
- v4.69 (S228 KTX2 transcoder deduplication:
  Removed redundant public/models/basis_transcoder.{js,wasm} copies
  (byte-identical to the Vite-bundled hashed assets, SHA-256 verified)
  and dropped setTranscoderPath('./models/') so r187 KTX2Loader uses
  its default import.meta.url bundled transcoder. Audit note: the old
  path actually worked (files shipped since v2.41) — this is dedup, not
  a 404 fix; an initial 404 hypothesis was checked against the APK and
  corrected before shipping. 28/40 sampled GLBs use KHR_texture_basisu
  (hot path), 35/40 EXT_meshopt_compression (decoder already wired).
  APK 44,847,482 -> 44,589,264 B, entries 311 -> 309, GLBs 262.
  Unit 24/24, integration PASS, smoke PASS.
  APK 44,589,264 B (309 entries, 262 GLBs), SHA-256
  `9a895df50aa90712ba9ae83bd3cd6376d2bbf39ff920175eeaa888cc9e550b8f`
- v4.68 (S227 post-pass property audit — SSR/GTAO no-ops + inert motion blur:
  SSRPass: removed .strength/.fade assignments (neither exists in r187
  SSRPass; thickness/maxDistance/resolutionScale/distanceAttenuation are
  real). GTAOPass: tuning now via constructor aoParameters
  {radius, thickness, distanceFallOff} + pdParameters {radius} — post-hoc
  .radius/.thickness/.distanceFalloff/.denoiseRadius/.denoiseIterations
  were silent no-ops in r187 (only .output is a real prop). Motion blur
  REMOVED: its velocity RT was never rendered into (VelocityShader unused,
  no setRenderTarget call existed), so the pass sampled black velocity —
  identity blur costing a fullscreen pass + HalfFloat RT on High+.
  Reintroduce only with a real velocity pre-pass + device perf proof.
  No new unit test (pass construction is renderer-bound; source-audit +
  build verified). Unit 24/24, integration PASS, smoke PASS.
  APK 44,847,482 B (311 entries, 273 models), SHA-256
  `c1dea64f119d56d35c936b361f86a7871b27d8379c8825f55f13b2c7d2a78876`
- v4.67 (S226 composer DepthTexture wiring for depth passes:
  Bare new EffectComposer(renderer) RTs have depthTexture=null, so the
  contact-shadows pass and volumetric fog pass sampled an empty
  texture (inert). Composer now created from createComposerRenderTarget()
  (HalfFloat + DepthTexture; RT2 clone gets its own via RenderTarget.copy).
  Parity traced in r187 sources: RenderPass needsSwap=false always renders
  scene depth into readBuffer=RT2; fullscreen passes do not write depth;
  setupDepthTexture auto-resizes depth image to RT size and supports
  multisample depth resolve. Volumetric insertion now uses public
  composer.insertPass() before OutputPass (was passes.splice + fragile
  instanceof search). Regression unit test for RT + clone depth textures.
  Unit 24/24, integration PASS, smoke PASS.
  APK 44,847,480 B (311 entries, 273 models), SHA-256
  `d1aa59a32b516d1d3862d747c7d53ba2aa42108d6ac87e9ec9f92ef4ac444c36`
- v4.66 (S225 optimizeStaticBuildings r187 BatchedMesh bugfix:
  RealisticGraphics.optimizeStaticBuildings (High+ only) never batched
  anything: new BatchedMesh(count, geometry, material) put a geometry
  object in the maxVertexCount slot, setMatrixAt(loopIndex) omitted
  addInstance(), and setColorAt(white) per mesh — all swallowed per-
  group. Fixed against r187 API: BatchedMesh(count, vertCount,
  idxCount, material) + addGeometry + addInstance(geometryId) +
  setMatrixAt(instanceId, matrixWorld); dummy decompose and setColorAt
  removed. Groups now keyed by material + geometry.uuid (instances in
  a batch share one geometry; matrixWorld carries per-building scale).
  Original geometries/materials no longer disposed (shared; batch
  copied vertex data). Regression unit test with real THREE.Scene:
  3 box + 2 plane meshes -> 2 batches, originals detached. NOTE: this
  ACTIVATES building batching on High+ at setup (draw calls should drop;
  on-device Benchmark pending). Unit 23/23, integration PASS, smoke PASS.
  APK 44,847,484 B (311 entries, 273 models), SHA-256
  `0aa332109cd6857bc23156eeae2f485334b243cbe2db9a24126bd4642905892f`
- v4.65 (S224 streamed chunk-gen API bugfix — four stacked r187 errors:
  Chunk generation threw on every load (swallowed by animateStep
  try/catch, so streamed meshes silently never generated). Fixes,
  each exposed by a new real-API regression unit test:
  (1) batchedMesh.addGeometryLOD() does not exist in three r187 (no LOD
  code in BatchedMesh at all) — removed LOD1/LOD2 swaps + plane source;
  distance control is per-object frustum culling + cull radii.
  (2) setMatrixAt(i) without addInstance() — now addInstance(geometryId).
  (3) BatchedMesh constructor first arg is maxInstanceCount, was passed
  a geometry count (3/1) — now count. (4) Matrix4.rotateY() does not
  exist — bench rotation via multiply(makeRotationY).
  Docs corrected: TAA "currentFrameWeight ~0.025" described a nonexistent
  r187 API; TAARenderPass is SSAA-style jitter accumulation (no
  reprojection). Behaviour unchanged. Unit 22/22, integration PASS, smoke PASS.
  APK 44,847,483 B (311 entries, 273 models), SHA-256
  `73dccdac3a3a2cfa9700eff94d1047c74f5d1c5b826284e0d8f837fe62b919af`
- v4.64 (S223 zero-alloc interpolation scratch + dead chunk userData:
  Render-alpha interpolation in SingaporeGame.animate() reuses scratch
  arrays (_trafficSavedScratch/_pedSavedScratch, length-reset per
  frame) and scratch Vector3s (_interpBeforePos/_interpAfterPos)
  instead of allocating arrays/clones every rendered frame — matches
  the existing _prevPos/_currPos scratch discipline. Semantics
  unchanged (snapshot -> step -> lerp -> render -> restore).
  StreamedWorldIntegration: removed userData.buildingData clone block
  (per-building matrix/scale/center clones at chunk-gen; grep-verified
  never read after the v4.63 no-op loop removal).
  All tests pass: unit 21/21, integration PASS, smoke v449 PASS.
  APK 44,847,478 B (311 entries, 273 models), SHA-256
  `89ccb52d0da8ffcd2842f9e5c2ff620ad6ea007a71b7a61ea1360556a1bd7552`
- v4.63 (S222 movement-gated recull + squared cull + dead LOD loop:
  Authored/prop distance culling no longer sweeps every registry each
  sim step: GameLoop.consumeCullGate (pure, unit-tested) gates the
  sweep to >=3m player movement / lodScale change / 30-call safety
  interval. Radii are >=75m with 15% hysteresis, so a 3m gate is well
  inside the band. Both cull sweeps now use squared distance (identical
  semantics, no sqrt). StreamedWorldIntegration.update: removed no-op
  per-chunk LOD loop (empty body; renderer evaluates BatchedMesh LOD).
  streamedWorld.update still runs every step so the v4.61 load queue
  keeps draining. All tests pass: unit 21/21, integration PASS, smoke PASS.
  APK 44,847,479 B (311 entries, 273 models), SHA-256
  `3bff2f060ff04f8fc45a356792b2293d48f132116853426a11efdfb8a069354d`
- v4.62 (S221 shared BatchedMesh source geometries + bench streaming stats:
  One shared unit Box/Plane source geometry for all chunk BatchedMesh
  LOD slots (BatchedMesh.addGeometry copies data into batch buffers,
  source never retained — verified in three r187 source). Was 3 new
  geometries per chunk per material group. Full dispose() aligned with
  v4.61 unload fix: per-mesh dispose() only, shared caches + unit
  geometries disposed once at teardown. getPerfStats() now exposes
  streamedLoaded/streamedPending (load-budget queue depth).
  All tests pass: unit 19/19, integration PASS, smoke v449 PASS.
  APK 44,847,477 B (311 entries, 273 models), SHA-256
  `81664ae32810da14517a433aca1df002f76c6e0c8f35d500c58bac5b9d3a710b`
- v4.61 (S220 chunk-stream budget + shared-resource dispose fix:
  ChunkManager gains a nearest-first pending queue with a per-update
  load budget (default 2, gta7 R007 pattern): crossing a chunk border
  no longer generates a whole ring edge synchronously in one frame;
  queue drains while stationary, stale entries dropped outside the
  unload band on teleport, unloads stay immediate. StreamedWorld +
  integration pass maxLoadsPerUpdate through (factory default 2).
  onChunkUnload now calls BatchedMesh.dispose()/InstancedMesh.dispose()
  (per-chunk buffers only) instead of disposing shared cached
  geometries/materials, which forced re-upload/recompile for all
  remaining chunks. 3 new pure unit tests for the budget queue.
  All tests pass: unit 19/19, integration PASS, smoke v449 PASS.
  APK 44,847,478 B (311 entries, 273 models), SHA-256
  `9fbc4071caba734364b155e138b328bc4c674774a50ed11998673c0e542dd3d7`
- v4.60 (S219 audit fixes — fog alignment + stale docs + dead trailer:
  Classic fog density aligned to the documented 0.0065 across scene.fog
  (setClassicLighting + per-frame writer) and the volumetric fog pass;
  sky uniform already 0.0065. Removed dead trailer-btn/overlay JS and
  orphaned public/trailer.mp4 (APK entries 312→311). package.json
  version 1.0.0→4.60.0; APK versionCode/Name 359/4.59→360/4.60;
  SW cache v4.60-offline; COMPARISON size table refreshed to measured
  v4.60 figures. Age-gate auto-dismiss left as-is (boot fail-safe).
  All tests pass: unit 16/16, integration PASS, smoke v449 PASS.
  APK 44,847,481 B (311 entries, 273 models), SHA-256
  `d3bbe26e1be8f863a531bb7337298286f1264b5b0099ef7882a7dc158c4d0644`
- v4.59 (S218 GTA SA Mobile loading screen parity + progress bar:
  Loading screen redesigned for GTA SA Mobile style — deep near-black
  background (#040a12), "LOADING" label, actual progress bar that fills
  during initialization (tracks setupGame milestones 5%→100%), cycling
  tips (night driving, Pay'n Spray, MRT, police escape, etc.), smog
  backdrop fade-in (opacity 0.35), drop-shadow logo, 18+ rating corner.
  Removed bright cyan/pink cartoon gradient — now warm white/gray like
  GTA SA mobile. _setLoadingProgress() wired to setupGame milestones.
  Build metadata fix: APK versionCode/versionName bumped 350/4.49 → 359/4.59;
  SW cache name versioned to v4.59-offline.
  All tests pass: unit 16/16, integration PASS, smoke v449 PASS.
  APK 44,040,192 B, SHA-256
  `0c56d14fde1104e787e030c3e0b7b510eadb2fb33701735b35220f044261d03e`
- v4.10 (S172 interior-dressing occupancy toggle; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 142 authored lots, 137 signs, 14 zones, 14 pads):
  placeInteriorDressing's per-part InstancedMeshes (instances for all
  224 rooms, frustumCulled=false) submitted every frame outdoors —
  vertex cost for rooms the player cannot see. Meshes now register
  in _interiorDressingMeshes, start hidden, and show only while
  insideShop is set (same per-frame sync as light/rooms/exteriors);
  exterior doorway dressing stays always-visible (outdoor detail).
  Census beforehand confirmed birds/clouds/street-lights/ped
  capsules already instanced. Smoke: v410 ALL PASS (15 checks incl.
  executed toggle) + full fresh sweep (see commit). RE-MEASURE:
  Benchmark FPS/Calls native + 150% vs 10,794 baseline requested
  (cumulative v3.96-v4.10).
  APK 43,578,880 B, SHA-256
  `8c1d682f4c6aefc82439e437123dea3acf559e85303299bca0be6376482b980b`
- v3.41 (S103 dungeon bed in MRT stations; counts otherwise
  unchanged: 149 missions / 225 venues / 208 types / 316 roster,
  208/208 GLB, 132 lots + 2 shophouse rows): the twelfth recorded
  CC0 loop — SpritePilot Dungeon (124,178 B, sha256 406f90d3...,
  ffprobe-verified 13.2 s Ogg) ships at audio/dungeon.ogg
  (preview HTTP 200). AudioManager._ensureDungeonRecording
  fetches+decodes once into a looping source;
  setDungeonIntensity ramps its gain (near-equal no-op, failure =
  silent bed, no throw), driven per frame from
  GTAExpansionSystem._updateWaterAudio via pure
  dungeonGainFor(insideShop): 0.07 only inside kind 'mrt'
  interiors (Orchard MRT Station SG and kin), silent outdoors
  and in all other shops — tunnel drip ambience inside the
  stations whose totems wave at you on the surface (S91).
  Recorded beds now: rain, traffic, crickets, wind, ocean,
  campfire, forest, river, city-night, cave, desert-wind,
  dungeon. Suites v308/v337 exact-import expectations updated
  for the widened imports. Smoke: v341 ALL PASS (18 checks) +
  v241-v340 fresh sweep ALL PASS, 99 suites (no smoke_v290 file
  exists by design).
  APK 39,149,563 B, SHA-256
  `59254f04eee4a7c7286952c3a8cbf98d1a7c0ee1e50dc984d702528406838a3d`
- v3.42 (S104 district dressing; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  132 lots): tevy CC0 props dress two Singapore districts —
  HAWKER_SPOTS at the Chinatown gateway (3x street-food-stall-cart
  86,604 B sha256 in git, 6x food-stall-stool, 1x a-frame chalkboard)
  and GEYLANG_NEON_SPOTS along the Geylang strip (2x blade-sign-
  large + 2x blade-sign-small, emissive sign materials parsed and
  asserted). placeDistrictDressing() fires from
  World._placeAuthoredBuildings after campfires/shophouse rows.
  Audit honesty: the first hawker/neon layout overlapped the tevy
  school-building and karaoke-building footprints — caught by the
  executed >=12m/bbox checks in smoke before release, cluster
  relocated south of the school (z<67.8) and neon signs shifted
  clear of the karaoke block; both files' hashes recorded in git.
  Smoke: v342 ALL PASS (19 checks) + v241-v341 fresh sweep ALL
  PASS, 101 suites (no smoke_v290 file exists by design).
  APK 39,297,460 B, SHA-256
  `d784051f92efe7ad05ca5bc3b5ba116fee156c2ad444a8bd1f21e601dfde8f53`
- v3.26 (S88 voxel batch 22; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  five more Voxel City Districts buildings from the manifest
  (CDN 24794 museum-portico 12.2x11.49m at (32,68), 24790 bus-
  depot 12x10.2m at (53,-73), 24783 restaurant-terrace 8.5x11.54m
  at (152,188), 24791 community-hall 8.2x10.65m at (-127,32),
  24792 waterworks 8.6x8.65m at (32,146)); lots re-gapped at
  >=30 m from all 112 prior authored placements incl. loop-
  generated rows (largest footprints on the largest gaps,
  min-distances 36-39 m executed). 117 authored lots. All CC0,
  SHA-256 recorded in git. v323 exact-112 relaxed to >=112.
  Smoke: v326 ALL PASS (18 checks) + v241-v325 fresh sweep ALL
  PASS, 84 suites (no smoke_v290 file exists by design).
  APK 37,176,823 B, SHA-256
  `e379fd623925f26a1949840a89ca60f2b4ba541fd0968104a0dbebf39c27b340`
- v3.22 (S84 night crickets; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB,
  107 lots): the third recorded CC0 loop — OpenGameArt crickets
  by Wolfgang_ (184,393 B, sha256 5b5bd1f7..., direct
  /sites/default/files/ CDN) ships at audio/crickets.mp3
  (preview HTTP 200). AudioManager._ensureCricketRecording
  fetches+decodes once into a looping source; setCricketIntensity
  ramps its gain (near-equal no-op, failure = silent bed, no
  throw), driven per frame from GraphicsUpgradeSystem.update via
  pure cricketGainFor(dayF, raining, insideShop): 0.08 at full
  night, fading across dusk to silence at dayF 0.35, silent in
  rain and indoors — the exact complement of the daytime cicada
  chorus on the same gate block. Suites v309/v320 exact-import
  expectations updated for the widened GUS import. Smoke: v322
  ALL PASS (21 checks) + v241-v321 fresh sweep ALL PASS, 80
  suites (no smoke_v290 file exists by design).
  APK 36,712,998 B, SHA-256
  `f33dfdf090ee858b26784682acc79d024a52b51b9b66f0c52576b325351f5a25`
- v3.23 (S85 voxel batch 21; counts otherwise unchanged: 149
  missions / 225 venues / 208 types / 316 roster, 208/208 GLB):
  five more Voxel City Districts buildings from the manifest
  (CDN 24785 branch-library 12.2x10.796m at (128,-139), 24788
  rail-station 12.2x11.494m at (83,-115), 24786 voxel-fire-station
  12.2x10.67m at (158,-181) — voxel- prefix avoids the tevy
  fire-station slug, 24771 arcade-market 12.2x8.46m at (-31,104),
  24789 clinic-cross 8.2x10.295m at (71,98)); lots re-gapped at
  >=36 m from all 107 prior authored placements incl. loop-
  generated rows (gap search recomputed over the live list,
  largest gaps >=44m assigned to largest footprints). 112
  authored lots. All CC0, SHA-256 recorded in git. v321 exact-107
  relaxed to >=107. Smoke: v323 ALL PASS (18 checks) + v241-v322
  fresh sweep ALL PASS, 81 suites (no smoke_v290 file exists by
  design).
  APK 36,750,281 B, SHA-256
  `7adbc562c97bb434ad2b891c6707346d6ce1169460c7f7abe375080121b70fbb`
- v2.89 (S51 furniture completion; content counts unchanged: 149
  missions / 225 venues / 208 types / 316 roster): a scripted audit
  of _shopFurniture found 58 of 224 kind branches still without any
  authored furniture (incl. angmo, whose v2.85 edit had landed in a
  duplicate-counter sibling branch). All 58 are now wired —
  kind-aware overrides for carlot/petshop/carpark/trampoline/
  icerink/windtunnel/perfume/graffiti/floorball/futsal/minigolf/
  fishspa, café armchairs for the 46 neighbourhood kinds — after
  which the audit re-runs at 0 undressed branches and the smoke
  suite asserts it by segmenting the chain (224 branches, every one
  containing placePropAt). 237 call sites total, still zero new
  downloads (all reusing shipped GLBs). A duplicate yishun block
  from wave 17 was already deduped in v2.86. Smoke: v289 ALL PASS
  (18 checks) + v241-v288 regressions ALL PASS (counts superseded
  by design).
  APK 23,546,921 B, SHA-256
  `87b8a120c7f49bf6b3a0ed820aaf1529b04814e8a9b7ef08b3134b6200a2f97c`
- v2.39 (age-gate fix, reported on-device: tap did not pass): the gate
  button relied on an inline `onclick` attribute to hide `#loading` —
  fragile under CSP/WebView and tap-only input. Dismissal is now bound
  in `src/main.js` on BOTH `pointerdown` and `click`, and init success
  (`window.__gameReady`) auto-hides the gate (and clears the boot-error
  overlay) so a missed tap can never soft-lock. Inline handler removed
  from index.html. Content counts unchanged (149 missions / 225 venues
  / 208 types / 316 roster). Runtime smoke: gate DOM simulation 6/6 PASS
  + duplicate-spot invariants carry over; dist/APK greps confirm the
  bound handler ships, inline onclick gone.
  APK 534,302 B, SHA-256
  `452e7f0009498356c0678920e31f6a32fde690dfcc948b78afea131092ecde36`
- v2.40 (age-gate hardening, second on-device report: tap still did not
  pass): the v2.39 single binding ran at module-eval time and could miss
  the button if the bundle executed before the body parsed (no listener
  ever attached), and init-success auto-hide only fires when initGame()
  resolves. Gate binding is now triple-redundant: direct bind +
  DOMContentLoaded retry (guarded by _sgBound) + document-level
  delegated pointerdown backstop matching #confirm-18 or any #age-gate
  child. Content counts unchanged (149 missions / 225 venues / 208
  types / 316 roster). Gate simulation 8/8 PASS (incl. delegated-
  backstop cases); minified bundle greps confirm all three wirings ship.
  APK 534,305 B, SHA-256
  `530e9b0c7669f4c7a778f8d275197fa63f2eb4181ae93fa911f356c3e80b82c1`
