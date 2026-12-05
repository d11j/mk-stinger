import { PresetCategoryId, PresetCategoryMeta, PresetPlugin } from '../../types';
import { HexAnimationPlugin, defaultHexOptions } from './HexAnimation';
import { SlashAnimationPlugin, defaultSlashOptions } from './SlashAnimation';
import { GlitchAnimationPlugin, defaultGlitchOptions } from './GlitchAnimation';
import { LineWipeAnimationPlugin, defaultLineWipeOptions } from './LineWipeAnimation';
import { SpriteWipeAnimationPlugin, defaultSpriteWipeOptions } from './SpriteWipeAnimation';
import { HyperJumpAnimationPlugin, defaultHyperJumpOptions } from './HyperJumpAnimation';
import { ShutterGateAnimationPlugin, defaultShutterGateOptions } from './ShutterGateAnimation';
import { FadeAnimationPlugin, defaultFadeOptions } from './FadeAnimation';
import { IrisWipeAnimationPlugin, defaultIrisWipeOptions } from './IrisWipeAnimation';
import { LiquidWaveAnimationPlugin, defaultLiquidWaveOptions } from './LiquidWaveAnimation';
import { RadialWipeAnimationPlugin, defaultRadialWipeOptions } from './RadialWipeAnimation';
import { BlindsAnimationPlugin, defaultBlindsOptions } from './BlindsAnimation';

export const PRESET_CATEGORIES: readonly PresetCategoryMeta[] = [
  { id: 'simple-logo', label: 'シンプル・ロゴ向け' },
  { id: 'seamless-wipe', label: 'シームレス・ワイプ' },
  { id: 'full-cover', label: 'フルカバー・グラフィック' },
];

export const ALL_PRESETS: PresetPlugin<any>[] = [
  FadeAnimationPlugin,
  ShutterGateAnimationPlugin,
  IrisWipeAnimationPlugin,
  LineWipeAnimationPlugin,
  SpriteWipeAnimationPlugin,
  HyperJumpAnimationPlugin,
  LiquidWaveAnimationPlugin,
  RadialWipeAnimationPlugin,
  HexAnimationPlugin,
  GlitchAnimationPlugin,
  SlashAnimationPlugin,
  BlindsAnimationPlugin,
];

export const PRESET_MAP = new Map<string, PresetPlugin<any>>(ALL_PRESETS.map((p) => [p.id, p]));

export function getPresetsByCategory(categoryId: PresetCategoryId): PresetPlugin<any>[] {
  return ALL_PRESETS.filter((preset) => preset.category === categoryId);
}

export {
  HexAnimationPlugin,
  ShutterGateAnimationPlugin,
  FadeAnimationPlugin,
  IrisWipeAnimationPlugin,
  LineWipeAnimationPlugin,
  SpriteWipeAnimationPlugin,
  HyperJumpAnimationPlugin,
  LiquidWaveAnimationPlugin,
  RadialWipeAnimationPlugin,
  SlashAnimationPlugin,
  GlitchAnimationPlugin,
  BlindsAnimationPlugin,
  defaultHexOptions,
  defaultShutterGateOptions,
  defaultFadeOptions,
  defaultIrisWipeOptions,
  defaultLineWipeOptions,
  defaultSpriteWipeOptions,
  defaultHyperJumpOptions,
  defaultLiquidWaveOptions,
  defaultRadialWipeOptions,
  defaultSlashOptions,
  defaultGlitchOptions,
  defaultBlindsOptions,
};
