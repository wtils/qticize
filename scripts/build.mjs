import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const distDir = join(root, 'dist');
const publicDir = join(root, 'public');

console.log('[qticize] Cleaning dist/...');
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

console.log('[qticize] Copying public/ assets...');
cpSync(publicDir, distDir, { recursive: true });

console.log('[qticize] Compiling pure TypeScript (tsc)...');
const tscBin = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
if (!existsSync(tscBin)) {
  console.error('[qticize] TypeScript compiler not found. Run `npm install` first.');
  process.exit(1);
}

execFileSync(tscBin, ['-p', join(root, 'tsconfig.json')], { stdio: 'inherit' });
console.log('[qticize] Build complete -> dist/');
