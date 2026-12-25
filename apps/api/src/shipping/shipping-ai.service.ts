import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { AiSettingsService, type ActiveAi } from './ai-settings.service.js';

const SYSTEM = 'You estimate the PACKED shipping weight and volume of one retail product bought on Taobao/1688 (one unit, in its shipping box). Answer ONLY with JSON: {"weightKg": number, "volumeM3": number}. Be realistic and slightly generous. weightKg between 0.01 and 60, volumeM3 between 0.0001 and 0.3.';

export interface AiDims { weightKg: number; volumeM3: number; source: 'CACHE' | 'AI' }

/**
 * Fills in missing weight/volume with the LLM chosen in admin (Claude / Gemini / Grok).
 * Disabled (returns null) when no key is configured, on timeout, or on any bad answer.
 * Results are cached per product so the same product is never asked twice.
 */
@Injectable()
export class ShippingAiService {
  private readonly log = new Logger(ShippingAiService.name);
  constructor(private readonly prisma: PrismaService, private readonly settings: AiSettingsService) {}

  private norm(title: string) { return title.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 300); }
  private key(title: string, cat: string) { return createHash('sha1').update(`${cat}|${this.norm(title)}`).digest('hex'); }

  async lookup(title: unknown, categoryCode: string): Promise<AiDims | null> {
    if (typeof title !== 'string' || title.trim().length < 3) return null;
    const key = this.key(title, categoryCode);
    const hit = await this.prisma.productShippingEstimate.findUnique({ where: { key } });
    if (hit) return { weightKg: Number(hit.weightKg), volumeM3: Number(hit.volumeM3), source: 'CACHE' };
    const cfg = await this.settings.active();
    if (!cfg) return null;
    const { model } = cfg;
    try {
      const { text, usedModel } = await this.call(cfg, SYSTEM, `Product title: ${title.slice(0, 200)}\nCategory: ${categoryCode || 'unknown'}`);
      const j = { model: usedModel };
      const m = text.match(/\{[\s\S]*?\}/);
      if (!m) return null;
      const o = JSON.parse(m[0]) as { weightKg?: unknown; volumeM3?: unknown };
      const w = Number(o.weightKg), v = Number(o.volumeM3);
      if (!(w >= 0.01 && w <= 60 && v >= 0.0001 && v <= 0.3)) return null;
      const dens = w / v;
      if (dens < 5 || dens > 2000) return null;
      await this.prisma.productShippingEstimate.upsert({
        where: { key }, update: {},
        create: { key, titleSnapshot: title.slice(0, 300), categoryCode, weightKg: w, volumeM3: v, source: 'AI', model: (j.model ?? model).slice(0, 80) },
      });
      return { weightKg: w, volumeM3: v, source: 'AI' };
    } catch (e) {
      this.log.warn(`llm_failed: ${(e as Error).message}`);
      return null;
    }
  }

  /** One short completion on the given provider. Throws on HTTP error. */
  async call(cfg: ActiveAi, system: string, user: string): Promise<{ text: string; usedModel: string }> {
    const signal = AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS) || 15000);
    const json = { 'content-type': 'application/json' };
    if (cfg.provider === 'CLAUDE') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal, headers: { ...json, 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: cfg.model, max_tokens: 120, system, messages: [{ role: 'user', content: user }] }),
      });
      if (!res.ok) throw new Error(`claude_http_${res.status}`);
      const j = (await res.json()) as { content?: { type: string; text?: string }[]; model?: string };
      return { text: (j.content ?? []).map((c) => c.text ?? '').join(''), usedModel: j.model ?? cfg.model };
    }
    if (cfg.provider === 'GEMINI') {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, {
        method: 'POST', signal, headers: { ...json, 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 200, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) throw new Error(`gemini_http_${res.status}`);
      const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      return { text: (j.candidates?.[0]?.content?.parts ?? []).map((x) => x.text ?? '').join(''), usedModel: cfg.model };
    }
    const res = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST', signal, headers: { ...json, authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: cfg.model, temperature: 0, max_tokens: 120, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`grok_http_${res.status}`);
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; model?: string };
    return { text: j.choices?.[0]?.message?.content ?? '', usedModel: j.model ?? cfg.model };
  }

  /** Admin test: returns the raw answer of the active provider (no cache write). */
  async test(): Promise<{ ok: boolean; provider?: string; model?: string; answer?: string; error?: string }> {
    const cfg = await this.settings.active();
    if (!cfg) return { ok: false, error: 'IA désactivée ou clé manquante.' };
    try {
      const r = await this.call(cfg, SYSTEM, 'Product title: Robe femme coton manches longues\nCategory: vetements');
      return { ok: true, provider: cfg.provider, model: r.usedModel, answer: r.text.slice(0, 200) };
    } catch (e) { return { ok: false, provider: cfg.provider, model: cfg.model, error: (e as Error).message }; }
  }
}
