import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');

const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m'
};

const log = {
  info: (msg) => console.log(`${COLORS.blue}[INFO]${COLORS.reset} ${msg}`),
  success: (msg) => console.log(`${COLORS.green}[PASS]${COLORS.reset} ${msg}`),
  warn: (msg) => console.log(`${COLORS.yellow}[WARN]${COLORS.reset} ${msg}`),
  error: (msg) => console.log(`${COLORS.red}[FAIL]${COLORS.reset} ${msg}`),
  section: (msg) => console.log(`\n${COLORS.bold}${COLORS.cyan}━━━ ${msg} ━━━${COLORS.reset}\n`),
  title: (msg) => console.log(`\n${COLORS.bold}${COLORS.blue}╔══════════════════════════════════════╗`),
  subtitle: (msg) => console.log(`${COLORS.bold}${COLORS.blue}║ ${msg.padEnd(36)} ║`),
  end: () => console.log(`${COLORS.bold}${COLORS.blue}╚══════════════════════════════════════╝${COLORS.reset}\n`)
};

let errors = 0;
let warnings = 0;
let checks = 0;

const pass = (msg) => { checks++; log.success(msg); };
const fail = (msg) => { checks++; errors++; log.error(msg); };
const warn = (msg) => { checks++; warnings++; log.warn(msg); };

const REQUIRED_FILES = [
  { path: 'index.html', desc: '入口 HTML 文件' },
  { path: 'assets', desc: '静态资源目录', isDir: true }
];

const REQUIRED_ASSET_EXTENSIONS = {
  '.js': 'JavaScript 打包文件',
  '.css': '样式打包文件'
};

const MAX_BUNDLE_SIZE_KB = {
  '.js': 2048,
  '.css': 512
};

function checkDistExists() {
  log.section('📦 构建产物存在性校验');

  if (!fs.existsSync(DIST_DIR)) {
    fail(`dist 目录不存在: ${DIST_DIR}`);
    return false;
  }
  if (!fs.statSync(DIST_DIR).isDirectory()) {
    fail(`dist 路径不是目录: ${DIST_DIR}`);
    return false;
  }
  pass('dist 目录存在');

  const distStats = fs.statSync(DIST_DIR);
  const mtime = distStats.mtime;
  const now = new Date();
  const diffHours = (now - mtime) / (1000 * 60 * 60);
  if (diffHours > 24) {
    warn(`dist 目录构建时间超过 24 小时 (${mtime.toLocaleString('zh-CN')}), 建议重新构建`);
  } else {
    pass(`dist 目录构建时间新鲜: ${mtime.toLocaleString('zh-CN')}`);
  }

  return true;
}

function checkRequiredFiles() {
  log.section('📄 必需文件完整性校验');

  for (const file of REQUIRED_FILES) {
    const fullPath = path.join(DIST_DIR, file.path);
    if (!fs.existsSync(fullPath)) {
      fail(`缺失${file.desc}: ${file.path}`);
      continue;
    }
    const stat = fs.statSync(fullPath);
    if (file.isDir) {
      if (!stat.isDirectory()) {
        fail(`${file.desc}不是目录: ${file.path}`);
      } else {
        pass(`${file.desc}存在: ${file.path}`);
      }
    } else {
      if (!stat.isFile()) {
        fail(`${file.desc}不是文件: ${file.path}`);
      } else {
        const sizeKB = (stat.size / 1024).toFixed(2);
        pass(`${file.desc}存在: ${file.path} (${sizeKB} KB)`);
      }
    }
  }
}

function checkAssets() {
  log.section('🎨 静态资源校验');

  const assetsDir = path.join(DIST_DIR, 'assets');
  if (!fs.existsSync(assetsDir)) {
    fail('assets 目录不存在, 跳过资源检查');
    return;
  }

  const files = fs.readdirSync(assetsDir);
  const foundExts = {};
  let totalSize = 0;

  for (const file of files) {
    const fullPath = path.join(assetsDir, file);
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) continue;

    const ext = path.extname(file).toLowerCase();
    foundExts[ext] = (foundExts[ext] || 0) + 1;
    totalSize += stat.size;

    const sizeKB = stat.size / 1024;
    if (MAX_BUNDLE_SIZE_KB[ext]) {
      if (sizeKB > MAX_BUNDLE_SIZE_KB[ext]) {
        warn(`资源文件较大: ${file} (${sizeKB.toFixed(2)} KB), 超过建议上限 ${MAX_BUNDLE_SIZE_KB[ext]} KB`);
      } else {
        pass(`资源文件大小正常: ${file} (${sizeKB.toFixed(2)} KB)`);
      }
    }

    if (ext === '.js') {
      const content = fs.readFileSync(fullPath, 'utf-8');
      if (content.length === 0) {
        fail(`JS 文件为空: ${file}`);
      } else {
        pass(`JS 文件内容非空: ${file} (${content.length.toLocaleString()} chars)`);
      }
      if (file.includes('-') && file.split('-')[1]) {
        pass(`JS 文件包含内容哈希: ${file}`);
      }
    }

    if (ext === '.css') {
      const content = fs.readFileSync(fullPath, 'utf-8');
      if (content.length === 0) {
        fail(`CSS 文件为空: ${file}`);
      } else {
        pass(`CSS 文件内容非空: ${file} (${content.length.toLocaleString()} chars)`);
      }
    }
  }

  const totalSizeKB = (totalSize / 1024).toFixed(2);
  pass(`assets 目录总大小: ${totalSizeKB} KB, 共 ${files.length} 个文件`);

  for (const [ext, desc] of Object.entries(REQUIRED_ASSET_EXTENSIONS)) {
    if (foundExts[ext]) {
      pass(`找到${desc}: ${foundExts[ext]} 个文件 (扩展名 ${ext})`);
    } else {
      fail(`缺失${desc} (未找到 ${ext} 文件)`);
    }
  }

  return { totalSizeKB, fileCount: files.length };
}

function checkHtml() {
  log.section('🌐 入口 HTML 校验');

  const htmlPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(htmlPath)) {
    fail('index.html 不存在, 跳过 HTML 检查');
    return;
  }

  const content = fs.readFileSync(htmlPath, 'utf-8');

  const checks = [
    { pattern: /<!DOCTYPE\s+html/i, name: 'DOCTYPE 声明' },
    { pattern: /<html[^>]*>/i, name: 'html 标签' },
    { pattern: /<head[^>]*>[\s\S]*?<\/head>/i, name: 'head 块' },
    { pattern: /<body[^>]*>[\s\S]*?<\/body>/i, name: 'body 块' },
    { pattern: /<div\s+id="app"[^>]*>/i, name: 'Vue 挂载点 #app' },
    { pattern: /<script[^>]+src=["']\s*\/?assets\/[^"']+\.js["']/i, name: 'JS 脚本引入' },
    { pattern: /<link[^>]+href=["']\s*\/?assets\/[^"']+\.css["']/i, name: 'CSS 样式引入' },
    { pattern: /charset\s*=\s*["']?utf-8/i, name: 'UTF-8 编码声明' },
    { pattern: /<title>[\s\S]*?<\/title>/i, name: '页面标题' }
  ];

  for (const c of checks) {
    if (c.pattern.test(content)) {
      pass(`HTML 结构完整: ${c.name}`);
    } else {
      fail(`HTML 结构缺失: ${c.name}`);
    }
  }

  const titleMatch = content.match(/<title>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    log.info(`  页面标题: "${titleMatch[1].trim()}"`);
  }

  const scriptSrcs = content.match(/<script[^>]+src=["']([^"']+)["']/gi) || [];
  const linkHrefs = content.match(/<link[^>]+href=["']([^"']+)["']/gi) || [];
  log.info(`  引入 JS 文件: ${scriptSrcs.length} 个`);
  log.info(`  引入 CSS 文件: ${linkHrefs.length} 个`);
}

function checkSourcemaps() {
  log.section('🗺️ Source Map 校验');

  const assetsDir = path.join(DIST_DIR, 'assets');
  if (!fs.existsSync(assetsDir)) {
    warn('assets 目录不存在, 跳过 Source Map 检查');
    return;
  }

  const files = fs.readdirSync(assetsDir);
  const mapFiles = files.filter(f => f.endsWith('.map'));

  if (mapFiles.length === 0) {
    log.info('  未生成 Source Map (生产环境正常)');
    pass('Source Map 状态确认 (未生成)');
  } else {
    warn(`发现 ${mapFiles.length} 个 Source Map 文件: ${mapFiles.join(', ')}`);
    warn('  生产环境建议关闭 Source Map 以保护源码和减小体积');
  }
}

function checkEmptyDirs() {
  log.section('📂 目录完整性校验');

  const walk = (dir, level = 0) => {
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const full = path.join(dir, item);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        const sub = fs.readdirSync(full);
        if (sub.length === 0) {
          warn(`发现空目录: ${path.relative(DIST_DIR, full)}`);
        } else {
          pass(`目录非空: ${path.relative(DIST_DIR, full)} (${sub.length} 项)`);
          walk(full, level + 1);
        }
      }
    }
  };

  walk(DIST_DIR);
}

function printSummary(assetInfo) {
  log.section('📊 校验汇总');
  console.log(`  总检查项: ${checks}`);
  console.log(`  ${COLORS.green}通过: ${checks - errors - warnings}${COLORS.reset}`);
  if (warnings > 0) console.log(`  ${COLORS.yellow}警告: ${warnings}${COLORS.reset}`);
  if (errors > 0) console.log(`  ${COLORS.red}失败: ${errors}${COLORS.reset}`);

  if (assetInfo) {
    console.log(`\n  📦 构建产物统计:`);
    console.log(`     文件总数: ${assetInfo.fileCount}`);
    console.log(`     总体积: ${assetInfo.totalSizeKB} KB`);
  }

  if (errors === 0) {
    console.log(`\n${COLORS.bold}${COLORS.green}✅ 打包结果校验通过!${COLORS.reset}`);
    return true;
  } else {
    console.log(`\n${COLORS.bold}${COLORS.red}❌ 打包结果校验发现 ${errors} 个错误, 请检查构建配置.${COLORS.reset}`);
    return false;
  }
}

function main() {
  log.title('海岛生存');
  log.subtitle('构建产物校验工具 v1.0');
  log.end();

  log.info(`dist 目录: ${DIST_DIR}`);

  const exists = checkDistExists();
  if (!exists) {
    log.section('📊 校验汇总');
    fail('dist 目录不存在, 请先执行 npm run build');
    process.exit(1);
  }

  checkRequiredFiles();
  const assetInfo = checkAssets();
  checkHtml();
  checkSourcemaps();
  checkEmptyDirs();

  const passed = printSummary(assetInfo);
  process.exit(passed ? 0 : 1);
}

main();
