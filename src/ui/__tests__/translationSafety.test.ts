import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatRangeNumber, hasTranslatableUnit } from '../PresetParamsPanel';
import { RangeParamField } from '../../types';

const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');

function getOpeningTagById(html: string, id: string): string {
  const regex = new RegExp(`<[^>]*\\bid="${id}"[^>]*>`, 'i');
  const match = html.match(regex);
  return match ? match[0] : '';
}

describe('ブラウザ翻訳時の保護マークアップ (Issue #35)', () => {
  const protectedIds = [
    'valBorderWidth',
    'valGlowBlur',
    'btnLogoModeOff',
    'logoFileName',
    'logoImageDim',
    'valLogoTransition',
    'valLogoScale',
    'valLogoOffsetX',
    'valLogoOffsetY',
    'valLogoStart',
    'valLogoEnd',
    'valLogoShadowBlur',
    'btnAudioModeOff',
    'audioFileName',
    'audioFileDuration',
    'btnResetAudioOffset',
    'valAudioOffset',
    'valAudioVolume',
    'canvasResBadge',
    'bgSideBySideRatio',
    'outputFormatRes',
    'selectFps',
    'valDuration',
    'valBitrate',
    'obsFilename',
    'obsOutputResValue',
    'exportFrameProgress',
    'exportPercentText',
    'exportResultFileMeta',
  ];

  it.each(protectedIds)('id="%s" に translate="no" が付与されている', (id) => {
    const tag = getOpeningTagById(indexHtml, id);
    expect(tag).not.toBe('');
    expect(tag).toContain('translate="no"');
  });

  it('60fps で更新されるタイムカウンターコンテナに translate="no" と notranslate が付与されている', () => {
    expect(indexHtml).toMatch(/<div[^>]*class="time-counter notranslate"[^>]*translate="no"/);
  });

  it('ブランド名・タグに translate="no" が付与されている', () => {
    expect(indexHtml).toMatch(
      /<span[^>]*class="brand-title notranslate"[^>]*translate="no"[^>]*>mk-stinger<\/span>/
    );
    expect(indexHtml).toMatch(
      /<span[^>]*class="brand-tag notranslate"[^>]*translate="no"[^>]*>OBS Stinger Studio<\/span>/
    );
  });

  it('時間表示の初期値が英字単位 (s) に統一されている', () => {
    expect(indexHtml).toContain('id="valDuration" translate="no">2.0s</span>');
    expect(indexHtml).toMatch(/id="btnResetAudioOffset"[\s\S]*?>\s*↺ 0\.00s\s*<\/button>/);
  });
});

describe('PresetParamsPanel の単位分離判定', () => {
  const makeField = (partial: Partial<RangeParamField<any>>): RangeParamField<any> => ({
    key: 'test',
    type: 'range',
    label: 'テスト',
    min: 0,
    max: 100,
    step: 1,
    ...partial,
  });

  it('ASCII・記号単位 (px, °, ×, %, 単位なし) は翻訳対象外として一体表示する', () => {
    expect(hasTranslatableUnit(makeField({ unit: 'px' }))).toBe(false);
    expect(hasTranslatableUnit(makeField({ unit: '°' }))).toBe(false);
    expect(hasTranslatableUnit(makeField({ unit: '×' }))).toBe(false);
    expect(hasTranslatableUnit(makeField({ format: 'percent' }))).toBe(false);
    expect(hasTranslatableUnit(makeField({}))).toBe(false);
  });

  it('日本語助数詞 (本, 層, 個) は数値ノードと分離して翻訳可能にする', () => {
    expect(hasTranslatableUnit(makeField({ unit: '本' }))).toBe(true);
    expect(hasTranslatableUnit(makeField({ unit: '層' }))).toBe(true);
    expect(hasTranslatableUnit(makeField({ unit: '個' }))).toBe(true);
  });

  it('formatRangeNumber がパーセント・数値を正しくフォーマットする', () => {
    expect(formatRangeNumber(makeField({ format: 'percent' }), 0.35)).toBe('35%');
    expect(formatRangeNumber(makeField({ unit: '本' }), 5)).toBe('5');
  });
});
