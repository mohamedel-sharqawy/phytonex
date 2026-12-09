import axios from 'axios';
import { inferArabicRegion } from '../utils/imageValidation';

/**
 * إعدادات الاتصال بخادم FastAPI الخلفي
 * FastAPI Base URL configured via VITE_API_BASE_URL
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const STORAGE_KEY = 'phytonex_platform_state_v1';

let useMockMode = (import.meta.env.VITE_USE_MOCK ?? 'true') !== 'false';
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
function buildLeafSvgUri({ bg = '#EDF1CE', leaf = '#2D6A4F', vein = '#74C69D', spot = '#92400E', hasSpots = true }) {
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
 * قاموس الفئات المرجعي (classes_index) المطابق لملف التنبؤ في FastAPI ومجلد /uploads
 */
export const CLASSES_INDEX = {
  0: {
    class_index: 0,
    crop_type: 'corn',
    class_name_en: 'Corn___Northern_Leaf_Blight',
    class_name_ar: 'لفحة الأوراق الشمالية في الذرة',
    severity: 'high',
    hash_id: 'ref_corn_nlb_8f3a1c',
    reference_file: '/uploads/ref_corn_nlb_8f3a1c.png',
    reference_image_url: buildLeafSvgUri({ bg: '#F4F7EC', leaf: '#40916C', spot: '#7C2D12', hasSpots: true }),
    recommendations_ar: [
      'إزالة الأوراق السفلية المصابة بشدة وحرقها خارج الحقل للحد من انتشار الأبواغ الفطرية.',
      'تجنب الري بالرشاشات في ساعات المساء لتقليل بقاء الرطوبة على سطح الأوراق.',
      'استشارة المهندس الزراعي قبل تطبيق مبيد فطري مناسب مثل الأزاوكسيستروبين أو البروبيكونازول.',
    ],
  },
  1: {
    class_index: 1,
    crop_type: 'corn',
    class_name_en: 'Corn___Common_Rust',
    class_name_ar: 'الصدأ الشائع في الذرة',
    severity: 'moderate',
    hash_id: 'ref_corn_rust_4b92d0',
    reference_file: '/uploads/ref_corn_rust_4b92d0.png',
    reference_image_url: buildLeafSvgUri({ bg: '#FEF3C7', leaf: '#2D6A4F', spot: '#C2410C', hasSpots: true }),
    recommendations_ar: [
      'مراقبة انتشار البثرات البرتقالية على كلا سطحي الورقة خلال الأيام الخمسة القادمة.',
      'تحسين التهوية بين الخطوط وتقليل التسميد الآزوتي المفرط الذي يزيد قابلية الإصابة.',
      'التدخل بمبيد فطري وقائي في حال تجاوزت الإصابة 15% من المجموع الخضري.',
    ],
  },
  2: {
    class_index: 2,
    crop_type: 'corn',
    class_name_en: 'Corn___Cercospora_Leaf_Spot',
    class_name_ar: 'تبقع الأوراق الرمادي في الذرة',
    severity: 'moderate',
    hash_id: 'ref_corn_gls_1c77e2',
    reference_file: '/uploads/ref_corn_gls_1c77e2.png',
    reference_image_url: buildLeafSvgUri({ bg: '#EDF1CE', leaf: '#52796F', spot: '#78716C', hasSpots: true }),
    recommendations_ar: [
      'تطبيق دورة زراعية وعدم زراعة الذرة في نفس القطعة لموسمين متتاليين.',
      'التأكد من تصريف المياه الزائدة وتقليل الرطوبة الأرضية حول السيقان.',
    ],
  },
  3: {
    class_index: 3,
    crop_type: 'corn',
    class_name_en: 'Corn___Healthy',
    class_name_ar: 'أوراق ذرة سليمة وخالية من الأمراض',
    severity: 'healthy',
    hash_id: 'ref_corn_ok_90a4f1',
    reference_file: '/uploads/ref_corn_ok_90a4f1.png',
    reference_image_url: buildLeafSvgUri({ bg: '#D8F3DC', leaf: '#2D6A4F', hasSpots: false }),
    recommendations_ar: [
      'النبات في حالة صحية ممتازة؛ استمر في جدول الري والتسميد المتوازن.',
      'يُنصح بإجراء فحص دوري كل 10 أيام للاكتشاف المبكر لأي إصابات طارئة.',
    ],
  },
  4: {
    class_index: 4,
    crop_type: 'wheat',
    class_name_en: 'Wheat___Yellow_Rust',
    class_name_ar: 'الصدأ الأصفر (المخطط) في القمح',
    severity: 'high',
    hash_id: 'ref_wheat_yrust_5e21a9',
    reference_file: '/uploads/ref_wheat_yrust_5e21a9.png',
    reference_image_url: buildLeafSvgUri({ bg: '#FEF9C3', leaf: '#4D7C0F', spot: '#EAB308', hasSpots: true }),
    recommendations_ar: [
      'تُعد هذه الإصابة سريعة الانتشار؛ بادر بعزل البؤر المصابة ومراجعة المهندس الزراعي فوراً.',
      'تجنب الإفراط في مياه الري أو السماد النيتروجيني في هذه المرحلة.',
      'الاستعداد للرش العلاجي في الصباح الباكر عند سكون الرياح.',
    ],
  },
  5: {
    class_index: 5,
    crop_type: 'wheat',
    class_name_en: 'Wheat___Brown_Rust',
    class_name_ar: 'الصدأ البني (صدأ الأوراق) في القمح',
    severity: 'moderate',
    hash_id: 'ref_wheat_brust_7a10b3',
    reference_file: '/uploads/ref_wheat_brust_7a10b3.png',
    reference_image_url: buildLeafSvgUri({ bg: '#F5F5DC', leaf: '#3F6212', spot: '#9A3412', hasSpots: true }),
    recommendations_ar: [
      'فحص الحقول المجاورة للتأكد من عدم انتقال الأبواغ بالرياح.',
      'تعزيز التسميد البوتاسي لدعم مناعة الأوراق وجودة امتلاء الحبوب.',
    ],
  },
  6: {
    class_index: 6,
    crop_type: 'wheat',
    class_name_en: 'Wheat___Septoria_Leaf_Blotch',
    class_name_ar: 'تبقع الأوراق السبتوري في القمح',
    severity: 'moderate',
    hash_id: 'ref_wheat_sept_2f88c4',
    reference_file: '/uploads/ref_wheat_sept_2f88c4.png',
    reference_image_url: buildLeafSvgUri({ bg: '#ECFCCB', leaf: '#365314', spot: '#713F12', hasSpots: true }),
    recommendations_ar: [
      'تنظيف الحقل من بقايا المحصول السابق وحرثها جيداً بعد الحصاد.',
      'مراقبة الورقة العلم (Flag Leaf) بشكل خاص لأنها مسؤولة عن 70% من إنتاجية الحبوب.',
    ],
  },
  7: {
    class_index: 7,
    crop_type: 'wheat',
    class_name_en: 'Wheat___Healthy',
    class_name_ar: 'أوراق قمح سليمة وبحالة ممتازة',
    severity: 'healthy',
    hash_id: 'ref_wheat_ok_33d1e8',
    reference_file: '/uploads/ref_wheat_ok_33d1e8.png',
    reference_image_url: buildLeafSvgUri({ bg: '#D8F3DC', leaf: '#1B4332', hasSpots: false }),
    recommendations_ar: [
      'المحصول سليم ولا توجد علامات عدوى فطرية.',
      'حافظ على انتظام رية المحاياة وريات طرد السنابل دون تعطيش أو تغريق.',
    ],
  },
  8: {
    class_index: 8,
    crop_type: 'potato',
    class_name_en: 'Potato___Late_Blight',
    class_name_ar: 'الندوة المتأخرة في البطاطس',
    severity: 'high',
    hash_id: 'ref_potato_late_6d44b2',
    reference_file: '/uploads/ref_potato_late_6d44b2.png',
    reference_image_url: buildLeafSvgUri({ bg: '#F1F5F9', leaf: '#2D6A4F', spot: '#451A03', hasSpots: true }),
    recommendations_ar: [
      'تنبيه عاجل: الندوة المتأخرة قد تتلف المجموع الخضري والدرنات خلال أيام في الجو الرطب.',
      'إيقاف الري فوراً وتجفيف التربة السطحية قدر الإمكان.',
      'تواصل فوراً مع المهندس الزراعي لوصف برنامج رش وقائي وعلاجي متعاقب.',
    ],
  },
  9: {
    class_index: 9,
    crop_type: 'potato',
    class_name_en: 'Potato___Early_Blight',
    class_name_ar: 'الندوة المبكرة في البطاطس',
    severity: 'moderate',
    hash_id: 'ref_potato_early_9c12f7',
    reference_file: '/uploads/ref_potato_early_9c12f7.png',
    reference_image_url: buildLeafSvgUri({ bg: '#EDF1CE', leaf: '#40916C', spot: '#854D0E', hasSpots: true }),
    recommendations_ar: [
      'جمع الأوراق السفلية ذات الحلقات البنية الدائرية والتخلص منها.',
      'رفع كفاءة التسميد المتوازن وتجنب إجهاد النبات بالعطش.',
    ],
  },
  10: {
    class_index: 10,
    crop_type: 'potato',
    class_name_en: 'Potato___Healthy',
    class_name_ar: 'أوراق بطاطس سليمة',
    severity: 'healthy',
    hash_id: 'ref_potato_ok_0e55a1',
    reference_file: '/uploads/ref_potato_ok_0e55a1.png',
    reference_image_url: buildLeafSvgUri({ bg: '#D8F3DC', leaf: '#2D6A4F', hasSpots: false }),
    recommendations_ar: [
      'الأوراق سليمة ذات لون أخضر صحي متجانس.',
      'استمر في الترديم الجيد حول السيقان لحماية الدرنات من الإخضرار والآفات.',
    ],
  },
  11: {
    class_index: 11,
    crop_type: 'rice',
    class_name_en: 'Rice___Leaf_Blast',
    class_name_ar: 'مرض اللفحة (البيراكيولاريا) في الأرز',
    severity: 'high',
    hash_id: 'ref_rice_blast_1a90c5',
    reference_file: '/uploads/ref_rice_blast_1a90c5.png',
    reference_image_url: buildLeafSvgUri({ bg: '#ECFDF5', leaf: '#15803D', spot: '#78350F', hasSpots: true }),
    recommendations_ar: [
      'تجنب إضافة أي أسمدة آزوتية (يوريا) في الوقت الحالي حتى لا تشتد البقع المغزلية.',
      'الحفاظ على غمر مائي منتظم بارتفاع مناسب وتقليل فترات الجفاف المفاجئة.',
      'استشارة المهندس الزراعي للرش الوقائي قبل مرحلة طرد السنابل.',
    ],
  },
  12: {
    class_index: 12,
    crop_type: 'rice',
    class_name_en: 'Rice___Brown_Spot',
    class_name_ar: 'التبقع البني في الأرز',
    severity: 'moderate',
    hash_id: 'ref_rice_brown_7b31d9',
    reference_file: '/uploads/ref_rice_brown_7b31d9.png',
    reference_image_url: buildLeafSvgUri({ bg: '#F7FEE7', leaf: '#2D6A4F', spot: '#92400E', hasSpots: true }),
    recommendations_ar: [
      'يرتبط التبقع البني غالباً بنقص البوتاسيوم أو السيليكون أو سوء الصرف.',
      'فحص خصوبة التربة وضبط صرف المياه الدورية في الأحواض.',
    ],
  },
  13: {
    class_index: 13,
    crop_type: 'rice',
    class_name_en: 'Rice___Bacterial_Leaf_Blight',
    class_name_ar: 'اللفحة البكتيرية في أوراق الأرز',
    severity: 'high',
    hash_id: 'ref_rice_blb_4e08a2',
    reference_file: '/uploads/ref_rice_blb_4e08a2.png',
    reference_image_url: buildLeafSvgUri({ bg: '#FEFCE8', leaf: '#4D7C0F', spot: '#D97706', hasSpots: true }),
    recommendations_ar: [
      'تصريف المياه من الحوض المصاب مؤقتاً لمنع انتقال البكتيريا إلى الأحواض المجاورة.',
      'تطهير الأدوات الزراعية وعدم السير بين الحقول المصابة والسليمة.',
    ],
  },
  14: {
    class_index: 14,
    crop_type: 'rice',
    class_name_en: 'Rice___Healthy',
    class_name_ar: 'أوراق أرز سليمة وخالية من الأمراض',
    severity: 'healthy',
    hash_id: 'ref_rice_ok_88b2c0',
    reference_file: '/uploads/ref_rice_ok_88b2c0.png',
    reference_image_url: buildLeafSvgUri({ bg: '#D8F3DC', leaf: '#2D6A4F', hasSpots: false }),
    recommendations_ar: [
      'النبات سليم ونموه الخضري متوازن.',
      'تابع مستويات المياه في الأحواض والتخلص من الحشائش الضارة بانتظام.',
    ],
  },
};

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

export function getActivePersonaForRole(role) {
  if (role === 'farmer') return store.contacts.find((c) => c.id === 'farmer_1');
  if (role === 'engineer') return store.contacts.find((c) => c.id === 'eng_1');
  return store.contacts.find((c) => c.id === 'res_1');
}

/**
 * 1. GET /api/v1/classes-index
 * جلب قاموس الفئات المرجعي والتوصيات العربية
 */
export async function getClassesIndex() {
  if (!useMockMode) {
    try {
      const { data } = await apiClient.get('/api/v1/classes-index');
      return data;
    } catch (err) {
      console.warn('FastAPI unreachable for /classes-index, using local index fallback:', err.message);
    }
  }
  return CLASSES_INDEX;
}

/**
 * 2. POST /api/v1/predict
 * فحص صورة ورقة النبات وإرجاع التشخيص العربي ونسبة الثقة ومرجع الصورة
 */
export async function predictLeafDisease({ file, cropType, latitude, longitude, timestamp }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('crop_type', cropType);
  formData.append('latitude', String(latitude));
  formData.append('longitude', String(longitude));
  formData.append('timestamp', timestamp);

  if (!useMockMode) {
    try {
      const { data } = await apiClient.post('/api/v1/predict', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return {
        ...data,
        crop_type: cropType,
        crop_name_ar: CROP_LABEL_MAP[cropType] || cropType,
        latitude,
        longitude,
        timestamp,
        source: 'live',
      };
    } catch (err) {
      console.warn('FastAPI /api/v1/predict error, falling back to mock prediction:', err.message);
    }
  }

  // محاكاة تأخير استدلال النموذج (VGG16)
  await new Promise((r) => setTimeout(r, 950));

  const cropClasses = Object.values(CLASSES_INDEX).filter((item) => item.crop_type === cropType);
  // اختيار حتمي يعتمد على اسم وحجم الملف لنتائج متسقة وقابلة للتجربة
  const seed = (file?.name?.length || 5) + (file?.size || 123);
  const chosen = cropClasses[seed % cropClasses.length] || Object.values(CLASSES_INDEX)[0];
  const confidence = Number((86.5 + ((seed % 120) / 10)).toFixed(1));

  const result = {
    class_index: chosen.class_index,
    class_name_ar: chosen.class_name_ar,
    class_name_en: chosen.class_name_en,
    confidence: Math.min(98.9, confidence),
    image_hash: chosen.hash_id,
    reference_image_url: chosen.reference_image_url,
    reference_file: chosen.reference_file,
    recommendations_ar: chosen.recommendations_ar,
    severity: chosen.severity,
    crop_type: cropType,
    crop_name_ar: CROP_LABEL_MAP[cropType] || cropType,
    latitude: Number(latitude),
    longitude: Number(longitude),
    timestamp,
    source: 'mock',
  };

  store = {
    ...store,
    scanHistory: [result, ...store.scanHistory].slice(0, 10),
  };
  persistStore();

  return result;
}

export function getRecentScans() {
  return store.scanHistory || [];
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
      return data;
    } catch (err) {
      console.warn('FastAPI /research/contribute error, saving anonymized record locally:', err.message);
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
      const { data } = await apiClient.get('/api/v1/research/dataset', { params: filters });
      records = Array.isArray(data) ? data : data.items || [];
    } catch (err) {
      console.warn('FastAPI /research/dataset fallback:', err.message);
    }
  }

  // ضمان إخفاء أي هوية في العرض النهائي
  return records
    .map((item) => ({
      ...item,
      publisher: 'مُساهم مجهول',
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
export async function getReminders() {
  if (!useMockMode) {
    try {
      const { data } = await apiClient.get('/api/v1/reminders');
      return data;
    } catch (err) {
      console.warn('FastAPI /reminders fallback:', err.message);
    }
  }
  return [...store.reminders].sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
}

export async function createReminder(payload) {
  if (!useMockMode) {
    try {
      const { data } = await apiClient.post('/api/v1/reminders', payload);
      return data;
    } catch (err) {
      console.warn('FastAPI POST /reminders fallback:', err.message);
    }
  }

  const categoryLabels = {
    irrigation: 'جدول الري',
    treatment: 'تسميد ومكافحة',
    scan: 'فحص متابعة',
  };

  const created = {
    id: `rem_${Date.now()}`,
    title: payload.title,
    category: payload.category || 'irrigation',
    category_ar: categoryLabels[payload.category] || 'مهمة زراعية',
    crop_type: payload.crop_type || 'corn',
    due_at: payload.due_at,
    priority: payload.priority || 'medium',
    completed: false,
    notes: payload.notes || '',
  };

  store = {
    ...store,
    reminders: [created, ...store.reminders],
  };
  persistStore();
  return created;
}

export async function updateReminder(id, patch) {
  if (!useMockMode) {
    try {
      const { data } = await apiClient.patch(`/api/v1/reminders/${id}`, patch);
      return data;
    } catch (err) {
      console.warn('FastAPI PATCH /reminders fallback:', err.message);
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
      console.warn('FastAPI /contacts fallback:', err.message);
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
export async function getMessages(conversationId, currentRole) {
  if (!useMockMode) {
    try {
      const { data } = await apiClient.get(`/api/v1/messages/${conversationId}`);
      return data;
    } catch (err) {
      console.warn('FastAPI /messages fallback:', err.message);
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
  text,
  scanAttachment = null,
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
      const { data } = await apiClient.post('/api/v1/messages', payload);
      return data;
    } catch (err) {
      console.warn('FastAPI POST /messages fallback:', err.message);
    }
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
