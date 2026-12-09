import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  UploadCloud,
  CheckCircle2,
  XCircle,
  Lock,
  EyeOff,
  Sparkles,
  MapPin,
  Clock,
  Loader2,
  X,
  FileCheck2,
} from 'lucide-react';
import { CROPS, contributeResearchData } from '../../services/api';
import {
  validateLeafImage,
  stripExifAndAnonymizeImage,
  fileToThumbnailDataUrl,
  formatArabicDateTime,
  inferArabicRegion,
  MIN_IMAGE_WIDTH,
  MIN_IMAGE_HEIGHT,
} from '../../utils/imageValidation';

export default function ResearchUploadModal({
  isModal = false,
  isOpen = true,
  onClose,
  prefill = null,
  onSuccess,
}) {
  const [cropType, setCropType] = useState(prefill?.cropType || 'corn');
  const [file, setFile] = useState(prefill?.file || null);
  const [validation, setValidation] = useState(prefill?.validation || null);
  const [latitude, setLatitude] = useState(prefill?.latitude ?? 31.0409);
  const [longitude, setLongitude] = useState(prefill?.longitude ?? 31.3785);
  const [timestamp, setTimestamp] = useState(prefill?.timestamp || new Date().toISOString());

  // بنود الإقرار الإلزامية الثلاثة
  const [consentNoPii, setConsentNoPii] = useState(false);
  const [consentAnonymous, setConsentAnonymous] = useState(false);
  const [consentQuality, setConsentQuality] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (prefill) {
      if (prefill.cropType) setCropType(prefill.cropType);
      if (prefill.file) setFile(prefill.file);
      if (prefill.validation) setValidation(prefill.validation);
      if (prefill.latitude) setLatitude(prefill.latitude);
      if (prefill.longitude) setLongitude(prefill.longitude);
      if (prefill.timestamp) setTimestamp(prefill.timestamp);
    }
  }, [prefill]);

  if (isModal && !isOpen) return null;

  const handleSelectFile = async (pickedFile) => {
    if (!pickedFile) return;
    setSubmitResult(null);
    setErrorMsg('');
    const res = await validateLeafImage(pickedFile);
    setFile(pickedFile);
    setValidation(res);
    setTimestamp(new Date().toISOString());

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(Number(pos.coords.latitude.toFixed(5)));
          setLongitude(Number(pos.coords.longitude.toFixed(5)));
        },
        () => {
          // keep default coordinates if denied
        },
        { timeout: 4000 }
      );
    }
  };

  const allConsentsChecked = consentNoPii && consentAnonymous && consentQuality;
  const canSubmit = Boolean(file && validation?.valid && allConsentsChecked && !isSubmitting);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      // إزالة بيانات EXIF والاسم الأصلي للملف قبل الإرسال
      const anonymizedFile = await stripExifAndAnonymizeImage(file);
      const previewDataUrl = await fileToThumbnailDataUrl(anonymizedFile).catch(() => null);
      const response = await contributeResearchData({
        file: anonymizedFile,
        cropType,
        latitude,
        longitude,
        timestamp,
        dimensions: `${validation.width} × ${validation.height} بكسل`,
        previewDataUrl,
      });

      setSubmitResult(response);
      setConsentNoPii(false);
      setConsentAnonymous(false);
      setConsentQuality(false);
      if (onSuccess) onSuccess(response);
    } catch (err) {
      setErrorMsg(err?.message || 'تعذر إرسال المساهمة البحثية حالياً. يرجى المحاولة مجدداً.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const innerContent = (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex items-start justify-between gap-4 rounded-2xl border border-emerald-900/10 bg-[#D8F3DC]/45 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1B4332] text-[#D8F3DC]">
            <EyeOff className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#1B4332]">
              المساهمة في الأبحاث العلمية (مجهولة الهوية تماماً)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#2D6A4F]">
              تساعد صورك الميدانية الباحثين على تطوير نماذج أكثر دقة لاكتشاف أمراض المحاصيل. يتم حذف اسمك ومعرّف حسابك وبيانات EXIF تلقائياً قبل النشر.
            </p>
          </div>
        </div>
        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#1B4332] hover:bg-white/70"
            aria-label="إغلاق النافذة"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {submitResult ? (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#1B4332] text-[#D8F3DC]">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-extrabold text-[#1B4332]">
            شكراً لمساهمتك في البحث العلمي!
          </h3>
          <p className="mt-1.5 text-sm font-medium text-[#2D6A4F]">
            {submitResult.message_ar}
          </p>
          {submitResult.record && (
            <div className="mx-auto mt-4 flex max-w-md flex-wrap items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white p-3 text-xs">
              <span className="rounded-full bg-[#D8F3DC] px-3 py-1 font-bold text-[#1B4332]">
                الناشر: {submitResult.record.publisher}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-700" dir="ltr">
                {submitResult.record.image_hash}
              </span>
            </div>
          )}
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSubmitResult(null);
                setFile(null);
                setValidation(null);
              }}
              className="rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#1B4332]"
            >
              رفع عينة جديدة
            </button>
            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-emerald-900/20 bg-white px-5 py-2.5 text-xs font-bold text-[#1B4332]"
              >
                إغلاق
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Side: File Picker & Quality Gate */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs">
              <label className="mb-2 block text-xs font-extrabold text-[#1B4332]">
                نوع المحصول
              </label>
              <div className="mb-4 grid grid-cols-4 gap-2">
                {CROPS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCropType(c.id)}
                    className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                      cropType === c.id
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-slate-200 bg-[#F8F9FA] text-[#1B4332] hover:bg-[#D8F3DC]/40'
                    }`}
                  >
                    {c.name_ar}
                  </button>
                ))}
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-2xl border-2 border-dashed border-emerald-900/20 bg-[#F8F9FA] p-5 text-center transition hover:border-[#40916C]"
              >
                {validation?.previewUrl ? (
                  <div className="space-y-2">
                    <img
                      src={validation.previewUrl}
                      alt="عينة المساهمة البحثية"
                      className="mx-auto h-44 rounded-xl border border-slate-200 object-contain"
                    />
                    <span className="inline-block text-xs font-bold text-[#2D6A4F] underline">
                      اضغط لاختيار صورة أخرى
                    </span>
                  </div>
                ) : (
                  <div className="py-6">
                    <UploadCloud className="mx-auto mb-2 h-8 w-8 text-[#2D6A4F]" />
                    <p className="text-xs font-extrabold text-[#1B4332]">
                      اختر صورة ورقة النبات للمساهمة البحثية
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      يشترط دقة لا تقل عن {MIN_IMAGE_WIDTH}×{MIN_IMAGE_HEIGHT} بكسل بصيغة JPG أو PNG
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  className="hidden"
                  onChange={(e) => handleSelectFile(e.target.files?.[0])}
                />
              </div>

              {/* Client-side Quality Gate Checkmarks */}
              <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-[#F8F9FA] p-3.5 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-extrabold text-[#1B4332]">
                  <FileCheck2 className="h-4 w-4 text-[#2D6A4F]" />
                  <span>فحص الجودة والخصوصية التلقائي (Client-side Gate)</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">الأبعاد الدنيا (&ge; 224×224 بكسل)</span>
                  {validation ? (
                    validation.width >= MIN_IMAGE_WIDTH && validation.height >= MIN_IMAGE_HEIGHT ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {validation.width}×{validation.height}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                        <XCircle className="h-3.5 w-3.5" />
                        دقة غير كافية
                      </span>
                    )
                  ) : (
                    <span className="text-slate-400">بانتظار الصورة</span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">حجم الملف وصيغته</span>
                  {validation ? (
                    validation.valid ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {validation.fileSizeLabel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                        <XCircle className="h-3.5 w-3.5" />
                        غير مستوفٍ
                      </span>
                    )
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">إزالة بيانات EXIF وهوية المزارع</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#2D6A4F]">
                    <Lock className="h-3.5 w-3.5" />
                    مفعّل تلقائياً
                  </span>
                </div>
              </div>

              {validation?.errors?.length > 0 && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
                  {validation.errors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Strict Mandatory Privacy Checklist & Metadata */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#1B4332]">
                <ShieldCheck className="h-5 w-5 text-[#2D6A4F]" />
                <span>بوابة الخصوصية والموافقة الإلزامية قبل الرفع</span>
              </div>
              <p className="mb-4 text-xs text-slate-500">
                لا يمكن تفعيل زر الرفع قبل التحقق من جودة الصورة والموافقة الصريحة على البنود الثلاثة التالية:
              </p>

              <div className="space-y-3">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-emerald-900/15 bg-[#F8F9FA] p-3.5 transition hover:bg-[#D8F3DC]/30">
                  <input
                    type="checkbox"
                    checked={consentNoPii}
                    onChange={(e) => setConsentNoPii(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-emerald-700 text-[#1B4332] focus:ring-[#2D6A4F]"
                  />
                  <span className="text-xs font-bold leading-relaxed text-[#1B4332]">
                    أؤكد أن الصورة تحتوي على أوراق النبات فقط ولا تظهر فيها أي وجوه أو أشخاص أو معلومات شخصية.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-emerald-900/15 bg-[#F8F9FA] p-3.5 transition hover:bg-[#D8F3DC]/30">
                  <input
                    type="checkbox"
                    checked={consentAnonymous}
                    onChange={(e) => setConsentAnonymous(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-emerald-700 text-[#1B4332] focus:ring-[#2D6A4F]"
                  />
                  <span className="text-xs font-bold leading-relaxed text-[#1B4332]">
                    أوافق على مشاركة الصورة وبيانات الموقع الجغرافي والتوقيت بشكل مجهول الهوية تماماً لأغراض البحث العلمي.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-emerald-900/15 bg-[#F8F9FA] p-3.5 transition hover:bg-[#D8F3DC]/30">
                  <input
                    type="checkbox"
                    checked={consentQuality}
                    onChange={(e) => setConsentQuality(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-emerald-700 text-[#1B4332] focus:ring-[#2D6A4F]"
                  />
                  <span className="text-xs font-bold leading-relaxed text-[#1B4332]">
                    الصورة واضحة وذات إضاءة جيدة وتستوفي معايير الجودة المطلوبة.
                  </span>
                </label>
              </div>

              {/* Anonymized Metadata Preview */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#EDF1CE]/40 p-3 text-[11px]">
                <div className="flex items-center gap-1.5 text-[#1B4332]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                  <span className="truncate font-bold">
                    {inferArabicRegion(latitude, longitude)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[#1B4332]">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                  <span className="truncate font-bold">{formatArabicDateTime(timestamp)}</span>
                </div>
                <div className="col-span-2 flex items-center gap-1.5 font-extrabold text-[#2D6A4F]">
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>الهوية المُرسلة للسجل العام: مُساهم مجهول (بدون اسم أو معرّف)</span>
                </div>
              </div>

              {errorMsg && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-5 py-3.5 text-sm font-extrabold text-white transition hover:bg-[#2D6A4F] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>جاري تجريد البيانات والرفع الآمن...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-[#D8F3DC]" />
                    <span>مشاركة العينة بشكل مجهول للبحث العلمي</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );

  if (!isModal) {
    return innerContent;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-[#F8F9FA] p-5 shadow-2xl sm:p-6">
        {innerContent}
      </div>
    </div>
  );
}
