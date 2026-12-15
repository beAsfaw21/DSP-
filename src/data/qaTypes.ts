import type { InvestigatorId } from './investigators';

export interface SymbolDefinition {
  symbolLatex: string;
  meaning: string;
}

export interface MainQuestionAnswerSpec {
  question: string;
  directAnswer: string;
  scientificReason: string;
  formulaLatex: string;
  formulaCaption: string;
  symbols: SymbolDefinition[];
  theoryVsObservation: string;
  connectedApplications: string[];
  engineeringSignificance: string;
  limitations: string;
}

export type ExpectedQuestionSource =
  | 'Application Question'
  | 'Investigation Defense Question'
  | 'Expected Question';

export interface ExpectedQuestionSpec {
  id: string;
  sourceType: ExpectedQuestionSource;
  applicationKey: string;
  applicationTitle: string;
  assignedApplication: string;
  question: string;
  directAnswer: string;
  scientificReason: string;
  formulaLatex: string;
  formulaCaption: string;
  symbols: SymbolDefinition[];
  evidenceDemonstrates: string;
  theoryVsObservation: string;
  engineeringSignificance: string;
  limitations: string;
}

export interface InvestigatorQaSpec {
  investigatorId: InvestigatorId;
  main: MainQuestionAnswerSpec;
  expectedQuestions: ExpectedQuestionSpec[];
  engineeringInterpretation: string;
  practicalSignificance: string;
  finalConclusion: string;
}

export interface UnifiedConclusionSpec {
  title: string;
  summary: string;
  pipelineSteps: {
    investigatorId: InvestigatorId;
    stage: string;
    takeaway: string;
    formulaLatex: string;
  }[];
  crossCuttingInsights: string[];
}
