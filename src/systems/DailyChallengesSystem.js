/**
 * DailyChallengesSystem — deterministic daily objectives (open-world live-loop staple).
 * Seeded by local date so challenges are stable per day and require no server.
 */
export function dateKeyFor(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function seededRand(seed) {
    let t = (Number(seed) || 0) + 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
}

const POOL = [
    { id: 'drive_km', label: 'Road Trip', desc: 'Drive 2 km', type: 'distance', target: 2000, reward: 250 },
    { id: 'near_miss', label: 'Close Call', desc: 'Get 5 near misses', type: 'near_miss', target: 5, reward: 200 },
    { id: 'survive_heat', label: 'Heat Check', desc: 'Reach 2 wanted stars', type: 'wanted_stars', target: 2, reward: 300 },
    { id: 'earn_cash', label: 'Hustle', desc: 'Earn $500', type: 'cash_earned', target: 500, reward: 150 },
    { id: 'airtime', label: 'Send It', desc: 'Get 3 seconds of airtime', type: 'airtime', target: 3, reward: 200 },
    { id: 'taxi_fares', label: 'Shift Work', desc: 'Complete 2 fares/jobs', type: 'jobs', target: 2, reward: 300 },
    { id: 'lose_cops', label: 'Ghost', desc: 'Lose the cops 1 time', type: 'evade_wanted', target: 1, reward: 250 },
    { id: 'clean_hands', label: 'Clean Hands', desc: 'Commit 3 crimes with no witnesses', type: 'crimes_dodged', target: 3, reward: 150 },
];

export function pickDailyChallenges(dateKey = dateKeyFor(), count = 3) {
    const base = hashStr(dateKey);
    const pool = POOL.slice();
    const picked = [];
    const total = Math.min(count, pool.length);
    for (let i = 0; i < total; i++) {
        const idx = Math.floor(seededRand(base + i * 1013) * pool.length);
        picked.push({ ...pool.splice(idx, 1)[0] });
    }
    return picked.map(c => ({ ...c, progress: 0, completed: false, claimed: false, dateKey }));
}

export class DailyChallengesSystem {
    constructor({ storageKey = 'ss_daily_challenges_v1', now = () => new Date() } = {}) {
        this.storageKey = storageKey;
        this.now = now;
        this.state = { dateKey: null, challenges: [] };
        this.load();
    }

    load() {
        try {
            if (typeof localStorage === 'undefined') { this.ensureToday(); return; }
            const raw = localStorage.getItem(this.storageKey);
            if (raw) this.state = JSON.parse(raw);
        } catch (e) { /* ignore */ }
        this.ensureToday();
    }

    save() {
        try { if (typeof localStorage !== 'undefined') localStorage.setItem(this.storageKey, JSON.stringify(this.state)); } catch (e) { /* ignore */ }
    }

    ensureToday() {
        const dk = dateKeyFor(this.now());
        if (this.state?.dateKey !== dk || !Array.isArray(this.state?.challenges) || this.state.challenges.length === 0) {
            this.state = { dateKey: dk, challenges: pickDailyChallenges(dk, 3) };
            this.save();
        }
        return this.state;
    }

    getChallenges() { return this.ensureToday().challenges; }

    addProgress(type, amount = 1) {
        const challenges = this.getChallenges();
        let changed = false;
        for (const c of challenges) {
            if (c.completed || c.type !== type) continue;
            c.progress = Math.min(c.target, (Number(c.progress) || 0) + (Number(amount) || 0));
            if (c.progress >= c.target) { c.completed = true; changed = true; }
            changed = true;
        }
        if (changed) this.save();
        return changed;
    }

    claimCompleted(walletAddFn) {
        let claimed = 0;
        for (const c of this.getChallenges()) {
            if (c.completed && !c.claimed) {
                c.claimed = true;
                claimed += Number(c.reward) || 0;
                if (typeof walletAddFn === 'function') walletAddFn(c.reward);
            }
        }
        if (claimed > 0) this.save();
        return claimed;
    }

    summary() {
        const ch = this.getChallenges();
        return {
            dateKey: this.state.dateKey,
            completed: ch.filter(c => c.completed).length,
            total: ch.length,
            rewardsClaimable: ch.filter(c => c.completed && !c.claimed).reduce((s, c) => s + (c.reward || 0), 0),
        };
    }
}
