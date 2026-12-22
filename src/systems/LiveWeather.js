/**
 * LiveWeatherSystem - real Singapore weather in the game.
 *
 * Mined from data.gov.sg (Open Data API): the 2-hour weather forecast at
 * https://api.data.gov.sg/v1/environment/2-hour-weather-forecast returns 47
 * area forecasts. When enabled (?liveweather=1) the island-wide rain share
 * drives the in-game weather, so a rainy day in Singapore is a rainy day in
 * Singapore Streets. Offline-first: disabled by default, every call guarded.
 *
 * Pure helpers are exported so unit tests can pin the mapping headless.
 */
export const LIVE_WEATHER_URL = 'https://api.data.gov.sg/v1/environment/2-hour-weather-forecast';
export const PSI_URL = 'https://api.data.gov.sg/v1/environment/psi';
export const TAXI_URL = 'https://api.data.gov.sg/v1/transport/taxi-availability';
export const LIVE_WEATHER_REFRESH_SECONDS = 600;
export const LIVE_WEATHER_RAIN_SHARE = 0.25; // island share that counts as raining
export const HAZE_COLOR = { r: 0.79, g: 0.71, b: 0.54 }; // warm grey-brown

const RAIN_RE = /rain|shower|thunder|drizzle/i; // 'Light Rain', 'Thundery Showers', ...

/** True when a forecast string means precipitation. */
export function rainFromForecast(forecast) {
    return RAIN_RE.test(String(forecast || ''));
}

/** Haze level 0..1 from the 24-hour PSI: 0 up to 50, 1 at 200+. */
export function hazeFromPsi(psi) {
    const v = Number(psi);
    if (!Number.isFinite(v) || v <= 50) return 0;
    return Math.round(Math.min(1, (v - 50) / 150) * 100) / 100;
}

/** Live traffic factor from the real taxi availability (about 5000 = normal). */
export function densityFromTaxiCount(count) {
    const c = Math.max(0, Number(count) || 0);
    return Math.round(Math.max(0.3, Math.min(1.8, c / 5000)) * 100) / 100;
}

/** Share of areas with rain, 0..1 (rounded to 2 decimals). */
export function islandRainLevel(forecasts = []) {
    const list = (forecasts || []).map((f) => (typeof f === 'string' ? f : f?.forecast));
    if (!list.length) return 0;
    const wet = list.filter(rainFromForecast).length;
    return Math.round((wet / list.length) * 100) / 100;
}

/** Opt-in: URL flag (dev/QA) or the stored in-app toggle (the APK has no URL bar). */
export function liveWeatherEnabled(search = '', stored = null) {
    return /[?&]liveweather=1/.test(String(search || '')) || String(stored) === '1';
}

export class LiveWeatherSystem {
    constructor(game, opts = {}) {
        this.game = game;
        this.enabled = !!opts.enabled;
        this.fetchImpl = opts.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
        this.lastLevel = 0;
        this._t = 0;
        this._busy = false;
    }

    /** Apply a forecast list now; returns the island rain share it applied. */
    applyForecasts(forecasts) {
        const level = islandRainLevel(forecasts);
        this.lastLevel = level;
        const raining = level >= LIVE_WEATHER_RAIN_SHARE;
        try { this.game?.graphicsUpgrade?.setWeather?.(raining, true); } catch (e) { /* ignore */ }
        return level;
    }

    /** Tint the scene fog by the PSI haze level (0 = clear, 1 = thick). */
    applyPsi(psi) {
        const level = hazeFromPsi(psi);
        this.lastPsi = Number(psi) || 0;
        this.hazeLevel = level;
        const fog = this.game?.scene?.fog;
        if (fog?.color) {
            if (!this._fogBase) this._fogBase = fog.color.clone();
            fog.color.copy(this._fogBase);
            if (level > 0) fog.color.lerp(HAZE_COLOR, level * 0.6);
        }
        try {
            const vol = this.game?.graphicsUpgrade?._volFog?.fogColor?.value;
            if (vol) vol.lerp(HAZE_COLOR, level * 0.4);
        } catch (e) { /* ignore */ }
        return level;
    }

    /** Feed real taxi availability into traffic density (base × live factor). */
    applyTaxiCount(count) {
        this.lastTaxiCount = Math.max(0, Math.round(Number(count) || 0));
        const level = densityFromTaxiCount(this.lastTaxiCount);
        try {
            if (this.game?.singaporeTraffic) this.game.singaporeTraffic._liveDensity = level;
        } catch (e) { /* ignore */ }
        return level;
    }

    async refresh() {
        if (!this.enabled || !this.fetchImpl || this._busy) return false;
        this._busy = true;
        try {
            const get = (url) => this.fetchImpl(url, { headers: { Accept: 'application/json' } });
            const [w, p, t] = await Promise.allSettled([get(LIVE_WEATHER_URL), get(PSI_URL), get(TAXI_URL)]);
            let ok = false;
            if (w.status === 'fulfilled' && w.value?.ok) {
                const data = await w.value.json();
                const forecasts = data?.items?.[0]?.forecasts || [];
                if (forecasts.length) { this.applyForecasts(forecasts); ok = true; }
            }
            if (p.status === 'fulfilled' && p.value?.ok) {
                const data = await p.value.json();
                const readings = data?.items?.[0]?.readings?.psi_twenty_four_hourly || {};
                const psi = readings.national ?? readings.central;
                if (Number.isFinite(Number(psi))) { this.applyPsi(psi); ok = true; }
            }
            if (t.status === 'fulfilled' && t.value?.ok) {
                const data = await t.value.json();
                const feature = data?.features?.[0];
                const count = Number(feature?.properties?.taxi_count ?? feature?.geometry?.coordinates?.length ?? 0);
                if (Number.isFinite(count) && count > 0) { this.applyTaxiCount(count); ok = true; }
            }
            return ok;
        } catch (e) {
            return false;
        } finally {
            this._busy = false;
        }
    }

    /** Re-fetch on a sim-time throttle (network cadence, not gameplay). */
    update(delta) {
        if (!this.enabled) return;
        this._t += Math.max(0, Number(delta) || 0);
        if (this._t >= LIVE_WEATHER_REFRESH_SECONDS) {
            this._t = 0;
            this.refresh();
        }
    }
}
