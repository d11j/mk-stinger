import { describe, expect, it } from 'vitest';
import { PRESET_MAP } from '../../engine/presets';
import { DEFAULT_LOGO_OVERLAY_OPTIONS } from '../../engine/LogoOverlayRenderer';
import { LogoOverlayOptions } from '../../types';
import {
  buildShareUrl,
  DEFAULT_OUTPUT_SETTINGS,
  hasSelectedCustomImage,
  parseShareUrl,
} from '../urlShare';

const BASE_URL = 'https://example.com/mk-stinger/';

describe('urlShare', () => {
  it('デフォルト設定のまま URL を生成すると preset のみが含まれ短く保たれる', () => {
    const hexPreset = PRESET_MAP.get('hex')!;
    const url = buildShareUrl(BASE_URL, hexPreset, {
      presetId: 'hex',
      options: { ...hexPreset.defaultOptions },
      output: { ...DEFAULT_OUTPUT_SETTINGS },
    });

    expect(url).toBe('https://example.com/mk-stinger/?preset=hex');
  });

  it('カラー・ディテール・固有パラメータ・出力設定の差分が URL にエンコードされ完全に往復復元できる', () => {
    const spritePreset = PRESET_MAP.get('sprite-wipe')!;
    const customOptions = {
      ...spritePreset.defaultOptions,
      primaryColor: '#123456',
      accentColor: '#abcdef',
      borderWidth: 6,
      hasGlow: false,
      glowBlur: 24,
      angleDeg: 35,
      spriteType: 'heart',
      spriteCount: 28,
      sizeScatter: 0.75,
      spriteRotate: false,
    };
    const customOutput = {
      resolutionKey: '720p' as const,
      fps: 30 as const,
      durationSec: 3.2,
      bitrateMbps: 22,
    };

    const url = buildShareUrl(BASE_URL, spritePreset, {
      presetId: 'sprite-wipe',
      options: customOptions,
      output: customOutput,
    });

    const parsedUrl = new URL(url);
    expect(parsedUrl.searchParams.get('preset')).toBe('sprite-wipe');
    expect(parsedUrl.searchParams.get('primary')).toBe('123456');
    expect(parsedUrl.searchParams.get('accent')).toBe('abcdef');
    // デフォルトと一致する色は含まれないこと
    expect(parsedUrl.searchParams.has('secondary')).toBe(false);
    expect(parsedUrl.searchParams.get('p.spriteType')).toBe('heart');
    expect(parsedUrl.searchParams.get('res')).toBe('720p');
    expect(parsedUrl.searchParams.get('fps')).toBe('30');
    expect(parsedUrl.searchParams.get('dur')).toBe('3.2');
    expect(parsedUrl.searchParams.get('br')).toBe('22');

    const restored = parseShareUrl(parsedUrl.search, PRESET_MAP, 'hex');
    expect(restored.hasShareParams).toBe(true);
    expect(restored.presetId).toBe('sprite-wipe');
    expect(restored.isColorCustomized).toBe(true);
    expect(restored.needsCustomImageNotice).toBe(false);
    expect(restored.options.primaryColor).toBe('#123456');
    expect(restored.options.accentColor).toBe('#abcdef');
    expect(restored.options.secondaryColor).toBe(spritePreset.defaultOptions.secondaryColor);
    expect(restored.options.borderWidth).toBe(6);
    expect(restored.options.hasGlow).toBe(false);
    expect(restored.options.glowBlur).toBe(24);
    expect(restored.options.angleDeg).toBe(35);
    expect(restored.options.spriteType).toBe('heart');
    expect(restored.options.spriteCount).toBe(28);
    expect(restored.options.sizeScatter).toBe(0.75);
    expect(restored.options.spriteRotate).toBe(false);
    expect(restored.output).toEqual(customOutput);
  });

  it('クエリが空、または無関係なパラメータのみのときは hasShareParams が false になる', () => {
    const empty = parseShareUrl('', PRESET_MAP, 'hex');
    expect(empty.hasShareParams).toBe(false);
    expect(empty.presetId).toBe('hex');

    const unrelated = parseShareUrl('?utm_source=x&foo=bar', PRESET_MAP, 'hex');
    expect(unrelated.hasShareParams).toBe(false);
    expect(unrelated.presetId).toBe('hex');
  });

  it('未知のプリセット ID・範囲外数値・不正な色や select 値を安全にフォールバック・クランプする', () => {
    const hexDefault = PRESET_MAP.get('hex')!.defaultOptions;
    const restored = parseShareUrl(
      '?preset=unknown-preset&primary=not-a-color&bw=999&glowBlur=-50&glowOn=invalid&res=4k&fps=120&dur=99&br=1&p.unknown=123',
      PRESET_MAP,
      'hex'
    );

    expect(restored.hasShareParams).toBe(true);
    expect(restored.presetId).toBe('hex');
    expect(restored.isColorCustomized).toBe(false);
    expect(restored.options.primaryColor).toBe(hexDefault.primaryColor);
    expect(restored.options.borderWidth).toBe(10);
    expect(restored.options.glowBlur).toBe(0);
    expect(restored.options.hasGlow).toBe(hexDefault.hasGlow);
    expect(restored.output.resolutionKey).toBe('1080p');
    expect(restored.output.fps).toBe(60);
    expect(restored.output.durationSec).toBe(4.0);
    expect(restored.output.bitrateMbps).toBe(8);
  });

  it('sprite-wipe の不正な select 値や範囲外 range 値を安全に処理する', () => {
    const spriteDefault = PRESET_MAP.get('sprite-wipe')!.defaultOptions;
    const restored = parseShareUrl(
      '?preset=sprite-wipe&p.spriteType=invalid-shape&p.spriteCount=500&p.angleDeg=-999',
      PRESET_MAP,
      'hex'
    );

    expect(restored.presetId).toBe('sprite-wipe');
    expect(restored.options.spriteType).toBe(spriteDefault.spriteType);
    expect(restored.options.spriteCount).toBe(36);
    expect(restored.options.angleDeg).toBe(10);
  });

  it('カスタム画像設定は URL に含めず、コピー時判定と復元時の再選択通知フラグが正しく機能する', () => {
    const spritePreset = PRESET_MAP.get('sprite-wipe')!;
    const mockImg = { src: 'data:image/png;base64,abc' } as HTMLImageElement;

    const optionsWithImage = {
      ...spritePreset.defaultOptions,
      spriteType: 'custom',
      customImage: mockImg,
    };

    expect(hasSelectedCustomImage(spritePreset, optionsWithImage)).toBe(true);
    expect(
      hasSelectedCustomImage(spritePreset, {
        ...spritePreset.defaultOptions,
        spriteType: 'star',
        customImage: mockImg,
      })
    ).toBe(false);

    const url = buildShareUrl(BASE_URL, spritePreset, {
      presetId: 'sprite-wipe',
      options: optionsWithImage,
      output: { ...DEFAULT_OUTPUT_SETTINGS },
    });

    const parsedUrl = new URL(url);
    expect(parsedUrl.searchParams.has('p.customImage')).toBe(false);
    expect(parsedUrl.searchParams.get('p.spriteType')).toBe('custom');

    const restored = parseShareUrl(parsedUrl.search, PRESET_MAP, 'hex');
    expect(restored.options.spriteType).toBe('custom');
    expect(restored.options.customImage).toBeNull();
    expect(restored.needsCustomImageNotice).toBe(true);
  });

  it('ロゴオーバーレイが OFF のときはロゴ関連パラメータを URL に出力しないこと', () => {
    const hexPreset = PRESET_MAP.get('hex')!;
    const url = buildShareUrl(BASE_URL, hexPreset, {
      presetId: 'hex',
      options: { ...hexPreset.defaultOptions },
      output: { ...DEFAULT_OUTPUT_SETTINGS },
      logoOverlay: {
        ...DEFAULT_LOGO_OVERLAY_OPTIONS,
        enabled: false,
        scale: 0.6,
        animation: 'zoom',
      },
    });

    expect(url).toBe('https://example.com/mk-stinger/?preset=hex');
  });

  it('ロゴオーバーレイ設定の差分が URL にエンコードされ往復復元できること（画像本体は除外＋再選択通知）', () => {
    const hexPreset = PRESET_MAP.get('hex')!;
    const mockLogo = { src: 'data:image/png;base64,logo' } as HTMLImageElement;
    const customLogo: LogoOverlayOptions = {
      enabled: true,
      image: mockLogo,
      animation: 'slide-up',
      scale: 0.48,
      offsetX: -0.15,
      offsetY: 0.12,
      startProgress: 0.15,
      endProgress: 0.85,
      transitionRatio: 0.3,
      hasShadow: false,
      shadowColor: '#ff00aa',
      shadowBlur: 32,
    };

    expect(hasSelectedCustomImage(hexPreset, hexPreset.defaultOptions, customLogo)).toBe(true);

    const url = buildShareUrl(BASE_URL, hexPreset, {
      presetId: 'hex',
      options: { ...hexPreset.defaultOptions },
      output: { ...DEFAULT_OUTPUT_SETTINGS },
      logoOverlay: customLogo,
    });

    const parsedUrl = new URL(url);
    expect(parsedUrl.searchParams.get('logo')).toBe('1');
    expect(parsedUrl.searchParams.get('logo.anim')).toBe('slide-up');
    expect(parsedUrl.searchParams.get('logo.scale')).toBe('0.48');
    expect(parsedUrl.searchParams.get('logo.x')).toBe('-0.15');
    expect(parsedUrl.searchParams.get('logo.y')).toBe('0.12');
    expect(parsedUrl.searchParams.get('logo.start')).toBe('0.15');
    expect(parsedUrl.searchParams.get('logo.end')).toBe('0.85');
    expect(parsedUrl.searchParams.get('logo.trans')).toBe('0.30');
    expect(parsedUrl.searchParams.get('logo.shadow')).toBe('0');
    expect(parsedUrl.searchParams.get('logo.shadowColor')).toBe('ff00aa');
    expect(parsedUrl.searchParams.get('logo.shadowBlur')).toBe('32');

    const restored = parseShareUrl(parsedUrl.search, PRESET_MAP, 'hex');
    expect(restored.hasShareParams).toBe(true);
    expect(restored.needsCustomImageNotice).toBe(true);
    expect(restored.logoOverlay).toEqual({
      ...customLogo,
      image: null,
    });
  });

  it('ロゴオーバーレイの不正な値や逆転タイミングを安全にフォールバック・クランプ・補正すること', () => {
    const restored = parseShareUrl(
      '?preset=hex&logo=1&logo.anim=invalid&logo.scale=5&logo.x=-9&logo.y=9&logo.start=0.80&logo.end=0.30&logo.trans=0.01&logo.shadowColor=zzz&logo.shadowBlur=999',
      PRESET_MAP,
      'hex'
    );

    expect(restored.logoOverlay.enabled).toBe(true);
    expect(restored.logoOverlay.animation).toBe(DEFAULT_LOGO_OVERLAY_OPTIONS.animation);
    expect(restored.logoOverlay.scale).toBe(0.8);
    expect(restored.logoOverlay.offsetX).toBe(-0.5);
    expect(restored.logoOverlay.offsetY).toBe(0.5);
    expect(restored.logoOverlay.startProgress).toBe(0.8);
    expect(restored.logoOverlay.endProgress).toBe(0.85);
    expect(restored.logoOverlay.transitionRatio).toBe(0.05);
    expect(restored.logoOverlay.shadowColor).toBe(DEFAULT_LOGO_OVERLAY_OPTIONS.shadowColor);
    expect(restored.logoOverlay.shadowBlur).toBe(50);
  });

  it.each(['1440p', 'vertical-1080p', 'vertical-720p'] as const)(
    '追加された解像度プリセット (%s) と拡張ビットレート (最大 40 Mbps) が往復復元できること',
    (resolutionKey) => {
      const hexPreset = PRESET_MAP.get('hex')!;
      const url = buildShareUrl(BASE_URL, hexPreset, {
        presetId: 'hex',
        options: { ...hexPreset.defaultOptions },
        output: {
          ...DEFAULT_OUTPUT_SETTINGS,
          resolutionKey,
          bitrateMbps: 40,
        },
      });

      const parsedUrl = new URL(url);
      expect(parsedUrl.searchParams.get('res')).toBe(resolutionKey);
      expect(parsedUrl.searchParams.get('br')).toBe('40');

      const restored = parseShareUrl(parsedUrl.search, PRESET_MAP, 'hex');
      expect(restored.output.resolutionKey).toBe(resolutionKey);
      expect(restored.output.bitrateMbps).toBe(40);

      const clamped = parseShareUrl(`?preset=hex&res=${resolutionKey}&br=99`, PRESET_MAP, 'hex');
      expect(clamped.output.bitrateMbps).toBe(40);
    }
  );

  it('効果音（SE）設定が往復復元でき、音声ファイル再選択案内フラグが立つこと', () => {
    const hexPreset = PRESET_MAP.get('hex')!;
    const mockBuffer = { duration: 1.5, numberOfChannels: 2 } as AudioBuffer;
    const url = buildShareUrl(BASE_URL, hexPreset, {
      presetId: 'hex',
      options: { ...hexPreset.defaultOptions },
      output: { ...DEFAULT_OUTPUT_SETTINGS },
      audioEffect: {
        enabled: true,
        buffer: mockBuffer,
        fileName: 'whoosh.wav',
        offsetSec: -0.35,
        volume: 0.65,
      },
    });

    const parsedUrl = new URL(url);
    expect(parsedUrl.searchParams.get('se')).toBe('1');
    expect(parsedUrl.searchParams.get('se.offset')).toBe('-0.35');
    expect(parsedUrl.searchParams.get('se.vol')).toBe('0.65');

    const restored = parseShareUrl(parsedUrl.search, PRESET_MAP, 'hex');
    expect(restored.hasShareParams).toBe(true);
    expect(restored.needsCustomAudioNotice).toBe(true);
    expect(restored.audioEffect).toEqual({
      enabled: true,
      buffer: null,
      fileName: '',
      offsetSec: -0.35,
      volume: 0.65,
    });
  });

  it('効果音（SE）の不正なクエリ値を安全にクランプ・無視すること', () => {
    const restored = parseShareUrl('?preset=hex&se=1&se.offset=-99&se.vol=5', PRESET_MAP, 'hex');
    expect(restored.audioEffect.enabled).toBe(true);
    expect(restored.audioEffect.offsetSec).toBe(-5);
    expect(restored.audioEffect.volume).toBe(1);
  });
});
