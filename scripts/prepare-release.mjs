import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m'
};

const log = {
  info: (msg) => console.log(`${COLORS.blue}[INFO]${COLORS.reset} ${msg}`),
  success: (msg) => console.log(`${COLORS.green}[OK]${COLORS.reset} ${msg}`),
  warn: (msg) => console.log(`${COLORS.yellow}[WARN]${COLORS.reset} ${msg}`),
  error: (msg) => console.log(`${COLORS.red}[ERR]${COLORS.reset} ${msg}`),
  step: (n, total, msg) => console.log(`\n${COLORS.bold}${COLORS.magenta}【${n}/${total}】${msg}${COLORS.reset}`),
  title: () => {
    console.log(`\n${COLORS.bold}${COLORS.cyan}╔══════════════════════════════════════════════════╗`);
    console.log(`${COLORS.bold}${COLORS.cyan}║          🏝️ 海岛生存 - 发布准备流程          ║`);
    console.log(`${COLORS.bold}${COLORS.cyan}║          Release Preparation Pipeline          ║`);
    console.log(`${COLORS.bold}${COLORS.cyan}╚══════════════════════════════════════════════════╝${COLORS.reset}\n`);
  },
  done: (ok, duration) => {
    const mins = Math.floor(duration / 60000);
    const secs = ((duration % 60000) / 1000).toFixed(1);
    const timeStr = mins > 0 ? `${mins}分${secs}秒` : `${secs}秒`;
    if (ok) {
      console.log(`\n${COLORS.bold}${COLORS.green}╔══════════════════════════════════════════════════╗`);
      console.log(`${COLORS.bold}${COLORS.green}║  ✅  发布准备全部完成！耗时: ${timeStr.padEnd(18)}║`);
      console.log(`${COLORS.bold}${COLORS.green}║      可以安全发布到生产环境了 🚀              ║`);
      console.log(`${COLORS.bold}${COLORS.green}╚══════════════════════════════════════════════════╝${COLORS.reset}\n`);
    } else {
      console.log(`\n${COLORS.bold}${COLORS.red}╔══════════════════════════════════════════════════╗`);
      console.log(`${COLORS.bold}${COLORS.red}║  ❌  发布准备失败！耗时: ${timeStr.padEnd(18)}║`);
      console.log(`${COLORS.bold}${COLORS.red}║      请根据上方错误信息修复后重试              ║`);
      console.log(`${COLORS.bold}${COLORS.red}╚══════════════════════════════════════════════════╝${COLORS.reset}\n`);
    }
  }
};

const startTime = Date.now();

function stepHeader(n, total, title) {
  log.step(n, total, title);
  const dashtotal = 50;
  console.log(COLORS.cyan + '─'.repeat(dashtotal) + COLORS.reset);
}

function runStep(name, fn) {
  return fn();
}

async function checkDependencies() {
  stepHeader(1, 5, '📋 检查项目依赖和环境');

  const nodeVersion = process.version;
  const major = parseInt(nodeVersion.slice(1).split('.')[0], 10);
  if (major >= 18) {
    log.success(`Node.js 版本符合要求: ${nodeVersion}`);
  } else {
    log.error(`Node.js 版本过低: ${nodeVersion}, 需要 >= 18`);
    return false;
  }

  const packageJsonPath = path.join(PROJECT_ROOT, 'package.json');
  if (fs.existsSync(packageJsonPath)) {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    log.info(`项目名称: ${pkg.name}`);
    log.info(`项目版本: ${pkg.version}`);
    log.success('package.json 存在且格式正确');
  } else {
    log.error('package.json 不存在');
    return false;
  }

  const nodeModulesPath = path.join(PROJECT_ROOT, 'node_modules');
  if (fs.existsSync(nodeModulesPath)) {
    log.success('node_modules 已安装');
  } else {
    log.warn('node_modules 不存在, 将自动执行 npm install...');
    const installResult = spawnSync('npm', ['install'], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      shell: true
    });
    if (installResult.status !== 0) {
      log.error('依赖安装失败');
      return false;
    }
    log.success('依赖安装成功');
  }

  return true;
}

async function validateGameplay() {
  stepHeader(2, 5, '🎮 游戏玩法校验 (资源流程 + 地图交互)');

  const scriptPath = path.join(__dirname, 'validate-gameplay.mjs');
  return new Promise((resolve) => {
    const proc = spawn('node', [scriptPath], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      shell: true
    });
    proc.on('close', (code) => {
      if (code === 0) {
        log.success('游戏玩法校验通过');
        resolve(true);
      } else {
        log.error(`游戏玩法校验失败 (退出码: ${code})`);
        resolve(false);
      }
    });
  });
}

async function runBuild() {
  stepHeader(3, 5, '🔨 执行生产构建 (vite build)');

  return new Promise((resolve) => {
    const proc = spawn('npm', ['run', 'build'], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      shell: true
    });
    proc.on('close', (code) => {
      if (code === 0) {
        log.success('生产构建成功');
        resolve(true);
      } else {
        log.error(`生产构建失败 (退出码: ${code})`);
        resolve(false);
      }
    });
  });
}

async function validateBuild() {
  stepHeader(4, 5, '✅ 打包结果校验 (dist 完整性)');

  const scriptPath = path.join(__dirname, 'validate-build.mjs');
  return new Promise((resolve) => {
    const proc = spawn('node', [scriptPath], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      shell: true
    });
    proc.on('close', (code) => {
      if (code === 0) {
        log.success('打包结果校验通过');
        resolve(true);
      } else {
        log.error(`打包结果校验失败 (退出码: ${code})`);
        resolve(false);
      }
    });
  });
}

async function generateReleaseNote() {
  stepHeader(5, 5, '📝 生成发布准备报告');

  const distPath = path.join(PROJECT_ROOT, 'dist');
  let buildSize = 0;
  let fileCount = 0;
  if (fs.existsSync(distPath)) {
    const walk = (dir) => {
      const items = fs.readdirSync(dir);
      for (const item of items) {
        const full = path.join(dir, item);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) walk(full);
        else {
          buildSize += stat.size;
          fileCount++;
        }
      }
    };
    walk(distPath);
  }

  const now = new Date();
  const report = `
🏝️ 海岛生存 - 发布准备报告
═══════════════════════════════════
生成时间: ${now.toLocaleString('zh-CN')}
Node.js 版本: ${process.version}

📊 构建统计
  - dist 文件数: ${fileCount}
  - dist 总大小: ${(buildSize / 1024).toFixed(2)} KB (${(buildSize / 1024 / 1024).toFixed(3)} MB)

✅ 检查清单
  [x] 环境依赖检查
  [x] 游戏玩法校验 (资源流程 + 地图交互)
  [x] 生产版本构建
  [x] 打包结果完整性校验

🚀 发布后续步骤
  1. 确认 dist/ 目录内容上传至 CDN 或服务器
  2. 配置 Web 服务器路由 (History 模式需回退到 index.html)
  3. 执行冒烟测试: 访问页面、执行玩法动作、探索地图
  4. 监控前端错误日志和性能指标

═══════════════════════════════════
报告由 scripts/prepare-release.mjs 自动生成
`;

  const reportPath = path.join(PROJECT_ROOT, 'dist', 'RELEASE-CHECKLIST.txt');
  fs.writeFileSync(reportPath, report, 'utf-8');
  log.success(`发布报告已生成: ${path.relative(PROJECT_ROOT, reportPath)}`);

  console.log(report);
  return true;
}

async function main() {
  log.title();

  const steps = [
    { name: '环境依赖检查', fn: checkDependencies, critical: true },
    { name: '游戏玩法校验', fn: validateGameplay, critical: true },
    { name: '生产构建', fn: runBuild, critical: true },
    { name: '打包结果校验', fn: validateBuild, critical: true },
    { name: '生成发布报告', fn: generateReleaseNote, critical: false }
  ];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const ok = await step.fn();
    if (!ok && step.critical) {
      log.error(`关键步骤失败: ${step.name}, 终止发布准备流程`);
      log.done(false, Date.now() - startTime);
      process.exit(1);
    }
  }

  log.done(true, Date.now() - startTime);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  log.done(false, Date.now() - startTime);
  process.exit(1);
});
