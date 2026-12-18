import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ProceduralTextures } from '../systems/ProceduralTextures.js';

// HDB Building Generator based on real Singapore HDB data
export class HDBBuildingGenerator {
    static createHDBBlock(config = {}) {
        const group = new THREE.Group();

        // HDB block specifications
        const blockHeight = config.height || (15 + Math.random() * 25); // 15-40 stories
        const floors = Math.floor(blockHeight / 3);
        const width = config.width || (12 + Math.random() * 6);
        const depth = config.depth || (12 + Math.random() * 6);

        // HDB colors - typical Singapore HDB colors (concrete tones, brick colors)
        const hdbColors = [
            0xC9C2B6, 0x8B7F74, 0x9C8B7A, 0x7D756E, 0xB8B0A5,
            0xA08C78, 0x8C7F74, 0x9E9184, 0x7F796F, 0x8B7470
        ];

        const mainColor = hdbColors[Math.floor(Math.random() * hdbColors.length)];

        // Main building structure - concrete grain texture over the tint (weathered, not flat)
        const buildingGeo = new THREE.BoxGeometry(width, blockHeight, depth);
        if (!HDBBuildingGenerator._concreteTex) {
            HDBBuildingGenerator._concreteTex = ProceduralTextures.concrete(41);
            HDBBuildingGenerator._concreteTex.repeat.set(3, 6);
        }
        const buildingMat = new THREE.MeshStandardMaterial({
            color: mainColor,
            map: HDBBuildingGenerator._concreteTex,
            roughness: 0.9,
            metalness: 0.0,
            envMapIntensity: 0.5
        });
        const building = new THREE.Mesh(buildingGeo, buildingMat);
        building.position.y = blockHeight / 2;
        building.castShadow = true;
        building.receiveShadow = true;
        group.add(building);

        // Add setbacks - typical HDB step-back at upper floors
        const setbackSteps = config.setbacks || Math.floor(Math.random() * 2) + 1;
        const setbackAmounts = [];
        let remainingHeight = blockHeight;

        for (let i = 0; i < setbackSteps; i++) {
            const setback = (config.setbackAmount || 2 + Math.random() * 4);
            if (remainingHeight <= setback) break;
            remainingHeight -= setback;
            setbackAmounts.push({ amount: setback, cumulative: blockHeight - remainingHeight });
        }

        // Void deck (ground floor) - concrete platform
        if (blockHeight > 10) {
            const voidDeckGeo = new THREE.BoxGeometry(width + 2, 0.2, depth + 2);
            const voidDeckMat = new THREE.MeshStandardMaterial({ color: 0xB8B0A5, roughness: 0.95, metalness: 0 });
            const voidDeck = new THREE.Mesh(voidDeckGeo, voidDeckMat);
            voidDeck.position.y = 0.1;
            voidDeck.receiveShadow = true;
            group.add(voidDeck);

            // Void deck pillars
            const pillarMat = new THREE.MeshStandardMaterial({ color: 0x9C9184, roughness: 0.95, metalness: 0 });
            const pillarGeo = new THREE.CylinderGeometry(0.25, 0.25, 3);
            const pillarPositions = [
                [-width / 2 + 2, 1.5, -depth / 2 + 2],
                [width / 2 - 2, 1.5, -depth / 2 + 2],
                [-width / 2 + 2, 1.5, depth / 2 - 2],
                [width / 2 - 2, 1.5, depth / 2 - 2]
            ];
            pillarPositions.forEach(pos => {
                const pillar = new THREE.Mesh(pillarGeo, pillarMat);
                pillar.position.set(pos[0], pos[1], pos[2]);
                group.add(pillar);
            });
        }

        // Windows — merged into ONE geometry per block (was ~450 meshes/block,
        // ~3,600 draw calls for 8 blocks: the main mobile FPS killer).
        const windowMat = new THREE.MeshStandardMaterial({
            color: 0x9fc3dd,
            roughness: 0.35,
            metalness: 0.2,
            envMapIntensity: 0.9,
            // v4.364: lit windows at night driven by the existing nightGlow
            // loop (GraphicsUpgradeSystem sets emissiveIntensity = nightF*1.6,
            // so it is 0 by day). Window-only mesh: no facade glow.
            emissive: new THREE.Color(0xffd9a0),
            emissiveIntensity: 0
        });
        windowMat.userData.nightGlow = true;

        const windowSize = 1.0;
        const windowSpacing = 1.8;
        const windowHeight = 1.8;
        const windowGeos = [];
        const _m4 = new THREE.Matrix4();
        const _q = new THREE.Quaternion();
        const _e = new THREE.Euler();
        const _p = new THREE.Vector3();
        const _s = new THREE.Vector3(1, 1, 1);

        const addWindowsOnFace = (face) => {
            // Correct outward normals: front +Z, back -Z, right +X, left -X
            const rotationY = face === 'front' ? 0 : face === 'back' ? Math.PI
                : face === 'right' ? Math.PI / 2 : -Math.PI / 2;
            const faceWidth = face === 'front' || face === 'back' ? width : depth;
            const count = Math.max(1, Math.floor(faceWidth / windowSpacing));

            for (let floor = 0; floor < floors; floor++) {
                for (let win = 0; win < count; win++) {
                    const along = (win - count / 2) * windowSpacing + windowSpacing / 2;
                    const y = 2 + floor * 3 + windowHeight / 2;
                    if (Math.random() > 0.88) continue;

                    if (face === 'front') _p.set(along, y, depth / 2 + 0.02);
                    else if (face === 'back') _p.set(along, y, -depth / 2 - 0.02);
                    else if (face === 'right') _p.set(width / 2 + 0.02, y, along);
                    else _p.set(-width / 2 - 0.02, y, along);

                    const geo = new THREE.PlaneGeometry(windowSize, windowHeight);
                    _e.set(0, rotationY, 0);
                    _q.setFromEuler(_e);
                    _m4.compose(_p, _q, _s);
                    geo.applyMatrix4(_m4);
                    windowGeos.push(geo);
                }
            }
        };

        addWindowsOnFace('front');
        addWindowsOnFace('back');
        addWindowsOnFace('left');
        addWindowsOnFace('right');

        if (windowGeos.length) {
            const merged = mergeGeometries(windowGeos, false);
            windowGeos.forEach(g => g.dispose());
            if (merged) {
                const windowsMesh = new THREE.Mesh(merged, windowMat);
                windowsMesh.receiveShadow = true;
                group.add(windowsMesh);
            }
        }

        // Balconies - typical of Singapore HDB - with AC units
        if (blockHeight > 18) {
            const balconyMat = new THREE.MeshStandardMaterial({ color: 0xA89C8F, roughness: 0.95, metalness: 0 });
            const acMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.6, metalness: 0.2 });

            // Front balcony with AC units
            const balconyGeo = new THREE.BoxGeometry(width * 0.9, 0.4, depth * 0.9);
            const balcony = new THREE.Mesh(balconyGeo, balconyMat);
            balcony.position.set(0, blockHeight - 2, depth / 2 - depth * 0.05);
            balcony.rotation.y = -Math.PI / 2;
            balcony.receiveShadow = true;
            group.add(balcony);

            // AC units
            for (let i = 0; i < 6; i++) {
                const ac = new THREE.BoxGeometry(0.8, 0.9, 0.8);
                const acMesh = new THREE.Mesh(ac, acMat);
                acMesh.position.set((i - 3) * 1.5, blockHeight - 1.5, depth / 2 - depth * 0.05);
                acMesh.rotation.y = -Math.PI / 2;
                group.add(acMesh);
            }

            // Laundry poles
            const poleMat = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.8, metalness: 0 });
            for (let i = 0; i < 2; i++) {
                const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 2);
                const pole = new THREE.Mesh(poleGeo, poleMat);
                pole.position.set(width / 2 - 1, blockHeight * 0.7 + i * 6, depth / 2 + 0.51);
                group.add(pole);
            }
        }

        group.userData.type = 'hdb';
        group.userData.floors = floors;
        group.userData.height = blockHeight;

        return group;
    }

    static createShopHouse() {
        const group = new THREE.Group();

        const width = 5 + Math.random() * 3;
        const height = 8;
        const depth = 4;

        const shopColor = 0xD8CFC4;
        const shopMat = new THREE.MeshStandardMaterial({ color: shopColor, roughness: 0.8, metalness: 0 });

        const mainGeo = new THREE.BoxGeometry(width, height, depth);
        const main = new THREE.Mesh(mainGeo, shopMat);
        main.position.y = height / 2;
        main.castShadow = true;
        group.add(main);

        const windowGeo = new THREE.PlaneGeometry(width * 0.8, 2);
        const windowMat = new THREE.MeshStandardMaterial({ color: 0xBFD6E8, roughness: 0.3, metalness: 0.2, envMapIntensity: 0.5, emissive: new THREE.Color(0xffd9a0), emissiveIntensity: 0 });
        windowMat.userData.nightGlow = true;
        const window = new THREE.Mesh(windowGeo, windowMat);
        window.position.set(0, 2, depth / 2 + 0.01);
        window.rotation.y = -Math.PI / 2;
        group.add(window);

        const signGeo = new THREE.BoxGeometry(width * 0.9, 0.5, 0.1);
        const signMat = new THREE.MeshStandardMaterial({ color: 0xCC2222, roughness: 0.5, metalness: 0 });
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(0, height - 0.5, depth / 2 + 0.06);
        group.add(sign);

        group.userData.type = 'shophouse';

        return group;
    }
}

export default HDBBuildingGenerator;
