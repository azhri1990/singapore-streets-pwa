/**
 * spotifyConfig.js — v4.458 build-time OAuth config for the Spotify Web
 * Playback SDK.
 *
 * Injected at build time (never commit real credentials):
 *   - Vite env vars: VITE_SPOTIFY_CLIENT_ID / VITE_SPOTIFY_REDIRECT_URI
 *   - or window.__SPOTIFY_CONFIG__ = { clientId, redirectUri }
 *
 * If unset, the integration stays disabled and connect() shows a clear
 * "not configured" state instead of bouncing to an invalid client_id.
 * Defaults to a safe placeholder.
 */
const _read = () => {
    const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
    const w = (typeof window !== 'undefined' && window.__SPOTIFY_CONFIG__) || {};
    const origin = (typeof window !== 'undefined' && window.location && window.location.origin) || '';
    return {
        clientId: env.VITE_SPOTIFY_CLIENT_ID || w.clientId || '',
        redirectUri: env.VITE_SPOTIFY_REDIRECT_URI || w.redirectUri || origin,
    };
};

const { clientId, redirectUri } = _read();
const PLACEHOLDER = 'your_spotify_client_id';

export const SPOTIFY_CONFIG = {
    clientId,
    redirectUri,
    // Consider configured only with a real client_id and an absolute redirect
    // URI (Spotify requires https or http://localhost; the APK asset server
    // origin is used when not explicitly provided).
    configured: Boolean(clientId && clientId !== PLACEHOLDER && /^https?:\/\//.test(redirectUri)),
};