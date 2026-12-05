import { describe, expect, it } from 'vitest';
import {
  buildExportFilename,
  EXPORT_FILENAME_TIMESTAMP_PLACEHOLDER,
  formatDurationTag,
  formatExportTimestamp,
} from '../exportFilename';

describe('exportFilename', () => {
  it('formats local timestamp as YYYYMMDD-HHmmss with zero padding', () => {
    const date = new Date(2026, 0, 5, 4, 7, 9);
    expect(formatExportTimestamp(date)).toBe('20260105-040709');
  });

  it('formats durationSec with 1 decimal place', () => {
    expect(formatDurationTag(1.5)).toBe('1.5s');
    expect(formatDurationTag(2)).toBe('2.0s');
    expect(formatDurationTag(1.26)).toBe('1.3s');
    expect(formatDurationTag(-1)).toBe('0.0s');
    expect(formatDurationTag(Number.NaN)).toBe('0.0s');
  });

  it('builds base filename without logo or se tags', () => {
    const filename = buildExportFilename({
      presetId: 'shutter-gate',
      resolutionKey: '1080p',
      fps: 60,
      durationSec: 1.5,
      hasLogo: false,
      hasAudio: false,
      timestamp: new Date(2026, 11, 5, 18, 53, 43),
    });

    expect(filename).toBe('stinger_shutter-gate_1080p_60fps_1.5s_20261205-185343.webm');
  });

  it('includes logo and se tags only when enabled', () => {
    const date = new Date(2026, 11, 5, 18, 53, 43);

    expect(
      buildExportFilename({
        presetId: 'hex',
        resolutionKey: '1080p',
        fps: 60,
        durationSec: 2.0,
        hasLogo: true,
        hasAudio: false,
        timestamp: date,
      })
    ).toBe('stinger_hex_1080p_60fps_2.0s_logo_20261205-185343.webm');

    expect(
      buildExportFilename({
        presetId: 'hex',
        resolutionKey: 'vertical-1080p',
        fps: 30,
        durationSec: 1.2,
        hasLogo: false,
        hasAudio: true,
        timestamp: date,
      })
    ).toBe('stinger_hex_vertical-1080p_30fps_1.2s_se_20261205-185343.webm');

    expect(
      buildExportFilename({
        presetId: 'hex',
        resolutionKey: '1440p',
        fps: 60,
        durationSec: 1.5,
        hasLogo: true,
        hasAudio: true,
        timestamp: date,
      })
    ).toBe('stinger_hex_1440p_60fps_1.5s_logo_se_20261205-185343.webm');
  });

  it('supports placeholder string timestamp for UI preview', () => {
    const filename = buildExportFilename({
      presetId: 'fade',
      resolutionKey: '720p',
      fps: 60,
      durationSec: 1.0,
      hasLogo: true,
      hasAudio: true,
      timestamp: EXPORT_FILENAME_TIMESTAMP_PLACEHOLDER,
    });

    expect(filename).toBe('stinger_fade_720p_60fps_1.0s_logo_se_YYYYMMDD-HHmmss.webm');
  });
});
