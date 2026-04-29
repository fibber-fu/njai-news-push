import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');

const lines = content.split('\n');
console.log(`Total lines: ${lines.length}`);

// The corruption is:
// - Line 618 (0-indexed 617): ] closes ai.items
// - Line 619 (0-indexed 618): }, closes feeds.ai
// - Lines 621-749 (0-indexed 620-748): CORRUPTED worldChina block with AI content
// - Line 750 (0-indexed 749): real worldChina starts

// Find the corrupted "worldChina" block that starts after line 619
let corruptedStart = -1;
for (let i = 618; i <= 625 && i < lines.length; i++) {
  if (lines[i].includes('"worldChina": {')) {
    corruptedStart = i;
    break;
  }
}

if (corruptedStart === -1) {
  console.log("ERROR: Could not find corrupted worldChina start");
  process.exit(1);
}
console.log(`Corrupted worldChina starts at line ${corruptedStart + 1}`);

// Find the real worldChina (with proper structure) that starts around line 750
let realWorldChina = -1;
for (let i = 745; i <= 755 && i < lines.length; i++) {
  if (lines[i].includes('"worldChina": {')) {
    realWorldChina = i;
    break;
  }
}

if (realWorldChina === -1) {
  console.log("ERROR: Could not find real worldChina");
  process.exit(1);
}
console.log(`Real worldChina at line ${realWorldChina + 1}`);

const corruptedEnd = realWorldChina - 1;
console.log(`Corrupted section: lines ${corruptedStart + 1} to ${corruptedEnd + 1} (${corruptedEnd - corruptedStart + 1} lines)`);

// Show corrupted content
console.log('\nCorrupted content preview:');
for (let i = corruptedStart; i <= Math.min(corruptedStart + 3, corruptedEnd); i++) {
  console.log(`  ${i + 1}: ${lines[i].substring(0, 100)}`);
}
console.log('  ...');
for (let i = Math.max(corruptedStart + 8, corruptedEnd - 2); i <= corruptedEnd; i++) {
  console.log(`  ${i + 1}: ${lines[i].substring(0, 100)}`);
}

// Remove corrupted lines
lines.splice(corruptedStart, corruptedEnd - corruptedStart + 1);

console.log(`\nAfter removal: ${lines.length} lines`);

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('File saved successfully');
