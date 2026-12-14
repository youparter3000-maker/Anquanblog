# 部署操作清单（GitHub + Cloudflare Pages）

这份清单是给操作者（你）一步步执行的。代码侧的准备工作已经全部完成，
剩下的步骤都需要在浏览器里点，无法由本地命令代替。

---

## 第 1 步：注册 Cloudflare 账号

1. 打开 https://dash.cloudflare.com/sign-up
2. 填邮箱 + 密码，点 Create Account
3. 去邮箱点验证链接

免费，不需要信用卡。

---

## 第 2 步：创建 GitHub 仓库

1. 打开 https://github.com/new
2. Repository name 填 `blog`（或你喜欢的名字）
3. **Private** 或 **Public** 都行
   - Public 的好处：Cloudflare 免费版对公开仓库没有限制
   - Private 也支持，Cloudflare 会请求授权
4. **不要**勾选 "Add a README file"、"Add .gitignore"、"Choose a license"
   —— 本地已经有内容了，勾了会产生冲突
5. 点 Create repository
6. 复制页面上显示的仓库地址，形如：
   `https://github.com/<你的用户名>/blog.git`

---

## 第 3 步：推送代码

在项目目录 `D:/web/blog` 执行（把地址换成你自己的）：

```bash
git remote add origin https://github.com/<你的用户名>/blog.git
git branch -M main
git push -u origin main
```

如果弹出登录窗口，用浏览器授权即可。

> 注意：`artifacts/`（25MB 验收证据）和 `.workbuddy-ai/`（本地工作区）
> 已经在 `.gitignore` 里排除，不会上传。

---

## 第 4 步：Cloudflare Pages 连接仓库

1. 登录 https://dash.cloudflare.com
2. 左侧菜单 → **Workers & Pages**
3. 点 **Create** → 选 **Pages** 标签 → **Connect to Git**
4. 授权 GitHub，选中刚才建的 `blog` 仓库
5. 点 **Begin setup**，然后按下表填：

| 字段 | 填什么 |
| --- | --- |
| Project name | `blog`（决定免费域名 `blog.pages.dev`，可改） |
| Production branch | `main` |
| Framework preset | `Astro` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | 留空 |

6. 展开 **Environment variables (advanced)**，加一条：

```
NODE_VERSION = 22
```

7. 点 **Save and Deploy**

首次构建约 1–2 分钟。成功后你会拿到一个地址：
`https://<project-name>.pages.dev`

---

## 第 5 步：验证部署结果

打开 `https://<project-name>.pages.dev`，确认：

- [ ] 首页能打开，排版正常
- [ ] 点进文章页，正文、代码块、表格都正常
- [ ] 页面**没有**左右两侧的广告虚线框（广告默认关闭，这是对的）
- [ ] 顶部有黄色横幅 "Provisional working title"（这是预期的，上线时再处理）
- [ ] 查看网页源代码，`<meta name="robots">` 是 `noindex, nofollow`

**这一步是 `noindex` 完全正确**——首次部署是 staging 状态，不该被搜索引擎收录。

---

## 第 6 步（之后做）：绑定你自己的域名

⚠️ 需要你先告诉我域名，我才能配 `SITE_ORIGIN`。
而且这一步必须同时决定：**用 `www` 还是不用 `www`**（只能选一次）。

流程概览：

1. Cloudflare Pages 项目 → **Custom domains** → **Set up a custom domain**
2. 填你的域名，Cloudflare 会告诉你需要加什么 DNS 记录
3. 去域名注册商（或 Cloudflare DNS）加记录
4. 等证书状态变成 **Active**
5. 回来在 Pages 的 **Settings → Environment variables** 里，
   给 **Production** 环境加这五个变量：

```
SITE_MODE=production
SITE_ORIGIN=https://your-domain.com
PRODUCTION_ORIGIN_CONFIRMED=yes
SEARCH_CONSOLE_CONFIRMED=yes
DOMAIN_DNS_CONFIRMED=yes
```

6. 触发一次重新部署（Deployments → Retry deployment）
7. 验证：

```bash
curl -s https://your-domain.com/ | grep -o '<meta name="robots" content="[^"]*"'
# 期望：<meta name="robots" content="index, follow"
```

**五个变量缺一个都会保持 noindex**——这是故意的，防止半配置状态下被收录。

---

## 常见问题

**构建失败：`Cannot find module`**
→ 检查 build command 是否为 `npm run build`，output directory 是否为 `dist`。

**构建失败：Node 版本不对**
→ 确认环境变量里有 `NODE_VERSION=22`。

**页面 404**
→ `build output directory` 填错。必须是 `dist`，不是 `dist/` 也不是 `.`。

**推送被拒：`rejected (fetch first)`**
→ 说明远端仓库已有内容（比如你勾了 README）。执行：
```bash
git pull --rebase origin main
git push origin main
```

**部署后 CSS 没生效**
→ `public/_headers` 已配好缓存策略，强制刷新一次（Ctrl+Shift+R）。
