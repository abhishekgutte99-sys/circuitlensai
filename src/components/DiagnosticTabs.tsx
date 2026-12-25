import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Info,
  Square,
} from "lucide-react";
import type {
  CircuitAnalysis,
  DiagnosticTabId,
  FaultItem,
  SignalType,
} from "../types/circuit";

interface DiagnosticTabsProps {
  analysis: CircuitAnalysis;
  activeTab: DiagnosticTabId;
  onTabChange: (tab: DiagnosticTabId) => void;
  checkedSteps: string[];
  onToggleStep: (stepId: string) => void;
}

const SIGNAL_STYLES: Record<SignalType, { label: string; colorClass: string }> = {
  power: { label: "Power", colorClass: "text-rose-300" },
  ground: { label: "Ground", colorClass: "text-slate-300" },
  analog: { label: "Analog", colorClass: "text-amber-300" },
  digital: { label: "Digital", colorClass: "text-cyan-300" },
  i2c: { label: "I2C", colorClass: "text-emerald-300" },
  spi: { label: "SPI", colorClass: "text-emerald-300" },
  uart: { label: "UART", colorClass: "text-sky-300" },
  clock: { label: "Clock", colorClass: "text-violet-300" },
  other: { label: "Signal", colorClass: "text-bench-muted" },
};

export function DiagnosticTabs({
  analysis,
  activeTab,
  onTabChange,
  checkedSteps,
  onToggleStep,
}: DiagnosticTabsProps) {
  const checkedSet = new Set(checkedSteps);
  const criticalCount = analysis.faultsAndWarnings.filter(
    (f) => f.severity === "critical"
  ).length;
  const completedSteps = analysis.nextSteps.filter((s) =>
    checkedSet.has(s.id)
  ).length;

  const tabs: Array<{ id: DiagnosticTabId; label: string; count: string }> = [
    {
      id: "components",
      label: "Components",
      count: String(analysis.components.length),
    },
    {
      id: "connections",
      label: "Connections",
      count: String(analysis.connections.length),
    },
    {
      id: "faults",
      label: "Faults & Warnings",
      count: String(analysis.faultsAndWarnings.length),
    },
    {
      id: "theory",
      label: "Theory & Checks",
      count: `${completedSteps}/${analysis.nextSteps.length}`,
    },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md border border-bench-border bg-bench-surface">
      {/* Header summary */}
      <div className="border-b border-bench-border px-5 py-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-bench-dim">
          <span className="capitalize font-medium text-bench-cyan">
            {analysis.detectedMode} inspection
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {analysis.components.length} components
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={`font-mono tabular-nums ${
              criticalCount > 0 ? "text-rose-300" : "text-bench-dim"
            }`}
          >
            {criticalCount > 0
              ? `${criticalCount} critical ${criticalCount === 1 ? "fault" : "faults"}`
              : `${analysis.faultsAndWarnings.length} notes`}
          </span>
        </div>

        <h1
          className="mt-1.5 text-lg font-semibold tracking-tight text-bench-ink sm:text-xl"
          style={{ textWrap: "balance" }}
        >
          {analysis.title}
        </h1>
        <p className="mt-1.5 max-w-[70ch] text-sm leading-relaxed text-bench-muted">
          {analysis.summary}
        </p>
      </div>

      {/* Tab bar */}
      <div
        role="tablist"
        aria-label="Diagnostic sections"
        className="flex overflow-x-auto border-b border-bench-border bg-bench-bg/50 px-2"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex whitespace-nowrap shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bench-cyan ${
                isActive
                  ? "border-bench-cyan text-bench-ink"
                  : "border-transparent text-bench-muted hover:text-bench-ink"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  tab.id === "faults" && criticalCount > 0
                    ? "text-rose-300"
                    : "text-bench-dim"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab body */}
      <div className="flex-1 overflow-y-auto p-5">
        {activeTab === "components" && (
          <div>
            {analysis.components.length === 0 ? (
              <p className="text-sm text-bench-muted">
                No electronic components were clearly detected in this frame. Try zooming in or capturing under brighter overhead lighting.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-bench-border text-xs font-medium text-bench-dim">
                      <th className="pb-2.5 pr-4 font-medium">Component</th>
                      <th className="pb-2.5 pr-4 font-medium">Value / Spec</th>
                      <th className="pb-2.5 pr-4 font-medium">Circuit Role</th>
                      <th className="pb-2.5 text-right font-medium">Confidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-bench-border/70">
                    {analysis.components.map((comp, idx) => (
                      <tr
                        key={`${comp.name}-${idx}`}
                        className="transition-colors hover:bg-bench-elevated/60"
                      >
                        <td className="py-3 pr-4 font-medium text-bench-ink align-top">
                          {comp.name}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs tabular-nums text-cyan-200 align-top">
                          {comp.valueOrSpec}
                        </td>
                        <td className="py-3 pr-4 text-xs leading-relaxed text-bench-muted align-top">
                          {comp.role}
                        </td>
                        <td
                          className={`py-3 text-right font-mono text-xs tabular-nums align-top ${
                            comp.confidence === "High"
                              ? "text-emerald-300"
                              : comp.confidence === "Medium"
                                ? "text-amber-300"
                                : "text-bench-dim"
                          }`}
                        >
                          {comp.confidence}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "connections" && (
          <div>
            {analysis.connections.length === 0 ? (
              <p className="text-sm text-bench-muted">
                No explicit wires, traces, or schematic nets could be traced confidently from this angle.
              </p>
            ) : (
              <div className="divide-y divide-bench-border/70">
                {analysis.connections.map((conn, idx) => {
                  const style =
                    SIGNAL_STYLES[conn.signalType] ?? SIGNAL_STYLES.other;
                  return (
                    <div
                      key={`${conn.from}-${conn.to}-${idx}`}
                      className="py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-bench-ink">
                          <span>{conn.from}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 text-bench-dim"
                            aria-hidden="true"
                          />
                          <span>{conn.to}</span>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-medium ${style.colorClass}`}
                        >
                          {style.label}
                        </span>
                      </div>
                      {conn.notes && (
                        <p className="mt-1 text-xs leading-relaxed text-bench-muted">
                          {conn.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "faults" && (
          <div className="space-y-4">
            {analysis.faultsAndWarnings.length === 0 ? (
              <p className="text-sm text-emerald-300">
                No obvious wiring hazards or missing components were flagged. Still complete the multimeter continuity checklist before powering up.
              </p>
            ) : (
              analysis.faultsAndWarnings.map((fault, idx) => (
                <FaultRow key={`${fault.title}-${idx}`} fault={fault} />
              ))
            )}
          </div>
        )}

        {activeTab === "theory" && (
          <div className="space-y-8">
            {/* Equations & Core Theory */}
            <section aria-labelledby="theory-heading">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2
                  id="theory-heading"
                  className="text-sm font-semibold text-bench-ink"
                >
                  Relevant Equations &amp; Theory
                </h2>
                <span className="font-mono text-xs tabular-nums text-bench-dim">
                  {analysis.formulaeAndTheory.length} formulas
                </span>
              </div>
              {analysis.formulaeAndTheory.length === 0 ? (
                <p className="text-sm text-bench-muted">
                  No specific equations were attached to this image. Ask a question below for calculations.
                </p>
              ) : (
                <div className="divide-y divide-bench-border/70 border-t border-b border-bench-border">
                  {analysis.formulaeAndTheory.map((formula, idx) => (
                    <div key={`${formula.title}-${idx}`} className="py-4">
                      <p className="text-xs font-medium text-bench-ink">
                        {formula.title}
                      </p>
                      <div className="mt-2 overflow-x-auto rounded-sm border border-bench-border bg-bench-bg px-3.5 py-2.5 font-mono text-sm text-cyan-200">
                        {formula.equation}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-bench-muted">
                        {formula.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Interactive Multimeter & Oscilloscope Test Guide */}
            <section aria-labelledby="checklist-heading">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2
                  id="checklist-heading"
                  className="text-sm font-semibold text-bench-ink"
                >
                  Multimeter &amp; Oscilloscope Test Guide
                </h2>
                <span className="font-mono text-xs tabular-nums text-bench-cyan">
                  {completedSteps} / {analysis.nextSteps.length} verified
                </span>
              </div>

              {analysis.nextSteps.length > 0 && (
                <div className="mb-4 h-1 w-full overflow-hidden rounded-full bg-bench-elevated">
                  <div
                    className="h-full bg-bench-cyan transition-transform duration-200 origin-left"
                    style={{
                      transform: `scaleX(${
                        analysis.nextSteps.length > 0
                          ? completedSteps / analysis.nextSteps.length
                          : 0
                      })`,
                    }}
                  />
                </div>
              )}

              {analysis.nextSteps.length === 0 ? (
                <p className="text-sm text-bench-muted">
                  No verification checklist steps returned for this capture.
                </p>
              ) : (
                <div className="divide-y divide-bench-border/70 border-t border-b border-bench-border">
                  {analysis.nextSteps.map((step) => {
                    const checked = checkedSet.has(step.id);
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => onToggleStep(step.id)}
                        className="flex w-full items-start gap-3 py-3.5 text-left transition-colors hover:bg-bench-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bench-cyan"
                      >
                        <span className="mt-0.5 shrink-0 text-bench-cyan">
                          {checked ? (
                            <CheckSquare
                              className="h-4 w-4 text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Square
                              className="h-4 w-4 text-bench-dim"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span
                              className={`text-sm font-medium ${
                                checked
                                  ? "text-bench-dim line-through"
                                  : "text-bench-ink"
                              }`}
                            >
                              {step.title}
                            </span>
                            <span className="font-mono text-[11px] text-bench-dim">
                              {step.tool}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-bench-muted">
                            {step.instruction}
                          </p>
                          <p className="mt-1.5 font-mono text-[11px] text-emerald-300/90">
                            Expected: {step.expectedReading}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

function FaultRow({ fault }: { fault: FaultItem }) {
  const meta =
    fault.severity === "critical"
      ? {
          label: "Critical Fault",
          icon: AlertOctagon,
          colorClass: "text-rose-300",
          borderClass: "border-rose-500/35",
          bgClass: "bg-rose-950/20",
        }
      : fault.severity === "warning"
        ? {
            label: "Warning",
            icon: AlertTriangle,
            colorClass: "text-amber-300",
            borderClass: "border-amber-500/30",
            bgClass: "bg-amber-950/15",
          }
        : {
            label: "Engineering Note",
            icon: Info,
            colorClass: "text-cyan-300",
            borderClass: "border-bench-border",
            bgClass: "bg-bench-bg/60",
          };

  const Icon = meta.icon;

  return (
    <div className={`rounded-md border ${meta.borderClass} ${meta.bgClass} p-4`}>
      <div className="flex items-center gap-2 text-xs font-medium">
        <Icon className={`h-3.5 w-3.5 ${meta.colorClass}`} aria-hidden="true" />
        <span className={meta.colorClass}>{meta.label}</span>
      </div>
      <h3 className="mt-1.5 text-sm font-semibold text-bench-ink">
        {fault.title}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-bench-muted">
        {fault.description}
      </p>
      <div className="mt-3 border-t border-bench-border/60 pt-2.5 text-xs leading-relaxed">
        <span className="font-medium text-bench-ink">Recommended fix: </span>
        <span className="text-bench-muted">{fault.fix}</span>
      </div>
    </div>
  );
}
