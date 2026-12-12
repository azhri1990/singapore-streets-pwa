/** Centralises nearby actions for keyboard and touch players. */
export class InteractionSystem {
    constructor(game) {
        this.game = game;
        this.current = null;
        this.lastLabel = '';
        this.createPrompt();
    }

    createPrompt() {
        this.prompt = document.createElement('button');
        this.prompt.id = 'interaction-prompt';
        this.prompt.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:1100;display:none;padding:10px 14px;border:1px solid #00e5ff;border-radius:20px;background:rgba(5,15,28,.9);color:#fff;font:600 13px Arial,sans-serif;box-shadow:0 3px 14px #000;cursor:pointer;';
        this.prompt.addEventListener('click', () => this.interact()); // v4.186
        document.body.appendChild(this.prompt);
    }

    _getVehicles() {
        const now = performance.now();
        if (!this._vehCache || now - (this._vehCacheAt || 0) > 1000) {
            const list = [];
            this.game.scene.traverse((object) => {
                if (object.userData?.type?.includes('Vehicle')) list.push(object);
            });
            this._vehCache = list;
            this._vehCacheAt = now;
        }
        return this._vehCache;
    }

    update() {
        const player = this.game.player;
        if (!player?.position) return;
        let best = null;
        const offer = (distance, label, action) => {
            if (distance <= 4 && (!best || distance < best.distance)) best = { distance, label, action };
        };

        if (player.isInVehicle) {
            offer(0, 'E  Exit vehicle', () => player.exitVehicle());
        } else {
            // Vehicle scan cached for 1s: a full scene traverse every frame
            // (10k+ objects) was the main loop's hidden hitch. References
            // stay live (positions update), spawns appear within 1s.
            for (const object of this._getVehicles()) {
                offer(player.position.distanceTo(object.position), 'E  Enter vehicle', () => player.enterVehicle(object));
            }
        }
        const mission = this.game.missionSystem;
        if (!mission?.activeMission) {
            const available = mission?.getNextAvailableMission();
            if (available) offer(player.position.distanceTo(available.start), `E  Start: ${available.title}`, () => mission.start(available.id));
        }
        this.current = best;
        const label = best?.label || '';
        if (label !== this.lastLabel) {
            this.lastLabel = label;
            this.prompt.textContent = label.replace('E  ', '');
            this.prompt.style.display = label ? 'block' : 'none';
        }
    }

    interact() {
        this.current?.action?.();
    }

    destroy() {
        this.prompt?.remove();
    }
}
