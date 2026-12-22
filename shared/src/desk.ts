/** 앉으면 책상에 생기는 소품(노트북·음료) 종류. 서버 검증과 클라이언트 그리기가 같이 쓴다. */

export const LAPTOPS = [
  { id: 'silver', label: '실버 알루미늄' },
  { id: 'spacegray', label: '스페이스 그레이' },
  { id: 'blackred', label: '블랙 레드 포인트' },
  { id: 'graphite', label: '그라파이트 슬림' },
  { id: 'white2in1', label: '화이트 투인원' },
  { id: 'gaming', label: '게이밍 RGB' },
  { id: 'mint', label: '파스텔 민트' },
] as const;

export const DRINKS = [
  { id: 'icedAmericano', label: '아이스 아메리카노' },
  { id: 'latte', label: '따뜻한 라떼' },
  { id: 'chocoLatte', label: '초코라떼' },
  { id: 'strawberrySmoothie', label: '딸기 스무디' },
  { id: 'greenTeaLatte', label: '녹차 라떼' },
  { id: 'lemonade', label: '레몬에이드' },
  { id: 'bubbleTea', label: '버블티' },
] as const;

export type LaptopId = (typeof LAPTOPS)[number]['id'];
export type DrinkId = (typeof DRINKS)[number]['id'];

export interface Desk {
  laptop: LaptopId;
  drink: DrinkId;
}

export const DEFAULT_DESK: Desk = { laptop: 'silver', drink: 'icedAmericano' };

export const isLaptopId = (v: unknown): v is LaptopId => typeof v === 'string' && LAPTOPS.some((l) => l.id === v);
export const isDrinkId = (v: unknown): v is DrinkId => typeof v === 'string' && DRINKS.some((d) => d.id === v);

/** 저장된 값이 없거나 모르는 id면 기본값으로 (옛 클라이언트, 손상된 값) */
export function normalizeDesk(v: unknown): Desk {
  const o = (v && typeof v === 'object' ? v : {}) as { laptop?: unknown; drink?: unknown };
  return {
    laptop: isLaptopId(o.laptop) ? o.laptop : DEFAULT_DESK.laptop,
    drink: isDrinkId(o.drink) ? o.drink : DEFAULT_DESK.drink,
  };
}
