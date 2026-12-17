export type IdeRealtimeEventType =
  | 'code_suggestion'
  | 'null_safety_highlight'
  | 'performance_tip'
  | 'ide_ack';

export interface CodeSuggestionPayload {
  filePath: string;
  startLine: number;
  endLine: number;
  title: string;
  rationale: string;
  replacementCode: string;
  originalSnippet?: string;
  statePattern?: 'riverpod' | 'bloc' | 'general';
  sourceClient?: string;
}

export interface NullSafetyIssueHighlight {
  line: number;
  column?: number;
  ruleId: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  explanation: string;
  fixHint: string;
}

export interface NullSafetyHighlightPayload {
  filePath: string;
  issues: NullSafetyIssueHighlight[];
  sourceClient?: string;
}

export interface PerformanceTipPayload {
  filePath: string;
  tipIndex: number;
  totalTips: number;
  category: string;
  impact: 'High' | 'Medium' | 'Low';
  title: string;
  recommendation: string;
  line?: number;
  codeExample?: string;
  sourceClient?: string;
}

export interface IdeAckPayload {
  targetEventId: string;
  action: 'applied' | 'dismissed';
  filePath: string;
}

export type IdeRealtimePayload =
  | CodeSuggestionPayload
  | NullSafetyHighlightPayload
  | PerformanceTipPayload
  | IdeAckPayload;

export interface IdeRealtimeEvent<T extends IdeRealtimePayload = IdeRealtimePayload> {
  eventId: string;
  seq: number;
  channel: string;
  type: IdeRealtimeEventType;
  timestamp: string;
  payload: T;
  status: 'pending' | 'applied' | 'dismissed';
}

interface ChannelBucket {
  nextSeq: number;
  events: IdeRealtimeEvent[];
  listeners: Set<(event: IdeRealtimeEvent) => void>;
}

const MAX_EVENTS_PER_CHANNEL = 100;
const MAX_CHANNELS = 64;
const CHANNEL_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;

const globalForBus = globalThis as typeof globalThis & {
  __momkenIdeRealtimeBus?: Map<string, ChannelBucket>;
};

const channels: Map<string, ChannelBucket> =
  globalForBus.__momkenIdeRealtimeBus ?? new Map<string, ChannelBucket>();
globalForBus.__momkenIdeRealtimeBus = channels;

export function sanitizeChannelId(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || !CHANNEL_PATTERN.test(trimmed)) {
    return 'default';
  }
  return trimmed;
}

function getOrCreateChannel(channelId: string): ChannelBucket {
  const cleanId = sanitizeChannelId(channelId);
  let bucket = channels.get(cleanId);
  if (!bucket) {
    if (channels.size >= MAX_CHANNELS) {
      const oldestKey = channels.keys().next().value;
      if (oldestKey && oldestKey !== 'default') {
        channels.delete(oldestKey);
      }
    }
    bucket = {
      nextSeq: 1,
      events: [],
      listeners: new Set(),
    };
    channels.set(cleanId, bucket);
  }
  return bucket;
}

export function publishIdeEvent<T extends IdeRealtimePayload>(
  channelId: string,
  type: IdeRealtimeEventType,
  payload: T,
  explicitEventId?: string
): IdeRealtimeEvent<T> {
  const cleanChannel = sanitizeChannelId(channelId);
  const bucket = getOrCreateChannel(cleanChannel);

  if (explicitEventId) {
    const existing = bucket.events.find((e) => e.eventId === explicitEventId);
    if (existing) {
      return existing as IdeRealtimeEvent<T>;
    }
  }

  const seq = bucket.nextSeq++;
  const event: IdeRealtimeEvent<T> = {
    eventId: explicitEventId ?? `ide-${cleanChannel}-${seq}`,
    seq,
    channel: cleanChannel,
    type,
    timestamp: new Date().toISOString(),
    payload,
    status: 'pending',
  };

  bucket.events.push(event);
  if (bucket.events.length > MAX_EVENTS_PER_CHANNEL) {
    bucket.events.splice(0, bucket.events.length - MAX_EVENTS_PER_CHANNEL);
  }

  for (const listener of bucket.listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual disconnected listener errors
    }
  }

  return event;
}

export function getIdeChannelHistory(
  channelId: string,
  sinceSeq = 0
): IdeRealtimeEvent[] {
  const cleanChannel = sanitizeChannelId(channelId);
  const bucket = channels.get(cleanChannel);
  if (!bucket) return [];
  if (sinceSeq <= 0) {
    return [...bucket.events];
  }
  return bucket.events.filter((e) => e.seq > sinceSeq);
}

export function subscribeIdeChannel(
  channelId: string,
  listener: (event: IdeRealtimeEvent) => void
): () => void {
  const bucket = getOrCreateChannel(channelId);
  bucket.listeners.add(listener);
  return () => {
    bucket.listeners.delete(listener);
  };
}

export function acknowledgeIdeEvent(
  channelId: string,
  targetEventId: string,
  action: 'applied' | 'dismissed',
  filePath = 'lib/main.dart'
): IdeRealtimeEvent<IdeAckPayload> | null {
  const cleanChannel = sanitizeChannelId(channelId);
  const bucket = channels.get(cleanChannel);
  if (!bucket) return null;

  const target = bucket.events.find((e) => e.eventId === targetEventId);
  if (!target) return null;

  target.status = action;
  return publishIdeEvent<IdeAckPayload>(cleanChannel, 'ide_ack', {
    targetEventId,
    action,
    filePath,
  });
}

export function clearIdeChannel(channelId: string): number {
  const cleanChannel = sanitizeChannelId(channelId);
  const bucket = channels.get(cleanChannel);
  if (!bucket) return 0;
  const count = bucket.events.length;
  bucket.events = [];
  return count;
}

export function listActiveIdeChannels(): Array<{
  channel: string;
  eventCount: number;
  subscriberCount: number;
}> {
  return Array.from(channels.entries()).map(([channel, bucket]) => ({
    channel,
    eventCount: bucket.events.length,
    subscriberCount: bucket.listeners.size,
  }));
}
