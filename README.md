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
| `src/app/(tabs)/index.tsx` | Chats: stories row and the chat list |
| `src/app/(tabs)/discover.tsx` | Discover: full-screen For You feed and Browse (search, quick add) |
| `src/app/(tabs)/me.tsx` | Your profile and the ranked best friends list (up to 8) |
| `src/app/chat/[id].tsx` | Conversation: text, photos, video, disappearing messages |
| `src/app/chat-options/[id].tsx` | Sheet for when a chat's messages disappear |
| `src/app/media/[id].tsx` | Full-screen photo and video viewer |
| `src/app/persona/[id].tsx` | Friend profile |
| `src/app/story/[id].tsx` | Story viewer |
| `src/data/personas.ts` | The cast: who they are, how they text, starters, stories, photos |
| `src/store/peek.ts` | Friends, threads, streaks, expiry rules (Zustand, persisted) |
| `src/lib/media.ts` | Camera and photo library picker |
| `src/app/api/chat+api.ts` | Server route that gets each reply from the Claude Code binary |
| `src/lib/ai.ts` | Client side of the reply engine |
| `src/constants/theme.ts` | Design tokens and the rules of the system |

## Design

The model is the ChatGPT app: almost nothing on screen, and what is there is calm.

- Black page, white type, one gray for everything secondary. No cards, borders or separators.
- Controls float: round glass buttons, a glass tab bar, a glass composer. Content scrolls under them. `Glass` is real Liquid Glass on iOS 26 and later, and a flat dark surface elsewhere.
- Everything round is fully round. Primary buttons are white pills. Photos get a 20pt corner.
- In a chat, their messages are plain text on the page and yours sit in a quiet mint-tinted bubble.
- One accent, mint (`Colors.accent`), kept for things that are new or that send: unread dots, story rings, the send button.
- System type, large and regular. Bold only for names and titles. No emoji in the interface.

Tokens and rules live in `src/constants/theme.ts`.

## Disappearing chats

Chats work like Snapchat's. By default a message disappears once you have seen it and left the chat. The "..." button in a chat changes the rule for that conversation: after viewing, 24 hours after viewing, or never. Hold any message to keep it.

A disappeared message leaves the screen and its photo or video is dropped, but its text stays in the store (hidden, last 40 per chat) so the friend still remembers the conversation. Change `MEMORY` in `src/store/peek.ts` to 0 for true forgetting.

## Photos and video

- You to a friend: the camera and photo buttons in the composer send a photo or video. The friend is shown the photo, or one frame of a video (a friend cannot watch video or hear audio).
- A friend to you: a friend can send a photo by writing `[photo: description]`, which the server turns into an image URL in `photoUrl()` in `src/app/api/chat+api.ts`. That function currently points at Pollinations, a free keyless generator, as a placeholder: descriptions go to their servers and images carry their watermark. Swap it for a real image model before launch, or set `PEEK_PHOTOS=off`.
- Friends cannot send video. There is no video generator wired up.

## The cast

`src/data/personas.ts`. First names only. Each person has a one-line `tagline` (shown as their bio), plus a `bio` and `voice` that only the reply engine reads. Keep them plain: no slogans, no bits, no emoji unless that is how the person texts.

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
- Replace the placeholder photo generator in `photoUrl()` (see Photos and video).
- Photos and videos you send are referenced from the picker's cache, so in a chat set to keep messages they can go missing later. Copy them into app storage.
