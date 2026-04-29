import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');

// Find position of 411011 article title
const idx = content.indexOf("'id': 411011");
// Find where its article ends
const afterId = content.substring(idx);
const articleEndIdx = afterId.indexOf("'takeaways'");

// The exact ending text
const oldEnding = afterId.substring(articleEndIdx - 100, articleEndIdx);
console.log('Found ending:', JSON.stringify(oldEnding));

// Replace
const newEnding = '其持续向好表明社会各界对经济前景的信心正在稳步修复。分区域来看，京津冀、长三角、珠三角三大城市群的人员流动量位居前列，这三大经济核心区的互联互通需求持续旺盛。与此同时，成渝地区双城经济圈、武汉都市圈等中西部地区的人员流动增速明显加快，显示出区域协调发展战略正在逐步显效。清明出行数据不仅是消费复苏的晴雨表，更是观察中国区域经济发展格局变化的重要窗口。' + "',\n      ";

const newContent = afterId.substring(0, articleEndIdx - 100) + newEnding + afterId.substring(articleEndIdx);

const finalContent = content.substring(0, idx) + newContent;

writeFileSync(filePath, finalContent, 'utf-8');
console.log('Done');