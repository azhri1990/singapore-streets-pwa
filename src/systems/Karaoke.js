/**
 * Karaoke - tap-on-beat rhythm minigame (mined from Yakuza).
 *
 * Notes land on a deterministic timeline; tapping near a note scores by the
 * timing window, and the total converts to cash. Pure so unit tests pin the
 * windows and the note pattern.
 */

export const KARAOKE_BEAT_SECONDS = 0.8;
export const KARAOKE_PERFECT_WINDOW = 0.15;
export const KARAOKE_GOOD_WINDOW = 0.3;

/** Deterministic note timeline: { index, at } seconds from the start. */
export function karaokeNotes(count = 16, beat = KARAOKE_BEAT_SECONDS) {
    const n = Math.max(1, Math.floor(Number(count) || 16));
    const b = Math.max(0.2, Number(beat) || KARAOKE_BEAT_SECONDS);
    const notes = [];
    for (let i = 0; i < n; i++) notes.push({ index: i, at: Math.round(((i + 1) * b + ((i * 7) % 3) * 0.15) * 100) / 100 });
    return notes;
}

/** Grade a tap by its distance from the note (seconds). */
export function judgeNote(deltaSeconds) {
    const d = Math.abs(Number(deltaSeconds) || 0);
    if (d <= KARAOKE_PERFECT_WINDOW) return { grade: 'PERFECT', points: 100 };
    if (d <= KARAOKE_GOOD_WINDOW) return { grade: 'GOOD', points: 50 };
    return { grade: 'MISS', points: 0 };
}

export function karaokeTotal(judgements = []) {
    return (judgements || []).reduce((sum, j) => sum + Math.max(0, Number(j?.points) || 0), 0);
}

/** Cash for the total (16 perfect notes = 1600 -> SGD 160). */
export function karaokePrize(total) {
    return Math.round(Math.max(0, Number(total) || 0) * 0.1);
}
