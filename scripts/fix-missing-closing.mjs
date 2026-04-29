import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

console.log(`Total lines: ${lines.length}`);

// Find line 2784 which has "  ]," and should be followed by "  }," for businessTech
// and then "}" for feeds

let insertAfterLine = -1;
for (let i = 2775; i < 2790 && i < lines.length; i++) {
  if (lines[i].trim() === '],') {
    insertAfterLine = i;
    console.log(`Found "  ]," at line ${i + 1}: "${lines[i]}"`);
    break;
  }
}

if (insertAfterLine === -1) {
  console.log("Could not find closing ], for items array");
  process.exit(1);
}

// Check what's on the next line
console.log(`Next line ${insertAfterLine + 2}: "${lines[insertAfterLine + 1]}"`);

// We need to insert:
// After line 2784 (],): insert "  }," (closes businessTech)
// Then we also need to check if feeds closes properly

// Actually, let me check what should come after businessTech.items
// feeds closes with "}" so after businessTech's "}," we need "}"

// Insert "  }," after line 2784
lines.splice(insertAfterLine + 1, 0, '  },');
console.log(`Inserted "  }," after line ${insertAfterLine + 1}`);

// Now find the new line with "]," and insert "}" after it for feeds closing
let newInsertLine = -1;
for (let i = insertAfterLine; i < insertAfterLine + 10 && i < lines.length; i++) {
  if (lines[i].trim() === '],') {
    newInsertLine = i;
    break;
  }
}

if (newInsertLine !== -1) {
  console.log(`Found second "]," at line ${newInsertLine + 1}`);
  // This should be the feeds closing bracket - insert "}" after it
  lines.splice(newInsertLine + 1, 0, '  }');
  console.log(`Inserted "}" after line ${newInsertLine + 1}`);
}

console.log(`\nNew total lines: ${lines.length}`);
console.log(`Lines around insertion:`);
for (let i = insertAfterLine; i <= insertAfterLine + 6 && i < lines.length; i++) {
  console.log(`  ${i + 1}: "${lines[i]}"`);
}

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('\nFile saved');
