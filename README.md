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
| `src/app/(tabs)/me.tsx` | Your name, friends, streak and the ranked best friends list (up to 8) |
| `src/app/chat/[id].tsx` | Conversation: text, photos, video, disappearing messages |
| `src/app/chat-options/[id].tsx` | Sheet for when a chat's messages disappear |
| `src/app/media/[id].tsx` | Full-screen photo and video viewer |
| `src/app/persona/[id].tsx` | Friend profile: bio, starters to ask, the snaps they've sent you |
| `src/app/story/[id].tsx` | Story viewer: their snaps to you from the last day |
| `src/lib/api.ts` | Client side of the agents API |
| `src/lib/media.ts` | Camera and photo library picker; shrinks a photo (or a video's frame) for upload |
| `src/store/peek.ts` | Cache of friends and chats, your id and name, what you've read, expiry rules (Zustand, persisted) |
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

A disappeared message only leaves your screen: the server keeps the whole conversation, so the friend still remembers it. What has disappeared is worked out on the device (`isGone` in `src/store/peek.ts`).

## Photos and video

- You to a friend: the camera and photo buttons in the composer send a photo or video. Photos are shrunk to at most 1440 px and sent as JPEG; a video sends one frame, since a friend cannot watch video or hear audio.
- A friend to you: friends take and send their own snaps (see `agents/README.md`); they show in the thread and in their story.

## The cast

The cast comes from the agents API (`GET /characters`); a new character is a folder in `agents/characters/` (see `agents/README.md`). The app shows first names, `age · home` as the gray line, `tagline` as the bio, `does` under it on the profile, and `starters` in an empty chat and under "Ask" on the profile.

## How it talks to the agents

The app calls the agents Worker on Nick's Cloudflare (`https://peek-api.nick-401.workers.dev`, see `agents/README.md`) directly, on every platform: dev, simulator, release builds and web. The Worker holds the model keys; the app holds none. `EXPO_PUBLIC_PEEK_API_URL` points a build at another deployment.

The server owns friends and chats. The device keeps:

- **You**: an id made on first launch and your name (asked once, editable on Me). Both go to `PUT /users/:id` with the device's timezone. `EXPO_PUBLIC_PEEK_USER_ID` pins a fresh install to a test user (use `ui-test-…`); leave it unset otherwise.
- **A cache** of the cast, your friends and each chat, so the app opens instantly. The open chat checks for new messages every 3 seconds, the chats list every 15, and both catch up when the app comes back to the foreground.
- **What you've read**: their messages after the last one you saw are unread (dot, bold preview, tab badge).

Characters answer on their own clock, like a person checking their phone: your last message says "Delivered" until they've read it (the server tracks what they've read), then "Read"; their typing dots show whenever they're actually writing to you, replies included and when they text first. Someone busy or asleep reads it later. They also text and snap first.

Stories are a friend's snaps to you from the last day, unseen first; the profile has every snap they've sent you.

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
- Photos and videos you send are referenced from the picker's cache, so in a chat set to keep messages they can go missing later. Copy them into app storage.
