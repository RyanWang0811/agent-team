// ============================================================
// E2E Test — full meeting lifecycle with mock provider
// ============================================================

import { Orchestrator } from '../src/core/orchestrator.js';
import { createProvider } from '../src/providers/index.js';
import type { MeetingConfig, MeetingEvent } from '../src/core/types.js';

const events: MeetingEvent[] = [];

async function runTest(): Promise<void> {
  console.log('🧪 E2E Test: Full meeting lifecycle with mock provider\n');

  const config: MeetingConfig = {
    topic: '設計一個高可用的認證系統',
    mode: 'debate',
    maxRounds: 3,
    evaluateEveryN: 2,
    roles: ['architect', 'backend', 'security'],
    provider: 'mock',
  };

  const provider = createProvider({ provider: 'mock' });
  const orchestrator = new Orchestrator(config, provider);

  // Collect events
  orchestrator.onEvent((event) => {
    events.push(event);
  });

  console.log('▶️  Starting meeting...\n');
  const summary = await orchestrator.run();

  // Assertions
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, label: string): void {
    if (condition) {
      console.log(`  ✅ ${label}`);
      passed++;
    } else {
      console.log(`  ❌ ${label}`);
      failed++;
    }
  }

  console.log('\n📊 Assertions:\n');

  // Check phases
  const phases = events
    .filter((e) => e.type === 'phase_change')
    .map((e) => (e as { type: 'phase_change'; phase: string }).phase);
  assert(phases.includes('forming'), 'Phase: forming occurred');
  assert(phases.includes('opening'), 'Phase: opening occurred');
  assert(phases.includes('discussing'), 'Phase: discussing occurred');
  assert(
    phases.includes('concluding') || phases.includes('closed'),
    'Phase: concluding/closed occurred'
  );

  // Check team formed
  const teamEvents = events.filter((e) => e.type === 'team_formed');
  assert(teamEvents.length === 1, 'Team formed event fired');

  // Check messages
  const messageEvents = events.filter((e) => e.type === 'message');
  assert(messageEvents.length > 0, 'Messages were exchanged');
  console.log(`     (${messageEvents.length} messages total)`);

  // Check agent thinking events
  const thinkingEvents = events.filter((e) => e.type === 'agent_thinking');
  assert(thinkingEvents.length > 0, 'Agents were thinking');

  // Check summary
  assert(summary.length > 0, 'Summary was produced');
  assert(typeof summary === 'string', 'Summary is a string');

  // Check no errors
  const errors = events.filter((e) => e.type === 'error');
  assert(errors.length === 0, 'No errors occurred');

  console.log(`\n📈 Results: ${passed} passed, ${failed} failed`);

  if (failed > 0) {
    console.log('\n❌ Some tests failed!');
    process.exit(1);
  } else {
    console.log('\n✅ All tests passed!');
  }
}

runTest().catch((err) => {
  console.error('❌ Test crashed:', err);
  process.exit(1);
});
