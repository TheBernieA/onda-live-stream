/**
 * Everything the studio page shares with Onda's main process, in one place: the IPC payload
 * types and the few constants and helpers both sides agree on. Page code imports these from
 * here rather than reaching into src/electron. (The engine's own rules, such as stream address
 * checks, are imported from src/engine where they're used.)
 */
export {
  ACCOUNT_PLATFORMS,
  BROADCAST_LATENCY,
  BROADCAST_PRIVACY,
  type BroadcastLatency,
  type BroadcastPrivacy,
  type SilentReason,
  type YouTubeEventResult,
  type AccountCode,
  type FacebookPage,
  type FacebookLiveResult,
  CHAT_MAX_LENGTH,
  type AccountPlatform,
  type AccountStatus,
  type ChatEvent,
  type ChatMessage,
  type ChatSendResult,
  type ChatStatus,
  type ConnectedAccount,
  type ChannelStreamKey,
  type ChannelStreamKeys,
  type KeyChannel,
  type ConnectFailure,
  type EncoderSupport,
  type LiveInfoResult,
  type IngestView,
  type LiveStats,
  type DeskResult,
  type DeskTargetArg,
} from '../../electron/ipcContract';
export type { StreamStatus } from '../../engine/types';
export { mediaUrl, type MediaItem, type MediaKind } from '../../electron/mediaTypes';
