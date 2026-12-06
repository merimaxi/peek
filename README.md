# Peek

AI friends that feel like people. Each friend is a character with a life of their own (a barista in Oakland, an electrician apprentice in Brooklyn, a vet in Montana), running on the agent harness in `agents/`. Text them, snap them, and they text and snap back on their own clock.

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
| `src/app/welcome.tsx` | First launch: asks your name once |
| `src/app/(tabs)/index.tsx` | Chats: stories row and the chat list |
| `src/app/(tabs)/discover.tsx` | Discover: full-screen For You feed and Browse (search, quick add) |
| `src/app/(tabs)/me.tsx` | Your name, stats and the ranked best friends list (up to 8) |
| `src/app/chat/[id].tsx` | Conversation: texts and snaps both ways |
| `src/app/photo.tsx` | A snap from a chat, full screen |
| `src/app/persona/[id].tsx` | Friend profile, with the snaps they've sent you |
| `src/app/story/[id].tsx` | Story viewer: their snaps to you from the last day |
| `src/lib/api.ts` | Client side of the agents API |
| `src/lib/snap.ts` | Take or pick a photo and shrink it for upload |
| `src/store/peek.ts` | Cache of friends and chats, your id and name, what you've read (Zustand, persisted) |
| `src/constants/theme.ts` | Design tokens and the rules of the system |

## Design

The model is TikTok's dark UI: as little as possible.

- Black page, white type, gray for everything secondary. No cards, borders, separators, chips or floating buttons.
- One accent, mint (`Colors.accent`), used for the primary button, your own chat bubbles and unread dots. Nothing else.
- Buttons are small-radius rectangles with a label. Icons are plain, with no circle behind them.
- System type. Bold only for names, numbers and titles.
- No emoji in the interface. Streaks are a small flame and a number.
- Chats: stories row, then rows with a message preview and an unread dot. Chat uses bubbles.
- Profiles: centered avatar, name, one gray line, action buttons, bio, edge-to-edge story grid.
- Discover: full-bleed For You feed with a right-hand action rail, and a flat Browse list.

Tokens and rules live in `src/constants/theme.ts`.

## The cast

The cast comes from the agents API (`GET /characters`); a new character is a folder in `agents/characters/` (see `agents/README.md`). The app shows first names, `age · home · AI` as the gray line, `tagline` as the bio, `does` under it on the profile, and `starters` as the chips in an empty chat.

## How it talks to the agents

The app calls the agents Worker on Nick's Cloudflare (`https://peek-api.nick-401.workers.dev`, see `agents/README.md`) directly, on every platform: dev, simulator, release builds and web. The Worker holds the model keys; the app holds none. `EXPO_PUBLIC_PEEK_API_URL` points a build at another deployment.

The server owns friends and chats. The device keeps:

- **You**: an id made on first launch and your name (asked once, editable on Me). Both go to `PUT /users/:id` with the device's timezone. `EXPO_PUBLIC_PEEK_USER_ID` pins a fresh install to a test user (use `ui-test-…`); leave it unset otherwise.
- **A cache** of the cast, your friends and each chat, so the app opens instantly. The open chat checks for new messages every 3 seconds, the chats list every 15, and both catch up when the app comes back to the foreground.
- **What you've read**: their messages after the last one you saw are unread (dot, bold preview, tab badge).

Characters answer on their own clock, like a person checking their phone: your last message says "Delivered" until they've read it (the server tracks what they've read), then "Read"; their typing dots show whenever they're actually writing to you, replies included and when they text first. Someone busy or asleep reads it later. They also text and snap first.

Snaps: the camera or photo buttons in a chat (camera on devices only), an optional caption, then send. Photos are decoded at most 1440 px on the long edge and sent as JPEG at 0.7, a few hundred KB, which also drops their location metadata. Snaps from either side show in the thread with their caption; tap one for full screen. Stories are a friend's snaps to you from the last day, unseen first; the profile grid has every snap they've sent you.

Streaks are worked out on the device: days in a row on which you both sent something.

## Feel

- `src/components/Tap.tsx` is the only pressable: feedback on touch-down, a haptic on every press.
- `src/lib/haptics.ts` is the haptic vocabulary (tap, select, send, receive, success, grab).
- Stories: tap to advance, tap the left third to go back, hold to pause, drag down to dismiss.
- Chats: swipe right from anywhere to go back.
- Judge speed on a release build (`npx expo run:ios --configuration Release --device`); development builds are several times slower.

## Logo

`tools/draw-logo.swift` draws the mark and exports every icon size: `swift tools/draw-logo.swift assets/images`.

## Before launch

- Users are an id on the device with no sign-in: whoever has an id can read that user's chats. Add sign-in before real users. Writes are rate-limited per address in the meantime.
- Polling is fine for a handful of friends; push notifications (and a cheaper "anything new?" call) come next.
