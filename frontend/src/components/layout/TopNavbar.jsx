import React from 'react';
import {
  getPersonasByRole,
  getActivePersonaForRole,
} from '../../services/api';
import {
  Sprout,
  Menu,
  UserCheck,
  Microscope,
  Tractor,
  Wifi,
  WifiOff,
  FlaskConical,
  UserCircle2,
} from 'lucide-react';

const ROLE_OPTIONS = [
  {
    id: 'farmer',
    label: 'مزارع',
    persona: 'الحاج محمود عبد السلام',
    icon: Tractor,
    badgeClass: 'bg-emerald-50 text-[#1B4332] border-emerald-200',
  },
  {
    id: 'engineer',
    label: 'مهندس زراعي',
    persona: 'م. سارة المنصوري',
    icon: UserCheck,
    badgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
  },
  {
    id: 'researcher',
    label: 'باحث علمي',
    persona: 'د. طارق زيدان',
    icon: Microscope,
    badgeClass: 'bg-lime-50 text-lime-900 border-lime-200',
  },
];

export default function TopNavbar({
  user,
  onOpenProfile,
  currentRole,
  onRoleChange,
  activePersonaId,
  onPersonaChange,
  pageTitle,
  pageSubtitle,
  apiMode,
  backendHealth,
  onToggleApiMode,
  onOpenMobileMenu,
}) {
  const activeRoleObj = ROLE_OPTIONS.find((r) => r.id === currentRole) || ROLE_OPTIONS[0];
  const personas = getPersonasByRole(currentRole);
  const currentPersona = getActivePersonaForRole(currentRole);
  // مع حساب حقيقي نعرض فقط الأدوار التي يملكها المستخدم
  const roleOptions = user ? ROLE_OPTIONS.filter((r) => user.roles.includes(r.id)) : ROLE_OPTIONS;

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Right side in RTL: Mobile menu + Page heading */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex items-center justify-center rounded-xl border border-emerald-900/15 bg-[#F8F9FA] p-2 text-[#1B4332] hover:bg-[#D8F3DC] lg:hidden"
            aria-label="فتح القائمة الجانبية"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1B4332] text-[#D8F3DC]">
              <Sprout className="h-5 w-5" />
            </div>
          </div>

          <div>
            <h1 className="text-base font-extrabold text-[#1B4332] sm:text-lg">{pageTitle}</h1>
            {pageSubtitle && (
              <p className="hidden text-xs text-[#2D6A4F]/80 sm:block">{pageSubtitle}</p>
            )}
          </div>
        </div>

        {/* Left side in RTL: API Mode indicator + Role Switcher */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* API Mode & Live Health Toggle */}
          <button
            type="button"
            onClick={onToggleApiMode}
            title="التبديل بين الاتصال المباشر بخادم FastAPI ووضع المحاكاة"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${apiMode === 'live'
                ? backendHealth?.reachable
                  ? 'border-emerald-300 bg-emerald-50 text-[#1B4332]'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
                : 'border-amber-200 bg-amber-50/80 text-amber-900'
              }`}
          >
            {apiMode === 'live' ? (
              backendHealth?.reachable ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">
                    متصل بـ {backendHealth.model_loaded ? 'النظام' : ''}
                  </span>
                  <span className="sm:hidden">FastAPI ✓</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-rose-600" />
                  <span className="hidden sm:inline">FastAPI غير متصل (تراجع تلقائي)</span>
                  <span className="sm:hidden">غير متصل</span>
                </>
              )
            ) : (
              <>
                <FlaskConical className="h-3.5 w-3.5 text-amber-600" />
                <span className="hidden sm:inline">وضع المحاكاة الذكي</span>
                <span className="sm:hidden">محاكاة</span>
              </>
            )}
          </button>

          {/* Role Switcher */}
          <div
            className="flex items-center rounded-xl border border-emerald-900/15 bg-[#F8F9FA] p-1"
            role="group"
            aria-label="مبدّل الدور الوظيفي"
          >
            {roleOptions.map((role) => {
              const Icon = role.icon;
              const active = currentRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => onRoleChange(role.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition sm:px-3 ${active
                      ? 'bg-[#1B4332] text-white shadow-sm'
                      : 'text-[#2D6A4F] hover:bg-[#D8F3DC]/60'
                    }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{role.label}</span>
                </button>
              );
            })}
          </div>

          {/* Real account: profile button. Demo mode: persona dropdown */}
          {user ? (
            <button
              type="button"
              onClick={onOpenProfile}
              className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold hover:brightness-95 ${activeRoleObj.badgeClass}`}
              title="الملف الشخصي وإدارة الأدوار"
            >
              <UserCircle2 className="h-4 w-4" />
              <span className="hidden max-w-[10rem] truncate sm:inline">{user.name}</span>
            </button>
          ) : (
            <div
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold ${activeRoleObj.badgeClass}`}
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#40916C]" />
              <select
                value={activePersonaId || currentPersona?.id || ''}
                onChange={(e) => onPersonaChange(e.target.value)}
                aria-label="تبديل الملف الشخصي"
                className="cursor-pointer bg-transparent py-0.5 text-xs font-bold text-[#1B4332] focus:outline-none"
              >
                {personas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
