import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const id = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const output = path.join(root, '.artifacts', 'vps-releases', id);
const source = path.join(output, 'source');
const files = ['package.json', 'package-lock.json', 'client/package.json', 'server/package.json',
  'server/prisma/schema.prisma', 'server/prisma/seed.js'];
function collect(relative) {
  for (const item of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
    const name = `${relative}/${item.name}`;
    if (item.isDirectory()) collect(name);
    else if (item.isFile()) files.push(name);
    else throw new Error(`Unsupported file in release: ${name}`);
  }
}
for (const dir of ['client/dist', 'server/src', 'server/data', 'server/prisma/migrations', 'deploy/vps']) collect(dir);
fs.mkdirSync(source, { recursive: true });
const entries = files.sort().map(name => {
  if (/(^|\/)\.env(?:\.|$)|\.db(?:-|$)|node_modules/.test(name)) throw new Error(`Private file in release: ${name}`);
  const data = fs.readFileSync(path.join(root, name));
  fs.mkdirSync(path.dirname(path.join(source, name)), { recursive: true });
  fs.writeFileSync(path.join(source, name), data);
  return { path: name, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') };
});
const manifest = path.join(output, 'files.sha256');
fs.writeFileSync(manifest, entries.map(e => `${e.sha256}  ${e.path}`).join('\n') + '\n');
const archive = path.join(output, 'source.tar.gz');
execFileSync('tar', ['-czf', archive, '-C', source, '.'], { stdio: 'inherit' });
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const release = { id, commit, archive, manifest, files: entries.length, bytes: entries.reduce((s, e) => s + e.bytes, 0), entries };
fs.writeFileSync(path.join(root, '.artifacts', 'latest-vps-release.json'), JSON.stringify(release, null, 2) + '\n');
console.log(JSON.stringify({ id, commit, files: release.files, bytes: release.bytes, archive }));
