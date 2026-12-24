/* ===========================================================================
   Digital Immune System — simulation logic (plain JavaScript, no libraries)

   Coordinates are normalised 0 → 1:
     x = time of day     (0 = midnight, 1 = midnight)
     y = amount of data  (0 = low,      1 = high)

   Everything here is pure: the canvas component draws what these functions
   return, and the experiment section reuses the very same functions.
   =========================================================================== */

/* --- Settings ------------------------------------------------------------- */

export const DETECTOR_DEFAULTS = {
  detectors: 150,
  detectorSize: 0.06,
  includeNightStaff: false,
};

export const DETECTOR_LIMITS = {
  detectorsMin: 50,
  detectorsMax: 300,
  sizeMin: 0.03,
  sizeMax: 0.12,
  sizeStep: 0.01,
};

// A detector is deleted when its centre is this close to a green dot, on top
// of its own radius: collision distance = detector size + 0.03.
export const COLLISION_MARGIN = 0.03;

/* --- Activity types ------------------------------------------------------- */

// Colours are stored as "r, g, b" so alpha can be applied when drawing.
export const ACTIVITY_TYPES = {
  day: { label: "Day staff", rgb: "45, 148, 96" },
  night: { label: "Night staff", rgb: "122, 92, 214" },
  attacker: { label: "Attacker", rgb: "178, 59, 59" },
  sneaky: { label: "Sneaky attacker", rgb: "139, 47, 107" },
};

export const FLAG_RGB = "224, 138, 46"; // orange used for crosses and flashes

/* --- Training data -------------------------------------------------------- */

export const GREEN_DOT_COUNT = 150;
export const GREEN_MEAN = { x: 0.52, y: 0.3 };
export const GREEN_SPREAD = 0.09;

export const NIGHT_GREEN_DOT_COUNT = 20;
export const NIGHT_GREEN_MEAN = { x: 0.12, y: 0.3 };
export const NIGHT_GREEN_SPREAD = { x: 0.03, y: 0.07 };

/* --- Experiment ----------------------------------------------------------- */

export const SAMPLE_SIZE = 1000;

export const BEHAVIOURS = [
  { key: "day", label: "Day staff" },
  { key: "night", label: "Night staff" },
  { key: "attacker", label: "Attacker" },
  { key: "sneaky", label: "Sneaky attacker" },
];

export const SYSTEMS = [
  { key: "rule", short: "A", label: "A · Simple rule", color: "#A8ADA4" },
  { key: "noNight", short: "B", label: "B · No night staff", color: "#2E68E2" },
  { key: "withNight", short: "C", label: "C · With night staff", color: "#7A5CD6" },
];

// The simple rule: flag anything before 8am or after 6pm.
export const RULE_START = 8 / 24;
export const RULE_END = 18 / 24;

/* --- Small maths helpers -------------------------------------------------- */

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Box–Muller transform: a normally distributed random number.
export function randomNormal(mean, sigma) {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return mean + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// An x position as a readable clock time, e.g. 0.5 → "12:00".
export function clockLabel(x) {
  const minutes = Math.round(clamp(x, 0, 1) * 24 * 60) % (24 * 60);
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const rest = String(minutes % 60).padStart(2, "0");
  return `${hours}:${rest}`;
}

/* --- Green dots: what normal staff activity looks like -------------------- */

// 150 midday dots, plus 20 night-staff dots when night staff are included.
export function createGreenDots(includeNightStaff = false) {
  const dots = Array.from({ length: GREEN_DOT_COUNT }, () => ({
    x: clamp(randomNormal(GREEN_MEAN.x, GREEN_SPREAD), 0.01, 0.99),
    y: clamp(randomNormal(GREEN_MEAN.y, GREEN_SPREAD), 0.01, 0.99),
  }));

  if (includeNightStaff) {
    for (let i = 0; i < NIGHT_GREEN_DOT_COUNT; i += 1) {
      dots.push({
        x: clamp(randomNormal(NIGHT_GREEN_MEAN.x, NIGHT_GREEN_SPREAD.x), 0.01, 0.99),
        y: clamp(randomNormal(NIGHT_GREEN_MEAN.y, NIGHT_GREEN_SPREAD.y), 0.01, 0.99),
      });
    }
  }

  return dots;
}

/* --- Where each kind of activity sits ------------------------------------- */

export function createActivityPoint(type) {
  let x;
  let y;

  if (type === "day") {
    x = randomNormal(0.52, 0.09);
    y = randomNormal(0.3, 0.09);
  } else if (type === "night") {
    x = randomNormal(0.12, 0.03);
    y = randomNormal(0.3, 0.07);
  } else if (type === "sneaky") {
    // Copies normal behaviour closely, so it is hard to separate.
    x = randomNormal(0.55, 0.08);
    y = randomNormal(0.42, 0.06);
  } else if (Math.random() < 0.5) {
    x = randomNormal(0.5, 0.2);
    y = randomNormal(0.85, 0.07);
  } else {
    x = randomNormal(0.9, 0.05);
    y = randomNormal(0.6, 0.15);
  }

  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

// 60% day staff, 20% night staff, 20% attackers.
export function randomActivityType() {
  const roll = Math.random();
  if (roll < 0.6) return "day";
  if (roll < 0.8) return "night";
  return "attacker";
}

/* --- Detectors ------------------------------------------------------------ */

// Every detector whose circle contains the point.
export function detectorsContaining(detectors, point) {
  return detectors.filter((detector) => distance(detector, point) < detector.size);
}

// Build a complete detector set in one go (used by the experiment section).
export function trainDetectorSet({ detectors, detectorSize, includeNightStaff }) {
  const green = createGreenDots(includeNightStaff);
  const collision = detectorSize + COLLISION_MARGIN;
  const kept = [];
  const maxAttempts = Math.max(20000, detectors * 150);
  let attempts = 0;

  while (kept.length < detectors && attempts < maxAttempts) {
    attempts += 1;
    const x = Math.random();
    const y = Math.random();
    const collides = green.some((dot) => Math.hypot(dot.x - x, dot.y - y) < collision);
    if (!collides) kept.push({ x, y, size: detectorSize });
  }

  return kept;
}

/* --- The experiment ------------------------------------------------------- */

export function simpleRuleFlags(x) {
  return x < RULE_START || x > RULE_END;
}

function samplePoints(type, count) {
  return Array.from({ length: count }, () => createActivityPoint(type));
}

function percentFlagged(points, isFlagged) {
  const flagged = points.reduce((total, point) => (isFlagged(point) ? total + 1 : total), 0);
  return (flagged / points.length) * 100;
}

/* Test 1,000 of each behaviour against three systems:
   A) the simple rule, B) an immune system trained without night staff,
   C) an immune system trained with night staff. */
export function runExperiment(settings) {
  const samples = {};
  for (const behaviour of BEHAVIOURS) {
    samples[behaviour.key] = samplePoints(behaviour.key, SAMPLE_SIZE);
  }

  const detectorsB = trainDetectorSet({ ...settings, includeNightStaff: false });
  const detectorsC = trainDetectorSet({ ...settings, includeNightStaff: true });

  const results = { rule: {}, noNight: {}, withNight: {} };

  for (const behaviour of BEHAVIOURS) {
    const points = samples[behaviour.key];
    results.rule[behaviour.key] = percentFlagged(points, (point) => simpleRuleFlags(point.x));
    results.noNight[behaviour.key] = percentFlagged(
      points,
      (point) => detectorsContaining(detectorsB, point).length > 0,
    );
    results.withNight[behaviour.key] = percentFlagged(
      points,
      (point) => detectorsContaining(detectorsC, point).length > 0,
    );
  }

  return {
    results,
    trained: { noNight: detectorsB.length, withNight: detectorsC.length },
  };
}
