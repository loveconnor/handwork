import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Cdp, pause } from './cdp.mjs';

const [executable, output] = process.argv.slice(2);
await mkdir(output, { recursive: true });
const results = [];
const restrictedPath = [process.env.SystemRoot, path.join(process.env.SystemRoot, 'System32'), path.join(process.env.SystemRoot, 'System32/Wbem')].join(';');
const baseEnv = { ...process.env, PATH: restrictedPath, HANDWORK_BINARY: 'C:\\missing\\handwork.exe', HANDWORK_AUTO_UPGRADE: '0', HANDWORK_DISABLE_KEYCHAIN: '1', HANDWORK_E2E_DISABLE_DOTENV: '1' };
delete baseEnv.ELECTRON_RUN_AS_NODE;
for (const key of Object.keys(baseEnv)) {
  if (/API_KEY|TOKEN|SECRET|HANDWORK.*(MODEL|BASE_URL|AUTH_MODE)/i.test(key)) delete baseEnv[key];
}
for (const command of ['node', 'npm', 'zig', 'git', 'handwork']) {
  const found = spawnSync(path.join(process.env.SystemRoot, 'System32/where.exe'), [command], { env: baseEnv });
  assert.notEqual(found.status, 0, `${command} must not be available to the app`);
}

async function waitFor(probe, message) {
  const deadline = Date.now() + 30000;
  do {
    const result = await probe();
    if (result) return result;
    await pause(200);
  } while (Date.now() < deadline);
  throw new Error(typeof message === 'function' ? message() : message);
}

function clickWhenReady(cdp, expression, message) {
  return waitFor(() => cdp.evaluate(`(() => {
    const button = ${expression};
    if (!button || button.disabled || !button.checkVisibility({ visibilityProperty: true })) return false;
    button.click();
    return true;
  })()`), message);
}

function focusInput(cdp, selector, message) {
  return waitFor(() => cdp.evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)});
    if (!input || input.disabled || input.readOnly) return false;
    input.focus();
    return document.activeElement === input;
  })()`), message);
}

const settingsNav = 'nav[aria-label="Settings sections"]';
const openaiRow = `[...document.querySelectorAll('.handwork-provider-list li')].find(row => row.querySelector('strong')?.textContent.trim() === 'OpenAI')`;
const composer = '.handwork-composer textarea[aria-label="Prompt"]';

async function openModelSettings(cdp) {
  await waitFor(() => cdp.evaluate(`(() => {
    const welcome = document.querySelector('[role="dialog"][aria-label="Welcome to Handwork"]');
    if (welcome) {
      // The optional tour isn't part of the Settings provider setup check.
      [...welcome.querySelectorAll('button')].find(button => ['Begin', 'Skip setup'].includes(button.textContent.trim()))?.click();
      return false;
    }
    if (document.querySelector('${settingsNav}')) return true;
    document.querySelector('button[aria-label="Settings"]')?.click();
    return false;
  })()`), 'Settings did not open');
  await clickWhenReady(cdp, `[...document.querySelectorAll('${settingsNav} button')].find(button => button.textContent.trim().startsWith('Models'))`, 'Models section is unavailable');
}

async function check(name, action) {
  try { const details = await action(); results.push({ name, passed: true, details }); console.log(`PASS ${name}: ${JSON.stringify(details)}`); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.error(`FAIL ${name}: ${error.message}`); }
}
async function launch(name, extraEnv, action) {
  const profile = path.join(output, name);
  await mkdir(profile, { recursive: true });
  const env = { ...baseEnv, HOME: profile, USERPROFILE: profile, ...extraEnv };
  const port = name === 'first-launch' ? 9333 : 9334;
  const app = spawn(executable, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  app.stdout.on('data', chunk => { log += chunk; });
  app.stderr.on('data', chunk => { log += chunk; });
  app.on('error', error => { log += error.stack; });
  let cdp;
  try {
    const deadline = Date.now() + 45000;
    let page;
    while (Date.now() < deadline) {
      const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json()).catch(() => []);
      page = pages.find(page => page.type === 'page' && page.url.startsWith('file:'));
      if (page) break;
      if (app.exitCode !== null) throw new Error(`App exited ${app.exitCode}: ${log}`);
      await pause(500);
    }
    assert.ok(page, `Renderer did not open: ${log}`);
    cdp = new Cdp(page.webSocketDebuggerUrl);
    let ready = false;
    const readyDeadline = Date.now() + 30000;
    while (Date.now() < readyDeadline) {
      try {
        ready = await cdp.evaluate(`document.readyState === 'complete' && !!window.handwork && document.body.innerText.includes('Handwork')`);
      } catch (error) {
        // The file URL becomes visible before Chromium commits its document.
        if (!/Execution context was destroyed|Cannot find context/.test(error.message)) throw error;
      }
      if (ready) break;
      await pause(200);
    }
    assert.ok(ready, 'Preload/UI did not finish loading');
    return await action(cdp);
  } finally {
    if (cdp) {
      const screenshot = await cdp.request('Page.captureScreenshot').catch(() => null);
      if (screenshot?.data) await writeFile(path.join(output, `${name}.png`), Buffer.from(screenshot.data, 'base64'));
      await writeFile(path.join(output, `${name}-body.txt`), await cdp.evaluate('document.body.innerText').catch(() => 'renderer closed'));
      cdp.close();
    }
    spawnSync(path.join(process.env.SystemRoot, 'System32/taskkill.exe'), ['/PID', String(app.pid), '/T', '/F']);
    await writeFile(path.join(output, `${name}.log`), log);
    await pause(1000);
  }
}
await check('first launch without developer tools or existing credentials', () => launch('first-launch', {}, async cdp => {
  const info = await cdp.evaluate('window.handwork.settingsInfo()');
  assert.notEqual(info.engineVersion, 'Unavailable', 'Bundled engine cannot start');
  await openModelSettings(cdp);
  await waitFor(() => cdp.evaluate(`[...document.querySelectorAll('.handwork-provider-list button')].some(button => button.textContent.trim() === 'Sign in' && !button.disabled)`), 'In-app browser sign-in must be available before a chat exists');
  return info;
}));
const prompt = 'Reply with the fixture greeting.';
const greeting = 'windows-desktop-smoke-ok';
const routes = new Set();
let promptRequests = 0;
const fixture = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
  routes.add(`${request.method} ${pathname}`);
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) body += chunk;
  if (request.method === 'GET' && pathname === '/models') {
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ data: [{ id: 'gpt-test' }] }));
    return;
  }
  if (request.method !== 'POST' || pathname !== '/chat/completions') {
    response.writeHead(404).end();
    return;
  }
  const isPrompt = body.includes(prompt) && !body.includes('Generate a short title');
  if (isPrompt) promptRequests++;
  response.setHeader('content-type', 'text/event-stream');
  const chunks = [
    { choices: [{ delta: { content: isPrompt ? greeting : 'Fixture chat' }, finish_reason: null }] },
    { choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 5 } },
    '[DONE]',
  ];
  response.end(chunks.map(chunk => `data: ${typeof chunk === 'string' ? chunk : JSON.stringify(chunk)}\n\n`).join(''));
});
await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve));
try {
  await check('bundled engine creates a chat and streams a response without external runtimes', () => launch('chat', {
    HANDWORK_AUTH_MODE: 'local', HANDWORK_MODEL: 'gpt-test', HANDWORK_OPENAI_BASE_URL: `http://127.0.0.1:${fixture.address().port}`,
  }, async cdp => {
    await openModelSettings(cdp);
    await clickWhenReady(cdp, `[...(${openaiRow}?.querySelectorAll('button') ?? [])].find(button => button.textContent.trim() === 'Connect')`, 'OpenAI key entry must be available in Settings');
    await focusInput(cdp, '#key-openai', 'Provider key input did not receive focus');
    await cdp.request('Input.insertText', { text: 'sk-desktop-fixture-key' });
    await clickWhenReady(cdp, `document.querySelector('.handwork-key-form button[type="submit"]')`, 'Provider key form must submit');
    await waitFor(() => cdp.evaluate(`!!(${openaiRow})?.querySelector('[data-connected="true"]') && !document.querySelector('.handwork-key-form')`), 'OpenAI did not connect after saving the fixture key');
    await clickWhenReady(cdp, `document.querySelector('${settingsNav} .handwork-settings-back')`, 'Could not return from Settings to chat');

    // Let the renderer own session creation; an independent connect() can race it.
    await focusInput(cdp, composer, 'The chat composer was not ready after connecting OpenAI');
    await cdp.evaluate('window.__smokeEvents = []; window.handwork.onEvent(event => window.__smokeEvents.push(event)); true');
    await cdp.request('Input.insertText', { text: prompt });
    await waitFor(() => cdp.evaluate(`document.querySelector('${composer}')?.value === ${JSON.stringify(prompt)}`), 'The chat composer did not receive the test prompt');
    await clickWhenReady(cdp, `document.querySelector('.handwork-composer button[aria-label="Send"]')`, 'Send did not become enabled after entering the prompt');
    await waitFor(() => promptRequests > 0, () => `No chat prompt reached the local provider fixture (routes: ${[...routes].join(', ') || 'none'})`);
    const sessionId = await waitFor(() => cdp.evaluate(`window.__smokeEvents.find(event => event.method === 'session/update' && event.params?.update?.sessionUpdate === 'agent_message_chunk' && event.params.update.content?.text?.includes(${JSON.stringify(greeting)}))?.params.sessionId`), 'Local provider received the prompt, but no assistant text event reached the renderer');
    await waitFor(() => cdp.evaluate(`(() => {
      const transcript = document.querySelector('.handwork-transcript');
      return transcript?.checkVisibility({ visibilityProperty: true }) && transcript.innerText.includes(${JSON.stringify(greeting)});
    })()`), 'Assistant text reached the renderer but did not appear in the chat transcript');
    return { sessionId, requests: promptRequests, eventCount: await cdp.evaluate('window.__smokeEvents.length') };
  }));
} finally { await new Promise(resolve => fixture.close(resolve)); }
await writeFile(path.join(output, 'results.json'), JSON.stringify({ architecture: process.arch, executable, restrictedPath, results }, null, 2));
if (results.some(result => !result.passed)) process.exitCode = 1;
