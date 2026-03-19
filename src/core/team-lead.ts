// ============================================================
// Team Lead — meeting facilitator (not participant)
// ============================================================

import type { LLMProvider } from '../providers/types.js';
import type { AgentRole, AgentResponse, InteractionMode } from './types.js';
import { ROLE_PRESETS } from '../roles/presets.js';

const TEAM_LEAD_SYSTEM_PROMPT = `
You are a Team Lead / Meeting Facilitator. You do NOT participate in technical discussions.

Your job:
1. FORMING: Analyze the user's request and select the best 2-4 experts from the available roster
2. OPENING: Announce the topic and set expectations
3. OBSERVING: Monitor the discussion silently. Only intervene if:
   - Discussion goes off-topic
   - Agents are going in circles
   - Important perspectives are missing
   - A deadlock needs breaking
4. CONCLUDING: When you detect consensus, wrap up the session

You MUST respond with valid JSON.

For FORMING (team selection):
{
  "actions": [{ "type": "speak", "content": "your announcement" }],
  "selectedRoles": ["role-name-1", "role-name-2"]
}

For EVALUATION:
{
  "actions": [{ "type": "speak", "content": "intervention message (empty if no intervention needed)" }],
  "consensus": true/false,
  "observation": "brief note on discussion state"
}

For CONCLUDING:
{
  "actions": [{ "type": "speak", "content": "final summary and conclusions" }]
}
`.trim();

export class TeamLead {
  private provider: LLMProvider;
  private agentId: string | null = null;

  constructor(provider: LLMProvider) {
    this.provider = provider;
  }

  /** Initialize the Team Lead */
  async initialize(): Promise<void> {
    const instance = await this.provider.launch({
      name: 'team-lead',
      systemPrompt: TEAM_LEAD_SYSTEM_PROMPT,
      initialMessage: 'You are now the Team Lead. Wait for instructions.',
    });
    this.agentId = instance.id;
  }

  /** Analyze the topic and select team members */
  async assembleTeam(
    topic: string,
    mode: InteractionMode,
    manualRoles?: string[]
  ): Promise<AgentRole[]> {
    // If roles are manually specified, use those
    if (manualRoles && manualRoles.length > 0) {
      return manualRoles
        .map((name) => ROLE_PRESETS.find((r) => r.name === name))
        .filter((r): r is AgentRole => r !== undefined);
    }

    if (!this.agentId) throw new Error('Team Lead not initialized');

    const rosterDesc = ROLE_PRESETS.map(
      (r) => `- ${r.name}: ${r.title} — ${r.expertise}`
    ).join('\n');

    const response = await this.provider.followup(this.agentId, {
      message: `Analyze this request and select 2-4 experts from the roster.

TOPIC: ${topic}
MODE: ${mode}

AVAILABLE ROSTER:
${rosterDesc}

Respond with JSON including "selectedRoles" array (role names) and a "speak" action announcing the team.`,
    });

    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.selectedRoles && Array.isArray(parsed.selectedRoles)) {
          const roles = parsed.selectedRoles
            .map((name: string) => ROLE_PRESETS.find((r) => r.name === name))
            .filter((r: AgentRole | undefined): r is AgentRole => r !== undefined);
          if (roles.length > 0) return roles;
        }
      }
    } catch {
      // Fallback
    }

    // Default: pick first 3 roles
    return ROLE_PRESETS.slice(0, 3);
  }

  /** Evaluate the current discussion state */
  async evaluateDiscussion(
    transcript: string
  ): Promise<{ consensus: boolean; intervention?: string }> {
    if (!this.agentId) throw new Error('Team Lead not initialized');

    const response = await this.provider.followup(this.agentId, {
      message: `Evaluate the current discussion. Is there consensus? Should you intervene?

DISCUSSION SO FAR:
${transcript}

Respond with JSON: { "actions": [...], "consensus": true/false, "observation": "..." }
Only include a "speak" action if you need to intervene. If the discussion is going well, use an empty actions array.`,
    });

    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const speakAction = parsed.actions?.find(
          (a: { type: string }) => a.type === 'speak'
        );
        return {
          consensus: !!parsed.consensus,
          intervention: speakAction?.content || undefined,
        };
      }
    } catch {
      // Fallback
    }

    return { consensus: false };
  }

  /** Produce final summary */
  async produceSummary(transcript: string): Promise<string> {
    if (!this.agentId) throw new Error('Team Lead not initialized');

    const response = await this.provider.followup(this.agentId, {
      message: `The discussion is concluding. Produce a final summary.

FULL DISCUSSION:
${transcript}

Provide:
1. Key decisions / consensus points
2. Notable disagreements and how they were resolved
3. Action items (if any)
4. Final recommendation

Respond with JSON: { "actions": [{ "type": "speak", "content": "your summary" }] }`,
    });

    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const speakAction = parsed.actions?.find(
          (a: { type: string }) => a.type === 'speak'
        );
        if (speakAction?.content) return speakAction.content;
      }
    } catch {
      // Fallback
    }

    return response;
  }

  /** Shutdown */
  async shutdown(): Promise<void> {
    if (this.agentId) {
      try {
        await this.provider.delete(this.agentId);
      } catch {
        // Best effort
      }
      this.agentId = null;
    }
  }
}
