import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AlertSeverity, EngineeringAlert, ProposedAdjustment } from '../../dsp/engineeringIntelligence';

export interface VerificationDeltaItem {
  label: string;
  before: string;
  after: string;
}

export interface BeforeAfterVerification {
  adjustmentLabel: string;
  deltas: VerificationDeltaItem[];
  onDismiss: () => void;
}

interface EngineeringAlertsPanelProps {
  alerts: EngineeringAlert[];
  onApplyAdjustment?: (adjustment: ProposedAdjustment) => void;
  verification?: BeforeAfterVerification | null;
}

const SEVERITY_CONFIG: Record<
  AlertSeverity,
  { label: string; borderClass: string; textClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  invalid: {
    label: 'Invalid Config',
    borderClass: 'border-rose-500/45 bg-rose-950/20',
    textClass: 'text-rose-300',
    Icon: AlertOctagon,
  },
  warning: {
    label: 'Warning',
    borderClass: 'border-amber-500/45 bg-amber-950/20',
    textClass: 'text-amber-300',
    Icon: AlertTriangle,
  },
  caution: {
    label: 'Caution',
    borderClass: 'border-cyan-500/40 bg-cyan-950/15',
    textClass: 'text-cyan-300',
    Icon: AlertTriangle,
  },
  info: {
    label: 'Advisory',
    borderClass: 'border-slate-700 bg-[#080D18]',
    textClass: 'text-slate-200',
    Icon: Info,
  },
};

export const EngineeringAlertsPanel: React.FC<EngineeringAlertsPanelProps> = ({
  alerts,
  onApplyAdjustment,
  verification,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-4">
      {verification && (
        <section
          aria-label="Before and After Adjustment Verification"
          className="bg-[#0B1424] border border-emerald-500/40 rounded-lg p-4 space-y-3"
          data-testid="adjustment-verification-panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Measured Before vs. After Outcome · {verification.adjustmentLabel}</span>
            </div>
            <button
              type="button"
              onClick={verification.onDismiss}
              aria-label="Dismiss adjustment comparison"
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded border border-slate-700 bg-[#070B14]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {verification.deltas.map((d) => (
              <div
                key={d.label}
                className="bg-[#070B14] border border-slate-800 rounded px-3 py-2.5 space-y-1 min-w-0"
              >
                <div className="text-xs text-slate-400 truncate">{d.label}</div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs">
                  <span className="text-amber-300">{d.before}</span>
                  <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                  <span className="text-emerald-300 font-semibold">{d.after}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {alerts.length === 0 ? (
        <section
          aria-label="Engineering Diagnostics"
          className="bg-[#0F1624] border border-emerald-500/30 rounded-lg px-4 py-3 flex items-center justify-between gap-3"
          data-testid="engineering-alerts-nominal"
        >
          <div className="flex items-center gap-2.5 text-sm text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-emerald-300">Nominal Operating Regime: </strong>
              Active model assumptions, sample-size targets, and numerical stability bounds are satisfied.
            </span>
          </div>
        </section>
      ) : (
        <section
          aria-label="Engineering Warnings and Recommendations"
          className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4"
          data-testid="engineering-alerts-panel"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Engineering Diagnostics &amp; Parameter Advisory ({alerts.length})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Real-time diagnostics computed from your active run. Adjustments require your explicit click to apply and verify.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {alerts.map((alert) => {
              const cfg = SEVERITY_CONFIG[alert.severity];
              const Icon = cfg.Icon;
              const isOpen = expanded[alert.id] ?? true;

              return (
                <article
                  key={alert.id}
                  role={alert.severity === 'invalid' || alert.severity === 'warning' ? 'alert' : 'note'}
                  className={`border rounded-lg p-4 space-y-3 ${cfg.borderClass}`}
                  data-testid={`engineering-alert-${alert.id}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className={`flex items-center gap-2 text-xs font-semibold ${cfg.textClass}`}>
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{cfg.label}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-100">{alert.title}</h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [alert.id]: !isOpen }))}
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white px-2.5 py-1.5 rounded border border-slate-700/80 bg-[#080D18] whitespace-nowrap shrink-0"
                    >
                      {isOpen ? 'Hide Details' : 'Inspect Details'}
                      {isOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="space-y-3 pt-2 border-t border-slate-800/70 text-xs leading-relaxed">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#080D18]/80 border border-slate-800/80 rounded p-3">
                        <div>
                          <div className="text-slate-400 font-medium">Parameters Involved</div>
                          <div className="text-slate-200 mt-0.5">{alert.parametersInvolved}</div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-medium">Selected Value</div>
                          <div className="font-mono tabular-nums text-cyan-200 mt-0.5">{alert.selectedValue}</div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-medium">Model Threshold / Criterion</div>
                          <div className="text-slate-200 mt-0.5">{alert.documentedThreshold}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-300">
                        <div>
                          <strong className="text-slate-100 font-semibold">Engineering Risk &amp; Affected Results: </strong>
                          {alert.whyProblematic}
                        </div>
                        <div>
                          <strong className="text-slate-100 font-semibold">Observed Evidence: </strong>
                          <span className="font-mono tabular-nums text-slate-200">{alert.observedEvidence}</span>
                        </div>
                      </div>

                      {alert.proposedAdjustment && (
                        <div className="bg-[#080D18] border border-slate-800 rounded-md p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="space-y-1 text-xs text-slate-300 flex-1 min-w-0">
                            <div>
                              <strong className="text-cyan-300 font-semibold">Proposed Adjustment: </strong>
                              {alert.proposedAdjustment.whyItHelps}
                            </div>
                            <div className="text-slate-400">
                              <strong className="text-slate-300 font-medium">Trade-off: </strong>
                              {alert.proposedAdjustment.tradeOffs}
                            </div>
                          </div>

                          {onApplyAdjustment && (
                            <button
                              type="button"
                              onClick={() => onApplyAdjustment(alert.proposedAdjustment!)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-cyan-400 text-slate-950 rounded-md hover:bg-cyan-300 transition-colors sm:whitespace-nowrap shrink-0 text-left"
                              data-testid={`apply-adjustment-${alert.id}`}
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                              {alert.proposedAdjustment.label}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
