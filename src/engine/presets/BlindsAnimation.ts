import { BasePresetOptions, PresetPlugin } from '../../types';
import { clamp01, easeInOutCubic } from '../utils/easing';

export type BlindsOrientation = 'vertical' | 'horizontal' | 'diagonal';

export interface BlindsPresetOptions extends BasePresetOptions {
  orientation: BlindsOrientation;
  slatCount: number;
  staggerDelay: number;
  holdDuration: number;
}

export const defaultBlindsOptions: BlindsPresetOptions = {
  primaryColor: '#1e293b', // スタジオスレートネイビー
  secondaryColor: '#334155', // クールスレート
  accentColor: '#f59e0b', // ブロードキャストアンバーゴールド
  borderColor: '#fbbf24', // ウォームゴールドエッジ
  borderWidth: 3,
  hasGlow: true,
  glowColor: '#f59e0b',
  glowBlur: 14,
  orientation: 'vertical',
  slatCount: 8,
  staggerDelay: 0.3,
  holdDuration: 0.15,
};

const DIAGONAL_ANGLE_RAD = (-28 * Math.PI) / 180;

interface BlindsLayout {
  orientation: BlindsOrientation;
  count: number;
  startU: number;
  span: number;
  slotSize: number;
  startV: number;
  perpLen: number;
}

interface ActiveSlatState {
  index: number;
  coverage: number;
  isClosed: boolean;
  slotStart: number;
  u0: number;
  u1: number;
  thickness: number;
}

function getBlindsLayout(
  orientation: BlindsOrientation,
  width: number,
  height: number,
  count: number
): BlindsLayout {
  if (orientation === 'horizontal') {
    return {
      orientation: 'horizontal',
      count,
      startU: 0,
      span: height,
      slotSize: height / count,
      startV: 0,
      perpLen: width,
    };
  }

  if (orientation === 'diagonal') {
    const absCos = Math.abs(Math.cos(DIAGONAL_ANGLE_RAD));
    const absSin = Math.abs(Math.sin(DIAGONAL_ANGLE_RAD));
    const diagSpan = width * absCos + height * absSin;
    const perpLen = width * absSin + height * absCos + 8;
    return {
      orientation: 'diagonal',
      count,
      startU: -diagSpan / 2,
      span: diagSpan,
      slotSize: diagSpan / count,
      startV: -perpLen / 2,
      perpLen,
    };
  }

  return {
    orientation: 'vertical',
    count,
    startU: 0,
    span: width,
    slotSize: width / count,
    startV: 0,
    perpLen: height,
  };
}

function getSlatLocalT(progress: number, index: number, count: number, stagger: number): number {
  const idxNorm = count > 1 ? index / (count - 1) : 0;
  const slatSpan = 1 - stagger;
  const slatStart = idxNorm * stagger;
  return (progress - slatStart) / slatSpan;
}

function computeSlatCoverage(localT: number, hold: number): number {
  if (localT <= 0 || localT >= 1) {
    return 0;
  }

  const closeEnd = (1 - hold) / 2;
  const holdEnd = 1 - closeEnd;

  if (localT < closeEnd) {
    return easeInOutCubic(localT / closeEnd);
  }

  if (localT <= holdEnd) {
    return 1;
  }

  return 1 - easeInOutCubic((localT - holdEnd) / (1 - holdEnd));
}

function fillUVRect(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  isHorizontal: boolean,
  u: number,
  v: number,
  du: number,
  dv: number
): void {
  if (isHorizontal) {
    ctx.fillRect(v, u, dv, du);
  } else {
    ctx.fillRect(u, v, du, dv);
  }
}

function createUGradient(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  isHorizontal: boolean,
  u0: number,
  u1: number
): CanvasGradient {
  return isHorizontal
    ? ctx.createLinearGradient(0, u0, 0, u1)
    : ctx.createLinearGradient(u0, 0, u1, 0);
}

function strokeVLine(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  isHorizontal: boolean,
  u: number,
  vStart: number,
  vEnd: number
): void {
  ctx.beginPath();
  if (isHorizontal) {
    ctx.moveTo(vStart, u);
    ctx.lineTo(vEnd, u);
  } else {
    ctx.moveTo(u, vStart);
    ctx.lineTo(u, vEnd);
  }
  ctx.stroke();
}

export const BlindsAnimationPlugin: PresetPlugin<BlindsPresetOptions> = {
  id: 'blinds',
  name: 'BLINDS (ブラインド)',
  category: 'full-cover',
  description:
    '縦・横・斜めのスリット羽根がウェーブ状に開閉して画面を切り替える、番組・テック系配信向けのスタイリッシュなブラインドトランジション。',
  defaultOptions: defaultBlindsOptions,
  params: [
    {
      key: 'orientation',
      type: 'select',
      label: 'スリット方向',
      options: [
        { value: 'vertical', label: '縦スリット' },
        { value: 'horizontal', label: '横スリット' },
        { value: 'diagonal', label: '斜めスリット' },
      ],
    },
    {
      key: 'slatCount',
      type: 'range',
      label: '分割数',
      min: 4,
      max: 16,
      step: 1,
    },
    {
      key: 'staggerDelay',
      type: 'range',
      label: 'ウェーブ遅延',
      min: 0,
      max: 0.6,
      step: 0.05,
      format: 'percent',
    },
    {
      key: 'holdDuration',
      type: 'range',
      label: 'ホールド時間',
      min: 0.05,
      max: 0.4,
      step: 0.05,
      format: 'percent',
    },
  ],

  render(ctx, progress, _frameIndex, _totalFrames, width, height, options) {
    ctx.clearRect(0, 0, width, height);

    if (progress <= 0 || progress >= 1) {
      return;
    }

    const count = Math.max(2, Math.round(options.slatCount));
    const stagger = Math.max(0, Math.min(0.6, options.staggerDelay));
    const hold = Math.max(0.05, Math.min(0.4, options.holdDuration));
    const resScale = Math.min(width, height) / 1080;

    const layout = getBlindsLayout(options.orientation, width, height, count);
    const isHorizontal = layout.orientation === 'horizontal';
    const closedOverlap = Math.max(2, 2.5 * resScale);

    const activeSlats: ActiveSlatState[] = [];
    for (let i = 0; i < count; i++) {
      const localT = getSlatLocalT(progress, i, count, stagger);
      const coverage = computeSlatCoverage(localT, hold);
      if (coverage <= 0) {
        continue;
      }

      const isClosed = coverage >= 0.995;
      const overlap = isClosed ? closedOverlap : 0;
      const thickness = layout.slotSize * coverage + overlap;
      if (thickness <= 0.25) {
        continue;
      }

      const slotStart = layout.startU + i * layout.slotSize;
      const uCenter = slotStart + layout.slotSize / 2;
      activeSlats.push({
        index: i,
        coverage,
        isClosed,
        slotStart,
        u0: uCenter - thickness / 2,
        u1: uCenter + thickness / 2,
        thickness,
      });
    }

    if (activeSlats.length === 0) {
      return;
    }

    ctx.save();
    if (layout.orientation === 'diagonal') {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(DIAGONAL_ANGLE_RAD);
    }

    // パス1: ルーバー羽根の本体（完全不透明ベース + 立体シェーディング + アクセントライン）
    const accentInset = Math.max(2 * resScale, (options.borderWidth + 2) * resScale);
    for (const slat of activeSlats) {
      ctx.fillStyle = slat.index % 2 === 0 ? options.primaryColor : options.secondaryColor;
      fillUVRect(ctx, isHorizontal, slat.u0, layout.startV, slat.thickness, layout.perpLen);

      // 回転中の羽根ほどコントラストが強まる3Dルーバー光沢シェーディング
      const tiltStrength = 1 - slat.coverage * 0.55;
      const shadeGrad = createUGradient(ctx, isHorizontal, slat.u0, slat.u1);
      shadeGrad.addColorStop(0, `rgba(0, 0, 0, ${(0.28 * tiltStrength).toFixed(3)})`);
      shadeGrad.addColorStop(0.28, `rgba(255, 255, 255, ${(0.15 * tiltStrength).toFixed(3)})`);
      shadeGrad.addColorStop(0.55, `rgba(255, 255, 255, ${(0.03 * tiltStrength).toFixed(3)})`);
      shadeGrad.addColorStop(1, `rgba(0, 0, 0, ${(0.34 * tiltStrength).toFixed(3)})`);
      ctx.fillStyle = shadeGrad;
      fillUVRect(ctx, isHorizontal, slat.u0, layout.startV, slat.thickness, layout.perpLen);

      // 先行側エッジ内側のアクセントピンストライプ
      const stripeW = Math.max(1.5 * resScale, Math.min(slat.thickness * 0.06, 5 * resScale));
      if (slat.thickness > (accentInset + stripeW) * 2) {
        const uStripe = slat.u1 - accentInset - stripeW;
        ctx.save();
        ctx.globalAlpha = slat.isClosed ? 0.45 : 0.85;
        ctx.fillStyle = options.accentColor;
        fillUVRect(ctx, isHorizontal, uStripe, layout.startV, stripeW, layout.perpLen);
        ctx.restore();
      }
    }

    // パス2: 移動エッジの発光ボーダーとホールド中の繊細な仕切り線
    if (options.borderWidth > 0) {
      const baseLineW = Math.max(1, options.borderWidth * resScale);
      const vEnd = layout.startV + layout.perpLen;

      for (const slat of activeSlats) {
        if (slat.isClosed) {
          if (slat.index > 0) {
            ctx.save();
            ctx.strokeStyle = options.borderColor;
            ctx.lineWidth = Math.max(1, baseLineW * 0.6);
            ctx.globalAlpha = 0.35;
            strokeVLine(ctx, isHorizontal, slat.slotStart, layout.startV, vEnd);
            ctx.restore();
          }
        } else {
          const edgeAlpha = clamp01(slat.coverage / 0.08);
          ctx.save();
          ctx.globalAlpha = edgeAlpha;
          ctx.strokeStyle = options.borderColor;
          ctx.lineWidth = baseLineW;
          if (options.hasGlow && options.glowBlur > 0) {
            ctx.shadowColor = options.glowColor;
            ctx.shadowBlur = options.glowBlur * resScale;
          }
          strokeVLine(ctx, isHorizontal, slat.u0, layout.startV, vEnd);
          strokeVLine(ctx, isHorizontal, slat.u1, layout.startV, vEnd);
          ctx.restore();
        }
      }
    }

    ctx.restore();
  },

  renderMatte(ctx, progress, _frameIndex, _totalFrames, width, height, options) {
    if (progress <= 0) {
      return;
    }

    if (progress >= 1) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      return;
    }

    const count = Math.max(2, Math.round(options.slatCount));
    const stagger = Math.max(0, Math.min(0.6, options.staggerDelay));
    const resScale = Math.min(width, height) / 1080;
    const layout = getBlindsLayout(options.orientation, width, height, count);
    const isHorizontal = layout.orientation === 'horizontal';
    const overlap = Math.max(2, 2.5 * resScale);

    ctx.save();
    if (layout.orientation === 'diagonal') {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(DIAGONAL_ANGLE_RAD);
    }

    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < count; i++) {
      const localT = getSlatLocalT(progress, i, count, stagger);
      if (localT >= 0.5) {
        const slotStart = layout.startU + i * layout.slotSize;
        // 既に白へ切り替わり済みの先行側 (i - 1) との境界のみオーバーラップし、
        // 未閉鎖の次スロット (i + 1) 側への 1px はみ出しを防止する（末尾スロットは画面外へ拡張）
        const leadOverlap = i > 0 ? overlap : overlap / 2;
        const trailOverlap = i === count - 1 ? overlap / 2 : 0;
        fillUVRect(
          ctx,
          isHorizontal,
          slotStart - leadOverlap,
          layout.startV,
          layout.slotSize + leadOverlap + trailOverlap,
          layout.perpLen
        );
      }
    }

    ctx.restore();
  },
};
