import { BasePresetOptions, PresetPlugin } from '../../types';
import { clamp01, easeInOutCubic, easeOutBurst } from '../utils/easing';

export type RadialWipeDirection = 'cw' | 'ccw';

export interface RadialWipePresetOptions extends BasePresetOptions {
  direction: RadialWipeDirection;
  centerY: number;
  startAngleDeg: number;
  trailAngleDeg: number;
  showCenterHub: boolean;
}

export const defaultRadialWipeOptions: RadialWipePresetOptions = {
  primaryColor: '#10b981', // ネオンエメラルド
  secondaryColor: '#0f766e', // ディープティール
  accentColor: '#a3e635', // ライムハイライト
  borderColor: '#ffffff', // シャープビームコア
  borderWidth: 4,
  hasGlow: true,
  glowColor: '#10b981',
  glowBlur: 24,
  direction: 'cw',
  centerY: 0,
  startAngleDeg: -90,
  trailAngleDeg: 45,
  showCenterHub: true,
};

interface RadialGeometry {
  resScale: number;
  cx: number;
  cy: number;
  maxR: number;
  startRad: number;
  totalSweep: number;
  dirSign: 1 | -1;
}

/**
 * render と renderMatte で完全に同一のジオメトリ・回転角範囲を共有するヘルパー
 */
function computeRadialGeometry(
  width: number,
  height: number,
  options: RadialWipePresetOptions
): RadialGeometry {
  const resScale = Math.min(width, height) / 1080;
  const clampedCenterY = Math.max(-1, Math.min(1, options.centerY ?? 0));
  const cx = width / 2;
  const cy = height * (0.5 + clampedCenterY * 0.5);
  const maxR = Math.hypot(width / 2, Math.max(cy, height - cy)) * 1.15;

  const isCcw = options.direction === 'ccw';

  // 上端 (-1) / 下端 (+1) 起点時は画面外の無駄な回転を省き、180° の扇形ワイプに最適化
  if (clampedCenterY <= -0.999) {
    return {
      resScale,
      cx,
      cy,
      maxR,
      startRad: isCcw ? Math.PI : 0,
      totalSweep: Math.PI,
      dirSign: isCcw ? -1 : 1,
    };
  }

  if (clampedCenterY >= 0.999) {
    return {
      resScale,
      cx,
      cy,
      maxR,
      startRad: isCcw ? Math.PI * 2 : Math.PI,
      totalSweep: Math.PI,
      dirSign: isCcw ? -1 : 1,
    };
  }

  return {
    resScale,
    cx,
    cy,
    maxR,
    startRad: ((options.startAngleDeg ?? -90) * Math.PI) / 180,
    totalSweep: Math.PI * 2,
    dirSign: isCcw ? -1 : 1,
  };
}

export const RadialWipeAnimationPlugin: PresetPlugin<RadialWipePresetOptions> = {
  id: 'radial-wipe',
  name: 'RADIAL WIPE (レーダーワイプ)',
  category: 'seamless-wipe',
  description:
    '中心（または上端・下端）から光の走査ビームが回転し、通過した扇形領域を次シーンへ切り替えるレーダー風トラックマットトランジション。ボーダー幅・残光を0にして中心コアをOFFにすると純粋なステルスワイプにもできます。',
  defaultOptions: defaultRadialWipeOptions,
  params: [
    {
      key: 'direction',
      type: 'select',
      label: '回転方向',
      options: [
        { value: 'cw', label: '時計回り' },
        { value: 'ccw', label: '反時計回り' },
      ],
    },
    {
      key: 'centerY',
      type: 'range',
      label: '中心の上下位置',
      min: -1,
      max: 1,
      step: 0.1,
      format: 'percent',
    },
    {
      key: 'startAngleDeg',
      type: 'range',
      label: '開始角度 (中央付近時)',
      min: -180,
      max: 180,
      step: 15,
      unit: '°',
    },
    {
      key: 'trailAngleDeg',
      type: 'range',
      label: '残光の広がり',
      min: 0,
      max: 120,
      step: 5,
      unit: '°',
    },
    {
      key: 'showCenterHub',
      type: 'boolean',
      label: '中心コア表示',
    },
  ],

  render(ctx, progress, _frameIndex, _totalFrames, width, height, options) {
    ctx.clearRect(0, 0, width, height);

    if (progress <= 0 || progress >= 1) {
      return;
    }

    const { resScale, cx, cy, maxR, startRad, totalSweep, dirSign } = computeRadialGeometry(
      width,
      height,
      options
    );

    const sweepT = easeInOutCubic(progress);
    const sweptAngle = totalSweep * sweepT;
    const currentRad = startRad + dirSign * sweptAngle;

    const introEnv = clamp01(progress / 0.08);
    const outroEnv = clamp01((1 - progress) / 0.08);
    const envelope = Math.min(introEnv, outroEnv);
    if (envelope <= 0.001) {
      return;
    }

    // renderMatte の扇形半径 (maxR) と常に一致させ、開始直後に外周部だけマスク境界が先に露出するのを防ぐ
    const beamLength = maxR;
    const anticlockwise = dirSign < 0;

    ctx.save();

    // 1. 扇形残光ウェッジ（累積スライス方式で createConicGradient 非依存かつ継ぎ目ゼロ）
    // trailAngleDeg === 0 のときは残光・パルス円弧を一切描画しない（ステルス / 細線モード対応）
    const trailDeg = Math.max(0, options.trailAngleDeg ?? 45);
    const trailMaxRad = (trailDeg * Math.PI) / 180;
    const actualTrailRad = Math.min(trailMaxRad, sweptAngle);

    if (trailDeg > 0 && actualTrailRad > 0.0005) {
      const sliceCount = 16;

      for (let i = 0; i < sliceCount; i++) {
        const frac = i / sliceCount;
        const sliceSpan = actualTrailRad * (1 - frac);
        if (sliceSpan <= 0.0001) continue;

        const sliceStartRad = currentRad - dirSign * sliceSpan;

        let sliceColor: string;
        let sliceAlpha: number;

        if (i < 5) {
          sliceColor = options.secondaryColor;
          sliceAlpha = 0.045 * envelope;
        } else if (i < 12) {
          sliceColor = options.primaryColor;
          sliceAlpha = 0.065 * envelope;
        } else {
          sliceColor = options.accentColor;
          sliceAlpha = 0.095 * envelope;
        }

        ctx.fillStyle = sliceColor;
        ctx.globalAlpha = sliceAlpha;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, beamLength, sliceStartRad, currentRad, anticlockwise);
        ctx.closePath();
        ctx.fill();
      }

      // 2. 残光セクター内の同心レーダーパルス円弧
      const trailStartRad = currentRad - dirSign * actualTrailRad;
      const frontArcStartRad = currentRad - dirSign * (actualTrailRad * 0.45);
      const ringRadii = [0.33 * maxR, 0.66 * maxR, 0.9 * maxR];
      const arcLineWidth = Math.max(1, 1.8 * resScale);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = options.accentColor;

      for (const ringR of ringRadii) {
        if (ringR > beamLength) continue;

        // 残光全体にわたる淡いパルス円弧
        ctx.lineWidth = arcLineWidth;
        ctx.globalAlpha = 0.18 * envelope;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, trailStartRad, currentRad, anticlockwise);
        ctx.stroke();

        // 先端付近で明るくなるハイライト円弧
        ctx.lineWidth = arcLineWidth * 1.2;
        ctx.globalAlpha = 0.34 * envelope;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, frontArcStartRad, currentRad, anticlockwise);
        ctx.stroke();

        // ビームとの交点に微細なレーダーターゲットドット
        const dotX = cx + Math.cos(currentRad) * ringR;
        const dotY = cy + Math.sin(currentRad) * ringR;
        ctx.fillStyle = options.accentColor;
        ctx.globalAlpha = 0.65 * envelope;
        ctx.beginPath();
        ctx.arc(dotX, dotY, Math.max(1.5, 2.8 * resScale), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // 3. 先頭スキャンビーム
    // borderWidth === 0 のときはビームを描画しない（完全ステルス・トラックマットのみ切替に対応）
    // borderWidth === 1 のときは太いアウター層を省いた 1px 極細ラインとして描画
    const rawBorderWidth = Math.max(0, options.borderWidth ?? 4);
    if (rawBorderWidth > 0) {
      const tipX = cx + Math.cos(currentRad) * beamLength;
      const tipY = cy + Math.sin(currentRad) * beamLength;
      const coreWidth = rawBorderWidth * resScale;

      ctx.save();
      ctx.lineCap = 'round';

      if (options.hasGlow && options.glowBlur > 0) {
        ctx.shadowColor = options.glowColor || options.primaryColor;
        ctx.shadowBlur = options.glowBlur * resScale;
      }

      if (rawBorderWidth > 1) {
        // 発光アウタービーム
        ctx.strokeStyle = options.primaryColor;
        ctx.lineWidth = coreWidth * 2.2;
        ctx.globalAlpha = 0.9 * envelope;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // アクセント中間層
        ctx.shadowBlur = 0;
        ctx.strokeStyle = options.accentColor;
        ctx.lineWidth = coreWidth * 1.35;
        ctx.globalAlpha = 0.72 * envelope;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }

      // シャープコア（borderWidth === 1 の場合は単一 1px 細線）
      ctx.strokeStyle = options.borderColor || '#ffffff';
      ctx.lineWidth = Math.max(0.5, coreWidth);
      ctx.globalAlpha = envelope;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.restore();
    }

    // 4. 中心ハブコア（showCenterHub === true）
    if (options.showCenterHub) {
      const hubScale = (0.65 + 0.35 * easeOutBurst(introEnv)) * resScale;
      const hubGlowBlur = options.glowBlur ?? 24;

      ctx.save();

      if (options.hasGlow && hubGlowBlur > 0) {
        ctx.shadowColor = options.glowColor || options.primaryColor;
        ctx.shadowBlur = hubGlowBlur * 0.8 * resScale;
      }

      // 外側ハローリング
      ctx.strokeStyle = options.primaryColor;
      ctx.lineWidth = Math.max(1.5, 2.5 * resScale);
      ctx.globalAlpha = 0.5 * envelope;
      ctx.beginPath();
      ctx.arc(cx, cy, 36 * hubScale, 0, Math.PI * 2);
      ctx.stroke();

      // 中間アクセントリング
      ctx.strokeStyle = options.accentColor;
      ctx.lineWidth = Math.max(1.5, 2.5 * resScale);
      ctx.globalAlpha = 0.85 * envelope;
      ctx.beginPath();
      ctx.arc(cx, cy, 22 * hubScale, 0, Math.PI * 2);
      ctx.stroke();

      // 内側コアベース
      ctx.shadowBlur = 0;
      ctx.fillStyle = options.secondaryColor;
      ctx.globalAlpha = 0.8 * envelope;
      ctx.beginPath();
      ctx.arc(cx, cy, 13 * hubScale, 0, Math.PI * 2);
      ctx.fill();

      // 中心ブライトドット
      if (options.hasGlow && hubGlowBlur > 0) {
        ctx.shadowColor = options.glowColor || options.primaryColor;
        ctx.shadowBlur = hubGlowBlur * 0.6 * resScale;
      }
      ctx.fillStyle = options.borderColor || '#ffffff';
      ctx.globalAlpha = envelope;
      ctx.beginPath();
      ctx.arc(cx, cy, 7.5 * hubScale, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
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

    ctx.save();

    const { cx, cy, maxR, startRad, totalSweep, dirSign } = computeRadialGeometry(
      width,
      height,
      options
    );
    const sweepT = easeInOutCubic(progress);
    const sweptAngle = totalSweep * sweepT;
    const currentRad = startRad + dirSign * sweptAngle;

    if (sweptAngle > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR, startRad, currentRad, dirSign < 0);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    ctx.restore();
  },
};
