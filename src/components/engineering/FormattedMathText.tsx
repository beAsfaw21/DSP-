import React from 'react';
import { MathFormula } from './MathFormula';

interface FormattedMathTextProps {
  text: string;
  className?: string;
}

/**
 * Safely renders prose containing optional inline LaTeX markers `[[math:...]]`
 * via KaTeX without using raw HTML injection.
 */
export const FormattedMathText: React.FC<FormattedMathTextProps> = ({ text, className }) => {
  const parts = text.split(/(\[\[math:[\s\S]*?\]\](?!\]))/g);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith('[[math:') && part.endsWith(']]')) {
          const tex = part.slice(7, -2).trim();
          return <MathFormula key={idx} tex={tex} className="mx-0.5 text-[#175CD3]" />;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};
