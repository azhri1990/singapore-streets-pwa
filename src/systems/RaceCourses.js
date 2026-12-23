/**
 * Race course definitions for the Island GP-style race.
 *
 * The original single loop lives in `island` exactly as it was (the closing
 * point repeats the start). Short courses reuse the same machinery and get
 * their medal thresholds from their measured length, calibrated to the island
 * par (gold ~13 m/s average, silver ~6.5 m/s).
 *
 * Pure functions only so unit tests can pin geometry and thresholds headless.
 */

export const RACE_COURSES = {
    island: {
        label: 'Island GP',
        points: [
            { x: 0, z: 190 }, { x: -180, z: 60 }, { x: -60, z: -180 },
            { x: 120, z: -190 }, { x: 190, z: 40 }, { x: 60, z: 170 }, { x: 0, z: 190 },
        ],
    },
    eastcoast: {
        label: 'East Coast Sprint',
        points: [
            { x: 150, z: -50 }, { x: 150, z: 0 }, { x: 120, z: 10 },
            { x: 70, z: 20 }, { x: 50, z: 25 }, { x: 0, z: 50 },
        ],
    },
    west: {
        label: 'Jurong Loop',
        points: [
            { x: -200, z: -100 }, { x: -150, z: -50 }, { x: -80, z: 30 },
            { x: -60, z: 35 }, { x: -40, z: 30 }, { x: -25, z: 25 },
        ],
    },
    sentosa: {
        label: 'Sentosa Coastal',
        points: [
            { x: 0, z: 60 }, { x: 8, z: 120 }, { x: 8, z: 235 },
            { x: -30, z: 120 }, { x: 0, z: 60 },
        ],
    },
    north: {
        label: 'Northern Woods',
        points: [
            { x: -100, z: -200 }, { x: -100, z: -220 }, { x: -80, z: -180 },
            { x: -95, z: -210 }, { x: -93, z: -160 }, { x: -60, z: -75 },
        ],
    },
    airport: {
        label: 'Airport Circuit',
        points: [
            { x: 180, z: -40 }, { x: 150, z: -50 }, { x: 150, z: 0 },
            { x: 100, z: 15 }, { x: 70, z: 20 },
        ],
    },
};

export const RACE_GOLD_MPS = 13; // island par: ~1150 m in 90 s
export const RACE_ISLAND_GOLD_MS = 90000;
export const RACE_ISLAND_SILVER_MS = 150000;

/** Copy of a course's points, optionally reversed (never the shared array). */
export function raceCoursePoints(courseId, reverse = false) {
    const course = RACE_COURSES[courseId] || RACE_COURSES.island;
    const pts = course.points.map((p) => ({ x: p.x, z: p.z }));
    return reverse ? pts.reverse() : pts;
}

/** Total path length of a point list in metres. */
export function raceCourseDistance(points = []) {
    let d = 0;
    for (let i = 1; i < points.length; i++) {
        d += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    }
    return d;
}

/** Medal thresholds: the island keeps its tuned values, others scale by length. */
export function raceThresholds(courseId) {
    if (!courseId || courseId === 'island') {
        return { goldMs: RACE_ISLAND_GOLD_MS, silverMs: RACE_ISLAND_SILVER_MS };
    }
    const d = raceCourseDistance(raceCoursePoints(courseId));
    return {
        goldMs: Math.round((d / RACE_GOLD_MPS) * 1000),
        silverMs: Math.round((d / (RACE_GOLD_MPS / 2)) * 1000),
    };
}

/** Rubber-band step speed for the rival racer: behind -> faster, ahead -> slower. */
export function rivalStepSpeed(baseSpeed = 13.5, rivalStage = 0, playerStage = 0, pointsLength = 7, min = 8, max = 18) {
    const base = Number.isFinite(Number(baseSpeed)) ? Number(baseSpeed) : 13.5;
    const lead = (Number(playerStage) || 0) - (Number(rivalStage) || 0);
    const span = Math.max(1, Number(pointsLength) || 7);
    const speed = base + Math.max(-1, Math.min(1, lead / span)) * 4;
    return Math.max(min, Math.min(max, speed));
}

/** NFS-style speedtrap bonus: reward carrying speed through the checkpoints.
 *  Input is the top speed in m/s (25 = 90 km/h, 35 = 126 km/h). */
export function speedtrapBonus(maxSpeedMps) {
    const v = Math.max(0, Number(maxSpeedMps) || 0);
    if (v >= 35) return 150;
    if (v >= 25) return 75;
    return 0;
}
