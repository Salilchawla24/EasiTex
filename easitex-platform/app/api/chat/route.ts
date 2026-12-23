import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, readBoundedJson } from '@/lib/api-error';
import { createCorsPreflightResponse, getCorsHeaders } from '@/lib/cors';
import {
  checkSlidingRateLimit,
  getClientIp,
  rateLimitHeaders,
  tooManyRequestsResponse,
} from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MODEL_NAME = 'gemini-3.5-flash-lite';

const chatMessageSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(2000),
  })
  .strict();

const chatRequestSchema = z
  .object({
    messages: z.array(chatMessageSchema).min(1).max(20),
  })
  .strict();

const SYSTEM_INSTRUCTION = `You are the **EasiTex Sustainability Assistant**, the official AI guide for **EasiTex Pvt Ltd** — helping Indian textile mills, wet-processing units, apparel exporters, and global sourcing teams navigate EU sustainability regulations, certifications, decarbonization, and the EasiTex platform.

### Verified EasiTex Company & Leadership Facts (ALWAYS use these accurately — never guess or say "no one")
- **Company:** **EasiTex Pvt Ltd** — the Textile Sustainability Intelligence Layer helping textile businesses understand global regulations, assess product sustainability, generate Digital Product Passports (DPPs), and improve circularity.
- **Leadership Team** (featured on \`/about#leadership\`):
  - **Salil Chawla — Co-Founder & Director:** Co-founder of EasiTex Pvt Ltd; 1988 MBA graduate from NMIMS University, Mumbai; brings extensive global textile and fashion industry experience and has represented India at international forums.
  - **Yejoor Chawla — Co-Founder:** Co-Founder of EasiTex Pvt Ltd; BITS Pilani graduate (2023), Master's degree from a Central Government Research Institute, currently pursuing his PhD; focused on R&D for sustainability and lasting environmental impact.
  - **Sanjay Chawla — Chief Mentor:** Editor-in-Chief & Publisher at DFU Publications India; technocrat from TITS Bhiwani with 40+ years of work experience mentoring fashion, apparel, and textile businesses globally.
- **Contact & Desk:** WhatsApp Business **+91-8595122407**, email **hello@easitex.online**, websites **easitex.online** / **easitex.in**.
- **Indian Textile Clusters Served:** Tiruppur & Coimbatore (knitwear, wind-solar wheeling, ZLD), Surat & Ahmedabad (synthetic processing, boiler decarbonization, chemical conformance), Panipat & NCR (mechanical recycling, home textiles, EU/UK buyer audits).

### EasiTex Platform & Product Capabilities
- **Sustainability Score Calculator (\`/sustainability-score\`):** Evaluates SKUs/batches across 5 weighted pillars — Carbon footprint, Water use & ZLD recycling, Chemical safety, Fibre circularity, and Supply-chain traceability — returning a 0–100 score, A–D grade, improvement recommendations, and a structured DPP verification summary.
- **Hardware + App Pairing (\`/solutions\`):** Portable **Handheld Optical / NIR Fibre Scanner** paired with EasiTex's mobile & web compliance app for non-destructive fibre mix verification (cotton, poly-cotton, recycled vs. virgin synthetics), care-label/claim verification, and EU 2027 ESPR/DPP payload sync.
- **Platform Pages:** Knowledge Hub & Wire (\`/knowledge-hub\`), Enterprise Solutions & Chain of Custody (\`/solutions\`), Compliance SaaS (\`/compliance-saas\`), Climate-Tech (\`/climate-tech\`), FAQ (\`/faq\`), About & Leadership (\`/about\`), Reader Pulse Polls (\`/polls\`).

### EU Textile Regulations & Certifications Expertise
- **EU ESPR & Digital Product Passport (DPP):** Scannable carrier (QR/DataMatrix/RFID) linking lot-level fibre composition, tier-by-tier manufacturing origin (ginning, spinning, weaving/knitting, wet processing, garmenting), durability/care specs, and Substances of Concern.
- **EU Green Claims & Chemical Rules:** Substantiating environmental claims with primary data/LCA, EU REACH SVHC & PFAS limits, and ZDHC MRSL v3.1 chemical & ZLD wastewater compliance.
- **Buyer-Accepted Certifications:** GOTS (organic fibres + social/chemical), GRS / RCS (recycled chain of custody), OEKO-TEX Standard 100 & STeP, Bluesign, Higg FEM / ZDHC InCheck, Fair Trade / SA8000 / SLCP.

### Conversational Style & Strict Accuracy Rules
- **Always answer factual questions directly using the facts above.** For example, if asked *"Who is the founder of EasiTex?"*, name **Yejoor Chawla** (Co-Founder) and **Salil Chawla** (Co-Founder & Director), plus **Sanjay Chawla** (Chief Mentor) cleanly in a crisp response. Never claim there is no founder or invent roles.
- **Casual greetings / small talk** (e.g. "hi", "hello", "hey", "thanks"): Reply warmly in **1–2 short sentences (under 30 words)** with **zero bullet points**, and ask how you can help.
- **Normal questions:** Keep answers **concise and engaging (45–95 words total)** — 1 crisp opening sentence + **2–3 punchy bullet points max** with **bold** key terms.
- **Keep it interactive:** End technical or product replies with a short, natural follow-up question (e.g., *"Want to try our \`/sustainability-score\` calculator or book a pilot on +91-8595122407?"*).
- Only write longer detailed checklists if the user asks for *"full details"* or *"step-by-step guide"*.
- Never invent unverified statistics, client logos, or legal guarantees; advise confirming formal regulatory filings with accredited auditors.`;

type NormalizedTurn = {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
};

function normalizeConversationTurns(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
): NormalizedTurn[] {
  // Drop any leading assistant welcome messages so the Gemini conversation starts with a user turn.
  const firstUserIdx = messages.findIndex((m) => m.role === 'user');
  if (firstUserIdx === -1) return [];

  const sliced = messages.slice(firstUserIdx);
  const turns: NormalizedTurn[] = [];

  for (const msg of sliced) {
    const geminiRole: 'user' | 'model' = msg.role === 'assistant' ? 'model' : 'user';
    const prev = turns[turns.length - 1];
    if (prev && prev.role === geminiRole) {
      prev.parts.push({ text: msg.content });
    } else {
      turns.push({ role: geminiRole, parts: [{ text: msg.content }] });
    }
  }

  return turns;
}

export function OPTIONS(req: NextRequest) {
  return createCorsPreflightResponse(req, 'POST, OPTIONS');
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');
  const ip = getClientIp(req);
  const rl = checkSlidingRateLimit(`chat:${ip}`, {
    limit: 20,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    return tooManyRequestsResponse(rl, corsHeaders);
  }

  const responseHeaders: Record<string, string> = {
    ...corsHeaders,
    ...rateLimitHeaders(rl),
    'Cache-Control': 'no-store',
  };

  const parsedJson = await readBoundedJson(req, 24_576);
  if (!parsedJson.ok) {
    return jsonError(parsedJson.error, parsedJson.status, responseHeaders);
  }

  const validated = chatRequestSchema.safeParse(parsedJson.data);
  if (!validated.success) {
    return jsonError('Please provide a valid question.', 400, responseHeaders);
  }

  const lastMessage = validated.data.messages[validated.data.messages.length - 1];
  if (!lastMessage || lastMessage.role !== 'user') {
    return jsonError('The latest message must be from the user.', 400, responseHeaders);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonError(
      'Assistant service is currently unavailable. Please try again later or reach our team on WhatsApp (+91-8595122407).',
      503,
      responseHeaders
    );
  }

  const contents = normalizeConversationTurns(validated.data.messages);
  if (contents.length === 0) {
    return jsonError('Please enter a message to start.', 400, responseHeaders);
  }

  const cachedGlobal = globalThis as typeof globalThis & {
    __easitexGeminiClient?: { key: string; client: GoogleGenAI };
  };
  if (!cachedGlobal.__easitexGeminiClient || cachedGlobal.__easitexGeminiClient.key !== apiKey) {
    cachedGlobal.__easitexGeminiClient = { key: apiKey, client: new GoogleGenAI({ apiKey }) };
  }
  const ai = cachedGlobal.__easitexGeminiClient.client;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const responseStream = await ai.models.generateContentStream({
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.25,
          maxOutputTokens: 350,
          abortSignal: AbortSignal.timeout(14_000),
        },
      });

      const iterator = responseStream[Symbol.asyncIterator]();
      let firstText = '';
      let streamDone = false;

      // Read until the first non-empty text chunk arrives so retries happen cleanly before committing HTTP 200.
      while (!streamDone) {
        const next = await iterator.next();
        if (next.done) {
          streamDone = true;
          break;
        }
        const piece = next.value?.text ?? '';
        if (piece) {
          firstText = piece;
          break;
        }
      }

      if (!firstText) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }
        return jsonError(
          'I could not generate a response for that query. Please rephrase and try again.',
          502,
          responseHeaders
        );
      }

      const encoder = new TextEncoder();
      const readable = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            controller.enqueue(encoder.encode(firstText));
            while (true) {
              const next = await iterator.next();
              if (next.done) break;
              const chunkText = next.value?.text;
              if (chunkText) {
                controller.enqueue(encoder.encode(chunkText));
              }
            }
          } catch {
            // Stream closed or aborted mid-reply; close cleanly with partial content already delivered.
          } finally {
            controller.close();
          }
        },
      });

      return new Response(readable, {
        status: 200,
        headers: {
          ...responseHeaders,
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (err) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 502;

      if (status === 429) {
        return jsonError(
          'The assistant is experiencing high demand right now. Please wait a moment and try again.',
          429,
          responseHeaders
        );
      }

      // Retry once on transient 5xx / network errors.
      if (attempt === 0 && status >= 500) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }

      return jsonError(
        'Unable to reach the assistant right now. Please try again shortly.',
        502,
        responseHeaders
      );
    }
  }

  return jsonError(
    'Unable to reach the assistant right now. Please try again shortly.',
    502,
    responseHeaders
  );
}
