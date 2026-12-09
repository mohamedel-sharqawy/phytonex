/**
 * أدوات التحقق من جودة الصور وحماية الخصوصية (إزالة بيانات EXIF)
 * Client-side resolution, clarity, and privacy helper for PhytoNex
 */

export const MIN_IMAGE_WIDTH = 224;
export const MIN_IMAGE_HEIGHT = 224;
export const MIN_FILE_SIZE_BYTES = 5 * 1024; // 5 KB
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (matches FastAPI MAX_FILE_SIZE)
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png'];

/**
 * تنسيق حجم الملف باللغة العربية
 */
export function formatFileSizeAr(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ميجابايت`;
}

/**
 * تنسيق التاريخ والوقت بصيغة عربية واضحة
 */
export function formatArabicDateTime(isoString) {
  if (!isoString) return 'غير محدد';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'تاريخ غير صالح';
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * تحديد المنطقة الزراعية التقريبية بناءً على الإحداثيات
 */
export function inferArabicRegion(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (Number.isNaN(nLat) || Number.isNaN(nLng)) return 'موقع زراعي مسجل';
  if (nLat >= 30.8 && nLng >= 30.2 && nLng <= 32.0) return 'دلتا النيل — شمال مصر';
  if (nLat >= 29.8 && nLat < 30.8 && nLng >= 30.5 && nLng <= 31.8) return 'جنوب الدلتا والقليوبية';
  if (nLat >= 27.0 && nLat < 29.8) return 'مصر الوسطى والمنيا';
  if (nLat >= 22.0 && nLat < 27.0) return 'صعيد مصر الزراعي';
  if (nLat >= 24.0 && nLng >= 42.0) return 'المناطق الزراعية — المملكة العربية السعودية';
  if (nLat >= 31.0 && nLng >= 34.5 && nLng <= 37.0) return 'الأغوار والمرتفعات — بلاد الشام';
  return `منطقة زراعية (${nLat.toFixed(2)}°، ${nLng.toFixed(2)}°)`;
}

/**
 * حساب مقياس الإضاءة والوضوح عبر Canvas
 */
function analyzeCanvasQuality(img) {
  const sampleSize = 112;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { brightness: 128, sharpnessScore: 50, isTooDark: false, isOverexposed: false, isBlurry: false };
  }

  ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  const gray = new Float32Array(sampleSize * sampleSize);
  let brightnessSum = 0;

  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = lum;
    brightnessSum += lum;
  }

  const brightness = brightnessSum / gray.length;

  // تباين لابلاسيان مبسط لقياس الحدة/الوضوح
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < sampleSize - 1; y += 1) {
    for (let x = 1; x < sampleSize - 1; x += 1) {
      const idx = y * sampleSize + x;
      const lap =
        gray[idx - sampleSize] +
        gray[idx + sampleSize] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count += 1;
    }
  }

  const mean = lapSum / (count || 1);
  const variance = lapSqSum / (count || 1) - mean * mean;
  const sharpnessScore = Math.min(100, Math.round(Math.sqrt(Math.max(0, variance)) * 2.2));

  return {
    brightness: Math.round(brightness),
    sharpnessScore,
    isTooDark: brightness < 35,
    isOverexposed: brightness > 235,
    isBlurry: sharpnessScore < 12,
  };
}

/**
 * التحقق الشامل من ملف الصورة قبل الرفع للذكاء الاصطناعي أو قاعدة البيانات البحثية
 */
export function validateLeafImage(file) {
  return new Promise((resolve) => {
    const errors = [];
    const warnings = [];

    if (!file) {
      resolve({
        valid: false,
        errors: ['يرجى اختيار صورة لورقة النبات أولاً.'],
        warnings: [],
        width: 0,
        height: 0,
        fileSizeBytes: 0,
        fileSizeLabel: '0 بايت',
        qualityMetrics: null,
        previewUrl: null,
      });
      return;
    }

    const lowerName = (file.name || '').toLowerCase();
    const hasValidExtension = ALLOWED_IMAGE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(file.type);

    if (!hasValidMime && !hasValidExtension) {
      errors.push('صيغة الملف غير مدعومة. الصيغ المقبولة هي JPG و JPEG و PNG فقط.');
    }

    if (file.size < MIN_FILE_SIZE_BYTES) {
      errors.push('حجم الصورة صغير جداً وقد تكون تالفة أو منخفضة الدقة.');
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      errors.push('حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميجابايت).');
    }

    const previewUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;

      if (width < MIN_IMAGE_WIDTH || height < MIN_IMAGE_HEIGHT) {
        errors.push(
          `أبعاد الصورة (${width} × ${height} بكسل) أقل من الحد الأدنى المطلوب (${MIN_IMAGE_WIDTH} × ${MIN_IMAGE_HEIGHT} بكسل).`
        );
      }

      const qualityMetrics = analyzeCanvasQuality(img);

      if (qualityMetrics.isTooDark) {
        warnings.push('الإضاءة منخفضة جداً؛ يُفضل إعادة التصوير في ضوء نهاري أفضل.');
      } else if (qualityMetrics.isOverexposed) {
        warnings.push('الإضاءة ساطعة بشكل مفرط؛ حاول تجنب الانعكاس المباشر للشمس.');
      }

      if (qualityMetrics.isBlurry) {
        warnings.push('قد تكون الصورة مهزوزة قليلاً؛ تأكد من ثبات الكاميرا ووضوح تفاصيل الورقة.');
      }

      resolve({
        valid: errors.length === 0,
        errors,
        warnings,
        width,
        height,
        fileSizeBytes: file.size,
        fileSizeLabel: formatFileSizeAr(file.size),
        qualityMetrics,
        previewUrl,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      resolve({
        valid: false,
        errors: ['تعذر قراءة ملف الصورة. تأكد من أن الملف سليم وبصيغة صورة صحيحة.'],
        warnings: [],
        width: 0,
        height: 0,
        fileSizeBytes: file.size,
        fileSizeLabel: formatFileSizeAr(file.size),
        qualityMetrics: null,
        previewUrl: null,
      });
    };

    img.src = previewUrl;
  });
}

/**
 * إعادة ترميز الصورة عبر Canvas لإزالة كافة بيانات EXIF الحساسة (موديل الهاتف، الرقم التسلسلي، أو أي وسوم مخفية)
 * مع إرجاع ملف مجهول الاسم جاهز للإرسال البحثي
 */
export function stripExifAndAnonymizeImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const ext = outputMime === 'image/png' ? 'png' : 'jpg';
        const randomHash = Math.random().toString(36).slice(2, 10);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              reject(new Error('فشل تجهيز الصورة منزوعة البيانات الوصفية.'));
              return;
            }
            const cleanFile = new File([blob], `anon_leaf_${randomHash}.${ext}`, {
              type: outputMime,
              lastModified: Date.now(),
            });
            resolve(cleanFile);
          },
          outputMime,
          0.92
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذر تحميل الصورة لإزالة بيانات EXIF.'));
    };

    img.src = objectUrl;
  });
}

/**
 * ينتج صورة مصغّرة بصيغة data URL (قابلة للحفظ في localStorage).
 * روابط blob: تنتهي عند تحديث الصفحة، لذلك لا يجوز تخزينها.
 */
export function fileToThumbnailDataUrl(file, maxSide = 800, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذر قراءة الصورة.'));
    };
    img.src = objectUrl;
  });
}

/**
 * تنزيل صورة (data: أو blob: أو رابط الخادم) كملف على جهاز المستخدم.
 */
export async function downloadImage(url, baseName = 'phytonex_sample') {
  if (!url) throw new Error('لا يوجد رابط للصورة.');
  let blob;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    blob = await res.blob();
  } catch {
    // تعذر الجلب (مثلاً CORS): نفتح الرابط في تبويب جديد كحل بديل
    window.open(url, '_blank', 'noopener');
    return;
  }
  const extMap = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/svg+xml': 'svg', 'image/webp': 'webp' };
  const ext = extMap[blob.type] || 'jpg';
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = `${baseName}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
