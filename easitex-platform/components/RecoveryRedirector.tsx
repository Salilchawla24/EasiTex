'use client';

import { useEffect } from 'react';

/**
 * Fallback redirector if Supabase Auth falls back to Site URL (`/`) instead of `/admin/login`
 * when redirecting after a password recovery email link click.
 */
export default function RecoveryRedirector() {
  useEffect(() => {
    try {
      if (window.location.pathname === '/admin/login') return;
      const hash = window.location.hash;
      const search = window.location.search;
      const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : '');
      const searchParams = new URLSearchParams(search);

      const isRecoveryHash =
        hashParams.get('type') === 'recovery' && Boolean(hashParams.get('access_token'));
      const isRecoveryQuery =
        searchParams.get('type') === 'recovery' && Boolean(searchParams.get('token_hash'));
      const hasRecoveryError =
        Boolean(hashParams.get('error_description') || searchParams.get('error_description')) &&
        (hashParams.get('error_code') === 'otp_expired' ||
          searchParams.get('error_code') === 'otp_expired' ||
          window.location.pathname === '/admin');

      if (isRecoveryHash || isRecoveryQuery || hasRecoveryError) {
        window.location.replace(`/admin/login${search}${hash}`);
      }
    } catch {
      // Ignore malformed URLs.
    }
  }, []);

  return null;
}
