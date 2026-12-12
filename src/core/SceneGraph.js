/**
 * SceneGraph.js - Scene holder (Fdx-owned)
 *
 * v4.170: slimmed to the live surface. SingaporeGame builds on this
 * scene (fdx.scene().scene) but creates its OWN camera and renderer;
 * the old initRenderer()/render()/getRenderer()/camera/resize paths
 * had zero callers (initRenderer would have spun up a duplicate
 * WebGL context + canvas). Resize handling lives in SingaporeGame
 * (boundResize, incl. visualViewport) + RealisticGraphics.resize().
 */

import * as THREE from 'three';

export class SceneGraph {
    constructor(fdx) {
        this._fdx = fdx;
        this._scene = new THREE.Scene();
        this._scene.background = new THREE.Color(0x87CEEB);
    }

    get scene() { return this._scene; }
}
