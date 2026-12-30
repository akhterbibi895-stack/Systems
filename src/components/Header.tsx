import React, { useState } from 'react';
import {
  Bell,
  Globe,
  LogIn,
  LogOut,
  Palette,
  Settings,
  UserPlus,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { ALL_THEMES, HEADER_NAV_SCREENS } from '../utils/i18n';
import { resolveAssetUrl } from '../utils/assetUrl';

export const Header: React.FC = () => {
  const {
    db,
    activeScreen,
    setActiveScreen,
    theme,
    setTheme,
    language,
    setLanguage,
    t,
    currentUser,
    openAuthModal,
    logout,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useSchool();

  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const logoSrc = resolveAssetUrl(db.settings.logoUrl, 'assets/school-logo.jpg');

  return (
    <header className="sticky top-0 z-40 shadow-md no-print">
      {/* Upper School Identity Band featuring Picture 1 campus photo & Picture 2 circular crest logo */}
      <div
        className="relative overflow-hidden"
        style={{ backgroundColor: 'var(--header-bg)', color: 'var(--header-text)' }}
      >
        {/* Clean campus photograph (Picture 1) blended softly behind the header */}
        <img
          src={resolveAssetUrl('/assets/school-header-photo.jpg')}
          alt="Government Girls High School, Okhli Mohla campus"
          className="absolute inset-0 w-full h-full object-cover object-[center_22%] opacity-45 pointer-events-none select-none"
          referrerPolicy="no-referrer"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(7,15,28,0.92) 0%, rgba(7,15,28,0.68) 45%, rgba(7,15,28,0.90) 100%)',
          }}
        />

        <div className="relative max-w-[1440px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          {/* School Crest Logo (Picture 2) & Name */}
          <button
            type="button"
            onClick={() => setActiveScreen('dashboard')}
            className="flex items-center gap-3 text-start min-w-0 cursor-pointer group"
          >
            <img
              src={logoSrc}
              alt="Government Girls High School Okhli Mohla Emblem"
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border-2 border-amber-300/80 shadow-md bg-white shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap">
                  {t.appName}
                </span>
              </div>
              <div className="text-xs text-white/85 truncate max-w-[200px] sm:max-w-md">
                {language === 'ur' ? db.settings.schoolNameUr : db.settings.schoolName}
              </div>
            </div>
          </button>

          {/* Compact Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language EN / UR Switcher */}
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
              aria-label="Switch language between English and Urdu"
              className="h-9 px-2.5 rounded-lg bg-white/12 hover:bg-white/22 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'اردو' : 'EN'}</span>
            </button>

            {/* 4-Theme Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setThemeMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Select application theme"
                aria-expanded={themeMenuOpen}
                className="h-9 px-2.5 rounded-lg bg-white/12 hover:bg-white/22 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {language === 'ur'
                    ? ALL_THEMES.find((x) => x.id === theme)?.nameUr
                    : ALL_THEMES.find((x) => x.id === theme)?.nameEn}
                </span>
              </button>

              {themeMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setThemeMenuOpen(false)} />
                  <div className="absolute end-0 mt-2 w-44 z-50 theme-surface rounded-xl p-1.5 shadow-xl">
                    {ALL_THEMES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTheme(item.id);
                          setThemeMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs rounded-lg text-start cursor-pointer ${
                          theme === item.id
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: item.swatch }}
                        />
                        <span>{language === 'ur' ? item.nameUr : item.nameEn}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setThemeMenuOpen(false);
                }}
                aria-label={`${t.notifications} (${unreadNotificationsCount} ${t.unread})`}
                aria-expanded={notifOpen}
                className="relative h-9 w-9 rounded-lg bg-white/12 hover:bg-white/22 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-num">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute end-0 mt-2 w-80 max-w-[90vw] z-50 theme-surface rounded-xl shadow-xl overflow-hidden">
                    <div className="px-4 py-3 border-b theme-border flex items-center justify-between">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {t.notifications}
                      </span>
                      {unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          {t.markAllRead}
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-color)]">
                      {db.notifications.length === 0 ? (
                        <div className="p-4 text-xs text-[var(--text-muted)] text-center">
                          {t.noNotifications}
                        </div>
                      ) : (
                        db.notifications.slice(0, 6).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id);
                              setNotifOpen(false);
                              setActiveScreen('ai_reports');
                            }}
                            className={`w-full text-start p-3 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer ${
                              !n.read ? 'bg-[var(--accent-soft)]/35' : ''
                            }`}
                          >
                            <div className="text-xs font-semibold text-[var(--text-primary)]">
                              {language === 'ur' ? n.titleUr : n.title}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                              {language === 'ur' ? n.messageUr : n.message}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] mt-1 font-mono-num">
                              {n.date} {!n.read ? `· ${t.unread}` : ''}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Settings button (Screen 11 — keeps main horizontal nav row strictly at 10 screens!) */}
            <button
              type="button"
              onClick={() => setActiveScreen('settings')}
              aria-label={t.settings}
              className={`h-9 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeScreen === 'settings'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'bg-white/12 hover:bg-white/22 text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{t.settings}</span>
            </button>

            {/* Login / Sign Up or Active Profile */}
            <div className="hidden sm:flex items-center gap-1.5 ps-1 border-s border-white/20">
              {currentUser.email ? (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveScreen('settings')}
                    className="h-9 px-2.5 rounded-lg bg-white/12 hover:bg-white/22 text-white flex items-center gap-2 text-xs cursor-pointer"
                    title={currentUser.email}
                  >
                    <span className="w-6 h-6 rounded-full bg-amber-300 text-slate-950 text-[11px] font-bold flex items-center justify-center shrink-0">
                      {currentUser.avatarInitials}
                    </span>
                    <span className="hidden xl:inline max-w-[110px] truncate capitalize">
                      {currentUser.role}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    aria-label={t.logout}
                    className="h-9 w-9 rounded-lg bg-white/12 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="h-9 px-2.5 rounded-lg bg-white/12 hover:bg-white/22 text-white text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{t.login}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signup')}
                    className="h-9 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{t.signUp}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Single Horizontal Row: EXACTLY 10 Primary Screen Navigation Items */}
      <nav
        aria-label="Primary school navigation"
        className="bg-[var(--bg-surface)] border-b theme-border"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {HEADER_NAV_SCREENS.map((item) => {
            const isActive = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveScreen(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-3.5 py-3 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {language === 'ur' ? item.ur : item.en}
                {isActive && (
                  <span
                    className="absolute bottom-0 inset-x-2 h-[2.5px] rounded-t-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
