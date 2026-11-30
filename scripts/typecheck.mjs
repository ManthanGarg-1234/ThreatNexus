import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const sourceDirectories = ['apps', 'packages', 'scripts'];
const sourceExtensions = new Set(['.js', '.jsx']);

function hasSourceFiles(directory) {
  let entries;

  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return false;
  }

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (hasSourceFiles(`${directory}/${entry.name}`)) {
        return true;
      }
    } else {
      const extension = entry.name.slice(entry.name.lastIndexOf('.'));

      if (sourceExtensions.has(extension)) {
        return true;
      }
    }
  }

  return false;
}

const hasSources = sourceDirectories.some(hasSourceFiles);

if (!hasSources) {
  console.log('No JavaScript source files found. Type-checking skipped during bootstrap.');
  process.exit(0);
}

const result = spawnSync('pnpm', ['exec', 'tsc', '--noEmit', '-p', 'tsconfig.json'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) {
  console.error('Unable to start TypeScript:', result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
