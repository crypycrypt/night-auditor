import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { runDeterministicChecks } from '../src/watcher.js';
import { loadState, saveState } from '../src/state.js';

test('Watcher deterministic checks - duplicate records', () => {
  const dexData = {
    pairs: [
      { pairAddress: '0x123', priceChange: { h24: 1.0 }, liquidity: { usd: 1000 } },
      { pairAddress: '0x123', priceChange: { h24: 1.0 }, liquidity: { usd: 1000 } }
    ]
  };
  const findings = runDeterministicChecks(dexData, { tokens: [] });
  const dupFindings = findings.filter(f => f.checkName === 'duplicate_records');
  assert.strictEqual(dupFindings.length, 1);
});

test('Watcher deterministic checks - impossible price change', () => {
  const dexData = {
    pairs: [
      { pairAddress: '0x456', priceChange: { h24: 15000 }, liquidity: { usd: 1000 } }
    ]
  };
  const findings = runDeterministicChecks(dexData, { tokens: [] });
  const impFindings = findings.filter(f => f.checkName === 'impossible_values');
  assert.strictEqual(impFindings.length, 1);
  assert.strictEqual(impFindings[0].severity, 'critical');
});

test('Watcher deterministic checks - vanished liquidity', () => {
  const dexData = {
    pairs: [
      { pairAddress: '0x789', priceChange: { h24: 5 }, liquidity: { usd: 0 } }
    ]
  };
  const findings = runDeterministicChecks(dexData, { tokens: [] });
  const liqFindings = findings.filter(f => f.checkName === 'vanished_liquidity');
  assert.strictEqual(liqFindings.length, 1);
  assert.strictEqual(liqFindings[0].severity, 'high');
});

test('Crash-resume state persistence test', () => {
  const testRunsDir = path.join('runs-test-' + Date.now());
  process.env.RUNS_DIR = testRunsDir;
  
  try {
    const initialState = loadState();
    initialState.completedSteps = ['step-1'];
    initialState.lastWatcherCycleId = 'watcher-test-1';
    saveState(initialState);

    // Simulate process restart by reloading state
    const resumedState = loadState();
    assert.deepStrictEqual(resumedState.completedSteps, ['step-1']);
    assert.strictEqual(resumedState.lastWatcherCycleId, 'watcher-test-1');
  } finally {
    try {
      fs.rmSync(testRunsDir, { recursive: true, force: true });
    } catch {}
    process.env.RUNS_DIR = 'runs';
  }
});
