# 港大 ACG 同好群指南（ACAHKU Circle Directory）

香港大学动漫联盟（ACAHKU）官方校园同好群导航站，纯静态前端部署（零后端、零外部字体依赖），支持繁简切换与互通搜索、群详情扫码及 QQ 群号一键复制。

---

## 目录结构

| 文件 / 目录 | 说明 |
| --- | --- |
| `index.html` | 页面结构、弹窗骨架及版本化静态资源入口（`?v=YYYYMMDDx`） |
| `styles.css` | 少年漫刊双色「動 × 燦」样式、暗色 FEVER 彩蛋主题与移动端适配 |
| `app.js` | 筛选排序、繁简切换/互搜、标签点击联动、弹窗上下群切换与动效交互 |
| `groups.js` | **日常运营唯一需要经常修改的文件**：全站配置、群管、群聊列表与更新日志 |
| `zh-convert.js` | 离线简繁转换词库（由 OpenCC 字典精简生成，无需外部依赖） |
| `assets/fonts/` | 自托管 `Barlow Condensed` 装饰英文字体（`.woff2`） |
| `assets/thumbs/` | 压缩后的 WebP 群头图、看板娘立绘与官网 Logo |
| `宣群资料/` | 各同好群入群二维码（微信群为群主个人微信二维码，QQ 群为群二维码） |
| `素材/` | 官方总群群管个人二维码及可下载的完整招新海报原图 |
| `_headers` | Cloudflare Pages 自定义 HTTP 缓存头配置 |
| `scripts/validate-site.mjs` | 自动化校验脚本（CI 与本地提交前检查） |

---

## 下届庄友维护指南

### 1. 新增 / 编辑一个同好群
1. 准备头图与二维码：
   - 群头图建议转为 **WebP（宽度 960px 左右、单文件控制在 300 KB 以内）**，放入 `assets/thumbs/banner-xxx.webp`。
   - 入群二维码放入 `宣群资料/`，建议单张图片 **小于 1.5 MiB**。
2. 编辑 `groups.js` 的 `groups` 数组，按顺序递增 `no`：
   ```js
   {
     id: 'your-group-id',       // 唯一英文短 ID，用于分享锚点 #group=your-group-id
     no: '17',                   // 两位或递增编号，全站唯一
     name: '新群名称',
     platform: '微信群',         // 只能填 '微信群' 或 'QQ群'
     admin: '群主昵称',
     tags: ['标签1', '标签2'],
     categories: ['anime'],      // 须匹配上方 categories[].id（不含 'all'）
     desc: '群聊简介文案（支持换行 \\n）',
     banner: 'assets/thumbs/banner-xxx.webp', // 无头图可填 null
     bannerPos: '50% 45%',       // 可选，调整头图裁剪重心
     qr: '宣群资料/QRxxx.jpg',
     qrSize: [888, 1131],        // 图片真实宽高 [width, height]（px）
     qqNumber: '123456789',      // 仅 QQ群 可填，详情页会自动显示「复制群号」按钮
     addedAt: '2026-12-10',      // 收录日期 YYYY-MM-DD
     isNew: true,                // 可选，是否显示 NEW! 角标
     keywords: '中文 英文 简称 搜索词'
   }
   ```
   > **提示**：页面内置繁简互通转换与检索，撰写 `groups.js` 文案时直接写**简体中文**即可，繁体访客或切换到「繁」模式会自动转换为港台繁体用词；请保留「**動 × 燦**」品牌字样不变。

### 2. 更新官方总群群管二维码或海报
- 替换 `素材/` 下对应的 `QR_*.jpg` 或 `Wechat promotion poster.jpg`，如尺寸改变请同步更新 `groups.js` 中的 `qrSize` / `posterSize`（完整海报缩略图对应 `assets/thumbs/official-poster.webp`）。

### 3. 写入更新日志与刷新缓存版本号
1. 在 `groups.js` 更新 `site.lastUpdatedLabel` 与 `site.lastUpdatedShort`。
2. 在 `updateLogs` 数组**最顶部**按 `YYYY-MM-DD HH:MM` 倒序插入一条新记录。
3. 每次修改了 `styles.css`、`app.js`、`groups.js` 或 `zh-convert.js`，建议同步把 `index.html` 中引用的 `?v=...` 参数改成新日期后缀，避免访客浏览器缓存旧文件。

### 4. 提交前本地校验（强烈推荐）
在仓库根目录执行（需安装 Node.js 22+）：
```bash
node scripts/validate-site.mjs
```
该脚本以及 GitHub Actions（[validate.yml](.github/workflows/validate.yml)）会自动检查：
- JS 语法是否正确、`groups.js` 字段是否合法（`id`/`no` 唯一、分类有效、日期与 `qrSize` 格式正确、`qqNumber` 仅限 QQ 群）
- 繁简转换核心词与品牌词是否准确
- HTML / CSS / JS / `groups.js` 引用的本地图片与字体文件是否全部存在
- 是否误留外链 Google Fonts、`.xlsx/.csv` 隐私表格、大于 1.5 MiB 的图片或未被引用的冗余文件

---

## 注意事项
- **不要提交 `.xlsx` / `.csv` 收集表格原件**：表内包含申请人邮箱、微信号/手机号等个人信息；仓库根目录 `.gitignore` 已屏蔽部分本地文档，CI 也会拦截表格提交。
- **Cloudflare Pages 部署**：直接绑定本仓库 `master` 分支，无需构建命令（Build output directory 填 `.`），`_headers` 会自动生效。

## 目录交互回归检查

- 在手机窄屏点首屏的「浏览」按钮，确认搜索栏置顶、键盘未弹出，按 Tab 可进入搜索框。
- 滚到末尾搜索「綜合閒聊」，确认首条结果出现在筛选栏下方。清空后切换平台、圈层或排序，确认首行仍然可见。
- 对比「明日方舟」与「＃明日方舟」。前者匹配关键词，后者只匹配完整标签。点击详情里的同一标签应取消筛选，且关闭弹窗。
- 选择 QQ 和最新收录后搜索「鸣潮」，查看不限圈层和平台的匹配群。确认保留搜索词和排序，再点「清除筛选」恢复默认目录。

## 触屏动效回归检查

- 清空会话后打开首页，开屏约 1 秒。点按可跳过，不能触发下层按钮。刷新、群聊直达链接、系统减少动态效果模式应跳过开屏。用 `?intro=1` 可在正常动效模式重播。
- 按住卡片观察下压反馈，从卡片上纵向滚动后检查没有残留按压样式或误开弹窗。展开筛选，检查箭头和两行选项的入场效果。
- 从群详情标题或介绍区域左滑、右滑，检查内容按方向切换，顶部和底部导航位置稳定。连续切换后核对群名、二维码、地址栏和当前序号。
- 从二维码、按钮或屏幕边缘起滑、双指缩放或上下滚动时，不应切群。筛选只剩一个群时不应切换。
- 在 844 × 390 横屏和 320 × 568 竖屏检查封面、标题和二维码互不遮挡。开启减少动态效果后仍可正常切群。
