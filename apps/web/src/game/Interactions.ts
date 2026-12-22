import Phaser from 'phaser';
import { Aquarium } from './Aquarium';
import type { CatSprite } from './CatSprite';
import { ContextMenu, isClick } from './ContextMenu';
import type { CafeMap } from './world/cafe';
import { useGameStore } from '../stores/game';

type Who = { col: number; row: number } | undefined;

/** 남은 쿨타임 표시: "(7초)" */
const wait = (readyAt: number, now: number) => `(${Math.ceil((readyAt - now) / 1000)}초)`;

/**
 * 고양이(쓰다듬기·츄르)와 어항(밥 주기) 클릭 메뉴. 반응은 내 화면에서만 보인다 (동기화 안 함).
 *
 * 씬의 클릭 이동(pointerup)과 겹치지 않게: 고양이·어항·메뉴 항목의 pointerup 에서
 * 이벤트 전파를 멈춘다 (Phaser 는 오브젝트 이벤트가 먼저 오고, 멈추면 씬 pointerup 이 안 온다).
 * 드래그(화면 이동)였으면 멈추지 않고 씬에 넘긴다.
 */
export function setupInteractions(scene: Phaser.Scene, map: CafeMap, cats: CatSprite[], player: () => Who) {
  const menu = new ContextMenu(scene);
  const me = () => (useGameStore.getState().spectator ? undefined : player());

  for (const cat of cats) {
    cat.on('pointerup', (p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      if (!isClick(p)) return;
      ev.stopPropagation();
      if (useGameStore.getState().spectator) return;
      const now = Date.now();
      const face = () => {
        const w = me();
        return w ? { col: w.col, row: w.row } : null;
      };
      menu.open(p.worldX, p.worldY, cat.def.name, [
        { label: '쓰다듬기', onSelect: () => cat.react('pet', face(), Date.now()) },
        {
          label: now < cat.treatReadyAt ? `츄르 주기 ${wait(cat.treatReadyAt, now)}` : '츄르 주기',
          disabled: now < cat.treatReadyAt,
          onSelect: () => cat.react('treat', face(), Date.now()),
        },
      ]);
    });
  }

  const tank = Aquarium.create(scene, map);
  if (tank) {
    tank.hit.on('pointerup', (p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      if (!isClick(p)) return;
      ev.stopPropagation();
      if (useGameStore.getState().spectator) return;
      const now = Date.now();
      const x = tank.tankX(p.worldX);
      menu.open(p.worldX, p.worldY, '어항', [
        {
          label: now < tank.feedReadyAt ? `밥 주기 ${wait(tank.feedReadyAt, now)}` : '밥 주기',
          disabled: now < tank.feedReadyAt,
          onSelect: () => tank.feed(Date.now(), x),
        },
      ]);
    });
  }
}
