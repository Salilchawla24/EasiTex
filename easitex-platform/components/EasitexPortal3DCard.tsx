const TARGET_URL = 'https://easitex.netlify.app/';

export default function EasitexPortal3DCard() {
  return (
    <section
      aria-labelledby="easitex-3d-portal-heading"
      className="overflow-hidden border-t border-rule bg-paper py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2
              id="easitex-3d-portal-heading"
              className="mt-3 font-serif text-3xl font-bold tracking-editorial text-ink sm:text-4xl"
            >
              Explore the EasiTex Digital Sustainability Blueprint
            </h2>
          </div>
          <p className="text-xs font-medium tracking-micro uppercase text-muted">
            Click card to open ↗
          </p>
        </div>

        <div className="relative">
          {/* Layered 3D depth backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-2 -bottom-3 top-3 hidden rounded-[34px] border border-forest/15 bg-sagemist/60 sm:block"
          />

          <a
            href={TARGET_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open EasiTex Digital Sustainability Portal in a new tab"
            className="group relative block rounded-[32px] border border-forest/25 bg-gradient-to-br from-[#FAF9F5] via-[#E8F3EA]/70 to-[#FAF9F5] p-6 shadow-[0_24px_48px_-20px_rgba(20,83,45,0.2),0_10px_20px_-10px_rgba(24,24,27,0.1)] transition-colors duration-200 hover:border-forest/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-4 sm:p-10 lg:p-12"
          >
            <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
              {/* Left Info Column */}
              <div className="lg:col-span-6">
                <h3 className="font-serif text-2xl font-bold leading-[1.15] tracking-editorial text-ink transition-colors group-hover:text-forest sm:text-3xl">
                  EasiTex Digital Sustainability Portal
                </h3>

                <p className="mt-3 max-w-xl text-sm leading-[1.7] text-charcoal sm:text-base">
                  Explore our textile sustainability blueprint—covering EU compliance readiness, circular material workflows, and global trade analytics.
                </p>

                <div className="mt-6">
                  <span className="inline-flex min-h-[44px] items-center gap-2.5 rounded-full bg-forest px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-white shadow-md transition-colors duration-200 group-hover:bg-ink">
                    <span>Open EasiTex Portal</span>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M7 17L17 7" />
                      <path d="M7 7h10v10" />
                    </svg>
                  </span>
                </div>
              </div>

              {/* Right Elevated 3D Preview Card */}
              <div className="lg:col-span-6">
                <div className="relative rounded-2xl border border-ink/15 bg-paper p-4 shadow-[0_22px_40px_-16px_rgba(24,24,27,0.22),6px_8px_0_0_rgba(20,83,45,0.08)] sm:p-5">
                  <div className="flex items-center justify-between gap-3 border-b border-rule pb-3">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="h-2.5 w-2.5 rounded-full bg-rule" />
                      <span className="h-2.5 w-2.5 rounded-full bg-rule" />
                      <span className="h-2.5 w-2.5 rounded-full bg-forest/50" />
                    </div>
                    <span className="text-[10px] font-semibold tracking-micro uppercase text-forest">
                      Live Preview ↗
                    </span>
                  </div>

                  <div className="mt-4 rounded-xl border border-rule bg-ivory p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif text-lg font-bold text-ink">EasiTex</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-charcoal">
                      Sustainability intelligence &amp; trade blueprint for textile manufacturers, apparel brands, and sourcing leaders.
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      {[
                        { label: 'Scope', val: 'Textile & Fashion' },
                        { label: 'Intelligence', val: 'Circularity & ESG' },
                      ].map((cell) => (
                        <div
                          key={cell.label}
                          className="rounded-lg border border-rule bg-paper px-3 py-2"
                        >
                          <p className="text-[9px] font-semibold tracking-micro uppercase text-muted">
                            {cell.label}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] font-semibold text-ink">
                            {cell.val}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </a>
        </div>
      </div>
    </section>
  );
}
