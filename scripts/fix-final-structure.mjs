import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

console.log(`Total lines before: ${lines.length}`);

// Find lines 2785-2788 which have extra closings and remove them
// Line 2784 should be "  ]," (closing items array)
// After that we need:
//   "  }," (closes businessTech)
//   "}" (closes feeds)

// Current state (from my earlier output):
// 2784: "  ],"
// 2785: "  }"  <- EXTRA
// 2786: "  }," <- EXTRA
// 2787: "  }"  <- EXTRA
// 2788: "  }," <- EXTRA
// 2789: "  \"collections\": {"

// Replace lines 2785-2788 with the correct two lines
const newLines = [
  '  },',  // closes businessTech
  '}',     // closes feeds
];

// Remove lines 2785-2788 (0-indexed: 2784-2787) and insert newLines
lines.splice(2784, 4, ...newLines);

console.log(`Total lines after: ${lines.length}`);
console.log('Lines 2782-2790 now:');
for (let i = 2781; i <= 2790 && i < lines.length; i++) {
  console.log(`  ${i+1}: "${lines[i]}"`);
}

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('\nFile saved');
