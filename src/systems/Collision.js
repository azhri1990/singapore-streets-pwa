/**
 * Collision utilities — pure math, no Three.js deps.
 * Used by SpatialGrid and ChunkManager for building collision.
 */

export interface Vec2 {
    x: number;
    z: number;
}

export interface Aabb {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
}

/**
 * Push a circle (cx, cz, radius) out of an AABB.
 * Returns the closest valid position outside the box.
 * If the circle is already outside, returns the original position.
 */
export function resolveCircleAabb(cx: number, cz: number, radius: number, box: Aabb): Vec2 {
    // Closest point on box to circle center
    const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
    
    // Distance from circle center to closest point
    const dx = cx - closestX;
    const dz = cz - closestZ;
    const distSq = dx * dx + dz * dz;
    const radiusSq = radius * radius;
    
    if (distSq >= radiusSq) {
        // No collision
        return { x: cx, z: cz };
    }
    
    const dist = Math.sqrt(distSq);
    if (dist === 0) {
        // Circle center exactly on box edge/corner — push along dominant axis
        const boxW = box.maxX - box.minX;
        const boxH = box.maxZ - box.minZ;
        if (boxW > boxH) {
            return { x: cx + (cx < (box.minX + box.maxX) / 2 ? -radius : radius), z: cz };
        } else {
            return { x: cx, z: cz + (cz < (box.minZ + box.maxZ) / 2 ? -radius : radius) };
        }
    }
    
    // Push out along normal
    const push = (radius - dist) / dist;
    return { x: cx + dx * push, z: cz + dz * push };
}

/**
 * Check if a circle intersects an AABB.
 */
export function circleIntersectsAabb(cx: number, cz: number, radius: number, box: Aabb): boolean {
    const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
    const dx = cx - closestX;
    const dz = cz - closestZ;
    return dx * dx + dz * dz < radius * radius;
}

/**
 * Check if two AABBs intersect.
 */
export function aabbIntersectsAabb(a: Aabb, b: Aabb): boolean {
    return a.minX < b.maxX && a.maxX > b.minX &&
           a.minZ < b.maxZ && a.maxZ > b.minZ;
}

/**
 * Expand an AABB by a margin.
 */
export function expandAabb(box: Aabb, margin: number): Aabb {
    return {
        minX: box.minX - margin,
        maxX: box.maxX + margin,
        minZ: box.minZ - margin,
        maxZ: box.maxZ + margin,
    };
}

/**
 * Get the center of an AABB.
 */
export function aabbCenter(box: Aabb): Vec2 {
    return {
        x: (box.minX + box.maxX) / 2,
        z: (box.minZ + box.maxZ) / 2,
    };
}

/**
 * Get the size of an AABB.
 */
export function aabbSize(box: Aabb): Vec2 {
    return {
        x: box.maxX - box.minX,
        z: box.maxZ - box.minZ,
    };
}