import React, { useEffect, useState } from 'react';
import { QUESTIONS } from '../data/questions';
import { ScoreResult, Subject, UserAnswer } from '../engine/scoring';

interface SubmissionRecord {
  id: string;
  userName: string;
  isGuest: boolean;
  createdAt: string;
  answers: UserAnswer[];
  result: ScoreResult;
}

interface AdminStats {
  totalSubmissions: number;
  averageExpectedScore: number;
  averageScientificScore: number;
  averageSkillsScore: number;
  averagePercentage: number;
  mostMissedQuestions: {
    id: string;
    number: number;
    subject: Subject;
    text: string;
    wrongCount: number;
    unsureCount: number;
    totalAttempts: number;
    wrongRate: number;
  }[];
  pairVariantStats: {
    pairId: string;
    A: number;
    B: number;
    labelA: string;
    labelB: string;
  }[];
  subjectMistakes: { subject: Subject; mistakes: number }[];
  submissions: SubmissionRecord[];
}

const SUBJECT_NAMES: Record<Subject, string> = {
  math: 'الرياضيات',
  physics: 'الفيزياء',
  chemistry: 'الكيمياء',
  biology: 'الأحياء',
  skills: 'المهارات',
};

export const AdminDashboard: React.FC = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<SubmissionRecord | null>(null);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="m3-skeleton" style={{ height: '100px' }} />
        <div className="m3-grid-2">
          <div className="m3-skeleton" style={{ height: '160px' }} />
          <div className="m3-skeleton" style={{ height: '160px' }} />
        </div>
        <div className="m3-skeleton" style={{ height: '240px' }} />
      </div>
    );
  }

  if (!stats || stats.totalSubmissions === 0) {
    return (
      <div className="m3-card" style={{ textAlign: 'center', padding: '48px 24px' }}>
        <h2 style={{ marginBottom: '8px' }}>لوحة تحكم المشرف</h2>
        <p style={{ color: 'var(--md-sys-color-on-surface-variant)', marginBottom: '20px' }}>
          لا توجد مشاركات مسجلة حتى الآن. قم بحساب درجة في صفحة الحاسبة لتظهر البيانات هنا.
        </p>
        <button className="m3-btn-tonal" onClick={fetchStats}>
          تحديث البيانات
        </button>
      </div>
    );
  }

  const questionMap = new Map(QUESTIONS.map((q) => [q.id, q]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '24px' }}>لوحة تحكم المشرف والإحصائيات</h1>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--md-sys-color-on-surface-variant)' }}>
            تحليل مباشر لإجابات المشاركين، متوسط الدرجات، الأسئلة الأكثر خطأً، ونماذج الأسئلة المزدوجة.
          </p>
        </div>
        <button className="m3-btn-tonal" onClick={fetchStats}>
          تحديث البيانات
        </button>
      </div>

      {/* Top Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
        <div className="m3-card">
          <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>إجمالي المشاركين</div>
          <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--md-sys-color-primary)' }}>
            {stats.totalSubmissions}
          </div>
        </div>
        <div className="m3-card">
          <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>متوسط الدرجة المتوقعة</div>
          <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)' }}>
            {stats.averageExpectedScore}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
            النسبة المئوية: {stats.averagePercentage}%
          </div>
        </div>
        <div className="m3-card">
          <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>متوسط القسم العلمي</div>
          <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)' }}>
            {stats.averageScientificScore}
          </div>
        </div>
        <div className="m3-card">
          <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>متوسط قسم المهارات</div>
          <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)' }}>
            {stats.averageSkillsScore}
          </div>
        </div>
      </div>

      {/* Mistakes by Subject & Pair Variants */}
      <div className="m3-grid-2">
        <div className="m3-card">
          <h3 style={{ fontSize: '18px', marginBottom: '14px' }}>الأخطاء حسب المادة</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {stats.subjectMistakes.map((sm) => (
              <div key={sm.subject} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', backgroundColor: 'var(--md-sys-color-surface)', borderRadius: '10px' }}>
                <span style={{ fontWeight: 600 }}>{SUBJECT_NAMES[sm.subject]}</span>
                <span className="m3-chip">{sm.mistakes} خطأ</span>
              </div>
            ))}
          </div>
        </div>

        <div className="m3-card">
          <h3 style={{ fontSize: '18px', marginBottom: '14px' }}>إحصائية الأسئلة المزدوجة (اختيار النماذج)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {stats.pairVariantStats.map((pv) => (
              <div key={pv.pairId} style={{ padding: '10px 12px', backgroundColor: 'var(--md-sys-color-surface)', borderRadius: '10px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span>{pv.labelA}</span>
                  <strong>{pv.A}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{pv.labelB}</span>
                  <strong>{pv.B}</strong>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Most Missed Questions */}
      <div className="m3-card">
        <h3 style={{ fontSize: '18px', marginBottom: '14px' }}>الأسئلة الأكثر خطأً</h3>
        {stats.mostMissedQuestions.length === 0 ? (
          <p style={{ fontSize: '14px', color: 'var(--md-sys-color-on-surface-variant)' }}>لا توجد أخطاء مسجلة بعد.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {stats.mostMissedQuestions.map((q) => (
              <div
                key={q.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px',
                  backgroundColor: 'var(--md-sys-color-surface)',
                  borderRadius: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: '1 1 300px' }}>
                  <span className="m3-chip" style={{ marginLeft: '8px' }}>س{q.number} - {SUBJECT_NAMES[q.subject]}</span>
                  <span style={{ fontSize: '14px' }}>{q.text}</span>
                </div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--md-sys-color-error)' }}>
                  {q.wrongCount} خطأ ({q.wrongRate}%) | {q.unsureCount} غير متأكد
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* User Selector & Inspector */}
      <div className="m3-card">
        <h3 style={{ fontSize: '18px', marginBottom: '14px' }}>استعراض إجابات مستخدم محدد</h3>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
          {stats.submissions.map((sub) => (
            <button
              key={sub.id}
              className={`m3-tab-btn ${selectedUser?.id === sub.id ? 'active' : ''}`}
              onClick={() => setSelectedUser(sub)}
            >
              {sub.userName} ({sub.result.finalExpected})
            </button>
          ))}
        </div>

        {selectedUser && (
          <div style={{ padding: '16px', backgroundColor: 'var(--md-sys-color-surface)', borderRadius: '14px', border: '1px solid var(--md-sys-color-outline-variant)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
              <div>
                <h4 style={{ fontSize: '16px' }}>{selectedUser.userName}</h4>
                <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                  تاريخ الإرسال: {new Date(selectedUser.createdAt).toLocaleString('ar-SA')}
                </div>
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700 }}>
                الدرجة المتوقعة: {selectedUser.result.finalExpected} ({selectedUser.result.percentageExpected}%) |
                الأخطاء: {selectedUser.result.totalMistakesMin}–{selectedUser.result.totalMistakesMax}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
              {selectedUser.answers.map((a) => {
                const q = questionMap.get(a.questionId);
                if (!q) return null;
                const isCorrect = a.status === 'answered' && a.selectedOption === q.correctAnswer;
                return (
                  <div
                    key={a.questionId}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      backgroundColor:
                        a.status === 'not_in_test'
                          ? 'var(--md-sys-color-surface-container)'
                          : a.status === 'unsure'
                          ? 'var(--md-sys-color-tertiary-container)'
                          : isCorrect
                          ? 'var(--md-sys-color-primary-container)'
                          : 'var(--md-sys-color-error-container)',
                    }}
                  >
                    <strong>س{q.number}</strong> ({SUBJECT_NAMES[q.subject]}):{' '}
                    {a.status === 'not_in_test'
                      ? 'مستبعد'
                      : a.status === 'unsure'
                      ? 'غير متأكد'
                      : `اختار (${a.selectedOption}) — الصحيح (${q.correctAnswer})`}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
