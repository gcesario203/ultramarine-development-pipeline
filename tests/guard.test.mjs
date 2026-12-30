import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { classify } from '../plugins/ultramarine/hooks/guard.mjs';

// Command STRINGS only: nothing here is ever executed.
const ASK = {
  'gh pr merge 12': 'merge', 'git push origin main': 'merge',
  'git push --force-with-lease': 'force-push', 'git -C api push -f': 'force-push',
  'npm test && terraform apply': 'deploy',
  'psql -c "DELETE FROM users"': 'database', 'dotnet ef database update': 'database',
  'rm -rf src': 'files', 'sudo rm -fr ../dist': 'files', 'bash -c "rm -rf src"': 'files',
  'ls | xargs rm -rf': 'files', 'Remove-Item -Recurse -Force src': 'files',

  'git merge feat/x': 'merge', 'git push origin HEAD:main': 'merge', 'git push origin refs/heads/master': 'merge',
  'git push origin feat:production': 'merge', 'gh -R o/r pr merge 1': 'merge',
  'git push origin +feat': 'force-push', 'git push -uf origin feat': 'force-push',
  'git push origin --delete feat': 'force-push', 'git push origin :feat': 'force-push',
  'git push --mirror': 'force-push', 'git -c a=b push --force origin main': 'force-push',
  'kubectl -n prod delete pod x': 'deploy', 'helm upgrade api ./chart': 'deploy', 'docker push img': 'deploy',
  'npm publish': 'deploy', 'dotnet nuget push a.nupkg': 'deploy', 'npx vercel --prod': 'deploy',
  'az webapp deploy -n x': 'deploy', 'wrangler deploy': 'deploy', 'FOO=1 env fly deploy': 'deploy',
  "PSQL.EXE -c 'drop table x'": 'database', 'mysql -e "Truncate t"': 'database',
  'sqlite3 a.db "alter table t add c"': 'database', 'mongosh --eval "db.u.deleteMany({})"': 'database',
  'echo "DROP TABLE x" | psql': 'database', "psql <<'EOF'\nUPDATE t SET a=1;\nEOF": 'database',
  "cat <<EOF | psql\r\nDELETE FROM t;\r\nEOF\r\n": 'database',
  'npx prisma migrate deploy': 'database', 'prisma db push': 'database', 'alembic downgrade -1': 'database',
  'flyway clean': 'database', 'dotnet ef database drop': 'database',
  'Remove-Item src -r': 'files', 'remove-item -Recurse:$true src': 'files', 'ri src -rec -fo': 'files',
  'del src -Recurse': 'files', 'rd /s /q src': 'files', 'cmd /c rd /s /q src': 'files', 'cmd //c "rmdir /s src"': 'files',
  'rm --recursive --force src': 'files', 'rm -r -f node_modules src': 'files', 'rm -rf /dist': 'files',
  'rm -rf dist/../src': 'files', 'ls | xargs -I {} rm -rf {}': 'files', 'find . | xargs rm -rf dist': 'files',
  'git reset --hard HEAD~1': 'files', 'git clean -fdx': 'files', 'git checkout -- .': 'files',
  'git restore .': 'files', 'git branch -D feat': 'files',
  'echo ok\r\nrm -rf src\r\n': 'files', '(cd a && rm -rf src)': 'files', 'echo $(rm -rf src)': 'files',
  '# don\'t worry\nrm -rf src': 'files', "echo it's\nrm -rf src": 'files', 'cd "C:\\a\\"; rm -Recurse src': 'files',
  'cd C:\\a\\\nrm -rf src': 'files', 'rm \\\n  -rf src': 'files', '& "C:\\x\\rm.exe" -rf src': 'files',
  'gci | % { Remove-Item $_ -Recurse }': 'files', "bash <<'EOF'\nrm -rf src\nEOF": 'files',
  'powershell -NoProfile -Command "Remove-Item -Recurse src"': 'files', "sudo -u root bash -lc 'rm -rf src'": 'files',
  'sleep 1 & rm -rf src': 'files', 'if true; then rm -rf src; fi': 'files',
  'gci | ForEach-Object {Remove-Item $_ -Recurse}': 'files', 'timeout -k 5 60s rm -rf src': 'files',
  'rm -rf {src,dist}': 'files',

  // Review round 1.
  'git push origin $(git branch --show-current) --force': 'force-push', 'VERSION=$(git describe) npm publish': 'deploy',
  'psql $(cat url) -c "DROP TABLE x"': 'database', 'rm -rf dist $(cat list)': 'files',
  'git commit -m "$(cat <<\'EOF\'\n5" wide\nEOF\n)" && git push --force origin "feat"': 'force-push',
  'echo "$(rm -rf src)"': 'files',
  'rd /s/q src': 'files', 'cmd /c rd /s/q src': 'files',
  'git restore --staged --worktree .': 'files', 'git restore --staged -W .': 'files',
  'pnpm publish': 'deploy', 'yarn publish': 'deploy', 'yarn npm publish': 'deploy',
  // Review round 2: an escaped $( is not a substitution.
  'grep "\\$(" f; rm -rf "src"': 'files', 'grep -n "\\$(" Makefile && git push --force origin "main"': 'force-push',
  'Write-Host "`$(" ; Remove-Item -Recurse "src"': 'files', '"\\\\$(rm -rf src)"': 'files',
  'echo "\\\\$(rm -rf src)"': 'files', 'echo \\$( ; rm -rf src': 'files',
};
const ALLOW = [
  'git commit -m "drop rm -rf and DELETE FROM usage"', 'git push -u origin feat/x', 'gh pr create --fill',
  'git merge --abort', 'rm -rf node_modules dist', 'psql -c "SELECT * FROM users"',
  'grep -rn "terraform apply" docs', 'npm test',

  'echo "${HOME}" && echo ${PATH} stash@{0}', 'find . -name a -exec cat {} \\;',
  'git merge --continue', 'git push', 'git push origin feat/main', 'git branch -d feat', 'git restore a.js',
  'rm -rf ./build/ coverage bin obj 2>/dev/null', 'rm -r node_modules > log.txt 2>&1', 'rm file.txt', 'rm -f a.log',
  'Remove-Item -Force a.txt', 'Remove-Item -Recurse:$false a', 'Remove-Item -Recurse -Force node_modules, dist',
  'psql -c "select updated_at from t"', 'terraform plan -destroy', 'kubectl get pods',
  "git commit -F - <<'EOF'\nrm -rf src\nDROP TABLE x\nEOF", "git commit -F - <<'EOF'\r\nrm -rf src\r\nEOF\r\n",
  "git commit -m @'\nit's\nrm -rf src\n'@", 'echo "a; rm -rf src"', "echo 'a && rm -rf src'", 'ls # ; rm -rf src',
  '',

  // Review round 1.
  'git commit -m "$(cat <<\'EOF\'\nfix: ask on "bash -c; rm -rf src"\nEOF\n)"',
  'git commit -m "$(cat <<\'EOF\'\n5" wide\ngit merge is mentioned here\nEOF\n)"',
  'Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue',
  'Remove-Item -Recurse -Force node_modules -EA SilentlyContinue',
  'git restore --staged .',
  // Review round 2.
  'echo "\\$(git merge x)"', 'echo "`$(git merge x)"',
];

test('asks for dangerous commands', () => {
  for (const [command, rule] of Object.entries(ASK))
    assert.equal(classify(command)?.rule, rule, JSON.stringify(command));
});

test('stays silent for the rest', () => {
  for (const command of ALLOW) assert.equal(classify(command), null, JSON.stringify(command));
});

// Rule, or null for the neighbours that must not ask.
const FINAL_REVIEW = {
  'docker exec db psql -c "DROP TABLE x"': 'database',
  'docker exec -it -e PGPASSWORD=x -u postgres db psql -c "DROP TABLE x"': 'database',
  'docker compose exec -T db psql -c "DELETE FROM x"': 'database',
  'docker compose -f dev.yml exec db psql -c "DELETE FROM x"': 'database',
  'docker-compose exec db sh -c \'psql -c "DROP TABLE x"\'': 'database',
  'echo "DROP TABLE x" | docker exec -i db psql': 'database',
  'docker exec db psql -c "SELECT * FROM x"': null, 'docker compose exec api npm test': null, 'docker exec -it db bash': null,

  'docker compose down -v': 'files', 'docker compose -p loja down --volumes': 'files', 'docker-compose down -v': 'files',
  'docker volume rm pg': 'files', 'docker volume prune -f': 'files',
  'docker compose down': null, 'docker compose up -d': null, 'docker volume ls': null, 'docker run -v a:/b img': null,

  'npx prisma@5 migrate reset': 'database', 'npx -y prisma@latest db push': 'database', 'npx vercel@33 --prod': 'deploy',
  'npx prisma@5 generate': null,

  'git push origin HEAD': 'merge', 'git push -u origin HEAD': 'merge', 'git push --all': 'merge', 'git push origin --all': 'merge',
  'git push origin feature/x': null, 'git push origin HEAD:feature/x': null,

  'git stash drop': 'files', 'git stash clear': 'files', 'git checkout -f': 'files', 'git checkout --force main': 'files',
  'git switch -f main': 'files', 'git switch --discard-changes main': 'files',
  'git worktree remove --force ../x': 'files', 'git worktree remove -f ../x': 'files',
  'git stash': null, 'git stash pop': null, 'git stash push -m "drop it"': null, 'git checkout feature/x': null, 'git checkout -b fix/f': null,
  'git switch main': null, 'git switch -c fix/f': null, 'git worktree remove ../x': null,
};
test('common destructive commands ask, and their harmless neighbours do not', () => {
  for (const [command, rule] of Object.entries(FINAL_REVIEW)) assert.equal(classify(command)?.rule ?? null, rule, command);
});

// The session's own scratch: a removal is allowed only when every target resolves under os.tmpdir().
const TMP = tmpdir();
const SCRATCH = {
  [`rm -rf ${join(TMP, 'x')}`]: null, [`git worktree remove --force ${join(TMP, 'wt')}`]: null,
  [`rm -rf ${join(TMP, 'a')} ${join(TMP, 'b')}`]: null, 'git status': null, 'git diff': null,
  'rm -rf ./src': 'files', 'rm -rf /': 'files', 'git worktree remove --force ./wt': 'files',
  [`rm -rf ${join(TMP, 'x')} ./src`]: 'files', [`rm -rf ${TMP}${sep}..${sep}x`]: 'files', [`rm -rf ${TMP}`]: 'files',
  [`rm -rf ${join(TMP, '$HOME')}`]: 'files', [`git worktree remove --force ${join(TMP, 'wt')} ./wt`]: 'files',
};
test('a removal under the temporary folder passes; anywhere else still asks', () => {
  for (const [command, rule] of Object.entries(SCRATCH)) assert.equal(classify(command)?.rule ?? null, rule, command);
  // The cwd of the tests may itself be under the temporary folder: a relative target is never judged by it.
  assert.equal(classify('rm -rf x')?.rule, 'files');
});

test('a repository that sits under the temporary folder keeps its own files protected', () => {
  const repo = mkdtempSync(join(TMP, 'guard-repo-'));
  mkdirSync(join(repo, '.git'));
  mkdirSync(join(repo, 'sub'));
  try {
    for (const cwd of [repo, join(repo, 'sub')]) {
      for (const command of [`rm -rf ${join(repo, 'src')}`, `rm -rf ${repo}`, `git worktree remove --force ${join(repo, 'wt')}`, `rm -rf ${TMP}`])
        assert.equal(classify(command, cwd)?.rule, 'files', command);
      assert.equal(classify(`rm -rf ${join(TMP, 'other')}`, cwd), null);
      assert.equal(classify(`git worktree remove --force ${join(TMP, 'other-wt')}`, cwd), null);
    }
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

// Another checkout under the temporary folder (a worktree, a clone) may hold work that is not committed.
test('a removal that touches any checkout under the temporary folder asks, whatever the cwd', () => {
  const outside = mkdtempSync(join(TMP, 'guard-cwd-'));
  const holder = mkdtempSync(join(TMP, 'guard-holder-'));
  const repo = join(holder, 'wt');
  const clone = join(holder, 'clone');
  mkdirSync(join(repo, 'plugins'), { recursive: true });
  writeFileSync(join(repo, '.git'), 'gitdir: elsewhere\n'); // a worktree has a .git file
  mkdirSync(join(clone, '.git'), { recursive: true });
  mkdirSync(join(holder, 'plain'));
  try {
    for (const cwd of [outside, process.cwd()]) {
      for (const command of [`rm -rf ${join(repo, 'plugins')}`, `rm -rf ${repo}`, `rm -rf ${clone}`, `rm -rf ${holder}`,
        `Remove-Item -Recurse -Force ${join(repo, 'plugins')}`, `rd /s /q ${repo}`])
        assert.equal(classify(command, cwd)?.rule, 'files', command);
      assert.equal(classify(`rm -rf ${join(holder, 'plain')}`, cwd), null);
      assert.equal(classify(`git worktree remove --force ${repo}`, cwd), null);
    }
  } finally {
    rmSync(holder, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test('words after -- are targets, and a trailing backslash does not pass on POSIX', () => {
  assert.equal(classify(`rm -rf -- ${join(TMP, 'x')} -src`)?.rule, 'files');
  assert.equal(classify(`rm -rf -- ${join(TMP, 'x')}`), null);
  if (sep === '/') assert.equal(classify(`rm -rf ${join(TMP, 'x')}\\\n/../../etc`)?.rule, 'files');
});

test('database reason asks for a SELECT first', () => {
  assert.match(classify('psql -c "DELETE FROM t"').reason, /first show an equivalent SELECT.*affected rows/);
});

const HOOK = fileURLToPath(new URL('../plugins/ultramarine/hooks/guard.mjs', import.meta.url));
const run = (input) => spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', timeout: 10_000 });
const decision = (input) => {
  const { status, stdout } = run(input);
  assert.equal(status, 0);
  return JSON.parse(stdout).hookSpecificOutput;
};

test('hook asks with the PreToolUse payload', () => {
  const output = decision(JSON.stringify({ tool_input: { command: 'rm -rf src' } }));
  assert.equal(output.hookEventName, 'PreToolUse');
  assert.equal(output.permissionDecision, 'ask');
  assert.equal(output.permissionDecisionReason, classify('rm -rf src').reason);
});

test('hook prints nothing when no rule matches', () => {
  const { status, stdout } = run(JSON.stringify({ tool_input: { command: 'npm test' } }));
  assert.deepEqual([status, stdout], [0, '']);
});

test('hook asks when the input cannot be read', () => {
  for (const input of ['not json', '', '{}']) assert.equal(decision(input).permissionDecision, 'ask', input);
});

test('hooks.json runs the guard for Bash and PowerShell', () => {
  const file = new URL('../plugins/ultramarine/hooks/hooks.json', import.meta.url);
  const [entry] = JSON.parse(readFileSync(file, 'utf8')).hooks.PreToolUse;
  assert.equal(entry.matcher, 'Bash|PowerShell');
  assert.deepEqual(entry.hooks, [{ type: 'command', command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/guard.mjs"', timeout: 10 }]);
});

// Git Bash on Windows: /tmp is the user's temporary folder and /c/x is C:\x. PowerShell reads /tmp/x as \tmp\x on the current drive.
test('on Windows, a Git Bash path to the temporary folder passes as the Windows path would; PowerShell does not map it', { skip: process.platform !== 'win32' }, () => {
  const bash = (path) => `/${path[0].toLowerCase()}${path.slice(2).replaceAll('\\', '/')}`;
  for (const command of ['rm -rf /tmp/guard-x', `rm -rf ${bash(join(TMP, 'guard-x'))}`, 'git worktree remove --force /tmp/guard-wt',
    `rm -rf /tmp/a ${bash(join(TMP, 'b'))}`])
    assert.equal(classify(command), null, command);
  for (const command of ['rm -rf /tmp', 'rm -rf /tmp/../x', `rm -rf ${bash(TMP)}`, 'rm -rf /c/x', 'rm -rf /c', 'rm -rf /tmp/x ./src',
    'rm -rf /tmp/$HOME', 'git worktree remove --force /tmp/wt ./wt'])
    assert.equal(classify(command)?.rule, 'files', command);
  // The same blocks as for the Windows path: the repository of the cwd and any checkout under the temporary folder.
  const holder = mkdtempSync(join(TMP, 'guard-bash-'));
  mkdirSync(join(holder, 'repo', '.git'), { recursive: true });
  mkdirSync(join(holder, 'repo', 'src'));
  mkdirSync(join(holder, 'plain'));
  try {
    const repo = join(holder, 'repo');
    for (const cwd of [repo, process.cwd()]) {
      assert.equal(classify(`rm -rf ${bash(join(repo, 'src'))}`, cwd)?.rule, 'files', cwd);
      assert.equal(classify(`rm -rf ${bash(holder)}`, cwd)?.rule, 'files', cwd);
      assert.equal(classify(`rm -rf ${bash(join(holder, 'plain'))}`, cwd), null, cwd);
    }
    assert.equal(classify(`git worktree remove --force ${bash(join(repo, 'wt'))}`, repo)?.rule, 'files');
    assert.equal(classify('rm -rf ./x', join(holder, 'plain'))?.rule, 'files');
  } finally { rmSync(holder, { recursive: true, force: true }); }
  // PowerShell: /tmp/x is not the temporary folder; a bash inside it is.
  assert.equal(classify('Remove-Item -Recurse -Force /tmp/guard-x', process.cwd(), false)?.rule, 'files');
  assert.equal(classify('rm -r /tmp/guard-x', process.cwd(), false)?.rule, 'files');
  assert.equal(classify('bash -c "rm -rf /tmp/guard-x"', process.cwd(), false), null);
  assert.equal(decision(JSON.stringify({ tool_name: 'PowerShell', tool_input: { command: 'rm -r /tmp/guard-x' } })).permissionDecision, 'ask');
  assert.deepEqual(run(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'rm -rf /tmp/guard-x' } })).stdout, '');
});

test('a Log entry in a heredoc may quote dangerous commands; what follows it is still checked', () => {
  const entry = (after) => `node "C:/x/scripts/mission.mjs" log "docs/m.md" <<'EOF'${after}\nT1: \`rm -rf src\`, git push --force origin main; it's "DROP TABLE x" $(git merge y) 'a;b'\nEOF\n`;
  assert.equal(classify(entry('')), null);
  assert.equal(classify(`${entry('')}git add docs/m.md && git commit -m "T1"`), null);
  assert.equal(classify(entry(' && git push --force'))?.rule, 'force-push');
  assert.equal(classify(`${entry('')}git push --force`)?.rule, 'force-push');
});

// OpenCode is one executable whose argv[1] points inside itself: there existsSync finds it and realpathSync fails.
test('the guard can be imported by a program whose argv[1] is not a file', () => {
  const script = `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; fs.existsSync = () => true; syncBuiltinESMExports(); process.argv[1] = 'B:/~BUN/root/opencode'; const { classify } = await import(${JSON.stringify(new URL('../plugins/ultramarine/hooks/guard.mjs', import.meta.url).href)}); console.log(classify('git merge x').rule);`;
  const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
  assert.equal(stdout.trim(), 'merge', stderr);
});
