import React, { useEffect, useMemo, useRef, useState } from 'react';
import { animate } from 'animejs';
import { motion } from 'motion/react';
import { QUESTIONS } from '../data/questions';
import {
  calculateScore,
  calculateScoreFromMistakes,
  Question,
  ScoreResult,
  Subject,
  UserAnswer,
} from '../engine/scoring';
import { saveEmailFollowup, saveSubmission } from '../lib/supabase';

const SUBJECT_TABS: { key: Subject | 'all'; label: string }[] = [
  { key: 'all', label: 'جميع الأسئلة' },
  { key: 'math', label: 'الرياضيات' },
  { key: 'physics', label: 'الفيزياء' },
  { key: 'chemistry', label: 'الكيمياء' },
  { key: 'biology', label: 'الأحياء' },
  { key: 'skills', label: 'المهارات' },
];

const SUBJECT_NAMES: Record<Subject, string> = {
  math: 'الرياضيات',
  physics: 'الفيزياء',
  chemistry: 'الكيمياء',
  biology: 'الأحياء',
  skills: 'المهارات',
};

export const CalculatorView: React.FC = () => {
  const [inputMode, setInputMode] = useState<'questions' | 'mistakes'>('questions');
  const [scientificMistakes, setScientificMistakes] = useState(0);
  const [skillsMistakes, setSkillsMistakes] = useState(0);
  const [userName, setUserName] = useState('');
  const [includeInLeaderboard, setIncludeInLeaderboard] = useState(false);
  const [activeSubject, setActiveSubject] = useState<Subject | 'all'>('all');
  const [answers, setAnswers] = useState<Map<string, UserAnswer>>(new Map());
  const [pairChoices, setPairChoices] = useState<Map<string, 'A' | 'B'>>(new Map());
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [pendingResult, setPendingResult] = useState<ScoreResult | null>(null);
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailConsent, setEmailConsent] = useState(false);
  const [canSkipEmail, setCanSkipEmail] = useState(false);
  const [emailPromptError, setEmailPromptError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const scoreCounterRef = useRef<HTMLSpanElement>(null);

  const visibleQuestions = useMemo(() => {
    const filtered =
      activeSubject === 'all'
        ? QUESTIONS
        : QUESTIONS.filter((q) => q.subject === activeSubject);

    // Group paired questions: only show the chosen variant (default A)
    return filtered.filter((q) => {
      if (!q.pairId || !q.variantLabel) return true;
      const chosen = pairChoices.get(q.pairId) || 'A';
      return q.variantLabel === chosen;
    });
  }, [activeSubject, pairChoices]);

  const answeredCount = useMemo(() => {
    let count = 0;
    answers.forEach((a) => {
      if (a.status === 'answered' || a.status === 'unsure') count++;
    });
    return count;
  }, [answers]);

  const handleSelectOption = (q: Question, optionKey: 'أ' | 'ب' | 'ج' | 'د') => {
    setAnswers((prev) => {
      const next = new Map(prev);
      next.set(q.id, {
        questionId: q.id,
        selectedOption: optionKey,
        status: 'answered',
        chosenVariant: q.variantLabel,
      });
      return next;
    });
  };

  const handleMarkStatus = (q: Question, status: 'unsure' | 'not_in_test') => {
    setAnswers((prev) => {
      const next = new Map(prev);
      const current = next.get(q.id);
      if (current?.status === status) {
        next.delete(q.id);
      } else {
        next.set(q.id, {
          questionId: q.id,
          status,
          chosenVariant: q.variantLabel,
        });
      }
      return next;
    });
  };

  const handleSwitchPair = (pairId: string, variant: 'A' | 'B') => {
    setPairChoices((prev) => {
      const next = new Map(prev);
      next.set(pairId, variant);
      return next;
    });
  };

  const handleCalculateAndSave = () => {
    const answerList = Array.from(answers.values());
    const computed = inputMode === 'mistakes'
      ? calculateScoreFromMistakes(scientificMistakes, skillsMistakes)
      : calculateScore(QUESTIONS, answerList);
    setPendingResult(computed);
    setPendingSubmissionId(null);
    setCanSkipEmail(false);
    setEmailPromptError(null);
    setEmail('');
    setEmailConsent(false);
  };

  const revealScore = async (withEmail: boolean) => {
    if (!pendingResult || saving) return;
    if (withEmail && (!emailConsent || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      setEmailPromptError('أدخل بريداً إلكترونياً صحيحاً ووافق على استخدامه للإحصائيات والمتابعة.');
      return;
    }

    const computed = pendingResult;
    setSaving(true);
    setEmailPromptError(null);
    try {
      const id = pendingSubmissionId || await saveSubmission({
          displayName: userName.trim(),
          includeInLeaderboard,
          score: computed.finalExpected,
          scientificScore: computed.scientific.scoreExpected,
          skillsScore: computed.skills.scoreExpected,
          scientificMistakes: computed.scientific.scaledErrorsExpected,
          skillsMistakes: computed.skills.scaledErrorsExpected,
        });
      setPendingSubmissionId(id);
      if (withEmail) {
        try {
          await saveEmailFollowup({ email, submissionId: id });
        } catch {
          setResult(computed);
          setSavedId(id);
          setSaveError('تم حفظ الدرجة، لكن تعذر حفظ البريد. لا ترسل المحاولة مجدداً؛ يمكنك متابعة درجتك.');
          setPendingResult(null);
          return;
        }
      }
      setResult(computed);
      setSavedId(id);
      setSaveError(null);
      setPendingResult(null);
    } catch {
      setEmailPromptError('تعذر حفظ طلبك. تحقق من الاتصال وحاول مجدداً؛ لم نغلق هذه النافذة.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!pendingResult) return;
    const timeoutId = window.setTimeout(() => setCanSkipEmail(true), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [pendingResult]);

  useEffect(() => {
    if (result && scoreCounterRef.current) {
      const obj = { val: 0 };
      animate(obj, {
        val: result.finalExpected,
        duration: 850,
        ease: 'outExpo',
        onUpdate: () => {
          if (scoreCounterRef.current) {
            scoreCounterRef.current.textContent = String(Math.round(obj.val));
          }
        },
      });
    }
  }, [result]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Hero / Intro */}
      <section className="m3-card-tonal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ maxWidth: '680px' }}>
            <h1 style={{ fontSize: '26px', marginBottom: '8px' }}>
              حاسبة الدرجة المتوقعة لاختبار القبول المبكر (KFUPM)
            </h1>
            <p style={{ margin: 0, fontSize: '15px', opacity: 0.92 }}>
              أدخل إجاباتك من الاختبار (75% للقسم العلمي و25% للمهارات). إذا لم تتذكر إجابة سؤال، حدّد
              «غير متأكد» لحساب نطاق الدرجة (الحد الأدنى والأعلى)، أو «لم يأتِ في اختباري» لاستبعاده.
            </p>
          </div>
          <div style={{ minWidth: '240px', flex: '0 1 280px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              اسم العرض للوحة المتصدرين (اختياري)
            </label>
            <input
              type="text"
              className="m3-input"
              placeholder="اسم مستعار أو اتركه فارغاً"
              value={userName}
              maxLength={24}
              onChange={(e) => setUserName(e.target.value)}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', fontSize: '12px' }}>
              <input
                type="checkbox"
                checked={includeInLeaderboard}
                onChange={(e) => setIncludeInLeaderboard(e.target.checked)}
              />
              أوافق على عرض درجتي واسم العرض علناً في لوحة المتصدرين
            </label>
          </div>
        </div>
      </section>

      <div className="m3-nav-tabs" aria-label="طريقة إدخال الإجابات">
        <button
          type="button"
          className={`m3-tab-btn ${inputMode === 'questions' ? 'active' : ''}`}
          onClick={() => setInputMode('questions')}
        >
          الإجابة عن الأسئلة
        </button>
        <button
          type="button"
          className={`m3-tab-btn ${inputMode === 'mistakes' ? 'active' : ''}`}
          onClick={() => setInputMode('mistakes')}
        >
          إدخال عدد الأخطاء
        </button>
      </div>

      {inputMode === 'mistakes' && (
        <section className="m3-card">
          <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>كم سؤالاً أخطأت فيه؟</h2>
          <p style={{ marginTop: 0, color: 'var(--md-sys-color-on-surface-variant)' }}>
            أدخل عدد أخطائك في كل قسم للحصول على تقدير مباشر. النتيجة تقريبية وليست الدرجة الرسمية.
          </p>
          <div className="m3-grid-2">
            <label>
              العلمي — من 88 سؤالاً (75%)
              <input
                type="number"
                className="m3-input"
                min={0}
                max={88}
                step={1}
                value={scientificMistakes}
                onChange={(event) => setScientificMistakes(Math.max(0, Math.min(88, Math.trunc(Number(event.target.value) || 0))))}
              />
            </label>
            <label>
              مهارات — من 22 سؤالاً (25%)
              <input
                type="number"
                className="m3-input"
                min={0}
                max={22}
                step={1}
                value={skillsMistakes}
                onChange={(event) => setSkillsMistakes(Math.max(0, Math.min(22, Math.trunc(Number(event.target.value) || 0))))}
              />
            </label>
          </div>
        </section>
      )}

      {/* Statistical Note */}
      <div className="m3-card-warning">
        <strong>ملاحظة إحصائية مهمة:</strong> الدرجة المعروضة هي{' '}
        <strong>تقدير إحصائي تقريبي</strong> وليس معادلة رسمية. يستخدم متوسطَي 2027 (العلمي 694.6
        والمهارات 674.1) وخسارة تقديرية لكل خطأ (نحو 8 درجات علمي و18 مهارات). تختلف الدرجة الفعلية
        حسب معادلة الاختبار وتكافؤ النماذج.
      </div>

      {/* Results Panel */}
      {result && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="m3-card"
          style={{ borderColor: 'var(--md-sys-color-primary)', borderWidth: '2px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
            <div>
              <span className="m3-chip" style={{ marginBottom: '8px' }}>
                النتيجة التقديرية من 1000
              </span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
                <span
                  ref={scoreCounterRef}
                  style={{
                    fontSize: '48px',
                    fontWeight: 800,
                    fontFamily: 'var(--font-display)',
                    color: 'var(--md-sys-color-primary)',
                  }}
                >
                  {result.finalExpected}
                </span>
                <span style={{ fontSize: '16px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                  ({result.percentageExpected}%)
                </span>
              </div>
              <div style={{ fontSize: '14px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                النطاق المتوقع (حسب الأسئلة غير المتأكد منها):{' '}
                <strong>
                  {result.finalMin} – {result.finalMax}
                </strong>{' '}
                ({result.percentageMin}% – {result.percentageMax}%)
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <div className="m3-card" style={{ padding: '14px 18px', minWidth: '170px' }}>
                <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                  القسم العلمي (75%)
                </div>
                <div style={{ fontSize: '24px', fontWeight: 700, fontFamily: 'var(--font-display)' }}>
                  {result.scientific.scoreExpected}
                </div>
                <div style={{ fontSize: '12px' }}>
                  النطاق: {result.scientific.scoreMin} – {result.scientific.scoreMax}
                </div>
              </div>
              <div className="m3-card" style={{ padding: '14px 18px', minWidth: '170px' }}>
                <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                  قسم المهارات (25%)
                </div>
                <div style={{ fontSize: '24px', fontWeight: 700, fontFamily: 'var(--font-display)' }}>
                  {result.skills.scoreExpected}
                </div>
                <div style={{ fontSize: '12px' }}>
                  النطاق: {result.skills.scoreMin} – {result.skills.scoreMax}
                </div>
              </div>
            </div>
          </div>

          {/* Subject Breakdown */}
          {result.bySubject.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
            {result.bySubject.map((sub) => (
              <div
                key={sub.subject}
                style={{
                  backgroundColor: 'var(--md-sys-color-surface)',
                  border: '1px solid var(--md-sys-color-outline-variant)',
                  borderRadius: '12px',
                  padding: '12px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '4px' }}>
                  {sub.label}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                  صحيح: {sub.correct} | خطأ: {sub.wrong}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--md-sys-color-outline)' }}>
                  غير متأكد: {sub.unsure} | مستبعد: {sub.excluded}
                </div>
              </div>
            ))}
            </div>
          )}

          {savedId && (
            <div style={{ marginTop: '12px', fontSize: '13px', color: 'var(--md-sys-color-primary)' }}>
              تم حفظ مشاركتك بنجاح (رقم المرجع: {savedId}).
            </div>
          )}
          {saveError && (
            <div role="alert" style={{ marginTop: '12px', fontSize: '13px', color: 'var(--md-sys-color-error)' }}>
              {saveError}
            </div>
          )}
        </motion.section>
      )}

      {inputMode === 'questions' && (
      <>
      {/* Filter & Action Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div className="m3-nav-tabs">
          {SUBJECT_TABS.map((tab) => (
            <button
              key={tab.key}
              className={`m3-tab-btn ${activeSubject === tab.key ? 'active' : ''}`}
              onClick={() => setActiveSubject(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>
            تمت الإجابة على {answeredCount} سؤال
          </span>
          <button
            className="m3-btn-filled"
            onClick={handleCalculateAndSave}
            disabled={saving}
          >
            {saving ? 'جاري الحساب والحفظ...' : 'احسب الدرجة المتوقعة'}
          </button>
        </div>
      </div>

      {/* Questions List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {visibleQuestions.map((q) => {
          const ans = answers.get(q.id);
          const isUnsure = ans?.status === 'unsure';
          const isExcluded = ans?.status === 'not_in_test';

          return (
            <div
              key={q.id}
              className="m3-card"
              style={{
                opacity: isExcluded ? 0.55 : 1,
                padding: '20px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  marginBottom: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="m3-chip">سؤال {q.number}</span>
                  <span className="m3-chip">{SUBJECT_NAMES[q.subject]}</span>
                  {q.pairId && (
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--md-sys-color-tertiary)' }}>
                        صيغة النموذج:
                      </span>
                      <button
                        type="button"
                        className={`m3-tab-btn ${
                          (pairChoices.get(q.pairId) || 'A') === 'A' ? 'active' : ''
                        }`}
                        style={{ padding: '4px 10px', fontSize: '12px' }}
                        onClick={() => handleSwitchPair(q.pairId!, 'A')}
                      >
                        نسخة أ
                      </button>
                      <button
                        type="button"
                        className={`m3-tab-btn ${
                          pairChoices.get(q.pairId) === 'B' ? 'active' : ''
                        }`}
                        style={{ padding: '4px 10px', fontSize: '12px' }}
                        onClick={() => handleSwitchPair(q.pairId!, 'B')}
                      >
                        نسخة ب
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className={`m3-btn-outlined ${isUnsure ? 'selected-unsure' : ''}`}
                    onClick={() => handleMarkStatus(q, 'unsure')}
                  >
                    غير متأكد / لا أتذكر
                  </button>
                  <button
                    type="button"
                    className={`m3-btn-outlined ${isExcluded ? 'selected-excluded' : ''}`}
                    onClick={() => handleMarkStatus(q, 'not_in_test')}
                  >
                    لم يأتِ في اختباري
                  </button>
                </div>
              </div>

              {q.variantNote && (
                <div style={{ fontSize: '12px', color: 'var(--md-sys-color-tertiary)', marginBottom: '6px' }}>
                  {q.variantNote}
                </div>
              )}

              <p style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 600 }}>{q.text}</p>

              <div className="m3-grid-2">
                {q.options.map((opt) => {
                  const isSelected = ans?.status === 'answered' && ans.selectedOption === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={`m3-option-btn ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectOption(q, opt.key)}
                    >
                      <span className="m3-option-key">{opt.key}</span>
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}

      {/* Bottom Calculate CTA */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '12px' }}>
        <button
          className="m3-btn-filled"
          style={{ padding: '14px 36px', fontSize: '16px' }}
          onClick={handleCalculateAndSave}
          disabled={saving}
        >
          {saving ? 'جاري الحساب والحفظ...' : inputMode === 'mistakes' ? 'احسب الدرجة من عدد الأخطاء' : 'احسب الدرجة المتوقعة واحفظها'}
        </button>
      </div>

      {pendingResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-followup-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            display: 'grid',
            placeItems: 'center',
            padding: '20px',
            backgroundColor: 'rgba(27, 28, 24, 0.62)',
          }}
        >
          <section className="m3-card" style={{ width: 'min(100%, 520px)' }}>
            <h2 id="email-followup-title" style={{ fontSize: '22px', marginBottom: '8px' }}>
              شاركنا بريدك اختيارياً
            </h2>
            <p style={{ marginTop: 0, color: 'var(--md-sys-color-on-surface-variant)' }}>
              البريد اختياري ويُحفظ منفصلاً عن لوحة المتصدرين للتحليل الإحصائي. لا توجد خدمة إرسال
              بريد مفعّلة حالياً، لذلك لن تصلك رسائل الآن. يمكنك تخطي الخطوة بعد 3 ثوانٍ.
            </p>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '6px' }}>
              البريد الإلكتروني (اختياري)
            </label>
            <input
              type="email"
              className="m3-input"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              disabled={saving}
            />
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginTop: '12px', fontSize: '13px' }}>
              <input
                type="checkbox"
                checked={emailConsent}
                onChange={(event) => setEmailConsent(event.target.checked)}
                disabled={saving}
              />
              أوافق على حفظ بريدي مع الدرجة المقدرة لأغراض التحليل الإحصائي.
            </label>
            {emailPromptError && (
              <div role="alert" style={{ marginTop: '10px', color: 'var(--md-sys-color-error)', fontSize: '13px' }}>
                {emailPromptError}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap', marginTop: '18px' }}>
              <button
                type="button"
                className="m3-btn-outlined"
                disabled={!canSkipEmail || saving}
                onClick={() => void revealScore(false)}
              >
                {canSkipEmail ? 'تخطي ومشاهدة الدرجة' : 'يمكنك التخطي بعد 3 ثوانٍ'}
              </button>
              <button
                type="button"
                className="m3-btn-filled"
                disabled={!email.trim() || !emailConsent || saving}
                onClick={() => void revealScore(true)}
              >
                {saving ? 'جارٍ الحفظ...' : 'موافقة ومشاهدة الدرجة'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
