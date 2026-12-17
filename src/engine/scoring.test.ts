import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateScore,
  calculateScoreFromMistakes,
  combineSectionScores,
  estimateScientificScore,
  estimateSkillsScore,
  Question,
} from './scoring';

const questions: Question[] = [
  ...Array.from({ length: 88 }, (_, index) => ({
    id: `scientific-${index}`,
    number: index + 1,
    subject: 'math' as const,
    text: '',
    options: [],
    correctAnswer: 'أ' as const,
    source: 'muhammad_2027' as const,
  })),
  ...Array.from({ length: 22 }, (_, index) => ({
    id: `skills-${index}`,
    number: index + 89,
    subject: 'skills' as const,
    text: '',
    options: [],
    correctAnswer: 'أ' as const,
    source: 'maharat_batch27' as const,
  })),
];

test('overall score uses 75% scientific and 25% skills weights', () => {
  assert.equal(combineSectionScores(675.68, 540.74), 642);
  assert.equal(combineSectionScores(694.6, 674.1), 689);
  const result = calculateScore(questions, []);
  assert.equal(
    result.finalExpected,
    combineSectionScores(result.scientific.scoreExpected, result.skills.scoreExpected)
  );
});

test('section estimates decline with errors and clamp errors to section size', () => {
  assert.ok(estimateScientificScore(10) < estimateScientificScore(0));
  assert.equal(estimateScientificScore(100), estimateScientificScore(88));
  assert.ok(estimateSkillsScore(10) < estimateSkillsScore(0));
  assert.equal(estimateSkillsScore(30), estimateSkillsScore(22));
});

test('direct mistake counts estimate each section and combine with the corrected weights', () => {
  const result = calculateScoreFromMistakes(10, 4);
  assert.equal(result.scientific.scaledErrorsExpected, 10);
  assert.equal(result.skills.scaledErrorsExpected, 4);
  assert.equal(
    result.finalExpected,
    combineSectionScores(result.scientific.scoreExpected, result.skills.scoreExpected)
  );
  assert.throws(() => calculateScoreFromMistakes(89, 0), RangeError);
  assert.throws(() => calculateScoreFromMistakes(0, -1), RangeError);
});
