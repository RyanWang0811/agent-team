// ============================================================
// Agent Team — main entry point & public API
// ============================================================

export { Orchestrator } from './core/orchestrator.js';
export { MessageBus } from './core/message-bus.js';
export { Agent } from './core/agent.js';
export { TeamLead } from './core/team-lead.js';
export { createProvider } from './providers/index.js';
export { TerminalRenderer } from './ui/terminal-renderer.js';
export { MarkdownWriter } from './ui/markdown-writer.js';
export { ROLE_PRESETS, findRole, listRoleNames } from './roles/presets.js';
export { loadCustomPersonas } from './roles/personas.js';

export type * from './core/types.js';
export type * from './providers/types.js';
