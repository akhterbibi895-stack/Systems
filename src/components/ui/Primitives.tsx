import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...rest
}) => (
  <div className={`theme-surface rounded-xl ${className}`} {...rest}>
    {children}
  </div>
);

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'secondary', size = 'md', className = '', type = 'button', ...rest }) => {
  const sizeCls = size === 'sm' ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-sm min-h-[40px]';
  let variantCls = '';
  if (variant === 'primary') {
    variantCls = 'theme-accent-btn font-medium shadow-xs';
  } else if (variant === 'danger') {
    variantCls = 'bg-rose-600 text-white hover:bg-rose-700 font-medium';
  } else if (variant === 'ghost') {
    variantCls = 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] font-medium';
  } else {
    variantCls =
      'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-subtle)] font-medium';
  }
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 ${sizeCls} ${variantCls} ${className}`}
      {...rest}
    />
  );
};

export const FieldLabel: React.FC<{ label: string; htmlFor?: string; required?: boolean }> = ({
  label,
  htmlFor,
  required,
}) => (
  <label htmlFor={htmlFor} className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
    {label}
    {required && <span className="text-rose-600 ms-1">*</span>}
  </label>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className = '', ...rest }) => (
  <input
    className={`theme-input w-full rounded-lg px-3 py-2 text-sm min-h-[40px] transition-colors ${className}`}
    {...rest}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className = '', ...rest }) => (
  <select
    className={`theme-input w-full rounded-lg px-3 py-2 text-sm min-h-[40px] transition-colors ${className}`}
    {...rest}
  />
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className = '', ...rest }) => (
  <textarea
    className={`theme-input w-full rounded-lg px-3 py-2 text-sm transition-colors ${className}`}
    {...rest}
  />
);

export const StatTile: React.FC<{
  label: string;
  value: string | number;
  detail?: string;
  tone?: 'default' | 'accent' | 'positive' | 'warning' | 'danger';
}> = ({ label, value, detail, tone = 'default' }) => {
  const toneCls =
    tone === 'positive'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'warning'
      ? 'text-amber-600 dark:text-amber-400'
      : tone === 'danger'
      ? 'text-rose-600 dark:text-rose-400'
      : tone === 'accent'
      ? 'text-[var(--accent)]'
      : 'text-[var(--text-primary)]';

  return (
    <div className="theme-surface rounded-xl p-4 flex flex-col justify-between min-w-0">
      <div className="text-xs font-medium text-[var(--text-secondary)] truncate">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tracking-tight font-mono-num ${toneCls}`}>{value}</div>
      {detail && <div className="mt-1 text-xs text-[var(--text-muted)] truncate">{detail}</div>}
    </div>
  );
};

export const ScreenHeader: React.FC<{
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2">
    <div className="min-w-0">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] text-balance">
        {title}
      </h1>
      <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-2xl">{subtitle}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const SegmentedTabs: React.FC<{
  tabs: Array<{ id: string; label: string; count?: number }>;
  activeId: string;
  onChange: (id: string) => void;
}> = ({ tabs, activeId, onChange }) => (
  <div
    role="tablist"
    className="flex items-center gap-1 p-1 rounded-xl theme-subtle border theme-border overflow-x-auto no-scrollbar max-w-full"
  >
    {tabs.map((tab) => {
      const active = tab.id === activeId;
      return (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={active}
          onClick={() => onChange(tab.id)}
          className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            active
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border theme-border'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className="ms-1.5 text-[11px] font-mono-num text-[var(--text-muted)]">({tab.count})</span>
          )}
        </button>
      );
    })}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="theme-surface rounded-xl py-12 px-6 text-center">
    <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
    <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-md mx-auto">{description}</p>
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, maxWidthClass = 'max-w-2xl', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`theme-surface rounded-2xl w-full ${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b theme-border shrink-0 no-print">
          <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmModal: React.FC = () => {
  const { confirmDialog, closeConfirm } = useSchool();
  if (!confirmDialog) return null;
  return (
    <Modal open onClose={closeConfirm} title={confirmDialog.title} maxWidthClass="max-w-md">
      <p className="text-sm text-[var(--text-secondary)]">{confirmDialog.message}</p>
      <div className="mt-6 flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={closeConfirm}>
          Cancel
        </Button>
        <Button
          variant={confirmDialog.danger ? 'danger' : 'primary'}
          onClick={() => {
            confirmDialog.onConfirm();
            closeConfirm();
          }}
        >
          {confirmDialog.confirmLabel || 'Confirm'}
        </Button>
      </div>
    </Modal>
  );
};

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useSchool();
  if (!toasts.length) return null;
  return (
    <div className="fixed top-4 end-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((toast) => {
        const Icon =
          toast.kind === 'error' ? AlertTriangle : toast.kind === 'info' ? Info : CheckCircle2;
        const colorCls =
          toast.kind === 'error'
            ? 'bg-rose-600 text-white'
            : toast.kind === 'info'
            ? 'bg-slate-800 text-white'
            : 'bg-emerald-700 text-white';
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm ${colorCls}`}
          >
            <Icon className="w-4 h-4 mt-0.5 shrink-0" />
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss message"
              className="opacity-80 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
