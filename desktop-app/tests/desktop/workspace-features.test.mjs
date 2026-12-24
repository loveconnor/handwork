import { AcpClient } from '../../electron/acp-client.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Worktrees } from '../../electron/worktrees.mjs';
import { Checkpoints } from '../../electron/checkpoints.mjs';
import { ProjectActions, parseProjectFile, validAction } from '../../electron/project-actions.mjs';
import { Scheduler, nextRun, settleRuns, validSchedule, validTask } from '../../electron/scheduler.mjs';
import { UsageLog } from '../../electron/usage-log.mjs';
import { McpServers, validServer } from '../../electron/mcp-servers.mjs';
import { PullRequests, checksOf, githubError, parsePullRequestText, splitPatch } from '../../electron/pull-requests.mjs';
import { browserAddress, listeningPorts, localUrls } from '../../electron/browser-panel.mjs';
import { cloneAddress, cloneName, transcriptText } from '../../electron/feature-methods.mjs';
import { promptLink } from '../../electron/prompt-links.mjs';
import { validateArguments } from '../../electron/ipc.mjs';
import { validSettingsPatch } from '../../electron/desktop-settings.mjs';

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-C', cwd, ...args], { encoding: 'utf8' }).trim();
async function repository(run) {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'handwork-features-')));
  const project = path.join(root, 'app');
  try {
    await mkdir(path.join(project, 'packages/web'), { recursive: true });
    git(project, 'init', '-q', '-b', 'main');
    await writeFile(path.join(project, 'a.txt'), 'one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\n');
    await writeFile(path.join(project, 'packages/web/index.js'), 'export {};\n');
    await writeFile(path.join(project, '.gitignore'), 'secret.env\n');
    git(project, 'add', '-A'); git(project, 'commit', '-qm', 'start');
    await run({ root, project });
  } finally { await rm(root, { recursive: true, force: true }); }
}

test('a worktree is a separate checkout, keeps a nested project’s folder, and never discards work unasked', () => repository(async ({ root, project }) => {
  const worktrees = new Worktrees({ file: path.join(root, 'worktrees.json'), directory: path.join(root, 'trees') });
  const made = await worktrees.create(path.join(project, 'packages/web'), { branch: 'feature/login' });
  assert.ok(made.path.endsWith(path.join('packages', 'web')));
  assert.equal(git(made.root, 'branch', '--show-current'), 'feature/login');
  assert.equal(git(project, 'branch', '--show-current'), 'main', 'the project itself stays where it was');
  assert.ok(worktrees.owns(made.path));
  assert.ok(!worktrees.owns(made.root + '/elsewhere'));
  await assert.rejects(worktrees.create(project, { branch: 'feature/login' }), /already checked out/);
  await assert.rejects(worktrees.create(project, { branch: '--force' }), /valid branch/);
  await assert.rejects(worktrees.create(project, { branch: 'x', base: 'missing' }), /Couldn’t find missing/);

  await writeFile(path.join(made.root, 'new.txt'), 'work');
  assert.equal((await worktrees.list())[0].changes, 1);
  await assert.rejects(worktrees.remove(made.path, {}), /uncommitted changes/);
  assert.ok(existsSync(path.join(made.root, 'new.txt')));
  git(made.root, 'add', '-A'); git(made.root, 'commit', '-qm', 'work');
  assert.equal((await worktrees.list())[0].ahead, 1);
  const removed = await worktrees.remove(made.path, { deleteBranch: true });
  assert.match(removed.branchKept, /aren’t merged/);
  assert.ok(git(project, 'branch', '--list', 'feature/login'), 'unmerged commits stay reachable');
  assert.deepEqual(worktrees.records(), []);
  await assert.rejects(worktrees.remove(project, { force: true }), /not created by Handwork/);
}));

test('a checkpoint undoes one reply, leaves the index and history alone, and can itself be undone', () => repository(async ({ root, project }) => {
  const checkpoints = new Checkpoints({ directory: path.join(root, 'checkpoints') });
  const read = file => readFileSync(path.join(project, file), 'utf8');
  await writeFile(path.join(project, 'staged.txt'), 'staged'); git(project, 'add', 'staged.txt');
  await writeFile(path.join(project, 'secret.env'), 'KEY=1');
  const status = git(project, 'status', '--porcelain'), head = git(project, 'rev-parse', 'HEAD');
  const binary = Buffer.from([0, 255, 1, 128]);
  const finish = await checkpoints.begin('chat-1', project, 'Change  the\nfiles');
  await writeFile(path.join(project, 'a.txt'), 'ONE\ntwo\nthree\nfour\nfive\nsix\nseven\neight\n');
  await writeFile(path.join(project, 'image.bin'), binary);
  await writeFile(path.join(project, 'latin.txt'), Buffer.from([0xe9, 10]));
  await unlink(path.join(project, 'packages/web/index.js'));
  const saved = await finish();
  assert.equal(saved.files, 4); assert.equal(saved.text, 'Change the files');
  assert.equal(git(project, 'rev-parse', 'HEAD'), head);
  assert.match(git(project, 'status', '--porcelain'), /A {2}staged\.txt/);
  assert.ok(!git(project, 'ls-tree', '-r', '--name-only', saved.after).includes('secret.env'), 'ignored files are never recorded');
  assert.deepEqual((await checkpoints.details('chat-1', saved.id)).changes.map(item => [item.status, item.path]), [['M', 'a.txt'], ['A', 'image.bin'], ['A', 'latin.txt'], ['D', 'packages/web/index.js']]);
  assert.match((await checkpoints.fileDiff('chat-1', saved.id, 'a.txt')).sections[0].patch, /-one\n\+ONE/);

  // A later edit elsewhere in the file survives undoing the reply.
  await writeFile(path.join(project, 'a.txt'), 'ONE\ntwo\nthree\nfour\nfive\nsix\nseven\nEIGHT\n');
  const undone = await checkpoints.restore('chat-1', saved.id, 'reply');
  assert.equal(read('a.txt'), 'one\ntwo\nthree\nfour\nfive\nsix\nseven\nEIGHT\n');
  assert.ok(!existsSync(path.join(project, 'image.bin'))); assert.equal(read('packages/web/index.js'), 'export {};\n');
  await checkpoints.restore('chat-1', undone.undo, 'reply');
  assert.equal(read('a.txt'), 'ONE\ntwo\nthree\nfour\nfive\nsix\nseven\nEIGHT\n');
  assert.deepEqual(readFileSync(path.join(project, 'image.bin')), binary);
  assert.deepEqual(readFileSync(path.join(project, 'latin.txt')), Buffer.from([0xe9, 10]));

  // The same lines edited since: nothing at all is changed.
  await writeFile(path.join(project, 'a.txt'), 'mine\ntwo\nthree\n');
  await assert.rejects(checkpoints.restore('chat-1', saved.id, 'reply'), /a\.txt/);
  assert.equal(read('a.txt'), 'mine\ntwo\nthree\n'); assert.ok(existsSync(path.join(project, 'image.bin')));
  await checkpoints.restore('chat-1', saved.id, 'before');
  assert.equal(read('a.txt'), 'one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\n');
  assert.equal(git(project, 'status', '--porcelain'), status);

  // An edited chat shares checkpoints; their refs go only when the last chat does.
  checkpoints.copy('chat-1', 'chat-2');
  await checkpoints.remove('chat-1');
  assert.ok(git(project, 'for-each-ref', 'refs/handwork'));
  await checkpoints.remove('chat-2');
  assert.equal(git(project, 'for-each-ref', 'refs/handwork'), '');
  assert.equal(await checkpoints.begin('chat-3', root, 'no repository'), null);
}));

test('project files offer only complete, single-line commands, and T3 Code files work too', async () => {
  const source = JSON.stringify({ scripts: [{ name: 'Dev', command: 'npm run dev', previewUrl: 'http://localhost:3000' }, { name: 'Setup', command: 'npm ci', runOnWorktreeCreate: true, icon: 'configure' }, { name: 'Bad', command: 'a\nrm -rf /' }, { command: 'x' }, { name: 'Link', command: 'y', previewUrl: 'file:///etc/passwd', icon: 'nope' }] });
  const actions = parseProjectFile(source, 't3.json');
  assert.deepEqual(actions.map(item => [item.name, item.icon, item.setup, item.previewUrl]), [['Dev', 'play', false, 'http://localhost:3000'], ['Setup', 'configure', true, undefined], ['Link', 'play', false, undefined]]);
  assert.throws(() => parseProjectFile('{', 'handwork.json'), /isn’t valid JSON/);
  const base = { name: 'Test', command: 'npm test', icon: 'test', setup: false };
  assert.ok(validAction(base)); assert.ok(!validAction({ ...base, command: 'a\nb' })); assert.ok(!validAction({ ...base, extra: 1 })); assert.ok(!validAction({ ...base, previewUrl: 'javascript:alert(1)' }));
  const store = new ProjectActions();
  const saved = store.save('/app', base);
  store.save('/app', { ...base, id: saved.id, name: 'Unit tests' });
  assert.equal(store.store.read()['/app'].length, 1);
  store.remove('/app', saved.id);
  assert.deepEqual(store.store.read(), {});
});

test('schedules fire at local times, on their days, and intervals keep their rhythm', () => {
  const at = (...parts) => new Date(...parts).getTime();
  const friday = at(2026, 6, 24, 10, 0);
  assert.equal(nextRun({ kind: 'daily', time: '09:00' }, friday), at(2026, 6, 25, 9, 0));
  assert.equal(nextRun({ kind: 'weekdays', time: '09:00' }, friday), at(2026, 6, 27, 9, 0));
  assert.equal(nextRun({ kind: 'weekly', time: '10:00', days: [5] }, friday), at(2026, 6, 31, 10, 0), 'the exact moment counts as already run');
  assert.equal(nextRun({ kind: 'once', at: friday }, friday), null);
  assert.equal(nextRun({ kind: 'interval', minutes: 30 }, friday + 95 * 60000, friday), friday + 120 * 60000);
  assert.ok(!validSchedule({ kind: 'interval', minutes: 1 })); assert.ok(!validSchedule({ kind: 'weekly', time: '9:00', days: [1] })); assert.ok(!validSchedule({ kind: 'weekly', time: '09:00', days: [] }));
  assert.ok(!validTask({ title: 'x', prompt: 'y', project: '', enabled: true, schedule: { kind: 'daily', time: '25:00' } }));
});

test('a scheduled task runs once per turn, records its result, and skips runs missed long ago', async () => {
  let now = new Date(2026, 6, 24, 8, 59).getTime(), finish;
  const started = [];
  const scheduler = new Scheduler({ now: () => now, run: async task => { started.push(task.title); return { sessionId: 's1', done: new Promise((resolve, reject) => { finish = { resolve, reject }; }) }; } });
  const task = scheduler.save({ title: 'Triage', prompt: 'Go', project: '', schedule: { kind: 'daily', time: '09:00' }, enabled: true });
  scheduler.tick(); assert.equal(started.length, 0);
  now += 60000; scheduler.tick(); scheduler.tick();
  await new Promise(setImmediate);
  assert.deepEqual(started, ['Triage']); assert.equal(scheduler.list()[0].running, true);
  await assert.rejects(scheduler.runNow(task.id), /already running/);
  finish.reject(new Error('No model')); await new Promise(setImmediate);
  assert.deepEqual(scheduler.list()[0].runs.map(run => [run.status, run.sessionId, run.error]), [['failed', 's1', 'No model']]);
  now += 3 * 24 * 60 * 60000; scheduler.tick();
  assert.equal(started.length, 1); assert.equal(scheduler.list()[0].runs[0].status, 'missed'); assert.ok(scheduler.list()[0].next > now);
  assert.throws(() => scheduler.save({ title: 'Past', prompt: 'x', project: '', schedule: { kind: 'once', at: now - 1 }, enabled: true }), /future/);
  assert.equal(settleRuns([{ runs: [{ status: 'running' }] }])[0].runs[0].status, 'stopped');
});

test('usage totals add up by day, model and project, and count replies without token reports', () => {
  const log = new UsageLog();
  const day = new Date(2026, 6, 24, 12).getTime();
  log.add({ at: day, project: '/a', provider: 'x', model: 'm', ms: 1000, ok: true, usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 900, cacheWriteTokens: 50 } });
  log.add({ at: day + 1, project: '/a', provider: 'x', model: 'm', ms: 500, ok: true });
  log.add({ at: day + 86400000, project: '', provider: 'y', model: 'n', ms: 10, ok: false, usage: { inputTokens: 5, outputTokens: NaN } });
  const summary = log.summary();
  assert.deepEqual(summary.totals, { replies: 3, ms: 1510, input: 155, output: 20, cached: 900 });
  assert.equal(summary.unreported, 1); assert.deepEqual(summary.days.map(item => [item.day, item.replies]), [['2026-07-24', 2], ['2026-07-25', 1]]);
  assert.equal(log.summary(day + 2).totals.replies, 1);
});

test('connection secrets never reach the window, survive edits, and are encrypted when possible', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'handwork-mcp-'));
  try {
    const cipher = { isEncryptionAvailable: () => true, encryptString: value => Buffer.from([...value].reverse().join('')), decryptString: value => [...value.toString()].reverse().join('') };
    const file = path.join(root, 'connections.json');
    const mcp = new McpServers({ file, cipher, resolve: command => command === 'npx' ? '/bin/npx' : null });
    const [server] = mcp.save({ name: 'docs', enabled: true, type: 'stdio', command: 'npx', args: ['-y', 'docs'], env: [{ name: 'TOKEN', value: 'hunter2' }] });
    assert.deepEqual(server.env, [{ name: 'TOKEN', value: null }]); assert.ok(!JSON.stringify(mcp.list()).includes('hunter2')); assert.ok(!readFileSync(file, 'utf8').includes('hunter2'));
    mcp.save({ id: server.id, name: 'docs', enabled: true, type: 'stdio', command: 'npx', args: [], env: [{ name: 'TOKEN', value: null }] });
    mcp.save({ name: 'gone', enabled: true, type: 'stdio', command: 'missing', args: [], env: [] });
    mcp.save({ name: 'web', enabled: true, type: 'http', url: 'https://example.com/mcp', headers: [{ name: 'Authorization', value: 'Bearer x' }] });
    const { servers, skipped } = mcp.forSession();
    assert.equal(servers[0].command, '/bin/npx'); assert.equal(servers[0].env.find(item => item.name === 'TOKEN').value, 'hunter2');
    assert.deepEqual(servers[1], { type: 'http', name: 'web', url: 'https://example.com/mcp', headers: [{ name: 'Authorization', value: 'Bearer x' }] });
    assert.deepEqual(skipped.map(item => item.name), ['gone']);
    assert.throws(() => mcp.save({ name: 'DOCS', enabled: true, type: 'stdio', command: 'npx', args: [], env: [] }), /already uses/);
    assert.ok(!validServer({ name: 'x', enabled: true, type: 'http', url: 'http://example.com', headers: [] }), 'secrets are not sent over plain http');
    assert.ok(validServer({ name: 'x', enabled: true, type: 'http', url: 'http://localhost:3000/mcp', headers: [] }));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('GitHub text goes through standard input, checks are normalised, and failures say what to do', async () => {
  const calls = [];
  const pulls = new PullRequests({ gh: async (cwd, args, options) => { calls.push([args, options?.input]); return args[1] === 'create' ? 'https://github.com/a/b/pull/12\n' : '[]'; } });
  assert.deepEqual(await pulls.create('/app', { title: 'T', body: '--web', base: 'main', draft: true }), { url: 'https://github.com/a/b/pull/12', number: 12 });
  assert.equal(calls[0][1], '--web'); assert.ok(!calls[0][0].includes('--web')); assert.ok(calls[0][0].includes('--draft'));
  await pulls.setState('/app', 7, 'draft'); assert.deepEqual(calls[1][0], ['pr', 'ready', '7', '--undo']);
  await pulls.review('/app', 7, 'approve', ''); assert.deepEqual(calls[2][0], ['pr', 'review', '7', '--approve']);
  assert.deepEqual(checksOf([{ name: 'ci', conclusion: 'SUCCESS' }, { context: 'lint', state: 'FAILURE' }, { name: 'e2e', status: 'IN_PROGRESS', conclusion: '' }]).map(item => item.state), ['passed', 'failed', 'pending']);
  assert.equal(githubError({ code: 'ENOENT' }).code, 'missing');
  assert.match(githubError({ stderr: 'To get started with GitHub CLI, please run:  gh auth login' }).message, /gh auth login/);
  assert.deepEqual(parsePullRequestText('```json\n{"title":"Add x","body":"Why"}\n```'), { title: 'Add x', body: 'Why' });
  const files = splitPatch('diff --git a/x.js b/x.js\nindex 1..2 100644\n--- a/x.js\n+++ b/x.js\n@@ -1,2 +1,2 @@\n-a\n+b\n c\ndiff --git a/old b/old\ndeleted file mode 100644\n--- a/old\n+++ /dev/null\n@@ -1 +0,0 @@\n--- gone\n');
  assert.deepEqual(files.map(item => [item.path, item.status, item.added, item.removed]), [['x.js', 'M', 1, 1], ['old', 'D', 0, 1]]);
});

test('the browser panel opens only web pages, and finds local servers', () => {
  assert.equal(browserAddress('3000'), 'http://localhost:3000/'); assert.equal(browserAddress('localhost:5173/a?b'), 'http://localhost:5173/a?b'); assert.equal(browserAddress('example.com'), 'https://example.com/');
  for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'http://user:pass@example.com', 'hello world', 'word', '', 'handwork://new']) assert.equal(browserAddress(bad), null, bad);
  assert.deepEqual(localUrls('\x1b[32m➜\x1b[0m Local: \x1b[36mhttp://localhost:\x1b[1m5173\x1b[22m/\x1b[0m\nready on http://0.0.0.0:3000.'), ['http://localhost:3000/', 'http://localhost:5173/']);
  assert.deepEqual(listeningPorts('p12\ncnode\nn*:3000\nn[::1]:3000\np13\ncControlCe\nn*:5000\np14\ncnode\nn*:9000\n', 14), [{ url: 'http://localhost:3000/', label: 'node', port: 3000 }]);
});

test('clone addresses, prompt links and transcripts take only what they should', () => {
  assert.equal(cloneAddress('owner/repo'), 'https://github.com/owner/repo.git'); assert.equal(cloneAddress('git@github.com:a/b.git'), 'git@github.com:a/b.git');
  for (const bad of ['--upload-pack=x', 'ext::sh -c id', 'file:///tmp/x', '/tmp/x', '../x', 'http://x/y']) assert.equal(cloneAddress(bad), null, bad);
  assert.equal(cloneName('https://github.com/owner/repo.git'), 'repo');
  assert.deepEqual(promptLink('handwork://new?prompt=Fix%20it&project=%2Fapp'), { text: 'Fix it', project: '/app' });
  assert.equal(promptLink('handwork://run?prompt=x'), null); assert.equal(promptLink('https://new?prompt=x'), null);
  const long = Array.from({ length: 50 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', text: `message ${index} ${'x'.repeat(400)}` }));
  const output = transcriptText(long, 5000);
  assert.ok(output.length < 5400); assert.match(output, /message 49/); assert.match(output, /Earlier messages were left out/); assert.ok(!output.includes('message 1 '));
});

test('the new desktop calls refuse malformed arguments', () => {
  const id = '0f0e0d0c-0b0a-4908-8706-050403020100';
  assert.doesNotThrow(() => validateArguments('restoreCheckpoint', ['chat', id, 'before']));
  assert.throws(() => validateArguments('restoreCheckpoint', ['chat', id, 'all']));
  assert.throws(() => validateArguments('checkpointFileDiff', ['chat', id, '../x', 3]));
  assert.throws(() => validateArguments('listCheckpoints', ['../../etc']));
  assert.throws(() => validateArguments('mergePullRequest', ['/app', -1, 'squash'])); assert.throws(() => validateArguments('mergePullRequest', ['/app', 1, 'admin']));
  assert.throws(() => validateArguments('createWorktree', ['/app', { branch: '-x' }])); assert.doesNotThrow(() => validateArguments('createWorktree', ['/app', {}]));
  assert.doesNotThrow(() => validateArguments('updateChat', ['a', { snoozedUntil: -1, unread: true }])); assert.throws(() => validateArguments('updateChat', ['a', { branch: {} }]));
  assert.throws(() => validateArguments('browserPlace', [{ x: 0, y: 0, width: Infinity, height: 1 }]));
  assert.ok(validSettingsPatch('app', { keybindings: { 'new-chat': 'Mod+Y' } })); assert.ok(!validSettingsPatch('app', { keybindings: { 'New Chat': 'x' } })); assert.ok(!validSettingsPatch('app', { autoSettleDays: 1.5 }));
});

test('engine notes about pasted attachments stay out of replies, and nothing else is dropped', () => {
  const sent = [];
  const client = Object.assign(Object.create(AcpClient.prototype), { emit: (_name, event) => sent.push(event.params.update.content.text) });
  const chunk = text => client.receive({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 's', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
  const note = source => `[context] project instructions action=omitted reason=unsafe target source="${source}"; repair=use an absolute local target\n`;
  chunk(note('attachment:///1/chat.md'));
  chunk(`${note('attachment:///1/chat.md')}Hello`);
  chunk(note('/outside/AGENTS.md'));
  assert.deepEqual(sent, ['Hello', note('/outside/AGENTS.md')]);
});
