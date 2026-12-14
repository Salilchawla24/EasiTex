'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { PollRecord } from '@/lib/types';

type OptionTuple = {
  num: 1 | 2 | 3 | 4;
  label: string;
  votes: number;
};

export default function PopularPoll({
  initialPoll,
  isLive = true,
  compact = false,
  showArchiveLink = true,
}: {
  initialPoll: PollRecord;
  isLive?: boolean;
  compact?: boolean;
  showArchiveLink?: boolean;
}) {
  const [poll, setPoll] = useState<PollRecord>(initialPoll);
  const [selectedOption, setSelectedOption] = useState<1 | 2 | 3 | 4 | null>(null);
  const [votedOption, setVotedOption] = useState<1 | 2 | 3 | 4 | null>(null);
  const [hasVotedRecord, setHasVotedRecord] = useState(false);
  const [alreadyVotedMsg, setAlreadyVotedMsg] = useState(false);
  const [viewingResults, setViewingResults] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const storageKey = `easitex_poll_voted_${poll.id}`;

  useEffect(() => {
    setPoll(initialPoll);
  }, [initialPoll]);

  const initialTotalVotes =
    initialPoll.votes_1 + initialPoll.votes_2 + initialPoll.votes_3 + initialPoll.votes_4;

  useEffect(() => {
    try {
      // If DB votes were reset or never persisted (0 total responses), clear stale client lock.
      if (initialTotalVotes === 0) {
        window.localStorage.removeItem(storageKey);
        setVotedOption(null);
        setSelectedOption(null);
        setHasVotedRecord(false);
        setAlreadyVotedMsg(false);
        setViewingResults(false);
        return;
      }

      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        if (saved === 'recorded') {
          setHasVotedRecord(true);
          setViewingResults(true);
          return;
        }
        const parsed = Number.parseInt(saved, 10);
        if (parsed >= 1 && parsed <= 4) {
          const opt = parsed as 1 | 2 | 3 | 4;
          setVotedOption(opt);
          setSelectedOption(opt);
          setHasVotedRecord(true);
          setViewingResults(true);
          return;
        }
      }
      setVotedOption(null);
      setSelectedOption(null);
      setHasVotedRecord(false);
      setAlreadyVotedMsg(false);
      setViewingResults(false);
    } catch {
      // Ignore storage access restrictions
    }
  }, [storageKey, initialTotalVotes]);

  const options: OptionTuple[] = useMemo(
    () => [
      { num: 1, label: poll.option_1, votes: poll.votes_1 },
      { num: 2, label: poll.option_2, votes: poll.votes_2 },
      { num: 3, label: poll.option_3, votes: poll.votes_3 },
      { num: 4, label: poll.option_4, votes: poll.votes_4 },
    ],
    [poll],
  );

  const totalVotes = poll.votes_1 + poll.votes_2 + poll.votes_3 + poll.votes_4;
  const showResults = hasVotedRecord || viewingResults;

  async function handleSubmitVote() {
    if (!selectedOption || submitting || hasVotedRecord) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/poll/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pollId: poll.id,
          optionNumber: selectedOption,
          website: honeypot,
        }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        status?: 'voted' | 'already_voted';
        votedOption?: number;
        poll?: PollRecord;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.poll) {
        setErrorMsg(json.error ?? 'Could not submit your vote right now.');
        return;
      }

      setPoll(json.poll);
      setHasVotedRecord(true);
      setViewingResults(true);

      if (json.status === 'already_voted') {
        setAlreadyVotedMsg(true);
        const confirmedOpt =
          json.votedOption && json.votedOption >= 1 && json.votedOption <= 4
            ? (json.votedOption as 1 | 2 | 3 | 4)
            : null;
        if (confirmedOpt) {
          setVotedOption(confirmedOpt);
        }
        try {
          window.localStorage.setItem(storageKey, confirmedOpt ? String(confirmedOpt) : 'recorded');
        } catch {
          // Ignore storage write restriction
        }
      } else {
        setAlreadyVotedMsg(false);
        setVotedOption(selectedOption);
        try {
          window.localStorage.setItem(storageKey, String(selectedOption));
        } catch {
          // Ignore storage write restriction
        }
      }
    } catch {
      setErrorMsg('Network error submitting vote. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <aside
      aria-label="Reader Pulse Popular Poll"
      className={`rounded-2xl border border-rule bg-paper ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}
    >
      <div className={`border-b border-rule ${compact ? 'pb-2.5' : 'pb-4'}`}>
        <p className="text-[10px] font-semibold tracking-micro uppercase text-[#1B4332]">
          Reader Pulse · Popular Poll
        </p>
        <h3
          className={`font-serif font-bold leading-snug tracking-editorial text-ink ${
            compact ? 'mt-1.5 text-[15px] sm:text-base' : 'mt-2 text-lg sm:text-xl'
          }`}
        >
          {poll.question}
        </h3>
      </div>

      {!showResults ? (
        <div className={compact ? 'mt-3' : 'mt-4'}>
          <input
            type="text"
            name="website"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            className="hidden"
            aria-hidden="true"
          />
          <div
            role="radiogroup"
            aria-label={poll.question}
            className={compact ? 'space-y-1.5' : 'space-y-2.5'}
          >
            {options.map((opt) => {
              const ticked = selectedOption === opt.num;
              return (
                <button
                  key={opt.num}
                  type="button"
                  role="radio"
                  aria-checked={ticked}
                  onClick={() => {
                    setSelectedOption(opt.num);
                    setErrorMsg(null);
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-xl border text-left transition-colors ${
                    compact ? 'min-h-[38px] px-3 py-2' : 'min-h-[48px] gap-3 px-3.5 py-3'
                  } ${
                    ticked
                      ? 'border-[#1B4332] bg-[#E8F3EA]/65'
                      : 'border-rule bg-ivory/45 hover:border-[#2D6A4F]/50 hover:bg-ivory'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                      compact ? 'mt-0.5 h-4 w-4' : 'mt-0.5 h-5 w-5'
                    } ${
                      ticked
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-ink/35 bg-paper text-transparent'
                    }`}
                  >
                    <svg
                      width={compact ? '10' : '12'}
                      height={compact ? '10' : '12'}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span
                    className={`font-medium leading-snug text-ink ${
                      compact ? 'text-xs' : 'text-xs leading-relaxed sm:text-[13px]'
                    }`}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <p role="alert" className="mt-2.5 text-xs font-medium text-red-700">
              {errorMsg}
            </p>
          )}

          <button
            type="button"
            disabled={!selectedOption || submitting}
            onClick={handleSubmitVote}
            className={`w-full rounded-full bg-[#1B4332] px-5 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-[#2D6A4F] disabled:cursor-not-allowed disabled:opacity-45 ${
              compact ? 'mt-3 min-h-[38px] py-2' : 'mt-4 min-h-[44px] py-2.5'
            }`}
          >
            {submitting ? 'Submitting Vote…' : 'Submit Vote'}
          </button>

          <div
            className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-rule text-[11px] text-muted ${
              compact ? 'mt-3 pt-2.5' : 'mt-4 pt-3'
            }`}
          >
            <span>
              {totalVotes} {totalVotes === 1 ? 'response' : 'responses'}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewingResults(true)}
                className="font-semibold tracking-micro uppercase text-[#1B4332] hover:underline"
              >
                View Results
              </button>
              {showArchiveLink && (
                <Link
                  href="/polls"
                  className="font-semibold tracking-micro uppercase text-ink hover:text-[#1B4332] hover:underline"
                >
                  View Past Polls →
                </Link>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className={compact ? 'mt-3' : 'mt-4'}>
          {alreadyVotedMsg && (
            <p
              role="status"
              className="mb-3 rounded-xl border border-[#1B4332]/20 bg-[#E8F3EA]/70 px-3 py-2 text-xs font-medium text-[#1B4332]"
            >
              Your vote has already been recorded for this poll.
            </p>
          )}
          <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
            {options.map((opt) => {
              const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
              const isUserChoice = votedOption === opt.num;

              return (
                <div key={opt.num} className="space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`font-medium leading-snug text-ink ${
                          compact ? 'text-xs' : 'text-xs sm:text-[13px]'
                        }`}
                      >
                        {opt.label}
                      </p>
                      {isUserChoice && (
                        <span className="mt-1 inline-block rounded-full bg-[#E8F3EA] px-2 py-0.5 text-[10px] font-semibold tracking-micro uppercase text-[#1B4332]">
                          Your vote
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-serif text-sm font-bold tabular-nums text-[#1B4332]">
                      {pct}%
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-newsprint">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isUserChoice ? 'bg-[#1B4332]' : 'bg-[#2D6A4F]/75'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-rule text-[11px] text-muted ${
              compact ? 'mt-3.5 pt-2.5' : 'mt-5 pt-3.5'
            }`}
          >
            <span>
              {totalVotes} industry {totalVotes === 1 ? 'response' : 'responses'} ·{' '}
              {isLive ? 'Live reader tally' : 'Reader pulse'}
            </span>
            <div className="flex items-center gap-3">
              {!hasVotedRecord && (
                <button
                  type="button"
                  onClick={() => setViewingResults(false)}
                  className="font-semibold tracking-micro uppercase text-[#1B4332] hover:underline"
                >
                  ← Cast Vote
                </button>
              )}
              {showArchiveLink && (
                <Link
                  href="/polls"
                  className="font-semibold tracking-micro uppercase text-[#1B4332] hover:underline"
                >
                  View Past Polls →
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
