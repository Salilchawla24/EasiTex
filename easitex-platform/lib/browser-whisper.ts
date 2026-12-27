'use client';

import type {
  AutomaticSpeechRecognitionPipeline,
  ProgressInfo,
} from '@huggingface/transformers';

const WHISPER_MODEL_ID = 'Xenova/whisper-tiny.en';
const TARGET_SAMPLE_RATE = 16_000;

let transcriberPromise: Promise<AutomaticSpeechRecognitionPipeline> | null = null;
let progressListeners = new Set<(message: string) => void>();

function notifyProgress(message: string) {
  progressListeners.forEach((listener) => listener(message));
}

function handleProgress(info: ProgressInfo) {
  if (info.status === 'progress_total' && typeof info.progress === 'number') {
    const pct = Math.max(0, Math.min(100, Math.round(info.progress)));
    notifyProgress(`Loading speech model (${pct}%)…`);
  } else if (info.status === 'initiate') {
    notifyProgress('Loading speech model…');
  } else if (info.status === 'ready') {
    notifyProgress('Transcribing voice…');
  }
}

/** Lazily loads and caches the browser Whisper pipeline (no API key required). */
export function getWhisperTranscriber(
  onProgress?: (message: string) => void
): Promise<AutomaticSpeechRecognitionPipeline> {
  if (onProgress) {
    progressListeners.add(onProgress);
  }

  if (!transcriberPromise) {
    transcriberPromise = (async () => {
      const { env, pipeline } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      // Single-threaded WASM avoids Cross-Origin-Embedder-Policy requirements.
      if (env.backends?.onnx?.wasm) {
        env.backends.onnx.wasm.numThreads = 1;
      }

      return pipeline('automatic-speech-recognition', WHISPER_MODEL_ID, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: handleProgress,
      });
    })().catch((err) => {
      transcriberPromise = null;
      throw err;
    });
  }

  return transcriberPromise.finally(() => {
    if (onProgress) {
      progressListeners.delete(onProgress);
    }
  });
}

/** Pre-warms the Whisper model in the background while the user is speaking. */
export function preloadWhisperModel() {
  void getWhisperTranscriber().catch(() => {
    // Errors are surfaced cleanly when transcription is actually invoked.
  });
}

async function decodeBlobTo16kMono(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }

  const audioCtx = new AudioCtx({ sampleRate: TARGET_SAMPLE_RATE });
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    if (decoded.sampleRate === TARGET_SAMPLE_RATE && decoded.numberOfChannels === 1) {
      return new Float32Array(decoded.getChannelData(0));
    }

    const frameCount = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    const offlineCtx = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);
    const rendered = await offlineCtx.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  } finally {
    await audioCtx.close().catch(() => undefined);
  }
}

function cleanWhisperTranscript(rawText: string): string {
  const trimmed = rawText.trim();
  // Strip Whisper silence/non-speech tokens like [BLANK_AUDIO] or (silence)
  if (/^(?:\[[^\]]*\]|\([^)]*\)|♪|\s)+$/.test(trimmed)) {
    return '';
  }
  return trimmed;
}

/** Decodes recorded audio and transcribes it locally in the browser via Whisper. */
export async function transcribeAudioLocally(
  blob: Blob,
  onStatus?: (message: string) => void
): Promise<string> {
  onStatus?.('Loading speech model…');
  const [transcriber, audioSamples] = await Promise.all([
    getWhisperTranscriber(onStatus),
    decodeBlobTo16kMono(blob),
  ]);

  onStatus?.('Transcribing voice…');
  const output = await transcriber(audioSamples, {
    chunk_length_s: 30,
    stride_length_s: 5,
  });

  const rawText = Array.isArray(output) ? output.map((o) => o.text).join(' ') : output.text;
  return cleanWhisperTranscript(rawText ?? '');
}
