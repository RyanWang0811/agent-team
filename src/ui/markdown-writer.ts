// ============================================================
// Markdown Writer — live-write discussion to markdown file
// ============================================================

import { writeFile, appendFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { MeetingEvent, ChannelMessage, AgentRole } from '../core/types.js';

export class MarkdownWriter {
  private outputPath: string;
  private initialized = false;

  constructor(outputPath?: string) {
    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    this.outputPath =
      outputPath || join(process.cwd(), `discussion_${timestamp}.md`);
  }

  getOutputPath(): string {
    return this.outputPath;
  }

  /** Bind to orchestrator events */
  async handleEvent(event: MeetingEvent): Promise<void> {
    switch (event.type) {
      case 'phase_change':
        await this.writePhaseChange(event.phase);
        break;
      case 'message':
        await this.writeMessage(event.message);
        break;
      case 'team_formed':
        await this.writeTeamFormed(event.roles);
        break;
      case 'dm_started':
        await this.append(
          `\n> 🔒 *Private conversation started: ${event.from} ↔ ${event.to}*\n`
        );
        break;
      case 'dm_ended':
        await this.append(
          `\n> 🔓 *Private conversation ended: ${event.from} ↔ ${event.to}*\n`
        );
        break;
      case 'consensus_reached':
        await this.append('\n---\n\n### 🤝 Consensus Reached\n');
        break;
      case 'summary':
        await this.append(`\n---\n\n## 📝 Final Summary\n\n${event.content}\n`);
        break;
      case 'error':
        await this.append(`\n> ❌ **Error**: ${event.error}\n`);
        break;
    }
  }

  private async ensureInit(): Promise<void> {
    if (!this.initialized) {
      await mkdir(dirname(this.outputPath), { recursive: true });
      await writeFile(this.outputPath, '', 'utf-8');
      this.initialized = true;
    }
  }

  private async append(content: string): Promise<void> {
    await this.ensureInit();
    await appendFile(this.outputPath, content, 'utf-8');
  }

  private async writePhaseChange(phase: string): Promise<void> {
    const labels: Record<string, string> = {
      forming: '🏗️ Forming Team',
      opening: '📢 Opening Session',
      discussing: '💬 Discussion',
      concluding: '🔔 Concluding',
      closed: '✅ Session Closed',
    };

    if (phase === 'forming') {
      // Write document header
      await this.append(
        `# 🎙️ Team Discussion\n\n` +
        `*${new Date().toLocaleString()}*\n\n---\n`
      );
    }

    await this.append(`\n## ${labels[phase] || phase}\n\n`);
  }

  private async writeMessage(msg: ChannelMessage): Promise<void> {
    const isDM = msg.channel === 'dm';
    const isUserDM = msg.metadata?.userDM === true;

    let header: string;
    if (isUserDM) {
      header = `#### 👤 User → ${msg.to} (Private)`;
    } else if (isDM) {
      header = `#### 🔒 ${msg.from} → ${msg.to} (DM)`;
    } else {
      header = `#### 📢 ${msg.from}`;
    }

    // Wrap DMs in collapsible details
    if (isDM) {
      await this.append(
        `\n<details>\n<summary>${header}</summary>\n\n${msg.content}\n\n</details>\n`
      );
    } else {
      await this.append(
        `\n${header}\n\n> ${msg.content.split('\n').join('\n> ')}\n`
      );
    }
  }

  private async writeTeamFormed(roles: AgentRole[]): Promise<void> {
    let content = '\n### 👥 Team\n\n';
    for (const role of roles) {
      content += `- **${role.title}** — ${role.expertise}\n`;
    }
    await this.append(content + '\n');
  }
}
