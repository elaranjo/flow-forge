import { existsSync, lstatSync, realpathSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const clientPackage = realpathSync(resolve(apiRoot, 'node_modules/@prisma/client'));
const generatedClient = resolve(clientPackage, '..', '..', '.prisma/client');
const stableLink = resolve(apiRoot, 'generated-prisma-client');

if (!existsSync(resolve(generatedClient, 'index.d.ts'))) {
  throw new Error(`Generated Prisma Client is missing at ${generatedClient}; run prisma generate first.`);
}

if (existsSync(stableLink) || (() => { try { lstatSync(stableLink); return true; } catch { return false; } })()) {
  if (!lstatSync(stableLink).isSymbolicLink()) {
    throw new Error(`Refusing to replace non-symlink generated client path: ${stableLink}`);
  }
  unlinkSync(stableLink);
}

const linkTarget = relative(dirname(stableLink), generatedClient);
symlinkSync(isAbsolute(linkTarget) ? generatedClient : linkTarget, stableLink, 'dir');
process.stdout.write(`Linked shared TypeScript Prisma Client: ${stableLink}\n`);
