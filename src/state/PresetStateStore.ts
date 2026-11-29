import { AudioEffectOptions, LogoOverlayOptions, PresetPlugin } from '../types';
import { ColorPalette } from '../ui/colorThemes';
import {
  DEFAULT_LOGO_OVERLAY_OPTIONS,
  LOGO_OVERLAY_MIN_DURATION,
} from '../engine/LogoOverlayRenderer';
import {
  AUDIO_OFFSET_MAX,
  AUDIO_OFFSET_MIN,
  DEFAULT_AUDIO_EFFECT_OPTIONS,
} from '../engine/AudioEffectRenderer';

const COLOR_KEYS = [
  'primaryColor',
  'secondaryColor',
  'accentColor',
  'borderColor',
  'glowColor',
] as const;

type ColorKey = (typeof COLOR_KEYS)[number];

const COLOR_KEY_SET: ReadonlySet<string> = new Set<ColorKey>(COLOR_KEYS);

function applyPaletteToOptions(target: Record<string, any>, palette: ColorPalette): void {
  for (const key of COLOR_KEYS) {
    target[key] = palette[key];
  }
}

function extractPaletteFromOptions(source: Record<string, any>): ColorPalette {
  return {
    primaryColor: source.primaryColor,
    secondaryColor: source.secondaryColor,
    accentColor: source.accentColor,
    borderColor: source.borderColor,
    glowColor: source.glowColor,
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 同一セッション内でのプリセット別ドラフトとカラー引き継ぎ・共通ロゴオーバーレイを管理するメモリ内ストア
 */
export class PresetStateStore {
  private readonly presets: Map<string, PresetPlugin<any>>;
  private readonly drafts = new Map<string, Record<string, any>>();
  private currentPresetId: string;
  private sharedPalette: ColorPalette | null = null;
  private activeColorThemeId: string | null = null;
  private logoOverlay: LogoOverlayOptions = { ...DEFAULT_LOGO_OVERLAY_OPTIONS };
  private audioEffect: AudioEffectOptions = { ...DEFAULT_AUDIO_EFFECT_OPTIONS };

  constructor(presets: Map<string, PresetPlugin<any>>, initialPresetId: string) {
    const initialPreset = presets.get(initialPresetId);
    if (!initialPreset) {
      throw new Error(`Unknown initial preset id: ${initialPresetId}`);
    }

    this.presets = presets;
    this.currentPresetId = initialPresetId;
    this.drafts.set(initialPresetId, { ...initialPreset.defaultOptions });
  }

  public getCurrentPresetId(): string {
    return this.currentPresetId;
  }

  public getCurrentPreset(): PresetPlugin<any> {
    return this.presets.get(this.currentPresetId)!;
  }

  public getCurrentOptions(): Record<string, any> {
    return this.drafts.get(this.currentPresetId)!;
  }

  public getActiveColorThemeId(): string | null {
    return this.activeColorThemeId;
  }

  public hasSharedColorPalette(): boolean {
    return this.sharedPalette !== null;
  }

  /**
   * プリセットを切り替える。既訪プリセットは記憶済みドラフトを復元し、
   * ユーザーによる色変更がある場合は切替先へも現在のカラーパレットを引き継ぐ。
   */
  public selectPreset(
    presetId: string
  ): { preset: PresetPlugin<any>; options: Record<string, any> } | null {
    const preset = this.presets.get(presetId);
    if (!preset) {
      return null;
    }

    const existingDraft = this.drafts.get(presetId);
    let draft: Record<string, any>;
    if (existingDraft) {
      draft = existingDraft;
    } else {
      draft = { ...(preset.defaultOptions as Record<string, any>) };
      this.drafts.set(presetId, draft);
    }

    if (this.sharedPalette) {
      applyPaletteToOptions(draft, this.sharedPalette);
    }

    this.currentPresetId = presetId;
    return { preset, options: draft };
  }

  public updateOption(key: string, value: any): void {
    const draft = this.getCurrentOptions();
    draft[key] = value;

    if (COLOR_KEY_SET.has(key)) {
      this.sharedPalette = extractPaletteFromOptions(draft);
      this.activeColorThemeId = null;
    }
  }

  public updateColors(palette: ColorPalette): void {
    this.applyColorPalette(palette, null);
  }

  public applyColorPalette(palette: ColorPalette, themeId: string | null): void {
    const draft = this.getCurrentOptions();
    applyPaletteToOptions(draft, palette);
    this.sharedPalette = { ...palette };
    this.activeColorThemeId = themeId;
  }

  /**
   * 現在のプリセットの初期色へ戻し、プリセット横断のカラー引き継ぎを解除する。
   */
  public resetColorsToPresetDefault(): void {
    const preset = this.getCurrentPreset();
    const draft = this.getCurrentOptions();
    applyPaletteToOptions(draft, extractPaletteFromOptions(preset.defaultOptions));
    this.sharedPalette = null;
    this.activeColorThemeId = null;
  }

  /**
   * 共有 URL 等から復元された設定を適用する。
   */
  public applyRestoredState(
    presetId: string,
    restoredOptions: Record<string, any>,
    isColorCustomized: boolean,
    restoredLogoOverlay?: LogoOverlayOptions,
    restoredAudioEffect?: AudioEffectOptions
  ): { preset: PresetPlugin<any>; options: Record<string, any> } | null {
    const preset = this.presets.get(presetId);
    if (!preset) {
      return null;
    }

    const draft: Record<string, any> = {
      ...(preset.defaultOptions as Record<string, any>),
      ...restoredOptions,
    };
    this.drafts.set(presetId, draft);
    this.currentPresetId = presetId;
    this.sharedPalette = isColorCustomized ? extractPaletteFromOptions(draft) : null;
    this.activeColorThemeId = null;

    if (restoredLogoOverlay) {
      this.logoOverlay = {
        ...DEFAULT_LOGO_OVERLAY_OPTIONS,
        ...restoredLogoOverlay,
        image: null,
      };
    }

    if (restoredAudioEffect) {
      this.audioEffect = {
        ...DEFAULT_AUDIO_EFFECT_OPTIONS,
        ...restoredAudioEffect,
        buffer: null,
        fileName: '',
      };
    }

    return { preset, options: draft };
  }

  public getLogoOverlay(): LogoOverlayOptions {
    return { ...this.logoOverlay };
  }

  /**
   * 全プリセット共通のロゴオーバーレイ設定を更新する（開始・終了タイミングの逆転を自動補正）
   */
  public updateLogoOverlay(patch: Partial<LogoOverlayOptions>): LogoOverlayOptions {
    const next: LogoOverlayOptions = {
      ...this.logoOverlay,
      ...patch,
    };

    const hasStart = patch.startProgress !== undefined;
    const hasEnd = patch.endProgress !== undefined;
    let start = round2(Math.min(0.9, Math.max(0, next.startProgress)));
    let end = round2(Math.min(1, Math.max(0.1, next.endProgress)));

    if (hasStart && !hasEnd) {
      if (start > end - LOGO_OVERLAY_MIN_DURATION) {
        end = round2(Math.min(1, start + LOGO_OVERLAY_MIN_DURATION));
        if (start > end - LOGO_OVERLAY_MIN_DURATION) {
          start = round2(Math.max(0, end - LOGO_OVERLAY_MIN_DURATION));
        }
      }
    } else if (hasEnd && !hasStart) {
      if (end < start + LOGO_OVERLAY_MIN_DURATION) {
        start = round2(Math.max(0, end - LOGO_OVERLAY_MIN_DURATION));
        if (end < start + LOGO_OVERLAY_MIN_DURATION) {
          end = round2(Math.min(1, start + LOGO_OVERLAY_MIN_DURATION));
        }
      }
    } else if (end < start + LOGO_OVERLAY_MIN_DURATION) {
      end = round2(Math.min(1, start + LOGO_OVERLAY_MIN_DURATION));
      if (end - start < LOGO_OVERLAY_MIN_DURATION) {
        start = round2(Math.max(0, end - LOGO_OVERLAY_MIN_DURATION));
      }
    }

    next.startProgress = start;
    next.endProgress = end;
    this.logoOverlay = next;
    return { ...this.logoOverlay };
  }

  public resetLogoOverlayPosition(): LogoOverlayOptions {
    return this.updateLogoOverlay({ offsetX: 0, offsetY: 0 });
  }

  public getAudioEffect(): AudioEffectOptions {
    return { ...this.audioEffect };
  }

  /**
   * 全プリセット共通の効果音（SE）設定を更新する
   */
  public updateAudioEffect(patch: Partial<AudioEffectOptions>): AudioEffectOptions {
    const next: AudioEffectOptions = {
      ...this.audioEffect,
      ...patch,
    };

    next.offsetSec = round2(Math.min(AUDIO_OFFSET_MAX, Math.max(AUDIO_OFFSET_MIN, next.offsetSec)));
    next.volume = round2(Math.min(1, Math.max(0, next.volume)));

    this.audioEffect = next;
    return { ...this.audioEffect };
  }
}
