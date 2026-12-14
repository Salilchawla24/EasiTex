import { getAdminServiceClient, getServerClient } from './supabase';
import type { PollRecord } from './types';

export const DEFAULT_FALLBACK_POLL_ID = '00000000-0000-4000-8000-000000000001';

export const DEFAULT_FALLBACK_POLL: PollRecord = {
  id: DEFAULT_FALLBACK_POLL_ID,
  question:
    'Which EU ESPR & sustainability compliance priority is top of mind for your facility in 2026–2027?',
  option_1: 'Digital Product Passport (DPP) & lot-level traceability',
  option_2: 'ZDHC MRSL chemical inventory & wastewater compliance',
  option_3: 'Primary mill Scope 1–3 carbon & LCA footprint reporting',
  option_4: 'Fibre blend verification & recycled content auditing',
  votes_1: 0,
  votes_2: 0,
  votes_3: 0,
  votes_4: 0,
  is_active: true,
  created_at: '2026-01-01T00:00:00.000Z',
};

export interface ActivePollResult {
  poll: PollRecord | null;
  isLive: boolean;
}

export interface PollArchiveResult {
  activePoll: ActivePollResult;
  pastPolls: PollRecord[];
}

/**
 * Fetches the active B2B reader poll from Supabase (`public.polls`).
 * Returns `poll: null` when Supabase is connected and the admin has closed or deleted all active polls.
 * Falls back to `DEFAULT_FALLBACK_POLL` only when Supabase is unconfigured or the `polls` table does not exist yet.
 */
export async function getActivePoll(): Promise<ActivePollResult> {
  try {
    const sb = getServerClient();
    if (!sb) {
      return { poll: DEFAULT_FALLBACK_POLL, isLive: false };
    }

    const { data, error } = await sb
      .from('polls')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error) {
      return data
        ? { poll: data as PollRecord, isLive: true }
        : { poll: null, isLive: false };
    }
    if (error.code === '42P01') {
      return { poll: DEFAULT_FALLBACK_POLL, isLive: false };
    }
    console.error('polls query failed:', error.message);
  } catch (err) {
    console.error('polls fetch threw:', err instanceof Error ? err.message : err);
  }

  return { poll: null, isLive: false };
}

/**
 * Fetches active + closed polls ordered newest-first for the `/polls` archive.
 * Uses server-side service client when available so closed polls (`is_active = false`)
 * remain readable publicly without weakening database RLS policies.
 */
export async function getAllPolls(): Promise<PollArchiveResult> {
  try {
    const sb = getAdminServiceClient() ?? getServerClient();
    if (!sb) {
      return {
        activePoll: { poll: DEFAULT_FALLBACK_POLL, isLive: false },
        pastPolls: [],
      };
    }

    const { data, error } = await sb
      .from('polls')
      .select('id, question, option_1, option_2, option_3, option_4, votes_1, votes_2, votes_3, votes_4, is_active, created_at')
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      const rows = data as PollRecord[];
      const currentActive = rows.find((p) => p.is_active) ?? null;
      const pastPolls = rows.filter((p) => !p.is_active);
      return {
        activePoll: currentActive
          ? { poll: currentActive, isLive: true }
          : { poll: null, isLive: false },
        pastPolls,
      };
    }
    if (error?.code === '42P01') {
      return {
        activePoll: { poll: DEFAULT_FALLBACK_POLL, isLive: false },
        pastPolls: [],
      };
    }
    if (error) {
      console.error('polls archive query failed:', error.message);
    }
  } catch (err) {
    console.error('polls archive fetch threw:', err instanceof Error ? err.message : err);
  }

  return {
    activePoll: { poll: null, isLive: false },
    pastPolls: [],
  };
}
