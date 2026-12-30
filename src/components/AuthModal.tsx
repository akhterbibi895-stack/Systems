import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { DEMO_ACCOUNTS, useSchool } from '../context/SchoolContext';
import type { UserRole } from '../types/school';
import { Button, FieldLabel, Input, Modal, Select } from './ui/Primitives';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalTab,
    openAuthModal,
    closeAuthModal,
    loginDemo,
    loginWithCredentials,
    signUpPublic,
    addToast,
  } = useSchool();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Exclude<UserRole, 'admin'>>('parent');
  const [remember, setRemember] = useState(true);
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (forgotMode) {
      if (!email.includes('@')) {
        setError('Enter your registered email address.');
        return;
      }
      addToast('In demo mode, password reset emails are simulated. Use a demo account below.', 'info');
      setForgotMode(false);
      return;
    }
    const res = loginWithCredentials(email, password, remember);
    if (!res.ok) setError(res.error || 'Unable to sign in.');
  };

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const res = signUpPublic(fullName, email, password, role);
    if (!res.ok) setError(res.error || 'Unable to create account.');
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={() => {
        setForgotMode(false);
        setError('');
        closeAuthModal();
      }}
      title={forgotMode ? 'Reset Password' : authModalTab === 'login' ? 'Sign In — SchoolMate AI' : 'Create Account'}
      maxWidthClass="max-w-lg"
    >
      <div className="flex gap-1 p-1 rounded-xl theme-subtle mb-5">
        <button
          type="button"
          onClick={() => {
            setForgotMode(false);
            setError('');
            openAuthModal('login');
          }}
          className={`flex-1 py-2 text-xs font-medium rounded-lg cursor-pointer ${
            authModalTab === 'login'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          Login
        </button>
        <button
          type="button"
          onClick={() => {
            setForgotMode(false);
            setError('');
            openAuthModal('signup');
          }}
          className={`flex-1 py-2 text-xs font-medium rounded-lg cursor-pointer ${
            authModalTab === 'signup'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          Sign Up
        </button>
      </div>

      {error && (
        <div className="mb-4 px-3 py-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">
          {error}
        </div>
      )}

      {authModalTab === 'login' ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <FieldLabel label="Email address" htmlFor="auth-email" required />
            <Input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gghs-okhlimohla.edu.pk"
              required
            />
          </div>

          {!forgotMode && (
            <>
              <div>
                <FieldLabel label="Password" htmlFor="auth-password" required />
                <div className="relative">
                  <Input
                    id="auth-password"
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 end-2 flex items-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="rounded"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => setForgotMode(true)}
                  className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            </>
          )}

          <Button type="submit" variant="primary" className="w-full">
            {forgotMode ? 'Send Reset Link (Demo)' : 'Sign In'}
          </Button>
          {forgotMode && (
            <button
              type="button"
              onClick={() => setForgotMode(false)}
              className="w-full text-xs text-[var(--text-secondary)] hover:underline cursor-pointer"
            >
              Back to Login
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={handleSignUp} className="space-y-4">
          <div className="text-xs text-[var(--text-secondary)] p-3 rounded-lg theme-subtle">
            Public registration creates Parent / Guardian, Female Student, or Female Teacher accounts only. Admin access is assigned solely by authorized school leadership.
          </div>
          <div>
            <FieldLabel label="Full name" htmlFor="signup-name" required />
            <Input
              id="signup-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Sadia Begum"
              required
            />
          </div>
          <div>
            <FieldLabel label="Email address" htmlFor="signup-email" required />
            <Input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>
          <div>
            <FieldLabel label="Account role" htmlFor="signup-role" required />
            <Select
              id="signup-role"
              value={role}
              onChange={(e) => setRole(e.target.value as Exclude<UserRole, 'admin'>)}
            >
              <option value="parent">Parent / Guardian</option>
              <option value="student">Female Student</option>
              <option value="teacher">Female Teacher</option>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Password" htmlFor="signup-pwd" required />
              <Input
                id="signup-pwd"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel label="Confirm password" htmlFor="signup-cpwd" required />
              <Input
                id="signup-cpwd"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>
          <Button type="submit" variant="primary" className="w-full">
            Create Demo Account
          </Button>
        </form>
      )}

      {/* Clearly labeled demo accounts when Supabase Auth is not connected */}
      <div className="mt-6 pt-4 border-t theme-border">
        <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
          Quick Demo Accounts (Local Demo Mode)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((acct) => (
            <button
              key={acct.id}
              type="button"
              onClick={() => loginDemo(acct)}
              className="text-start p-2.5 rounded-lg border theme-border hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{acct.passwordHint}</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">{acct.email}</div>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
};
