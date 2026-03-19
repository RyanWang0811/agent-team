// ============================================================
// Orchestrator — meeting engine managing the full lifecycle
// ============================================================

import type { LLMProvider } from '../providers/types.js';
import type {
  AgentRole,
  AgentAction,
  AgentResponse,
  MeetingConfig,
  MeetingPhase,
  MeetingEvent,
  InteractionMode,
} from './types.js';
import { MessageBus } from './message-bus.js';
import { Agent } from './agent.js';
import { TeamLead } from './team-lead.js';

export class Orchestrator {
  private config: MeetingConfig;
  private provider: LLMProvider;
  private messageBus: MessageBus;
  private teamLead: TeamLead;
  private agents: Map<string, Agent> = new Map();
  private phase: MeetingPhase = 'forming';
  private round = 0;
  private eventHandlers: ((event: MeetingEvent) => void)[] = [];

  constructor(config: MeetingConfig, provider: LLMProvider) {
    this.config = config;
    this.provider = provider;
    this.messageBus = new MessageBus();
    this.teamLead = new TeamLead(provider);
  }

  /** Subscribe to meeting events (for UI rendering) */
  onEvent(handler: (event: MeetingEvent) => void): void {
    this.eventHandlers.push(handler);
    this.messageBus.onEvent(handler);
  }

  private emit(event: MeetingEvent): void {
    for (const handler of this.eventHandlers) {
      handler(event);
    }
  }

  /** Get the message bus (for external access, e.g., user DM) */
  getMessageBus(): MessageBus {
    return this.messageBus;
  }

  /** Get current phase */
  getPhase(): MeetingPhase {
    return this.phase;
  }

  /** Get all agent names */
  getAgentNames(): string[] {
    return [...this.agents.keys()];
  }

  /** Send a user DM to a specific agent */
  sendUserDM(agentName: string, message: string): void {
    const agent = this.agents.get(agentName);
    if (!agent) throw new Error(`Agent ${agentName} not found`);
    agent.receiveUserDM(message);
    this.messageBus.postUserDM(agentName, message);
  }

  /** Run the full meeting lifecycle */
  async run(): Promise<string> {
    try {
      // Phase 1: Forming
      await this.setPhase('forming');
      await this.teamLead.initialize();
      const roles = await this.teamLead.assembleTeam(
        this.config.topic,
        this.config.mode,
        this.config.roles
      );
      this.emit({ type: 'team_formed', roles });

      // Initialize agents
      const agentNames = roles.map((r) => r.title);
      for (const role of roles) {
        const agent = new Agent(role, this.provider);
        await agent.initialize(this.config.topic, this.config.mode, agentNames);
        this.agents.set(role.name, agent);
      }

      // Phase 2: Opening
      await this.setPhase('opening');
      this.messageBus.postPublic(
        '🎙️ Team Lead',
        `📋 **Discussion Topic**: ${this.config.topic}\n` +
        `🎯 **Mode**: ${this.config.mode}\n` +
        `👥 **Team**: ${agentNames.join(', ')}\n\n` +
        `Let's hear everyone's initial perspective.`
      );

      // Collect initial responses
      for (const [name, agent] of this.agents) {
        this.emit({ type: 'agent_thinking', agentName: name });
        const response = await agent.getInitialResponse();
        this.emit({ type: 'agent_done', agentName: name });
        await this.processActions(name, response);
      }

      // Phase 3: Discussion
      await this.setPhase('discussing');
      for (this.round = 1; this.round <= this.config.maxRounds; this.round++) {
        // Each agent processes the discussion and responds
        for (const [name, agent] of this.agents) {
          this.emit({ type: 'agent_thinking', agentName: name });

          // Build context: all messages visible to this agent
          const visible = this.messageBus.getVisibleMessages(name);
          const context = `[Round ${this.round}/${this.config.maxRounds}]\n\n` +
            `Discussion so far:\n${this.messageBus.formatTranscript(visible)}\n\n` +
            `Continue the discussion. Respond to other agents' points. ` +
            `You can speak publicly or start private conversations.`;

          const response = await agent.think(context);
          this.emit({ type: 'agent_done', agentName: name });
          await this.processActions(name, response);
        }

        // Team Lead evaluation
        if (this.round % this.config.evaluateEveryN === 0) {
          const allMessages = this.messageBus.getAllMessages();
          const transcript = this.messageBus.formatTranscript(allMessages);
          const evaluation = await this.teamLead.evaluateDiscussion(transcript);

          if (evaluation.intervention) {
            this.messageBus.postPublic('🎙️ Team Lead', evaluation.intervention);
          }

          if (evaluation.consensus) {
            this.emit({ type: 'consensus_reached' });
            break;
          }
        }
      }

      // Phase 4: Concluding
      await this.setPhase('concluding');
      this.messageBus.postPublic(
        '🎙️ Team Lead',
        '🔔 We are wrapping up. Please submit your final positions.'
      );

      // Collect final positions
      for (const [name, agent] of this.agents) {
        this.emit({ type: 'agent_thinking', agentName: name });
        const visible = this.messageBus.getVisibleMessages(name);
        const context =
          `The discussion is concluding. Submit your final position.\n\n` +
          `Full discussion:\n${this.messageBus.formatTranscript(visible)}\n\n` +
          `Respond with a "submit_final" action containing your final position.`;

        const response = await agent.think(context);
        this.emit({ type: 'agent_done', agentName: name });
        await this.processActions(name, response);
      }

      // Team Lead summary
      const allMessages = this.messageBus.getAllMessages();
      const fullTranscript = this.messageBus.formatTranscript(allMessages);
      const summary = await this.teamLead.produceSummary(fullTranscript);
      this.messageBus.postPublic('🎙️ Team Lead', `📝 **Final Summary**\n\n${summary}`);
      this.emit({ type: 'summary', content: summary });

      // Phase 5: Closed
      await this.setPhase('closed');

      return summary;
    } finally {
      await this.cleanup();
    }
  }

  /** Process structured actions from an agent */
  private async processActions(
    agentName: string,
    response: AgentResponse
  ): Promise<void> {
    for (const action of response.actions) {
      switch (action.type) {
        case 'speak':
          this.messageBus.postPublic(agentName, action.content);
          break;

        case 'initiate_dm':
          await this.handleDM(agentName, action.target, action.question);
          break;

        case 'dm_reply':
          // DM replies are handled within handleDM loop
          break;

        case 'conclude_dm':
          this.messageBus.postPublic(
            agentName,
            `💬 [DM Summary] ${action.summary}`
          );
          break;

        case 'submit_final':
          this.messageBus.postPublic(
            agentName,
            `📌 **Final Position**: ${action.position}`
          );
          break;
      }
    }
  }

  /** Handle a DM conversation between two agents */
  private async handleDM(
    initiator: string,
    targetName: string,
    question: string
  ): Promise<void> {
    const target = this.agents.get(targetName);
    if (!target) {
      // Target not found — post publicly instead
      this.messageBus.postPublic(
        initiator,
        `(Tried to DM ${targetName} but they're not in this meeting) ${question}`
      );
      return;
    }

    this.emit({ type: 'dm_started', from: initiator, to: targetName });
    this.messageBus.postDM(initiator, targetName, question);

    // Target responds to DM
    this.emit({ type: 'agent_thinking', agentName: targetName });
    const dmContext =
      `${initiator} has started a private conversation with you.\n\n` +
      `Their message: ${question}\n\n` +
      `Respond privately with a "dm_reply" action. If you're done, use "conclude_dm" with a summary.`;

    const dmResponse = await target.think(dmContext);
    this.emit({ type: 'agent_done', agentName: targetName });

    // Process DM response
    for (const action of dmResponse.actions) {
      if (action.type === 'dm_reply') {
        this.messageBus.postDM(targetName, initiator, action.content);
      } else if (action.type === 'conclude_dm') {
        this.messageBus.postDM(targetName, initiator, action.summary);
        this.emit({
          type: 'dm_ended',
          from: initiator,
          to: targetName,
          summary: action.summary,
        });
        // Post summary to public channel
        this.messageBus.postPublic(
          targetName,
          `💬 [DM with ${initiator}] ${action.summary}`
        );
      }
    }
  }

  /** Transition to a new phase */
  private async setPhase(phase: MeetingPhase): Promise<void> {
    this.phase = phase;
    this.emit({ type: 'phase_change', phase });
  }

  /** Clean up all agents */
  private async cleanup(): Promise<void> {
    const shutdowns = [...this.agents.values()].map((a) => a.shutdown());
    shutdowns.push(this.teamLead.shutdown());
    await Promise.allSettled(shutdowns);
  }
}
