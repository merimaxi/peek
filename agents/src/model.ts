// Model calls, through Blob's gateway (OpenAI-shaped chat completions), so they're paid by a plan.
import { env } from 'cloudflare:workers';
import OpenAI from 'openai';
import { z } from 'zod';
import type { Effort } from './config.ts';

let cached: OpenAI | null = null;
const client = () => (cached ??= new OpenAI({ baseURL: env.GATEWAY_URL, apiKey: env.PEEK_MODEL_KEY, maxRetries: 3, timeout: 5 * 60_000 }));
export const model = () => env.MODEL;

export type Part = OpenAI.Chat.ChatCompletionContentPart;
type Msg = OpenAI.Chat.ChatCompletionMessageParam;

export const text = (t: string): Part => ({ type: 'text', text: t });
/** An image by URL. `low` detail keeps older photos cheap in context; `high` for ones that matter now. */
export const image = (url: string, detail: 'low' | 'high' = 'high'): Part => ({ type: 'image_url', image_url: { url, detail } });

export type ToolResult = string | { text: string; images: { label: string; url: string }[] };

export type Tool<S extends z.ZodObject = z.ZodObject> = {
  name: string;
  description: string;
  input: S;
  run: (args: z.infer<S>) => Promise<ToolResult>;
};

export const tool = <S extends z.ZodObject>(t: Tool<S>) => t as unknown as Tool;

export type Usage = { promptTokens: number; completionTokens: number; cachedTokens: number };
export type Call = { tool: string; args: unknown; result: string };

const addUsage = (u: Usage, r: OpenAI.Chat.ChatCompletion) => {
  u.promptTokens += r.usage?.prompt_tokens ?? 0;
  u.completionTokens += r.usage?.completion_tokens ?? 0;
  u.cachedTokens += r.usage?.prompt_tokens_details?.cached_tokens ?? 0;
};

/**
 * Runs the model with tools until it stops calling them. Tool calls run in order, since
 * their order is the order messages are sent. Images a tool returns follow its result.
 */
export async function runAgent(opts: { system: string; user: Part[]; tools: Tool[]; effort: Effort; maxSteps?: number }) {
  const messages: Msg[] = [{ role: 'system', content: opts.system }, { role: 'user', content: opts.user }];
  const tools = opts.tools.map((t) => ({
    type: 'function' as const,
    function: { name: t.name, description: t.description, parameters: z.toJSONSchema(t.input) as Record<string, unknown> },
  }));
  const usage: Usage = { promptTokens: 0, completionTokens: 0, cachedTokens: 0 };
  const calls: Call[] = [];
  let contextTokens = 0;
  let thoughts = '';

  for (let step = 0; step < (opts.maxSteps ?? 10); step++) {
    const r = await client().chat.completions.create({
      model: model(), max_tokens: 16_000, reasoning_effort: opts.effort, messages, tools,
    });
    addUsage(usage, r);
    if (step === 0) contextTokens = r.usage?.prompt_tokens ?? 0;
    const msg = r.choices[0].message;
    if (msg.content) thoughts += (thoughts ? '\n' : '') + msg.content;
    messages.push(msg as Msg); // keeps the gateway's reasoning blocks for the next step
    if (!msg.tool_calls?.length) break;

    const images: Part[] = [];
    for (const tc of msg.tool_calls) {
      if (tc.type !== 'function') continue;
      const t = opts.tools.find((x) => x.name === tc.function.name);
      let result: ToolResult;
      let args: unknown;
      try {
        args = JSON.parse(tc.function.arguments || '{}');
        const parsed = t?.input.safeParse(args);
        if (!t) result = `No tool named ${tc.function.name}.`;
        else if (!parsed?.success) result = `Invalid input: ${parsed?.error.message}`;
        else result = await t.run(parsed.data);
      } catch (e) {
        result = `Failed: ${(e as Error).message}`;
      }
      const resultText = typeof result === 'string' ? result : result.text;
      calls.push({ tool: tc.function.name, args, result: resultText });
      messages.push({ role: 'tool', tool_call_id: tc.id, content: resultText });
      if (typeof result !== 'string') for (const im of result.images) images.push(text(im.label), image(im.url));
    }
    if (images.length) messages.push({ role: 'user', content: images });
  }
  return { usage, calls, thoughts, contextTokens };
}

/** One call whose answer must match `schema`. */
export async function json<S extends z.ZodType>(opts: { name: string; schema: S; system: string; user: Part[]; effort: Effort }) {
  const r = await client().chat.completions.create({
    model: model(), max_tokens: 32_000, reasoning_effort: opts.effort,
    messages: [{ role: 'system', content: opts.system }, { role: 'user', content: opts.user }],
    response_format: { type: 'json_schema', json_schema: { name: opts.name, schema: z.toJSONSchema(opts.schema) as Record<string, unknown> } },
  });
  const usage: Usage = { promptTokens: 0, completionTokens: 0, cachedTokens: 0 };
  addUsage(usage, r);
  const raw = r.choices[0].message.content ?? '';
  const value = opts.schema.parse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''))) as z.infer<S>;
  return { value, usage, raw };
}

/** One plain-text call. */
export async function write(opts: { system: string; user: Part[]; effort: Effort }) {
  const r = await client().chat.completions.create({
    model: model(), max_tokens: 32_000, reasoning_effort: opts.effort,
    messages: [{ role: 'system', content: opts.system }, { role: 'user', content: opts.user }],
  });
  const usage: Usage = { promptTokens: 0, completionTokens: 0, cachedTokens: 0 };
  addUsage(usage, r);
  return { text: r.choices[0].message.content ?? '', usage };
}
