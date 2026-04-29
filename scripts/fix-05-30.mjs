import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');

// First, let's find where the AI items section should be and check the structure
// We need to find "ai" section and fix it

// The AI section should look like:
// "ai": {
//   "key": "ai",
//   "label": "AI",
//   "description": "...",
//   "itemCount": 5,
//   "articleRange": {...},
//   "searchPlans": [...],
//   "items": [
//     { id: 611032, ... },
//     { id: 611033, ... },
//     ...
//   ]
// },

// Let's check if there's a properly closed "ai" section and if not, fix it
// Also check the "news" section

// Find the "ai" section
const aiStart = content.indexOf('"ai": {');
if (aiStart === -1) {
  console.log("Cannot find ai section start");
} else {
  console.log("Found ai section at position:", aiStart);
}

// Find where worldChina starts (after ai)
const worldChinaStart = content.indexOf('"worldChina": {');
if (worldChinaStart === -1) {
  console.log("Cannot find worldChina section");
} else {
  console.log("Found worldChina at position:", worldChinaStart);
}

// Let me look at the raw content around the issue areas
// First let's see what the ai section looks like from our insertion point
const aroundAiIssue = content.substring(aiStart, aiStart + 2000);
console.log("\n=== Around AI section (first 2000 chars) ===");
console.log(aroundAiIssue.substring(0, 1000));

writeFileSync(filePath, content, 'utf-8');
console.log("\nFile analyzed");