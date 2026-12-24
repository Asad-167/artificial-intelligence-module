import { useEffect, useRef, useState } from "react";
import {
  ACTIVITY_TYPES,
  FLAG_RGB,
  clamp,
  clockLabel,
  createActivityPoint,
  createGreenDots,
  detectorsContaining,
  distance,
  randomActivityType,
} from "@/lib/immuneSimulation";

/* ===========================================================================
   Digital Immune System — the square, its counters and its controls.

   The logic itself is plain JavaScript: distributions, training and flagging
   live in @/lib/immuneSimulation.js. This file only animates and draws.

   Coordinates are normalised 0 → 1:
     x = time of day (0 = midnight, 1 = midnight)
     y = amount of data moved (0 = low, 1 = high)
   =========================================================================== */

const ATTEMPT_INTERVAL = 28; // ms between candidate detectors
const APPEAR_DURATION = 240; // ms a kept detector takes to pop in
const FADE_DURATION = 700; // ms a deleted detector takes to fade away

const ACTIVITY_INTERVAL = 500; // one new activity dot every half second
const ACTIVITY_APPEAR = 260; // ms for a dot to pop in
const ACTIVITY_LIFETIME = 3600; // ms a dot stays at full strength
const ACTIVITY_FADE = 700; // ms it then takes to fade out
const FLASH_DURATION = 700; // ms a detector flashes orange after a flag
const TEST_LIFETIME = 3200; // ms a click test marker stays visible

const PADDING = { left: 58, right: 24, top: 24, bottom: 58 };

// The square plot area inside the canvas, shared by the renderer and clicks.
function plotRect(size) {
  const plotSize = Math.min(
    size - PADDING.left - PADDING.right,
    size - PADDING.top - PADDING.bottom,
  );
  return { x: PADDING.left, y: PADDING.top, size: plotSize };
}

const INITIAL_NARRATIVE = "Press Train to place detectors, then start the activity feed.";

const STATUS_TEXT = {
  idle: "Ready. Press Train to place detectors one at a time.",
  training: "Placing detectors — circles that land on normal activity are deleted.",
  complete: "Training complete. Every remaining detector avoids normal activity.",
};

const emptyStats = () => ({
  attacks: 0,
  caught: 0,
  missed: 0,
  daySeen: 0,
  dayFlagged: 0,
  nightSeen: 0,
  nightFlagged: 0,
});

/* --- Drawing -------------------------------------------------------------- */

// One activity dot: its shape says what kind of traffic it is.
function drawActivityShape(ctx, item, cx, cy, scale, alpha) {
  const { rgb } = ACTIVITY_TYPES[item.type];

  // Soft halo so the shape reads against the detectors.
  ctx.beginPath();
  ctx.arc(cx, cy, 9 * scale, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${rgb}, ${0.12 * alpha})`;
  ctx.fill();

  ctx.beginPath();
  if (item.type === "day") {
    // Day staff: a circle.
    ctx.arc(cx, cy, 4 * scale, 0, Math.PI * 2);
  } else if (item.type === "night") {
    // Night staff: a diamond.
    const r = 5 * scale;
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  } else if (item.type === "sneaky") {
    // Sneaky attacker: a pentagon, copying normal behaviour.
    const r = 5.4 * scale;
    for (let i = 0; i < 5; i += 1) {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    // Attacker: a triangle.
    const r = 6 * scale;
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.92, cy + r * 0.75);
    ctx.lineTo(cx - r * 0.92, cy + r * 0.75);
    ctx.closePath();
  }
  ctx.fillStyle = `rgba(${rgb}, ${0.92 * alpha})`;
  ctx.fill();

  if (!item.flagged) return;

  // Flagged dots keep their own shape; a small orange cross sits on top.
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 6.5, cy - 6.5);
  ctx.lineTo(cx + 6.5, cy + 6.5);
  ctx.moveTo(cx + 6.5, cy - 6.5);
  ctx.lineTo(cx - 6.5, cy + 6.5);
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.65 * alpha})`;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = `rgba(${FLAG_RGB}, ${0.98 * alpha})`;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawSimulation(canvas, sim, now) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const size = canvas.clientWidth;
  if (!size) return;

  // Match the backing store to the screen so lines stay crisp.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixels = Math.round(size * dpr);
  if (canvas.width !== pixels) {
    canvas.width = pixels;
    canvas.height = pixels;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const plot = plotRect(size);
  const toX = (x) => plot.x + x * plot.size;
  const toY = (y) => plot.y + plot.size - y * plot.size; // y = 1 is at the top

  // Grid lines at quarters.
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#E8EAE4";
  for (let i = 1; i < 4; i += 1) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(toX(t), plot.y);
    ctx.lineTo(toX(t), plot.y + plot.size);
    ctx.moveTo(plot.x, toY(t));
    ctx.lineTo(plot.x + plot.size, toY(t));
    ctx.stroke();
  }

  // Frame of the square.
  ctx.strokeStyle = "#D2D6CD";
  ctx.strokeRect(plot.x + 0.5, plot.y + 0.5, plot.size, plot.size);

  // Axis tick labels.
  ctx.fillStyle = "#8B9089";
  ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("high", plot.x - 10, toY(1));
  ctx.fillText("low", plot.x - 10, toY(0));

  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText("midnight", plot.x, plot.y + plot.size + 10);
  ctx.textAlign = "center";
  ctx.fillText("noon", toX(0.5), plot.y + plot.size + 10);
  ctx.textAlign = "right";
  ctx.fillText("midnight", plot.x + plot.size, plot.y + plot.size + 10);

  // Axis titles.
  ctx.fillStyle = "#4C514B";
  ctx.font = "600 12px Inter, ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("Time of day", plot.x + plot.size / 2, plot.y + plot.size + 42);

  ctx.save();
  ctx.translate(16, plot.y + plot.size / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText("Data moved", 0, 0);
  ctx.restore();

  // Everything inside the square is clipped to it, so shapes centred on or
  // near the edges are cut off cleanly instead of spilling outside.
  ctx.save();
  ctx.beginPath();
  ctx.rect(plot.x, plot.y, plot.size, plot.size);
  ctx.clip();

  // Green dots: normal staff activity, drawn first so detectors sit above them.
  for (const dot of sim.green) {
    const cx = toX(dot.x);
    const cy = toY(dot.y);
    ctx.beginPath();
    ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(45, 148, 96, 0.10)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(45, 148, 96, 0.82)";
    ctx.fill();
  }

  // Kept detectors: blue, orange while flashing after a flag.
  for (const detector of sim.kept) {
    const progress = Math.min(1, (now - detector.born) / APPEAR_DURATION);
    const eased = 1 - Math.pow(1 - progress, 3);
    const radius = detector.size * plot.size * (0.7 + 0.3 * eased);
    const flashing = detector.flashUntil && detector.flashUntil > now;
    const cx = toX(detector.x);
    const cy = toY(detector.y);

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    if (flashing) {
      ctx.fillStyle = `rgba(${FLAG_RGB}, 0.18)`;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = `rgba(${FLAG_RGB}, 0.9)`;
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(46, 104, 226, ${0.06 * eased})`;
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = `rgba(46, 104, 226, ${0.42 * eased})`;
      ctx.stroke();
    }
  }

  // Deleted detectors: they hit normal activity, so they fade away and are gone.
  for (const detector of sim.deleted) {
    const progress = Math.min(1, (now - detector.born) / FADE_DURATION);
    const alpha = 1 - progress;
    const radius = detector.size * plot.size * (0.9 + 0.18 * progress);
    const cx = toX(detector.x);
    const cy = toY(detector.y);

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(203, 66, 66, ${0.1 * alpha})`;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = `rgba(203, 66, 66, ${0.75 * alpha})`;
    ctx.stroke();
  }

  // Live activity dots, above the detectors so they stay readable.
  for (const item of sim.activity) {
    const age = now - item.born;
    const appear = Math.min(1, age / ACTIVITY_APPEAR);
    const fade =
      age <= ACTIVITY_LIFETIME ? 1 : Math.max(0, 1 - (age - ACTIVITY_LIFETIME) / ACTIVITY_FADE);
    if (fade <= 0) continue;
    const scale = 0.5 + 0.5 * (1 - Math.pow(1 - appear, 3));
    drawActivityShape(ctx, item, toX(item.x), toY(item.y), scale, fade);
  }

  // The user's own test clicks.
  for (const test of sim.tests) {
    const alpha = Math.max(0, 1 - (now - test.born) / TEST_LIFETIME);
    if (alpha <= 0) continue;
    const cx = toX(test.x);
    const cy = toY(test.y);

    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = `rgba(20, 23, 20, ${0.7 * alpha})`;
    ctx.stroke();

    if (test.flagged) {
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, cy - 4.5);
      ctx.lineTo(cx + 4.5, cy + 4.5);
      ctx.moveTo(cx + 4.5, cy - 4.5);
      ctx.lineTo(cx - 4.5, cy + 4.5);
      ctx.strokeStyle = `rgba(${FLAG_RGB}, ${0.95 * alpha})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(20, 23, 20, ${0.7 * alpha})`;
      ctx.fill();
    }
  }

  // Keyboard cursor: where Enter will test.
  if (sim.keyboard.focused && sim.complete) {
    const cx = toX(sim.keyboard.x);
    const cy = toY(sim.keyboard.y);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(20, 23, 20, 0.6)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx, cy + 4);
    ctx.strokeStyle = "rgba(20, 23, 20, 0.6)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.restore(); // end of the clip
}

/* --- The component -------------------------------------------------------- */

export default function ImmuneSimulation({ settings }) {
  const canvasRef = useRef(null);
  const settingsRef = useRef(settings);

  const simRef = useRef({
    green: [],
    kept: [],
    deleted: [],
    deletedCount: 0,
    training: false,
    complete: false,
    dirty: false,
    lastAttempt: 0,
    target: settings.detectors,
    size: settings.detectorSize,
    collision: settings.detectorSize + 0.03,
    activity: [],
    tests: [],
    running: false,
    lastSpawn: 0,
    stats: emptyStats(),
    narrative: INITIAL_NARRATIVE,
    keyboard: { x: 0.5, y: 0.5, focused: false },
  });

  const [view, setView] = useState({
    kept: 0,
    deleted: 0,
    attacks: 0,
    caught: 0,
    missed: 0,
    daySeen: 0,
    dayFlagged: 0,
    nightSeen: 0,
    nightFlagged: 0,
    narrative: INITIAL_NARRATIVE,
    running: false,
    status: "idle",
    dirty: false,
    target: settings.detectors,
  });

  // A fresh system, trained from the settings passed in.
  const beginSystem = (sim, active) => {
    sim.green = createGreenDots(active.includeNightStaff);
    sim.kept = [];
    sim.deleted = [];
    sim.deletedCount = 0;
    sim.complete = false;
    sim.training = false;
    sim.activity = [];
    sim.tests = [];
    sim.running = false;
    sim.lastSpawn = 0;
    sim.stats = emptyStats();
    sim.target = active.detectors;
    sim.size = active.detectorSize;
    sim.collision = active.detectorSize + 0.03;
  };

  useEffect(() => {
    const sim = simRef.current;
    beginSystem(sim, settingsRef.current);

    let frame = 0;

    const tick = (now) => {
      // Training: add candidate detectors on a steady timer, one at a time.
      if (sim.training) {
        if (!sim.lastAttempt) sim.lastAttempt = now;
        while (sim.training && now - sim.lastAttempt >= ATTEMPT_INTERVAL) {
          sim.lastAttempt += ATTEMPT_INTERVAL;

          // Centres may land anywhere in the square; drawing is clipped.
          const x = Math.random();
          const y = Math.random();
          const collides = sim.green.some(
            (dot) => distance(dot, { x, y }) < sim.collision,
          );

          if (collides) {
            sim.deleted.push({ x, y, size: sim.size, born: now });
            sim.deletedCount += 1;
          } else {
            sim.kept.push({ x, y, size: sim.size, born: now });
            if (sim.kept.length >= sim.target) {
              sim.training = false;
              sim.complete = true;
              sim.narrative = "Training complete. Press Start activity to feed in live traffic.";
            }
          }

          // After a hidden tab or a stall, don't replay a backlog of attempts.
          if (now - sim.lastAttempt > 400) sim.lastAttempt = now;
        }
      }

      // Live activity: one new dot every half second while running.
      if (sim.running) {
        if (!sim.lastSpawn) sim.lastSpawn = now;
        if (now - sim.lastSpawn >= ACTIVITY_INTERVAL) {
          sim.lastSpawn = now;
          spawnActivity(sim, now);
        }
      }

      // Forget anything that has finished fading.
      if (sim.deleted.length) {
        sim.deleted = sim.deleted.filter((item) => now - item.born < FADE_DURATION);
      }
      if (sim.activity.length) {
        sim.activity = sim.activity.filter(
          (item) => now - item.born < ACTIVITY_LIFETIME + ACTIVITY_FADE,
        );
      }
      if (sim.tests.length) {
        sim.tests = sim.tests.filter((item) => now - item.born < TEST_LIFETIME);
      }

      drawSimulation(canvasRef.current, sim, now);

      // Publish to React only when something visible has actually changed.
      setView((previous) => {
        const next = {
          kept: sim.kept.length,
          deleted: sim.deletedCount,
          attacks: sim.stats.attacks,
          caught: sim.stats.caught,
          missed: sim.stats.missed,
          daySeen: sim.stats.daySeen,
          dayFlagged: sim.stats.dayFlagged,
          nightSeen: sim.stats.nightSeen,
          nightFlagged: sim.stats.nightFlagged,
          narrative: sim.narrative,
          running: sim.running,
          status: sim.training ? "training" : sim.complete ? "complete" : "idle",
          dirty: sim.dirty,
          target: sim.target,
        };
        const unchanged = Object.keys(next).every((key) => previous[key] === next[key]);
        return unchanged ? previous : next;
      });

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Settings only take effect at the next training.
  useEffect(() => {
    if (settingsRef.current === settings) return;
    settingsRef.current = settings;
    simRef.current.dirty = true;
  }, [settings]);

  const handleTrain = () => {
    const sim = simRef.current;
    if (sim.training) return;
    beginSystem(sim, settingsRef.current);
    sim.dirty = false;
    sim.training = true;
    sim.lastAttempt = 0;
    sim.narrative = "Placing detectors…";
  };

  const handleActivityToggle = () => {
    const sim = simRef.current;
    if (!sim.complete) return;
    sim.running = !sim.running;
    sim.lastSpawn = 0;
    sim.narrative = sim.running
      ? "Activity feed running — new activity arrives every half second."
      : "Activity feed paused.";
  };

  const handleSneaky = () => {
    const sim = simRef.current;
    if (!sim.complete) return;
    spawnActivity(sim, performance.now(), "sneaky");
  };

  const handleReset = () => {
    const sim = simRef.current;
    beginSystem(sim, settingsRef.current);
    sim.dirty = false;
    sim.lastAttempt = 0;
    sim.narrative = INITIAL_NARRATIVE;
    sim.keyboard = { x: 0.5, y: 0.5, focused: sim.keyboard.focused };
  };

  // After training, a click or Enter tests the visitor's own activity.
  const runTest = (x, y) => {
    const sim = simRef.current;
    const hits = detectorsContaining(sim.kept, { x, y });
    const flagged = hits.length > 0;
    const now = performance.now();

    for (const detector of hits) detector.flashUntil = now + FLASH_DURATION;
    sim.tests.push({ x, y, flagged, born: now });

    sim.narrative = flagged
      ? `Your test at ${clockLabel(x)} was flagged by ${hits.length} detector${
          hits.length === 1 ? "" : "s"
        }.`
      : `Your test at ${clockLabel(x)} was allowed — no detector covered that point.`;
  };

  const handleCanvasClick = (event) => {
    const sim = simRef.current;
    if (!sim.complete) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const plot = plotRect(bounds.width);
    const x = (event.clientX - bounds.left - plot.x) / plot.size;
    const y = 1 - (event.clientY - bounds.top - plot.y) / plot.size;

    // Ignore clicks outside the square itself (on the axis labels).
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    runTest(x, y);
  };

  const handleCanvasKeyDown = (event) => {
    const sim = simRef.current;
    if (!sim.complete) return;

    const step = 0.02;
    const point = sim.keyboard;

    if (event.key === "ArrowLeft") point.x = clamp(point.x - step, 0, 1);
    else if (event.key === "ArrowRight") point.x = clamp(point.x + step, 0, 1);
    else if (event.key === "ArrowUp") point.y = clamp(point.y + step, 0, 1);
    else if (event.key === "ArrowDown") point.y = clamp(point.y - step, 0, 1);
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      runTest(point.x, point.y);
      return;
    } else return;

    event.preventDefault();
  };

  const isTraining = view.status === "training";
  const isComplete = view.status === "complete";
  const progress = Math.min(100, (view.kept / view.target) * 100);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <KeyItem shape="dot" color="#2D9460" label="Normal activity" />
          <KeyItem shape="ring" color="#2E68E2" label="Detector kept" />
          <KeyItem shape="ring" color="#CB4242" label="Detector deleted" />
          <KeyItem shape="circle" color="#2D9460" label="Day staff" />
          <KeyItem shape="diamond" color="#7A5CD6" label="Night staff" />
          <KeyItem shape="triangle" color="#B23B3B" label="Attacker" />
          <KeyItem shape="pentagon" color="#8B2F6B" label="Sneaky attacker" />
          <KeyItem shape="cross" color="#E08A2E" label="Flagged" />
        </div>

        <div className="mx-auto w-full max-w-[620px] rounded-xl border border-[#E8EAE4] bg-white p-2">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            onKeyDown={handleCanvasKeyDown}
            onFocus={() => {
              simRef.current.keyboard.focused = true;
            }}
            onBlur={() => {
              simRef.current.keyboard.focused = false;
            }}
            tabIndex={0}
            role="img"
            aria-describedby="test-hint"
            aria-label="Activity square: time of day across, amount of data moved up, with green staff activity, blue detectors and live activity shapes."
            className={`block aspect-square w-full rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E68E2] ${
              isComplete ? "cursor-crosshair" : ""
            }`}
          />
        </div>

        <p id="test-hint" className="sr-only">
          After training, use the arrow keys to move the test point and press Enter to test it, or
          click anywhere in the square.
        </p>

        <p
          aria-live="polite"
          className="mx-auto mt-3 flex max-w-[620px] items-start gap-2 text-[13px] leading-relaxed text-[#3A403A]"
        >
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#8B9089]" />
          <span>{view.narrative}</span>
        </p>
      </div>

      <aside className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Counter label="Detectors kept" value={view.kept} tone="blue" hint="on watch" />
          <Counter
            label="Detectors deleted"
            value={view.deleted}
            tone="red"
            hint="hit normal activity"
          />
        </div>

        <div className="rounded-xl border border-[#E3E6DF] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8B9089]">
              Live activity
            </span>
            <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#8B9089]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  view.running ? "bg-[#2D9460]" : "bg-[#CFD4CA]"
                }`}
              />
              {view.running ? "Running" : "Paused"}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
            <MiniStat label="Attacks caught" value={view.caught} total={view.attacks} tone="green" />
            <MiniStat label="Attacks missed" value={view.missed} total={view.attacks} tone="red" />
            <MiniStat
              label="Day staff flagged"
              value={view.dayFlagged}
              total={view.daySeen}
              tone="amber"
            />
            <MiniStat
              label="Night staff flagged"
              value={view.nightFlagged}
              total={view.nightSeen}
              tone="amber"
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#E3E6DF] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8B9089]">
              Progress
            </span>
            <span className="font-mono text-[11px] text-[#6B7169]">
              {view.kept}/{view.target}
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#EDEFE9]">
            <div
              className="h-full rounded-full bg-[#2E68E2] transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-[#6B7169]">{STATUS_TEXT[view.status]}</p>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleTrain}
            disabled={isTraining || (isComplete && !view.dirty)}
            className="w-full rounded-lg bg-[#151915] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#252B25] disabled:cursor-not-allowed disabled:bg-[#C9CEC4]"
          >
            {isTraining ? "Training…" : "Train"}
          </button>

          {view.dirty && !isTraining && (
            <p className="text-[11px] leading-relaxed text-[#C77A2A]">Settings changed, press Train</p>
          )}

          <button
            type="button"
            onClick={handleActivityToggle}
            disabled={!isComplete}
            className={`w-full rounded-lg px-4 py-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:border disabled:border-[#E3E6DF] disabled:bg-[#F2F3EF] disabled:text-[#A6ABA2] ${
              view.running
                ? "bg-[#2E68E2] text-white hover:bg-[#2A5ECD]"
                : "bg-[#151915] text-white hover:bg-[#252B25]"
            }`}
          >
            {view.running ? "Pause" : "Start activity"}
          </button>

          <button
            type="button"
            onClick={handleSneaky}
            disabled={!isComplete}
            className="w-full rounded-lg border border-[#D8DCD3] bg-white px-4 py-3 text-sm font-medium text-[#2C312C] transition hover:border-[#BFC5B9] hover:bg-[#FBFBF9] disabled:cursor-not-allowed disabled:border-[#E3E6DF] disabled:bg-[#F2F3EF] disabled:text-[#A6ABA2]"
          >
            Send sneaky attacker
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="w-full rounded-lg border border-[#D8DCD3] bg-white px-4 py-3 text-sm font-medium text-[#2C312C] transition hover:border-[#BFC5B9] hover:bg-[#FBFBF9]"
          >
            Reset
          </button>
        </div>
      </aside>
    </div>
  );
}

/* --- Live activity -------------------------------------------------------- */

function describeActivity(type, x, flagged) {
  const time = clockLabel(x);

  if (type === "sneaky") {
    return flagged
      ? `Sneaky attacker at ${time} was caught — it copied normal activity, but a detector covered it.`
      : `Sneaky attacker at ${time} slipped through — it looked like normal activity.`;
  }
  if (type === "attacker") {
    return flagged
      ? `Attack at ${time} caught — the detector covering it flashed orange.`
      : `Attack at ${time} slipped through — no detector covered it.`;
  }
  if (type === "day") {
    return flagged
      ? `Day staff activity at ${time} was wrongly flagged — a false alarm.`
      : `Day staff activity at ${time} was allowed.`;
  }
  return flagged
    ? `Night staff activity at ${time} was wrongly flagged — a false alarm.`
    : `Night staff activity at ${time} was allowed.`;
}

function spawnActivity(sim, now, forcedType) {
  const type = forcedType || randomActivityType();
  const { x, y } = createActivityPoint(type);
  const hits = detectorsContaining(sim.kept, { x, y });
  const flagged = hits.length > 0;

  // Flagging makes the responsible detectors flash orange for a moment.
  if (flagged) {
    for (const detector of hits) detector.flashUntil = now + FLASH_DURATION;
  }

  // Sneaky attackers count as attacks.
  if (type === "attacker" || type === "sneaky") {
    sim.stats.attacks += 1;
    if (flagged) sim.stats.caught += 1;
    else sim.stats.missed += 1;
  } else if (type === "day") {
    sim.stats.daySeen += 1;
    if (flagged) sim.stats.dayFlagged += 1;
  } else {
    sim.stats.nightSeen += 1;
    if (flagged) sim.stats.nightFlagged += 1;
  }

  sim.activity.push({ x, y, type, flagged, born: now });
  sim.narrative = describeActivity(type, x, flagged);
}

/* --- Small pieces of UI --------------------------------------------------- */

const COUNTER_TONES = {
  blue: "text-[#2E68E2]",
  red: "text-[#CB4242]",
};

function Counter({ label, value, tone, hint }) {
  return (
    <div className="rounded-xl border border-[#E3E6DF] bg-white p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8B9089]">{label}</p>
      <p className={`mt-2 font-mono text-[1.75rem] leading-none tabular-nums ${COUNTER_TONES[tone]}`}>
        {value}
      </p>
      <p className="mt-2 text-[11px] text-[#8B9089]">{hint}</p>
    </div>
  );
}

const MINI_TONES = {
  green: "text-[#2D9460]",
  red: "text-[#CB4242]",
  amber: "text-[#C77A2A]",
};

function MiniStat({ label, value, total, tone }) {
  return (
    <div>
      <p className={`font-mono text-[15px] leading-none tabular-nums ${MINI_TONES[tone]}`}>
        {value}
        <span className="ml-1 text-[11px] text-[#8B9089]">of {total}</span>
      </p>
      <p className="mt-1 text-[10px] uppercase leading-tight tracking-[0.08em] text-[#8B9089]">
        {label}
      </p>
    </div>
  );
}

// Small key swatches, each showing the real shape used on the square.
function KeyItem({ shape, color, label }) {
  return (
    <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7169]">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="shrink-0">
        {shape === "dot" && <circle cx="7" cy="7" r="2.6" fill={color} opacity="0.85" />}
        {shape === "ring" && (
          <circle cx="7" cy="7" r="4.8" fill="none" stroke={color} strokeWidth="1.4" />
        )}
        {shape === "circle" && <circle cx="7" cy="7" r="4" fill={color} />}
        {shape === "diamond" && <polygon points="7,1.5 12.5,7 7,12.5 1.5,7" fill={color} />}
        {shape === "triangle" && <polygon points="7,1.5 12.5,12 1.5,12" fill={color} />}
        {shape === "pentagon" && (
          <polygon points="7,1.8 12,5.5 10.1,11.4 3.9,11.4 2,5.5" fill={color} />
        )}
        {shape === "cross" && (
          <path
            d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}
      </svg>
      {label}
    </span>
  );
}
