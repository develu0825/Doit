import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`panel pointer-events-auto ${className}`}>{children}</div>;
}

export function Button({
  children,
  onClick,
  disabled,
  tone = 'primary',
  size,
  icon,
  className = '',
  type = 'button',
}: {
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'ghost' | 'danger';
  size?: 'sm';
  icon?: IconName;
  className?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`btn ${tone === 'primary' ? '' : tone} ${size ?? ''} ${className}`}>
      {icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />}
      {children}
    </button>
  );
}

export function Bar({ value, max, tone }: { value: number; max: number; tone?: 'cool' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`bar ${tone ?? ''}`}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Modal({ children, onClose, title }: { children: ReactNode; onClose?: () => void; title?: string }) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-50 grid place-items-center bg-[#0b0815]/60 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div className="panel pop-in relative max-h-[92vh] overflow-auto p-5" onClick={(e) => e.stopPropagation()}>
        {(title || onClose) && (
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-[family-name:var(--font-pixel-big)] text-base text-text">{title}</h2>
            {onClose && (
              <button onClick={onClose} className="text-dim hover:text-text" aria-label="닫기">
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
