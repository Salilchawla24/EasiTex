import WireImage from '@/components/WireImage';

interface LeaderProfile {
  name: string;
  role: string;
  bio: string;
  imageSrc: string;
  imageClass: string;
}

const LEADERS: LeaderProfile[] = [
  {
    name: 'Salil Chawla',
    role: 'Co-Founder & Director',
    bio: 'Co-founder of EasiTex Pvt Ltd, Salil Chawla is a 1988 MBA graduate from NMIMS University, Mumbai. He brings extensive global experience in the textile and fashion industry and has represented India at several international forums. He remains deeply committed to serving the trade.',
    imageSrc: '/images/leader-salil-chawla.png',
    imageClass: 'h-full w-full scale-[1.12] object-cover object-center',
  },
  {
    name: 'Yejoor Chawla',
    role: 'Co-Founder',
    bio: 'Co-Founder of EasiTex Pvt Ltd, Yejoor Chawla graduated from BITS Pilani in 2023 and subsequently completed his Master’s degree from a Central Government Research Institute. He is currently pursuing his PhD and remains deeply committed to research and development, driven by a vision to create meaningful and lasting impact on society and the planet.',
    imageSrc: '/images/leader-yejoor-chawla.jpg',
    imageClass: 'h-full w-full object-cover object-top',
  },
  {
    name: 'Sanjay Chawla',
    role: 'Chief Mentor',
    bio: 'Mentoring Fashion, Apparel and Textile businesses globally. Editor-in-Chief and Publisher, DFU Publications India. Technocrat, TITS Bhiwani, with 40 years of work experience.',
    imageSrc: '/images/leader-chief-mentor.jpg',
    imageClass: 'h-full w-full scale-[1.18] object-cover object-[50%_58%]',
  },
];

const CREDENTIALS = [
  'NMIMS University',
  'BITS Pilani',
  'Global Textile & Fashion Experience',
  'International Forums',
  '40+ Years of Work Experience',
];

export default function LeadershipSection({
  surface = 'paper',
  borderClass = 'border-t border-rule',
}: {
  surface?: 'ivory' | 'paper';
  borderClass?: string;
}) {
  const sectionBg = surface === 'ivory' ? 'bg-ivory' : 'bg-paper';
  const cardBg = surface === 'ivory' ? 'bg-paper' : 'bg-ivory';

  return (
    <section id="leadership" className={`${borderClass} ${sectionBg} py-12 sm:py-16 lg:py-20`}>
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
            The People Behind EasiTex
          </p>
          <h2 className="mt-2 font-serif text-3xl font-bold leading-tight tracking-editorial text-ink sm:text-4xl">
            Experience That Understands the Industry
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-charcoal sm:text-base">
            EasiTex brings together industry experience, entrepreneurial vision and professional mentorship to support businesses navigating sustainability and compliance.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {LEADERS.map((leader) => (
            <article
              key={leader.name}
              className={`flex h-full flex-col rounded-[24px] border border-rule ${cardBg} p-6 sm:p-7`}
            >
              <div className="flex justify-center pb-5 pt-1">
                <div className="h-32 w-32 overflow-hidden rounded-full border border-rule bg-paper ring-4 ring-sagemist sm:h-36 sm:w-36">
                  <WireImage
                    src={leader.imageSrc}
                    fallbackSrc="/images/panoramic-inspection.jpg"
                    alt={`${leader.name} — ${leader.role}`}
                    className={leader.imageClass}
                  />
                </div>
              </div>

              <div className="flex flex-1 flex-col border-t border-rule pt-5">
                <p className="text-[10px] font-semibold tracking-micro uppercase text-forest">
                  {leader.role}
                </p>
                <h3 className="mt-1.5 font-serif text-2xl font-bold tracking-editorial text-ink">
                  {leader.name}
                </h3>
                <p className="mt-3 text-sm leading-[1.7] text-charcoal">{leader.bio}</p>
              </div>
            </article>
          ))}
        </div>

        <div
          className={`mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 rounded-2xl border border-rule ${cardBg} px-5 py-4 text-xs font-semibold text-ink sm:text-sm`}
        >
          {CREDENTIALS.map((cred, idx) => (
            <div key={cred} className="flex items-center gap-2.5">
              {idx > 0 && <span className="h-1.5 w-1.5 rounded-full bg-forest" aria-hidden="true" />}
              <span>{cred}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
