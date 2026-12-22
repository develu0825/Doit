import Phaser from 'phaser';
import { buildFloor } from './world/cafe';
import { chairRegistry, renderCafe } from './world/renderCafe';

/**
 * 로딩 화면 동안 1·2층·회의룸·광장을 한 번씩 미리 그려 텍스처로 구워 둔다.
 * 그러면 층을 처음 오갈 때도 굽는 시간(0.2초 남짓) 없이 캐시에서 바로 꺼내 쓴다.
 */
export class PrewarmScene extends Phaser.Scene {
  constructor() {
    super('Prewarm');
  }

  create() {
    for (const floor of [1, 3, 2, 0] as const) renderCafe(this, buildFloor(floor));
    chairRegistry.clear();
    this.scene.start('World');
  }
}
