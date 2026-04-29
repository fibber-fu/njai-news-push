import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

console.log(`Total lines: ${lines.length}`);

// Find worldChina opening (should be around line 621)
let worldChinaStart = -1;
for (let i = 618; i <= 625 && i < lines.length; i++) {
  if (lines[i].includes('"worldChina": {')) {
    worldChinaStart = i;
    break;
  }
}

if (worldChinaStart === -1) {
  console.log("Could not find worldChina start");
  process.exit(1);
}
console.log(`worldChina starts at line ${worldChinaStart + 1}`);

// The problem: line 621 has 6 spaces but should have 4
// Lines 622-1022 have extra 2 spaces from previous incorrect fix
// Solution: remove 2 spaces from lines 621-1022

// First, let's find worldChina end by counting braces
let braceCount = 0;
let worldChinaEnd = -1;

for (let i = worldChinaStart; i < lines.length; i++) {
  const line = lines[i];
  for (const char of line) {
    if (char === '{') braceCount++;
    else if (char === '}') braceCount--;
  }
  if (braceCount === 0 && i > worldChinaStart) {
    worldChinaEnd = i;
    break;
  }
}

if (worldChinaEnd === -1) {
  console.log("Could not find worldChina end");
  process.exit(1);
}
console.log(`worldChina ends at line ${worldChinaEnd + 1}`);

// Fix: remove 2 spaces from lines worldChinaStart to worldChinaEnd
for (let i = worldChinaStart; i <= worldChinaEnd; i++) {
  if (lines[i].startsWith('      ')) { // 6 spaces
    lines[i] = lines[i].substring(2); // remove 2 spaces
  } else if (lines[i].startsWith('    ')) { // 4 spaces  
    lines[i] = lines[i].substring(2); // remove 2 spaces
  }
}

console.log(`Fixed indentation for worldChina section (lines ${worldChinaStart + 1}-${worldChinaEnd + 1})`);

// Verify the fix
console.log(`Line ${worldChinaStart + 1}: "${lines[worldChinaStart]}"`);
console.log(`Line ${worldChinaStart + 2}: "${lines[worldChinaStart + 1]}"`);

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('File saved');
