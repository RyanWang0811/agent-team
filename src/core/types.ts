// ============================================================
// Core Types — shared type definitions
// ============================================================

/** Communication channel types */
export type ChannelType = 'public' | 'dm';

/** A message in any channel */
export interface ChannelMessage {
  id: string;
  from: string;
  to?: string; // undefined = broadcast, set = DM target
  channel: ChannelType;
  content: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

/** Structured actions an Agent can emit */
export type AgentAction =
  | { type: 'speak'; content: string }
  | { type: 'initiate_dm'; target: string; question: string }
  | { type: 'dm_reply'; content: string }
  | { type: 'conclude_dm'; summary: string }
  | { type: 'submit_final'; position: string };

/** Agent response from LLM — parsed JSON */
export interface AgentResponse {
  actions: AgentAction[];
  consensus?: boolean;
}

/** Meeting lifecycle phases */
export type MeetingPhase =
  | 'forming'    // Team Lead selecting roles
  | 'opening'    // Team Lead announces topic
  | 'discussing' // Free discussion
  | 'concluding' // Wrapping up
  | 'closed';    // Session ended

/** Interaction mode */
export type InteractionMode =
  | 'debate'
  | 'review'
  | 'brainstorm'
  | 'interview'
  | 'freeform';

/** Agent role definition */
export interface AgentRole {
  name: string;        // slug: "backend-engineer"
  title: string;       // display: "Backend Engineer"
  expertise: string;   // what they're good at
  personality: string; // behavioral traits
  systemPrompt: string;
}

/** Meeting configuration */
export interface MeetingConfig {
  topic: string;
  mode: InteractionMode;
  maxRounds: number;
  roles?: string[];          // manual role selection
  evaluateEveryN: number;    // Team Lead evaluates every N rounds
  provider: 'cursor' | 'mock';
  apiKey?: string;
  model?: string;
  outputPath?: string;       // markdown output file
}

/** Events emitted by the system */
export type MeetingEvent =
  | { type: 'phase_change'; phase: MeetingPhase }
  | { type: 'message'; message: ChannelMessage }
  | { type: 'agent_thinking'; agentName: string }
  | { type: 'agent_done'; agentName: string }
  | { type: 'dm_started'; from: string; to: string }
  | { type: 'dm_ended'; from: string; to: string; summary: string }
  | { type: 'team_formed'; roles: AgentRole[] }
  | { type: 'consensus_reached' }
  | { type: 'summary'; content: string }
  | { type: 'error'; error: string };
