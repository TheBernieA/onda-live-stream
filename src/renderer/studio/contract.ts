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
  type BroadcastInfo,
  type BroadcastPrivacy,
  type YouTubeEventResult,
  CHAT_MAX_LENGTH,
  type AccountPlatform,
  type AccountStatus,
  type AppMetrics,
  type ChatEvent,
  type ChatMessage,
  type ChatSendResult,
  type ChatStatus,
  type ConnectedAccount,
  type ChannelStreamKey,
  type KeyChannel,
  type ConnectFailure,
  type ConnectResult,
  type EncoderSupport,
  type LiveInfo,
  type LiveInfoResult,
  type IngestView,
  type LiveStats,
  type DeskRead,
  type DeskResult,
  type DeskTargetArg,
  type DeskWritten,
  type PresetImport,
} from '../../electron/ipcContract';
export type { SessionStartRequest } from '../../electron/sessionPlan';
export type { StreamStatus } from '../../engine/types';
export { mediaUrl, MEDIA_KINDS, type MediaItem, type MediaKind } from '../../electron/mediaTypes';
