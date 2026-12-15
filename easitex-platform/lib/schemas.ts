import { z } from 'zod';
import { CATEGORIES, FEED_TARGETS, WIRE_CATEGORIES } from './types';

export const uuidSchema = z.string().uuid('Invalid record ID.');

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Invalid slug format.');

export const searchQuerySchema = z
  .string()
  .transform((v) => v.replace(/[\u0000-\u001f\u007f]+/g, '').trim().slice(0, 120))
  .default('');

export const inquirySchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid email address, such as name@company.com.')
    .max(254, 'Email address is too long.'),
  website: z.string().max(200).optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid admin email address.').max(254),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(256),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
});

export const completeRecoverySchema = z
  .object({
    accessToken: z.string().trim().min(10).max(4096).optional(),
    refreshToken: z.string().trim().min(4).max(4096).optional(),
    tokenHash: z.string().trim().min(10).max(512).optional(),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(256, 'Password is too long.'),
  })
  .refine((v) => Boolean(v.accessToken || v.tokenHash), {
    message: 'Password recovery token is missing or expired.',
  });

export const sustainabilityInputSchema = z
  .object({
    skuName: z.string().trim().max(120).optional().default(''),
    millName: z.string().trim().max(120).optional().default(''),
    organicPct: z.coerce.number().finite().min(0).max(100).default(0),
    recycledPct: z.coerce.number().finite().min(0).max(100).default(0),
    virginPct: z.coerce.number().finite().min(0).max(100).default(100),
    renewablePct: z.coerce.number().finite().min(0).max(100).default(0),
    carbonIntensity: z.coerce.number().finite().min(0.5).max(30).default(6.5),
    transportMode: z.enum(['sea_rail', 'regional_road', 'air']).default('sea_rail'),
    waterLiters: z.coerce.number().finite().min(5).max(250).default(75),
    zldStatus: z.enum(['full_zld', 'partial_etp', 'standard']).default('partial_etp'),
    certs: z
      .object({
        zdhcLevel3: z.boolean().default(false),
        oekotex100: z.boolean().default(false),
        euReachPfasFree: z.boolean().default(false),
        gotsBluesign: z.boolean().default(false),
      })
      .strict()
      .default({
        zdhcLevel3: false,
        oekotex100: false,
        euReachPfasFree: false,
        gotsBluesign: false,
      }),
    traceabilityTier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(2),
    socialAudit: z.boolean().default(false),
  })
  .strict();

export const articleInputSchema = z.object({
  id: uuidSchema.nullable().optional(),
  title: z
    .string()
    .trim()
    .min(5, 'Headline must be between 5 and 220 characters.')
    .max(220, 'Headline must be between 5 and 220 characters.'),
  slug: slugSchema,
  category: z.enum(CATEGORIES),
  summary: z
    .string()
    .trim()
    .min(10, 'Editorial summary must be 10 to 500 characters.')
    .max(500, 'Editorial summary must be 10 to 500 characters.'),
  content: z
    .string()
    .trim()
    .min(1, 'Add the article body.')
    .max(200_000, 'Article body exceeds maximum allowed length.'),
  author_name: z.string().trim().min(1, 'Enter an author or desk name.').max(120),
  source_attribution: z.string().trim().max(160).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  read_time_minutes: z.coerce.number().int().min(1).max(120),
  cover_image_url: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => v === '' || /^https:\/\//i.test(v) || (v.startsWith('/images/') && !v.includes('..')),
      'Cover image must be an https:// URL or a /images/ path.',
    )
    .nullable()
    .optional(),
  is_featured: z.boolean().default(false),
  published: z.boolean().default(false),
});

export const articlePatchSchema = z
  .object({
    id: uuidSchema,
    published: z.boolean().optional(),
    is_featured: z.boolean().optional(),
  })
  .refine((v) => v.published !== undefined || v.is_featured !== undefined, {
    message: 'Provide published or is_featured to update.',
  });

const httpUrlSchema = z
  .string()
  .trim()
  .min(8)
  .max(2048)
  .refine((raw) => {
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'URL must start with https:// or http://.');

export const rssFeedInputSchema = z.object({
  id: uuidSchema.nullable().optional(),
  label: z.string().trim().min(2).max(120),
  default_source_name: z.string().trim().min(2).max(100),
  url: httpUrlSchema,
  feed_target: z.enum(FEED_TARGETS).default('wire'),
  is_google_news: z.boolean().default(false),
  is_active: z.boolean().default(true),
  skip_keyword_filter: z.boolean().default(false),
});

export const rssFeedPatchSchema = z
  .object({
    id: uuidSchema,
    is_active: z.boolean().optional(),
    feed_target: z.enum(FEED_TARGETS).optional(),
  })
  .refine((v) => v.is_active !== undefined || v.feed_target !== undefined, {
    message: 'Provide is_active or feed_target to update.',
  });

export const testFeedSchema = z.object({
  url: httpUrlSchema,
  label: z.string().trim().max(120).optional().default('Test Feed'),
  default_source_name: z.string().trim().max(100).optional().default('External Source'),
  is_google_news: z.boolean().optional().default(false),
  skip_keyword_filter: z.boolean().optional().default(false),
});

export const externalNewsInputSchema = z.object({
  title: z.string().trim().min(5).max(300),
  source_name: z.string().trim().min(2).max(120),
  source_url: httpUrlSchema,
  category: z.enum(WIRE_CATEGORIES),
  feed_target: z.enum(FEED_TARGETS).default('wire'),
});

export const externalNewsPatchSchema = z
  .object({
    id: uuidSchema,
    is_approved: z.boolean().optional(),
    feed_target: z.enum(FEED_TARGETS).optional(),
  })
  .refine((v) => v.is_approved !== undefined || v.feed_target !== undefined, {
    message: 'Provide is_approved or feed_target to update.',
  });

const pollUuidSchema = z
  .string()
  .trim()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    'Invalid poll ID.',
  );

export const pollVoteSchema = z
  .object({
    pollId: pollUuidSchema,
    optionNumber: z.number().int().min(1).max(4),
    website: z.string().max(200).optional().default(''),
  })
  .strict();

export const pollInputSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(5, 'Poll question must be at least 5 characters.')
      .max(300, 'Poll question cannot exceed 300 characters.'),
    option_1: z.string().trim().min(1, 'Option 1 is required.').max(180),
    option_2: z.string().trim().min(1, 'Option 2 is required.').max(180),
    option_3: z.string().trim().min(1, 'Option 3 is required.').max(180),
    option_4: z.string().trim().min(1, 'Option 4 is required.').max(180),
  })
  .strict();

export const pollPatchSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('reset'),
      id: pollUuidSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal('toggle'),
      id: pollUuidSchema,
      is_active: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal('update'),
      id: pollUuidSchema,
      question: pollInputSchema.shape.question,
      option_1: pollInputSchema.shape.option_1,
      option_2: pollInputSchema.shape.option_2,
      option_3: pollInputSchema.shape.option_3,
      option_4: pollInputSchema.shape.option_4,
    })
    .strict(),
]);

export const pollDeleteSchema = z
  .object({
    id: pollUuidSchema,
  })
  .strict();
