import React, { useState } from 'react';
import { CalculatorView } from './components/CalculatorView';
import { AdminDashboard } from './components/AdminDashboard';
import { LegalModal } from './components/LegalModal';

export const App: React.FC = () => {
  const [view, setView] = useState<'calculator' | 'admin'>('calculator');
  const [legalModal, setLegalModal] = useState<'privacy' | 'tos' | null>(null);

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
                تقدير الدرجة الإحصائي (80% علمي + 20% مهارات)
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
              لوحة المشرف
            </button>
          </nav>
        </div>
      </header>

      <main className="m3-container" style={{ flex: 1 }}>
        {view === 'calculator' ? <CalculatorView /> : <AdminDashboard />}
      </main>

      <footer className="m3-footer">
        <div>أداة تقديرية مستقلة مبنية على إحصائيات القبول المبكر 2027 و 2026</div>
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
