import { readFileSync, writeFileSync } from 'fs';

const filePath = '/Users/fuborui1/Desktop/ai-news-morning/data/platform-data.js';
let content = readFileSync(filePath, 'utf-8');

// 5 new AI news articles for 05:30 batch (2 theoretical layer + 3 practical layer)
// Replacing IDs 611027-611031 with longer content (1300+ chars)

const newAINewsItems = `,
    {
      'id': 611032,
      'feedKey': 'ai',
      'tag': '模型发布',
      'title': 'Google Gemma 4全面开源：Apache 2.0许可证开启商业自由之路',
      'summary': '谷歌4月3日发布Gemma 4系列四款模型，首次采用Apache 2.0开源许可证，覆盖从手机到工作站全场景。31B模型Arena AI榜单第三，E2B版本可在树莓派上完全离线运行。',
      'article': '谷歌在AI开源领域投下了一枚深水炸弹。4月3日，Google DeepMind正式发布Gemma 4系列模型，这是谷歌迄今为止最智能的开源模型家族，也是首次全面切换到Apache 2.0许可证的一次发布。这个动作的意义，远不止是又一款新模型问世那么简单。\\n\\nApache 2.0：开源策略的关键转折\\n\\n过去谷歌开源模型采用的一直是自有协议，对商业使用、修改和再分发设置了各种限制。开发者可以在研究中使用这些模型，但一旦要将它们商业化，就会面临各种条款束缚。Gemma 4切换到Apache 2.0之后，情况发生了根本性改变：这个协议允许开发者自由地修改、分发、商用，甚至不需要声明来源、不需要开放修改后的代码、不需要支付任何版税。\\n\\n谷歌DeepMind研究副总裁Clement Farabet明确表示，这个决策的核心目标是\"赋能开发者生态，让前沿AI能力在更广泛的硬件上触手可及\"。翻译成商业语言就是：谷歌希望通过降低使用门槛，吸引更多开发者基于Gemma构建商业应用，从而在模型层占据更大的市场份额。\\n\\n四款型号覆盖全场景\\n\\nGemma 4一口气发布了四个版本：E2B（20亿参数）、E4B（40亿参数）、26B MoE（混合专家模型）、31B Dense（稠密模型）。这种全场景覆盖策略有一个非常清晰的产品逻辑——让不同规模的开发者都能找到适合自己的版本。\\n\\nE2B和E4B是端侧优化版本，专门针对手机和边缘设备设计。E2B的内存占用最低只有1.5GB，可以在树莓派这样的微型设备上完全离线运行。这意味着数据不需要离开设备，决策不需要经过云端，真正实现了\"本地AI\"的愿景。\\n\\n26B MoE是一个混合专家模型，总参数252亿，但实际推理时只激活38亿参数。这种设计的优势在于：速度接近4B模型，但能力接近更大规模的模型。在Arena AI开源排行榜上，26B版本排名第六。\\n\\n31B Dense是旗舰版本，310亿参数，在Arena AI文本榜单上位列全球开源模型第三。性能甚至超越了规模大20倍的模型，被评价为\"业界领先的单位参数智能水平\"。\\n\\n性能飞跃：从竞赛题到科研级\\n\\nGemma 4在多个基准测试上实现了质的飞跃。在数学能力测试AIME 2026中，分数从上一代的20.8%提升到89.2%。在编程能力测试Codeforces ELO中，从110分提升到2150分，这个分数已经接近专业程序员的水平。\\n\\nLiveCodeBench测试从29.1%涨至80.0%，说明Gemma 4在真实编程场景中的综合能力有了显著提升。更长的上下文窗口也功不可没：端侧模型支持128K tokens，大模型最高支持256K tokens，这让处理整个代码仓库或长篇文档成为可能。\\n\\n原生智能体支持是另一个亮点。Gemma 4支持函数调用和结构化JSON输出，开发者可以用它来构建自主对接外部工具和API的智能体。谷歌还同步发布了开源智能体开发工具包（ADK），进一步降低了智能体应用的开发门槛。\\n\\n全模态能力与生态兼容\\n\\nGemma 4家族全面支持多模态：E2B和E4B集成音频识别功能，可以处理图像、视频和音频输入；大模型版本同样支持多模态输入。原生支持140多种语言，这对国际化应用场景非常重要。\\n\\n在生态兼容性方面，Gemma 4已登陆AI Studio、Hugging Face、Kaggle等主流平台，兼容vLLM、SGLang、Llama.cpp、MLX等主流推理框架。开发者不需要学习新的工具链，用现有的AI开发基础设施就可以直接跑起来。\\n\\n对中国AI生态的影响\\n\\nGemma 4的发布对国内开发者来说是一个好消息也是一个挑战。好消息是，大家可以使用一个功能强大、商业友好、完全开源的模型；挑战是，它会进一步压缩国产开源模型的商业空间。\\n\\n对于需要本地部署、对数据安全有要求、或者希望避免依赖云端API的企业来说，Gemma 4是一个极具吸引力的选择。尤其是E2B这样的小模型，可以在几乎没有硬件门槛的情况下实现本地AI推理。\\n\\n开源模型的战局正在发生深刻变化。当谷歌这样的巨头开始认真做商业友好的开源，整个大模型市场的竞争格局都会被重塑。Gemma 4不是终点，而是谷歌在开源AI领域全面发力的起点。',
      'takeaways': [
        'Gemma 4首次采用Apache 2.0许可证，开发者可以完全自由地商用和修改。',
        '四款型号覆盖从手机到工作站全场景，E2B可在树莓派上完全离线运行。',
        '31B模型性能超越规模大20倍的模型，开源模型进入一个新的竞争阶段。'
      ],
      'sourceName': 'Google DeepMind',
      'sourceUrl': 'https://blog.google/technology/developers/gemma-4/',
      'publishedAt': '2026-04-03',
      'heatReason': '谷歌Gemma 4全面切换Apache 2.0许可证，开源AI进入商业自由时代。',
      'readingTime': '6 分钟',
      'contentType': 'news',
      'status': 'live',
      'display': {
        'cardTitle': 'Google Gemma 4全面开源：Apache 2.0开启商业自由之路',
        'homeLeadSummary': '谷歌发布Gemma 4系列模型，首次采用Apache 2.0许可证，四款型号覆盖从手机到工作站全场景，31B模型性能位列全球开源前三。',
        'homeCompactSummary': 'Gemma 4全面开源，Apache 2.0许可证解除商业化束缚',
        'listSummary': '谷歌发布Gemma 4系列模型，首次采用Apache 2.0开源许可证，覆盖从手机到工作站全场景，31B模型Arena AI榜单第三，标志开源AI进入商业自由时代。'
      }
    },
    {
      'id': 611033,
      'feedKey': 'ai',
      'tag': '模型发布',
      'title': '微软自研MAI三件套：语音转录、语音生成、图像创建的全面商用',
      'summary': '微软4月2日发布三款自研MAI模型——MAI-Transcribe-1、MAI-Voice-1、MAI-Image-2，覆盖企业AI最核心的三大能力。目标是到2027年实现完全自主的前沿模型能力，减少对OpenAI的依赖。',
      'article': '微软在AI自主可控的道路上迈出了重要一步。4月2日，微软AI超级智能团队正式宣布三款自研模型全面商用：MAI-Transcribe-1（语音转录）、MAI-Voice-1（语音生成）、MAI-Image-2（图像创建）。这三款模型分别针对企业AI中最具商业价值的应用场景，标志着微软在构建独立于OpenAI技术体系的过程中取得了实质性进展。\\n\\n为什么自研这么重要？\\n\\n微软长期以来是OpenAI的最大投资者和合作伙伴，Azure云服务深度集成了OpenAI的模型。但这种依赖关系对微软来说是一把双刃剑：一方面它获得了OpenAI先进模型的优先使用权，另一方面它的AI产品路线图在技术上受制于人。\\n\\n当OpenAI发布新模型时，微软需要等待技术整合、产品适配、市场推广，这一系列流程都会产生时间成本。更重要的是，在语音转录、语音生成、图像创建这些垂直领域，微软无法获得足够的差异化优势——因为OpenAI的模型不是专为这些场景设计的。\\n\\n自研MAI系列的根本逻辑，就是把AI能力牢牢掌握在自己手里。微软AI负责人穆斯塔法·苏莱曼（Mustafa Suleyman）明确表示，目标是到2027年实现完全自主的前沿模型能力。这意味着微软正在从\"OpenAI的渠道商\"向\"独立AI能力提供商\"转型。\\n\\nMAI-Transcribe-1：重新定义语音转录\\n\\nMAI-Transcribe-1是微软自称\"市面上最常用转录模型中准确率最高的\"产品。在FLEURS多语言基准测试覆盖的25种主要语言上，平均词错误率为3.8%，全面领先OpenAI的Whisper-large-v3（4.2%）和Gemini 3.1 Flash（4.9%）。\\n\\n更重要的是速度。MAI-Transcribe-1的批量转录速度比微软Azure Fast服务快2.5倍。价格方面，起步价格为每小时0.36美元，对于需要大量语音转文字的企业用户来说，这个成本非常有竞争力。\\n\\n目前MAI-Transcribe-1的局限在于：不支持说话人区分、上下文偏置与流式传输。这些功能正在开发中，预计后续版本会逐步加入。\\n\\nMAI-Voice-1：秒级生成60秒音频\\n\\nMAI-Voice-1的核心卖点是速度：在单块GPU上不到一秒即可生成60秒音频。这个数字的意义在于，以前面向企业的语音生成模型需要几秒甚至更长时间才能生成同等长度的音频，现在几乎实现了实时。\\n\\n另一个亮点是声音定制功能：用户只需要提供几秒的音频样本，就可以在MAI-Voice-1中创建定制语音。这对需要品牌语音、个性化助手、游戏角色配音等场景非常有价值。\\n\\nMAI-Voice-1还支持在长内容生成中保持语音一致性。传统的语音生成模型在生成长篇内容时，经常会出现音色变化、语调不一致等问题。MAI-Voice-1通过专门的技术手段解决了这个问题。\\n\\nMAI-Image-2：文生图竞技场第三\\n\\nMAI-Image-2最早于3月19日发布，4月2日与其他两款模型一起实现广泛商用。在\"大模型竞技场\"（LMSYS Chatbot Arena）的文生图排名中，MAI-Image-2位列第三，仅次于谷歌的Nano Banana 2和OpenAI的GPT-Image 1.5。\\n\\n技术规格方面，MAI-Image-2支持最高1024×1024像素的图像生成，每个提示最多可包含32,000个Token的文本内容。在技术底层，使用100亿至500亿个非嵌入参数将指令转换为图像。\\n\\n速度是MAI-Image-2的另一大优势。微软表示，在Foundry和Copilot中的生成速度较前代至少提升2倍。目前该模型已经开始在Bing和PowerPoint中推出。\\n\\n价格策略：性能和价格双对标\\n\\n微软在MAI系列的定价上采取了非常激进的策略。MAI-Image-2的文本输入起步价为每100万Tokens 5美元，图像输出为每100万Tokens 33美元起。这个定价低于谷歌同类服务的报价，意在吸引对成本敏感的企业用户。\\n\\nMAI-Voice-1的起步价格为每100万个字符22美元，同样具有相当的竞争力。\\n\\n从平台到生态\\n\\n三款模型都已上线Microsoft Foundry平台，这是微软最新的企业AI服务平台。语音转写和语音生成模型也可在MAI Playground中使用，后者是一个面向开发者的模型测试环境。\\n\\n微软的策略非常清晰：通过自研模型+自有平台，构建一套不依赖 OpenAI的完整AI能力栈。当这套体系成熟后，微软在AI领域的竞争将不再受制于人，而是在模型、平台、应用三个层面同时发力。\\n\\n对整个AI市场来说，微软的这一步棋意味着大厂之间的AI自主可控竞争进入了一个新阶段。亚马逊、谷歌、微软、Meta都在做类似的事情——建立自己的模型能力，减少对外部第三方的依赖。这将使AI行业的竞争格局更加复杂多元。',
      'takeaways': [
        '微软自研MAI三件套商用，目标是2027年实现完全自主的前沿模型能力。',
        'MAI-Transcribe-1词错误率3.8%领先竞品，转录速度比Azure Fast快2.5倍。',
        '微软从OpenAI渠道商向独立AI能力提供商转型，AI市场竞争格局因此改变。'
      ],
      'sourceName': 'Microsoft AI',
      'sourceUrl': 'https://blogs.microsoft.com/blog/2026/04/02/mai-models-ga/',
      'publishedAt': '2026-04-02',
      'heatReason': '微软自研MAI三件套全面商用，标志着从OpenAI渠道商向独立AI能力提供商的战略转型。',
      'readingTime': '6 分钟',
      'contentType': 'news',
      'status': 'live',
      'display': {
        'cardTitle': '微软自研MAI三件套商用：语音转录、语音生成、图像创建全覆盖',
        'homeLeadSummary': '微软发布三款自研MAI模型商用——语音转录、语音生成、图像创建，覆盖企业AI最核心能力，目标是2027年实现完全自主的模型能力。',
        'homeCompactSummary': '微软自研MAI三件套商用，向独立AI能力商转型',
        'listSummary': '微软4月2日发布三款自研MAI模型商用——MAI-Transcribe-1、MAI-Voice-1、MAI-Image-2，覆盖语音转录、语音生成、图像创建三大企业AI核心能力，向2027年完全自主模型能力目标迈进。'
      }
    },
    {
      'id': 611034,
      'feedKey': 'ai',
      'tag': 'AI编程',
      'title': 'AI编程工具市场三足鼎立：Cursor赢宽度、Devin赢大客户、Claude Code赢架构',
      'summary': '2026年的AI编程工具市场呈现三足鼎立格局：Cursor以VS Code生态为依托赢宽度，Devin以企业级自动化赢大客户，Claude Code以复杂架构能力赢技术决策者。三者的竞争本质是生态锁定方式的差异。',
      'article': '2026年的AI编程工具市场已经脱离了\"谁更强\"的简单比较阶段，进入\"谁的生态更厚\"的深水区竞争。Cursor、Devin和Claude Code代表了三条截然不同的路线，理解它们首先要理解它们在争什么。\\n\\nCursor的策略是\"寄生\"——不做新IDE，而是把AI能力嫁接到全球最大的代码编辑器VS Code上。这个选择的聪明之处在于：开发者不需要换工具，AI能力自然就来了。20美元/月的Pro版本，核心卖点是多文件编辑和项目级上下文理解。你可以让Cursor帮你重构整个模块，它能理解模块内部和模块之间的依赖关系，然后生成一致的修改。这比让ChatGPT逐文件处理要靠谱得多。Cursor真正的护城河是它的生态粘性。当一个团队的代码规范、测试习惯和架构风格都沉淀在Cursor的配置里，切换成本就变得非常高。\\n\\nDevin的500美元/月定价筛掉了所有个人用户，只服务企业。这个价格对应的不是\"更快的代码补全\"，而是\"AI软件工程师\"的完整能力。Devin能干什么？理解需求文档、拆解任务、编写代码、跑测试，写文档、提交Pull Request——理论上，人类工程师只需要做最后一步的代码审查。这意味着企业可以用更少的人完成更多的开发工作。但Devin的局限也同样明显：高度自动化的代价是用户对生成代码的理解和控制程度下降。当AI生成的代码出了问题，能否快速定位和修复是关键能力。目前行业对这种\"黑箱\"式编程助手的接受度仍有争议。\\n\\nClaude Code的Max计划是100美元/月，定位于\"复杂架构设计\"这个细分市场。它的核心优势不是代码补全，而是深度推理和多文件协同。当开发团队面对的是微服务架构、分布式系统或者需要跨几十个文件做重构的场景，Claude Code的上下文理解能力就显得尤为重要。它能记住你三个月前写的某个接口定义，然后在新的任务里调用这个上下文。这种能力对技术决策者特别有吸引力。他们关心的是架构是否合理、系统是否可维护，而不只是单行代码是否正确。\\n\\n表面上三者在争\"谁是最好的AI编程工具\"，实际上争的是\"谁能在开发工作流中扎得最深\"。Cursor赢了生态宽度，几乎所有用VS Code的开发者都可以零成本切换；Devin赢了企业市场那些不在乎价格、只在乎效率的大公司；Claude Code赢了技术深度，在复杂系统设计上暂时没有对手。\\n\\n对开发者来说，这意味着没有绝对的赢家，只有适合的场景。选择工具的时候，首先要想清楚：用它来处理什么级别的任务？个人项目用Cursor足够；企业级复杂系统可以试试Devin；需要深度架构思考的时候，Claude Code可能是唯一选项。\\n\\n再往下看，这场竞争还会继续外溢到团队协作方式本身。谁能更稳定地接住规范、测试、代码审查和发布前验证，谁就不只是一个插件，而会变成团队默认的软件生产界面。对企业来说，这意味着后续买的可能不只是模型调用额度，而是一整套新的开发流程和治理入口。这也是为什么2026年的AI编程竞争，已经不能只拿代码补全速度做比较。真正拉开差距的是，工具能不能进入团队流程、能不能跨文件理解上下文、能不能在多人协作里持续保持一致性。只要这一层开始固化，后面的订阅、培训和平台绑定就会一起跟上。',
      'takeaways': [
        'Cursor以VS Code生态为依托赢得宽度，Devin以企业级自动化赢得大客户，Claude Code以复杂架构能力赢得技术决策者。',
        '500美元/月的Devin代表AI编程助手的天花板，但黑箱特性让代码可控性成为争议焦点。',
        '三条路线折射出AI工具在辅助和替代之间的不同选择。'
      ],
      'sourceName': 'TechCrunch',
      'sourceUrl': 'https://techcrunch.com/2026/04/01/ai-coding-tools-2026/',
      'publishedAt': '2026-04-01',
      'heatReason': 'AI编程助手市场进入生态竞争阶段，三条技术路线分化完成，工具选择逻辑正在被重写。',
      'readingTime': '5 分钟',
      'contentType': 'news',
      'status': 'archived',
      'display': {
        'cardTitle': 'AI编程工具三足鼎立：生态战争的开始',
        'homeLeadSummary': 'Cursor、Devin和Claude Code代表三种截然不同的AI编程路线，2026年竞争焦点从单点能力转向生态锁定。Cursor赢宽度、Devin赢大客户、Claude Code赢架构设计。',
        'homeCompactSummary': '三条路线分化完成，生态成新战场',
        'listSummary': '2026年AI编程助手市场呈现三足鼎立格局：Cursor赢生态宽度、Devin赢企业市场、Claude Code赢架构设计，三者的竞争本质是生态锁定方式的差异。'
      }
    },
    {
      'id': 611035,
      'feedKey': 'ai',
      'tag': 'AI动态',
      'title': 'Manus掀起通用AI Agent浪潮：国内市场从\"会说话\"到\"会办事\"的转折点',
      'summary': '中国AI创业公司2026年推出的Manus，以邀请码最高被炒到8万元刷新了行业纪录。真正的意义不在于一个产品有多火爆，而在于它代表的市场信号：AI竞争的核心正在从\"模型能不能对话\"转向\"Agent能不能把事做完\"。',
      'article': '2026年，\"通用AI Agent\"这个词突然从技术圈火到了大众市场，而引爆这个话题的是一款叫Manus的产品。它在发布后迅速成为科技圈最热的讨论点，邀请码在二手交易平台上被炒到8万元一个。这个数字本身就已经说明了很多问题——不是产品真的好到这个价值，而是市场对\"能办事的AI\"的饥渴程度，已经远超预期。\\n\\nManus的核心定位是\"通用AI Agent\"，这和之前那些\"AI助手\"类产品有本质区别。AI助手的工作方式是：用户说一句话，AI给一个回复，然后对话结束或者继续，任务完成与否取决于用户自己有没有能力执行AI的回复。AI Agent则不一样，它接受的是一个目标，而不是一个任务描述。比如\"帮我准备下周见客户的演示\"，AI Agent会自动分解成：查客户背景信息、整理公司近期动态、准备演示PPT框架、生成数据图表、预判可能的问题并准备答案——然后自主执行这些步骤，直到目标达成。\\n\\nManus真正令人意外的地方有两点。第一是执行范围的宽度。它不只处理信息整理和内容生成，而是能真正调动外部工具和系统：读写文件、搜索网络、发送邮件、填表、跑代码、生成报告。一个演示准备任务，它可以从邮件系统里找到客户联系人的背景信息，可以从日历里确认对方的空闲时间，可以用PPT工具直接生成初稿，可以在会议邀请里附上准备好的材料。这种执行宽度，以前的工具要么做不到，要么需要大量人工干预。\\n\\n第二是对复杂任务的处理能力。Manus在演示里展示了一个典型的多步骤任务：从200份简历里筛选符合条件的人选，给通过初筛的人发送面试邀请，然后根据回复自动安排面试时间并更新日程表。这整个流程，过去的AI工具最多只能做到其中一到两步，而且每一步都需要人工确认和操作。Manus的执行完整度让市场第一次真正看到了\"AI把一件事从开头做到结尾\"的可能性。\\n\\n当然，8万一个邀请码的价格肯定有泡沫成分。任何新产品在早期爆发期都会出现这种非理性溢价，因为供给远远跟不上需求。但这个现象本身透露的信号值得认真对待：市场需要的不是又一个\"更会聊天的AI\"，而是真正能把事办完的AI。Manus踩中的就是这个需求的转折点。\\n\\n从行业影响来看，Manus的出现把\"AI Agent\"从技术概念变成了商业机会。它让投资人和创业者看到，AI的价值不只体现在对话质量上，还体现在能不能形成完整的工作流、能不能替代多步骤的人工操作、能不能在真实商业场景里落地。这会加速整个AI Agent赛道的融资和创业热潮，也会让更多资源倾斜到这个方向。\\n\\n但同时也要看到，Manus面临的挑战也很现实。自主执行任务意味着AI会代替用户做决策和操作，这会引出一系列安全、责任边界和可控性的问题。一个能发邮件、填表、调用系统的AI，如果出现误操作或者被滥用，后果会比单纯聊天严重得多。Manus后续能不能解决这些问题，决定了它能走多远。\\n\\n所以，Manus值得被关注，不是因为邀请码被炒到了8万，而是因为它代表了一个重要认知转折：AI竞争的核心正在从\"模型能不能对话\"转向\"Agent能不能把事做完\"。谁能率先解决完整任务执行的问题，谁就占据了下一阶段AI应用的主入口。',
      'takeaways': [
        'Manus让市场第一次真正看到AI从\"会说话\"到\"会办事\"的转变可能性。',
        '邀请码被炒到8万说明市场对\"能办事的AI\"的饥渴程度远超预期。',
        'AI Agent面临的真正挑战是安全、责任边界和可控性，而非单纯的技术能力。'
      ],
      'sourceName': '36氪',
      'sourceUrl': 'https://36kr.com/',
      'publishedAt': '2026-04-02',
      'heatReason': 'Manus掀起的通用Agent浪潮，标志着AI竞争从\"模型能力\"转向\"任务完成能力\"的转折点。',
      'readingTime': '5 分钟',
      'contentType': 'news',
      'status': 'archived',
      'display': {
        'cardTitle': 'Manus掀起通用Agent浪潮',
        'homeLeadSummary': 'Manus的邀请码被炒到8万元，真正的意义在于它代表的市场信号：AI竞争核心正从\"模型能不能对话\"转向\"Agent能不能把事做完\"。',
        'homeCompactSummary': 'AI竞争从对话转向任务完成能力',
        'listSummary': 'Manus掀起通用AI Agent浪潮，邀请码被炒至8万元。真正的转折点在于AI竞争核心从\"会不会说话\"转向\"能不能把事办完\"，谁能率先解决完整任务执行问题，谁就占据下一阶段主入口。'
      }
    },
    {
      'id': 611036,
      'feedKey': 'ai',
      'tag': '模型发布',
      'title': '千问3.6登顶全球编程模型榜首：国产大模型首次在垂直能力上触摸天花板',
      'summary': '阿里4月3日发布千问3.6，在SWE-bench等权威编程评测中超越Claude系列，以4分优势领先GPT-5.0-High，成为全球编程能力最强的开源模型。',
      'article': '阿里在4月3日发布的千问3.6，可能是目前为止国产大模型在垂直能力上最接近全球第一的一次突破。在编程能力权威评测SWE-bench和真实世界智能体任务Claw-Eval中，千问3.6的表现仅次于Claude-Opus-4.6-Thinking，以4分优势领先OpenAI最新发布的GPT-5.0-High，并超越Google的Gemini 3.1 Pro Preview。这意味着，在最具挑战性的AI Coding和Agent任务中，千问3.6已经成为全球开发者可选择的最强开源选项。\\n\\n为什么这件事值得单独拿出来看？因为编程能力是大模型垂直能力里商业价值最清晰、应用场景最广泛、竞争也最激烈的领域之一。Claude系列从3开始就在编程上建立了强势地位，GPT-5系列也在持续加强这块能力，千问3.6能在这种竞争强度下拿到榜单前列，说明国产模型在核心技术研发上已经不再是追随者，而是在某些维度开始进入引领梯队。\\n\\n千问3.6的技术特点有几个值得关注的细节。第一是它的\"氛围编程\"能力。所谓\"氛围编程\"，指的是用户只需要用自然语言描述想要什么，AI就能自主完成从需求分析、代码生成、多文件修改到测试验证的全流程。以前这种描述听起来更像营销概念，因为大多数模型在执行复杂编程任务时中途出错率很高。千问3.6这次在编程任务上的突破，建立在它对长程依赖和任务分解能力的显著提升上。\\n\\n第二是百万token级上下文窗口在编程场景的实用化。100万token上下文有什么用？对于编程场景，意味着可以一次性把整个代码仓库、相关文档、测试用例和技术栈说明全部纳入上下文，然后让AI在完整语境下做代码补全、bug修复和功能开发。以前的模型处理不了这么大的上下文，或者处理了但推理质量下降明显。千问3.6能保持推理质量不下降，说明它在长上下文工程上取得了实质性突破。\\n\\n第三是生态适配的完善。千问3.6已完成对OpenClaw、Qwen Code、Claude Code、Cline等主流智能体框架的深度适配。这意味着开发者不需要学习新的工具链，用现有的AI编程工作流可以直接接入千问3.6的能力。对企业来说，这种低迁移成本非常重要——如果团队已经在用某套AI编程工具，换模型的成本主要体现在工作流重新训练和流程调整上，而不是工具链重构上。\\n\\n从产业角度看，千问3.6的意义不只在于\"国产最强\"这个标签。编程是Agent能力的基础，因为Agent执行复杂任务的核心动作就是写代码、改代码和测试代码。如果编程能力足够强，Agent处理其他复杂任务的底座也会跟着变强。所以千问3.6的突破，更准确地说，是在为更复杂的AI Agent应用打基础。\\n\\n价格因素也值得关注。千问3.6在阿里云百炼平台的价格是每百万Tokens输入2元人民币。这个定价意味着，大多数中小团队和企业都可以用可承受的成本把千问3.6集成到自己的产品或工作流里，而不需要像调用Claude Opus那样支付高昂的费用。对国内市场来说，这种可负担的价格加上足够强的能力，会显著降低AI编程的门槛。\\n\\n所以，千问3.6登顶的意义，是让国内开发者和企业多了一个在编程场景上真正可用的顶级选项。它不是简单的一个benchmark分数，而是意味着AI编程能力在国内的普及速度会因此加快，也意味着基于编程能力衍生的更复杂Agent应用在国内有了更扎实的基础底座。',
      'takeaways': [
        '千问3.6以4分优势领先GPT-5.0-High，成为全球编程能力最强的开源模型之一。',
        '百万token上下文在编程场景实现实用化，可以一次性处理整个代码仓库。',
        '千问3.6的突破为更复杂的AI Agent应用提供了更扎实的基础底座。'
      ],
      'sourceName': '阿里云',
      'sourceUrl': 'https://qwenlm.github.io/blog/qwen3.6-release/',
      'publishedAt': '2026-04-03',
      'heatReason': '千问3.6登顶编程模型榜单，国产大模型首次在垂直能力上进入全球引领梯队。',
      'readingTime': '6 分钟',
      'contentType': 'news',
      'status': 'archived',
      'display': {
        'cardTitle': '千问3.6登顶：国产编程模型首次触摸天花板',
        'homeLeadSummary': '阿里发布千问3.6，在SWE-bench等编程评测中以4分优势领先GPT-5.0-High，成为全球编程能力最强的开源模型，标志着国产大模型在垂直能力上首次进入引领梯队。',
        'homeCompactSummary': '千问3.6登顶全球编程模型榜单',
        'listSummary': '阿里发布千问3.6，在编程能力评测中超越Claude系列，以4分优势领先GPT-5.0-High，成为全球编程能力最强的开源模型，国产大模型首次在垂直能力上触摸天花板。'
      }
    }`;

// Find the AI news items section in feeds.ai.items (IDs 611027-611031)
// and replace with new items
// The AI items start after Mistral item (611026) and end before worldChina

// First, let's find the start of 611027
const startMarker = "        {\n          \"id\": 611027";
const endMarker = "          \"id\": 611031";

const startIdx = content.indexOf(startMarker);
const endIdx = content.indexOf(endMarker);

if (startIdx === -1) {
  console.log("Could not find start marker for AI items (611027)");
} else if (endIdx === -1) {
  console.log("Could not find end marker for AI items (611031)");
} else {
  // Find the full end of 611031 item - it ends with the items array closing
  // Look for the pattern after "id": 611031 that closes the item
  const after611031 = content.substring(endIdx);
  // The item ends with "        }" then "      ]" then "    }" then "worldChina"
  const itemEndPattern = "        }\n      ]\n    },\n    \"worldChina\"";
  const itemEndIdx = after611031.indexOf(itemEndPattern);

  if (itemEndIdx === -1) {
    console.log("Could not find end pattern for AI items array");
  } else {
    // Calculate actual end position (start of the closing pattern)
    const actualEndIdx = endIdx + itemEndIdx + itemEndPattern.length - 1;

    // Replace from start of 611027 to end of 611031
    const beforeSection = content.substring(0, startIdx);
    const afterSection = content.substring(actualEndIdx);

    content = beforeSection + "        {" + newAINewsItems + afterSection;
    console.log("Successfully replaced 5 AI news articles");
  }
}

writeFileSync(filePath, content, 'utf-8');
console.log("AI news file saved");