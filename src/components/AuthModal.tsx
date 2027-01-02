import React, { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Button, FieldLabel, Input, Modal } from './ui/Primitives';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalTab,
    openAuthModal,
    closeAuthModal,
    loginWithCredentials,
    signUpPublic,
    resetPassword,
    addToast,
  } = useSchool();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      if (forgotMode) {
        const res = await resetPassword(email);
        if (!res.ok) {
          setError(res.error || 'Could not send reset email.');
          return;
        }
        addToast('Password reset email sent. Check your inbox.', 'success');
        setInfo('Password reset link sent to your email address.');
        setForgotMode(false);
        return;
      }
      const res = await loginWithCredentials(email, password);
      if (!res.ok) {
        setError(res.error || 'Unable to sign in.');
        return;
      }
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await signUpPublic(fullName, email, password);
      if (!res.ok) {
        setError(res.error || 'Unable to create account.');
        return;
      }
      if (res.needsEmailConfirm) {
        setInfo('Account created! Please check your email inbox to verify your account, then sign in.');
        setPassword('');
        setConfirmPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={() => {
        setForgotMode(false);
        setError('');
        setInfo('');
        closeAuthModal();
      }}
      title={forgotMode ? 'Reset Password' : authModalTab === 'login' ? 'Sign In — SchoolMate AI' : 'Create Account'}
      maxWidthClass="max-w-md"
    >
      <div className="flex gap-1 p-1 rounded-xl theme-subtle mb-5">
        <button
          type="button"
          onClick={() => {
            setForgotMode(false);
            setError('');
            setInfo('');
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
            setInfo('');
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
      {info && (
        <div className="mb-4 px-3 py-2.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
          {info}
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
              placeholder="you@example.com"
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

              <div className="flex items-center justify-end text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfo('');
                    setForgotMode(true);
                  }}
                  className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            </>
          )}

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{forgotMode ? 'Send Reset Link' : 'Sign In'}</span>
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
            Public sign-ups create standard <strong>Parent / Guardian</strong> accounts only. Admin and Teacher roles can only be assigned by school leadership in Supabase.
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Password" htmlFor="signup-pwd" required />
              <Input
                id="signup-pwd"
                type="password"
                minLength={6}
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
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>
          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Create Account</span>
          </Button>
        </form>
      )}
    </Modal>
  );
};
