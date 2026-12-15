import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Wrench } from 'lucide-react';
import { TroubleshootingItemSpec } from '../../data/investigatorIntelligence';

interface TroubleshootingPanelProps {
  items: TroubleshootingItemSpec[];
}

export const TroubleshootingPanel: React.FC<TroubleshootingPanelProps> = ({ items }) => {
  const [open, setOpen] = useState(true);

  return (
    <section
      aria-label="Problems and How to Solve Them"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#F5F7FA] transition-colors"
      >
        <span className="inline-flex items-center gap-2.5 text-[18px] font-semibold text-[#172B4D]">
          <Wrench className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
          Common Issues, Unreliable Conditions &amp; Fixes ({items.length})
        </span>
        {open ? (
          <ChevronUp className="w-5 h-5 text-[#52647A] shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-5 h-5 text-[#52647A] shrink-0" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="px-6 pb-6 pt-4 border-t border-[#DCE3EB] grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => (
            <article
              key={item.problem}
              className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-5 space-y-3 text-[16px] leading-[1.6]"
            >
              <h3 className="text-[19px] font-semibold text-[#B45309]">{item.problem}</h3>
              <dl className="space-y-2 text-[#172B4D]">
                <div>
                  <dt className="text-[#172B4D] font-semibold inline">How to spot it: </dt>
                  <dd className="inline text-[#52647A]">{item.detectionSignature}</dd>
                </div>
                <div>
                  <dt className="text-[#172B4D] font-semibold inline">Why it happens: </dt>
                  <dd className="inline text-[#52647A]">{item.rootCause}</dd>
                </div>
                <div>
                  <dt className="text-[#15803D] font-semibold inline">What to try: </dt>
                  <dd className="inline text-[#172B4D]">{item.correctiveAction}</dd>
                </div>
                <div className="pt-2 border-t border-[#DCE3EB]">
                  <dt className="text-[#175CD3] font-semibold inline">Another option: </dt>
                  <dd className="inline text-[#52647A]">
                    {item.alternativeMethod} — {item.alternativeTradeOff}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
