// ============================================================
// Provider Types — LLM backend abstraction
// ============================================================

/** A launched agent instance */
export interface AgentInstance {
  id: string;
  name: string;
  status: 'running' | 'completed' | 'failed' | 'stopped';
}

/** A single message in conversation history */
export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
}

/** Options for launching an agent */
export interface LaunchOptions {
  name: string;
  systemPrompt: string;
  initialMessage: string;
  model?: string;
}

/** Options for following up with an agent */
export interface FollowupOptions {
  message: string;
}

/**
 * LLM Provider interface.
 * Each provider implements this to support a different backend.
 */
export interface LLMProvider {
  readonly name: string;

  /** Launch a new agent with the given options */
  launch(options: LaunchOptions): Promise<AgentInstance>;

  /** Send a follow-up message to a running agent */
  followup(agentId: string, options: FollowupOptions): Promise<string>;

  /** Get the full conversation history of an agent */
  getConversation(agentId: string): Promise<ConversationMessage[]>;

  /** Get the latest assistant response from an agent */
  getLatestResponse(agentId: string): Promise<string>;

  /** Stop a running agent */
  stop(agentId: string): Promise<void>;

  /** Delete an agent */
  delete(agentId: string): Promise<void>;
}

/** Provider configuration */
export interface ProviderConfig {
  provider: 'cursor' | 'mock';
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

/** Factory function type */
export type LLMProviderFactory = (config: ProviderConfig) => LLMProvider;
