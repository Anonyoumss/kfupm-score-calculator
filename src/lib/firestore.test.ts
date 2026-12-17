import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicStats, saveSubmission, trackVisit } from './firestore';

const originalFetch = globalThis.fetch;

function firestoreDocument(
  id: string,
  displayName: string,
  includeInLeaderboard: boolean,
  score: number,
  scientificScore: number,
  skillsScore: number
) {
  return {
    name: `projects/scholar-gat/databases/(default)/documents/kfupm_score_submissions/${id}`,
    fields: {
      displayName: { stringValue: displayName },
      includeInLeaderboard: { booleanValue: includeInLeaderboard },
      score: { integerValue: String(score) },
      scientificScore: { integerValue: String(scientificScore) },
      skillsScore: { integerValue: String(skillsScore) },
      createdAt: { timestampValue: '2026-12-17T20:00:00.000Z' },
    },
  };
}

test('score persistence sends only computed summary fields to Firestore', async () => {
  let url = '';
  let body: Record<string, unknown> = {};
  globalThis.fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ name: 'saved' }), { status: 200 });
  };

  try {
    await saveSubmission({
      displayName: '  Test  ',
      includeInLeaderboard: false,
      score: 700,
      scientificScore: 710,
      skillsScore: 670,
      scientificMistakes: 2,
      skillsMistakes: 1,
    });
    const fields = body.fields as Record<string, { stringValue?: string }>;
    assert.match(url, /kfupm_score_submissions\?key=/);
    assert.equal(fields.displayName.stringValue, '');
    assert.equal('answers' in fields, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('visit tracking treats a repeat session as already counted', async () => {
  globalThis.fetch = async () => new Response(
    JSON.stringify({ error: { message: 'Document already exists' } }),
    { status: 409 }
  );
  try {
    await trackVisit('same-session');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('public stats count all records but expose names only with opt-in', async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    const documents = url.includes('kfupm_score_visits')
      ? [{ name: 'visit' }]
      : [
          firestoreDocument('private', '', false, 700, 710, 670),
          firestoreDocument('public', 'Public name', true, 820, 830, 790),
        ];
    return new Response(JSON.stringify({ documents }), { status: 200 });
  };

  try {
    const stats = await getPublicStats();
    assert.equal(stats.visits, 1);
    assert.equal(stats.totalSubmissions, 2);
    assert.equal(stats.averageExpectedScore, 760);
    assert.equal(stats.leaderboard.length, 1);
    assert.equal(stats.leaderboard[0].displayName, 'Public name');
    assert.equal(stats.scoreDistribution.find((range) => range.label === '800–849')?.count, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
