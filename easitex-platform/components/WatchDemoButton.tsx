'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function WatchDemoButton({
  label = 'Watch Product Demo',
  variant = 'outline',
  className = '',
  youtubeVideoId,
  modalEyebrow,
  modalTitle,
  subtitle,
  onClickBeforeOpen,
}: {
  label?: string;
  variant?: 'outline' | 'nav' | 'primary' | 'card';
  className?: string;
  youtubeVideoId?: string;
  modalEyebrow?: string;
  modalTitle?: string;
  subtitle?: string;
  onClickBeforeOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const variantClasses =
    variant === 'nav'
      ? 'inline-flex shrink-0 whitespace-nowrap rounded-full bg-sage px-4 py-1.5 text-[11px] font-semibold tracking-micro uppercase text-ink transition-colors hover:bg-forest hover:text-white'
      : variant === 'primary'
        ? 'inline-flex min-h-[44px] items-center justify-center rounded-full bg-forest px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink'
        : 'inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink bg-ivory px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-ink transition-colors hover:bg-sagemist';

  const modal =
    open && mounted
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/60 p-4"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="watch-demo-modal-title"
              className="w-full max-w-3xl overflow-hidden border border-ink/20 bg-ivory p-5 sm:p-7"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-rule pb-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
                    {modalEyebrow ?? 'EasiTex Hardware & Software'}
                  </p>
                  <h2
                    id="watch-demo-modal-title"
                    className="mt-1 font-serif text-xl font-bold text-ink sm:text-2xl"
                  >
                    {modalTitle ?? 'Handheld Fibre Scanner Product Demo'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] shrink-0 px-3 text-xs font-semibold tracking-micro uppercase text-muted hover:text-ink"
                >
                  Close ✕
                </button>
              </div>

              <div className="mt-5">
                {youtubeVideoId ? (
                  <div>
                    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-rule bg-ink">
                      <iframe
                        src={`https://www.youtube.com/embed/${youtubeVideoId}?autoplay=1&rel=0`}
                        title={modalTitle ?? 'EasiTex Tutorial Video'}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        className="absolute inset-0 h-full w-full border-0"
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
                      <p className="font-serif text-base font-bold text-ink">
                        Tutorial Video
                      </p>
                      <a
                        href={`https://www.youtube.com/watch?v=${youtubeVideoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold tracking-micro uppercase text-forest hover:underline"
                      >
                        Watch on YouTube ↗
                      </a>
                    </div>
                  </div>
                ) : videoError ? (
                  <div className="flex aspect-video w-full flex-col items-center justify-center border border-rule bg-paper p-6 text-center">
                    <p className="font-serif text-lg font-bold text-ink sm:text-xl">
                      Product demo video not uploaded yet
                    </p>
                    <p className="mt-2 max-w-md text-sm leading-relaxed text-charcoal">
                      Place the scanner walkthrough MP4 at{' '}
                      <code className="border border-rule bg-ivory px-1.5 py-0.5 text-xs font-semibold text-ink">
                        /videos/easitex-scanner-demo.mp4
                      </code>{' '}
                      to play it here.
                    </p>
                  </div>
                ) : (
                  <video
                    src="/videos/easitex-scanner-demo.mp4"
                    controls
                    playsInline
                    preload="metadata"
                    onError={() => setVideoError(true)}
                    className="aspect-video w-full bg-ink"
                  >
                    Your browser does not support HTML5 video playback.
                  </video>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  if (variant === 'card' && youtubeVideoId) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            onClickBeforeOpen?.();
            setVideoError(false);
            setOpen(true);
          }}
          aria-label={`Play ${label}`}
          className={`group flex w-full max-w-[400px] items-center gap-3.5 rounded-2xl border border-forest/20 bg-paper p-2.5 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-forest hover:shadow-md active:translate-y-0 ${className}`.trim()}
        >
          <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl border border-rule bg-ink sm:w-32">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`}
              alt={`${label} preview`}
              className="h-full w-full scale-[1.16] object-cover transition-transform duration-500 group-hover:scale-[1.24]"
            />
            <div
              className="absolute inset-0 bg-ink/25 transition-colors duration-300 group-hover:bg-ink/15"
              aria-hidden="true"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="relative flex h-8 w-8 items-center justify-center">
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ivory/45"
                  aria-hidden="true"
                />
                <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-ivory/95 text-forest shadow transition-all duration-300 group-hover:scale-110 group-hover:bg-forest group-hover:text-ivory">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="translate-x-[1px]"
                    aria-hidden="true"
                  >
                    <path d="M8 5.14v13.72a1 1 0 001.52.85l11-6.86a1 1 0 000-1.7l-11-6.86A1 1 0 008 5.14z" />
                  </svg>
                </span>
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold tracking-micro uppercase text-forest">
              <span className="h-1.5 w-1.5 rounded-full bg-forest animate-pulse" aria-hidden="true" />
              {modalEyebrow ?? 'Platform Guide'}
            </span>
            <p className="mt-0.5 font-serif text-base font-bold leading-tight text-ink transition-colors group-hover:text-forest sm:text-lg">
              {label}
            </p>
            {subtitle && (
              <p className="mt-0.5 truncate text-[11.5px] text-muted">{subtitle}</p>
            )}
          </div>

          <span
            className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-rule bg-ivory text-ink transition-all duration-300 group-hover:translate-x-0.5 group-hover:border-forest group-hover:bg-forest group-hover:text-ivory"
            aria-hidden="true"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 17L17 7" />
              <path d="M7 7h10v10" />
            </svg>
          </span>
        </button>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          onClickBeforeOpen?.();
          setVideoError(false);
          setOpen(true);
        }}
        className={`group ${variantClasses} ${className}`.trim()}
      >
        {youtubeVideoId && (
          <span
            className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-forest text-ivory transition-transform duration-300 group-hover:scale-110"
            aria-hidden="true"
          >
            <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" className="translate-x-[0.5px]">
              <path d="M8 5.14v13.72a1 1 0 001.52.85l11-6.86a1 1 0 000-1.7l-11-6.86A1 1 0 008 5.14z" />
            </svg>
          </span>
        )}
        <span>{label}</span>
      </button>
      {modal}
    </>
  );
}
