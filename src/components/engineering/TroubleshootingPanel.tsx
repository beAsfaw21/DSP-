import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Wrench } from 'lucide-react';
import { TroubleshootingItemSpec } from '../../data/investigatorIntelligence';

interface TroubleshootingPanelProps {
  items: TroubleshootingItemSpec[];
}

export const TroubleshootingPanel: React.FC<TroubleshootingPanelProps> = ({ items }) => {
  const [open, setOpen] = useState(false);

  return (
    <section
      aria-label="Engineering Troubleshooting and Technique Improvement"
      className="bg-[#0F1624] border border-slate-800 rounded-lg overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-900/50 transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
          <Wrench className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          Engineering Troubleshooting &amp; Method Improvement Guide ({items.length} Scenarios)
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-3 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => (
            <article
              key={item.problem}
              className="bg-[#080D18] border border-slate-800 rounded-lg p-4 space-y-2.5 text-xs leading-relaxed"
            >
              <h3 className="text-sm font-semibold text-amber-300">{item.problem}</h3>
              <dl className="space-y-1.5 text-slate-300">
                <div>
                  <dt className="text-slate-400 font-medium inline">Detection Signature: </dt>
                  <dd className="inline">{item.detectionSignature}</dd>
                </div>
                <div>
                  <dt className="text-slate-400 font-medium inline">Root Cause: </dt>
                  <dd className="inline">{item.rootCause}</dd>
                </div>
                <div>
                  <dt className="text-emerald-300 font-semibold inline">Corrective Action: </dt>
                  <dd className="inline text-slate-200">{item.correctiveAction}</dd>
                </div>
                <div className="pt-1.5 border-t border-slate-800/80">
                  <dt className="text-cyan-300 font-semibold inline">Alternative Method: </dt>
                  <dd className="inline">{item.alternativeMethod} — {item.alternativeTradeOff}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
