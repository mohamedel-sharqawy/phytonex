import React, { useState, useEffect } from 'react';
import AppLayout from './components/layout/AppLayout';
import LeafDetector from './components/farmer/LeafDetector';
import ResearchUploadModal from './components/farmer/ResearchUploadModal';
import FarmerRegistrationModal from './components/farmer/FarmerRegistrationModal';
import FarmerChat from './components/farmer/FarmerChat';
import RemindersWidget from './components/farmer/RemindersWidget';
import EngineerInbox from './components/engineer/EngineerInbox';
import DatasetGallery from './components/researcher/DatasetGallery';
import ResearcherMessaging from './components/researcher/ResearcherMessaging';
import LoginScreen from './components/auth/LoginScreen';
import ProfileModal from './components/auth/ProfileModal';
import {
  getApiMode,
  setApiMode,
  subscribeApiMode,
  resetDemoStore,
  checkBackendHealth,
  getActivePersonaForRole,
  setActivePersonaId,
  getSessionUser,
  subscribeSession,
  restoreSession,
  switchActiveRole,
} from './services/api';

const DEFAULT_TAB_BY_ROLE = {
  farmer: 'detect',
  engineer: 'inbox',
  researcher: 'dataset',
};

const PAGE_TITLES = {
  farmer: {
    detect: {
      title: 'واجهة المزارع — فحص أوراق النبات',
      subtitle: 'تحليل فوري للأمراض عبر الذكاء الاصطناعي وتوثيق حقلي بالموقع والتوقيت',
    },
    research: {
      title: 'واجهة المزارع — المساهمة في الأبحاث العلمية',
      subtitle: 'مشاركة صور الأوراق بهوية مجهولة تماماً لدعم الأبحاث الزراعية المفتوحة',
    },
    chat: {
      title: 'واجهة المزارع — المحادثات مع المهندسين الزراعيين',
      subtitle: 'استشارات مباشرة وموثقة مع المهندسين الزراعيين المتخصصين',
    },
    reminders: {
      title: 'واجهة المزارع — التذكيرات والمهام الزراعية',
      subtitle: 'جدولة مواعيد الري والتسميد والمكافحة وفحوصات المتابعة',
    },
  },
  engineer: {
    inbox: {
      title: 'واجهة المهندس الزراعي — صندوق الاستشارات والشبكة',
      subtitle: 'مراجعة حالات المزارعين المصابة والتصعيد البحثي مجهول المصدر مع الباحثين',
    },
  },
  researcher: {
    dataset: {
      title: 'واجهة الباحث العلمي — مستكشف البيانات البحثية',
      subtitle: 'مجموعة بيانات موثقة الجودة ومجهولة المصدر تماماً لأبحاث أمراض النبات',
    },
    outreach: {
      title: 'واجهة الباحث العلمي — مركز التواصل المباشر',
      subtitle: 'التواصل المباشر مع المهندسين الزراعيين والمزارعين لمتابعة الحالات الميدانية',
    },
  },
};

export default function App() {
  const [mockRole, setCurrentRole] = useState('farmer');
  const [activePersonaId, setLocalPersonaId] = useState(
    () => getActivePersonaForRole('farmer')?.id || 'farmer_1'
  );
  const [activeTabState, setActiveTab] = useState(DEFAULT_TAB_BY_ROLE.farmer);
  const [apiMode, setLocalApiMode] = useState(getApiMode());
  const [backendHealth, setBackendHealth] = useState({ reachable: false, model_loaded: false });
  const [healthChecked, setHealthChecked] = useState(false);
  const [user, setUser] = useState(getSessionUser());
  const [authReady, setAuthReady] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  // مع حساب حقيقي الدور الحالي يأتي مباشرة من الخادم (بدون لحظة عرض بدور خاطئ)
  const currentRole = apiMode === 'live' && user ? user.active_role : mockRole;
  const activeTab = PAGE_TITLES[currentRole]?.[activeTabState]
    ? activeTabState
    : DEFAULT_TAB_BY_ROLE[currentRole];

  // حالة ربط فحص الورقة مع المحادثة أو نافذة الأبحاث
  const [pendingScanForChat, setPendingScanForChat] = useState(null);
  const [researchModalState, setResearchModalState] = useState({
    open: false,
    prefill: null,
  });
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    const unsubMode = subscribeApiMode((mode) => setLocalApiMode(mode));
    const unsubSession = subscribeSession(setUser);
    restoreSession().then(() => setAuthReady(true));
    return () => {
      unsubMode();
      unsubSession();
    };
  }, []);

  useEffect(() => {
    if (apiMode === 'live') {
      checkBackendHealth().then((h) => {
        setBackendHealth(h);
        setHealthChecked(true);
      });
    }
  }, [apiMode, user]);

  // عند تبديل الدور نبدأ من التبويب الافتراضي للدور الجديد
  useEffect(() => {
    setActiveTab(DEFAULT_TAB_BY_ROLE[currentRole]);
  }, [currentRole]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleRoleChange = (newRole) => {
    if (apiMode === 'live') {
      switchActiveRole(newRole).catch((err) => showToast(err.message));
      return;
    }
    setCurrentRole(newRole);
    setLocalPersonaId(getActivePersonaForRole(newRole)?.id || '');
    setActiveTab(DEFAULT_TAB_BY_ROLE[newRole]);
  };

  const handlePersonaChange = (personaId) => {
    setActivePersonaId(currentRole, personaId);
    setLocalPersonaId(personaId);
    showToast('تم تبديل الملف الشخصي بنجاح.');
  };

  const handleToggleApiMode = () => {
    const next = apiMode === 'mock' ? 'live' : 'mock';
    setApiMode(next);
    showToast(
      next === 'live'
        ? 'تم التبديل إلى الاتصال المباشر بخادم (مع التراجع التلقائي عند عدم التوفر).'
        : 'تم التبديل إلى وضع المحاكاة الذكي مع بيانات عربية متكاملة.'
    );
  };

  const handleConsultEngineer = (prediction) => {
    setPendingScanForChat(prediction);
    setCurrentRole('farmer');
    setActiveTab('chat');
  };

  const handleResetDemo = () => {
    resetDemoStore();
    setPendingScanForChat(null);
    showToast('تمت إعادة ضبط البيانات والمحادثات والتذكيرات التجريبية بنجاح.');
  };

  const headerInfo =
    PAGE_TITLES[currentRole]?.[activeTab] ||
    PAGE_TITLES[currentRole]?.[DEFAULT_TAB_BY_ROLE[currentRole]];

  if (apiMode === 'live' && !user) {
    if (!authReady) return null;
    return (
      <LoginScreen
        serverDown={healthChecked && !backendHealth.reachable}
        onUseDemo={() => setApiMode('mock')}
      />
    );
  }

  return (
    <AppLayout
      user={apiMode === 'live' ? user : null}
      onOpenProfile={() => setShowProfile(true)}
      currentRole={currentRole}
      onRoleChange={handleRoleChange}
      activePersonaId={activePersonaId}
      onPersonaChange={handlePersonaChange}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pageTitle={headerInfo?.title}
      pageSubtitle={headerInfo?.subtitle}
      apiMode={apiMode}
      backendHealth={backendHealth}
      onToggleApiMode={handleToggleApiMode}
      onResetDemo={handleResetDemo}
      onOpenRegisterFarmer={() => setRegisterModalOpen(true)}
    >
      {showProfile && user && <ProfileModal user={user} onClose={() => setShowProfile(false)} />}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="mb-4 rounded-xl border border-emerald-300 bg-[#D8F3DC] px-4 py-3 text-xs font-extrabold text-[#1B4332] shadow-xs">
          {toastMessage}
        </div>
      )}

      {/* Farmer Workspace */}
      {currentRole === 'farmer' && (
        <>
          {activeTab === 'detect' && (
            <LeafDetector
              key={activePersonaId}
              onConsultEngineer={handleConsultEngineer}
              onOpenResearchModal={(prefill) =>
                setResearchModalState({ open: true, prefill })
              }
            />
          )}

          {activeTab === 'research' && (
            <ResearchUploadModal
              isModal={false}
              onSuccess={() =>
                showToast('تم إرسال العينة البحثية بهوية مجهولة تماماً إلى قاعدة البيانات.')
              }
            />
          )}

          {activeTab === 'chat' && (
            <FarmerChat
              key={activePersonaId}
              pendingScan={pendingScanForChat}
              onClearPendingScan={() => setPendingScanForChat(null)}
            />
          )}

          {activeTab === 'reminders' && <RemindersWidget key={activePersonaId} />}

          <ResearchUploadModal
            isModal={true}
            isOpen={researchModalState.open}
            prefill={researchModalState.prefill}
            onClose={() => setResearchModalState({ open: false, prefill: null })}
            onSuccess={() =>
              showToast('تمت إضافة العينة إلى قاعدة البيانات البحثية بهوية مجهولة.')
            }
          />
        </>
      )}

      {/* Agricultural Engineer Workspace */}
      {currentRole === 'engineer' && <EngineerInbox key={activePersonaId} />}

      {/* Researcher Workspace */}
      {currentRole === 'researcher' && (
        <>
          {activeTab === 'dataset' && <DatasetGallery />}
          {activeTab === 'outreach' && <ResearcherMessaging key={activePersonaId} />}
        </>
      )}

      <FarmerRegistrationModal
        isOpen={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        onRegistered={(farmer) => {
          setCurrentRole('farmer');
          setLocalPersonaId(farmer.id);
          setActiveTab('detect');
          showToast(`تم تسجيل المزارع "${farmer.name}" وتفعيل ملفه الشخصي.`);
        }}
      />
    </AppLayout>
  );
}
