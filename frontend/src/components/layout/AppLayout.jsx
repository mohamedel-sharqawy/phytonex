import React, { useState } from 'react';
import Sidebar from './Sidebar';
import TopNavbar from './TopNavbar';

export default function AppLayout({
  user,
  onOpenProfile,
  currentRole,
  onRoleChange,
  activePersonaId,
  onPersonaChange,
  activeTab,
  onSelectTab,
  pageTitle,
  pageSubtitle,
  apiMode,
  backendHealth,
  onToggleApiMode,
  onResetDemo,
  onOpenRegisterFarmer,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div dir="rtl" lang="ar" className="flex min-h-screen bg-[#F8F9FA] text-[#1B4332]">
      <Sidebar
        currentRole={currentRole}
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onResetDemo={onResetDemo}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNavbar
          user={user}
          onOpenProfile={onOpenProfile}
          currentRole={currentRole}
          onRoleChange={onRoleChange}
          activePersonaId={activePersonaId}
          onPersonaChange={onPersonaChange}
          pageTitle={pageTitle}
          pageSubtitle={pageSubtitle}
          apiMode={apiMode}
          backendHealth={backendHealth}
          onToggleApiMode={onToggleApiMode}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenRegisterFarmer={onOpenRegisterFarmer}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
