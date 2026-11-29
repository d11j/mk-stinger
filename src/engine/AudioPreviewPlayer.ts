import { AudioEffectOptions } from '../types';
import { computeAudioPlaybackWindow, DEFAULT_AUDIO_EFFECT_OPTIONS } from './AudioEffectRenderer';

/**
 * プレビュー再生（再生・ループ・1回切替テスト）と同期して SE を再生するプレイヤー。
 * 一時停止・停止・シーク時は即座に停止し、スクラブ中の追従再生は行わない。
 */
export class AudioPreviewPlayer {
  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeGain: GainNode | null = null;
  private options: AudioEffectOptions = { ...DEFAULT_AUDIO_EFFECT_OPTIONS };

  public setOptions(options: AudioEffectOptions): void {
    this.options = { ...options };
    if (!this.options.enabled || !this.options.buffer) {
      this.stop();
    }
  }

  /**
   * 動画タイムライン上の指定時刻から SE の同期再生を開始する
   */
  public startAtTimelineTime(currentTimelineSec: number, videoDurationSec: number): void {
    this.stop();

    if (!this.options.enabled || !this.options.buffer) {
      return;
    }

    const volume = Math.min(1, Math.max(0, this.options.volume));
    if (volume <= 0) {
      return;
    }

    const win = computeAudioPlaybackWindow(
      this.options.buffer.duration,
      this.options.offsetSec,
      videoDurationSec
    );
    if (!win.isPlayable || currentTimelineSec >= win.timelineEndSec - 1e-4) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    let delaySec = 0;
    let sourceOffsetSec = win.sourceStartSec;
    let playDurationSec = win.playDurationSec;

    if (currentTimelineSec < win.timelineStartSec) {
      delaySec = win.timelineStartSec - currentTimelineSec;
    } else {
      const elapsed = currentTimelineSec - win.timelineStartSec;
      sourceOffsetSec = win.sourceStartSec + elapsed;
      playDurationSec = Math.max(0, win.timelineEndSec - currentTimelineSec);
    }

    if (playDurationSec <= 1e-4) {
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = this.options.buffer;

    const gainNode = ctx.createGain();
    const startAt = ctx.currentTime + delaySec;
    const endAt = startAt + playDurationSec;

    gainNode.gain.setValueAtTime(volume, startAt);
    if (win.fadeOutDurationSec > 0) {
      const fadeDur = Math.min(win.fadeOutDurationSec, playDurationSec);
      const fadeStart = Math.max(startAt, endAt - fadeDur);
      gainNode.gain.setValueAtTime(volume, fadeStart);
      gainNode.gain.linearRampToValueAtTime(0, endAt);
    }

    source.connect(gainNode);
    gainNode.connect(ctx.destination);

    source.onended = () => {
      if (this.activeSource === source) {
        this.activeSource = null;
        this.activeGain = null;
      }
      try {
        source.disconnect();
        gainNode.disconnect();
      } catch {
        // already disconnected
      }
    };

    this.activeSource = source;
    this.activeGain = gainNode;
    source.start(startAt, sourceOffsetSec, playDurationSec);
  }

  public stop(): void {
    if (this.activeSource) {
      const src = this.activeSource;
      this.activeSource = null;
      src.onended = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    if (this.activeGain) {
      const gain = this.activeGain;
      this.activeGain = null;
      try {
        gain.disconnect();
      } catch {
        // already disconnected
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.audioCtx) {
      return this.audioCtx;
    }
    const AudioContextCtor =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      return null;
    }
    this.audioCtx = new AudioContextCtor();
    return this.audioCtx;
  }
}
