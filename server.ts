import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { QUESTIONS } from './src/data/questions';
import { ScoreResult, UserAnswer } from './src/engine/scoring';

const app = express();
const PORT = 3001;
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'submissions.json');

app.use(cors());
app.use(express.json({ limit: '2mb' }));

interface SubmissionRecord {
  id: string;
  userName: string;
  isGuest: boolean;
  createdAt: string;
  answers: UserAnswer[];
  result: ScoreResult;
}

function ensureDb(): SubmissionRecord[] {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2), 'utf-8');
    return [];
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw) as SubmissionRecord[];
  } catch {
    return [];
  }
}

function saveDb(records: SubmissionRecord[]) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

app.post('/api/submissions', (req, res) => {
  const { userName, isGuest, answers, result } = req.body as {
    userName?: string;
    isGuest?: boolean;
    answers: UserAnswer[];
    result: ScoreResult;
  };

  if (!Array.isArray(answers) || !result) {
    res.status(400).json({ error: 'Invalid submission payload' });
    return;
  }

  const records = ensureDb();
  const newRecord: SubmissionRecord = {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userName: userName?.trim() || 'مشارك مجهول',
    isGuest: Boolean(isGuest ?? !userName?.trim()),
    createdAt: new Date().toISOString(),
    answers,
    result,
  };

  records.unshift(newRecord);
  saveDb(records);

  res.status(201).json({ id: newRecord.id, createdAt: newRecord.createdAt });
});

app.get('/api/admin/stats', (_req, res) => {
  const records = ensureDb();
  const totalSubmissions = records.length;

  if (totalSubmissions === 0) {
    res.json({
      totalSubmissions: 0,
      averageExpectedScore: 0,
      averageScientificScore: 0,
      averageSkillsScore: 0,
      averagePercentage: 0,
      mostMissedQuestions: [],
      pairVariantStats: [],
      subjectMistakes: [],
      submissions: [],
    });
    return;
  }

  let sumFinal = 0;
  let sumSci = 0;
  let sumSkills = 0;

  const questionMap = new Map(QUESTIONS.map((q) => [q.id, q]));
  const mistakeCounts = new Map<string, { wrong: number; unsure: number; total: number }>();
  const pairCounts = new Map<string, { A: number; B: number; labelA: string; labelB: string }>();
  const subjectMistakesMap = new Map<string, number>();

  for (const q of QUESTIONS) {
    if (q.pairId && q.variantLabel) {
      const existing = pairCounts.get(q.pairId) || { A: 0, B: 0, labelA: '', labelB: '' };
      if (q.variantLabel === 'A') existing.labelA = q.variantNote || q.text.slice(0, 60);
      if (q.variantLabel === 'B') existing.labelB = q.variantNote || q.text.slice(0, 60);
      pairCounts.set(q.pairId, existing);
    }
  }

  for (const rec of records) {
    sumFinal += rec.result.finalExpected;
    sumSci += rec.result.scientific.scoreExpected;
    sumSkills += rec.result.skills.scoreExpected;

    for (const ans of rec.answers) {
      const q = questionMap.get(ans.questionId);
      if (!q) continue;

      if (q.pairId && q.variantLabel && ans.status !== 'not_in_test') {
        const pc = pairCounts.get(q.pairId);
        if (pc) {
          if (q.variantLabel === 'A') pc.A++;
          if (q.variantLabel === 'B') pc.B++;
        }
      }

      if (ans.status === 'not_in_test') continue;
      const stats = mistakeCounts.get(q.id) || { wrong: 0, unsure: 0, total: 0 };
      stats.total++;
      if (ans.status === 'unsure') {
        stats.unsure++;
      } else if (ans.selectedOption !== q.correctAnswer) {
        stats.wrong++;
        subjectMistakesMap.set(q.subject, (subjectMistakesMap.get(q.subject) || 0) + 1);
      }
      mistakeCounts.set(q.id, stats);
    }
  }

  const mostMissedQuestions = Array.from(mistakeCounts.entries())
    .map(([id, st]) => {
      const q = questionMap.get(id)!;
      return {
        id,
        number: q.number,
        subject: q.subject,
        text: q.text,
        wrongCount: st.wrong,
        unsureCount: st.unsure,
        totalAttempts: st.total,
        wrongRate: st.total > 0 ? Math.round((st.wrong / st.total) * 100) : 0,
      };
    })
    .filter((item) => item.wrongCount > 0)
    .sort((a, b) => b.wrongCount - a.wrongCount)
    .slice(0, 15);

  const pairVariantStats = Array.from(pairCounts.entries()).map(([pairId, counts]) => ({
    pairId,
    ...counts,
  }));

  const subjectMistakes = Array.from(subjectMistakesMap.entries()).map(([subject, mistakes]) => ({
    subject,
    mistakes,
  }));

  res.json({
    totalSubmissions,
    averageExpectedScore: Math.round(sumFinal / totalSubmissions),
    averageScientificScore: Math.round(sumSci / totalSubmissions),
    averageSkillsScore: Math.round(sumSkills / totalSubmissions),
    averagePercentage: Number(((sumFinal / totalSubmissions) / 10).toFixed(2)),
    mostMissedQuestions,
    pairVariantStats,
    subjectMistakes,
    submissions: records,
  });
});

app.listen(PORT, () => {
  console.log(`KFUPM Score Calculator API running on http://localhost:${PORT}`);
});
