import fs from 'fs';
import path from 'path';

const RUNS_DIR = process.env.RUNS_DIR || 'runs';
const STATE_FILE = path.join(RUNS_DIR, 'state.json');

export function ensureRunsDir() {
  if (!fs.existsSync(RUNS_DIR)) {
    fs.mkdirSync(RUNS_DIR, { recursive: true });
  }
}

export function loadState() {
  ensureRunsDir();
  if (fs.existsSync(STATE_FILE)) {
    try {
      const content = fs.readFileSync(STATE_FILE, 'utf-8');
      return JSON.parse(content);
    } catch (err) {
      console.error('Error loading state file, resetting to empty state:', err);
    }
  }
  return {
    completedSteps: [],
    watcherHistory: [],
    auditorHistory: []
  };
}

export function saveState(state) {
  ensureRunsDir();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

export function logMessage(level, message, meta) {
  ensureRunsDir();
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] [${level}] ${message} ${meta ? JSON.stringify(meta) : ''}\n`;
  console.log(logEntry.trim());
  try {
    fs.appendFileSync(path.join(RUNS_DIR, 'night-auditor.log'), logEntry, 'utf-8');
  } catch (err) {
    console.error('Failed to write to log file:', err);
  }
}
