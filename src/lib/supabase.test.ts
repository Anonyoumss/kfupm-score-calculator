import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicStats, saveEmailFollowup, saveSubmission, trackVisit } from './supabase';

const originalFetch = globalThis.fetch;

function supabaseRow(
  id: string,
  displayName: string,
  includeInLeaderboard: boolean,
  score: number,
  scientificScore: number,
  skillsScore: number
) {
  return {
    id,
    display_name: displayName,
    include_in_leaderboard: includeInLeaderboard,
    score,
    scientific_score: scientificScore,
    skills_score: skillsScore,
    created_at: '2026-12-17T20:00:00.000Z',
  };
}

test('score persistence sends only computed summary fields to Supabase', async () => {
  let url = '';
  let body: Record<string, unknown> = {};
  globalThis.fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(null, { status: 201 });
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
    assert.match(url, /ufcpoghovppgmdiurhfr\.supabase\.co\/rest\/v1\/kfupm_score_submissions/);
    assert.equal(body.display_name, null);
    assert.equal('answers' in body, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('visit tracking upserts a session idempotently', async () => {
  let headers: HeadersInit | undefined;
  globalThis.fetch = async (_input, init) => {
    headers = init?.headers;
    return new Response(null, { status: 201 });
  };
  try {
    await trackVisit('same-session');
    assert.equal(new Headers(headers).get('Prefer'), 'resolution=ignore-duplicates,return=minimal');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('email follow-up is stored separately and only when the user opts in', async () => {
  let url = '';
  let body: Record<string, unknown> = {};
  globalThis.fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(null, { status: 201 });
  };
  try {
    await saveEmailFollowup({
      email: '  student@example.com ',
      submissionId: '00000000-0000-4000-8000-000000000001',
    });
    assert.match(url, /kfupm_email_followups/);
    assert.deepEqual(body, {
      email: 'student@example.com',
      submission_id: '00000000-0000-4000-8000-000000000001',
    });
    assert.equal('display_name' in body, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('public stats count all records but expose names only with opt-in', async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('kfupm_score_visits')) {
      return new Response(null, { status: 200, headers: { 'content-range': '0-0/1' } });
    }
    return new Response(JSON.stringify([
      supabaseRow('private', '', false, 700, 710, 670),
      supabaseRow('public', 'Public name', true, 820, 830, 790),
    ]), { status: 200 });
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
