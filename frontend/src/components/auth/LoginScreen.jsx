import React, { useState } from 'react';
import { Sprout, LogIn, UserPlus, FlaskConical } from 'lucide-react';
import { loginUser, registerUser } from '../../services/api';

export const ROLE_LABELS = {
  farmer: 'مزارع',
  engineer: 'مهندس زراعي',
  researcher: 'باحث علمي',
};

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3 py-2.5 text-sm outline-none focus:border-[#40916C]';

export default function LoginScreen({ onUseDemo, serverDown }) {
  const [mode, setMode] = useState('login'); // login | register
  const [form, setForm] = useState({ name: '', email: '', password: '', region: '' });
  const [roles, setRoles] = useState(['farmer']);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const toggleRole = (role) =>
    setRoles((r) => (r.includes(role) ? r.filter((x) => x !== role) : [...r, role]));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && roles.length === 0) {
      setError('اختر دوراً واحداً على الأقل.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginUser({ email: form.email, password: form.password });
      } else {
        await registerUser({
          name: form.name,
          email: form.email,
          password: form.password,
          region: form.region || null,
          roles,
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir="rtl" lang="ar" className="flex min-h-screen items-center justify-center bg-[#F8F9FA] p-4">
      <div className="w-full max-w-md rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1B4332] text-[#D8F3DC]">
            <Sprout className="h-6 w-6" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-[#1B4332]">Phytonex</div>
            <div className="text-xs text-[#2D6A4F]/80">الذكاء الاصطناعي لصحة النبات</div>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-[#F8F9FA] p-1 text-sm font-bold">
          {[
            ['login', 'تسجيل الدخول', LogIn],
            ['register', 'حساب جديد', UserPlus],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 ${
                mode === id ? 'bg-[#1B4332] text-white' : 'text-[#2D6A4F]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {serverDown && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900">
            تعذر الاتصال بالخادم. شغّل الخادم أو استخدم وضع المحاكاة.
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          {mode === 'register' && (
            <>
              <input className={inputClass} placeholder="الاسم الكامل" value={form.name} onChange={set('name')} required minLength={2} />
              <input className={inputClass} placeholder="المحافظة / المنطقة (اختياري)" value={form.region} onChange={set('region')} />
              <fieldset>
                <legend className="mb-1.5 text-xs font-bold text-[#1B4332]">
                  الأدوار (يمكنك اختيار أكثر من دور والتبديل بينها لاحقاً)
                </legend>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(ROLE_LABELS).map(([id, label]) => (
                    <label
                      key={id}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold ${
                        roles.includes(id)
                          ? 'border-[#2D6A4F] bg-[#D8F3DC] text-[#1B4332]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <input type="checkbox" className="sr-only" checked={roles.includes(id)} onChange={() => toggleRole(id)} />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          <input className={inputClass} type="email" dir="ltr" placeholder="البريد الإلكتروني" value={form.email} onChange={set('email')} required />
          <input
            className={inputClass}
            type="password"
            dir="ltr"
            placeholder="كلمة المرور (8 أحرف على الأقل)"
            value={form.password}
            onChange={set('password')}
            required
            minLength={mode === 'register' ? 8 : 1}
          />
          {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">{error}</div>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#1B4332] py-2.5 text-sm font-extrabold text-white hover:bg-[#2D6A4F] disabled:opacity-60"
          >
            {busy ? 'جارٍ التحقق...' : mode === 'login' ? 'دخول' : 'إنشاء الحساب'}
          </button>
        </form>

        <button
          type="button"
          onClick={onUseDemo}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 py-2 text-xs font-bold text-amber-900"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          تجربة وضع المحاكاة بدون خادم
        </button>
      </div>
    </div>
  );
}
