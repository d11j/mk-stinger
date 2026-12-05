import { BasePresetOptions, PresetPlugin } from '../../types';
import { clamp01 } from '../utils/easing';

export type IrisShape = 'circle' | 'star' | 'heart' | 'diamond' | 'hexagon';

export interface IrisWipePresetOptions extends BasePresetOptions {
  shape: IrisShape;
  holdDuration: number;
  layerCount: number;
  rotationEffect: boolean;
}

export const defaultIrisWipeOptions: IrisWipePresetOptions = {
  primaryColor: '#1e1b4b', // ディープロイヤルインディゴ（メイン背景）
  secondaryColor: '#4f46e5', // インディゴ（中間リング）
  accentColor: '#ec4899', // ビビッドピンク（最内先行リング）
  borderColor: '#38bdf8', // スカイシアン（発光エッジ）
  borderWidth: 4,
  hasGlow: true,
  glowColor: '#a855f7', // バイオレットグロー
  glowBlur: 22,
  shape: 'circle',
  holdDuration: 0.25,
  layerCount: 3,
  rotationEffect: true,
};

const SHAPE_SAFETY_MULTIPLIER: Record<IrisShape, number> = {
  circle: 1.12,
  hexagon: 1.3,
  diamond: 1.55,
  star: 2.6,
  heart: 2.3,
};

function getPhaseBounds(holdDuration: number): { closeEnd: number; holdEnd: number } {
  const hold = Math.max(0.1, Math.min(0.6, holdDuration));
  const closeEnd = (1 - hold) / 2;
  const holdEnd = 1 - closeEnd;
  return { closeEnd, holdEnd };
}

function getLayerColors(options: IrisWipePresetOptions, layerCount: number): string[] {
  if (layerCount <= 1) {
    return [options.primaryColor];
  }
  if (layerCount === 2) {
    return [options.accentColor, options.primaryColor];
  }
  return [options.accentColor, options.secondaryColor, options.primaryColor];
}

function easeOutQuad(x: number): number {
  const t = clamp01(x);
  return 1 - (1 - t) * (1 - t);
}

function easeInQuad(x: number): number {
  const t = clamp01(x);
  return t * t;
}

/**
 * 各レイヤーの閉鎖率を算出 (0.0 = 全開/画面外, 1.0 = 完全閉鎖/穴半径0)
 * 先行層 (layerFromFront が大きい層) ほど早く閉じて遅く開くため、
 * 常に R_accent <= R_secondary <= R_primary の同心リングが形成される。
 */
function computeLayerProgress(
  progress: number,
  closeEnd: number,
  holdEnd: number,
  layerFromFront: number
): number {
  if (progress <= 0 || progress >= 1) {
    return 0;
  }

  if (progress < closeEnd) {
    const layerCloseEnd = Math.max(0.001, closeEnd * (1 - layerFromFront * 0.14));
    const rawT = clamp01(progress / layerCloseEnd);
    return easeOutQuad(rawT);
  }

  if (progress <= holdEnd) {
    return 1;
  }

  const openSpan = Math.max(0.001, 1 - holdEnd);
  const layerDelay = openSpan * layerFromFront * 0.12;
  const layerOpenDuration = Math.max(0.001, openSpan - layerDelay);
  const rawOutT = clamp01((progress - holdEnd - layerDelay) / layerOpenDuration);
  return 1 - easeInQuad(rawOutT);
}

/**
 * 回転エフェクトの角度を算出（全レイヤー共通角度で同心リングの重なり破綻を防止）
 * クローズ: -0.35π -> 0, ホールド: 0, オープン: 0 -> +0.35π
 */
function computePhaseRotation(
  progress: number,
  closeEnd: number,
  holdEnd: number,
  enabled: boolean
): number {
  if (!enabled || progress <= 0 || progress >= 1) {
    return 0;
  }

  if (progress < closeEnd) {
    const closeP = easeOutQuad(progress / Math.max(0.001, closeEnd));
    return -0.35 * Math.PI * (1 - closeP);
  }

  if (progress <= holdEnd) {
    return 0;
  }

  const openSpan = Math.max(0.001, 1 - holdEnd);
  const openP = 1 - easeInQuad((progress - holdEnd) / openSpan);
  return 0.35 * Math.PI * (1 - openP);
}

/**
 * ローカル座標 (lx, ly) を (cx, cy) 中心・rotation 回転でキャンバス座標に変換し、
 * 指定形状の閉じたサブパスを現在のパスへ追加する。
 */
function addShapeSubpath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: IrisShape,
  cx: number,
  cy: number,
  radius: number,
  rotation: number
): void {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const toX = (lx: number, ly: number) => cx + lx * cos - ly * sin;
  const toY = (lx: number, ly: number) => cy + lx * sin + ly * cos;

  switch (shape) {
    case 'star': {
      const innerR = radius * 0.44;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? radius : innerR;
        const angle = (i * Math.PI) / 5 - Math.PI / 2;
        const px = toX(Math.cos(angle) * r, Math.sin(angle) * r);
        const py = toY(Math.cos(angle) * r, Math.sin(angle) * r);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }

    case 'heart': {
      // 原点 (0, 0) に対して上下対称に配置され、内接円半径 0.52*r を確保するハート曲線
      const r = radius;
      ctx.moveTo(toX(0, -0.52 * r), toY(0, -0.52 * r));
      ctx.bezierCurveTo(
        toX(0.48 * r, -1.18 * r),
        toY(0.48 * r, -1.18 * r),
        toX(1.28 * r, -0.68 * r),
        toY(1.28 * r, -0.68 * r),
        toX(0.96 * r, 0.04 * r),
        toY(0.96 * r, 0.04 * r)
      );
      ctx.bezierCurveTo(
        toX(0.75 * r, 0.51 * r),
        toY(0.75 * r, 0.51 * r),
        toX(0.3 * r, 0.78 * r),
        toY(0.3 * r, 0.78 * r),
        toX(0, 0.96 * r),
        toY(0, 0.96 * r)
      );
      ctx.bezierCurveTo(
        toX(-0.3 * r, 0.78 * r),
        toY(-0.3 * r, 0.78 * r),
        toX(-0.75 * r, 0.51 * r),
        toY(-0.75 * r, 0.51 * r),
        toX(-0.96 * r, 0.04 * r),
        toY(-0.96 * r, 0.04 * r)
      );
      ctx.bezierCurveTo(
        toX(-1.28 * r, -0.68 * r),
        toY(-1.28 * r, -0.68 * r),
        toX(-0.48 * r, -1.18 * r),
        toY(-0.48 * r, -1.18 * r),
        toX(0, -0.52 * r),
        toY(0, -0.52 * r)
      );
      ctx.closePath();
      break;
    }

    case 'diamond': {
      ctx.moveTo(toX(0, -radius), toY(0, -radius));
      ctx.lineTo(toX(radius, 0), toY(radius, 0));
      ctx.lineTo(toX(0, radius), toY(0, radius));
      ctx.lineTo(toX(-radius, 0), toY(-radius, 0));
      ctx.closePath();
      break;
    }

    case 'hexagon': {
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3 - Math.PI / 2;
        const px = toX(Math.cos(angle) * radius, Math.sin(angle) * radius);
        const py = toY(Math.cos(angle) * radius, Math.sin(angle) * radius);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }

    case 'circle':
    default: {
      ctx.moveTo(cx + radius, cy);
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
  }
}

function drawInvertedMaskLayer(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  shape: IrisShape,
  cx: number,
  cy: number,
  holeRadius: number,
  rotation: number,
  fillStyle: string | CanvasGradient
): void {
  ctx.fillStyle = fillStyle;
  if (holeRadius <= 0.5) {
    ctx.fillRect(0, 0, width, height);
    return;
  }

  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  addShapeSubpath(ctx, shape, cx, cy, holeRadius, rotation);
  ctx.fill('evenodd');
}

function drawInnerEdgeStroke(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: IrisShape,
  cx: number,
  cy: number,
  holeRadius: number,
  rotation: number,
  options: IrisWipePresetOptions,
  resScale: number
): void {
  const hasBorder = options.borderWidth > 0;
  const hasGlow = options.hasGlow && options.glowBlur > 0;
  if (holeRadius <= 0.5 || (!hasBorder && !hasGlow)) {
    return;
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (hasBorder) {
    ctx.strokeStyle = options.borderColor;
    ctx.lineWidth = options.borderWidth * resScale;
  } else {
    ctx.strokeStyle = options.glowColor;
    ctx.lineWidth = Math.max(1, 1.5 * resScale);
  }

  if (hasGlow) {
    ctx.shadowColor = options.glowColor;
    ctx.shadowBlur = options.glowBlur * resScale;
  }

  ctx.beginPath();
  addShapeSubpath(ctx, shape, cx, cy, holeRadius, rotation);
  ctx.stroke();
  ctx.restore();
}

export const IrisWipeAnimationPlugin: PresetPlugin<IrisWipePresetOptions> = {
  id: 'iris-wipe',
  name: 'IRIS WIPE (アイリスワイプ)',
  category: 'simple-logo',
  description:
    '円や星・ハートなどの型抜きが外側から中心へ閉じてホールドし、ロゴ演出後にパッと開くアニメ・ゲーム定番のアイリストランジション。',
  defaultOptions: defaultIrisWipeOptions,
  params: [
    {
      key: 'shape',
      type: 'select',
      label: '型抜き形状',
      options: [
        { value: 'circle', label: '● サークル' },
        { value: 'star', label: '★ スター' },
        { value: 'heart', label: '♥ ハート' },
        { value: 'diamond', label: '◆ ダイヤ' },
        { value: 'hexagon', label: '⬡ ヘキサゴン' },
      ],
    },
    {
      key: 'holdDuration',
      type: 'range',
      label: 'ホールド時間',
      min: 0.1,
      max: 0.6,
      step: 0.05,
      format: 'percent',
    },
    {
      key: 'layerCount',
      type: 'range',
      label: 'レイヤー枚数',
      min: 1,
      max: 3,
      step: 1,
    },
    {
      key: 'rotationEffect',
      type: 'boolean',
      label: '回転エフェクト',
    },
  ],

  render(ctx, progress, _frameIndex, _totalFrames, width, height, options) {
    ctx.clearRect(0, 0, width, height);

    if (progress <= 0 || progress >= 1) {
      return;
    }

    const { closeEnd, holdEnd } = getPhaseBounds(options.holdDuration);
    const resScale = Math.min(width, height) / 1080;
    const cx = width / 2;
    const cy = height / 2;
    const halfDiag = Math.hypot(cx, cy);

    const shape: IrisShape = options.shape in SHAPE_SAFETY_MULTIPLIER ? options.shape : 'circle';
    const safetyMultiplier = SHAPE_SAFETY_MULTIPLIER[shape];
    const edgeMargin =
      (options.borderWidth + (options.hasGlow ? options.glowBlur : 0)) * resScale + 24 * resScale;
    const maxRadius = (halfDiag + edgeMargin) * safetyMultiplier;

    const layerCount = Math.max(1, Math.min(3, Math.round(options.layerCount)));
    const colors = getLayerColors(options, layerCount);
    const rotation = computePhaseRotation(progress, closeEnd, holdEnd, options.rotationEffect);
    const isHoldPhase = progress >= closeEnd && progress <= holdEnd;

    let innermostOpenRadius = 0;

    // 先行層 (accent -> secondary) からメイン背景層 (primary) の順に描画し、
    // 中心の透明穴を囲む多層リングを構成する
    for (let i = 0; i < layerCount; i++) {
      const layerFromFront = layerCount - 1 - i;
      const isMainLayer = layerFromFront === 0;

      // ホールド中はメイン層が全画面を 100% 不透明で覆うため、先行層はスキップ
      if (isHoldPhase && !isMainLayer) {
        continue;
      }

      const pLayer = computeLayerProgress(progress, closeEnd, holdEnd, layerFromFront);
      if (pLayer <= 0.0005) {
        continue;
      }

      const holeRadius = maxRadius * (1 - pLayer);

      // 発光ボーダーは常に最内層 (i === 0) の透明穴エッジのみを対象とする
      // （先行層閉鎖後に外側レイヤーへボーダーが瞬間移動するのを防止）
      if (i === 0 && holeRadius > 0.5) {
        innermostOpenRadius = holeRadius;
      }

      ctx.save();
      drawInvertedMaskLayer(ctx, width, height, shape, cx, cy, holeRadius, rotation, colors[i]);

      // メイン背景層に微細な放射グラデーションを重ね、ロゴ演出用の奥行きを付与
      if (isMainLayer) {
        const shadeGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, halfDiag);
        shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
        shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
        drawInvertedMaskLayer(ctx, width, height, shape, cx, cy, holeRadius, rotation, shadeGrad);
      }

      ctx.restore();
    }

    // 最内の開いている型抜きエッジに発光ボーダーを描画（ホールド中は非表示）
    if (innermostOpenRadius > 0.5) {
      drawInnerEdgeStroke(ctx, shape, cx, cy, innermostOpenRadius, rotation, options, resScale);
    }
  },

  renderMatte(ctx, progress, _frameIndex, _totalFrames, width, height, _options) {
    // ホールド区間 [closeEnd, holdEnd] は常に progress = 0.5 を中心に全画面を不透明に覆うため、
    // progress >= 0.5 で Scene B (白) へクリーンに切り替える
    // ※ 配信切替テスト (destination-in) で Scene A を透過保持するため #000000 は塗らない
    if (progress >= 0.5) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
  },
};
