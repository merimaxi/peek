// Secrets the Worker is given (wrangler secret put), on top of what `wrangler types` writes from wrangler.jsonc.
declare namespace Cloudflare {
  interface Env {
    PEEK_MODEL_KEY: string;  // Blob gateway key: model calls paid by Barrow's plans
    PEEK_API_TOKEN: string;  // what the app sends as Bearer
  }
}

interface Env {
  PEEK_MODEL_KEY: string;
  PEEK_API_TOKEN: string;
}

declare module '*.yaml' {
  const text: string;
  export default text;
}
