/**
 * Weapon stash - GTA VI-style weapon storage in vehicles.
 *
 * GTA VI limits what you carry and stores the rest in your vehicle. Here the
 * boot of the vehicle you're driving holds spare guns: bikes have none, normal
 * cars hold two, vans/trucks/buses four. Entries are { name, ammo }.
 *
 * Pure helpers are exported so unit tests can pin the rules headless.
 */

export const STASH_DEFAULT_LIMIT = 2;

/** How many guns a vehicle type can hold in its boot. */
export function stashLimitFor(vehicleType) {
    const t = String(vehicleType || '').toLowerCase();
    if (/bike|bmx|scooter|motorcycle/.test(t)) return 0;
    if (/truck|van|bus|lorry/.test(t)) return 4;
    return STASH_DEFAULT_LIMIT;
}

export function stashHas(stash, name) {
    return (stash || []).some((e) => e && e.name === String(name));
}

export function canStash(stash, limit) {
    return (stash || []).length < Math.max(0, Number(limit) || 0);
}
