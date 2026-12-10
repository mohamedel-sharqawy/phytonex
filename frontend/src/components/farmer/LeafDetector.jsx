import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  UploadCloud,
  MapPin,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  MessageSquareShare,
  DatabaseZap,
  Image as ImageIcon,
  Loader2,
  Navigation,
  RefreshCw,
  History,
  ExternalLink,
  BarChart3,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CROPS,
  predictLeafDisease,
  getDiagnosisHistory,
} from '../../services/api';
import {
  speakDiagnosisAndRecommendations,
  stopSpeech,
} from '../../utils/speechReader';
import {
  validateLeafImage,
  fileToThumbnailDataUrl,
  formatArabicDateTime,
  inferArabicRegion,
} from '../../utils/imageValidation';

const PRESET_LOCATIONS = [
  { label: 'الدقهلية (المنصورة)', lat: 31.0409, lng: 31.3785 },
  { label: 'البحيرة (النوبارية)', lat: 30.6695, lng: 30.0615 },
  { label: 'كفر الشيخ (دسوق)', lat: 31.1326, lng: 30.6479 },
  { label: 'المنيا (مصر الوسطى)', lat: 28.1099, lng: 30.7503 },
];

export default function LeafDetector({ onConsultEngineer, onOpenResearchModal }) {
  const [selectedCrop, setSelectedCrop] = useState('corn');
  const [selectedFile, setSelectedFile] = useState(null);
  const [validation, setValidation] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // بيانات الموقع والتوقيت التلقائية
  const [geoState, setGeoState] = useState({
    status: 'idle', // idle | locating | ready | denied
    latitude: 31.0409,
    longitude: 31.3785,
    sourceLabel: 'تقديري (لم يتم السحب بعد)',
  });
  const [capturedTimestamp, setCapturedTimestamp] = useState('');
  const [showManualPin, setShowManualPin] = useState(false);

  // حالة الفحص بالذكاء الاصطناعي وسجل الفحوصات
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const [historyData, setHistoryData] = useState({ total: 0, items: [], source: 'mock' });
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const loadHistory = async () => {
    const res = await getDiagnosisHistory(6, 0);
    setHistoryData(res);
  };

  useEffect(() => {
    loadHistory();
    return () => stopSpeech();
  }, []);

  const captureMetadata = () => {
    const nowIso = new Date().toISOString();
    setCapturedTimestamp(nowIso);

    if (!navigator.geolocation) {
      setGeoState((prev) => ({
        ...prev,
        status: 'denied',
        sourceLabel: 'المتصفح لا يدعم GPS — يرجى التحديد يدوياً',
      }));
      setShowManualPin(true);
      return;
    }

    setGeoState((prev) => ({ ...prev, status: 'locating', sourceLabel: 'جاري تحديد الموقع...' }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoState({
          status: 'ready',
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
          sourceLabel: 'إحداثيات GPS تلقائية من الجهاز',
        });
        setShowManualPin(false);
      },
      () => {
        setGeoState((prev) => ({
          ...prev,
          status: 'denied',
          sourceLabel: 'تم رفض إذن الموقع — استخدم المحدد اليدوي أدناه',
        }));
        setShowManualPin(true);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleFilePicked = async (file) => {
    if (!file) return;
    setPrediction(null);
    setSubmitError('');

    const res = await validateLeafImage(file);
    setSelectedFile(file);
    setValidation(res);
    captureMetadata();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFilePicked(file);
  };

  const handleMapClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    // إسقاط إحداثيات تقريبي على النطاق الزراعي المصري (24°..31.6° شمالاً، 29°..32.5° شرقاً)
    const lat = Number((31.6 - yRatio * 7.6).toFixed(5));
    const lng = Number((29.0 + xRatio * 3.5).toFixed(5));
    setGeoState({
      status: 'ready',
      latitude: lat,
      longitude: lng,
      sourceLabel: 'محدد يدوياً عبر الدبوس الجغرافي',
    });
  };

  const handleAnalyze = async () => {
    if (!selectedFile || !validation?.valid) return;
    setIsAnalyzing(true);
    setSubmitError('');
    try {
      const result = await predictLeafDisease({
        file: selectedFile,
        cropType: selectedCrop,
        latitude: geoState.latitude,
        longitude: geoState.longitude,
        timestamp: capturedTimestamp || new Date().toISOString(),
      });
      const persistentPreview = await fileToThumbnailDataUrl(selectedFile, 640).catch(() => null);
      const finalPred = {
        ...result,
        imagePreviewUrl: persistentPreview || validation.previewUrl,
      };
      setPrediction(finalPred);
      if (autoSpeak) {
        speakDiagnosisAndRecommendations(finalPred, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      }
      await loadHistory();
    } catch (err) {
      setSubmitError(err?.message || 'حدث خطأ أثناء تحليل الصورة. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const severityMeta = {
    healthy: {
      label: 'سليم',
      badge: 'bg-emerald-100 text-[#1B4332] border-emerald-200',
      bar: 'bg-[#40916C]',
      icon: CheckCircle2,
    },
    low: {
      label: 'إصابة خفيفة',
      badge: 'bg-lime-100 text-lime-900 border-lime-200',
      bar: 'bg-lime-600',
      icon: AlertTriangle,
    },
    moderate: {
      label: 'إصابة متوسطة',
      badge: 'bg-amber-100 text-amber-900 border-amber-200',
      bar: 'bg-amber-500',
      icon: AlertTriangle,
    },
    high: {
      label: 'إصابة حرجة — تدخل سريع',
      badge: 'bg-rose-100 text-rose-900 border-rose-200',
      bar: 'bg-rose-600',
      icon: ShieldAlert,
    },
  };

  const sev = severityMeta[prediction?.severity || 'moderate'] || severityMeta.moderate;
  const SevIcon = sev.icon;

  return (
    <div className="space-y-6">
      {/* Intro Banner */}
      <div className="rounded-2xl border border-emerald-900/10 bg-gradient-to-l from-[#1B4332] to-[#2D6A4F] p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-[#D8F3DC]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>التشخيص الفوري بأشعة الذكاء الاصطناعي</span>
            </div>
            <h2 className="text-xl font-extrabold sm:text-2xl">فحص أوراق النبات واكتشاف الأمراض</h2>
            <p className="mt-1 text-sm text-[#D8F3DC]/90">
              اختر نوع المحصول والتقط صورة واضحة للورقة المصابة للحصول على التشخيص العربي، نسبة الثقة، والتوصيات الحقلية الفورية.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-xs">
            <MapPin className="h-5 w-5 text-[#EDF1CE]" />
            <div>
              <div className="font-bold text-white">توثيق حقلي تلقائي</div>
              <div className="text-[#D8F3DC]/80">الموقع الجغرافي + التوقيت الدقيق</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left/Right Column 1: Upload & Metadata */}
        <div className="space-y-5 lg:col-span-6">
          {/* 1. Crop Selector */}
          <section className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-sm font-extrabold text-[#1B4332]">
              1. اختر المحصول المستهدف
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {CROPS.map((crop) => {
                const active = selectedCrop === crop.id;
                return (
                  <button
                    key={crop.id}
                    type="button"
                    onClick={() => setSelectedCrop(crop.id)}
                    className={`flex flex-col items-center justify-center rounded-2xl border-2 p-3 text-center transition ${
                      active
                        ? 'border-[#2D6A4F] bg-[#D8F3DC]/50 text-[#1B4332] shadow-xs'
                        : 'border-slate-200 bg-[#F8F9FA] text-slate-700 hover:border-[#40916C]/50 hover:bg-white'
                    }`}
                  >
                    <span className="text-base font-extrabold">{crop.name_ar}</span>
                    <span className="mt-0.5 text-[11px] font-medium text-[#2D6A4F]/75">
                      {crop.scientific}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Drag & Drop + Camera Capture */}
          <section className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#1B4332]">
                2. التقاط أو رفع صورة ورقة النبات
              </h3>
              <span className="text-[11px] font-semibold text-[#2D6A4F]">
                JPG / JPEG / PNG • حد أدنى 224×224 بكسل
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
                isDragging
                  ? 'border-[#2D6A4F] bg-[#D8F3DC]/40'
                  : 'border-emerald-900/20 bg-[#F8F9FA] hover:border-[#40916C]'
              }`}
            >
              {validation?.previewUrl ? (
                <div className="w-full space-y-3">
                  <div className="relative mx-auto h-56 w-full max-w-sm overflow-hidden rounded-xl border border-emerald-900/15 bg-white">
                    <img
                      src={validation.previewUrl}
                      alt="معاينة ورقة النبات"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="rounded-full bg-[#D8F3DC] px-3 py-1 font-bold text-[#1B4332]">
                      {validation.width} × {validation.height} بكسل
                    </span>
                    <span className="rounded-full bg-[#EDF1CE] px-3 py-1 font-bold text-[#1B4332]">
                      {validation.fileSizeLabel}
                    </span>
                    {validation.qualityMetrics && (
                      <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700">
                        الوضوح: {validation.qualityMetrics.sharpnessScore}%
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-4">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D8F3DC] text-[#1B4332]">
                    <UploadCloud className="h-7 w-7" />
                  </div>
                  <p className="text-sm font-bold text-[#1B4332]">
                    اسحب صورة الورقة وأفلتها هنا
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    أو استخدم الأزرار أدناه للرفع من الجهاز أو التصوير المباشر بالكاميرا
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1B4332]"
                >
                  <ImageIcon className="h-4 w-4" />
                  <span>{validation?.previewUrl ? 'تغيير الصورة' : 'اختيار صورة من الجهاز'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#2D6A4F]/30 bg-white px-4 py-2.5 text-xs font-bold text-[#1B4332] transition hover:bg-[#D8F3DC]/50"
                >
                  <Camera className="h-4 w-4 text-[#2D6A4F]" />
                  <span>التقاط بالكاميرا</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
              />
            </div>

            {/* Validation Errors & Warnings */}
            {validation?.errors?.length > 0 && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {validation.errors.map((err, i) => (
                  <p key={i} className="font-semibold">• {err}</p>
                ))}
              </div>
            )}

            {validation?.warnings?.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {validation.warnings.map((w, i) => (
                  <p key={i} className="font-semibold">تنبيه جودة: {w}</p>
                ))}
              </div>
            )}
          </section>

          {/* 3. Automatic Metadata Capture */}
          {selectedFile && (
            <section className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#1B4332]">
                  3. البيانات الوصفية الملتقطة تلقائياً
                </h3>
                <button
                  type="button"
                  onClick={() => setShowManualPin((v) => !v)}
                  className="text-xs font-bold text-[#2D6A4F] underline-offset-4 hover:underline"
                >
                  {showManualPin ? 'إخفاء المحدد اليدوي' : 'تعديل الموقع يدوياً'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-900/10 bg-[#F8F9FA] p-3">
                  <div className="mb-1 flex items-center justify-between text-xs font-bold text-[#2D6A4F]">
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      الموقع الجغرافي
                    </span>
                    <button
                      type="button"
                      onClick={captureMetadata}
                      className="inline-flex items-center gap-1 text-[11px] text-[#1B4332] hover:text-[#40916C]"
                      title="إعادة محاولة تحديد الموقع"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>تحديث</span>
                    </button>
                  </div>
                  <div className="text-xs font-extrabold text-[#1B4332]" dir="ltr">
                    {geoState.latitude}, {geoState.longitude}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    {inferArabicRegion(geoState.latitude, geoState.longitude)}
                  </div>
                  <div className="mt-0.5 text-[10px] font-semibold text-[#40916C]">
                    {geoState.sourceLabel}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-900/10 bg-[#F8F9FA] p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#2D6A4F]">
                    <Clock className="h-3.5 w-3.5" />
                    التوقيت (ISO)
                  </div>
                  <div className="text-xs font-extrabold text-[#1B4332]">
                    {formatArabicDateTime(capturedTimestamp)}
                  </div>
                  <div className="mt-1 truncate text-[10px] text-slate-500" dir="ltr">
                    {capturedTimestamp}
                  </div>
                </div>
              </div>

              {/* Fallback Manual / Pin Selector */}
              {showManualPin && (
                <div className="mt-4 space-y-3 rounded-xl border border-emerald-900/15 bg-[#EDF1CE]/35 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1B4332]">
                    <Navigation className="h-3.5 w-3.5 text-[#2D6A4F]" />
                    <span>محدد الموقع اليدوي (اضغط على الخريطة أو اختر منطقة)</span>
                  </div>

                  {/* Interactive Pin Grid */}
                  <div
                    onClick={handleMapClick}
                    className="relative h-32 w-full cursor-crosshair overflow-hidden rounded-xl border border-[#2D6A4F]/25 bg-gradient-to-br from-[#D8F3DC] via-[#EDF1CE] to-emerald-100"
                    title="انقر لتحديد موقع الحقل"
                  >
                    <div className="pointer-events-none absolute inset-0 opacity-25 [background-image:linear-gradient(to_right,#1B4332_1px,transparent_1px),linear-gradient(to_bottom,#1B4332_1px,transparent_1px)] [background-size:24px_24px]" />
                    <div className="pointer-events-none absolute right-3 top-2 rounded bg-white/80 px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                      انقر لوضع الدبوس الجغرافي
                    </div>
                    <div
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-full text-rose-600 drop-shadow"
                      style={{
                        left: `${Math.max(8, Math.min(92, ((geoState.longitude - 29.0) / 3.5) * 100))}%`,
                        top: `${Math.max(15, Math.min(92, ((31.6 - geoState.latitude) / 7.6) * 100))}%`,
                      }}
                    >
                      <MapPin className="h-7 w-7 fill-rose-500 text-white" />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_LOCATIONS.map((loc) => (
                      <button
                        key={loc.label}
                        type="button"
                        onClick={() =>
                          setGeoState({
                            status: 'ready',
                            latitude: loc.lat,
                            longitude: loc.lng,
                            sourceLabel: `منطقة محددة: ${loc.label}`,
                          })
                        }
                        className="rounded-lg border border-emerald-900/15 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B4332] hover:bg-[#D8F3DC]"
                      >
                        {loc.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] font-bold text-[#1B4332]">
                      خط العرض (Latitude)
                      <input
                        type="number"
                        step="0.0001"
                        value={geoState.latitude}
                        onChange={(e) =>
                          setGeoState((prev) => ({
                            ...prev,
                            latitude: Number(e.target.value),
                            sourceLabel: 'إدخال يدوي',
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        dir="ltr"
                      />
                    </label>
                    <label className="text-[11px] font-bold text-[#1B4332]">
                      خط الطول (Longitude)
                      <input
                        type="number"
                        step="0.0001"
                        value={geoState.longitude}
                        onChange={(e) =>
                          setGeoState((prev) => ({
                            ...prev,
                            longitude: Number(e.target.value),
                            sourceLabel: 'إدخال يدوي',
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        dir="ltr"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>
          )}

          {submitError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
              {submitError}
            </div>
          )}

          <button
            type="button"
            disabled={!selectedFile || !validation?.valid || isAnalyzing}
            onClick={handleAnalyze}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1B4332] px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#2D6A4F] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>جاري تحليل الورقة عبر نموذج الذكي...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5 text-[#D8F3DC]" />
                <span>فحص الورقة وعرض التشخيص</span>
              </>
            )}
          </button>
        </div>

        {/* Column 2: Prediction Output Card */}
        <div className="lg:col-span-6">
          {prediction ? (
            <div className="space-y-5 rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-bold text-[#40916C]">
                    نتيجة التشخيص ({prediction.crop_name_ar})
                  </span>
                  <h3 className="mt-1 text-xl font-extrabold text-[#1B4332]">
                    {prediction.class_name_ar}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-slate-500" dir="ltr">
                    Class #{prediction.class_index} • {prediction.class_name_en}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isSpeaking) {
                        stopSpeech();
                        setIsSpeaking(false);
                      } else {
                        speakDiagnosisAndRecommendations(prediction, {
                          onStart: () => setIsSpeaking(true),
                          onEnd: () => setIsSpeaking(false),
                        });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                      isSpeaking
                        ? 'border-rose-300 bg-rose-50 text-rose-800'
                        : 'border-emerald-300 bg-[#D8F3DC] text-[#1B4332] hover:bg-emerald-200'
                    }`}
                  >
                    {isSpeaking ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" />
                        <span>إيقاف القراءة</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>قراءة النتيجة صوتياً</span>
                      </>
                    )}
                  </button>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${sev.badge}`}
                  >
                    <SevIcon className="h-3.5 w-3.5" />
                    <span>{sev.label}</span>
                  </span>
                </div>
              </div>

              {/* Confidence Progress Bar */}
              <div className="rounded-xl bg-[#F8F9FA] p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span className="text-[#1B4332]">درجة ثقة النموذج</span>
                  <span className="text-base font-extrabold text-[#2D6A4F]">
                    {prediction.confidence}%
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${sev.bar}`}
                    style={{ width: `${Math.min(100, Math.max(0, prediction.confidence))}%` }}
                  />
                </div>
              </div>

              {}
              {prediction.is_uncertain && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-bold text-amber-900">
                  تنبيه عدم اليقين: درجة الثقة أقل من 60%. يُنصح بإعادة التصوير في إضاءة أوضح أو استشارة المهندس الزراعي مباشرة.
                </div>
              )}

              {prediction.quality_warning_ar && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs font-semibold text-amber-900">
                  ملاحظة جودة الخادم: {prediction.quality_warning_ar}
                </div>
              )}

              {prediction.crop_mismatch && (
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-900">
                  ملاحظة: تعرّف نموذج الذكاء الاصطناعي على الورقة ضمن محصول «{prediction.crop_name_ar}». تأكد من مطابقة الصورة للمحصول المختار.
                </div>
              )}

              {/* Top-3 Predictions Breakdown */}
              {Array.isArray(prediction.top3) && prediction.top3.length > 0 && (
                <div className="rounded-xl border border-emerald-900/10 bg-[#F8F9FA] p-4">
                  <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-[#1B4332]">
                    <BarChart3 className="h-4 w-4 text-[#2D6A4F]" />
                    <span>أعلى 3 احتمالات للتشخيص</span>
                  </div>
                  <div className="space-y-2">
                    {prediction.top3.map((item, idx) => (
                      <div key={item.class_name || idx} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-[#1B4332]">{item.class_name_ar}</span>
                          <span className="text-[#2D6A4F]">{item.confidence}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-[#40916C]"
                            style={{ width: `${Math.min(100, item.confidence)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Reference Comparison & Hash ID */}
              <div className="rounded-xl border border-emerald-900/10 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1B4332]">
                    المقارنة المرجعية من قاعدة <code className="rounded bg-slate-100 px-1.5 py-0.5">/uploads</code>
                  </span>
                  <span
                    className="rounded-lg bg-[#EDF1CE] px-2.5 py-1 text-[11px] font-bold text-[#1B4332]"
                    dir="ltr"
                  >
                    hash_id: {prediction.image_hash}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5 text-center">
                    <div className="h-32 overflow-hidden rounded-xl border border-slate-200 bg-[#F8F9FA]">
                      <img
                        src={prediction.imagePreviewUrl}
                        alt="صورتك المرفوعة"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="block text-[11px] font-bold text-slate-600">
                      العينة الملتقطة
                    </span>
                  </div>
                  <div className="space-y-1.5 text-center">
                    <div className="h-32 overflow-hidden rounded-xl border border-emerald-200 bg-[#F8F9FA]">
                      <img
                        src={prediction.reference_image_url}
                        alt="الصورة المرجعية المطابقة"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="block text-[11px] font-bold text-[#2D6A4F]">
                      المرجع المطابق ({prediction.reference_file || prediction.image_hash})
                    </span>
                  </div>
                </div>
              </div>

              {/* Actionable Advice */}
              <div className="rounded-xl border border-[#D8F3DC] bg-[#D8F3DC]/35 p-4">
                <h4 className="mb-2 text-sm font-extrabold text-[#1B4332]">
                  التوصيات الزراعية والخطوات التالية
                </h4>
                {prediction.summary_ar && (
                  <p className="mb-3 rounded-lg bg-white/75 p-2.5 text-xs leading-relaxed text-[#1B4332]">
                    {prediction.summary_ar}
                  </p>
                )}
                <ul className="space-y-2 text-xs leading-relaxed text-[#1B4332]">
                  {(prediction.recommendations_ar || []).map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2D6A4F]" />
                      <span className="font-semibold">{rec}</span>
                    </li>
                  ))}
                </ul>
                {Array.isArray(prediction.sources) && prediction.sources.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-emerald-900/10 pt-2.5 text-[11px]">
                    <span className="font-bold text-[#2D6A4F]">المراجع العلمية:</span>
                    {prediction.sources.slice(0, 2).map((src, i) => (
                      <a
                        key={i}
                        href={src}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-semibold text-[#1B4332] hover:underline"
                      >
                        <span>مرجع {i + 1}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Actions */}
              <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onConsultEngineer(prediction)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-4 py-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#1B4332]"
                >
                  <MessageSquareShare className="h-4 w-4" />
                  <span>استشر مهندساً زراعياً بخصوص هذه النتيجة</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onOpenResearchModal({
                      file: selectedFile,
                      cropType: selectedCrop,
                      latitude: geoState.latitude,
                      longitude: geoState.longitude,
                      timestamp: prediction.timestamp,
                      validation,
                    })
                  }
                  className="flex items-center justify-center gap-2 rounded-xl border border-[#2D6A4F]/30 bg-[#EDF1CE]/60 px-4 py-3 text-xs font-extrabold text-[#1B4332] transition hover:bg-[#EDF1CE]"
                >
                  <DatabaseZap className="h-4 w-4 text-[#2D6A4F]" />
                  <span>تبرع بالصورة للأبحاث</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-900/20 bg-white p-8 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#D8F3DC]/60 text-[#2D6A4F]">
                <Sparkles className="h-8 w-8" />
              </div>
              <h3 className="text-base font-extrabold text-[#1B4332]">
                بانتظار صورة الورقة لبدء التشخيص
              </h3>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                بمجرد اختيار المحصول ورفع صورة واضحة، سيظهر هنا التشخيص المعتمد بالعربية مع نسبة الثقة، الصورة المرجعية المطابقة، وخطة التعامل الحقلي.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Recent Diagnoses History (GET /history) */}
      <section className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#2D6A4F]" />
            <h3 className="text-sm font-extrabold text-[#1B4332]">
              سجل الفحوصات السابقة ({historyData.total})
            </h3>
          </div>
          <button
            type="button"
            onClick={loadHistory}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-900/15 bg-[#F8F9FA] px-3 py-1 text-[11px] font-bold text-[#2D6A4F] hover:bg-[#D8F3DC]/50"
          >
            <RefreshCw className="h-3 w-3" />
            <span>تحديث السجل</span>
          </button>
        </div>

        {historyData.items.length === 0 ? (
          <p className="rounded-xl bg-[#F8F9FA] p-4 text-center text-xs text-slate-500">
            لا توجد فحوصات مسجلة بعد. ابدأ برفع أول صورة ورقة نبات أعلاه.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyData.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-[#F8F9FA] p-3"
              >
                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt={item.class_name_ar}
                    className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                )}
                <div className="min-w-0 flex-1 text-xs">
                  <div className="truncate font-extrabold text-[#1B4332]">
                    {item.class_name_ar}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#2D6A4F]">
                    <span>{item.crop_name_ar}</span>
                    <span>• ثقة {item.confidence}%</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {formatArabicDateTime(item.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
