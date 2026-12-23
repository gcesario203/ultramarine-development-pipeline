// What tests/live.mjs and bench/run.mjs share: a headless session that can be killed, a plugin copy and a pool with a money limit.
import { spawn } from 'node:child_process';
import { cpSync } from 'node:fs';
import { join, relative } from 'node:path';
import { endLeft } from './in-time.mjs';

// Left by the session or shell that started the runner. The folder variables would show this checkout to the sessions under test.
// Model settings would change the model or the thinking of every arm, or only of the agents of some.
const MODEL_ENV = /^(ANTHROPIC_(.*_)?MODEL(_.*)?|CLAUDE_CODE_SUBAGENT_MODEL|CLAUDE_CODE_EFFORT_LEVEL|MAX_THINKING_TOKENS)$/;
const PARENT_ENV = /^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|AI_AGENT|PWD|OLDPWD|INIT_CWD|CLAUDE_CODE_(CHILD|SESSION|MESSAGING|STARTER|ENTRYPOINT|EXECPATH).*)$/;

// The npm shim is a script, which spawn cannot start on Windows without a shell.
export const CLAUDE = process.platform === 'win32'
  ? join(process.env.APPDATA ?? '', 'npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe') : 'claude';

export function sessionArgs({ plugins, usd, tools, deny = [], model, agent, resume, format }) {
  return ['-p', ...(resume ? ['--resume', resume] : []), '--output-format', format, '--verbose', ...plugins.flatMap((dir) => ['--plugin-dir', dir]),
    '--setting-sources', 'project', '--strict-mcp-config', '--permission-mode', 'acceptEdits', '--max-budget-usd', String(usd),
    '--allowedTools', tools.join(','), ...(deny.length ? ['--disallowedTools', deny.join(',')] : []),
    // An agent runs on the model it declares, which --model would override.
    ...(agent ? ['--agent', agent] : ['--model', model])];
}

// Sends the prompt on standard input; on timeout, kills the session with everything it started.
export function runSession({ args, prompt, cwd, minutes, command = CLAUDE }) {
  // An update in the middle of a run removes the executable for a moment.
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !PARENT_ENV.test(key) && !MODEL_ENV.test(key))), DISABLE_AUTOUPDATER: '1' };
  return new Promise((resolve) => {
    const from = Date.now();
    const child = spawn(command, args, { cwd, env, detached: process.platform !== 'win32' });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      // The session is still ours here, so its number is too.
      if (process.platform === 'win32') endLeft({ id: child.pid, from, to: Date.now() }, () => child.kill());
      else process.kill(-child.pid, 'SIGKILL');
      // Something that was left running may hold the output open.
      setTimeout(() => { child.stdout.destroy(); child.stderr.destroy(); }, 5000).unref();
    }, minutes * 60_000);
    child.stdout.setEncoding('utf8').on('data', (data) => { stdout += data; });
    child.stderr.setEncoding('utf8').on('data', (data) => { stderr += data; });
    child.stdin.on('error', () => {}); // the session ended before it read the prompt
    child.on('error', (error) => { stderr += error.message; });
    child.on('close', () => { clearTimeout(timer); resolve({ stdout, stderr, timedOut }); });
    child.stdin.end(prompt);
  });
}

// A copy, so that a session that misbehaves cannot edit the original.
export function copyPlugin(from, to) {
  cpSync(from, to, { recursive: true, filter: (path) => !/(^|[\\/])(evals|node_modules|\.git)$/.test(relative(from, path)) });
}

// Runs the jobs in order, up to `concurrency` at once, without letting the money spent plus the ceilings of the jobs still running pass maxUsd.
// `run` resolves to an object with the `usd` to count; `failed` makes one for a job that did not start or broke.
export async function runPool(jobs, { concurrency, maxUsd, run, failed, done }) {
  const queue = [...jobs];
  const running = new Set();
  const results = [];
  let committed = 0;
  async function worker() {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { usd } = job;
      let result;
      // A job that ends gives back what it did not spend.
      while (committed + usd > maxUsd && running.size) await Promise.race(running);
      if (committed + usd > maxUsd) result = failed(job, `not started: its ceiling of US$ ${usd} does not fit in --max-usd`, 0);
      else {
        committed += usd;
        const current = run(job)
          .catch((error) => failed(job, `runner error: ${error.message}`, usd))
          .then((ended) => { committed += ended.usd - usd; running.delete(current); return ended; });
        running.add(current);
        result = await current;
      }
      results.push(result);
      done(result);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}
