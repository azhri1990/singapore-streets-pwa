/**
 * Singapore Voice Synthesizer
 * Uses Web Speech API with Singapore voice profiles
 */

export class VoiceSynthesizer {
    constructor() {
        // speechSynthesis is undefined in Android WebView (no TTS engine) and some
        // embedded browsers — never let that kill module load / game init.
        this.synth = (typeof window !== 'undefined' && 'speechSynthesis' in window)
            ? window.speechSynthesis
            : null;
        this.voices = [];
        this.currentVoice = null;

        if (this.synth) {
            try { this.loadVoices(); } catch (e) { this.voices = []; }
            try {
                if ('onvoiceschanged' in this.synth) {
                    this.synth.addEventListener('voiceschanged', () => this.loadVoices()); // v4.186
                }
            } catch (e) { /* ignore */ }
        }
    }

    loadVoices() {
        if (!this.synth) { this.voices = []; return; }
        try { this.voices = this.synth.getVoices() || []; }
        catch (e) { this.voices = []; }
    }
    
    // Find best voice for a profile
    findVoice(profile) {
        const params = {
            chinese_singaporean: { lang: 'zh-SG', fallback: 'en-SG' },
            malay_singaporean: { lang: 'ms-SG', fallback: 'en-SG' },
            indian_singaporean: { lang: 'ta-SG', fallback: 'en-SG' },
            eurasian_singaporean: { lang: 'en-SG', fallback: 'en-GB' },
            filipino: { lang: 'fil-PH', fallback: 'en-PH' },
            indonesian: { lang: 'id-ID', fallback: 'en-SG' },
            malaysian: { lang: 'ms-MY', fallback: 'en-MY' },
            bangladeshi: { lang: 'bn-BD', fallback: 'en-GB' },
            thai: { lang: 'th-TH', fallback: 'en-SG' },
            myanmar: { lang: 'my-MM', fallback: 'en-SG' }
        };
        
        const config = params[profile] || { lang: 'en-SG', fallback: 'en-GB' };
        
        // Try exact language match
        let voice = this.voices.find(v => v.lang === config.lang);
        if (voice) return voice;
        
        // Try fallback
        voice = this.voices.find(v => v.lang === config.fallback);
        if (voice) return voice;
        
        // Try any voice with the right language prefix
        voice = this.voices.find(v => v.lang.startsWith(config.lang.split('-')[0]));
        if (voice) return voice;
        
        // Default to first available
        return this.voices[0] || null;
    }
    
    // v4.357: small priority queue instead of cancel-always (was
    // last-writer-wins: simultaneous barks chopped each other). Normal
    // lines queue (max 3, drop-oldest) while speaking or within 800ms of
    // the last line; priority 'high' preempts via cancel.
    speak(text, profile = 'chinese_singaporean', options = {}) {
        if (!this.synth || typeof SpeechSynthesisUtterance === 'undefined') return null;
        const busy = this.synth.speaking || (this._lastSpokeAt && performance.now() - this._lastSpokeAt < 800);
        if (busy && options.priority !== 'high') {
            this._queue = [...(this._queue || []), { text, profile, options }].slice(-3);
            return null;
        }
        return this._speakNow(text, profile, options);
    }

    _drainQueue() {
        const next = this._queue?.shift();
        if (next) this._speakNow(next.text, next.profile, next.options);
    }

    _speakNow(text, profile = 'chinese_singaporean', options = {}) {
        if (!this.synth || typeof SpeechSynthesisUtterance === 'undefined') return null;
        this.synth.cancel();
        this._lastSpokeAt = performance.now();
        
        const utterance = new SpeechSynthesisUtterance(text);
        const voice = this.findVoice(profile);
        
        if (voice) {
            utterance.voice = voice;
        }
        
        // Apply profile-specific params
        const params = {
            chinese_singaporean: { pitch: 1.1, rate: 1.1 },
            malay_singaporean: { pitch: 1.0, rate: 1.0 },
            indian_singaporean: { pitch: 1.05, rate: 1.15 },
            eurasian_singaporean: { pitch: 1.0, rate: 1.0 },
            filipino: { pitch: 1.15, rate: 1.1 },
            indonesian: { pitch: 1.0, rate: 1.0 },
            malaysian: { pitch: 1.0, rate: 1.05 },
            bangladeshi: { pitch: 0.95, rate: 0.95 },
            thai: { pitch: 1.1, rate: 0.95 },
            myanmar: { pitch: 1.0, rate: 0.9 }
        };
        
        const p = params[profile] || { pitch: 1.0, rate: 1.0 };
        utterance.pitch = options.pitch || p.pitch;
        utterance.rate = options.rate || p.rate;
        utterance.volume = options.volume || 1.0;
        utterance.addEventListener?.('end', () => this._drainQueue()); // v4.357 queue drain (no .on* property handlers per project audit)

        this.synth.speak(utterance);
        return utterance;
    }
    
    // Speak with Singlish particles
    speakSinglish(text, profile = 'chinese_singaporean') {
        // Add Singlish particles based on profile
        const particles = {
            chinese_singaporean: ['lah', 'leh', 'lor', 'meh', 'sia'],
            malay_singaporean: ['lah', 'leh', 'kan', 'je'],
            indian_singaporean: ['lah', 'leh', 'da', 'ya'],
            eurasian_singaporean: ['lah', 'leh', 'lor'],
            filipino: ['po', 'opo', 'ba', 'naman'],
            indonesian: ['sih', 'dong', 'deh', 'aja'],
            malaysian: ['lah', 'leh', 'lor', 'kan'],
            bangladeshi: ['na', 'to', 'ki'],
            thai: ['ka', 'krub', 'na', 'ja'],
            myanmar: ['na', 'le', 'de', 'ba']
        };
        
        const p = particles[profile] || ['lah'];
        const particle = p[Math.floor(Math.random() * p.length)];
        
        // Add particle to end of sentence if not already there
        if (!text.endsWith(particle) && !text.endsWith('!') && !text.endsWith('?')) {
            text += ' ' + particle;
        }
        
        return this.speak(text, profile);
    }
    
    // Stop speaking
    stop() {
        this._queue = []; // v4.357: clearing queue too (was cancel-only)
        if (this.synth) {
            this.synth.cancel();
        }
    }
    
    // Check if speaking
    isSpeaking() {
        return this.synth ? this.synth.speaking : false;
    }
    
    // Get available voices
    getAvailableVoices() {
        return this.voices.map(v => ({ name: v.name, lang: v.lang }));
    }
}

// Create global instance
export const voiceSynth = new VoiceSynthesizer();
// v4.187: legacy readers use window.voiceSynth (CombatStyles/Disguise/Phone)
// — it was never assigned, so those voice lines silently no-opped.
if (typeof window !== 'undefined') window.voiceSynth = voiceSynth;
