import Phaser from 'phaser';
import { UNIT, screenToTile, project } from './iso';
import { AvatarSprite, facingFromDelta } from './avatar/AvatarSprite';
import { findPath } from './path';
import { buildCafe, type CafeMap } from './world/cafe';
import { cafeBounds, renderCafe } from './world/renderCafe';
import { FACING_DELTA, type Seat } from './world/types';
import { normalizeAppearance } from '@doit/shared';
import { gameEvents, useGameStore } from '../stores/game';
import { useRoomStore } from '../stores/room';
import { bubbleFor, type PresenceState } from '../multiplayer/presence';

const SPEED = 2.6; // 타일/초 (차분하게)
const SEAT_REACH = 1.6;

type Tile = { col: number; row: number };

/** 카페 디오라마: 이동(WASD/방향키/클릭), 고정 카메라, 자리 앉기 */
export class WorldScene extends Phaser.Scene {
  private map!: CafeMap;
  private player!: AvatarSprite;
  private path: Tile[] = [];
  private seat: Seat | null = null;
  private pendingSeat: Seat | null = null;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd' | 'e', Phaser.Input.Keyboard.Key>;
  private seatMarker!: Phaser.GameObjects.Graphics;
  private lastPublish = 0;
  private unsub: (() => void)[] = [];
  /** 다른 친구들 캐릭터 */
  private remotes = new Map<string, { sprite: AvatarSprite; state: PresenceState; lookKey: string }>();
  private lastBubble = 0;

  constructor() {
    super('World');
  }

  create() {
    this.map = buildCafe();
    renderCafe(this, this.map);

    // 카운터 뒤 바리스타
    const barista = new AvatarSprite(this, normalizeAppearance({ skin: 1, hair: 0, hairStyle: 'bob', top: 3, bottom: 1, shoes: 1 }), '바리스타');
    barista.setTilePos(this.map.barista.col, this.map.barista.row);
    barista.setPose('stand', 'pr');

    const st = useGameStore.getState();
    this.player = new AvatarSprite(this, st.appearance, st.name, st.equipped);
    this.player.enableHover();
    this.player.setTilePos(this.map.spawn.col + 0.5, this.map.spawn.row + 0.5);
    this.player.setVisible(!st.spectator);

    this.seatMarker = this.add.graphics().setDepth(1e6);

    // 카메라는 고정: 카페 전체가 화면에 들어오게 맞춘다 (위아래 HUD 여백 포함)
    const cam = this.cameras.main;
    const fit = () => {
      const b = cafeBounds(this.map);
      const { width, height } = this.scale;
      if (width < 700) {
        // 좁은 화면(폰): 전체를 맞추면 너무 작아서 확대하고, 캐릭터가 화면 가장자리에 가까워질 때만 따라간다
        cam.setZoom(Math.min(1.1, (height - 220) / b.h * 1.4));
        cam.startFollow(this.player, true, 0.06, 0.06);
        cam.setDeadzone(width * 0.45, height * 0.35);
        cam.setBounds(b.left - 40, b.top - 40, b.w + 80, b.h + 160);
        return;
      }
      cam.stopFollow();
      cam.removeBounds();
      const zoom = Math.min((width - 40) / b.w, (height - 190) / b.h, 2.2);
      cam.setZoom(zoom);
      cam.centerOn(b.cx, b.cy + 20 / zoom);
    };
    fit();
    this.scale.on('resize', fit);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D, e: K.E }, false) as typeof this.keys;
    this.keys.e.on('down', () => this.sitNear());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!useGameStore.getState().spectator) this.onClick(p.worldX, p.worldY);
    });
    // 처음 뜰 때 부드럽게
    this.cameras.main.fadeIn(600, 13, 8, 20);

    // React 상태 구독
    this.unsub.push(
      useGameStore.subscribe((s, prev) => {
        if (s.appearance !== prev.appearance || s.name !== prev.name || s.equipped !== prev.equipped) this.player.setLook(s.appearance, s.name, s.equipped);
        if (s.locked && !prev.locked && !this.seat) this.goToNearestSeat();
        if (s.myBubble !== prev.myBubble) this.player.setBubble(s.myBubble);
        if (s.spectator !== prev.spectator) this.player.setVisible(!s.spectator);
      }),
      useRoomStore.subscribe((s) => this.syncRemotes(s.others)),
    );
    this.syncRemotes(useRoomStore.getState().others);
    this.player.setBubble(st.myBubble);
    const onSit = () => this.sitNear();
    const onGoSeat = () => this.goToNearestSeat();
    gameEvents.on('sit', onSit);
    gameEvents.on('goSeat', onGoSeat);
    // game.destroy() 는 SHUTDOWN 없이 DESTROY 만 보낸다. 둘 다 정리해야 죽은 씬이 구독을 계속 받지 않는다.
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      this.unsub.forEach((u) => u());
      this.unsub = [];
      gameEvents.off('sit', onSit);
      gameEvents.off('goSeat', onGoSeat);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

    this.publish(true);
    // 공부 중에 새로고침했으면 바로 자리로 간다
    if (st.locked) this.goToNearestSeat();
  }

  update(time: number, delta: number) {
    const { locked, spectator } = useGameStore.getState();
    const dt = delta / 1000;
    if (spectator) {
      this.updateRemotes(delta);
      return;
    }

    // 키보드: 화면 기준 위/아래/왼/오 → 타일 축
    let sx = 0;
    let sy = 0;
    const k = this.keys;
    if (k.up.isDown || k.w.isDown) sy -= 1;
    if (k.down.isDown || k.s.isDown) sy += 1;
    if (k.left.isDown || k.a.isDown) sx -= 1;
    if (k.right.isDown || k.d.isDown) sx += 1;
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;

    if ((sx || sy) && !typing && !(locked && this.seat)) {
      this.path = [];
      this.pendingSeat = null;
      this.standUp();
      // 화면 위 = (-1,-1), 오른쪽 = (+1,-1)
      let dc = sx + sy;
      let dr = sy - sx;
      const len = Math.hypot(dc, dr);
      dc /= len;
      dr /= len;
      this.moveBy(dc * SPEED * dt, dr * SPEED * dt);
      this.player.setPose('walk', facingFromDelta(dc, dr, this.player.facing));
    } else if (this.path.length) {
      this.followPath(dt);
    } else if (this.player.pose === 'walk') {
      this.player.setPose('stand');
    }

    if (this.seat) {
      const want = locked ? 'work' : 'sit';
      if (this.player.pose !== want) this.player.setPose(want, this.seat.facing);
    }
    this.player.tick(delta);
    this.updateRemotes(delta);
    this.updateSeatHint();
    if (time - this.lastPublish > 150) this.publish();
  }

  // ── 이동 ────────────────────────────────────────────────
  private isFree(col: number, row: number) {
    const c = Math.floor(col);
    const r = Math.floor(row);
    return this.map.blocked[r]?.[c] === false;
  }

  /** 축별로 따로 움직여서 벽에 비비며 미끄러지게 한다 */
  private moveBy(dc: number, dr: number) {
    const { col, row } = this.player;
    const pad = 0.22;
    let nc = col + dc;
    let nr = row;
    if (!this.isFree(nc + Math.sign(dc) * pad, nr - pad) || !this.isFree(nc + Math.sign(dc) * pad, nr + pad)) nc = col;
    nr = row + dr;
    if (!this.isFree(nc - pad, nr + Math.sign(dr) * pad) || !this.isFree(nc + pad, nr + Math.sign(dr) * pad)) nr = row;
    this.player.setTilePos(nc, nr);
  }

  private followPath(dt: number) {
    const next = this.path[0]!;
    const tc = next.col + 0.5;
    const tr = next.row + 0.5;
    const dc = tc - this.player.col;
    const dr = tr - this.player.row;
    const dist = Math.hypot(dc, dr);
    const step = SPEED * dt;
    if (dist <= step) {
      this.player.setTilePos(tc, tr);
      this.path.shift();
      if (!this.path.length && this.pendingSeat) {
        const seat = this.pendingSeat;
        this.pendingSeat = null;
        this.sitAt(seat);
        return;
      }
    } else {
      this.player.setTilePos(this.player.col + (dc / dist) * step, this.player.row + (dr / dist) * step);
    }
    this.player.setPose(this.path.length || dist > step ? 'walk' : 'stand', facingFromDelta(dc, dr, this.player.facing));
  }

  private walkTo(goal: Tile, seat: Seat | null = null) {
    const start = { col: Math.floor(this.player.col), row: Math.floor(this.player.row) };
    const path = findPath(this.map.blocked, start, goal);
    if (!path) return false;
    this.standUp();
    this.path = path;
    this.pendingSeat = seat;
    if (!path.length && seat) {
      this.sitAt(seat);
      this.pendingSeat = null;
    }
    return true;
  }

  private onClick(wx: number, wy: number) {
    if (useGameStore.getState().locked && this.seat) return;
    const t = screenToTile(wx, wy);
    const goal = { col: Math.floor(t.col), row: Math.floor(t.row) };
    // 의자 또는 책상을 누르면 그 자리로 가서 앉는다
    const seat =
      this.map.seats.find((s) => s.col === goal.col && s.row === goal.row) ??
      this.map.seats.find((s) => {
        const [dc, dr] = FACING_DELTA[s.facing];
        return s.col + dc === goal.col && s.row + dr === goal.row;
      });
    if (seat && !this.takenSeats().has(seat.id)) {
      this.walkTo({ col: seat.col, row: seat.row }, seat);
      return;
    }
    this.walkTo(goal);
  }

  // ── 자리 ────────────────────────────────────────────────
  private nearestSeat(maxDist = Infinity): Seat | null {
    let best: Seat | null = null;
    let bd = maxDist;
    const taken = this.takenSeats();
    for (const s of this.map.seats) {
      if (taken.has(s.id)) continue;
      const d = Math.hypot(s.col + 0.5 - this.player.col, s.row + 0.5 - this.player.row);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  private sitNear() {
    if (this.seat) return;
    const s = this.nearestSeat(SEAT_REACH);
    if (s) this.walkTo({ col: s.col, row: s.row }, s);
  }

  private goToNearestSeat() {
    if (this.seat) return;
    const s = this.nearestSeat();
    if (s) this.walkTo({ col: s.col, row: s.row }, s);
  }

  private sitAt(seat: Seat) {
    this.seat = seat;
    this.path = [];
    this.player.setTilePos(seat.col + 0.5, seat.row + 0.5);
    this.player.setPose('sit', seat.facing);
    this.publish(true);
  }

  private standUp() {
    if (!this.seat) return;
    this.seat = null;
    this.player.setPose('stand');
    this.publish(true);
  }

  private updateSeatHint() {
    this.seatMarker.clear();
    const near = this.seat ? null : this.nearestSeat(SEAT_REACH);
    if (useGameStore.getState().nearSeatId !== (near?.id ?? null)) useGameStore.setState({ nearSeatId: near?.id ?? null });
    if (!near) return;
    const pts = [0, 1, 2, 3].map((i) => {
      const [x, y] = [[0, 0], [1, 0], [1, 1], [0, 1]][i]!;
      return project((near.col + 0.15 + x! * 0.7) * UNIT, (near.row + 0.15 + y! * 0.7) * UNIT);
    });
    const a = 0.5 + 0.3 * Math.sin(this.time.now / 200);
    this.seatMarker.lineStyle(2, 0xffe27a, a).strokePoints(pts, true);
  }

  private publish(force = false) {
    this.lastPublish = this.time.now;
    const col = Math.floor(this.player.col);
    const row = Math.floor(this.player.row);
    const prev = useGameStore.getState();
    const seatId = this.seat?.id ?? null;
    const pos = { col: this.player.col, row: this.player.row, facing: this.player.facing, pose: this.player.pose };
    const moved =
      Math.abs(prev.pos.col - pos.col) > 0.01 || Math.abs(prev.pos.row - pos.row) > 0.01 || prev.pos.facing !== pos.facing || prev.pos.pose !== pos.pose;
    if (moved) useGameStore.setState({ pos });
    if (!force && prev.player.col === col && prev.player.row === row && prev.seatId === seatId) return;
    useGameStore.setState({ player: { col, row }, seatId, zone: this.seat?.zone ?? null });
  }

  // ── 멀티플레이 ──────────────────────────────────────────
  private takenSeats(): Set<string> {
    const set = new Set<string>();
    for (const r of this.remotes.values()) if (r.state.seatId) set.add(r.state.seatId);
    return set;
  }

  private syncRemotes(others: Record<string, PresenceState>) {
    for (const [uid, r] of this.remotes) {
      if (!others[uid]) {
        r.sprite.destroy();
        this.remotes.delete(uid);
      }
    }
    for (const [uid, state] of Object.entries(others)) {
      const lookKey = JSON.stringify(state.appearance) + state.name + JSON.stringify(state.equipped ?? {});
      const r = this.remotes.get(uid);
      if (!r) {
        const sprite = new AvatarSprite(this, state.appearance, state.name, state.equipped);
        sprite.enableHover();
        sprite.setTilePos(state.col, state.row);
        sprite.setPose(state.pose, state.facing);
        this.remotes.set(uid, { sprite, state, lookKey });
      } else {
        if (r.lookKey !== lookKey) r.sprite.setLook(state.appearance, state.name, state.equipped);
        r.state = state;
        r.lookKey = lookKey;
      }
    }
    // 내가 가려던 자리를 누가 먼저 앉았으면 포기
    if (this.pendingSeat && this.takenSeats().has(this.pendingSeat.id)) {
      this.pendingSeat = null;
      if (useGameStore.getState().locked) this.goToNearestSeat();
    }
  }

  /** 받은 위치로 부드럽게 따라간다 (네트워크 200ms 간격 보간) */
  private updateRemotes(delta: number) {
    const k = 1 - Math.exp(-delta / 90);
    const now = Date.now();
    const refreshBubble = now - this.lastBubble > 500;
    if (refreshBubble) this.lastBubble = now;
    for (const { sprite, state } of this.remotes.values()) {
      const dc = state.col - sprite.col;
      const dr = state.row - sprite.row;
      const far = Math.hypot(dc, dr) > 4;
      if (far || state.pose === 'sit' || state.pose === 'work') sprite.setTilePos(state.col, state.row);
      else sprite.setTilePos(sprite.col + dc * k, sprite.row + dr * k);
      const moving = Math.hypot(dc, dr) > 0.03;
      const seated = state.pose === 'sit' || state.pose === 'work';
      sprite.setPose(seated ? (state.state === 'studying' ? 'work' : 'sit') : moving || state.pose === 'walk' ? 'walk' : 'stand', state.facing);
      sprite.tick(delta);
      if (refreshBubble) sprite.setBubble(bubbleFor(state, now));
    }
  }

}
