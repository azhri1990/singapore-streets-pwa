/**
 * RadioDial — pure rules for the SG radio (v4.252).
 *
 * GTA VI parity (guides, Nov 2026): on foot the radio/podcasts need owned
 * earbuds or headphones ($119/$199); stations are chosen by scrolling, not a
 * wheel; car speakers work without earbuds; leaving the car without earbuds
 * ends the music. These helpers keep the rules testable without DOM/WebAudio.
 */

export const EARBUDS_PRICE = 119; // SGD; GTA VI earbuds are $119 (Consequence, Nov 2026)

/** Wrap station selection in either direction. */
export function nextStationIndex(index, count, dir) {
    if (!count) return 0;
    const step = dir < 0 ? -1 : 1;
    return ((index + step) % count + count) % count;
}

/** Playback gain by context: car speakers, earbuds, or silent (no earbuds on foot). */
export function radioGainFor(inVehicle, earbuds) {
    if (inVehicle) return 0.12;
    return earbuds ? 0.07 : 0;
}

/** On foot, playback requires owned earbuds. */
export function canPlayRadio(inVehicle, earbuds) {
    return !!inVehicle || !!earbuds;
}
