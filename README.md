<div align="center">
  <img src="docs/cover.svg" width="100%" alt="拾光 Studio · AI 电商内容运营平台" />
  <p><a href="https://darkhummingbird.github.io/shiguang-studio/"><strong>在线体验 ↗</strong></a>　 ·　 <a href="#产品体验">产品体验</a>　 ·　 <a href="#本地运行">本地运行</a>　 ·　 <a href="docs/操作手册.md">操作手册</a>　 ·　 <a href="docs/公开说明.md">开发与验证</a></p>
</div>

## 拾光 · AI 电商内容运营平台

一条带货视频上线一周后，团队想知道「这个选题值得再拍一条吗？」运营能翻到当时的竞品链接，剪辑手里有好几版成片，投放同事还有一张报表。最难对上的，往往是哪条判断、哪一版内容，带来了哪一组结果。

我为中小电商团队设计并开发了**拾光**。它把选题依据、商品证据、分镜版本、审核意见和发布表现连在一起。以抖音短视频为主，也支持小红书图文和视频笔记。

我的设计原则是让 AI 和自动化工具承担搜集、整理与重复操作，让人决定做什么、花多少预算，并对卖点和发布内容把关。

![运营工作台，今日简报汇总监测内容、竞品异动、候选选题和制作任务](docs/R1-home.png)

## 产品体验

### 用一句话安排推广

在「运营工作台 → 今日简报 → 进入总控」输入一条推广需求。

> 下周推广去渍喷雾，预算 300 元，抖音 5 条，小红书 3 篇。

情报助手找出可参考的作品，策划助手给出不同的创作角度。核对商品规格、账号和预算后，勾选要做的稿件，确认后由创作助手分别建稿。审片助手标出文案中的规格冲突和风险表达，复盘助手根据回填数据提出下一轮实验建议。五类助手通过本地规则与工具协作，选题、核准和发布由人决定。

<details>
<summary><strong>查看运营总控、方案预览、审片与七日复盘</strong></summary>

| 核对推广任务 | 逐稿选择创作方向 |
| --- | --- |
| ![运营总控](docs/助手-运营总控.png) | ![策划助手](docs/助手-策划.png) |
| **定位分镜中的规格冲突** | **回看七日表现与实验建议** |
| ![审片助手](docs/助手-审片.png) | ![复盘助手](docs/助手-复盘.png) |

</details>

### 从一件沾了咖啡的白衬衫开始

打开「日常研究所」，选中 **白衬衫沾上咖啡，第一步怎么做？**。这条选题可以带你走完一次内容运营流程。

<table>
<tr>
<td width="50%" valign="top">

**01　选题有依据**

点开推荐，查看原作品、来源和同期互动中位数。先判断这个角度能否用自己的商品证明，再决定是否建稿。

<img src="docs/审查-选题依据.png" alt="查看选题来源与互动基线" />

</td>
<td width="50%" valign="top">

**02　同题双端制作**

同一份商品资料生成两份独立草稿。抖音版用分镜讲清步骤，小红书版把步骤拆成图文卡片。

<img src="docs/R3-note.png" alt="小红书三页图文预览" />

</td>
</tr>
<tr>
<td valign="top">

**03　只改有问题的镜头**

调整第三镜的字幕、配音和画面，保留前两镜。送审时可以指定审核人，退回意见和修改说明随版本保存。

<img src="docs/高级-自由时间线.png" alt="多轨时间线与逐词字幕" />

</td>
<td valign="top">

**04　把结果带回下一次选题**

逐条查看发布后 2 小时、24 小时和 7 天的数据，回查订单、规格和审核版本。可以只改变开头，建立下一轮对照。

<img src="docs/高级-经营归因.png" alt="追溯订单和商品规格的归因关系" />

</td>
</tr>
</table>

<details>
<summary><strong>查看协作、审片与发布日历</strong></summary>

| 制作收到批注和退回意见 | 审核人核对商品资料和成片 |
| --- | --- |
| ![协作消息](docs/团队-协作消息.png) | ![指定审核](docs/团队-指定审核.png) |

[移动审片清单](docs/团队-移动核准.png) · [商品图层编辑](docs/1.0-商品图层.png) · [发布日历](docs/审查-发布日历.png)

</details>

### 几个关键设计选择

- **分开管理成片、版本和发布记录。** 一个核准版本可以对应多次发布，每条发布单独回收数据，避免把不同账号的成绩算在一起。
- **把批注留在具体镜头上。** 制作回应问题后重新送审，审核人能核对改动。负责人改派要留下原因，已批准的版本保留快照。
- **让经营指标可以追溯。** 支持多品牌、SKU、成本分摊、退款修订和自定义指标。遇到不同平台、投流条件或观察窗口，先检查是否可比。
- **给自动化设置停止条件。** 规则先预演，任务先核预算。遇到渠道响应超时，先核对原回执，避免重复执行。

## 本地运行

已在 macOS 上验证。需要 Node.js 24、PostgreSQL 16 命令行工具、Python 3、支持 H.264 的 FFmpeg 与中文字体。运行浏览器测试还需要 Google Chrome。

```bash
git clone https://github.com/DarkHummingbird/shiguang-studio.git
cd shiguang-studio
npm ci
npm start
```

看到拾光启动提示后，在项目目录另开终端运行 `open .local/进入拾光.html`。也可以在 Finder 里双击 **启动拾光.command**。

- 第一次体验建议选择「日常研究所 → 林晓 · 负责人」。想从头配置商品和账号，可以选择「空白团队」。
- 本机站点位于 `http://127.0.0.1:4317`。项目自行初始化本地数据库，登录入口、媒体和备份存放在 `.local/`，请勿分享或提交该目录。
- **运行范围**　1.0 提供开箱即用的本地体验。数据采集、模型和平台回执默认由本地适配器提供，无需 API 密钥，不会产生模型费用或向外发帖。项目读写、权限、任务队列、FFmpeg 合成、文件导出和指标计算均在本机执行。

## 工程实现

| 模块 | 技术与代码入口 |
| --- | --- |
| 工作台与编辑器 | [React + TypeScript](apps/web/main.tsx) · [多轨编辑](apps/web/scale.tsx) · [团队协作](apps/web/teamwork.tsx) |
| 服务与业务规则 | [Node.js + Express](api/server.mjs) · [审核](api/teamwork.mjs) · [发布回收](api/publishing.mjs) · [经营归因](api/attribution.mjs) |
| 数据与媒体 | [PostgreSQL 迁移](migrations) · [任务队列](workers/queue.mjs) · [FFmpeg 合成](workers/media) · [定时调度](workers/scheduler.mjs) |
| 外部接入 | [接口定义](api/adapters.ts) · [服务网关](api/gateway.mjs) · [本地渠道](api/sandbox.mjs) |

从源码开始阅读，可以先看三条可运行的场景测试。[运营总控与五类助手](test/browserMission.mjs)覆盖推广任务拆分、审片修正与复盘，[空白团队从建号到复盘](test/browserRelease.mjs)覆盖双端内容制作与再选题，[四人协作](test/browserTeam.mjs)覆盖分派、退回、重交、手机视口核准和回填。

[开发环境与测试命令](docs/公开说明.md) · [操作手册](docs/操作手册.md) · [第三方组件声明](docs/qwen-showrunner-MIT.txt)

---

**拾光 Studio**　·　产品设计与开发 [@DarkHummingbird](https://github.com/DarkHummingbird)
