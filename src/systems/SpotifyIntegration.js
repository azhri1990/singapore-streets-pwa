/**
 * Spotify Integration for Singapore Streets
 * Play music from Spotify in-game
 */

import { SPOTIFY_CONFIG } from './spotifyConfig.js';

export class SpotifyIntegration {
    constructor(game) {
        this.game = game;
        this.player = null;
        this.deviceId = null;
        this.accessToken = null;
        this.isPlaying = false;
        this.currentTrack = null;
        this.playlists = [];
        this._enabled = false; // v4.458: settings-gated opt-in (off by default)
        
        this.setupUI();
        // v4.357 lazy SDK: removed boot-time loadSpotifySDK() - no external
        // fetch for users who never open the Spotify panel (AUDIO audit).
    }
    
    setupUI() {
        // Spotify player UI
        this.ui = document.createElement('div');
        this.ui.id = 'spotify-ui';
        this.ui.className = 'ss-panel';
        this.ui.style.cssText = `
            position: fixed;
            bottom: calc(16px + env(safe-area-inset-bottom));
            left: 50%;
            transform: translateX(-50%);
            width: min(400px, calc(100vw - 32px));
            background: rgba(6, 12, 20, 0.96);
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-top: 3px solid #1DB954;
            border-radius: 12px;
            padding: 16px;
            color: #eef4fb;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 13px;
            line-height: 1.5;
            z-index: 10000;
            display: none;
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
        `;
        document.body.appendChild(this.ui);
        // v4.182: delegated pointerdown (was inline onclick x4)
        this.ui.addEventListener('pointerdown', (e) => {
            const btn = e.target.closest?.('[data-spotify-action]');
            if (!btn) return;
            e.preventDefault();
            const action = btn.dataset.spotifyAction;
            if (action === 'connect') this.connect();
            else if (action === 'previous') this.previous();
            else if (action === 'togglePlay') this.togglePlay();
            else if (action === 'next') this.next();
        });
    }
    
    // v4.357: lazy SDK bootstrap (first panel open only, loop-guarded:
    // showLoginPrompt -> _ensureSDK -> initializePlayer -> showLoginPrompt
    // must not re-enter once initialized/loading).
    _ensureSDK() {
        if (this._sdkLoading || this._sdkInitialized) return;
        if (typeof window !== 'undefined' && window.Spotify?.Player) {
            this._sdkInitialized = true;
            this.initializePlayer();
            return;
        }
        this._sdkLoading = true;
        this.loadSpotifySDK();
    }

    loadSpotifySDK() {
        // Load Spotify Web Playback SDK
        const script = document.createElement('script');
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        document.body.appendChild(script);
        
        window.onSpotifyWebPlaybackSDKReady = () => {
            this._sdkLoading = false;
            this._sdkInitialized = true;
            this.initializePlayer();
        };
    }
    
    async initializePlayer() {
        // Get access token (would need OAuth in production)
        // For now, use a placeholder
        this.accessToken = localStorage.getItem('spotify_access_token');
        
        if (!this.accessToken) {
            this.showLoginPrompt();
            return;
        }
        
        const player = new Spotify.Player({
            name: 'Singapore Streets Radio',
            getOAuthToken: cb => { cb(this.accessToken); },
            volume: 0.5
        });
        
        // Ready
        player.addListener('ready', ({ device_id }) => {
            console.log('Spotify player ready:', device_id);
            this.deviceId = device_id;
            this.player = player;
            this.showPlayerUI();
        });
        
        // Not ready
        player.addListener('not_ready', ({ device_id }) => {
            console.log('Device ID has gone offline:', device_id);
        });
        
        // Player state changed
        player.addListener('player_state_changed', (state) => {
            if (!state) return;
            this.currentTrack = state.track_window.current_track;
            this.isPlaying = !state.paused;
            this.updatePlayerUI();
            // v4.458: duck the game music bus while Spotify foreground
            // playback is active so streaming stays audible.
            const duck = !state.paused && !!state.track_window?.current_track;
            if (this.game?.audioManager?.setMusicDuck) this.game.audioManager.setMusicDuck(duck);
        });
        
        // Connect
        await player.connect();
    }
    
    showLoginPrompt() {
        this._ensureSDK(); // v4.357 lazy SDK (no-op once initialized/loading)
        this.ui.style.display = 'block';
        this.ui.innerHTML = `
            <div style="text-align: center;">
                <div style="font-size: 24px; margin-bottom: 10px;">🎵</div>
                <div style="font-weight: 800; margin-bottom: 10px; color: #eef4fb;">Spotify Integration</div>
                <div style="margin-bottom: 16px; color: #9fb2c8;">
                    Connect your Spotify account to play music in-game.
                    <br>Requires Spotify Premium.
                </div>
                <button data-spotify-action="connect" style="
                    padding: 11px 24px;
                    background: #1DB954;
                    color: #fff;
                    border: 1px solid rgba(255,255,255,.25);
                    border-radius: 999px;
                    cursor: pointer;
                    font-weight: 800;
                ">Connect Spotify</button>
            </div>
        `;
    }
    
    connect() {
        const { clientId, redirectUri, configured } = SPOTIFY_CONFIG;
        if (!configured) {
            this.showNotConfigured();
            return;
        }
        const scopes = 'streaming user-read-email user-read-private user-modify-playback-state';
        
        window.location.href = `https://accounts.spotify.com/authorize?client_id=${encodeURIComponent(clientId)}&response_type=token&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scopes)}`;
    }
    
    showNotConfigured() {
        this.ui.style.display = 'block';
        this.ui.innerHTML = `
            <div style="text-align: center;">
                <div style="font-size: 24px; margin-bottom: 10px;">🎵</div>
                <div style="font-weight: 800; margin-bottom: 10px; color: #eef4fb;">Spotify Not Configured</div>
                <div style="margin-bottom: 16px; color: #9fb2c8;">
                    Build this APK with a Spotify Client ID and redirect URI
                    (SPOTIFY_CLIENT_ID / SPOTIFY_REDIRECT_URI build args) to enable
                    in-game Spotify playback.
                </div>
            </div>
        `;
    }
    
    showPlayerUI() {
        this.ui.style.display = 'block';
        this.updatePlayerUI();
    }
    
    updatePlayerUI() {
        if (!this.currentTrack) return;
        
        const track = this.currentTrack;
        const artists = track.artists.map(a => a.name).join(', ');
        
        this.ui.innerHTML = `
            <div style="display: flex; align-items: center; gap: 15px;">
                <img src="${track.album.images[0]?.url || ''}" style="width: 60px; height: 60px; border-radius: 8px;">
                <div style="flex: 1; min-width: 0;">
                    <div style="font-weight: 800; color: #eef4fb;">${track.name}</div>
                    <div style="font-size: 12px; color: #9fb2c8;">${artists}</div>
                    <div style="font-size: 11px; color: #6e8299;">${track.album.name}</div>
                </div>
            </div>
            <div style="display: flex; gap: 8px; margin-top: 12px; justify-content: center;">
                <button data-spotify-action="previous" style="padding: 8px 16px; background: rgba(255,255,255,.06); color: #eef4fb; border: 1px solid rgba(255,255,255,.14); border-radius: 8px; cursor: pointer;">⏮</button>
                <button data-spotify-action="togglePlay" style="padding: 8px 22px; background: #1DB954; color: #fff; border: 1px solid rgba(255,255,255,.25); border-radius: 999px; cursor: pointer; font-weight: 800;">${this.isPlaying ? '⏸' : '▶'}</button>
                <button data-spotify-action="next" style="padding: 8px 16px; background: rgba(255,255,255,.06); color: #eef4fb; border: 1px solid rgba(255,255,255,.14); border-radius: 8px; cursor: pointer;">⏭</button>
            </div>
            <div style="margin-top: 10px; text-align: center; font-size: 11px; color: #6e8299;">
                Spotify Connected • Press S to toggle
            </div>
        `;
    }
    
    togglePlay() {
        if (this.player) {
            this.player.togglePlay();
        }
    }
    
    next() {
        if (this.player) {
            this.player.nextTrack();
        }
    }
    
    previous() {
        if (this.player) {
            this.player.previousTrack();
        }
    }
    
    // v4.458: settings-gated opt-in. When disabled, tear down any active
    // player and refuse panel toggles; when enabled, resume if the SDK +
    // token are already available.
    setEnabled(enabled) {
        this._enabled = !!enabled;
        if (!this._enabled) {
            // Keep the SDK handle + OAuth token: re-enabling should resume the
            // session without a second OAuth round-trip (v4.458).
            if (this.player) {
                try { this.player.disconnect(); } catch (e) { /* ignore */ }
                this.player = null;
                this.deviceId = null;
            }
            if (this.game?.audioManager?.setMusicDuck) this.game.audioManager.setMusicDuck(false);
            if (this.ui) this.ui.style.display = 'none';
            return;
        }
        if (this._sdkInitialized && this.accessToken && !this.player) this.initializePlayer();
        else if (this.accessToken && !this._sdkInitialized) this._ensureSDK();
    }

    showDisabled() {
        this.ui.style.display = 'block';
        this.ui.innerHTML = `
            <div style="text-align: center;">
                <div style="font-size: 24px; margin-bottom: 10px;">🎵</div>
                <div style="font-weight: 800; margin-bottom: 10px; color: #eef4fb;">Spotify Connect Off</div>
                <div style="margin-bottom: 16px; color: #9fb2c8;">
                    Enable Spotify Connect in Settings &gt; Sound to play Spotify in-game.
                </div>
            </div>
        `;
    }

    toggleUI() {
        if (!this._enabled) {
            // v4.458: the "off" panel is a status, not a viewport — tap S
            // again to dismiss it instead of stack-showing the same notice.
            if (this.ui.style.display === 'block') this.ui.style.display = 'none';
            else this.showDisabled();
            return;
        }
        this.ui.style.display = this.ui.style.display === 'none' ? 'block' : 'none';
    }
    
    // Play a specific track/playlist
    async playTrack(uri) {
        if (!this.deviceId || !this.accessToken) return;
        
        await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${this.deviceId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ uris: [uri] })
        });
    }
    
    async playPlaylist(playlistId) {
        if (!this.deviceId || !this.accessToken) return;
        
        await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${this.deviceId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ context_uri: `spotify:playlist:${playlistId}` })
        });
    }
    
    update(delta) {
        // Update player state if needed
    }
}

// Make globally accessible
if (typeof window !== 'undefined') {
}
