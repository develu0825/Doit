import { useEffect } from 'react';
import { buildLounge } from '../game/world/cafe';
import { FACING_ANGLE } from '../game/avatar/model';
import { gameEvents, useGameStore } from '../stores/game';
import { useRoomStore } from '../stores/room';
import { useStudyStore } from '../stores/study';

const AWAY_AFTER_MS = 5000;

/**
 * 크롬을 안 보고 있으면(탭이 숨겨진 채 5초) 2층 라운지 빈자리에 가서 엎드려 잔다.
 * 작업 중이면 IDE 에 있을 수 있으니 그대로 둔다. 돌아오면 그 자리에서 일어난다.
 * 탭이 숨겨지면 게임 루프가 멈추므로, 걸어가는 대신 상태만 바꿔서 다른 사람들에게 보이게 한다.
 */
export function useAwaySleep() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const goSleep = () => {
      const sess = useStudyStore.getState().session;
      if (sess?.status === 'active') return;
      const lounge = buildLounge();
      const others = Object.values(useRoomStore.getState().others);
      const taken = new Set(
        others.filter((o) => (o.floor ?? 1) === 2 && ['sleep', 'lie', 'lean', 'sit'].includes(o.pose)).map((o) => `${Math.floor(o.col)},${Math.floor(o.row)}`),
      );
      const free = lounge.seats.filter((s) => !taken.has(`${s.col},${s.row}`));
      const seat = free[Math.floor(Math.random() * free.length)];
      if (!seat) return;
      useGameStore.setState({
        away: true,
        floor: 2,
        seatId: seat.id,
        zone: seat.zone,
        wakeAt: { col: seat.col, row: seat.row, facing: seat.facing },
        pos: { col: seat.col + 0.5, row: seat.row + 0.5, facing: seat.facing, angle: FACING_ANGLE[seat.facing], pose: seat.rest ?? 'sleep' },
      });
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        timer = setTimeout(goSleep, AWAY_AFTER_MS);
        return;
      }
      if (timer) clearTimeout(timer);
      timer = null;
      if (useGameStore.getState().away) {
        useGameStore.setState({ away: false, arrivedVia: 'wake', seatId: null });
        gameEvents.emit('restartScene');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (timer) clearTimeout(timer);
    };
  }, []);
}
