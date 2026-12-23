// Commands with a time limit, and the end of what they leave running. The runner puts this file beside the hidden tests: every process that they start
// goes through `run`. The sessions use the same rule.
import { spawn, spawnSync } from 'node:child_process';

const LIMIT = Number(process.env.CHECK_LIMIT_MS ?? 60_000);
const powershell = (script) => spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', timeout: 30_000, maxBuffer: 2 ** 26, windowsHide: true });

// Every process now: { id, parent, created, name }, with `created` in milliseconds, or nothing when Windows did not say. No command lines: they can hold keys.
export function processes(ask = powershell) {
  const { error, stdout } = ask(`ConvertTo-Json -Compress @(Get-CimInstance Win32_Process | Where-Object { $_.CreationDate } | ForEach-Object { [pscustomobject]@{ id = $_.ProcessId; parent = $_.ParentProcessId; created = ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds(); name = $_.Name } })`);
  if (error) return undefined;
  try { const list = JSON.parse(stdout); return list.length ? list : undefined; } catch { return undefined; }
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

// Ends exactly these, and returns the ones not known to have ended. An open handle keeps the number from going to another process between the last look at
// the date and the end. In parts, because Windows limits the length of a command.
function end(list, ask) {
  const missing = [];
  for (let i = 0; i < list.length; i += 500) {
    const part = list.slice(i, i + 500);
    const { stdout } = ask(`foreach ($one in @(${part.map(({ id, created }) => `@(${Number(id)},${Number(created)})`).join()}${part.length === 1 ? ',$null' : ''})) { if (-not $one) { continue }; $id = $one[0]; try { $p = [Diagnostics.Process]::GetProcessById($id); $null = $p.Handle; if (([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds() -eq $one[1]) { $p.Kill(); "ended $id" } } catch [ArgumentException] { "gone $id" } catch { } }`);
    const done = new Set([...(stdout ?? '').matchAll(/^(?:ended|gone) (\d+)\r?$/gm)].map(([, id]) => Number(id)));
    missing.push(...part.filter(({ id }) => !done.has(id)));
  }
  return missing;
}
// `stop` ends the command itself, after the list, which still shows who started whom, and also without a list.
export function endLeft(command, stop = () => {}, ask = powershell) {
  let list;
  try { list = processes(ask); } finally { stop(); }
  if (!list) return console.log(`could not list, may have left something under ${command.id}`);
  const { end: ours, doubt } = leftBy(list, command);
  for (const { id, name } of doubt) console.log(`left running, not surely ours: ${id} ${name}`);
  for (const { id, name } of end(ours, ask)) console.log(`not known to have ended: ${id} ${name}`);
}
// The time limit of a program started at `from`. One that exited can have its output held open by something it started, while its number is already free.
export function stopAfter(child, { from, ms, stop = () => child.kill(), clean = endLeft }, late) {
  let ended;
  child.on('exit', () => { ended = Date.now(); });
  // An exit noted late does no harm: Windows does not give the number again while Node holds the handle, and Node notes the exit in the step that releases it.
  // `setImmediate` only lets in the news of an exit that came during a pause of this process.
  return setTimeout(() => setImmediate(() => {
    if (process.platform === 'win32') clean({ id: child.pid, from, to: ended ?? Date.now() }, stop);
    else stop();
    late();
    // Something that was left running may hold the output open, and the program would never count as closed.
    setTimeout(() => { child.stdout?.destroy(); child.stderr?.destroy(); }, 5000).unref();
  }), ms);
}

// A text runs in a shell; a list is a program and its arguments. A command stopped by its limit measured nothing yet: the runner knows this message.
export function run(command, options) {
  const settings = { encoding: 'utf8', timeout: LIMIT, ...options };
  const from = Date.now();
  const result = Array.isArray(command) ? spawnSync(command[0], command.slice(1), settings) : spawnSync(command, { ...settings, shell: true });
  const to = Date.now();
  if (result.error?.code !== 'ETIMEDOUT') return result;
  // On Windows only the program itself was stopped, such as the shell, and what it started goes on.
  // One that had exited by itself did so at a time nobody noted, so nothing under its number is surely ours.
  if (!result.signal) console.log(`exited, but its output was held open: may have left something under ${result.pid}`);
  if (process.platform === 'win32') endLeft({ id: result.pid, from, to: result.signal ? to : from - 1 });
  throw new Error('stopped by its time limit');
}

// A program that stays on while a test uses it, such as a server or a browser. A list is a program and its arguments; a text runs in a shell.
// `stop` ends it, with everything under it when it is a shell or when `all` is given. When this process ends first, the program ends too.
export function start(command, options) {
  const settings = { stdio: 'ignore', windowsHide: true, ...options };
  const from = Date.now();
  const child = Array.isArray(command) ? spawn(command[0], command.slice(1), settings) : spawn(command, { ...settings, shell: true });
  let ended;
  const exited = new Promise((resolve) => {
    child.on('error', resolve);
    child.on('exit', () => { ended = Date.now(); resolve(); });
  });
  const kill = () => child.kill();
  process.on('exit', kill);
  const stop = async ({ all = !Array.isArray(command) } = {}) => {
    if (all && process.platform === 'win32' && child.pid) endLeft({ id: child.pid, from, to: ended ?? Date.now() }, kill);
    else kill();
    await exited;
    process.off('exit', kill);
  };
  return { exited, stop };
}
