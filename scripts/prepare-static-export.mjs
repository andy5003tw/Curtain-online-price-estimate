import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const output = resolve(process.argv[2] ?? 'out');

function collectSegments(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return collectSegments(file);
    return entry.isFile() && entry.name.endsWith('.txt') ? [file] : [];
  });
}

function collectAliases(directory, aliases) {
  const entries = readdirSync(directory, { withFileTypes: true });
  const hasRoute = entries.some((entry) => entry.name === 'index.html' && entry.isFile());
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '_next') continue;
    const child = join(directory, entry.name);
    if (!entry.name.startsWith('__next.')) {
      collectAliases(child, aliases);
      continue;
    }
    if (!hasRoute) continue;

    // Next's router requests dotted filenames, but affected Windows exports
    // can leave those segments in directories. See vercel/next.js#85374.
    for (const source of collectSegments(child)) {
      const destination = join(directory, relative(directory, source).split(sep).join('.'));
      const key = process.platform === 'win32' ? destination.toLowerCase() : destination;
      const previous = aliases.get(key);
      if (previous) throw Error(`RSC alias collision: ${previous.source} and ${source} map to ${destination}`);
      aliases.set(key, { source, destination });
    }
  }
}

if (!lstatSync(join(output, 'index.html'), { throwIfNoEntry: false })?.isFile()) {
  throw Error(`Missing Next static export at ${output}`);
}

const aliases = new Map();
collectAliases(output, aliases);
const pending = [];
for (const { source, destination } of aliases.values()) {
  const content = readFileSync(source);
  const existing = lstatSync(destination, { throwIfNoEntry: false });
  if (!existing) {
    pending.push({ destination, content });
  } else if (!existing.isFile() || !readFileSync(destination).equals(content)) {
    throw Error(`RSC alias collision: ${destination} does not match ${source}`);
  }
}

for (const { destination, content } of pending) {
  writeFileSync(destination, content, { flag: 'wx' });
}
console.log(`Static RSC aliases: ${pending.length} created, ${aliases.size - pending.length} already current.`);
