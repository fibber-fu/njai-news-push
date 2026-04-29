import fs from "node:fs";
import vm from "node:vm";

const files = [
  "/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js",
  "/Users/fuborui1/Desktop/ai-news-morning/ai-insights/data/platform-data.js",
];

function loadPlatform(file) {
  const source = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox);
  return sandbox.window.INFO_PLATFORM_DATA;
}

function compactLength(text) {
  return String(text || "").replace(/\s+/g, "").length;
}

function createItem(item) {
  const article = String(item.article || "").trim();
  const length = compactLength(article);
  if (length < 1000) {
    throw new Error(`Article too short for ${item.title}: ${length}`);
  }
  return {
    contentType: "news",
    status: "live",
    readingTime: item.readingTime || "5 分钟",
    takeaways: Array.isArray(item.takeaways) ? item.takeaways.slice(0, 3) : [],
    ...item,
    article,
  };
}

const aiItems = [
  createItem({
    id: 110901,
    feedKey: "ai",
    tag: "AI",
    title: "Cursor 把 Composer 2 推到默认位",
    summary:
      "Cursor 在 2026 年 3 月 19 日上线 Composer 2，并把更快版本设成默认体验。这不只是一次模型升级，而是代码编辑器开始把“自研模型 + 代理工作流 + 计费体系”捆成一个完整产品。",
    sourceName: "Cursor",
    sourceUrl: "https://cursor.com/changelog/composer-2",
    publishedAt: "2026-03-19",
    heatReason: "代码代理竞争正在从“接谁家的模型”转向“谁把模型、IDE 和工作流做成一体化产品”。",
    article: `Cursor 在 2026 年 3 月 19 日的 changelog 里正式放出了 Composer 2。官方给出的关键信息并不复杂：这是 Cursor 新一代自研代码模型，目标是把高难度编码任务上的表现继续往前推；同时还配套提供了一个更快的默认版本 Composer 2 Fast，并且把价格结构一起摆到了台前。对普通用户来说，这像是一次产品更新；但对 AI 编程赛道来说，它更像是一个信号，说明编辑器厂商不再满足于只做“模型分发器”，而是开始围绕自己的工作流去做模型本身。

官方页面里最值得注意的有两件事。第一，Composer 2 被明确描述为面向 challenging coding tasks 的前沿级编码能力，而不是一个只是补全代码的小升级。第二，Cursor 把标准版和快速版的价格都公开了：标准版是每百万输入 0.50 美元、每百万输出 2.50 美元；快速版则是每百万输入 1.50 美元、每百万输出 7.50 美元，并被直接设置成默认体验。把速度版放成默认，本质上是在告诉用户，Cursor 认为真正决定编程代理手感的，不只是基准分数，还有回合速度、交互稳定性和连续修改时的成本结构。

这件事为什么重要？因为过去一年里，代码助手赛道的竞争大多围绕外部大模型展开，谁接了更强的 Claude、GPT、Gemini，谁就更容易获得用户关注。但一旦产品进入更深的代理式使用阶段，单纯“接入一个强模型”就不够了。编辑器需要知道什么时候该规划、什么时候该快速改、什么时候该停下来等待用户确认，还要把 token 成本、延迟和结果质量平衡好。Composer 2 的意义就在这里：Cursor 试图把这些系统层的权衡收回到自己手里。

从产品策略上看，Composer 2 也说明 AI 编程工具开始进入“内生模型”阶段。自研模型不一定在所有通用任务上最强，但它可以围绕 IDE 的真实高频场景进行专项优化，比如多文件修改、补丁应用、上下文裁剪、工具调用顺序，以及用户在数十次连续追问中的体验波动。只要这些场景里能稳定胜出，用户并不会特别在意它是不是学术排行榜第一。相反，谁能把默认体验调得更顺、价格解释得更清楚、响应速度更可预期，谁就更可能在日常开发里留下来。

对企业来说，这也是一个预算和治理问题。越来越多团队发现，代码代理真正花钱的地方不是“偶尔问几个问题”，而是它进入日常开发之后，持续跑补全、改文件、测代码、写说明文档的总量。Cursor 这次把标准版和 Fast 版的价格直接写出来，其实是在提前把企业采购会关心的事情摆上台面：不同强度的工作流应该怎么配模型、哪些回合适合用低成本版本、哪些关键任务值得用更快更贵的默认档。

放到更大的行业里看，Composer 2 代表的是一条很清楚的趋势：代码编辑器、代理框架和模型厂商正在加速重叠。用户未来很可能不会再把“模型能力”和“IDE 体验”当成两件事来看，而是把它们看成一个整体系统。如果一个产品能在规划、执行、修改、回滚和解释之间切换得足够顺畅，它就能吃掉过去分别属于编辑器插件、代码助手和部分外包脚本的工作。

普通开发者可以重点观察三件事。第一，Composer 2 之后，Cursor 会不会继续把更多默认任务切到自研模型上；第二，价格下降能不能换来更高频的日常使用，而不是只在大任务时才开；第三，其他 IDE 和代理产品会不会跟进，把“自己的模型”做成默认选项。如果这些都发生，AI 编程就会从“调用外部最强模型”正式进入“产品自己定义工作流和成本曲线”的阶段。`,
    takeaways: [
      "Composer 2 标志着 Cursor 开始把自研模型推进到核心默认工作流。",
      "更快版本被设为默认，说明延迟和稳定性已经和能力同等重要。",
      "AI 编程竞争正在从模型接入转向“编辑器 + 模型 + 代理流程”的系统战。",
    ],
  }),
  createItem({
    id: 110902,
    feedKey: "ai",
    tag: "AI",
    title: "Anthropic 把 Claude Marketplace 做成采购入口",
    summary:
      "Anthropic 在 2026 年 3 月把 Claude Marketplace 推向企业客户，允许已有 Anthropic 预算直接购买合作伙伴工具。它的重点不是“多一个应用商店”，而是把 AI 采购、集成和预算归口到同一张单子里。",
    sourceName: "Anthropic",
    sourceUrl: "https://claude.com/platform/claude-marketplace",
    publishedAt: "2026-03-07",
    heatReason: "企业 AI 平台竞争正在从模型 API 走向“预算入口、采购入口和生态入口”的三位一体。",
    article: `Anthropic 在 2026 年 3 月把 Claude Marketplace 推给企业客户，这件事表面上看像是“Claude 也开始做 marketplace 了”，但真正值得关注的不是商店这个形式，而是它把企业买 AI 的路径改了。根据 Claude Marketplace 页面和同期报道，Anthropic 的做法是允许已经承诺 Anthropic 消费额度的企业，把一部分预算直接用于购买基于 Claude 构建的第三方工具与解决方案。换句话说，Anthropic 想做的并不是给用户多一个逛插件的地方，而是把模型预算、工具采购和合作伙伴生态尽量塞进同一个合同和一个账户体系里。

这类设计对企业来说非常现实。很多公司今天卡住 AI 推进的原因，已经不是“模型够不够强”，而是采购流程太碎。模型在一个合同里，安全审查在另一个流程里，第三方工具又要重新走一遍法务和预算审批，结果就是业务部门明明想上，推进节奏却被采购和治理链条拖慢。Claude Marketplace 的要点就在于，它试图让企业沿着已有的 Anthropic 消费承诺继续往前走，把本来要重新立项的一部分支出收拢为对现有预算的再分配。

这会直接改变 AI 工具公司的获客方式。过去很多创业公司必须分别去说服技术负责人、业务负责人和采购部门；如果平台方能把预算入口统一起来，那么这些工具厂商就更容易借道平台进入大客户。对 Anthropic 来说，这种模式还有第二层价值：一旦合作伙伴的收入和留存开始依附在 Claude 的预算池上，Claude 本身就不只是一个模型接口，而会变成企业内部更深的一层基础设施。

从竞争格局看，这也是企业 AI 平台化的一步。谁控制了预算入口，谁就更有机会控制工具分发和日后治理。企业不会长期维护十几套彼此孤立的 AI 采购体系，他们更可能选择一个已经过审、已接入身份权限、能对账、能统一看支出的主平台。Anthropic 用 Marketplace 做的，就是把 Claude 从“我有一个好模型”继续往前推成“你可以在这里统筹一批 Claude 生态工具”的平台。

值得注意的是，这种平台化路线和消费级应用商店并不一样。企业并不最看重上架数量，而更看重采购是否更顺、责任边界是否更清晰、预算是否更可控。因此，Claude Marketplace 的价值不在于马上堆多少工具，而在于它是否能让已有 Anthropic 客户更容易把具体业务场景接上去，比如文档审查、法务工作流、代码协作和行业化分析。只要这些场景可以借预算复用和统一采购被打通，Marketplace 就会变成企业续费和扩大承诺额度的杠杆。

对使用者来说，这还意味着一个认知变化：未来企业选模型时，可能不再只问“哪个模型更强”，而会问“哪个平台更容易落地一整套工作”。模型能力是起点，但如果一个平台能同时给你预算入口、合作伙伴工具、治理控制和分发能力，它就更容易被当成企业级 AI 的主入口。Anthropic 这一步，明显是在往这个位置上靠。

如果后续这个 Marketplace 能持续扩充合作伙伴，并且把企业内部的使用数据、预算情况和治理能力打通，那么 Claude 的竞争对象就不会只是其他聊天模型，而会变成整套企业 AI 平台。对个人用户来说这件事不一定马上有感，但对企业采购、AI 创业公司和平台竞争格局来说，它已经是一个非常明确的方向变化。`,
    takeaways: [
      "Claude Marketplace 的核心是统一企业 AI 预算与采购流程，不只是做“插件商店”。",
      "平台掌握预算入口后，更容易把第三方工具和自身模型生态绑在一起。",
      "企业选 AI 平台的标准，正在从“模型强不强”转向“整套落地体系顺不顺”。",
    ],
  }),
];

const newsItems = [
  createItem({
    id: 210901,
    feedKey: "news",
    tag: "综合新闻",
    title: "美国电网开始要求数据中心学会“让电”",
    summary:
      "据 2026 年 3 月 26 日 Reuters 报道，美国科技行业正被要求在高峰时段主动压缩用电，以缓解 AI 数据中心扩张对电网、价格和公共舆论带来的压力。真正变化不是“电不够”，而是数据中心必须证明自己能配合电网运行。",
    sourceName: "Reuters",
    sourceUrl: "https://mix929.com/2026/03/26/stressed-us-grid-forcing-data-centers-to-get-more-flexible/",
    publishedAt: "2026-03-26",
    heatReason: "AI 基础设施竞争正在碰到真实世界的电力约束，数据中心不再只是买服务器，还要学会参与电网治理。",
    article: `3 月 26 日的 Reuters 报道把美国 AI 基础设施眼下最现实的一层压力讲得很直接：科技公司为了扩建数据中心，需要的不只是更多 GPU 和更多土地，还需要向公用事业公司、监管方和公众证明，这些新负荷不会把电网推到更脆弱的位置。报道的核心事实是，随着 AI 训练和推理需求不断拉高，越来越多投资方和能源供应商开始接受一个前提，那就是大型数据中心必须具备在高峰时期主动降低用电的能力，也就是电力行业里常说的 demand response。

这件事为什么突然重要？因为过去几年，外界对 AI 数据中心的焦虑主要集中在“它们会不会抢走太多电、把居民和其他企业的电价抬高”。一旦这种担忧变成舆论和政策压力，数据中心项目就不再只是和资本开会，也要和地方公用事业、监管机构、社区利益和电网规划打交道。Reuters 的这篇报道说明，行业内部已经意识到，如果不主动展示灵活性，未来的新项目会更难通过审批，也更容易成为公共争议焦点。

所谓灵活，不只是简单地少用一点电，而是要把负荷调节能力变成设计前提。对数据中心来说，这可能包括把部分计算任务错峰、把某些非关键训练作业延后、在电网压力上升时切换备用能源，或者在合同里提前约定被要求降载时的响应机制。换句话说，数据中心正在从“被动接电的超级用电户”变成“需要参与电网协同的特殊工业负荷”。这会影响它们未来的选址、基础设施投入和商业模型。

从产业角度看，这也意味着 AI 算力竞争开始跨进能源与公用事业领域。谁能够更快拿到电、谁更容易和地方电网达成机制、谁能把柔性用电能力做成标准能力，都会直接影响数据中心投产速度。AI 公司过去讲的是模型、芯片和产品节奏，但进入 2026 年之后，电力和并网条件正逐渐成为同等关键的变量。很多项目未必败在技术上，而可能败在接电周期、用电协议和社区阻力上。

报道之所以值得放进综合新闻，而不是只放商业科技，是因为它折射出一个更大的变化：AI 已经不再只是互联网行业内部的增量玩法，而是在真正碰撞社会基础设施。电网承压、价格担忧、地方审批和备用能源安排，这些都是传统重资产行业的议题。现在它们被 AI 数据中心重新拉回舆论中心，说明 AI 产业正在从软件叙事进入硬约束叙事。

对于普通观察者来说，可以重点看后续三件事。第一，各州和各地公用事业是否会要求大型数据中心普遍参与 demand response；第二，这种要求会不会把没有灵活调度能力的小玩家进一步挤出市场；第三，大厂是否会因此更积极布局自备电源、现场发电和多地负载调度。一旦这些趋势同时发生，AI 基础设施的竞争规则就会被重写。

所以，这条新闻真正的意义不是“又有人担心数据中心太耗电”，而是电力系统已经开始反过来塑造 AI 产业的扩张方式。谁能接受这种约束、并把它变成自身能力的一部分，谁才更可能在下一轮算力竞赛里持续扩张。`,
    takeaways: [
      "美国电网对 AI 数据中心的要求，正在从“能接上电”升级为“能否灵活让电”。",
      "数据中心必须把 demand response 做成设计前提，而不是事后补救。",
      "AI 基础设施竞争已经进入能源和公用事业约束阶段。",
    ],
  }),
];

const worldChinaItems = [
  createItem({
    id: 310901,
    feedKey: "worldChina",
    tag: "世界 / 中国",
    title: "中国在发展论坛上把自己包装成稳定锚",
    summary:
      "Reuters 3 月 24 日报道显示，中国在 2026 年中国发展高层论坛上明显强化了“稳定、可预期、可合作”的对外叙事。它想传达的，不只是经济信心，而是在全球地缘与贸易不确定上升时，中国仍然是一个可对接的中心。",
    sourceName: "Reuters",
    sourceUrl: "https://www.investing.com/news/economy-news/china-positions-itself-as-a-stable-economic-force-amid-global-uncertainty-at-beijing-forum-4576586",
    publishedAt: "2026-03-24",
    heatReason: "这不是一条单纯的会议信息，而是中国在全球不确定期里主动重塑对外经济叙事。",
    article: `Reuters 3 月 24 日关于中国发展高层论坛的报道，最值得读的地方不在会场本身，而在北京试图通过这次论坛对外释放什么信号。报道提到，参加论坛的跨国企业高管感受到的整体基调，比过去几年的同类会议更显得自信。与此前更强调恢复、支持和稳增长的表态不同，这一次中国官方更突出自己在全球动荡中的“可预期性”和“稳定性”，把中国描述成地缘与经济不确定环境下的一块锚。

这个转向背后有很明确的背景。报道提到，全球贸易摩擦、高能源价格和主要大国政策波动正在叠加，企业最怕的不是单一风险，而是规则变化太快、决策难以预期。中国此时把“稳定”作为核心关键词，其实是在回应一种现实需求：跨国公司在重构供应链、重新评估资本投向时，比起一句增长口号，更在意一个经济体能否提供相对一致的政策节奏和合作窗口。

Reuters 报道里还提到一个细节：今年出席论坛的美国企业高管占比更高，包括苹果、麦当劳、礼来、万事达等跨国公司负责人。这说明即使中美关系仍然紧张，跨国企业仍然不愿放弃与中国保持沟通。换句话说，政治层面的摩擦没有消失，但商业层面的接触意愿并没有随之消失，反而因为全球其他不确定性抬升而显得更重要。中国显然也希望借此告诉外界：在大国关系波动期，中国仍然是大型企业不能轻易绕开的市场与生产节点。

更深一层看，这种叙事变化也反映了中国政策重心的切换。报道提到，论坛上传递出的优先项包括技术自立、产业升级和高质量发展。这意味着中国不再只强调短期稳住增长，而是在尝试把“稳定”与中长期产业目标绑定起来。对外表达上，这种组合非常关键：它既安抚资本对短期波动的担忧，也在提醒跨国企业，中国下一阶段真正欢迎的是能嵌入产业升级与技术协作的长期合作。

当然，这种表达并不意味着所有疑虑都被打消。Reuters 也写到，一些与会者认为论坛内容越来越官僚化，吸引力下降。这恰恰说明，中国当前的对外经济叙事虽然更有自信，但仍然面临一个老问题：能否把“稳定”和“开放”的表述真正转成外界可感知的机制、透明度和合作便利。如果做不到，语言层面的稳定很难完全抵消企业对地缘、监管和市场环境的顾虑。

尽管如此，这条新闻依然重要，因为它揭示了中国对外经济沟通的一次显著校准。以前外界理解中国的关键词可能是增长、产能、复苏；现在越来越多的表述在向“稳定、确定性、可合作”靠拢。这说明中国意识到，在全球风险偏好下降的时期，被看成稳定锚本身就是一种竞争力。谁能提供更低的不确定性，谁就更可能吸引企业继续留下来。

后续值得继续观察的是两点。第一，这种稳定叙事会不会在中美高层互动和后续贸易接触中得到更具体的政策回应；第二，跨国企业是否会把这种表态真正转化为投资、采购和供应链安排上的新动作。只有当“稳定”开始体现在企业决策里，这次论坛释放的信号才算真正落地。`,
    takeaways: [
      "中国正在把“稳定与可预期”塑造成新一轮对外经济叙事核心。",
      "美国企业高管继续高比例出席，说明商业接触并未因紧张关系而中断。",
      "真正需要观察的是，这种叙事能否转成企业可感知的长期合作机制。",
    ],
  }),
];

const current = loadPlatform(files[0]);
const next = JSON.parse(JSON.stringify(current));

next.updatedAt = new Date().toISOString();
next.latestBatchDate = "2026-03-26";
next.feeds.ai.items = aiItems;
next.feeds.news.items = newsItems;
next.feeds.worldChina.items = worldChinaItems;
next.feeds.trending.items = [];
next.feeds.businessTech.items = [];
next.feeds.creatorIntel.items = [];
next.feeds.knowledge.items = [];
next.items = Object.values(next.feeds)
  .flatMap((feed) => Array.isArray(feed.items) ? feed.items : [])
  .sort((a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")) || Number(b.id || 0) - Number(a.id || 0));
next.sources = [...new Set(next.items.map((item) => item.sourceName).filter(Boolean))];

const compatibility = {
  updatedAt: next.updatedAt,
  latestBatchDate: next.latestBatchDate,
  schedule: "每日 05:30 自动刷新并追加 5 条",
  sources: [...new Set(aiItems.map((item) => item.sourceName))],
  items: aiItems.map((item) => ({ ...item, tag: item.tag || "AI", feedKey: "ai" })),
};

const output = `window.INFO_PLATFORM_DATA = ${JSON.stringify(next, null, 2)};\nwindow.AI_NEWS_DATA = ${JSON.stringify(compatibility, null, 2)};\n`;

for (const file of files) {
  fs.writeFileSync(file, output, "utf8");
}

console.log("Manual live refresh written.");
console.log({
  ai: next.feeds.ai.items.length,
  news: next.feeds.news.items.length,
  worldChina: next.feeds.worldChina.items.length,
  total: next.items.length,
});
