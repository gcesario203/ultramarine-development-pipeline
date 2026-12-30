// PreToolUse guard: asks a human before merge, forced push, deploy, database mutation or destructive file
// commands. A safety net for known patterns, not a sandbox: scripts, aliases, variables and backtick
// substitution are not followed.
// A bare `git push` while on main cannot be seen from the command, so it is not caught.
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { text } from 'node:stream/consumers';
import { pathToFileURL } from 'node:url';

const REASONS = {
  merge: 'Merge into a shared branch: a human must authorize it.',
  'force-push': 'This push rewrites or deletes remote history: a human must authorize it.',
  deploy: 'Deploy or publish: a human must authorize it.',
  database: 'Database mutation: first show an equivalent SELECT with the affected rows, then ask the human to authorize.',
  files: 'Destructive file or history command: a human must authorize it.',
};
const PROTECTED = ['main', 'master', 'production'];
const PREFIXES = ['sudo', 'env', 'command', 'builtin', 'exec', 'nohup', 'time', 'if', 'then', 'elif', 'else', 'do', 'while', '!', 'timeout', 'npx', 'bunx'];
const SHELLS = ['bash', 'sh', 'zsh', 'pwsh', 'powershell', 'cmd'];
const SQL_CLIENTS = ['psql', 'mysql', 'sqlcmd', 'sqlite3', 'mongosh'];
const SAFE_TARGET = /^(\.[\\/])?(node_modules|dist|build|coverage|bin|obj)[\\/]?$/;
const TMP = resolve(tmpdir());
const fold = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);
const inside = (outer, inner) => inner === outer || inner.startsWith(outer.endsWith(sep) ? outer : outer + sep);
// The nearest folder, from `start` up to `stop` (default: the root), that holds `.git` (a file or a directory).
function findUp(start, stop = '') {
  for (let dir = start; dir.length >= stop.length; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return dir;
    if (dirname(dir) === dir) break;
  }
  return null;
}
// Git Bash on Windows: /tmp is the user's temporary folder and /c/x is C:\x. Only for a POSIX shell on win32:
// PowerShell reads /tmp/x as \tmp\x on the current drive.
function fromGitBash(path, posix) {
  if (!posix || process.platform !== 'win32') return path;
  const tmp = path.match(/^\/tmp(\/.*)?$/);
  if (tmp) return TMP + (tmp[1] ?? '');
  const drive = path.match(/^\/([a-z])(\/.*)?$/i);
  return drive ? `${drive[1].toUpperCase()}:${drive[2] ?? '/'}` : path;
}
// The session's own scratch: an absolute target that resolves (symlinks not followed) under os.tmpdir().
// A relative one is not judged by the cwd, which may itself sit in the temporary folder, and variables,
// `~` and substitutions are not expanded, so none of them counts.
function underTmp(target, cwd) {
  if (!isAbsolute(target) || /[$%~`{}*?]/.test(target)) return false;
  if (sep === '/' && target.endsWith('\\')) return false; // a POSIX line continuation can glue more path on
  if (dirname(TMP) === TMP) return false; // a temporary folder that is a drive root covers everything
  const path = fold(resolve(target));
  if (!path.startsWith(fold(TMP.endsWith(sep) ? TMP : TMP + sep))) return false;
  // Even under it, never the repository of the command, what lies in it, or what holds it.
  const repo = fold(findUp(resolve(cwd)) ?? resolve(cwd));
  return !inside(repo, path) && !inside(path, repo);
}
// Any checkout under the temporary folder (a worktree, a clone) may hold work that is not committed: a target
// that has `.git` (a file or a directory) in itself, in a folder above it up to the temporary folder, or below it.
// ponytail: looks at most 2000 folders below; a bigger tree counts as holding one and asks.
function holdsCheckout(target) {
  if (findUp(resolve(target), TMP)) return true;
  const queue = [resolve(target)];
  for (let seen = 0; queue.length; seen++) {
    if (seen >= 2000) return true;
    let entries = [];
    try { entries = readdirSync(queue.shift(), { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (entry.name === '.git') return true;
      if (entry.isDirectory()) queue.push(join(entry.parentPath, entry.name));
    }
  }
  return false;
}
const PS_RECURSE = /^-r(e(c(u(r(se?)?)?)?)?)?(:\$true)?$/i;

// Splits a command line into segments of unquoted words, keeping heredoc bodies and pipe origins.
// A $(...) is scanned as a command of its own and also stays, as written, inside the word that holds it.
function segments(command) {
  const source = command.replace(/\r\n/g, '\n').replace(/(?<=\s)[\\`]\n/g, ' ');
  // By start position, so that rescanning after an unclosed quote stays cheap.
  const substitutions = new Map();
  const substitution = (start) => {
    if (!substitutions.has(start)) substitutions.set(start, scan(start + 2, true));
    return substitutions.get(start);
  };
  return scan(0, false).all;

  // Scans up to the end of the source or, when nested, up to the closing parenthesis.
  function scan(start, nested) {
    const all = [];
    let depth = 0;
    let segment = { words: [], docs: [] };
    let word = null;
    let heredocs = [];
    const add = (chars) => { word = (word ?? '') + chars; };
    const endWord = () => {
      if (word !== null) segment.words.push(word);
      word = null;
    };
    const endSegment = (piped = false) => {
      endWord();
      all.push(segment);
      segment = { words: [], docs: [], from: piped ? segment : undefined };
    };

    let i = start;
    for (; i < source.length; i++) {
      const char = source[i];
      const next = source[i + 1] ?? '';
      const rest = source.slice(i);
      // PowerShell here-string: @' ... '@ is a single word.
      const here = char === '@' && rest.match(/^@(['"])\n([\s\S]*?)\n\1@/);
      // Heredoc start; the body is read at the next newline.
      const heredoc = char === '<' && source[i - 1] !== '<' && rest.match(/^<<-?[ \t]*(['"]?)([A-Za-z_]\w*)\1/);

      if (here) {
        add(here[2]);
        i += here[0].length - 1;
      } else if (char === '"' || char === "'") {
        let end = i + 1;
        let value = '';
        const inner = [];
        for (; end < source.length && source[end] !== char; end++) {
          if (char === '"' && source.startsWith('$(', end)) {
            // Quotes and heredocs inside the substitution do not close this string.
            const found = substitution(end);
            inner.push(...found.all);
            value += source.slice(end, found.end + 1);
            end = found.end;
            continue;
          }
          if (char === '"' && '\\`'.includes(source[end]) && '"\\`$'.includes(source[end + 1])) end++;
          value += source[end];
        }
        // An unclosed quote is taken literally, so that it cannot hide the rest of the command.
        if (end >= source.length) add(char);
        else {
          add(value);
          all.push(...inner);
          i = end;
        }
      } else if (char === '\\' && (next === '"' || next === "'")) {
        add(next);
        i++;
      } else if (char === '#' && word === null) {
        while (i + 1 < source.length && source[i + 1] !== '\n') i++;
      } else if (heredoc) {
        endWord();
        heredocs.push({ end: heredoc[2], segment });
        i += heredoc[0].length - 1;
      } else if (char === '\n') {
        endSegment();
        for (const { end, segment: owner } of heredocs) {
          const lines = source.slice(i + 1).split('\n');
          const last = lines.findIndex((line) => line.trim() === end);
          if (last < 0) continue;
          owner.docs.push(lines.slice(0, last).join('\n'));
          i += lines.slice(0, last + 1).join('\n').length + 1;
        }
        heredocs = [];
      } else if (char === ' ' || char === '\t') {
        endWord();
      } else if (char === '|') {
        endSegment(next !== '|');
        if (next === '|' || next === '&') i++;
      } else if (char === ';' || (char === '&' && !/[<>]/.test(source[i - 1] ?? '') && next !== '>')) {
        endSegment();
      } else if ((char === '{' && word === null && next !== '}') || (char === '}' && /^\s?$/.test(next) && !word?.includes('{'))) {
        // PowerShell and shell blocks, but not {} or ${name}.
        endSegment();
      } else if (char === '$' && next === '(') {
        const found = substitution(i);
        all.push(...found.all);
        add(source.slice(i, found.end + 1));
        i = found.end;
      } else if (nested && char === ')' && depth === 0) {
        break;
      } else {
        if (char === '(') depth++;
        if (char === ')') depth--;
        add(char);
      }
    }
    endSegment();
    return { all, end: i };
  }
}

// Drops redirections, prefixes (sudo, env, assignments, npx...) and subshell parentheses.
function normalize(words) {
  const args = [];
  for (let i = 0; i < words.length; i++) {
    const redirect = words[i].match(/^(\d|&)?(>>?|<)(.*)$/);
    if (!redirect) args.push(words[i]);
    else if (!redirect[3]) i++;
  }
  if (args.length) {
    args[0] = args[0].replace(/^\(+/, '');
    args.push(args.pop().replace(/\)+$/, ''));
  }
  while (args.length) {
    const head = args[0].toLowerCase();
    const pair = `${head} ${args[1]}`;
    // Assignments, and the durations of `timeout`: a command name is never a bare number.
    if (PREFIXES.includes(head) || /^(\w+=[\s\S]*|\d+[smhd]?)?$/.test(head)) args.shift();
    else if (head.startsWith('-')) args.splice(0, ['-u', '-g'].includes(head) ? 2 : 1); // options of the prefix
    else if (/^(pnpm|yarn) (exec|dlx)$|^python3? -m$/.test(pair)) args.splice(0, 2);
    else break;
  }
  return args;
}

function gitRule(args, cwd, posix) {
  let i = 0;
  while (args[i]?.startsWith('-')) i += ['-C', '-c', '--git-dir', '--work-tree', '--namespace'].includes(args[i]) ? 2 : 1;
  const [sub, ...rest] = args.slice(i);
  const has = (...flags) => rest.some((arg) => flags.includes(arg));
  const short = (letter) => rest.some((arg) => /^-[a-zA-Z]+$/.test(arg) && arg.includes(letter));

  if (sub === 'merge') return has('--abort', '--continue') ? null : 'merge';
  if (sub === 'push') {
    const [, ...refs] = rest.filter((arg) => !arg.startsWith('-'));
    if (has('--force', '--mirror', '--delete') || rest.some((arg) => arg.startsWith('--force-with-lease'))
      || short('f') || short('d') || refs.some((ref) => /^[+:]/.test(ref))) return 'force-push';
    const toProtected = has('--all', '--branches') || refs.some((ref) => [...PROTECTED, 'HEAD', '@'].includes(ref.split(':').pop().replace(/^refs\/heads\//, '')));
    return toProtected ? 'merge' : null;
  }
  // --staged alone only unstages; with --worktree it also discards changes.
  const unstageOnly = (has('--staged') || short('S')) && !(has('--worktree') || short('W'));
  const destructive = (sub === 'reset' && has('--hard'))
    || (sub === 'clean' && (has('--force') || short('f')))
    || ((sub === 'checkout' || (sub === 'restore' && !unstageOnly)) && has('.'))
    || (sub === 'branch' && (short('D') || (has('--delete') && has('--force'))))
    || (sub === 'stash' && ['drop', 'clear'].includes(rest[0]))
    || (['checkout', 'switch'].includes(sub) && (has('--force', '--discard-changes') || short('f')))
    || (sub === 'worktree' && rest[0] === 'remove' && (has('--force') || short('f'))
      && !rest.slice(1).filter((arg) => !arg.startsWith('-')).every((path) => underTmp(fromGitBash(path, posix), cwd)));
  return destructive ? 'files' : null;
}

function removesTree(name, words, cwd, posix) {
  const windows = ['rd', 'rmdir', 'del', 'erase'].includes(name);
  // cmd switches may be joined: /s/q.
  const args = windows ? words.flatMap((w) => (/^(\/[sqfa])+$/i.test(w) ? w.match(/\/./g) : [w])) : words;
  const dashes = args.indexOf('--'); // every word after it is a target
  const isSwitch = (arg, i) => {
    if (dashes >= 0 && i >= dashes) return i === dashes; // after `--` only `--` itself is not a target
    return arg.startsWith('-') || (windows && /^\/[sqfa]$/i.test(arg));
  };
  const recursive = args.some((arg) => PS_RECURSE.test(arg)
    || (windows && arg.toLowerCase() === '/s')
    || (name === 'rm' && (arg === '--recursive' || /^-[rRfivd]*[rR][rRfivd]*$/.test(arg))));
  const isValue = (i) => /^-(erroraction|ea)$/i.test(args[i - 1] ?? '');
  const targets = args.filter((arg, i) => !isSwitch(arg, i) && !isValue(i)).flatMap((arg) => arg.split(',')).filter(Boolean)
    .map((target) => fromGitBash(target, posix && !windows));
  return recursive && !(targets.length && targets.every((target) => SAFE_TARGET.test(target) || (underTmp(target, cwd) && !holdsCheckout(target))));
}

const DOCKER_VALUES = /^(-[itdT]*[euw]|-[fpHcl]|--(env|user|workdir|env-file|index|detach-keys|file|project-name|project-directory|profile|host|context|config|log-level))$/;

function dockerRule(args, segment, cwd, posix) {
  const skip = (i) => {
    while (args[i]?.startsWith('-')) i += DOCKER_VALUES.test(args[i]) ? 2 : 1;
    return i;
  };
  let i = skip(0);
  if (args[i] === 'compose') i = skip(i + 1);
  const rest = args.slice(i + 1);
  // What runs inside the container follows the same rules.
  if (args[i] === 'exec') return segmentRule(args.slice(skip(i + 1) + 1), segment, cwd, posix);
  const losesVolume = (args[i] === 'down' && rest.some((arg) => ['-v', '--volumes'].includes(arg)))
    || (args[i] === 'volume' && ['rm', 'remove', 'prune'].includes(rest[0]));
  return losesVolume ? 'files' : toolRule('docker', args);
}

function toolRule(name, args) {
  const has = (...words) => words.some((w) => args.includes(w));
  const deploy = (name === 'kubectl' && has('apply', 'delete'))
    || (name === 'helm' && has('install', 'upgrade', 'uninstall'))
    || (name === 'terraform' && has('apply', 'destroy'))
    || (name === 'docker' && has('push'))
    || (['npm', 'pnpm', 'yarn'].includes(name) && has('publish'))
    || (name === 'dotnet' && has('nuget') && has('push'))
    || (name === 'vercel' && has('--prod'))
    || (name === 'az' && has('webapp') && has('deploy'))
    || (['wrangler', 'fly', 'firebase', 'serverless'].includes(name) && has('deploy'));
  if (deploy) return 'deploy';
  const database = ((name === 'dotnet' || name === 'dotnet-ef') && (name === 'dotnet-ef' || has('ef')) && has('database') && has('update', 'drop'))
    || (name === 'prisma' && ((has('migrate') && has('deploy', 'reset')) || (has('db') && has('push'))))
    || (name === 'alembic' && has('upgrade', 'downgrade'))
    || (name === 'flyway' && has('migrate', 'clean'));
  return database ? 'database' : null;
}

function segmentRule(words, segment, cwd, posix) {
  const [first, ...args] = normalize(words);
  if (!first) return null;
  const name = first.split(/[\\/]/).pop().toLowerCase().replace(/\.(exe|cmd)$/, '').replace(/(?<=.)@.*$/, '');

  if (SHELLS.includes(name)) {
    const flag = args.findIndex((arg) => /^(-[a-z]*c|-com(m(a(n(d)?)?)?)?|\/\/?c)$/i.test(arg));
    // bash takes one script argument; PowerShell and cmd take the rest of the line.
    const inner = flag < 0 ? [...segment.docs, ...(segment.from?.docs ?? [])]
      : ['bash', 'sh', 'zsh'].includes(name) ? [args[flag + 1] ?? '']
        : [args.slice(flag + 1).join(' ')];
    return inner.map((script) => classify(script, cwd, ['bash', 'sh', 'zsh'].includes(name))?.rule).find(Boolean) ?? null;
  }
  if (name === 'xargs') {
    let i = 0;
    while (args[i]?.startsWith('-')) i += /^-[InPLdEsa]$/.test(args[i]) ? 2 : 1;
    // '{}' stands for the unknown targets that arrive on stdin.
    return segmentRule([...args.slice(i), '{}'], segment, cwd, posix);
  }
  if (name === 'git') return gitRule(args, cwd, posix);
  if (['docker', 'docker-compose'].includes(name)) return dockerRule(args, segment, cwd, posix);
  if (name === 'gh') {
    const plain = args.filter((arg, i) => !arg.startsWith('-') && !['-R', '--repo'].includes(args[i - 1]));
    return plain[0] === 'pr' && plain[1] === 'merge' ? 'merge' : null;
  }
  if (SQL_CLIENTS.includes(name)) {
    const sql = [...args, ...segment.docs, ...(segment.from?.words ?? []), ...(segment.from?.docs ?? [])].join(' ');
    const mutation = name === 'mongosh' ? /drop|delete|update|remove/i : /\b(drop|truncate|delete|update|alter)\b/i;
    return mutation.test(sql) ? 'database' : null;
  }
  if (['rm', 'remove-item', 'ri', 'del', 'erase', 'rd', 'rmdir'].includes(name))
    return removesTree(name, args, cwd, posix) ? 'files' : null;
  return toolRule(name, args);
}

// `posix`: the command runs in a POSIX shell (Bash), not in PowerShell or cmd.
export function classify(command, cwd = process.cwd(), posix = true) {
  for (const segment of segments(command)) {
    const rule = segmentRule(segment.words, segment, cwd, posix);
    if (rule) return { rule, reason: REASONS[rule] };
  }
  return null;
}

async function main() {
  let reason;
  try {
    const { tool_name, tool_input: { command }, cwd } = JSON.parse(await text(process.stdin));
    reason = classify(command, cwd || process.cwd(), tool_name !== 'PowerShell')?.reason;
  } catch (error) {
    reason = `The guard could not read the command (${error.message}): a human must authorize it.`;
  }
  if (!reason) return;
  console.log(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason },
  }));
}

// Imported by OpenCode, whose argv[1] is a path inside its own executable, realpathSync fails.
function startedDirectly() {
  try { return pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url; } catch { return false; }
}
if (startedDirectly()) await main();
