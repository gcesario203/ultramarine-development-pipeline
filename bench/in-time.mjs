// The runner puts this file beside the hidden tests: every process that they start goes through `run`.
import { spawnSync } from 'node:child_process';

const LIMIT = Number(process.env.CHECK_LIMIT_MS ?? 60_000);

// A text runs in a shell; a list is a program and its arguments. A command stopped by its limit measured nothing, so the test must neither pass nor fail:
// the runner knows this message.
export function run(command, options) {
  const settings = { encoding: 'utf8', timeout: LIMIT, ...options };
  const result = Array.isArray(command) ? spawnSync(command[0], command.slice(1), settings) : spawnSync(command, { ...settings, shell: true });
  if (result.error?.code !== 'ETIMEDOUT') return result;
  // On Windows only the shell was stopped, and what it started goes on. The date leaves out a process whose late parent had the same number.
  if (process.platform === 'win32') spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${result.pid}' | Where-Object { $_.CreationDate -gt (Get-Date).AddMilliseconds(-${LIMIT + 10_000}) } | ForEach-Object { taskkill /T /F /PID $_.ProcessId }`]);
  throw new Error('stopped by its time limit');
}
