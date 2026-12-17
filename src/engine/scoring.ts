/**
 * KFUPM Early Admission Score Estimation Engine
 *
 * Based on:
 * 1. Exam structure: 110 questions (88 Scientific, 22 Skills).
 *    Scientific weights: Math 27.3%, Physics 27.3%, Chemistry 22.7%, Biology 22.7%.
 * 2. Empirical cohort means: 2026 Scientific 675.68, Skills 540.74, overall 642.11;
 *    2027 Saudi Scientific 694.6, Skills 674.1, overall 689.6.
 *    - Approximate score loss per error: Scientific ~8, Skills ~18 points.
 *
 * These survey-based linear estimates are not official ETEC scores. The available
 * error-count bands overlap, so they are not used as precise score mappings.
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
 * Approximate linear estimate anchored to the 2027 Saudi section mean. The
 * reference error count is retained as a model assumption, not a measured mean.
 */
export function estimateScientificScore(scaledErrors: number): number {
  const clamped = Math.max(0, Math.min(88, scaledErrors));
  const referenceErrors = 18.5;
  const score = 694.6 + (referenceErrors - clamped) * 8;
  return Math.round(Math.max(300, Math.min(900, score)));
}

/**
 * Approximate linear estimate anchored to the 2027 Saudi section mean. The
 * reference error count is retained as a model assumption, not a measured mean.
 */
export function estimateSkillsScore(scaledErrors: number): number {
  const clamped = Math.max(0, Math.min(22, scaledErrors));
  const referenceErrors = 5.2;
  const score = 674.1 + (referenceErrors - clamped) * 18;
  return Math.round(Math.max(300, Math.min(900, score)));
}

export function combineSectionScores(scientificScore: number, skillsScore: number): number {
  return Math.round(scientificScore * 0.75 + skillsScore * 0.25);
}

export function calculateScoreFromMistakes(
  scientificMistakes: number,
  skillsMistakes: number
): ScoreResult {
  if (!Number.isInteger(scientificMistakes) || scientificMistakes < 0 || scientificMistakes > 88) {
    throw new RangeError('Scientific mistakes must be an integer from 0 to 88');
  }
  if (!Number.isInteger(skillsMistakes) || skillsMistakes < 0 || skillsMistakes > 22) {
    throw new RangeError('Maharat mistakes must be an integer from 0 to 22');
  }

  const scientificScore = estimateScientificScore(scientificMistakes);
  const skillsScore = estimateSkillsScore(skillsMistakes);
  const scientific: SectionScoreBreakdown = {
    correct: 88 - scientificMistakes,
    wrong: scientificMistakes,
    unsure: 0,
    excluded: 0,
    effectiveTotal: 88,
    scaledErrorsMin: scientificMistakes,
    scaledErrorsMax: scientificMistakes,
    scaledErrorsExpected: scientificMistakes,
    scoreMin: scientificScore,
    scoreMax: scientificScore,
    scoreExpected: scientificScore,
  };
  const skills: SectionScoreBreakdown = {
    correct: 22 - skillsMistakes,
    wrong: skillsMistakes,
    unsure: 0,
    excluded: 0,
    effectiveTotal: 22,
    scaledErrorsMin: skillsMistakes,
    scaledErrorsMax: skillsMistakes,
    scaledErrorsExpected: skillsMistakes,
    scoreMin: skillsScore,
    scoreMax: skillsScore,
    scoreExpected: skillsScore,
  };
  const finalScore = combineSectionScores(scientificScore, skillsScore);

  return {
    scientific,
    skills,
    finalMin: finalScore,
    finalMax: finalScore,
    finalExpected: finalScore,
    percentageMin: Number((finalScore / 10).toFixed(2)),
    percentageMax: Number((finalScore / 10).toFixed(2)),
    percentageExpected: Number((finalScore / 10).toFixed(2)),
    bySubject: [],
    totalMistakesMin: scientificMistakes + skillsMistakes,
    totalMistakesMax: scientificMistakes + skillsMistakes,
  };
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

  const finalMin = combineSectionScores(scientific.scoreMin, skills.scoreMin);
  const finalMax = combineSectionScores(scientific.scoreMax, skills.scoreMax);
  const finalExpected = combineSectionScores(scientific.scoreExpected, skills.scoreExpected);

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
