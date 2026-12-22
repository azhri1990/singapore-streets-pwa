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
export const LIVE_WEATHER_REFRESH_SECONDS = 600;
export const LIVE_WEATHER_RAIN_SHARE = 0.25; // island share that counts as raining

const RAIN_RE = /rain|shower|thunder|drizzle/i; // 'Light Rain', 'Thundery Showers', ...

/** True when a forecast string means precipitation. */
export function rainFromForecast(forecast) {
    return RAIN_RE.test(String(forecast || ''));
}

/** Share of areas with rain, 0..1 (rounded to 2 decimals). */
export function islandRainLevel(forecasts = []) {
    const list = (forecasts || []).map((f) => (typeof f === 'string' ? f : f?.forecast));
    if (!list.length) return 0;
    const wet = list.filter(rainFromForecast).length;
    return Math.round((wet / list.length) * 100) / 100;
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

    async refresh() {
        if (!this.enabled || !this.fetchImpl || this._busy) return false;
        this._busy = true;
        try {
            const res = await this.fetchImpl(LIVE_WEATHER_URL, { headers: { Accept: 'application/json' } });
            if (!res?.ok) return false;
            const data = await res.json();
            const forecasts = data?.items?.[0]?.forecasts || [];
            if (!forecasts.length) return false;
            this.applyForecasts(forecasts);
            return true;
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
