import Phaser from 'phaser';

export interface MenuItem {
  label: string;
  /** 쿨타임 같은 이유로 지금은 못 고를 때 (흐리게, 눌러도 아무 일 없음) */
  disabled?: boolean;
  onSelect: () => void;
}

const BG = 0x21170f;
const TEXT = '#f6ead8';
const ACCENT = '#ffba78';
const ACCENT_N = 0xffba78;
const DIM = '#8a7a68';
const FONT = 'Galmuri11, sans-serif';
const ROW_H = 22;
const PAD_X = 10;
const PAD_Y = 5;
/** 이만큼 넘게 움직였으면 클릭이 아니라 드래그 */
const CLICK_SLOP = 8;

/** 포인터를 떼기 전에 거의 안 움직였으면 클릭 */
export function isClick(p: Phaser.Input.Pointer) {
  return Math.hypot(p.upX - p.downX, p.upY - p.downY) <= CLICK_SLOP;
}

type StopEvent = Phaser.Types.Input.EventData;

/**
 * 캔버스 안 작은 우클릭식 메뉴 (고양이·어항 클릭).
 * 월드 좌표에 두되 카메라 확대 비율의 역수로 줄여서 화면에서는 늘 같은 크기로 보인다.
 * - 항목을 누르면(pointerup) 이벤트 전파를 멈춰서 씬의 클릭 이동이 같이 일어나지 않는다
 * - 메뉴 밖을 누르거나 ESC, 휠(확대)이면 닫힌다
 */
export class ContextMenu {
  private box: Phaser.GameObjects.Container | null = null;

  constructor(private scene: Phaser.Scene) {
    const onDown = (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.box && !over.some((o) => o.getData('ctxMenu'))) this.close();
    };
    const onWheel = () => this.close();
    const onEsc = () => this.close();
    scene.input.on('pointerdown', onDown);
    scene.input.on('wheel', onWheel);
    scene.input.keyboard?.on('keydown-ESC', onEsc);
    const cleanup = () => {
      scene.input.off('pointerdown', onDown);
      scene.input.off('wheel', onWheel);
      scene.input.keyboard?.off('keydown-ESC', onEsc);
      this.box = null;
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    scene.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  get isOpen() {
    return !!this.box;
  }

  /** (wx, wy) 월드 좌표 옆에 연다. title 은 맨 위 작은 머리글 */
  open(wx: number, wy: number, title: string, items: MenuItem[]) {
    this.close();
    const s = this.scene;
    const cam = s.cameras.main;
    const box = s.add.container(0, 0).setDepth(1e6 + 20);
    const head = s.add.text(PAD_X, PAD_Y, title, { fontFamily: FONT, fontSize: '10px', color: ACCENT, resolution: 2 });
    const rows = items.map((it) =>
      s.add.text(PAD_X, 0, it.label, { fontFamily: FONT, fontSize: '12px', color: it.disabled ? DIM : TEXT, resolution: 2 }),
    );
    const w = Math.ceil(Math.max(head.width, ...rows.map((t) => t.width)) + PAD_X * 2);
    const headH = head.height + 4;
    const h = PAD_Y * 2 + headH + rows.length * ROW_H;

    const bg = s.add.graphics();
    bg.fillStyle(0x000000, 0.28).fillRoundedRect(2, 3, w, h, 7); // 살짝 그림자
    bg.fillStyle(BG, 0.97).fillRoundedRect(0, 0, w, h, 7);
    bg.lineStyle(1, ACCENT_N, 0.5).strokeRoundedRect(0.5, 0.5, w - 1, h - 1, 7);
    bg.lineStyle(1, ACCENT_N, 0.18).lineBetween(PAD_X, PAD_Y + headH - 1, w - PAD_X, PAD_Y + headH - 1);
    const hl = s.add.graphics();
    box.add([bg, hl, head]);

    rows.forEach((t, i) => {
      const it = items[i]!;
      const y = PAD_Y + headH + i * ROW_H;
      t.setY(y + (ROW_H - t.height) / 2);
      // 줄 전체를 누를 수 있게 투명한 영역을 깐다
      const hit = s.add.zone(0, y, w, ROW_H).setOrigin(0, 0).setInteractive({ useHandCursor: !it.disabled });
      hit.setData('ctxMenu', true);
      hit.on('pointerover', () => {
        if (it.disabled) return;
        hl.clear().fillStyle(ACCENT_N, 0.16).fillRoundedRect(3, y + 1, w - 6, ROW_H - 2, 5);
        t.setColor(ACCENT);
      });
      hit.on('pointerout', () => {
        hl.clear();
        t.setColor(it.disabled ? DIM : TEXT);
      });
      hit.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: StopEvent) => {
        ev.stopPropagation();
        if (it.disabled) return;
        this.close();
        it.onSelect();
      });
      box.add([hit, t]);
    });
    // 메뉴 바탕을 눌러도 닫히거나 걸어가지 않게
    const back = s.add.zone(0, 0, w, h).setOrigin(0, 0).setInteractive();
    back.setData('ctxMenu', true);
    back.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: StopEvent) => ev.stopPropagation());
    box.addAt(back, 0);

    // 화면 크기 고정 + 포인터 오른쪽 아래, 화면 밖으로 나가지 않게
    const k = 1 / cam.zoom;
    box.setScale(k);
    const v = cam.worldView;
    const x = Phaser.Math.Clamp(wx + 6 * k, v.x + 4 * k, v.right - (w + 4) * k);
    const y = Phaser.Math.Clamp(wy + 6 * k, v.y + 4 * k, v.bottom - (h + 4) * k);
    box.setPosition(x, y);
    this.box = box;
  }

  /** 월드 좌표가 열린 메뉴 위인가 */
  contains(wx: number, wy: number) {
    return !!this.box && this.box.getBounds().contains(wx, wy);
  }

  close() {
    if (!this.box) return;
    this.box.destroy();
    this.box = null;
  }
}
