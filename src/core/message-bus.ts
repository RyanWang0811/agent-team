// ============================================================
// Message Bus — central event-driven message routing
// ============================================================

import { EventEmitter } from 'node:events';
import type { ChannelMessage, MeetingEvent } from './types.js';

let messageIdCounter = 0;

export class MessageBus extends EventEmitter {
  private publicHistory: ChannelMessage[] = [];
  private dmHistory = new Map<string, ChannelMessage[]>(); // key: "agentA<>agentB"

  /** Post a public broadcast message */
  postPublic(from: string, content: string): ChannelMessage {
    const msg: ChannelMessage = {
      id: `msg-${++messageIdCounter}`,
      from,
      channel: 'public',
      content,
      timestamp: new Date(),
    };
    this.publicHistory.push(msg);
    this.emitEvent({ type: 'message', message: msg });
    return msg;
  }

  /** Post a DM between two agents */
  postDM(from: string, to: string, content: string): ChannelMessage {
    const msg: ChannelMessage = {
      id: `msg-${++messageIdCounter}`,
      from,
      to,
      channel: 'dm',
      content,
      timestamp: new Date(),
    };
    const key = this.dmKey(from, to);
    const history = this.dmHistory.get(key) || [];
    history.push(msg);
    this.dmHistory.set(key, history);
    this.emitEvent({ type: 'message', message: msg });
    return msg;
  }

  /** Post a user DM to a specific agent (private — only that agent sees it) */
  postUserDM(to: string, content: string): ChannelMessage {
    const msg: ChannelMessage = {
      id: `msg-${++messageIdCounter}`,
      from: '👤 User',
      to,
      channel: 'dm',
      content,
      timestamp: new Date(),
      metadata: { userDM: true },
    };
    const key = this.dmKey('👤 User', to);
    const history = this.dmHistory.get(key) || [];
    history.push(msg);
    this.dmHistory.set(key, history);
    this.emitEvent({ type: 'message', message: msg });
    return msg;
  }

  /** Get entire public channel history */
  getPublicHistory(): ChannelMessage[] {
    return [...this.publicHistory];
  }

  /** Get DM history between two parties */
  getDMHistory(agentA: string, agentB: string): ChannelMessage[] {
    const key = this.dmKey(agentA, agentB);
    return [...(this.dmHistory.get(key) || [])];
  }

  /** Get all messages (public + all DMs) visible to a specific agent */
  getVisibleMessages(agentName: string): ChannelMessage[] {
    const visible = [...this.publicHistory];

    for (const [, messages] of this.dmHistory) {
      for (const msg of messages) {
        if (msg.from === agentName || msg.to === agentName) {
          visible.push(msg);
        }
      }
    }

    return visible.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  /** Get all messages (public + all DMs) — for Team Lead who sees everything */
  getAllMessages(): ChannelMessage[] {
    const all = [...this.publicHistory];
    for (const [, messages] of this.dmHistory) {
      all.push(...messages);
    }
    return all.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  /** Format message history as a readable transcript */
  formatTranscript(messages: ChannelMessage[]): string {
    return messages
      .map((m) => {
        const channelTag = m.channel === 'dm' ? `[DM → ${m.to}]` : '[Public]';
        return `${channelTag} ${m.from}: ${m.content}`;
      })
      .join('\n\n');
  }

  /** Emit a typed event */
  emitEvent(event: MeetingEvent): void {
    this.emit('meeting-event', event);
  }

  /** Subscribe to all meeting events */
  onEvent(handler: (event: MeetingEvent) => void): void {
    this.on('meeting-event', handler);
  }

  /** Create consistent DM key regardless of direction */
  private dmKey(a: string, b: string): string {
    return [a, b].sort().join('<>');
  }
}
