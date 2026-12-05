import { PresetCategoryId, PresetCategoryMeta, PresetPlugin } from '../../types';
import { HexAnimationPlugin, defaultHexOptions } from './HexAnimation';
import { SlashAnimationPlugin, defaultSlashOptions } from './SlashAnimation';
import { GlitchAnimationPlugin, defaultGlitchOptions } from './GlitchAnimation';
import { LineWipeAnimationPlugin, defaultLineWipeOptions } from './LineWipeAnimation';
import { SpriteWipeAnimationPlugin, defaultSpriteWipeOptions } from './SpriteWipeAnimation';
import { HyperJumpAnimationPlugin, defaultHyperJumpOptions } from './HyperJumpAnimation';
import { ShutterGateAnimationPlugin, defaultShutterGateOptions } from './ShutterGateAnimation';
import { FadeAnimationPlugin, defaultFadeOptions } from './FadeAnimation';

export const PRESET_CATEGORIES: readonly PresetCategoryMeta[] = [
  { id: 'simple-logo', label: 'シンプル・ロゴ向け' },
  { id: 'seamless-wipe', label: 'シームレス・ワイプ' },
  { id: 'full-cover', label: 'フルカバー・グラフィック' },
];

export const ALL_PRESETS: PresetPlugin<any>[] = [
  FadeAnimationPlugin,
  ShutterGateAnimationPlugin,
  LineWipeAnimationPlugin,
  SpriteWipeAnimationPlugin,
  HyperJumpAnimationPlugin,
  HexAnimationPlugin,
  GlitchAnimationPlugin,
  SlashAnimationPlugin,
];

export const PRESET_MAP = new Map<string, PresetPlugin<any>>(ALL_PRESETS.map((p) => [p.id, p]));

export function getPresetsByCategory(categoryId: PresetCategoryId): PresetPlugin<any>[] {
  return ALL_PRESETS.filter((preset) => preset.category === categoryId);
}

export {
  HexAnimationPlugin,
  ShutterGateAnimationPlugin,
  FadeAnimationPlugin,
  LineWipeAnimationPlugin,
  SpriteWipeAnimationPlugin,
  HyperJumpAnimationPlugin,
  SlashAnimationPlugin,
  GlitchAnimationPlugin,
  defaultHexOptions,
  defaultShutterGateOptions,
  defaultFadeOptions,
  defaultLineWipeOptions,
  defaultSpriteWipeOptions,
  defaultHyperJumpOptions,
  defaultSlashOptions,
  defaultGlitchOptions,
};
