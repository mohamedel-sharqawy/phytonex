import React, { useState } from 'react';
import { X, Plus, Check, LogOut } from 'lucide-react';
import { updateProfile, addProfileRole, switchActiveRole, logoutUser } from '../../services/api';
import { ROLE_LABELS } from './LoginScreen';

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3 py-2 text-sm outline-none focus:border-[#40916C]';

export default function ProfileModal({ user, onClose }) {
  const [form, setForm] = useState({
    name: user.name || '',
    region: user.region || '',
    title: user.title || '',
    specialty: user.specialty || '',
  });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn, okMessage) => {
    setBusy(true);
    setMessage('');
    try {
      await fn();
      setMessage(okMessage);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  const missing = Object.keys(ROLE_LABELS).filter((r) => !user.roles.includes(r));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" dir="rtl">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#1B4332]">الملف الشخصي</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg p-1.5 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-1 text-xs font-bold text-[#1B4332]">أدوار الحساب (اضغط للتبديل)</div>
        <div className="mb-3 flex flex-wrap gap-2">
          {user.roles.map((r) => (
            <button
              key={r}
              type="button"
              disabled={busy}
              onClick={() => run(() => switchActiveRole(r), `تم التبديل إلى: ${ROLE_LABELS[r]}`)}
              className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold ${
                user.active_role === r
                  ? 'border-[#1B4332] bg-[#1B4332] text-white'
                  : 'border-slate-200 text-[#2D6A4F] hover:bg-[#D8F3DC]/60'
              }`}
            >
              {user.active_role === r && <Check className="h-3.5 w-3.5" />}
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>

        {missing.length > 0 && (
          <>
            <div className="mb-1 text-xs font-bold text-[#1B4332]">إضافة دور جديد لنفس الحساب</div>
            <div className="mb-4 flex flex-wrap gap-2">
              {missing.map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => addProfileRole(r), `تمت إضافة دور: ${ROLE_LABELS[r]}`)}
                  className="flex items-center gap-1 rounded-full border border-dashed border-[#40916C] px-3 py-1.5 text-xs font-bold text-[#2D6A4F] hover:bg-[#D8F3DC]/60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </>
        )}

        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateProfile(form), 'تم حفظ البيانات.');
          }}
        >
          <input className={inputClass} placeholder="الاسم" value={form.name} minLength={2} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className={inputClass} placeholder="المنطقة" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
          <input className={inputClass} placeholder="الوصف الوظيفي" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className={inputClass} placeholder="التخصص" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} />
          <div dir="ltr" className="text-xs text-slate-500">{user.email}</div>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#1B4332] py-2 text-sm font-extrabold text-white hover:bg-[#2D6A4F] disabled:opacity-60">
            حفظ
          </button>
        </form>

        {message && <div className="mt-3 rounded-xl bg-[#D8F3DC]/60 px-3 py-2 text-xs font-bold text-[#1B4332]">{message}</div>}

        <button
          type="button"
          onClick={async () => {
            await logoutUser();
            onClose();
          }}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 py-2 text-xs font-bold text-rose-800 hover:bg-rose-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          تسجيل الخروج
        </button>
      </div>
    </div>
  );
}
