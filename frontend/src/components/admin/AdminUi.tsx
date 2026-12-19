import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { cn } from '../../utils/cn';

/** Shared pieces for admin CRUD pages, styled with the admin light/dark tokens. */

export const fieldClass =
  'w-full h-10 px-3 rounded-btn bg-admin-raised border border-admin-border text-sm text-admin-text placeholder:text-admin-subtle focus:outline-none focus:border-brand disabled:opacity-50';
export const labelClass = 'block text-xs font-semibold text-admin-muted mb-1';

export type NoticeState = { kind: 'ok' | 'error'; text: string } | null;

export function useNotice() {
  const [notice, setNotice] = useState<NoticeState>(null);
  return {
    notice,
    clear: () => setNotice(null),
    ok: (text: string) => setNotice({ kind: 'ok', text }),
    error: (text: string) => setNotice({ kind: 'error', text }),
  };
}

export const Notice: React.FC<{ notice: NoticeState; onClose: () => void }> = ({
  notice,
  onClose,
}) =>
  notice ? (
    <div
      role="status"
      className={cn(
        'mb-4 flex items-center gap-2 rounded-btn border px-3 py-2 text-sm',
        notice.kind === 'ok'
          ? 'border-admin-good/40 bg-admin-good/10 text-admin-good'
          : 'border-admin-bad/40 bg-admin-bad/10 text-admin-bad'
      )}
    >
      <span className="flex-1">{notice.text}</span>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={onClose}
        className="cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

/** Labelled input; `children` replaces the default <input> (for selects and textareas). */
export const Field: React.FC<
  {
    id: string;
    label: string;
    hint?: string;
    className?: string;
    children?: React.ReactNode;
  } & React.InputHTMLAttributes<HTMLInputElement>
> = ({ id, label, hint, className, children, ...input }) => (
  <div className={className}>
    <label htmlFor={id} className={labelClass}>
      {label}
    </label>
    {children ?? <input id={id} className={fieldClass} {...input} />}
    {hint && <p className="mt-1 text-[11px] text-admin-subtle">{hint}</p>}
  </div>
);

/**
 * Form dialog rendered over the page (portal so the admin top bar can't cover it).
 * The portal sits outside .admin-root, so it copies the theme attribute to keep the tokens.
 */
export const FormDialog: React.FC<{
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
  canSubmit: boolean;
  pending?: boolean;
  error?: string | null;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ title, onClose, onSubmit, submitLabel, canSubmit, pending, error, wide, children }) => {
  const theme = document.querySelector('.admin-root')?.getAttribute('data-theme') ?? 'dark';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      data-theme={theme}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="admin-root fixed inset-0 z-[100] flex items-start justify-center px-4 py-10 bg-black/60 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit && !pending) onSubmit();
        }}
        className={cn(
          'w-full rounded-2xl bg-admin-surface border border-admin-border p-5 space-y-4 text-admin-text shadow-2xl',
          wide ? 'max-w-2xl' : 'max-w-md'
        )}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 text-admin-muted hover:text-admin-text cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
        {error && (
          <p role="alert" className="text-sm text-admin-bad">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-btn border border-admin-border text-sm font-semibold text-admin-text hover:bg-admin-raised cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!canSubmit || pending}
            className="h-10 px-4 rounded-btn bg-brand text-white text-sm font-bold hover:bg-brand/90 disabled:opacity-40 cursor-pointer"
          >
            {pending ? 'Đang lưu...' : submitLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};

export const SearchBox: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}> = ({ value, onChange, placeholder }) => (
  <label className="relative flex items-center">
    <Search className="absolute left-2.5 w-4 h-4 text-admin-muted pointer-events-none" />
    <input
      type="search"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-56 pl-8 pr-3 rounded-btn bg-admin-surface border border-admin-border text-sm text-admin-text placeholder:text-admin-subtle focus:outline-none focus:border-brand"
    />
  </label>
);

/** Segmented filter (status tabs) with optional counts. */
export function FilterTabs<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-btn border border-admin-border p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer whitespace-nowrap',
            value === o.value
              ? 'bg-admin-chart text-white'
              : 'text-admin-muted hover:text-admin-text'
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="tabular-nums opacity-80"> ({o.count})</span>}
        </button>
      ))}
    </div>
  );
}

export const Chip: React.FC<{
  tone: 'good' | 'warn' | 'bad' | 'info' | 'muted';
  children: React.ReactNode;
}> = ({ tone, children }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap',
      {
        good: 'text-admin-good border-admin-good/40',
        warn: 'text-admin-warn border-admin-warn/40',
        bad: 'text-admin-bad border-admin-bad/40',
        info: 'text-admin-chart border-admin-chart/40',
        muted: 'bg-admin-raised text-admin-muted border-admin-border',
      }[tone]
    )}
  >
    {children}
  </span>
);

export const AddButton: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({
  onClick,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-btn bg-brand text-white text-sm font-bold hover:bg-brand/90 cursor-pointer"
  >
    {children}
  </button>
);

export const TableShell: React.FC<{ minWidth?: string; children: React.ReactNode }> = ({
  minWidth = '760px',
  children,
}) => (
  <div className="rounded-2xl bg-admin-surface border border-admin-border overflow-x-auto">
    <table className="w-full text-sm" style={{ minWidth }}>
      {children}
    </table>
  </div>
);

export const thClass = 'px-4 py-3 font-semibold';
export const tdClass = 'px-4 py-3';

/** Icon button in a table row; the label is its accessible name and tooltip. */
export const RowButton: React.FC<{
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, onClick, children }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={onClick}
    className="p-2 rounded-btn text-admin-muted hover:text-admin-text hover:bg-admin-raised cursor-pointer"
  >
    {children}
  </button>
);

/** Image with an icon placeholder when there is no URL or the image fails to load. */
export const Thumb: React.FC<{
  url: string | null | undefined;
  icon: React.ComponentType<{ className?: string }>;
  className: string;
  alt?: string;
}> = ({ url, icon: Icon, className, alt = '' }) => {
  const [failed, setFailed] = useState<string | null>(null);
  return url && failed !== url ? (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(url)}
      className={cn('object-cover bg-admin-raised shrink-0', className)}
    />
  ) : (
    <span
      className={cn('bg-admin-raised grid place-items-center shrink-0', className)}
      aria-hidden="true"
    >
      <Icon className="w-1/3 max-w-6 h-auto text-admin-subtle" />
    </span>
  );
};

/** Empty string -> null, so optional text fields can be cleared. */
export const orNull = (v: string) => (v.trim() === '' ? null : v.trim());
