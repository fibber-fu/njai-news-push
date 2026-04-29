import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');

// The problem: worldChina at line 621 has 2-space indent but should have 4-space indent
// worldChina starts with "worldChina": { and ends around line 1022
// We need to add 2 spaces to just the opening line, not the content

const lines = content.split('\n');

// Find worldChina opening line
let worldChinaLine = -1;
for (let i = 618; i <= 625 && i < lines.length; i++) {
  if (lines[i].includes('"worldChina": {')) {
    worldChinaLine = i;
    break;
  }
}

if (worldChinaLine === -1) {
  console.log("Could not find worldChina opening");
  process.exit(1);
}

console.log(`worldChina opens at line ${worldChinaLine + 1}`);
console.log(`Current: "${lines[worldChinaLine]}"`);

// Fix: add 2 spaces to just this line
lines[worldChinaLine] = '    ' + lines[worldChinaLine].trim();
console.log(`Fixed: "${lines[worldChinaLine]}"`);

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('File saved');
