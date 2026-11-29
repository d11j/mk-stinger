import { AudioEffectOptions } from '../types';

export const AUDIO_OFFSET_MIN = -5.0;
export const AUDIO_OFFSET_MAX = 5.0;
export const AUDIO_TAIL_FADE_SEC = 0.05;
export const AUDIO_EXPORT_SAMPLE_RATE = 48000;
export const AUDIO_EXPORT_CHANNELS = 2;

export const DEFAULT_AUDIO_EFFECT_OPTIONS: Readonly<AudioEffectOptions> = {
  enabled: false,
  buffer: null,
  fileName: '',
  offsetSec: 0,
  volume: 0.8,
};

export interface AudioPlaybackWindow {
  /** 動画タイムライン上での再生開始秒 (0 〜 videoDurationSec) */
  timelineStartSec: number;
  /** 動画タイムライン上での再生終了秒 (0 〜 videoDurationSec) */
  timelineEndSec: number;
  /** SE 音源ファイル内での読み込み開始秒 (>= 0) */
  sourceStartSec: number;
  /** 実際に再生される長さ (秒) */
  playDurationSec: number;
  /** SE が動画尺を超えて末尾カットされるかどうか */
  isTruncatedAtEnd: boolean;
  /** 末尾の自動マイクロフェードアウト長 (秒) */
  fadeOutDurationSec: number;
  /** 動画尺内に有効な再生区間が存在するかどうか */
  isPlayable: boolean;
}

/**
 * SE の長さ・オフセット・動画尺から、決定論的な再生区間と末尾フェードを計算する。
 * プレビュー再生・シークバー可視化・WebM 書き出しのすべてで共通利用する。
 */
export function computeAudioPlaybackWindow(
  seDurationSec: number,
  offsetSec: number,
  videoDurationSec: number
): AudioPlaybackWindow {
  const safeSeDuration = Number.isFinite(seDurationSec) ? Math.max(0, seDurationSec) : 0;
  const safeVideoDuration = Number.isFinite(videoDurationSec) ? Math.max(0, videoDurationSec) : 0;
  const safeOffset = Number.isFinite(offsetSec) ? offsetSec : 0;

  const timelineStartSec = Math.max(0, safeOffset);
  const sourceStartSec = Math.max(0, -safeOffset);
  const availableSourceSec = Math.max(0, safeSeDuration - sourceStartSec);
  const remainingTimelineSec = Math.max(0, safeVideoDuration - timelineStartSec);
  const playDurationSec = Math.min(availableSourceSec, remainingTimelineSec);
  const timelineEndSec = timelineStartSec + playDurationSec;

  const isPlayable = playDurationSec > 1e-4;
  const isTruncatedAtEnd = isPlayable && availableSourceSec > remainingTimelineSec + 1e-4;
  const fadeOutDurationSec = isTruncatedAtEnd ? Math.min(AUDIO_TAIL_FADE_SEC, playDurationSec) : 0;

  return {
    timelineStartSec,
    timelineEndSec,
    sourceStartSec,
    playDurationSec,
    isTruncatedAtEnd,
    fadeOutDurationSec,
    isPlayable,
  };
}

/**
 * 効果音設定と動画尺から、書き出し用の 48kHz ステレオ AudioBuffer を決定論的にレンダリングする。
 * SE が無効または未設定の場合は null を返す。
 */
export async function renderAudioEffectToBuffer(
  options: AudioEffectOptions,
  videoDurationSec: number
): Promise<AudioBuffer | null> {
  if (!options.enabled || !options.buffer) {
    return null;
  }

  const OfflineAudioContextCtor =
    globalThis.OfflineAudioContext ||
    (
      globalThis as typeof globalThis & {
        webkitOfflineAudioContext?: typeof OfflineAudioContext;
      }
    ).webkitOfflineAudioContext;

  if (!OfflineAudioContextCtor) {
    throw new Error('このブラウザは OfflineAudioContext に対応していません。');
  }

  const totalSamples = Math.max(1, Math.round(videoDurationSec * AUDIO_EXPORT_SAMPLE_RATE));
  const offlineCtx = new OfflineAudioContextCtor(
    AUDIO_EXPORT_CHANNELS,
    totalSamples,
    AUDIO_EXPORT_SAMPLE_RATE
  );

  const win = computeAudioPlaybackWindow(
    options.buffer.duration,
    options.offsetSec,
    videoDurationSec
  );
  const volume = Math.min(1, Math.max(0, options.volume));

  if (win.isPlayable && volume > 0) {
    const source = offlineCtx.createBufferSource();
    source.buffer = options.buffer;

    const gainNode = offlineCtx.createGain();
    gainNode.gain.setValueAtTime(volume, 0);

    if (win.fadeOutDurationSec > 0) {
      const fadeStart = Math.max(win.timelineStartSec, win.timelineEndSec - win.fadeOutDurationSec);
      gainNode.gain.setValueAtTime(volume, fadeStart);
      gainNode.gain.linearRampToValueAtTime(0, win.timelineEndSec);
    }

    source.connect(gainNode);
    gainNode.connect(offlineCtx.destination);
    source.start(win.timelineStartSec, win.sourceStartSec, win.playDurationSec);
  }

  return offlineCtx.startRendering();
}
