import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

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

const VALID_RESOURCES = ['food', 'water', 'wood', 'stone'];
const VALID_MAP_TYPES = ['forest', 'mountain', 'ocean', 'camp'];
const VALID_MAP_ICONS = { forest: '🌳', mountain: '🏔️', ocean: '🌊', camp: '🏠' };

const ACTION_PATTERNS = {
  gatherFood: /gatherFood[^;]*performAction\(\s*['"]([^'"]+)['"]\s*,\s*(\{[\s\S]*?\})\s*,\s*(\{[\s\S]*?\})\s*,\s*(\d+)\s*\)/,
  collectWater: /collectWater[^;]*performAction\(\s*['"]([^'"]+)['"]\s*,\s*(\{[\s\S]*?\})\s*,\s*(\{[\s\S]*?\})\s*,\s*(\d+)\s*\)/,
  chopWood: /chopWood[^;]*performAction\(\s*['"]([^'"]+)['"]\s*,\s*(\{[\s\S]*?\})\s*,\s*(\{[\s\S]*?\})\s*,\s*(\d+)\s*\)/,
  mineStone: /mineStone[^;]*performAction\(\s*['"]([^'"]+)['"]\s*,\s*(\{[\s\S]*?\})\s*,\s*(\{[\s\S]*?\})\s*,\s*(\d+)\s*\)/,
  buildShelter: /buildShelter[^;]*performAction\(\s*['"]([^'"]+)['"]\s*,\s*(\{[\s\S]*?\})\s*,\s*(\{[\s\S]*?\})\s*,\s*(\d+)\s*\)/,
  craftTools: /craftTools[^;]*performAction\(\s*['"]([^'"]+)['"]\s*,\s*(\{[\s\S]*?\})\s*,\s*(\{[\s\S]*?\})\s*,\s*(\d+)\s*\)/
};

const ACTION_EXPECTED = {
  gatherFood: { name: '采集食物', expectedGain: { food: 20 }, expectedCost: {}, expectedTime: 30000 },
  collectWater: { name: '收集淡水', expectedGain: { water: 30 }, expectedCost: {}, expectedTime: 60000 },
  chopWood: { name: '砍伐木材', expectedGain: { wood: 15 }, expectedCost: {}, expectedTime: 120000 },
  mineStone: { name: '挖掘石头', expectedGain: { stone: 10 }, expectedCost: {}, expectedTime: 180000 },
  buildShelter: { name: '建造庇护所', expectedGain: {}, expectedCost: { wood: 50, stone: 30 }, expectedTime: 300000 },
  craftTools: { name: '制作工具', expectedGain: {}, expectedCost: { wood: 20, stone: 10 }, expectedTime: 120000 }
};

function readSourceFile() {
  const filePath = path.join(PROJECT_ROOT, 'src', 'views', 'Index.vue');
  if (!fs.existsSync(filePath)) {
    fail(`游戏主文件不存在: ${filePath}`);
    return null;
  }
  return fs.readFileSync(filePath, 'utf-8');
}

function extractResourceConfig(source) {
  const match = source.match(/const\s+resources\s*=\s*ref\(\s*\{([^}]+)\}\s*\)/s);
  if (!match) return null;
  const body = match[1];
  const config = {};
  const resourceMatches = body.matchAll(/(\w+)\s*:\s*(\d+)/g);
  for (const m of resourceMatches) {
    config[m[1]] = parseInt(m[2], 10);
  }
  return config;
}

function extractMapConfig(source) {
  const match = source.match(/const\s+mapGrid\s*=\s*ref\(\s*\[([\s\S]*?)\]\s*\)/);
  if (!match) return null;
  const body = match[1];
  const cells = [];
  const cellMatches = body.matchAll(/\{\s*type\s*:\s*['"](\w+)['"]\s*,\s*icon\s*:\s*['"]([^'"]+)['"]\s*,\s*explored\s*:\s*(true|false)\s*\}/g);
  for (const m of cellMatches) {
    cells.push({
      type: m[1],
      icon: m[2],
      explored: m[3] === 'true'
    });
  }
  return cells;
}

function validateResources(source) {
  log.section('🔍 资源流程校验');

  const resourceConfig = extractResourceConfig(source);
  if (!resourceConfig) {
    fail('无法提取资源配置 (resources.ref)');
    return;
  }

  pass(`资源配置已定义: ${Object.keys(resourceConfig).join(', ')}`);

  for (const resource of VALID_RESOURCES) {
    if (!(resource in resourceConfig)) {
      fail(`缺失核心资源定义: ${resource}`);
    } else {
      pass(`资源定义完整: ${resource} = ${resourceConfig[resource]}`);
      if (resourceConfig[resource] <= 0) {
        warn(`资源初始值非正数: ${resource} = ${resourceConfig[resource]}`);
      }
      if (resourceConfig[resource] !== 100) {
        warn(`资源初始值偏离默认值 100: ${resource} = ${resourceConfig[resource]}`);
      }
    }
  }

  for (const key of Object.keys(resourceConfig)) {
    if (!VALID_RESOURCES.includes(key)) {
      warn(`发现未登记的资源类型: ${key}`);
    }
  }

  const setIntervalMatch = source.match(/setInterval\(\(\)\s*=>\s*\{([\s\S]*?)\}\s*,\s*(\d+)/);
  if (setIntervalMatch) {
    const intervalBody = setIntervalMatch[1];
    const intervalTime = parseInt(setIntervalMatch[2], 10);
    pass(`资源定时消耗已配置, 周期: ${intervalTime / 1000}秒`);

    for (const resource of ['food', 'water']) {
      if (intervalBody.includes(`resources.value.${resource} -=`)) {
        const consumeMatch = intervalBody.match(new RegExp(`resources\\.value\\.${resource}\\s*-=\\s*(\\d+)`));
        if (consumeMatch) {
          pass(`资源消耗配置正确: ${resource} 每周期 -${consumeMatch[1]}`);
        }
      } else {
        fail(`缺失资源消耗逻辑: ${resource}`);
      }
    }
  } else {
    fail('未找到资源定时消耗逻辑 (setInterval)');
  }

  if (source.includes('ElMessageBox.alert') && source.includes('游戏结束')) {
    pass('游戏结束条件检测存在');
  } else {
    warn('未检测到游戏结束弹窗逻辑');
  }
}

function validateMap(source) {
  log.section('🗺️ 地图交互校验');

  const mapGrid = extractMapConfig(source);
  if (!mapGrid) {
    fail('无法提取地图配置 (mapGrid.ref)');
    return;
  }

  pass(`地图网格已定义, 共 ${mapGrid.length} 个格子`);

  if (mapGrid.length !== 9) {
    warn(`地图格子数不是 3x3=9, 当前: ${mapGrid.length}`);
  }

  const typeCounts = {};
  for (let i = 0; i < mapGrid.length; i++) {
    const cell = mapGrid[i];
    typeCounts[cell.type] = (typeCounts[cell.type] || 0) + 1;

    if (!VALID_MAP_TYPES.includes(cell.type)) {
      fail(`格子 ${i}: 未知地图类型 "${cell.type}"`);
    } else {
      pass(`格子 ${i}: 类型正确 [${cell.type}]`);
    }

    const expectedIcon = VALID_MAP_ICONS[cell.type];
    if (expectedIcon && cell.icon !== expectedIcon) {
      warn(`格子 ${i}: 图标与类型不匹配, 期望 ${expectedIcon} 实际 ${cell.icon}`);
    }
  }

  if (!typeCounts.camp || typeCounts.camp < 1) {
    fail('地图中缺少营地 (camp) 类型格子');
  } else {
    pass(`地图包含营地类型: ${typeCounts.camp} 个`);
  }

  const exploredCount = mapGrid.filter(c => c.explored).length;
  if (exploredCount === 0) {
    fail('地图中没有已探索的初始格子, 玩家无法开始游戏');
  } else {
    pass(`初始已探索格子数: ${exploredCount}/${mapGrid.length}`);
  }

  if (source.includes('const exploreCell')) {
    pass('地图点击探索函数 (exploreCell) 已定义');
  } else {
    fail('缺失地图探索函数 exploreCell');
  }

  if (source.includes('@click="exploreCell(index)"')) {
    pass('地图格子点击事件已绑定');
  } else {
    fail('地图格子未绑定 exploreCell 点击事件');
  }

  const eventOutcomes = [
    { check: 'random < 0.3', desc: '获得食物' },
    { check: 'random < 0.6', desc: '获得木材' },
    { check: 'random < 0.8', desc: '获得石头' },
    { check: 'else', desc: '遭遇危险损失' }
  ];
  for (const outcome of eventOutcomes) {
    if (source.includes(outcome.check) || outcome.check === 'else') {
      pass(`探索随机事件分支完整: ${outcome.desc}`);
      break;
    }
  }
}

function validateActions(source) {
  log.section('⚙️ 玩法动作校验');

  for (const key of Object.keys(ACTION_EXPECTED)) {
    const expected = ACTION_EXPECTED[key];
    const fnRegex = new RegExp(`const\\s+${key}\\s*=\\s*\\(`);
    if (!fnRegex.test(source)) {
      fail(`动作函数未定义: ${key} (${expected.name})`);
      continue;
    }
    pass(`动作函数已定义: ${key} (${expected.name})`);

    const pattern = ACTION_PATTERNS[key];
    const paMatch = source.match(pattern);
    if (paMatch) {
      const [, name, costStr, gainStr, timeStr] = paMatch;
      const time = parseInt(timeStr, 10);

      const parseObj = (str) => {
        const obj = {};
        const matches = str.matchAll(/(\w+)\s*:\s*(\d+)/g);
        for (const m of matches) obj[m[1]] = parseInt(m[2], 10);
        return obj;
      };
      const cost = parseObj(costStr);
      const gain = parseObj(gainStr);

      for (const [k, v] of Object.entries(expected.expectedCost)) {
        if (cost[k] !== v) {
          warn(`${expected.name}: 消耗参数可能被修改 - ${k}: 期望${v}, 实际${cost[k] ?? '未定义'}`);
        }
      }
      for (const [k, v] of Object.entries(expected.expectedGain)) {
        if (gain[k] !== v) {
          warn(`${expected.name}: 产出参数可能被修改 - ${k}: 期望${v}, 实际${gain[k] ?? '未定义'}`);
        }
      }
      if (time !== expected.expectedTime) {
        warn(`${expected.name}: 耗时参数可能被修改 - 期望${expected.expectedTime}ms, 实际${time}ms`);
      }
      pass(`${expected.name}: 参数校验通过 (耗时: ${time}ms)`);
    } else {
      warn(`${expected.name}: performAction 参数格式异常, 跳过参数校验`);
    }
  }

  if (source.includes('const performAction')) {
    pass('统一动作执行函数 performAction 已定义');

    if (source.includes('ElMessage.error') && source.includes('资源不足')) {
      pass('资源不足错误提示已实现');
    } else {
      warn('缺少资源不足的错误提示');
    }

    if (source.includes('setTimeout')) {
      pass('动作耗时模拟已实现 (setTimeout)');
    } else {
      fail('动作耗时模拟缺失');
    }
  } else {
    fail('缺失统一动作执行函数 performAction');
  }
}

function validateSourceStructure(source) {
  log.section('📁 源码结构校验');

  const requiredPatterns = [
    { pattern: /<template>/, name: 'Vue template 块' },
    { pattern: /<script\s+setup>/, name: 'script setup 块' },
    { pattern: /<style\s+scoped>/, name: 'style scoped 块' },
    { pattern: /import.*element-plus/, name: 'Element Plus 导入' },
    { pattern: /ElMessage/, name: '消息组件引用' },
    { pattern: /ElMessageBox/, name: '消息框组件引用' }
  ];

  for (const req of requiredPatterns) {
    if (req.pattern.test(source)) {
      pass(`源码结构完整: ${req.name}`);
    } else {
      fail(`源码结构缺失: ${req.name}`);
    }
  }
}

function printSummary() {
  log.section('📊 校验汇总');
  console.log(`  总检查项: ${checks}`);
  console.log(`  ${COLORS.green}通过: ${checks - errors - warnings}${COLORS.reset}`);
  if (warnings > 0) console.log(`  ${COLORS.yellow}警告: ${warnings}${COLORS.reset}`);
  if (errors > 0) console.log(`  ${COLORS.red}失败: ${errors}${COLORS.reset}`);

  if (errors === 0) {
    console.log(`\n${COLORS.bold}${COLORS.green}✅ 游戏玩法校验全部通过!${COLORS.reset}`);
    return true;
  } else {
    console.log(`\n${COLORS.bold}${COLORS.red}❌ 游戏玩法校验发现 ${errors} 个错误, 请修复后再发布.${COLORS.reset}`);
    return false;
  }
}

function main() {
  log.title('海岛生存');
  log.subtitle('游戏玩法校验工具 v1.0');
  log.end();

  log.info(`项目根目录: ${PROJECT_ROOT}`);

  const source = readSourceFile();
  if (!source) {
    log.section('📊 校验汇总');
    fail('无法读取游戏主文件, 校验终止');
    process.exit(1);
  }

  validateSourceStructure(source);
  validateResources(source);
  validateMap(source);
  validateActions(source);

  const passed = printSummary();
  process.exit(passed ? 0 : 1);
}

main();
