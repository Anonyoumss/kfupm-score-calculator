import React, { useEffect, useState } from 'react';
import { CalculatorView } from './components/CalculatorView';
import { PublicDashboard } from './components/PublicDashboard';
import { LegalModal } from './components/LegalModal';
import { apiUrl } from './lib/api';

export const App: React.FC = () => {
  const [view, setView] = useState<'calculator' | 'admin'>('calculator');
  const [legalModal, setLegalModal] = useState<'privacy' | 'tos' | null>(null);
  const [visitTrackingError, setVisitTrackingError] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem('visit-counted')) return;
    sessionStorage.setItem('visit-counted', 'true');
    void fetch(apiUrl('/api/visits'), { method: 'POST' })
      .then((response) => {
        if (!response.ok) throw new Error('Visit count request failed');
      })
      .catch(() => {
        sessionStorage.removeItem('visit-counted');
        setVisitTrackingError(true);
      });
  }, []);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="m3-topbar">
        <div className="m3-topbar-inner">
          <div className="m3-brand">
            <div className="m3-brand-badge">K</div>
            <div>
              <div style={{ fontWeight: 800, fontFamily: 'var(--font-display)', fontSize: '17px' }}>
                حاسبة القبول المبكر
              </div>
              <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                تقدير الدرجة (75% علمي + 25% مهارات)
              </div>
            </div>
          </div>

          <nav className="m3-nav-tabs">
            <button
              className={`m3-tab-btn ${view === 'calculator' ? 'active' : ''}`}
              onClick={() => setView('calculator')}
            >
              حاسبة الدرجة
            </button>
            <button
              className={`m3-tab-btn ${view === 'admin' ? 'active' : ''}`}
              onClick={() => setView('admin')}
            >
              المتصدرون والإحصائيات
            </button>
          </nav>
        </div>
      </header>

      <main className="m3-container" style={{ flex: 1 }}>
        {view === 'calculator' ? <CalculatorView /> : <PublicDashboard />}
      </main>

      <footer className="m3-footer">
        <div>أداة تقديرية مستقلة مبنية على إحصائيات القبول المبكر 2027 و 2026</div>
        {visitTrackingError && (
          <div role="status">تعذر تسجيل هذه الزيارة حالياً.</div>
        )}
        <div className="m3-footer-links">
          <button className="m3-link-btn" onClick={() => setLegalModal('privacy')}>
            سياسة الخصوصية
          </button>
          <button className="m3-link-btn" onClick={() => setLegalModal('tos')}>
            شروط الاستخدام
          </button>
        </div>
      </footer>

      <LegalModal type={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
};
