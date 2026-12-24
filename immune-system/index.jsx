import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import ImmuneSimulation from "@/components/ImmuneSimulation";
import SimulationSettings from "@/components/SimulationSettings";
import ExperimentPanel from "@/components/ExperimentPanel";
import { DETECTOR_DEFAULTS } from "@/lib/immuneSimulation";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Digital Immune System" },
      {
        name: "description",
        content:
          "A behavioural simulation: detectors learn the shape of normal staff activity, flag what does not fit, and are tested against attackers, night staff and a simple time rule.",
      },
    ],
  }),
  component: Home,
});

const PEAS = [
  { label: "Performance", body: "Catch the attacks, and keep false alarms low." },
  { label: "Environment", body: "The company network, where the activity happens." },
  { label: "Actuators", body: "Allow the activity, or flag it for a person to look at." },
  { label: "Sensors", body: "Time of day and the amount of data moved." },
];

const ETHICS = [
  "Who decides what counts as normal? The detectors inherit whatever pattern the training data happens to contain.",
  "These detectors watch staff, so a false alarm means a colleague is questioned for doing their job.",
  "An attacker who copies normal behaviour closely is very hard to tell apart from a real employee.",
];

function Home() {
  const [settings, setSettings] = useState(DETECTOR_DEFAULTS);

  return (
    <div className="min-h-screen bg-[#F6F7F4] text-[#141714]">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 lg:py-14">
        <header className="border-b border-[#E3E6DF] pb-8">
          <h1 className="font-heading text-[2.1rem] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
            Digital Immune System
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#5C625B]">
            Detectors are placed one at a time. Ones that land on normal staff activity are deleted;
            the rest stay on watch. Across is time of day, up is the amount of data moved.
          </p>
        </header>

        <main className="mt-8">
          <div className="rounded-2xl border border-[#E3E6DF] bg-white/70 p-4 shadow-[0_1px_2px_rgba(20,23,20,0.04)] sm:p-6">
            <ImmuneSimulation settings={settings} />
          </div>

          <SimulationSettings settings={settings} onChange={setSettings} />
          <ExperimentPanel settings={settings} />
        </main>

        <footer className="mt-10 grid gap-8 border-t border-[#E3E6DF] pt-8 sm:grid-cols-2 lg:grid-cols-3">
          <section>
            <h2 className="font-heading text-sm font-semibold tracking-[-0.01em] text-[#22271F]">
              How it works
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6B7169]">
              Detectors are generated at random. Any detector that recognises normal staff activity is
              deleted, and only the ones that fire on something different survive — that is negative
              selection. Live activity that falls inside a surviving detector is flagged.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-sm font-semibold tracking-[-0.01em] text-[#22271F]">
              P.E.A.S.
            </h2>
            <dl className="mt-2 space-y-1.5">
              {PEAS.map((item) => (
                <div key={item.label} className="text-[13px] leading-relaxed">
                  <dt className="inline font-semibold text-[#3A403A]">{item.label}:</dt>{" "}
                  <dd className="inline text-[#6B7169]">{item.body}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className="font-heading text-sm font-semibold tracking-[-0.01em] text-[#22271F]">
              Ethics
            </h2>
            <ul className="mt-2 space-y-2">
              {ETHICS.map((line) => (
                <li key={line} className="text-[13px] leading-relaxed text-[#6B7169]">
                  {line}
                </li>
              ))}
            </ul>
          </section>
        </footer>
      </div>
    </div>
  );
}
