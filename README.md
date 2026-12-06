# Peek

AI friends that feel like people. Add someone who holds you to things, someone who explains things, a cook, a strength coach, and text them like anyone else.

Built with Expo (SDK 58), Expo Router and TypeScript.

## Run

```bash
npm install
npx expo start
```

Press `i` for the iOS simulator, `a` for Android, or `w` for web.

## Layout

| Path | What it is |
| --- | --- |
| `src/app/(tabs)/index.tsx` | Chat list: filters, story rings, friend emojis, new-chat button |
| `src/app/(tabs)/discover.tsx` | Discover: full-screen For You feed and Browse (search, quick add) |
| `src/app/(tabs)/me.tsx` | Your profile and the ranked 1–8 Best Friends list |
| `src/app/chat/[id].tsx` | Conversation |
| `src/app/persona/[id].tsx` | Friend profile: photo header, chips, actions, cards |
| `src/app/story/[id].tsx` | Story viewer |
| `src/data/personas.ts` | The cast: who they are, how they text, starters, stories, photos |
| `src/store/peek.ts` | Friends, threads, streaks (Zustand, persisted) |
| `src/app/api/chat+api.ts` | Server route that gets each reply from the Claude Code binary |
| `src/lib/ai.ts` | Client side of the reply engine |
| `src/constants/theme.ts` | Design tokens and the rules of the system |

## Design

The UI follows Snapchat's and TikTok's real dark screens (App Store screenshots and annotated captures of the chat list, add-friends, profile and feed), not a generic dark theme:

- Near-black page (`Colors.bg`) with content grouped in rounded cards (`Colors.card`). Feed and stories are true black.
- One brand color (`Colors.accent`) for the primary action and "new" state; one semantic color (`Colors.chat`) for incoming messages.
- Fully rounded controls: pill buttons, pill search field, circle icon buttons. The one primary nav action is an accent circle.
- System type at medium and semibold. Section headers are title case above a card; caps are only for chat sender labels.
- Chat list rows show a status word, not a preview, with streak and friend emoji on the right and a Reply pill when unread.
- Chat has no bubbles: a colored rule and a caps sender label.
- A friend's profile opens on their photo, with the avatar and name on its lower edge.
- No blur, glows or entrance animations. Gradients only as scrims over photos.

Tokens and rules live in `src/constants/theme.ts`.

## The cast

`src/data/personas.ts`. Each person has a `bio` (who they are), a `voice` (how they text, read only by the reply engine), a `greeting` and `starters`. Write them as specific people with a job and a city, not as mascots: no slogans, no hype, no emoji unless that is how the person texts.

## Replies

Chats are answered by a server route, `src/app/api/chat+api.ts`. For now each reply is one headless run of the Claude Code binary on the machine running the dev server (`claude -p`), under whatever account that binary is signed in to. The run has no tools, no MCP servers, no skills and an empty working directory, so text from the phone can only produce a reply.

1. Sign the binary in once: `claude auth login`. If `claude` is not on your PATH, the route also finds the copy bundled with the Claude desktop app (`~/Library/Application Support/Claude/claude-code/<version>/<build>/claude.app/Contents/MacOS/claude`), or set `PEEK_CLAUDE_BIN`.
2. Run `npx expo start`.

`PEEK_MODEL` picks the model (default `sonnet`; any alias or id the binary accepts).

Where the app looks for the route:

- Web: same origin.
- Device, development build: the dev server.
- Device, release build: `EXPO_PUBLIC_PEEK_API_URL` (set in `.env.local` at build time).

Until the binary is signed in the route answers 503 and the app falls back to a tiny on-device demo script, so the UI stays usable. Any other failure shows "Couldn't reach …  Tap to retry" instead of faking a reply.

This engine is for development on your own machine. It cannot serve real users: before launch, replace it with a hosted route that calls the Claude API.

## Feel

- `src/components/Tap.tsx` is the only pressable: feedback on touch-down, a haptic on every press.
- `src/lib/haptics.ts` is the haptic vocabulary (tap, select, send, receive, success, grab).
- Stories: tap to advance, tap the left third to go back, hold to pause, drag down to dismiss.
- Chats: swipe right from anywhere to go back.
- Judge speed on a release build (`npx expo run:ios --configuration Release --device`); development builds are several times slower.

## Logo

`tools/draw-logo.swift` draws the mark and exports every icon size: `swift tools/draw-logo.swift assets/images`.

## Before launch

- Persona photos are Unsplash placeholders of real people. Replace them with generated or licensed portraits.
- Replace the Claude Code reply engine with a hosted route on the Claude API, with rate limiting and auth.
