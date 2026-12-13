import fs from 'node:fs';
import path from 'node:path';

const bundleFile = process.argv[2] || 'part2a.txt';
const raw = fs.readFileSync(bundleFile, 'utf8').replace(/\r\n/g, '\n');
const parts = raw.split(/^===FILE:\s*(.+)$/gm);

for (let i = 1; i < parts.length; i += 2) {
  const filePath = parts[i].trim();
  const content = (parts[i + 1] || '').replace(/^\n/, '').replace(/\n+$/, '\n');
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Created:', filePath);
}