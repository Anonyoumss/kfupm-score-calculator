const SUPABASE_URL = 'https://ufcpoghovppgmdiurhfr.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Ref0BTihRu4PFfHh_y_I9w_wZixTn6o';
const REST_URL = `${SUPABASE_URL}/rest/v1`;

export interface PublicStats {
  visits: number;
  totalSubmissions: number;
  averageExpectedScore: number;
  leaderboard: {
    id: string;
    displayName: string;
    score: number;
    scientificScore: number;
    skillsScore: number;
    createdAt: string;
  }[];
  scoreDistribution: { label: string; count: number }[];
}

interface SubmissionRow {
  id: string;
  display_name: string;
  include_in_leaderboard: boolean;
  score: number;
  scientific_score: number;
  skills_score: number;
  created_at: string;
}

async function supabaseFetch(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${REST_URL}/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { message?: string; error?: string; hint?: string }
      | null;
    throw new Error(body?.message || body?.error || body?.hint || `Supabase request failed (${response.status})`);
  }
  return response;
}

export async function saveSubmission(input: {
  displayName: string;
  includeInLeaderboard: boolean;
  score: number;
  scientificScore: number;
  skillsScore: number;
  scientificMistakes: number;
  skillsMistakes: number;
}): Promise<string> {
  const id = crypto.randomUUID();
  await supabaseFetch('kfupm_score_submissions', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      id,
      display_name: input.includeInLeaderboard ? input.displayName.trim().slice(0, 24) : null,
      include_in_leaderboard: input.includeInLeaderboard,
      score: input.score,
      scientific_score: input.scientificScore,
      skills_score: input.skillsScore,
      scientific_mistakes: input.scientificMistakes,
      skills_mistakes: input.skillsMistakes,
    }),
  });
  return id;
}

export async function saveEmailFollowup(input: {
  email: string;
  submissionId: string;
}): Promise<void> {
  await supabaseFetch('kfupm_email_followups', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      submission_id: input.submissionId,
    }),
  });
}

export async function trackVisit(sessionId: string): Promise<void> {
  await supabaseFetch('kfupm_score_visits?on_conflict=session_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ session_id: sessionId }),
  });
}

async function getVisitCount(): Promise<number> {
  const response = await supabaseFetch('kfupm_score_visits?select=session_id&limit=1', {
    method: 'HEAD',
    headers: { Prefer: 'count=exact' },
  });
  const contentRange = response.headers.get('content-range');
  const count = contentRange?.split('/')[1];
  return count && count !== '*' ? Number(count) : 0;
}

async function getSubmissions(): Promise<SubmissionRow[]> {
  const rows: SubmissionRow[] = [];
  const pageSize = 1000;
  let start = 0;

  while (true) {
    const response = await supabaseFetch(
      `kfupm_score_submissions?select=id,display_name,include_in_leaderboard,score,scientific_score,skills_score,created_at&order=created_at.desc&limit=${pageSize}&offset=${start}`
    );
    const page = await response.json() as SubmissionRow[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
    start += pageSize;
  }
}

const SCORE_RANGES = [
  { label: 'أقل من 450', min: 0, max: 449 },
  { label: '450–499', min: 450, max: 499 },
  { label: '500–549', min: 500, max: 549 },
  { label: '550–599', min: 550, max: 599 },
  { label: '600–649', min: 600, max: 649 },
  { label: '650–699', min: 650, max: 699 },
  { label: '700–749', min: 700, max: 749 },
  { label: '750–799', min: 750, max: 799 },
  { label: '800–849', min: 800, max: 849 },
  { label: '850–899', min: 850, max: 899 },
  { label: '900+', min: 900, max: 1000 },
];

export async function getPublicStats(): Promise<PublicStats> {
  const [visits, submissions] = await Promise.all([
    getVisitCount(),
    getSubmissions(),
  ]);
  const totalSubmissions = submissions.length;

  return {
    visits,
    totalSubmissions,
    averageExpectedScore: totalSubmissions
      ? Math.round(submissions.reduce((sum, item) => sum + item.score, 0) / totalSubmissions)
      : 0,
    leaderboard: submissions
      .filter((item) => item.include_in_leaderboard && item.display_name)
      .sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at))
      .slice(0, 50)
      .map((item) => ({
        id: item.id,
        displayName: item.display_name,
        score: item.score,
        scientificScore: item.scientific_score,
        skillsScore: item.skills_score,
        createdAt: item.created_at,
      })),
    scoreDistribution: SCORE_RANGES.map(({ label, min, max }) => ({
      label,
      count: submissions.filter((item) => item.score >= min && item.score <= max).length,
    })),
  };
}
