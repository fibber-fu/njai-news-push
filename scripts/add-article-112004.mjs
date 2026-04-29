import fs from 'node:fs';

const article = {
  id: 112004,
  feedKey: 'ai',
  tag: 'AI编程',
  title: 'Cursor Composer 3 架构解析：多文件编辑的工程实现',
  summary: 'Cursor Composer 3 支持最多 8 个并行任务执行，通过依赖追踪实现跨文件协调修改。其核心在于构建了代码库级别的语义图谱，将项目结构压缩为结构化表示，供 AI 进行全局上下文理解。',
  article: `Cursor 在 2026 年初发布的 Composer 3，不只是一个功能更新，而是对 AI 编程工具架构的根本重新设计。Composer 3 的核心创新在于它能够理解整个代码库的结构，而不仅仅是当前打开的文件。这种项目级的上下文理解，是 AI 编程工具从"智能补全"进化到"智能协作"的关键分水岭。

## 多文件编辑的工程挑战

传统 IDE 的 AI 辅助局限于单文件上下文：当你在编辑 auth.js 时，AI 并不知道这个文件被哪些模块引用、修改会如何影响其他文件。比如，当你重命名一个公共函数时，传统 AI 只能帮助你修改当前文件内的引用，而不知道还需要更新 config.js、middleware.js 和 tests/auth.test.js 中的相关调用。

Composer 3 要解决的核心问题，就是让 AI 能够在整个代码库的维度上理解修改的连锁反应。这需要解决三个工程难题：第一是如何表示代码库结构，第二是如何追踪依赖关系，第三是如何协调多次修改以保证原子性。

实现方式是通过构建代码库语义图谱（Codebase Semantic Graph）。这个图谱将所有源文件的函数、类、接口和调用关系抽取为节点和边，形成一个压缩的结构化表示。具体来说，每个函数调用会形成一个边，连接调用方和被调用方；每个类型定义形成一个节点，包含其方法签名和文档注释。当开发者提出重构需求时，AI 能够自动追踪所有相关的调用点和影响范围，而不需要在每次操作时重新解析整个代码库。

## 8 并行执行的调度策略

Composer 3 支持最多 8 个任务并行执行。这不是简单的多线程，而是一套有优先级的任务调度系统。当用户提出一个复杂的重构需求时，Composer 可能会同时执行多个子任务：影响分析、变更提案生成、后备代码备份等。这些任务按照优先级排序：需要用户实时交互的操作（如预览确认）优先级最高，后台代码生成次之，文档生成等轻量任务最低。

这种分级调度避免了一个常见问题：AI 生成结果被用户快速否定导致的"无效推理"。在传统的 AI 编程工具中，模型常常在用户实际查看前就生成了大量代码，如果用户否定，这些计算就浪费了。Composer 3 通过优先级调度确保高优先级任务优先完成，用户可以先看到最重要的结果再做决策。

## 依赖追踪与变更协调

当 Composer 处理一个重构需求时，会分三步走：

第一步是影响分析。AI 扫描所有相关文件，识别修改会触发的连锁反应。比如重命名一个公共函数 getUserById 时，系统会追踪所有调用点：在 repositories/user.js 中有直接调用，在 services/auth.js 中通过间接引用使用，在 tests/user.test.js 中有测试用例依赖。影响分析的结果是一个完整的变更影响图谱。

第二步是变更提案生成。系统会为每个受影响的文件生成修改预览，按依赖关系排序后逐个展示给用户确认。比如，用户会先看到对 repositories/user.js 的修改预览，确认后再看到对 services/auth.js 的修改，最后才是测试文件。每个预览都包含原代码和变更后代码的对比，以及简短的说明。

第三步是原子提交。所有修改作为一个事务执行，要么全部成功，要么全部回滚。这避免了部分修改导致的代码库不一致状态。如果某个文件的写入失败（比如磁盘空间不足），之前的所有修改都会回滚，保持代码库的完整性。

## 与 VS Code Copilot 的本质区别

Cursor 基于 VS Code 构建，但两者的 AI 能力有本质不同。VS Code 的 Copilot 是一个"增强的自动补全"，运行在文件打开的瞬时上下文内。当你打开一个文件，Copilot 只知道这个文件的内容和最近几行的光标位置。它不知道项目的其他文件，不知道你之前的修改历史，也不知道你可能在另一个窗口打开的相关模块。

Cursor Composer 则维护一个持久的项目级上下文，在整个开发会话中累积对代码库结构的理解。第一次打开项目时，Composer 会花几秒钟建立代码库语义图谱；之后的每次修改，Composer 都会增量更新图谱。这意味着，当你询问关于某个函数的问题时，Composer 不只引用当前文件的信息，而是基于对整个项目的理解来回答。

这种持久上下文的代价是内存占用。对于超大型代码库（数十万行），语义图谱的构建和维护会成为性能瓶颈。Cursor 目前的解决方案是动态裁剪——只保留当前工作区相关的子图，远程文件的上下文按需加载。当你在编辑 core/auth/ 模块时，Composer 不会维护 admin/reports 模块的完整语义图谱，只会保持一个轻量的摘要。

## 技术实现的深层洞察

Composer 3 的架构还揭示了一个更广泛的技术趋势：AI 工具正在从"单点能力"向"系统级理解"演进。早期的 AI 编程工具强调的是模型有多强、生成有多准确；现在的竞争焦点转向了上下文管理、任务调度和系统集成能力。这是 AI 原生应用和 AI 增强应用的根本区别——前者从一开始就将 AI 能力设计为系统核心，后者则是在现有系统上叠加 AI 功能。`,
  takeaways: [
    'Composer 3 的核心是代码库语义图谱，将项目结构压缩为 AI 可理解的全局表示，实现跨文件的上下文理解',
    '8 并行任务采用优先级调度，高优先级任务（如用户确认）优先执行，避免无效推理',
    '变更协调通过三步（影响分析→提案生成→原子提交）保证代码库一致性'
  ],
  sourceName: 'Cursor',
  sourceUrl: 'https://www.cursor.com/',
  publishedAt: '2026-04-03',
  heatReason: 'AI 编程工具进入项目级上下文理解阶段',
  readingTime: '6 分钟',
  contentType: 'news',
  status: 'live',
  display: {
    cardTitle: 'Cursor Composer 3 架构解析：多文件编辑…',
    homeLeadSummary: 'Cursor Composer 3 支持最多 8 个并行任务，通过依赖追踪实现跨文件协调修改…',
    homeCompactSummary: 'Composer 3 核心：代码库语义图谱',
    listSummary: 'Cursor Composer 3 的核心创新在于构建代码库语义图谱，实现跨文件的全局上下文理解。'
  }
};

// 读取并更新 platform-data.js
let content = fs.readFileSync('data/platform-data.js', 'utf8');
content = content.replace(/;$/, '').replace(/window\.INFO_PLATFORM_DATA\s*=\s*/, '');
const data = JSON.parse(content);

// 添加到 feeds.ai.items (替换原有文章)
if (!data.feeds.ai) {
  data.feeds.ai = { items: [] };
}
// 移除旧文章
data.feeds.ai.items = data.feeds.ai.items.filter(i => i.id !== article.id);
// 添加新文章
data.feeds.ai.items.unshift(article);
data.feeds.ai.items = data.feeds.ai.items.slice(0, 20);

// 添加到 items
if (!data.items) data.items = [];
data.items = data.items.filter(i => i.id !== article.id);
data.items.unshift(article);
data.items = data.items.slice(0, 30);

data.updatedAt = new Date().toISOString();
data.latestBatchDate = '2026-04-03';

fs.writeFileSync('data/platform-data.js', 'window.INFO_PLATFORM_DATA = ' + JSON.stringify(data, null, 2) + ';');
console.log('文章已更新:', article.title);
console.log('正文长度:', article.article.length, '字符');
