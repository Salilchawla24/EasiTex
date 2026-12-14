'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { formatDate } from '@/lib/format';
import type { PollRecord } from '@/lib/types';

const fieldCls =
  'min-h-[44px] w-full border border-rule bg-paper px-3.5 py-2.5 text-base text-ink placeholder:text-muted focus:border-forest focus:outline-none sm:text-sm';

type PollDraft = {
  question: string;
  option_1: string;
  option_2: string;
  option_3: string;
  option_4: string;
};

const EMPTY_POLL: PollDraft = {
  question: '',
  option_1: '',
  option_2: '',
  option_3: '',
  option_4: '',
};

function PollAdminCard({
  poll,
  isBusy,
  onEdit,
  onToggleStatus,
  onResetVotes,
  onDelete,
}: {
  poll: PollRecord;
  isBusy: boolean;
  onEdit: (poll: PollRecord) => void;
  onToggleStatus: (poll: PollRecord) => void;
  onResetVotes: (poll: PollRecord) => void;
  onDelete: (poll: PollRecord) => void;
}) {
  const totalVotes = poll.votes_1 + poll.votes_2 + poll.votes_3 + poll.votes_4;
  const rows = [
    { num: 1, label: poll.option_1, votes: poll.votes_1 },
    { num: 2, label: poll.option_2, votes: poll.votes_2 },
    { num: 3, label: poll.option_3, votes: poll.votes_3 },
    { num: 4, label: poll.option_4, votes: poll.votes_4 },
  ];

  return (
    <article
      className={`flex h-full flex-col justify-between border p-6 ${
        poll.is_active ? 'border-forest bg-paper' : 'border-rule bg-paper/85'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 border px-2.5 py-0.5 text-[10px] font-bold tracking-micro uppercase ${
                poll.is_active
                  ? 'border-forest/30 bg-[#E8F3EA] text-[#1B4332]'
                  : 'border-rule bg-ivory text-muted'
              }`}
            >
              {poll.is_active && (
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full bg-[#1B4332]"
                  aria-hidden="true"
                />
              )}
              {poll.is_active ? 'LIVE' : 'CLOSED'}
            </span>
            <span className="text-[11px] font-semibold text-muted">
              {formatDate(poll.created_at)}
            </span>
          </div>
          <span className="font-serif text-sm font-bold text-ink">
            {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
          </span>
        </div>

        <h3 className="mt-3 font-serif text-lg font-bold leading-snug text-ink">{poll.question}</h3>

        <div className="mt-4 space-y-2.5">
          {rows.map((r) => {
            const pct = totalVotes > 0 ? Math.round((r.votes / totalVotes) * 100) : 0;
            return (
              <div key={r.num} className="space-y-1">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <span className="font-medium text-charcoal">
                    {r.num}. {r.label}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-forest">
                    {r.votes} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-newsprint">
                  <div
                    className="h-full rounded-full bg-forest transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-rule pt-4 text-xs font-medium">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onEdit(poll)}
          className="min-h-[36px] border border-rule bg-white px-3 py-1.5 text-charcoal hover:border-ink disabled:opacity-50"
        >
          Edit
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onToggleStatus(poll)}
          className={`min-h-[36px] border px-3 py-1.5 transition-colors disabled:opacity-50 ${
            poll.is_active
              ? 'border-rule bg-ivory text-charcoal hover:border-ink'
              : 'border-forest/40 bg-[#E8F3EA] font-semibold text-[#1B4332] hover:bg-forest hover:text-white'
          }`}
        >
          {poll.is_active ? 'Close Poll' : 'Re-Open (Make Live)'}
        </button>

        <button
          type="button"
          disabled={isBusy || totalVotes === 0}
          onClick={() => onResetVotes(poll)}
          className="min-h-[36px] border border-rule bg-white px-3 py-1.5 text-charcoal hover:border-ink disabled:opacity-45"
        >
          Reset Votes
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDelete(poll)}
          className="min-h-[36px] border border-red-200 bg-white px-3 py-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          Delete
        </button>
      </div>
    </article>
  );
}

export default function AdminPollPanel({
  polls,
  pollsTableMissing,
  onNotice,
  onReload,
}: {
  polls: PollRecord[];
  pollsTableMissing: boolean;
  onNotice: (n: { ok: boolean; text: string } | null) => void;
  onReload: () => Promise<void>;
}) {
  const router = useRouter();
  const editorRef = useRef<HTMLFormElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<PollDraft>(EMPTY_POLL);
  const [newDraft, setNewDraft] = useState<PollDraft>(EMPTY_POLL);
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [publishingNew, setPublishingNew] = useState(false);

  const livePoll = polls.find((p) => p.is_active) ?? null;
  const archivedPolls = [...polls]
    .filter((p) => !p.is_active)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  function startEdit(poll: PollRecord) {
    setEditingId(poll.id);
    setEditDraft({
      question: poll.question,
      option_1: poll.option_1,
      option_2: poll.option_2,
      option_3: poll.option_3,
      option_4: poll.option_4,
    });
    onNotice(null);
    window.requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft(EMPTY_POLL);
  }

  async function saveEditedPoll(e: FormEvent) {
    e.preventDefault();
    if (!editingId || savingEdit) return;
    setSavingEdit(true);
    onNotice(null);

    try {
      const res = await fetch('/api/admin/poll', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          id: editingId,
          question: editDraft.question.trim(),
          option_1: editDraft.option_1.trim(),
          option_2: editDraft.option_2.trim(),
          option_3: editDraft.option_3.trim(),
          option_4: editDraft.option_4.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotice({ ok: false, text: json.error ?? 'Could not save poll edits.' });
      } else {
        setEditingId(null);
        setEditDraft(EMPTY_POLL);
        onNotice({ ok: true, text: 'Poll text updated while preserving existing votes.' });
        await onReload();
      }
    } catch {
      onNotice({ ok: false, text: 'Request failed updating poll.' });
    } finally {
      setSavingEdit(false);
    }
  }

  async function togglePollStatus(poll: PollRecord) {
    if (busyId) return;
    const nextActive = !poll.is_active;
    if (
      nextActive &&
      !window.confirm(
        `Re-open "${poll.question}"? This will close any other live poll and feature this one on the Homepage.`,
      )
    ) {
      return;
    }

    setBusyId(poll.id);
    onNotice(null);
    try {
      const res = await fetch('/api/admin/poll', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle',
          id: poll.id,
          is_active: nextActive,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotice({ ok: false, text: json.error ?? 'Could not update poll status.' });
      } else {
        onNotice({
          ok: true,
          text: nextActive
            ? 'Poll re-opened and set LIVE on Homepage & /polls.'
            : 'Poll closed and moved to Archived Polls.',
        });
        await onReload();
      }
    } catch {
      onNotice({ ok: false, text: 'Request failed changing poll status.' });
    } finally {
      setBusyId(null);
    }
  }

  async function resetVotes(poll: PollRecord) {
    if (busyId) return;
    if (
      !window.confirm(
        `Reset all 4 vote counts and voter records for "${poll.question}" back to 0?`,
      )
    ) {
      return;
    }

    setBusyId(poll.id);
    onNotice(null);
    try {
      const res = await fetch('/api/admin/poll', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset',
          id: poll.id,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotice({ ok: false, text: json.error ?? 'Could not reset votes.' });
      } else {
        onNotice({ ok: true, text: 'Poll vote counts and voter ledger reset to 0.' });
        await onReload();
      }
    } catch {
      onNotice({ ok: false, text: 'Request failed resetting votes.' });
    } finally {
      setBusyId(null);
    }
  }

  async function deletePoll(poll: PollRecord) {
    if (busyId) return;
    if (
      !window.confirm(
        `Permanently delete "${poll.question}" and all its vote records? This cannot be undone.`,
      )
    ) {
      return;
    }

    setBusyId(poll.id);
    onNotice(null);
    try {
      const res = await fetch(`/api/admin/poll?id=${encodeURIComponent(poll.id)}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotice({ ok: false, text: json.error ?? 'Could not delete poll.' });
      } else {
        if (editingId === poll.id) cancelEdit();
        onNotice({ ok: true, text: 'Poll permanently deleted.' });
        await onReload();
        router.refresh();
      }
    } catch {
      onNotice({ ok: false, text: 'Request failed deleting poll.' });
    } finally {
      setBusyId(null);
    }
  }

  async function publishNewPoll(e: FormEvent) {
    e.preventDefault();
    if (publishingNew) return;
    setPublishingNew(true);
    onNotice(null);

    try {
      const res = await fetch('/api/admin/poll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: newDraft.question.trim(),
          option_1: newDraft.option_1.trim(),
          option_2: newDraft.option_2.trim(),
          option_3: newDraft.option_3.trim(),
          option_4: newDraft.option_4.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotice({ ok: false, text: json.error ?? 'Could not publish new poll.' });
      } else {
        setNewDraft(EMPTY_POLL);
        onNotice({
          ok: true,
          text: 'Published new LIVE Popular Poll (previous live poll automatically closed).',
        });
        await onReload();
      }
    } catch {
      onNotice({ ok: false, text: 'Request failed publishing new poll.' });
    } finally {
      setPublishingNew(false);
    }
  }

  return (
    <div className="space-y-8">
      {pollsTableMissing && (
        <div className="border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          The <code className="font-semibold">public.polls</code> table was not found in Supabase.
          Run <code className="font-semibold">supabase/schema.sql</code> in Supabase SQL Editor to
          enable poll voting and admin controls.
        </div>
      )}

      {/* 1. TOP: Launch New Poll Form */}
      <form onSubmit={publishNewPoll} className="grid gap-4 border border-rule bg-paper p-6 sm:p-8">
        <div className="border-b border-rule pb-3">
          <p className="text-[10px] font-semibold tracking-micro uppercase text-forest">
            Launch New Poll
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-ink">
            Publish a fresh 4-option Popular Poll
          </h2>
          <p className="mt-1 text-xs text-muted">
            Publishing a new poll automatically closes the previous live poll and features the new poll on the homepage with 0 votes.
          </p>
        </div>

        <div>
          <label
            htmlFor="poll-new-q"
            className="mb-1 block text-xs font-semibold tracking-micro uppercase text-charcoal"
          >
            New Poll Question
          </label>
          <input
            id="poll-new-q"
            required
            placeholder="e.g., What is your mill's biggest hurdle for EU ESPR 2027 readiness?"
            value={newDraft.question}
            onChange={(e) => setNewDraft((d) => ({ ...d, question: e.target.value }))}
            className={fieldCls}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {([1, 2, 3, 4] as const).map((n) => {
            const key = `option_${n}` as const;
            return (
              <div key={n}>
                <label
                  htmlFor={`poll-new-${n}`}
                  className="mb-1 block text-xs font-semibold tracking-micro uppercase text-charcoal"
                >
                  Option {n}
                </label>
                <input
                  id={`poll-new-${n}`}
                  required
                  placeholder={`Option ${n}`}
                  value={newDraft[key]}
                  onChange={(e) => setNewDraft((d) => ({ ...d, [key]: e.target.value }))}
                  className={fieldCls}
                />
              </div>
            );
          })}
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={publishingNew}
            className="min-h-[44px] bg-ink px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-paper transition-colors hover:bg-forest disabled:opacity-60"
          >
            {publishingNew ? 'Publishing…' : 'Publish New Poll'}
          </button>
        </div>
      </form>

      {/* Inline Editor when editing any Live or Archived Poll */}
      {editingId && (
        <form
          ref={editorRef}
          onSubmit={saveEditedPoll}
          className="grid gap-4 border-2 border-forest bg-white p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
            <div>
              <p className="text-[10px] font-semibold tracking-micro uppercase text-forest">
                Edit Poll (Preserves Vote Counts)
              </p>
              <h2 className="mt-1 font-serif text-xl font-bold text-ink">
                Fix typos or update poll text
              </h2>
            </div>
            <button
              type="button"
              onClick={cancelEdit}
              className="text-xs font-semibold tracking-micro uppercase text-muted hover:text-ink"
            >
              Cancel Edit
            </button>
          </div>

          <div>
            <label
              htmlFor="poll-edit-q"
              className="mb-1 block text-xs font-semibold tracking-micro uppercase text-charcoal"
            >
              Question
            </label>
            <input
              id="poll-edit-q"
              required
              value={editDraft.question}
              onChange={(e) => setEditDraft((d) => ({ ...d, question: e.target.value }))}
              className={fieldCls}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {([1, 2, 3, 4] as const).map((n) => {
              const key = `option_${n}` as const;
              return (
                <div key={n}>
                  <label
                    htmlFor={`poll-edit-${n}`}
                    className="mb-1 block text-xs font-semibold tracking-micro uppercase text-charcoal"
                  >
                    Option {n}
                  </label>
                  <input
                    id={`poll-edit-${n}`}
                    required
                    value={editDraft[key]}
                    onChange={(e) => setEditDraft((d) => ({ ...d, [key]: e.target.value }))}
                    className={fieldCls}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={savingEdit}
              className="min-h-[44px] bg-forest px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink disabled:opacity-60"
            >
              {savingEdit ? 'Saving…' : 'Save Poll Changes'}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="min-h-[44px] border border-rule bg-paper px-5 py-2.5 text-xs font-semibold tracking-micro uppercase text-charcoal hover:border-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* 2. MIDDLE: Live Homepage Poll */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-rule pb-3">
          <div>
            <p className="text-[10px] font-semibold tracking-micro uppercase text-forest">
              Live Homepage Poll
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-ink">
              Currently featured on the homepage
            </h2>
          </div>
          <span className="text-xs text-muted">
            Only one poll is live on the homepage at a time.
          </span>
        </div>

        {livePoll ? (
          <PollAdminCard
            poll={livePoll}
            isBusy={busyId === livePoll.id}
            onEdit={startEdit}
            onToggleStatus={togglePollStatus}
            onResetVotes={resetVotes}
            onDelete={deletePoll}
          />
        ) : (
          <div className="border border-rule bg-paper p-6 text-sm text-charcoal">
            No poll is currently LIVE on the homepage. Publish a new poll above or re-open an archived poll below.
          </div>
        )}
      </section>

      {/* 3. BOTTOM: Archived Polls */}
      <section className="space-y-4">
        <div className="border-b border-rule pb-3">
          <p className="text-[10px] font-semibold tracking-micro uppercase text-forest">
            Archived Polls ({archivedPolls.length})
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-ink">
            Past &amp; closed polls
          </h2>
        </div>

        {archivedPolls.length === 0 ? (
          <div className="border border-rule bg-paper p-6 text-sm text-muted">
            No archived polls yet. Closed polls appear here automatically when a new poll is published or when you close the live poll.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {archivedPolls.map((poll) => (
              <PollAdminCard
                key={poll.id}
                poll={poll}
                isBusy={busyId === poll.id}
                onEdit={startEdit}
                onToggleStatus={togglePollStatus}
                onResetVotes={resetVotes}
                onDelete={deletePoll}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
