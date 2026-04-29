import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

console.log(`Total lines: ${lines.length}`);

// Find worldChina at line 621 (0-indexed 620) - it has 2-space indent but should have 4-space
// We need to add 2 spaces to each line of worldChina content until it closes

// worldChina starts at line 621 (1-indexed), find it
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

// Find where worldChina closes - it should close with "    }," around line 2026
// worldChina items array closes with "      ]" then worldChina closes with "    },"
// We need to find the line where worldChina object itself closes (not items array)
let worldChinaEnd = -1;
let depth = 0;
let inWorldChina = false;

for (let i = worldChinaStart; i < lines.length; i++) {
  const line = lines[i];
  
  // Start counting braces from worldChina opening
  for (const char of line) {
    if (char === '{') {
      if (!inWorldChina && i === worldChinaStart) {
        inWorldChina = true;
      }
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0 && inWorldChina) {
        worldChinaEnd = i;
        break;
      }
    }
  }
  if (worldChinaEnd !== -1) break;
}

if (worldChinaEnd === -1) {
  console.log("Could not find worldChina end");
  process.exit(1);
}
console.log(`worldChina ends at line ${worldChinaEnd + 1}`);
console.log(`Lines to fix: ${worldChinaEnd - worldChinaStart + 1}`);

// Add 2 spaces of indent to each line from worldChinaStart to worldChinaEnd
for (let i = worldChinaStart; i <= worldChinaEnd; i++) {
  lines[i] = '  ' + lines[i];
}

console.log(`Fixed indentation for worldChina section`);

// Now we need to check if feeds is properly closed
// Find where feeds should close (before collections)
let collectionsLine = -1;
for (let i = worldChinaEnd + 1; i < lines.length && i < worldChinaEnd + 100; i++) {
  if (lines[i].includes('"collections": {')) {
    collectionsLine = i;
    break;
  }
}

if (collectionsLine === -1) {
  console.log("Could not find collections");
  process.exit(1);
}
console.log(`collections at line ${collectionsLine + 1}`);

// Check what's between worldChinaEnd and collectionsLine
console.log(`\nLines between worldChina end and collections:`);
for (let i = worldChinaEnd + 1; i <= Math.min(worldChinaEnd + 10, collectionsLine); i++) {
  console.log(`  ${i + 1}: ${lines[i].substring(0, 80)}`);
}

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('\nFile saved');
