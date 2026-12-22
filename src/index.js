import { loadState, saveState, logMessage } from './state.js';
import { executeWatcherCycle } from './watcher.js';
import { executeAuditorCycle } from './auditor.js';
import { generateMorningReport } from './reporter.js';

async function main() {
  const args = process.argv.slice(2);
  const isOnce = args.includes('--once');
  const isTestMode = args.includes('--test-mode');

  logMessage('INFO', `Night Auditor starting up. Mode: ${isOnce ? 'once' : isTestMode ? 'test-mode' : 'daemon/scheduled'}`);

  const state = loadState();

  // Run a watcher cycle
  const watcherCycleId = `watcher-${Date.now()}`;
  try {
    const watcherResult = await executeWatcherCycle(watcherCycleId);
    state.lastWatcherCycleId = watcherCycleId;
    state.lastWatcherTimestamp = watcherResult.timestamp;
    state.watcherHistory.push(watcherResult);
    if (!state.completedSteps.includes(`watcher-${watcherCycleId}`)) {
      state.completedSteps.push(`watcher-${watcherCycleId}`);
    }
    saveState(state);
  } catch (err) {
    logMessage('ERROR', `Watcher cycle failed: ${err.message}`);
  }

  // Run an auditor cycle
  const auditorCycleId = `auditor-${Date.now()}`;
  try {
    const auditorResult = await executeAuditorCycle(auditorCycleId);
    state.lastAuditorCycleId = auditorCycleId;
    state.lastAuditorTimestamp = auditorResult.timestamp;
    state.auditorHistory.push(auditorResult);
    if (!state.completedSteps.includes(`auditor-${auditorCycleId}`)) {
      state.completedSteps.push(`auditor-${auditorCycleId}`);
    }
    saveState(state);
  } catch (err) {
    logMessage('ERROR', `Auditor cycle failed: ${err.message}`);
  }

  // Generate morning report
  const reportPath = generateMorningReport(state);
  logMessage('INFO', `Morning report generated at ${reportPath}`);

  if (isOnce) {
    logMessage('INFO', 'Once mode complete. Exiting.');
    process.exit(0);
  }

  const intervalMs = isTestMode 
    ? parseInt(process.env.TEST_MODE_INTERVAL_MS || '30000', 10) 
    : parseInt(process.env.WATCHER_INTERVAL_MS || '900000', 10);

  logMessage('INFO', `Running in scheduled mode. Next cycle in ${intervalMs / 1000} seconds.`);

  setInterval(async () => {
    try {
      const currentState = loadState();
      const wId = `watcher-${Date.now()}`;
      const wRes = await executeWatcherCycle(wId);
      currentState.lastWatcherCycleId = wId;
      currentState.lastWatcherTimestamp = wRes.timestamp;
      currentState.watcherHistory.push(wRes);
      currentState.completedSteps.push(`watcher-${wId}`);
      saveState(currentState);

      if (currentState.watcherHistory.length % 4 === 0) {
        const aId = `auditor-${Date.now()}`;
        const aRes = await executeAuditorCycle(aId);
        currentState.lastAuditorCycleId = aId;
        currentState.lastAuditorTimestamp = aRes.timestamp;
        currentState.auditorHistory.push(aRes);
        currentState.completedSteps.push(`auditor-${aId}`);
        saveState(currentState);
      }

      generateMorningReport(currentState);
    } catch (err) {
      logMessage('ERROR', `Scheduled cycle error: ${err.message}`);
    }
  }, intervalMs);
}

if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  main().catch(err => {
    console.error('Fatal error in main:', err);
    process.exit(1);
  });
}
