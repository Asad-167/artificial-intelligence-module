  import { useState } from "react";
import { BEHAVIOURS, SAMPLE_SIZE, SYSTEMS, runExperiment } from "@/lib/immuneSimulation";

const formatPercent = (value) => `${value.toFixed(1)}%`;

export default function ExperimentPanel({ settings }) {
  const [results, setResults] = useState(null);
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    // Let the button show its running state before the numbers are worked out.
    window.setTimeout(() => {
      const data = runExperiment(settings);
      setResults(data.results);
      setSummary({
        detectors: settings.detectors,
        size: settings.detectorSize,
        trainedB: data.trained.noNight,
        trainedC: data.trained.withNight,
      });
      setBusy(false);
    }, 20);
  };

  return (
    <section className="mt-4 rounded-2xl border border-[#E3E6DF] bg-white/70 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-heading text-sm font-semibold tracking-[-0.01em] text-[#22271F]">
            Experiment
          </h2>
          <p className="mt-1 max-w-xl text-[12px] leading-relaxed text-[#6B7169]">
            {SAMPLE_SIZE.toLocaleString("en-GB")} day staff, {SAMPLE_SIZE.toLocaleString("en-GB")} night
            staff, {SAMPLE_SIZE.toLocaleString("en-GB")} attackers and{" "}
            {SAMPLE_SIZE.toLocaleString("en-GB")} sneaky attackers, tested on three systems using the
            current settings.
          </p>
        </div>
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className="rounded-lg bg-[#151915] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#252B25] disabled:cursor-not-allowed disabled:bg-[#C9CEC4]"
        >
          {busy ? "Running…" : "Run"}
        </button>
      </div>

      {!results && (
        <p className="mt-5 rounded-lg border border-dashed border-[#E3E6DF] px-4 py-6 text-center text-[12px] text-[#8B9089]">
          Press Run to see how much each system flags.
        </p>
      )}

      {results && (
        <>
          <p className="mt-5 text-[11px] text-[#8B9089]">
            Tested with {summary.detectors} detectors of size {summary.size.toFixed(2)}. System B kept{" "}
            {summary.trainedB}, system C kept {summary.trainedC}.
          </p>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[12px]">
              <caption className="sr-only">Percentage of each behaviour flagged by each system</caption>
              <thead>
                <tr className="border-b border-[#D8DCD3] text-left">
                  <th
                    scope="col"
                    className="py-2 pr-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#8B9089]"
                  >
                    Behaviour
                  </th>
                  {SYSTEMS.map((system) => (
                    <th
                      key={system.key}
                      scope="col"
                      className="px-3 py-2 text-right text-[10px] font-semibold uppercase tracking-[0.1em] text-[#8B9089]"
                    >
                      {system.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {BEHAVIOURS.map((behaviour) => (
                  <tr key={behaviour.key} className="border-b border-[#F0F1EC] last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-normal text-[#3A403A]">
                      {behaviour.label}
                    </th>
                    {SYSTEMS.map((system) => (
                      <td
                        key={system.key}
                        className="px-3 py-2 text-right font-mono tabular-nums text-[#22271F]"
                      >
                        {formatPercent(results[system.key][behaviour.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {SYSTEMS.map((system) => (
                <span
                  key={system.key}
                  className="flex items-center gap-1.5 text-[11px] text-[#6B7169]"
                >
                  <span
                    className="h-2 w-2 rounded-[1px]"
                    style={{ backgroundColor: system.color }}
                  />
                  {system.label}
                </span>
              ))}
            </div>

            <div className="mt-3 overflow-x-auto">
              <div className="min-w-[420px]">
                <div className="flex h-[176px] items-end gap-4 border-b border-[#D8DCD3] sm:gap-8">
                  {BEHAVIOURS.map((behaviour) => (
                    <div key={behaviour.key} className="flex h-full flex-1 items-end justify-center gap-1.5">
                      {SYSTEMS.map((system) => {
                        const value = results[system.key][behaviour.key];
                        return (
                          <div
                            key={system.key}
                            className="flex h-full w-full max-w-[40px] flex-col items-center justify-end"
                            title={`${behaviour.label} · ${system.label}: ${formatPercent(value)}`}
                          >
                            <span className="mb-1 font-mono text-[9px] text-[#8B9089]">
                              {Math.round(value)}%
                            </span>
                            <div
                              className="w-full rounded-t-[3px]"
                              style={{
                                height: `${Math.max(2, (value / 100) * 140)}px`,
                                backgroundColor: system.color,
                              }}
                            />
                            <span className="mt-1 font-mono text-[9px] text-[#8B9089]">
                              {system.short}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex gap-4 sm:gap-8">
                  {BEHAVIOURS.map((behaviour) => (
                    <span
                      key={behaviour.key}
                      className="flex-1 text-center text-[10px] leading-tight text-[#6B7169]"
                    >
                      {behaviour.label}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-[10px] text-[#8B9089]">Percentage flagged, 0% to 100%.</p>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
