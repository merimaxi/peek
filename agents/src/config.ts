// How the harness behaves. Where it runs and which model it calls are the Worker's vars (wrangler.jsonc).
export const config = {
  effort: { reply: 'low', proactive: 'low', memory: 'low', compaction: 'low', plan: 'low' },

  // History stays in context word for word until a turn's prompt passes this size.
  compactAtTokens: 100_000,
  keepAfterCompaction: 40, // newest messages left word for word after compacting

  // When they may reach out first.
  proactive: { minGapHours: 3, quietBefore: 9, quietAfter: 23, silenceHours: 20 },

  // How often a friendship is looked at when nothing is due sooner.
  checkEveryMs: 15 * 60_000,
} as const;

export type Effort = (typeof config.effort)[keyof typeof config.effort];
