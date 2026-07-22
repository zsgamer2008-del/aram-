import React, { useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHouse, faGlobe, faAngleRight , faAngleLeft, faFileLines, faSpinner, faCircleCheck, faCircleXmark } from '@fortawesome/free-solid-svg-icons';

// قراءة المفتاح بأمان من ملف البيئة .env
const apiKey = process.env.REACT_APP_GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: apiKey });

// 1. تحويل الملف إلى Base64
const fileToGenerativePart = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Data = reader.result.split(',')[1];
      resolve({
        inlineData: {
          data: base64Data,
          mimeType: file.type,
        },
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// 2. تحديد رابط الفيديو التوضيحي بناءً على نوع المستند
function getHelpVideoUrl(documentType) {
  if (documentType.includes("القدرات")) {
    return 'https://www.youtube.com/watch?v=example1';
  } else if (documentType.includes("التحصيلي")) {
    return 'https://www.youtube.com/watch?v=example2';
  } else if (documentType.includes("الثانوية")) {
    return 'https://www.youtube.com/watch?v=example3';
  } else if (documentType.includes("الهوية") || documentType.includes("الإقامة")) {
    return 'https://www.youtube.com/watch?v=example4';
  } else if (documentType.includes("الخلو من السوابق")) {
    return 'https://www.youtube.com/watch?v=example5';
  }
  return null;
}

// 3. إنشاء البرومبت المخصص
function getCustomPrompt(documentType) {
  let specificRequirements = "";

  if (documentType.includes("التحصيلي")) {
    specificRequirements = `
    - يجب التأكد من وجود "رقم الهوية الوطنية" أو "رقم الإقامة" مطبوعاً وواضحاً داخل المستند إلى جانب الدرجة.
    - إذا كانت درجات قياس موجودة ولكن لا يوجد رقم هوية ينتمي إليها المستند، اعتبر الملف "غير مقبول".
    - تأكد من ان الاختبار هو اختبار التحصيلي.`;
  } else if (documentType.includes("القدرات")) {
    specificRequirements = `
    - يجب التأكد من وجود "رقم الهوية الوطنية" أو "رقم الإقامة" مطبوعاً وواضحاً داخل المستند إلى جانب الدرجة.
    - إذا كانت درجات قياس موجودة ولكن لا يوجد رقم هوية ينتمي إليها المستند، اعتبر الملف "غير مقبول".
    - تأكد من ان الاختبار هو اختبار القدرات.`;
  } else if (documentType.includes("الثانوية")) {
    specificRequirements = `
    - يجب أن تكون هذه "شهادة إتمام الثانوية العامة الشاملة" (تتضمن السجل الأكاديمي لسنوات المرحلة الثانوية من أول ثانوي إلى ثالث ثانوي).
    - إذا كان المرفق مجرد إشعار درجات لترم واحد فقط أو شهادة صف ثالث ثانوي فقط بدون باقي السنوات، اعتبر الملف "غير مقبول" واطلب رفع الشهادة الكلية الشاملة.`;
  } else if (documentType.includes("الهوية") || documentType.includes("الإقامة")) {
    specificRequirements = `
    - تحقق من أن المستند يحتوي على صورة واضحة للهوية الوطنية أو الإقامة.
    - يجب وجود تاريخ الانتهاء`;
  } else if (documentType.includes("الخلو من السوابق")) {
    specificRequirements = `
    - تحقق من أن المستند يحتوي على ختم رسمي واضح وصالح.
    - يجب أن يكون المستند حديثاً وصالحاً للاستخدام الأكاديمي.`;
  } else {
    specificRequirements = `
    - تحقق أن الملف يطابق بالفعل المسمى (${documentType}) وأن كافة البيانات والصور واضحة ومقروءة.`;
  }

  return `أنت نظام تدقيق مستندات أكاديمية صارم ودقيق جداً.
المطلوب منك فحص هذا المستند للتأكد من أنه يُطابق: "${documentType}".

الشروط الخاصة للتحقق:
${specificRequirements}

أجب فقط بصيغة JSON التالية بدون أي كلمات إضافية أو ماركداون:
{
  "isValid": true أو false,
  "reason": "سبب القبول أو سبب الرفض المباشر باختصار باللغة العربية"
}`;
}

// 4. دالة فحص المستند باستخدام Gemini API
async function analyzeDocumentWithAI(file, documentType) {
  try {
    const imagePart = await fileToGenerativePart(file);
    const prompt = getCustomPrompt(documentType);

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [prompt, imagePart],
    });

    const textResponse = response.text.replace(/```json|```/g, '').trim();
    const result = JSON.parse(textResponse);

    if (result.isValid) {
      return {
        status: 'valid',
        message: `تم التحقق: ${result.reason}`,
        videoUrl: null
      };
    } else {
      return {
        status: 'invalid',
        message: `غير مقبول: ${result.reason}`,
        videoUrl: getHelpVideoUrl(documentType)
      };
    }
  } catch (error) {
    console.error('Gemini Error:', error);
    return {
      status: 'invalid',
      message: 'تعذر فحص المستند، تأكد من أن الملف صورة أو PDF واضح.',
      videoUrl: null
    };
  }
}

// 5. مكون رفع الملف المتوافق مع الجوال
function FileUploadBox({ label, id }) {
  const [fileName, setFileName] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setFileName(file.name);
    setLoading(true);
    setAiResult(null);

    const result = await analyzeDocumentWithAI(file, label);
    
    setAiResult(result);
    setLoading(false);
  };

  return (
    <div style={styles.fileCard}>
      <label htmlFor={id} style={styles.fileLabel}>
        <span style={styles.fileLabelText}>{label}</span>
        
        <div style={{
          ...styles.dropZone,
          borderColor: aiResult?.status === 'valid' ? '#10b981' : aiResult?.status === 'invalid' ? styles.colors.danger : '#d1d5db',
          backgroundColor: aiResult?.status === 'valid' ? '#f0fdf4' : aiResult?.status === 'invalid' ? '#fef2f2' : '#fafafa'
        }}>
          <span style={{ fontSize: '22px', flexShrink: 0, color: aiResult?.status === 'valid' ? '#10b981' : aiResult?.status === 'invalid' ? styles.colors.danger : styles.colors.teal }}>
            {loading ? (
              <FontAwesomeIcon icon={faSpinner} spin />
            ) : aiResult?.status === 'valid' ? (
              <FontAwesomeIcon icon={faCircleCheck} />
            ) : aiResult?.status === 'invalid' ? (
              <FontAwesomeIcon icon={faCircleXmark} />
            ) : (
              <FontAwesomeIcon icon={faFileLines} />
            )}
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
            <span style={styles.fileNameText}>
              {loading ? 'جاري الفحص بالذكاء الاصطناعي...' : fileName ? fileName : 'اضغط لاختيار الملف'}
            </span>
            {aiResult && (
              <span style={{
                fontSize: '12px',
                marginTop: '4px',
                color: aiResult.status === 'valid' ? '#15803d' : styles.colors.dangerText,
                fontWeight: '600',
                wordBreak: 'break-word',
                lineHeight: 1.3
              }}>
                {aiResult.message}
              </span>
            )}
          </div>
        </div>
      </label>

      {aiResult?.status === 'invalid' && aiResult.videoUrl && (
        <a 
          href={aiResult.videoUrl} 
          target="_blank" 
          rel="noopener noreferrer" 
          style={styles.videoLink}
        >
          🎥 اضغط هنا لمشاهدة فيديو شرح طريقة الإرفاق الصحيحة
        </a>
      )}

      <input 
        id={id} 
        type="file" 
        accept="image/*,application/pdf"
        onChange={handleFileChange} 
        disabled={loading}
        style={{ display: 'none' }} 
      />
    </div>
  );
}

// مكون الشعار
function Logo() {
  return (
    <div style={styles.logoContainer}>
      <img src="aram2.jpeg" alt="شعار البوابة" style={styles.logoImage} />
    </div>
  );
}

// 6. الشاشات الرئيسية
function Main({ onSelectType }) {
  return (
    <div style={styles.card}>
      <Logo />
      <div style={styles.headerGroup}>
        <h1 style={styles.title}>مرحباً بك في البوابة الأكاديمية</h1>
        <p style={styles.subtitle}>يرجى تحديد نوع التقديم للمتابعة وإرفاق المستندات</p>
      </div>

      <div style={styles.buttonGrid}>
        <button style={styles.primaryButton} onClick={() => onSelectType('resident')}>
          <span style={{ ...styles.icon, color: styles.colors.teal }}>
            <FontAwesomeIcon icon={faHouse} />
          </span>
          <div>
            <div style={styles.buttonTitle}>طالب مقيم</div>
            <div style={styles.buttonSub}>الطلاب المقيمون داخل المملكة</div>
          </div>
        </button>

        <button style={styles.secondaryButton} onClick={() => onSelectType('international')}>
          <span style={{ ...styles.icon, color: styles.colors.gold }}>
            <FontAwesomeIcon icon={faGlobe} />
          </span>
          <div>
            <div style={styles.buttonTitle}>طالب دولي</div>
            <div style={styles.buttonSub}>الطلاب المتقدمون من خارج المملكة</div>
          </div>
        </button>
      </div>
    </div>
  );
}

function ResidentStudent({ onBack }) {
  return (
    <div style={styles.card}>
      <Logo />
      <div style={styles.topRow}>
        <h2 style={styles.formTitle}>مستندات الطالب المقيم</h2>
        <button onClick={onBack} style={styles.backButton}>
          <FontAwesomeIcon icon={faAngleLeft} /> العودة
        </button>
      </div>
      <p style={styles.subtitle}>سيقوم الذكاء الاصطناعي بتمحيص وفحص الملفات فور رفعها</p>

      <div style={styles.formGrid}>
        <FileUploadBox id="qiyatas" label="شهادة القدرات" />
        <FileUploadBox id="tahsili" label="شهادة التحصيلي" />
        <FileUploadBox id="highschool" label="شهادة الثانوية العامة" />
        <FileUploadBox id="id" label="الهوية الوطنية / الإقامة" />
        <FileUploadBox id="passport" label="جواز السفر" />
        <FileUploadBox id="clearance" label="شهادة الخلو من السوابق" />
      </div>
    </div>
  );
}

function InternationalStudent({ onBack }) {
  return (
    <div style={styles.card}>
      <Logo />
      <div style={styles.topRow}>
        <h2 style={styles.formTitle}>مستندات الطالب الدولي</h2>
        <button onClick={onBack} style={styles.backButton}>
          <FontAwesomeIcon icon={faAngleLeft} /> العودة
        </button>
      </div>
      <p style={styles.subtitle}>يرجى رفع المستندات المترجمة والموثقة للفحص بالذكاء الاصطناعي</p>

      <div style={styles.formGrid}>
        <FileUploadBox id="qiyatas-int" label="شهادة القدرات (إن وجدت)" />
        <FileUploadBox id="tahsili-int" label="شهادة التحصيلي (إن وجدت)" />
        <FileUploadBox id="highschool-int" label="شهادة الثانوية العامة الموثقة" />
        <FileUploadBox id="passport-int" label="جواز السفر (ساري المفعول)" />
        <FileUploadBox id="clearance-int" label="شهادة الخلو من السوابق" />
      </div>
    </div>
  );
}

export default function App() {
  const [studentType, setStudentType] = useState(null);

  return (
    <>
      <style>{responsiveCSS}</style>
      <div style={styles.container}>
        <div style={styles.wrapper}>
          {studentType === null && <Main onSelectType={setStudentType} />}
          {studentType === 'resident' && <ResidentStudent onBack={() => setStudentType(null)} />}
          {studentType === 'international' && <InternationalStudent onBack={() => setStudentType(null)} />}
        </div>
      </div>
    </>
  );
}

const aramColors = {
  teal: '#1A7F84',
  gold: '#C9A75A',
  goldLight: '#FBF8F0',
  tealLight: '#E8F2F3',
  danger: '#ef4444',
  dangerText: '#b91c1c'
};

const styles = {
  colors: aramColors,
  container: { 
    minHeight: '100vh', 
    backgroundColor: '#f3f4f6', 
    display: 'flex', 
    alignItems: 'center', 
    justifyContent: 'center', 
    padding: '12px', 
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', 
    direction: 'rtl', 
    boxSizing: 'border-box' 
  },
  wrapper: { width: '100%', maxWidth: '850px', margin: '0 auto' },
  card: { 
    backgroundColor: '#ffffff', 
    borderRadius: '16px', 
    padding: 'clamp(16px, 4vw, 36px)', 
    boxShadow: '0 8px 20px -5px rgba(0, 0, 0, 0.06)', 
    width: '100%', 
    boxSizing: 'border-box' 
  },
  logoContainer: { textAlign: 'center', marginBottom: '16px' },
  logoImage: { height: 'clamp(50px, 8vw, 75px)', maxWidth: '100%', objectFit: 'contain', borderRadius: '12px' },
  headerGroup: { textAlign: 'center', marginBottom: '24px' },
  title: { fontSize: 'clamp(20px, 4vw, 28px)', fontWeight: '700', color: aramColors.teal, margin: '0 0 8px 0', lineHeight: 1.3 },
  formTitle: { fontSize: 'clamp(18px, 3.5vw, 24px)', fontWeight: '600', color: aramColors.teal, margin: 0 },
  subtitle: { fontSize: 'clamp(13px, 2.5vw, 16px)', color: '#6b7280', margin: 0, lineHeight: 1.4 },
  buttonGrid: { display: 'grid', gap: '12px' },
  primaryButton: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: '14px', 
    padding: '16px 20px', 
    backgroundColor: aramColors.tealLight, 
    border: `2px solid ${aramColors.teal}`, 
    borderRadius: '14px', 
    cursor: 'pointer', 
    textAlign: 'right', 
    transition: 'transform 0.1s ease, background-color 0.2s' 
  },
  secondaryButton: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: '14px', 
    padding: '16px 20px', 
    backgroundColor: aramColors.goldLight, 
    border: `2px solid ${aramColors.gold}`, 
    borderRadius: '14px', 
    cursor: 'pointer', 
    textAlign: 'right', 
    transition: 'transform 0.1s ease, background-color 0.2s' 
  },
  icon: { fontSize: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  buttonTitle: { fontSize: '16px', fontWeight: '700', color: '#111827' },
  buttonSub: { fontSize: '13px', color: '#6b7280', marginTop: '2px' },
  topRow: { 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: '12px', 
    borderBottom: '1px solid #eee', 
    paddingBottom: '12px', 
    marginTop: '6px', 
    gap: '8px' 
  },
  backButton: { 
    background: 'none', 
    border: 'none', 
    color: aramColors.teal, 
    fontSize: 'clamp(15px, 3vw, 18px)', 
    cursor: 'pointer', 
    fontWeight: '700', 
    display: 'flex', 
    alignItems: 'center', 
    gap: '6px', 
    padding: '4px 8px',
    borderRadius: '8px'
  },
  formGrid: { 
    display: 'grid', 
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', 
    gap: '14px', 
    marginTop: '20px', 
    marginBottom: '16px' 
  },
  fileCard: { display: 'flex', flexDirection: 'column' },
  fileLabel: { display: 'flex', flexDirection: 'column', gap: '6px', cursor: 'pointer', width: '100%' },
  fileLabelText: { fontSize: '14px', fontWeight: '600', color: '#374151' },
  dropZone: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: '10px', 
    padding: '12px 14px', 
    border: '2px dashed #d1d5db', 
    borderRadius: '10px', 
    transition: 'all 0.2s', 
    minHeight: '56px', 
    boxSizing: 'border-box' 
  },
  fileNameText: { 
    color: '#4b5563', 
    fontSize: '14px', 
    width: '100%', 
    overflow: 'hidden', 
    textOverflow: 'ellipsis', 
    whiteSpace: 'nowrap',
    display: 'block'
  },
  videoLink: { 
    marginTop: '6px', 
    fontSize: '12px', 
    color: aramColors.teal, 
    fontWeight: '600', 
    textDecoration: 'none', 
    display: 'inline-block', 
    wordBreak: 'break-word',
    lineHeight: 1.3
  }
};

const responsiveCSS = `
  * {
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
  }
  body {
    margin: 0;
    padding: 0;
  }
  button:active {
    transform: scale(0.98);
  }
  @media (max-width: 480px) {
    .fileCard {
      margin-bottom: 4px;
    }
  }
`;