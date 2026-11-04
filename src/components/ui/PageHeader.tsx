import React from "react";

/** Standard page opening: eyebrow, serif title, one-paragraph lede, optional actions on the right. */
export function PageHeader({
  eyebrow,
  title,
  lede,
  actions,
  children
}: {
  eyebrow?: string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 mb-8 border-b border-[var(--rule)]">
      <div className="space-y-2 min-w-0">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {lede && <div className="page-lede">{lede}</div>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  );
}

/** Centred empty state with an optional call to action. */
export function EmptyState({
  icon,
  title,
  children,
  action
}: {
  icon?: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="card card-pad text-center py-14 space-y-3">
      {icon && (
        <div className="w-12 h-12 rounded-full bg-[var(--paper)] border border-[var(--rule)] flex items-center justify-center mx-auto text-[var(--stamp)]">
          {icon}
        </div>
      )}
      <h3 className="text-[20px] font-serif font-semibold text-[var(--ink)]">{title}</h3>
      {children && <div className="text-[14px] text-[var(--ink-soft)] max-w-md mx-auto">{children}</div>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
