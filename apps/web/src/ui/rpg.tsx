import type { ReactNode } from 'react';

export function Window({ children, title, className = '' }: { children: ReactNode; title?: ReactNode; className?: string }) {
  return (
    <div className={`rpg-window pointer-events-auto p-4 ${className}`}>
      {title && (
        <div className="-mt-7 mb-2 flex justify-center">
          <span className="rpg-title text-sm">{title}</span>
        </div>
      )}
      {children}
    </div>
  );
}

export function Btn({
  children,
  onClick,
  disabled,
  tone = 'gold',
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'gold' | 'blue' | 'red' | 'ghost';
  className?: string;
}) {
  return (
    <button onClick={onClick} disabled={disabled} className={`rpg-btn ${tone === 'gold' ? '' : tone} ${className}`}>
      {children}
    </button>
  );
}

export function Bar({ value, max, label, tone }: { value: number; max: number; label?: string; tone?: 'green' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`rpg-bar ${tone ?? ''}`}>
      <i style={{ width: `${pct}%` }} />
      {label && <span>{label}</span>}
    </div>
  );
}

/** 화면 전체를 덮는 모달 배경 */
export function Modal({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-50 grid place-items-center bg-black/55 p-4" onClick={onClose}>
      <div className="rpg-pop" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
