import fs from 'fs';
import path from 'path';
import { logMessage, ensureRunsDir } from './state.js';

export function runDeterministicChecks(dexData, fixtureData) {
  const findings = [];
  const now = Date.now();

  const items = [];
  if (dexData && dexData.pairs) {
    items.push(...dexData.pairs);
  }
  if (fixtureData && fixtureData.tokens) {
    items.push(...fixtureData.tokens);
  }

  const seenIds = new Set();

  for (const item of items) {
    const id = item.pairAddress || item.id || item.symbol || 'unknown';

    if (seenIds.has(id)) {
      findings.push({
        id: `dup-${id}-${Date.now()}`,
        agent: 'watcher',
        checkName: 'duplicate_records',
        rawValues: { id, item },
        description: `Duplicate record detected for ID/Symbol: ${id}`,
        timestamp: new Date().toISOString(),
        severity: 'medium'
      });
    } else {
      seenIds.add(id);
    }

    if (item.pairCreatedAt || item.updatedAt || item.timestamp) {
      const ts = new Date(item.pairCreatedAt || item.updatedAt || item.timestamp).getTime();
      if (!isNaN(ts)) {
        const ageHours = (now - ts) / (1000 * 60 * 60);
        if (ageHours > 720) {
          findings.push({
            id: `stale-${id}-${Date.now()}`,
            agent: 'watcher',
            checkName: 'stale_timestamps',
            rawValues: { id, timestamp: item.pairCreatedAt || item.updatedAt || item.timestamp, ageHours },
            description: `Stale record detected for ${id} with age ${ageHours.toFixed(1)} hours`,
            timestamp: new Date().toISOString(),
            severity: 'low'
          });
        }
      }
    }

    const priceChange24h = item.priceChange?.h24 || item.priceChangePercentage24h;
    if (priceChange24h !== undefined && priceChange24h > 10000) {
      findings.push({
        id: `impossible-price-${id}-${Date.now()}`,
        agent: 'watcher',
        checkName: 'impossible_values',
        rawValues: { id, priceChange24h },
        description: `Impossible price change of ${priceChange24h}% detected for ${id}`,
        timestamp: new Date().toISOString(),
        severity: 'critical'
      });
    }

    const liqUsd = item.liquidity?.usd;
    if (liqUsd !== undefined && liqUsd === 0) {
      findings.push({
        id: `vanished-liq-${id}-${Date.now()}`,
        agent: 'watcher',
        checkName: 'vanished_liquidity',
        rawValues: { id, liquidityUsd: liqUsd },
        description: `Vanished liquidity ($0) detected for ${id}`,
        timestamp: new Date().toISOString(),
        severity: 'high'
      });
    }

    if (item.percentageWithoutDenominator !== undefined || (typeof item.ratio === 'string' && !item.ratio.includes('/'))) {
      findings.push({
        id: `no-denom-${id}-${Date.now()}`,
        agent: 'watcher',
        checkName: 'percentages_without_denominator',
        rawValues: { id, item },
        description: `Percentage or ratio reported without proper denominator for ${id}`,
        timestamp: new Date().toISOString(),
        severity: 'medium'
      });
    }
  }

  return findings;
}

export async function executeWatcherCycle(cycleId) {
  logMessage('INFO', `Starting Watcher cycle ${cycleId}`);
  
  let dexScreenerData = null;
  let fixtureData = null;

  try {
    const res = await fetch('https://api.dexscreener.com/latest/dex/search?q=ethereum');
    if (res.ok) {
      dexScreenerData = await res.json();
    } else {
      logMessage('WARN', `DexScreener API returned status ${res.status}`);
    }
  } catch (err) {
    logMessage('ERROR', `Network error fetching DexScreener API: ${err.message}`);
  }

  const fixturePath = path.join(process.cwd(), 'fixtures', 'reference-tokens.json');
  try {
    if (fs.existsSync(fixturePath)) {
      fixtureData = JSON.parse(fs.readFileSync(fixturePath, 'utf-8'));
    } else {
      ensureRunsDir();
      const defaultFixture = {
        tokens: [
          {
            symbol: "TEST1",
            pairAddress: "0x1234567890abcdef1234567890abcdef12345678",
            priceChange: { h24: 5.5 },
            liquidity: { usd: 50000 },
            pairCreatedAt: new Date().toISOString()
          }
        ]
      };
      if (!fs.existsSync(path.dirname(fixturePath))) {
        fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
      }
      fs.writeFileSync(fixturePath, JSON.stringify(defaultFixture, null, 2), 'utf-8');
      fixtureData = defaultFixture;
    }
  } catch (err) {
    logMessage('ERROR', `Error loading fixture file: ${err.message}`);
  }

  const findings = runDeterministicChecks(dexScreenerData, fixtureData);
  logMessage('INFO', `Watcher cycle ${cycleId} completed with ${findings.length} findings.`);

  return {
    cycleId,
    timestamp: new Date().toISOString(),
    dexScreenerData: dexScreenerData ? { pairCount: dexScreenerData.pairs?.length || 0 } : null,
    fixtureData: fixtureData ? { tokenCount: fixtureData.tokens?.length || 0 } : null,
    findings
  };
}
