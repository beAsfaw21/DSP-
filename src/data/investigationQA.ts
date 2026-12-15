import type { InvestigatorId } from './investigators';
import type { InvestigatorQaSpec } from './qaTypes';
import { QA_INV1_TO_3 } from './qaInv1to3';
import { QA_INV4_TO_5, UNIFIED_CONCLUSION_SPEC } from './qaInv4to5';

export type {
  ExpectedQuestionSource,
  ExpectedQuestionSpec,
  InvestigatorQaSpec,
  MainQuestionAnswerSpec,
  SymbolDefinition,
  UnifiedConclusionSpec,
} from './qaTypes';

export { UNIFIED_CONCLUSION_SPEC };

export const INVESTIGATION_QA: Record<InvestigatorId, InvestigatorQaSpec> = {
  ...QA_INV1_TO_3,
  ...QA_INV4_TO_5,
};

export interface QuestionCoverageRow {
  id: string;
  investigatorId: InvestigatorId;
  investigatorNumber: string;
  questionType: 'Main Investigation Question' | 'Application Question' | 'Investigation Defense Question' | 'Expected Question';
  applicationKey: string;
  applicationTitle: string;
  question: string;
  hasDirectAnswer: boolean;
  hasScientificReason: boolean;
  hasFormulaLatex: boolean;
  hasSymbolsDefined: boolean;
  hasEvidenceAndAppTie: boolean;
  hasTheoryVsObservation: boolean;
  hasEngineeringSignificance: boolean;
  hasLimitations: boolean;
  allVerified: boolean;
}

const INV_NUMBER_MAP: Record<InvestigatorId, string> = {
  inv01: '01',
  inv02: '02',
  inv03: '03',
  inv04: '04',
  inv05: '05',
};

export function buildQuestionCoverageChecklist(): QuestionCoverageRow[] {
  const rows: QuestionCoverageRow[] = [];
  const ids: InvestigatorId[] = ['inv01', 'inv02', 'inv03', 'inv04', 'inv05'];

  for (const invId of ids) {
    const spec = INVESTIGATION_QA[invId];
    const num = INV_NUMBER_MAP[invId];

    const mainHasDirect = spec.main.directAnswer.trim().length > 0;
    const mainHasReason = spec.main.scientificReason.trim().length > 0;
    const mainHasFormula = spec.main.formulaLatex.trim().length > 0;
    const mainHasSymbols = spec.main.symbols.length > 0 && spec.main.symbols.every((s) => s.meaning.trim().length > 0);
    const mainHasAppTie = spec.main.connectedApplications.length > 0;
    const mainHasTheoryObs = spec.main.theoryVsObservation.trim().length > 0;
    const mainHasEngSig = spec.main.engineeringSignificance.trim().length > 0;
    const mainHasLim = spec.main.limitations.trim().length > 0;

    rows.push({
      id: `${invId}-main`,
      investigatorId: invId,
      investigatorNumber: num,
      questionType: 'Main Investigation Question',
      applicationKey: 'all',
      applicationTitle: spec.main.connectedApplications.join(' · '),
      question: spec.main.question,
      hasDirectAnswer: mainHasDirect,
      hasScientificReason: mainHasReason,
      hasFormulaLatex: mainHasFormula,
      hasSymbolsDefined: mainHasSymbols,
      hasEvidenceAndAppTie: mainHasAppTie,
      hasTheoryVsObservation: mainHasTheoryObs,
      hasEngineeringSignificance: mainHasEngSig,
      hasLimitations: mainHasLim,
      allVerified:
        mainHasDirect &&
        mainHasReason &&
        mainHasFormula &&
        mainHasSymbols &&
        mainHasAppTie &&
        mainHasTheoryObs &&
        mainHasEngSig &&
        mainHasLim,
    });

    for (const q of spec.expectedQuestions) {
      const hasDirect = q.directAnswer.trim().length > 0;
      const hasReason = q.scientificReason.trim().length > 0;
      const hasFormula = q.formulaLatex.trim().length > 0;
      const hasSymbols = q.symbols.length > 0 && q.symbols.every((s) => s.meaning.trim().length > 0);
      const hasAppTie =
        q.assignedApplication.trim().length > 0 && q.evidenceDemonstrates.trim().length > 0;
      const hasTheoryObs = q.theoryVsObservation.trim().length > 0;
      const hasEngSig = q.engineeringSignificance.trim().length > 0;
      const hasLim = q.limitations.trim().length > 0;

      rows.push({
        id: q.id,
        investigatorId: invId,
        investigatorNumber: num,
        questionType: q.sourceType,
        applicationKey: q.applicationKey,
        applicationTitle: q.applicationTitle,
        question: q.question,
        hasDirectAnswer: hasDirect,
        hasScientificReason: hasReason,
        hasFormulaLatex: hasFormula,
        hasSymbolsDefined: hasSymbols,
        hasEvidenceAndAppTie: hasAppTie,
        hasTheoryVsObservation: hasTheoryObs,
        hasEngineeringSignificance: hasEngSig,
        hasLimitations: hasLim,
        allVerified:
          hasDirect &&
          hasReason &&
          hasFormula &&
          hasSymbols &&
          hasAppTie &&
          hasTheoryObs &&
          hasEngSig &&
          hasLim,
      });
    }
  }

  return rows;
}
