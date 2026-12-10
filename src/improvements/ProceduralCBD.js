import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ProceduralTextures } from '../systems/ProceduralTextures.js';

/**
 * Procedural CBD Skyscraper Generator
 * Based on jeromeetienne/threex.proceduralcity
 * Optimized for Singapore Marina Bay skyline
 */

export class ProceduralCBD {
    static createMarinaBaySkyline(position = new THREE.Vector3(0, 0, 0), count = 50) {
        const group = new THREE.Group();
        
        // Singapore CBD building colors - glass and steel tints (multiplied over glass texture)
        const buildingColors = [
            0xbfd4e6, 0xa8c4dc, 0x8fa9c4, 0xd6e4f0,
            0x9fb8d8, 0x7d9cbd, 0xb4c9dd, 0x93a9c0
        ];
        
        for (let i = 0; i < count; i++) {
            // Random position in CBD area
            const x = (Math.random() - 0.5) * 300;
            const z = (Math.random() - 0.5) * 300;
            
            // Skyscraper proportions - Singapore style
            const width = 15 + Math.random() * 25;
            const depth = 15 + Math.random() * 25;
            const height = 80 + Math.random() * 200; // 80-280m skyscrapers
            
            // Create building (floors are built from y=0 up — group sits on the ground;
            // previously positioned at height/2, leaving towers floating in the air)
            const building = this.createSkyscraper(width, height, depth, buildingColors);
            building.position.set(x, 0, z);
            group.add(building);
        }
        
        group.position.copy(position);
        return group;
    }
    
    static createSkyscraper(width, height, depth, colors) {
        const group = new THREE.Group();

        // Glass curtain-wall material (shared texture; tint multiplies over it)
        if (!ProceduralCBD._glassTex) {
            ProceduralCBD._glassTex = ProceduralTextures.glassCurtain(97);
            ProceduralCBD._glassTex.repeat.set(3, 1);
        }
        const color = colors[Math.floor(Math.random() * colors.length)];
        const mainMat = new THREE.MeshStandardMaterial({
            color,
            map: ProceduralCBD._glassTex,
            roughness: 0.28,
            metalness: 0.55,
            envMapIntensity: 1.5,
            emissiveMap: ProceduralCBD._glassTex.emissiveCanvasTex || null,
            emissive: new THREE.Color(0xffd9a0),
            emissiveIntensity: 0
        });
        mainMat.userData.nightGlow = true;

        // Setback tower merged into ONE mesh (was: one mesh per floor plus
        // hundreds of individual window planes — ~700 meshes/tower, 21k total)
        const floors = Math.floor(height / 4);
        const floorGeos = [];
        for (let floor = 0; floor < floors; floor++) {
            const floorHeight = 4;
            const floorY = floor * floorHeight + floorHeight / 2;
            const setback = floor / floors * 0.3;
            const currentWidth = width * (1 - setback);
            const currentDepth = depth * (1 - setback);
            const geo = new THREE.BoxGeometry(currentWidth, floorHeight, currentDepth);
            geo.translate(0, floorY, 0);
            floorGeos.push(geo);
        }
        const merged = mergeGeometries(floorGeos, false);
        floorGeos.forEach(g => g.dispose());
        if (merged) {
            const tower = new THREE.Mesh(merged, mainMat);
            tower.castShadow = true;
            tower.receiveShadow = true;
            group.add(tower);
        }
        
        // Rooftop
        const roofGeo = new THREE.BoxGeometry(width * 0.8, 2, depth * 0.8);
        const roofMat = new THREE.MeshStandardMaterial({ 
            color: 0x1a1a1a, 
            roughness: 0.8, 
            metalness: 0.0 
        });
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.y = height - 1;
        group.add(roof);
        
        return group;
    }
    
    static addWindowsToFloor(group, width, depth, y) {
        const windowMat = new THREE.MeshStandardMaterial({
            color: 0x2c4a63,
            transparent: true,
            opacity: 0.85,
            roughness: 0.15,
            metalness: 0.6,
            envMapIntensity: 1.6
        });
        
        const windowSize = 0.8;
        const spacing = 1.5;
        
        // Front facade
        const windowsPerRow = Math.floor(width / spacing);
        for (let i = 0; i < windowsPerRow; i++) {
            const x = (i - windowsPerRow/2) * spacing + spacing/2;
            const windowGeo = new THREE.PlaneGeometry(windowSize, windowSize);
            const windowMesh = new THREE.Mesh(windowGeo, windowMat);
            windowMesh.position.set(x, y, depth/2 + 0.01);
            windowMesh.rotation.y = -Math.PI/2;
            group.add(windowMesh);
        }
        
        // Side facade
        const windowsSide = Math.floor(depth / spacing);
        for (let i = 0; i < windowsSide; i++) {
            const z = (i - windowsSide/2) * spacing + spacing/2;
            const windowGeo = new THREE.PlaneGeometry(windowSize, windowSize);
            const windowMesh = new THREE.Mesh(windowGeo, windowMat);
            windowMesh.position.set(width/2 + 0.01, y, z);
            group.add(windowMesh);
        }
    }
    
    static createSupertrees(position = new THREE.Vector3(0, 0, 0)) {
        const group = new THREE.Group();
        
        // Gardens by the Bay Supertrees
        for (let i = 0; i < 10; i++) {
            const x = (i - 4.5) * 15;
            const supertree = this.createSupertree();
            supertree.position.set(x, 0, 0);
            group.add(supertree);
        }
        
        group.position.copy(position);
        return group;
    }
    
    static createSupertree() {
        const group = new THREE.Group();
        
        // Trunk
        const trunkGeo = new THREE.CylinderGeometry(1.5, 2, 30);
        const trunkMat = new THREE.MeshStandardMaterial({ 
            color: 0x333333, 
            roughness: 0.6, 
            metalness: 0.1 
        });
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 15;
        group.add(trunk);
        
        // Canopy - leaf-like structure
        const canopyGeo = new THREE.IcosahedronGeometry(12, 1);
        const canopyMat = new THREE.MeshStandardMaterial({ 
            color: 0x228B22, 
            roughness: 0.5, 
            metalness: 0.3 
        });
        const canopy = new THREE.Mesh(canopyGeo, canopyMat);
        canopy.position.y = 30;
        group.add(canopy);
        
        // LED lights
        for (let i = 0; i < 20; i++) {
            const lightGeo = new THREE.SphereGeometry(0.3);
            const lightMat = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(Math.random(), 1, 0.6),
                emissive: new THREE.Color().setHSL(Math.random(), 0.8, 0.4),
                emissiveIntensity: 2.0,
                roughness: 0.5,
                metalness: 0.0
            });
            const light = new THREE.Mesh(lightGeo, lightMat);
            const angle = (i / 20) * Math.PI * 2;
            light.position.set(
                Math.cos(angle) * 10,
                25 + Math.random() * 5,
                Math.sin(angle) * 10
            );
            group.add(light);
        }
        
        return group;
    }
}
