/**
 * Fdx.js - Typed runtime root for Singapore Streets
 * Finite, typed, backend-owned per libfdx pattern
 * 
 * This is the core runtime that all systems depend on.
 * It provides:
 * - Typed access to core components
 * - Explicit ownership of resources
 * - No global services
 * - Finite lifecycle (disposal pattern)
 */

import { SceneGraph } from './SceneGraph.js';

export class Fdx {
    constructor(options = {}) {
        // Backend provider (Web, Android, etc.)
        this._backend = options.backend || null;
        // Core components - all owned by Fdx
        // v4.166: core/Input.js removed (zero consumers; see WebBackend note)
        // v4.167: AssetManager + GameLoop instances removed (zero consumers;
        // GameLoop class deleted, pure helpers in GameLoop.js retained)
        this._scene = options.scene || new SceneGraph(this);
        this._services = new Map();  // Registered services
        this._disposed = false;
    }

    // Core accessors (typed, explicit ownership)
    // v4.168: backend()/setBackend()/as()/services() removed (zero
    // consumers in src/; _backend field retained for init()).
    scene() { return this._scene; }
    isDisposed() { return this._disposed; }

    // Lifecycle methods
    init() {
        // Initialize backend if not already done
        if (this._backend) {
            this._backend.init();
        }
        return Promise.resolve(this);
    }

    dispose() {
        if (this._disposed) return;
        this._disposed = true;
        // Dispose all services
        for (const [key, service] of this._services) {
            if (typeof service.dispose === 'function') {
                try { service.dispose(); } catch (e) { console.warn(`Dispose error for ${key}:`, e); }
            }
        }
        this._services.clear();
        console.log('[Fdx] disposed');
    }

    // Register a service with explicit ownership
    registerService(name, service) {
        if (this._disposed) throw new Error('Cannot register service on disposed Fdx');
        this._services.set(name, service);
        return this;
    }

    // v4.168: getService()/get() removed (zero consumers; registry is
    // write-only disposal bookkeeping via registerService above).
}