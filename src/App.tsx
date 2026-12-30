import React from 'react';
import { SchoolProvider, useSchool } from './context/SchoolContext';
import { Header } from './components/Header';
import { WhatsAppFab } from './components/WhatsAppFab';
import { AuthModal } from './components/AuthModal';
import { ConfirmModal, ToastStack } from './components/ui/Primitives';
import { DashboardScreen } from './components/screens/DashboardScreen';
import { StudentsScreen } from './components/screens/StudentsScreen';
import { AdmissionsScreen } from './components/screens/AdmissionsScreen';
import { TeachersScreen } from './components/screens/TeachersScreen';
import { ClassesScreen } from './components/screens/ClassesScreen';
import { AttendanceScreen } from './components/screens/AttendanceScreen';
import { FeesScreen } from './components/screens/FeesScreen';
import { ExamsScreen } from './components/screens/ExamsScreen';
import { AiReportsScreen } from './components/screens/AiReportsScreen';
import { ReviewsScreen } from './components/screens/ReviewsScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';

const AppShell: React.FC = () => {
  const { activeScreen, deviceView, serverStatus, db, t, language, setActiveScreen } = useSchool();

  const deviceWidthClass =
    deviceView === 'mobile'
      ? 'max-w-[390px] mx-auto border-x theme-border shadow-xl min-h-screen'
      : deviceView === 'tablet'
      ? 'max-w-[768px] mx-auto border-x theme-border shadow-xl min-h-screen'
      : deviceView === 'laptop'
      ? 'max-w-[1280px] mx-auto min-h-screen'
      : 'w-full min-h-screen';

  const renderScreen = () => {
    switch (activeScreen) {
      case 'dashboard':
        return <DashboardScreen />;
      case 'students':
        return <StudentsScreen />;
      case 'admissions':
        return <AdmissionsScreen />;
      case 'teachers':
        return <TeachersScreen />;
      case 'classes':
        return <ClassesScreen />;
      case 'attendance':
        return <AttendanceScreen />;
      case 'fees':
        return <FeesScreen />;
      case 'exams':
        return <ExamsScreen />;
      case 'ai_reports':
        return <AiReportsScreen />;
      case 'reviews':
        return <ReviewsScreen />;
      case 'settings':
        return <SettingsScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200">
      <div className={deviceWidthClass}>
        <Header />

        {/* Honest Database Status Banner */}
        {!(serverStatus.supabaseConfigured && serverStatus.supabaseTablesReady) && (
          <div className="no-print border-b theme-border bg-amber-50/90 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-xs">
            <div className="max-w-[1440px] mx-auto px-4 py-1.5 flex items-center justify-between gap-2">
              <span className="truncate">
                {serverStatus.supabaseConfigured
                  ? `Supabase connected (${serverStatus.supabaseProjectHost || 'project'}) — run the SQL setup script to create admission tables.`
                  : t.demoModeBanner}
              </span>
              <button
                type="button"
                onClick={() => setActiveScreen('settings')}
                className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Database Setup
              </button>
            </div>
          </div>
        )}

        <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 pb-24">
          {renderScreen()}
        </main>

        <footer className="no-print border-t theme-border py-5 px-4 text-xs text-[var(--text-muted)]">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              {language === 'ur' ? db.settings.schoolNameUr : db.settings.schoolName} · {t.girlsOnlyBadge}
            </span>
            <span className="font-mono-num">
              WhatsApp: {db.settings.whatsappNumber} · Monthly Fee: PKR {db.settings.monthlyFee}
            </span>
          </div>
        </footer>
      </div>

      {/* Persistent glossy green WhatsApp floating button (Picture 3) visible on ALL 11 screens when scrolling */}
      <WhatsAppFab />
      <AuthModal />
      <ConfirmModal />
      <ToastStack />
    </div>
  );
};

export default function App() {
  return (
    <SchoolProvider>
      <AppShell />
    </SchoolProvider>
  );
}
