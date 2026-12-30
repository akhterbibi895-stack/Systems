import React, { useState } from 'react';
import { Monitor, RotateCcw, Smartphone, Tablet } from 'lucide-react';
import { DEMO_ACCOUNTS, useSchool } from '../../context/SchoolContext';
import type { DeviceViewMode, ThemeId } from '../../types/school';
import { ALL_THEMES } from '../../utils/i18n';
import { resolveAssetUrl } from '../../utils/assetUrl';
import {
  Button,
  Card,
  FieldLabel,
  Input,
  ScreenHeader,
  SegmentedTabs,
} from '../ui/Primitives';

type SettingsTab =
  | 'school'
  | 'appearance'
  | 'language'
  | 'device'
  | 'account'
  | 'notifications';

export const SettingsScreen: React.FC = () => {
  const {
    db,
    theme,
    setTheme,
    language,
    setLanguage,
    deviceView,
    setDeviceView,
    currentUser,
    loginDemo,
    logout,
    updateSettings,
    resetDemoData,
    requestConfirm,
    t,
  } = useSchool();

  const [tab, setTab] = useState<SettingsTab>('school');
  const [schoolForm, setSchoolForm] = useState({
    schoolName: db.settings.schoolName,
    schoolNameUr: db.settings.schoolNameUr,
    address: db.settings.address,
    contactNumber: db.settings.contactNumber,
    whatsappNumber: db.settings.whatsappNumber,
    monthlyFee: String(db.settings.monthlyFee),
    admissionFee: String(db.settings.admissionFee),
  });

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateSettings({ logoUrl: String(reader.result || '/assets/school-logo.jpg') });
    };
    reader.readAsDataURL(file);
  };

  const deviceOptions: Array<{ id: DeviceViewMode; label: string; icon: React.ReactNode; desc: string }> = [
    { id: 'auto', label: 'Auto', icon: <Monitor className="w-5 h-5" />, desc: 'Adapts naturally to your real screen width.' },
    { id: 'mobile', label: 'Mobile (390px)', icon: <Smartphone className="w-5 h-5" />, desc: 'Single-column touch-friendly preview frame.' },
    { id: 'tablet', label: 'Tablet (768px)', icon: <Tablet className="w-5 h-5" />, desc: 'Balanced two-column tablet layout preview.' },
    { id: 'laptop', label: 'Laptop (1280px)', icon: <Monitor className="w-5 h-5" />, desc: 'Wide full-featured desktop preview.' },
  ];

  return (
    <div className="space-y-5">
      <ScreenHeader title={t.settingsScreen.title} subtitle={t.settingsScreen.subtitle} />

      <SegmentedTabs
        activeId={tab}
        onChange={(id) => setTab(id as SettingsTab)}
        tabs={[
          { id: 'school', label: 'School Info' },
          { id: 'appearance', label: 'Appearance' },
          { id: 'language', label: 'Language' },
          { id: 'device', label: 'Device View' },
          { id: 'account', label: 'Account' },
          { id: 'notifications', label: 'Notifications' },
        ]}
      />

      {tab === 'school' && (
        <Card className="p-5 max-w-3xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b theme-border">
            <img
              src={resolveAssetUrl(db.settings.logoUrl, 'assets/school-logo.jpg')}
              alt="Current school logo"
              className="w-20 h-20 rounded-full object-cover border-2 border-amber-300 bg-white shrink-0"
            />
            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-[var(--text-primary)]">Official School Crest Logo</div>
              <p className="text-xs text-[var(--text-muted)]">Upload a new PNG/JPG crest to replace the default Okhli Mohla emblem.</p>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center px-3 py-1.5 rounded-lg border theme-border text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer">
                  Replace Logo
                  <input type="file" accept="image/*" onChange={handleLogoChange} className="sr-only" />
                </label>
                <Button size="sm" variant="ghost" onClick={() => updateSettings({ logoUrl: '/assets/school-logo.jpg' })}>
                  Restore Default
                </Button>
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateSettings({
                schoolName: schoolForm.schoolName.trim(),
                schoolNameUr: schoolForm.schoolNameUr.trim(),
                address: schoolForm.address.trim(),
                contactNumber: schoolForm.contactNumber.trim(),
                whatsappNumber: schoolForm.whatsappNumber.trim(),
                monthlyFee: Math.max(0, Number(schoolForm.monthlyFee) || 20),
                admissionFee: Math.max(0, Number(schoolForm.admissionFee) || 0),
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <FieldLabel label="School Name (English)" />
              <Input value={schoolForm.schoolName} onChange={(e) => setSchoolForm({ ...schoolForm, schoolName: e.target.value })} />
            </div>
            <div>
              <FieldLabel label="School Name (Urdu)" />
              <Input dir="rtl" value={schoolForm.schoolNameUr} onChange={(e) => setSchoolForm({ ...schoolForm, schoolNameUr: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel label="Address" />
              <Input value={schoolForm.address} onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })} />
            </div>
            <div>
              <FieldLabel label="Contact Number" />
              <Input value={schoolForm.contactNumber} onChange={(e) => setSchoolForm({ ...schoolForm, contactNumber: e.target.value })} />
            </div>
            <div>
              <FieldLabel label="WhatsApp Number" />
              <Input value={schoolForm.whatsappNumber} onChange={(e) => setSchoolForm({ ...schoolForm, whatsappNumber: e.target.value })} />
            </div>
            <div>
              <FieldLabel label="Monthly Fee (PKR)" />
              <Input type="number" min={0} value={schoolForm.monthlyFee} onChange={(e) => setSchoolForm({ ...schoolForm, monthlyFee: e.target.value })} />
            </div>
            <div>
              <FieldLabel label="Admission Fee (PKR)" />
              <Input type="number" min={0} value={schoolForm.admissionFee} onChange={(e) => setSchoolForm({ ...schoolForm, admissionFee: e.target.value })} />
            </div>
            <div className="sm:col-span-2 p-3 rounded-lg theme-subtle text-xs text-[var(--text-secondary)]">
              Policies enforced: <strong>Girls-Only Student Enrollment</strong> · <strong>Female-Only Teachers & Staff</strong>
            </div>
            <div className="sm:col-span-2 flex justify-between items-center gap-2 pt-2">
              <Button
                variant="danger"
                size="sm"
                onClick={() =>
                  requestConfirm({
                    title: 'Reset Demo Database',
                    message: 'Restore the initial 400 female students, 17 female teachers, and PKR 8,000 monthly fee records?',
                    confirmLabel: 'Reset Demo Data',
                    danger: true,
                    onConfirm: resetDemoData,
                  })
                }
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Demo Data
              </Button>
              <Button type="submit" variant="primary">Save School Info</Button>
            </div>
          </form>
        </Card>
      )}

      {tab === 'appearance' && (
        <Card className="p-5 max-w-2xl">
          <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1">Application Theme</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-4">Your selected theme applies globally and persists across visits.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ALL_THEMES.map((item) => {
              const active = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id as ThemeId)}
                  className={`p-4 rounded-xl border text-start flex items-center gap-3 cursor-pointer transition-colors ${
                    active ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'theme-border hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span className="w-9 h-9 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: item.swatch }} />
                  <div>
                    <div className="font-semibold text-sm text-[var(--text-primary)]">{item.nameEn}</div>
                    <div className="text-xs text-[var(--text-muted)]">{item.nameUr}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {tab === 'language' && (
        <Card className="p-5 max-w-xl space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Language & Layout Direction</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`p-4 rounded-xl border text-start cursor-pointer ${
                language === 'en' ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'theme-border'
              }`}
            >
              <div className="font-semibold text-sm text-[var(--text-primary)]">English (LTR)</div>
              <div className="text-xs text-[var(--text-muted)] mt-1">Left-to-right navigation & typography</div>
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ur')}
              className={`p-4 rounded-xl border text-start cursor-pointer ${
                language === 'ur' ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'theme-border'
              }`}
            >
              <div className="font-semibold text-sm text-[var(--text-primary)]">اردو (RTL)</div>
              <div className="text-xs text-[var(--text-muted)] mt-1">دائیں سے بائیں ترتیب اور نستعلیق فونٹ</div>
            </button>
          </div>
        </Card>
      )}

      {tab === 'device' && (
        <Card className="p-5 max-w-2xl space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Responsive Device View Preview</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Switching preview width keeps your active screen and unsaved form inputs intact.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {deviceOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDeviceView(opt.id)}
                className={`p-4 rounded-xl border text-start flex items-start gap-3 cursor-pointer ${
                  deviceView === opt.id ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'theme-border hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span className="text-[var(--accent)] mt-0.5">{opt.icon}</span>
                <div>
                  <div className="font-semibold text-sm text-[var(--text-primary)]">{opt.label}</div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">{opt.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {tab === 'account' && (
        <Card className="p-5 max-w-2xl space-y-4">
          <div className="flex items-center justify-between gap-3 pb-4 border-b theme-border">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">{currentUser.name}</div>
              <div className="text-xs text-[var(--text-secondary)]">
                {currentUser.email || 'Guest'} · Role: <span className="capitalize font-medium">{currentUser.role}</span>
              </div>
            </div>
            <Button variant="danger" size="sm" onClick={logout}>{t.logout}</Button>
          </div>
          <div>
            <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">Switch Demo Role Account</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.id}
                  type="button"
                  onClick={() => loginDemo(acct)}
                  className="p-3 rounded-lg border theme-border text-start hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{acct.passwordHint}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{acct.email}</div>
                </button>
              ))}
            </div>
          </div>
        </Card>
      )}

      {tab === 'notifications' && (
        <Card className="p-5 max-w-xl space-y-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Notification Preferences</h2>
          {(['admissions', 'attendance', 'fees', 'exams'] as const).map((key) => (
            <label key={key} className="flex items-center justify-between py-2 border-b theme-border last:border-0 text-sm cursor-pointer">
              <span className="capitalize text-[var(--text-primary)]">{key} alerts</span>
              <input
                type="checkbox"
                checked={db.settings.notificationsEnabled[key]}
                onChange={(e) =>
                  updateSettings({
                    notificationsEnabled: { ...db.settings.notificationsEnabled, [key]: e.target.checked },
                  })
                }
              />
            </label>
          ))}
        </Card>
      )}
    </div>
  );
};
