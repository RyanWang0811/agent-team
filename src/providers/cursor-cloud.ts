// ============================================================
// Cursor Cloud Agents API Provider
// ============================================================

import type {
  LLMProvider,
  AgentInstance,
  ConversationMessage,
  LaunchOptions,
  FollowupOptions,
  ProviderConfig,
} from './types.js';

const DEFAULT_BASE_URL = 'https://api.cursor.com';
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 150; // 5 minutes max wait

export class CursorCloudProvider implements LLMProvider {
  readonly name = 'cursor';
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(config: ProviderConfig) {
    this.apiKey = config.apiKey || process.env.CURSOR_API_KEY || '';
    if (!this.apiKey) {
      throw new Error(
        'Cursor API key required. Set CURSOR_API_KEY env var or pass apiKey in config.\n' +
        'Get your key from: Cursor Dashboard → Cloud Agents → API Keys'
      );
    }
    this.baseUrl = config.baseUrl || DEFAULT_BASE_URL;
    this.model = config.model || 'claude-3.5-sonnet';
  }

  private get authHeader(): string {
    // Basic Auth: apiKey as username, empty password
    return 'Basic ' + Buffer.from(`${this.apiKey}:`).toString('base64');
  }

  private async request<T>(
    method: string,
    path: string,
    body?: Record<string, unknown>
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      Authorization: this.authHeader,
      'Content-Type': 'application/json',
    };

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => 'Unknown error');
      throw new Error(
        `Cursor API ${method} ${path} failed (${response.status}): ${text}`
      );
    }

    return response.json() as Promise<T>;
  }

  async launch(options: LaunchOptions): Promise<AgentInstance> {
    const result = await this.request<{ id: string; status: string }>(
      'POST',
      '/v0/agents/launch',
      {
        instructions: `${options.systemPrompt}\n\n${options.initialMessage}`,
        model: this.model,
        metadata: { name: options.name },
      }
    );

    return {
      id: result.id,
      name: options.name,
      status: 'running',
    };
  }

  async followup(agentId: string, options: FollowupOptions): Promise<string> {
    await this.request('POST', `/v0/agents/${agentId}/followup`, {
      instructions: options.message,
    });

    // Poll for completion
    return this.waitForResponse(agentId);
  }

  private async waitForResponse(agentId: string): Promise<string> {
    for (let i = 0; i < POLL_MAX_ATTEMPTS; i++) {
      await sleep(POLL_INTERVAL_MS);

      const status = await this.request<{ status: string }>(
        'GET',
        `/v0/agents/${agentId}`
      );

      if (status.status === 'completed' || status.status === 'idle') {
        return this.getLatestResponse(agentId);
      }
      if (status.status === 'failed') {
        throw new Error(`Agent ${agentId} failed`);
      }
    }
    throw new Error(`Agent ${agentId} timed out waiting for response`);
  }

  async getConversation(agentId: string): Promise<ConversationMessage[]> {
    const result = await this.request<{
      messages: Array<{ role: string; content: string; timestamp?: string }>;
    }>('GET', `/v0/agents/${agentId}/conversation`);

    return result.messages.map((m) => ({
      role: m.role as ConversationMessage['role'],
      content: m.content,
      timestamp: m.timestamp,
    }));
  }

  async getLatestResponse(agentId: string): Promise<string> {
    const messages = await this.getConversation(agentId);
    const assistantMessages = messages.filter((m) => m.role === 'assistant');
    return assistantMessages.length > 0
      ? assistantMessages[assistantMessages.length - 1].content
      : '';
  }

  async stop(agentId: string): Promise<void> {
    await this.request('POST', `/v0/agents/${agentId}/stop`, {});
  }

  async delete(agentId: string): Promise<void> {
    await this.request('DELETE', `/v0/agents/${agentId}`);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
