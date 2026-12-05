import { ResolutionPreset } from '../types';

export const EXPORT_FILENAME_TIMESTAMP_PLACEHOLDER = 'YYYYMMDD-HHmmss';

export interface ExportFilenameParams {
  presetId: string;
  resolutionKey: ResolutionPreset;
  fps: number;
  durationSec: number;
  hasLogo: boolean;
  hasAudio: boolean;
  /** 省略時は現在日時、文字列指定時はそのまま末尾へ付与（プレビューのプレースホルダー用途など） */
  timestamp?: Date | string;
  ext?: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * ローカル時刻を YYYYMMDD-HHmmss 形式へ整形する
 */
export function formatExportTimestamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  return `${yyyy}${mm}${dd}-${hh}${min}${ss}`;
}

/**
 * 再生時間タグ（例: 1.5s, 2.0s）へ整形する
 */
export function formatDurationTag(durationSec: number): string {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  return `${safeDuration.toFixed(1)}s`;
}

/**
 * 出力ファイル名を生成する
 * 形式: stinger_{presetId}_{resolutionKey}_{fps}fps_{duration}s[_logo][_se]_{YYYYMMDD-HHmmss}.webm
 */
export function buildExportFilename(params: ExportFilenameParams): string {
  const {
    presetId,
    resolutionKey,
    fps,
    durationSec,
    hasLogo,
    hasAudio,
    timestamp,
    ext = 'webm',
  } = params;

  const timestampToken =
    typeof timestamp === 'string' ? timestamp : formatExportTimestamp(timestamp ?? new Date());

  const parts: string[] = [
    'stinger',
    presetId,
    resolutionKey,
    `${fps}fps`,
    formatDurationTag(durationSec),
  ];

  if (hasLogo) {
    parts.push('logo');
  }
  if (hasAudio) {
    parts.push('se');
  }
  if (timestampToken) {
    parts.push(timestampToken);
  }

  return `${parts.join('_')}.${ext}`;
}
