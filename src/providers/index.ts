// ============================================================
// Provider Factory — create LLM provider from config
// ============================================================

import type { LLMProvider, ProviderConfig } from './types.js';
import { CursorCloudProvider } from './cursor-cloud.js';
import { MockProvider } from './mock.js';

export function createProvider(config: ProviderConfig): LLMProvider {
  switch (config.provider) {
    case 'cursor':
      return new CursorCloudProvider(config);
    case 'mock':
      return new MockProvider();
    default:
      throw new Error(`Unknown provider: ${config.provider}`);
  }
}

export { CursorCloudProvider } from './cursor-cloud.js';
export { MockProvider } from './mock.js';
export type * from './types.js';
