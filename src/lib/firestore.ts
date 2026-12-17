const PROJECT_ID = 'scholar-gat';
const FIREBASE_API_KEY = 'AIzaSyDqCRvQJ69Lrg-oQ_ZILPSh62vPsF0sD1s';
const DOCUMENTS_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const SCORE_COLLECTION = 'kfupm_score_submissions';
const VISIT_COLLECTION = 'kfupm_score_visits';

type FirestoreDocument = {
  name: string;
  fields?: Record<string, Record<string, string | number | boolean>>;
};

interface ScoreSubmission {
  id: string;
  displayName: string;
  includeInLeaderboard: boolean;
  score: number;
  scientificScore: number;
  skillsScore: number;
  createdAt: string;
}

interface PublicStats {
  visits: number;
  totalSubmissions: number;
  averageExpectedScore: number;
  leaderboard: ScoreSubmission[];
  scoreDistribution: { label: string; count: number }[];
}

interface FirestoreListResponse {
  documents?: FirestoreDocument[];
  nextPageToken?: string;
}

function documentId(): string {
  return crypto.randomUUID();
}

function firestoreUrl(path: string): URL {
  const url = new URL(`${DOCUMENTS_URL}/${path}`);
  url.searchParams.set('key', FIREBASE_API_KEY);
  return url;
}

async function requestJson(
  url: string,
  init?: RequestInit,
  acceptedErrorStatuses: number[] = []
): Promise<unknown> {
  const response = await fetch(url, init);
  if (!response.ok) {
    if (acceptedErrorStatuses.includes(response.status)) return null;
    let detail = '';
    try {
      const body = await response.json() as { error?: { message?: string } };
      detail = body.error?.message || '';
    } catch {
      detail = '';
    }
    throw new Error(detail || `Firestore request failed (${response.status})`);
  }
  if (response.status === 204) return null;
  return response.json();
}

async function listCollection(collection: string): Promise<FirestoreDocument[]> {
  const documents: FirestoreDocument[] = [];
  let pageToken: string | undefined;

  do {
    const url = firestoreUrl(collection);
    url.searchParams.set('pageSize', '1000');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const page = await requestJson(url.toString()) as FirestoreListResponse;
    documents.push(...(page.documents || []));
    pageToken = page.nextPageToken;
  } while (pageToken);

  return documents;
}

function field<T extends string | number | boolean>(
  document: FirestoreDocument,
  name: string
): T | undefined {
  const value = document.fields?.[name];
  if (!value) return undefined;
  if ('stringValue' in value) return value.stringValue as T;
  if ('integerValue' in value) return Number(value.integerValue) as T;
  if ('doubleValue' in value) return value.doubleValue as T;
  if ('booleanValue' in value) return value.booleanValue as T;
  return undefined;
}

function scoreRecord(document: FirestoreDocument): ScoreSubmission | null {
  const id = document.name.split('/').pop();
  const displayName = field<string>(document, 'displayName');
  const includeInLeaderboard = field<boolean>(document, 'includeInLeaderboard');
  const score = field<number>(document, 'score');
  const scientificScore = field<number>(document, 'scientificScore');
  const skillsScore = field<number>(document, 'skillsScore');
  const createdAt = document.fields?.createdAt?.timestampValue;

  if (
    !id || displayName === undefined || includeInLeaderboard === undefined ||
    score === undefined || scientificScore === undefined ||
    skillsScore === undefined || typeof createdAt !== 'string'
  ) {
    return null;
  }

  return { id, displayName, includeInLeaderboard, score, scientificScore, skillsScore, createdAt };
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
  const id = documentId();
  const fields = {
    displayName: { stringValue: input.includeInLeaderboard ? input.displayName.slice(0, 24) : '' },
    includeInLeaderboard: { booleanValue: input.includeInLeaderboard },
    score: { integerValue: String(input.score) },
    scientificScore: { integerValue: String(input.scientificScore) },
    skillsScore: { integerValue: String(input.skillsScore) },
    scientificMistakes: { integerValue: String(Math.round(input.scientificMistakes)) },
    skillsMistakes: { integerValue: String(Math.round(input.skillsMistakes)) },
    createdAt: { timestampValue: new Date().toISOString() },
  };
  const url = firestoreUrl(SCORE_COLLECTION);
  url.searchParams.set('documentId', id);
  await requestJson(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  return id;
}

export async function trackVisit(sessionId: string): Promise<void> {
  const url = firestoreUrl(VISIT_COLLECTION);
  url.searchParams.set('documentId', sessionId);
  await requestJson(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: { createdAt: { timestampValue: new Date().toISOString() } },
    }),
  }, [409]);
}

export async function getPublicStats(): Promise<PublicStats> {
  const [scoreDocuments, visitDocuments] = await Promise.all([
    listCollection(SCORE_COLLECTION),
    listCollection(VISIT_COLLECTION),
  ]);
  const submissions = scoreDocuments
    .map(scoreRecord)
    .filter((record): record is ScoreSubmission => record !== null);
  const totalSubmissions = submissions.length;
  const averageExpectedScore = totalSubmissions
    ? Math.round(submissions.reduce((sum, record) => sum + record.score, 0) / totalSubmissions)
    : 0;
  const leaderboard = submissions
    .filter((record) => record.includeInLeaderboard)
    .sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 50);
  const ranges = [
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

  return {
    visits: visitDocuments.length,
    totalSubmissions,
    averageExpectedScore,
    leaderboard,
    scoreDistribution: ranges.map(({ label, min, max }) => ({
      label,
      count: submissions.filter((record) => record.score >= min && record.score <= max).length,
    })),
  };
}
