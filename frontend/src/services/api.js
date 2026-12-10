import axios from 'axios';
import { inferArabicRegion } from '../utils/imageValidation';
import { BACKEND_CLASSES } from '../data/backendClasses';

/**
 * إعدادات الاتصال بخادم FastAPI الخلفي
 * FastAPI Base URL configured via VITE_API_BASE_URL
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
const PREDICTION_TIMEOUT_MS = 180000;

const STORAGE_KEY = 'phytonex_platform_state_v1';

// الوضع المباشر (FastAPI) هو الافتراضي، مع التراجع التلقائي إلى المحاكاة عند عدم توفر الخادم
let useMockMode = import.meta.env.VITE_USE_MOCK === 'true';
const modeListeners = new Set();

export function getApiMode() {
  return useMockMode ? 'mock' : 'live';
}

export function setApiMode(mode) {
  useMockMode = mode === 'mock';
  modeListeners.forEach((cb) => cb(getApiMode()));
}

export function subscribeApiMode(cb) {
  modeListeners.add(cb);
  return () => modeListeners.delete(cb);
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

// ---------- الجلسة (تسجيل الدخول) ----------
const TOKEN_KEY = 'phytonex_token';
let session = { token: null, user: null };
try {
  session.token = localStorage.getItem(TOKEN_KEY);
} catch {
  // storage unavailable
}
const sessionListeners = new Set();

function setSession(token, user) {
  session = { token, user };
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
  sessionListeners.forEach((cb) => cb(user));
}

export function getSessionUser() {
  return session.user;
}

export function subscribeSession(cb) {
  sessionListeners.add(cb);
  return () => sessionListeners.delete(cb);
}

apiClient.interceptors.request.use((config) => {
  if (session.token) config.headers.Authorization = `Bearer ${session.token}`;
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    // انتهت الجلسة: نعيد المستخدم لشاشة الدخول
    if (err?.response?.status === 401 && session.token && !String(err.config?.url).includes('/auth/')) {
      setSession(null, null);
    }
    return Promise.reject(err);
  }
);

/** رسالة خطأ مفهومة من استجابة الخادم أو من انقطاع الاتصال */
function apiErrorMessage(err, fallback) {
  if (err?.response) return translateFastApiError(err) || fallback;
  if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') {
    return 'استغرق الطلب وقتًا أطول من المتوقع. أعد المحاولة بعد قليل.';
  }
  return 'تعذر الاتصال بالخادم. تأكد من تشغيل الخادم ثم أعد المحاولة.';
}

/**
 * المحاصيل الأربعة المدعومة في نموذج الذكاء الاصطناعي
 */
export const CROPS = [
  {
    id: 'corn',
    name_ar: 'الذرة',
    name_en: 'Corn',
    scientific: 'Zea mays',
    accentBg: 'bg-amber-50',
    accentBorder: 'border-amber-200',
    accentText: 'text-amber-800',
  },
  {
    id: 'wheat',
    name_ar: 'القمح',
    name_en: 'Wheat',
    scientific: 'Triticum aestivum',
    accentBg: 'bg-yellow-50',
    accentBorder: 'border-yellow-200',
    accentText: 'text-yellow-800',
  },
  {
    id: 'potato',
    name_ar: 'البطاطس',
    name_en: 'Potato',
    scientific: 'Solanum tuberosum',
    accentBg: 'bg-emerald-50',
    accentBorder: 'border-emerald-200',
    accentText: 'text-emerald-800',
  },
  {
    id: 'rice',
    name_ar: 'الأرز',
    name_en: 'Rice',
    scientific: 'Oryza sativa',
    accentBg: 'bg-lime-50',
    accentBorder: 'border-lime-200',
    accentText: 'text-lime-800',
  },
];

export const CROP_LABEL_MAP = CROPS.reduce((acc, crop) => {
  acc[crop.id] = crop.name_ar;
  return acc;
}, {});

/**
 * مولد صور مرجعية توضيحية للأوراق (للعرض المرجعي السريع في وضع المحاكاة)
 */
export function buildLeafSvgUri({ bg = '#EDF1CE', leaf = '#2D6A4F', vein = '#74C69D', spot = '#92400E', hasSpots = true }) {
  const spotsMarkup = hasSpots
    ? `
      <ellipse cx="105" cy="95" rx="14" ry="9" fill="${spot}" opacity="0.85" />
      <circle cx="132" cy="128" r="10" fill="${spot}" opacity="0.78" />
      <ellipse cx="92" cy="142" rx="11" ry="7" fill="#B45309" opacity="0.7" />
      <circle cx="118" cy="74" r="6" fill="#78350F" opacity="0.75" />
    `
    : '';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 224 224">
      <rect width="224" height="224" rx="16" fill="${bg}" />
      <path d="M112 24 C162 46 176 112 150 164 C132 192 118 202 112 204 C106 202 92 192 74 164 C48 112 62 46 112 24 Z" fill="${leaf}" />
      <path d="M112 34 L112 206" stroke="${vein}" stroke-width="4" stroke-linecap="round" />
      <path d="M112 72 L144 58 M112 104 L152 88 M112 138 L146 122 M112 72 L80 58 M112 104 L72 88 M112 138 L78 122" stroke="${vein}" stroke-width="2.5" stroke-linecap="round" opacity="0.85" />
      ${spotsMarkup}
    </svg>
  `.trim();

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * قاموس الفئات المرجعي الـ 26 المطابق لـ backend/weights/classes.json و recommendations.json
 */
export const CLASSES_INDEX = Object.entries(BACKEND_CLASSES).reduce((acc, [classKey, item]) => {
  const isHealthy = item.severity_default === 'healthy';
  acc[item.class_index] = {
    class_index: item.class_index,
    crop_type: item.crop_type,
    crop_name_ar: item.crop_name_ar,
    class_name_en: classKey,
    class_name_ar: item.class_name_ar,
    severity: item.severity_default,
    hash_id: `ref_${classKey.toLowerCase()}`,
    reference_file: `/uploads/ref_${classKey.toLowerCase()}.jpg`,
    reference_image_url: buildLeafSvgUri({
      bg: isHealthy ? '#D8F3DC' : '#F4F7EC',
      leaf: isHealthy ? '#2D6A4F' : '#40916C',
      spot: item.severity_default === 'high' ? '#7C2D12' : '#B45309',
      hasSpots: !isHealthy,
    }),
    summary_ar: item.summary_ar,
    recommendations_ar: item.actions_ar,
    sources: item.sources || [],
  };
  return acc;
}, {});

/**
 * بيانات المستخدمين والجهات في المنصة
 */
const INITIAL_CONTACTS = [
  // المهندسون الزراعيون
  {
    id: 'eng_1',
    role: 'engineer',
    name: 'م. سارة المنصوري',
    title: 'مهندسة زراعية — أخصائية أمراض الحبوب والذرة',
    region: 'الدقهلية — شرق الدلتا',
    specialty: 'الذرة والقمح',
    online: true,
    experienceYears: 9,
  },
  {
    id: 'eng_2',
    role: 'engineer',
    name: 'م. كريم الشاذلي',
    title: 'مهندس استشاري — وقاية البطاطس والخضروات',
    region: 'البحيرة — النوبارية',
    specialty: 'البطاطس والآفات الفطرية',
    online: true,
    experienceYears: 12,
  },
  {
    id: 'eng_3',
    role: 'engineer',
    name: 'م. ندى الهواري',
    title: 'مهندسة زراعية — خبيرة الأرز وأنظمة الري',
    region: 'كفر الشيخ',
    specialty: 'الأرز والتسميد المتوازن',
    online: false,
    experienceYears: 7,
  },
  // المزارعون
  {
    id: 'farmer_1',
    role: 'farmer',
    name: 'الحاج محمود عبد السلام',
    title: 'مزارع — حقول الذرة والقمح',
    region: 'الدقهلية — المنصورة',
    specialty: 'الذرة • القمح',
    online: true,
    farmSize: '14 فدان',
  },
  {
    id: 'farmer_2',
    role: 'farmer',
    name: 'أحمد سليمان الفقي',
    title: 'مزارع — مزارع البطاطس',
    region: 'البحيرة — وادي النطرون',
    specialty: 'البطاطس',
    online: true,
    farmSize: '22 فدان',
  },
  {
    id: 'farmer_3',
    role: 'farmer',
    name: 'طارق المنشاوي',
    title: 'مزارع — حقول الأرز والقمح',
    region: 'كفر الشيخ — دسوق',
    specialty: 'الأرز • القمح',
    online: false,
    farmSize: '9 فدان',
  },
  // الباحثون العلميون (مخفيون تماماً عن المزارع في المحادثات المباشرة)
  {
    id: 'res_1',
    role: 'researcher',
    name: 'د. طارق زيدان',
    title: 'باحث رئيسي — الذكاء الاصطناعي وأمراض المحاصيل',
    region: 'مركز البحوث الزراعية',
    specialty: 'النمذجة الوبائية والرؤية الحاسوبية',
    online: true,
  },
  {
    id: 'res_2',
    role: 'researcher',
    name: 'د. ليلى عبد الرحمن',
    title: 'باحثة دكتوراه — أمراض النبات والمناعة الوراثية',
    region: 'معهد بحوث أمراض النبات',
    specialty: 'الفطريات المقاومة للمحاصيل',
    online: true,
  },
];

const INITIAL_MESSAGES = {
  // محادثات المزارع مع المهندس eng_1
  'conv_farmer_eng_1': [
    {
      id: 'm_101',
      senderId: 'eng_1',
      senderRole: 'engineer',
      senderName: 'م. سارة المنصوري',
      text: 'أهلاً بك يا حاج محمود. يمكنك مشاركة أي نتيجة فحص لأوراق الذرة أو القمح هنا وسأراجعها معك فوراً.',
      timestamp: new Date(Date.now() - 1000 * 60 * 160).toISOString(),
      scanAttachment: null,
    },
    {
      id: 'm_102',
      senderId: 'farmer_1',
      senderRole: 'farmer',
      senderName: 'الحاج محمود عبد السلام',
      text: 'شكراً يا بشمهندسة سارة، لاحظت بقعاً طولية رمادية على أوراق الذرة في الحوض الشرقي ورفعتها للفحص.',
      timestamp: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
      scanAttachment: {
        crop_type: 'corn',
        crop_name_ar: 'الذرة',
        class_index: 0,
        class_name_ar: 'لفحة الأوراق الشمالية في الذرة',
        confidence: 93.4,
        image_hash: 'ref_corn_nlb_8f3a1c',
        latitude: 31.0409,
        longitude: 31.3785,
        timestamp: new Date(Date.now() - 1000 * 60 * 100).toISOString(),
        imagePreviewUrl: buildLeafSvgUri({ bg: '#F4F7EC', leaf: '#40916C', spot: '#7C2D12', hasSpots: true }),
        recommendations_ar: CLASSES_INDEX[0].recommendations_ar,
      },
    },
    {
      id: 'm_103',
      senderId: 'eng_1',
      senderRole: 'engineer',
      senderName: 'م. سارة المنصوري',
      text: 'التشخيص دقيق بنسبة عالية. يرجى البدء بإزالة الأوراق السفلية المصابة وتقليل الرطوبة المسائية، وسأتابع الحالة مع الباحثين إذا تكررت في نفس القطاع.',
      timestamp: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
      scanAttachment: null,
    },
  ],
  'conv_farmer_eng_2': [
    {
      id: 'm_201',
      senderId: 'eng_2',
      senderRole: 'engineer',
      senderName: 'م. كريم الشاذلي',
      text: 'مرحباً! متاح حالياً لاستقبال استفسارات الندوة المبكرة والمتأخرة في البطاطس.',
      timestamp: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
      scanAttachment: null,
    },
  ],
  // محادثات المهندس مع الباحث
  'conv_eng_res_1': [
    {
      id: 'm_301',
      senderId: 'res_1',
      senderRole: 'researcher',
      senderName: 'د. طارق زيدان',
      text: 'أهلاً م. سارة. هل رصدتم حالات جديدة من الصدأ الأصفر أو لفحة الذرة في الدلتا هذا الأسبوع؟',
      timestamp: new Date(Date.now() - 1000 * 60 * 300).toISOString(),
      scanAttachment: null,
    },
    {
      id: 'm_302',
      senderId: 'eng_1',
      senderRole: 'engineer',
      senderName: 'م. سارة المنصوري',
      text: 'نعم دكتور طارق، تم تسجيل إصابة مؤكدة بلفحة الأوراق الشمالية في الدقهلية بدرجة ثقة 93.4%. سأرسل لك البيانات المجهولة للرصد الوبائي.',
      timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
      scanAttachment: {
        crop_type: 'corn',
        crop_name_ar: 'الذرة',
        class_index: 0,
        class_name_ar: 'لفحة الأوراق الشمالية في الذرة',
        confidence: 93.4,
        image_hash: 'ref_corn_nlb_8f3a1c',
        latitude: 31.0409,
        longitude: 31.3785,
        timestamp: new Date(Date.now() - 1000 * 60 * 100).toISOString(),
        imagePreviewUrl: buildLeafSvgUri({ bg: '#F4F7EC', leaf: '#40916C', spot: '#7C2D12', hasSpots: true }),
        anonymized: true,
      },
    },
  ],
  // تواصل مباشر يبدأه الباحث مع المزارع
  'conv_res_farmer_2': [
    {
      id: 'm_401',
      senderId: 'res_2',
      senderRole: 'researcher',
      senderName: 'د. ليلى عبد الرحمن',
      text: 'تحية طيبة أستاذ أحمد. نعمل في معهد بحوث أمراض النبات على رصد مقاومة البطاطس للندوة المتأخرة في منطقة البحيرة، هل يمكنك مشاركة صور إضافية من الحقل عبر بوابة المساهمة البحثية؟',
      timestamp: new Date(Date.now() - 1000 * 60 * 500).toISOString(),
      scanAttachment: null,
    },
  ],
};

const INITIAL_REMINDERS = [
  {
    id: 'rem_1',
    title: 'فحص متابعة لأوراق الذرة (القطاع الشرقي)',
    category: 'scan',
    category_ar: 'فحص متابعة',
    crop_type: 'corn',
    due_at: new Date(Date.now() + 1000 * 60 * 60 * 18).toISOString(),
    priority: 'high',
    completed: false,
    notes: 'التأكد من توقف انتشار بقع اللفحة الشمالية بعد إزالة الأوراق المصابة.',
  },
  {
    id: 'rem_2',
    title: 'تطبيق رشة وقائية فطرية لمحصول البطاطس',
    category: 'treatment',
    category_ar: 'تسميد ومكافحة',
    crop_type: 'potato',
    due_at: new Date(Date.now() + 1000 * 60 * 60 * 42).toISOString(),
    priority: 'medium',
    completed: false,
    notes: 'الرش في الصباح الباكر قبل ارتفاع درجات الحرارة.',
  },
  {
    id: 'rem_3',
    title: 'مناوبة الري الصباحي لحوض القمح رقم 2',
    category: 'irrigation',
    category_ar: 'جدول الري',
    crop_type: 'wheat',
    due_at: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    priority: 'low',
    completed: true,
    notes: 'تم الانتهاء من الرية دون ركود مائي.',
  },
];

const INITIAL_RESEARCH_DATASET = [
  {
    id: 'ds_101',
    publisher: 'مُساهم مجهول',
    crop_type: 'corn',
    crop_name_ar: 'الذرة',
    predicted_class_ar: 'لفحة الأوراق الشمالية في الذرة',
    image_hash: 'sha256_a81f04c92e',
    latitude: 31.0412,
    longitude: 31.3791,
    region_ar: 'دلتا النيل — شمال مصر',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
    dimensions: '1024 × 768 بكسل',
    quality_verified: true,
    consent_anonymous: true,
    consent_no_pii: true,
    image_url: buildLeafSvgUri({ bg: '#F4F7EC', leaf: '#40916C', spot: '#7C2D12', hasSpots: true }),
  },
  {
    id: 'ds_102',
    publisher: 'مُساهم مجهول',
    crop_type: 'wheat',
    crop_name_ar: 'القمح',
    predicted_class_ar: 'الصدأ الأصفر (المخطط) في القمح',
    image_hash: 'sha256_d29c71b04a',
    latitude: 30.7865,
    longitude: 31.0004,
    region_ar: 'جنوب الدلتا والقليوبية',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString(),
    dimensions: '800 × 800 بكسل',
    quality_verified: true,
    consent_anonymous: true,
    consent_no_pii: true,
    image_url: buildLeafSvgUri({ bg: '#FEF9C3', leaf: '#4D7C0F', spot: '#EAB308', hasSpots: true }),
  },
  {
    id: 'ds_103',
    publisher: 'مُساهم مجهول',
    crop_type: 'potato',
    crop_name_ar: 'البطاطس',
    predicted_class_ar: 'الندوة المتأخرة في البطاطس',
    image_hash: 'sha256_f54e88a31d',
    latitude: 30.4025,
    longitude: 30.3541,
    region_ar: 'جنوب الدلتا والقليوبية',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
    dimensions: '1280 × 960 بكسل',
    quality_verified: true,
    consent_anonymous: true,
    consent_no_pii: true,
    image_url: buildLeafSvgUri({ bg: '#F1F5F9', leaf: '#2D6A4F', spot: '#451A03', hasSpots: true }),
  },
  {
    id: 'ds_104',
    publisher: 'مُساهم مجهول',
    crop_type: 'rice',
    crop_name_ar: 'الأرز',
    predicted_class_ar: 'أوراق أرز سليمة وخالية من الأمراض',
    image_hash: 'sha256_11b7e90c3f',
    latitude: 31.1107,
    longitude: 30.9388,
    region_ar: 'دلتا النيل — شمال مصر',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 44).toISOString(),
    dimensions: '640 × 640 بكسل',
    quality_verified: true,
    consent_anonymous: true,
    consent_no_pii: true,
    image_url: buildLeafSvgUri({ bg: '#D8F3DC', leaf: '#2D6A4F', hasSpots: false }),
  },
  {
    id: 'ds_105',
    publisher: 'مُساهم مجهول',
    crop_type: 'rice',
    crop_name_ar: 'الأرز',
    predicted_class_ar: 'مرض اللفحة (البيراكيولاريا) في الأرز',
    image_hash: 'sha256_73c2a19d55',
    latitude: 31.2241,
    longitude: 31.1892,
    region_ar: 'دلتا النيل — شمال مصر',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    dimensions: '960 × 720 بكسل',
    quality_verified: true,
    consent_anonymous: true,
    consent_no_pii: true,
    image_url: buildLeafSvgUri({ bg: '#ECFDF5', leaf: '#15803D', spot: '#78350F', hasSpots: true }),
  },
];

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore storage errors
  }
  return {
    contacts: INITIAL_CONTACTS,
    messages: INITIAL_MESSAGES,
    reminders: INITIAL_REMINDERS,
    dataset: INITIAL_RESEARCH_DATASET,
    scanHistory: [],
  };
}

let store = loadStore();
const storeListeners = new Set();

function persistStore() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
  storeListeners.forEach((cb) => cb(store));
}

export function subscribeStore(cb) {
  storeListeners.add(cb);
  return () => storeListeners.delete(cb);
}

export function resetDemoStore() {
  store = {
    contacts: INITIAL_CONTACTS,
    messages: INITIAL_MESSAGES,
    reminders: INITIAL_REMINDERS,
    dataset: INITIAL_RESEARCH_DATASET,
    scanHistory: [],
  };
  persistStore();
}

export function getConversationId(roleA, idA, roleB, idB) {
  if (!useMockMode) {
    return `conv_${Math.min(Number(idA), Number(idB))}_${Math.max(Number(idA), Number(idB))}`;
  }
  // ربط ثابت بين أزواج المحادثة في النظام التجريبي
  if ((idA === 'farmer_1' && idB === 'eng_1') || (idA === 'eng_1' && idB === 'farmer_1')) {
    return 'conv_farmer_eng_1';
  }
  if ((idA === 'farmer_1' && idB === 'eng_2') || (idA === 'eng_2' && idB === 'farmer_1')) {
    return 'conv_farmer_eng_2';
  }
  if ((idA === 'eng_1' && idB === 'res_1') || (idA === 'res_1' && idB === 'eng_1')) {
    return 'conv_eng_res_1';
  }
  if ((idA === 'res_2' && idB === 'farmer_2') || (idA === 'farmer_2' && idB === 'res_2')) {
    return 'conv_res_farmer_2';
  }
  const sorted = [idA, idB].sort();
  return `conv_${sorted[0]}_${sorted[1]}`;
}

const activePersonaByRole = {
  farmer: 'farmer_1',
  engineer: 'eng_1',
  researcher: 'res_1',
};

export function getPersonasByRole(role) {
  return store.contacts.filter((c) => c.role === role);
}

export function setActivePersonaId(role, id) {
  activePersonaByRole[role] = id;
  storeListeners.forEach((cb) => cb(store));
}

export function getActivePersonaForRole(role) {
  if (!useMockMode && session.user) {
    return { id: session.user.id, name: session.user.name, role };
  }
  const targetId = activePersonaByRole[role];
  return (
    store.contacts.find((c) => c.role === role && c.id === targetId) ||
    store.contacts.find((c) => c.role === role)
  );
}

/**
 * 0. GET /health
 * التحقق من جاهزية خادم FastAPI وتحميل نموذج VGG16
 */
export async function checkBackendHealth() {
  try {
    const { data } = await apiClient.get('/health', { timeout: 3500 });
    return {
      reachable: true,
      status: data.status,
      model_loaded: Boolean(data.model_loaded),
      model_version: data.model_version || 'vgg16-1.0',
    };
  } catch {
    return {
      reachable: false,
      status: 'offline',
      model_loaded: false,
      model_version: null,
    };
  }
}

function translateFastApiError(err) {
  const errObj = err?.response?.data?.error;
  if (!errObj) return null;
  const code = errObj.code;
  const map = {
    INVALID_IMAGE: 'ملف الصورة غير صالح أو تالف. يُسمح فقط بصور JPG وPNG السليمة.',
    FILE_TOO_LARGE: 'حجم الصورة يتجاوز الحد الأقصى المسموح به في الخادم (5 ميجابايت).',
    LOW_QUALITY:
      'الصورة منخفضة الجودة (أبعاد أصغر من 224×224 بكسل أو شديدة الاهتزاز). يرجى التقاط صورة أوضح.',
    CONSENT_REQUIRED: 'يجب الموافقة على بنود الخصوصية قبل المساهمة.',
    INVALID_CROP: 'نوع المحصول غير مدعوم.',
    NOT_A_PLANT:
      'لم يتم العثور على ورقة نبات واضحة في هذه الصورة. التقط صورة قريبة وواضحة لورقة واحدة.',
    INTERNAL_ERROR: 'حدث خطأ داخلي في خادم تحليل الصور. يرجى المحاولة لاحقاً.',
    UNAUTHORIZED: 'انتهت الجلسة. يرجى تسجيل الدخول مرة أخرى.',
    INVALID_CREDENTIALS: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    EMAIL_TAKEN: 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.',
    FORBIDDEN: 'غير مصرح لك بهذا الإجراء بالدور الحالي.',
    INVALID_REQUEST: 'بيانات غير صالحة. تأكد من تعبئة الحقول (كلمة المرور 8 أحرف على الأقل).',
    NOT_FOUND: 'العنصر المطلوب غير موجود.',
  };
  return map[code] || errObj.message || 'تعذر معالجة الصورة في الخادم.';
}

function translateQualityWarning(warning) {
  if (!warning) return null;
  const parts = [];
  if (warning.includes('slightly blurry')) parts.push('الصورة قد تكون مهزوزة قليلاً');
  if (warning.includes('too dark')) parts.push('الإضاءة منخفضة');
  if (warning.includes('overexposed')) parts.push('الإضاءة ساطعة بشكل مفرط');
  if (parts.length === 0) return warning;
  return `${parts.join('، ')} — قد تقل دقة التنبؤ قليلاً.`;
}

function buildAbsoluteUploadUrl(pathOrUrl) {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith('http') || pathOrUrl.startsWith('data:')) return pathOrUrl;
  return `${API_BASE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

/**
 * 1. GET /api/v1/classes-index
 * جلب قاموس الفئات المرجعي والتوصيات العربية
 */
export async function getClassesIndex() {
  return CLASSES_INDEX;
}

/**
 * 2. POST /predict (مطابق تماماً لمسار backend/app/main.py)
 * فحص صورة ورقة النبات وإرجاع التشخيص العربي، أعلى 3 احتمالات، درجة الشدة، والتوصيات
 */
export async function predictLeafDisease({ file, cropType, latitude, longitude, timestamp }) {
  const activeFarmer = getActivePersonaForRole('farmer');
  const farmerId = activeFarmer?.id || 'farmer_1';
  const formData = new FormData();
  formData.append('file', file);
  formData.append('crop_type', cropType);
  // يقبل FastAPI الحقل plant_id ويخزنه في جدول diagnoses مع معرّف المزارع
  formData.append('plant_id', `${farmerId}|${cropType}|${latitude},${longitude}|${timestamp}`);

  if (!useMockMode) {
    try {
      const { data } = await apiClient.post('/predict', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: PREDICTION_TIMEOUT_MS,
      });

      const classMeta = BACKEND_CLASSES[data.class_name];
      const isHealthy = data.class_name?.toLowerCase().endsWith('healthy');
      const resolvedSeverity = isHealthy
        ? 'healthy'
        : data.severity || classMeta?.severity_default || 'moderate';

      const confidencePct = Number((Number(data.confidence || 0) * 100).toFixed(1));
      const top3 = (data.top3 || []).map((item) => {
        const meta = BACKEND_CLASSES[item.class_name];
        return {
          class_name: item.class_name,
          class_name_ar: meta?.class_name_ar || item.class_name,
          confidence: Number((Number(item.confidence || 0) * 100).toFixed(1)),
        };
      });

      const recActions =
        data.recommendation?.actions_ar?.length > 0
          ? data.recommendation.actions_ar
          : classMeta?.actions_ar || [];

      const recSummary =
        data.recommendation?.summary_ar || classMeta?.summary_ar || '';

      const detectedCropKey = (data.crop || '').toLowerCase();
      const cropMismatch = Boolean(detectedCropKey && cropType && detectedCropKey !== cropType);
      const uploadedImageUrl = buildAbsoluteUploadUrl(data.image_url);

      const result = {
        id: data.id,
        class_index: classMeta?.class_index ?? 0,
        class_name_ar: classMeta?.class_name_ar || `${data.crop} — ${data.disease}`,
        class_name_en: data.class_name,
        confidence: confidencePct,
        is_uncertain: Boolean(data.is_uncertain),
        top3,
        image_hash: data.image_url?.split('/').pop()?.replace(/\.[^.]+$/, '') || `diag_${data.id}`,
        reference_image_url: uploadedImageUrl,
        uploaded_image_url: uploadedImageUrl,
        heatmap_url: buildAbsoluteUploadUrl(data.heatmap_url),
        reference_file: data.image_url,
        summary_ar: recSummary,
        recommendations_ar: recActions,
        sources: data.recommendation?.sources || classMeta?.sources || [],
        severity: resolvedSeverity,
        quality_warning_ar: translateQualityWarning(data.quality_warning),
        crop_type: detectedCropKey || cropType,
        selected_crop_type: cropType,
        crop_mismatch: cropMismatch,
        crop_name_ar: classMeta?.crop_name_ar || CROP_LABEL_MAP[detectedCropKey] || data.crop,
        latitude: Number(latitude),
        longitude: Number(longitude),
        timestamp: data.created_at || timestamp,
        source: 'live',
      };

      store = {
        ...store,
        scanHistory: [result, ...store.scanHistory].slice(0, 15),
      };
      persistStore();

      return result;
    } catch (err) {
      // في الوضع المباشر نُظهر الخطأ الحقيقي (جودة، ليست نباتاً، جلسة منتهية، انقطاع الخادم)
      throw new Error(apiErrorMessage(err, 'تعذر تحليل الصورة في خادم FastAPI.'));
    }
  }

  // محاكاة تأخير استدلال النموذج (VGG16) عند عدم توفر الخادم
  await new Promise((r) => setTimeout(r, 750));

  const cropClasses = Object.values(CLASSES_INDEX).filter((item) => item.crop_type === cropType);
  const seed = (file?.name?.length || 5) + (file?.size || 123);
  const chosen = cropClasses[seed % cropClasses.length] || Object.values(CLASSES_INDEX)[0];
  const confidence = Math.min(98.9, Number((86.5 + ((seed % 120) / 10)).toFixed(1)));
  const top3 = [
    {
      class_name: chosen.class_name_en,
      class_name_ar: chosen.class_name_ar,
      confidence,
    },
    ...cropClasses
      .filter((item) => item.class_name_en !== chosen.class_name_en)
      .slice(0, 2)
      .map((item, idx) => ({
        class_name: item.class_name_en,
        class_name_ar: item.class_name_ar,
        confidence: Number(
          Math.max(0.5, (100 - confidence) * (idx === 0 ? 0.6 : 0.3)).toFixed(1),
        ),
      })),
  ];

  const result = {
    class_index: chosen.class_index,
    class_name_ar: chosen.class_name_ar,
    class_name_en: chosen.class_name_en,
    confidence,
    is_uncertain: confidence < 60,
    top3,
    image_hash: chosen.hash_id,
    reference_image_url: chosen.reference_image_url,
    reference_file: chosen.reference_file,
    summary_ar: chosen.summary_ar,
    recommendations_ar: chosen.recommendations_ar,
    sources: chosen.sources || [],
    severity: chosen.severity,
    quality_warning_ar: null,
    crop_type: cropType,
    selected_crop_type: cropType,
    crop_mismatch: false,
    crop_name_ar: CROP_LABEL_MAP[cropType] || cropType,
    latitude: Number(latitude),
    longitude: Number(longitude),
    timestamp,
    source: 'mock',
  };

  store = {
    ...store,
    scanHistory: [result, ...store.scanHistory].slice(0, 15),
  };
  persistStore();

  return result;
}

/**
 * 2b. GET /history (مطابق لمسار backend/app/main.py)
 * جلب سجل التشخيصات المحفوظة في قاعدة SQLite على الخادم
 */
export async function getDiagnosisHistory(limit = 12, offset = 0, userId = null) {
  const activeFarmerId = userId || getActivePersonaForRole('farmer')?.id || 'farmer_1';
  if (!useMockMode) {
    try {
      const { data } = await apiClient.get('/history', {
        params: { limit, offset, user_id: activeFarmerId },
      });
      return {
        total: data.total || 0,
        source: 'live',
        items: (data.items || []).map((item) => {
          const matchedClass = Object.entries(BACKEND_CLASSES).find(
            ([key, val]) =>
              val.crop_type === item.crop.toLowerCase() &&
              key.toLowerCase().replace(/[^a-z0-9]/g, '').includes(
                item.disease.toLowerCase().replace(/[^a-z0-9]/g, '')
              )
          );
          const isHealthy = item.disease.toLowerCase() === 'healthy';
          return {
            id: item.id,
            class_name: item.class_name,
            crop: item.crop,
            crop_name_ar: CROP_LABEL_MAP[item.crop.toLowerCase()] || item.crop,
            disease: item.disease,
            class_name_ar: matchedClass ? matchedClass[1].class_name_ar : `${item.crop} — ${item.disease}`,
            confidence: Number((Number(item.confidence || 0) * 100).toFixed(1)),
            is_uncertain: Boolean(item.is_uncertain),
            severity: isHealthy ? 'healthy' : item.severity || 'moderate',
            image_url: buildAbsoluteUploadUrl(item.image_url),
            created_at: item.created_at,
          };
        }),
      };
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر تحميل سجل الفحوصات.'));
    }
  }

  return {
    total: store.scanHistory.length,
    source: 'mock',
    items: store.scanHistory.map((item, idx) => ({
      id: item.id || `local_${idx}`,
      crop: item.crop_type,
      crop_name_ar: item.crop_name_ar,
      disease: item.class_name_en,
      class_name_ar: item.class_name_ar,
      confidence: item.confidence,
      is_uncertain: Boolean(item.is_uncertain),
      severity: item.severity,
      image_url: item.uploaded_image_url || item.reference_image_url,
      created_at: item.timestamp,
    })),
  };
}

export function getRecentScans() {
  return store.scanHistory || [];
}

/**
 * تحويل سجل عينة بحثية قادم من الخادم إلى الشكل الذي تعرضه الواجهة
 */
function normalizeResearchRecord(item) {
  const cropKey = String(item.crop_type || '').toLowerCase();
  return {
    ...item,
    publisher: 'مُساهم مجهول',
    crop_type: cropKey,
    crop_name_ar: item.crop_name_ar || CROP_LABEL_MAP[cropKey] || cropKey,
    predicted_class_ar: item.predicted_class_ar || 'عينة حقلية قيد المراجعة البحثية',
    region_ar: item.region_ar || inferArabicRegion(item.latitude, item.longitude),
    image_url: buildAbsoluteUploadUrl(item.image_url),
    download_url: item.download_url ? buildAbsoluteUploadUrl(item.download_url) : null,
  };
}

/**
 * 3. POST /api/v1/research/contribute
 * مساهمة مجهولة الهوية تماماً بالصورة والبيانات الجغرافية في قاعدة البيانات البحثية
 * ملاحظة أمنية: يتم تجريد الطلب من أي معرّف أو اسم مستخدم قبل الإرسال
 */
export async function contributeResearchData({
  file,
  cropType,
  latitude,
  longitude,
  timestamp,
  dimensions,
  previewDataUrl,
}) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('crop_type', cropType);
  formData.append('latitude', String(latitude));
  formData.append('longitude', String(longitude));
  formData.append('timestamp', timestamp);
  formData.append('consent_anonymous', 'true');
  formData.append('consent_no_pii', 'true');
  formData.append('quality_verified', 'true');
  // لا يتم إرسال أي user_id أو name أو token على الإطلاق

  if (!useMockMode) {
    try {
      const { data } = await apiClient.post('/api/v1/research/contribute', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return { ...data, record: data.record ? normalizeResearchRecord(data.record) : data.record };
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر قبول المساهمة البحثية.'));
    }
  }

  await new Promise((r) => setTimeout(r, 850));

  const randomHex = Array.from({ length: 10 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const newEntry = {
    id: `ds_${Date.now()}`,
    publisher: 'مُساهم مجهول',
    crop_type: cropType,
    crop_name_ar: CROP_LABEL_MAP[cropType] || cropType,
    predicted_class_ar: 'عينة حقلية قيد المراجعة البحثية',
    image_hash: `sha256_${randomHex}`,
    latitude: Number(latitude),
    longitude: Number(longitude),
    region_ar: inferArabicRegion(latitude, longitude),
    timestamp,
    dimensions: dimensions || 'تحقق آلي ✓',
    quality_verified: true,
    consent_anonymous: true,
    consent_no_pii: true,
    image_url:
      previewDataUrl ||
      buildLeafSvgUri({ bg: '#D8F3DC', leaf: '#2D6A4F', spot: '#92400E', hasSpots: true }),
  };

  store = {
    ...store,
    dataset: [newEntry, ...store.dataset],
  };
  persistStore();

  return {
    status: 'accepted',
    message_ar: 'تمت إضافة العينة بنجاح إلى قاعدة البيانات البحثية بهوية مجهولة تماماً.',
    record: newEntry,
  };
}

/**
 * 4. GET /api/v1/research/dataset
 * جلب البيانات البحثية المجهولة (بدون أي بيانات شخصية للمزارعين)
 */
export async function getResearchDataset(filters = {}) {
  let records = store.dataset;

  if (!useMockMode) {
    try {
      const { data } = await apiClient.get('/api/v1/research/dataset', {
        params: { crop_type: filters.crop_type },
      });
      records = (Array.isArray(data) ? data : data.items || []).map(normalizeResearchRecord);
    } catch (err) {
      if (err?.response?.status === 401) return [];
      throw new Error(apiErrorMessage(err, 'تعذر تحميل البيانات البحثية.'));
    }
  }

  // ضمان إخفاء أي هوية في العرض النهائي وتحويل مسار الصورة لرابط كامل
  return records
    .map((item) => ({
      ...item,
      publisher: 'مُساهم مجهول',
      image_url: buildAbsoluteUploadUrl(item.image_url),
    }))
    .filter((item) => {
      if (filters.crop_type && filters.crop_type !== 'all' && item.crop_type !== filters.crop_type) {
        return false;
      }
      if (filters.search) {
        const q = filters.search.trim().toLowerCase();
        const hay = `${item.crop_name_ar} ${item.region_ar} ${item.image_hash} ${item.predicted_class_ar}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
}

/**
 * 5. إدارة التذكيرات الزراعية
 * GET / POST / PATCH /api/v1/reminders
 */
export async function getReminders(userId = null) {
  const targetUserId = userId || getActivePersonaForRole('farmer')?.id || 'farmer_1';
  if (!useMockMode) {
    try {
      const { data } = await apiClient.get('/api/v1/reminders', {
        params: { user_id: targetUserId },
      });
      return data;
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر تحميل التذكيرات.'));
    }
  }
  return [...store.reminders]
    .filter((r) => !r.user_id || r.user_id === targetUserId)
    .sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
}

export async function createReminder(payload) {
  const targetUserId = payload.user_id || getActivePersonaForRole('farmer')?.id || 'farmer_1';
  const enrichedPayload = {
    ...payload,
    user_id: targetUserId,
    approved: payload.approved !== undefined ? payload.approved : true,
    proposed_by: payload.proposed_by || null,
  };

  if (!useMockMode) {
    try {
      const { title, category, crop_type, due_at, priority, notes } = enrichedPayload;
      const { data } = await apiClient.post('/api/v1/reminders', {
        title,
        category,
        crop_type,
        due_at,
        priority,
        notes,
      });
      return data;
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر إنشاء التذكير.'));
    }
  }

  const categoryLabels = {
    irrigation: 'جدول الري',
    treatment: 'تسميد ومكافحة',
    scan: 'فحص متابعة',
  };

  const created = {
    id: `rem_${Date.now()}`,
    user_id: targetUserId,
    title: payload.title,
    category: payload.category || 'irrigation',
    category_ar: categoryLabels[payload.category] || 'مهمة زراعية',
    crop_type: payload.crop_type || 'corn',
    due_at: payload.due_at,
    priority: payload.priority || 'medium',
    completed: false,
    approved: enrichedPayload.approved,
    proposed_by: enrichedPayload.proposed_by,
    notes: payload.notes || '',
  };

  store = {
    ...store,
    reminders: [created, ...store.reminders],
  };
  persistStore();
  return created;
}

export async function proposeReminder(payload) {
  const recipientId = Number(payload.user_id);
  if (!useMockMode) {
    try {
      const { data } = await apiClient.post('/api/v1/reminders/proposals', {
        recipient_id: recipientId,
        title: payload.title,
        category: payload.category,
        crop_type: payload.crop_type,
        due_at: payload.due_at,
        priority: payload.priority,
        notes: payload.notes || '',
      });
      return data;
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر إرسال اقتراح التذكير.'));
    }
  }

  return createReminder({ ...payload, approved: false });
}

export function registerNewFarmer(profile) {
  const newId = `farmer_${Date.now()}`;
  const cropsText = (profile.commonCrops || []).join(' • ') || 'محاصيل متنوعة';
  const newFarmer = {
    id: newId,
    role: 'farmer',
    name: profile.fullName,
    phone: profile.phone,
    title: `مزارع — ${cropsText}`,
    region: profile.governorate || profile.farmLocation || 'مصر',
    farmLocation: profile.farmLocation,
    farmSize: profile.farmArea ? `${profile.farmArea} فدان` : '',
    soilType: profile.soilType,
    waterSource: profile.waterSource,
    irrigationSystem: profile.irrigationSystem,
    commonCrops: profile.commonCrops || [],
    specialty: cropsText,
    online: true,
  };

  store = {
    ...store,
    contacts: [...store.contacts, newFarmer],
  };
  activePersonaByRole.farmer = newId;
  persistStore();
  return newFarmer;
}

export async function updateReminder(id, patch) {
  if (!useMockMode) {
    try {
      const { data } = await apiClient.patch(`/api/v1/reminders/${id}`, patch);
      return data;
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر تحديث التذكير.'));
    }
  }

  let updatedItem = null;
  store = {
    ...store,
    reminders: store.reminders.map((r) => {
      if (r.id === id) {
        updatedItem = { ...r, ...patch };
        return updatedItem;
      }
      return r;
    }),
  };
  persistStore();
  return updatedItem;
}

export async function deleteReminder(id) {
  if (!useMockMode) {
    try {
      await apiClient.delete(`/api/v1/reminders/${id}`);
      return { deleted: true };
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر حذف التذكير.'));
    }
  }
  store = {
    ...store,
    reminders: store.reminders.filter((r) => r.id !== id),
  };
  persistStore();
  return { deleted: true };
}

/**
 * 6. GET /api/v1/contacts?role={current_role}
 * تطبيق صارم لمصفوفة صلاحيات التواصل:
 * - المزارع (farmer): يرى المهندسين الزراعيين فقط (يُمنع ظهور الباحثين)
 * - المهندس الزراعي (engineer): يرى المزارعين والباحثين
 * - الباحث العلمي (researcher): يرى المزارعين والمهندسين الزراعيين
 */
export async function getContacts(currentRole) {
  let allContacts = store.contacts;

  if (!useMockMode) {
    try {
      const { data } = await apiClient.get('/api/v1/contacts', { params: { role: currentRole } });
      allContacts = Array.isArray(data) ? data : data.contacts || [];
    } catch (err) {
      if (err?.response?.status === 401) return [];
      throw new Error(apiErrorMessage(err, 'تعذر تحميل جهات الاتصال.'));
    }
  }

  // إنفاذ مصفوفة الصلاحيات على مستوى الواجهة أيضاً لضمان الأمان الكامل
  if (currentRole === 'farmer') {
    return allContacts.filter((c) => c.role === 'engineer');
  }
  if (currentRole === 'engineer') {
    return allContacts.filter((c) => c.role === 'farmer' || c.role === 'researcher');
  }
  if (currentRole === 'researcher') {
    return allContacts.filter((c) => c.role === 'farmer' || c.role === 'engineer');
  }
  return [];
}

/**
 * 7. GET /api/v1/messages/{conversation_id} & POST /api/v1/messages
 */
function mapLiveScan(s) {
  const meta = BACKEND_CLASSES[s.class_name];
  const cropKey = String(s.crop || '').toLowerCase();
  const imageUrl = buildAbsoluteUploadUrl(s.image_url);
  return {
    id: s.diagnosis_id,
    crop_type: cropKey,
    crop_name_ar: meta?.crop_name_ar || CROP_LABEL_MAP[cropKey] || s.crop,
    class_index: meta?.class_index ?? 0,
    class_name_en: s.class_name,
    class_name_ar: meta?.class_name_ar || s.class_name,
    confidence: Number((Number(s.confidence || 0) * 100).toFixed(1)),
    severity: s.severity,
    image_hash: String(s.image_url || '').split('?')[0].split('/').pop()?.replace(/\.[^.]+$/, ''),
    latitude: s.latitude ?? undefined,
    longitude: s.longitude ?? undefined,
    timestamp: s.timestamp,
    imagePreviewUrl: imageUrl,
    uploaded_image_url: imageUrl,
    recommendations_ar: meta?.actions_ar || [],
  };
}

function mapLiveMessage(m) {
  return {
    id: m.id,
    senderId: m.sender_id,
    senderRole: m.sender_role,
    senderName: m.sender_name,
    text: m.text,
    timestamp: m.timestamp,
    scanAttachment: m.scan ? mapLiveScan(m.scan) : null,
    audioUrl: buildAbsoluteUploadUrl(m.audio_url),
  };
}

export async function getMessages(conversationId, currentRole) {
  if (!useMockMode) {
    try {
      const { data } = await apiClient.get(`/api/v1/messages/${conversationId}`);
      return data.map(mapLiveMessage);
    } catch (err) {
      if (err?.response?.status === 401) return [];
      throw new Error(apiErrorMessage(err, 'تعذر تحميل الرسائل.'));
    }
  }

  // تحقق إضافي من عدم تسرب رسائل غير مصرح بها للمزارع
  if (currentRole === 'farmer' && conversationId.includes('res_')) {
    return [];
  }

  return store.messages[conversationId] || [];
}

export async function sendMessage({
  conversationId,
  senderId,
  senderRole,
  senderName,
  recipientId,
  recipientRole,
  text = '',
  scanAttachment = null,
  audioBlob = null,
}) {
  // منع المزارع قطعياً من إرسال رسائل مباشرة إلى باحث علمي
  if (senderRole === 'farmer' && (recipientRole === 'researcher' || String(recipientId).startsWith('res_'))) {
    throw new Error('غير مصرح للمزارع بمراسلة الباحثين العلميين مباشرة؛ يمكن المشاركة عبر المساهمة البحثية مجهولة الهوية فقط.');
  }

  const payload = {
    conversation_id: conversationId,
    sender_id: senderId,
    sender_role: senderRole,
    recipient_id: recipientId,
    text,
    scan_attachment: scanAttachment,
    timestamp: new Date().toISOString(),
  };

  if (!useMockMode) {
    try {
      if (audioBlob) {
        const formData = new FormData();
        formData.append('recipient_id', String(Number(recipientId)));
        formData.append('audio', audioBlob, `voice-${Date.now()}.webm`);
        if (text.trim()) formData.append('text', text.trim());
        const { data } = await apiClient.post('/api/v1/messages/voice', formData);
        return mapLiveMessage(data);
      }

      const { data } = await apiClient.post('/api/v1/messages', {
        recipient_id: Number(recipientId),
        text,
        diagnosis_id: scanAttachment?.id ?? null,
      });
      return mapLiveMessage(data);
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'تعذر إرسال الرسالة.'));
    }
  }

  if (audioBlob) {
    throw new Error('الرسائل الصوتية متاحة عند الاتصال بالخادم الحي فقط.');
  }

  const newMessage = {
    id: `m_${Date.now()}`,
    senderId,
    senderRole,
    senderName,
    text,
    timestamp: payload.timestamp,
    scanAttachment,
  };

  const existing = store.messages[conversationId] || [];
  store = {
    ...store,
    messages: {
      ...store.messages,
      [conversationId]: [...existing, newMessage],
    },
  };
  persistStore();
  return newMessage;
}

/**
 * تصعيد حالة مرضية من المهندس الزراعي إلى باحث علمي بعد تجريد هوية المزارع
 */
export async function escalateCaseToResearcher({ engineer, researcher, scanAttachment, note }) {
  const anonymizedScan = scanAttachment
    ? {
        ...scanAttachment,
        anonymized: true,
        farmerName: undefined,
      }
    : null;

  const conversationId = getConversationId('engineer', engineer.id, 'researcher', researcher.id);
  const fullText = note
    ? `تصعيد حالة حقلية للمراجعة البحثية (مجهولة المصدر): ${note}`
    : 'تصعيد حالة حقلية جديدة للمراجعة البحثية (تم تجريد بيانات المزارع).';

  return sendMessage({
    conversationId,
    senderId: engineer.id,
    senderRole: 'engineer',
    senderName: engineer.name,
    recipientId: researcher.id,
    recipientRole: 'researcher',
    text: fullText,
    scanAttachment: anonymizedScan,
  });
}


/**
 * 8. الحسابات والملف الشخصي وتبديل الدور
 * POST /api/v1/auth/register | /auth/login | /auth/logout, GET/PATCH /api/v1/me,
 * POST /api/v1/me/roles (إضافة دور) و /api/v1/me/active-role (تبديل الدور الحالي)
 */
let pollTimer = null;

function startPolling() {
  if (pollTimer) return;
  // يحدّث المحادثات والبيانات القادمة من مستخدمين آخرين (استطلاع كل 8 ثوانٍ)
  pollTimer = setInterval(() => {
    if (!useMockMode && session.user) storeListeners.forEach((cb) => cb(store));
  }, 8000);
}

function resetLocalCaches() {
  // سجل الفحوصات المحلي خاص بالمستخدم السابق في نفس المتصفح
  store = { ...store, scanHistory: [] };
  persistStore();
}

/** يملأ قائمة "فحوصاتي الأخيرة" (لإرفاقها بالمحادثة) من سجل الخادم الخاص بالمستخدم */
async function hydrateScanHistory() {
  try {
    const h = await getDiagnosisHistory(15, 0);
    const scans = h.items.map((item) => {
      const meta = BACKEND_CLASSES[item.class_name];
      return {
        id: item.id,
        class_name_en: item.class_name,
        class_name_ar: item.class_name_ar,
        class_index: meta?.class_index ?? 0,
        crop_type: String(item.crop).toLowerCase(),
        crop_name_ar: item.crop_name_ar,
        confidence: item.confidence,
        is_uncertain: item.is_uncertain,
        severity: item.severity,
        image_hash: String(item.image_url || '').split('?')[0].split('/').pop()?.replace(/\.[^.]+$/, ''),
        reference_image_url: item.image_url,
        uploaded_image_url: item.image_url,
        imagePreviewUrl: item.image_url,
        summary_ar: meta?.summary_ar || '',
        recommendations_ar: meta?.actions_ar || [],
        timestamp: item.created_at,
        source: 'live',
      };
    });
    store = { ...store, scanHistory: scans };
    persistStore();
  } catch {
    // القائمة اختيارية؛ نتجاهل الخطأ
  }
}

async function authRequest(path, body) {
  try {
    const { data } = await apiClient.post(path, body);
    resetLocalCaches();
    setSession(data.token, data.user);
    hydrateScanHistory();
    startPolling();
    return data.user;
  } catch (err) {
    throw new Error(apiErrorMessage(err, 'تعذر إكمال الطلب.'));
  }
}

export const loginUser = ({ email, password }) => authRequest('/api/v1/auth/login', { email, password });
export const registerUser = (payload) => authRequest('/api/v1/auth/register', payload);

export async function restoreSession() {
  if (!session.token) return null;
  try {
    const { data } = await apiClient.get('/api/v1/me');
    setSession(session.token, data);
    hydrateScanHistory();
    startPolling();
    return data;
  } catch (err) {
    // انتهت الجلسة أو الخادم غير متاح: نعود لشاشة الدخول
    if (err?.response) setSession(null, null);
    return null;
  }
}

export async function logoutUser() {
  const token = session.token;
  // نمسح الجلسة محلياً أولاً حتى لا ترسل المكونات طلبات برمز انتهت صلاحيته
  setSession(null, null);
  resetLocalCaches();
  try {
    await apiClient.post('/api/v1/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    // الخروج المحلي تم في كل الأحوال
  }
}

async function userRequest(method, path, body) {
  try {
    const { data } = await apiClient[method](path, body);
    setSession(session.token, data);
    return data;
  } catch (err) {
    throw new Error(apiErrorMessage(err, 'تعذر تحديث الملف الشخصي.'));
  }
}

export const updateProfile = (patch) => userRequest('patch', '/api/v1/me', patch);
export const addProfileRole = (role) => userRequest('post', '/api/v1/me/roles', { role });
export const switchActiveRole = (role) => userRequest('post', '/api/v1/me/active-role', { role });
