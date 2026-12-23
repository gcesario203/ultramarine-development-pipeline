// Commands with a time limit, and the end of what they leave running. The runner puts this file beside the hidden tests: every process that they start
// goes through `run`. The sessions use the same rule.
import { spawnSync } from 'node:child_process';

const LIMIT = Number(process.env.CHECK_LIMIT_MS ?? 60_000);
const powershell = (script) => spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', maxBuffer: 2 ** 26, windowsHide: true }).stdout ?? '';

// Every process now: { id, parent, created, command }, with `created` in milliseconds.
export function processes() {
  const out = powershell(`ConvertTo-Json -Compress @(Get-CimInstance Win32_Process | Where-Object { $_.CreationDate } | ForEach-Object { [pscustomobject]@{ id = $_.ProcessId; parent = $_.ParentProcessId; created = ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds(); command = "$($_.Name) $($_.CommandLine)" } })`);
  try { return JSON.parse(out); } catch { return []; } // nothing known, nothing ended
}

// What a command left, given its number and the time just before and just after it ran. Windows gives the number of a process that ended to another one and
// does not correct the parent that a process names, so a number alone proves nothing: the dates must agree too. The rest under these numbers is in doubt.
export function leftBy(list, { id, from, to }) {
  const under = (parent, fits) => list.filter((one) => one.parent === parent && one.id !== parent).map((one) => ({ one, ours: fits(one) }));
  const found = under(id, ({ created }) => created >= from && created <= to);
  const seen = new Set([id]);
  const left = { end: [], doubt: [] };
  for (const { one, ours } of found) { // grows while it is read
    if (seen.has(one.id)) continue;
    seen.add(one.id);
    left[ours ? 'end' : 'doubt'].push(one);
    if (ours) found.push(...under(one.id, ({ created }) => created >= one.created));
  }
  return left;
}

// Ends exactly these. An open handle keeps the number from going to another process between the last look at the date and the end.
function end(list) {
  if (!list.length) return [];
  const out = powershell(list.map(({ id, created }) => `try { $p = [Diagnostics.Process]::GetProcessById(${Number(id)}); $null = $p.Handle; if (([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds() -eq ${Number(created)}) { $p.Kill() } else { 'other ${Number(id)}' } } catch [ArgumentException] { } catch { 'other ${Number(id)}' }`).join('\n'));
  return list.filter(({ id }) => new RegExp(`^other ${id}\\r?$`, 'm').test(out));
}
export function endLeft(command, stop = () => {}) {
  const { end: ours, doubt } = leftBy(processes(), command);
  stop();
  for (const { id, command: text } of [...doubt, ...end(ours)]) console.log(`left running, not surely ours: ${id} ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
}

// A text runs in a shell; a list is a program and its arguments. A command stopped by its limit measured nothing yet: the runner knows this message.
export function run(command, options) {
  const settings = { encoding: 'utf8', timeout: LIMIT, ...options };
  const from = Date.now();
  const result = Array.isArray(command) ? spawnSync(command[0], command.slice(1), settings) : spawnSync(command, { ...settings, shell: true });
  const to = Date.now();
  if (result.error?.code !== 'ETIMEDOUT') return result;
  // On Windows only the program itself was stopped, such as the shell, and what it started goes on.
  if (process.platform === 'win32') endLeft({ id: result.pid, from, to });
  throw new Error('stopped by its time limit');
}
