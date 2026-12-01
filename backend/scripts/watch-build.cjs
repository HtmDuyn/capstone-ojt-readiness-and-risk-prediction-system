const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'src');
let building = false;
let pending = false;
let timer;
let stopping = false;
let server;
let buildChild;

function startServer() {
  if (stopping) return;
  const child = spawn(process.execPath, ['dist/server.js'], { cwd: root, stdio: 'inherit' });
  server = child;
  child.on('error', error => console.error('[build:watch] Could not start backend:', error));
  child.on('exit', code => {
    if (server === child) {
      server = undefined;
      if (!stopping) console.error(`[build:watch] Backend stopped (${code}).`);
    }
  });
  console.log('[build:watch] Backend restarted.');
}

function restartServer() {
  if (!server) return startServer();
  const previous = server;
  server = undefined;
  previous.once('exit', startServer);
  if (!previous.kill()) {
    previous.removeListener('exit', startServer);
    startServer();
  }
}

function build() {
  if (stopping) return;
  if (building) {
    pending = true;
    return;
  }
  building = true;
  pending = false;
  console.log('\n[build:watch] Building backend...');
  const windows = process.platform === 'win32';
  const child = spawn(windows ? process.env.ComSpec || 'cmd.exe' : 'npm',
    windows ? ['/d', '/s', '/c', 'npm run build'] : ['run', 'build'], {
    cwd: root,
    stdio: 'inherit',
  });
  buildChild = child;
  child.on('error', error => {
    console.error('[build:watch] Could not start build:', error);
  });
  child.on('close', code => {
    buildChild = undefined;
    building = false;
    console.log(`[build:watch] Build ${code === 0 ? 'completed' : 'failed'}.`);
    if (pending) build();
    else if (code === 0) restartServer();
  });
}

const watcher = fs.watch(source, { recursive: true }, (_event, filename) => {
  if (!filename || stopping) return;
  clearTimeout(timer);
  timer = setTimeout(build, 300);
});

function shutdown() {
  stopping = true;
  clearTimeout(timer);
  watcher.close();
  server?.kill();
  buildChild?.kill();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

build();
