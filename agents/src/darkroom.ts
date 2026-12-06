// The container where Codex draws snaps, on the ChatGPT plan it's signed in with.
import { Container } from '@cloudflare/containers';

export class Darkroom extends Container<Env> {
  defaultPort = 8080;
  sleepAfter = '10m';
  enableInternet = true;

  /**
   * Codex's sign-in (base64 of its auth.json) lives here. Codex refreshes it as it goes, so the newest
   * copy is kept after every drawing and handed to each new container.
   */
  async seed(auth: string) {
    await this.ctx.storage.put('codexAuth', auth);
  }

  async draw(prompt: string, refs: { label: string; key: string }[]) {
    const auth = await this.ctx.storage.get<string>('codexAuth');
    if (!auth) throw new Error('the darkroom has no Codex sign-in: PUT /admin/codex-auth');
    await this.startAndWaitForPorts({ startOptions: { envVars: { CODEX_AUTH_JSON: auth } } });
    const files = await Promise.all(refs.map(async (r) => {
      const obj = await this.env.MEDIA.get(r.key);
      return obj ? { label: r.label, data: Buffer.from(await obj.arrayBuffer()).toString('base64') } : null;
    }));
    const res = await this.containerFetch('http://darkroom/draw', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt, refs: files.filter(Boolean) }),
    });
    if (!res.ok) throw new Error(`darkroom ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const out = await res.json<{ jpeg: string; width: number; height: number; auth: string | null }>();
    if (out.auth && out.auth !== auth) await this.ctx.storage.put('codexAuth', out.auth);
    return { bytes: new Uint8Array(Buffer.from(out.jpeg, 'base64')), width: out.width, height: out.height };
  }
}
