/**
 * Collision utilities — pure math, no Three.js deps.
 * Used by SpatialGrid and ChunkManager for building collision.
 */

/**
 * @typedef {Object} Vec2
 * @property {number} x
 * @property {number} z
 */

/**
 * @typedef {Object} Aabb
 * @property {number} minX
 * @property {number} maxX
 * @property {number} minZ
 * @property {number} maxZ
 */

/**
 * Push a circle (cx, cz, radius) out of an AABB.
 * Returns the closest valid position outside the box.
 * If the circle is already outside, returns the original position.
 * @param {number} cx
 * @param {number} cz
 * @param {number} radius
 * @param {Aabb} box
 * @returns {Vec2}
 */
export function resolveCircleAabb(cx, cz, radius, box) {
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
 * @param {number} cx
 * @param {number} cz
 * @param {number} radius
 * @param {Aabb} box
 * @returns {boolean}
 */
export function circleIntersectsAabb(cx, cz, radius, box) {
    const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
    const dx = cx - closestX;
    const dz = cz - closestZ;
    return dx * dx + dz * dz < radius * radius;
}

/**
 * Check if two AABBs intersect.
 * @param {Aabb} a
 * @param {Aabb} b
 * @returns {boolean}
 */
/** Highest mantle ledge among boxes the circle touches, within [minRise, maxRise]
 *  above fromY. Returns { top, box } or null. Boxes without a top height are
 *  ignored (legacy 2D colliders). */
export function bestLedge(boxes, x, z, radius, fromY, maxRise = 2.2, minRise = 0.3) {
    let best = null;
    const feet = Number(fromY) || 0;
    for (const b of boxes || []) {
        const top = Number(b?.maxY);
        if (!Number.isFinite(top)) continue;
        const rise = top - feet;
        if (rise < minRise || rise > maxRise) continue;
        if (!circleIntersectsAabb(x, z, radius, b)) continue;
        if (!best || top > best.top) best = { top, box: b };
    }
    return best;
}

/** Highest mantle ledge among boxes the circle touches, within [minRise, maxRise]
 *  above fromY; null when nothing is mantleable. Boxes without a top height are
 *  ignored (legacy 2D colliders). */
export function bestLedgeTop(boxes, x, z, radius, fromY, maxRise = 2.2, minRise = 0.3) {
    return bestLedge(boxes, x, z, radius, fromY, maxRise, minRise)?.top ?? null;
}

export function aabbIntersectsAabb(a, b) {
    return a.minX < b.maxX && a.maxX > b.minX &&
           a.minZ < b.maxZ && a.maxZ > b.minZ;
}

/**
 * Expand an AABB by a margin.
 * @param {Aabb} box
 * @param {number} margin
 * @returns {Aabb}
 */
export function expandAabb(box, margin) {
    return {
        minX: box.minX - margin,
        maxX: box.maxX + margin,
        minZ: box.minZ - margin,
        maxZ: box.maxZ + margin,
    };
}

/**
 * Get the center of an AABB.
 * @param {Aabb} box
 * @returns {Vec2}
 */
export function aabbCenter(box) {
    return {
        x: (box.minX + box.maxX) / 2,
        z: (box.minZ + box.maxZ) / 2,
    };
}

/**
 * Get the size of an AABB.
 * @param {Aabb} box
 * @returns {Vec2}
 */
export function aabbSize(box) {
    return {
        x: box.maxX - box.minX,
        z: box.maxZ - box.minZ,
    };
}