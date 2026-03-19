#!/usr/bin/env node
// ============================================================
// CLI — command-line interface for agent-team
// ============================================================

import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import * as readline from 'node:readline';
import { createProvider } from '../providers/index.js';
import { Orchestrator } from '../core/orchestrator.js';
import { TerminalRenderer } from './terminal-renderer.js';
import { MarkdownWriter } from './markdown-writer.js';
import { listRoleNames, ROLE_PRESETS } from '../roles/presets.js';
import type { MeetingConfig, InteractionMode } from '../core/types.js';

const BANNER = `
${chalk.bold.cyan('╔══════════════════════════════════════╗')}
${chalk.bold.cyan('║')}   ${chalk.bold('🎙️  Agent Team')}  ${chalk.dim('v0.1.0')}            ${chalk.bold.cyan('║')}
${chalk.bold.cyan('║')}   ${chalk.dim('Multi-Agent Collaboration Framework')} ${chalk.bold.cyan('║')}
${chalk.bold.cyan('╚══════════════════════════════════════╝')}
`;

const program = new Command();

program
  .name('agent-team')
  .description('Multi-agent collaboration & debate framework')
  .version('0.1.0');

program
  .command('discuss')
  .description('Start a team discussion on a topic')
  .argument('[topic]', 'Discussion topic')
  .option('-m, --mode <mode>', 'Interaction mode: debate|review|brainstorm|interview|freeform', 'debate')
  .option('-r, --roles <roles>', 'Comma-separated role names (e.g., architect,dba,security)')
  .option('--max-rounds <n>', 'Maximum discussion rounds', '5')
  .option('--eval-every <n>', 'Team Lead evaluates every N rounds', '2')
  .option('-p, --provider <provider>', 'LLM provider: cursor|mock', 'mock')
  .option('-k, --api-key <key>', 'API key (or set CURSOR_API_KEY env)')
  .option('--model <model>', 'LLM model to use')
  .option('-o, --output <path>', 'Markdown output file path')
  .option('--no-markdown', 'Disable markdown file output')
  .action(async (topic: string | undefined, options: Record<string, string | boolean | undefined>) => {
    console.log(BANNER);

    // If no topic, ask interactively
    if (!topic) {
      const { inputTopic } = await inquirer.prompt([{
        type: 'input',
        name: 'inputTopic',
        message: '📋 What should the team discuss?',
        validate: (v: string) => v.trim().length > 0 || 'Please enter a topic',
      }]);
      topic = inputTopic;
    }

    // Validate mode
    const validModes = ['debate', 'review', 'brainstorm', 'interview', 'freeform'];
    const mode = (options.mode as string) || 'debate';
    if (!validModes.includes(mode)) {
      console.error(chalk.red(`Invalid mode: ${mode}. Use one of: ${validModes.join(', ')}`));
      process.exit(1);
    }

    // Parse roles
    const roles = options.roles
      ? (options.roles as string).split(',').map((r) => r.trim())
      : undefined;

    // Validate roles
    if (roles) {
      const available = listRoleNames();
      const invalid = roles.filter((r) => !available.includes(r));
      if (invalid.length > 0) {
        console.error(chalk.red(`Unknown roles: ${invalid.join(', ')}`));
        console.log(chalk.dim(`Available: ${available.join(', ')}`));
        process.exit(1);
      }
    }

    const config: MeetingConfig = {
      topic: topic!,
      mode: mode as InteractionMode,
      maxRounds: parseInt(options['max-rounds'] as string || options.maxRounds as string || '5', 10),
      evaluateEveryN: parseInt(options['eval-every'] as string || options.evalEvery as string || '2', 10),
      roles,
      provider: (options.provider as 'cursor' | 'mock') || 'mock',
      apiKey: options['api-key'] as string || options.apiKey as string,
      model: options.model as string,
      outputPath: options.output as string,
    };

    // Create provider
    let provider;
    try {
      provider = createProvider({
        provider: config.provider,
        apiKey: config.apiKey,
        model: config.model,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(chalk.red(`\n❌ Provider error: ${msg}`));
      process.exit(1);
    }

    console.log(chalk.dim(`Provider: ${config.provider} | Mode: ${config.mode} | Max rounds: ${config.maxRounds}`));
    console.log();

    // Setup orchestrator
    const orchestrator = new Orchestrator(config, provider);

    // Setup terminal renderer
    const renderer = new TerminalRenderer();
    orchestrator.onEvent((event) => renderer.handleEvent(event));

    // Setup markdown writer
    let mdWriter: MarkdownWriter | undefined;
    if (options.markdown !== false) {
      mdWriter = new MarkdownWriter(config.outputPath);
      orchestrator.onEvent((event) => mdWriter!.handleEvent(event));
    }

    // Setup user input listener
    const inputListener = setupUserInput(orchestrator);

    try {
      const summary = await orchestrator.run();

      console.log();
      console.log(chalk.bold.green('✅ Discussion complete!'));

      if (mdWriter) {
        console.log(chalk.dim(`📄 Transcript saved to: ${mdWriter.getOutputPath()}`));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(chalk.red(`\n❌ Error: ${msg}`));
      process.exit(1);
    } finally {
      inputListener?.close();
    }
  });

program
  .command('roles')
  .description('List available role presets')
  .action(() => {
    console.log(BANNER);
    console.log(chalk.bold('Available Role Presets:\n'));
    for (const role of ROLE_PRESETS) {
      console.log(`  ${chalk.bold.cyan(role.name.padEnd(15))} ${chalk.bold(role.title)}`);
      console.log(`  ${' '.repeat(15)} ${chalk.dim(role.expertise)}`);
      console.log(`  ${' '.repeat(15)} ${chalk.italic(role.personality)}`);
      console.log();
    }
  });

/** Setup stdin listener for real-time user commands */
function setupUserInput(orchestrator: Orchestrator): { close: () => void } | undefined {
  if (!process.stdin.isTTY) return undefined;

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  rl.on('line', (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // User commands
    if (trimmed === '/stop') {
      console.log(chalk.yellow('\n🛑 User requested stop'));
      process.exit(0);
    }

    if (trimmed.startsWith('/redirect ')) {
      const newDirection = trimmed.slice(10);
      console.log(chalk.yellow(`\n📍 Redirecting discussion: ${newDirection}`));
      // Post as Team Lead intervention
      orchestrator.getMessageBus().postPublic(
        '🎙️ Team Lead',
        `📍 **Direction Change**: ${newDirection}`
      );
      return;
    }

    // @agent-name message → user DM
    const dmMatch = trimmed.match(/^@(\S+)\s+(.+)$/);
    if (dmMatch) {
      const [, agentName, message] = dmMatch;
      try {
        orchestrator.sendUserDM(agentName, message);
        console.log(chalk.dim(`  📩 DM sent to ${agentName}`));
      } catch {
        console.log(chalk.red(`  ❌ Agent not found: ${agentName}`));
        console.log(chalk.dim(`  Available: ${orchestrator.getAgentNames().join(', ')}`));
      }
      return;
    }

    // Unrecognized — show help
    console.log(chalk.dim('\n  Commands:'));
    console.log(chalk.dim('    @agent-name message  — Send private DM'));
    console.log(chalk.dim('    /redirect <direction> — Redirect discussion'));
    console.log(chalk.dim('    /stop                — End session'));
  });

  return { close: () => rl.close() };
}

program.parse();
