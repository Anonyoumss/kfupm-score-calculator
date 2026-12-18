import React from 'react';

interface LegalModalProps {
  type: 'privacy' | 'tos' | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ type, onClose }) => {
  if (!type) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(27, 28, 24, 0.5)',
        display: 'grid',
        placeItems: 'center',
        padding: '20px',
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        className="m3-card"
        style={{ maxWidth: '640px', width: '100%', maxHeight: '80vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '20px' }}>
            {type === 'privacy' ? 'سياسة الخصوصية' : 'شروط الاستخدام'}
          </h2>
          <button className="m3-btn-outlined" onClick={onClose}>
            إغلاق
          </button>
        </div>

        {type === 'privacy' ? (
          <div style={{ fontSize: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p>
              نحن نحترم خصوصيتك. عند استخدام حاسبة الدرجة المتوقعة لاختبار القبول المبكر لجامعة
              الملك فهد للبترول والمعادن، يمكنك استخدام الأداة كمشارك مجهول دون الحاجة لتسجيل
              الدخول.
            </p>
            <p>
              <strong>البيانات التي نحفظها:</strong> عند حساب الدرجة، نحفظ الدرجات المقدّرة فقط
              لأغراض الإحصاءات العامة. لا نحفظ إجابات الأسئلة أو عنوان IP. لا يظهر اسم العرض ودرجتك
              في لوحة المتصدرين إلا إذا وافقت صراحةً؛ ويمكنك ترك الاسم فارغاً. لا يخزن الخادم عنوان
              IP ضمن بيانات التطبيق.
            </p>
            <p>
              إذا أدخلت بريدك ووافقت صراحةً قبل عرض النتيجة، نحفظ البريد مع درجتك المقدرة لتحليل
              الفروقات. البريد غير مطلوب ويمكنك تخطي الطلب. لا توجد خدمة إرسال بريد مفعّلة حالياً.
            </p>
            <p>
              يُحتسب عدد الزيارات مرة واحدة لكل جلسة متصفح، دون استخدام معرّف دائم. لا نبيع أو نشارك
              بياناتك الشخصية مع أي أطراف ثالثة.
            </p>
          </div>
        ) : (
          <div style={{ fontSize: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p>
              هذه الأداة هي مبادرة إحصائية تعليمية مستقلة وغير تابعة رسمياً لجامعة الملك فهد
              للبترول والمعادن أو هيئة تقويم التعليم والتدريب (ETEC).
            </p>
            <p>
              الدرجات المعروضة هي تقديرات إحصائية تقريبية مبنية على متوسطات واستبيانات سابقة، ولا
              تمثل بأي حال من الأحوال الدرجة الرسمية النهائية.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
