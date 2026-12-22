import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../stores/auth';
import { useGameStore } from '../../stores/game';
import { ZONE_NAMES } from '../../game/world/map';

/** 장소에 들어가거나 레벨업하면 화면 위에 RPG식 배너를 띄운다 */
export function Banners() {
  const [banner, setBanner] = useState<{ key: number; text: string; sub?: string } | null>(null);
  const zone = useGameStore((s) => s.zone);
  const level = useAuthStore((s) => s.profile?.level);
  const prevLevel = useRef(level);
  const prevZone = useRef(zone);

  useEffect(() => {
    if (zone && zone !== prevZone.current) setBanner({ key: Date.now(), text: ZONE_NAMES[zone] ?? zone, sub: '— 지역 진입 —' });
    prevZone.current = zone;
  }, [zone]);

  useEffect(() => {
    if (level && prevLevel.current && level > prevLevel.current) setBanner({ key: Date.now(), text: `LEVEL UP! Lv.${level}`, sub: '스탯 포인트 +3' });
    prevLevel.current = level;
  }, [level]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 2600);
    return () => clearTimeout(t);
  }, [banner]);

  if (!banner) return null;
  return (
    <div key={banner.key} className="rpg-banner absolute top-24 left-1/2 text-center">
      <div className="text-[11px] text-cream/70">{banner.sub}</div>
      <div className="pixel-shadow font-[family-name:var(--font-pixel-big)] text-3xl text-gold">{banner.text}</div>
    </div>
  );
}
