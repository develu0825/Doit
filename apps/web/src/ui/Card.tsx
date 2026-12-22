import type { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`pointer-events-auto rounded-2xl border border-white/10 bg-[#15121f]/85 p-4 text-white shadow-xl backdrop-blur ${className}`}>
      {children}
    </div>
  );
}

export function Button({
  children,
  onClick,
  disabled,
  variant = 'primary',
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'danger';
  className?: string;
}) {
  const styles = {
    primary: 'bg-violet-500 hover:bg-violet-400',
    ghost: 'bg-white/10 hover:bg-white/20',
    danger: 'bg-rose-500/80 hover:bg-rose-500',
  }[variant];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl px-4 py-2.5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}
