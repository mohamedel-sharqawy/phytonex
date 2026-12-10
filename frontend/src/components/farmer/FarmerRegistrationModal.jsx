import React, { useState } from 'react';
import { X, UserPlus, Tractor, Droplets, Layers, Sprout } from 'lucide-react';
import { registerNewFarmer } from '../../services/api';

const SOIL_TYPES = ['طينية', 'رملية', 'صفراء (طميية)', 'جيرية', 'أخرى'];
const WATER_SOURCES = ['مياه النيل / الترع', 'مياه جوفية (آبار)', 'مياه أمطار', 'مياه مختلطة'];
const IRRIGATION_SYSTEMS = ['الري بالغمر', 'الري بالتنقيط', 'الري بالرش', 'الري المحوري'];
const COMMON_CROPS = ['الذرة', 'القمح', 'البطاطس', 'الأرز', 'محاصيل أخرى'];

export default function FarmerRegistrationModal({ isOpen, onClose, onRegistered }) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [governorate, setGovernorate] = useState('');
  const [farmLocation, setFarmLocation] = useState('');
  const [farmArea, setFarmArea] = useState('');
  const [soilType, setSoilType] = useState('طينية');
  const [waterSource, setWaterSource] = useState('مياه النيل / الترع');
  const [irrigationSystem, setIrrigationSystem] = useState('الري بالغمر');
  const [commonCrops, setCommonCrops] = useState(['الذرة', 'القمح']);

  if (!isOpen) return null;

  const toggleCrop = (crop) => {
    setCommonCrops((prev) =>
      prev.includes(crop) ? prev.filter((c) => c !== crop) : [...prev, crop]
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const created = registerNewFarmer({
      fullName: fullName.trim(),
      phone: phone.trim(),
      governorate: governorate.trim(),
      farmLocation: farmLocation.trim(),
      farmArea: farmArea.trim(),
      soilType,
      waterSource,
      irrigationSystem,
      commonCrops,
    });
    if (onRegistered) onRegistered(created);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1B4332] text-[#D8F3DC]">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#1B4332]">تسجيل مزارع جديد</h2>
              <p className="text-[11px] text-slate-500">
                أدخل البيانات الشخصية وبيانات المزرعة والتربة والري والمحاصيل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* 1. البيانات الشخصية */}
          <div className="rounded-2xl border border-emerald-900/10 bg-[#F8F9FA] p-4">
            <div className="mb-3 flex items-center gap-1.5 font-extrabold text-[#1B4332]">
              <Tractor className="h-4 w-4 text-[#2D6A4F]" />
              <span>بيانات المزارع الشخصية</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block font-bold text-[#1B4332]">
                الاسم الكامل *
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: الحاج محمد علي"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                />
              </label>
              <label className="block font-bold text-[#1B4332]">
                رقم الهاتف
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010xxxxxxxx"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                  dir="ltr"
                />
              </label>
              <label className="block font-bold text-[#1B4332]">
                المحافظة / المركز
                <input
                  type="text"
                  value={governorate}
                  onChange={(e) => setGovernorate(e.target.value)}
                  placeholder="مثال: الدقهلية — المنصورة"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                />
              </label>
            </div>
          </div>

          {/* 2. موقع ومساحة المزرعة */}
          <div className="rounded-2xl border border-emerald-900/10 bg-[#F8F9FA] p-4">
            <div className="mb-3 flex items-center gap-1.5 font-extrabold text-[#1B4332]">
              <Layers className="h-4 w-4 text-[#2D6A4F]" />
              <span>موقع ومساحة المزرعة ونوع التربة</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block font-bold text-[#1B4332]">
                موقع المزرعة التفصيلي
                <input
                  type="text"
                  value={farmLocation}
                  onChange={(e) => setFarmLocation(e.target.value)}
                  placeholder="القرية / الحوض الزراعي"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                />
              </label>
              <label className="block font-bold text-[#1B4332]">
                مساحة المزرعة (بالفدان)
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={farmArea}
                  onChange={(e) => setFarmArea(e.target.value)}
                  placeholder="مثال: 10"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                  dir="ltr"
                />
              </label>
              <label className="block font-bold text-[#1B4332]">
                نوع التربة
                <select
                  value={soilType}
                  onChange={(e) => setSoilType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                >
                  {SOIL_TYPES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* 3. مصدر المياه ونظام الري */}
          <div className="rounded-2xl border border-emerald-900/10 bg-[#F8F9FA] p-4">
            <div className="mb-3 flex items-center gap-1.5 font-extrabold text-[#1B4332]">
              <Droplets className="h-4 w-4 text-[#2D6A4F]" />
              <span>مصدر المياه ونظام الري</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block font-bold text-[#1B4332]">
                مصدر المياه
                <select
                  value={waterSource}
                  onChange={(e) => setWaterSource(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                >
                  {WATER_SOURCES.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </label>
              <label className="block font-bold text-[#1B4332]">
                نظام الري
                <select
                  value={irrigationSystem}
                  onChange={(e) => setIrrigationSystem(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#2D6A4F] focus:outline-none"
                >
                  {IRRIGATION_SYSTEMS.map((ir) => (
                    <option key={ir} value={ir}>{ir}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* 4. المحاصيل التي يزرعها غالباً */}
          <div className="rounded-2xl border border-emerald-900/10 bg-[#F8F9FA] p-4">
            <div className="mb-2.5 flex items-center gap-1.5 font-extrabold text-[#1B4332]">
              <Sprout className="h-4 w-4 text-[#2D6A4F]" />
              <span>المحاصيل التي يزرعها غالباً</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {COMMON_CROPS.map((crop) => {
                const selected = commonCrops.includes(crop);
                return (
                  <button
                    key={crop}
                    type="button"
                    onClick={() => toggleCrop(crop)}
                    className={`rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition ${
                      selected
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-slate-200 bg-white text-[#1B4332] hover:bg-[#D8F3DC]/50'
                    }`}
                  >
                    {crop}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#1B4332] px-6 py-2.5 text-xs font-extrabold text-white hover:bg-[#2D6A4F]"
            >
              حفظ وتسجيل المزارع
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
