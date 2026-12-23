# 合见 ACCORD

**一张截图，跟到客户点「验收通过」。**

Track a screenshot from the first comment to client sign-off. · v2.4.0 · designed by 笃问

**[▶ 免注册体验一轮验收 · Try the interactive demo](https://coolnetboy.github.io/accord-review/)**　·　[下载源码 ZIP](https://github.com/coolnetboy/accord-review/archive/refs/heads/main.zip)

[中文](#中文) · [English](#english) · [部署配置 / Deployment settings](#deployment-settings) · [许可 / License](LICENSE) · [联系 / Contact](mailto:coolnetboy@gmail.com)

## 中文

> 客户发来一张截图。“首页的「开始免费试用」按钮，最后两个字怎么不见了？”
>
> 两天后，开发说“改好了”。接下来，要把哪个版本发给谁？对方验过了吗？

**合见 ACCORD** 是给客户、开发人员和交付团队一起用的项目验收工具。点开这条反馈，就能看到客户圈出的按钮、开发提交的修复说明、新版本链接，以及客户最后的验收结论。

先试试[互动演示](https://coolnetboy.github.io/accord-review/)。用三次点击依次扮演客户、交付方，再切回客户，对照修复前后的按钮，确认文字是否完整。右上角可切换中文和英文。想拿自己的截图试试？[本地启动完整版](#本地体验)，粘贴一张图就能直接标注。

| 想做什么 | 在合见里怎么做 |
| --- | --- |
| 说明问题 | 拖入或粘贴截图，用框选、箭头、画笔和可移动文本框标注。也可以只写文字。 |
| 找到负责人 | 分配或认领任务，在讨论中引用回复、@ 成员、催修改或催验收。新消息集中在「提醒中心」。 |
| 提交一批修复 | 勾选已完成的条目，上传一份修改说明，发起一轮复验。 |
| 交付验收结果 | 在项目看板查看进度和成员权限，导出图文 HTML 或 CSV。用浏览器打印 HTML 即可保存 PDF。 |

### 本地体验

安装 **Node.js 22.13.0 或更高版本**及 npm。[下载并解压源码](https://github.com/coolnetboy/accord-review/archive/refs/heads/main.zip)，在源码根目录运行下方命令。

```sh
npm ci
npm run build
npm test
npm start
```

打开终端显示的地址，默认是 [127.0.0.1:4382](http://127.0.0.1:4382)。Windows 用户也可双击 `Preview.cmd`。本地体验无需配置密码，停止服务后体验数据会清空。

### 试一次完整验收

内置的「会议室预约」演示项目包含 19 个验收项和 34 条验收标准。保持本地服务运行，通过退出登录切换身份。

1. **甲方验收**　打开 P01「按参会人数筛选」，选择「要求修改」，写下“选择 8 人后仍能看到 4 人会议室”，提交反馈。
2. **交付方**　打开同一项，选择「直接发起复验」，填写“已按会议室容量筛选”，提交修改说明。
3. **甲方验收**　回到 P01 核对结果，选择「验收通过」并提交。打开「验收报告」查看本轮记录。

本地预览和构建时，程序会从 `samples/` 还原演示图卡。

### 部署到 Netlify

1. 将本仓库 Fork 到你的 GitHub 账号，在 Netlify 新建项目并导入该仓库的 `main` 分支。使用独立站点，保留 [netlify.toml](netlify.toml) 中的默认配置。
2. 在站点环境变量中设置 `ADMIN_PASSWORD`，确保函数运行时可以读取。保存后部署或重新部署。详细参数见[部署配置](#deployment-settings)。
3. 以 `admin` 和设置的初始密码登录。进入「项目管理」创建项目，再到「用户管理」邀请成员或审批注册，按项目分配甲方验收、开发人员、交付方或只读权限。
4. 如需让访客查看，使用「分享清单」设置访问密码，核对要分享的记录及附件。链接只读，72 小时后失效，也可提前撤销。

**资料保护**　本仓库的 `private/` 目录对仓库读者可见，仅放虚构示例。真实项目请在部署后的应用内创建。新上传的图片不会自动打码，分享前请检查截图、讨论和附件。

### 许可与联系

允许个人和企业免费使用、修改、部署和分发。请保留原始版权声明和署名，可为自己的改动另行署名。详见[项目许可](LICENSE)和[第三方声明](THIRD_PARTY_NOTICES.md)。

遇到问题请联系 [coolnetboy@gmail.com](mailto:coolnetboy@gmail.com)。请附上版本号和复现步骤，截图请先打码。

---

## English

> “Why is the text on the homepage’s “Start free trial” button cut off?”

Two days later a developer says it’s fixed. Which build should the client check? Has anyone signed off yet?

**ACCORD** keeps the marked-up screenshot, the fix, the build link and the client’s decision on one shared checklist item. It gives clients and delivery teams a record of each round of user acceptance testing (UAT).

**[Try a review in three clicks](https://coolnetboy.github.io/accord-review/?lang=en)** — flag the clipped button, submit a fix and compare the two versions before signing off. Switch between English and Chinese at any time. No account needed. To annotate your own screenshots, [run the full app locally](#run-locally).

- **Show the issue.** Paste or drop a screenshot, then add arrows, boxes, freehand marks or movable text. Text-only feedback works too.
- **Coordinate fixes.** Assign or claim work, quote a reply, mention a teammate with @, or send a reminder to fix or review an item.
- **Retest in batches.** Select completed items and attach one set of release notes for the whole batch.
- **Share the results.** Check progress and project permissions on the dashboard. Export an HTML report with screenshots or a CSV file. Print the HTML report to save a PDF.

### Run locally

Install **Node.js 22.13.0 or later** and npm. Run these commands from the repository root.

```sh
npm ci
npm run build
npm test
npm start
```

Open the URL printed in your terminal, usually [127.0.0.1:4382](http://127.0.0.1:4382). On Windows, you can also run `Preview.cmd`. The local demo uses in-memory storage and resets when the server stops.

### Walk through a review

The interface is in Simplified Chinese. The preview and build scripts restore the sample cards from `samples/`. The sample meeting room project includes 19 items and 34 acceptance criteria. Keep the server running and sign out between roles.

1. **Client reviewer (甲方验收)** — Open P01, select **要求修改** (Request changes), and report that rooms for four still appear when filtering for eight people. Submit the feedback.
2. **Delivery team (交付方)** — Open P01, choose **直接发起复验** (Request retest), describe the capacity filter fix and submit.
3. **Client reviewer (甲方验收)** — Check P01 again, select **验收通过** (Approve) and submit. Open **验收报告** (Acceptance report) to see the history.

### Deploy to Netlify

1. Fork the repository and import its `main` branch into a new Netlify project. Use the defaults in [netlify.toml](netlify.toml).
2. Set `ADMIN_PASSWORD` in the site environment, make it available to Functions, then deploy or redeploy. See [deployment settings](#deployment-settings).
3. Sign in as `admin` with that initial password. Create a project in **项目管理**. In **用户管理**, invite users or approve registrations and assign a reviewer, developer, delivery or viewer role per project.
4. For guest access, open **分享清单**, set a password and check which records and attachments to include. Read-only links expire after 72 hours and can be revoked earlier.

**Privacy** — Anyone who can read this repository can read `private/`. It contains fictional examples. Create real projects in the deployed app. New uploads are not automatically redacted. Review images, comments and attachments before sharing.

### License and support

Personal and commercial use, modification, deployment and redistribution are permitted. Keep the original copyright and attribution intact. You may credit your own changes separately. See the [license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).

For help, email [coolnetboy@gmail.com](mailto:coolnetboy@gmail.com) with your version, steps to reproduce and any redacted screenshots.

---

## Deployment settings

| 配置 / Setting | 值 / Value |
| --- | --- |
| 运行环境 / Runtime | Node.js ≥ 22.13.0 + npm · Netlify Functions + Netlify Blobs |
| 基础目录 / Base directory | 仓库根目录 / Repository root |
| 构建命令 / Build command | `npm run build` |
| 发布目录 / Publish directory | `public` |
| 函数目录 / Functions directory | `netlify/functions` |
| 初始管理员 / Initial admin | `admin` · `ADMIN_PASSWORD` (12–128 个字符 / characters) |
| 可选注册邮件提醒 / Optional registration emails | `RESEND_API_KEY` + `NOTIFY_FROM` + `ADMIN_NOTIFY_EMAIL` |

登录与存储依赖服务端。请部署完整仓库，仅上传 `public/` 无法运行完整应用。使用 Windows 脚本 `Deploy-Netlify.cmd` 时，请在本机妥善保管 `private/bootstrap.json`，不要提交到 Git。

Authentication and storage require the server functions. Deploy the full repository. Uploading `public/` alone omits the backend. If you use `Deploy-Netlify.cmd` on Windows, keep the generated `private/bootstrap.json` local and out of Git.

[Netlify 函数环境变量 / Function environment variables](https://docs.netlify.com/build/functions/environment-variables/)

©powered by duduAsk
