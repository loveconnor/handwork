// Run with Electron: verifies generated tab layout in the desktop renderer.
const { app, BrowserWindow } = require('electron');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

app.whenReady().then(async () => {
  const root = path.resolve(__dirname, '../..');
  const cache = path.join(root, 'node_modules/.cache');
  mkdirSync(cache, { recursive: true });
  const fixture = mkdtempSync(path.join(cache, 'handwork-genui-tabs-'));
  let window;
  try {
    const labels = ['Talk', 'Short version', 'Why Zig', 'Questions'];
    const source = ['root = Stack([tabs])', 'tabs = Tabs([tab0, tab1, tab2, tab3])',
      ...labels.map((label, i) => `tab${i} = TabItem("tab${i}", "${label}", [TextContent("Panel ${i}")])`),
    ].join('\n');
    writeFileSync(path.join(fixture, 'index.html'), '<div id="root"></div><script type="module" src="./entry.tsx"></script>');
    writeFileSync(path.join(fixture, 'entry.tsx'), `
      import { createRoot } from 'react-dom/client';
      import GeneratedView from ${JSON.stringify(path.join(root, 'components/site/HandworkGeneratedView.tsx'))};
      import ${JSON.stringify(path.join(root, 'desktop/desktop.css'))};
      createRoot(document.getElementById('root')).render(
        <main id="fixture" style={{ width: 320 }}>
          <GeneratedView source={${JSON.stringify(source)}} streaming={false} onSend={async () => {}} />
        </main>
      );
    `);
    const { build } = await import('vite');
    await build({ configFile: false, root: fixture, base: './', logLevel: 'error',
      resolve: { alias: { '@': root } }, css: { postcss: root }, esbuild: { jsx: 'automatic' },
    });
    window = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
    await window.loadFile(path.join(fixture, 'dist/index.html'));
    const run = code => window.webContents.executeJavaScript(code);
    const layout = width => run(`(async () => {
      await document.fonts.ready;
      const fixture = document.querySelector('#fixture');
      fixture.style.width = '${width}px';
      const list = fixture.querySelector('[role=tablist]');
      const bounds = list.getBoundingClientRect();
      return Array.from(list.querySelectorAll('[role=tab]'), tab => {
        const box = tab.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(tab);
        const text = range.getBoundingClientRect();
        return { label: tab.textContent, top: box.top,
          contained: box.left >= bounds.left && box.right <= bounds.right &&
            text.left >= box.left && text.right <= box.right &&
            text.top >= box.top && text.bottom <= box.bottom };
      });
    })()`);
    for (const width of [320, 80]) {
      const tabs = await layout(width);
      assert.deepEqual(tabs.map(tab => tab.label), labels);
      for (const tab of tabs) assert.ok(tab.contained, `${tab.label} must not clip at ${width}px`);
      assert.equal(new Set(tabs.map(tab => tab.top)).size > 1, width === 80);
    }
    await run(`document.querySelectorAll('[role=tab]')[1].click()`);
    assert.equal(await run(`document.querySelector('[role=tab][aria-selected=true]').textContent`), 'Short version');
    assert.equal(await run(`document.querySelector('[role=tabpanel]:not([hidden])').textContent`), 'Panel 1');
  } finally { window?.destroy(); rmSync(fixture, { recursive: true, force: true }); }
}).then(() => app.exit(0)).catch(error => { console.error(error); app.exit(1); });
