import alert from 'pixelarticons/svg/warning-diamond.svg?raw';
import arrowUp from 'pixelarticons/svg/arrow-up.svg?raw';
import bag from 'pixelarticons/svg/shopping-bag.svg?raw';
import book from 'pixelarticons/svg/book-open.svg?raw';
import brush from 'pixelarticons/svg/brush.svg?raw';
import check from 'pixelarticons/svg/check.svg?raw';
import chevronDown from 'pixelarticons/svg/chevron-down.svg?raw';
import chevronUp from 'pixelarticons/svg/chevron-up.svg?raw';
import clock from 'pixelarticons/svg/clock.svg?raw';
import close from 'pixelarticons/svg/close.svg?raw';
import code from 'pixelarticons/svg/code.svg?raw';
import coffee from 'pixelarticons/svg/coffee.svg?raw';
import coins from 'pixelarticons/svg/coins.svg?raw';
import copy from 'pixelarticons/svg/copy.svg?raw';
import eye from 'pixelarticons/svg/eye.svg?raw';
import fire from 'pixelarticons/svg/fire.svg?raw';
import flag from 'pixelarticons/svg/flag.svg?raw';
import logout from 'pixelarticons/svg/logout.svg?raw';
import message from 'pixelarticons/svg/message.svg?raw';
import more from 'pixelarticons/svg/more-horizontal.svg?raw';
import notes from 'pixelarticons/svg/notes.svg?raw';
import pause from 'pixelarticons/svg/pause.svg?raw';
import pin from 'pixelarticons/svg/map-pin.svg?raw';
import play from 'pixelarticons/svg/play.svg?raw';
import reload from 'pixelarticons/svg/reload.svg?raw';
import save from 'pixelarticons/svg/save.svg?raw';
import sparkles from 'pixelarticons/svg/sparkles.svg?raw';
import target from 'pixelarticons/svg/target.svg?raw';
import trophy from 'pixelarticons/svg/trophy.svg?raw';
import user from 'pixelarticons/svg/user.svg?raw';
import users from 'pixelarticons/svg/users.svg?raw';
import type { Category, Stat } from '@doit/shared';

const ICONS = {
  alert, arrowUp, bag, book, brush, check, chevronDown, chevronUp, clock, close, code, coffee, coins, copy, eye,
  fire, flag, logout, message, more, notes, pause, pin, play, reload, save, sparkles, target, trophy, user, users,
};
export type IconName = keyof typeof ICONS;

export const CATEGORY_ICON: Record<Category, IconName> = { dev: 'code', study: 'book', design: 'brush', plan: 'notes', etc: 'more' };
export const STAT_ICON: Record<Stat, IconName> = { dev: 'code', study: 'book', design: 'brush', plan: 'notes', focus: 'target' };

/** pixelarticons (MIT) 24x24 픽셀 아이콘. 색은 currentColor */
export function Icon({ name, size = 16, className = '' }: { name: IconName; size?: number; className?: string }) {
  const svg = ICONS[name].replace('<svg ', `<svg width="${size}" height="${size}" shape-rendering="crispEdges" `);
  return <span aria-hidden className={`inline-flex shrink-0 ${className}`} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
