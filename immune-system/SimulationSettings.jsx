import { DETECTOR_LIMITS } from "@/lib/immuneSimulation";

export default function SimulationSettings({ settings, onChange }) {
  const update = (patch) => onChange({ ...settings, ...patch });

  return (
    <section className="mt-4 rounded-2xl border border-[#E3E6DF] bg-white/70 p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-heading text-sm font-semibold tracking-[-0.01em] text-[#22271F]">
          Settings
        </h2>
        <p className="text-[11px] text-[#8B9089]">Used at the next training</p>
      </div>

      <div className="mt-5 grid gap-6 sm:grid-cols-3">
        <label className="block">
          <span className="flex items-baseline justify-between">
            <span className="text-[12px] font-medium text-[#3A403A]">Detectors</span>
            <span className="font-mono text-[12px] text-[#6B7169]">{settings.detectors}</span>
          </span>
          <input
            type="range"
            min={DETECTOR_LIMITS.detectorsMin}
            max={DETECTOR_LIMITS.detectorsMax}
            step={1}
            value={settings.detectors}
            onChange={(event) => update({ detectors: Number(event.target.value) })}
            className="mt-3 w-full accent-[#2E68E2]"
          />
          <span className="mt-1 block text-[10px] text-[#8B9089]">50 to 300</span>
        </label>

        <label className="block">
          <span className="flex items-baseline justify-between">
            <span className="text-[12px] font-medium text-[#3A403A]">Detector size</span>
            <span className="font-mono text-[12px] text-[#6B7169]">
              {settings.detectorSize.toFixed(2)}
            </span>
          </span>
          <input
            type="range"
            min={DETECTOR_LIMITS.sizeMin}
            max={DETECTOR_LIMITS.sizeMax}
            step={DETECTOR_LIMITS.sizeStep}
            value={settings.detectorSize}
            onChange={(event) => update({ detectorSize: Number(event.target.value) })}
            className="mt-3 w-full accent-[#2E68E2]"
          />
          <span className="mt-1 block text-[10px] text-[#8B9089]">0.03 to 0.12</span>
        </label>

        <div>
          <span className="text-[12px] font-medium text-[#3A403A]">Training data</span>
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E3E6DF] bg-white p-3">
            <input
              type="checkbox"
              checked={settings.includeNightStaff}
              onChange={(event) => update({ includeNightStaff: event.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#2E68E2]"
            />
            <span className="text-[12px] leading-snug text-[#3A403A]">
              Include night staff in training
            </span>
          </label>
          <span className="mt-1 block text-[10px] leading-snug text-[#8B9089]">
            Adds 20 green dots at night.
          </span>
        </div>
      </div>
    </section>
  );
}
