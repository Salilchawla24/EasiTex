'use client';

import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useVoiceToText } from '@/lib/use-voice-to-text';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isError?: boolean;
};

const STARTER_PROMPTS = [
  'EU rules for Indian exporters',
  'What is a Digital Product Passport?',
  'Certifications buyers accept',
  'About EasiTex',
] as const;

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Hey there — ask me anything about **EU ESPR & DPP rules**, **buyer certifications**, or your **mill readiness**.',
};

function isSafeInternalPath(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//');
}

function isSafeExternalUrl(href: string): boolean {
  return href.startsWith('https://') || href.startsWith('http://');
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      const codeText = part.slice(1, -1);
      if (isSafeInternalPath(codeText)) {
        return (
          <Link
            key={key}
            href={codeText}
            className="font-medium text-forest underline decoration-forest/40 underline-offset-2 hover:decoration-forest"
          >
            {codeText}
          </Link>
        );
      }
      return (
        <code
          key={key}
          className="rounded bg-newsprint px-1.5 py-0.5 font-mono text-[0.82em] text-charcoal"
        >
          {codeText}
        </code>
      );
    }

    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      if (isSafeInternalPath(href)) {
        return (
          <Link
            key={key}
            href={href}
            className="font-medium text-forest underline decoration-forest/40 underline-offset-2 hover:decoration-forest"
          >
            {label}
          </Link>
        );
      }
      if (isSafeExternalUrl(href)) {
        return (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-forest underline decoration-forest/40 underline-offset-2 hover:decoration-forest"
          >
            {label}
          </a>
        );
      }
      return <Fragment key={key}>{label}</Fragment>;
    }

    return <Fragment key={key}>{part}</Fragment>;
  });
}

function renderMarkdownBlocks(content: string): React.ReactNode {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const rawLine = lines[idx];
    const line = rawLine.trim();

    if (!line) {
      idx += 1;
      continue;
    }

    const headingMatch = /^#{1,4}\s+(.+)$/.exec(line);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${idx}`} className="font-serif text-[0.95rem] font-semibold text-ink pt-1">
          {renderInlineMarkdown(headingMatch[1], `h-${idx}`)}
        </p>
      );
      idx += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^[-*•]\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ul key={`ul-${idx}`} className="list-disc pl-4 space-y-1.5 text-[13.5px] leading-relaxed">
          {items.map((item, itemIdx) => (
            <li key={`li-${idx}-${itemIdx}`} className="text-charcoal">
              {renderInlineMarkdown(item, `ul-${idx}-${itemIdx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (idx < lines.length && /^\d+\.\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^\d+\.\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ol
          key={`ol-${idx}`}
          className="list-decimal pl-4 space-y-1.5 text-[13.5px] leading-relaxed"
        >
          {items.map((item, itemIdx) => (
            <li key={`oli-${idx}-${itemIdx}`} className="text-charcoal">
              {renderInlineMarkdown(item, `ol-${idx}-${itemIdx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (idx < lines.length) {
      const curr = lines[idx].trim();
      if (!curr || /^#{1,4}\s+/.test(curr) || /^[-*•]\s+/.test(curr) || /^\d+\.\s+/.test(curr)) {
        break;
      }
      paraLines.push(curr);
      idx += 1;
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-[13.5px] leading-relaxed text-charcoal">
        {renderInlineMarkdown(paraLines.join(' '), `p-${idx}`)}
      </p>
    );
  }

  return <div className="space-y-2">{blocks}</div>;
}

export default function EasitexChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const {
    isSupported: isVoiceSupported,
    isListening,
    isTranscribing,
    voiceError,
    clearVoiceError,
    stopListening,
    cancelListening,
    toggleListening,
  } = useVoiceToText({
    onTranscriptChange: (nextText) => {
      setInputValue(nextText);
    },
    maxLength: 2000,
    disabled: isLoading || !isOpen,
  });

  const hasUserMessages = messages.some((m) => m.role === 'user');

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 96);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 96 ? 'auto' : 'hidden';
    if (isListening) {
      el.scrollTop = el.scrollHeight;
    }
  }, [inputValue, isListening]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 160);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    if (isListening) {
      cancelListening();
    }
    clearVoiceError();

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextMessages = [...messages.filter((m) => !m.isError), userMsg];
    setMessages(nextMessages);
    setInputValue('');
    setIsLoading(true);

    try {
      const payloadMessages = nextMessages
        .filter((m) => m.id !== 'welcome' && !m.isError)
        .slice(-16)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: payloadMessages }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        const errorText =
          errData?.error ?? 'Unable to reach EasiTex Assistant right now. Please try again shortly.';
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: errorText,
            isError: true,
          },
        ]);
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('application/json') || !res.body) {
        const data = (await res.json().catch(() => null)) as { reply?: string } | null;
        if (!data?.reply) {
          setMessages((prev) => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              role: 'assistant',
              content: 'Unable to reach EasiTex Assistant right now. Please try again shortly.',
              isError: true,
            },
          ]);
          return;
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: 'assistant',
            content: data.reply as string,
          },
        ]);
        return;
      }

      const assistantId = `assistant-${Date.now()}`;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';
      let bubbleCreated = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (!chunk) continue;
        accumulated += chunk;

        if (!bubbleCreated) {
          bubbleCreated = true;
          setIsLoading(false);
          setMessages((prev) => [
            ...prev,
            { id: assistantId, role: 'assistant', content: accumulated },
          ]);
        } else {
          const snapshot = accumulated;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
          );
        }
      }

      const tail = decoder.decode();
      if (tail) {
        accumulated += tail;
        if (bubbleCreated) {
          const snapshot = accumulated;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
          );
        }
      }

      if (!accumulated.trim()) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: 'Unable to reach EasiTex Assistant right now. Please try again shortly.',
            isError: true,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            'Network error while contacting EasiTex Assistant. Please check your connection and retry.',
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleReset() {
    if (isLoading) return;
    if (isListening) {
      cancelListening();
    }
    clearVoiceError();
    setMessages([WELCOME_MESSAGE]);
    setInputValue('');
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(inputValue);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end">
      {/* Floating Chat Drawer */}
      <div
        role="dialog"
        aria-label="EasiTex Assistant"
        aria-hidden={!isOpen}
        className={`mb-3 w-[calc(100vw-2rem)] sm:w-[390px] max-h-[min(76vh,580px)] flex flex-col rounded-2xl border border-rule bg-ivory shadow-2xl overflow-hidden origin-bottom-right transition-all duration-200 ease-out ${
          isOpen
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-3 scale-95 pointer-events-none h-0 mb-0 border-0'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-paper border-b border-rule px-4 py-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-forest/20 bg-forest text-ivory font-serif text-xs font-semibold"
              aria-hidden="true"
            >
              <span className="absolute inset-[2px] rounded-full border border-dashed border-sage/40" />
              <span className="relative">ET</span>
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-base font-semibold leading-tight text-ink truncate">
                EasiTex Assistant
              </h2>
              <p className="text-[10.5px] uppercase tracking-micro text-muted truncate">
                EU Export &amp; Textile Guide
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasUserMessages && (
              <button
                type="button"
                onClick={handleReset}
                disabled={isLoading}
                className="rounded-full px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-micro text-muted hover:bg-newsprint hover:text-ink transition-colors disabled:opacity-50"
                title="Start a new conversation"
              >
                New
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close EasiTex Assistant"
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-newsprint hover:text-ink transition-colors"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-ivory">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 ${
                    isUser
                      ? 'rounded-br-sm bg-forest text-ivory text-[13.5px] leading-relaxed'
                      : msg.isError
                        ? 'rounded-bl-sm bg-red-50 border border-red-200 text-red-900 text-[13px] leading-relaxed'
                        : 'rounded-bl-sm bg-paper border border-rule text-ink'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                  ) : msg.isError ? (
                    <p>{msg.content}</p>
                  ) : (
                    renderMarkdownBlocks(msg.content)
                  )}
                </div>
              </div>
            );
          })}

          {/* Starter Quick-Prompt Chips */}
          {!hasUserMessages && !isLoading && (
            <div className="pt-1">
              <p className="mb-2 text-[10px] font-medium uppercase tracking-micro text-muted">
                Quick Topics
              </p>
              <div className="flex flex-wrap gap-1.5">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-full border border-rule bg-paper px-3 py-1.5 text-left text-xs font-medium text-charcoal hover:border-forest hover:bg-sagemist/60 hover:text-forest transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Typing Indicator */}
          {isLoading && (
            <div className="flex justify-start" aria-live="polite" aria-label="Assistant is typing">
              <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-rule bg-paper px-4 py-3">
                <span className="h-1.5 w-1.5 rounded-full bg-forest/70 animate-bounce [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-forest/70 animate-bounce [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-forest/70 animate-bounce" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(inputValue);
          }}
          className="border-t border-rule bg-paper px-3.5 py-2.5 shrink-0"
        >
          {isListening && (
            <div
              role="status"
              aria-live="polite"
              className="mb-2 flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50/90 px-3 py-1 text-[11px] font-medium text-red-800"
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
              </span>
              Listening… speak your question
            </div>
          )}

          {!isListening && isTranscribing && (
            <div
              role="progressbar"
              aria-label="Transcribing voice"
              aria-busy="true"
              className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-newsprint"
            >
              <div className="voice-loading-bar h-full w-1/3 rounded-full bg-forest" />
            </div>
          )}

          {!isListening && !isTranscribing && voiceError && (
            <div
              role="alert"
              className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900"
            >
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={clearVoiceError}
                aria-label="Dismiss voice notice"
                className="shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-100 hover:text-amber-950"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          <div className="flex items-end gap-1.5">
            <textarea
              ref={inputRef}
              rows={1}
              value={inputValue}
              onChange={(e) => {
                if (isListening) {
                  stopListening();
                }
                if (voiceError) {
                  clearVoiceError();
                }
                setInputValue(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                isListening
                  ? 'Listening… speak now'
                  : isTranscribing
                    ? 'Transcribing…'
                    : 'Ask about EU rules, DPP...'
              }
              maxLength={2000}
              disabled={isLoading || isTranscribing}
              aria-label="Message EasiTex Assistant"
              className={`flex-1 resize-none rounded-2xl border bg-ivory px-3.5 py-2 text-base sm:text-sm leading-5 text-ink placeholder:text-muted/70 focus:outline-none disabled:opacity-60 min-h-[38px] max-h-24 transition-colors ${
                isListening
                  ? 'border-red-300 ring-1 ring-red-200 focus:border-red-400'
                  : 'border-rule focus:border-forest'
              }`}
            />
            <button
              type="button"
              onClick={() => toggleListening(inputValue)}
              disabled={isLoading || isTranscribing}
              aria-pressed={isListening}
              aria-label={
                isListening
                  ? 'Stop voice input'
                  : isVoiceSupported
                    ? 'Start voice input'
                    : 'Voice input unavailable'
              }
              title={
                isListening
                  ? 'Stop listening'
                  : isVoiceSupported
                    ? 'Speak your question'
                    : 'Voice input is not supported in this browser'
              }
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                isListening
                  ? 'border-red-600 bg-red-600 text-white shadow-sm hover:bg-red-700'
                  : isVoiceSupported
                    ? 'border-rule bg-ivory text-charcoal hover:border-forest hover:bg-sagemist/60 hover:text-forest'
                    : 'border-rule bg-newsprint text-muted/60 hover:border-rule hover:text-muted'
              }`}
            >
              {isListening ? (
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <rect x="6" y="6" width="12" height="12" rx="2.5" />
                </svg>
              ) : (
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19 10v2a7 7 0 01-14 0v-2"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 19v4M8 23h8" />
                </svg>
              )}
            </button>
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest text-ivory hover:bg-forest/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          <p className="mt-1.5 px-1 text-[10px] text-muted">
            AI guidance · Confirm formal filings with accredited auditors.
          </p>
        </form>
      </div>

      {/* Creative Circular Woven Seal Launcher */}
      <div className="flex flex-row-reverse items-center gap-2.5">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close EasiTex Assistant' : 'Open EasiTex Assistant'}
          className="peer relative flex h-[66px] w-[66px] items-center justify-center rounded-full border border-forest/20 bg-ivory shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-300"
        >
          {/* Outer Rotating Editorial Ring */}
          <svg
            viewBox="0 0 100 100"
            className={`absolute inset-0 h-full w-full text-forest/75 transition-opacity duration-300 ${
              isOpen ? 'opacity-25' : 'animate-[spin_20s_linear_infinite]'
            }`}
            aria-hidden="true"
          >
            <defs>
              <path
                id="easitex-seal-orbit"
                d="M 50, 50 m -38, 0 a 38,38 0 1,1 76,0 a 38,38 0 1,1 -76,0"
              />
            </defs>
            <text
              fill="currentColor"
              fontSize="9.1"
              fontWeight="600"
              letterSpacing="2.35"
            >
              <textPath href="#easitex-seal-orbit" startOffset="0%">
                EASITEX • TEXTILE AI • GUIDE •
              </textPath>
            </text>
          </svg>

          {/* Inner Circular Deep-Forest Medallion */}
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-forest text-ivory ring-2 ring-sage/35 transition-transform duration-300">
            {isOpen ? (
              <svg
                className="h-4 w-4 text-ivory transition-transform duration-200"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              /* Woven Thread + Botanical Leaf Mark */
              <svg
                className="h-5 w-5 text-sage"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3c4.5 0 8 3.2 8 7.5 0 5-4.2 8.8-8 10.5-3.8-1.7-8-5.5-8-10.5C4 6.2 7.5 3 12 3z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8.5 10.5h7M9 13.5h4.5M12 7v10"
                />
              </svg>
            )}
          </span>

          {/* Subtle Live Dot */}
          {!isOpen && (
            <span
              className="absolute top-1 right-1 flex h-3 w-3 items-center justify-center"
              aria-hidden="true"
            >
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-forest/35" />
              <span className="relative inline-flex h-2 w-2 rounded-full border border-ivory bg-forest" />
            </span>
          )}
        </button>

        {!isOpen && (
          <span className="hidden sm:inline-flex items-center rounded-full border border-rule bg-paper/95 backdrop-blur-sm px-3 py-1 text-[11px] font-medium text-charcoal shadow-sm opacity-0 translate-x-2 pointer-events-none transition-all duration-200 peer-hover:opacity-100 peer-hover:translate-x-0">
            Ask EasiTex AI
          </span>
        )}
      </div>
    </div>
  );
}
