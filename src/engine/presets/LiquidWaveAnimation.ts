import { BasePresetOptions, PresetPlugin } from '../../types';
import { clamp01, easeInOutCubic } from '../utils/easing';

export type LiquidWaveDirection =
  'left-to-right' | 'right-to-left' | 'bottom-to-top' | 'top-to-bottom';

export interface LiquidWavePresetOptions extends BasePresetOptions {
  direction: LiquidWaveDirection;
  waveAmplitude: number;
  waveFrequency: number;
  bandWidth: number;
  layerCount: number;
}

export const defaultLiquidWaveOptions: LiquidWavePresetOptions = {
  primaryColor: '#06b6d4', // アクアシアン
  secondaryColor: '#3b82f6', // ビビッドオーシャンブルー
  accentColor: '#f472b6', // コーラルピンク
  borderColor: '#ffffff', // フォームハイライト
  borderWidth: 4,
  hasGlow: true,
  glowColor: '#22d3ee',
  glowBlur: 20,
  direction: 'left-to-right',
  waveAmplitude: 70,
  waveFrequency: 2,
  bandWidth: 240,
  layerCount: 3,
};

const WAVE_STEPS = 64;
/**
 * 進行に伴って波がうねる総位相量 (rad)。
 * 最大振幅・最小帯幅・縦型短辺移動でも進行速度が波の位相後退を上回り、
 * renderMatte の白領域が厳密に単調非減少となる範囲に収めている。
 */
const PHASE_SWEEP = Math.PI * 2.4;

interface LiquidWaveGeometry {
  resScale: number;
  axisLen: number;
  crossLen: number;
  amp: number;
  bandW: number;
  borderMargin: number;
  glowMargin: number;
  maxReach: number;
  startU: number;
  endU: number;
  span: number;
}

interface WaveLayerConfig {
  offsetU: number;
  halfW: number;
  phaseOffset: number;
  ampScale: number;
  thicknessModRatio: number;
  alpha: number;
  fillStyle: string | CanvasGradient;
  isMain: boolean;
}

function computeLiquidWaveGeometry(
  width: number,
  height: number,
  options: LiquidWavePresetOptions
): LiquidWaveGeometry {
  const resScale = Math.min(width, height) / 1080;
  const isHorizontal =
    options.direction === 'left-to-right' || options.direction === 'right-to-left';
  const axisLen = isHorizontal ? width : height;
  const crossLen = isHorizontal ? height : width;

  const amp = options.waveAmplitude * resScale;
  const bandW = options.bandWidth * resScale;
  const glowMargin = options.hasGlow ? (options.glowBlur || 20) * resScale * 2 : 0;
  const borderMargin = (options.borderWidth || 0) * resScale * 2;

  // 全レイヤーの端・ボーダー・グローを含めて画面外から完全に進入/退出できる最大到達距離
  const maxReach = bandW * 0.95 + amp + borderMargin + glowMargin + 40 * resScale;
  const startU = -maxReach;
  const endU = axisLen + maxReach;
  const span = endU - startU;

  return {
    resScale,
    axisLen,
    crossLen,
    amp,
    bandW,
    borderMargin,
    glowMargin,
    maxReach,
    startU,
    endU,
    span,
  };
}

/**
 * 進行軸座標 u と直交軸座標 v を、指定方向に応じたキャンバス座標 (x, y) へ変換する
 */
function mapPoint(
  u: number,
  v: number,
  width: number,
  height: number,
  direction: LiquidWaveDirection
): [number, number] {
  switch (direction) {
    case 'left-to-right':
      return [u, v];
    case 'right-to-left':
      return [width - u, v];
    case 'bottom-to-top':
      return [v, height - u];
    case 'top-to-bottom':
      return [v, u];
  }
}

/**
 * 基本波＋第2高調波を合成した有機的な波オフセット（常に |offset| <= amplitude）
 */
function waveOffset(vNorm: number, phase: number, amplitude: number, frequency: number): number {
  return (
    amplitude *
    (0.72 * Math.sin(vNorm * Math.PI * 2 * frequency + phase) +
      0.28 * Math.sin(vNorm * Math.PI * 4 * frequency - phase * 1.4 + 0.8))
  );
}

/**
 * 指定レイヤーの前面エッジ・後面エッジの u 座標を算出する
 */
function sampleLayerEdges(
  vNorm: number,
  centerU: number,
  mainPhase: number,
  amp: number,
  frequency: number,
  layer: WaveLayerConfig
): { frontU: number; backU: number } {
  const layerPhase = mainPhase + layer.phaseOffset;
  const baseU =
    centerU + layer.offsetU + waveOffset(vNorm, layerPhase, amp * layer.ampScale, frequency);
  const modAmp = layer.halfW * layer.thicknessModRatio;
  const frontMod =
    modAmp * Math.sin(vNorm * Math.PI * 3 * frequency - mainPhase * 0.8 + layer.phaseOffset);
  const backMod =
    modAmp * Math.sin(vNorm * Math.PI * 3 * frequency + mainPhase * 0.9 + layer.phaseOffset + 1.7);

  return {
    frontU: baseU + layer.halfW + frontMod,
    backU: baseU - layer.halfW + backMod,
  };
}

export const LiquidWaveAnimationPlugin: PresetPlugin<LiquidWavePresetOptions> = {
  id: 'liquid-wave',
  name: 'LIQUID WAVE (リキッドウェーブ)',
  category: 'seamless-wipe',
  description:
    'うねる複数の波帯レイヤーが滑らかに画面を横切り、通過領域をシームレスに次シーンへ切り替える曲線ワイプトランジション。',
  defaultOptions: defaultLiquidWaveOptions,
  params: [
    {
      key: 'direction',
      type: 'select',
      label: '進行方向',
      options: [
        { value: 'left-to-right', label: '左 → 右' },
        { value: 'right-to-left', label: '右 → 左' },
        { value: 'bottom-to-top', label: '下 → 上' },
        { value: 'top-to-bottom', label: '上 → 下' },
      ],
    },
    {
      key: 'waveAmplitude',
      type: 'range',
      label: '波のうねり',
      min: 20,
      max: 160,
      step: 10,
      unit: 'px',
    },
    {
      key: 'waveFrequency',
      type: 'range',
      label: '波の数',
      min: 1,
      max: 4,
      step: 0.5,
    },
    {
      key: 'bandWidth',
      type: 'range',
      label: '波帯の幅',
      min: 120,
      max: 420,
      step: 20,
      unit: 'px',
    },
    {
      key: 'layerCount',
      type: 'range',
      label: '波レイヤー数',
      min: 1,
      max: 3,
      step: 1,
    },
  ],

  render(ctx, progress, _frameIndex, _totalFrames, width, height, options) {
    ctx.clearRect(0, 0, width, height);

    if (progress <= 0 || progress >= 1) {
      return;
    }

    const geom = computeLiquidWaveGeometry(width, height, options);
    const easedP = easeInOutCubic(clamp01(progress));
    const centerU = geom.startU + geom.span * easedP;
    const mainPhase = easedP * PHASE_SWEEP;
    const layerCount = Math.max(1, Math.min(3, Math.round(options.layerCount)));

    const overshoot = 24 * geom.resScale;
    const vStart = -overshoot;
    const vEnd = geom.crossLen + overshoot;

    // メイン波帯の進行方向グラデーション（全4方向に対応）
    const gradSpan = geom.bandW * 0.55 + geom.amp * 0.35;
    const [gx1, gy1] = mapPoint(
      centerU - gradSpan,
      geom.crossLen * 0.5,
      width,
      height,
      options.direction
    );
    const [gx2, gy2] = mapPoint(
      centerU + gradSpan,
      geom.crossLen * 0.5,
      width,
      height,
      options.direction
    );
    const mainGrad = ctx.createLinearGradient(gx1, gy1, gx2, gy2);
    if (layerCount === 1) {
      mainGrad.addColorStop(0, options.secondaryColor);
      mainGrad.addColorStop(0.5, options.primaryColor);
      mainGrad.addColorStop(1, options.accentColor);
    } else if (layerCount === 2) {
      mainGrad.addColorStop(0, options.secondaryColor);
      mainGrad.addColorStop(0.42, options.primaryColor);
      mainGrad.addColorStop(1, options.primaryColor);
    } else {
      mainGrad.addColorStop(0, options.secondaryColor);
      mainGrad.addColorStop(0.35, options.primaryColor);
      mainGrad.addColorStop(0.85, options.primaryColor);
      mainGrad.addColorStop(1, options.accentColor);
    }

    const layers: WaveLayerConfig[] = [];

    if (layerCount >= 2) {
      // 先行レイヤー（進行方向前方）
      layers.push({
        offsetU: geom.bandW * 0.3,
        halfW: geom.bandW * 0.34,
        phaseOffset: 0.55,
        ampScale: 0.94,
        thicknessModRatio: 0.18,
        alpha: 0.86,
        fillStyle: options.accentColor,
        isMain: false,
      });
    }

    if (layerCount >= 3) {
      // 後続レイヤー（通過側）
      layers.push({
        offsetU: -geom.bandW * 0.3,
        halfW: geom.bandW * 0.36,
        phaseOffset: -0.65,
        ampScale: 0.96,
        thicknessModRatio: 0.18,
        alpha: 0.88,
        fillStyle: options.secondaryColor,
        isMain: false,
      });
    }

    // メインレイヤー（最前面・不透明でマット境界線を確実に隠蔽）
    const mainLayer: WaveLayerConfig = {
      offsetU: 0,
      halfW: geom.bandW * 0.5,
      phaseOffset: 0,
      ampScale: 1,
      thicknessModRatio: 0.16,
      alpha: 1,
      fillStyle: mainGrad,
      isMain: true,
    };
    layers.push(mainLayer);

    ctx.save();

    const mainFrontPoints: Array<[number, number]> = [];
    const mainBackPoints: Array<[number, number]> = [];
    const mainSheenPoints: Array<[number, number]> = [];

    for (const layer of layers) {
      const frontPts: Array<[number, number]> = [];
      const backPts: Array<[number, number]> = [];

      for (let i = 0; i <= WAVE_STEPS; i++) {
        const t = i / WAVE_STEPS;
        const v = vStart + (vEnd - vStart) * t;
        const vNorm = v / geom.crossLen;
        const { frontU, backU } = sampleLayerEdges(
          vNorm,
          centerU,
          mainPhase,
          geom.amp,
          options.waveFrequency,
          layer
        );
        const frontPt = mapPoint(frontU, v, width, height, options.direction);
        const backPt = mapPoint(backU, v, width, height, options.direction);
        frontPts.push(frontPt);
        backPts.push(backPt);

        if (layer.isMain) {
          mainFrontPoints.push(frontPt);
          mainBackPoints.push(backPt);
          const sheenU = frontU - geom.bandW * 0.14;
          mainSheenPoints.push(mapPoint(sheenU, v, width, height, options.direction));
        }
      }

      ctx.beginPath();
      ctx.moveTo(frontPts[0][0], frontPts[0][1]);
      for (let i = 1; i <= WAVE_STEPS; i++) {
        ctx.lineTo(frontPts[i][0], frontPts[i][1]);
      }
      for (let i = WAVE_STEPS; i >= 0; i--) {
        ctx.lineTo(backPts[i][0], backPts[i][1]);
      }
      ctx.closePath();

      ctx.globalAlpha = layer.alpha;
      if (layer.isMain && options.hasGlow) {
        ctx.shadowColor = options.glowColor || options.primaryColor;
        ctx.shadowBlur = (options.glowBlur || 20) * geom.resScale;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fillStyle = layer.fillStyle;
      ctx.fill();
    }

    // メイン波帯の内側グロス・ハイライト曲線
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, 3 * geom.resScale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(mainSheenPoints[0][0], mainSheenPoints[0][1]);
    for (let i = 1; i <= WAVE_STEPS; i++) {
      ctx.lineTo(mainSheenPoints[i][0], mainSheenPoints[i][1]);
    }
    ctx.stroke();

    // メイン波帯の前面クレスト発光ライン & 後面サブエッジ
    if (options.borderWidth > 0) {
      const borderColor = options.borderColor || '#ffffff';

      // 後面の繊細なエッジライン
      ctx.globalAlpha = 0.45;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = Math.max(0.5, options.borderWidth * 0.5 * geom.resScale);
      ctx.beginPath();
      ctx.moveTo(mainBackPoints[0][0], mainBackPoints[0][1]);
      for (let i = 1; i <= WAVE_STEPS; i++) {
        ctx.lineTo(mainBackPoints[i][0], mainBackPoints[i][1]);
      }
      ctx.stroke();

      // 前面の鮮明なクレストライン（グロー付き）
      ctx.globalAlpha = 1;
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = Math.max(0.5, options.borderWidth * geom.resScale);
      if (options.hasGlow) {
        ctx.shadowColor = options.glowColor || options.primaryColor;
        ctx.shadowBlur = (options.glowBlur || 20) * geom.resScale;
      }
      ctx.beginPath();
      ctx.moveTo(mainFrontPoints[0][0], mainFrontPoints[0][1]);
      for (let i = 1; i <= WAVE_STEPS; i++) {
        ctx.lineTo(mainFrontPoints[i][0], mainFrontPoints[i][1]);
      }
      ctx.stroke();
    }

    ctx.restore();
  },

  /**
   * OBS トラックマット用マスク描画
   * 未通過領域は黒 (#000000 = Scene A)、メイン波帯の中心線より通過済みの領域を白 (#ffffff = Scene B) で塗る
   */
  renderMatte(ctx, progress, _frameIndex, _totalFrames, width, height, options) {
    ctx.save();

    if (progress <= 0) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return;
    }

    if (progress >= 1) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return;
    }

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    const geom = computeLiquidWaveGeometry(width, height, options);
    const easedP = easeInOutCubic(clamp01(progress));
    const centerU = geom.startU + geom.span * easedP;
    const mainPhase = easedP * PHASE_SWEEP;

    const backBoundU = -geom.maxReach - geom.amp - 40 * geom.resScale;
    const overshoot = 24 * geom.resScale;
    const vStart = -overshoot;
    const vEnd = geom.crossLen + overshoot;

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();

    const [startX, startY] = mapPoint(backBoundU, vStart, width, height, options.direction);
    ctx.moveTo(startX, startY);

    for (let i = 0; i <= WAVE_STEPS; i++) {
      const t = i / WAVE_STEPS;
      const v = vStart + (vEnd - vStart) * t;
      const vNorm = v / geom.crossLen;
      const u = centerU + waveOffset(vNorm, mainPhase, geom.amp, options.waveFrequency);
      const [px, py] = mapPoint(u, v, width, height, options.direction);
      ctx.lineTo(px, py);
    }

    const [endX, endY] = mapPoint(backBoundU, vEnd, width, height, options.direction);
    ctx.lineTo(endX, endY);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  },
};
