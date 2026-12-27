'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { preloadWhisperModel, transcribeAudioLocally } from '@/lib/browser-whisper';

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
  onend: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
  onerror: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type WindowWithSpeech = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
  webkitAudioContext?: typeof AudioContext;
};

const FALLBACK_SESSION_KEY = 'easitex_voice_use_recorder';
const VAD_POLL_INTERVAL_MS = 100;
const VAD_SPEECH_RMS_THRESHOLD = 0.015;
const VAD_SILENCE_AFTER_SPEECH_MS = 1400;
const VAD_INITIAL_SILENCE_MS = 7000;
const VAD_MAX_RECORDING_MS = 30_000;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function hasMediaRecorderSupport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function readFallbackPreference(): boolean {
  try {
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(FALLBACK_SESSION_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function writeFallbackPreference() {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(FALLBACK_SESSION_KEY, '1');
    }
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function joinTranscript(prefix: string, suffix: string): string {
  if (!prefix) return suffix.trimStart();
  if (!suffix) return prefix;
  const needsSpace = !/\s$/.test(prefix) && !/^\s/.test(suffix);
  return needsSpace ? `${prefix} ${suffix}` : `${prefix}${suffix}`;
}

function mapSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access denied. Allow mic permission in your browser settings.';
    case 'no-speech':
      return 'No speech detected. Please try speaking again.';
    case 'audio-capture':
      return 'No microphone found. Check your audio input device.';
    case 'network':
      return 'Voice service connection error. Please try again.';
    case 'language-not-supported':
      return 'Voice recognition is not supported for your browser language.';
    default:
      return 'Could not capture voice input. Please try again.';
  }
}

function mapMediaDeviceError(err: unknown): string {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Microphone access denied. Allow mic permission in your browser settings.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone found. Check your audio input device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is currently in use by another app.';
  }
  return 'Could not access microphone. Please check your browser permissions.';
}

export interface UseVoiceToTextOptions {
  onTranscriptChange: (nextText: string) => void;
  maxLength?: number;
  disabled?: boolean;
  transcribeAudio?: (blob: Blob, onStatus?: (message: string) => void) => Promise<string>;
}

export function useVoiceToText({
  onTranscriptChange,
  maxLength = 2000,
  disabled = false,
  transcribeAudio = transcribeAudioLocally,
}: UseVoiceToTextOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const vadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vadAudioCtxRef = useRef<AudioContext | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechNetworkFailedRef = useRef(false);

  const baseTextRef = useRef('');
  const finalTextRef = useRef('');
  const cancelledRef = useRef(false);
  const manualStopRef = useRef(false);

  const onTranscriptChangeRef = useRef(onTranscriptChange);
  onTranscriptChangeRef.current = onTranscriptChange;
  const transcribeAudioRef = useRef(transcribeAudio);
  transcribeAudioRef.current = transcribeAudio;

  useEffect(() => {
    speechNetworkFailedRef.current = readFallbackPreference();
    setIsSupported(getSpeechRecognitionConstructor() !== null || hasMediaRecorderSupport());
  }, []);

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
  }, []);

  const stopSilenceDetector = useCallback(() => {
    if (vadTimerRef.current !== null) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (vadAudioCtxRef.current) {
      const ctx = vadAudioCtxRef.current;
      vadAudioCtxRef.current = null;
      void ctx.close().catch(() => undefined);
    }
  }, []);

  const stopMediaStream = useCallback(() => {
    stopSilenceDetector();
    const stream = mediaStreamRef.current;
    if (!stream) return;
    mediaStreamRef.current = null;
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }, [stopSilenceDetector]);

  const cleanupRecognition = useCallback((abort: boolean) => {
    const recognition = recognitionRef.current;
    if (!recognition) return;

    recognitionRef.current = null;
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;

    try {
      if (abort) {
        recognition.abort();
      } else {
        recognition.stop();
      }
    } catch {
      // Ignore invalid state errors if recognition already stopped.
    }
  }, []);

  const cleanupMediaRecorder = useCallback(
    (abort: boolean) => {
      stopSilenceDetector();
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        mediaRecorderRef.current = null;
        if (abort) {
          recorder.ondataavailable = null;
          recorder.onerror = null;
          recorder.onstop = null;
        }
        try {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        } catch {
          // Ignore recorder already stopped.
        }
      }
      if (abort) {
        audioChunksRef.current = [];
        stopMediaStream();
      }
    },
    [stopMediaStream, stopSilenceDetector]
  );

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    stopSilenceDetector();

    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        cleanupMediaRecorder(true);
        setIsListening(false);
      }
      return;
    }

    const recognition = recognitionRef.current;
    if (!recognition) {
      setIsListening(false);
      return;
    }
    try {
      recognition.stop();
    } catch {
      cleanupRecognition(true);
      setIsListening(false);
    }
  }, [cleanupMediaRecorder, cleanupRecognition, stopSilenceDetector]);

  const startSilenceDetector = useCallback(
    (stream: MediaStream) => {
      stopSilenceDetector();

      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext ?? (window as WindowWithSpeech).webkitAudioContext;
      if (!AudioCtx) return;

      const audioTracks =
        typeof stream.getAudioTracks === 'function' ? stream.getAudioTracks() : [];
      if (audioTracks.length === 0) return;

      try {
        const audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);

        const sampleBuffer = new Uint8Array(analyser.fftSize);
        const startedAt = Date.now();
        let lastSpeechAt = startedAt;
        let hasSpoken = false;

        vadAudioCtxRef.current = audioCtx;
        vadTimerRef.current = setInterval(() => {
          if (cancelledRef.current || !mediaRecorderRef.current) {
            stopSilenceDetector();
            return;
          }

          analyser.getByteTimeDomainData(sampleBuffer);
          let sumSquares = 0;
          for (let i = 0; i < sampleBuffer.length; i++) {
            const centered = (sampleBuffer[i] - 128) / 128;
            sumSquares += centered * centered;
          }
          const rms = Math.sqrt(sumSquares / sampleBuffer.length);
          const now = Date.now();

          if (rms >= VAD_SPEECH_RMS_THRESHOLD) {
            hasSpoken = true;
            lastSpeechAt = now;
          }

          const silentTooLongAfterSpeech =
            hasSpoken && now - lastSpeechAt >= VAD_SILENCE_AFTER_SPEECH_MS;
          const noInitialSpeech = !hasSpoken && now - startedAt >= VAD_INITIAL_SILENCE_MS;
          const reachedMaxDuration = now - startedAt >= VAD_MAX_RECORDING_MS;

          if (silentTooLongAfterSpeech || noInitialSpeech || reachedMaxDuration) {
            stopListening();
          }
        }, VAD_POLL_INTERVAL_MS);
      } catch {
        stopSilenceDetector();
      }
    },
    [stopListening, stopSilenceDetector]
  );

  const transcribeRecordedBlob = useCallback(
    async (blob: Blob) => {
      if (cancelledRef.current) return;
      if (blob.size === 0) {
        setVoiceError('No speech detected. Please try speaking again.');
        return;
      }

      setIsTranscribing(true);

      try {
        const transcript = (await transcribeAudioRef.current(blob)).trim();

        if (cancelledRef.current) return;

        if (!transcript) {
          setVoiceError('No speech detected. Please try speaking again.');
          return;
        }

        const combined = joinTranscript(baseTextRef.current, transcript).slice(0, maxLength);
        onTranscriptChangeRef.current(combined);
      } catch (err) {
        if (!cancelledRef.current) {
          const msg = err instanceof Error ? err.message : '';
          if (/fetch|network|failed to fetch|load/i.test(msg)) {
            setVoiceError(
              'Could not download the offline speech model. Check your internet connection and retry.'
            );
          } else {
            setVoiceError('Could not transcribe voice input. Please try again.');
          }
        }
      } finally {
        setIsTranscribing(false);
      }
    },
    [maxLength]
  );

  const startMediaRecorder = useCallback(async () => {
    if (!hasMediaRecorderSupport()) {
      setIsListening(false);
      setVoiceError('Voice input requires Chrome, Edge, Firefox, or Safari with microphone support.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cancelledRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      // Warm up the in-browser Whisper model while the user speaks.
      preloadWhisperModel();

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        if (cancelledRef.current) return;
        cleanupMediaRecorder(true);
        setIsListening(false);
        setVoiceError('Could not record audio. Please check your microphone.');
      };

      recorder.onstop = () => {
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        stopMediaStream();
        setIsListening(false);

        if (cancelledRef.current) return;

        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: blobType });
        void transcribeRecordedBlob(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
      startSilenceDetector(stream);
    } catch (err) {
      stopMediaStream();
      setIsListening(false);
      setVoiceError(mapMediaDeviceError(err));
    }
  }, [cleanupMediaRecorder, startSilenceDetector, stopMediaStream, transcribeRecordedBlob]);

  const cancelListening = useCallback(() => {
    cancelledRef.current = true;
    manualStopRef.current = true;
    cleanupRecognition(true);
    cleanupMediaRecorder(true);
    setIsListening(false);
    setIsTranscribing(false);
  }, [cleanupMediaRecorder, cleanupRecognition]);

  const startListening = useCallback(
    (initialText: string) => {
      if (disabled || isTranscribing) return;

      const SpeechRec = getSpeechRecognitionConstructor();
      const canRecord = hasMediaRecorderSupport();

      if (!SpeechRec && !canRecord) {
        setVoiceError('Voice input requires Chrome, Edge, Firefox, or Safari with microphone support.');
        return;
      }

      cleanupRecognition(true);
      cleanupMediaRecorder(true);

      setVoiceError(null);
      baseTextRef.current = initialText;
      finalTextRef.current = '';
      cancelledRef.current = false;
      manualStopRef.current = false;

      // If browser speech recognition previously failed with a network error (e.g. Brave/Chromium/VPN),
      // go straight to MediaRecorder + local browser Whisper so the mic prompts and stays on cleanly.
      if (!SpeechRec || (speechNetworkFailedRef.current && canRecord)) {
        setIsListening(true);
        void startMediaRecorder();
        return;
      }

      try {
        const recognition = new SpeechRec();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.lang =
          typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';

        recognition.onstart = () => {
          if (cancelledRef.current) return;
          setIsListening(true);
        };

        recognition.onresult = (event) => {
          if (cancelledRef.current) return;

          let finalChunk = '';
          let interimChunk = '';

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const piece = result[0]?.transcript ?? '';
            if (!piece) continue;
            if (result.isFinal) {
              finalChunk += piece;
            } else {
              interimChunk += piece;
            }
          }

          if (finalChunk) {
            finalTextRef.current = joinTranscript(finalTextRef.current, finalChunk);
          }

          const spoken = joinTranscript(finalTextRef.current, interimChunk);
          const combined = joinTranscript(baseTextRef.current, spoken).slice(0, maxLength);
          onTranscriptChangeRef.current(combined);
        };

        recognition.onerror = (event) => {
          if (cancelledRef.current) return;
          if (event.error === 'aborted' && manualStopRef.current) return;

          if (event.error === 'network' && canRecord) {
            speechNetworkFailedRef.current = true;
            writeFallbackPreference();
            cleanupRecognition(true);
            setIsListening(true);
            void startMediaRecorder();
            return;
          }

          setVoiceError(mapSpeechError(event.error));
          cleanupRecognition(true);
          setIsListening(false);
        };

        recognition.onend = () => {
          recognitionRef.current = null;
          if (!mediaRecorderRef.current) {
            setIsListening(false);
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        setIsListening(true);
      } catch {
        cleanupRecognition(true);
        if (canRecord) {
          setIsListening(true);
          void startMediaRecorder();
        } else {
          setIsListening(false);
          setVoiceError('Could not start voice recognition. Please check microphone permissions.');
        }
      }
    },
    [
      cleanupMediaRecorder,
      cleanupRecognition,
      disabled,
      isTranscribing,
      maxLength,
      startMediaRecorder,
    ]
  );

  const toggleListening = useCallback(
    (currentText: string) => {
      if (isListening) {
        stopListening();
      } else {
        startListening(currentText);
      }
    },
    [isListening, startListening, stopListening]
  );

  useEffect(() => {
    if (disabled && (isListening || isTranscribing)) {
      cancelListening();
    }
  }, [cancelListening, disabled, isListening, isTranscribing]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanupRecognition(true);
      cleanupMediaRecorder(true);
    };
  }, [cleanupMediaRecorder, cleanupRecognition]);

  return {
    isSupported,
    isListening,
    isTranscribing,
    voiceError,
    clearVoiceError,
    startListening,
    stopListening,
    cancelListening,
    toggleListening,
  };
}
