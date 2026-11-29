/**
 * 画像ファイルを読み込み HTMLImageElement として返す共通ヘルパー
 */
export function readImageFile(
  file: File,
  onLoad: (img: HTMLImageElement) => void,
  onInvalid?: () => void
): void {
  if (!file.type.startsWith('image/')) {
    onInvalid?.();
    return;
  }
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => onLoad(img);
    img.src = event.target?.result as string;
  };
  reader.readAsDataURL(file);
}

const AUDIO_FILE_EXT_RE = /\.(wav|mp3|ogg|oga|m4a|aac|flac|webm|opus)$/i;

/**
 * 音声ファイルを読み込み Web Audio API でデコードして AudioBuffer として返す共通ヘルパー
 */
export async function readAudioFile(file: File): Promise<AudioBuffer> {
  const isAudioMime = file.type.startsWith('audio/') || file.type === 'video/webm';
  const isAudioExt = AUDIO_FILE_EXT_RE.test(file.name);
  if (!isAudioMime && !isAudioExt) {
    throw new Error('音声ファイル（WAV / MP3 / OGG 等）を選択してください。');
  }

  const AudioContextCtor =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error('このブラウザは Web Audio API に対応していません。');
  }

  const arrayBuffer = await file.arrayBuffer();
  const audioCtx = new AudioContextCtor();
  try {
    return await audioCtx.decodeAudioData(arrayBuffer);
  } catch {
    throw new Error('音声ファイルのデコードに失敗しました。別のファイルをお試しください。');
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

/**
 * ドラッグ＆ドロップ領域の共通セットアップ
 */
export function setupDropZone(element: HTMLElement, onFileDrop: (file: File) => void): void {
  let dragDepth = 0;

  element.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    element.classList.add('drag-over');
  });

  element.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  });

  element.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      element.classList.remove('drag-over');
    }
  });

  element.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    element.classList.remove('drag-over');
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      onFileDrop(files[0]);
    }
  });
}
