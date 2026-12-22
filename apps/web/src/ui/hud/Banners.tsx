import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../stores/auth';

/** 레벨업하면 화면 위에 잠깐 띄운다 */
export function Banners() {
  const [banner, setBanner] = useState<{ key: number; text: string } | null>(null);
  const level = useAuthStore((s) => s.profile?.level);
  const prev = useRef(level);

  useEffect(() => {
    if (level && prev.current && level > prev.current) setBanner({ key: Date.now(), text: `Lv.${level}` });
    prev.current = level;
  }, [level]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 2600);
    return () => clearTimeout(t);
  }, [banner]);

  if (!banner) return null;
  return (
    <div key={banner.key} className="banner panel absolute top-6 left-1/2 px-5 py-2.5 text-center">
      <div className="label">LEVEL UP</div>
      <div className="font-[family-name:var(--font-pixel-big)] text-xl text-accent-soft">{banner.text}</div>
    </div>
  );
}
