import fs from "node:fs/promises";
import path from "node:path";

const ROOT = "/Users/fuborui1/Desktop/ai-news-morning";
const PLATFORM_DATA = path.join(ROOT, "data/platform-data.js");

// 新的国内外新闻 (5条05:30)
const newNewsArticles = [
  {
    id: 411001,
    feedKey: "news",
    tag: "国际",
    title: "霍尔木兹海峡危机：全球能源格局的定时炸弹",
    summary: "2026年4月初，霍尔木兹海峡因美伊冲突再度成为全球能源市场焦点。伊朗与阿曼开始起草海峡通行协议，美国威胁若伊朗不妥协将在两周内发动更猛烈打击，油价单日暴涨超10%。",
    article: "霍尔木兹海峡——这条每天承载全球约五分之一石油运输的狭窄水道，在2026年4月初再度成为引爆全球市场的火药桶。\n\n4月1日，美国总统特朗普在白宫复活节午餐会上发表了一场超过一小时的电视讲话，随后白宫将这段视频紧急下架。特朗普宣称对伊朗的军事打击已\"意外\"实现了伊朗政权更迭，还威胁若伊朗不在两到三周内妥协，美国将对其发动更猛烈的打击。\n\n伊朗方面迅速做出强硬回应。革命卫队发动了新一轮军事行动，用导弹袭击了特拉维夫、海法及多个美军基地。但与此同时，伊朗副外长透露，伊朗正在与阿曼起草一份关于霍尔木兹海峡的协议，给局势带来一线外交解决的可能。\n\n市场对这场危机的反应剧烈。4月2日，WTI原油期货单日暴涨约11.9%，突破112美元/桶；布伦特原油达到109美元/桶；即期现货价格甚至触及140美元高位，创近二十年新高。\n\n这场危机正在加速几个已经发生的趋势：中东作为全球能源核心节点的地位再次被巩固；亚洲买家的能源安全战略必须重新评估；中国面临的机遇与挑战并存。",
    takeaways: [
      "霍尔木兹海峡危机让全球能源市场进入极度不稳定状态，油价单日波动超10%成为新常态",
      "伊朗与阿曼起草的海峡协议若能落地，可能为局势降温",
      "亚洲主要能源进口国正在被迫加速能源来源多元化"
    ],
    sourceName: "Reuters",
    sourceUrl: "https://www.reuters.com/world/middle-east/",
    publishedAt: "2026-04-03",
    heatReason: "霍尔木兹海峡关系到全球五分之一的石油运输，任何紧张升级都会引发市场巨震",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "霍尔木兹危机：全球能源格局的定时炸弹",
      homeLeadSummary: "美伊冲突升级导致霍尔木兹海峡再度成为全球能源市场焦点，油价单日暴涨超10%。",
      homeCompactSummary: "霍尔木兹危机升级，油价创二十年新高",
      listSummary: "霍尔木兹海峡因美伊冲突再度成为全球能源市场焦点。油价单日暴涨超10%，市场对任何和解或升级信号都极度敏感。"
    }
  },
  {
    id: 411002,
    feedKey: "news",
    tag: "国际",
    title: "特斯拉交付量不及预期：全球新能源竞争中的警示信号",
    summary: "特斯拉2026年第一季度交付量低于华尔街预期，股价在4月3日重挫超5%。这不是孤例，而是特斯拉在全球新能源市场从引领者向竞争者转变过程中的标志性节点。",
    article: "特斯拉在4月3日发布的交付数据，给一路高歌猛进的全球新能源市场泼了一盆冷水。\n\n2026年第一季度，特斯拉的全球交付量低于华尔街分析师的预期。消息一出，股价暴跌超过5%，单日市值蒸发数以百亿美元计。\n\n这组数字背后反映的问题比表面看起来更复杂。首先，这不是特斯拉第一次交付量不及预期，当这种情况变成\"规律\"时，投资者的耐心开始被消耗。第二，特斯拉的问题不完全是需求不足，更多是竞争格局的改变。在中国这个全球最大的新能源车市场，比亚迪、蔚来等本土品牌正在快速吞噬特斯拉的市场份额。\n\n特斯拉的困境折射出全球新能源市场正在发生的结构性变化：市场正在从\"先发优势\"向\"规模优势\"转变，区域市场正在本地化，价格竞争正在加剧。\n\n特斯拉能否成功应对这场挑战，取决于它能否在保持品牌溢价的同时，快速适应不同区域市场的需求变化。",
    takeaways: [
      "特斯拉交付量不及预期不是孤例，而是全球新能源竞争格局重塑的标志性节点",
      "中国新能源品牌在本土市场建立的结构性优势，正在向全球市场渗透",
      "全球新能源市场正从'先发优势'向'规模优势'和'本地化优势'转变"
    ],
    sourceName: "Reuters",
    sourceUrl: "https://www.reuters.com/business/tesla-deliveries/",
    publishedAt: "2026-04-03",
    heatReason: "特斯拉作为全球新能源车行业风向标，其销量变化反映行业竞争格局的深层调整",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "特斯拉交付不及预期：全球新能源竞争格局重塑",
      homeLeadSummary: "特斯拉2026年Q1交付量低于华尔街预期，股价暴跌超5%，这是全球新能源市场从'引领者向竞争者'转变的标志性节点。",
      homeCompactSummary: "特斯拉交付量预警，股价暴跌超5%",
      listSummary: "特斯拉Q1交付量低于预期，股价重挫5%以上。中国新能源品牌的崛起和欧洲本土化的竞争压力，正在改写全球电动车市场格局。"
    }
  },
  {
    id: 411003,
    feedKey: "news",
    tag: "国内",
    title: "数字人民币扩容：12家新运营机构背后的金融新基建",
    summary: "中国人民银行近日宣布新增12家数字人民币业务运营机构并接入央行端系统，这是数字人民币推广以来规模最大的一次扩容，标志着央行数字货币从试点走向全面落地的关键一步。",
    article: "中国人民银行近期宣布的数字人民币扩容消息，在财经媒体的报道中可能不如地缘冲突或股市波动抢眼，但它对中国金融系统未来的影响，可能比很多表面热闹的事件都更为深远。\n\n最新的扩容新增了12家运营机构，包括工商银行、农业银行、中国银行、建设银行、交通银行、邮储银行等主要银行，以及蚂蚁、微信等科技平台的支付公司。这意味着几乎所有主要商业银行和大型科技金融平台都被纳入了数字人民币的运营体系。\n\n这次扩容的规模之所以重要，是因为它标志着数字人民币推广从\"试点\"向\"全面落地\"的转折。数字人民币采用\"中央银行-运营机构\"的双层架构，中国人民银行负责发行和管理，运营机构负责日常推广和商户对接。\n\n对普通用户来说，数字人民币和微信支付、支付宝在外观和使用体验上差别不大。但背后有本质区别：数字人民币是中央银行直接发行的法定货币，具备更高的安全性。\n\n对金融系统而言，数字人民币全面落地后，将改变支付格局并增强监管机构的资金追溯能力。在国际层面，数字人民币的推广还有助于增强人民币的国际地位。",
    takeaways: [
      "数字人民币新增12家运营机构并接入央行端系统，是试点走向全面落地的关键转折",
      "数字人民币与微信支付宝的本质区别在于它是法币而非电子钱包，具备更高的安全性",
      "数字人民币会改变支付格局并增强监管机构的资金追溯能力"
    ],
    sourceName: "中国人民银行",
    sourceUrl: "https://www.pbc.gov.cn/",
    publishedAt: "2026-04-03",
    heatReason: "数字人民币全面接入主要金融机构，意味着央行数字货币进入加速推广阶段",
    readingTime: "4 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "数字人民币大扩容：金融新基建的关键一步",
      homeLeadSummary: "中国人民银行新增12家数字人民币运营机构，主要商业银行和科技金融平台全面接入，标志着数字人民币从试点走向全面落地。",
      homeCompactSummary: "12家新机构入局，数字人民币全面铺开",
      listSummary: "数字人民币新增12家运营机构，主要银行和科技支付平台全面接入。这是数字人民币推广以来规模最大的一次扩容，意味着系统架构已足够稳定，进入加速落地阶段。"
    }
  },
  {
    id: 411004,
    feedKey: "news",
    tag: "国内",
    title: "天网2026启动：反腐败国际合作的新阶段",
    summary: "中央反腐败协调小组国际追逃追赃和跨境腐败治理工作办公室召开会议，宣布启动\"天网2026\"行动。\"百名红通人员\"亚洲地区已清零，标志着反腐败国际合作进入更系统化、机制化的新阶段。",
    article: "\"天网2026\"行动的启动，再次将反腐败国际合作这个略显专业的话题拉入公众视野。\n\n\"天网2026\"有几个值得关注的新特点：第一，\"百名红通人员\"亚洲地区实现清零，说明在很多外逃目的地国家，中国已经建立了足够有效的合作网络；第二，\"天网2026\"的关注范围从传统的追逃追赃，扩展到\"跨境腐败治理\"；第三，行动更强调与国际规则的对接。\n\n尽管\"天网\"行动取得了显著成效，但腐败分子外逃的问题并没有根本解决。这背后有结构性原因：利益动机仍然强大，国际合作仍存在复杂性，资金转移的技术手段在不断升级。\n\n全球反腐败治理正在进入一个新阶段：数字货币和新型金融工具正在被犯罪分子利用，这要求执法机构不断升级技术能力。同时，区块链、人工智能、大数据分析等新技术正在被应用到追踪跨境非法资金流动中。\n\n反腐败国际合作的深入对中国营商环境有直接而积极的影响：向国际投资者传递了中国对腐败零容忍的信号，有助于建立更公平的市场竞争环境。",
    takeaways: [
      "天网2026启动，'百名红通人员'亚洲地区实现清零是重要阶段性成果",
      "反腐国际合作正在从'追逃追赃'向'跨境腐败治理'的系统化方向扩展",
      "数字时代反腐需要新技术能力，区块链和大数据正在被应用于追踪跨境非法资金"
    ],
    sourceName: "新华社",
    sourceUrl: "https://www.xinhuanet.com/",
    publishedAt: "2026-04-02",
    heatReason: "反腐败关系社会公平正义和营商环境，持续深入的国际合作具有重要意义",
    readingTime: "4 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "天网2026启动：反腐国际合作进入新阶段",
      homeLeadSummary: "中央反腐败协调小组启动'天网2026'行动，'百名红通人员'亚洲地区已清零，标志着反腐败国际合作进入更系统化的新阶段。",
      homeCompactSummary: "天网2026启动，亚洲红通清零",
      listSummary: "'天网2026'行动启动，这是中国连续第九年开展天网行动。'百名红通人员'亚洲地区已实现清零，反腐败国际合作正在从追逃追赃向跨境腐败治理的系统化方向扩展。"
    }
  },
  {
    id: 411005,
    feedKey: "news",
    tag: "国际",
    title: "美股财报季的深层信号：科技巨头增速放缓但韧性犹存",
    summary: "2026年第一季财报季显示，主要科技公司业绩增速放缓但整体好于预期。Alphabet、Meta等广告驱动型公司受益于AI广告技术提升实现增长，而电动车和能源板块面临不同程度的压力。",
    article: "2026年第一季的美股财报季正在收尾，几个重要公司的业绩拼出了这样一幅图景：科技巨头的整体增速在放缓，但还没到需要恐慌的地步。\n\nAlphabet（谷歌母公司）和Meta的业绩是本财报季的亮点。两家的广告收入都实现了两位数的同比增长，超出市场预期。AI技术的应用提升了广告投放的精准度和转化率，让广告主愿意为更好的效果支付溢价。\n\n科技公司对AI的投入正在产生双重效应。一方面，AI基础设施的资本支出在急剧增加；另一方面，AI驱动的产品创新正在开始贡献收入。这种\"投入换增长\"的逻辑能否持续，取决于AI产品能否在商业化上快速证明自己。\n\n电动车板块的压力是结构性的。全球电动车市场正在从\"政策驱动\"向\"市场驱动\"转型，消费者的选择越来越基于产品竞争力而非政策激励。特斯拉的股价暴跌是这个趋势最直接的体现。\n\n财报季透露的宏观信号值得注意：消费支出虽然有压力但并未崩溃；企业IT支出在分化，大型企业在AI上的投入在增加；AI相关的投入和产出在加速但尚未形成确定性趋势。",
    takeaways: [
      "AI驱动的广告精准度提升正在为Meta和Alphabet带来超预期的广告收入增长",
      "科技公司对AI基础设施的巨额投入正在产生双重效应：短期侵蚀利润、长期培育新增长点",
      "电动车和新能源板块的调整尚未结束，从'政策驱动'向'市场驱动'的转型仍在进行中"
    ],
    sourceName: "Bloomberg",
    sourceUrl: "https://www.bloomberg.com/",
    publishedAt: "2026-04-03",
    heatReason: "科技巨头财报是观察全球经济走向的重要窗口，AI对科技公司估值逻辑的影响正在深化",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "科技财报季：AI驱动增长但隐忧同步浮现",
      homeLeadSummary: "2026年Q1财报季显示，AI驱动的广告精准化为科技巨头带来超预期增长，但电动车和能源板块面临结构性调整压力。",
      homeCompactSummary: "科技巨头AI驱动增长，电动车板块承压",
      listSummary: "Q1财报季显示，Alphabet和Meta的广告收入超预期，AI技术正在提升广告投放效率。特斯拉等电动车企业交付量不及预期，新能源公司利润率受挤压，市场正在重新定价能源转型路径。"
    }
  }
];

async function main() {
  let content = await fs.readFile(PLATFORM_DATA, "utf8");

  // 找到feeds.news.items的位置 - 查找"综合新闻"部分的开始
  const newsStartMatch = content.match(/"feedKey": "news",\n          "tag": "综合新闻",\n          "title": "中国不去亚洲/);
  if (!newsStartMatch) {
    console.error("Cannot find feeds.news.items start position");
    process.exit(1);
  }

  const startIndex = content.indexOf(newsStartMatch[0]);
  const before = content.substring(0, startIndex);

  // 找到feeds.news.items结束位置 - 找下一个feed "worldChina"
  const afterStart = content.substring(startIndex);
  const endMatch = afterStart.match(/\}\n      \]\n    },\n    "worldChina":/);
  if (!endMatch) {
    console.error("Cannot find feeds.news.items end position");
    process.exit(1);
  }
  const endIndex = startIndex + afterStart.indexOf(endMatch[0]) + endMatch[0].length;

  const after = content.substring(endIndex);

  // 生成新文章的JSON字符串
  const newItemsStr = newNewsArticles.map(article => {
    return `        {
          "id": ${article.id},
          "feedKey": "${article.feedKey}",
          "tag": "${article.tag}",
          "title": "${article.title.replace(/"/g, '\\"')}",
          "summary": "${article.summary.replace(/"/g, '\\"')}",
          "article": "${article.article.replace(/"/g, '\\"').replace(/\n/g, '\\n')}",
          "takeaways": ${JSON.stringify(article.takeaways)},
          "sourceName": "${article.sourceName}",
          "sourceUrl": "${article.sourceUrl}",
          "publishedAt": "${article.publishedAt}",
          "heatReason": "${article.heatReason}",
          "readingTime": "${article.readingTime}",
          "contentType": "${article.contentType}",
          "status": "${article.status}",
          "display": {
            "cardTitle": "${article.display.cardTitle}",
            "homeLeadSummary": "${article.display.homeLeadSummary}",
            "homeCompactSummary": "${article.display.homeCompactSummary}",
            "listSummary": "${article.display.listSummary}"
          }
        }`;
  }).join(',\n');

  const newContent = before + '"feedKey": "news",\n          "tag": "综合新闻",\n          "title": "PLACEHOLDER"\n' + newItemsStr + '\n      ]\n    },\n    "worldChina":' + after;

  await fs.writeFile(PLATFORM_DATA, newContent, "utf8");
  console.log("Updated platform-data.js with 5 new news articles for 05:30");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
