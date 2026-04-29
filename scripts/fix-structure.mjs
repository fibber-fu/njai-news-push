import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

// Current state around 2784:
// 2784: "  ],"
// 2785: "  }"
// 2786: "  },"
// 2787: "  "collections": {"
// Should be:
// 2784: "  ],"
// 2785: "  },"   <- businessTech closing
// 2786: "}"       <- feeds closing  
// 2787: "  "collections": {"

// First, remove lines 2785 and 2786 (the wrong insertions)
if (lines[2784].trim() === '],' && lines[2785].trim() === '}' && lines[2786].trim() === '},') {
  lines.splice(2785, 2); // Remove lines 2785 and 2786 (0-indexed)
  console.log("Removed wrong insertions");
}

// Now check what's at line 2784 (should still be "],")
console.log(`Line 2785 now: "${lines[2784]}"`);

// Insert "  }," after "  ],"
lines.splice(2785, 0, '  },');
console.log("Inserted businessTech closing");

// Now find the new position of "}," and insert "}" after it
for (let i = 2784; i < 2795 && i < lines.length; i++) {
  if (lines[i].trim() === '},') {
    console.log(`Found "}," at line ${i + 1}`);
    lines.splice(i + 1, 0, '  }');
    console.log("Inserted feeds closing");
    break;
  }
}

console.log('\nFinal structure around collections:');
for (let i = 2783; i <= 2790 && i < lines.length; i++) {
  console.log(`  ${i + 1}: "${lines[i]}"`);
}

content = lines.join('\n');
writeFileSync(filePath, content, 'utf-8');
console.log('\nFile saved');
