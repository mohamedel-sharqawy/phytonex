import React from 'react';
import {
  Sprout,
  ScanSearch,
  DatabaseZap,
  MessageSquareText,
  CalendarCheck2,
  Inbox,
  Microscope,
  Send,
  ShieldCheck,
  RotateCcw,
  X,
} from 'lucide-react';

const NAV_BY_ROLE = {
  farmer: [
    { id: 'detect', label: 'فحص أوراق النبات', icon: ScanSearch, badge: 'AI' },
    { id: 'research', label: 'المساهمة في الأبحاث', icon: DatabaseZap, badge: 'مجهول' },
    { id: 'chat', label: 'محادثات المهندسين', icon: MessageSquareText },
    { id: 'reminders', label: 'التذكيرات الزراعية', icon: CalendarCheck2 },
  ],
  engineer: [
    { id: 'inbox', label: 'صندوق الاستشارات والشبكة', icon: Inbox },
  ],
  researcher: [
    { id: 'dataset', label: 'مستكشف البيانات البحثية', icon: Microscope },
    { id: 'outreach', label: 'مركز التواصل المباشر', icon: Send },
  ],
};

const PERMISSION_SUMMARY = {
  farmer: {
    title: 'صلاحيات المزارع',
    allowed: 'المحادثة المباشرة مع المهندسين الزراعيين فقط',
    restricted: 'الباحثون مخفيون عن القائمة؛ تتم مشاركة الصور معهم بهوية مجهولة تماماً عبر بوابة الأبحاث.',
  },
  engineer: {
    title: 'صلاحيات المهندس الزراعي',
    allowed: 'التواصل المباشر مع المزارعين والباحثين العلميين',
    restricted: 'تصعيد الحالات للباحثين يتم تلقائياً بعد تجريد البيانات الشخصية للمزارع.',
  },
  researcher: {
    title: 'صلاحيات الباحث العلمي',
    allowed: 'الوصول للبيانات المجهولة والتواصل المباشر مع المهندسين والمزارعين',
    restricted: 'جميع سجلات المستودع البحثي معروضة باسم "مُساهم مجهول" دون بيانات شخصية.',
  },
};

export default function Sidebar({
  currentRole,
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  onResetDemo,
}) {
  const items = NAV_BY_ROLE[currentRole] || [];
  const perms = PERMISSION_SUMMARY[currentRole];

  const renderContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#1B4332] text-white">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#40916C] text-white shadow-inner">
              <Sprout className="h-6 w-6" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight text-white">Phytonex</div>
              <div className="text-[11px] font-medium text-[#D8F3DC]/80">
                الذكاء الاصطناعي لصحة النبات
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#D8F3DC] hover:bg-white/10 lg:hidden"
            aria-label="إغلاق القائمة"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="mt-5 space-y-1.5 px-3" aria-label="القائمة الرئيسية">
          <div className="px-3 pb-2 text-[11px] font-bold tracking-wide text-[#D8F3DC]/60">
            أدوات العمل المتاحة
          </div>
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-sm font-bold transition ${isActive
                  ? 'bg-[#D8F3DC] text-[#1B4332] shadow-sm'
                  : 'text-white/85 hover:bg-[#2D6A4F] hover:text-white'
                  }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-5 w-5 ${isActive ? 'text-[#1B4332]' : 'text-[#D8F3DC]'}`} />
                  <span>{item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${isActive
                      ? 'bg-[#1B4332] text-[#D8F3DC]'
                      : 'bg-[#2D6A4F] text-[#EDF1CE]'
                      }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Access Matrix Info & Reset */}
      <div className="space-y-3 border-t border-white/10 p-4">
        <div className="rounded-2xl border border-white/10 bg-[#2D6A4F]/60 p-3.5 text-xs">
          <div className="mb-1.5 flex items-center gap-1.5 font-extrabold text-[#EDF1CE]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#D8F3DC]" />
            <span>{perms.title}</span>
          </div>
          <p className="mb-1 font-semibold text-white/95">{perms.allowed}</p>
          <p className="text-[11px] leading-relaxed text-[#D8F3DC]/80">{perms.restricted}</p>
        </div>

        <button
          type="button"
          onClick={onResetDemo}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-[#D8F3DC] transition hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>إعادة ضبط البيانات التجريبية</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar (Right side in RTL) */}
      <aside className="hidden w-72 shrink-0 border-l border-emerald-950/10 lg:block">
        <div className="sticky top-0 h-screen">{renderContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shadow-2xl">{renderContent()}</aside>
        </div>
      )}
    </>
  );
}
