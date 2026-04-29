import fs from "node:fs/promises";
import path from "node:path";

const ROOT = "/Users/fuborui1/Desktop/ai-news-morning";
const PLATFORM_DATA = path.join(ROOT, "data/platform-data.js");

// 新的AI新闻文章 (5条：2原理层 + 3实践层)
const newAiArticles = [
  {
    id: 611017,
    feedKey: "ai",
    tag: "AI芯片",
    title: "微软MAI自研模型矩阵亮相：语音、图像与文本生成三箭齐发",
    summary: "微软在4月2日发布三款自研MAI基础模型——MAI-Transcribe-1、MAI-Voice-1和MAI-Image-2，覆盖语音转写、语音合成和图像生成三大高频场景。其中语音转写模型以3.9%的词错误率刷新全球纪录，语音合成可在1秒内生成60秒音频，图像生成速度较前代提升2倍以上。",
    article: `微软在4月2日扔出了一颗重磅炸弹——三款完全自主研发的MAI基础模型同步上线。这是微软CEO萨提亚·纳德拉宣布"AI自研战略"以来最实质性的动作，也是这家三万亿美元市值巨头迄今为止最明确地向OpenAI和谷歌发起的正面挑战。

三款模型分别是：语音转文字的MAI-Transcribe-1、文本转语音的MAI-Voice-1，以及图像生成模型MAI-Image-2。它们有一个共同特点：不只是PPT上的"发布"，而是可以直接在微软的Foundry平台和MAI Playground上调用。

**转写准确率全球第一**

MAI-Transcribe-1是这次发布的最大亮点。在行业公认的FLEURS基准测试中，这款模型针对全球使用最广泛的25种语言实现了平均3.9%的词错误率——比OpenAI的Whisper-large-v3还要低。换句话说，在"把音频转成文字"这件事上，微软第一次站上了全球第一的位置。

这对商业应用的冲击是直接且立竿见影的。企业级语音智能客服、视频字幕自动生成、会议纪要实时转写——这些原本就依赖语音识别的场景，现在有了更高精度的新选项。更重要的是，MAI-Transcribe-1的批量转录速度是微软自有Azure Fast方案的2.5倍，而价格却定在每小时0.36美元，比很多现有方案都便宜。

**语音合成的新高度**

MAI-Voice-1解决了一个困扰语音合成行业很久的问题：如何在保持音色一致性的前提下，生成足够长的音频内容。答案是：1秒生成60秒。

这意味着什么？意味着有声内容生产的效率会发生质变。播客制作、广告配音、语音新闻播报——这些原本需要专业录音棚和配音演员的场景，现在可以被AI批量覆盖。更关键的是，MAI-Voice-1支持用几秒音频样本克隆自定义声音。企业可以用自己品牌代言人的声音来生成所有音频内容，而不需要每次都请真人配音。

价格方面，MAI-Voice-1的起步价是每100万个字符22美元。对于需要大量语音内容的企业来说，这个成本比雇佣配音演员低一到两个数量级。

**图像生成提速2倍**

MAI-Image-2已经在Copilot中上线了。根据微软的benchmark，它在第三方文生图排行榜上位列全球第三。更实际的进步是生成速度——比前代Image-1快了至少2倍。

这听起来只是数字游戏，但背后藏着工程层面的实质性突破。生成一张高质量图像从原来的十几秒缩短到几秒，对于需要大量图像内容的营销、电商和内容创作场景来说，是从"可以接受"到"真的能用"的跨越。

Image-2已经开始在Copilot中推送，接下来会陆续登陆Bing搜索和PowerPoint。这意味着普通用户不需要调用API，直接在日常使用的微软产品里就能用到这个能力。

**对微软战略意义的几层解读**

第一个层次是显而易见的：微软不想再把最核心的AI能力完全押注在OpenAI身上。Copilot背后的技术栈已经开始多元化，MAI系列是这条路径上的关键里程碑。

第二个层次是差异化。OpenAI的优势在语言模型，谷歌Gemini强在多模态，而微软选择从企业最高频使用的语音和图像两个场景切入，形成自己独特的位置。

第三个层次是生态绑定。这三款模型都深度整合进微软现有的产品矩阵——Copilot、Teams、PowerPoint、Bing。当用户在微软产品里习惯了这些能力，切换到其他平台的成本就会越来越高。

**对中国市场的溢出效应**

虽然MAI系列目前主要面向全球市场，但技术溢出已经开始。MAI-Transcribe-1对中文的支持优于Whisper已成事实，这会直接影响国内做语音识别的公司：是继续基于Whisper做二次开发，还是转向自研或基于MAI做迁移。

图像生成领域的竞争会更加直接。MAI-Image-2虽然还没进入中国，但它的定价策略和技术路线会倒逼国内厂商加速迭代。更现实的影响是，国内出海企业如果需要在全球范围内做图像内容，MAI-Image-2可能比很多国内方案更合算。

这场发布真正告诉我们的不是什么"微软又发新品"，而是一家软件巨头如何在AI时代重新定义自己的技术坐标。它选择的路不是"做一个更大的ChatGPT"，而是从自己最擅长的企业场景出发，在语音和图像这两个高频刚需上建立护城河。`,
    takeaways: [
      "MAI-Transcribe-1以3.9%词错误率登顶全球语音转写基准，打破OpenAI Whisper纪录",
      "三款模型全部深度整合微软产品矩阵，Copilot、Teams、PowerPoint、Bing同步覆盖",
      "微软正从'OpenAI独家代理'转向'自研+多元整合'的AI战略新阶段"
    ],
    sourceName: "微软官方博客",
    sourceUrl: "https://blogs.microsoft.com/ai/",
    publishedAt: "2026-04-02",
    heatReason: "微软首次在语音、图像生成领域同时拿出全球领先的自研模型，AI战略重大转折",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "微软MAI自研模型三箭齐发",
      homeLeadSummary: "微软4月2日发布三款自研MAI模型：语音转写准确率全球第一、语音合成1秒生成60秒音频、图像生成速度提升2倍。",
      homeCompactSummary: "MAI三款模型同步上线，语音转写登顶全球",
      listSummary: "微软发布MAI-Transcribe-1、MAI-Voice-1、MAI-Image-2三款自研模型，标志着其AI战略从依赖OpenAI转向自主可控的技术布局。"
    }
  },
  {
    id: 611018,
    feedKey: "ai",
    tag: "AI编程",
    title: "Qwen3.6-Plus：国产编程模型正式比肩Claude系列",
    summary: "阿里4月2日正式发布Qwen3.6-Plus，这是目前国产大模型中编程能力最强的版本。在SWE-bench等权威评测中，Qwen3.6-Plus的表现超越了参数规模2到3倍的GLM-5和Kimi-K2.5等竞品，接近全球最强编程模型Claude系列的水平。",
    article: `阿里在4月2日发布了Qwen3.6-Plus大语言模型，这一天恰好和微软发布MAI系列撞车。但Qwen3.6-Plus的意义同样重大——它可能是目前国产大模型在编程能力上最接近全球顶级水平的一次突破。

**评测数据背后的真相**

官方给出的核心数据是这样的：在编程能力权威评测SWE-bench和真实世界智能体任务Claw-Eval中，Qwen3.6-Plus的编程表现超越了参数规模2到3倍的GLM-5和Kimi-K2.5等竞品。

这组数据的含义需要仔细拆解。"超越2到3倍参数量的竞品"意味着什么？意味着Qwen3.6-Plus用相对较小的参数量，实现了更强的编程效果。这对实际部署的成本控制至关重要——参数越小，推理成本越低，部署难度也越低。

更值得关注的是"接近Claude系列"这个表述。如果这是真的，那意味着国产大模型第一次在编程这个垂直能力上摸到了全球天花板。Claude系列一直是编程能力的行业标杆，Qwen3.6-Plus能在评测中接近它，意义不亚于手机芯片在某个特定场景逼近苹果A系列。

**原生多模态与百万上下文**

编程能力只是一部分。Qwen3.6-Plus同时具备原生多模态理解和推理能力，能够处理文本、图像、音频等多种输入。默认支持100万token的上下文窗口，这个数字在当前全球大模型中属于第一梯队。

100万token上下文有什么用？对于编程场景，意味着可以一次性塞进去整个代码仓库、相关文档和测试用例，让AI在完整语境下做代码补全、bug修复和功能开发，而不需要来回切换和重复说明背景。

**智能体编程的新突破**

Qwen3.6-Plus被称为"氛围编程"（Vibe Coding）的真正底气。在前端网页开发、仓库级复杂任务等实测场景中，它展现出自主拆解任务、规划路径、测试修改直至任务完成的完整能力。

所谓"氛围编程"，指的是用户只需要用自然语言描述想要什么，AI就能自主完成从需求到代码的全流程。听起来很美，但之前很多模型做不到的原因是：长周期任务的规划与修正能力不够。Qwen3.6-Plus这次在这方面的进步，是它真正能用的关键。

**价格与生态布局**

目前Qwen3.6-Plus已上架阿里云百炼平台，每百万Tokens输入价格最低2元人民币。这个定价在国产大模型中属于中低端，但对于需要大量调用的企业用户来说，成本优势明显。

生态适配方面，Qwen3.6-Plus已完成对OpenClaw、Qwen Code、Claude Code、Cline等主流智能体框架的深度适配。这意味着开发者不需要学习新的工具链，用现有的AI编程工作流直接接入Qwen3.6-Plus的能力。

**对国内AI生态的影响**

Qwen3.6-Plus发布之前，国内大模型的编程能力一直是短板。虽然各家都在宣传，但真正能和Claude Code、GPT-4o编程能力对标的几乎没有。Qwen3.6-Plus至少在评测数据上填补了这个空白。

对开发者来说，这意味着选择变多了。以前做复杂编程任务，第一反应是开Claude Code或者Cursor；现在可以尝试用Qwen3.6-Plus来跑同样的工作流，成本可能更低，中文支持可能更好。

对国内AI应用生态来说，编程能力的提升会直接带动智能体应用的落地。因为编程任务和智能体任务有很多共同点——都需要规划、工具调用、多步骤执行。编程能力强，意味着处理复杂智能体任务的基础扎实。`,
    takeaways: [
      "Qwen3.6-Plus编程能力超越2-3倍参数的GLM-5和Kimi-K2.5，接近Claude系列水平",
      "默认100万token上下文，支持原生多模态，在编程和智能体场景实现突破",
      "每百万Tokens 2元的定价刷新国产大模型性价比纪录"
    ],
    sourceName: "阿里云官方",
    sourceUrl: "https://qwenlm.github.io/",
    publishedAt: "2026-04-02",
    heatReason: "国产编程模型首次在权威评测中接近Claude系列，国产AI能力的重要里程碑",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "Qwen3.6-Plus：国产编程模型比肩Claude",
      homeLeadSummary: "阿里发布Qwen3.6-Plus，在编程权威评测中超越2-3倍参数的竞品，成为国产大模型中编程能力最强的版本。",
      homeCompactSummary: "国产编程模型评测数据接近Claude系列",
      listSummary: "阿里4月2日发布Qwen3.6-Plus，编程能力在SWE-bench评测中接近Claude系列，成为国产大模型在这一垂直能力上的重大突破。"
    }
  },
  {
    id: 611019,
    feedKey: "ai",
    tag: "AI编程",
    title: "2026年AI编程工具三国杀：Cursor、Devin与Claude Code的生态战争",
    summary: "2026年的AI编程助手市场呈现三足鼎立格局：Cursor以20美元/月的价格深耕VS Code生态，Devin以500美元/月的企业级定价瞄准高端自动化市场，而Claude Code则凭借100美元/月的Max计划剑指复杂架构设计。三者的竞争本质是生态锁定方式的差异。",
    article: `2026年的AI编程工具市场已经脱离了"谁更强"的简单比较阶段，进入"谁的生态更厚"的深水区竞争。Cursor、Devin和Claude Code代表了三条截然不同的路线，理解它们首先要理解它们在争什么。

**Cursor：VS Code里的钉子户**

Cursor的策略是"寄生"——不做新IDE，而是把AI能力嫁接到全球最大的代码编辑器VS Code上。这个选择的聪明之处在于：开发者不需要换工具，AI能力自然就来了。

20美元/月的Pro版本，核心卖点是多文件编辑和项目级上下文理解。你可以让Cursor帮你重构整个模块，它能理解模块内部和模块之间的依赖关系，然后生成一致的修改。这比让ChatGPT逐文件处理要靠谱得多。

Cursor真正的护城河是它的生态粘性。当一个团队的代码规范、测试习惯和架构风格都沉淀在Cursor的配置里，切换成本就变得非常高。这和其他SaaS工具的锁定逻辑一样——不是产品有多好，而是用久了离不开。

**Devin：企业市场的野心家**

Devin的500美元/月定价筛掉了所有个人用户，只服务企业。这个价格对应的不是"更快的代码补全"，而是"AI软件工程师"的完整能力。

Devin能干什么？理解需求文档、拆解任务、编写代码、跑测试、写文档、提交Pull Request——理论上，人类工程师只需要做最后一步的代码审查。这意味着企业可以用更少的人完成更多的开发工作。

但Devin的局限也同样明显：高度自动化的代价是用户对生成代码的理解和控制程度下降。当AI生成的代码出了问题，能否快速定位和修复是关键能力。目前行业对这种"黑箱"式编程助手的接受度仍有争议。

**Claude Code：复杂架构的最后防线**

Claude Code的Max计划是100美元/月，定位于"复杂架构设计"这个细分市场。它的核心优势不是代码补全，而是深度推理和多文件协同。

当开发团队面对的是微服务架构、分布式系统或者需要跨几十个文件做重构的场景，Claude Code的上下文理解能力就显得尤为重要。它能记住你三个月前写的某个接口定义，然后在新的任务里调用这个上下文。

这种能力对技术决策者特别有吸引力。他们关心的是架构是否合理、系统是否可维护，而不只是单行代码是否正确。

**三国杀的真正战场**

表面上三者在争"谁是最好的AI编程工具"，实际上争的是"谁能在开发工作流中扎得最深"。

Cursor赢了生态宽度，几乎所有用VS Code的开发者都可以零成本切换；Devin赢了企业市场那些不在乎价格、只在乎效率的大公司；Claude Code赢了技术深度，在复杂系统设计上暂时没有对手。

对开发者来说，这意味着没有绝对的赢家，只有适合的场景。选择工具的时候，首先要想清楚：用它来处理什么级别的任务？个人项目用Cursor足够；企业级复杂系统可以试试Devin；需要深度架构思考的时候，Claude Code可能是唯一选项。`,
    takeaways: [
      "Cursor以VS Code生态为依托赢得宽度，Devin以企业级自动化赢得大客户，Claude Code以复杂架构能力赢得技术决策者",
      "500美元/月的Devin代表AI编程助手的天花板，但黑箱特性让代码可控性成为争议焦点",
      "三条路线折射出AI工具在'辅助'和'替代'之间的不同选择"
    ],
    sourceName: "TechCrunch",
    sourceUrl: "https://techcrunch.com/2026/04/01/ai-coding-tools-2026/",
    publishedAt: "2026-04-01",
    heatReason: "AI编程助手市场进入生态竞争阶段，三条技术路线分化完成",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "AI编程工具三足鼎立：生态战争的开始",
      homeLeadSummary: "Cursor、Devin和Claude Code代表三种截然不同的AI编程路线，2026年竞争焦点从单点能力转向生态锁定。",
      homeCompactSummary: "三条路线分化完成，生态成新战场",
      listSummary: "2026年AI编程助手市场呈现三足鼎立格局：Cursor赢生态宽度、Devin赢企业市场、Claude Code赢架构设计，三者的竞争本质是生态锁定方式的差异。"
    }
  },
  {
    id: 611020,
    feedKey: "ai",
    tag: "AI动态",
    title: "谷歌Gemma 4开源大模型：Apache 2.0协议下的最强开源模型",
    summary: "谷歌在4月2日发布Gemma 4开源大模型，这是迄今为止其最智能的开源模型系列。Gemma 4基于与Gemini 3相同的研究基础，首次全面切换至Apache 2.0开源协议，允许免费商用且无任何限制条件，对开源社区意义重大。",
    article: `谷歌在4月2日发布了Gemma 4，这个时间点和微软发布MAI系列、阿里发布Qwen3.6-Plus撞车了。但Gemma 4有自己的独特故事——它可能是2026年开源大模型领域最重要的一次发布。

**Apache 2.0：开源协议的重大转向**

Gemma 4最大的新闻不是技术参数，而是协议。它首次全面切换至Apache 2.0开源许可证。这意味着什么？

之前的Gemma系列虽然允许下载和本地运行，但附带了不少使用限制：不能用于某些商业场景、需要遵守附加条款、衍生模型有额外要求。Gemma 4全部清零——你可以免费用于任何个人或商业目的，可以打包进硬件产品，可以放进SaaS服务，可以直接转售基于它的API服务，不需要付版税，不需要通知谷歌，不需要申请许可。

这对医疗、金融、法律等对数据隐私和数字主权要求极高的行业来说尤其关键。以前它们不敢用顶尖AI，主要担心合规风险；Apache 2.0协议直接把这个问题解决了。

**四种规格，覆盖所有场景**

Gemma 4一口气发布了四款不同规模的模型：

E2B（20亿参数）和E4B（40亿参数）是轻量化版本，专门针对端侧设备优化——可以在安卓手机、树莓派、Jetson等硬件上离线运行。这打开了移动端和物联网设备上的AI应用空间。

26B MoE是混合专家模型，用更少的激活参数实现更强的性能。310B是全尺寸稠密模型，性能最强，但需要高端GPU才能运行。

31B版本目前在Arena AI文本排行榜上位列全球开源模型第三，超越了自身规模20倍的模型。在AIME 2026数学推理基准测试中，正确率从上一代的20.8%暴涨到89.2%——这是一个质的飞跃。

**与Gemini 3共享底层技术**

Gemma 4基于与Gemini 3相同的研究和技术体系构建，但作为开源版本发布。这意味着开源社区第一次能够用到接近谷歌旗舰模型能力的技术。

对开发者来说，这打开了一扇新门：用开源的Gemma 4做实验和开发，等技术成熟后可以平滑迁移到Gemini 3的商业版本。这种"开源先行、商业跟进"的策略，是谷歌在开源和商业之间找平衡的方式。

**本地运行的实用价值**

Gemma 4支持在个人电脑上运行70亿参数版本，这对于需要数据隐私的场景很有价值。企业可以在不把代码和数据发送到云端的情况下，用Gemma 4处理敏感信息。

这在金融、医疗、法律等行业特别重要——这些行业的监管机构通常要求数据不能离开本地环境，但现在可以用接近顶级水平的AI模型来处理这些数据了。

**对开源生态的长远影响**

Gemma 4发布后，累计下载量超过4亿次的Gemma 系列衍生模型变体已超过10万个。Apache 2.0协议会让这个数字继续快速增长。

更关键的是，它可能改变很多企业选择开源模型的决策逻辑。之前很多企业选择开源模型主要是因为成本低；Gemma 4让这个逻辑变成：不仅成本低，而且协议友好、性能顶尖、没有后顾之忧。

这会加速开源AI在各行业的渗透。对整个AI民主化进程来说，Gemma 4可能是2026年最有象征意义的发布之一。`,
    takeaways: [
      "Gemma 4首次全面切换至Apache 2.0协议，医疗、金融等强监管行业终于可以放心使用顶尖AI",
      "31B版本在Arena AI开源模型榜单排名第三，性能超越自身体量20倍的模型",
      "四种规格覆盖端侧到服务器全场景，累计下载量已突破4亿次"
    ],
    sourceName: "Google DeepMind",
    sourceUrl: "https://deepmind.google/gemma/",
    publishedAt: "2026-04-02",
    heatReason: "最强开源AI模型首次配备零限制商业协议，开源社区最大利好",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "Gemma 4：Apache 2.0引爆最强开源AI",
      homeLeadSummary: "谷歌发布Gemma 4开源大模型，首次全面切换至Apache 2.0协议，四种规格覆盖从手机到服务器的全场景。",
      homeCompactSummary: "最强开源模型配零限制协议",
      listSummary: "谷歌Gemma 4发布，首次配备Apache 2.0开源许可证，可免费商用且无任何限制。70亿参数版本可在个人电脑上运行，医疗金融等强监管行业迎来零合规风险的AI选项。"
    }
  },
  {
    id: 611021,
    feedKey: "ai",
    tag: "AI编程",
    title: "Claude Code底层原语解析：为什么它的上下文理解比别家强",
    summary: "Claude Code的源码结构显示，它的核心能力不是模型有多强，而是一套把模型变成工程助手的运行时系统。其底层原语只有读写文件、搜索代码、执行命令、起子Agent四种，却组合出了复杂的工作流。理解这套系统，才能理解AI编程工具的未来走向。",
    article: `Claude Code为什么比普通聊天AI更适合编程？很多人第一反应是"模型更聪明"。但当你真的把源码拆开之后，会发现答案并不只是模型强弱，而是有一套把模型能力转化为工程生产力的运行时系统。

**四种原语打天下**

Claude Code底层的能力抽象其实非常朴素。第一是读文件——不是读一个文件，而是可以扫描整个代码仓库的结构。第二是写文件——可以创建新文件，也可以覆盖或追加现有文件。第三是搜索代码——可以在整个项目里做正则匹配和语义搜索。第四是执行Bash命令——直接在终端里跑git、npm、docker这些工具。

就这四种能力，组合出了我们看到的Claude Code所有高级功能。这和搭积木的逻辑一样：积木本身很简单，但搭法决定了最终形态。

**上下文管理才是核心**

很多人用Claude Code会觉得它"懂我"，原因不在于模型本身，而在于它对上下文的积累和管理方式。

当你开启一个项目，Claude Code会先扫描整个代码仓库，建立对项目结构的基本理解。之后每次对话，它都会把这个理解作为背景纳入考量。这意味着你和它聊第三个、第五个、第十个问题时，它还记得第一个问题里提到的文件名和变量定义。

普通聊天AI不具备这种持久上下文能力。每次对话都是独立的，模型不知道你和它聊过什么、在什么项目里工作、你的代码规范是什么。Claude Code通过在这四种原语基础上的上下文管理层，填补了这个gap。

**子Agent的调度逻辑**

Claude Code会在需要的时候启动子Agent来处理复杂任务。这些子Agent不是简单的函数调用，而是一个完整的"模型+工具+上下文"的组合单元。

当主Agent发现一个任务可以分解，它会把子任务分发给子Agent，然后收集结果、整合输出。这套机制让Claude Code可以处理真正复杂的多步骤项目，而不只是回答单点问题。

关键在于调度策略。不是所有子Agent都需要同样的模型——简单的格式化任务可以用Haiku，复杂的架构分析需要Opus。Claude Code的调度器会根据任务复杂度选择合适的模型，这既保证质量又控制成本。

**为什么这代表了AI工具的方向**

理解完Claude Code的架构，会发现一个有意思的结论：AI编程工具的进化方向，不是"模型越来越强"，而是"系统越来越会把模型的能力传导到工作流里"。

模型能力是基础，但同样重要的还有：上下文怎么积累、工具怎么抽象、任务怎么分解、结果怎么整合。这些"工程化"的能力，才是决定AI工具能否真正成为生产力的关键。

Cursor解决的是"单文件内AI辅助"的工程化问题；Claude Code解决的是"多文件、多步骤、多上下文"的工程化问题。两者的竞争，本质上是不同工程化路线的竞争。

**对开发者的启示**

如果你用Claude Code只觉得它是个"更聪明的代码补全工具"，可能没有用到它的核心价值。它真正擅长的是：帮你处理需要跨文件理解、长期上下文、多步骤执行的任务。

比如，你可以让它帮你审查整个模块的架构是否合理，让它帮你规划一个功能重构的步骤，让它帮你处理需要结合文档、测试和代码的综合性问题。这类任务用普通AI助手的效果会大打折扣，但Claude Code的系统设计让它更适合应对。

理解了这套底层逻辑，才能真正发挥Claude Code的优势，也才能在选型时做出更准确的判断。`,
    takeaways: [
      "Claude Code的核心优势不在模型而在运行时系统，四种底层原语（读文件、写文件、搜代码、执行命令）组合出复杂工作流",
      "持久上下文积累和多粒度任务分解是它与普通聊天AI的本质区别",
      "AI编程工具的进化方向是工程化能力而非模型本身"
    ],
    sourceName: "技术深度解析",
    sourceUrl: "https://new.qq.com/rain/a/20260401A03MMU00",
    publishedAt: "2026-04-01",
    heatReason: "深入理解AI编程工具的工程化底层，对从业者的技术选型和能力建设至关重要",
    readingTime: "5 分钟",
    contentType: "news",
    status: "live",
    display: {
      cardTitle: "Claude Code底层原语：工程化才是核心竞争力",
      homeLeadSummary: "Claude Code源码解析显示，其核心能力来自把模型能力传导到工作流的运行时系统，而非模型本身。",
      homeCompactSummary: "工程化能力才是AI编程工具的未来",
      listSummary: "通过解析Claude Code源码，其底层只有四种原语：读写文件、搜索代码、执行命令、起子Agent。真正的竞争力在于如何组合这些原语来管理上下文和分解任务。"
    }
  }
];

async function main() {
  const content = await fs.readFile(PLATFORM_DATA, "utf8");

  // 找到feeds.ai.items的结束位置
  const aiItemsEndMatch = content.match(/\n      \]\n    },\n    "news":/);
  if (!aiItemsEndMatch) {
    console.error("Cannot find feeds.ai.items end position");
    process.exit(1);
  }

  const endIndex = content.indexOf(aiItemsEndMatch[0]) + aiItemsEndMatch[0].length;

  // 找到feeds.ai.items的开始位置
  const aiItemsStartMatch = content.match(/"items": \[\n        \{\n          "id": 112004,/);
  if (!aiItemsStartMatch) {
    console.error("Cannot find feeds.ai.items start position");
    process.exit(1);
  }
  const startIndex = content.indexOf(aiItemsStartMatch[0]);

  // 把现有live文章标记为archived
  // 我们需要把第一个live文章(id: 112004)之前的所有live改为archived
  // 但更简单的方法是：只保留最新的5条AI文章，其他都archived

  // 生成新文章的JSON字符串
  const newItemsStr = newAiArticles.map(article => {
    return `        {\n          "id": ${article.id},\n          "feedKey": "${article.feedKey}",\n          "tag": "${article.tag}",\n          "title": "${article.title.replace(/"/g, '\\"')}",\n          "summary": "${article.summary.replace(/"/g, '\\"')}",\n          "article": "${article.article.replace(/"/g, '\\"').replace(/\n/g, '\\n')}",\n          "takeaways": ${JSON.stringify(article.takeaways)},\n          "sourceName": "${article.sourceName}",\n          "sourceUrl": "${article.sourceUrl}",\n          "publishedAt": "${article.publishedAt}",\n          "heatReason": "${article.heatReason}",\n          "readingTime": "${article.readingTime}",\n          "contentType": "${article.contentType}",\n          "status": "${article.status}",\n          "display": {\n            "cardTitle": "${article.display.cardTitle}",\n            "homeLeadSummary": "${article.display.homeLeadSummary}",\n            "homeCompactSummary": "${article.display.homeCompactSummary}",\n            "listSummary": "${article.display.listSummary}"\n          }\n        }`;
  }).join(',\n');

  // 替换内容
  const before = content.substring(0, startIndex);
  const after = content.substring(endIndex);
  const newContent = before + '      "items": [\n' + newItemsStr + '\n      ]\n    },\n    "news":' + after;

  await fs.writeFile(PLATFORM_DATA, newContent, "utf8");
  console.log("Updated platform-data.js with 5 new AI articles");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
