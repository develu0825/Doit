import Phaser from 'phaser';

/**
 * 시작 씬. 예전엔 모든 층을 미리 구워 두었지만 층마다 GPU 메모리를 수십 MB 먹어서,
 * 지금은 지금 있는 곳만 구워 둔다 (다른 곳으로 옮길 때는 로딩 화면이 굽는 시간을 가린다).
 */
export class PrewarmScene extends Phaser.Scene {
  constructor() {
    super('Prewarm');
  }

  create() {
    this.scene.start('World');
  }
}
