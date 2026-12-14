import React, { useMemo } from 'react';
import katex from 'katex';

interface MathFormulaProps {
  /** Valid LaTeX expression */
  tex: string;
  /** Render inline within text or as centered display equation */
  display?: boolean;
  /** Optional className */
  className?: string;
  /** Optional accessible label */
  ariaLabel?: string;
}

export const MathFormula: React.FC<MathFormulaProps> = ({
  tex,
  display = false,
  className = '',
  ariaLabel,
}) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return tex;
    }
  }, [tex, display]);

  if (display) {
    return (
      <div
        role={ariaLabel ? 'img' : undefined}
        aria-label={ariaLabel}
        className={`katex-lab katex-lab-display overflow-x-auto ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      className={`katex-lab inline-block align-middle ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
