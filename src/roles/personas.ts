// ============================================================
// Personas — custom persona file loader
// ============================================================

import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { AgentRole } from '../core/types.js';

const PERSONA_DIR = '.agent-team/teammates';

/**
 * Load custom personas from .agent-team/teammates/<name>.md
 *
 * Format:
 * ---
 * name: custom-expert
 * title: Custom Expert
 * expertise: domain-specific knowledge
 * personality: behavioral traits
 * ---
 * System prompt content here...
 */
export async function loadCustomPersonas(
  basePath: string = process.cwd()
): Promise<AgentRole[]> {
  const dir = join(basePath, PERSONA_DIR);
  const personas: AgentRole[] = [];

  try {
    const files = await readdir(dir);
    const mdFiles = files.filter((f) => f.endsWith('.md'));

    for (const file of mdFiles) {
      try {
        const content = await readFile(join(dir, file), 'utf-8');
        const persona = parsePersonaFile(content);
        if (persona) personas.push(persona);
      } catch {
        // Skip invalid files
      }
    }
  } catch {
    // Directory doesn't exist — no custom personas
  }

  return personas;
}

function parsePersonaFile(content: string): AgentRole | null {
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!fmMatch) return null;

  const frontmatter = fmMatch[1];
  const body = fmMatch[2].trim();

  const fields: Record<string, string> = {};
  for (const line of frontmatter.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      fields[key] = value;
    }
  }

  if (!fields.name || !fields.title) return null;

  return {
    name: fields.name,
    title: fields.title,
    expertise: fields.expertise || '',
    personality: fields.personality || '',
    systemPrompt: body || `You are ${fields.title}.`,
  };
}
