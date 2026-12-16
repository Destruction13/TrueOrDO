// Local production preview with its own SQLite database and build output.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const net = require('node:net');

const root = path.resolve(__dirname, '../../..');
const port = Number(process.argv[2] || 3768);
if (![3768, 3769].includes(port)) throw new Error('Choose preview port 3768 or 3769.');
const dir = path.join(os.tmpdir(), port === 3768 ? 'partychaos-alias-full-preview' : 'partychaos-alias-full-preview-3769');
const database = path.join(dir, 'preview.sqlite');
const dist = path.join(dir, 'dist');
Object.assign(process.env, {
  HOST: '127.0.0.1', PORT: String(port), CLIENT_ORIGIN: 'http://127.0.0.1:' + port,
  DATABASE_URL: 'file:' + database.replaceAll('\\', '/'), NODE_ENV: 'test',
  PARTYCHAOS_CLIENT_DIST: dist,
  SMTP_USER: '', SMTP_PASS: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
  DISCORD_CLIENT_ID: '', DISCORD_CLIENT_SECRET: ''
});

function run(file, args, cwd, env = process.env) {
  const child = spawnSync(process.execPath, [file, ...args], { cwd, env, stdio: 'inherit', windowsHide: true });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(path.basename(file) + ' failed (' + child.status + ').');
}

async function main() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
  fs.mkdirSync(dir, { recursive: true });
  const secretPath = path.join(dir, 'session-secret');
  try {
    fs.writeFileSync(secretPath, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  process.env.SESSION_SECRET = fs.readFileSync(secretPath, 'utf8').trim();
  fs.closeSync(fs.openSync(database, 'a'));
  run(require.resolve('prisma/build/index.js'), ['db', 'push', '--schema', 'prisma/schema.prisma', '--skip-generate'], path.join(root, 'server'));
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      const source = fs.readFileSync(path.join(root, 'server/data/alias', difficulty + '.txt'), 'utf8');
      const words = new Set(source.split(/\r?\n/).map(word => word.trim().toLowerCase()).filter(Boolean));
      const stored = await prisma.aliasWord.findMany({ where: { difficulty }, select: { text: true } });
      stored.forEach(({ text }) => words.delete(text));
      const missing = Array.from(words, text => ({ text, difficulty }));
      for (let offset = 0; offset < missing.length; offset += 350)
        await prisma.aliasWord.createMany({ data: missing.slice(offset, offset + 350) });
    }
  } finally {
    await prisma.$disconnect();
  }
  if (process.argv.includes('--serve-built')) {
    if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Build the preview before using --serve-built.');
  } else {
    run(path.join(path.dirname(require.resolve('vite/package.json')), 'bin/vite.js'), ['build', '--outDir', dist], path.join(root, 'client'), { ...process.env, NODE_ENV: 'production' });
  }
  process.chdir(path.join(root, 'server'));
  require(path.join(root, 'server/src/index.js'));
}

main().catch(error => {
  if (error.code === 'EADDRINUSE') console.error('Port ' + port + ' already in use. Check http://127.0.0.1:' + port + '/alias');
  else console.error(error);
  process.exitCode = 1;
});
