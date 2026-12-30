/**
 * Audio Manager for Singapore Streets
 * Integrates: SpatialAudio 3D, SingaporeRadio, VoiceSynthesizer,
 *              engine/ambient sounds, collisions, horn, police sirens
 */

import { SpatialAudioSystem } from './SpatialAudio.js';
import { SingaporeRadioContent } from './SingaporeRadio.js';
import { VoiceSynthesizer } from './VoiceSynthesizer.js';
import { SingaporeVoiceProfiles } from './SingaporeVoices.js';
import { duckedMusicVolume } from '../tuning.js';

// Pure gain curves for the rain/thunder system (unit-testable headless).
export function rainGainFor(intensity) {
    const x = Math.min(1, Math.max(0, intensity || 0));
    return Math.pow(x, 1.5) * 0.22;
}
export function thunderGainFor(intensity) {
    const x = Math.min(1, Math.max(0, intensity ?? 0.7));
    return 0.08 + 0.5 * x;
}

// Surface-aware footsteps (v2.96): World ground is a 500x500 grass plane
// with a 440x440 urban-concrete slab (|x|,|z| <= 220) over it; shop
// interiors are hard floors. Pure + unit-testable headless.
export const FOOTSTEP_SURFACES = {
    pavement: { freq: 420, gain: 0.07, rate: 1.0 },
    grass: { freq: 260, gain: 0.05, rate: 0.72 },
    floor: { freq: 620, gain: 0.09, rate: 1.08 },
};
export function footstepParamsFor(surface, wet = false) {
    const key = FOOTSTEP_SURFACES[surface] ? surface : 'pavement';
    const base = FOOTSTEP_SURFACES[key];
    // Wet pavement splashes duller/louder/slower; indoor floors stay dry
    // and grass already reads soft, so only pavement changes (v2.97).
    if (!wet || key !== 'pavement') return base;
    return { freq: Math.round(base.freq * 0.75), gain: base.gain * 1.15, rate: base.rate * 0.92 };
}
export function footstepSurfaceFor(x, z, insideShop = null) {
    if (insideShop) return 'floor';
    return (Math.abs(x || 0) > 220 || Math.abs(z || 0) > 220) ? 'grass' : 'pavement';
}
// Shoreline ambience (v3.08, S70): distance outside a water rect drives
// a gentle lapping-water loop gain. Pure + unit-testable headless.
export function distToRects(x, z, rects) {
    let best = Infinity;
    for (const r of rects || []) {
        const dx = Math.max(Math.abs((x || 0) - r.x) - r.hw, 0);
        const dz = Math.max(Math.abs((z || 0) - r.z) - r.hd, 0);
        const d = Math.hypot(dx, dz);
        if (d < best) best = d;
    }
    return best;
}
// Cicada chorus (v3.09, S71): tropical insects live on the grass beyond
// the 440x440 urban slab (same bounds as footstepSurfaceFor), never
// indoors or on pavement. Pure + unit-testable headless.
// City traffic bed level (v3.20, S82): louder by day, quieter at
// night, slightly louder in rain (wet-road roar). Pure + testable.
export function trafficGainFor(dayF, raining) {
    const d = Math.min(1, Math.max(0, dayF || 0));
    return Math.min(0.14, 0.03 + 0.07 * d + (raining ? 0.02 : 0));
}

// Night cricket bed level (v3.22, S84): full after dark, fading out
// across dusk (dayF 0.35 -> 0), silent in rain or indoors. Pure.
// Ambient wind bed level (v3.24, S86): low breeze outdoors, storm
// wind in rain, silent indoors. Pure + unit-testable headless.
export function windBedGainFor(raining, insideShop = null) {
    if (insideShop) return 0;
    return raining ? 0.09 : 0.025;
}

// Campfire crackle level (v3.27, S89): linear 0.14 at the fire pit to
// silence at 25 m. Pure + unit-testable headless.
export function campfireGainFor(dist) {
    const d = dist;
    if (!(d < 25)) return 0;
    return 0.14 * (1 - Math.max(0, d) / 25);
}

// Forest bed level (v3.33, S95): grass-ring daytime ambience — full
// 0.06 in daylight on grass, silent on pavement/indoors/in rain and
// fading out at dusk (dayF<0.2). Pure + unit-testable headless.
// Desert-wind bed level (v3.38, S100): hot exposed-grass midday wind —
// ramps in as dayF passes 0.6 to full 0.05 at noon, silent on
// pavement/indoors/in rain. Pure + unit-testable headless.
export function desertWindGainFor(dayF, raining, insideShop = null, surface = null) {
    if (raining || insideShop || surface !== 'grass') return 0;
    const heat = Math.min(1, Math.max(0, ((dayF || 0) - 0.6) / 0.4));
    return 0.05 * heat;
}

export function forestGainFor(dayF, raining, insideShop = null, surface = null) {
    if (raining || insideShop || surface !== 'grass') return 0;
    const d = Math.min(1, Math.max(0, dayF || 0));
    return 0.06 * Math.min(1, d * 1.5);
}

// City-at-night bed level (v3.36, S98): night-weighted urban hum —
// full 0.07 after dark, fading out by dayF 0.5, silent indoors.
// Pure + unit-testable headless.
// Cave/tunnel drip bed level (v3.37, S99): linear 0.10 at the tunnel
// portal rect to silence at 30 m. Pure + unit-testable headless.
// Dungeon/tunnel drip level (v3.41, S103): only inside MRT station
// interiors (shop kind 'mrt'), silent everywhere else. Pure.
export function dungeonGainFor(insideShop) {
    return insideShop === 'mrt' ? 0.07 : 0;
}

export function caveGainFor(dist) {
    const d = dist;
    if (!(d < 30)) return 0;
    return 0.10 * (1 - Math.max(0, d) / 30);
}

export function cityNightGainFor(dayF, raining, insideShop = null) {
    if (insideShop) return 0;
    const night = Math.min(1, Math.max(0, (0.5 - (dayF || 0)) / 0.5));
    return 0.07 * night;
}

export function cricketGainFor(dayF, raining, insideShop = null) {
    if (raining || insideShop) return 0;
    const night = Math.min(1, Math.max(0, (0.35 - (dayF || 0)) / 0.35));
    return 0.08 * night;
}

export function cicadaGainForPos(x, z, insideShop = null) {
    if (insideShop) return 0;
    return (Math.abs(x || 0) > 220 || Math.abs(z || 0) > 220) ? 0.05 : 0;
}

export function waterGainFor(dist) {
    const d = dist;
    if (!(d < 60)) return 0;
    if (d <= 8) return 0.14;
    return 0.14 * (1 - (d - 8) / 52);
}

export function windGainFor(speedRatio) {
    const x = Math.min(1, Math.max(0, speedRatio || 0));
    const t = Math.min(1, Math.max(0, (x - 0.25) / 0.75));
    return t * t * 0.2;
}
export function sprayGainFor(speedRatio) {
    const x = Math.min(1, Math.max(0, speedRatio || 0));
    return x * x * 0.14;
}
export function backfireGainFor(intensity) {
    const x = Math.min(1, Math.max(0, intensity ?? 0.7));
    return 0.1 + 0.3 * x;
}
export const TRAFFIC_BULLETINS = [
    'Traffic update: the PIE heading into the city is slow near Kallang, expect delays of about ten minutes.',
    'The CTE is building up from Serangoon Road. Consider using the KPE instead.',
    'East Coast Parkway is moving well. Heavy rain reported near Bedok, drive carefully.',
    'The AYE towards Tuas is congested at the Alexandra stretch. Peak ERP rates are in effect.',
    'Traffic is easing across the island. Travel safe, and thank you for listening.',
];
export function trafficBulletinFor(hour, idx) {
    const n = TRAFFIC_BULLETINS.length;
    return TRAFFIC_BULLETINS[((Math.floor(idx) % n) + n) % n];
}
export function stationIdLine(name) {
    return `You're listening to ${name} on Singapore Streets Radio.`;
}
export const SLOT_WIN_NOTES = [523.25, 659.25, 783.99, 1046.5];
export function slotWinGainFor(intensity) {
    const x = Math.min(1, Math.max(0, intensity ?? 0.8));
    return 0.06 + 0.12 * x;
}
export function birdsongGainFor(intensity) {
    const x = Math.min(1, Math.max(0, intensity ?? 0.6));
    return 0.02 + 0.05 * x;
}

// Per-family engine voices (v2.63): exact legacy configs for the four
// hand-tuned types, two-stroke putter for bikes/scooters, diesel thrum
// for trucks/buses/tractors, generic car otherwise. Pure + headless-testable.
export function engineConfigFor(vehicleType) {
    const t = String(vehicleType || '');
    const exact = {
        'singaporeTaxi': { baseFreq: 80, rpm: 2500, gain: 0.1, wave: 'sawtooth', putter: false },
        'mpv': { baseFreq: 70, rpm: 2200, gain: 0.08, wave: 'sawtooth', putter: false },
        'cityBus': { baseFreq: 60, rpm: 1800, gain: 0.12, wave: 'sawtooth', putter: false },
        'singaporePolice': { baseFreq: 90, rpm: 2800, gain: 0.15, wave: 'sawtooth', putter: false },
    }[t];
    if (exact) return { ...exact };
    if (/bike|scooter|motorcycle/i.test(t)) return { baseFreq: 110, rpm: 5200, gain: 0.07, wave: 'square', putter: true };
    if (/truck|bus|tractor/i.test(t)) return { baseFreq: 55, rpm: 2000, gain: 0.12, wave: 'sawtooth', putter: false };
    return { baseFreq: 75, rpm: 2400, gain: 0.1, wave: 'sawtooth', putter: false };
}

// Master limiter settings: with horns, crashes, radio and engine all summed,
// peaks clip at the destination; a compressor keeps them in check. Values
// follow common game-audio limiter practice (threshold -6, ratio 20, 3 ms
// attack, 250 ms release).
export const LIMITER_SETTINGS = { threshold: -6, knee: 6, ratio: 20, attack: 0.003, release: 0.25 };

export class AudioManager {
    constructor() {
        this.audioContext = null;
        this.spatialAudio = null;
        this.radioStations = {};
        this.currentStation = null;
        this.voiceSynthesizer = null;
        this.voiceProfiles = SingaporeVoiceProfiles;
        this.engineSounds = new Map(); // vehicleId -> { osc, stop, updateRPM }
        this.volumes = { master: 1, music: 1, sfx: 1, voice: 1 }; // v4.85: SettingsOverlay volume setters (were missing -> save threw)
        this.masterGain = null;
        this.masterLimiter = null;
        this.init();
    }

    async init() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            // v4.32: WebView creates the context SUSPENDED at boot (before any
            // gesture) — without resume-on-gesture the game is silent on
            // device. Resume on first pointer/key, and when the tab returns.
            const resumeAudio = () => {
                if (this.audioContext?.state === 'suspended') this.audioContext.resume().catch(() => {});
            };
            resumeAudio();
            try {
                window.addEventListener('pointerdown', resumeAudio);
                window.addEventListener('keydown', resumeAudio);
                document.addEventListener('visibilitychange', () => {
                    // v4.118: suspend when hidden (ambience beds ran forever in background)
                    if (document.hidden) { try { this.audioContext?.suspend?.(); } catch (e) { /* ignore */ } }
                    else resumeAudio();
                });
            } catch (e) { /* ignore */ }
            // v4.85: master gain bus — every destination connect in this
            // class routes through masterGain so setMasterVolume works.
            try {
                this.masterGain = this.audioContext.createGain();
                this.masterGain.gain.value = this.volumes.master;
                // Limiter between the master bus and the speakers.
                try {
                    const lim = this.audioContext.createDynamicsCompressor();
                    lim.threshold.value = LIMITER_SETTINGS.threshold;
                    lim.knee.value = LIMITER_SETTINGS.knee;
                    lim.ratio.value = LIMITER_SETTINGS.ratio;
                    lim.attack.value = LIMITER_SETTINGS.attack;
                    lim.release.value = LIMITER_SETTINGS.release;
                    this.masterGain.connect(lim);
                    lim.connect(this.audioContext.destination);
                    this.masterLimiter = lim;
                } catch (e) {
                    this.masterGain.connect(this.audioContext.destination);
                }
            } catch (e) { this.masterGain = this.audioContext.destination; }
            // v4.86: category buses between sources and masterGain.
            // Music/ambience methods route to musicGain, everything else
            // to sfxGain (scripted by method range; counts in S245).
            try {
                this.musicGain = this.audioContext.createGain();
                this.musicGain.gain.value = this.volumes.music;
                this.musicGain.connect(this.masterGain);
                this.sfxGain = this.audioContext.createGain();
                this.sfxGain.gain.value = this.volumes.sfx;
                this.sfxGain.connect(this.masterGain);
            } catch (e) { this.musicGain = this.masterGain; this.sfxGain = this.masterGain; }
            // Initialize SpatialAudio for 3D positional audio
            this.spatialAudio = new SpatialAudioSystem(this.game, this.audioContext); // v4.138: shared context
            // Initialize VoiceSynthesizer for NPC speech
            // v4.357: reuse the window.voiceSynth singleton (was a second
            // competing instance; both wrapped the same speech engine).
            this.voiceSynthesizer = (typeof window !== 'undefined' && window.voiceSynth) || new VoiceSynthesizer();
            // Set up Singapore radio stations
            this.setupSingaporeRadio();
        } catch (e) {
            console.warn('Web Audio API not supported:', e);
        }
    }

    setGame(game) {
        this.game = game;
        if (this.spatialAudio) this.spatialAudio.game = game;
    }

    // v4.85: volume setters called by SettingsOverlay.applySound (these
    // methods did not exist — every settings save threw TypeError after
    // persisting, skipping controls/touch application). Master routes
    // through masterGain; voice applies at speak() utterance volume;
    // music/sfx are stored preferences (no category buses exist yet —
    // ambience/one-shot gains connect straight to masterGain).
    _clampVol(v) {
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
    }

    setMasterVolume(v) {
        this.volumes.master = this._clampVol(v);
        try {
            if (this.masterGain && this.audioContext) {
                this.masterGain.gain.setTargetAtTime(this.volumes.master, this.audioContext.currentTime, 0.03);
            }
        } catch (e) { /* ignore */ }
    }

    setMusicVolume(v) {
        this.volumes.music = this._clampVol(v);
        this._applyMusicGain();
    }

    // v4.458: duck the game music bus while Spotify foreground playback is
    // active so streaming stays audible; restores the last user volume on
    // unduck. No-op when the audio graph is unavailable.
    setMusicDuck(ducked) {
        this._musicDucked = !!ducked;
        this._applyMusicGain();
    }

    _applyMusicGain() {
        if (!this.musicGain || !this.audioContext) return;
        const base = this.volumes?.music ?? 0.7;
        const target = duckedMusicVolume(base, this._musicDucked);
        try {
            this.musicGain.gain.setTargetAtTime(target, this.audioContext.currentTime, 0.03);
        } catch (e) { /* ignore */ }
    }

    setSFXVolume(v) {
        this.volumes.sfx = this._clampVol(v);
        try {
            if (this.sfxGain && this.audioContext) {
                this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, this.audioContext.currentTime, 0.03);
            }
        } catch (e) { /* ignore */ }
    }
    setVoiceVolume(v) { this.volumes.voice = this._clampVol(v); }

    setupSingaporeRadio() {
        this.radioStations = {
            '988': {
                name: '988 NOW',
                frequency: '988 FM',
                genre: 'English Hits & Talk',
                dj: 'The Morning Show with John & Jill',
                songs: [
                    { artist: 'Taylor Swift', title: 'Anti-Hero', year: 2022 },
                    { artist: 'Ed Sheeran', title: 'Shape of You', year: 2017 },
                    { artist: 'The Weeknd', title: 'Blinding Lights', year: 2019 }
                ],
                commercials: [
                    'NTUC FairPrice - Everyday low prices for Singapore families',
                    'Singtel - The future is now, connect with Singtel 5G',
                    'DBS Bank - Live more, bank less with DBS digibank',
                    'Grab - Book your ride in seconds with Grab',
                    "McDonald's Singapore - I'm lovin' it, McDonald's",
                    'Starbucks Singapore - Your daily coffee ritual'
                ],
                trafficUpdates: [
                    'Heavy traffic on CTE towards city, accident at Braddell Road',
                    'PIE westbound clear, smooth flow to Tuas',
                    'ERP rates: Orchard $3.00, CBD $2.50 during peak hours',
                    'ECP eastbound moderate, expect delays near Changi'
                ],
                news: [
                    'Singapore GDP grew 3.2% in Q3, beating expectations',
                    'New MRT line to open next year, reducing commute times',
                    'HDB resale prices continue to rise in mature estates',
                    'National Day Parade 2026 preparations begin at Marina Bay'
                ]
            },
            '875': {
                name: 'FM87',
                frequency: '87.5 FM',
                genre: 'Mandarin Hits & Talk',
                dj: '早安你好 with 阿明 and 小丽',
                songs: [
                    { artist: '周杰伦 Jay Chou', title: '告白气球', year: 2016 },
                    { artist: '林俊杰 JJ Lin', title: '修炼爱情', year: 2013 },
                    { artist: '五月天 Mayday', title: '突然好想你', year: 2008 }
                ],
                commercials: [
                    'FairPrice - 新鲜好货，天天低价',
                    'Singtel - 5G网络，连接未来',
                    'DBS - 简单银行，智慧生活',
                    'Grab - 一键叫车，方便快捷',
                    '麦当劳 - 我就喜欢',
                    'Starbucks - 你的每日咖啡仪式'
                ],
                trafficUpdates: [
                    'CTE往市区方向车流量大，Braddell路发生事故',
                    'PIE西行顺畅，往Tuas方向无阻',
                    'ERP收费：Orchard $3.00，CBD $2.50 高峰时段',
                    'ECP东行适中，Changi附近有延误'
                ],
                news: [
                    '新加坡第三季度GDP增长3.2%，超出预期',
                    '新地铁线路明年开通，缩短通勤时间',
                    '组屋转售价格在成熟组屋区继续上涨',
                    '2026年国庆庆典准备在Marina Bay开始'
                ]
            },
            '913': {
                name: 'One FM 91.3',
                frequency: '91.3 FM',
                genre: 'Malay Hits & Talk',
                dj: 'Pagi Di Radio',
                songs: [
                    { artist: 'Siti Nurhaliza', title: 'Cintaku', year: 2018 },
                    { artist: 'M. Nasir', title: 'Balqis', year: 2015 },
                    { artist: 'Yuna', title: 'Lest We Forget', year: 2020 }
                ],
                commercials: [
                    'FairPrice - Baru bareng, harga lebih rendah',
                    'Maxis - Did anda tahu? Maxis 5G memukau',
                    'Grab - Sila Grab untuk kemudahan',
                    'Maybank - Jadual simpanan Anda',
                    'MCD - Citarasa makan yang sedap',
                    'ASTRO - Nonton drama tonton ASTRO'
                ],
                trafficUpdates: [
                    'Lebuhraya Abdullah Khalid padat, kecedera di Klang',
                    'Jalan Tun Razak lancar, arah selatan',
                    'Toll Plaza PLUS ramai pengguna',
                    'Jalan Kepong raya, laras sekali pun'
                ],
                news: [
                    'Berita terbaru dari dunia',
                    'Cuaca panas di Selat Malaka',
                    'KAKISTUDI meriah di Pekan Baru'
                ]
            },
            '950': {
                name: 'Class 95',
                frequency: '95.0 FM',
                genre: 'Gold Classics',
                dj: 'Class 95 Morning',
                songs: [
                    { artist: 'Elvis Presley', title: "Can't Help Falling in Love", year: 1961 },
                    { artist: 'Frank Sinatra', title: 'My Way', year: 1969 },
                    { artist: 'The Beatles', title: 'Yesterday', year: 1965 }
                ],
                commercials: [
                    'Great Eastern - Protect what matters most',
                    'NTUC Income - Secure your family\'s future',
                    'DBS Treasures - Wealth management for the discerning',
                    'Grab - Your premier ride experience'
                ],
                trafficUpdates: [
                    'Orchard Road moderately trafficked',
                    'CBD expressway flowing smoothly',
                    'Marina Bay link clear'
                ],
                news: [
                    'Timeless classics remain popular',
                    'Community events this weekend',
                    'Retail sector holding steady'
                ]
            },
            '938': {
                name: 'CNA938', // v4.208 renamed from 938 NOW (real station)
                frequency: '93.8 FM',
                genre: 'News/Talk',
                dj: 'Current Affairs',
                songs: [
                    { artist: 'Billie Eilish', title: 'Bad Guy', year: 2019 },
                    { artist: 'Olivia Rodrigo', title: 'drivers license', year: 2021 },
                    { artist: 'Dua Lipa', title: "Don't Start Now", year: 2020 }
                ],
                commercials: [
                    'SILA - Selamat datang di SILA',
                    'Gov.sg - Informasi terkini',
                    'Grab - Book your ride today',
                    'Singtel - 5G membawa masa depan'
                ],
                trafficUpdates: [
                    'Articulated lorries on AYE, expect delays',
                    'Cordon ERP in effect at Kallang',
                    'Marina Coastal Expressway clear'
                ],
                news: [
                    'Latest developments in parliament',
                    'Public transport upgrades',
                    'Weather update: afternoon showers possible'
                ]
            },
            '987': {
                name: '987FM',
                frequency: '98.7 FM',
                genre: 'Pop Hits',
                dj: '987 Breakfast',
                songs: [
                    { artist: 'Coldplay', title: 'Viva La Vida', year: 2008 },
                    { artist: 'Imagine Dragons', title: 'Believer', year: 2017 },
                    { artist: 'Billie Eilish', title: 'Bad Guy', year: 2019 }
                ],
                commercials: [
                    'Great Eastern - Protect what matters most',
                    'DBS Bank - Bank better',
                    'Grab - Book your ride',
                    'Singapore Pools - Play responsibly'
                ],
                trafficUpdates: [
                    'Smooth flow on the PAN Island',
                    'Buona Vista interchange moderate',
                    'East Coast Parkway clear'
                ],
                news: [
                    'Trending topics online',
                    'New releases this week',
                    'Chart topper updates'
                ]
            },
            '1035': {
                name: 'Channel U',
                frequency: '103.5 FM',
                genre: 'Mandarin Pop',
                dj: 'U FM',
                songs: [
                    { artist: 'Eason Chan', title: '告五輪', year: 2019 },
                    { artist: 'Jam Hsiao', title: '怎麼了', year: 2018 },
                    { artist: 'Na Jia', title: '愛的力量', year: 2020 }
                ],
                commercials: [
                    'FairPrice - 亲手挑选，品质保证',
                    'Singtel - 畅享5G',
                    'Grab - 一键叫车',
                    'DBS - 享生活'
                ],
                trafficUpdates: [
                    '实在北部高峰期',
                    '外环高速顺畅',
                    '淡马锡隧道人潮多'
                ],
                news: [
                    '娱乐圈动态',
                    '热门综艺',
                    '音乐榜单更新'
                ]
            },
            '1003': {
                name: '100.3 FM',
                frequency: '100.3 FM',
                genre: 'Tamil Hits',
                dj: 'Vanakkam',
                songs: [
                    { artist: 'Arjuna', title: 'Mannipaaya', year: 2018 },
                    { artist: 'Mala', title: 'Manasilaayo', year: 2019 },
                    { artist: 'Divine', title: 'Mersal Main Theme', year: 2018 }
                ],
                commercials: [
                    'FairPrice - Setiap hari harga terjangkau',
                    'Grab - Menjejaki kemudahan',
                    'DBS - Bank for the community',
                    'TSC - Taman Selatan Community'
                ],
                trafficUpdates: [
                    'Jalan Besar junction keruh',
                    'Rochor Canal Lane lancar',
                    'Kallang Wave Mall ramai pengunjung'
                ],
                news: [
                    'Komuniti mendengar',
                    'Acara komunitas ini minggu ini',
                    'Kenyataan terkini'
                ]
            }
        };
    }

    // ============ ENGINE SOUNDS ============

    createEngineSound(vehicleId, vehicleType = 'singaporeTaxi', position = [0, 0, 0]) {
        if (!this.audioContext || !this.spatialAudio) return null;

        const config = engineConfigFor(vehicleType);

        // Register as a spatial sound source so it pans in 3D
        const spatialSource = this.spatialAudio.registerSound(vehicleId, {
            position,
            volume: config.gain,
            type: 'engine',
            refDistance: 10,
            maxDistance: 100
        });

        if (!spatialSource) return null;

        // Procedural engine oscillator chain: osc -> filter -> gain -> panner -> compressor
        const osc = this.audioContext.createOscillator();
        const filter = this.audioContext.createBiquadFilter();
        const gainNode = this.audioContext.createGain();

        osc.type = config.wave || 'sawtooth';
        osc.frequency.setValueAtTime(config.baseFreq, this.audioContext.currentTime);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(config.baseFreq * 4, this.audioContext.currentTime);
        filter.Q.value = 1;

        osc.connect(filter);
        filter.connect(gainNode);
        gainNode.gain.setValueAtTime(config.gain, this.audioContext.currentTime);
        gainNode.connect(spatialSource.panner); // v4.351: panner only (direct-bus double-connect defeated attenuation)
        // Two-stroke putter (v2.63): LFO amplitude modulation for bikes.
        let lfo = null; let lfoGain = null; // v4.351: retained for stopEngineSound cleanup
        if (config.putter) {
            try {
                lfo = this.audioContext.createOscillator();
                lfo.type = 'square';
                lfo.frequency.setValueAtTime(8, this.audioContext.currentTime);
                lfoGain = this.audioContext.createGain();
                lfoGain.gain.value = config.gain * 0.6;
                lfo.connect(lfoGain);
                lfoGain.connect(gainNode.gain);
                lfo.start();
            } catch (e) { lfo = null; lfoGain = null; }
        }

        // RPM-based frequency sweep
        let rpmPercent = 0;
        const updateRPM = (rp) => {
            rpmPercent = Math.max(0, Math.min(1, rp));
            const ratio = rpmPercent;
            osc.frequency.setValueAtTime(config.baseFreq * (0.8 + ratio * 2), this.audioContext.currentTime);
            filter.frequency.setValueAtTime(config.baseFreq * 4 * ratio, this.audioContext.currentTime);
            gainNode.gain.setValueAtTime(0.1 + ratio * 0.4, this.audioContext.currentTime);
            if (lfo) lfo.frequency.setValueAtTime(6 + ratio * 26, this.audioContext.currentTime);
        };

        osc.start();
        this.engineSounds.set(vehicleId, { osc, filter, gainNode, lfo, lfoGain, stop: osc.stop.bind(osc), updateRPM });
        return { osc, updateRPM };
    }

    setEngineRPM(vehicleId, rpmPercent) {
        const s = this.engineSounds.get(vehicleId);
        if (s && s.updateRPM) s.updateRPM(rpmPercent);
    }

    stopEngineSound(vehicleId) {
        const s = this.engineSounds.get(vehicleId);
        if (s) {
            const tStop = this.audioContext ? this.audioContext.currentTime + 0.5 : 0;
            try { s.stop(tStop); } catch (e) {}
            // v4.351: stop LFO + disconnect filter/gain (were orphaned per cycle)
            try { s.lfo?.stop?.(tStop); } catch (e) {}
            try { s.lfoGain?.disconnect?.(); } catch (e) {}
            try { s.gainNode?.disconnect?.(); } catch (e) {}
            try { s.filter?.disconnect?.(); } catch (e) {}
            this.engineSounds.delete(vehicleId);
        }
        this.spatialAudio?.unregisterSound(vehicleId);
    }

    // ============ HAWKER AMBIENCE ============

    playHawkerAmbience(position = [0, 0, 0]) {
        if (!this.audioContext || !this.spatialAudio) return;

        // Register as a spatial ambient source
        const source = this.spatialAudio.registerSound('hawker_ambience', {
            position,
            volume: 0.08,
            type: 'ambient',
            refDistance: 15,
            maxDistance: 150
        });
        if (!source) return;

        // Generate layered hawker noise buffer
        const bufferSize = this.audioContext.sampleRate * 0.5;
        const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * 0.01;
        }

        const noise = this.audioContext.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = this.audioContext.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 400;
        filter.Q.value = 0.7;

        noise.connect(filter);
        filter.connect(source.panner); // v4.351: panner only (direct connect made stopHawkerAmbience inaudible-to-stop)
        noise.start();
    }

    stopHawkerAmbience() {
        this.spatialAudio?.unregisterSound('hawker_ambience');
    }

    // ============ STEREO PANNER (2D UI sounds, argon-towers pattern) ============

    // Maps worldX in [-18, +18] to StereoPannerNode.pan in [-0.85, +0.85]
    worldXToPan(worldX = 0) {
        if (!Number.isFinite(worldX)) return 0;
        const normalized = Math.max(-1, Math.min(1, worldX / 18));
        return normalized * 0.85;
    }

    // Creates a positional StereoPannerNode connected to targetBus and executes
    // builderFn(panner, ctx, now). Falls back to a plain gain if StereoPannerNode
    // is unavailable. UI sounds route through this instead of connecting straight
    // to this.sfxGain, giving 2D left/right placement.
    playPanned(worldX = 0, builderFn = null, targetBus = 'sfx') {
        if (!this.audioContext) return null;
        const busNode = targetBus === 'music' ? this.musicGain : this.sfxGain;
        let panner;
        if (typeof this.audioContext.createStereoPanner === 'function') {
            panner = this.audioContext.createStereoPanner();
            panner.pan.setValueAtTime(this.worldXToPan(worldX), this.audioContext.currentTime);
            panner.connect(busNode);
        } else {
            panner = this.audioContext.createGain();
            panner.connect(busNode);
        }
        if (typeof builderFn === 'function') {
            builderFn(panner, this.audioContext, this.audioContext.currentTime);
        }
        return panner;
    }

    // ============ POLICE SIRENS ============

    playPoliceSiren(position = [0, 0, 0]) {
        if (!this.audioContext || !this.spatialAudio) return;

        // v4.131: called every sim step while wanted >= 1 — one registered
        // source + one 2s pattern per window; steps in between only move
        // the panner. Was: new gain/panner nodes + 5 oscillators + a
        // timeout per step (node-chain leaks, stacked blips in chases).
        const now = this.audioContext.currentTime;
        if (this._sirenUntil && now < this._sirenUntil) {
            this.spatialAudio.updateSoundPosition?.('police_siren', position);
            return;
        }

        // Register as spatial source so siren pans with camera movement
        const source = this.spatialAudio.registerSound('police_siren', {
            position,
            volume: 0.4,
            type: 'siren',
            refDistance: 15,
            maxDistance: 120
        });
        if (!source) return;
        this._sirenUntil = now + 2.0;

        source.panner.positionX.setTargetAtTime(position[0], now, 0.02);
        source.panner.positionY.setTargetAtTime(position[1], now, 0.02);
        source.panner.positionZ.setTargetAtTime(position[2], now, 0.02);

        const freq1 = 500;
        const freq2 = 1000;

        // Alternating siren pattern: 500Hz / 1000Hz every 0.5s
        const pattern = [
            [freq1, 0], [freq2, 0.5], [freq1, 1.0], [freq2, 1.5], [freq1, 2.0]
        ];

        pattern.forEach(([freq, t]) => {
            const osc = this.audioContext.createOscillator();
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, now + t);
            osc.connect(source.panner); // v4.351: panner only
            osc.start(now + t);
            osc.stop(now + t + 0.1);
        });

        // Fade out gain then unregister — only if this source is still the
        // registered one (v4.131: a stale timer must not kill a newer siren)
        source.gain.gain.setTargetAtTime(0, now + 2, 0.5);
        const srcRef = source;
        setTimeout(() => {
            if (this.spatialAudio?.soundSources?.get('police_siren') === srcRef) {
                this.spatialAudio.unregisterSound('police_siren');
            }
        }, 2500);
    }

    // ============ COLLISION SOUNDS ============

    playCollision(impactForce, position = [0, 0, 0]) {
        if (!this.audioContext || !this.spatialAudio) return;

        const source = this.spatialAudio.registerSound('collision', {
            position,
            volume: Math.min(0.5, impactForce * 0.05),
            type: 'impact',
            refDistance: 8,
            maxDistance: 80
        });
        if (!source) return;

        const now = this.audioContext.currentTime;
        source.panner.positionX.setTargetAtTime(position[0], now, 0.02);
        source.panner.positionY.setTargetAtTime(position[1], now, 0.02);
        source.panner.positionZ.setTargetAtTime(position[2], now, 0.02);

        const osc = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(Math.max(20, 200 - impactForce * 10), now);
        gainNode.gain.setValueAtTime(Math.min(0.5, impactForce * 0.05), now);

        osc.connect(gainNode);
        gainNode.connect(source.panner); // v4.351: panner only
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

        osc.start(now);
        osc.stop(now + 0.3);

        setTimeout(() => this.spatialAudio?.unregisterSound('collision'), 400);
    }

    // ============ SHARED NOISE BUFFER (skid / door / impacts) ============

    _noiseBuffer() {
        if (this._noiseBuf) return this._noiseBuf;
        const ctx = this.audioContext;
        const len = Math.floor(ctx.sampleRate * 0.5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this._noiseBuf = buf;
        return buf;
    }

    // ============ RAIN LOOP (driven by GraphicsUpgradeSystem weather) ============

    // v4.354 (AUDIO audit): recorded-bed lifecycle. Restart from cached
    // buffer when target > 0; on target 0 ramp down, stop + disconnect the
    // live source (buffer retained for cheap restart). Previously every
    // triggered bed ran forever at gain 0 (24 live nodes, 56MiB decoded).
    _playRecordedBed(rec, busNode, target, now, dur = 1.5) {
        if (!rec || !this.audioContext) return;
        try {
            if (target > 0 && !rec.src && rec.buffer) {
                const src = this.audioContext.createBufferSource();
                src.buffer = rec.buffer; src.loop = true;
                const g = this.audioContext.createGain(); g.gain.value = 0;
                src.connect(g); g.connect(busNode || this.audioContext.destination);
                src.start();
                rec.src = src; rec.gainNode = g;
            }
            const g = rec.gainNode;
            if (!g) return;
            g.gain.cancelScheduledValues?.(now);
            g.gain.setValueAtTime(g.gain.value, now);
            g.gain.linearRampToValueAtTime(target, now + dur);
            if (target <= 0 && rec.src) {
                try { rec.src.stop(now + dur + 0.15); } catch (e) { /* ignore */ }
                try { g.disconnect(); } catch (e) { /* ignore */ }
                rec.src = null; rec.gainNode = null;
            }
        } catch (e) { /* ignore */ }
    }

    // Recorded CC0 rain loop (v3.16, S78): OpenGameArt "Rain in the
    // Gutter Loop" (CC0, public/audio/city-rain.ogg) decoded once and
    // looped under the synthesized noise (which drops to 35% when the
    // recording is live). Any failure keeps the pure-noise rain.
    _ensureRainRecording() {
        if (this._rainRec || this._rainRecTried || !this.audioContext) return;
        this._rainRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/city-rain.ogg`)
            .then(r => { if (!r.ok) throw new Error('city-rain.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.sfxGain);
                src.start();
                this._rainRec = { src, gainNode: g, buffer: buf };
                if (!(this._rainTarget > 0)) { try { src.stop(); } catch (e) {} this._rainRec.src = null; this._rainRec.gainNode = null; } // v4.354
                if (this._rainTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._rainTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* synthesized rain stays */ });
    }

    // Recorded CC0 traffic bed (v3.20, S82): OpenGameArt "High traffic
    // road sounds" (CC0, public/audio/traffic.ogg) looped under the
    // city, gain driven by trafficGainFor(dayF, raining) from GUS.
    _ensureTrafficRecording() {
        if (this._trafficRec || this._trafficRecTried || !this.audioContext) return;
        this._trafficRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/traffic.ogg`)
            .then(r => { if (!r.ok) throw new Error('traffic.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.sfxGain);
                src.start();
                this._trafficRec = { src, gainNode: g, buffer: buf };
                if (!(this._trafficTarget > 0)) { try { src.stop(); } catch (e) {} this._trafficRec.src = null; this._trafficRec.gainNode = null; } // v4.354
                if (this._trafficTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._trafficTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* bed silent; synthesized city stays */ });
    }

    setTrafficIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._trafficTarget !== undefined && Math.abs(target - this._trafficTarget) < 0.005) return;
        this._trafficTarget = target;
        if (!this.audioContext) return;
        this._ensureTrafficRecording();
        this._playRecordedBed(this._trafficRec, this.sfxGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 night crickets (v3.22, S84): OpenGameArt "Crickets
    // Ambient Noise - loopable" by Wolfgang_ (CC0, audio/crickets.mp3),
    // gain from cricketGainFor (night only, dry, outdoors).
    _ensureCricketRecording() {
        if (this._cricketRec || this._cricketRecTried || !this.audioContext) return;
        this._cricketRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/crickets.mp3`)
            .then(r => { if (!r.ok) throw new Error('crickets.mp3'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._cricketRec = { src, gainNode: g, buffer: buf };
                if (!(this._cricketTarget > 0)) { try { src.stop(); } catch (e) {} this._cricketRec.src = null; this._cricketRec.gainNode = null; } // v4.354
                if (this._cricketTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._cricketTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent night bed; synthesized stays */ });
    }

    setCricketIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._cricketTarget !== undefined && Math.abs(target - this._cricketTarget) < 0.005) return;
        this._cricketTarget = target;
        if (!this.audioContext) return;
        this._ensureCricketRecording();
        this._playRecordedBed(this._cricketRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 wind bed (v3.24, S86): OpenGameArt "wind whoosh
    // loop" by SketchMan3 (CC0, public/audio/wind.ogg). Distinct from
    // setWindIntensity (vehicle-speed rush, synthesized).
    _ensureWindRecording() {
        if (this._windRec || this._windRecTried || !this.audioContext) return;
        this._windRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/wind.ogg`)
            .then(r => { if (!r.ok) throw new Error('wind.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._windRec = { src, gainNode: g, buffer: buf };
                if (!(this._windTarget > 0)) { try { src.stop(); } catch (e) {} this._windRec.src = null; this._windRec.gainNode = null; } // v4.354
                if (this._windBedTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._windBedTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent wind bed */ });
    }

    setWindBedIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._windBedTarget !== undefined && Math.abs(target - this._windBedTarget) < 0.005) return;
        this._windBedTarget = target;
        if (!this.audioContext) return;
        this._ensureWindRecording();
        this._playRecordedBed(this._windRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 ocean bed (v3.25, S87): SpritePilot "Ocean" loop
    // (CC0, public/audio/ocean.ogg, 13.2 s seamless) rides the same
    // shoreline proximity gain as the synthesized lap (x1.5 louder).
    _ensureOceanRecording() {
        if (this._oceanRec || this._oceanRecTried || !this.audioContext) return;
        this._oceanRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/ocean.ogg`)
            .then(r => { if (!r.ok) throw new Error('ocean.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._oceanRec = { src, gainNode: g, buffer: buf };
                if (!(this._oceanTarget > 0)) { try { src.stop(); } catch (e) {} this._oceanRec.src = null; this._oceanRec.gainNode = null; } // v4.354
                if (this._oceanTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._oceanTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* synthesized lap stays */ });
    }

    setOceanIntensity(gainValue) {
        const target = Math.min(0.3, Math.max(0, gainValue || 0));
        if (this._oceanTarget !== undefined && Math.abs(target - this._oceanTarget) < 0.005) return;
        this._oceanTarget = target;
        if (!this.audioContext) return;
        this._ensureOceanRecording();
        this._playRecordedBed(this._oceanRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 campfire crackle (v3.27, S89): SpritePilot
    // "Campfire" loop (CC0, public/audio/campfire.ogg), proximity gain
    // from campfireGainFor against the CAMPFIRE_SPOTS rects.
    _ensureCampfireRecording() {
        if (this._campfireRec || this._campfireRecTried || !this.audioContext) return;
        this._campfireRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/campfire.ogg`)
            .then(r => { if (!r.ok) throw new Error('campfire.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._campfireRec = { src, gainNode: g, buffer: buf };
                if (!(this._campfireTarget > 0)) { try { src.stop(); } catch (e) {} this._campfireRec.src = null; this._campfireRec.gainNode = null; } // v4.354
                if (this._campfireTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._campfireTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent fire bed */ });
    }

    setCampfireIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._campfireTarget !== undefined && Math.abs(target - this._campfireTarget) < 0.005) return;
        this._campfireTarget = target;
        if (!this.audioContext) return;
        this._ensureCampfireRecording();
        this._playRecordedBed(this._campfireRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 forest bed (v3.33, S95): SpritePilot "Forest" loop
    // (CC0, public/audio/forest.ogg, 13.2 s), gain from forestGainFor
    // (grass + daylight + dry only), driven from GUS beside cicadas.
    _ensureForestRecording() {
        if (this._forestRec || this._forestRecTried || !this.audioContext) return;
        this._forestRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/forest.ogg`)
            .then(r => { if (!r.ok) throw new Error('forest.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._forestRec = { src, gainNode: g, buffer: buf };
                if (!(this._forestTarget > 0)) { try { src.stop(); } catch (e) {} this._forestRec.src = null; this._forestRec.gainNode = null; } // v4.354
                if (this._forestTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._forestTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent forest bed */ });
    }

    setForestIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._forestTarget !== undefined && Math.abs(target - this._forestTarget) < 0.005) return;
        this._forestTarget = target;
        if (!this.audioContext) return;
        this._ensureForestRecording();
        this._playRecordedBed(this._forestRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 river bed (v3.35, S97): SpritePilot "River" loop
    // (CC0, public/audio/river.ogg, 13.2 s) layered under the ocean at
    // the shoreline rects (0.9x the lap gain, softer running water).
    _ensureRiverRecording() {
        if (this._riverRec || this._riverRecTried || !this.audioContext) return;
        this._riverRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/river.ogg`)
            .then(r => { if (!r.ok) throw new Error('river.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._riverRec = { src, gainNode: g, buffer: buf };
                if (!(this._riverTarget > 0)) { try { src.stop(); } catch (e) {} this._riverRec.src = null; this._riverRec.gainNode = null; } // v4.354
                if (this._riverTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._riverTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* synthesized lap stays */ });
    }

    setRiverIntensity(gainValue) {
        const target = Math.min(0.3, Math.max(0, gainValue || 0));
        if (this._riverTarget !== undefined && Math.abs(target - this._riverTarget) < 0.005) return;
        this._riverTarget = target;
        if (!this.audioContext) return;
        this._ensureRiverRecording();
        this._playRecordedBed(this._riverRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 city-at-night bed (v3.36, S98): SpritePilot
    // "City at night" loop (CC0, public/audio/city-night.ogg, 13.2 s),
    // gain from cityNightGainFor (night-weighted, outdoors only).
    _ensureCityNightRecording() {
        if (this._cityNightRec || this._cityNightRecTried || !this.audioContext) return;
        this._cityNightRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/city-night.ogg`)
            .then(r => { if (!r.ok) throw new Error('city-night.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._cityNightRec = { src, gainNode: g, buffer: buf };
                if (!(this._cityNightTarget > 0)) { try { src.stop(); } catch (e) {} this._cityNightRec.src = null; this._cityNightRec.gainNode = null; } // v4.354
                if (this._cityNightTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._cityNightTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent night bed */ });
    }

    setCityNightIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._cityNightTarget !== undefined && Math.abs(target - this._cityNightTarget) < 0.005) return;
        this._cityNightTarget = target;
        if (!this.audioContext) return;
        this._ensureCityNightRecording();
        this._playRecordedBed(this._cityNightRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 cave/tunnel drip bed (v3.37, S99): SpritePilot
    // "Cave" loop (CC0, public/audio/cave.ogg, 13.2 s), proximity gain
    // from caveGainFor against the MRT tunnel portal rect.
    _ensureCaveRecording() {
        if (this._caveRec || this._caveRecTried || !this.audioContext) return;
        this._caveRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/cave.ogg`)
            .then(r => { if (!r.ok) throw new Error('cave.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._caveRec = { src, gainNode: g, buffer: buf };
                if (!(this._caveTarget > 0)) { try { src.stop(); } catch (e) {} this._caveRec.src = null; this._caveRec.gainNode = null; } // v4.354
                if (this._caveTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._caveTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent tunnel bed */ });
    }

    setCaveIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._caveTarget !== undefined && Math.abs(target - this._caveTarget) < 0.005) return;
        this._caveTarget = target;
        if (!this.audioContext) return;
        this._ensureCaveRecording();
        this._playRecordedBed(this._caveRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 desert-wind bed (v3.38, S100): SpritePilot
    // "Desert wind" loop (CC0, public/audio/desert-wind.ogg, 13.2 s),
    // gain from desertWindGainFor (midday grass exposure only).
    _ensureDesertWindRecording() {
        if (this._desertWindRec || this._desertWindRecTried || !this.audioContext) return;
        this._desertWindRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/desert-wind.ogg`)
            .then(r => { if (!r.ok) throw new Error('desert-wind.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._desertWindRec = { src, gainNode: g, buffer: buf };
                if (!(this._desertWindTarget > 0)) { try { src.stop(); } catch (e) {} this._desertWindRec.src = null; this._desertWindRec.gainNode = null; } // v4.354
                if (this._desertWindTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._desertWindTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent desert bed */ });
    }

    setDesertWindIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._desertWindTarget !== undefined && Math.abs(target - this._desertWindTarget) < 0.005) return;
        this._desertWindTarget = target;
        if (!this.audioContext) return;
        this._ensureDesertWindRecording();
        this._playRecordedBed(this._desertWindRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    // Recorded CC0 dungeon bed (v3.41, S103): SpritePilot "Dungeon"
    // loop (CC0, public/audio/dungeon.ogg, 13.2 s), gain from
    // dungeonGainFor (MRT station interiors only).
    _ensureDungeonRecording() {
        if (this._dungeonRec || this._dungeonRecTried || !this.audioContext) return;
        this._dungeonRecTried = true;
        const ctx = this.audioContext;
        if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
        const base = import.meta.env?.BASE_URL || './';
        fetch(`${base}audio/dungeon.ogg`)
            .then(r => { if (!r.ok) throw new Error('dungeon.ogg'); return r.arrayBuffer(); })
            .then(ab => ctx.decodeAudioData(ab))
            .then(buf => {
                if (!buf || this.audioContext !== ctx) return;
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(g); g.connect(this.musicGain);
                src.start();
                this._dungeonRec = { src, gainNode: g, buffer: buf };
                if (!(this._dungeonTarget > 0)) { try { src.stop(); } catch (e) {} this._dungeonRec.src = null; this._dungeonRec.gainNode = null; } // v4.354
                if (this._dungeonTarget > 0) {
                    g.gain.linearRampToValueAtTime(this._dungeonTarget, ctx.currentTime + 1.5);
                }
            })
            .catch(() => { /* silent dungeon bed */ });
    }

    setDungeonIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._dungeonTarget !== undefined && Math.abs(target - this._dungeonTarget) < 0.005) return;
        this._dungeonTarget = target;
        if (!this.audioContext) return;
        this._ensureDungeonRecording();
        this._playRecordedBed(this._dungeonRec, this.musicGain, target, this.audioContext.currentTime, 1.0); // v4.354 lifecycle
    }

    setRainIntensity(intensity) {
        const target = rainGainFor(intensity);
        this._rainTarget = target;
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            if (target > 0 && !this._rainNodes) {
                if (!this._rainBuf) {
                    const len = Math.floor(ctx.sampleRate * 2);
                    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
                    const d = buf.getChannelData(0);
                    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
                    this._rainBuf = buf;
                }
                const src = ctx.createBufferSource();
                src.buffer = this._rainBuf;
                src.loop = true;
                const f = ctx.createBiquadFilter();
                f.type = 'lowpass';
                f.frequency.value = 900;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(f); f.connect(g); g.connect(this.musicGain);
                src.start(now);
                this._rainNodes = { src, f, g };
            }
            this._ensureRainRecording();
            const noiseTarget = this._rainRec ? target * 0.35 : target;
            if (this._rainNodes) {
                const { src, g } = this._rainNodes;
                g.gain.cancelScheduledValues?.(now);
                g.gain.setValueAtTime(g.gain.value, now);
                g.gain.linearRampToValueAtTime(noiseTarget, now + (target > 0 ? 1.5 : 1.0));
                if (target <= 0) {
                    this._rainNodes = null;
                    try { src.stop(now + 1.1); } catch (e) { /* ignore */ }
                }
            }
            this._playRecordedBed(this._rainRec, this.sfxGain, target, now, 1.5); // v4.354 lifecycle
        } catch (e) { /* ignore */ }
    }

    // ============ THUNDER (one-shot rumble + sub thump) ============

    playThunder(intensity = 0.7) {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const peak = thunderGainFor(intensity);
            const src = ctx.createBufferSource();
            src.buffer = this._noiseBuffer();
            src.playbackRate.value = 0.5 + Math.random() * 0.15;
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.setValueAtTime(420, now);
            f.frequency.exponentialRampToValueAtTime(55, now + 1.5);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.001, now);
            g.gain.exponentialRampToValueAtTime(peak, now + 0.04);
            g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
            src.connect(f); f.connect(g); g.connect(this.sfxGain);
            src.start(now, Math.random() * 0.05, 1.9);
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(58, now);
            osc.frequency.exponentialRampToValueAtTime(31, now + 1.4);
            const og = ctx.createGain();
            og.gain.setValueAtTime(peak * 0.55, now);
            og.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
            osc.connect(og); og.connect(this.sfxGain);
            osc.start(now); osc.stop(now + 1.6);
        } catch (e) { /* ignore */ }
    }

    // ============ WIND RUSH (speed-driven loop, v2.47) ============

    setWindIntensity(speedRatio) {
        const target = windGainFor(speedRatio);
        if (this._windTarget !== undefined && Math.abs(target - this._windTarget) < 0.01) return;
        this._windTarget = target;
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            if (target > 0.001 && !this._windNodes) {
                const src = ctx.createBufferSource();
                src.buffer = this._noiseBuffer();
                src.loop = true;
                const f = ctx.createBiquadFilter();
                f.type = 'lowpass';
                f.frequency.value = 480;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(f); f.connect(g); g.connect(this.musicGain);
                src.start(now);
                this._windNodes = { src, f, g };
            }
            if (this._windNodes) {
                const { src, g } = this._windNodes;
                g.gain.cancelScheduledValues?.(now);
                g.gain.setValueAtTime(g.gain.value, now);
                g.gain.linearRampToValueAtTime(target, now + 0.25);
                if (target <= 0.001) {
                    this._windNodes = null;
                    try { src.stop(now + 0.3); } catch (e) { /* ignore */ }
                }
            }
        } catch (e) { /* ignore */ }
    }

    // ============ SHORELINE LAP (proximity water loop, v3.08) ============

    setWaterIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._waterTarget !== undefined && Math.abs(target - this._waterTarget) < 0.01) return;
        this._waterTarget = target;
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            if (target > 0.001 && !this._waterNodes) {
                const src = ctx.createBufferSource();
                src.buffer = this._noiseBuffer();
                src.loop = true;
                const f = ctx.createBiquadFilter();
                f.type = 'lowpass';
                f.frequency.value = 380;
                const g = ctx.createGain();
                g.gain.value = 0;
                const lfo = ctx.createOscillator();
                lfo.type = 'sine';
                lfo.frequency.value = 0.13;
                const depth = ctx.createGain();
                depth.gain.value = 0.035;
                lfo.connect(depth); depth.connect(g.gain);
                src.connect(f); f.connect(g); g.connect(this.musicGain);
                src.start(now); lfo.start(now);
                this._waterNodes = { src, f, g, lfo, depth };
            }
            if (this._waterNodes) {
                const { src, lfo, g } = this._waterNodes;
                g.gain.cancelScheduledValues?.(now);
                g.gain.setValueAtTime(g.gain.value, now);
                g.gain.linearRampToValueAtTime(target, now + 0.4);
                if (target <= 0.001) {
                    this._waterNodes = null;
                    try { src.stop(now + 0.5); } catch (e) { /* ignore */ }
                    try { lfo.stop(now + 0.5); } catch (e) { /* ignore */ }
                }
            }
        } catch (e) { /* ignore */ }
    }

    // ============ CICADA CHORUS (grass-edge insect loop, v3.09) ============

    setCicadaIntensity(gainValue) {
        const target = Math.min(0.2, Math.max(0, gainValue || 0));
        if (this._cicadaTarget !== undefined && Math.abs(target - this._cicadaTarget) < 0.005) return;
        this._cicadaTarget = target;
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            if (target > 0.001 && !this._cicadaNodes) {
                const src = ctx.createBufferSource();
                src.buffer = this._noiseBuffer();
                src.loop = true;
                const f = ctx.createBiquadFilter();
                f.type = 'bandpass';
                f.frequency.value = 4200;
                f.Q.value = 2;
                const g = ctx.createGain();
                g.gain.value = 0;
                const lfo = ctx.createOscillator();
                lfo.type = 'sine';
                lfo.frequency.value = 11;
                const depth = ctx.createGain();
                depth.gain.value = 0.018;
                lfo.connect(depth); depth.connect(g.gain);
                src.connect(f); f.connect(g); g.connect(this.musicGain);
                src.start(now); lfo.start(now);
                this._cicadaNodes = { src, f, g, lfo, depth };
            }
            if (this._cicadaNodes) {
                const { src, lfo, g } = this._cicadaNodes;
                g.gain.cancelScheduledValues?.(now);
                g.gain.setValueAtTime(g.gain.value, now);
                g.gain.linearRampToValueAtTime(target, now + 0.5);
                if (target <= 0.001) {
                    this._cicadaNodes = null;
                    try { src.stop(now + 0.6); } catch (e) { /* ignore */ }
                    try { lfo.stop(now + 0.6); } catch (e) { /* ignore */ }
                }
            }
        } catch (e) { /* ignore */ }
    }

    // ============ WET SPRAY (tyre spray hiss in rain, v2.49) ============

    setSprayIntensity(speedRatio) {
        const target = sprayGainFor(speedRatio);
        if (this._sprayTarget !== undefined && Math.abs(target - this._sprayTarget) < 0.01) return;
        this._sprayTarget = target;
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            if (target > 0.001 && !this._sprayNodes) {
                const src = ctx.createBufferSource();
                src.buffer = this._noiseBuffer();
                src.loop = true;
                const f = ctx.createBiquadFilter();
                f.type = 'bandpass';
                f.frequency.value = 1700;
                f.Q.value = 0.7;
                const g = ctx.createGain();
                g.gain.value = 0;
                src.connect(f); f.connect(g); g.connect(this.musicGain);
                src.start(now);
                this._sprayNodes = { src, f, g };
            }
            if (this._sprayNodes) {
                const { src, g } = this._sprayNodes;
                g.gain.cancelScheduledValues?.(now);
                g.gain.setValueAtTime(g.gain.value, now);
                g.gain.linearRampToValueAtTime(target, now + 0.25);
                if (target <= 0.001) {
                    this._sprayNodes = null;
                    try { src.stop(now + 0.3); } catch (e) { /* ignore */ }
                }
            }
        } catch (e) { /* ignore */ }
    }

    // ============ EXHAUST BACKFIRE (throttle-lift pop, v2.51) ============

    playBackfire(intensity = 0.7) {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const peak = backfireGainFor(intensity);
            const src = ctx.createBufferSource();
            src.buffer = this._noiseBuffer();
            src.playbackRate.value = 0.6 + Math.random() * 0.2;
            const f = ctx.createBiquadFilter();
            f.type = 'bandpass';
            f.frequency.value = 320;
            f.Q.value = 0.9;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.001, now);
            g.gain.exponentialRampToValueAtTime(peak, now + 0.012);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
            src.connect(f); f.connect(g); g.connect(this.sfxGain);
            src.start(now, Math.random() * 0.05, 0.16);
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(95, now);
            osc.frequency.exponentialRampToValueAtTime(48, now + 0.1);
            const og = ctx.createGain();
            og.gain.setValueAtTime(peak * 0.6, now);
            og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            osc.connect(og); og.connect(this.sfxGain);
            osc.start(now); osc.stop(now + 0.14);
        } catch (e) { /* ignore */ }
    }

    // ============ TRAFFIC BULLETIN (rush-hour TTS, v2.60) ============

    playTrafficBulletin(hour) {
        this._bulletinIdx = (this._bulletinIdx || 0) + 1;
        const text = trafficBulletinFor(hour, this._bulletinIdx);
        try { this.voiceSynthesizer?.speak?.(text, 'chinese_singaporean'); } catch (e) { /* ignore */ }
        return text;
    }

    // ============ RADIO STATION ID (v2.90) ============

    playStationId(name) {
        const text = stationIdLine(name || 'Singapore Streets Radio');
        try { this.voiceSynthesizer?.speak?.(text, 'chinese_singaporean'); } catch (e) { /* ignore */ }
        return text;
    }

    // ============ SLOT MACHINE (win arpeggio / lose descend, v2.92) ============

    playSlotWin(intensity = 0.8) {
        if (!this.audioContext) return false;
        try {
            this.playPanned(0, (panner, c, n) => {
                const peak = slotWinGainFor(intensity);
                SLOT_WIN_NOTES.forEach((freq, i) => {
                    const t = n + i * 0.09;
                    const osc = c.createOscillator();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, t);
                    const g = c.createGain();
                    const p = peak * (1 - i * 0.12);
                    g.gain.setValueAtTime(0.001, t);
                    g.gain.exponentialRampToValueAtTime(p, t + 0.015);
                    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
                    osc.connect(g); g.connect(panner);
                    osc.start(t); osc.stop(t + 0.26);
                });
            });
            return true;
        } catch (e) { return false; }
    }

    playSlotLose() {
        if (!this.audioContext) return false;
        try {
            this.playPanned(0, (panner, c, n) => {
                [220, 174.61].forEach((freq, i) => {
                    const t = n + i * 0.16;
                    const osc = c.createOscillator();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, t);
                    const g = c.createGain();
                    g.gain.setValueAtTime(0.001, t);
                    g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
                    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
                    osc.connect(g); g.connect(panner);
                    osc.start(t); osc.stop(t + 0.22);
                });
            });
            return true;
        } catch (e) { return false; }
    }

    // ============ CARD SLIDE (blackjack deal/hit, v2.93) ============

    playCardSlide() {
        if (!this.audioContext) return false;
        try {
            this.playPanned(0, (panner, c, n) => {
                const src = c.createBufferSource();
                src.buffer = this._noiseBuffer();
                const f = c.createBiquadFilter();
                f.type = 'bandpass';
                f.Q.value = 1.1;
                f.frequency.setValueAtTime(900, n);
                f.frequency.exponentialRampToValueAtTime(2400, n + 0.09);
                const g = c.createGain();
                g.gain.setValueAtTime(0.001, n);
                g.gain.exponentialRampToValueAtTime(0.12, n + 0.03);
                g.gain.exponentialRampToValueAtTime(0.001, n + 0.14);
                src.connect(f); f.connect(g); g.connect(panner);
                src.start(n, Math.random() * 0.05, 0.16);
            });
            return true;
        } catch (e) { return false; }
    }

    // ============ BIRDSONG (daytime generative chirps, v2.46) ============

    playBirdsong(intensity = 0.6) {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const peak = birdsongGainFor(intensity);
            const chirps = 3 + Math.floor(Math.random() * 3);
            let t = now;
            for (let i = 0; i < chirps; i++) {
                const f0 = 2200 + Math.random() * 1400;
                const osc = ctx.createOscillator();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(f0, t);
                osc.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.5), t + 0.06);
                osc.frequency.exponentialRampToValueAtTime(f0 * 0.9, t + 0.13);
                const g = ctx.createGain();
                g.gain.setValueAtTime(0.001, t);
                g.gain.exponentialRampToValueAtTime(peak, t + 0.03);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
                osc.connect(g); g.connect(this.musicGain);
                osc.start(t); osc.stop(t + 0.17);
                t += 0.18 + Math.random() * 0.14;
            }
        } catch (e) { /* ignore */ }
    }

    // ============ TYRE SKID (handbrake) ============

    playSkid(position = [0, 0, 0]) {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const src = ctx.createBufferSource();
            src.buffer = this._noiseBuffer();
            const f = ctx.createBiquadFilter();
            f.type = 'bandpass';
            f.frequency.value = 950;
            f.Q.value = 1.4;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0, now);
            g.gain.linearRampToValueAtTime(0.16, now + 0.05);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
            src.connect(f); f.connect(g); g.connect(this.sfxGain);
            src.start(now, Math.random() * 0.1, 0.45);
        } catch (e) { /* ignore */ }
    }

    // ============ DOOR THUNK (enter/exit vehicle) ============

    playDoorThunk(position = [0, 0, 0]) {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            // Low thump
            const osc = ctx.createOscillator();
            const og = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(95, now);
            osc.frequency.exponentialRampToValueAtTime(48, now + 0.12);
            og.gain.setValueAtTime(0.32, now);
            og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
            osc.connect(og); og.connect(this.sfxGain);
            osc.start(now); osc.stop(now + 0.18);
            // Click transient
            const src = ctx.createBufferSource();
            src.buffer = this._noiseBuffer();
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = 700;
            const ng = ctx.createGain();
            ng.gain.setValueAtTime(0.18, now);
            ng.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
            src.connect(f); f.connect(ng); ng.connect(this.sfxGain);
            src.start(now, Math.random() * 0.1, 0.09);
        } catch (e) { /* ignore */ }
    }

    // ============ FOOTSTEP (on-foot stride tick, surface-aware v2.96) ============

    playFootstep(position = [0, 0, 0], surface = 'pavement', wet = false) {
        if (!this.audioContext) return false;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const params = footstepParamsFor(surface, wet);
            const src = ctx.createBufferSource();
            src.buffer = this._noiseBuffer();
            src.playbackRate.value = params.rate * (0.9 + Math.random() * 0.2);
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = params.freq;
            const g = ctx.createGain();
            g.gain.setValueAtTime(params.gain, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
            src.connect(f); f.connect(g); g.connect(this.sfxGain);
            src.start(now, Math.random() * 0.2, 0.08);
            return true;
        } catch (e) { return false; }
    }

    // ============ CASH REGISTER (purchase cha-ching) ============

    playCashRegister() {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            [1568, 2093].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = freq;
                const at = now + i * 0.07;
                g.gain.setValueAtTime(0.14, at);
                g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
                osc.connect(g); g.connect(this.sfxGain);
                osc.start(at); osc.stop(at + 0.25);
            });
            const src = ctx.createBufferSource();
            src.buffer = this._noiseBuffer();
            const f = ctx.createBiquadFilter();
            f.type = 'highpass';
            f.frequency.value = 3000;
            const ng = ctx.createGain();
            ng.gain.setValueAtTime(0.06, now);
            ng.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            src.connect(f); f.connect(ng); ng.connect(this.sfxGain);
            src.start(now, Math.random() * 0.1, 0.06);
        } catch (e) { /* ignore */ }
    }

    // ============ REVERSE BEEP ============

    playReverseBeep(position = [0, 0, 0]) {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'square';
            osc.frequency.value = 880;
            g.gain.setValueAtTime(0.1, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
            osc.connect(g); g.connect(this.sfxGain);
            osc.start(now); osc.stop(now + 0.13);
        } catch (e) { /* ignore */ }
    }

    // ============ INDICATOR TICK ============

    playIndicatorTick() {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'square';
            osc.frequency.value = 1250;
            g.gain.setValueAtTime(0.045, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
            osc.connect(g); g.connect(this.sfxGain);
            osc.start(now); osc.stop(now + 0.045);
        } catch (e) { /* ignore */ }
    }

    // ============ ENGINE STARTER CRANK ============

    playStarter() {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            [[150, 0, 0.09], [130, 0.13, 0.09], [170, 0.26, 0.2]].forEach(([freq, off, dur]) => {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(freq, now + off);
                osc.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.7), now + off + dur);
                g.gain.setValueAtTime(0.1, now + off);
                g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);
                osc.connect(g); g.connect(this.sfxGain);
                osc.start(now + off); osc.stop(now + off + dur + 0.02);
            });
        } catch (e) { /* ignore */ }
    }

    // ============ CAR ALARM (forced entry) ============

    playCarAlarm(position = [0, 0, 0]) {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            for (let i = 0; i < 4; i++) {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'square';
                osc.frequency.value = i % 2 ? 880 : 660;
                const at = now + i * 0.16;
                g.gain.setValueAtTime(0.11, at);
                g.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
                osc.connect(g); g.connect(this.sfxGain);
                osc.start(at); osc.stop(at + 0.15);
            }
        } catch (e) { /* ignore */ }
    }

    // ============ LASER HIT (VR arena) ============

    playLaserHit() {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(920, now);
            osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
            g.gain.setValueAtTime(0.12, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
            osc.connect(g); g.connect(this.sfxGain);
            osc.start(now); osc.stop(now + 0.12);
        } catch (e) { /* ignore */ }
    }

    // ============ COOKING SIZZLE ============

    playSizzle() {
        if (!this.audioContext) return;
        try {
            const ctx = this.audioContext;
            const now = ctx.currentTime;
            const src = ctx.createBufferSource();
            src.buffer = this._noiseBuffer();
            const f = ctx.createBiquadFilter();
            f.type = 'highpass';
            f.frequency.value = 2600;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.14, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
            src.connect(f); f.connect(g); g.connect(this.sfxGain);
            src.start(now, Math.random() * 0.05, 0.45);
        } catch (e) { /* ignore */ }
    }

    // ============ SPLASH (prawning catch) ============

    playSplash() {
        if (!this.audioContext) return;
        try {
            this.playPanned(0, (panner, c, n) => {
                const src = c.createBufferSource();
                src.buffer = this._noiseBuffer();
                const f = c.createBiquadFilter();
                f.type = 'lowpass';
                f.frequency.setValueAtTime(1400, n);
                f.frequency.exponentialRampToValueAtTime(500, n + 0.18);
                const g = c.createGain();
                g.gain.setValueAtTime(0.16, n);
                g.gain.exponentialRampToValueAtTime(0.001, n + 0.22);
                src.connect(f); f.connect(g); g.connect(panner);
                src.start(n, Math.random() * 0.06, 0.25);
                const osc = c.createOscillator();
                const og = c.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(320, n);
                osc.frequency.exponentialRampToValueAtTime(130, n + 0.14);
                og.gain.setValueAtTime(0.08, n);
                og.gain.exponentialRampToValueAtTime(0.001, n + 0.16);
                osc.connect(og); og.connect(panner);
                osc.start(n); osc.stop(n + 0.18);
            });
        } catch (e) { /* ignore */ }
    }

    // ============ BOARD CLICK (chess / jigsaw) ============

    playBoardClick() {
        if (!this.audioContext) return;
        try {
            this.playPanned(0, (panner, c, n) => {
                const osc = c.createOscillator();
                const g = c.createGain();
                osc.type = 'square';
                osc.frequency.value = 290;
                g.gain.setValueAtTime(0.13, n);
                g.gain.exponentialRampToValueAtTime(0.001, n + 0.045);
                osc.connect(g); g.connect(panner);
                osc.start(n); osc.stop(n + 0.055);
                const src = c.createBufferSource();
                src.buffer = this._noiseBuffer();
                const f = c.createBiquadFilter();
                f.type = 'highpass';
                f.frequency.value = 1800;
                const ng = c.createGain();
                ng.gain.setValueAtTime(0.07, n);
                ng.gain.exponentialRampToValueAtTime(0.001, n + 0.03);
                src.connect(f); f.connect(ng); ng.connect(panner);
                src.start(n, Math.random() * 0.05, 0.04);
            });
        } catch (e) { /* ignore */ }
    }

    // ============ MISSION COMPLETE FANFARE ============

    playMissionComplete() {
        if (!this.audioContext) return;
        try {
            this.playPanned(0, (panner, c, n) => {
                [523, 659, 784].forEach((freq, i) => {
                    const osc = c.createOscillator();
                    const g = c.createGain();
                    osc.type = 'triangle';
                    osc.frequency.value = freq;
                    const at = n + i * 0.12;
                    g.gain.setValueAtTime(0.16, at);
                    g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
                    osc.connect(g); g.connect(panner);
                    osc.start(at); osc.stop(at + 0.34);
                });
            });
        } catch (e) { /* ignore */ }
    }

    // ============ CHECKPOINT BLIP ============

    playCheckpoint() {
        if (!this.audioContext) return;
        try {
            this.playPanned(0, (panner, c, n) => {
                [990, 1320].forEach((freq, i) => {
                    const osc = c.createOscillator();
                    const g = c.createGain();
                    osc.type = 'sine';
                    osc.frequency.value = freq;
                    const at = n + i * 0.07;
                    g.gain.setValueAtTime(0.13, at);
                    g.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
                    osc.connect(g); g.connect(panner);
                    osc.start(at); osc.stop(at + 0.19);
                });
            });
        } catch (e) { /* ignore */ }
    }

    // ============ MISSION FAIL BUZZ ============

    playFailBuzz() {
        if (!this.audioContext) return;
        try {
            this.playPanned(0, (panner, c, n) => {
                const osc = c.createOscillator();
                const g = c.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(170, n);
                osc.frequency.exponentialRampToValueAtTime(85, n + 0.28);
                g.gain.setValueAtTime(0.13, n);
                g.gain.exponentialRampToValueAtTime(0.001, n + 0.3);
                osc.connect(g); g.connect(panner);
                osc.start(n); osc.stop(n + 0.32);
            });
        } catch (e) { /* ignore */ }
    }

    // ============ COLLECTIBLE SPARKLE ============

    playCollect() {
        if (!this.audioContext) return;
        try {
            this.playPanned(0, (panner, c, n) => {
                [1319, 1568, 1760, 2093].forEach((freq, i) => {
                    const osc = c.createOscillator();
                    const g = c.createGain();
                    osc.type = 'sine';
                    osc.frequency.value = freq;
                    const at = n + i * 0.05;
                    g.gain.setValueAtTime(0.1, at);
                    g.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
                    osc.connect(g); g.connect(panner);
                    osc.start(at); osc.stop(at + 0.2);
                });
            });
        } catch (e) { /* ignore */ }
    }

    // ============ CAMERA SHUTTER (Snapmatic) ============

    playCameraShutter() {
        if (!this.audioContext) return;
        try {
            this.playPanned(0, (panner, c, n) => {
                [0, 0.07].forEach((off) => {
                    const src = c.createBufferSource();
                    src.buffer = this._noiseBuffer();
                    const f = c.createBiquadFilter();
                    f.type = 'highpass';
                    f.frequency.value = 2200;
                    const g = c.createGain();
                    g.gain.setValueAtTime(0.16, n + off);
                    g.gain.exponentialRampToValueAtTime(0.001, n + off + 0.04);
                    src.connect(f); f.connect(g); g.connect(panner);
                    src.start(n + off, Math.random() * 0.1, 0.06);
                });
            });
        } catch (e) { /* ignore */ }
    }

    // ============ HORN ============

    playHorn(position = [0, 0, 0], id = 'horn') {
        if (!this.audioContext || !this.spatialAudio) return false;

        const source = this.spatialAudio.registerSound(id, {
            position,
            volume: 0.3,
            type: 'horn',
            refDistance: 10,
            maxDistance: 100
        });
        if (!source) return false;

        const now = this.audioContext.currentTime;
        source.panner.positionX.setTargetAtTime(position[0], now, 0.02);
        source.panner.positionY.setTargetAtTime(position[1], now, 0.02);
        source.panner.positionZ.setTargetAtTime(position[2], now, 0.02);

        const osc = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(440, now);
        gainNode.gain.setValueAtTime(0.3, now);

        osc.connect(gainNode);
        gainNode.connect(source.panner); // v4.351: panner only

        osc.start(now);
        osc.stop(now + 0.5);

        setTimeout(() => this.spatialAudio?.unregisterSound(id), 700);
        return true;
    }

    // ============ RADIO ============

    playRadioStation(stationId) {
        if (!this.audioContext || !this.radioStations[stationId]) return;

        const station = this.radioStations[stationId];

        // Play tuning chime
        const osc = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.value = 0.03;
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start();
        osc.stop(this.audioContext.currentTime + 0.15);

        this.currentStation = stationId;
        console.log(`Tuned to ${station.name} - ${station.frequency}`);

        return station;
    }

    stopRadio() {
        if (this.currentStation) {
            console.log(`Stopped ${this.radioStations[this.currentStation].name}`);
            this.currentStation = null;
        }
    }

    // ============ VOICE SYNTHESIS ============

    speak(text, profile = 'chinese_singaporean') {
        if (!this.voiceSynthesizer) return;

        const phrasesByProfile = {
            chinese_singaporean: [
                'Eh, you eat already or not?',
                'Wah, so expensive one!',
                'Cannot lah, too far.',
                "Don't worry lah, I help you.",
                'Aiyah, why like that?',
                'Can or not?',
                'No need lah, I can do myself.',
                'Shiok! Very nice.',
                'Sian, so boring.',
                'Bo jio! (didn\'t invite)',
                'Jialat, in trouble.',
                'Steady lah, confirm can.',
                'Kiasu, afraid to lose.',
                'Kiasi, afraid to die.',
                'Chope, reserve seat.'
            ],
            malay_singaporean: [
                'Assalamualaikum, apa khabar?',
                'Tak apa lah, no problem.',
                'Boleh or not?',
                'Sedap! Very delicious.',
                'Jangan lah, don\'t do that.',
                'Sabar, be patient.',
                'InsyaAllah, God willing.',
                'Makan already? Eat already?',
                'Jom, let\'s go!',
                'Best lah, very good.',
                'Tak kisah, doesn\'t matter.',
                'Buat apa? What are you doing?'
            ],
            indian_singaporean: [
                'Vanakkam, how are you?',
                'Aiyoh, what happened?',
                'No problem lah, can do.',
                'Very good ah!',
                "Don't worry da, I help you.",
                'What to do? No choice.',
                'So expensive lah!',
                'Come, let\'s go eat.',
                'Thambi, younger brother.',
                'Akka, older sister.',
                'Aiya, oh dear.',
                'Machi, bro.',
                'Super, very nice.'
            ]
        };

        const phrases = phrasesByProfile[profile] || phrasesByProfile.chinese_singaporean;
        const randomPhrase = phrases[Math.floor(Math.random() * phrases.length)];

        // v4.357: honour the caller's text (was discarded - sayPoliceWarning
        // et al. spoke random unrelated phrases). Random only as fallback.
        const phrase = (typeof text === 'string' && text.trim()) ? text : randomPhrase;
        this.voiceSynthesizer.speak(phrase, profile, { volume: this.volumes.voice });
    }

    sayArrival() {
        this.speak('Welcome to Singapore Streets!', 'chinese_singaporean');
    }

    sayMissionAccepted(missionTitle) {
        this.speak(`Got a delivery at the ${missionTitle}`, 'malay_singaporean');
    }

    sayPoliceWarning() {
        this.speak('Slow down, the traffic police are watching', 'chinese_singaporean');
    }
}

// v4.351: module-load singleton REMOVED (per AUDIO audit) - importing any
// helper constructed a ghost AudioManager (extra AudioContext + duplicate
// gesture listeners, never used). SingaporeGame constructs the real one.
