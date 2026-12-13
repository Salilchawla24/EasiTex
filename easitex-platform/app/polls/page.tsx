import type { Metadata } from 'next';
import Link from 'next/link';
import PopularPoll from '@/components/PopularPoll';
import { formatDate } from '@/lib/format';
import { getAllPolls } from '@/lib/polls';
import type { PollRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Reader Pulse & Poll Archive',
  description:
    'Vote in the active EasiTex textile compliance poll and explore archived industry reader tallies on EU ESPR, ZDHC MRSL, carbon LCA, and traceability.',
};

function ClosedPollCard({ poll }: { poll: PollRecord }) {
  const totalVotes = poll.votes_1 + poll.votes_2 + poll.votes_3 + poll.votes_4;
  const rows = [
    { num: 1, label: poll.option_1, votes: poll.votes_1 },
    { num: 2, label: poll.option_2, votes: poll.votes_2 },
    { num: 3, label: poll.option_3, votes: poll.votes_3 },
    { num: 4, label: poll.option_4, votes: poll.votes_4 },
  ];
  const maxVotes = Math.max(...rows.map((r) => r.votes), 0);

  return (
    <article className="flex h-full flex-col justify-between rounded-2xl border border-rule bg-paper p-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3 text-[10px] font-semibold tracking-micro uppercase">
          <time dateTime={poll.created_at} className="text-muted">
            {formatDate(poll.created_at)}
          </time>
          <span className="rounded-full border border-rule bg-ivory px-2.5 py-0.5 text-muted">
            CLOSED · FINAL RESULTS
          </span>
        </div>

        <h3 className="mt-3.5 font-serif text-lg font-bold leading-snug tracking-editorial text-ink sm:text-xl">
          {poll.question}
        </h3>

        <div className="mt-5 space-y-3.5">
          {rows.map((row) => {
            const pct = totalVotes > 0 ? Math.round((row.votes / totalVotes) * 100) : 0;
            const isLeader = maxVotes > 0 && row.votes === maxVotes;

            return (
              <div key={row.num} className="space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs leading-snug sm:text-[13px] ${
                        isLeader ? 'font-semibold text-ink' : 'font-medium text-charcoal'
                      }`}
                    >
                      {row.label}
                    </p>
                    {isLeader && (
                      <span className="mt-1 inline-block rounded-full bg-[#E8F3EA] px-2 py-0.5 text-[10px] font-semibold tracking-micro uppercase text-[#1B4332]">
                        Top Choice
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 font-serif text-sm font-bold tabular-nums ${
                      isLeader ? 'text-[#1B4332]' : 'text-muted'
                    }`}
                  >
                    {pct}%
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-newsprint">
                  <div
                    className={`h-full rounded-full ${
                      isLeader ? 'bg-[#1B4332]' : 'bg-[#2D6A4F]/55'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-2 border-t border-rule pt-3.5 text-[11px] text-muted">
        <span>
          {totalVotes} industry {totalVotes === 1 ? 'response' : 'responses'}
        </span>
        <span className="font-semibold tracking-micro uppercase text-[#1B4332]">
          Final Tally
        </span>
      </div>
    </article>
  );
}

export default async function PollsArchivePage() {
  const { activePoll, pastPolls } = await getAllPolls();
  const showActivePoll = activePoll.isLive || pastPolls.length === 0;

  return (
    <div className="bg-ivory">
      {/* Editorial Header */}
      <section className="border-b border-rule bg-paper py-10 sm:py-14 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold tracking-micro uppercase text-[#1B4332]">
              Reader Pulse · Industry Polls
            </p>
            <h1 className="mt-3 font-serif text-3xl font-bold leading-[1.12] tracking-editorial text-ink sm:text-4xl lg:text-5xl">
              Textile Compliance Poll Archive
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-charcoal sm:text-lg">
              Weigh in on this week’s industry compliance question and review final reader benchmarks across EU ESPR readiness, wet processing, and mill decarbonization.
            </p>
          </div>
        </div>
      </section>

      {/* Current Active Poll (rendered when an active poll is open or preview fallback applies) */}
      {showActivePoll && (
        <section className="border-b border-rule py-10 sm:py-14">
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
            <div className="mx-auto max-w-2xl">
              <PopularPoll
                initialPoll={activePoll.poll}
                isLive={activePoll.isLive}
                showArchiveLink={false}
              />
            </div>
          </div>
        </section>
      )}

      {/* Past / Closed Polls Grid */}
      <section className="py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
            <div>
              <p className="text-[11px] font-semibold tracking-micro uppercase text-[#1B4332]">
                Closed Benchmarks
              </p>
              <h2 className="mt-1 font-serif text-2xl font-bold tracking-editorial text-ink sm:text-3xl">
                Past Industry Polls
              </h2>
            </div>
            <Link
              href="/knowledge-hub"
              className="text-xs font-semibold tracking-micro uppercase text-[#1B4332] hover:underline"
            >
              Read Knowledge Hub →
            </Link>
          </div>

          {pastPolls.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-rule bg-paper px-6 py-12 text-center">
              <p className="font-serif text-xl font-semibold text-ink">
                No closed polls archived yet.
              </p>
              <p className="mt-2 text-sm text-muted">
                As new Reader Pulse polls are published from the editorial desk, completed poll tallies will be archived here automatically.
              </p>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {pastPolls.map((poll) => (
                <ClosedPollCard key={poll.id} poll={poll} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
