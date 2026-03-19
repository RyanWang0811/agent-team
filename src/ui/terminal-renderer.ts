// ============================================================
// Terminal Renderer — rich terminal output for meetings
// ============================================================

import chalk from 'chalk';
import ora from 'ora';
import type { MeetingEvent, ChannelMessage, AgentRole } from '../core/types.js';

// Distinct colors for each agent
const AGENT_COLORS = [
  chalk.cyan,
  chalk.magenta,
  chalk.yellow,
  chalk.green,
  chalk.blue,
  chalk.red,
  chalk.white,
];

const PHASE_LABELS: Record<string, string> = {
  forming: '🏗️  Forming Team',
  opening: '📢  Opening Session',
  discussing: '💬  Discussion',
  concluding: '🔔  Concluding',
  closed: '✅  Session Closed',
};

export class TerminalRenderer {
  private colorMap = new Map<string, (text: string) => string>();
  private spinner: ReturnType<typeof ora> | null = null;
  private agentCount = 0;

  /** Bind to orchestrator events */
  handleEvent(event: MeetingEvent): void {
    switch (event.type) {
      case 'phase_change':
        this.renderPhaseChange(event.phase);
        break;
      case 'message':
        this.renderMessage(event.message);
        break;
      case 'agent_thinking':
        this.startThinking(event.agentName);
        break;
      case 'agent_done':
        this.stopThinking();
        break;
      case 'team_formed':
        this.renderTeamFormed(event.roles);
        break;
      case 'dm_started':
        this.renderDMStarted(event.from, event.to);
        break;
      case 'dm_ended':
        this.renderDMEnded(event.from, event.to);
        break;
      case 'consensus_reached':
        this.renderConsensus();
        break;
      case 'summary':
        // Summary is displayed as a regular message
        break;
      case 'error':
        this.renderError(event.error);
        break;
    }
  }

  private getColor(name: string): (text: string) => string {
    if (!this.colorMap.has(name)) {
      this.colorMap.set(name, AGENT_COLORS[this.agentCount++ % AGENT_COLORS.length]);
    }
    return this.colorMap.get(name)!;
  }

  private renderPhaseChange(phase: string): void {
    this.stopThinking();
    const label = PHASE_LABELS[phase] || phase;
    console.log();
    console.log(chalk.bold.bgBlue.white(` ${label} `));
    console.log(chalk.dim('─'.repeat(60)));
  }

  private renderMessage(msg: ChannelMessage): void {
    this.stopThinking();
    const color = this.getColor(msg.from);
    const isDM = msg.channel === 'dm';
    const isUserDM = msg.metadata?.userDM === true;

    // Channel indicator
    let prefix: string;
    if (isUserDM) {
      prefix = chalk.bgYellow.black(' 👤 USER DM ');
    } else if (isDM) {
      prefix = chalk.bgMagenta.white(` 🔒 DM → ${msg.to} `);
    } else {
      prefix = chalk.bgGray.white(' 📢 Public ');
    }

    // Agent name
    const nameLabel = color(chalk.bold(msg.from));

    // Time
    const time = chalk.dim(
      msg.timestamp.toLocaleTimeString('en-US', { hour12: false })
    );

    console.log();
    console.log(`${prefix} ${nameLabel} ${time}`);

    // Content with left border
    const borderColor = isDM ? chalk.magenta : chalk.gray;
    const lines = msg.content.split('\n');
    for (const line of lines) {
      console.log(`${borderColor('│')} ${line}`);
    }
  }

  private renderTeamFormed(roles: AgentRole[]): void {
    this.stopThinking();
    console.log();
    console.log(chalk.bold('👥 Team Assembled:'));
    for (const role of roles) {
      const color = this.getColor(role.name);
      console.log(`   ${color('●')} ${chalk.bold(role.title)} — ${chalk.dim(role.expertise)}`);
    }
  }

  private renderDMStarted(from: string, to: string): void {
    const fromColor = this.getColor(from);
    const toColor = this.getColor(to);
    console.log();
    console.log(
      chalk.dim(`  🔒 Private conversation started: `) +
      fromColor(from) +
      chalk.dim(' ↔ ') +
      toColor(to)
    );
  }

  private renderDMEnded(from: string, to: string): void {
    const fromColor = this.getColor(from);
    const toColor = this.getColor(to);
    console.log(
      chalk.dim(`  🔓 Private conversation ended: `) +
      fromColor(from) +
      chalk.dim(' ↔ ') +
      toColor(to)
    );
  }

  private renderConsensus(): void {
    this.stopThinking();
    console.log();
    console.log(chalk.bold.green('🤝 Consensus detected by Team Lead!'));
  }

  private renderError(error: string): void {
    this.stopThinking();
    console.log();
    console.log(chalk.bold.red(`❌ Error: ${error}`));
  }

  private startThinking(agentName: string): void {
    this.stopThinking();
    const color = this.getColor(agentName);
    this.spinner = ora({
      text: color(`${agentName} is thinking...`),
      spinner: 'dots',
    }).start();
  }

  private stopThinking(): void {
    if (this.spinner) {
      this.spinner.stop();
      this.spinner = null;
    }
  }
}
