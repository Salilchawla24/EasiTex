export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const EASITEX_FAQS: FaqItem[] = [
  {
    id: 'what-is-easitex',
    question: '1. What is EasiTex?',
    answer:
      'EasiTex is a sustainability and compliance platform that helps textile businesses understand regulations, assess sustainability, and improve product circularity.',
  },
  {
    id: 'regulations-covered',
    question: '2. What regulations does EasiTex cover?',
    answer:
      'EasiTex tracks global and European textile mandates including the EU Ecodesign for Sustainable Products Regulation (ESPR) and Digital Product Passport (DPP) requirements, EU REACH / PFAS chemical restrictions, ZDHC MRSL v3.1, and certification alignment across GOTS, GRS, OEKO-TEX, and ISO 14040 LCA.',
  },
  {
    id: 'espr-compliance',
    question: '3. Can EasiTex help with ESPR compliance?',
    answer:
      'Yes. EasiTex structures batch-level fibre composition, tier-by-tier supply chain origin (ginning, spinning, wet processing, and garmenting), chemical conformance logs, and environmental intensity records to align textile exporters with upcoming EU ESPR rules.',
  },
  {
    id: 'assess-product-sustainability',
    question: '4. Can EasiTex assess product sustainability?',
    answer:
      'Yes. Through our Sustainability Score Calculator, mills and manufacturers can evaluate individual SKUs or fabric batches across five weighted pillars—carbon footprint, water use and ZLD recycling, chemical safety, fibre circularity, and supply-chain traceability—receiving a 0–100 score, A–D readiness grade, and actionable improvement steps.',
  },
  {
    id: 'generate-dpp',
    question: '5. Can EasiTex generate a Digital Product Passport?',
    answer:
      'Yes. Once you complete a batch assessment or upload lot-level production metrics, EasiTex generates a structured DPP verification summary with GS1-compatible compliance attributes that can be reviewed and shared with global buyers and audit teams.',
  },
  {
    id: 'reliable-sources',
    question: '6. Are EasiTex AI answers supported by reliable sources?',
    answer:
      'Yes. EasiTex guidance and Knowledge Hub briefings are grounded in primary EU legislative texts, established textile chemical standards (such as ZDHC and REACH), and verified trade dispatches—accompanied by clear source attribution whenever regulatory intelligence or industry wire items are surfaced.',
  },
];
