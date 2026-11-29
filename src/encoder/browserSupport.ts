import { canEncodeAudio, canEncodeVideo } from 'mediabunny';

export type ExportSupportReason = 'ok' | 'insecure-context' | 'no-webcodecs' | 'no-vp9';

export interface BrowserExportSupport {
  supported: boolean;
  reason: ExportSupportReason;
  title: string;
  message: string;
}

export interface BrowserSupportCheckDeps {
  isSecureContext?: boolean;
  hasVideoEncoder?: boolean;
  hasVideoFrame?: boolean;
  canEncodeVp9?: () => Promise<boolean>;
}

/**
 * ブラウザの WebCodecs API および VP9 透過 WebM エンコード対応状況を判定します。
 * mediabunny は透過アルファを 2 系統並列エンコーダで自前処理するため、
 * canEncodeVideo('vp9') で実際の書き出し要件と一致した可否チェックを行います。
 */
export async function checkBrowserExportSupport(
  deps?: BrowserSupportCheckDeps
): Promise<BrowserExportSupport> {
  const isSecureContext =
    deps?.isSecureContext ??
    (typeof globalThis !== 'undefined' && 'isSecureContext' in globalThis
      ? Boolean((globalThis as typeof globalThis & { isSecureContext?: boolean }).isSecureContext)
      : true);
  const hasVideoEncoder = deps?.hasVideoEncoder ?? typeof globalThis.VideoEncoder !== 'undefined';
  const hasVideoFrame = deps?.hasVideoFrame ?? typeof globalThis.VideoFrame !== 'undefined';

  if (!hasVideoEncoder || !hasVideoFrame) {
    if (!isSecureContext) {
      return {
        supported: false,
        reason: 'insecure-context',
        title: '動画書き出しには HTTPS 環境が必要です',
        message:
          'WebCodecs API は安全な接続（HTTPS または localhost）でのみ利用できます。HTTPS でアクセスし直すか、Chrome・Edge などの対応ブラウザをご利用ください。',
      };
    }

    return {
      supported: false,
      reason: 'no-webcodecs',
      title: 'このブラウザは動画書き出し（WebCodecs）に対応していません',
      message:
        'プレビュー編集や設定URLのコピーは利用できますが、WebM 動画の書き出しには WebCodecs API 対応ブラウザが必要です。Google Chrome・Microsoft Edge などの最新バージョンをご利用ください。',
    };
  }

  const checkVp9 = deps?.canEncodeVp9 ?? (() => canEncodeVideo('vp9'));
  let supportsVp9: boolean;
  try {
    supportsVp9 = await checkVp9();
  } catch {
    supportsVp9 = false;
  }

  if (!supportsVp9) {
    return {
      supported: false,
      reason: 'no-vp9',
      title: 'このブラウザは VP9 透過 WebM の書き出しに対応していません',
      message:
        'プレビュー編集や設定URLのコピーは利用できますが、VP9 エンコード非対応のため動画を書き出せません。Google Chrome・Microsoft Edge などの最新バージョンをご利用ください。',
    };
  }

  return {
    supported: true,
    reason: 'ok',
    title: '',
    message: '',
  };
}

export interface AudioSupportCheckDeps {
  hasAudioEncoder?: boolean;
  canEncodeOpus?: () => Promise<boolean>;
}

/**
 * ブラウザの WebCodecs AudioEncoder および WebM 用 Opus エンコード対応状況を判定します。
 */
export async function checkAudioOpusSupport(deps?: AudioSupportCheckDeps): Promise<boolean> {
  const hasAudioEncoder = deps?.hasAudioEncoder ?? typeof globalThis.AudioEncoder !== 'undefined';
  if (!hasAudioEncoder) {
    return false;
  }

  const checkOpus = deps?.canEncodeOpus ?? (() => canEncodeAudio('opus'));
  try {
    return await checkOpus();
  } catch {
    return false;
  }
}
