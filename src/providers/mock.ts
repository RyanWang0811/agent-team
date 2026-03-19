// ============================================================
// Mock Provider — scripted responses for testing
// ============================================================

import type {
  LLMProvider,
  AgentInstance,
  ConversationMessage,
  LaunchOptions,
  FollowupOptions,
} from './types.js';

interface MockAgentState {
  instance: AgentInstance;
  systemPrompt: string;
  conversation: ConversationMessage[];
  responseQueue: string[];
  responseIndex: number;
}

/**
 * Mock LLM provider for testing.
 * You can pre-configure scripted responses or it generates
 * context-aware mock responses automatically.
 */
export class MockProvider implements LLMProvider {
  readonly name = 'mock';
  private agents = new Map<string, MockAgentState>();
  private idCounter = 0;
  private scriptedResponses = new Map<string, string[]>();

  /** Pre-configure scripted responses for an agent by name */
  setScriptedResponses(agentName: string, responses: string[]): void {
    this.scriptedResponses.set(agentName, responses);
  }

  async launch(options: LaunchOptions): Promise<AgentInstance> {
    const id = `mock-agent-${++this.idCounter}`;
    const instance: AgentInstance = {
      id,
      name: options.name,
      status: 'running',
    };

    const scripted = this.scriptedResponses.get(options.name) || [];

    this.agents.set(id, {
      instance,
      systemPrompt: options.systemPrompt,
      conversation: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.initialMessage },
      ],
      responseQueue: scripted,
      responseIndex: 0,
    });

    // Generate initial response
    const initialResponse = this.generateResponse(id, options.initialMessage);
    const state = this.agents.get(id)!;
    state.conversation.push({ role: 'assistant', content: initialResponse });

    return instance;
  }

  async followup(agentId: string, options: FollowupOptions): Promise<string> {
    const state = this.agents.get(agentId);
    if (!state) throw new Error(`Mock agent ${agentId} not found`);

    state.conversation.push({ role: 'user', content: options.message });

    // Simulate thinking delay
    await sleep(100 + Math.random() * 200);

    const response = this.generateResponse(agentId, options.message);
    state.conversation.push({ role: 'assistant', content: response });

    return response;
  }

  async getConversation(agentId: string): Promise<ConversationMessage[]> {
    const state = this.agents.get(agentId);
    if (!state) throw new Error(`Mock agent ${agentId} not found`);
    return [...state.conversation];
  }

  async getLatestResponse(agentId: string): Promise<string> {
    const state = this.agents.get(agentId);
    if (!state) throw new Error(`Mock agent ${agentId} not found`);
    const assistant = state.conversation.filter((m) => m.role === 'assistant');
    return assistant.length > 0 ? assistant[assistant.length - 1].content : '';
  }

  async stop(agentId: string): Promise<void> {
    const state = this.agents.get(agentId);
    if (state) state.instance.status = 'stopped';
  }

  async delete(agentId: string): Promise<void> {
    this.agents.delete(agentId);
  }

  private generateResponse(agentId: string, input: string): string {
    const state = this.agents.get(agentId)!;

    // Use scripted response if available
    if (state.responseIndex < state.responseQueue.length) {
      return state.responseQueue[state.responseIndex++];
    }

    // Auto-generate contextual mock response
    const name = state.instance.name;
    const turnNumber = state.conversation.filter(
      (m) => m.role === 'assistant'
    ).length;

    // Parse action type from input context
    if (input.includes('assembleTeam') || input.includes('選角')) {
      return JSON.stringify({
        actions: [
          {
            type: 'speak',
            content: `作為 Team Lead，我分析了需求。我建議以下團隊陣容：\n1. **Backend Engineer** - 負責架構設計\n2. **DBA** - 負責數據層方案\n3. **Security Engineer** - 確保安全性\n\n讓我們開始討論吧！`,
          },
        ],
      });
    }

    if (input.includes('evaluateDiscussion') || input.includes('評估')) {
      if (turnNumber > 3) {
        return JSON.stringify({
          actions: [
            {
              type: 'speak',
              content: '我觀察到團隊已經在關鍵問題上達成共識。讓我們進入收尾階段，請各位提交最終立場。',
            },
          ],
          consensus: true,
        });
      }
      return JSON.stringify({
        actions: [],
        consensus: false,
      });
    }

    // Regular agent responses
    const responses: Record<number, string> = {
      0: JSON.stringify({
        actions: [
          {
            type: 'speak',
            content: `[${name}] 關於這個問題，我認為我們應該優先考慮可擴展性。具體來說，我建議採用分層架構，將業務邏輯與數據訪問層完全解耦。`,
          },
        ],
      }),
      1: JSON.stringify({
        actions: [
          {
            type: 'initiate_dm',
            target: 'DBA',
            question: `你提到的數據分片策略很有趣，但我擔心跨分片查詢的效能問題。能詳細說明你打算如何處理嗎？`,
          },
          {
            type: 'speak',
            content: `[${name}] 我同意整體方向，但在數據層有一些顧慮需要釐清。`,
          },
        ],
      }),
      2: JSON.stringify({
        actions: [
          {
            type: 'speak',
            content: `[${name}] 經過與團隊的深入討論，我更新了我的建議：採用 CQRS 模式搭配事件溯源，這樣可以同時滿足讀寫分離和稽核需求。`,
          },
        ],
      }),
    };

    return (
      responses[turnNumber] ||
      JSON.stringify({
        actions: [
          {
            type: 'submit_final',
            position: `[${name}] 最終立場：支持採用演進式架構，先從單體開始，在業務邊界明確後再拆分微服務。`,
          },
        ],
      })
    );
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
