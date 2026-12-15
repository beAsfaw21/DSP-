import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import katex from 'katex';
import { INVESTIGATORS, InvestigatorId } from './investigators';
import { INVESTIGATOR_INTELLIGENCE } from './investigatorIntelligence';
import {
  buildQuestionCoverageChecklist,
  INVESTIGATION_QA,
  UNIFIED_CONCLUSION_SPEC,
} from './investigationQA';
import { MainAndExpectedQaPanel } from '../components/engineering/MainAndExpectedQaPanel';
import { QuestionCoverageChecklist } from '../components/engineering/QuestionCoverageChecklist';
import { TECHNICAL_DEFENSE_QA } from './technicalDefenseQA';
import { TechnicalDefensePanel } from '../components/engineering/TechnicalDefensePanel';
import { Investigator01 } from '../components/investigators/Investigator01';
import { Investigator02 } from '../components/investigators/Investigator02';
import { Investigator03 } from '../components/investigators/Investigator03';
import { Investigator04 } from '../components/investigators/Investigator04';
import { Investigator05 } from '../components/investigators/Investigator05';
import { FinalConclusionsView, OverviewDashboard } from '../components/views/SharedViews';

const INV_IDS: InvestigatorId[] = ['inv01', 'inv02', 'inv03', 'inv04', 'inv05'];

test('Preserves all 5 original main investigation questions verbatim with complete answers & KaTeX', () => {
  for (const spec of INVESTIGATORS) {
    const qa = INVESTIGATION_QA[spec.id];
    assert.ok(qa, `Missing QA spec for ${spec.id}`);
    assert.equal(qa.main.question, spec.investigationQuestion);
    assert.ok(qa.main.directAnswer.length > 40, `Main directAnswer too short for ${spec.id}`);
    assert.ok(qa.main.scientificReason.length > 40, `Main scientificReason too short for ${spec.id}`);
    assert.ok(qa.main.formulaLatex.length > 3, `Main formulaLatex missing for ${spec.id}`);
    assert.doesNotThrow(() => katex.renderToString(qa.main.formulaLatex, { throwOnError: true }));
    assert.ok(qa.main.symbols.length >= 2, `Main symbols missing for ${spec.id}`);
    for (const sym of qa.main.symbols) {
      assert.doesNotThrow(() => katex.renderToString(sym.symbolLatex, { throwOnError: true }));
      assert.ok(sym.meaning.trim().length > 3);
    }
    assert.ok(qa.main.theoryVsObservation.trim().length > 25);
    assert.ok(qa.main.engineeringSignificance.trim().length > 25, `Main engineeringSignificance missing for ${spec.id}`);
    assert.ok(qa.main.limitations.trim().length > 20);
    assert.deepEqual(qa.main.connectedApplications, spec.assignedApplications);
  }
});

test('Preserves 100% of original practicalQuestion, audienceQuestions, and finalAnswer questions across Inv 01-05', () => {
  let totalExpectedCount = 0;

  for (const invId of INV_IDS) {
    const intel = INVESTIGATOR_INTELLIGENCE[invId];
    const qa = INVESTIGATION_QA[invId];
    const qaQuestions = qa.expectedQuestions.map((q) => q.question);
    const briefKeys = Object.keys(intel.applicationBriefs);

    // Every practicalQuestion & audienceQuestion must be preserved verbatim
    for (const [appKey, brief] of Object.entries(intel.applicationBriefs)) {
      assert.ok(
        qaQuestions.includes(brief.practicalQuestion),
        `Missing practicalQuestion in ${invId}/${appKey}: ${brief.practicalQuestion}`,
      );
      for (const aq of brief.audienceQuestions) {
        assert.ok(
          qaQuestions.includes(aq.question),
          `Missing audienceQuestion ${aq.id} in ${invId}/${appKey}: ${aq.question}`,
        );
      }
    }

    // Check every expected question's fields, KaTeX, symbol definitions, and application key
    for (const q of qa.expectedQuestions) {
      totalExpectedCount++;
      assert.ok(
        briefKeys.includes(q.applicationKey),
        `Invalid applicationKey ${q.applicationKey} in ${q.id}`,
      );
      assert.ok(q.directAnswer.trim().length > 30, `Empty directAnswer in ${q.id}`);
      assert.ok(q.scientificReason.trim().length > 30, `Empty scientificReason in ${q.id}`);
      assert.doesNotThrow(
        () => katex.renderToString(q.formulaLatex, { throwOnError: true }),
        `Invalid KaTeX in ${q.id}: ${q.formulaLatex}`,
      );
      assert.ok(q.symbols.length >= 1, `Missing symbols in ${q.id}`);
      for (const s of q.symbols) {
        assert.doesNotThrow(
          () => katex.renderToString(s.symbolLatex, { throwOnError: true }),
          `Invalid symbol KaTeX in ${q.id}: ${s.symbolLatex}`,
        );
        assert.ok(s.meaning.trim().length > 2);
      }
      assert.ok(q.evidenceDemonstrates.trim().length > 25);
      assert.ok(q.theoryVsObservation.trim().length > 20);
      assert.ok(q.engineeringSignificance.trim().length > 20, `Missing engineeringSignificance in ${q.id}`);
      assert.ok(q.limitations.trim().length > 15);
    }

    // Also verify finalAnswer questions extracted from Investigator0X.tsx files
    const invNum = invId.replace('inv', '');
    const filePath = path.join(process.cwd(), `src/components/investigators/Investigator${invNum}.tsx`);
    const src = fs.readFileSync(filePath, 'utf8');
    const finalAnswerBlock = src.slice(src.indexOf('const finalAnswer'));
    const matches = [...finalAnswerBlock.matchAll(/question:\s*\n\s*'([^']+)'/g)];
    assert.equal(matches.length, briefKeys.length, `Expected ${briefKeys.length} finalAnswer questions in Investigator${invNum}.tsx`);
    for (const m of matches) {
      assert.ok(
        qaQuestions.includes(m[1]),
        `Missing finalAnswer question in ${invId}: ${m[1]}`,
      );
    }
  }

  // 14 practical + 14 finalAnswer + 54 audience = 82 expected questions total
  assert.equal(totalExpectedCount, 82);
});

test('Coverage checklist verifies 87 / 87 total questions (5 main + 82 expected)', () => {
  const rows = buildQuestionCoverageChecklist();
  assert.equal(rows.length, 87);
  assert.equal(rows.filter((r) => r.questionType === 'Main Investigation Question').length, 5);
  assert.equal(rows.filter((r) => r.hasEngineeringSignificance).length, 87);
  assert.equal(rows.filter((r) => r.allVerified).length, 87);

  assert.equal(UNIFIED_CONCLUSION_SPEC.pipelineSteps.length, 5);
  for (const step of UNIFIED_CONCLUSION_SPEC.pipelineSteps) {
    assert.doesNotThrow(() => katex.renderToString(step.formulaLatex, { throwOnError: true }));
  }
});

test('Rendered MainAndExpectedQaPanel & QuestionCoverageChecklist visibly display every question and answer', () => {
  for (const invId of INV_IDS) {
    const qa = INVESTIGATION_QA[invId];
    const firstAppKey = Object.keys(INVESTIGATOR_INTELLIGENCE[invId].applicationBriefs)[0];
    const html = renderToStaticMarkup(
      React.createElement(MainAndExpectedQaPanel, {
        investigatorId: invId,
        activeAppBriefKey: firstAppKey,
        conditionALabel: 'Cond A',
        conditionBLabel: 'Cond B',
        numericalRows: [
          { metric: 'Test Metric', theoretical: '1.00', conditionA: '1.01', conditionB: '0.99', unit: 'unit' },
        ],
        directAnswerText: 'Live test verification output.',
        comparisonAnalysis: {
          whatChanged: 'Condition B changed.',
          whyItChanged: 'Parameter was adjusted.',
          mathProperty: 'Theoretical curve holds.',
          engineeringConclusion: 'Verified.',
        },
        alerts: [],
      }),
    );

    const escapeHtmlPrefix = (s: string) => s.slice(0, 40).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    assert.ok(html.includes(escapeHtmlPrefix(qa.main.question)), `Main question missing from rendered ${invId}`);
    assert.ok(html.includes(escapeHtmlPrefix(qa.main.directAnswer)), `Main answer missing from rendered ${invId}`);
    assert.ok(html.includes('Engineering Significance'), `Engineering Significance heading missing from rendered ${invId}`);
    assert.ok(
      html.includes(escapeHtmlPrefix(qa.main.engineeringSignificance)),
      `Main engineeringSignificance missing from rendered ${invId}`,
    );
    for (const q of qa.expectedQuestions) {
      assert.ok(
        html.includes(escapeHtmlPrefix(q.question)),
        `Expected question ${q.id} missing from rendered ${invId}`,
      );
      assert.ok(
        html.includes(escapeHtmlPrefix(q.directAnswer)),
        `Expected answer ${q.id} missing from rendered ${invId}`,
      );
      assert.ok(
        html.includes(escapeHtmlPrefix(q.engineeringSignificance)),
        `Expected engineeringSignificance ${q.id} missing from rendered ${invId}`,
      );
    }
  }

  const checklistHtml = renderToStaticMarkup(React.createElement(QuestionCoverageChecklist));
  assert.ok(checklistHtml.includes('Verified Coverage: 87 / 87 (100%)'));
});

test('Technical defense Q&A covers all 8 examiner dimensions across Inv 01-05 with valid KaTeX and visible rendering', () => {
  let totalDefense = 0;
  for (const invId of INV_IDS) {
    const items = TECHNICAL_DEFENSE_QA[invId];
    assert.equal(items.length, 8, `Expected 8 technical defense Q&As for ${invId}`);
    for (const item of items) {
      totalDefense++;
      assert.ok(item.question.trim().length > 20);
      assert.ok(item.answer.trim().length > 40);
      if (item.keyEquationLatex) {
        assert.doesNotThrow(
          () => katex.renderToString(item.keyEquationLatex!, { throwOnError: true }),
          `Invalid defense KaTeX in ${item.id}`,
        );
      }
    }
    const html = renderToStaticMarkup(
      React.createElement(TechnicalDefensePanel, { investigatorId: invId }),
    );
    assert.ok(html.includes('Other Possible Technical Questions'));
    assert.ok(html.includes(items[0].question.slice(0, 35).replace(/&/g, '&amp;')));
  }
  assert.equal(totalDefense, 40);
});

test('Application-First default navigation opens each investigator directly on its assigned application with 5 standard tabs', () => {
  const expectedDefaults: Record<
    InvestigatorId,
    { appTitle: string; activeSubTabId: string; extraCheck?: string }
  > = {
    inv01: {
      appTitle: 'Generate Noise and Listen to It',
      activeSubTabId: 'inv1-tab-audio',
    },
    inv02: {
      appTitle: 'Add Noise to a Photograph',
      activeSubTabId: 'inv2-tab-image',
    },
    inv03: {
      appTitle: 'Detect Musical Pitch Using Autocorrelation',
      activeSubTabId: 'inv3-tab-audio',
    },
    inv04: {
      appTitle: 'Identify Unwanted Sound Frequencies Using PSD',
      activeSubTabId: 'inv4-tab-audio',
      extraCheck: '1250 Hz Interference',
    },
    inv05: {
      appTitle: 'Send and Reconstruct an Image Through a Noisy Channel',
      activeSubTabId: 'inv5-tab-image',
      extraCheck: 'Present Unified Project (All 5)',
    },
  };

  const components: Record<InvestigatorId, React.ComponentType<any>> = {
    inv01: Investigator01,
    inv02: Investigator02,
    inv03: Investigator03,
    inv04: Investigator04,
    inv05: Investigator05,
  };

  for (const spec of INVESTIGATORS) {
    const Comp = components[spec.id];
    const html = renderToStaticMarkup(
      React.createElement(Comp, {
        spec,
        investigatorName: spec.defaultName,
        onUpdateName: () => {},
        onOpenPresentation: () => {},
        onOpenUnifiedPresentation: spec.id === 'inv05' ? () => {} : undefined,
      }),
    );

    const expected = expectedDefaults[spec.id];

    // 5 standard tabs in order, with Application selected by default
    const tabLabels = [
      'Application',
      'Questions &amp; Answers',
      'Theory',
      'Results &amp; Analysis',
      'Additional Questions',
    ];
    let prevPos = -1;
    for (const label of tabLabels) {
      const idx = html.indexOf(`<span>${label}</span>`);
      assert.ok(idx > prevPos, `Tab "${label}" missing or out of order in ${spec.id}`);
      prevPos = idx;
    }

    const appTabMarker = `id="${spec.id}-workspace-tab-application"`;
    const appTabPos = html.indexOf(appTabMarker);
    assert.ok(appTabPos >= 0, `Missing Application workspace tab in ${spec.id}`);
    const appTabSlice = html.slice(appTabPos, appTabPos + 220);
    assert.ok(appTabSlice.includes('aria-selected="true"'), `Application tab not selected by default in ${spec.id}`);

    for (const otherTab of ['qa', 'theory', 'results', 'additional']) {
      const otherPos = html.indexOf(`id="${spec.id}-workspace-tab-${otherTab}"`);
      assert.ok(otherPos >= 0, `Missing ${otherTab} workspace tab in ${spec.id}`);
      const otherSlice = html.slice(otherPos, otherPos + 220);
      assert.ok(otherSlice.includes('aria-selected="false"'), `${otherTab} tab should not be selected initially in ${spec.id}`);
    }

    // Application panel is visible by default (not hidden) and displays assigned application
    const appPanelMarker = `id="${spec.id}-workspace-panel-application"`;
    const appPanelPos = html.indexOf(appPanelMarker);
    assert.ok(appPanelPos >= 0);
    const appPanelHeader = html.slice(appPanelPos, appPanelPos + 200);
    assert.ok(!appPanelHeader.includes(' hidden=""'), `Application panel should be visible on load in ${spec.id}`);

    assert.ok(
      html.includes(expected.appTitle),
      `Expected default application title "${expected.appTitle}" missing in ${spec.id}`,
    );

    const subTabPos = html.indexOf(`id="${expected.activeSubTabId}"`);
    assert.ok(subTabPos >= 0, `Missing sub-tab ${expected.activeSubTabId} in ${spec.id}`);
    const subTabSlice = html.slice(subTabPos, subTabPos + 200);
    assert.ok(
      subTabSlice.includes('aria-selected="true"'),
      `Default sub-tab ${expected.activeSubTabId} not active by default in ${spec.id}`,
    );

    if (expected.extraCheck) {
      assert.ok(
        html.includes(expected.extraCheck),
        `Expected "${expected.extraCheck}" in ${spec.id}`,
      );
    }

    // Prominent Limitations and Conditions section + Executed settings summary on Application tab
    assert.ok(
      html.includes(`data-testid="limitations-conditions-${spec.id}"`),
      `Missing Limitations and Conditions section in ${spec.id}`,
    );
    assert.ok(
      html.includes(`data-testid="executed-settings-${spec.id}"`),
      `Missing executed settings banner in ${spec.id}`,
    );
    if (spec.id === 'inv05') {
      const layoutSrc = fs.readFileSync(
        path.join(process.cwd(), 'src/components/InvestigatorLayout.tsx'),
        'utf8',
      );
      assert.ok(
        layoutSrc.includes('data-testid="inv05-all-qa-switcher"'),
        'Missing unified All-5 Q&A switcher in InvestigatorLayout for Investigator 05',
      );
    }
  }

  const finalHtml = renderToStaticMarkup(
    React.createElement(FinalConclusionsView, {
      onOpenGroupPresentation: () => {},
      onOpenUnifiedPresentation: () => {},
    }),
  );
  assert.ok(finalHtml.includes('data-testid="unified-all-qa-browser"'));
  assert.ok(finalHtml.includes('All 5 (87)'));
  assert.ok(finalHtml.includes('Engineering Significance'));

  // Overview dashboard displays all 5 default applications
  const overviewHtml = renderToStaticMarkup(
    React.createElement(OverviewDashboard, {
      investigatorNames: {
        inv01: 'Investigator 01',
        inv02: 'Investigator 02',
        inv03: 'Investigator 03',
        inv04: 'Investigator 04',
        inv05: 'Investigator 05',
      },
      onNavigate: () => {},
      onOpenGroupPresentation: () => {},
      onOpenUnifiedPresentation: () => {},
    }),
  );
  for (const invId of INV_IDS) {
    assert.ok(overviewHtml.includes(`Default App: ${expectedDefaults[invId].appTitle}`));
  }
});

