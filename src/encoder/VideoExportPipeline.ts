import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Output,
  WebMOutputFormat,
} from 'mediabunny';
import { AudioEffectOptions, ExportConfig, LogoOverlayOptions, PresetPlugin } from '../types';
import { TrackMatteRenderer } from '../renderer/TrackMatteRenderer';
import { renderLogoOverlay } from '../engine/LogoOverlayRenderer';
import { renderAudioEffectToBuffer } from '../engine/AudioEffectRenderer';
import { checkAudioOpusSupport, checkBrowserExportSupport } from './browserSupport';
import { buildExportFilename } from './exportFilename';

export interface ExportProgressEvent {
  currentFrame: number;
  totalFrames: number;
  progressPercent: number; // 0 - 100
  stage: 'rendering' | 'encoding' | 'muxing' | 'completed' | 'error';
  statusMessage: string;
}

export interface ExportResult {
  blob: Blob;
  downloadUrl: string;
  filename: string;
  filesizeBytes: number;
  width: number;
  height: number;
  durationSec: number;
  fps: number;
  hasAudio: boolean;
}

export class VideoExportPipeline {
  private isAborted = false;

  public cancel() {
    this.isAborted = true;
  }

  /**
   * スティンガー動画（トラックマット WebM）をフレームごとにレンダリング・エンコード
   * WebM (VP9) では mediabunny の並列エンコーダ技術により、
   * Chromium の VideoEncoder 単体制限を回避して透過アルファチャンネルを保持して書き出します。
   */
  public async exportVideo(
    preset: PresetPlugin<any>,
    options: any,
    config: ExportConfig,
    onProgress: (ev: ExportProgressEvent) => void,
    logoOverlay?: LogoOverlayOptions,
    audioEffect?: AudioEffectOptions
  ): Promise<ExportResult> {
    this.isAborted = false;

    // WebCodecs / VP9 サポートチェック
    const support = await checkBrowserExportSupport();
    if (!support.supported) {
      throw new Error(`${support.title}。${support.message}`);
    }

    const { fps, durationSec, bitrateMbps } = config;
    const baseWidth = config.resolution.width;
    const baseHeight = config.resolution.height;
    const totalFrames = Math.max(2, Math.round(durationSec * fps));
    const bitrate = bitrateMbps * 1_000_000;

    const shouldIncludeAudio = Boolean(audioEffect?.enabled && audioEffect?.buffer);
    let renderedAudioBuffer: AudioBuffer | null = null;
    if (shouldIncludeAudio && audioEffect) {
      const supportsOpus = await checkAudioOpusSupport();
      if (!supportsOpus) {
        throw new Error(
          'このブラウザは WebM 音声（Opus）エンコードに対応していません。効果音を OFF にすると映像のみで書き出せます。'
        );
      }

      onProgress({
        currentFrame: 0,
        totalFrames,
        progressPercent: 0,
        stage: 'rendering',
        statusMessage: '効果音トラックをレンダリングしています...',
      });
      renderedAudioBuffer = await renderAudioEffectToBuffer(audioEffect, durationSec);
    }

    const outputWidth = baseWidth * 2;
    const outputHeight = baseHeight;

    const trackMatteRenderer = new TrackMatteRenderer(baseWidth, baseHeight);
    const sourceCanvas = trackMatteRenderer.outputCanvas;

    const target = new BufferTarget();
    const outputFormat = new WebMOutputFormat();

    const output = new Output({
      format: outputFormat,
      target,
    });

    const videoSource = new CanvasSource(sourceCanvas, {
      codec: 'vp9',
      bitrate,
      alpha: 'keep',
      keyFrameInterval: 2,
    });

    output.addVideoTrack(videoSource);

    let audioSource: AudioBufferSource | null = null;
    if (renderedAudioBuffer) {
      audioSource = new AudioBufferSource({
        codec: 'opus',
        bitrate: 128_000,
      });
      output.addAudioTrack(audioSource);
    }

    onProgress({
      currentFrame: 0,
      totalFrames,
      progressPercent: 0,
      stage: 'rendering',
      statusMessage: 'エンコーダを初期化しています...',
    });

    await output.start();

    try {
      const frameDurationSec = 1 / fps;

      // フレームごとの決定論的レンダリング & エンコードループ
      for (let f = 0; f < totalFrames; f++) {
        if (this.isAborted) {
          throw new Error('エクスポートがユーザーにより中止されました。');
        }

        const progress = totalFrames > 1 ? f / (totalFrames - 1) : 0;
        const timestampSec = f * frameDurationSec;

        // 1. アニメーションをオフスクリーンキャンバスに描画
        const animCtx = trackMatteRenderer.animCtx;
        animCtx.clearRect(0, 0, baseWidth, baseHeight);
        preset.render(animCtx, progress, f, totalFrames, baseWidth, baseHeight, options);
        if (logoOverlay) {
          renderLogoOverlay(animCtx, progress, baseWidth, baseHeight, logoOverlay);
        }

        // 2. トラックマット合成 (左:透過アニメーション実映像 + 右:白黒移行マスク)
        trackMatteRenderer.compositeSideBySide(preset, progress, f, totalFrames, options);

        // 3. mediabunny の CanvasSource にフレームを投入
        const isKeyFrame = f === 0 || f % 30 === 0;
        await videoSource.add(timestampSec, frameDurationSec, { keyFrame: isKeyFrame });

        // 進捗通知 (5フレーム毎または最終フレーム)
        if (f % 5 === 0 || f === totalFrames - 1) {
          const percent = Math.round(((f + 1) / totalFrames) * 95);
          onProgress({
            currentFrame: f + 1,
            totalFrames,
            progressPercent: percent,
            stage: 'encoding',
            statusMessage: 'フレームをエンコード中...',
          });
        }
      }

      if (audioSource && renderedAudioBuffer) {
        if (this.isAborted) {
          throw new Error('エクスポートがユーザーにより中止されました。');
        }
        onProgress({
          currentFrame: totalFrames,
          totalFrames,
          progressPercent: 96,
          stage: 'encoding',
          statusMessage: '効果音トラック (Opus) をエンコード中...',
        });
        await audioSource.add(renderedAudioBuffer);
      }

      onProgress({
        currentFrame: totalFrames,
        totalFrames,
        progressPercent: 98,
        stage: 'muxing',
        statusMessage: '動画ファイルを多重化 (Muxing) しています...',
      });

      await output.finalize();

      const buffer = target.buffer;
      if (!buffer) {
        throw new Error('エンコード結果のバッファが空です。');
      }

      const mimeType = 'video/webm';
      const ext = 'webm';
      const blob = new Blob([buffer], { type: mimeType });
      const downloadUrl = URL.createObjectURL(blob);

      const hasLogo = Boolean(logoOverlay?.enabled && logoOverlay?.image);
      const hasAudio = Boolean(audioSource);
      const filename = buildExportFilename({
        presetId: preset.id,
        resolutionKey: config.resolutionKey,
        fps,
        durationSec,
        hasLogo,
        hasAudio,
        timestamp: new Date(),
        ext,
      });

      onProgress({
        currentFrame: totalFrames,
        totalFrames,
        progressPercent: 100,
        stage: 'completed',
        statusMessage: 'エクスポートが完了しました！',
      });

      return {
        blob,
        downloadUrl,
        filename,
        filesizeBytes: blob.size,
        width: outputWidth,
        height: outputHeight,
        durationSec,
        fps,
        hasAudio: Boolean(audioSource),
      };
    } catch (err: any) {
      // エラー時はリソース解放
      try {
        await output.cancel();
      } catch (_) {}
      throw err;
    }
  }
}
