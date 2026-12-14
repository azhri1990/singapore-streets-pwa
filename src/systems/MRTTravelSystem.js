/**
 * MRT Travel System
 * Fast travel via Singapore MRT
 */
import { SingaporeCurrentState } from './SingaporeCurrentState.js'; // v4.261 TEL5/DTL3e facts in the MRT UI

// v4.230 adult card MRT fares effective 27 Dec 2025 (PTC): S$1.28 for
// <=3.2km rising by 3.2km stages to S$2.57 for >40.2km. Intermediate
// stages interpolated linearly between the verified endpoints.
export const KM_PER_UNIT = 0.07; // schematic world-units -> rail km (city diag ~49km)
export function fareForDistanceKm(km) {
    const steps = Math.max(1, Math.min(13, Math.ceil(Math.max(0, km || 0) / 3.2)));
    return Math.round((1.28 + (steps - 1) * 0.1075) * 100) / 100;
}

export const MRTLines = {
    'NSL': { name: 'North South Line', color: 0xFF0000, operator: 'SMRT' },
    'EWL': { name: 'East West Line', color: 0x00FF00, operator: 'SMRT' },
    'CCL': { name: 'Circle Line', color: 0xFF9900, operator: 'SMRT' },
    'NEL': { name: 'North East Line', color: 0x800080, operator: 'SBS Transit' },
    'DTL': { name: 'Downtown Line', color: 0x0000FF, operator: 'SBS Transit' },
    'TEL': { name: 'Thomson-East Coast Line', color: 0x8B4513, operator: 'SMRT' },
    'RTS': { name: 'RTS Link (Singapore–Johor Bahru)', color: 0x0ea5e9, operator: 'SMRT / RTS Ops' }
};

export const MRTStations = [
    { name: 'Marina Bay', lines: ['NSL', 'CCL', 'TEL'], x: 0, z: 50 },
    { name: 'Raffles Place', lines: ['NSL', 'EWL'], x: 0, z: 30 },
    { name: 'City Hall', lines: ['NSL', 'EWL'], x: -10, z: 25 },
    { name: 'Orchard', lines: ['NSL', 'TEL'], x: -50, z: -50 },
    { name: 'Somerset', lines: ['NSL'], x: -45, z: -45 },
    { name: 'Dhoby Ghaut', lines: ['NSL', 'CCL', 'NEL'], x: -30, z: -20 },
    { name: 'Little India', lines: ['NEL', 'DTL'], x: -20, z: 0 },
    { name: 'Farrer Park', lines: ['NEL'], x: -15, z: 5 },
    { name: 'Chinatown', lines: ['NEL', 'DTL'], x: -30, z: 20 },
    { name: 'Outram Park', lines: ['EWL', 'NEL', 'TEL'], x: -25, z: 25 },
    { name: 'Tiong Bahru', lines: ['EWL'], x: -40, z: 30 },
    { name: 'Redhill', lines: ['EWL'], x: -50, z: 35 },
    { name: 'Queenstown', lines: ['EWL'], x: -60, z: 35 },
    { name: 'Commonwealth', lines: ['EWL'], x: -70, z: 35 },
    { name: 'Buona Vista', lines: ['EWL', 'CCL'], x: -80, z: 30 },
    { name: 'Clementi', lines: ['EWL'], x: -150, z: -50 },
    { name: 'Jurong East', lines: ['EWL', 'NSL'], x: -200, z: -100 },
    { name: 'Woodlands', lines: ['NSL', 'TEL'], x: -100, z: -200 },
    // v4.222 TEL intermediates + interchanges (schematic coords along the line)
    { name: 'Woodlands South', lines: ['TEL'], x: -97, z: -178 },
    { name: 'Springleaf', lines: ['TEL'], x: -93, z: -160 },
    { name: 'Lentor', lines: ['TEL'], x: -88, z: -142 },
    { name: 'Mayflower', lines: ['TEL'], x: -82, z: -125 },
    { name: 'Bright Hill', lines: ['TEL'], x: -75, z: -108 },
    { name: 'Upper Thomson', lines: ['TEL'], x: -68, z: -92 },
    { name: 'Caldecott', lines: ['CCL', 'TEL'], x: -60, z: -75 },
    { name: 'Stevens', lines: ['DTL', 'TEL'], x: -54, z: -62 },
    { name: 'Newton', lines: ['DTL', 'TEL'], x: -48, z: -55 },
    { name: 'Orchard Boulevard', lines: ['TEL'], x: -44, z: -44 },
    { name: 'Napier', lines: ['TEL'], x: -34, z: -30 },
    { name: 'Tanglin', lines: ['TEL'], x: -24, z: -16 },
    { name: 'Yishun', lines: ['NSL'], x: -80, z: -180 },
    { name: 'Sembawang', lines: ['NSL'], x: -100, z: -220 },
    { name: 'Admiralty', lines: ['NSL'], x: -95, z: -210 },
    { name: 'Tampines', lines: ['EWL', 'DTL'], x: 150, z: -50 },
    { name: 'Pasir Ris', lines: ['EWL'], x: 180, z: -40 },
    { name: 'Punggol', lines: ['NEL'], x: 165, z: -150 }, // v4.208 north-east anchor
    { name: 'Punggol Coast', lines: ['NEL'], x: 178, z: -168 }, // NE18 opened 10 Dec 2024
    { name: 'Bedok', lines: ['EWL'], x: 150, z: 0 },
    { name: 'Kembangan', lines: ['EWL'], x: 140, z: 5 },
    { name: 'Eunos', lines: ['EWL'], x: 120, z: 10 },
    { name: 'Paya Lebar', lines: ['EWL', 'CCL'], x: 100, z: 15 },
    { name: 'Aljunied', lines: ['EWL'], x: 90, z: 18 },
    { name: 'Kallang', lines: ['EWL'], x: 70, z: 20 },
    { name: 'Lavender', lines: ['EWL'], x: 60, z: 22 },
    { name: 'Bugis', lines: ['EWL', 'DTL'], x: 50, z: 25 },
    { name: 'Promenade', lines: ['CCL', 'DTL'], x: 10, z: 40 },
    { name: 'Bayfront', lines: ['CCL', 'DTL'], x: 5, z: 50 },
    { name: 'Marina South Pier', lines: ['NSL'], x: 0, z: 60 },
    { name: 'Maxwell', lines: ['TEL'], x: -8, z: 38 },
    { name: 'Shenton Way', lines: ['TEL'], x: -2, z: 42 },
    { name: 'Marina South', lines: ['TEL'], x: 5, z: 58 },
    { name: 'Gardens by the Bay', lines: ['TEL'], x: 12, z: 72 },
    { name: 'Katong Park', lines: ['TEL'], x: 34, z: 62 }, // v4.222
    { name: 'Tanjong Katong', lines: ['TEL'], x: 52, z: 52 }, // v4.222
    { name: 'Tanjong Rhu', lines: ['TEL'], x: 70, z: 45 },
    { name: 'Marine Parade', lines: ['TEL'], x: 110, z: 35 },
    { name: 'Marine Terrace', lines: ['TEL'], x: 125, z: 31 }, // v4.222
    { name: 'Siglap', lines: ['TEL'], x: 140, z: 28 },
    { name: 'Bayshore', lines: ['TEL'], x: 160, z: 22 },
    // Circle Line Stage 6 — opened 12 Jul 2026, completing the full circle loop
    { name: 'Keppel', lines: ['CCL'], x: -35, z: 45 },
    { name: 'Cantonment', lines: ['CCL'], x: -15, z: 48 },
    { name: 'Prince Edward Road', lines: ['CCL'], x: -5, z: 44 },
    // TEL Stage 5 + Downtown Line 3 Extension — open 26 Dec 2026
    { name: 'Bedok South', lines: ['TEL'], x: 168, z: 26 },
    { name: 'Sungei Bedok', lines: ['TEL', 'DTL'], x: 188, z: 32 },
    { name: 'Xilin', lines: ['DTL'], x: 178, z: 18 },
    // RTS Link to Johor Bahru — opens Jan 2027
    { name: 'Woodlands North', lines: ['RTS'], x: -115, z: -235 }
];

// v4.243 TEL5 + DTL3e open for passenger service 26 Dec 2026, 12:00 SGT (LTA).
// v4.244 RTS Link Woodlands North: LTA moved opening to Feb 2027 (Oct 2026);
// month-level gate (open from 1 Feb 2027) until an exact day is announced.
// Until their opening date, future stations are not usable destinations.
export const TEL5_OPEN_MS = Date.parse('2026-12-26T12:00:00+08:00');
export const RTS_OPEN_MS = Date.parse('2027-02-01T00:00:00+08:00');
export const FUTURE_STATION_OPEN = new Map([
    ['Bedok South', { ms: TEL5_OPEN_MS, label: '26 Dec 2026' }],
    ['Sungei Bedok', { ms: TEL5_OPEN_MS, label: '26 Dec 2026' }],
    ['Xilin', { ms: TEL5_OPEN_MS, label: '26 Dec 2026' }],
    ['Woodlands North', { ms: RTS_OPEN_MS, label: 'Feb 2027' }],
]);
export const TEL5_STATIONS = new Set(['Bedok South', 'Sungei Bedok', 'Xilin']);
export function mrtStationsOpenNow(now = new Date()) {
    const t = now instanceof Date ? now.getTime() : new Date(now).getTime();
    if (!Number.isFinite(t)) return MRTStations.filter(s => !FUTURE_STATION_OPEN.has(s.name));
    return MRTStations.filter(s => {
        const f = FUTURE_STATION_OPEN.get(s.name);
        return !f || t >= f.ms;
    });
}
export function futureStationLabel(name) {
    const f = FUTURE_STATION_OPEN.get(name);
    return f ? f.label : null;
}

export class MRTTravelSystem {
    constructor(game) {
        this.game = game;
        this.ezLinkBalance = 50.00;
        this.currentStation = null;
        this.isTraveling = false;
        this.setupUI();
    }
    
    setupUI() {
        this.ui = document.createElement('div');
        this.ui.id = 'mrt-ui';
        this.ui.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 400px;
            max-height: 500px;
            overflow-y: auto;
            background: rgba(10, 10, 30, 0.95);
            border: 2px solid #ff0000;
            border-radius: 12px;
            padding: 20px;
            color: #fff;
            font-family: monospace;
            font-size: 12px;
            z-index: 10000;
            display: none;
        `;
        document.body.appendChild(this.ui);
        // v4.181: delegated pointerdown (was inline onclick)
        this.ui.addEventListener('pointerdown', (e) => {
            const btn = e.target.closest?.('[data-station]');
            if (!btn) return;
            e.preventDefault();
            this.travelTo(btn.dataset.station);
        });
    }
    
    openMRT() {
        this.ui.style.display = 'block';
        this.renderUI();
    }
    
    closeMRT() {
        this.ui.style.display = 'none';
    }
    
    renderUI() {
        let html = '<h2 style="color: #ff0000; margin-bottom: 15px;">🚇 MRT TRAVEL</h2>';
        html += `<div style="margin-bottom: 10px; color: #ffff00;">EZ-Link Balance: $${this.ezLinkBalance.toFixed(2)}</div>`;
        html += '<div style="margin-bottom: 10px; color: #888;">Select destination station:</div>';
        
        // Group by line
        const lines = {};
        for (const station of mrtStationsOpenNow()) { // v4.243 TEL5 gated until 26 Dec 2026
            for (const line of station.lines) {
                if (!lines[line]) lines[line] = [];
                lines[line].push(station);
            }
        }
        
        for (const [lineCode, stations] of Object.entries(lines)) {
            const line = MRTLines[lineCode];
            html += `<div style="color: #${line.color.toString(16).padStart(6, '0')}; font-weight: bold; margin: 10px 0 5px;">${line.name}</div>`;
            for (const station of stations) {
                const fare = this.calculateFare(station);
                html += `<button data-station="${station.name}" style="
                    display: block; width: 100%; padding: 6px; margin-bottom: 3px;
                    background: rgba(255, 0, 0, 0.1); border: 1px solid #ff0000;
                    color: #ff0000; border-radius: 4px; cursor: pointer; text-align: left; font-size: 11px;
                ">${station.name} - $${fare.toFixed(2)}</button>`;
            }
        }
        
        const tr = SingaporeCurrentState.transport; // v4.261 verified 26 Dec 2026, 12:00 (LTA)
        const telOpen = Date.now() >= TEL5_OPEN_MS;
        html += `<div style="margin-top:8px;color:#fbbf24;font-size:10px">TEL5 + DTL3e ${telOpen ? 'open since' : 'opens'} 26 Dec 2026, 12:00 · +${tr.tel5_dtl3e_km} km · 3 stations · TEL ${tr.tel_stations_after} stations / ${tr.tel_length_km_after} km · ${tr.tel5_journeys[0].from}→Changi Business Park ${tr.tel5_journeys[0].before_min}→${tr.tel5_journeys[0].after_min} min</div>`;
        html += '<div style="margin-top: 10px; color: #888; font-size: 10px;">Press T to close</div>';
        this.ui.innerHTML = html;
    }
    
    calculateFare(destination) {
        const station = MRTStations.find(s => s.name === destination);
        if (!station || !this.game.player) return fareForDistanceKm(10);
        const dist = Math.sqrt(
            (station.x - this.game.player.position.x) ** 2 +
            (station.z - this.game.player.position.z) ** 2
        );
        // v4.230: real adult card schedule from 27 Dec 2025 (S$1.28 <=3.2km ->
        // S$2.57 >40.2km, 3.2km stages interpolated between verified endpoints)
        return fareForDistanceKm(dist * KM_PER_UNIT);
    }
    
    travelTo(stationName) {
        const station = mrtStationsOpenNow().find(s => s.name === stationName);
        if (!station) {
            const label = futureStationLabel(stationName); // v4.244 per-station opening label
            if (label && this.game.showNotification) {
                this.game.showNotification('🚧 STATION NOT OPEN YET', `${stationName} opens ${label}`);
            }
            return false;
        }
        
        const fare = this.calculateFare(stationName);
        if (this.ezLinkBalance < fare) {
            if (this.game.showNotification) {
                this.game.showNotification('❌ INSUFFICIENT BALANCE', `Need $${fare.toFixed(2)} on EZ-Link`);
            }
            return false;
        }
        
        this.ezLinkBalance -= fare;
        this.isTraveling = true;
        
        // Simulate travel time
        if (this.game.showNotification) {
            this.game.showNotification('🚇 TRAVELING', `MRT to ${stationName} - $${fare.toFixed(2)}`);
        }
        
        setTimeout(() => {
            if (this.game.player) {
                this.game.player.position.set(station.x, 1, station.z);
            }
            this.isTraveling = false;
            if (this.game.showNotification) {
                this.game.showNotification('🚇 ARRIVED', `Welcome to ${stationName} MRT`);
            }
        }, 3000 + Math.random() * 2000);
        
        this.closeMRT();
        return true;
    }
    
    topUpEZLink(amount) {
        this.ezLinkBalance += amount;
        if (this.game.player) {
            this.game.player.money = (this.game.player.money || 0) - amount;
        }
        if (this.game.showNotification) {
            this.game.showNotification('💳 TOP UP', `EZ-Link topped up by $${amount}`);
        }
    }
    
    toggleUI() {
        this.ui.style.display = this.ui.style.display === 'none' ? 'block' : 'none';
        if (this.ui.style.display === 'block') {
            this.renderUI();
        }
    }
    
    update(delta) {
        // Update MRT state
    }
}

export function getMRTStation(name) {
    return MRTStations.find(s => s.name === name) || null;
}

export function getMRTLine(code) {
    return MRTLines[code] || null;
}
