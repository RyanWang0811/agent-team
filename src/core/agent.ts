// ============================================================
// Agent — an independent teammate with its own LLM instance
// ============================================================

import type { LLMProvider } from '../providers/types.js';
import type { AgentRole, AgentAction, AgentResponse } from './types.js';

const AGENT_META_PROMPT = `
You are participating in a team discussion. You MUST respond with valid JSON.

Response format:
{
  "actions": [
    { "type": "speak", "content": "your public message" },
    { "type": "initiate_dm", "target": "agent-name", "question": "your private question" },
    { "type": "dm_reply", "content": "your private reply" },
    { "type": "conclude_dm", "summary": "summary of private discussion to share publicly" },
    { "type": "submit_final", "position": "your final position" }
  ]
}

Rules:
- "speak" = public message visible to everyone
- "initiate_dm" = start a private conversation with another agent (use their name)
- "dm_reply" = reply in an ongoing private conversation
- "conclude_dm" = end a private conversation and share a summary publicly
- "submit_final" = your final position when wrapping up
- You CAN combine multiple actions (e.g., speak publicly AND start a DM)
- Be genuine to your role. Challenge ideas you disagree with.
- Give concrete, technical responses. No fluff.
`.trim();

export class Agent {
  readonly role: AgentRole;
  private provider: LLMProvider;
  private agentId: string | null = null;
  private userDMContext: string[] = []; // Private instructions from user

  constructor(role: AgentRole, provider: LLMProvider) {
    this.role = role;
    this.provider = provider;
  }

  /** Initialize the agent — launch LLM instance */
  async initialize(topic: string, mode: string, teammates: string[]): Promise<void> {
    const systemPrompt = this.buildSystemPrompt(topic, mode, teammates);
    const instance = await this.provider.launch({
      name: this.role.name,
      systemPrompt,
      initialMessage: `Discussion topic: ${topic}\n\nContext: This is a ${mode} session. Your teammates are: ${teammates.join(', ')}.\n\nPlease introduce yourself and share your initial perspective on this topic. Respond with JSON as specified.`,
    });
    this.agentId = instance.id;
  }

  /** Get the initial response after launch */
  async getInitialResponse(): Promise<AgentResponse> {
    if (!this.agentId) throw new Error(`Agent ${this.role.name} not initialized`);
    const response = await this.provider.getLatestResponse(this.agentId);
    return this.parseResponse(response);
  }

  /** Think about the current context and produce actions */
  async think(context: string): Promise<AgentResponse> {
    if (!this.agentId) throw new Error(`Agent ${this.role.name} not initialized`);

    // Inject user DM context if any
    let fullContext = context;
    if (this.userDMContext.length > 0) {
      fullContext += '\n\n[PRIVATE — from the user, only you can see this]:\n' +
        this.userDMContext.join('\n');
      this.userDMContext = []; // Clear after use
    }

    const response = await this.provider.followup(this.agentId, {
      message: fullContext + '\n\nRespond with JSON as specified in your instructions.',
    });
    return this.parseResponse(response);
  }

  /** Receive a private message from the user */
  receiveUserDM(message: string): void {
    this.userDMContext.push(message);
  }

  /** Shutdown this agent */
  async shutdown(): Promise<void> {
    if (this.agentId) {
      try {
        await this.provider.delete(this.agentId);
      } catch {
        // Best effort cleanup
      }
      this.agentId = null;
    }
  }

  /** Build the full system prompt for this agent */
  private buildSystemPrompt(topic: string, mode: string, teammates: string[]): string {
    return `${AGENT_META_PROMPT}

# Your Role
Name: ${this.role.title}
Expertise: ${this.role.expertise}
Personality: ${this.role.personality}

# Discussion Context
Topic: ${topic}
Mode: ${mode}
Teammates: ${teammates.join(', ')}

# Your System Instructions
${this.role.systemPrompt}

IMPORTANT: Always respond with valid JSON containing an "actions" array. Each action must have a "type" field.`;
  }

  /** Parse LLM response into structured AgentResponse */
  private parseResponse(raw: string): AgentResponse {
    try {
      // Try to extract JSON from the response
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.actions && Array.isArray(parsed.actions)) {
          return {
            actions: parsed.actions as AgentAction[],
            consensus: parsed.consensus,
          };
        }
      }
    } catch {
      // If JSON parsing fails, treat the entire response as a speak action
    }

    // Fallback: treat raw text as a public speak
    return {
      actions: [{ type: 'speak', content: raw }],
    };
  }
}
