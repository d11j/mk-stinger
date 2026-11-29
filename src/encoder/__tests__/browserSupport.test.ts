import { describe, it, expect, vi } from 'vitest';
import { checkBrowserExportSupport } from '../browserSupport';

describe('checkBrowserExportSupport', () => {
  it('VideoEncoder・VideoFrame が利用可能で VP9 エンコード対応時は supported: true を返す', async () => {
    const canEncodeVp9 = vi.fn().mockResolvedValue(true);
    const result = await checkBrowserExportSupport({
      isSecureContext: true,
      hasVideoEncoder: true,
      hasVideoFrame: true,
      canEncodeVp9,
    });

    expect(result.supported).toBe(true);
    expect(result.reason).toBe('ok');
    expect(canEncodeVp9).toHaveBeenCalledTimes(1);
  });

  it('非セキュアコンテキストで VideoEncoder が無い場合は insecure-context を返す', async () => {
    const canEncodeVp9 = vi.fn();
    const result = await checkBrowserExportSupport({
      isSecureContext: false,
      hasVideoEncoder: false,
      hasVideoFrame: false,
      canEncodeVp9,
    });

    expect(result.supported).toBe(false);
    expect(result.reason).toBe('insecure-context');
    expect(result.title).toContain('HTTPS');
    expect(canEncodeVp9).not.toHaveBeenCalled();
  });

  it('セキュアコンテキストで VideoEncoder が未定義の場合は no-webcodecs を返す', async () => {
    const canEncodeVp9 = vi.fn();
    const result = await checkBrowserExportSupport({
      isSecureContext: true,
      hasVideoEncoder: false,
      hasVideoFrame: true,
      canEncodeVp9,
    });

    expect(result.supported).toBe(false);
    expect(result.reason).toBe('no-webcodecs');
    expect(result.message).toContain('Chrome');
    expect(canEncodeVp9).not.toHaveBeenCalled();
  });

  it('VideoFrame が未定義の場合は no-webcodecs を返す', async () => {
    const canEncodeVp9 = vi.fn();
    const result = await checkBrowserExportSupport({
      isSecureContext: true,
      hasVideoEncoder: true,
      hasVideoFrame: false,
      canEncodeVp9,
    });

    expect(result.supported).toBe(false);
    expect(result.reason).toBe('no-webcodecs');
    expect(canEncodeVp9).not.toHaveBeenCalled();
  });

  it('WebCodecs はあるが VP9 エンコード非対応の場合は no-vp9 を返す', async () => {
    const canEncodeVp9 = vi.fn().mockResolvedValue(false);
    const result = await checkBrowserExportSupport({
      isSecureContext: true,
      hasVideoEncoder: true,
      hasVideoFrame: true,
      canEncodeVp9,
    });

    expect(result.supported).toBe(false);
    expect(result.reason).toBe('no-vp9');
    expect(result.title).toContain('VP9');
    expect(result.message).toContain('Chrome');
    expect(canEncodeVp9).toHaveBeenCalledTimes(1);
  });

  it('VP9 チェックで例外が発生した場合もクラッシュせず no-vp9 を返す', async () => {
    const canEncodeVp9 = vi.fn().mockRejectedValue(new Error('probe failed'));
    const result = await checkBrowserExportSupport({
      isSecureContext: true,
      hasVideoEncoder: true,
      hasVideoFrame: true,
      canEncodeVp9,
    });

    expect(result.supported).toBe(false);
    expect(result.reason).toBe('no-vp9');
  });
});
