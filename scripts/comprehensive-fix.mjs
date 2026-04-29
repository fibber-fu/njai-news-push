import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');
let lines = content.split('\n');

console.log(`Starting comprehensive fix. Lines: ${lines.length}`);

// Issue 1: The indentation around worldChina at line 621 is wrong
// worldChina should be inside feeds at 4-space indent, but has 2-space
// Lines 622+ also have wrong indentation

// Issue 2: Extra closing braces at lines 2785-2788

// Let's fix Issue 2 first - remove extra lines around collections start
// Current around 2784-2790:
// 2784: "  ],"
// 2785: "  },"  <- extra (closes businessTech before its time?)
// 2786: "}"      <- extra (should not exist here)
// 2787: "  },"  <- extra
// 2788: "  }"   <- extra  
// 2789: "  \"collections\": {"

// The correct structure should be:
// 2784: "  ],"
// 2785: "  },"  <- closes businessTech
// 2786: "}"      <- closes feeds
// 2787: "  \"collections\": {"

// Check if lines 2785-2788 have the wrong pattern
const line2785 = lines[2784]; // 0-indexed
const line2786 = lines[2785];
const line2787 = lines[2786];
const line2788 = lines[2787];

console.log('Lines 2784-2788 before fix:');
for (let i = 2784; i <= 2788; i++) {
  console.log(`  ${i+1}: "${lines[i]}"`);
}

// If lines 2785-2788 are extra insertions, we need to fix them
// The pattern should be: "  ],", "  },", "}", "collections: {"

if (lines[2785] && lines[2785].trim() === '},' && 
    lines[2786] && lines[2786].trim() === '}' &&
    lines[2787] && lines[2787].trim() === '},') {
  // These are extra - remove lines 2786-2788 (0-indexed 2785-2787)
  // Keep lines 2784, 2785 (now index 2784, 2785 after removal)
  // and insert the correct "}" after "  },"
  console.log('Found extra lines, fixing...');
  lines.splice(2786, 2); // Remove lines 2787 and 2788 (0-indexed)
}

console.log('\nLines 2784-2790 after first fix:');
for (let i = 2784; i <= Math.min(2789, lines.length); i++) {
  console.log(`  ${i+1}: "${lines[i]}"`);
}

// Issue 1: Fix worldChina indentation
// Find worldChina start
let worldChinaStart = -1;
for (let i = 618; i <= 625 && i < lines.length; i++) {
  if (lines[i].includes('"worldChina": {')) {
    worldChinaStart = i;
    break;
  }
}

if (worldChinaStart !== -1) {
  console.log(`\nFound worldChina at line ${worldChinaStart + 1}`);
  
  // worldChina starts at 2-space indent but should be 4-space
  // Its content starts at 2-space for "key" but should be 4-space, etc.
  // The issue is all indentation inside worldChina is shifted
  
  // We need to:
  // 1. Add 2 spaces to worldChina opening line
  // 2. Fix content indentation (currently starts with 2-space, should be 4-space inside)
  
  // Current line 621: "  \"worldChina\": {" (2 spaces)
  // Should be: "    \"worldChina\": {" (4 spaces)
  
  if (lines[worldChinaStart].startsWith('  "worldChina"')) {
    lines[worldChinaStart] = '    ' + lines[worldChinaStart].trimStart();
    console.log('Fixed worldChina opening indent');
  }
  
  // Now fix content lines - they have 2-space but should be 4-space for first level inside worldChina
  // Find where worldChina ends
  let depth = 0;
  let worldChinaEnd = -1;
  
  for (let i = worldChinaStart; i < lines.length && i < worldChinaStart + 500; i++) {
    const line = lines[i];
    for (const c of line) {
      if (c === '{') depth++;
      if (c === '}') depth--;
    }
    if (depth === 0 && i > worldChinaStart) {
      worldChinaEnd = i;
      break;
    }
  }
  
  console.log(`WorldChina spans lines ${worldChinaStart + 1} to ${worldChinaEnd + 1}`);
  
  // Fix indentation for lines worldChinaStart+1 to worldChinaEnd
  // Current: 2-space for first level, 4-space for second, etc.
  // Should be: 4-space for first level, 6-space for second, etc.
  for (let i = worldChinaStart + 1; i <= worldChinaEnd; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    
    // Count leading spaces and fix
    const leadingSpaces = line.search(/\S/);
    if (leadingSpaces >= 2) {
      // Add 2 more spaces
      lines[i] = '  ' + line;
    }
  }
  
  console.log('Fixed worldChina content indentation');
}

console.log('\nFinal lines 621-625:');
for (let i = 620; i <= 625 && i < lines.length; i++) {
  console.log(`  ${i+1}: "${lines[i]}"`);
}

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('\nFile saved');
