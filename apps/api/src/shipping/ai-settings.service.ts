import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export const AI_PROVIDERS = ['CLAUDE', 'GEMINI', 'GROK'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];
export const AI_DEFAULT_MODELS: Record<AiProvider, string> = {
  CLAUDE: 'claude-haiku-5-5',
  GEMINI: 'gemini-2.5-flash',
  GROK: 'grok-4-fast',
};
type Stored = Partial<Record<AiProvider, { model?: string; apiKey?: string }>>;
export interface ActiveAi { provider: AiProvider; model: string; apiKey: string }

@Injectable()
export class AiSettingsService {
  private cache: { at: number; v: ActiveAi | null } | null = null;
  constructor(private readonly prisma: PrismaService) {}

  private async row() {
    return this.prisma.aiSetting.upsert({ where: { id: 'default' }, update: {}, create: { id: 'default' } });
  }

  /** Public (masked) view: never returns key values. */
  async view() {
    const r = await this.row();
    const st = (r.providers ?? {}) as Stored;
    return {
      enabled: r.enabled,
      provider: r.provider,
      providers: AI_PROVIDERS.map((p) => ({
        provider: p,
        model: st[p]?.model || AI_DEFAULT_MODELS[p],
        defaultModel: AI_DEFAULT_MODELS[p],
        hasKey: !!st[p]?.apiKey,
        keyHint: st[p]?.apiKey ? `…${st[p]!.apiKey!.slice(-4)}` : null,
      })),
    };
  }

  async update(b: Record<string, unknown>) {
    const r = await this.row();
    const st = { ...((r.providers ?? {}) as Stored) };
    const data: { enabled?: boolean; provider?: string; providers?: Stored } = {};
    if (typeof b.enabled === 'boolean') data.enabled = b.enabled;
    if (b.provider !== undefined) {
      if (!AI_PROVIDERS.includes(b.provider as AiProvider)) throw new BadRequestException('Fournisseur IA invalide.');
      data.provider = b.provider as string;
    }
    const inc = b.providers as Record<string, { model?: unknown; apiKey?: unknown; clearKey?: unknown }> | undefined;
    if (inc && typeof inc === 'object') {
      for (const p of AI_PROVIDERS) {
        const x = inc[p]; if (!x) continue;
        const cur = { ...(st[p] ?? {}) };
        if (typeof x.model === 'string') cur.model = x.model.trim().slice(0, 80) || undefined;
        if (typeof x.apiKey === 'string' && x.apiKey.trim()) cur.apiKey = x.apiKey.trim().slice(0, 300);
        if (x.clearKey === true) delete cur.apiKey;
        st[p] = cur;
      }
      data.providers = st;
    }
    await this.prisma.aiSetting.update({ where: { id: 'default' }, data: data as never });
    this.cache = null;
    return this.view();
  }

  /** Active provider config, or null when disabled / no key. 30 s in-memory cache. */
  async active(): Promise<ActiveAi | null> {
    if (this.cache && Date.now() - this.cache.at < 30000) return this.cache.v;
    const r = await this.row();
    const st = (r.providers ?? {}) as Stored;
    const p = r.provider as AiProvider;
    const key = st[p]?.apiKey;
    const v = r.enabled && key ? { provider: p, model: st[p]?.model || AI_DEFAULT_MODELS[p], apiKey: key } : null;
    this.cache = { at: Date.now(), v };
    return v;
  }
}
