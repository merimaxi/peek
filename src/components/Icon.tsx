import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { Colors } from '@/constants/theme';

/** One name per icon, mapped to SF Symbols on iOS and Material Symbols elsewhere. */
const ICONS = {
  chats: { ios: 'message.fill', android: 'chat_bubble', web: 'chat_bubble' },
  discover: { ios: 'person.2.fill', android: 'group', web: 'group' },
  me: { ios: 'person.fill', android: 'person', web: 'person' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  addPerson: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  back: { ios: 'chevron.left', android: 'arrow_back_ios_new', web: 'arrow_back_ios_new' },
  down: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  send: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  sent: { ios: 'arrow.up.right', android: 'north_east', web: 'north_east' },
  camera: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
  photo: { ios: 'photo', android: 'image', web: 'image' },
  timer: { ios: 'timer', android: 'timer', web: 'timer' },
  bookmark: { ios: 'bookmark.fill', android: 'bookmark', web: 'bookmark' },
  mic: { ios: 'mic.fill', android: 'mic', web: 'mic' },
  call: { ios: 'phone.fill', android: 'call', web: 'call' },
  video: { ios: 'video.fill', android: 'videocam', web: 'videocam' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  chat: { ios: 'bubble.left.fill', android: 'mode_comment', web: 'mode_comment' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  share: { ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' },
  bell: { ios: 'bell.fill', android: 'notifications', web: 'notifications' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  chatsLine: { ios: 'message', android: 'chat_bubble', web: 'chat_bubble' },
  discoverLine: { ios: 'person.2', android: 'group', web: 'group' },
  meLine: { ios: 'person', android: 'person', web: 'person' },
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  compose: { ios: 'square.and.pencil', android: 'edit_square', web: 'edit_square' },
  chatLine: { ios: 'bubble.left', android: 'chat_bubble', web: 'chat_bubble' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color = Colors.text }: { name: IconName; size?: number; color?: string }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} weight="medium" />;
}
