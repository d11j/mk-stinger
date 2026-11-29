import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_PRESETS } from '../../engine/presets';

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

describe('全プリセットの range パラメータ単位の翻訳安全性', () => {
  it('日本語助数詞などの非ASCII単位が含まれない（誤翻訳防止のため記号または単位なしに統一）', () => {
    for (const preset of ALL_PRESETS) {
      for (const field of preset.params) {
        if (field.type === 'range' && field.unit) {
          expect(field.unit, `${preset.id}.${field.key} の unit="${field.unit}"`).toMatch(
            /^[\x20-\x7E°×]+$/
          );
        }
      }
    }
  });
});
