# Peek agent harness

The agents behind Peek: characters you snap instead of friends. Each character is written once in `characters/<slug>/`; each user gets their own version of them, with their own days, photos, memories and history.

It runs on Cloudflare (Nick's account) at https://peek-api.nick-401.workers.dev:

- **Worker** (`src/worker.ts`): the API below, plus one Durable Object per friendship whose alarm is the character's clock. It answers when a reply is due, plans their days, and checks every 15 minutes whether they'd reach out first.
- **D1** `peek`: the tables (`migrations/`). **R2** `peek-media`: every photo, served at `/media/<key>`.
- **Darkroom** container (`darkroom/`): Codex draws the characters' snaps on Barrow's ChatGPT plan.
- Characters think with GPT-6.2 Astra at low effort through Blob's gateway, paid by the ChatGPT plan Blob has for OpenAI (`MODEL` in `wrangler.jsonc` switches it).

## API

The app calls these directly. Writes are limited to 30 a minute per address; `/admin/*` (reference photos, the darkroom's sign-in) needs `Authorization: Bearer $PEEK_API_TOKEN`.

| | |
|---|---|
| `GET /characters` | who you can add, with `photo` (9:16 portrait) and `avatar` (face crop) |
| `PUT /users/:id` `{name, timezone}` | create or update a user |
| `POST /users/:id/friends/:slug` | add a character as a friend (they may say hi first) |
| `GET /users/:id/friends` | a user's friends with their last message |
| `POST /users/:id/friends/:slug/messages` `{text?, image?}` | send a text or a snap (`image`: base64 or a data URL); returns when they'll see it |
| `GET /users/:id/friends/:slug/messages?after=<id>` | the chat, oldest first |

## Work on it

```sh
cd agents && npm install
npm run chat -- juno --name <your name> --open    # chat with a hosted character (reads .env)
npm run refs -- <slug>                            # draw a new character's reference photos with Codex
npm run deploy                                    # roster, D1 migrations, Worker + darkroom, reference photos and avatars
```

A new character is a folder in `characters/` with a `character.yaml` (the format is `src/canon.ts`); draw its photos, then deploy. Deploying needs Docker running (the darkroom image) and wrangler signed in to Nick's account.

`.env` (gitignored) holds `PEEK_API_URL` and `PEEK_API_TOKEN`. The Worker's secrets are `PEEK_MODEL_KEY` (Blob gateway key) and `PEEK_API_TOKEN`. The darkroom's Codex sign-in isn't a secret (Cloudflare caps those at 5.1 KB): send base64 of a Codex `auth.json` to `PUT /admin/codex-auth` once, from a separate `CODEX_HOME=<dir> codex login --device-auth`; the darkroom keeps the refreshed copy from then on.

## How a character works

- `life.ts`: plans each day of their life a day ahead; whether they're free, busy or asleep decides when they answer.
- `context.ts` + `tools.ts`: a turn. The character reads the whole chat with its photos, what's true right now, and what they remember, then texts and snaps through tools.
- `memory.ts`: after each turn, what they should remember, what they said about their own life, and descriptions of new photos.
- `compaction.ts`: once the chat passes a size, the older part becomes a summary and the newest stays word for word.
- `harness.ts`: `receive()` and `step()`, which tie it together.
