import Phaser from 'phaser';
import { UNIT, depthOf, fillPolys, screenToTile, project } from './iso';
import { AvatarSprite, facingFromDelta } from './avatar/AvatarSprite';
import { findPath } from './path';
import { buildFloor, type CafeMap } from './world/cafe';
import { cafeBounds, chairRegistry, renderCafe, seatItemPolys } from './world/renderCafe';
import { FACING_DELTA, STEP_HEIGHT, type Seat } from './world/types';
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
  /** 따라갈 지점들 (타일 좌표, 실수) */
  private path: Tile[] = [];
  private seat: Seat | null = null;
  private pendingSeat: Seat | null = null;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd' | 'e', Phaser.Input.Keyboard.Key>;
  private seatMarker!: Phaser.GameObjects.Graphics;
  private lastPublish = 0;
  private tapUntil: Partial<Record<string, number>> = {};
  private hoverMarker!: Phaser.GameObjects.Graphics;
  private narrow = false;
  private baseZoom = 1;
  private zoomTarget = 1;
  private zoomAnchor: { x: number; y: number } | null = null;
  private home = { x: 0, y: 0 };
  private hoverLabel!: Phaser.GameObjects.Text;
  private hoverSeat: Seat | null = null;
  private hoverDoor = false;
  private exitPending = false;
  private exited = false;
  private stairsReadyAt = 0;
  private finalGoal: { goal: Tile; seat: Seat | null } | null = null;
  private unsub: (() => void)[] = [];
  /** 다른 친구들 캐릭터 */
  private remotes = new Map<string, { sprite: AvatarSprite; state: PresenceState; lookKey: string }>();
  private lastBubble = 0;
  private barista: AvatarSprite | null = null;
  /** 바리스타: 카운터 뒤를 오가며 음료를 만든다 */
  private baristaTask = { target: 11.5, busyUntil: 0 };
  /** 사람이 앉은 자리 책상 위 소품 (노트북, 커피, 에어팟) */
  private seatItems = new Map<string, { g: Phaser.GameObjects.Graphics; working: boolean }>();

  constructor() {
    super('World');
  }

  create() {
    this.exited = false;
    this.exitPending = false;
    this.path = [];
    this.seat = null;
    this.pendingSeat = null;
    this.remotes = new Map();
    this.seatItems = new Map();
    this.hoverSeat = null;
    this.map = buildFloor(useGameStore.getState().floor);
    renderCafe(this, this.map);

    // 카운터 뒤 바리스타 (1층만)
    this.barista = null;
    if (this.map.barista) {
      this.barista = new AvatarSprite(this, normalizeAppearance({ skin: 1, hair: 0, hairStyle: 'bob', top: 3, bottom: 1, shoes: 1 }), '바리스타');
      this.barista.setTilePos(this.map.barista.col, this.map.barista.row);
      this.barista.setPose('work', 'pr');
    }

    const st = useGameStore.getState();
    this.player = new AvatarSprite(this, st.appearance, st.name, st.equipped);
    this.player.heightAt = this.heightAt;
    this.player.enableHover();
    // 계단으로 올라오거나 내려왔으면 계단 입구에서 시작
    const viaStairs = st.arrivedVia === 'stairs';
    const woke = st.arrivedVia === 'wake' && st.wakeAt;
    const [g0] = this.map.stairsGate.cols;
    const start = woke
      ? { col: st.wakeAt!.col + 0.5, row: st.wakeAt!.row + 0.5 }
      : viaStairs
        ? { col: g0 + 1, row: this.map.rows - 0.7 }
        : { col: this.map.spawn.col + 0.5, row: this.map.spawn.row + 0.5 };
    this.player.setTilePos(start.col, start.row);
    if (woke) {
      // 자던 자리에서 기지개 켜고 일어난다. 자동으로 작업하던 자리면 그대로 앉아 있는다
      const seat = st.wakeAt!.seated ? this.map.seats.find((s) => s.col === st.wakeAt!.col && s.row === st.wakeAt!.row) : undefined;
      useGameStore.setState({ arrivedVia: null, wakeAt: null });
      if (seat) this.sitAt(seat);
      else this.player.setPose('stand', st.wakeAt!.facing);
    }
    if (viaStairs) {
      this.player.setPose('stand', -Math.PI / 2);
      useGameStore.setState({ arrivedVia: null });
      // 도착하자마자 다시 계단을 타지 않게 1.5초 쉬었다가
      this.stairsReadyAt = this.time.now + 1500;
    }
    this.player.setVisible(!st.spectator);

    this.seatMarker = this.add.graphics().setDepth(1e6);
    this.hoverMarker = this.add.graphics().setDepth(1e6 + 1);
    this.hoverLabel = this.add
      .text(0, 0, '앉기', { fontFamily: 'Galmuri11, sans-serif', fontSize: '11px', color: '#2a160c', backgroundColor: '#ffcf7a', padding: { x: 6, y: 3 }, resolution: 2 })
      .setOrigin(0.5, 1)
      .setDepth(1e6 + 2)
      .setVisible(false);
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onHover(p.worldX, p.worldY));

    // 카메라는 고정: 카페 전체가 화면에 들어오게 맞춘다 (위아래 HUD 여백 포함)
    const cam = this.cameras.main;
    const fit = () => {
      const b = cafeBounds(this.map);
      const { width, height } = this.scale;
      this.narrow = width < 700;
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
      const zoom = Math.min((width - 40) / b.w, (height - 120) / b.h, 2.2);
      this.baseZoom = zoom;
      this.zoomTarget = zoom;
      this.home = { x: b.cx, y: b.cy + 10 / zoom };
      cam.setZoom(zoom);
      cam.centerOn(this.home.x, this.home.y);
    };
    fit();
    this.scale.on('resize', fit);
    // 스케일 매니저는 게임 전체 것이라, 씬이 다시 시작할 때 리스너가 쌓이지 않게 뗀다
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off('resize', fit));
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.scale.off('resize', fit));

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D, e: K.E }, false) as typeof this.keys;
    const typing = () => useGameStore.getState().typing || isTextField(document.activeElement);
    this.keys.e.on('down', () => !typing() && this.sitNear());
    // 짧게 톡 눌러도 한 걸음은 움직이게: 누른 순간부터 최소 140ms는 눌린 것으로 친다
    for (const k of ['up', 'down', 'left', 'right', 'w', 'a', 's', 'd'] as const) {
      this.keys[k].on('down', () => !typing() && (this.tapUntil[k] = this.time.now + 140));
    }

    // 클릭 = 이동, 드래그 = 화면 이동(확대했을 때), 휠/트랙패드 = 부드러운 확대·축소
    let down: { x: number; y: number; sx: number; sy: number } | null = null;
    let dragging = false;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      down = { x: p.x, y: p.y, sx: this.cameras.main.scrollX, sy: this.cameras.main.scrollY };
      dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!down || !p.isDown || this.narrow) return;
      if (!dragging && Math.hypot(p.x - down.x, p.y - down.y) > 6) dragging = true;
      if (dragging) {
        const cam = this.cameras.main;
        cam.setScroll(down.sx - (p.x - down.x) / cam.zoom, down.sy - (p.y - down.y) / cam.zoom);
        this.clampScroll();
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!dragging && !useGameStore.getState().spectator) this.onClick(p.worldX, p.worldY);
      down = null;
      dragging = false;
    });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      // 핀치/Ctrl+휠은 크롬 확대용이라 카페 확대에 쓰지 않는다
      if (this.narrow || (p.event as WheelEvent | undefined)?.ctrlKey) return;
      this.zoomTarget = Phaser.Math.Clamp(this.zoomTarget * Math.exp(-dy * 0.0018), this.baseZoom, this.baseZoom * 2.6);
      this.zoomAnchor = { x: p.x, y: p.y };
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
        if (s.typing !== prev.typing) {
          // 입력창에 친 글자가 이동·앉기 키로 새지 않게 (눌린 채로 남은 키도 풀어 준다)
          kb.enabled = !s.typing;
          kb.resetKeys();
        }
      }),
      useRoomStore.subscribe((s) => this.syncRemotes(s.others)),
    );
    this.syncRemotes(useRoomStore.getState().others);
    this.player.setBubble(st.myBubble);
    kb.enabled = !st.typing;
    const onSit = () => this.sitNear();
    const onRestart = () => this.scene.restart();
    gameEvents.on('restartScene', onRestart);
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
      gameEvents.off('restartScene', onRestart);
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
    this.updateZoom(dt);
    this.updateBarista(time, delta);
    if (spectator) {
      this.updateRemotes(delta);
      return;
    }

    // 키보드: 화면 기준 위/아래/왼/오 → 타일 축
    let sx = 0;
    let sy = 0;
    const k = this.keys;
    // 채팅 등 입력창에 글을 쓰는 중이면 키보드로 움직이지 않는다
    const typing = useGameStore.getState().typing || isTextField(document.activeElement);
    const held = (name: keyof typeof this.keys) => !typing && (k[name].isDown || time < (this.tapUntil[name] ?? 0));
    if (held('up') || held('w')) sy -= 1;
    if (held('down') || held('s')) sy += 1;
    if (held('left') || held('a')) sx -= 1;
    if (held('right') || held('d')) sx += 1;

    if ((sx || sy) && !typing) {
      // 작업 중에 움직이면 자동으로 쉬기 (타이머 멈춤)
      if (locked) this.requestBreak();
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
      this.player.setPose('walk', facingFromDelta(dc, dr, this.player.angle));
    } else if (this.path.length) {
      this.followPath(dt);
    } else if (this.player.pose === 'walk') {
      this.player.setPose('stand');
    }

    if (this.seat) {
      // 2층 라운지는 쉬는 곳: 앉으면 엎드려 잔다
      const want = this.map.floor === 2 ? (this.seat.rest ?? 'sleep') : locked ? 'work' : 'sit';
      if (this.player.pose !== want) this.player.setPose(want, this.seat.facing);
    }
    this.player.tick(delta);
    this.updateRemotes(delta);
    this.syncSeatItems(locked);
    this.checkExit(sx, sy);
    this.updateSeatHint();
    if (time - this.lastPublish > 150) this.publish();
  }

  // ── 이동 ────────────────────────────────────────────────
  private heightAt = (col: number, row: number) => this.map?.heights[Math.floor(row)]?.[Math.floor(col)] ?? 0;

  /** 막힌 칸이 아니고, 지금 서 있는 칸과 높이 차가 계단 한 칸 이하여야 갈 수 있다 */
  private isFree(col: number, row: number) {
    const c = Math.floor(col);
    const r = Math.floor(row);
    if (this.map.blocked[r]?.[c] !== false) return false;
    return Math.abs(this.heightAt(c, r) - this.heightAt(this.player.col, this.player.row)) <= STEP_HEIGHT;
  }

  /** 축별로 따로 움직여서 벽에 비비며 미끄러지게 한다 */
  private moveBy(dc: number, dr: number) {
    const { col, row } = this.player;
    const pad = 0.22;
    let nc = col + dc;
    let nr = row;
    if (!this.isFree(nc + Math.sign(dc) * pad, nr - pad) || !this.isFree(nc + Math.sign(dc) * pad, nr + pad) || this.hitsOther(nc, nr)) nc = col;
    nr = row + dr;
    if (!this.isFree(nc - pad, nr + Math.sign(dr) * pad) || !this.isFree(nc + pad, nr + Math.sign(dr) * pad) || this.hitsOther(nc, nr)) nr = row;
    this.player.setTilePos(nc, nr);
  }

  private followPath(dt: number) {
    const next = this.path[0]!;
    const tc = next.col;
    const tr = next.row;
    const dc = tc - this.player.col;
    const dr = tr - this.player.row;
    const dist = Math.hypot(dc, dr);
    const step = SPEED * dt;
    // 앞에 사람이 있으면 부딪혀 멈추고, 돌아가는 길을 다시 찾는다
    const ahead = { c: this.player.col + (dc / (dist || 1)) * Math.min(step + 0.2, dist), r: this.player.row + (dr / (dist || 1)) * Math.min(step + 0.2, dist) };
    if (this.hitsOther(ahead.c, ahead.r)) {
      this.player.setPose('stand', facingFromDelta(dc, dr, this.player.angle));
      if (this.time.now - this.lastRepath > 500 && this.finalGoal) {
        this.lastRepath = this.time.now;
        const { goal, seat } = this.finalGoal;
        this.walkTo(goal, seat);
      }
      return;
    }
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
    this.player.setPose(this.path.length || dist > step ? 'walk' : 'stand', facingFromDelta(dc, dr, this.player.angle));
  }

  private walkTo(goal: Tile, seat: Seat | null = null, exact?: Tile) {
    const start = { col: Math.floor(this.player.col), row: Math.floor(this.player.row) };
    const tiles =
      findPath(this.blockedWithPeople(goal), start, goal, 6000, this.map.heights, STEP_HEIGHT) ??
      findPath(this.map.blocked, start, goal, 6000, this.map.heights, STEP_HEIGHT);
    if (!tiles) return false;
    this.finalGoal = { goal, seat };
    this.standUp();
    const pts = tiles.map((t) => ({ col: t.col + 0.5, row: t.row + 0.5 }));
    // 바닥을 누른 거면 그 지점까지 정확히 간다
    if (exact && !seat && pts.length) pts[pts.length - 1] = exact;
    if (exact && !seat && !pts.length) pts.push(exact);
    const path = this.smooth(pts);
    this.path = path;
    this.pendingSeat = seat;
    if (!path.length && seat) {
      this.sitAt(seat);
      this.pendingSeat = null;
    }
    return true;
  }

  private lastBreakRequest = 0;
  private lastRepath = 0;
  /** 작업 중 자리를 뜨면 React 쪽에서 세션을 '쉬기'로 바꾼다 (중복 요청 방지) */
  private requestBreak() {
    if (this.time.now - this.lastBreakRequest < 3000) return;
    this.lastBreakRequest = this.time.now;
    gameEvents.emit('leaveWhileWorking');
  }

  private onClick(wx: number, wy: number) {
    if (useGameStore.getState().locked) this.requestBreak();
    const goal = this.pickTile(wx, wy);
    if (this.isDoor(goal) && this.map.door) {
      this.walkTo({ col: 0, row: Math.floor((this.map.door[0] + this.map.door[1]) / 2) });
      this.exitPending = true;
      return;
    }
    if (this.isStairs(goal)) {
      this.walkTo({ col: this.map.stairsGate.cols[0], row: this.map.rows - 1 }, null, { col: this.map.stairsGate.cols[0] + 1, row: this.map.rows - 0.6 });
      this.exitPending = true;
      return;
    }
    this.exitPending = false;
    const seat = this.seatAt(goal);
    if (seat && !this.takenSeats().has(seat.id)) {
      this.walkTo({ col: seat.col, row: seat.row }, seat);
      return;
    }
    this.walkTo(goal, null, this.pickPoint(wx, wy));
  }

  private updateBarista(time: number, delta: number) {
    const b = this.barista;
    if (!b) return;
    const t = this.baristaTask;
    const dx = t.target - b.col;
    if (Math.abs(dx) > 0.03) {
      const step = Math.sign(dx) * Math.min(Math.abs(dx), 1.2 * (delta / 1000));
      b.setTilePos(b.col + step, b.row);
      if (b.pose !== 'walk') b.setPose('walk', dx > 0 ? 0 : Math.PI);
    } else if (b.pose === 'walk') {
      // 도착하면 카운터를 보고 손을 바쁘게 (에스프레소 추출, 포장, 계산)
      b.setPose('work', 'pr');
      t.busyUntil = time + 3500 + Math.random() * 4500;
    } else if (time > t.busyUntil) {
      const spots = [10.2, 11.4, 12.6, 13.3, 9.6].filter((x) => Math.abs(x - b.col) > 0.5);
      t.target = spots[Math.floor(Math.random() * spots.length)]!;
    }
    b.tick(delta);
  }

  /** 휠 확대·축소를 부드럽게: 커서 아래 지점이 제자리에 있도록 하면서 목표 배율로 다가간다 */
  private updateZoom(dt: number) {
    if (this.narrow) return;
    const cam = this.cameras.main;
    const z = cam.zoom;
    if (Math.abs(this.zoomTarget - z) > 0.0005) {
      const next = z + (this.zoomTarget - z) * Math.min(1, dt * 12);
      const a = this.zoomAnchor ?? { x: cam.width / 2, y: cam.height / 2 };
      const before = cam.getWorldPoint(a.x, a.y);
      cam.setZoom(next);
      cam.preRender();
      const after = cam.getWorldPoint(a.x, a.y);
      cam.scrollX += before.x - after.x;
      cam.scrollY += before.y - after.y;
      this.clampScroll();
    }
    // 끝까지 축소하면 원래 구도로 천천히 돌아온다
    if (this.zoomTarget <= this.baseZoom * 1.001) {
      const mid = cam.getWorldPoint(cam.width / 2, cam.height / 2);
      const k = Math.min(1, dt * 6);
      cam.scrollX += (this.home.x - mid.x) * k;
      cam.scrollY += (this.home.y - mid.y) * k;
    }
  }

  /** 확대했을 때 카페 밖으로 너무 나가지 않게 */
  private clampScroll() {
    const cam = this.cameras.main;
    const b = cafeBounds(this.map);
    const mid = cam.getWorldPoint(cam.width / 2, cam.height / 2);
    const cx = Phaser.Math.Clamp(mid.x, b.left, b.right);
    const cy = Phaser.Math.Clamp(mid.y, b.top, b.bottom);
    cam.scrollX += cx - mid.x;
    cam.scrollY += cy - mid.y;
  }

  /** 화면 좌표 → 타일. 높은 곳(다락)은 그 높이만큼 올려서 다시 맞춰 본다 */
  private pickTile(wx: number, wy: number): Tile {
    for (const z of [48, 36, 24, 12]) {
      const t = screenToTile(wx, wy + z);
      const c = Math.floor(t.col);
      const r = Math.floor(t.row);
      if (this.heightAt(c, r) === z) return { col: c, row: r };
    }
    const t = screenToTile(wx, wy);
    return { col: Math.floor(t.col), row: Math.floor(t.row) };
  }

  /** 화면 좌표 → 바닥 위 정확한 지점 (실수 타일 좌표) */
  private pickPoint(wx: number, wy: number): Tile {
    const t = this.pickTile(wx, wy);
    const z = this.heightAt(t.col, t.row);
    const p = screenToTile(wx, wy + z);
    return { col: Phaser.Math.Clamp(p.col, t.col + 0.25, t.col + 0.75), row: Phaser.Math.Clamp(p.row, t.row + 0.25, t.row + 0.75) };
  }

  /** a → b 직선으로 막힘 없이 갈 수 있나 (벽·가구·높이 차) */
  private lineClear(a: Tile, b: Tile) {
    const d = Math.hypot(b.col - a.col, b.row - a.row);
    const n = Math.max(1, Math.ceil(d / 0.12));
    let prevH = this.heightAt(a.col, a.row);
    for (let i = 1; i <= n; i++) {
      const c = a.col + ((b.col - a.col) * i) / n;
      const r = a.row + ((b.row - a.row) * i) / n;
      for (const [oc, or] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]] as const) {
        if (this.map.blocked[Math.floor(r + or)]?.[Math.floor(c + oc)] !== false) return false;
      }
      const h = this.heightAt(c, r);
      if (Math.abs(h - prevH) > STEP_HEIGHT) return false;
      prevH = h;
    }
    return true;
  }

  /** 칸 단위 경로를 직선으로 펴서 최단 거리로 걷게 한다 */
  private smooth(pts: Tile[]): Tile[] {
    const out: Tile[] = [];
    let cur: Tile = { col: this.player.col, row: this.player.row };
    let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.lineClear(cur, pts[j]!)) j--;
      out.push(pts[j]!);
      cur = pts[j]!;
      i = j + 1;
    }
    return out;
  }

  /** 문 (왼쪽 벽): 문 앞 바닥이나 문 자체를 누르면 나간다 */
  private isDoor(t: Tile) {
    const d = this.map.door;
    if (!d) return false;
    return (t.col <= 0 && t.row >= Math.floor(d[0]) - 1 && t.row <= Math.ceil(d[1]) + 1) || (t.col === 0 && t.row >= Math.floor(d[0]) && t.row < Math.ceil(d[1]));
  }

  /** 앞쪽 칸막이에 난 계단 (계단 자체나 그 앞 칸) */
  private isStairs(t: Tile) {
    const [c0, c1] = this.map.stairsGate.cols;
    return t.col >= c0 && t.col <= c1 && t.row >= this.map.rows - 1 && t.row <= this.map.rows + 4;
  }

  /** 의자 칸이나 그 앞 책상 칸이면 그 자리 */
  private seatAt(t: Tile): Seat | null {
    return (
      this.map.seats.find((s) => s.col === t.col && s.row === t.row) ??
      this.map.seats.find((s) => {
        const [dc, dr] = FACING_DELTA[s.facing];
        return s.col + dc === t.col && s.row + dr === t.row;
      }) ??
      null
    );
  }

  /** 의자에 마우스를 올리면 앉을 수 있다는 표시 */
  private onHover(wx: number, wy: number) {
    if (useGameStore.getState().spectator) return;
    const tile = this.pickTile(wx, wy);
    if (this.isDoor(tile)) {
      if (this.hoverSeat) chairRegistry.get(this.hoverSeat.id)?.(false);
      this.hoverSeat = null;
      this.hoverMarker.clear();
      const top = project(0.5 * UNIT, 16.6 * UNIT, 120);
      this.hoverLabel.setText('나가기').setPosition(top.x, top.y).setVisible(true);
      this.input.setDefaultCursor('pointer');
      this.hoverDoor = true;
      return;
    }
    if (this.hoverDoor) {
      this.hoverDoor = false;
      this.hoverLabel.setText('앉기').setVisible(false);
      this.input.setDefaultCursor('default');
    }
    const seat = this.seatAt(tile);
    const ok = seat && seat.id !== this.seat?.id && !this.takenSeats().has(seat.id) ? seat : null;
    if (ok === this.hoverSeat) return;
    if (this.hoverSeat) chairRegistry.get(this.hoverSeat.id)?.(false);
    this.hoverSeat = ok;
    this.hoverMarker.clear();
    this.hoverLabel.setVisible(!!ok);
    this.input.setDefaultCursor(ok ? 'pointer' : 'default');
    if (!ok) return;
    const z = this.heightAt(ok.col, ok.row);
    const top = project((ok.col + 0.5) * UNIT, (ok.row + 0.5) * UNIT, z + 34);
    this.hoverLabel.setPosition(top.x, top.y);
    // 의자가 있으면 의자를 노랗게, 소파처럼 의자가 없는 자리는 바닥에 테두리
    const chair = chairRegistry.get(ok.id);
    if (chair) {
      chair(true);
      return;
    }
    const pts = [0, 1, 2, 3].map((i) => {
      const [x, y] = [[0, 0], [1, 0], [1, 1], [0, 1]][i]!;
      const v = project((ok.col + 0.08 + x! * 0.84) * UNIT, (ok.row + 0.08 + y! * 0.84) * UNIT, z);
      return v;
    });
    this.hoverMarker.fillStyle(0xffcf7a, 0.22).fillPoints(pts, true);
    this.hoverMarker.lineStyle(2, 0xffcf7a, 0.9).strokePoints(pts, true);
  }

  // ── 다른 사람과 부딪히기 ─────────────────────────────────
  private static readonly BODY = 0.55; // 두 사람 중심 사이 최소 거리 (타일)

  private hitsOther(col: number, row: number) {
    for (const { sprite } of this.remotes.values()) {
      if (Math.hypot(sprite.col - col, sprite.row - row) < WorldScene.BODY) return true;
    }
    return false;
  }

  /** 다른 사람이 서 있는 칸은 막힌 것으로 보고 길을 찾는다 (목적지는 예외) */
  private blockedWithPeople(goal: Tile) {
    const b = this.map.blocked.map((row) => row.slice());
    for (const { sprite } of this.remotes.values()) {
      const c = Math.floor(sprite.col);
      const r = Math.floor(sprite.row);
      if ((c !== goal.col || r !== goal.row) && b[r]?.[c] === false) b[r]![c] = true;
    }
    return b;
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
    // 앉으면 작업 시작 (React 쪽에서 세션 시작/재개)
    gameEvents.emit('seated', seat.zone);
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
    // 자리 비움(자동 수면·자동 작업) 중에는 바깥에서 정한 자리를 덮어쓰지 않는다
    if (useGameStore.getState().away) return;
    const col = Math.floor(this.player.col);
    const row = Math.floor(this.player.row);
    const prev = useGameStore.getState();
    const seatId = this.seat?.id ?? null;
    const pos = { col: this.player.col, row: this.player.row, facing: this.player.facing, angle: this.player.angle, pose: this.player.pose };
    const moved =
      Math.abs(prev.pos.col - pos.col) > 0.01 ||
      Math.abs(prev.pos.row - pos.row) > 0.01 ||
      prev.pos.angle !== pos.angle ||
      prev.pos.pose !== pos.pose;
    if (moved) useGameStore.setState({ pos });
    if (!force && prev.player.col === col && prev.player.row === row && prev.seatId === seatId) return;
    useGameStore.setState({ player: { col, row }, seatId, zone: this.seat?.zone ?? null });
  }

  /** 문 앞에 도착했거나(누른 경우) 문 쪽으로 걸어 들어가면 나간다. 계단 쪽으로 걸어가면 다른 층으로 */
  private checkExit(sx: number, sy: number) {
    if (this.exited) return;
    const { col, row } = this.player;
    const arrived = this.exitPending && !this.path.length;
    const d = this.map.door;
    if (d && col < 0.9 && row > d[0] && row < d[1]) {
      const pushing = (sx || sy) && sx + sy < 0; // 화면 기준 왼쪽 위(= -col) 로 미는 중
      if (arrived || pushing) {
        this.exited = true;
        this.player.setPose('walk', Math.PI);
        this.cameras.main.fadeOut(700, 10, 6, 4);
        gameEvents.emit('exitDoor');
        return;
      }
    }
    const [c0, c1] = this.map.stairsGate.cols;
    if (this.time.now < this.stairsReadyAt) return;
    if (row > this.map.rows - 0.85 && col >= c0 && col <= c1 + 1) {
      const pushing = (sx || sy) && sy - sx > 0; // +row 쪽(계단)으로 미는 중
      if (arrived || pushing) {
        this.exited = true;
        this.player.setPose('walk', Math.PI / 2);
        const to = this.map.stairsGate.to;
        this.cameras.main.fadeOut(500, 10, 6, 4);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          useGameStore.setState({ floor: to, arrivedVia: 'stairs', seatId: null, zone: null });
          this.scene.restart();
        });
      }
    }
  }

  // ── 앉은 자리 소품 ──────────────────────────────────────
  private syncSeatItems(meWorking: boolean) {
    const want = new Map<string, boolean>();
    if (this.map.floor === 2) meWorking = false;
    if (this.seat && this.map.floor === 1) want.set(this.seat.id, meWorking);
    for (const { state } of this.remotes.values()) {
      if (state.pose !== 'sit' && state.pose !== 'work') continue; // 자는 사람(2층)은 소품 없음
      // 자리 id 대신 실제로 앉은 위치의 자리를 쓴다 (맵 버전이 다른 클라이언트가 있어도 소품이 엉뚱한 곳에 안 생기게)
      const c = Math.floor(state.col);
      const r = Math.floor(state.row);
      const seat = this.map.seats.find((s) => s.col === c && s.row === r);
      if (seat) want.set(seat.id, state.state === 'studying');
    }
    for (const [id, item] of this.seatItems) {
      if (!want.has(id)) {
        // 일어나면 살짝 사라진다
        this.tweens.add({ targets: item.g, alpha: 0, duration: 200, onComplete: () => item.g.destroy() });
        this.seatItems.delete(id);
      }
    }
    for (const [id, working] of want) {
      const cur = this.seatItems.get(id);
      if (cur && cur.working === working) continue;
      const seat = this.map.seats.find((s) => s.id === id);
      if (!seat) continue;
      const { polys, depthCol, depthRow, depthBias } = seatItemPolys(this.map, seat, working);
      const g = cur?.g ?? this.add.graphics();
      g.clear();
      fillPolys(g, polys);
      g.setDepth(depthOf(depthCol, depthRow) + 3 + depthBias);
      if (!cur) {
        // 앉으면 소품이 톡 하고 생긴다
        g.setAlpha(0).setY(-6);
        this.tweens.add({ targets: g, alpha: 1, y: 0, duration: 260, ease: 'Back.easeOut' });
      }
      this.seatItems.set(id, { g, working });
    }
  }

  // ── 멀티플레이 ──────────────────────────────────────────
  private takenSeats(): Set<string> {
    const set = new Set<string>();
    for (const { state } of this.remotes.values()) {
      if (!['sit', 'work', 'sleep', 'lie', 'lean'].includes(state.pose)) continue;
      const seat = this.map.seats.find((s) => s.col === Math.floor(state.col) && s.row === Math.floor(state.row));
      if (seat) set.add(seat.id);
    }
    return set;
  }

  private syncRemotes(others: Record<string, PresenceState>) {
    for (const [uid, r] of this.remotes) {
      if (!others[uid]) {
        r.sprite.destroy();
        this.remotes.delete(uid);
      }
    }
    const myFloor = this.map.floor;
    for (const [uid, r] of this.remotes) {
      if ((others[uid]?.floor ?? 1) !== myFloor) {
        r.sprite.destroy();
        this.remotes.delete(uid);
      }
    }
    for (const [uid, state] of Object.entries(others)) {
      if ((state.floor ?? 1) !== myFloor) continue;
      const lookKey = JSON.stringify(state.appearance) + state.name + JSON.stringify(state.equipped ?? {});
      const r = this.remotes.get(uid);
      if (!r) {
        const sprite = new AvatarSprite(this, state.appearance, state.name, state.equipped);
        sprite.heightAt = this.heightAt;
        sprite.enableHover();
        sprite.setTilePos(state.col, state.row);
        sprite.setPose(state.pose, state.angle ?? state.facing);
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
      // 내 맵에 그 자리에 의자가 없으면(다른 버전 클라이언트 등) 허공에 앉은 것처럼 보이지 않게 서 있는 걸로 그린다
      const hasSeat = this.map.seats.some((s) => s.col === Math.floor(state.col) && s.row === Math.floor(state.row));
      const resting = hasSeat && (state.pose === 'sleep' || state.pose === 'lie' || state.pose === 'lean');
      if (far || state.pose === 'sit' || state.pose === 'work' || resting) sprite.setTilePos(state.col, state.row);
      else sprite.setTilePos(sprite.col + dc * k, sprite.row + dr * k);
      const moving = Math.hypot(dc, dr) > 0.03;
      const seated = hasSeat && (state.pose === 'sit' || state.pose === 'work' || resting);
      const pose = resting ? state.pose : seated ? (state.state === 'studying' ? 'work' : 'sit') : moving || state.pose === 'walk' ? 'walk' : 'stand';
      sprite.setPose(pose, seated ? state.facing : (state.angle ?? state.facing));
      sprite.tick(delta);
      if (refreshBubble) sprite.setBubble(bubbleFor(state, now));
    }
  }

}

const isTextField = (el: Element | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
