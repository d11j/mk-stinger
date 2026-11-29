import { describe, it, expect } from 'vitest';
import {
  AUDIO_TAIL_FADE_SEC,
  computeAudioPlaybackWindow,
  DEFAULT_AUDIO_EFFECT_OPTIONS,
  renderAudioEffectToBuffer,
} from '../AudioEffectRenderer';

describe('computeAudioPlaybackWindow', () => {
  it('オフセット 0 で SE が動画尺内に収まる場合、末尾フェードなしで全区間再生になる', () => {
    const win = computeAudioPlaybackWindow(1.2, 0, 2.0);
    expect(win.isPlayable).toBe(true);
    expect(win.timelineStartSec).toBeCloseTo(0);
    expect(win.timelineEndSec).toBeCloseTo(1.2);
    expect(win.sourceStartSec).toBeCloseTo(0);
    expect(win.playDurationSec).toBeCloseTo(1.2);
    expect(win.isTruncatedAtEnd).toBe(false);
    expect(win.fadeOutDurationSec).toBe(0);
  });

  it('正のオフセットで遅延再生し、動画尺を超える末尾は自動フェードアウト対象になる', () => {
    const win = computeAudioPlaybackWindow(1.5, 1.0, 2.0);
    expect(win.isPlayable).toBe(true);
    expect(win.timelineStartSec).toBeCloseTo(1.0);
    expect(win.timelineEndSec).toBeCloseTo(2.0);
    expect(win.sourceStartSec).toBeCloseTo(0);
    expect(win.playDurationSec).toBeCloseTo(1.0);
    expect(win.isTruncatedAtEnd).toBe(true);
    expect(win.fadeOutDurationSec).toBeCloseTo(AUDIO_TAIL_FADE_SEC);
  });

  it('負のオフセットで SE 先頭をトリムして動画開始と同時に再生する', () => {
    const win = computeAudioPlaybackWindow(1.8, -0.5, 2.0);
    expect(win.isPlayable).toBe(true);
    expect(win.timelineStartSec).toBeCloseTo(0);
    expect(win.sourceStartSec).toBeCloseTo(0.5);
    expect(win.playDurationSec).toBeCloseTo(1.3);
    expect(win.timelineEndSec).toBeCloseTo(1.3);
    expect(win.isTruncatedAtEnd).toBe(false);
    expect(win.fadeOutDurationSec).toBe(0);
  });

  it('負のオフセットが SE 長を超える場合は再生不可になる', () => {
    const win = computeAudioPlaybackWindow(1.0, -1.5, 2.0);
    expect(win.isPlayable).toBe(false);
    expect(win.playDurationSec).toBe(0);
    expect(win.isTruncatedAtEnd).toBe(false);
  });

  it('正のオフセットが動画尺以上の場合は再生不可になる', () => {
    const win = computeAudioPlaybackWindow(1.0, 2.0, 2.0);
    expect(win.isPlayable).toBe(false);
    expect(win.playDurationSec).toBe(0);
    expect(win.isTruncatedAtEnd).toBe(false);
  });

  it('動画末尾の残り再生長がフェード長より短い場合、フェード長を再生長にクランプする', () => {
    const win = computeAudioPlaybackWindow(1.0, 1.98, 2.0);
    expect(win.isPlayable).toBe(true);
    expect(win.playDurationSec).toBeCloseTo(0.02);
    expect(win.isTruncatedAtEnd).toBe(true);
    expect(win.fadeOutDurationSec).toBeCloseTo(0.02);
  });
});

describe('renderAudioEffectToBuffer', () => {
  it('SE が無効または未設定の場合は null を返す', async () => {
    const disabledResult = await renderAudioEffectToBuffer(
      { ...DEFAULT_AUDIO_EFFECT_OPTIONS, enabled: false },
      2.0
    );
    expect(disabledResult).toBeNull();

    const noBufferResult = await renderAudioEffectToBuffer(
      { ...DEFAULT_AUDIO_EFFECT_OPTIONS, enabled: true, buffer: null },
      2.0
    );
    expect(noBufferResult).toBeNull();
  });
});
