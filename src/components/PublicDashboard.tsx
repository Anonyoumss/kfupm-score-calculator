import React, { useEffect, useState } from 'react';
import { getPublicStats } from '../lib/firestore';

interface PublicStats {
  visits: number;
  totalSubmissions: number;
  averageExpectedScore: number;
  scoreDistribution: { label: string; count: number }[];
  leaderboard: {
    id: string;
    displayName: string;
    score: number;
    scientificScore: number;
    skillsScore: number;
    createdAt: string;
  }[];
}

export const PublicDashboard: React.FC = () => {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await getPublicStats());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر الاتصال بـ Firebase.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchStats();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '24px' }}>لوحة المتصدرين والإحصائيات</h1>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--md-sys-color-on-surface-variant)' }}>
            تظهر في قائمة المتصدرين فقط النتائج التي وافق أصحابها على نشرها.
          </p>
        </div>
        <button className="m3-btn-tonal" onClick={() => void fetchStats()}>
          تحديث البيانات
        </button>
      </div>

      {error ? (
        <div className="m3-card" role="alert">
          <strong>تعذر الاتصال بـ Firestore:</strong> {error}
          <p>إذا كانت هذه أول مرة، انشر قواعد Firestore من مستودع المشروع باستخدام الأمر الموضح في README.</p>
        </div>
      ) : loading ? (
        <div className="m3-skeleton" style={{ height: '180px' }} />
      ) : stats ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
            <div className="m3-card">
              <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>زيارات الموقع</div>
              <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--md-sys-color-primary)' }}>
                {stats.visits}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>مرة واحدة لكل جلسة متصفح</div>
            </div>
            <div className="m3-card">
              <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>الدرجات المحسوبة</div>
              <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)' }}>
                {stats.totalSubmissions}
              </div>
            </div>
            <div className="m3-card">
              <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>متوسط الدرجة التقديرية</div>
              <div style={{ fontSize: '32px', fontWeight: 800, fontFamily: 'var(--font-display)' }}>
                {stats.averageExpectedScore}
              </div>
            </div>
          </div>

          <section className="m3-card">
            <h2 style={{ fontSize: '20px', marginBottom: '6px' }}>توزيع الدرجات المقدّرة</h2>
            <p style={{ marginTop: 0, fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>
              عدد المشاركات ضمن كل نطاق من 50 درجة، بناءً على الدرجات التي أدخلها المستخدمون.
            </p>
            <div
              role="img"
              aria-label="رسم بياني لتوزيع الدرجات المسجلة"
              style={{
                display: 'flex',
                alignItems: 'end',
                gap: '8px',
                minHeight: '220px',
                overflowX: 'auto',
                padding: '12px 4px 0',
                borderBottom: '1px solid var(--md-sys-color-outline-variant)',
              }}
            >
              {stats.scoreDistribution.map((bucket) => {
                const maxCount = Math.max(1, ...stats.scoreDistribution.map((item) => item.count));
                const barHeight = bucket.count === 0 ? 2 : Math.max(8, (bucket.count / maxCount) * 150);
                return (
                  <div
                    key={bucket.label}
                    title={`${bucket.label}: ${bucket.count}`}
                    style={{
                      minWidth: '60px',
                      flex: '1 0 60px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'end',
                      alignItems: 'center',
                      gap: '6px',
                      height: '190px',
                    }}
                  >
                    <strong style={{ fontSize: '12px' }}>{bucket.count}</strong>
                    <div
                      style={{
                        width: '70%',
                        height: `${barHeight}px`,
                        minHeight: '2px',
                        backgroundColor: 'var(--md-sys-color-primary)',
                        borderRadius: '8px 8px 0 0',
                      }}
                    />
                    <span style={{ fontSize: '10px', whiteSpace: 'nowrap' }}>{bucket.label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="m3-card">
            <h2 style={{ fontSize: '20px', marginBottom: '14px' }}>أفضل الدرجات المنشورة</h2>
            {stats.leaderboard.length === 0 ? (
              <p style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                لا توجد درجات منشورة بعد. يمكنك الموافقة على مشاركة نتيجتك بعد حسابها.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {stats.leaderboard.map((entry, index) => (
                  <div
                    key={entry.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '48px minmax(120px, 1fr) repeat(3, minmax(72px, auto))',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px',
                      backgroundColor: 'var(--md-sys-color-surface)',
                      borderRadius: '12px',
                    }}
                  >
                    <strong>#{index + 1}</strong>
                    <span>{entry.displayName}</span>
                    <strong>{entry.score}</strong>
                    <span style={{ fontSize: '12px' }}>علمي {entry.scientificScore}</span>
                    <span style={{ fontSize: '12px' }}>مهارات {entry.skillsScore}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
};
