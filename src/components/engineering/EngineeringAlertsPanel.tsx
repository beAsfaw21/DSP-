import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  SlidersHorizontal,
} from 'lucide-react';
import { AlertSeverity, EngineeringAlert, ProposedAdjustment } from '../../dsp/engineeringIntelligence';

interface EngineeringAlertsPanelProps {
  alerts: EngineeringAlert[];
  onApplyAdjustment?: (adjustment: ProposedAdjustment) => void;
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
    label: 'Informational',
    borderClass: 'border-slate-700 bg-[#080D18]',
    textClass: 'text-slate-200',
    Icon: Info,
  },
};

export const EngineeringAlertsPanel: React.FC<EngineeringAlertsPanelProps> = ({
  alerts,
  onApplyAdjustment,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (alerts.length === 0) {
    return (
      <section
        aria-label="Engineering Diagnostics"
        className="bg-[#0F1624] border border-emerald-500/30 rounded-lg px-4 py-3 flex items-center justify-between gap-3"
        data-testid="engineering-alerts-nominal"
      >
        <div className="flex items-center gap-2.5 text-sm text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-emerald-300">Nominal Parameters: </strong>
            All active model assumptions, sample-size thresholds, and numerical bounds are currently satisfied.
          </span>
        </div>
      </section>
    );
  }

  return (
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
            Active alerts grounded in real executed parameters and computed outputs. Parameters never auto-change without your confirmation.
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
                  <div className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-wider ${cfg.textClass}`}>
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{cfg.label}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-100">{alert.title}</h3>
                </div>

                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [alert.id]: !isOpen }))}
                  aria-expanded={isOpen}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white px-2 py-1 rounded border border-slate-700/80 bg-[#080D18]"
                >
                  {isOpen ? 'Hide Details' : 'Inspect Details'}
                  {isOpen ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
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
                      <div className="space-y-1 text-xs text-slate-300 flex-1">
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
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-cyan-400 text-slate-950 rounded-md hover:bg-cyan-300 transition-colors sm:whitespace-nowrap shrink-0 text-left"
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
  );
};
