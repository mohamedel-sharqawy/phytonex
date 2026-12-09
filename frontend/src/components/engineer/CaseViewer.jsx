import React, { useState } from 'react';
import {
  MapPin,
  Clock,
  Sparkles,
  CheckCircle2,
  Send,
  ShieldCheck,
  Microscope,
  EyeOff,
  Loader2,
} from 'lucide-react';
import { formatArabicDateTime, inferArabicRegion } from '../../utils/imageValidation';
import { escalateCaseToResearcher } from '../../services/api';

export default function CaseViewer({
  scanCase,
  researchers = [],
  engineerPersona,
  onEscalated,
}) {
  const [showEscalateBox, setShowEscalateBox] = useState(false);
  const [targetResearcherId, setTargetResearcherId] = useState(researchers[0]?.id || 'res_1');
  const [escalationNote, setEscalationNote] = useState('');
  const [isEscalating, setIsEscalating] = useState(false);
  const [escalateDone, setEscalateDone] = useState('');

  if (!scanCase) {
    return (
      <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-900/20 bg-white p-6 text-center">
        <Sparkles className="mb-3 h-10 w-10 text-[#40916C]/45" />
        <h4 className="text-sm font-extrabold text-[#1B4332]">لوحة مراجعة الحالة المرضية</h4>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500">
          عند مشاركة مزارع لنتيجة فحص أو تصعيد حالة من باحث، ستظهر هنا الصورة، التشخيص العربي، درجة الثقة، والإحداثيات الجغرافية.
        </p>
      </div>
    );
  }

  const selectedResearcher =
    researchers.find((r) => r.id === targetResearcherId) || researchers[0];

  const handleEscalate = async (e) => {
    e.preventDefault();
    if (!selectedResearcher || !engineerPersona) return;
    setIsEscalating(true);
    setEscalateDone('');
    try {
      await escalateCaseToResearcher({
        engineer: engineerPersona,
        researcher: selectedResearcher,
        scanAttachment: scanCase,
        note: escalationNote.trim(),
      });
      setEscalateDone(`تم تصعيد الحالة بشكل مجهول إلى ${selectedResearcher.name} بنجاح.`);
      setEscalationNote('');
      setShowEscalateBox(false);
      if (onEscalated) onEscalated(selectedResearcher);
    } finally {
      setIsEscalating(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <span className="text-[11px] font-bold text-[#40916C]">مراجعة الحالة الحقلية</span>
          <h3 className="text-base font-extrabold text-[#1B4332]">{scanCase.class_name_ar}</h3>
        </div>
        <span className="rounded-full bg-[#EDF1CE] px-3 py-1 text-xs font-extrabold text-[#1B4332]">
          {scanCase.crop_name_ar}
        </span>
      </div>

      {/* Leaf Image */}
      {scanCase.imagePreviewUrl && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#F8F9FA]">
          <img
            src={scanCase.imagePreviewUrl}
            alt="عينة الحالة المرضية"
            className="h-44 w-full object-cover"
          />
        </div>
      )}

      {/* Confidence Bar */}
      <div className="rounded-xl bg-[#F8F9FA] p-3">
        <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
          <span className="text-[#1B4332]">نسبة ثقة الذكاء الاصطناعي</span>
          <span className="text-sm font-extrabold text-[#2D6A4F]">{scanCase.confidence}%</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-[#40916C]"
            style={{ width: `${Math.min(100, Number(scanCase.confidence) || 0)}%` }}
          />
        </div>
      </div>

      {/* Metadata */}
      <div className="space-y-2 rounded-xl border border-emerald-900/10 bg-[#F8F9FA] p-3.5 text-xs">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2D6A4F]" />
          <div>
            <div className="font-bold text-[#1B4332]">
              {inferArabicRegion(scanCase.latitude, scanCase.longitude)}
            </div>
            <div className="text-[11px] text-slate-500" dir="ltr">
              {scanCase.latitude}, {scanCase.longitude}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 shrink-0 text-[#2D6A4F]" />
          <span className="font-semibold text-slate-700">
            {formatArabicDateTime(scanCase.timestamp)}
          </span>
        </div>

        <div className="pt-1 text-[11px] font-bold text-slate-500" dir="ltr">
          hash_id: {scanCase.image_hash}
        </div>
      </div>

      {/* Recommendations */}
      {Array.isArray(scanCase.recommendations_ar) && scanCase.recommendations_ar.length > 0 && (
        <div className="rounded-xl bg-[#D8F3DC]/35 p-3.5 text-xs">
          <div className="mb-2 font-extrabold text-[#1B4332]">التوصيات الأولية للنموذج:</div>
          <ul className="space-y-1.5 text-[#1B4332]">
            {scanCase.recommendations_ar.map((rec, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {escalateDone && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{escalateDone}</span>
        </div>
      )}

      {/* Knowledge Escalation Action */}
      {!scanCase.anonymized && researchers.length > 0 && (
        <div className="pt-1">
          {!showEscalateBox ? (
            <button
              type="button"
              onClick={() => setShowEscalateBox(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#2D6A4F]"
            >
              <Microscope className="h-4 w-4 text-[#D8F3DC]" />
              <span>تصعيد الحالة لباحث علمي (مجهول الهوية)</span>
            </button>
          ) : (
            <form
              onSubmit={handleEscalate}
              className="space-y-3 rounded-xl border border-[#2D6A4F]/30 bg-[#EDF1CE]/35 p-3.5 text-xs"
            >
              <div className="flex items-center gap-1.5 font-extrabold text-[#1B4332]">
                <EyeOff className="h-4 w-4 text-[#2D6A4F]" />
                <span>تجريد بيانات المزارع وتصعيد الحالة للباحث</span>
              </div>

              <label className="block font-bold text-[#1B4332]">
                اختر الباحث العلمي
                <select
                  value={targetResearcherId}
                  onChange={(e) => setTargetResearcherId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {researchers.map((res) => (
                    <option key={res.id} value={res.id}>
                      {res.name} — {res.specialty}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block font-bold text-[#1B4332]">
                ملاحظة علمية للباحث
                <textarea
                  rows={2}
                  value={escalationNote}
                  onChange={(e) => setEscalationNote(e.target.value)}
                  placeholder="مثال: تكرار الإصابة في القطاع الشرقي رغم الرش الوقائي..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isEscalating}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#2D6A4F] py-2 font-extrabold text-white hover:bg-[#1B4332]"
                >
                  {isEscalating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>إرسال التصعيد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowEscalateBox(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold text-slate-700"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
