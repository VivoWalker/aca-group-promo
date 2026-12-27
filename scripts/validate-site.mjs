#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const errors = [];
const fail = (msg) => errors.push(msg);

const readUtf8 = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

// 1. JS syntax checks
for (const jsFile of ['theme.js', 'zh-convert.js', 'groups.js', 'app.js', 'recap/recap.js', 'recap/imas/imas.js']) {
  try {
    execFileSync(process.execPath, ['--check', path.join(rootDir, jsFile)], { stdio: 'pipe' });
  } catch (err) {
    fail(`JS 语法错误 (${jsFile}): ${err.stderr?.toString() || err.message}`);
  }
}

// 2. Evaluate zh-convert.js & groups.js and run unit/schema checks
const sandbox = { window: {} };
try {
  vm.runInNewContext(readUtf8('zh-convert.js'), sandbox);
} catch (err) {
  fail(`无法加载 zh-convert.js: ${err.message}`);
}
try {
  vm.runInNewContext(readUtf8('groups.js'), sandbox);
} catch (err) {
  fail(`无法加载 groups.js: ${err.message}`);
}

const zh = sandbox.window.ACA_ZH;
const data = sandbox.window.ACA_DATA;

if (!zh || typeof zh.toTraditional !== 'function' || typeof zh.toSimplified !== 'function') {
  fail('zh-convert.js 未暴露 window.ACA_ZH.{toTraditional, toSimplified}');
} else {
  const checks = [
    ['品牌词保留', zh.toTraditional('動 × 燦'), '動 × 燦'],
    ['标题简转繁', zh.toTraditional('香港大学动漫联盟 · 港大 ACG 同好群指南'), '香港大學動漫聯盟 · 港大 ACG 同好群指南'],
    [
      '核心词简转繁',
      zh.toTraditional('动漫 二游 音游 绘画 鸣潮 里面 之后 发现 复制 手机端 加载中 米游 启航 成为'),
      '動漫 二遊 音遊 繪畫 鳴潮 裡面 之後 發現 複製 手機端 載入中 米遊 啟航 成為'
    ],
    [
      '繁转简检索归一',
      zh.toSimplified('動漫 輕小說 鳴潮 音遊 繪畫 進群 總群 裏面 團建'),
      '动漫 轻小说 鸣潮 音游 绘画 进群 总群 里面 团建'
    ]
  ];
  for (const [label, actual, expected] of checks) {
    if (actual !== expected) {
      fail(`繁简转换校验失败 [${label}]: 期望 "${expected}", 实际 "${actual}"`);
    }
  }
}

const referencedAssets = new Set();
const addRef = (raw, source) => {
  if (!raw || typeof raw !== 'string') return;
  if (/^(https?:|mailto:|data:|#)/i.test(raw)) return;
  const clean = raw.split('?')[0].split('#')[0];
  if (!clean) return;
  let full = path.join(rootDir, clean);
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    const idxFile = path.posix.join(clean.replace(/\\/g, '/').replace(/\/$/, ''), 'index.html');
    referencedAssets.add(idxFile);
    full = path.join(rootDir, idxFile);
    if (!fs.existsSync(full)) {
      fail(`${source} 引用的目录入口不存在: ${idxFile}`);
    } else if (fs.statSync(full).size <= 0) {
      fail(`${source} 引用的目录入口为空: ${idxFile}`);
    }
    return;
  }
  referencedAssets.add(clean);
  if (!fs.existsSync(full)) {
    fail(`${source} 引用的文件不存在: ${clean}`);
  } else if (fs.statSync(full).size <= 0) {
    fail(`${source} 引用的文件为空: ${clean}`);
  }
};

if (!data || typeof data !== 'object') {
  fail('groups.js 未正确定义 window.ACA_DATA');
} else {
  const { site, officialAdmins, categories, groups, updateLogs } = data;

  for (const field of ['orgName', 'orgUrl', 'submitUrl', 'posterThumb', 'posterFull', 'lastUpdatedLabel', 'lastUpdatedShort']) {
    if (!site?.[field] || typeof site[field] !== 'string') {
      fail(`site.${field} 缺失或非字符串`);
    }
  }
  if (!Array.isArray(site?.posterSize) || site.posterSize.length !== 2 || !site.posterSize.every((n) => Number.isInteger(n) && n > 0)) {
    fail('site.posterSize 必须为 [width, height] 正整数数组');
  }
  addRef(site?.posterThumb, 'site.posterThumb');
  addRef(site?.posterFull, 'site.posterFull');

  if (!Array.isArray(officialAdmins) || officialAdmins.length === 0) {
    fail('officialAdmins 不能为空');
  } else {
    const adminIds = new Set();
    for (const a of officialAdmins) {
      if (!a?.id || adminIds.has(a.id)) fail(`officialAdmins id 重复或缺失: ${a?.id}`);
      adminIds.add(a?.id);
      if (!a?.name || !a?.handle) fail(`officialAdmins[${a?.id}] 缺少 name 或 handle`);
      addRef(a?.avatar, `officialAdmins[${a?.id}].avatar`);
      addRef(a?.qr, `officialAdmins[${a?.id}].qr`);
      if (!Array.isArray(a?.qrSize) || a.qrSize.length !== 2 || !a.qrSize.every((n) => Number.isInteger(n) && n > 0)) {
        fail(`officialAdmins[${a?.id}].qrSize 必须为 [width, height] 正整数数组`);
      }
    }
  }

  const categoryIds = new Set();
  if (!Array.isArray(categories) || categories.length === 0) {
    fail('categories 不能为空');
  } else {
    for (const c of categories) {
      if (!c?.id || categoryIds.has(c.id)) fail(`categories id 重复或缺失: ${c?.id}`);
      categoryIds.add(c?.id);
      if (!c?.label) fail(`categories[${c?.id}] 缺少 label`);
    }
    if (!categoryIds.has('all')) fail('categories 必须包含 "all"');
  }

  const groupIds = new Set();
  const groupNos = new Set();
  if (!Array.isArray(groups) || groups.length === 0) {
    fail('groups 不能为空');
  } else {
    for (const g of groups) {
      const label = `groups[${g?.id || '?'}]`;
      if (!g?.id || groupIds.has(g.id)) fail(`${label} id 重复或缺失`);
      groupIds.add(g?.id);
      if (!g?.no || groupNos.has(g.no)) fail(`${label} no 重复或缺失: ${g?.no}`);
      groupNos.add(g?.no);
      if (!g?.name || !g?.admin || !g?.desc) fail(`${label} 缺少 name/admin/desc`);
      if (!['微信群', 'QQ群'].includes(g?.platform)) fail(`${label} platform 必须为 "微信群" 或 "QQ群"`);
      if (!Array.isArray(g?.categories) || g.categories.length === 0) {
        fail(`${label} categories 至少选一个有效分类`);
      } else {
        for (const cat of g.categories) {
          if (cat === 'all' || !categoryIds.has(cat)) fail(`${label} 引用了无效分类 "${cat}"`);
        }
      }
      if (!Array.isArray(g?.tags) || g.tags.length === 0) fail(`${label} tags 不能为空`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(g?.addedAt || '') || Number.isNaN(Date.parse(`${g.addedAt}T00:00:00Z`))) {
        fail(`${label} addedAt 日期格式无效 (应为 YYYY-MM-DD): ${g?.addedAt}`);
      }
      if (g.banner !== null) addRef(g.banner, `${label}.banner`);
      addRef(g.qr, `${label}.qr`);
      if (!Array.isArray(g?.qrSize) || g.qrSize.length !== 2 || !g.qrSize.every((n) => Number.isInteger(n) && n > 0)) {
        fail(`${label} qrSize 必须为 [width, height] 正整数数组`);
      }
      if (g.qqNumber !== undefined) {
        if (g.platform !== 'QQ群') fail(`${label} 非 QQ群 不应填写 qqNumber`);
        if (!/^\d{5,12}$/.test(String(g.qqNumber))) fail(`${label} qqNumber 格式无效: ${g.qqNumber}`);
      }
      if (g.recap !== undefined) {
        if (!g.recap?.url || !g.recap?.title || !g.recap?.cta) {
          fail(`${label}.recap 缺少 url/title/cta`);
        } else {
          addRef(g.recap.url, `${label}.recap.url`);
        }
      }
    }
  }

  if (!Array.isArray(updateLogs) || updateLogs.length === 0) {
    fail('updateLogs 不能为空');
  } else {
    let prevMs = Infinity;
    for (const log of updateLogs) {
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(log?.time || '')) {
        fail(`updateLogs time 格式无效 (应为 YYYY-MM-DD HH:MM): ${log?.time}`);
      }
      const ms = Date.parse(log?.iso || '');
      if (Number.isNaN(ms)) {
        fail(`updateLogs iso 时间格式无效: ${log?.iso}`);
      } else {
        if (ms > prevMs) fail(`updateLogs 未按时间倒序排列: ${log.time}`);
        prevMs = ms;
      }
      if (!log?.text || typeof log.text !== 'string') fail(`updateLogs[${log?.time}] 缺少 text`);
    }
  }
}

// 3. Scan index.html, styles.css, app.js for local assets & banned Google Fonts links
const html = readUtf8('index.html');
if (/fonts\.(?:googleapis|gstatic)\.com/i.test(html)) {
  fail('index.html 仍包含外部 Google Fonts 链接，请使用本地自托管字体');
}
if (!/<script\s+src="theme\.js(?:\?[^"]*)?"\s*><\/script>/i.test(html)) {
  fail('index.html 未在页面头部引入 theme.js');
}
if (!/\bdata-theme-toggle\b/.test(html)) {
  fail('index.html 缺少 data-theme-toggle 主题切换按钮');
}
for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  addRef(m[1], 'index.html');
}
for (const m of html.matchAll(/<meta\b[^>]*\b(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*\bcontent=["']([^"']+)["'][^>]*>|<meta\b[^>]*\bcontent=["']([^"']+)["'][^>]*\b(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/gi)) {
  addRef(m[1] || m[2], 'index.html');
}

const css = readUtf8('styles.css');
for (const m of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
  addRef(m[1], 'styles.css');
}

const appJs = readUtf8('app.js');
for (const m of appJs.matchAll(/['"`]((?:assets|宣群资料|素材)\/[^'"`]+)['"`]/g)) {
  addRef(m[1], 'app.js');
}

// 3b. Validate recap subpages & data JSON files
const recapPages = [
  { rel: 'recap/index.html', baseDir: 'recap', themePrefix: '../' },
  { rel: 'recap/imas/index.html', baseDir: 'recap/imas', themePrefix: '../../' }
];
for (const page of recapPages) {
  const fullPath = path.join(rootDir, page.rel);
  if (!fs.existsSync(fullPath)) {
    fail(`缺少 ${page.rel}`);
    continue;
  }
  const recapHtml = readUtf8(page.rel);
  if (!/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(recapHtml)) {
    fail(`${page.rel} 缺少 noindex robots meta 标签`);
  }
  if (/fonts\.(?:googleapis|gstatic)\.com/i.test(recapHtml)) {
    fail(`${page.rel} 包含外部 Google Fonts 链接`);
  }
  if (/<canvas\b/i.test(recapHtml)) {
    fail(`${page.rel} 不应包含 <canvas> 标签`);
  }
  const themeRe = new RegExp(`<script\\s+src="${page.themePrefix.replace(/\./g, '\\.')}theme\\.js(?:\\?[^"]*)?"\\s*><\\/script>`, 'i');
  if (!themeRe.test(recapHtml)) {
    fail(`${page.rel} 未在页面头部引入 ${page.themePrefix}theme.js`);
  }
  if (!/\bdata-theme-toggle\b/.test(recapHtml)) {
    fail(`${page.rel} 缺少 data-theme-toggle 主题切换按钮`);
  }
  for (const m of recapHtml.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const rawRef = m[1];
    if (/^(https?:|mailto:|data:|#)/i.test(rawRef)) continue;
    const resolved = path.posix.normalize(path.posix.join(page.baseDir, rawRef.split('?')[0].split('#')[0]));
    if (resolved !== '.') addRef(resolved, page.rel);
  }
}

for (const jsonRel of ['recap/data/acahku-2026.json', 'recap/data/index.json', 'recap/data/imas-2026.json']) {
  const jp = path.join(rootDir, jsonRel);
  if (!fs.existsSync(jp)) {
    fail(`缺少数据文件: ${jsonRel}`);
  } else {
    try {
      const parsed = JSON.parse(fs.readFileSync(jp, 'utf8'));
      if (jsonRel === 'recap/data/acahku-2026.json') {
        const drawOwners = new Map();
        for (const grp of Object.values(parsed?.groups || {})) {
          for (const member of grp?.members || []) {
            const suffix = member.id?.slice(-6).toUpperCase();
            if (!/^[A-Z0-9]{6}$/.test(suffix)) {
              fail(`${jsonRel}: 抽奖编号后缀格式错误`);
            } else if (drawOwners.has(suffix) && drawOwners.get(suffix) !== member.id) {
              fail(`${jsonRel}: 不同成员的抽奖编号重复`);
            } else {
              drawOwners.set(suffix, member.id);
            }
            if (member.avatar) addRef(path.posix.join('recap', member.avatar), jsonRel);
          }
          for (const st of grp?.interactions?.emojis?.top_stickers || []) {
            if (!st?.src) continue;
            addRef(path.posix.join('recap', st.src), jsonRel);
            const download = st.src.replace(/\.webp$/, st.animated ? '.gif' : '.png');
            addRef(path.posix.join('recap', download), jsonRel);
          }
        }
      } else if (jsonRel === 'recap/data/imas-2026.json') {
        if ('source_file' in parsed || 'source_sha256' in parsed) {
          fail(`${jsonRel} 不应包含本地元信息 source_file / source_sha256`);
        }
        if (parsed?.summary?.messages !== 39190 || parsed?.members?.length !== 26) {
          fail(`${jsonRel} 核心汇总口径不匹配（应为 39,190 条消息 / 26 位群友）`);
        }
        if ((parsed?.top_stickers || []).some((st) => 'resource' in st)) {
          fail(`${jsonRel} top_stickers 不应暴露本地 resource 路径`);
        }
        for (const member of parsed?.members || []) {
          if (member.avatar) addRef(path.posix.join('recap', member.avatar), jsonRel);
        }
        for (const st of parsed?.top_stickers || []) {
          if (!st?.src) continue;
          addRef(path.posix.join('recap', st.src), jsonRel);
          const download = st.src.replace(/\.webp$/, st.animated ? '.gif' : '.png');
          addRef(path.posix.join('recap', download), jsonRel);
        }
      }
    } catch (err) {
      fail(`${jsonRel} JSON 解析失败: ${err.message}`);
    }
  }
}

// 4. Repository hygiene: no spreadsheets, no oversized images, no unreferenced stray files
const coreOrToolFiles = new Set([
  '.gitignore',
  '_headers',
  'README.md',
  'index.html',
  'styles.css',
  'app.js',
  'theme.js',
  'groups.js',
  'zh-convert.js',
  'recap/index.html',
  'recap/recap.css',
  'recap/recap.js',
  'recap/data/acahku-2026.json',
  'recap/data/index.json',
  'recap/data/imas-2026.json',
  'recap/imas/index.html',
  'recap/imas/imas.css',
  'recap/imas/imas.js'
]);

const walkFiles = (dir, prefix = '') => {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, rel));
    } else if (entry.isFile()) {
      out.push({ rel, full });
    }
  }
  return out;
};

const MAX_IMAGE_BYTES = Math.round(1.5 * 1024 * 1024);
for (const { rel, full } of walkFiles(rootDir)) {
  if (/\.(xlsx|xls|csv)$/i.test(rel)) {
    fail(`禁止向仓库提交表格文件（含隐私/未压缩源数据）: ${rel}`);
    continue;
  }
  if (/\.(webp|png|jpe?g|gif|svg)$/i.test(rel)) {
    const size = fs.statSync(full).size;
    if (size > MAX_IMAGE_BYTES) {
      fail(`图片体积超过 1.5 MiB 上限 (${(size / 1024 / 1024).toFixed(2)} MiB): ${rel}`);
    }
  }
  if (rel.startsWith('scripts/') || rel.startsWith('.github/') || coreOrToolFiles.has(rel)) {
    continue;
  }
  if (!referencedAssets.has(rel)) {
    fail(`发现未被页面引用的冗余文件: ${rel}`);
  }
}

if (errors.length > 0) {
  console.error(`\n❌ 校验失败，共发现 ${errors.length} 项问题：\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`✅ ACAHKU 站点校验通过：${data.groups.length} 个群聊、${referencedAssets.size} 个引用资源（0 缺失、0 冗余、0 外链字体）。`);
