import Link from 'next/link';

export default function ForbiddenPage() {
  return (
    <section className="bg-ivory py-16 sm:py-24">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-xl rounded-[28px] border border-rule bg-paper p-8 text-center sm:p-10">
          <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
            403 · Access Restricted
          </p>
          <h1 className="mt-3 font-serif text-3xl font-bold tracking-editorial text-ink sm:text-4xl">
            You do not have permission to view this page
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-charcoal">
            This area is restricted to authorized EasiTex administrators. If you believe this is an error, sign in with an authorized account or return to the homepage.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-full bg-forest px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink"
            >
              Return Home →
            </Link>
            <Link
              href="/admin/login"
              className="inline-flex min-h-[44px] items-center rounded-full border border-rule bg-ivory px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-ink transition-colors hover:border-forest hover:bg-sagemist"
            >
              Admin Sign In
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
