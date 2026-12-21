/**
 * Character Customization System
 * GTA + Hitman style character creation
 */

export const CharacterOptions = {
    gender: ['male', 'female', 'non_binary'],
    height: { min: 150, max: 200, default: 170 }, // cm
    weight: { min: 40, max: 120, default: 70 }, // kg
    skinTone: {
        'very_light': 0xF5DEB3,
        'light': 0xEAC8A8,
        'medium_light': 0xD2A679,
        'medium': 0x8B7355,
        'medium_dark': 0x6B4423,
        'dark': 0x4A3728,
        'very_dark': 0x2C1810
    },
    hairStyles: {
        male: ['buzz', 'crew', 'flat', 'pompadour', 'mohawk', 'afro', 'mullet', 'ponytail', 'bald', 'spiky', 'slicked', 'curly'],
        female: ['long', 'short', 'bob', 'ponytail', 'bun', 'braids', 'curly', 'wavy', 'pixie', 'afro', 'dreadlocks', 'bangs']
    },
    hairColors: {
        'black': 0x1a1a1a,
        'brown': 0x5a3c22,
        'blonde': 0xd8b86a,
        'red': 0xa8482a,
        'grey': 0x8a8a90,
        'white': 0xf0f0f0,
        'blue': 0x0000FF,
        'green': 0x00FF00,
        'pink': 0xFF69B4,
        'purple': 0x800080
    },
    eyeColors: {
        'brown': 0x4a3728,
        'black': 0x1a1a1a,
        'blue': 0x0000FF,
        'green': 0x008000,
        'hazel': 0x8B7355,
        'grey': 0x808080
    },
    faceShapes: ['oval', 'round', 'square', 'heart', 'diamond', 'oblong'],
    clothes: {
        casual: {
            shirts: ['tshirt', 'polo', 'button_down', 'hoodie', 'tank_top'],
            pants: ['jeans', 'shorts', 'chinos', 'joggers', 'cargo'],
            shoes: ['sneakers', 'sandals', 'boots', 'flip_flops'],
            accessories: ['watch', 'sunglasses', 'cap', 'chain', 'earrings']
        },
        formal: {
            shirts: ['dress_shirt', 'blouse', 'suit_jacket'],
            pants: ['dress_pants', 'skirt', 'suit_pants'],
            shoes: ['dress_shoes', 'heels', 'loafers'],
            accessories: ['tie', 'watch', 'cufflinks', 'belt']
        },
        work: {
            shirts: ['uniform', 'polo', 'apron'],
            pants: ['work_pants', 'jeans'],
            shoes: ['work_boots', 'safety_shoes'],
            accessories: ['id_badge', 'helmet', 'gloves']
        },
        gang: {
            shirts: ['gang_colors', 'hoodie', 'tank_top'],
            pants: ['baggy_jeans', 'cargo', 'shorts'],
            shoes: ['sneakers', 'boots'],
            accessories: ['bandana', 'chain', 'cap', 'tattoo']
        }
    },
    tattoos: {
        locations: ['arm', 'neck', 'back', 'chest', 'leg', 'face'],
        designs: ['tribal', 'dragon', 'tiger', 'snake', 'skull', 'flower', 'text', 'geometric', 'sleeve']
    },
    accessories: {
        glasses: ['none', 'reading', 'sunglasses', 'aviator', 'round', 'square'],
        jewelry: ['none', 'chain', 'necklace', 'bracelet', 'ring', 'earrings'],
        hats: ['none', 'cap', 'fedora', 'beanie', 'bucket', 'bandana'],
        masks: ['none', 'surgical', 'n95', 'bandana', 'balaclava']
    }
};

// Clothing item -> tint applied to the tagged hero mesh parts. Items not
// listed here keep the mesh's own color.
export const ClothingColors = {
    top: {
        tshirt: 0xd8d8d8, polo: 0x2f6d4f, button_down: 0xe8e4da, hoodie: 0x33383f,
        tank_top: 0xd9d9d9, dress_shirt: 0xf0f0f0, blouse: 0xe6d5e0, suit_jacket: 0x1d1f26,
        uniform: 0x3a5a40, apron: 0x8a6a3a, gang_colors: 0x2a4a8a
    },
    bottom: {
        jeans: 0x2f4a6a, shorts: 0x6a6a4a, chinos: 0xb0a080, joggers: 0x3a3a3a,
        cargo: 0x4a5a3a, dress_pants: 0x1d1f26, skirt: 0x5a2a3a, suit_pants: 0x1d1f26,
        work_pants: 0x4a4a3a, baggy_jeans: 0x3a4a5a
    },
    shoes: {
        sneakers: 0xd8d8d8, sandals: 0x6a4a2a, boots: 0x2a2018, flip_flops: 0x2a6a8a,
        dress_shoes: 0x151515, heels: 0x3a1520, loafers: 0x3a2a1a, work_boots: 0x4a3a2a,
        safety_shoes: 0x8a6a00
    }
};

export class CharacterCustomization {
    constructor(game) {
        this.game = game;
        this.character = {
            gender: 'male',
            height: 170,
            weight: 70,
            skinTone: 'medium',
            hairStyle: 'crew',
            hairColor: 'black',
            eyeColor: 'brown',
            faceShape: 'oval',
            clothes: {
                top: 'tshirt',
                bottom: 'jeans',
                shoes: 'sneakers',
                accessory: 'none'
            },
            tattoos: [],
            accessories: {
                glasses: 'none',
                jewelry: 'none',
                hat: 'none',
                mask: 'none'
            }
        };
        
        this.setupUI();
    }
    
    setupUI() {
        // Character creation panel
        this.panel = document.createElement('div');
        this.panel.id = 'character-customization';
        this.panel.className = 'ss-panel';
        this.panel.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: min(500px, calc(100vw - 32px));
            max-height: min(600px, calc(100dvh - 32px));
            overflow-y: auto;
            background: rgba(6, 12, 20, 0.96);
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-top: 3px solid #8fd0ff;
            border-radius: 10px;
            padding: 18px;
            color: #eef4fb;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 13px;
            z-index: 10000;
            display: none;
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
        `;
        document.body.appendChild(this.panel);
        // v4.177: delegated pointer handling (was inline onclick= reaching
        // window.game.charCustom.*). Panel persists across innerHTML rewrites.
        this.panel.addEventListener('pointerdown', (e) => {
            const btn = e.target.closest?.('[data-char-action]');
            if (!btn) return;
            e.preventDefault();
            const { charAction: action, charValue: value } = btn.dataset;
            switch (action) {
                case 'gender': this.setGender(value); break;
                case 'skinTone': this.setSkinTone(value); break;
                case 'hairStyle': this.setHairStyle(value); break;
                case 'hairColor': this.setHairColor(value); break;
                case 'eyeColor': this.setEyeColor(value); break;
                case 'faceShape': this.setFaceShape(value); break;
                case 'tattoo': this.addTattoo(value); break;
                case 'save': this.saveCharacter(); break;
            }
        });
        // v4.183: delegated change for range/select inputs (was inline onchange=)
        this.panel.addEventListener('change', (e) => {
            const el = e.target.closest?.('[data-char-change]');
            if (!el) return;
            const fn = el.dataset.charChange;
            if (fn === 'setHeight' || fn === 'setWeight') this[fn](el.value);
            else if (fn === 'setClothes' || fn === 'setAccessory') this[fn](el.dataset.charSlot, el.value);
        });
    }
    
    openCustomization() {
        this.panel.style.display = 'block';
        this.renderUI();
    }
    
    closeCustomization() {
        this.panel.style.display = 'none';
    }
    
    renderUI() {
        let html = '<h2 style="color: #8fd0ff; margin-bottom: 15px;">👤 CHARACTER CUSTOMIZATION</h2>';
        // v4.417: the detailed walker has a single material, so skin/hair/
        // clothing edits cannot show on it - disable those controls while it
        // is active (native disabled also blocks the delegated handlers).
        const walkerActive = !!(this.game && this.game.player && this.game.player._walker);
        const dis = walkerActive ? ' disabled' : '';
        if (walkerActive) {
            html += '<div style="margin-bottom: 12px; padding: 8px; border: 1px solid rgba(143,208,255,.35); border-radius: 6px; color: #9fb2c8;">The detailed character model is active: skin, hair and clothing are baked into it. Height still applies.</div>';
        }
        
        // Gender
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Gender:</label><br>';
        for (const g of CharacterOptions.gender) {
            html += `<button data-char-action="gender" data-char-value="${g}" style="margin: 2px; padding: 4px 8px; background: ${this.character.gender === g ? '#8fd0ff' : '#333'}; color: ${this.character.gender === g ? '#000' : '#fff'}; border: none; border-radius: 4px; cursor: pointer;">${g}</button>`;
        }
        html += '</div>';
        
        // Height
        html += '<div style="margin-bottom: 15px;">';
        html += `<label style="color: #9fb2c8;font-weight:700;">Height: ${this.character.height}cm</label><br>`;
        html += `<input type="range" min="${CharacterOptions.height.min}" max="${CharacterOptions.height.max}" value="${this.character.height}" data-char-change="setHeight" style="width: 100%;">`;
        html += '</div>';
        
        // Weight
        html += '<div style="margin-bottom: 15px;">';
        html += `<label style="color: #9fb2c8;font-weight:700;">Weight: ${this.character.weight}kg</label><br>`;
        html += `<input type="range" min="${CharacterOptions.weight.min}" max="${CharacterOptions.weight.max}" value="${this.character.weight}" data-char-change="setWeight" style="width: 100%;">`;
        html += '</div>';
        
        // Skin Tone
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Skin Tone:</label><br>';
        for (const [tone, color] of Object.entries(CharacterOptions.skinTone)) {
            html += `<button data-char-action="skinTone" data-char-value="${tone}" style="margin: 2px; width: 30px; height: 30px; background: #${color.toString(16).padStart(6, '0')}; border: 2px solid ${this.character.skinTone === tone ? '#8fd0ff' : '#333'}; border-radius: 4px; cursor: pointer;"${dis}></button>`;
        }
        html += '</div>';
        
        // Hair Style
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Hair Style:</label><br>';
        const hairStyles = CharacterOptions.hairStyles[this.character.gender] || CharacterOptions.hairStyles.male;
        for (const style of hairStyles) {
            html += `<button data-char-action="hairStyle" data-char-value="${style}" style="margin: 2px; padding: 4px 8px; background: ${this.character.hairStyle === style ? '#8fd0ff' : '#333'}; color: ${this.character.hairStyle === style ? '#000' : '#fff'}; border: none; border-radius: 4px; cursor: pointer; font-size: 10px;"${dis}>${style}</button>`;
        }
        html += '</div>';
        
        // Hair Color
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Hair Color:</label><br>';
        for (const [color, hex] of Object.entries(CharacterOptions.hairColors)) {
            html += `<button data-char-action="hairColor" data-char-value="${color}" style="margin: 2px; width: 25px; height: 25px; background: #${hex.toString(16).padStart(6, '0')}; border: 2px solid ${this.character.hairColor === color ? '#8fd0ff' : '#333'}; border-radius: 4px; cursor: pointer;"${dis}></button>`;
        }
        html += '</div>';
        
        // Eye Color
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Eye Color:</label><br>';
        for (const [color, hex] of Object.entries(CharacterOptions.eyeColors)) {
            html += `<button data-char-action="eyeColor" data-char-value="${color}" style="margin: 2px; width: 25px; height: 25px; background: #${hex.toString(16).padStart(6, '0')}; border: 2px solid ${this.character.eyeColor === color ? '#8fd0ff' : '#333'}; border-radius: 4px; cursor: pointer;"></button>`;
        }
        html += '</div>';
        
        // Face Shape
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Face Shape:</label><br>';
        for (const shape of CharacterOptions.faceShapes) {
            html += `<button data-char-action="faceShape" data-char-value="${shape}" style="margin: 2px; padding: 4px 8px; background: ${this.character.faceShape === shape ? '#8fd0ff' : '#333'}; color: ${this.character.faceShape === shape ? '#000' : '#fff'}; border: none; border-radius: 4px; cursor: pointer; font-size: 10px;">${shape}</button>`;
        }
        html += '</div>';
        
        // Clothes
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Clothes:</label><br>';
        html += `<select data-char-change="setClothes" data-char-slot="top" style="margin: 2px; padding: 4px; background: #333; color: #fff; border: 1px solid #8fd0ff; border-radius: 4px;"${dis}>`;
        for (const item of CharacterOptions.clothes.casual.shirts) {
            html += `<option value="${item}" ${this.character.clothes.top === item ? 'selected' : ''}>${item}</option>`;
        }
        html += '</select>';
        html += `<select data-char-change="setClothes" data-char-slot="bottom" style="margin: 2px; padding: 4px; background: #333; color: #fff; border: 1px solid #8fd0ff; border-radius: 4px;"${dis}>`;
        for (const item of CharacterOptions.clothes.casual.pants) {
            html += `<option value="${item}" ${this.character.clothes.bottom === item ? 'selected' : ''}>${item}</option>`;
        }
        html += '</select>';
        html += `<select data-char-change="setClothes" data-char-slot="shoes" style="margin: 2px; padding: 4px; background: #333; color: #fff; border: 1px solid #8fd0ff; border-radius: 4px;"${dis}>`;
        for (const item of CharacterOptions.clothes.casual.shoes) {
            html += `<option value="${item}" ${this.character.clothes.shoes === item ? 'selected' : ''}>${item}</option>`;
        }
        html += '</select>';
        html += '</div>';
        
        // Accessories
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Accessories:</label><br>';
        html += '<select data-char-change="setAccessory" data-char-slot="glasses" style="margin: 2px; padding: 4px; background: #333; color: #fff; border: 1px solid #8fd0ff; border-radius: 4px;">';
        for (const item of CharacterOptions.accessories.glasses) {
            html += `<option value="${item}" ${this.character.accessories.glasses === item ? 'selected' : ''}>Glasses: ${item}</option>`;
        }
        html += '</select>';
        html += '<select data-char-change="setAccessory" data-char-slot="hat" style="margin: 2px; padding: 4px; background: #333; color: #fff; border: 1px solid #8fd0ff; border-radius: 4px;">';
        for (const item of CharacterOptions.accessories.hats) {
            html += `<option value="${item}" ${this.character.accessories.hat === item ? 'selected' : ''}>Hat: ${item}</option>`;
        }
        html += '</select>';
        html += '</div>';
        
        // Tattoos
        html += '<div style="margin-bottom: 15px;">';
        html += '<label style="color: #9fb2c8;font-weight:700;">Tattoos:</label><br>';
        for (const design of CharacterOptions.tattoos.designs) {
            html += `<button data-char-action="tattoo" data-char-value="${design}" style="margin: 2px; padding: 4px 8px; background: #333; color: #fff; border: 1px solid rgba(255,90,82,.55); border-radius: 4px; cursor: pointer; font-size: 10px;">${design}</button>`;
        }
        html += '</div>';
        
        // Save button
        html += '<div style="margin-top: 20px; text-align: center;">';
        html += '<button data-char-action="save" style="padding: 10px 30px; background: #e8eef6; color: #06121f; border: 1px solid rgba(255,255,255,.25); border-radius: 8px; cursor: pointer; font-weight: 800;">Save Character</button>';
        html += '</div>';
        
        this.panel.innerHTML = html;
    }
    
    setGender(gender) {
        this.character.gender = gender;
        this.renderUI();
    }
    
    setHeight(height) {
        this.character.height = parseInt(height);
        this._refreshMesh();
    }
    
    setWeight(weight) {
        this.character.weight = parseInt(weight);
    }
    
    setSkinTone(tone) {
        this.character.skinTone = tone;
        this._refreshMesh();
        this.renderUI();
    }
    
    setHairStyle(style) {
        this.character.hairStyle = style;
        this.renderUI();
    }
    
    setHairColor(color) {
        this.character.hairColor = color;
        this._refreshMesh();
        this.renderUI();
    }
    
    setEyeColor(color) {
        this.character.eyeColor = color;
        this.renderUI();
    }
    
    setFaceShape(shape) {
        this.character.faceShape = shape;
        this.renderUI();
    }
    
    setClothes(type, item) {
        this.character.clothes[type] = item;
        this._refreshMesh();
    }
    
    setAccessory(type, item) {
        this.character.accessories[type] = item;
    }
    
    addTattoo(design) {
        if (!this.character.tattoos.includes(design)) {
            this.character.tattoos.push(design);
        }
    }
    
    saveCharacter() {
        try { localStorage.setItem('singapore-streets-character', JSON.stringify(this.character)); } catch (e) { /* ignore */ } // v4.89
        if (this.game.showNotification) {
            this.game.showNotification('👤 CHARACTER SAVED', 'Your character has been saved!');
        }
        this.closeCustomization();
    }
    
    loadCharacter() {
        // v4.145: guarded — corrupt/hand-edited blob or throwing storage
        // (private mode) previously threw uncaught out of JSON.parse.
        try {
            const saved = localStorage.getItem('singapore-streets-character');
            if (saved) {
                this.character = JSON.parse(saved);
                return true;
            }
        } catch (e) {
            console.warn('[CharacterCustomization] load failed:', e);
        }
        return false;
    }
    
    _refreshMesh() {
        // Re-apply to the live hero mesh so UI changes are visible immediately.
        const mesh = this.game && this.game.player && this.game.player.mesh;
        if (mesh) this.applyCharacterToMesh(mesh);
    }

    applyCharacterToMesh(mesh) {
        // Apply customization to 3D mesh
        // This would update the character model based on settings
        const skinColor = CharacterOptions.skinTone[this.character.skinTone];
        const hairColor = CharacterOptions.hairColors[this.character.hairColor];
        
        mesh.traverse((child) => {
            if (child.isMesh && child.material) {
                const part = child.userData.part;
                if (part === 'skin') {
                    child.material.color.setHex(skinColor);
                }
                if (part === 'hair') {
                    child.material.color.setHex(hairColor);
                }
                const slot = ClothingColors[part];
                const item = this.character.clothes && this.character.clothes[part];
                if (slot && item !== undefined && slot[item] !== undefined) {
                    child.material.color.setHex(slot[item]);
                }
            }
        });
        
        // Scale based on height
        const heightScale = this.character.height / 170;
        mesh.scale.y = heightScale;
    }
}

// Make globally accessible
if (typeof window !== 'undefined') {
}
