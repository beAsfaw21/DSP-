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
    borderClass: 'border-[#B42318]/40 bg-[#FEF2F2]',
    textClass: 'text-[#B42318]',
    Icon: AlertOctagon,
  },
  warning: {
    label: 'Warning',
    borderClass: 'border-[#B45309]/40 bg-[#FFFBEB]',
    textClass: 'text-[#B45309]',
    Icon: AlertTriangle,
  },
  caution: {
    label: 'Caution',
    borderClass: 'border-[#175CD3]/35 bg-[#EFF6FF]',
    textClass: 'text-[#175CD3]',
    Icon: AlertTriangle,
  },
  info: {
    label: 'Advisory',
    borderClass: 'border-[#DCE3EB] bg-[#F5F7FA]',
    textClass: 'text-[#172B4D]',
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
          className="bg-[#F0FDF4] border border-[#15803D]/35 rounded-xl p-5 space-y-3"
          data-testid="adjustment-verification-panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[18px] font-semibold text-[#15803D]">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Measured Before vs. After Outcome · {verification.adjustmentLabel}</span>
            </div>
            <button
              type="button"
              onClick={verification.onDismiss}
              aria-label="Dismiss adjustment comparison"
              className="inline-flex items-center gap-1 text-[15px] font-medium text-[#52647A] hover:text-[#172B4D] px-3 py-1 rounded border border-[#DCE3EB] bg-[#FFFFFF]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {verification.deltas.map((d) => (
              <div
                key={d.label}
                className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3.5 py-2.5 space-y-1 min-w-0"
              >
                <div className="text-[15px] text-[#52647A] truncate">{d.label}</div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[16px]">
                  <span className="text-[#B45309]">{d.before}</span>
                  <ArrowRight className="w-4 h-4 text-[#52647A] shrink-0" aria-hidden="true" />
                  <span className="text-[#15803D] font-bold">{d.after}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {alerts.length === 0 ? (
        <section
          aria-label="Engineering Diagnostics"
          className="bg-[#F0FDF4] border border-[#15803D]/30 rounded-xl px-5 py-4 flex items-center justify-between gap-3"
          data-testid="engineering-alerts-nominal"
        >
          <div className="flex items-center gap-3 text-[17px] text-[#172B4D]">
            <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-[#15803D]">No Problems Detected: </strong>
              Your current settings stay within safe measurement and math guidelines.
            </span>
          </div>
        </section>
      ) : (
        <section
          aria-label="Engineering Warnings and Recommendations"
          className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-4 shadow-xs"
          data-testid="engineering-alerts-panel"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE3EB] pb-3.5">
            <div>
              <h2 className="text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
                Engineering Warnings &amp; Quick Fixes ({alerts.length})
              </h2>
              <p className="text-[17px] text-[#52647A] mt-0.5">
                Warnings based on your current run. Click any fix button to test a change and compare before vs. after.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {alerts.map((alert) => {
              const cfg = SEVERITY_CONFIG[alert.severity];
              const Icon = cfg.Icon;
              const isOpen = expanded[alert.id] ?? true;

              return (
                <article
                  key={alert.id}
                  role={alert.severity === 'invalid' || alert.severity === 'warning' ? 'alert' : 'note'}
                  className={`border rounded-xl p-5 space-y-3.5 ${cfg.borderClass}`}
                  data-testid={`engineering-alert-${alert.id}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className={`flex items-center gap-2 text-[16px] font-semibold ${cfg.textClass}`}>
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{cfg.label}</span>
                      </div>
                      <h3 className="text-[20px] font-semibold text-[#172B4D]">{alert.title}</h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [alert.id]: !isOpen }))}
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1.5 text-[16px] font-medium text-[#172B4D] hover:text-[#175CD3] px-3 py-1.5 rounded-md border border-[#DCE3EB] bg-[#FFFFFF] whitespace-nowrap shrink-0"
                    >
                      {isOpen ? 'Hide Details' : 'Show Details'}
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="space-y-3.5 pt-3 border-t border-[#DCE3EB] text-[17px] leading-[1.6]">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-3.5">
                        <div>
                          <div className="text-[#52647A] font-semibold text-[15px]">Settings Involved</div>
                          <div className="text-[#172B4D] mt-0.5">{alert.parametersInvolved}</div>
                        </div>
                        <div>
                          <div className="text-[#52647A] font-semibold text-[15px]">Your Setting</div>
                          <div className="font-mono tabular-nums font-semibold text-[#175CD3] mt-0.5">
                            {alert.selectedValue}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#52647A] font-semibold text-[15px]">Rule of Thumb</div>
                          <div className="text-[#172B4D] mt-0.5">{alert.documentedThreshold}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[#172B4D]">
                        <div>
                          <strong className="text-[#172B4D] font-semibold">Why This Is a Problem: </strong>
                          {alert.whyProblematic}
                        </div>
                        <div>
                          <strong className="text-[#172B4D] font-semibold">What the Run Shows: </strong>
                          <span className="font-mono tabular-nums text-[#52647A]">{alert.observedEvidence}</span>
                        </div>
                      </div>

                      {alert.proposedAdjustment && (
                        <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="space-y-1 text-[17px] text-[#172B4D] flex-1 min-w-0">
                            <div>
                              <strong className="text-[#175CD3] font-semibold">How This Fix Helps: </strong>
                              {alert.proposedAdjustment.whyItHelps}
                            </div>
                            <div className="text-[#52647A]">
                              <strong className="text-[#172B4D] font-medium">Trade-off: </strong>
                              {alert.proposedAdjustment.tradeOffs}
                            </div>
                          </div>

                          {onApplyAdjustment && (
                            <button
                              type="button"
                              onClick={() => onApplyAdjustment(alert.proposedAdjustment!)}
                              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-[16px] font-semibold bg-[#175CD3] text-white rounded-md hover:bg-[#144EB8] transition-colors sm:whitespace-nowrap shrink-0 text-left"
                              data-testid={`apply-adjustment-${alert.id}`}
                            >
                              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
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
