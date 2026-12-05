import confetti from 'canvas-confetti';
import { getPresetsByCategory, PRESET_CATEGORIES, PRESET_MAP } from './engine/presets';
import { AnimationEngine, BackgroundMode, PlaybackEventType } from './engine/AnimationEngine';
import { LOGO_OVERLAY_ANIMATIONS } from './engine/LogoOverlayRenderer';
import {
  AUDIO_OFFSET_MAX,
  AUDIO_OFFSET_MIN,
  computeAudioPlaybackWindow,
} from './engine/AudioEffectRenderer';
import { AudioPreviewPlayer } from './engine/AudioPreviewPlayer';
import {
  AudioEffectOptions,
  ExportConfig,
  LogoOverlayAnimation,
  LogoOverlayOptions,
  PresetCategoryId,
  RESOLUTIONS,
  ResolutionPreset,
} from './types';
import { VideoExportPipeline } from './encoder/VideoExportPipeline';
import { checkBrowserExportSupport } from './encoder/browserSupport';
import {
  buildExportFilename,
  EXPORT_FILENAME_TIMESTAMP_PLACEHOLDER,
} from './encoder/exportFilename';
import { PresetParamsPanel } from './ui/PresetParamsPanel';
import { readAudioFile, readImageFile, setupDropZone } from './ui/fileHelpers';
import { COLOR_THEMES, ColorPalette, generateRandomColorPalette } from './ui/colorThemes';
import { PresetStateStore } from './state/PresetStateStore';
import {
  buildShareUrl,
  hasSelectedCustomAudio,
  hasSelectedCustomImage,
  parseShareUrl,
  ShareableOutputSettings,
} from './state/urlShare';

// DOM 要素の取得
const previewCanvas = document.getElementById('previewCanvas') as HTMLCanvasElement;
const scrubberTrack = document.getElementById('scrubberTrack') as HTMLDivElement;
const scrubberProgress = document.getElementById('scrubberProgress') as HTMLDivElement;

const btnToStart = document.getElementById('btnToStart') as HTMLButtonElement;
const btnStepPrev = document.getElementById('btnStepPrev') as HTMLButtonElement;
const btnTogglePlay = document.getElementById('btnTogglePlay') as HTMLButtonElement;
const btnStepNext = document.getElementById('btnStepNext') as HTMLButtonElement;
const btnToEnd = document.getElementById('btnToEnd') as HTMLButtonElement;
const btnToggleLoop = document.getElementById('btnToggleLoop') as HTMLButtonElement;
const btnOneShotTest = document.getElementById('btnOneShotTest') as HTMLButtonElement;
const iconPlay = document.getElementById('iconPlay') as HTMLElement;
const iconPause = document.getElementById('iconPause') as HTMLElement;

const sceneSimControls = document.getElementById('sceneSimControls') as HTMLElement;
const sceneASlot = document.getElementById('sceneASlot') as HTMLElement;
const sceneBSlot = document.getElementById('sceneBSlot') as HTMLElement;
const sceneAFileName = document.getElementById('sceneAFileName') as HTMLElement;
const sceneBFileName = document.getElementById('sceneBFileName') as HTMLElement;
const btnUploadSceneA = document.getElementById('btnUploadSceneA') as HTMLButtonElement;
const btnUploadSceneB = document.getElementById('btnUploadSceneB') as HTMLButtonElement;
const btnClearSceneA = document.getElementById('btnClearSceneA') as HTMLButtonElement;
const btnClearSceneB = document.getElementById('btnClearSceneB') as HTMLButtonElement;
const inputSceneAImage = document.getElementById('inputSceneAImage') as HTMLInputElement;
const inputSceneBImage = document.getElementById('inputSceneBImage') as HTMLInputElement;

const lblCurrentTime = document.getElementById('lblCurrentTime') as HTMLElement;
const lblTotalTime = document.getElementById('lblTotalTime') as HTMLElement;
const lblFrameBadge = document.getElementById('lblFrameBadge') as HTMLElement;
const canvasResBadge = document.getElementById('canvasResBadge') as HTMLElement;
const bgSideBySideRatio = document.getElementById('bgSideBySideRatio') as HTMLElement;

const presetList = document.getElementById('presetList') as HTMLDivElement;
const presetDescription = document.getElementById('presetDescription') as HTMLDivElement;

const primaryColorInput = document.getElementById('primaryColorInput') as HTMLInputElement;
const secondaryColorInput = document.getElementById('secondaryColorInput') as HTMLInputElement;
const accentColorInput = document.getElementById('accentColorInput') as HTMLInputElement;
const borderColorInput = document.getElementById('borderColorInput') as HTMLInputElement;
const glowColorInput = document.getElementById('glowColorInput') as HTMLInputElement;
const colorThemeList = document.getElementById('colorThemeList') as HTMLDivElement;
const btnRandomColors = document.getElementById('btnRandomColors') as HTMLButtonElement;
const btnResetColors = document.getElementById('btnResetColors') as HTMLButtonElement;
const inputBorderWidth = document.getElementById('inputBorderWidth') as HTMLInputElement;
const valBorderWidth = document.getElementById('valBorderWidth') as HTMLElement;
const inputHasGlow = document.getElementById('inputHasGlow') as HTMLInputElement;
const glowBlurControlGroup = document.getElementById('glowBlurControlGroup') as HTMLElement;
const inputGlowBlur = document.getElementById('inputGlowBlur') as HTMLInputElement;
const valGlowBlur = document.getElementById('valGlowBlur') as HTMLElement;

const presetSpecificControls = document.getElementById('presetSpecificControls') as HTMLElement;

// 左パネルタブ & ロゴオーバーレイ要素
const leftTabButtons = document.querySelectorAll<HTMLButtonElement>('[data-left-tab]');
const leftTabAnimation = document.getElementById('leftTabAnimation') as HTMLElement;
const leftTabLogo = document.getElementById('leftTabLogo') as HTMLElement;
const leftTabAudio = document.getElementById('leftTabAudio') as HTMLElement;
const logoTabIndicator = document.getElementById('logoTabIndicator') as HTMLElement;
const audioTabIndicator = document.getElementById('audioTabIndicator') as HTMLElement;

const btnLogoModeOff = document.getElementById('btnLogoModeOff') as HTMLButtonElement;
const btnLogoModeImage = document.getElementById('btnLogoModeImage') as HTMLButtonElement;
const logoUploadBox = document.getElementById('logoUploadBox') as HTMLElement;
const btnUploadLogo = document.getElementById('btnUploadLogo') as HTMLButtonElement;
const inputLogoImage = document.getElementById('inputLogoImage') as HTMLInputElement;
const logoImagePreview = document.getElementById('logoImagePreview') as HTMLElement;
const logoThumbImg = document.getElementById('logoThumbImg') as HTMLImageElement;
const logoFileName = document.getElementById('logoFileName') as HTMLElement;
const logoImageDim = document.getElementById('logoImageDim') as HTMLElement;
const btnClearLogo = document.getElementById('btnClearLogo') as HTMLButtonElement;
const logoMissingImageNotice = document.getElementById('logoMissingImageNotice') as HTMLElement;
const logoSettingsGroup = document.getElementById('logoSettingsGroup') as HTMLElement;

const selectLogoAnimation = document.getElementById('selectLogoAnimation') as HTMLSelectElement;
const inputLogoTransition = document.getElementById('inputLogoTransition') as HTMLInputElement;
const valLogoTransition = document.getElementById('valLogoTransition') as HTMLElement;
const inputLogoScale = document.getElementById('inputLogoScale') as HTMLInputElement;
const valLogoScale = document.getElementById('valLogoScale') as HTMLElement;
const inputLogoOffsetX = document.getElementById('inputLogoOffsetX') as HTMLInputElement;
const valLogoOffsetX = document.getElementById('valLogoOffsetX') as HTMLElement;
const inputLogoOffsetY = document.getElementById('inputLogoOffsetY') as HTMLInputElement;
const valLogoOffsetY = document.getElementById('valLogoOffsetY') as HTMLElement;
const btnResetLogoPos = document.getElementById('btnResetLogoPos') as HTMLButtonElement;
const inputLogoStart = document.getElementById('inputLogoStart') as HTMLInputElement;
const valLogoStart = document.getElementById('valLogoStart') as HTMLElement;
const inputLogoEnd = document.getElementById('inputLogoEnd') as HTMLInputElement;
const valLogoEnd = document.getElementById('valLogoEnd') as HTMLElement;
const inputLogoHasShadow = document.getElementById('inputLogoHasShadow') as HTMLInputElement;
const logoShadowControlGroup = document.getElementById('logoShadowControlGroup') as HTMLElement;
const logoShadowColorInput = document.getElementById('logoShadowColorInput') as HTMLInputElement;
const inputLogoShadowBlur = document.getElementById('inputLogoShadowBlur') as HTMLInputElement;
const valLogoShadowBlur = document.getElementById('valLogoShadowBlur') as HTMLElement;

const scrubberOverlayRange = document.getElementById('scrubberOverlayRange') as HTMLElement;
const scrubberAudioRange = document.getElementById('scrubberAudioRange') as HTMLElement;

// 効果音（SE）要素
const btnAudioModeOff = document.getElementById('btnAudioModeOff') as HTMLButtonElement;
const btnAudioModeOn = document.getElementById('btnAudioModeOn') as HTMLButtonElement;
const audioUploadBox = document.getElementById('audioUploadBox') as HTMLElement;
const btnUploadAudio = document.getElementById('btnUploadAudio') as HTMLButtonElement;
const inputAudioFile = document.getElementById('inputAudioFile') as HTMLInputElement;
const audioFilePreview = document.getElementById('audioFilePreview') as HTMLElement;
const audioFileName = document.getElementById('audioFileName') as HTMLElement;
const audioFileDuration = document.getElementById('audioFileDuration') as HTMLElement;
const btnClearAudio = document.getElementById('btnClearAudio') as HTMLButtonElement;
const audioMissingFileNotice = document.getElementById('audioMissingFileNotice') as HTMLElement;
const audioSettingsGroup = document.getElementById('audioSettingsGroup') as HTMLElement;
const btnResetAudioOffset = document.getElementById('btnResetAudioOffset') as HTMLButtonElement;
const inputAudioOffset = document.getElementById('inputAudioOffset') as HTMLInputElement;
const valAudioOffset = document.getElementById('valAudioOffset') as HTMLElement;
const inputAudioVolume = document.getElementById('inputAudioVolume') as HTMLInputElement;
const valAudioVolume = document.getElementById('valAudioVolume') as HTMLElement;
const audioTailFadeNotice = document.getElementById('audioTailFadeNotice') as HTMLElement;

const outputFormatRes = document.getElementById('outputFormatRes') as HTMLElement;
const selectResolution = document.getElementById('selectResolution') as HTMLSelectElement;
const selectFps = document.getElementById('selectFps') as HTMLSelectElement;
const inputDuration = document.getElementById('inputDuration') as HTMLInputElement;
const valDuration = document.getElementById('valDuration') as HTMLElement;
const inputBitrate = document.getElementById('inputBitrate') as HTMLInputElement;
const valBitrate = document.getElementById('valBitrate') as HTMLElement;

const obsFilename = document.getElementById('obsFilename') as HTMLElement;
const obsOutputResValue = document.getElementById('obsOutputResValue') as HTMLElement;
const btnCopyObsConfig = document.getElementById('btnCopyObsConfig') as HTMLButtonElement;

const guideToggle = document.getElementById('guideToggle') as HTMLElement;
const guideContent = document.getElementById('guideContent') as HTMLElement;
const guideArrow = document.getElementById('guideArrow') as HTMLElement;

const btnStartExport = document.getElementById('btnStartExport') as HTMLButtonElement;
const exportUnsupportedNotice = document.getElementById('exportUnsupportedNotice') as HTMLElement;
const browserSupportBanner = document.getElementById('browserSupportBanner') as HTMLElement;
const browserSupportTitle = document.getElementById('browserSupportTitle') as HTMLElement;
const browserSupportMessage = document.getElementById('browserSupportMessage') as HTMLElement;
const btnCloseBrowserSupportBanner = document.getElementById(
  'btnCloseBrowserSupportBanner'
) as HTMLButtonElement;
const exportModal = document.getElementById('exportModal') as HTMLElement;
const exportStatusText = document.getElementById('exportStatusText') as HTMLElement;
const exportFrameProgress = document.getElementById('exportFrameProgress') as HTMLElement;
const exportPercentText = document.getElementById('exportPercentText') as HTMLElement;
const exportProgressBar = document.getElementById('exportProgressBar') as HTMLElement;
const exportDetailsBox = document.getElementById('exportDetailsBox') as HTMLElement;

const btnShareUrl = document.getElementById('btnShareUrl') as HTMLButtonElement;
const btnOpenLicense = document.getElementById('btnOpenLicense') as HTMLButtonElement;
const btnLicenseSummaryLink = document.getElementById('btnLicenseSummaryLink') as HTMLButtonElement;
const btnExportLicenseLink = document.getElementById('btnExportLicenseLink') as HTMLButtonElement;
const licenseModal = document.getElementById('licenseModal') as HTMLElement;
const btnCloseLicense = document.getElementById('btnCloseLicense') as HTMLButtonElement;
const exportResultArea = document.getElementById('exportResultArea') as HTMLElement;
const exportVideoPreview = document.getElementById('exportVideoPreview') as HTMLVideoElement;
const exportResultFileName = document.getElementById('exportResultFileName') as HTMLElement;
const exportResultFileMeta = document.getElementById('exportResultFileMeta') as HTMLElement;
const exportResultLayoutInfo = document.getElementById('exportResultLayoutInfo') as HTMLElement;
const btnCancelExport = document.getElementById('btnCancelExport') as HTMLButtonElement;
const btnDownloadExport = document.getElementById('btnDownloadExport') as HTMLAnchorElement;
const toastMessage = document.getElementById('toastMessage') as HTMLElement;

// 現在の設定（同一セッション内のプリセット別ドラフト・カラー引き継ぎを管理）
const stateStore = new PresetStateStore(PRESET_MAP, 'shutter-gate');

const DEFAULT_EXPORT_DETAILS_TEXT =
  'WebCodecs API により、ブラウザ上で直接高速エンコードを実行しています。';

let exportPipeline: VideoExportPipeline | null = null;
let isExporting = false;
let lastExportedFilename: string | null = null;

// AnimationEngine の初期化
const engine = new AnimationEngine(
  previewCanvas,
  stateStore.getCurrentPreset(),
  stateStore.getCurrentOptions()
);

// 効果音プレビュー再生コントローラ
const audioPreviewPlayer = new AudioPreviewPlayer();

// スキーマ駆動パラメータパネルの初期化
const presetParamsPanel = new PresetParamsPanel(presetSpecificControls, {
  onOptionChange: (key, value) => {
    stateStore.updateOption(key, value);
    engine.updateOptions(stateStore.getCurrentOptions());
  },
  onToast: showToast,
});

function getCurrentOutputSettings(): ShareableOutputSettings {
  return {
    resolutionKey: selectResolution.value as ResolutionPreset,
    fps: parseInt(selectFps.value, 10) as 30 | 60,
    durationSec: parseFloat(inputDuration.value),
    bitrateMbps: parseInt(inputBitrate.value, 10),
  };
}

function applyOutputSettingsToUIAndEngine(output: ShareableOutputSettings) {
  selectResolution.value = output.resolutionKey;
  selectFps.value = String(output.fps);
  inputDuration.value = output.durationSec.toFixed(1);
  valDuration.textContent = `${output.durationSec.toFixed(1)}s`;
  inputBitrate.value = String(output.bitrateMbps);
  valBitrate.textContent = `${output.bitrateMbps} Mbps`;

  const res = RESOLUTIONS[output.resolutionKey];
  engine.resize(res.width, res.height);
  engine.setConfig(output.fps, output.durationSec);
}

function renderLogoAnimationOptions() {
  selectLogoAnimation.innerHTML = '';
  for (const anim of LOGO_OVERLAY_ANIMATIONS) {
    const opt = document.createElement('option');
    opt.value = anim.value;
    opt.textContent = anim.label;
    selectLogoAnimation.appendChild(opt);
  }
}

// 画面読み込み時の初期UIセットアップ
function init() {
  renderLogoAnimationOptions();

  const restored = parseShareUrl(window.location.search, PRESET_MAP, 'shutter-gate');
  if (restored.hasShareParams) {
    const applied = stateStore.applyRestoredState(
      restored.presetId,
      restored.options,
      restored.isColorCustomized,
      restored.logoOverlay,
      restored.audioEffect
    );
    if (applied) {
      engine.setPreset(applied.preset, applied.options);
    }
    engine.setLogoOverlay(stateStore.getLogoOverlay());
    audioPreviewPlayer.setOptions(stateStore.getAudioEffect());
    applyOutputSettingsToUIAndEngine(restored.output);
  }

  renderPresetCards();
  renderColorThemes();
  syncOptionsToUI();
  syncLogoOverlayToUI();
  syncAudioEffectToUI();
  presetParamsPanel.render(stateStore.getCurrentPreset().params, stateStore.getCurrentOptions());
  engine.init({
    onFrameUpdate: handleFrameUpdate,
    onPlayStateChange: handlePlayStateChange,
    onPlaybackEvent: handlePlaybackEvent,
  });
  updateCanvasResBadge();
  updateObsPanel();
  setupEventListeners();
  setupKeyboardShortcuts();
  void checkAndNotifyBrowserSupport();

  if (restored.hasShareParams) {
    if (restored.needsCustomImageNotice && restored.needsCustomAudioNotice) {
      showToast('URLから設定を読み込みました（※カスタム画像・音声ファイルは再選択してください）');
    } else if (restored.needsCustomImageNotice) {
      showToast('URLから設定を読み込みました（※カスタム画像は再選択してください）');
    } else if (restored.needsCustomAudioNotice) {
      showToast('URLから設定を読み込みました（※音声ファイルは再選択してください）');
    } else {
      showToast('URLから設定を読み込みました');
    }
  }
}

// 起動時のブラウザ対応状況チェック & 非対応時の案内バナー表示
async function checkAndNotifyBrowserSupport() {
  const support = await checkBrowserExportSupport();
  if (!support.supported) {
    browserSupportTitle.textContent = support.title;
    browserSupportMessage.textContent = support.message;
    browserSupportBanner.hidden = false;
    exportUnsupportedNotice.hidden = false;
  }
}

let expandedPresetCategory: PresetCategoryId = stateStore.getCurrentPreset().category;

// プリセットアコーディオンの初期レンダリング（翻訳状態を維持するため切替時は DOM 再生成しない）
function renderPresetCards() {
  presetList.innerHTML = '';
  expandedPresetCategory = stateStore.getCurrentPreset().category;

  for (const category of PRESET_CATEGORIES) {
    const presets = getPresetsByCategory(category.id);
    if (presets.length === 0) continue;

    const group = document.createElement('div');
    group.className = 'preset-category-group';
    group.dataset.categoryId = category.id;

    const panelId = `presetCategoryPanel-${category.id}`;

    const headerBtn = document.createElement('button');
    headerBtn.type = 'button';
    headerBtn.className = 'preset-category-header';
    headerBtn.setAttribute('aria-controls', panelId);

    const headerMain = document.createElement('span');
    headerMain.className = 'preset-category-header-main';

    const activeDot = document.createElement('span');
    activeDot.className = 'preset-category-active-dot';
    activeDot.setAttribute('aria-hidden', 'true');

    const labelEl = document.createElement('span');
    labelEl.className = 'preset-category-label';
    labelEl.textContent = category.label;

    headerMain.append(activeDot, labelEl);

    const headerMeta = document.createElement('span');
    headerMeta.className = 'preset-category-header-meta';

    const countEl = document.createElement('span');
    countEl.className = 'preset-category-count notranslate';
    countEl.translate = false;
    countEl.textContent = String(presets.length);

    const chevronEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevronEl.setAttribute('class', 'preset-category-chevron');
    chevronEl.setAttribute('width', '14');
    chevronEl.setAttribute('height', '14');
    chevronEl.setAttribute('viewBox', '0 0 24 24');
    chevronEl.setAttribute('fill', 'none');
    chevronEl.setAttribute('stroke', 'currentColor');
    chevronEl.setAttribute('stroke-width', '2.2');
    chevronEl.setAttribute('stroke-linecap', 'round');
    chevronEl.setAttribute('stroke-linejoin', 'round');
    chevronEl.setAttribute('aria-hidden', 'true');
    const chevronPath = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    chevronPath.setAttribute('points', '6 9 12 15 18 9');
    chevronEl.appendChild(chevronPath);

    headerMeta.append(countEl, chevronEl);
    headerBtn.append(headerMain, headerMeta);

    // 択一アコーディオン（常に 1 カテゴリ展開を維持し、展開中の再クリックでは閉じない）
    headerBtn.addEventListener('click', () => {
      if (expandedPresetCategory === category.id) return;
      expandedPresetCategory = category.id;
      updatePresetAccordionUI();
    });

    const body = document.createElement('div');
    body.className = 'preset-category-body';
    body.id = panelId;

    const grid = document.createElement('div');
    grid.className = 'preset-grid';

    for (const preset of presets) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'preset-card';
      card.dataset.presetId = preset.id;

      const titleEl = document.createElement('span');
      titleEl.className = 'preset-card-title notranslate';
      titleEl.translate = false;
      titleEl.textContent = preset.name;

      card.append(titleEl);
      card.addEventListener('click', () => {
        selectPreset(preset.id);
      });
      grid.appendChild(card);
    }

    body.appendChild(grid);
    group.append(headerBtn, body);
    presetList.appendChild(group);
  }

  updateActivePresetCardUI();
}

function updatePresetAccordionUI() {
  const activeCategoryId = stateStore.getCurrentPreset().category;

  presetList.querySelectorAll<HTMLElement>('.preset-category-group').forEach((group) => {
    const categoryId = group.dataset.categoryId as PresetCategoryId | undefined;
    const isExpanded = categoryId === expandedPresetCategory;
    const hasActive = categoryId === activeCategoryId;

    group.classList.toggle('expanded', isExpanded);
    group.classList.toggle('has-active', hasActive);

    const headerBtn = group.querySelector<HTMLButtonElement>('.preset-category-header');
    if (headerBtn) {
      headerBtn.setAttribute('aria-expanded', String(isExpanded));
    }

    const activeDot = group.querySelector<HTMLElement>('.preset-category-active-dot');
    if (activeDot) {
      activeDot.style.display = hasActive ? 'inline-block' : 'none';
    }

    const body = group.querySelector<HTMLElement>('.preset-category-body');
    if (body) {
      body.hidden = !isExpanded;
    }
  });
}

function updateActivePresetCardUI() {
  const activePresetId = stateStore.getCurrentPresetId();
  presetList.querySelectorAll<HTMLElement>('.preset-card').forEach((card) => {
    const isActive = card.dataset.presetId === activePresetId;
    card.classList.toggle('active', isActive);
    card.setAttribute('aria-pressed', String(isActive));
  });
  presetDescription.textContent = stateStore.getCurrentPreset().description;
  updatePresetAccordionUI();
}

function selectPreset(presetId: string) {
  const result = stateStore.selectPreset(presetId);
  if (!result) return;

  expandedPresetCategory = result.preset.category;
  engine.setPreset(result.preset, result.options);
  updateActivePresetCardUI();
  syncOptionsToUI();
  presetParamsPanel.render(result.preset.params, result.options);
  updateObsPanel();
}

// カラーテーマプリセットチップのレンダリング
function renderColorThemes() {
  colorThemeList.innerHTML = '';
  for (const theme of COLOR_THEMES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'color-theme-chip';
    btn.dataset.themeId = theme.id;
    btn.title = `${theme.name} (${theme.reference})`;

    const swatches = document.createElement('span');
    swatches.className = 'color-theme-swatches';
    for (const hex of [
      theme.colors.primaryColor,
      theme.colors.secondaryColor,
      theme.colors.accentColor,
    ]) {
      const dot = document.createElement('span');
      dot.className = 'color-theme-dot';
      dot.style.backgroundColor = hex;
      swatches.appendChild(dot);
    }

    const name = document.createElement('span');
    name.className = 'color-theme-name notranslate';
    name.translate = false;
    name.textContent = theme.name;

    btn.append(swatches, name);
    btn.addEventListener('click', () => {
      applyColorPalette(theme.colors, theme.id);
    });
    colorThemeList.appendChild(btn);
  }
  updateActiveColorThemeUI();
}

function updateActiveColorThemeUI() {
  const activeThemeId = stateStore.getActiveColorThemeId();
  colorThemeList.querySelectorAll<HTMLButtonElement>('.color-theme-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themeId === activeThemeId);
  });
}

function applyColorPalette(palette: ColorPalette, themeId: string | null) {
  stateStore.applyColorPalette(palette, themeId);

  syncOptionsToUI();
  engine.updateOptions(stateStore.getCurrentOptions());
}

// UIコントロールの値を現在の options に同期
function syncOptionsToUI() {
  const currentOptions = stateStore.getCurrentOptions();

  primaryColorInput.value = currentOptions.primaryColor ?? '#6366f1';
  secondaryColorInput.value = currentOptions.secondaryColor ?? '#06b6d4';
  accentColorInput.value = currentOptions.accentColor ?? '#ec4899';
  borderColorInput.value = currentOptions.borderColor ?? '#38bdf8';
  glowColorInput.value = currentOptions.glowColor ?? currentOptions.borderColor ?? '#38bdf8';

  updateActiveColorThemeUI();

  inputBorderWidth.value = String(currentOptions.borderWidth ?? 3);
  valBorderWidth.textContent = `${inputBorderWidth.value}px`;

  const hasGlow = !!currentOptions.hasGlow;
  inputHasGlow.checked = hasGlow;
  glowBlurControlGroup.style.display = hasGlow ? 'flex' : 'none';

  const glowBlurVal = currentOptions.glowBlur ?? 15;
  inputGlowBlur.value = String(glowBlurVal);
  valGlowBlur.textContent = `${glowBlurVal}px`;
}

function formatSignedPercent(value: number): string {
  const pct = Math.round(value * 100);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

// ロゴオーバーレイ設定を UI・タブインジケーター・シークバー区間ハイライトに同期
function syncLogoOverlayToUI() {
  const logo = stateStore.getLogoOverlay();

  btnLogoModeOff.classList.toggle('active', !logo.enabled);
  btnLogoModeImage.classList.toggle('active', logo.enabled);
  logoTabIndicator.style.display = logo.enabled ? 'inline-block' : 'none';
  logoSettingsGroup.style.display = logo.enabled ? 'flex' : 'none';
  logoMissingImageNotice.style.display = logo.enabled && !logo.image ? 'block' : 'none';

  if (logo.image) {
    logoImagePreview.style.display = 'flex';
    logoThumbImg.src = logo.image.src;
    logoFileName.textContent = logo.image.dataset.fileName || 'ロゴ画像';
    logoImageDim.textContent = `${logo.image.naturalWidth}×${logo.image.naturalHeight}`;
  } else {
    logoImagePreview.style.display = 'none';
  }

  selectLogoAnimation.value = logo.animation;

  const transPct = Math.round(logo.transitionRatio * 100);
  inputLogoTransition.value = String(transPct);
  valLogoTransition.textContent = `${transPct}%`;

  const scalePct = Math.round(logo.scale * 100);
  inputLogoScale.value = String(scalePct);
  valLogoScale.textContent = `${scalePct}%`;

  inputLogoOffsetX.value = String(Math.round(logo.offsetX * 100));
  valLogoOffsetX.textContent = formatSignedPercent(logo.offsetX);

  inputLogoOffsetY.value = String(Math.round(logo.offsetY * 100));
  valLogoOffsetY.textContent = formatSignedPercent(logo.offsetY);

  const startPct = Math.round(logo.startProgress * 100);
  inputLogoStart.value = String(startPct);
  valLogoStart.textContent = `${startPct}%`;

  const endPct = Math.round(logo.endProgress * 100);
  inputLogoEnd.value = String(endPct);
  valLogoEnd.textContent = `${endPct}%`;

  inputLogoHasShadow.checked = logo.hasShadow;
  logoShadowControlGroup.style.display = logo.hasShadow ? 'flex' : 'none';
  logoShadowColorInput.value = logo.shadowColor;
  inputLogoShadowBlur.value = String(logo.shadowBlur);
  valLogoShadowBlur.textContent = `${logo.shadowBlur}px`;

  if (logo.enabled) {
    scrubberOverlayRange.style.display = 'block';
    scrubberOverlayRange.style.left = `${logo.startProgress * 100}%`;
    scrubberOverlayRange.style.width = `${Math.max(0, logo.endProgress - logo.startProgress) * 100}%`;
  } else {
    scrubberOverlayRange.style.display = 'none';
  }

  updateObsPanel();
}

function formatSignedSeconds(value: number): string {
  const fixed = value.toFixed(2);
  return value > 0 ? `+${fixed}s` : `${fixed}s`;
}

// 効果音（SE）設定を UI・タブインジケーター・シークバー区間に同期
function syncAudioEffectToUI() {
  const audio = stateStore.getAudioEffect();
  const durationSec = engine.getDurationSec();

  btnAudioModeOff.classList.toggle('active', !audio.enabled);
  btnAudioModeOn.classList.toggle('active', audio.enabled);
  audioTabIndicator.style.display = audio.enabled ? 'inline-block' : 'none';
  audioSettingsGroup.style.display = audio.enabled ? 'flex' : 'none';
  audioMissingFileNotice.style.display = audio.enabled && !audio.buffer ? 'block' : 'none';

  if (audio.buffer) {
    audioFilePreview.style.display = 'flex';
    audioFileName.textContent = audio.fileName || '音声ファイル';
    audioFileDuration.textContent = `${audio.buffer.duration.toFixed(2)}s / ${audio.buffer.numberOfChannels}ch`;
  } else {
    audioFilePreview.style.display = 'none';
  }

  const seDuration = audio.buffer ? audio.buffer.duration : 2.0;
  const minOffset = -Math.min(
    Math.abs(AUDIO_OFFSET_MIN),
    Math.max(2.0, Math.ceil(seDuration * 20) / 20)
  );
  const maxOffset = Math.min(AUDIO_OFFSET_MAX, Math.max(durationSec, Math.abs(audio.offsetSec)));
  inputAudioOffset.min = minOffset.toFixed(2);
  inputAudioOffset.max = maxOffset.toFixed(2);
  inputAudioOffset.value = audio.offsetSec.toFixed(2);
  valAudioOffset.textContent = formatSignedSeconds(audio.offsetSec);

  const volPct = Math.round(audio.volume * 100);
  inputAudioVolume.value = String(volPct);
  valAudioVolume.textContent = `${volPct}%`;

  const hasActiveAudio = Boolean(audio.enabled && audio.buffer);

  if (hasActiveAudio && audio.buffer && durationSec > 0) {
    const win = computeAudioPlaybackWindow(audio.buffer.duration, audio.offsetSec, durationSec);
    audioTailFadeNotice.style.display = win.isTruncatedAtEnd ? 'block' : 'none';
    if (win.isPlayable) {
      scrubberAudioRange.style.display = 'block';
      scrubberAudioRange.style.left = `${(win.timelineStartSec / durationSec) * 100}%`;
      scrubberAudioRange.style.width = `${(win.playDurationSec / durationSec) * 100}%`;
    } else {
      scrubberAudioRange.style.display = 'none';
    }
  } else {
    audioTailFadeNotice.style.display = 'none';
    scrubberAudioRange.style.display = 'none';
  }

  updateObsPanel();
}

function setLeftTab(tab: 'animation' | 'logo' | 'audio') {
  leftTabButtons.forEach((btn) => {
    const isActive = btn.dataset.leftTab === tab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  leftTabAnimation.style.display = tab === 'animation' ? 'flex' : 'none';
  leftTabLogo.style.display = tab === 'logo' ? 'flex' : 'none';
  leftTabAudio.style.display = tab === 'audio' ? 'flex' : 'none';
}

// フレーム更新イベント
function handleFrameUpdate(frame: number, progress: number, totalFrames: number, fps: number) {
  const currentSec = frame / fps;
  const totalSec = totalFrames / fps;

  // 時間表示 (00:00.000)
  const mins = Math.floor(currentSec / 60);
  const secs = Math.floor(currentSec % 60);
  const millis = Math.floor((currentSec % 1) * 1000);
  lblCurrentTime.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
  lblTotalTime.textContent = `${totalSec.toFixed(3)}s`;
  lblFrameBadge.textContent = `F: ${frame + 1} / ${totalFrames}`;

  // シークバーの更新
  const pct = totalFrames > 1 ? (frame / (totalFrames - 1)) * 100 : 0;
  scrubberProgress.style.width = `${pct}%`;
}

// 再生状態変更イベント
function handlePlayStateChange(isPlaying: boolean) {
  if (isPlaying) {
    iconPlay.style.display = 'none';
    iconPause.style.display = 'block';
  } else {
    iconPlay.style.display = 'block';
    iconPause.style.display = 'none';
  }
}

// 再生・ループ・一時停止・シークに連動する効果音プレビュー同期
function handlePlaybackEvent(type: PlaybackEventType, currentTimeSec: number) {
  if (type === 'play' || type === 'loop') {
    audioPreviewPlayer.startAtTimelineTime(currentTimeSec, engine.getDurationSec());
  } else {
    audioPreviewPlayer.stop();
  }
}

// 出力ファイル名の取得（直近の書き出し直後は確定ファイル名、設定変更後はプレースホルダー付き）
function getOutputFilename(): string {
  if (lastExportedFilename) {
    return lastExportedFilename;
  }
  const resKey = selectResolution.value as ResolutionPreset;
  const fps = parseInt(selectFps.value, 10);
  const durationSec = parseFloat(inputDuration.value);
  const logo = stateStore.getLogoOverlay();
  const audio = stateStore.getAudioEffect();
  return buildExportFilename({
    presetId: stateStore.getCurrentPresetId(),
    resolutionKey: resKey,
    fps,
    durationSec,
    hasLogo: Boolean(logo.enabled && logo.image),
    hasAudio: Boolean(audio.enabled && audio.buffer),
    timestamp: EXPORT_FILENAME_TIMESTAMP_PLACEHOLDER,
  });
}

// OBS設定パネル・出力形式表示の更新（翻訳保護のため数値・ファイル名ノードのみ更新）
function updateObsPanel(preserveLastExported = false) {
  if (!preserveLastExported) {
    lastExportedFilename = null;
  }
  const resKey = selectResolution.value as ResolutionPreset;
  const res = RESOLUTIONS[resKey];
  const outputWidth = res.width * 2;
  const outputHeight = res.height;
  const resText = `${outputWidth}×${outputHeight}`;

  outputFormatRes.textContent = resText;
  obsFilename.textContent = getOutputFilename();
  obsOutputResValue.textContent = resText;
}

function formatAspectRatio(width: number, height: number): string {
  let a = Math.abs(Math.round(width));
  let b = Math.abs(Math.round(height));
  while (b !== 0) {
    const tmp = b;
    b = a % b;
    a = tmp;
  }
  const gcd = a || 1;
  return `${Math.round(width / gcd)}:${Math.round(height / gcd)}`;
}

// 解像度バッジ・プレビュー比率・全体表示ボタン表記を更新
function updateCanvasResBadge() {
  const resKey = selectResolution.value as ResolutionPreset;
  const res = RESOLUTIONS[resKey];
  const isSideBySide = engine.getBackgroundMode() === 'side_by_side';
  const displayWidth = isSideBySide ? res.width * 2 : res.width;
  const displayHeight = res.height;

  previewCanvas.style.aspectRatio = `${displayWidth} / ${displayHeight}`;
  canvasResBadge.textContent = `${displayWidth}×${displayHeight} (${formatAspectRatio(displayWidth, displayHeight)})`;
  bgSideBySideRatio.textContent = formatAspectRatio(res.width * 2, res.height);
}

// 背景モード切り替え
function setBackgroundMode(mode: BackgroundMode) {
  document.querySelectorAll<HTMLButtonElement>('.bg-btn').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-bg') === mode);
  });
  engine.setBackgroundMode(mode);
  previewCanvas.classList.toggle('side-by-side', mode === 'side_by_side');
  sceneSimControls.style.display = mode === 'scene_sim' ? 'flex' : 'none';
  updateCanvasResBadge();
}

// イベントリスナーのセットアップ
function setupEventListeners() {
  // 再生系ボタン
  btnTogglePlay.addEventListener('click', () => engine.togglePlay());
  btnToStart.addEventListener('click', () => {
    engine.pause();
    engine.seekToFrame(0);
  });
  btnToEnd.addEventListener('click', () => {
    engine.pause();
    engine.seekToFrame(engine.getTotalFrames() - 1);
  });
  btnStepPrev.addEventListener('click', () => {
    engine.pause();
    engine.stepFrame(-1);
  });
  btnStepNext.addEventListener('click', () => {
    engine.pause();
    engine.stepFrame(1);
  });

  const syncLoopButtonUI = (isLooping: boolean) => {
    btnToggleLoop.classList.toggle('active', isLooping);
    btnToggleLoop.setAttribute('aria-pressed', String(isLooping));
  };

  btnToggleLoop.addEventListener('click', () => {
    const nextLoop = !engine.getIsLooping();
    engine.setLooping(nextLoop);
    syncLoopButtonUI(nextLoop);
  });

  btnOneShotTest.addEventListener('click', () => {
    if (engine.getBackgroundMode() !== 'scene_sim') {
      setBackgroundMode('scene_sim');
    }
    engine.playOneShot();
    syncLoopButtonUI(engine.getIsLooping());
  });

  // シークバーのクリック & ドラッグ
  let isScrubbing = false;
  const seekAtMouse = (e: MouseEvent) => {
    const rect = scrubberTrack.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    engine.seekToProgress(ratio);
  };

  scrubberTrack.addEventListener('mousedown', (e) => {
    isScrubbing = true;
    engine.pause();
    seekAtMouse(e);
  });

  window.addEventListener('mousemove', (e) => {
    if (isScrubbing) {
      seekAtMouse(e);
    }
  });

  window.addEventListener('mouseup', () => {
    isScrubbing = false;
  });

  // 背景モード切り替え
  document.querySelectorAll<HTMLButtonElement>('.bg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-bg') as BackgroundMode;
      setBackgroundMode(mode);
    });
  });

  // 配信切替テスト用 カスタムシーン画像設定
  const setupSceneImageSlot = (
    scene: 'A' | 'B',
    slotEl: HTMLElement,
    fileNameEl: HTMLElement,
    uploadBtn: HTMLButtonElement,
    clearBtn: HTMLButtonElement,
    fileInput: HTMLInputElement
  ) => {
    const loadSceneFile = (file: File) => {
      readImageFile(
        file,
        (img) => {
          engine.setCustomSceneImage(scene, img);
          fileNameEl.translate = false;
          fileNameEl.classList.add('notranslate');
          fileNameEl.textContent = file.name;
          clearBtn.style.display = 'inline-flex';
          showToast(`Scene ${scene} に「${file.name}」を設定しました`);
        },
        () => {
          showToast('画像ファイル（PNG / JPEG / WebP / SVG 等）を選択してください');
        }
      );
    };

    uploadBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (files && files.length > 0) {
        loadSceneFile(files[0]);
      }
    });
    clearBtn.addEventListener('click', () => {
      engine.setCustomSceneImage(scene, null);
      fileInput.value = '';
      fileNameEl.translate = true;
      fileNameEl.classList.remove('notranslate');
      fileNameEl.textContent = 'デフォルト';
      clearBtn.style.display = 'none';
      showToast(`Scene ${scene} をデフォルトに戻しました`);
    });
    setupDropZone(slotEl, loadSceneFile);
  };

  setupSceneImageSlot(
    'A',
    sceneASlot,
    sceneAFileName,
    btnUploadSceneA,
    btnClearSceneA,
    inputSceneAImage
  );
  setupSceneImageSlot(
    'B',
    sceneBSlot,
    sceneBFileName,
    btnUploadSceneB,
    btnClearSceneB,
    inputSceneBImage
  );

  // カラーピッカー変更
  const updateColors = () => {
    stateStore.updateColors({
      primaryColor: primaryColorInput.value,
      secondaryColor: secondaryColorInput.value,
      accentColor: accentColorInput.value,
      borderColor: borderColorInput.value,
      glowColor: glowColorInput.value,
    });
    updateActiveColorThemeUI();
    engine.updateOptions(stateStore.getCurrentOptions());
  };

  primaryColorInput.addEventListener('input', updateColors);
  secondaryColorInput.addEventListener('input', updateColors);
  accentColorInput.addEventListener('input', updateColors);
  borderColorInput.addEventListener('input', updateColors);
  glowColorInput.addEventListener('input', updateColors);

  // ランダム配色 & 初期色リセット
  btnRandomColors.addEventListener('click', () => {
    applyColorPalette(generateRandomColorPalette(), null);
  });

  btnResetColors.addEventListener('click', () => {
    stateStore.resetColorsToPresetDefault();
    syncOptionsToUI();
    engine.updateOptions(stateStore.getCurrentOptions());
  });

  // ボーダー幅 & グロー
  inputBorderWidth.addEventListener('input', () => {
    const val = parseInt(inputBorderWidth.value, 10);
    valBorderWidth.textContent = `${val}px`;
    stateStore.updateOption('borderWidth', val);
    engine.updateOptions(stateStore.getCurrentOptions());
  });

  inputHasGlow.addEventListener('change', () => {
    stateStore.updateOption('hasGlow', inputHasGlow.checked);
    glowBlurControlGroup.style.display = inputHasGlow.checked ? 'flex' : 'none';
    engine.updateOptions(stateStore.getCurrentOptions());
  });

  inputGlowBlur.addEventListener('input', () => {
    const val = parseInt(inputGlowBlur.value, 10);
    valGlowBlur.textContent = `${val}px`;
    stateStore.updateOption('glowBlur', val);
    engine.updateOptions(stateStore.getCurrentOptions());
  });

  // 左パネルタブ切り替え
  leftTabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = btn.dataset.leftTab;
      const tab = raw === 'logo' ? 'logo' : raw === 'audio' ? 'audio' : 'animation';
      setLeftTab(tab);
    });
  });

  // 効果音（SE）設定
  const applyAudioEffectPatch = (patch: Partial<AudioEffectOptions>) => {
    const updated = stateStore.updateAudioEffect(patch);
    audioPreviewPlayer.setOptions(updated);
    syncAudioEffectToUI();
  };

  btnAudioModeOff.addEventListener('click', () => {
    applyAudioEffectPatch({ enabled: false });
  });

  btnAudioModeOn.addEventListener('click', () => {
    applyAudioEffectPatch({ enabled: true });
  });

  const loadAudioFile = async (file: File) => {
    try {
      const buffer = await readAudioFile(file);
      applyAudioEffectPatch({ buffer, fileName: file.name, enabled: true });
      showToast(`効果音「${file.name}」を読み込みました (${buffer.duration.toFixed(2)}秒)`);
    } catch (err: any) {
      showToast(err?.message || '音声ファイルの読み込みに失敗しました');
    }
  };

  btnUploadAudio.addEventListener('click', () => inputAudioFile.click());
  inputAudioFile.addEventListener('change', (e) => {
    const files = (e.target as HTMLInputElement).files;
    if (files && files.length > 0) {
      void loadAudioFile(files[0]);
    }
  });
  setupDropZone(audioUploadBox, (file) => {
    void loadAudioFile(file);
  });

  btnClearAudio.addEventListener('click', () => {
    inputAudioFile.value = '';
    applyAudioEffectPatch({ buffer: null, fileName: '' });
    showToast('効果音ファイルを解除しました');
  });

  inputAudioOffset.addEventListener('input', () => {
    applyAudioEffectPatch({ offsetSec: parseFloat(inputAudioOffset.value) });
  });

  btnResetAudioOffset.addEventListener('click', () => {
    applyAudioEffectPatch({ offsetSec: 0 });
  });

  inputAudioVolume.addEventListener('input', () => {
    applyAudioEffectPatch({ volume: parseInt(inputAudioVolume.value, 10) / 100 });
  });

  // ロゴオーバーレイ設定
  const applyLogoOverlayPatch = (patch: Partial<LogoOverlayOptions>) => {
    const updated = stateStore.updateLogoOverlay(patch);
    engine.setLogoOverlay(updated);
    syncLogoOverlayToUI();
  };

  btnLogoModeOff.addEventListener('click', () => {
    applyLogoOverlayPatch({ enabled: false });
  });

  btnLogoModeImage.addEventListener('click', () => {
    applyLogoOverlayPatch({ enabled: true });
  });

  const loadLogoFile = (file: File) => {
    readImageFile(
      file,
      (img) => {
        img.dataset.fileName = file.name;
        applyLogoOverlayPatch({ image: img, enabled: true });
        showToast(`ロゴ画像「${file.name}」を読み込みました`);
      },
      () => {
        showToast('画像ファイル（PNG / JPEG / WebP / SVG 等）を選択してください');
      }
    );
  };

  btnUploadLogo.addEventListener('click', () => inputLogoImage.click());
  inputLogoImage.addEventListener('change', (e) => {
    const files = (e.target as HTMLInputElement).files;
    if (files && files.length > 0) {
      loadLogoFile(files[0]);
    }
  });
  setupDropZone(logoUploadBox, loadLogoFile);

  btnClearLogo.addEventListener('click', () => {
    inputLogoImage.value = '';
    applyLogoOverlayPatch({ image: null });
    showToast('ロゴ画像を解除しました');
  });

  selectLogoAnimation.addEventListener('change', () => {
    applyLogoOverlayPatch({ animation: selectLogoAnimation.value as LogoOverlayAnimation });
  });

  inputLogoTransition.addEventListener('input', () => {
    applyLogoOverlayPatch({ transitionRatio: parseInt(inputLogoTransition.value, 10) / 100 });
  });

  inputLogoScale.addEventListener('input', () => {
    applyLogoOverlayPatch({ scale: parseInt(inputLogoScale.value, 10) / 100 });
  });

  inputLogoOffsetX.addEventListener('input', () => {
    applyLogoOverlayPatch({ offsetX: parseInt(inputLogoOffsetX.value, 10) / 100 });
  });

  inputLogoOffsetY.addEventListener('input', () => {
    applyLogoOverlayPatch({ offsetY: parseInt(inputLogoOffsetY.value, 10) / 100 });
  });

  btnResetLogoPos.addEventListener('click', () => {
    const updated = stateStore.resetLogoOverlayPosition();
    engine.setLogoOverlay(updated);
    syncLogoOverlayToUI();
  });

  inputLogoStart.addEventListener('input', () => {
    applyLogoOverlayPatch({ startProgress: parseInt(inputLogoStart.value, 10) / 100 });
  });

  inputLogoEnd.addEventListener('input', () => {
    applyLogoOverlayPatch({ endProgress: parseInt(inputLogoEnd.value, 10) / 100 });
  });

  inputLogoHasShadow.addEventListener('change', () => {
    applyLogoOverlayPatch({ hasShadow: inputLogoHasShadow.checked });
  });

  logoShadowColorInput.addEventListener('input', () => {
    applyLogoOverlayPatch({ shadowColor: logoShadowColorInput.value });
  });

  inputLogoShadowBlur.addEventListener('input', () => {
    applyLogoOverlayPatch({ shadowBlur: parseInt(inputLogoShadowBlur.value, 10) });
  });

  // 出力設定: 解像度 / FPS / デュレーション
  selectResolution.addEventListener('change', () => {
    const resKey = selectResolution.value as ResolutionPreset;
    const res = RESOLUTIONS[resKey];
    engine.resize(res.width, res.height);
    updateCanvasResBadge();
    updateObsPanel();
  });

  selectFps.addEventListener('change', () => {
    const fps = parseInt(selectFps.value, 10) as 30 | 60;
    const dur = parseFloat(inputDuration.value);
    engine.setConfig(fps, dur);
    updateObsPanel();
  });

  inputDuration.addEventListener('input', () => {
    const dur = parseFloat(inputDuration.value);
    valDuration.textContent = `${dur.toFixed(1)}s`;
    const fps = parseInt(selectFps.value, 10) as 30 | 60;
    engine.setConfig(fps, dur);
    syncAudioEffectToUI();
  });

  inputBitrate.addEventListener('input', () => {
    valBitrate.textContent = `${inputBitrate.value} Mbps`;
  });

  // OBS設定メモコピーボタン
  btnCopyObsConfig.addEventListener('click', () => {
    const resKey = selectResolution.value as ResolutionPreset;
    const res = RESOLUTIONS[resKey];
    const filename = getOutputFilename();

    const configText = [
      '【OBS スティンガー設定値】',
      `- トランジション種別: スティンガー`,
      `- 動画ファイル: ${filename}`,
      `- 出力解像度: ${res.width * 2}×${res.height} (横並び)`,
      `- トラックマットを使用する: チェック (有効)`,
      `- マットレイアウト: 同じファイルを並べて表示（左: 透過映像、右: マスク）`,
    ].join('\n');

    navigator.clipboard.writeText(configText).then(() => {
      showToast('OBS設定パラメータをクリップボードにコピーしました！');
    });
  });

  // OBSガイドのアコーディオン開閉
  guideToggle.addEventListener('click', () => {
    const isHidden = guideContent.style.display === 'none';
    guideContent.style.display = isHidden ? 'block' : 'none';
    guideArrow.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
  });

  // エクスポート実行
  btnStartExport.addEventListener('click', startExport);
  btnCancelExport.addEventListener('click', () => {
    if (exportPipeline) {
      exportPipeline.cancel();
      exportPipeline = null;
    }
    isExporting = false;
    btnStartExport.disabled = false;
    hideExportModal();
  });

  // 設定URLをコピー
  btnShareUrl.addEventListener('click', () => {
    const preset = stateStore.getCurrentPreset();
    const options = stateStore.getCurrentOptions();
    const logoOverlay = stateStore.getLogoOverlay();
    const audioEffect = stateStore.getAudioEffect();
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const shareUrl = buildShareUrl(baseUrl, preset, {
      presetId: stateStore.getCurrentPresetId(),
      options,
      output: getCurrentOutputSettings(),
      logoOverlay,
      audioEffect,
    });
    const includesCustomImage = hasSelectedCustomImage(preset, options, logoOverlay);
    const includesCustomAudio = hasSelectedCustomAudio(audioEffect);

    navigator.clipboard
      .writeText(shareUrl)
      .then(() => {
        if (includesCustomImage && includesCustomAudio) {
          showToast('設定URLをコピーしました（※カスタム画像・音声ファイルはURLに含まれません）');
        } else if (includesCustomImage) {
          showToast('設定URLをコピーしました（※カスタム画像はURLに含まれません）');
        } else if (includesCustomAudio) {
          showToast('設定URLをコピーしました（※音声ファイルはURLに含まれません）');
        } else {
          showToast('設定URLをコピーしました！');
        }
      })
      .catch(() => {
        showToast('URLのコピーに失敗しました');
      });
  });

  // 非対応ブラウザ案内バナーを閉じる
  btnCloseBrowserSupportBanner.addEventListener('click', () => {
    browserSupportBanner.hidden = true;
  });

  // ライセンス・利用条件モーダル
  const openLicenseModal = () => licenseModal.classList.add('show');
  const closeLicenseModal = () => licenseModal.classList.remove('show');
  btnOpenLicense.addEventListener('click', openLicenseModal);
  btnLicenseSummaryLink.addEventListener('click', openLicenseModal);
  btnExportLicenseLink.addEventListener('click', openLicenseModal);
  btnCloseLicense.addEventListener('click', closeLicenseModal);
  licenseModal.addEventListener('click', (e) => {
    if (e.target === licenseModal) {
      closeLicenseModal();
    }
  });
}

// キーボードショートカット
function setupKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    // 入力フォームフォーカス中はスキップ
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    if (e.code === 'Escape' && licenseModal.classList.contains('show')) {
      licenseModal.classList.remove('show');
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      engine.togglePlay();
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      engine.pause();
      engine.stepFrame(-1);
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      engine.pause();
      engine.stepFrame(1);
    } else if (e.code === 'Home') {
      e.preventDefault();
      engine.pause();
      engine.seekToFrame(0);
    } else if (e.code === 'End') {
      e.preventDefault();
      engine.pause();
      engine.seekToFrame(engine.getTotalFrames() - 1);
    }
  });
}

// トースト通知表示
function showToast(message: string) {
  toastMessage.textContent = message;
  toastMessage.classList.add('show');
  setTimeout(() => {
    toastMessage.classList.remove('show');
  }, 2800);
}

// エクスポートモーダルの表示・非表示
function showExportModal() {
  exportModal.classList.add('show');
  exportStatusText.textContent = 'レンダリング準備中...';
  exportFrameProgress.textContent = '';
  exportProgressBar.style.width = '0%';
  exportProgressBar.style.background = '';
  exportProgressBar.style.backgroundColor = '';
  exportPercentText.textContent = '0%';
  exportDetailsBox.textContent = DEFAULT_EXPORT_DETAILS_TEXT;
  exportDetailsBox.style.display = '';
  exportResultArea.style.display = 'none';
  btnDownloadExport.style.display = 'none';
  btnCancelExport.textContent = 'キャンセル';
}

function hideExportModal() {
  exportModal.classList.remove('show');
  if (exportVideoPreview.src) {
    URL.revokeObjectURL(exportVideoPreview.src);
    exportVideoPreview.src = '';
  }
}

// エクスポートのメイン実行
async function startExport() {
  if (isExporting) {
    return;
  }

  isExporting = true;
  btnStartExport.disabled = true;

  engine.pause();
  showExportModal();

  const resKey = selectResolution.value as ResolutionPreset;
  const resolution = RESOLUTIONS[resKey];
  const fps = parseInt(selectFps.value, 10) as 30 | 60;
  const durationSec = parseFloat(inputDuration.value);
  const bitrateMbps = parseInt(inputBitrate.value, 10);

  const exportConfig: ExportConfig = {
    resolutionKey: resKey,
    resolution,
    fps,
    durationSec,
    bitrateMbps,
  };

  const pipeline = new VideoExportPipeline();
  exportPipeline = pipeline;

  let lastStatusMessage = '';

  try {
    const result = await pipeline.exportVideo(
      stateStore.getCurrentPreset(),
      stateStore.getCurrentOptions(),
      exportConfig,
      (ev) => {
        if (exportPipeline !== pipeline) {
          return;
        }
        if (ev.statusMessage !== lastStatusMessage) {
          lastStatusMessage = ev.statusMessage;
          exportStatusText.textContent = ev.statusMessage;
        }
        exportFrameProgress.textContent =
          ev.stage === 'encoding' && ev.currentFrame > 0
            ? `(${ev.currentFrame}/${ev.totalFrames})`
            : '';
        exportPercentText.textContent = `${ev.progressPercent}%`;
        exportProgressBar.style.width = `${ev.progressPercent}%`;
      },
      stateStore.getLogoOverlay(),
      stateStore.getAudioEffect()
    );

    if (exportPipeline !== pipeline) {
      return;
    }

    // 成功処理
    exportStatusText.textContent = '書き出し完了！';
    exportFrameProgress.textContent = '';
    exportPercentText.textContent = '100%';
    exportProgressBar.style.width = '100%';
    exportDetailsBox.style.display = 'none';

    // プレビュービデオとダウンロードボタンの設定
    exportVideoPreview.src = result.downloadUrl;
    exportVideoPreview.play().catch(() => {});
    exportResultArea.style.display = 'flex';

    lastExportedFilename = result.filename;
    updateObsPanel(true);

    const sizeMb = (result.filesizeBytes / (1024 * 1024)).toFixed(2);
    exportResultFileName.textContent = result.filename;
    exportResultFileMeta.textContent = `${sizeMb} MB (${result.width}×${result.height}, ${result.fps}fps)`;
    exportResultLayoutInfo.textContent = result.hasAudio
      ? '形式: 横並びトラックマット (WebM / 音声あり)'
      : '形式: 横並びトラックマット (WebM)';

    btnDownloadExport.href = result.downloadUrl;
    btnDownloadExport.download = result.filename;
    btnDownloadExport.style.display = 'inline-flex';
    btnCancelExport.textContent = '閉じる';

    // 完了祝賀演出
    confetti({
      particleCount: 60,
      spread: 70,
      origin: { y: 0.6 },
    });
  } catch (err: any) {
    if (exportPipeline !== pipeline) {
      return;
    }
    exportStatusText.textContent = 'エラーが発生しました';
    exportFrameProgress.textContent = '';
    exportDetailsBox.textContent = `エラー: ${err.message || err}`;
    exportDetailsBox.style.display = 'block';
    exportProgressBar.style.background = '#ef4444';
  } finally {
    if (exportPipeline === pipeline) {
      exportPipeline = null;
      isExporting = false;
      btnStartExport.disabled = false;
    }
  }
}

// 起動
init();
