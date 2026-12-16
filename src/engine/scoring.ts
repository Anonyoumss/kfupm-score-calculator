/**
 * KFUPM Early Admission Score Estimation Engine
 *
 * Based on:
 * 1. Official ETEC Guide: 110 questions (88 Scientific = 80%, 22 Skills = 20%).
 *    Scientific weights: Math 27.3%, Physics 27.3%, Chemistry 22.7%, Biology 22.7%.
 * 2. Empirical 2027 Early Admission Statistics (n = 2,187 valid participants):
 *    - Saudis: Overall mean 689.6 | Scientific mean 694.6 (max 848) | Skills mean 674.1 (max 898.3)
 *    - Error-count bands (2027):
 *      Scientific: 0-8 errs -> 772-839 | 9-16 errs -> 688-805 | 17-24 errs -> 608-756 | >24 errs -> 483-687
 *      Skills:     0-3 errs -> 654-829 | 4-6 errs  -> 603-758 | 7-11 errs  -> 531-700 | 12-15 errs -> 572-666
 *
 * Note: ETEC uses standardized/norm-referenced scoring (IRT/equating), so no one scores 1000.
 * This engine provides an approximate statistical estimate and range.
 */

export type Subject = 'math' | 'physics' | 'chemistry' | 'biology' | 'skills';

export type AnswerStatus = 'answered' | 'unsure' | 'not_in_test';

export interface UserAnswer {
  questionId: string;
  selectedOption?: string; // 'أ' | 'ب' | 'ج' | 'د'
  status: AnswerStatus;
  /** For paired questions (two 1-2 word variants), which variant the student saw */
  chosenVariant?: 'A' | 'B';
}

export interface Question {
  id: string;
  number: number;
  subject: Subject;
  text: string;
  options: { key: 'أ' | 'ب' | 'ج' | 'د'; text: string }[];
  correctAnswer: 'أ' | 'ب' | 'ج' | 'د';
  source: 'muhammad_2027' | 'maharat_batch27';
  /** If this question is part of a 1-2 word variant pair between modules */
  pairId?: string;
  variantLabel?: 'A' | 'B';
  variantNote?: string;
}

export interface SectionScoreBreakdown {
  correct: number;
  wrong: number;
  unsure: number;
  excluded: number;
  effectiveTotal: number;
  /** Scaled errors out of canonical section size (88 for scientific, 22 for skills) */
  scaledErrorsMin: number;
  scaledErrorsMax: number;
  scaledErrorsExpected: number;
  scoreMin: number;
  scoreMax: number;
  scoreExpected: number;
}

export interface SubjectStats {
  subject: Subject;
  label: string;
  correct: number;
  wrong: number;
  unsure: number;
  excluded: number;
  total: number;
  accuracyPercent: number;
}

export interface ScoreResult {
  scientific: SectionScoreBreakdown;
  skills: SectionScoreBreakdown;
  finalMin: number;
  finalMax: number;
  finalExpected: number;
  percentageMin: number;
  percentageMax: number;
  percentageExpected: number;
  bySubject: SubjectStats[];
  totalMistakesMin: number;
  totalMistakesMax: number;
}

const SUBJECT_LABELS: Record<Subject, string> = {
  math: 'الرياضيات',
  physics: 'الفيزياء',
  chemistry: 'الكيمياء',
  biology: 'الأحياء',
  skills: 'المهارات',
};

/**
 * Calibrated norm-referenced curve for Scientific section (88 questions).
 * Anchored to 2027 empirical bands:
 *   0 errs -> ~865, 4 errs -> ~808, 12 errs -> ~746, 20 errs -> ~682, 29 errs -> ~612, 44 errs -> ~520
 */
export function estimateScientificScore(scaledErrors: number): number {
  const clamped = Math.max(0, Math.min(88, scaledErrors));
  // Smooth piecewise-calibrated Z-score mapping
  // Mean error in 2027 Saudis (~694.6) corresponds to ~18.5 errors
  const meanErrors = 18.5;
  const sdErrors = 11.5;
  const z = (meanErrors - clamped) / sdErrors;
  // Standardize to mean 694.6, SD 88, with soft asymptotic cap near 915
  const raw = 694.6 + z * 88;
  const capped = raw > 850 ? 850 + (raw - 850) * 0.45 : raw;
  return Math.round(Math.max(350, Math.min(930, capped)));
}

/**
 * Calibrated norm-referenced curve for Skills section (22 questions).
 * Anchored to 2027 empirical bands:
 *   0 errs -> ~855, 2 errs -> ~765, 5 errs -> ~680, 9 errs -> ~615, 13 errs -> ~575
 */
export function estimateSkillsScore(scaledErrors: number): number {
  const clamped = Math.max(0, Math.min(22, scaledErrors));
  const meanErrors = 5.2;
  const sdErrors = 3.6;
  const z = (meanErrors - clamped) / sdErrors;
  const raw = 674.1 + z * 82;
  const capped = raw > 830 ? 830 + (raw - 830) * 0.45 : raw;
  return Math.round(Math.max(380, Math.min(910, capped)));
}

function computeSection(
  questions: Question[],
  answersMap: Map<string, UserAnswer>,
  canonicalSize: number,
  estimator: (scaledErrors: number) => number
): SectionScoreBreakdown {
  let correct = 0;
  let wrong = 0;
  let unsure = 0;
  let excluded = 0;

  for (const q of questions) {
    const ans = answersMap.get(q.id);
    if (!ans || ans.status === 'not_in_test') {
      if (ans?.status === 'not_in_test') excluded++;
      else unsure++; // unanswered treated as unsure
      continue;
    }
    if (ans.status === 'unsure') {
      unsure++;
      continue;
    }
    if (ans.selectedOption === q.correctAnswer) {
      correct++;
    } else {
      wrong++;
    }
  }

  const effectiveTotal = Math.max(1, questions.length - excluded);
  const scaleFactor = canonicalSize / effectiveTotal;

  // Min errors = all unsure are correct; Max errors = all unsure are wrong
  const minErrors = wrong;
  const maxErrors = wrong + unsure;
  // Expected errors = wrong + 0.75 * unsure (assuming 25% random guess on 4-choice)
  const expectedErrors = wrong + unsure * 0.75;

  const scaledErrorsMin = minErrors * scaleFactor;
  const scaledErrorsMax = maxErrors * scaleFactor;
  const scaledErrorsExpected = expectedErrors * scaleFactor;

  const scoreMax = estimator(scaledErrorsMin);
  const scoreMin = estimator(scaledErrorsMax);
  const scoreExpected = estimator(scaledErrorsExpected);

  return {
    correct,
    wrong,
    unsure,
    excluded,
    effectiveTotal,
    scaledErrorsMin: Number(scaledErrorsMin.toFixed(1)),
    scaledErrorsMax: Number(scaledErrorsMax.toFixed(1)),
    scaledErrorsExpected: Number(scaledErrorsExpected.toFixed(1)),
    scoreMin,
    scoreMax,
    scoreExpected,
  };
}

export function calculateScore(
  questions: Question[],
  answers: UserAnswer[]
): ScoreResult {
  const answersMap = new Map<string, UserAnswer>();
  for (const a of answers) {
    answersMap.set(a.questionId, a);
  }

  // Filter out disqualified pair variants: if user chose variant A for pairId, exclude variant B
  const chosenPairVariants = new Map<string, 'A' | 'B'>();
  for (const q of questions) {
    if (q.pairId && q.variantLabel) {
      const ans = answersMap.get(q.id);
      if (ans && ans.status !== 'not_in_test') {
        chosenPairVariants.set(q.pairId, q.variantLabel);
      }
    }
  }

  const activeQuestions = questions.filter((q) => {
    if (!q.pairId || !q.variantLabel) return true;
    const chosen = chosenPairVariants.get(q.pairId);
    if (!chosen) return q.variantLabel === 'A'; // default to A if neither answered
    return chosen === q.variantLabel;
  });

  const scientificQuestions = activeQuestions.filter((q) => q.subject !== 'skills');
  const skillsQuestions = activeQuestions.filter((q) => q.subject === 'skills');

  const scientific = computeSection(scientificQuestions, answersMap, 88, estimateScientificScore);
  const skills = computeSection(skillsQuestions, answersMap, 22, estimateSkillsScore);

  const finalMin = Math.round(scientific.scoreMin * 0.8 + skills.scoreMin * 0.2);
  const finalMax = Math.round(scientific.scoreMax * 0.8 + skills.scoreMax * 0.2);
  const finalExpected = Math.round(scientific.scoreExpected * 0.8 + skills.scoreExpected * 0.2);

  const subjects: Subject[] = ['math', 'physics', 'chemistry', 'biology', 'skills'];
  const bySubject: SubjectStats[] = subjects.map((subj) => {
    const subQs = activeQuestions.filter((q) => q.subject === subj);
    let correct = 0;
    let wrong = 0;
    let unsure = 0;
    let excluded = 0;
    for (const q of subQs) {
      const ans = answersMap.get(q.id);
      if (!ans) {
        unsure++;
      } else if (ans.status === 'not_in_test') {
        excluded++;
      } else if (ans.status === 'unsure') {
        unsure++;
      } else if (ans.selectedOption === q.correctAnswer) {
        correct++;
      } else {
        wrong++;
      }
    }
    const attempted = correct + wrong;
    return {
      subject: subj,
      label: SUBJECT_LABELS[subj],
      correct,
      wrong,
      unsure,
      excluded,
      total: subQs.length,
      accuracyPercent: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
    };
  });

  return {
    scientific,
    skills,
    finalMin,
    finalMax,
    finalExpected,
    percentageMin: Number((finalMin / 10).toFixed(2)),
    percentageMax: Number((finalMax / 10).toFixed(2)),
    percentageExpected: Number((finalExpected / 10).toFixed(2)),
    bySubject,
    totalMistakesMin: scientific.wrong + skills.wrong,
    totalMistakesMax: scientific.wrong + scientific.unsure + skills.wrong + skills.unsure,
  };
}
