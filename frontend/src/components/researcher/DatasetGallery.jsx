import React, { useState, useEffect } from 'react';
import {
  Search,
  LayoutGrid,
  Table as TableIcon,
  ShieldCheck,
  EyeOff,
  MapPin,
  Clock,
  Download,
  CheckCircle2,
  X,
} from 'lucide-react';
import { CROPS, getResearchDataset, subscribeStore, buildLeafSvgUri } from '../../services/api';
import { formatArabicDateTime, downloadImage } from '../../utils/imageValidation';

const FALLBACK_IMG = buildLeafSvgUri({ bg: '#F1F5F9', leaf: '#94A3B8', vein: '#CBD5E1', hasSpots: false });

const onImgError = (e) => {
  if (e.currentTarget.src !== FALLBACK_IMG) {
    e.currentTarget.onerror = null;
    e.currentTarget.src = FALLBACK_IMG;
  }
};

export default function DatasetGallery() {
  const [records, setRecords] = useState([]);
  const [cropFilter, setCropFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('gallery'); // gallery | table
  const [inspectedItem, setInspectedItem] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const handleDownload = async (item, e) => {
    if (e) e.stopPropagation();
    setDownloadingId(item.id);
    try {
      await downloadImage(item.download_url || item.image_url, `phytonex_${item.crop_type}_${item.image_hash}`);
    } catch (err) {
      console.warn('download failed', err);
    } finally {
      setDownloadingId(null);
    }
  };

  const loadDataset = async () => {
    const data = await getResearchDataset({
      crop_type: cropFilter,
      search: searchQuery,
    });
    setRecords(data);
  };

  useEffect(() => {
    loadDataset();
    const unsub = subscribeStore(() => {
      loadDataset();
    });
    return unsub;
  }, [cropFilter, searchQuery]);

  const handleExportJson = () => {
    const sanitized = records.map(({ image_url, ...rest }) => ({
      ...rest,
      publisher: 'مُساهم مجهول',
    }));
    const blob = new Blob([JSON.stringify(sanitized, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phytonex_anonymized_dataset_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const uniqueRegions = new Set(records.map((r) => r.region_ar)).size;

  return (
    <div className="space-y-5">
      {/* Privacy & Stats Header */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-900/10 bg-[#1B4332] p-5 text-white lg:col-span-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#40916C]">
            <EyeOff className="h-6 w-6 text-[#D8F3DC]" />
          </div>
          <div>
            <h2 className="text-base font-extrabold sm:text-lg">
              مستكشف العينات البحثية مجهولة الهوية
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#D8F3DC]/90">
              جميع الصور مجتازة لبوابة الجودة وبيانات EXIF، ويُعرض الناشر حصرياً بصفته «مُساهم مجهول» دون أي بيانات شخصية للمزارعين.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 lg:col-span-6">
          <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500">إجمالي العينات الموثقة</div>
            <div className="mt-1 text-2xl font-extrabold text-[#1B4332]">{records.length}</div>
          </div>
          <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500">المناطق الجغرافية</div>
            <div className="mt-1 text-2xl font-extrabold text-[#2D6A4F]">{uniqueRegions}</div>
          </div>
          <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500">حماية الهوية</div>
            <div className="mt-1 text-sm font-extrabold text-emerald-700">100% مجهول</div>
          </div>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCropFilter('all')}
            className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              cropFilter === 'all'
                ? 'bg-[#1B4332] text-white'
                : 'bg-[#F8F9FA] text-[#2D6A4F] hover:bg-[#D8F3DC]/60'
            }`}
          >
            كل المحاصيل
          </button>
          {CROPS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCropFilter(c.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                cropFilter === c.id
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-[#F8F9FA] text-[#2D6A4F] hover:bg-[#D8F3DC]/60'
              }`}
            >
              {c.name_ar}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالمنطقة أو Hash..."
              className="w-52 rounded-xl border border-slate-200 bg-[#F8F9FA] py-2 pr-9 pl-3 text-xs text-[#1B4332] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex rounded-xl border border-slate-200 bg-[#F8F9FA] p-1">
            <button
              type="button"
              onClick={() => setViewMode('gallery')}
              className={`rounded-lg p-1.5 ${
                viewMode === 'gallery' ? 'bg-[#1B4332] text-white' : 'text-slate-600'
              }`}
              title="عرض الشبكة"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-lg p-1.5 ${
                viewMode === 'table' ? 'bg-[#1B4332] text-white' : 'text-slate-600'
              }`}
              title="عرض الجدول"
            >
              <TableIcon className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-900/15 bg-[#EDF1CE]/60 px-3.5 py-2 text-xs font-extrabold text-[#1B4332] hover:bg-[#EDF1CE]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير JSON</span>
          </button>
        </div>
      </div>

      {/* Dataset Display */}
      {records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-emerald-900/20 bg-white p-12 text-center text-xs text-slate-500">
          لا توجد عينات تطابق معايير البحث الحالية.
        </div>
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {records.map((item) => (
            <article
              key={item.id}
              onClick={() => setInspectedItem(item)}
              className="group cursor-pointer overflow-hidden rounded-2xl border border-emerald-950/10 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#40916C] hover:shadow-md"
            >
              <div className="relative h-44 bg-[#F8F9FA]">
                <img
                  src={item.image_url}
                  alt={item.crop_name_ar}
                  onError={onImgError}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={(e) => handleDownload(item, e)}
                  disabled={downloadingId === item.id}
                  title="تنزيل الصورة"
                  className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-extrabold text-[#1B4332] shadow hover:bg-white disabled:opacity-60"
                >
                  <Download className="h-3 w-3" />
                  تنزيل
                </button>
                <span className="absolute right-3 top-3 rounded-full bg-[#1B4332]/90 px-2.5 py-1 text-[10px] font-extrabold text-white">
                  {item.crop_name_ar}
                </span>
                {item.quality_verified && (
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#D8F3DC] px-2.5 py-1 text-[10px] font-extrabold text-[#1B4332]">
                    <CheckCircle2 className="h-3 w-3 text-[#2D6A4F]" />
                    جودة موثقة
                  </span>
                )}
              </div>

              <div className="space-y-2.5 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-700">
                    <EyeOff className="h-3 w-3 text-[#2D6A4F]" />
                    {item.publisher}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400" dir="ltr">
                    {item.image_hash}
                  </span>
                </div>

                <h3 className="line-clamp-1 text-sm font-extrabold text-[#1B4332]">
                  {item.predicted_class_ar}
                </h3>

                <div className="space-y-1 text-[11px] text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#40916C]" />
                    <span className="truncate">{item.region_ar}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#40916C]" />
                    <span>{formatArabicDateTime(item.timestamp)}</span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-emerald-950/10 bg-white shadow-xs">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-100 bg-[#F8F9FA] text-[#1B4332]">
              <tr>
                <th className="px-4 py-3 font-extrabold">العينة</th>
                <th className="px-4 py-3 font-extrabold">المحصول</th>
                <th className="px-4 py-3 font-extrabold">الناشر</th>
                <th className="px-4 py-3 font-extrabold">الحالة المبدئية</th>
                <th className="px-4 py-3 font-extrabold">المنطقة الجغرافية</th>
                <th className="px-4 py-3 font-extrabold">الجودة</th>
                <th className="px-4 py-3 font-extrabold">التوقيت</th>
                <th className="px-4 py-3 font-extrabold">معرّف Hash</th>
                <th className="px-4 py-3 font-extrabold">تنزيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => setInspectedItem(item)}
                  className="cursor-pointer transition hover:bg-[#D8F3DC]/25"
                >
                  <td className="px-4 py-3">
                    <img
                      src={item.image_url}
                      alt={item.crop_name_ar}
                      onError={onImgError}
                      className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
                    />
                  </td>
                  <td className="px-4 py-3 font-extrabold text-[#1B4332]">{item.crop_name_ar}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      <EyeOff className="h-3 w-3" />
                      {item.publisher}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">
                    {item.predicted_class_ar}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{item.region_ar}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#D8F3DC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#1B4332]">
                      <ShieldCheck className="h-3 w-3 text-[#2D6A4F]" />
                      موثقة ({item.dimensions})
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {formatArabicDateTime(item.timestamp)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500" dir="ltr">
                    {item.image_hash}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={(e) => handleDownload(item, e)}
                      disabled={downloadingId === item.id}
                      title="تنزيل الصورة"
                      className="rounded-lg p-1.5 text-[#2D6A4F] hover:bg-[#D8F3DC] disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Sample Inspection Modal */}
      {inspectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1B4332]">
                تفاصيل العينة البحثية المجهولة
              </h3>
              <button
                type="button"
                onClick={() => setInspectedItem(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <img
              src={inspectedItem.image_url}
              alt={inspectedItem.crop_name_ar}
              onError={onImgError}
              className="mb-4 h-56 w-full rounded-2xl border border-slate-200 bg-[#F8F9FA] object-contain"
            />

            <button
              type="button"
              onClick={() => handleDownload(inspectedItem)}
              disabled={downloadingId === inspectedItem.id}
              className="mb-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#2D6A4F] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              تنزيل الصورة
            </button>

            <div className="space-y-2.5 rounded-2xl bg-[#F8F9FA] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">الناشر:</span>
                <span className="font-extrabold text-[#1B4332]">{inspectedItem.publisher}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">المحصول:</span>
                <span className="font-extrabold text-[#1B4332]">{inspectedItem.crop_name_ar}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">التشخيص المبدئي:</span>
                <span className="font-bold text-[#2D6A4F]">{inspectedItem.predicted_class_ar}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">النطاق الجغرافي:</span>
                <span className="font-bold text-[#1B4332]">{inspectedItem.region_ar}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">الإحداثيات:</span>
                <span className="font-mono" dir="ltr">
                  {inspectedItem.latitude}, {inspectedItem.longitude}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">الأبعاد وجودة الصورة:</span>
                <span className="font-bold text-emerald-700">{inspectedItem.dimensions} ✓</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">معرّف Hash:</span>
                <span className="font-mono text-slate-600" dir="ltr">
                  {inspectedItem.image_hash}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
