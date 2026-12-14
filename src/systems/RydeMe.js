/**
 * RydeMe — pure ride-hailing rules (v4.253 GTA VI parity).
 *
 * GTA VI's RydeMe (guides, Nov 2026): order a ride from the phone, then
 * while riding you can Talk to the driver (free), press Hurry Up for $5
 * (driver goes faster without skipping), or Skip Journey for a flat $100
 * surcharge on top of the fare, which jumps you to the destination.
 * Shared rides can pair you with another passenger and split the fare
 * (we discount the base by 25%). BuckMe Premium knocks 20% off the base.
 *
 * Pure helpers so fares, sharing, duration and hurry maths stay testable
 * without DOM or the renderer.
 */

export const HURRY_TIP = 5;        // SGD per hurry press
export const SKIP_SURCHARGE = 100; // SGD flat, on top of the fare
export const SHARED_DISCOUNT = 0.75;
export const SHARED_RIDE_CHANCE = 0.4;
export const PREMIUM_DISCOUNT = 0.8;

/** Base fare in SGD for a ride distance in metres (SG$0.8/m + SG$20 flagfall). */
export function rideFare(distanceM, { premium = false, shared = false } = {}) {
    const base = Math.ceil(Math.max(0, distanceM) * 0.8) + 20;
    const mult = (premium ? PREMIUM_DISCOUNT : 1) * (shared ? SHARED_DISCOUNT : 1);
    return Math.max(0, Math.ceil(base * mult));
}

/** Whether a ride is shared, given a 0..1 random draw. */
export function sharedRide(rand) {
    return rand < SHARED_RIDE_CHANCE;
}

/** Ride duration in seconds: 8 s minimum, ~18 m/s, 40 s cap. */
export function rideDurationSeconds(distanceM) {
    return Math.min(40, Math.max(8, 8 + Math.max(0, distanceM) / 18));
}

/** A hurry press cuts a quarter of the original duration off what remains. */
export function hurryRemaining(remaining, total) {
    return Math.max(0, remaining - Math.max(0, total) * 0.25);
}

/** Deterministic line pick from a 0..1 random draw. */
export function pickLine(lines, rand) {
    if (!Array.isArray(lines) || lines.length === 0) return '';
    const i = Math.min(lines.length - 1, Math.max(0, Math.floor(rand * lines.length)));
    return lines[i];
}

/** Clean-room Singapore driver chatter (no GTA dialogue reused). */
export const DRIVER_LINES = [
    "Driver: 'CTE jam again — I take the Kallang exit, can?'",
    "Driver: 'You look like you just ran from somewhere, boss.'",
    "Driver: 'ERP gantry ahead. My uncle says it is a toll on dreams.'",
    "Driver: 'Radio spoil already. You want I sing instead?'",
    "Driver: 'Rain coming. Orchard Road sure jam one.'",
];

/** Shared-ride passenger chatter. */
export const PASSENGER_LINES = [
    "Passenger: 'Eh, share ride? I am going Orchard too.'",
    "Passenger: 'Uncle, aircon stronger can? Very hot today.'",
    "Passenger: 'Sorry ah, meeting at 3 — faster a bit can?'",
];
