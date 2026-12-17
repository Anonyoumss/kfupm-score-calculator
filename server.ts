import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { QUESTIONS } from './src/data/questions';
import { calculateScore, calculateScoreFromMistakes, UserAnswer } from './src/engine/scoring';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'public-stats.json');
const allowedOrigins = [
  process.env.FRONTEND_ORIGIN,
  process.env.RENDER_EXTERNAL_URL,
  'http://localhost:5173',
].filter(
  (origin): origin is string => Boolean(origin)
);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin is not allowed by CORS'));
  },
}));
app.use(express.json({ limit: '64kb' }));

interface ScoreSubmission {
  id: string;
  displayName: string | null;
  score: number;
  scientificScore: number;
  skillsScore: number;
  createdAt: string;
}

interface PublicData {
  visits: number;
  submissions: ScoreSubmission[];
}

function readData(): PublicData {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initialData: PublicData = { visits: 0, submissions: [] };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData), 'utf-8');
    return initialData;
  }
  const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as PublicData;
  if (!Number.isInteger(data.visits) || !Array.isArray(data.submissions)) {
    throw new Error('Public stats data file has an invalid shape');
  }
  return data;
}

function writeData(data: PublicData): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
}

function validateAnswers(value: unknown): value is UserAnswer[] {
  if (!Array.isArray(value) || value.length > QUESTIONS.length) return false;
  const questionMap = new Map(QUESTIONS.map((question) => [question.id, question]));
  const seen = new Set<string>();

  return value.every((answer: unknown) => {
    if (!answer || typeof answer !== 'object') return false;
    const candidate = answer as Partial<UserAnswer>;
    const question = typeof candidate.questionId === 'string'
      ? questionMap.get(candidate.questionId)
      : undefined;
    if (!question || seen.has(candidate.questionId!)) return false;
    seen.add(candidate.questionId!);

    if (candidate.status === 'unsure' || candidate.status === 'not_in_test') return true;
    return candidate.status === 'answered' &&
      question.options.some((option) => option.key === candidate.selectedOption);
  });
}

app.post('/api/visits', (_req, res) => {
  const data = readData();
  data.visits += 1;
  writeData(data);
  res.status(204).end();
});

app.post('/api/submissions', (req, res) => {
  if (!req.body || typeof req.body !== 'object') {
    res.status(400).json({ error: 'Invalid submission payload' });
    return;
  }
  const { answers, displayName, includeInLeaderboard, scientificMistakes, skillsMistakes } = req.body as {
    answers?: unknown;
    displayName?: unknown;
    includeInLeaderboard?: unknown;
    scientificMistakes?: unknown;
    skillsMistakes?: unknown;
  };
  const mistakeSubmission = Number.isInteger(scientificMistakes) && Number.isInteger(skillsMistakes);
  const questionSubmission = validateAnswers(answers);
  if ((!mistakeSubmission && !questionSubmission) || typeof includeInLeaderboard !== 'boolean') {
    res.status(400).json({ error: 'Invalid submission payload' });
    return;
  }
  if (mistakeSubmission && (
    (scientificMistakes as number) < 0 || (scientificMistakes as number) > 88 ||
    (skillsMistakes as number) < 0 || (skillsMistakes as number) > 22
  )) {
    res.status(400).json({ error: 'Mistake counts are out of range' });
    return;
  }
  if (displayName !== undefined && (typeof displayName !== 'string' || displayName.length > 100)) {
    res.status(400).json({ error: 'Invalid display name' });
    return;
  }

  const result = mistakeSubmission
    ? calculateScoreFromMistakes(scientificMistakes as number, skillsMistakes as number)
    : calculateScore(QUESTIONS, answers as UserAnswer[]);
  const safeName = typeof displayName === 'string'
    ? displayName.trim().replace(/\s+/g, ' ').slice(0, 24)
    : '';
  const submission: ScoreSubmission = {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    displayName: includeInLeaderboard ? safeName || 'مشارك مجهول' : null,
    score: result.finalExpected,
    scientificScore: result.scientific.scoreExpected,
    skillsScore: result.skills.scoreExpected,
    createdAt: new Date().toISOString(),
  };

  const data = readData();
  data.submissions.unshift(submission);
  writeData(data);
  res.status(201).json({ id: submission.id, createdAt: submission.createdAt });
});

app.get('/api/public/stats', (_req, res) => {
  const data = readData();
  const totalSubmissions = data.submissions.length;
  const averageExpectedScore = totalSubmissions
    ? Math.round(data.submissions.reduce((sum, item) => sum + item.score, 0) / totalSubmissions)
    : 0;
  const leaderboard = data.submissions
    .filter((item) => item.displayName !== null)
    .sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 50);
  const scoreDistribution = [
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
  ].map(({ label, min, max }) => ({
    label,
    count: data.submissions.filter((item) => item.score >= min && item.score <= max).length,
  }));

  res.json({
    visits: data.visits,
    totalSubmissions,
    averageExpectedScore,
    leaderboard,
    scoreDistribution,
  });
});

app.listen(PORT, () => {
  console.log(`KFUPM Score Calculator API running on port ${PORT}`);
});
