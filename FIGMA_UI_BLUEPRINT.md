# AI Insights Figma UI Blueprint

## Goal

把当前站点从“功能堆叠的资讯工具页”改成一套浅色、单屏优先、偏编辑台气质的个人信息获取平台。核心不是做成 SaaS 卡片墙，而是做成一个：

- 早上打开就能先看 3 条最重要内容
- 一眼分清 AI / 新闻 / 摘录 / 知识库
- 文章页适合深读、划词、批注
- 笔记页像研究工作台，而不是纯表单

这份文档按 Figma 页面和组件的方式组织，后续可以直接照着搭页面。

## Diagnosis

当前 UI 的问题不是“颜色不对”这么简单，而是结构层级不稳：

- 首页是功能容器，不是信息入口
- 首屏缺少一个明确的阅读焦点
- 导航、动作、统计信息都在抢注意力
- 列表区域过于卡片化，信息密度低
- 文章页正文区和操作区的主次关系不清
- 笔记页像数据录入页，不像知识沉淀页

## Visual Thesis

浅色晨报编辑台。

关键词：

- calm
- editorial
- disciplined
- intelligent
- not cute
- not dashboardy

视觉参考方向不是普通资讯 App，而是“门户首页 + 编辑部工作台 + 研究阅读器”的混合体。

## Art Direction

### Color

- Canvas: warm light gray, not pure white
- Primary surface: white
- Stroke: low-contrast gray with a slight warm tint
- Main text: near-black
- Secondary text: cool gray
- Accent: one desaturated blue only
- Critical action: same blue, no second accent color

Suggested palette:

- `bg/canvas`: `#F4F2EC`
- `bg/surface`: `#FFFFFF`
- `bg/subtle`: `#F8F7F3`
- `line/default`: `#DDD7C9`
- `text/primary`: `#151821`
- `text/secondary`: `#5E6573`
- `text/tertiary`: `#8A90A0`
- `accent/blue`: `#4F7CFF`
- `accent/blue-soft`: `#EAF0FF`
- `tag/warm`: `#F6EFE2`

### Typography

Use three roles:

- Brand / navigation: `Space Grotesk`
- UI / labels / metadata: `IBM Plex Sans SC`
- Long-form article body in Figma proposal: `Source Han Serif SC` or `Noto Serif SC`

Type hierarchy:

- Brand H1: 44 / 48 semibold
- Page section title: 28 / 34 semibold
- Lead story title: 34 / 40 semibold
- Story row title: 22 / 30 semibold
- Body text: 18 / 34 regular
- Meta text: 13 / 18 medium
- Tiny labels: 11 / 16 medium, uppercase optional

### Shape

- Avoid rounded-pill overload
- Main panels: radius 16
- Secondary controls: radius 999 for chips, but sparingly
- Buttons should feel editorial, not bubbly

### Motion

Only 3 motion ideas:

- Home first-load: lead story and secondary items reveal with a short stagger
- Section page: filter bar and list rows fade upward on view change
- Article page: selection toolbar appears near selection with tight scale/fade

## Information Architecture

### Primary Areas

1. Home
2. AI section
3. News section
4. Highlights
5. Knowledge
6. Article
7. Auth

### Home Rule

Home must remain single-screen on desktop.

Home only does three things:

- show today’s 3 must-read stories
- provide direct entry into AI / News / Highlights
- show one compact “continue working” strip

Do not put long lists on the homepage.

## Figma Pages

Create these Figma pages:

1. `00 Foundations`
2. `01 Components`
3. `10 Home`
4. `11 Section - AI`
5. `12 Section - News`
6. `13 Highlights`
7. `14 Knowledge`
8. `15 Article`
9. `16 Auth`

## Foundations

### Grid

- Desktop frame: `1440 x 960`
- Content max width: `1280`
- Page padding: `24`
- Layout columns: `88 / 1fr / 320`

Use this shell:

- Left rail: fixed narrow section rail
- Main content: dominant reading/work area
- Right utility column: only when truly needed

### Spacing Scale

- `4, 8, 12, 16, 20, 24, 32, 40, 48, 64`

### Elevation

Use almost no shadow.

- Surface separation should come from fill contrast and border lines
- Only modal and floating selection toolbar get a soft shadow

## Page 10: Home

### Frame

- `1440 x 960`
- No vertical overflow

### Layout

- Header: 72h
- Body top padding: 18
- Left rail: 88w
- Main stage: 1 large lead story + 2 compact stories
- Bottom strip: one shallow work row, not cards

### Sections

#### Header

Left:

- product mark
- `AI Insights`
- small subtitle `Personal Intel OS`

Center:

- top links `AI / 新闻 / 摘录`

Right:

- login/register or profile name
- `写笔记`

#### Left Rail

Text only, no icon letters.

Items:

- 首页
- AI
- 新闻
- 摘录
- 知识库
- 收藏
- 稍后读
- 洞察

Use one strong active state:

- blue fill
- white text

Inactive items:

- transparent
- dark text
- subtle hover fill

#### Main Stage

Top title row:

- `今日必读`
- refresh timestamp
- source count

Main grid:

- left 60%: one lead story
- right 40%: two stacked secondary stories

Lead story structure:

- deck + source + date
- title
- 2-line summary
- 2 takeaway tags
- bottom actions `阅读全文 / 去批注`

Secondary stories:

- tighter vertical density
- no heavy card chrome
- use white surface with border only

#### Bottom Work Strip

This replaces all useless side statistics.

Three equal modules:

- `继续阅读`
- `最近批注`
- `快速写笔记`

Each module should be one shallow strip, not a deep card.

## Page 11: Section - AI

### Purpose

High-density reading list for AI stories.

### Layout

- Same shell as home
- No homepage hero
- One section header
- One toolbar
- One list

### Toolbar

- section title
- search input
- only unread toggle
- sort select

### List Style

Do not use large marketing cards.

Use editorial rows:

- metadata row
- title
- 2-line summary
- compact action row

Every 5th item can become a larger “lead row” for rhythm.

## Page 12: Section - News

Same structure as AI section, but deck labels become clearer:

- 世界 / 中国
- 商业科技
- 热搜流行
- 创作者情报

News should visually read a bit more like a bulletin board:

- tighter rows
- lighter fills
- clearer source/date rhythm

## Page 13: Highlights

### Purpose

Not a feed. This is your excerpt shelf.

### Layout

- left: filter chips or grouped time sections
- main: excerpt list

### Highlight Cell

- quote first
- source article second
- your note third
- action row last

The quote must be visually dominant.

Use oversized quotation marks or a left rule instead of a full card feel.

## Page 14: Knowledge

### Purpose

Split-view note workspace.

### Layout

- left column 360w: note list
- right column flexible: editor / note detail

### Left Column

- search
- tags
- note list sorted by updated time

### Right Column

States:

- compose empty
- editing note
- viewing linked selection note

Selection note display:

- original quoted sentence
- source article link
- your annotation body
- related tags

This page should feel like a research notebook, not a CMS backend.

## Page 15: Article

### Purpose

Deep reading first, tools second.

### Layout

- header band
- centered reading column
- max readable text width around 760
- black serif body text

### Top Area

- title
- source
- date
- reading time
- back link

### Reading Surface

- white sheet
- thin border
- large body line-height
- comfortable paragraph gaps

### Inline Actions

Do not park AI/chat/share tools in a sidebar.

Selection interaction:

- user selects sentence
- floating toolbar appears near selection

Toolbar actions:

- 复制
- AI 对话
- 摘句分析图
- 写笔记

### Annotation State

Sentences with notes should use a subtle blue underline or wave underline.

Hovering the sentence can show a tiny note preview.

## Page 16: Auth

### Auth Modal

Tabbed modal:

- 登录
- 注册

Register fields:

- 名字
- 邮箱
- 验证码
- 设置密码

Login fields:

- 邮箱或名字
- 密码

After login, top-right area becomes a profile chip only.

Click profile chip:

- dropdown with `退出登录`

## Component Library

Create these components in `01 Components`:

1. `Header / Desktop`
2. `Rail / Item`
3. `Button / Primary`
4. `Button / Secondary`
5. `Chip / Meta`
6. `Input / Search`
7. `Select / Sort`
8. `Story / Lead`
9. `Story / Row`
10. `Story / Compact`
11. `Highlight / Item`
12. `Note / List Item`
13. `Note / Detail`
14. `Selection Toolbar`
15. `Auth Modal`
16. `Status Pill`

## State Rules

### Active States

- Active rail item: blue fill + white text
- Active chip: blue text + blue-soft background
- Read story: lower contrast title and meta
- Favorited story: show one compact label only

### Empty States

All empty states should be plain and calm:

- one title
- one supporting sentence
- one action

No illustrations are required.

## Copy Direction

Keep product copy utilitarian.

Good:

- 今日必读
- 继续阅读
- 最近批注
- 来源
- 更新时间
- 原始来源

Avoid:

- 口号式营销文案
- 夸张副标题
- SaaS 式功能自夸

## Responsive Rules

### Desktop

- Home remains single-screen
- Rail visible
- Article centered

### Tablet

- Rail compresses
- Home becomes vertical 1 + 2 stack

### Mobile

- Rail becomes top segmented nav
- Home can scroll
- Article actions remain floating on selection

## Recommended Build Order

1. Foundations
2. Header + rail
3. Home
4. AI section
5. News section
6. Article
7. Highlights
8. Knowledge
9. Auth

## Implementation Notes

When this gets pushed into Figma or code:

- keep the homepage single-screen on desktop
- cut all nonessential stats from first view
- prefer rows and structured sections over stacked cards
- preserve the current product structure, but make it feel like one system

## One Sentence Summary

这套 UI 应该像一个浅色的私人晨报编辑台，而不是一个塞满功能卡片的资讯面板。
