import { App, applyDocumentTheme } from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';

const ToggleAuxPaneResultSchema = z
  .object({
    isError: z.boolean().optional(),
  })
  .passthrough();

const app = new App({ name: 'codex-worker-monitor', version: '0.3.0' }, {});

const STRINGS = {
  en: {
    brand: 'Codex Monitor',
    idle: 'Idle',
    idleLastRun: 'Idle · Last run',
    waitingTitle: 'Waiting for a run',
    waitingDesc: 'Runs started via run_codex.sh will appear here live.',
    refresh: 'Refresh',
    moreOptions: 'More options',
    presetsBtn: 'Presets',
    presetsTitle: 'Model & Effort Presets',
    presetsTitleActive: (n) => `Model & Effort Presets (${n} customized)`,
    presetsResetGlobal: 'Restore defaults',
    presetsResetProject: 'Reset project',
    presetsResetModalTitle: 'Restore global defaults?',
    presetsResetModalDesc:
      'Clear all global stage overrides back to Skill/Codex defaults? Per-project overrides remain untouched.',
    presetsResetConfirm: 'Restore defaults',
    presetsScope: 'Scope',
    presetsGlobal: 'Global default',
    presetsAddProject: 'Add project',
    presetsRecentProjects: 'Recent projects',
    presetsPathPlaceholder: '/path/to/project',
    presetsAddBtn: 'Add',
    presetsRemoveProject: 'Remove override',
    presetsRemoveModalTitle: 'Remove project preset?',
    presetsRemoveModalDesc: (name) =>
      `Remove custom overrides for "${name}"? Runs in this project will inherit global defaults.`,
    presetsStageCol: 'Stage',
    presetsModelCol: 'Model',
    presetsEffortCol: 'Effort',
    presetsInheritGlobal: (val) => (val ? `Inherit · ${val}` : 'Inherit default'),
    presetsFollowDefault: 'Default',
    presetsResetStage: 'Reset stage to default',
    presetsCustomOption: 'Custom model…',
    effortLabels: {
      '': 'Default',
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      xhigh: 'Extra High',
      max: 'Max',
      ultra: 'Ultra',
    },
    presetsCustomTitle: 'Custom model',
    presetsCustomPlaceholder: 'Enter model ID',
    presetsSaveBtn: 'Save',
    presetsDoneBtn: 'Done',
    presetsNote:
      'Precedence: explicit CLI flags > project preset > global preset > env vars > Codex default. Pass <code>--stage</code> via <code>run_codex.sh</code> to apply. High-spend tiers set here count as pre-approved.',
    presetsSaved: 'Presets saved',
    presetsSaveFailed: (m) => `Save failed: ${m}`,
    presetsInvalidPath: 'Enter an absolute directory path starting with /',
    presetsInvalidModel: 'Enter a valid model ID (no spaces)',
    stagePlan: 'Planning',
    stageFrontend: 'Frontend',
    stageBackend: 'Backend',
    stageReview: 'Review',
    stageTrim: 'Resume / Trim',
    stageImagegen: 'Image Gen',
    roleTitle: 'Collaboration',
    roleScopeTitle: 'Role scope',
    roleGlobal: 'Global',
    roleInheritShort: 'Global default',
    roleInheritParent: (name) => `Inherited · ${name}`,
    roleSwapTitle: (target) => `Swap role to ${target} (applies to next run)`,
    roleClearProject: 'Clear project override (restore inherited)',
    roleNextTaskHint: 'Applies to next run · active runs keep their original role.',
    roleDisabledHint: 'Role storage disabled via environment',
    roleErrorHint: (m) => `Role config error: ${m || 'invalid file'}`,
    roleEnvBadge: (name) => `ENV: ${name}`,
    roleEnvMenuNote: (name) =>
      `CODEX_WORKER_ROLE overrides active runs to ${name}. Changes below update persisted disk defaults only.`,
    roleSavedEnvHint: (saved, active) => `Saved ${saved} on disk (ENV keeps runs on ${active})`,
    roleStandardName: 'Standard',
    roleStandardAgy: 'Frontend',
    roleStandardCodex: 'Backend',
    roleStandardDesc: 'Antigravity leads frontend & visual polish; Codex leads backend & logic',
    roleSwappedName: 'Swapped',
    roleSwappedAgy: 'Backend',
    roleSwappedCodex: 'Frontend',
    roleSwappedDesc: 'Codex leads frontend & UI design; Antigravity leads backend & QA',
    roleSupervisorName: 'Supervisor',
    roleSupervisorAgy: 'Supervise & QA',
    roleSupervisorCodex: 'Full stack',
    roleSupervisorDesc: 'Codex implements full-stack milestones; Antigravity audits & verifies',
    roleCodexLeadName: 'Codex Lead',
    roleCodexLeadAgy: 'Full stack',
    roleCodexLeadCodex: 'Architecture',
    roleCodexLeadDesc: 'Antigravity writes all code; Codex leads architecture, contracts & review',
    toastRoleUpdated: (name) => `${name} · applies to next run`,
    toastRoleCleared: (name) => `Project override cleared · inherits ${name}`,
    toastRoleConflict: 'Role changed elsewhere — synced latest state',
    toastRoleFailed: (m) => `Role update failed: ${m}`,
    viewDetails: 'Run details',
    viewLastRun: 'View last run',
    prevActive: 'Previous active run',
    nextActive: 'Next active run',
    stopRun: 'Stop run',
    stopModalTitle: 'Stop running task?',
    stopModalDesc: (title) =>
      `Send SIGTERM to "${title}" and terminate its Codex process group? Edited files remain in place.`,
    confirmStop: 'Stop task',
    toastStopped: 'Stop signal sent',
    toastStopFailed: (m) => `Stop failed: ${m}`,
    clearFinished: 'Clear finished runs',
    clearModalTitle: 'Clear finished runs?',
    clearModalDesc: (n) =>
      `Remove ${n} finished monitor entr${n === 1 ? 'y' : 'ies'}? Active runs and original log files are preserved.`,
    cancel: 'Cancel',
    confirmClear: 'Clear history',
    close: 'Close',
    switchLangLabel: 'Language',
    switchLangTarget: '简体中文',
    collapseAll: 'Collapse all groups',
    expandAll: 'Expand all groups',
    filterAll: 'All',
    filterRunning: 'Running',
    filterFinished: 'Finished',
    searchPlaceholder: 'Search runs',
    clearSearch: 'Clear search',
    emptySearchTitle: 'No matching runs',
    emptyRunningTitle: 'No active runs',
    emptyRunningDesc: 'Active Codex runs will appear here live.',
    emptyFinishedTitle: 'No finished runs',
    emptyFinishedDesc: 'Completed runs will be archived here.',
    emptyAllTitle: 'No Codex runs yet',
    emptyAllDesc: 'Runs started via <code>run_codex.sh</code> are grouped here automatically.',
    emptyViewAll: 'View all runs',
    monitorError: 'Monitor error',
    backRuns: 'Runs',
    back: 'Back',
    loadingRun: 'Loading run…',
    detailsToggle: 'Details',
    metaWorkdir: 'Workdir',
    metaModeSandbox: 'Mode / Sandbox',
    metaStage: 'Stage',
    metaRole: 'Role',
    metaRunId: 'Run ID',
    metaExitCode: 'Exit code',
    metricElapsed: 'Elapsed',
    metricMode: 'Mode',
    metricRole: 'Role',
    metricTokens: 'Tokens',
    metricCmds: 'Commands',
    metricFiles: 'Files',
    tabActivity: 'Activity',
    tabFiles: 'Files',
    tabReport: 'Report',
    tabLog: 'Log',
    showAllEvents: (n) => `Show all ${n} events`,
    collapseEvents: 'Show fewer',
    noEvents: 'No execution events recorded yet.',
    noFiles: 'No files edited in this run.',
    waitingReport: 'The final report will appear once this run finishes.',
    noReport: 'No final report was written for this run.',
    noLog: 'No log output yet.',
    fileModified: 'Edited',
    copyReport: 'Copy report',
    copyLog: 'Copy log',
    copySummary: 'Copy summary',
    attach: 'Attach to input',
    groupRunning: (n) => `${n} live`,
    defaultVal: 'default',
    cmdUnit: (n) => `${n} ${n === 1 ? 'cmd' : 'cmds'}`,
    fileUnit: (n) => `${n} ${n === 1 ? 'file' : 'files'}`,
    statusRunning: 'Running',
    statusOk: 'Completed',
    statusFailed: 'Failed',
    statusInterrupted: 'Interrupted',
    statusStale: 'Unexpected stop',
    activityCompletedFiles: (n) => `${n} ${n === 1 ? 'file' : 'files'} touched`,
    activityCompletedCmds: (n) => `${n} ${n === 1 ? 'cmd' : 'cmds'} ran`,
    activityCompleted: 'Completed',
    activityInterrupted: (code) => `Interrupted · exit ${code}`,
    activityFailed: (code) => `Failed · exit ${code}`,
    activityStale: 'Process exited unexpectedly',
    toastCleared: (n) => (n > 0 ? `Cleared ${n} finished run${n === 1 ? '' : 's'}` : 'Nothing to clear'),
    toastClearFailed: (m) => `Clear failed: ${m}`,
    toastLoadFailed: (m) => `Load failed: ${m}`,
    toastFileUnavailable: 'File preview unavailable on this surface',
    toastFileUnsupported: 'Host does not support opening files here',
    toastAttached: 'Attached run summary to next message',
    toastAttachFailed: (m) => `Attach failed: ${m}`,
    toastCopied: 'Copied to clipboard',
    toastCopyUnavailable: 'Clipboard unavailable',
    toastLangSwitched: 'Switched to English',
  },
  zh: {
    brand: 'Codex Monitor',
    idle: '空闲',
    idleLastRun: '空闲 · 上次用时',
    waitingTitle: '等待首个任务',
    waitingDesc: '通过 run_codex.sh 启动的任务会实时显示在这里',
    refresh: '刷新',
    moreOptions: '更多选项',
    presetsBtn: '模型预设',
    presetsTitle: '模型与档位预设',
    presetsTitleActive: (n) => `模型与档位预设（已自定义 ${n} 项）`,
    presetsResetGlobal: '恢复默认',
    presetsResetProject: '重置项目预设',
    presetsResetModalTitle: '恢复全局默认预设？',
    presetsResetModalDesc:
      '将全局默认的六个环节清空并恢复跟随 Skill / Codex 默认策略，已单独配置的项目预设不受影响。',
    presetsResetConfirm: '恢复默认',
    presetsScope: '生效范围',
    presetsGlobal: '全局默认',
    presetsAddProject: '添加项目',
    presetsRecentProjects: '近期项目（点选即加）',
    presetsPathPlaceholder: '/Users/.../my-project',
    presetsAddBtn: '添加',
    presetsRemoveProject: '移除项目预设',
    presetsRemoveModalTitle: '移除该项目预设？',
    presetsRemoveModalDesc: (name) =>
      `移除「${name}」的自定义模型与档位配置后，该项目将回退继承全局默认预设。`,
    presetsStageCol: '环节',
    presetsModelCol: '执行模型',
    presetsEffortCol: '推理档位',
    presetsInheritGlobal: (val) => (val ? `继承 · ${val}` : '跟随默认'),
    presetsFollowDefault: '跟随默认',
    presetsResetStage: '重置该环节',
    presetsCustomOption: '自定义模型…',
    effortLabels: {
      '': '默认',
      low: '低',
      medium: '中',
      high: '高',
      xhigh: '极高',
      max: '最高',
      ultra: '极限',
    },
    presetsCustomTitle: '自定义模型',
    presetsCustomPlaceholder: '输入模型 ID',
    presetsSaveBtn: '确定',
    presetsDoneBtn: '完成',
    presetsNote:
      '生效优先级：显式 CLI 参数 > 项目预设 > 全局默认 > 环境变量 > Codex 默认。调用 <code>run_codex.sh --stage</code> 自动套用，在此主动预设的高耗档位视为已预授权。',
    presetsSaved: '预设已保存',
    presetsSaveFailed: (m) => `保存失败：${m}`,
    presetsInvalidPath: '请输入以 / 开头的绝对目录路径',
    presetsInvalidModel: '请输入有效的模型 ID（不能包含空格）',
    stagePlan: '架构规划',
    stageFrontend: '前端设计',
    stageBackend: '后端开发',
    stageReview: '代码审查',
    stageTrim: '返修裁剪',
    stageImagegen: '批量出图',
    roleTitle: '协作分工',
    roleScopeTitle: '分工生效范围',
    roleGlobal: '全局',
    roleInheritShort: '继承全局',
    roleInheritParent: (name) => `继承上级 · ${name}`,
    roleSwapTitle: (target) => `一键互换为「${target}」（下一任务生效）`,
    roleClearProject: '清除项目覆写（恢复继承）',
    roleNextTaskHint: '从下一次任务起生效，运行中的任务保持原分工。',
    roleDisabledHint: '角色存储已被环境变量禁用',
    roleErrorHint: (m) => `角色配置异常：${m || '文件格式无效'}`,
    roleEnvBadge: (name) => `环境变量: ${name}`,
    roleEnvMenuNote: (name) =>
      `当前受 CODEX_WORKER_ROLE 覆盖，实际执行固定为「${name}」；下方仅更新磁盘默认配置。`,
    roleSavedEnvHint: (saved, active) => `已保存「${saved}」（环境变量仍固定为「${active}」）`,
    roleStandardName: '标准分工',
    roleStandardAgy: '前端',
    roleStandardCodex: '后端',
    roleStandardDesc: 'Antigravity 主写前端与视觉，Codex 主写后端与纯逻辑',
    roleSwappedName: '角色互换',
    roleSwappedAgy: '后端',
    roleSwappedCodex: '前端',
    roleSwappedDesc: 'Codex 主写前端与视觉设计，Antigravity 负责后端与实屏验收',
    roleSupervisorName: 'Codex 全托管',
    roleSupervisorAgy: '总控验收',
    roleSupervisorCodex: '全栈编码',
    roleSupervisorDesc: 'Codex 按里程碑全栈编码，Antigravity 负责总控与验收',
    roleCodexLeadName: 'AGY 全栈主写',
    roleCodexLeadAgy: '全栈编码',
    roleCodexLeadCodex: '架构终审',
    roleCodexLeadDesc: 'Antigravity 全栈编码，Codex 负责架构提案、契约与终审',
    toastRoleUpdated: (name) => `${name} · 下一任务生效`,
    toastRoleCleared: (name) => `已清除项目覆写 · 现继承「${name}」`,
    toastRoleConflict: '其他面板刚改过角色，已自动同步最新状态',
    toastRoleFailed: (m) => `角色切换失败：${m}`,
    viewDetails: '查看详情',
    viewLastRun: '查看上次运行',
    prevActive: '上一个运行任务',
    nextActive: '下一个运行任务',
    stopRun: '停止任务',
    stopModalTitle: '停止正在运行的任务？',
    stopModalDesc: (title) =>
      `将向「${title}」发送 SIGTERM 信号并安全终止其 Codex 进程组；已写入的文件改动会保留。`,
    confirmStop: '停止任务',
    toastStopped: '已发送停止信号',
    toastStopFailed: (m) => `停止失败：${m}`,
    clearFinished: '清除已结束记录',
    clearModalTitle: '清除已结束记录？',
    clearModalDesc: (n) =>
      `将移除 ${n} 条已结束的监控记录；正在运行的任务和原始日志文件不会被删除。`,
    cancel: '取消',
    confirmClear: '清除记录',
    close: '关闭',
    switchLangLabel: '切换语言',
    switchLangTarget: 'English',
    collapseAll: '折叠所有分组',
    expandAll: '展开所有分组',
    filterAll: '全部',
    filterRunning: '运行中',
    filterFinished: '已结束',
    searchPlaceholder: '搜索任务',
    clearSearch: '清空搜索',
    emptySearchTitle: '没有匹配的任务',
    emptyRunningTitle: '当前没有运行中的任务',
    emptyRunningDesc: '新的 Codex 任务启动后会实时显示在这里',
    emptyFinishedTitle: '暂无已结束记录',
    emptyFinishedDesc: '任务结束后会自动归档在这里',
    emptyAllTitle: '暂无 Codex 任务',
    emptyAllDesc: '通过 <code>run_codex.sh</code> 启动的任务会按项目或对话自动分组。',
    emptyViewAll: '查看全部记录',
    monitorError: '监控读取异常',
    backRuns: '任务记录',
    back: '返回',
    loadingRun: '正在加载任务…',
    detailsToggle: '技术详情',
    metaWorkdir: '工作目录',
    metaModeSandbox: '模式 / 沙箱',
    metaStage: '执行环节',
    metaRole: '协作分工',
    metaRunId: 'Run ID',
    metaExitCode: '退出码',
    metricElapsed: '耗时',
    metricMode: '模式',
    metricRole: '分工',
    metricTokens: 'Tokens',
    metricCmds: '命令',
    metricFiles: '改动文件',
    tabActivity: '活动',
    tabFiles: '文件',
    tabReport: '报告',
    tabLog: '日志',
    showAllEvents: (n) => `展开全部 ${n} 条活动`,
    collapseEvents: '收起活动',
    noEvents: '暂无执行活动记录。',
    noFiles: '本次运行没有改动文件。',
    waitingReport: '任务结束后，最终报告会显示在这里。',
    noReport: '本次运行未生成最终报告。',
    noLog: '暂无日志输出。',
    fileModified: '已修改',
    copyReport: '复制报告',
    copyLog: '复制日志',
    copySummary: '复制摘要',
    attach: '附加到输入',
    groupRunning: (n) => `${n} 运行中`,
    defaultVal: '默认',
    cmdUnit: (n) => `${n} 条命令`,
    fileUnit: (n) => `${n} 个文件`,
    statusRunning: '运行中',
    statusOk: '已完成',
    statusFailed: '失败',
    statusInterrupted: '已中断',
    statusStale: '意外停止',
    activityCompletedFiles: (n) => `改动 ${n} 个文件`,
    activityCompletedCmds: (n) => `执行 ${n} 条命令`,
    activityCompleted: '已完成',
    activityInterrupted: (code) => `已中断 · exit ${code}`,
    activityFailed: (code) => `失败 · exit ${code}`,
    activityStale: '进程意外退出',
    toastCleared: (n) => (n > 0 ? `已清除 ${n} 条已结束记录` : '没有可清除的记录'),
    toastClearFailed: (m) => `清除失败：${m}`,
    toastLoadFailed: (m) => `加载失败：${m}`,
    toastFileUnavailable: '当前视图无法打开文件预览',
    toastFileUnsupported: '当前宿主不支持从面板直接打开文件',
    toastAttached: '已将任务摘要附加到输入框',
    toastAttachFailed: (m) => `附加失败：${m}`,
    toastCopied: '已复制到剪贴板',
    toastCopyUnavailable: '当前环境不可访问剪贴板',
    toastLangSwitched: '已切换为简体中文',
  },
};

function detectDefaultLocale(hostLocale) {
  const raw = String(hostLocale || navigator.language || '').toLowerCase();
  return raw.startsWith('zh') ? 'zh' : 'en';
}

const PRESET_STAGES = ['plan', 'frontend', 'backend', 'review', 'trim', 'imagegen'];
const EFFORT_OPTIONS = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'];
const ROLE_PROFILES = ['standard', 'swapped', 'supervisor', 'codex-lead'];
const ROLE_SWAP_MAP = {
  standard: 'swapped',
  swapped: 'standard',
  supervisor: 'codex-lead',
  'codex-lead': 'supervisor',
};

const ICON_PATHS = {
  pulse: 'M1.4 13.3h4.25l2.72-7.65 3.92 12.6 3.1-8.3 2.3 3.35h4.91',
  refresh: 'M20.5 10a8.5 8.5 0 1 0-2.05 7.54M20.5 4v6h-6',
  dots: 'M5 12h.05M12 12h.05M19 12h.05',
  sliders:
    'M3 7h4m5 0h9M3 17h10m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  chat: 'M20 11.5a7.5 7.5 0 0 1-7.5 7.5c-1.3 0-2.5-.3-3.6-.9L4 19.5l1.4-4.2A7.5 7.5 0 1 1 20 11.5Z',
  folder:
    'M3 7V5a1 1 0 0 1 1-1h5l3 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 9.5h18',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  down: 'M6 9l6 6 6-6',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  expand: 'M6 18 18 6M7 6h11v11',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  check: 'm5.5 12.5 4.2 4.3L19 7.2',
  x: 'm6 6 12 12M6 18 18 6',
  pause: 'M8 6v12m8-12v12',
  alert: 'M12 6v7m0 4v.5',
  term: 'm4 6 6 6-6 6m9 0h7',
  doc: 'M6 3h8l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v6h6M8 13h7m-7 4h5',
  globe:
    'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18m-9-9c-5 4-5 14 0 18 5-4 5-14 0-18Z',
  copy: 'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Zm5-4a2 2 0 0 0-2-1H5a2 2 0 0 0-2 2v8q0 2 2 2',
  attach:
    'm20.5 11.5-8 8a6 6 0 1 1-8.5-8.5l8-8a4 4 0 1 1 5.65 5.65l-8 8a2 2 0 1 1-2.82-2.83l7-7',
  bin: 'M3 6h18M9 6V3h6v3m-10 0 1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7',
  plus: 'M5 12h14M12 5v14',
  fold: 'm6 3 6 5 6-5M6 21l6-5 6 5M5 12h14',
  layout:
    'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 9h18m-12 0v11',
  image:
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 18l6-6 4 4 3-3 4 4M9 8h.1',
  cut: 'M9 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8.3 8.7 20 20M8.3 15.3 20 4',
};

function icon(name, size = 16, strokeWidth = 1.75) {
  if (name === 'stop') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3.4" fill="currentColor"/></svg>`;
  }
  if (name === 'agy') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><mask id="p-ag-m" maskUnits="userSpaceOnUse" x="0" y="1" width="24" height="23"><path d="M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z" fill="#fff"/></mask><filter id="p-ag-f1" x="-3.3" y="-11.9" width="19.9" height="17.6" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1.12"/></filter><filter id="p-ag-f2" x="4.2" y="-13.5" width="38.9" height="38.6" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="5.4"/></filter><filter id="p-ag-f3" x="-21.9" y="-10.6" width="41" height="36.6" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.59"/></filter><filter id="p-ag-f4" x="-19.1" y="-10.3" width="36.7" height="36.6" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.59"/></filter><filter id="p-ag-f5" x="1" y="8.8" width="33.6" height="34.1" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.36"/></filter><filter id="p-ag-f6" x="-6.2" y="-21.7" width="36" height="35.3" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.95"/></filter><filter id="p-ag-f7" x="-12" y="-0.5" width="45.2" height="46.6" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.53"/></filter><filter id="p-ag-f8" x="10.5" y="0.6" width="25.1" height="24.1" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.16"/></filter><filter id="p-ag-f9" x="5.8" y="-12.5" width="33.5" height="30" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.67"/></filter><filter id="p-ag-f10" x="-8.4" y="-8.9" width="22.2" height="26.2" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.3"/></filter></defs><g mask="url(#p-ag-m)"><g filter="url(#p-ag-f1)"><path d="M-1.018-3.992c-.408 3.591 2.686 6.89 6.91 7.37 4.225.48 7.98-2.043 8.387-5.633.408-3.59-2.686-6.89-6.91-7.37-4.225-.479-7.98 2.043-8.387 5.633z" fill="#FFE432"/></g><g filter="url(#p-ag-f2)"><path d="M15.269 7.747c1.058 4.557 5.691 7.374 10.348 6.293 4.657-1.082 7.575-5.653 6.516-10.21-1.058-4.556-5.691-7.374-10.348-6.292-4.657 1.082-7.575 5.653-6.516 10.21z" fill="#FC413D"/></g><g filter="url(#p-ag-f3)"><path d="M-12.443 10.804c1.338 4.703 7.36 7.11 13.453 5.378 6.092-1.733 9.947-6.95 8.61-11.652C8.282-.173 2.26-2.58-3.833-.848-9.925.884-13.78 6.1-12.443 10.804z" fill="#00B95C"/></g><g filter="url(#p-ag-f4)"><path d="M-7.608 14.703c3.352 3.424 9.126 3.208 12.896-.483 3.77-3.69 4.108-9.459.756-12.883C2.69-2.087-3.083-1.871-6.853 1.82c-3.77 3.69-4.108 9.458-.755 12.883z" fill="#00B95C"/></g><g filter="url(#p-ag-f5)"><path d="M9.932 27.617c1.04 4.482 5.384 7.303 9.7 6.3 4.316-1.002 6.971-5.448 5.93-9.93-1.04-4.483-5.384-7.304-9.7-6.301-4.316 1.002-6.971 5.448-5.93 9.93z" fill="#3186FF"/></g><g filter="url(#p-ag-f6)"><path d="M2.572-8.185C.392-3.329 2.778 2.472 7.9 4.771c5.122 2.3 11.042.227 13.222-4.63 2.18-4.855-.205-10.656-5.327-12.955-5.122-2.3-11.042-.227-13.222 4.63z" fill="#FBBC04"/></g><g filter="url(#p-ag-f7)"><path d="M-3.267 38.686c-5.277-2.072 3.742-19.117 5.984-24.83 2.243-5.712 8.34-8.664 13.616-6.592 5.278 2.071 11.533 13.482 9.29 19.195-2.242 5.713-23.613 14.298-28.89 12.227z" fill="#3186FF"/></g><g filter="url(#p-ag-f8)"><path d="M28.71 17.471c-1.413 1.649-5.1.808-8.236-1.878-3.135-2.687-4.531-6.201-3.118-7.85 1.412-1.649 5.1-.808 8.235 1.878s4.532 6.2 3.119 7.85z" fill="#749BFF"/></g><g filter="url(#p-ag-f9)"><path d="M18.163 9.077c5.81 3.93 12.502 4.19 14.946.577 2.443-3.612-.287-9.727-6.098-13.658-5.81-3.931-12.502-4.19-14.946-.577-2.443 3.612.287 9.727 6.098 13.658z" fill="#FC413D"/></g><g filter="url(#p-ag-f10)"><path d="M-.915 2.684c-1.44 3.473-.97 6.967 1.05 7.804 2.02.837 4.824-1.3 6.264-4.772 1.44-3.473.97-6.967-1.05-7.804-2.02-.837-4.824 1.3-6.264 4.772z" fill="#FFEE48"/></g></g></svg>`;
  }
  if (name === 'codex') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.4" y="7.8" width="13.4" height="9" rx="2" fill="#fff"/><path fill-rule="evenodd" clip-rule="evenodd" d="M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z" fill="url(#p-codex)"/></svg>`;
  }
  const stroke = name === 'pulse' ? 'url(#p-signal)' : 'currentColor';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="${ICON_PATHS[name] || ICON_PATHS.layers}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

const WAVE_HTML = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

const state = {
  locale: detectDefaultLocale(''),
  localePinned: false,
  localeSeq: 0,
  localeSaving: false,
  view: 'list', // 'list' | 'detail'
  snapshot: {
    stateDir: '',
    updatedAt: '',
    prefs: { locale: '' },
    activePresetCount: 0,
    role: {
      status: 'ok',
      errorMessage: '',
      rolesFile: '',
      revision: 0,
      global: 'standard',
      globalSwapTarget: 'swapped',
      envOverride: '',
      projects: {},
      effective: { profile: 'standard', source: 'default', projectPath: '' },
      knownProjects: [],
    },
    counts: { total: 0, running: 0, ok: 0, failed: 0, other: 0 },
    runs: [],
  },
  roleScope: '__global__',
  roleSaving: false,
  roleSaveEpoch: 0,
  roleMutationSeq: 0,
  roleSaveQueue: Promise.resolve(),
  focusedRunId: null,
  filter: 'all', // 'all' | 'running' | 'finished'
  searchQuery: '',
  collapsedGroups: new Set(),
  selectedRunId: null,
  selectedDetail: null,
  detailSeq: 0,
  detailTab: 'activity', // 'activity' | 'files' | 'report' | 'log'
  eventsExpanded: false,
  metaOpen: false,
  listScrollY: 0,
  presetsData: null,
  presetsError: '',
  presetsLoading: false,
  presetScope: '__global__',
  scopeChangeSeq: 0,
  presetsSaveQueue: Promise.resolve(),
  hostCapabilities: {},
  loading: true,
  hasInitialData: false,
  error: '',
  toast: '',
  toastTimer: null,
  sheet: null,
  // sheet kinds:
  // { kind: 'roles', scope, revision } | { kind: 'more' } | { kind: 'presets' } | ...
  // | { kind: 'more' } | { kind: 'presets' } | { kind: 'addProject' } | { kind: 'customModel', stage }
  // | { kind: 'clear' } | { kind: 'stop', runId, title } | { kind: 'removeProject', path, label }
  // | { kind: 'resetGlobal' } | { kind: 'resetProject' }
  pollTimer: null,
  tickTimer: null,
  inFlight: false,
  lastFingerprint: '',
  presetsPrefetched: false,
  lastSheetKind: null,
  popoverOpen: false,
  lastHtml: {
    head: null,
    dial: null,
    probes: null,
    track: null,
    roles: null,
    rail: null,
    feed: null,
    sheetBody: null,
  },
};

function setHtmlIfChanged(el, cacheKey, html) {
  if (!el) return false;
  if (state.lastHtml[cacheKey] === html) return false;
  state.lastHtml[cacheKey] = html;
  el.innerHTML = html;
  return true;
}

function getBoardScrollEl() {
  return window.innerWidth > 800 ? document.getElementById('feed') : null;
}

function getBoardScrollTop() {
  const el = getBoardScrollEl();
  return el ? el.scrollTop : window.scrollY;
}

function setBoardScrollTop(y) {
  const el = getBoardScrollEl();
  if (el) el.scrollTop = y;
  else window.scrollTo(0, y);
}

function syncScrolledClass() {
  const el = getBoardScrollEl();
  const scrolled = el ? el.scrollTop > 12 : window.scrollY > 24;
  document.body.classList.toggle('scrolled', scrolled);
}

function effortDisplayLabel(effort, dict) {
  const key = String(effort || '');
  return dict.effortLabels?.[key] || key || dict.presetsFollowDefault;
}

function t() {
  return STRINGS[state.locale] || STRINGS.en;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineEmphasis(escaped) {
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, '$1<em>$2</em>');
}

function extractMarkdownLinksRaw(rawText, tokens) {
  let out = '';
  let i = 0;
  while (i < rawText.length) {
    const openBracket = rawText.indexOf('[', i);
    if (openBracket === -1) {
      out += rawText.slice(i);
      break;
    }
    const closeBracket = rawText.indexOf('](', openBracket + 1);
    if (closeBracket === -1) {
      out += rawText.slice(i);
      break;
    }
    const nestedBracket = rawText.indexOf('[', openBracket + 1);
    if (nestedBracket !== -1 && nestedBracket < closeBracket) {
      out += rawText.slice(i, nestedBracket);
      i = nestedBracket;
      continue;
    }
    const destStart = closeBracket + 2;
    let url = '';
    let isAngleWrapped = false;
    let closeParen = -1;

    if (rawText[destStart] === '<') {
      isAngleWrapped = true;
      let j = destStart + 1;
      while (j < rawText.length) {
        if (rawText[j] === '\\' && j + 1 < rawText.length) {
          j += 2;
          continue;
        }
        if (rawText[j] === '>') break;
        if (rawText[j] === '\n') {
          j = -1;
          break;
        }
        j += 1;
      }
      if (j !== -1 && j < rawText.length && rawText[j] === '>' && rawText[j + 1] === ')') {
        url = rawText.slice(destStart + 1, j).trim();
        closeParen = j + 1;
      }
    } else {
      let depth = 0;
      let j = destStart;
      while (j < rawText.length) {
        const ch = rawText[j];
        if (ch === '\\' && j + 1 < rawText.length) {
          j += 2;
          continue;
        }
        if (ch === '(') {
          depth += 1;
        } else if (ch === ')') {
          if (depth === 0) {
            closeParen = j;
            break;
          }
          depth -= 1;
        } else if (ch === '\n' || /\s/.test(ch)) {
          break;
        }
        j += 1;
      }
      if (closeParen !== -1) {
        url = rawText.slice(destStart, closeParen).trim();
      }
    }

    if (closeParen === -1) {
      out += rawText.slice(i, openBracket + 1);
      i = openBracket + 1;
      continue;
    }

    const label = rawText.slice(openBracket + 1, closeBracket);
    const hasSpace = /\s/.test(url);
    const isSafeWebUrl = !hasSpace && (url.startsWith('http://') || url.startsWith('https://'));
    const isFileUri = url.startsWith('file:///');
    const isPosixAbs = url.startsWith('/') && !url.startsWith('//');
    const isWinAbs = /^[A-Za-z]:\//.test(url);
    const isLocalPath = Boolean(url) && (isFileUri || isPosixAbs || isWinAbs) && (!hasSpace || isAngleWrapped);

    if (label && isSafeWebUrl) {
      const labelHtml = formatInlineEmphasis(escapeHtml(label));
      const idx = tokens.length;
      tokens.push(`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${labelHtml}</a>`);
      out += rawText.slice(i, openBracket) + `\u0000TOK${idx}\u0000`;
      i = closeParen + 1;
    } else if (label && isLocalPath) {
      let localPath = isFileUri ? url.slice(7) : url;
      if (isFileUri && /^\/[A-Za-z]:\//.test(localPath)) localPath = localPath.slice(1);
      localPath = localPath.replace(/#L\d+(?:-L?\d+)?$/i, '');
      try {
        localPath = decodeURIComponent(localPath);
      } catch {
        // Keep raw path if percent sequences are literal characters.
      }
      const escPath = escapeHtml(localPath);
      const labelHtml = formatInlineEmphasis(escapeHtml(label));
      const idx = tokens.length;
      tokens.push(`<button type="button" class="md-file-link" data-open-file="${escPath}" title="${escPath}">${labelHtml}</button>`);
      out += rawText.slice(i, openBracket) + `\u0000TOK${idx}\u0000`;
      i = closeParen + 1;
    } else {
      out += rawText.slice(i, openBracket + 1);
      i = openBracket + 1;
    }
  }
  return out;
}

function renderInlineMarkdown(text) {
  const tokens = [];
  const withCodePlaceholders = String(text ?? '').replace(/`([^`]+)`/g, (_m, code) => {
    const idx = tokens.length;
    tokens.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000TOK${idx}\u0000`;
  });
  const withLinkPlaceholders = extractMarkdownLinksRaw(withCodePlaceholders, tokens);
  const html = formatInlineEmphasis(escapeHtml(withLinkPlaceholders));
  const restore = (s) => s.replace(/\u0000TOK(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] || '');
  return restore(restore(html));
}

function splitMarkdownTableCells(line) {
  let s = String(line || '').trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') {
      cur += '|';
      i += 1;
    } else if (ch === '`') {
      inCode = !inCode;
      cur += ch;
    } else if (!inCode && ch === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseMarkdownTableSep(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed.includes('|')) return null;
  const cells = splitMarkdownTableCells(trimmed);
  if (cells.length === 0) return null;
  const aligns = [];
  for (const cell of cells) {
    if (!/^:?-{2,}:?$/.test(cell)) return null;
    if (cell.startsWith(':') && cell.endsWith(':')) aligns.push('center');
    else if (cell.endsWith(':')) aligns.push('right');
    else aligns.push('left');
  }
  return aligns;
}

function renderSimpleMarkdown(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inCode = false;
  let codeBuf = [];
  let listType = null;
  let paraBuf = [];
  let quoteBuf = [];

  const flushPara = () => {
    if (!paraBuf.length) return;
    out.push(`<p>${paraBuf.map((l) => renderInlineMarkdown(l)).join('<br>')}</p>`);
    paraBuf = [];
  };
  const flushQuote = () => {
    if (!quoteBuf.length) return;
    out.push(`<blockquote>${quoteBuf.map((l) => renderInlineMarkdown(l)).join('<br>')}</blockquote>`);
    quoteBuf = [];
  };
  const closeList = () => {
    if (!listType) return;
    out.push(`</${listType}>`);
    listType = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      flushPara();
      flushQuote();
      closeList();
      if (inCode) {
        out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      flushQuote();
      closeList();
      continue;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushPara();
      flushQuote();
      closeList();
      const lvl = Math.min(4, heading[1].length);
      out.push(`<h${lvl}>${renderInlineMarkdown(heading[2])}</h${lvl}>`);
      continue;
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushPara();
      flushQuote();
      closeList();
      out.push('<hr>');
      continue;
    }
    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushPara();
      closeList();
      quoteBuf.push(quoteMatch[1]);
      continue;
    }
    flushQuote();

    // GFM Markdown table: header row + separator row (|---|---|)
    if (trimmed.includes('|') && i + 1 < lines.length) {
      const aligns = parseMarkdownTableSep(lines[i + 1]);
      if (aligns) {
        const headers = splitMarkdownTableCells(trimmed);
        if (headers.length === aligns.length) {
          flushPara();
          closeList();
          const colCount = headers.length;
          const thHtml = headers
            .map((h, idx) => `<th style="text-align:${aligns[idx]}">${renderInlineMarkdown(h)}</th>`)
            .join('');
          const bodyRows = [];
          i += 1; // consume separator row
          while (i + 1 < lines.length) {
            const nextTrim = lines[i + 1].trim();
            if (
              !nextTrim ||
              !nextTrim.includes('|') ||
              nextTrim.startsWith('```') ||
              nextTrim.startsWith('>') ||
              /^#{1,6}\s/.test(nextTrim) ||
              /^[-*_]{3,}$/.test(nextTrim) ||
              /^[-*+]\s+/.test(nextTrim) ||
              /^\d+\.\s+/.test(nextTrim)
            ) {
              break;
            }
            i += 1;
            const rawCells = splitMarkdownTableCells(nextTrim);
            const tds = [];
            for (let c = 0; c < colCount; c += 1) {
              const val = c < rawCells.length ? rawCells[c] : '';
              tds.push(`<td style="text-align:${aligns[c]}">${renderInlineMarkdown(val)}</td>`);
            }
            bodyRows.push(`<tr>${tds.join('')}</tr>`);
          }
          out.push(
            `<div class="md-table-wrap"><table><thead><tr>${thHtml}</tr></thead>${
              bodyRows.length ? `<tbody>${bodyRows.join('')}</tbody>` : ''
            }</table></div>`,
          );
          continue;
        }
      }
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        out.push('<ul>');
      }
      out.push(`<li>${renderInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        out.push('<ol>');
      }
      out.push(`<li>${renderInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }
    closeList();
    paraBuf.push(trimmed);
  }
  if (inCode && codeBuf.length) {
    out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  }
  flushPara();
  flushQuote();
  closeList();
  return out.join('');
}

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function formatClockHtml(ms) {
  return formatDuration(ms)
    .split(':')
    .map((part) => escapeHtml(part))
    .join('<span class="sep">:</span>');
}

function liveDurationMs(run) {
  if (!run) return 0;
  if (run.status === 'running' && run.startedAt) {
    const startMs = Date.parse(run.startedAt);
    if (Number.isFinite(startMs)) return Math.max(0, Date.now() - startMs);
  }
  return run.durationMs || 0;
}

function formatTokens(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function isHighTierRun(model, effort) {
  const e = String(effort || '').toLowerCase();
  const m = String(model || '').toLowerCase();
  if (e === 'xhigh' || e === 'max' || e === 'ultra') return true;
  if (m && (m.includes('6.2-astra') || m.includes('pro') || m.includes('frontier'))) return true;
  return false;
}

function statusLabel(status, dict = t()) {
  if (status === 'running') return dict.statusRunning;
  if (status === 'ok') return dict.statusOk;
  if (status === 'failed') return dict.statusFailed;
  if (status === 'interrupted') return dict.statusInterrupted;
  if (status === 'stale') return dict.statusStale;
  return dict.idle;
}

function localizedActivity(run, dict = t()) {
  if (run.status === 'ok') {
    const parts = [];
    if (run.commandCount > 0) parts.push(dict.cmdUnit(run.commandCount));
    if (run.editedFileCount > 0) parts.push(dict.fileUnit(run.editedFileCount));
    return parts.length ? parts.join(' · ') : dict.activityCompleted;
  }
  if (run.status === 'interrupted') return dict.activityInterrupted(run.exitCode ?? '—');
  if (run.status === 'failed') return dict.activityFailed(run.exitCode ?? '—');
  if (run.status === 'stale') return dict.activityStale;
  const raw = String(run.currentActivity || '').trim();
  if (raw) return raw;
  return dict.statusRunning;
}

function toFileUri(absPath) {
  const normalized = String(absPath || '').replace(/\\/g, '/');
  const encoded = normalized
    .split('/')
    .map((seg, idx) => (idx === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(seg)))
    .join('/');
  return encoded.startsWith('/') ? `file://${encoded}` : `file:///${encoded}`;
}

function showToast(message) {
  state.toast = message;
  const el = document.getElementById('toast');
  if (el) {
    el.textContent = message;
    el.classList.add('show');
  }
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    state.toast = '';
    const node = document.getElementById('toast');
    if (node) node.classList.remove('show');
  }, 2300);
}

function applyThemeContext(ctx) {
  if (!ctx) return;
  if (ctx.theme === 'light' || ctx.theme === 'dark') {
    const root = document.documentElement;
    const changed = root.getAttribute('data-theme') !== ctx.theme;
    if (changed) root.classList.add('theme-switching');
    applyDocumentTheme(ctx.theme);
    root.setAttribute('data-theme', ctx.theme);
    if (changed) {
      void root.offsetWidth;
      root.classList.remove('theme-switching');
    }
  }
  if (!state.localePinned && ctx.locale) {
    state.locale = detectDefaultLocale(ctx.locale);
  }
}

function applySnapshotLocale(snapshot) {
  const saved = snapshot?.prefs?.locale;
  if (saved === 'en' || saved === 'zh') {
    state.locale = saved;
    state.localePinned = true;
  }
}

function getRoleData() {
  return (
    state.snapshot.role || {
      status: 'ok',
      errorMessage: '',
      rolesFile: '',
      revision: 0,
      global: 'standard',
      globalSwapTarget: 'swapped',
      envOverride: '',
      projects: {},
      effective: { profile: 'standard', source: 'default', projectPath: '' },
      knownProjects: [],
    }
  );
}

function reconcileRoleScope() {
  if (state.roleScope === '__global__') return;
  const roleData = getRoleData();
  const known = Array.isArray(roleData.knownProjects) ? roleData.knownProjects : [];
  const hasExplicit = Boolean(roleData.projects?.[state.roleScope]);
  if (!hasExplicit && !known.some((p) => p.path === state.roleScope)) {
    state.roleScope = '__global__';
  }
}

function getRoleMeta(profile, dict = t()) {
  if (profile === 'swapped') {
    return {
      name: dict.roleSwappedName,
      agy: dict.roleSwappedAgy,
      codex: dict.roleSwappedCodex,
      desc: dict.roleSwappedDesc,
    };
  }
  if (profile === 'supervisor') {
    return {
      name: dict.roleSupervisorName,
      agy: dict.roleSupervisorAgy,
      codex: dict.roleSupervisorCodex,
      desc: dict.roleSupervisorDesc,
    };
  }
  if (profile === 'codex-lead') {
    return {
      name: dict.roleCodexLeadName,
      agy: dict.roleCodexLeadAgy,
      codex: dict.roleCodexLeadCodex,
      desc: dict.roleCodexLeadDesc,
    };
  }
  return {
    name: dict.roleStandardName,
    agy: dict.roleStandardAgy,
    codex: dict.roleStandardCodex,
    desc: dict.roleStandardDesc,
  };
}

function resolveScopeRole(roleData, scope) {
  const status = roleData.status || 'ok';
  const errorMessage = roleData.errorMessage || '';
  const globalRole = ROLE_PROFILES.includes(roleData.global) ? roleData.global : 'standard';
  const envOverride = ROLE_PROFILES.includes(roleData.envOverride) ? roleData.envOverride : '';
  const isGlobal = scope === '__global__';
  const known = Array.isArray(roleData.knownProjects) ? roleData.knownProjects : [];
  const projEntry = !isGlobal ? known.find((p) => p.path === scope) : null;
  const exactOverride = !isGlobal ? roleData.projects?.[scope] || projEntry?.role || '' : '';

  const persistedProfile = isGlobal
    ? globalRole
    : ROLE_PROFILES.includes(projEntry?.persistedProfile)
      ? projEntry.persistedProfile
      : ROLE_PROFILES.includes(exactOverride)
        ? exactOverride
        : globalRole;
  const swapTarget = isGlobal
    ? ROLE_PROFILES.includes(roleData.globalSwapTarget)
      ? roleData.globalSwapTarget
      : ROLE_SWAP_MAP[globalRole] || 'swapped'
    : ROLE_PROFILES.includes(projEntry?.swapTarget)
      ? projEntry.swapTarget
      : ROLE_SWAP_MAP[persistedProfile] || 'swapped';
  const effectiveProfile = envOverride
    ? envOverride
    : isGlobal
      ? persistedProfile
      : ROLE_PROFILES.includes(projEntry?.effectiveProfile)
        ? projEntry.effectiveProfile
        : persistedProfile;
  const scopeLabel = isGlobal
    ? t().roleGlobal
    : projEntry?.label || scope.split('/').filter(Boolean).pop() || scope;

  const persistedSource = isGlobal
    ? 'global'
    : typeof projEntry?.persistedSource === 'string' && projEntry.persistedSource
      ? projEntry.persistedSource
      : exactOverride
        ? 'project'
        : 'global';

  return {
    roleData,
    status,
    errorMessage,
    isGlobal,
    globalRole,
    envOverride,
    projectOverride: exactOverride,
    persistedProfile,
    persistedSource,
    swapTarget,
    activeProfile: effectiveProfile,
    scopeLabel,
    knownProjects: known,
  };
}

function getCurrentRoleContext() {
  return resolveScopeRole(getRoleData(), state.roleScope);
}

function stageMeta(stage, dict = t()) {
  const map = {
    plan: { name: dict.stagePlan, icon: 'layers' },
    frontend: { name: dict.stageFrontend, icon: 'layout' },
    backend: { name: dict.stageBackend, icon: 'term' },
    review: { name: dict.stageReview, icon: 'search' },
    trim: { name: dict.stageTrim, icon: 'cut' },
    imagegen: { name: dict.stageImagegen, icon: 'image' },
  };
  return map[stage] || { name: stage || dict.defaultVal, icon: 'layers' };
}

function getModelCatalog() {
  const raw = state.presetsData?.modelCatalog;
  if (Array.isArray(raw) && raw.length > 0) return raw;
  return [
    { slug: 'gpt-6.3-astra', displayName: 'gpt-6.3-astra', efforts: EFFORT_OPTIONS },
    { slug: 'gpt-6.2-sol', displayName: 'gpt-6.2-sol', efforts: EFFORT_OPTIONS },
    { slug: 'gpt-6.2-astra', displayName: 'gpt-6.2-astra', efforts: EFFORT_OPTIONS },
  ];
}

function getEffortsForStage(stage) {
  const presets = state.presetsData?.presets || { global: {}, projects: {} };
  const isGlobal = state.presetScope === '__global__';
  const activeStages = isGlobal ? presets.global || {} : presets.projects?.[state.presetScope]?.stages || {};
  const effectiveModel = activeStages[stage]?.model || presets.global?.[stage]?.model || '';
  if (effectiveModel) {
    const entry = getModelCatalog().find((m) => m.slug === effectiveModel);
    if (entry?.efforts?.length) return entry.efforts;
  }
  return EFFORT_OPTIONS;
}

function formatModelDisplay(slug) {
  if (!slug) return '';
  const entry = getModelCatalog().find((m) => m.slug === slug);
  return entry?.displayName || slug;
}

function getMatchingRuns() {
  const all = state.snapshot.runs || [];
  const q = state.searchQuery.trim().toLowerCase();
  return all.filter((r) => {
    if (state.filter === 'running' && r.status !== 'running') return false;
    if (state.filter === 'finished' && r.status === 'running') return false;
    if (!q) return true;
    const hay = [
      r.title,
      r.groupTitle,
      r.projectName,
      r.cwd,
      r.model,
      r.effort,
      r.stage,
      r.role,
      r.currentActivity,
      statusLabel(r.status),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

function groupRuns(runs) {
  const map = new Map();
  for (const run of runs) {
    const key = run.groupKey || (run.cwd ? `project:${run.cwd}` : 'project:unknown');
    let group = map.get(key);
    if (!group) {
      const kind = run.groupKind || 'project';
      group = {
        key,
        title:
          kind === 'conversation'
            ? run.conversationTitle || run.groupTitle || run.projectName || 'Workspace'
            : run.groupTitle || run.projectName || 'Workspace',
        hasConversationTitle: kind === 'conversation' && Boolean(run.conversationTitle),
        kind,
        runningCount: 0,
        latestStartedAt: run.startedAt || '',
        runs: [],
      };
      map.set(key, group);
    } else if (group.kind === 'conversation' && !group.hasConversationTitle && run.conversationTitle) {
      group.title = run.conversationTitle;
      group.hasConversationTitle = true;
    }
    group.runs.push(run);
    if (run.status === 'running') group.runningCount += 1;
    if (String(run.startedAt || '') > String(group.latestStartedAt || '')) {
      group.latestStartedAt = run.startedAt || '';
    }
  }
  const groups = Array.from(map.values());
  groups.sort((a, b) => {
    const aActive = a.runningCount > 0 ? 0 : 1;
    const bActive = b.runningCount > 0 ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return String(b.latestStartedAt).localeCompare(String(a.latestStartedAt));
  });
  return groups;
}

function computeRenderFingerprint() {
  const roleState = getRoleData();
  return JSON.stringify({
    locale: state.locale,
    view: state.view,
    filter: state.filter,
    search: state.searchQuery,
    focused: state.focusedRunId,
    collapsed: Array.from(state.collapsedGroups).sort(),
    selectedRunId: state.selectedRunId,
    detailTab: state.detailTab,
    eventsExpanded: state.eventsExpanded,
    metaOpen: state.metaOpen,
    detail: state.selectedDetail
      ? {
          id: state.selectedDetail.runId,
          status: state.selectedDetail.status,
          model: state.selectedDetail.model,
          effort: state.selectedDetail.effort,
          sandbox: state.selectedDetail.sandbox,
          role: state.selectedDetail.role || '',
          stage: state.selectedDetail.stage || '',
          tokensUsed: state.selectedDetail.tokensUsed,
          events: state.selectedDetail.events,
          editedFiles: state.selectedDetail.editedFiles,
          reportLen: (state.selectedDetail.report || '').length,
          tailHash: (state.selectedDetail.tailLines || []).join('\n'),
          logBytes: state.selectedDetail.logBytes,
        }
      : null,
    presetCount: state.snapshot.activePresetCount || 0,
    role: {
      status: roleState.status || 'ok',
      err: roleState.errorMessage || '',
      env: roleState.envOverride || '',
      rev: roleState.revision ?? 0,
      global: roleState.global || 'standard',
      projects: roleState.projects || {},
      scope: state.roleScope,
      saving: state.roleSaving,
    },
    counts: state.snapshot.counts,
    runs: (state.snapshot.runs || []).map((r) => ({
      id: r.runId,
      status: r.status,
      title: r.title,
      model: r.model,
      effort: r.effort,
      role: r.role || '',
      stage: r.stage || '',
      act: r.currentActivity,
      cmd: r.commandCount,
      files: r.editedFileCount,
      tok: r.tokensUsed,
      gKey: r.groupKey,
      gTitle: r.groupTitle,
    })),
    sheet: state.sheet,
    presetsData: state.sheet?.kind === 'presets' || state.sheet?.kind === 'addProject' ? state.presetsData : null,
    presetsLoading: state.presetsLoading,
    presetsError: state.presetsError,
    presetScope: state.presetScope,
    loading: state.loading,
    error: state.error,
    canAttach: Boolean(state.hostCapabilities?.updateModelContext),
  });
}

function hasActiveTextSelection() {
  const sel = window.getSelection?.();
  return Boolean(sel && !sel.isCollapsed && String(sel).trim().length > 0);
}

function getClearableRunIds() {
  return (state.snapshot.runs || [])
    .filter((r) => r.status !== 'running')
    .map((r) => r.runId);
}

function sameStringList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function applyIncomingSnapshot(incoming, { reqRoleSeq = state.roleMutationSeq } = {}) {
  const curRole = state.snapshot.role;
  const nextRole = incoming.role;
  const keepNewerLocalRole =
    state.roleSaving ||
    reqRoleSeq !== state.roleMutationSeq ||
    (curRole &&
      nextRole &&
      curRole.status === 'ok' &&
      nextRole.status === 'ok' &&
      Number.isInteger(curRole.revision) &&
      Number.isInteger(nextRole.revision) &&
      nextRole.revision < curRole.revision);
  state.snapshot = keepNewerLocalRole ? { ...incoming, role: curRole } : incoming;
  reconcileRoleScope();
  if (
    state.sheet?.kind === 'roles' &&
    state.sheet.scope &&
    state.sheet.scope !== '__global__' &&
    state.roleScope !== state.sheet.scope
  ) {
    state.sheet = null;
  }
}

async function fetchSnapshot({ fromPoll = false } = {}) {
  if (state.inFlight) return;
  state.inFlight = true;
  const reqLocaleSeq = state.localeSeq;
  const reqRoleSeq = state.roleMutationSeq;
  try {
    const listRes = await app.callServerTool({
      name: 'codex_monitor_list_runs',
      arguments: { limit: 60 },
    });
    const prevSheetKind = state.sheet?.kind || null;
    if (listRes?.isError) {
      const msg = listRes.content?.[0]?.text || 'Failed to load runs';
      if (!state.hasInitialData) state.error = msg;
    } else if (listRes?.structuredContent?.runs) {
      applyIncomingSnapshot(listRes.structuredContent, { reqRoleSeq });
      state.hasInitialData = true;
      if (!state.localeSaving && reqLocaleSeq === state.localeSeq) {
        applySnapshotLocale(state.snapshot);
      }
      state.error = '';
    }
    const roleSheetEvicted = prevSheetKind === 'roles' && !state.sheet;
    if (roleSheetEvicted) renderSheet(t());
    if (state.view === 'detail' && state.selectedRunId) {
      const targetRunId = state.selectedRunId;
      const reqSeq = ++state.detailSeq;
      const detailRes = await app.callServerTool({
        name: 'codex_monitor_get_run',
        arguments: { runId: targetRunId },
      });
      if (reqSeq !== state.detailSeq || state.selectedRunId !== targetRunId) return;
      if (detailRes?.structuredContent && !detailRes.isError) {
        state.selectedDetail = detailRes.structuredContent;
      } else {
        state.selectedRunId = null;
        state.selectedDetail = null;
        state.view = 'list';
        document.body.classList.remove('inspect');
      }
    }
    if (roleSheetEvicted) state.lastHtml.sheetBody = null;
  } catch (err) {
    if (!state.hasInitialData) {
      state.error = err instanceof Error ? err.message : String(err);
    }
  } finally {
    state.loading = false;
    state.inFlight = false;
    if (state.hasInitialData && !state.presetsPrefetched) prefetchPresets();
    const searching = document.activeElement?.id === 'query';
    let sheetForced = state.lastHtml.sheetBody === null && Boolean(document.getElementById('sheet-panel'));
    if (state.sheet?.kind === 'clear') {
      const latestClearIds = getClearableRunIds();
      if (!sameStringList(state.sheet.runIds, latestClearIds)) {
        state.sheet = latestClearIds.length ? { kind: 'clear', runIds: latestClearIds } : null;
        sheetForced = true;
      }
    }
    if (sheetForced || !fromPoll || (!hasActiveTextSelection() && !state.sheet && !searching)) {
      render({ fromPoll, force: sheetForced });
    }
    schedulePoll();
  }
}

function schedulePoll() {
  if (state.pollTimer) clearTimeout(state.pollTimer);
  if (document.hidden) return;
  const hasRunning = (state.snapshot.counts?.running || 0) > 0;
  state.pollTimer = setTimeout(() => fetchSnapshot({ fromPoll: true }), hasRunning ? 1200 : 4000);
}

async function openDetail(runId, preferredTab = null) {
  const reqSeq = ++state.detailSeq;
  if (state.view === 'list') state.listScrollY = getBoardScrollTop();
  state.view = 'detail';
  state.selectedRunId = runId;
  state.selectedDetail = null;
  state.eventsExpanded = false;
  state.metaOpen = false;
  const summaryRun = (state.snapshot.runs || []).find((r) => r.runId === runId);
  state.detailTab =
    preferredTab || (summaryRun?.status === 'running' ? 'activity' : summaryRun?.status === 'ok' ? 'report' : 'log');
  document.body.classList.add('inspect');
  render({ force: true });
  setBoardScrollTop(0);
  syncScrolledClass();
  try {
    const res = await app.callServerTool({
      name: 'codex_monitor_get_run',
      arguments: { runId },
    });
    if (reqSeq !== state.detailSeq || state.selectedRunId !== runId) return;
    if (res?.structuredContent && !res.isError) {
      state.selectedDetail = res.structuredContent;
      if (!preferredTab) {
        if (state.selectedDetail.status === 'running') state.detailTab = 'activity';
        else if (state.selectedDetail.report) state.detailTab = 'report';
        else if (state.selectedDetail.tailLines?.length) state.detailTab = 'log';
        else state.detailTab = 'activity';
      }
    }
  } catch (err) {
    if (reqSeq !== state.detailSeq) return;
    showToast(t().toastLoadFailed(err instanceof Error ? err.message : String(err)));
  }
  render({ force: true });
}

function backToList() {
  state.detailSeq += 1;
  state.view = 'list';
  state.selectedRunId = null;
  state.selectedDetail = null;
  document.body.classList.remove('inspect');
  render({ force: true });
  setBoardScrollTop(state.listScrollY || 0);
  syncScrolledClass();
  fetchSnapshot();
}

async function prefetchPresets() {
  if (state.presetsPrefetched || state.presetsData) return;
  state.presetsPrefetched = true;
  try {
    const res = await app.callServerTool({ name: 'codex_monitor_get_presets', arguments: {} });
    if (!res?.isError && res?.structuredContent) {
      state.presetsData = res.structuredContent;
    }
  } catch {
    state.presetsPrefetched = false;
  }
}

async function openPresetsSheet() {
  closePopover();
  state.sheet = { kind: 'presets' };
  state.presetsError = '';
  state.presetsLoading = !state.presetsData;
  const prevSerialized = state.presetsData ? JSON.stringify(state.presetsData) : '';
  render({ force: true });
  try {
    const res = await app.callServerTool({ name: 'codex_monitor_get_presets', arguments: {} });
    if (res?.isError) {
      state.presetsError = res.content?.[0]?.text || 'Failed to load presets';
    } else if (res?.structuredContent) {
      state.presetsData = res.structuredContent;
      state.presetsError = '';
      if (
        state.presetScope !== '__global__' &&
        !Object.prototype.hasOwnProperty.call(state.presetsData.presets?.projects || {}, state.presetScope)
      ) {
        state.presetScope = '__global__';
      }
    } else {
      state.presetsError = 'Empty presets response';
    }
  } catch (err) {
    state.presetsError = err instanceof Error ? err.message : String(err);
  } finally {
    state.presetsLoading = false;
  }
  const nextSerialized = state.presetsData ? JSON.stringify(state.presetsData) : '';
  if (state.sheet?.kind === 'presets' && (nextSerialized !== prevSerialized || state.presetsError)) {
    render({ force: true });
  }
}

function clonePresets() {
  return JSON.parse(
    JSON.stringify(
      state.presetsData?.presets || {
        version: 1,
        global: Object.fromEntries(PRESET_STAGES.map((s) => [s, { model: '', effort: '' }])),
        projects: {},
      },
    ),
  );
}

function normalizeClientPath(rawPath) {
  const parts = String(rawPath || '').trim().split('/');
  const stack = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length > 0) stack.pop();
    } else {
      stack.push(part);
    }
  }
  return `/${stack.join('/')}`;
}

function enqueuePresetsMutation(buildRequestArgs, { selectScope = null, reopenPresets = false } = {}) {
  state.presetsSaveQueue = state.presetsSaveQueue
    .catch(() => {})
    .then(async () => {
      const prevPresetsData = state.presetsData;
      const prevScope = state.presetScope;
      const scopeSeqBefore = state.scopeChangeSeq;
      try {
        const next = clonePresets();
        const requestArgs = buildRequestArgs(next);
        if (!requestArgs) return;
        if (state.presetsData) state.presetsData = { ...state.presetsData, presets: next };
        if (selectScope !== null) state.presetScope = selectScope;
        if (reopenPresets) state.sheet = { kind: 'presets' };
        render({ force: true });
        const res = await app.callServerTool({
          name: 'codex_monitor_save_presets',
          arguments: requestArgs,
        });
        if (res?.isError) throw new Error(res.structuredContent?.message || 'error');
        if (res?.structuredContent?.presets) state.presetsData = res.structuredContent;
        showToast(t().presetsSaved);
        fetchSnapshot();
        render({ force: true });
      } catch (err) {
        state.presetsData = prevPresetsData;
        if (selectScope !== null && state.scopeChangeSeq === scopeSeqBefore) {
          state.presetScope = prevScope;
        }
        if (state.presetScope !== '__global__' && !state.presetsData?.presets?.projects?.[state.presetScope]) {
          state.presetScope = '__global__';
        }
        showToast(t().presetsSaveFailed(err instanceof Error ? err.message : String(err)));
        render({ force: true });
      }
    });
  return state.presetsSaveQueue;
}

function updateStageField(stage, field, value, { reopenPresets = false } = {}) {
  const scope = state.presetScope;
  return enqueuePresetsMutation(
    (next) => {
      if (scope === '__global__') {
        next.global[stage] = { ...(next.global[stage] || { model: '', effort: '' }), [field]: value };
        return { patchField: { scope: 'global', stage, field, value } };
      }
      const entry = next.projects[scope];
      if (!entry) return;
      entry.stages[stage] = { ...(entry.stages[stage] || { model: '', effort: '' }), [field]: value };
      return { patchField: { scope: 'project', projectPath: scope, label: entry.label, stage, field, value } };
    },
    { reopenPresets },
  );
}

function resetSingleStage(stage) {
  const scope = state.presetScope;
  return enqueuePresetsMutation((next) => {
    if (scope === '__global__') {
      next.global[stage] = { model: '', effort: '' };
      return { global: next.global };
    }
    const entry = next.projects[scope];
    if (!entry) return;
    delete entry.stages[stage];
    return { upsertProject: { path: scope, label: entry.label, stages: entry.stages } };
  });
}

function addProjectPreset(rawPath, label = '') {
  const raw = String(rawPath || '').trim();
  if (!raw.startsWith('/') || !raw.replaceAll('/', '')) {
    showToast(t().presetsInvalidPath);
    return;
  }
  const normalized = normalizeClientPath(raw);
  const derivedLabel = label || normalized.split('/').filter(Boolean).pop() || normalized;
  return enqueuePresetsMutation(
    (next) => {
      if (!next.projects[normalized]) {
        next.projects[normalized] = {
          label: derivedLabel,
          stages: Object.fromEntries(PRESET_STAGES.map((s) => [s, { model: '', effort: '' }])),
        };
      }
      return { addProject: { path: normalized, label: derivedLabel } };
    },
    { selectScope: normalized, reopenPresets: true },
  );
}

function removeProjectPreset(projectPath) {
  return enqueuePresetsMutation(
    (next) => {
      delete next.projects[projectPath];
      return { removeProject: projectPath };
    },
    { selectScope: '__global__', reopenPresets: true },
  );
}

function resetCurrentProjectPreset() {
  const scope = state.presetScope;
  return enqueuePresetsMutation(
    (next) => {
      const entry = next.projects[scope];
      if (!entry) return;
      entry.stages = {};
      return { upsertProject: { path: scope, label: entry.label, stages: entry.stages } };
    },
    { reopenPresets: true },
  );
}

function resetGlobalPresets() {
  state.sheet = { kind: 'presets' };
  render({ force: true });
  state.presetsSaveQueue = state.presetsSaveQueue
    .catch(() => {})
    .then(async () => {
      try {
        const res = await app.callServerTool({
          name: 'codex_monitor_save_presets',
          arguments: { resetGlobal: true },
        });
        if (res?.isError) {
          showToast(t().presetsSaveFailed(res.structuredContent?.message || 'error'));
          return;
        }
        if (res?.structuredContent?.presets) state.presetsData = res.structuredContent;
        showToast(t().presetsSaved);
        fetchSnapshot();
      } catch (err) {
        showToast(t().presetsSaveFailed(err instanceof Error ? err.message : String(err)));
      } finally {
        render({ force: true });
      }
    });
  return state.presetsSaveQueue;
}

function notifyRoleContextBestEffort(roleProfile, scopeLabel, envOverride = '') {
  if (!state.hostCapabilities?.updateModelContext || envOverride) return;
  const meta = getRoleMeta(roleProfile, STRINGS.en);
  app
    .updateModelContext({
      content: [
        {
          type: 'text',
          text: `Codex Worker role updated (${scopeLabel}): ${roleProfile} — ${meta.desc}. Applies to the next task; running tasks keep their original role.`,
        },
      ],
    })
    .catch(() => {});
}

function openRolesSheet() {
  const roleData = getRoleData();
  const revision = Number.isInteger(roleData.revision) ? roleData.revision : 0;
  state.sheet = { kind: 'roles', scope: state.roleScope, revision };
  render({ force: true });
}

function enqueueRoleMutation(
  actionPayload,
  { isClear = false, animateSwap = false, scopeOverride = null, expectedRevisionOverride = null } = {},
) {
  if (state.roleSaving) return state.roleSaveQueue;
  const capturedScope = scopeOverride ?? state.roleScope;
  const capturedRoleData = getRoleData();
  if ((capturedRoleData.status || 'ok') !== 'ok') return state.roleSaveQueue;
  const capturedRevision = Number.isInteger(expectedRevisionOverride)
    ? expectedRevisionOverride
    : Number.isInteger(capturedRoleData.revision)
      ? capturedRoleData.revision
      : 0;
  const capturedEpoch = state.roleSaveEpoch;
  const reqArgs = {
    ...(capturedScope === '__global__'
      ? { scope: 'global' }
      : { scope: 'project', projectPath: capturedScope }),
    ...actionPayload,
    expectedRevision: capturedRevision,
  };

  state.roleSaving = true;
  state.roleMutationSeq += 1;
  state.sheet = null;
  render({ force: true });

  state.roleSaveQueue = state.roleSaveQueue
    .catch(() => {})
    .then(async () => {
      if (capturedEpoch !== state.roleSaveEpoch) return;
      try {
        const res = await app.callServerTool({
          name: 'codex_monitor_set_role',
          arguments: reqArgs,
        });
        const sc = res?.structuredContent;
        if (sc?.role) {
          state.roleMutationSeq += 1;
          state.snapshot = { ...state.snapshot, role: sc.role };
          reconcileRoleScope();
        }
        if (sc?.conflict) {
          state.roleSaveEpoch += 1;
          showToast(t().toastRoleConflict);
          return;
        }
        if (res?.isError) throw new Error(sc?.message || res.content?.[0]?.text || 'error');
        const savedCtx = resolveScopeRole(getRoleData(), capturedScope);
        const serverPersisted =
          capturedScope !== '__global__' && ROLE_PROFILES.includes(sc?.role?.targetPersisted?.profile)
            ? sc.role.targetPersisted.profile
            : savedCtx.persistedProfile;
        const resolvedActive = savedCtx.envOverride || serverPersisted;
        const persistedMeta = getRoleMeta(serverPersisted);
        if (savedCtx.envOverride) {
          showToast(t().roleSavedEnvHint(persistedMeta.name, getRoleMeta(savedCtx.envOverride).name));
        } else if (isClear) {
          showToast(t().toastRoleCleared(persistedMeta.name));
        } else {
          showToast(t().toastRoleUpdated(persistedMeta.name));
        }
        notifyRoleContextBestEffort(
          resolvedActive,
          capturedScope === '__global__' ? 'global' : capturedScope,
          savedCtx.envOverride,
        );
      } catch (err) {
        state.roleSaveEpoch += 1;
        showToast(t().toastRoleFailed(err instanceof Error ? err.message : String(err)));
      } finally {
        state.roleSaving = false;
        render({ force: true });
        if (animateSwap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          document
            .querySelector('#btn-role-swap svg')
            ?.animate([{ transform: 'rotate(180deg)' }, { transform: 'rotate(360deg)' }], {
              duration: 420,
              easing: 'cubic-bezier(0.18, 0.8, 0.23, 1)',
            });
          document.querySelectorAll('.worker small').forEach((el) => {
            el.animate([{ opacity: 0.12, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], {
              duration: 320,
            });
          });
        }
      }
    });
  return state.roleSaveQueue;
}

async function handleStopRun(runId) {
  state.sheet = null;
  render({ force: true });
  try {
    const res = await app.callServerTool({ name: 'codex_monitor_stop_run', arguments: { runId } });
    if (res?.structuredContent?.snapshot) applyIncomingSnapshot(res.structuredContent.snapshot);
    if (res?.isError) {
      showToast(t().toastStopFailed(res.structuredContent?.reason || 'unknown'));
    } else {
      showToast(t().toastStopped);
      setTimeout(() => fetchSnapshot(), 400);
    }
  } catch (err) {
    showToast(t().toastStopFailed(err instanceof Error ? err.message : String(err)));
  }
  render({ force: true });
}

async function handleClearFinished() {
  const confirmedIds =
    state.sheet?.kind === 'clear' && Array.isArray(state.sheet.runIds)
      ? [...state.sheet.runIds]
      : getClearableRunIds();
  state.sheet = null;
  render({ force: true });
  if (confirmedIds.length === 0) return;
  try {
    const res = await app.callServerTool({
      name: 'codex_monitor_clear_history',
      arguments: { runIds: confirmedIds },
    });
    if (res?.structuredContent?.snapshot) applyIncomingSnapshot(res.structuredContent.snapshot);
    const removed = res?.structuredContent?.removed ?? 0;
    if (
      state.view === 'detail' &&
      state.selectedRunId &&
      !(state.snapshot.runs || []).some((r) => r.runId === state.selectedRunId)
    ) {
      state.view = 'list';
      state.selectedRunId = null;
      state.selectedDetail = null;
      document.body.classList.remove('inspect');
    }
    showToast(t().toastCleared(removed));
  } catch (err) {
    showToast(t().toastClearFailed(err instanceof Error ? err.message : String(err)));
  }
  render({ force: true });
}

async function handleToggleLocale() {
  const nextLocale = state.locale === 'zh' ? 'en' : 'zh';
  const mySeq = ++state.localeSeq;
  state.locale = nextLocale;
  state.localePinned = true;
  state.localeSaving = true;
  state.sheet = null;
  render({ force: true });
  try {
    await app.callServerTool({ name: 'codex_monitor_set_prefs', arguments: { locale: nextLocale } });
  } catch {
    // Keep in-memory toggle if persistence fails.
  } finally {
    if (mySeq === state.localeSeq) state.localeSaving = false;
  }
  showToast(t().toastLangSwitched);
}

async function handleOpenFile(absPath) {
  try {
    const res = await app.request(
      {
        method: 'com.google.antigravity/toggle-aux-pane',
        params: { tabType: 'fileView', uri: toFileUri(absPath) },
      },
      ToggleAuxPaneResultSchema,
    );
    if (res?.isError) showToast(t().toastFileUnavailable);
  } catch {
    showToast(t().toastFileUnsupported);
  }
}

function buildContextSnippet(detail) {
  const header = [
    `Codex Worker Run: ${detail.title}`,
    `Status: ${detail.status} | Mode: ${detail.mode} | Model: ${detail.model || 'default'}`,
    detail.cwd ? `Workdir: ${detail.cwd}` : '',
    detail.editedFiles?.length
      ? `Touched files: ${detail.editedFiles.map((f) => `${f.status ? `${f.status} ` : ''}${f.path}`).join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  const body = detail.report
    ? detail.report.slice(0, 6000)
    : (detail.tailLines || []).slice(-35).join('\n');
  return `${header}\n\n${body}`.trim();
}

async function handleAttachContext() {
  if (!state.selectedDetail) return;
  try {
    await app.updateModelContext({
      content: [{ type: 'text', text: buildContextSnippet(state.selectedDetail) }],
    });
    showToast(t().toastAttached);
  } catch (err) {
    showToast(t().toastAttachFailed(err instanceof Error ? err.message : String(err)));
  }
}

async function handleCopyCurrentDetail() {
  const detail = state.selectedDetail;
  if (!detail) return;
  let text = buildContextSnippet(detail);
  if (state.detailTab === 'report' && detail.report) text = detail.report;
  else if (state.detailTab === 'log' && detail.tailLines?.length) text = detail.tailLines.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    showToast(t().toastCopied);
  } catch {
    showToast(t().toastCopyUnavailable);
  }
}

/* ---------- Rendering Sections ---------- */

function renderHeader(dict) {
  const head = document.getElementById('head');
  if (!head) return;
  const activePresets = state.snapshot.activePresetCount || 0;
  const presetLabel = activePresets > 0 ? dict.presetsTitleActive(activePresets) : dict.presetsTitle;
  const html = `
    <h1 class="identity">
      <span class="mark">${icon('pulse', 24, 2.35)}</span>
      <span class="ellipsis">${escapeHtml(dict.brand)}</span>
    </h1>
    <div class="tools">
      <button type="button" class="soft preferences" id="btn-presets" title="${escapeHtml(presetLabel)}" aria-label="${escapeHtml(presetLabel)}">
        ${icon('sliders', 16)}
        <span>${escapeHtml(dict.presetsBtn)}</span>
        ${activePresets > 0 ? `<span class="btn-count">${activePresets}</span>` : ''}
      </button>
      <button type="button" class="circle" id="btn-refresh" title="${escapeHtml(dict.refresh)}" aria-label="${escapeHtml(dict.refresh)}">
        ${icon('refresh', 16)}
      </button>
      <button type="button" class="circle" id="btn-more" title="${escapeHtml(dict.moreOptions)}" aria-label="${escapeHtml(dict.moreOptions)}">
        ${icon('dots', 16, 3.2)}
      </button>
    </div>
  `;
  setHtmlIfChanged(head, 'head', html);
}

function renderHero(dict, { animate = false } = {}) {
  const hero = document.getElementById('hero');
  const dial = document.getElementById('dial');
  const probes = document.getElementById('probes');
  const track = document.getElementById('track');
  if (!hero || !dial || !probes || !track) return;

  if (state.loading && !state.hasInitialData) {
    hero.dataset.state = 'idle';
    setHtmlIfChanged(
      dial,
      'dial',
      `<div class="status"><span class="lamp"></span><span>${escapeHtml(dict.loadingRun)}</span></div><div class="clock standby">—<span class="sep">:</span>—</div>`,
    );
    setHtmlIfChanged(probes, 'probes', '');
    setHtmlIfChanged(
      track,
      'track',
      `<span class="skel-bar" style="width:62%;height:18px;"></span><span class="skel-bar" style="width:44%;height:13px;margin-top:8px;"></span><div class="actionline"><span class="skel-bar" style="flex:1;height:42px;border-radius:50px;"></span></div>`,
    );
    return;
  }

  const runs = state.snapshot.runs || [];
  const activeRuns = runs.filter((r) => r.status === 'running');
  const isDetail = state.view === 'detail' && Boolean(state.selectedRunId);
  const run = isDetail
    ? state.selectedDetail || runs.find((r) => r.runId === state.selectedRunId) || null
    : activeRuns.find((r) => r.runId === state.focusedRunId) || activeRuns[0] || runs[0] || null;

  if (!isDetail && run && run.status === 'running') {
    state.focusedRunId = run.runId;
  }

  const isEmpty = !isDetail && !run;
  const isIdle = !isDetail && Boolean(run) && activeRuns.length === 0;
  const heroState = isEmpty ? 'empty' : isIdle ? 'idle' : run?.status || 'idle';
  hero.dataset.state = heroState;

  const headline = isEmpty
    ? dict.idle
    : isIdle
      ? dict.idleLastRun
      : statusLabel(heroState, dict);
  const showArrows = !isDetail && activeRuns.length > 1;
  const durMs = run ? liveDurationMs(run) : 0;
  const isLong = durMs >= 3600 * 1000;

  const dialHtml = `
    <div class="status"><span class="lamp"></span><span>${escapeHtml(headline)}</span></div>
    ${
      showArrows
        ? `<button type="button" class="pager prev" id="btn-prev-active" title="${escapeHtml(dict.prevActive)}" aria-label="${escapeHtml(dict.prevActive)}">${icon('left', 15)}</button>
           <button type="button" class="pager next" id="btn-next-active" title="${escapeHtml(dict.nextActive)}" aria-label="${escapeHtml(dict.nextActive)}">${icon('right', 15)}</button>`
        : ''
    }
    ${
      run
        ? `<div class="clock${isLong ? ' long' : ''}" data-live-clock="${escapeHtml(run.runId)}">${formatClockHtml(durMs)}</div>`
        : `<div class="clock standby">—<span class="sep">:</span>—</div>`
    }
  `;
  setHtmlIfChanged(dial, 'dial', dialHtml);

  // Clear the 3D stage; render compact clickable instrument telemetry inside #track below the subtitle.
  setHtmlIfChanged(probes, 'probes', '');

  const cmdCount = run?.commandCount || 0;
  const fileCount =
    typeof run?.editedFileCount === 'number'
      ? run.editedFileCount
      : Array.isArray(run?.editedFiles)
        ? run.editedFiles.length
        : 0;
  const telemetryParts = !run
    ? []
    : [
        cmdCount > 0
          ? `<button type="button" class="probe-chip" data-probe-run="${escapeHtml(run.runId)}" data-probe-tab="activity" title="${escapeHtml(dict.tabActivity)}">${icon('term', 12, 1.9)}<span>${escapeHtml(dict.cmdUnit(cmdCount))}</span></button>`
          : '',
        fileCount > 0
          ? `<button type="button" class="probe-chip" data-probe-run="${escapeHtml(run.runId)}" data-probe-tab="files" title="${escapeHtml(dict.tabFiles)}">${icon('doc', 12, 1.8)}<span>${escapeHtml(dict.fileUnit(fileCount))}</span></button>`
          : '',
      ].filter(Boolean);
  const telemetryHtml = telemetryParts.length
    ? `<div class="telemetry">${telemetryParts.join('<span class="telemetry-sep" aria-hidden="true"></span>')}</div>`
    : '';

  const mainTitle = !run
    ? dict.waitingTitle
    : isDetail && run.stage
      ? stageMeta(run.stage, dict).name
      : run.title;
  const tokStr = run ? formatTokens(run.tokensUsed) : '';
  const secondary = !run
    ? dict.waitingDesc
    : isIdle
      ? [statusLabel(run.status, dict), tokStr ? `${tokStr} tokens` : ''].filter(Boolean).join(' · ')
      : isDetail
        ? [run.model || dict.defaultVal, run.effort || ''].filter(Boolean).join(' · ')
        : localizedActivity(run, dict);

  const canAttach = Boolean(state.hostCapabilities?.updateModelContext);
  let primaryBtn = '';
  if (!run) {
    primaryBtn = `<button type="button" class="soft" style="flex:1" id="btn-hero-refresh">${icon('refresh', 15)}<span>${escapeHtml(dict.refresh)}</span></button>`;
  } else if (isDetail) {
    primaryBtn = canAttach
      ? `<button type="button" class="primary" id="btn-hero-attach">${icon('attach', 15)}<span>${escapeHtml(dict.attach)}</span></button>`
      : `<button type="button" class="primary" id="btn-hero-copy">${icon('copy', 15)}<span>${escapeHtml(dict.copySummary)}</span></button>`;
  } else {
    primaryBtn = `<button type="button" class="primary" data-open-run="${escapeHtml(run.runId)}"><span>${escapeHtml(isIdle ? dict.viewLastRun : dict.viewDetails)}</span>${icon('expand', 14)}</button>`;
  }

  const stopBtn =
    run && run.status === 'running'
      ? `<button type="button" class="circle" data-stop-run="${escapeHtml(run.runId)}" data-stop-title="${escapeHtml(run.title)}" title="${escapeHtml(dict.stopRun)}" aria-label="${escapeHtml(dict.stopRun)}">${icon('stop', 16)}</button>`
      : '';

  const trackHtml = `
    <div class="${animate ? 'reveal' : ''}">
      <h2 class="ellipsis" title="${escapeHtml(mainTitle)}">${escapeHtml(mainTitle)}</h2>
      <p class="ellipsis" title="${escapeHtml(secondary)}">${escapeHtml(secondary)}</p>
      ${telemetryHtml}
    </div>
    <div class="actionline">${primaryBtn}${stopBtn}</div>
  `;
  setHtmlIfChanged(track, 'track', trackHtml);

  if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    hero.querySelectorAll('.telemetry, .clock').forEach((el) => {
      el.animate([{ opacity: 0.24, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], {
        duration: 280,
        easing: 'ease-out',
      });
    });
  }
}

function renderRoleCard(dict) {
  const el = document.getElementById('roles');
  if (!el) return;
  const ctx = getCurrentRoleContext();

  if (ctx.status === 'disabled' || ctx.status === 'error') {
    const note = ctx.status === 'disabled' ? dict.roleDisabledHint : dict.roleErrorHint(ctx.errorMessage);
    const meta = getRoleMeta(ctx.activeProfile, dict);
    el.className = 'is-unavailable';
    const html = `
      <div class="between role-top-row">
        <span class="role-name flex">${escapeHtml(meta.name)}</span>
        ${ctx.envOverride ? `<span class="env-chip">${escapeHtml(dict.roleEnvBadge(meta.name))}</span>` : ''}
      </div>
      <p class="role-note-line">${escapeHtml(note)}</p>
    `;
    setHtmlIfChanged(el, 'roles', html);
    return;
  }

  el.className = '';
  const meta = getRoleMeta(ctx.activeProfile, dict);
  const swapMeta = getRoleMeta(ctx.swapTarget, dict);
  const scopeClass = !ctx.isGlobal && ctx.projectOverride ? ' is-project' : '';

  const html = `
    <div class="between role-top-row">
      <button type="button" class="role-name" id="btn-role-menu" ${state.roleSaving ? 'disabled' : ''} title="${escapeHtml(meta.desc)}">
        <span class="ellipsis">${escapeHtml(meta.name)}</span>
        ${icon('down', 13, 2)}
      </button>
      <button type="button" class="scope${scopeClass}" id="btn-role-scope" ${state.roleSaving ? 'disabled' : ''} aria-haspopup="menu" title="${escapeHtml(ctx.isGlobal ? dict.roleGlobal : state.roleScope)}">
        ${icon(ctx.isGlobal ? 'globe' : 'folder', 14)}
        <span class="ellipsis">${escapeHtml(ctx.scopeLabel)}</span>
        ${icon('down', 12)}
      </button>
    </div>
    ${
      ctx.envOverride
        ? `<div class="env-chip ellipsis" title="${escapeHtml(dict.roleEnvMenuNote(meta.name))}">${escapeHtml(dict.roleEnvBadge(meta.name))}</div>`
        : ''
    }
    <div class="pair">
      <div class="worker">
        <span class="worker-icon">${icon('agy', 23)}</span>
        <div>
          <span>Antigravity</span>
          <small>${escapeHtml(meta.agy)}</small>
        </div>
      </div>
      <button type="button" class="circle" id="btn-role-swap" ${state.roleSaving ? 'disabled' : ''} title="${escapeHtml(dict.roleSwapTitle(swapMeta.name))}" aria-label="${escapeHtml(dict.roleSwapTitle(swapMeta.name))}">
        ${icon('swap', 16)}
      </button>
      <div class="worker">
        <div>
          <span>Codex</span>
          <small>${escapeHtml(meta.codex)}</small>
        </div>
        <span class="worker-icon">${icon('codex', 21)}</span>
      </div>
    </div>
  `;
  setHtmlIfChanged(el, 'roles', html);
}

function renderListRail(dict) {
  const rail = document.getElementById('rail');
  if (!rail) return;
  const allRuns = state.snapshot.runs || [];
  const totalCount = allRuns.length;
  const runningCount = allRuns.filter((r) => r.status === 'running').length;
  const finishedCount = Math.max(0, totalCount - runningCount);
  const hasVal = state.searchQuery.length > 0;

  const html = `
    <nav class="segments" aria-label="Filter runs">
      <button type="button" class="${state.filter === 'all' ? 'chosen' : ''}" data-filter="all" aria-pressed="${state.filter === 'all'}">
        <span class="tab-label" data-label="${escapeHtml(dict.filterAll)}">${escapeHtml(dict.filterAll)}</span><small>${totalCount}</small>
      </button>
      <button type="button" class="${state.filter === 'running' ? 'chosen' : ''}" data-filter="running" aria-pressed="${state.filter === 'running'}">
        <span class="tab-label" data-label="${escapeHtml(dict.filterRunning)}">${escapeHtml(dict.filterRunning)}</span><small>${runningCount}</small>
      </button>
      <button type="button" class="${state.filter === 'finished' ? 'chosen' : ''}" data-filter="finished" aria-pressed="${state.filter === 'finished'}">
        <span class="tab-label" data-label="${escapeHtml(dict.filterFinished)}">${escapeHtml(dict.filterFinished)}</span><small>${finishedCount}</small>
      </button>
    </nav>
    <div class="flex" style="min-width:0;flex:1;justify-content:flex-end;">
      <label class="search${hasVal ? ' has-val' : ''}">
        ${icon('search', 16)}
        <input type="search" id="query" autocomplete="off" value="${escapeHtml(state.searchQuery)}" placeholder="${escapeHtml(dict.searchPlaceholder)}" aria-label="${escapeHtml(dict.searchPlaceholder)}" />
        <kbd>/</kbd>
      </label>
      <button type="button" class="clear-search" id="btn-clear-search" title="${escapeHtml(dict.clearSearch)}" aria-label="${escapeHtml(dict.clearSearch)}">${icon('x', 15)}</button>
    </div>
  `;
  setHtmlIfChanged(rail, 'rail', html);
}

function getHeroRunId() {
  const runs = state.snapshot.runs || [];
  if (state.view === 'detail' && state.selectedRunId) return state.selectedRunId;
  const activeRuns = runs.filter((r) => r.status === 'running');
  const picked = activeRuns.find((r) => r.runId === state.focusedRunId) || activeRuns[0] || runs[0] || null;
  return picked ? picked.runId : null;
}

function renderRunRow(run, dict, isFocused = false) {
  const s = run.status;
  const live = s === 'running';
  const fine = s === 'ok';
  const symbol = live
    ? WAVE_HTML
    : icon(s === 'ok' ? 'check' : s === 'failed' ? 'x' : s === 'interrupted' ? 'pause' : 'alert', 14, 2.0);
  const note = localizedActivity(run, dict);
  const modelText = run.model || dict.defaultVal;
  const highTier = isHighTierRun(run.model, run.effort);
  const durStr = formatDuration(liveDurationMs(run));
  const tokStr = formatTokens(run.tokensUsed);
  const roleChip =
    run.role && run.role !== 'standard'
      ? `<span class="role-pill-mini">${escapeHtml(getRoleMeta(run.role, dict).name)}</span>`
      : '';

  return `
    <button type="button" class="item ${escapeHtml(s)}${isFocused ? ' is-focused' : ''}" data-open-run="${escapeHtml(run.runId)}" title="${escapeHtml(run.title)}">
      <span class="state-logo" aria-label="${escapeHtml(statusLabel(s, dict))}">${symbol}</span>
      <span class="row-body">
        <span class="title ellipsis">${escapeHtml(run.title)}</span>
        <span class="sub">
          <span class="row-model${highTier ? ' high-tier' : ''}">${escapeHtml(modelText)}${run.effort ? `<span class="effort"> · ${escapeHtml(run.effort)}</span>` : ''}</span>
          ${roleChip}
          <span class="tail ${fine || live ? '' : s === 'failed' ? 'flag' : 'waiting'}">${escapeHtml(note)}</span>
        </span>
      </span>
      <span class="figures">
        <b data-live-dur="${escapeHtml(run.runId)}">${escapeHtml(durStr)}</b>
        <small>${escapeHtml(tokStr ? `${tokStr} tok` : statusLabel(s, dict))}</small>
      </span>
      <span class="arrow">${icon('right', 14)}</span>
    </button>
  `;
}

function renderFeedList(dict) {
  const feed = document.getElementById('feed');
  if (!feed) return;

  if (state.loading && !state.hasInitialData) {
    const skelHtml = Array.from({ length: 4 })
      .map(
        () =>
          `<div class="skel-row"><span class="skel-bar" style="width:33px;height:33px;border-radius:50%;"></span><span class="skel-bar" style="flex:1;height:16px;"></span><span class="skel-bar" style="width:52px;height:15px;"></span></div>`,
      )
      .join('');
    setHtmlIfChanged(feed, 'feed', skelHtml);
    return;
  }

  if (state.error) {
    setHtmlIfChanged(
      feed,
      'feed',
      `<div class="empty">${icon('alert', 28, 1.5)}<h3>${escapeHtml(dict.monitorError)}</h3><p class="small">${escapeHtml(state.error)}</p></div>`,
    );
    return;
  }

  const allRuns = state.snapshot.runs || [];
  const matching = getMatchingRuns();
  const groups = groupRuns(matching);

  if (groups.length === 0) {
    const noRuns = allRuns.length === 0;
    const isSearch = Boolean(state.searchQuery.trim());
    const title = noRuns
      ? dict.emptyAllTitle
      : isSearch
        ? dict.emptySearchTitle
        : state.filter === 'running'
          ? dict.emptyRunningTitle
          : dict.emptyFinishedTitle;
    const desc = noRuns
      ? dict.emptyAllDesc
      : isSearch
        ? ''
        : state.filter === 'running'
          ? dict.emptyRunningDesc
          : dict.emptyFinishedDesc;
    setHtmlIfChanged(
      feed,
      'feed',
      `
      <div class="empty">
        ${icon(isSearch ? 'search' : 'layers', 28, 1.4)}
        <h3>${escapeHtml(title)}</h3>
        ${desc ? `<p class="small">${desc}</p>` : ''}
        ${!noRuns ? `<button type="button" class="soft" id="btn-reset-filter">${escapeHtml(dict.emptyViewAll)}</button>` : ''}
      </div>
    `,
    );
    return;
  }

  const focusedId = getHeroRunId();
  const listHtml = groups
    .map((group) => {
      const open = !state.collapsedGroups.has(group.key);
      const kindIcon = group.kind === 'conversation' ? 'chat' : group.kind === 'task' ? 'layers' : 'folder';
      return `
        <section class="group">
          <button type="button" class="gtitle" data-toggle-group="${escapeHtml(group.key)}" aria-expanded="${open}">
            ${icon(kindIcon, 15)}
            <span class="ellipsis">${escapeHtml(group.title)}</span>
            <span class="arr">${icon('down', 13)}</span>
            ${
              group.runningCount > 0
                ? `<span class="group-live-pill">${escapeHtml(dict.groupRunning(group.runningCount))}</span>`
                : !open
                  ? `<span class="mute small">${group.runs.length}</span>`
                  : ''
            }
          </button>
          ${open ? `<div class="rows">${group.runs.map((r) => renderRunRow(r, dict, r.runId === focusedId)).join('')}</div>` : ''}
        </section>
      `;
    })
    .join('');
  setHtmlIfChanged(feed, 'feed', listHtml);
}

function renderDetailBoard(dict, { fromPoll = false } = {}) {
  const rail = document.getElementById('rail');
  const feed = document.getElementById('feed');
  if (!rail || !feed) return;

  const detail = state.selectedDetail;
  const fallback = (state.snapshot.runs || []).find((r) => r.runId === state.selectedRunId);
  const run = detail || fallback;

  setHtmlIfChanged(
    rail,
    'rail',
    `
    <button type="button" class="return" id="btn-back">${icon('left', 15)}<span>${escapeHtml(dict.backRuns)}</span></button>
    <span class="mute small ellipsis">${escapeHtml(run?.groupTitle || run?.projectName || '')}</span>
  `,
  );

  if (!detail) {
    setHtmlIfChanged(
      feed,
      'feed',
      `
      <div class="detail">
        <span class="skel-bar" style="width:120px;height:14px;"></span>
        <span class="skel-bar" style="width:76%;height:26px;margin-top:12px;"></span>
        <span class="skel-bar" style="width:100%;height:78px;margin-top:20px;border-radius:20px;"></span>
        <span class="skel-bar" style="width:100%;height:140px;margin-top:18px;border-radius:16px;"></span>
      </div>
    `,
    );
    return;
  }

  // Capture output box scroll before replacing content on poll.
  const prevBox = feed.querySelector('[data-scroll-box="output"]');
  const savedOutTop = prevBox ? prevBox.scrollTop : 0;
  const savedOutAtBottom = prevBox
    ? prevBox.scrollHeight - prevBox.scrollTop - prevBox.clientHeight <= 24
    : false;

  const isLive = detail.status === 'running';
  const roleText = detail.role ? getRoleMeta(detail.role, dict).name : dict.defaultVal;
  const tokStr = formatTokens(detail.tokensUsed) || '—';
  const durStr = formatDuration(liveDurationMs(detail));
  const files = detail.editedFiles || [];
  const events = (detail.events || []).slice().reverse();
  const statusGlyph = isLive
    ? WAVE_HTML
    : icon(detail.status === 'ok' ? 'check' : detail.status === 'interrupted' ? 'pause' : 'alert', 16, 2.2);

  const specRows = [
    [dict.metaWorkdir, detail.cwd || '—'],
    [dict.metaModeSandbox, `${detail.mode || 'exec'} · ${detail.sandbox || dict.defaultVal}`],
    [dict.metaStage, detail.stage ? stageMeta(detail.stage, dict).name : dict.defaultVal],
    [dict.metaRole, detail.role ? `${roleText} (${detail.role})` : roleText],
    [dict.metaRunId, detail.runId || '—'],
    [dict.metaExitCode, detail.exitCode ?? '—'],
  ];

  const tabs = [
    ['activity', dict.tabActivity, events.length],
    ['files', dict.tabFiles, files.length],
    ['report', dict.tabReport, null],
    ['log', dict.tabLog, null],
  ];

  let paneHtml = '';
  if (state.detailTab === 'activity') {
    if (events.length === 0) {
      paneHtml = `<p class="blank">${escapeHtml(dict.noEvents)}</p>`;
    } else {
      const visible = state.eventsExpanded ? events : events.slice(0, 6);
      paneHtml =
        visible
          .map((ev) => {
            const isErr = String(ev.status || '').startsWith('exit');
            const kindCls =
              ev.kind === 'file' ? 'file' : ev.status === 'ok' ? 'ok' : isErr ? 'err' : 'run';
            const rightLabel =
              ev.kind === 'exec'
                ? [ev.status, ev.duration].filter(Boolean).join(' · ')
                : ev.status || '';
            const statusCls = ev.status === 'ok' ? 'ok' : isErr ? 'err' : 'mute';
            return `<div class="event">
              <span class="event-icon ${kindCls}">${icon(ev.kind === 'file' ? 'doc' : 'term', 13)}</span>
              <span>${escapeHtml(ev.summary)}</span>
              <small class="${statusCls}">${escapeHtml(rightLabel)}</small>
            </div>`;
          })
          .join('') +
        (events.length > 6
          ? `<button type="button" class="link" style="margin:10px 0 0 36px" id="btn-toggle-events"><span>${escapeHtml(
              state.eventsExpanded ? dict.collapseEvents : dict.showAllEvents(events.length),
            )}</span>${icon('down', 14)}</button>`
          : '');
    }
  } else if (state.detailTab === 'files') {
    if (files.length === 0) {
      paneHtml = `<p class="blank">${escapeHtml(dict.noFiles)}</p>`;
    } else {
      paneHtml = files
        .map(
          (f) => `<button type="button" class="file-item" data-open-file="${escapeHtml(f.path)}" title="${escapeHtml(f.path)}">
            <span class="file-flag">${escapeHtml(f.status || 'M')}</span>
            <span class="ellipsis">${escapeHtml(f.path)}</span>
            <small>${escapeHtml(f.status || dict.fileModified)}</small>
          </button>`,
        )
        .join('');
    }
  } else if (state.detailTab === 'report') {
    paneHtml = detail.report
      ? `<div class="report" data-scroll-box="output">${renderSimpleMarkdown(detail.report)}</div>`
      : `<p class="blank">${escapeHtml(isLive ? dict.waitingReport : dict.noReport)}</p>`;
  } else {
    const tail = (detail.tailLines || []).join('\n');
    paneHtml = tail
      ? `<pre data-scroll-box="output">${escapeHtml(tail)}</pre>`
      : `<p class="blank">${escapeHtml(dict.noLog)}</p>`;
  }

  const canAttach = Boolean(state.hostCapabilities?.updateModelContext);
  const copyLabel =
    state.detailTab === 'report' && detail.report
      ? dict.copyReport
      : state.detailTab === 'log'
        ? dict.copyLog
        : dict.copySummary;

  const detailHtml = `
    <article class="detail">
      <div class="flex detail-status ${escapeHtml(detail.status)}">
        ${statusGlyph}
        <span>${escapeHtml(statusLabel(detail.status, dict))}</span>
        ${detail.projectName ? `<span class="mute">· ${escapeHtml(detail.projectName)}</span>` : ''}
      </div>
      <h2>${escapeHtml(detail.title)}</h2>
      <div class="modelinfo between">
        <span class="desktop-only ellipsis">${escapeHtml(localizedActivity(detail, dict))}</span>
        <span class="mobile-only ellipsis">${escapeHtml(detail.model || dict.defaultVal)}${detail.effort ? ` · ${escapeHtml(detail.effort)}` : ''}</span>
        <button type="button" class="link" id="btn-toggle-meta" aria-expanded="${state.metaOpen}">
          <span>${escapeHtml(dict.detailsToggle)}</span>
          ${icon('down', 14)}
        </button>
      </div>
      <div class="specs" ${state.metaOpen ? '' : 'hidden'}>
        ${specRows
          .map(
            ([label, val]) =>
              `<div><span class="mute">${escapeHtml(label)}</span><span>${escapeHtml(val)}</span></div>`,
          )
          .join('')}
      </div>
      <div class="metrics mobile-only">
        <div><span>${escapeHtml(dict.metricElapsed)}</span><b data-live-dur="${escapeHtml(detail.runId)}">${escapeHtml(durStr)}</b></div>
        <div><span>${escapeHtml(dict.metricTokens)}</span><b>${escapeHtml(tokStr)}</b></div>
        <div><span>${escapeHtml(dict.metricCmds)}</span><b>${detail.commandCount || 0}</b></div>
        <div><span>${escapeHtml(dict.metricFiles)}</span><b>${files.length}</b></div>
      </div>
      <div class="metrics desktop-only">
        <div><span>${escapeHtml(dict.metricMode)}</span><b>${escapeHtml(detail.mode || 'exec')}</b></div>
        <div><span>${escapeHtml(dict.metricRole)}</span><b>${escapeHtml(roleText)}</b></div>
        <div><span>${escapeHtml(dict.metricTokens)}</span><b>${escapeHtml(tokStr)}</b></div>
      </div>
      <div id="tabs" role="tablist">
        ${tabs
          .map(
            ([key, label, count]) => `<button type="button" role="tab" data-detail-tab="${key}" class="${state.detailTab === key ? 'current' : ''}" aria-selected="${state.detailTab === key}">
              <span class="tab-label" data-label="${escapeHtml(label)}">${escapeHtml(label)}</span>${count !== null && count > 0 ? `<small>${count}</small>` : ''}
            </button>`,
          )
          .join('')}
        <button type="button" class="tab-copy" id="btn-copy-detail" title="${escapeHtml(copyLabel)}" aria-label="${escapeHtml(copyLabel)}">
          ${icon('copy', 13.5)}<span>${escapeHtml(copyLabel)}</span>
        </button>
      </div>
      <div id="pane">${paneHtml}</div>
      ${
        isLive || canAttach
          ? `<div class="bottom-line between mobile-only">
        ${
          isLive
            ? `<button type="button" class="circle" data-stop-run="${escapeHtml(detail.runId)}" data-stop-title="${escapeHtml(detail.title)}" title="${escapeHtml(dict.stopRun)}" aria-label="${escapeHtml(dict.stopRun)}">${icon('stop', 16)}</button>`
            : ''
        }
        ${
          canAttach
            ? `<button type="button" class="soft" id="btn-attach-detail">${icon('attach', 15)}<span>${escapeHtml(dict.attach)}</span></button>`
            : ''
        }
      </div>`
          : ''
      }
    </article>
  `;
  setHtmlIfChanged(feed, 'feed', detailHtml);

  const nextBox = feed.querySelector('[data-scroll-box="output"]');
  if (nextBox) {
    const autoBottom = fromPoll && state.detailTab === 'log' && isLive && savedOutAtBottom;
    nextBox.scrollTop = autoBottom ? nextBox.scrollHeight : savedOutTop;
  }
}

/* ---------- Custom Frosted Popovers & Codex-Style Effort Slider Helpers ---------- */

function closePopover() {
  const root = document.getElementById('popover-root');
  if (root) root.innerHTML = '';
  state.popoverOpen = false;
}

function openPopover(anchorEl, itemsHtml, { align = 'left' } = {}) {
  const root = document.getElementById('popover-root');
  if (!root || !anchorEl) return;
  closePopover();
  state.popoverOpen = true;
  root.innerHTML = `
    <div class="popover-backdrop" id="popover-backdrop"></div>
    <div class="popover-menu" id="popover-menu" role="menu">${itemsHtml}</div>
  `;
  const menu = document.getElementById('popover-menu');
  if (!menu) return;
  const rect = anchorEl.getBoundingClientRect();
  menu.style.minWidth = `${Math.max(204, Math.min(296, Math.round(rect.width)))}px`;
  const mw = menu.offsetWidth || 224;
  const mh = menu.offsetHeight || 200;
  const pad = 12;
  let left = align === 'right' ? rect.right - mw : rect.left;
  if (align !== 'right' && left + mw > window.innerWidth - pad) left = Math.max(pad, rect.right - mw);
  left = Math.max(pad, Math.min(left, window.innerWidth - mw - pad));
  const spaceBelow = window.innerHeight - rect.bottom - pad - 6;
  const spaceAbove = rect.top - pad - 6;
  const openUp = spaceBelow < Math.min(mh, 380) && spaceAbove > spaceBelow;
  const availH = Math.max(120, Math.min(380, Math.floor(openUp ? spaceAbove : spaceBelow)));
  menu.style.maxHeight = `${availH}px`;
  const finalH = menu.offsetHeight || availH;
  let top = openUp ? rect.top - finalH - 6 : rect.bottom + 6;
  top = Math.max(pad, Math.min(top, window.innerHeight - finalH - pad));
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
}

function openRoleScopePopover(anchorEl) {
  const dict = t();
  const roleData = getRoleData();
  const activeScope = state.sheet?.kind === 'roles' ? (state.sheet.scope || state.roleScope) : state.roleScope;
  const ctx = resolveScopeRole(roleData, activeScope);
  const known = ctx.knownProjects || [];
  const items = [
    `<button type="button" class="popover-item${ctx.isGlobal ? ' is-picked' : ''}" data-pick-role-scope="__global__" role="menuitem">
      ${icon('globe', 15)}
      <span><span class="ellipsis">${escapeHtml(dict.roleGlobal)}</span><small class="ellipsis">${escapeHtml(getRoleMeta(ctx.globalRole, dict).name)}</small></span>
      ${ctx.isGlobal ? icon('check', 16, 2.3) : ''}
    </button>`,
    ...known.map((p) => {
      const picked = activeScope === p.path;
      const label = p.label || p.path.split('/').filter(Boolean).pop() || p.path;
      const itemCtx = resolveScopeRole(roleData, p.path);
      const sub = p.role
        ? getRoleMeta(p.role, dict).name
        : String(itemCtx.persistedSource || '').startsWith('project')
          ? dict.roleInheritParent(getRoleMeta(itemCtx.persistedProfile, dict).name)
          : dict.roleInheritShort;
      return `<button type="button" class="popover-item${picked ? ' is-picked' : ''}" data-pick-role-scope="${escapeHtml(p.path)}" title="${escapeHtml(p.path)}" role="menuitem">
        ${icon('folder', 15)}
        <span><span class="ellipsis">${escapeHtml(label)}</span><small class="ellipsis">${escapeHtml(sub)}</small></span>
        ${picked ? icon('check', 16, 2.3) : ''}
      </button>`;
    }),
  ].join('');
  openPopover(anchorEl, items, { align: 'right' });
}

function openPresetScopePopover(anchorEl) {
  const dict = t();
  const presets = state.presetsData?.presets || { global: {}, projects: {} };
  const projectEntries = Object.entries(presets.projects || {});
  const isGlobal = state.presetScope === '__global__';
  const items = [
    `<button type="button" class="popover-item${isGlobal ? ' is-picked' : ''}" data-pick-preset-scope="__global__" role="menuitem">
      <span><span class="ellipsis">${escapeHtml(dict.presetsGlobal)}</span></span>
      ${isGlobal ? icon('check', 16, 2.3) : ''}
    </button>`,
    ...projectEntries.map(([pPath, entry]) => {
      const picked = state.presetScope === pPath;
      const label = entry.label || pPath.split('/').filter(Boolean).pop() || pPath;
      return `<button type="button" class="popover-item${picked ? ' is-picked' : ''}" data-pick-preset-scope="${escapeHtml(pPath)}" title="${escapeHtml(pPath)}" role="menuitem">
        <span><span class="ellipsis">${escapeHtml(label)}</span><small class="ellipsis">${escapeHtml(pPath)}</small></span>
        ${picked ? icon('check', 16, 2.3) : ''}
      </button>`;
    }),
  ].join('');
  openPopover(anchorEl, items);
}

function openStageModelPopover(stage, anchorEl) {
  const dict = t();
  const presets = state.presetsData?.presets || { global: {}, projects: {} };
  const isGlobal = state.presetScope === '__global__';
  const activeStages = isGlobal ? presets.global || {} : presets.projects?.[state.presetScope]?.stages || {};
  const glob = presets.global?.[stage] || { model: '', effort: '' };
  const cur = activeStages[stage] || { model: '', effort: '' };
  const inheritLabel = isGlobal
    ? dict.presetsFollowDefault
    : dict.presetsInheritGlobal(glob.model ? formatModelDisplay(glob.model) : '');
  const catalog = getModelCatalog();
  const modelSlugs = catalog.map((m) => m.slug);
  if (cur.model && !modelSlugs.includes(cur.model)) modelSlugs.push(cur.model);

  const items = [
    `<button type="button" class="popover-item${!cur.model ? ' is-picked' : ''}" data-pick-preset-model="${escapeHtml(stage)}" data-model-value="" role="menuitem">
      <span><span class="ellipsis">${escapeHtml(inheritLabel)}</span></span>
      ${!cur.model ? icon('check', 16, 2.3) : ''}
    </button>`,
    '<div class="popover-sep"></div>',
    ...modelSlugs.map((slug) => {
      const picked = cur.model === slug;
      const display = formatModelDisplay(slug);
      return `<button type="button" class="popover-item${picked ? ' is-picked' : ''}" data-pick-preset-model="${escapeHtml(stage)}" data-model-value="${escapeHtml(slug)}" title="${escapeHtml(slug)}" role="menuitem">
        <span><span class="ellipsis">${escapeHtml(display)}</span></span>
        ${picked ? icon('check', 15, 2.2) : ''}
      </button>`;
    }),
    '<div class="popover-sep"></div>',
    `<button type="button" class="popover-item is-accent" data-pick-preset-model="${escapeHtml(stage)}" data-model-value="__custom__" role="menuitem">
      <span>${escapeHtml(dict.presetsCustomOption)}</span>
      ${icon('plus', 15)}
    </button>`,
  ].join('');
  openPopover(anchorEl, items);
}

function sliderRatio(idx, maxIdx) {
  return maxIdx > 0 ? Math.max(0, Math.min(1, idx / maxIdx)) : 0;
}

function applySliderVisual(sliderEl, idx) {
  if (!sliderEl) return;
  const stops = JSON.parse(sliderEl.getAttribute('data-stops') || '[""]');
  const maxIdx = Math.max(1, stops.length - 1);
  const clamped = Math.max(0, Math.min(maxIdx, idx));
  const ratio = sliderRatio(clamped, maxIdx);
  const effortVal = stops[clamped] || '';
  const stage = sliderEl.getAttribute('data-effort-slider') || '';
  const inheritFallback = sliderEl.getAttribute('data-inherit-label') || '';
  const dict = t();

  sliderEl.setAttribute('data-index', String(clamped));
  sliderEl.setAttribute('aria-valuenow', String(clamped));
  const labelText = effortVal ? effortDisplayLabel(effortVal, dict) : inheritFallback || effortDisplayLabel('', dict);
  sliderEl.setAttribute('aria-valuetext', labelText);
  sliderEl.classList.toggle('is-active', clamped > 0);

  const fill = sliderEl.querySelector('.slider-fill');
  if (fill) {
    fill.style.width = clamped > 0 ? `calc(30px + (100% - 30px) * ${ratio})` : '0px';
  }
  const thumb = sliderEl.querySelector('.slider-thumb');
  if (thumb) {
    thumb.style.left = `calc(15px + (100% - 30px) * ${ratio})`;
  }
  sliderEl.querySelectorAll('.slider-dot').forEach((dot, i) => {
    dot.classList.toggle('is-filled', clamped > 0 && i < clamped);
    dot.classList.toggle('is-current', i === clamped);
  });

  const readout = document.querySelector(`[data-effort-label="${CSS.escape(stage)}"]`);
  if (readout) {
    readout.textContent = labelText;
    readout.classList.toggle('is-set', clamped > 0);
  }
}

/* ---------- Modal Sheets ---------- */

function renderSheet(dict) {
  const root = document.getElementById('sheet-root');
  if (!root) return;
  const s = state.sheet;
  if (!s) {
    cancelSliderDrag();
    if (root.innerHTML !== '') root.innerHTML = '';
    state.lastSheetKind = null;
    state.lastHtml.sheetBody = null;
    closePopover();
    return;
  }

  let title = '';
  let body = '';
  let sizeCls = '';
  let backKind = '';

  if (s.kind === 'roles') {
    const roleData = getRoleData();
    const boundScope = s.scope || state.roleScope;
    const ctx = resolveScopeRole(roleData, boundScope);
    title = dict.roleTitle;
    const envNotice = ctx.envOverride
      ? `<div class="env-banner">${escapeHtml(dict.roleEnvMenuNote(getRoleMeta(ctx.envOverride, dict).name))}</div>`
      : '';
    const choices = ROLE_PROFILES.map((profile) => {
      const meta = getRoleMeta(profile, dict);
      const selected = ctx.persistedProfile === profile && (ctx.isGlobal || Boolean(ctx.projectOverride));
      return `<button type="button" class="choice${selected ? ' picked' : ''}" data-pick-role="${profile}" aria-pressed="${selected}">
        <span>${escapeHtml(meta.name)}<small>Antigravity ${escapeHtml(meta.agy)} · Codex ${escapeHtml(meta.codex)}</small></span>
        ${selected ? icon('check', 18, 2.3) : ''}
      </button>`;
    }).join('');
    body = `
      ${envNotice}
      <div class="between scope-label">
        <span>${escapeHtml(dict.presetsScope)}</span>
        <button type="button" class="soft" id="btn-sheet-role-scope" aria-haspopup="menu">
          ${icon(ctx.isGlobal ? 'globe' : 'folder', 14)}
          <span class="ellipsis">${escapeHtml(ctx.scopeLabel)}</span>
          ${icon('down', 12)}
        </button>
      </div>
      ${choices}
      ${
        !ctx.isGlobal && ctx.projectOverride
          ? `<button type="button" class="link" id="btn-role-clear-project">${escapeHtml(dict.roleClearProject)}</button>`
          : ''
      }
      <p class="note">${escapeHtml(dict.roleNextTaskHint)}</p>
    `;
  } else if (s.kind === 'more') {
    const groups = groupRuns(getMatchingRuns());
    const allCollapsed = groups.length > 0 && groups.every((g) => state.collapsedGroups.has(g.key));
    const finishedCount = getClearableRunIds().length;
    title = dict.moreOptions;
    sizeCls = 'short';
    body = `
      <button type="button" class="menu-row" id="btn-menu-lang">
        ${icon('globe', 17)}
        <span>${escapeHtml(dict.switchLangLabel)}</span>
        <small>${escapeHtml(dict.switchLangTarget)}</small>
      </button>
      <button type="button" class="menu-row" id="btn-menu-fold" ${state.view !== 'list' || groups.length === 0 ? 'disabled' : ''}>
        ${icon('fold', 17)}
        <span>${escapeHtml(allCollapsed ? dict.expandAll : dict.collapseAll)}</span>
      </button>
      <button type="button" class="menu-row red" id="btn-menu-clear" ${finishedCount === 0 ? 'disabled' : ''}>
        ${icon('bin', 17)}
        <span>${escapeHtml(dict.clearFinished)}</span>
        ${finishedCount > 0 ? `<small>${finishedCount}</small>` : ''}
      </button>
    `;
  } else if (s.kind === 'presets') {
    title = dict.presetsTitle;
    sizeCls = 'wide';
    if (state.presetsLoading && !state.presetsData) {
      body = `<div class="preset-grid">${Array.from({ length: 6 })
        .map(() => `<div class="preset-card"><span class="skel-bar" style="width:54%;height:16px;"></span><span class="skel-bar" style="width:42%;height:24px;border-radius:999px;"></span><span class="skel-bar" style="width:100%;height:30px;border-radius:999px;"></span></div>`)
        .join('')}</div>`;
    } else if (state.presetsError && !state.presetsData) {
      body = `<p class="question">${escapeHtml(state.presetsError)}</p><div class="confirm"><button type="button" class="primary" id="btn-sheet-close">${escapeHtml(dict.close)}</button></div>`;
    } else {
      const data = state.presetsData || { presets: { global: {}, projects: {} }, knownProjects: [] };
      const presets = data.presets || { global: {}, projects: {} };
      const isGlobal = state.presetScope === '__global__';
      const activeProject = isGlobal ? null : presets.projects?.[state.presetScope];
      const activeStages = isGlobal ? presets.global || {} : activeProject?.stages || {};
      const globalStages = presets.global || {};
      const hasOverrides = PRESET_STAGES.some((st) => activeStages[st]?.model || activeStages[st]?.effort);

      const currentScopeLabel = isGlobal
        ? dict.presetsGlobal
        : activeProject?.label || state.presetScope.split('/').filter(Boolean).pop() || state.presetScope;

      const stageCards = PRESET_STAGES.map((stage) => {
        const meta = stageMeta(stage, dict);
        const cur = activeStages[stage] || { model: '', effort: '' };
        const glob = globalStages[stage] || { model: '', effort: '' };
        const modelInherit = isGlobal
          ? dict.presetsFollowDefault
          : dict.presetsInheritGlobal(glob.model ? formatModelDisplay(glob.model) : '');
        const effortInherit = isGlobal
          ? effortDisplayLabel('', dict)
          : glob.effort
            ? dict.presetsInheritGlobal(effortDisplayLabel(glob.effort, dict))
            : effortDisplayLabel('', dict);

        const effortChoices = getEffortsForStage(stage).slice();
        if (cur.effort && !effortChoices.includes(cur.effort)) effortChoices.push(cur.effort);
        const stops = ['', ...effortChoices];
        const activeIdx = Math.max(0, stops.indexOf(cur.effort || ''));
        const maxIdx = Math.max(1, stops.length - 1);
        const ratio = sliderRatio(activeIdx, maxIdx);

        const modelText = cur.model ? formatModelDisplay(cur.model) : modelInherit;
        const effortText = cur.effort ? effortDisplayLabel(cur.effort, dict) : effortInherit;
        const isStageCustom = Boolean(cur.model || cur.effort);

        const dotsHtml = stops
          .map((stopVal, i) => {
            const dotRatio = sliderRatio(i, maxIdx);
            const dotCls = [
              'slider-dot',
              activeIdx > 0 && i < activeIdx ? 'is-filled' : '',
              i === activeIdx ? 'is-current' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return `<span class="${dotCls}" style="left:calc(15px + (100% - 30px) * ${dotRatio})" title="${escapeHtml(stopVal || dict.presetsFollowDefault)}"></span>`;
          })
          .join('');

        return `
          <div class="preset-card${isStageCustom ? ' is-custom' : ''}">
            <div class="preset-card-top">
              <span class="preset-stage-title">${icon(meta.icon, 15)}<span class="ellipsis">${escapeHtml(meta.name)}</span></span>
              <div class="preset-card-right">
                <span class="preset-effort-readout${cur.effort ? ' is-set' : ''}" data-effort-label="${stage}">${escapeHtml(effortText)}</span>
                ${
                  isStageCustom
                    ? `<button type="button" class="preset-stage-reset" data-reset-stage="${stage}" title="${escapeHtml(dict.presetsResetStage)}" aria-label="${escapeHtml(dict.presetsResetStage)}">${icon('refresh', 13, 2)}</button>`
                    : ''
                }
              </div>
            </div>
            <button type="button" class="model-trigger${cur.model ? ' is-set' : ''}" data-open-model-popover="${stage}" title="${escapeHtml(modelText)}" aria-haspopup="menu">
              <span class="model-trigger-k">${escapeHtml(dict.presetsModelCol)}</span>
              <span class="model-trigger-v ellipsis">${escapeHtml(modelText)}</span>
              ${icon('down', 12, 2)}
            </button>
            <div
              class="effort-slider${activeIdx > 0 ? ' is-active' : ''}"
              data-effort-slider="${stage}"
              data-stops="${escapeHtml(JSON.stringify(stops))}"
              data-index="${activeIdx}"
              data-inherit-label="${escapeHtml(effortInherit)}"
              role="slider"
              tabindex="0"
              aria-label="${escapeHtml(meta.name)} ${escapeHtml(dict.presetsEffortCol)}"
              aria-valuemin="0"
              aria-valuemax="${maxIdx}"
              aria-valuenow="${activeIdx}"
              aria-valuetext="${escapeHtml(effortText)}"
            >
              <div class="slider-fill" style="width:${activeIdx > 0 ? `calc(30px + (100% - 30px) * ${ratio})` : '0px'}"></div>
              ${dotsHtml}
              <div class="slider-thumb" style="left:calc(15px + (100% - 30px) * ${ratio})"></div>
            </div>
          </div>
        `;
      }).join('');

      body = `
        <div class="between presetScope">
          <button type="button" class="scope-trigger" id="btn-preset-scope-popover" title="${escapeHtml(isGlobal ? dict.presetsGlobal : state.presetScope)}" aria-haspopup="menu">
            ${icon(isGlobal ? 'globe' : 'folder', 15)}
            <span class="ellipsis">${escapeHtml(currentScopeLabel)}</span>
            ${icon('down', 13)}
          </button>
          <button type="button" class="subtle" id="btn-open-add-project">${icon('plus', 15)}<span>${escapeHtml(dict.presetsAddProject)}</span></button>
        </div>
        <div class="preset-grid">${stageCards}</div>
        <div class="notes">${dict.presetsNote}</div>
        <div class="between" style="flex-wrap:wrap;gap:8px;">
          <div class="flex">
            ${
              hasOverrides
                ? `<button type="button" class="subtle" id="btn-preset-reset">${escapeHtml(isGlobal ? dict.presetsResetGlobal : dict.presetsResetProject)}</button>`
                : ''
            }
            ${
              !isGlobal && activeProject
                ? `<button type="button" class="subtle red" id="btn-preset-remove">${escapeHtml(dict.presetsRemoveProject)}</button>`
                : ''
            }
          </div>
          <button type="button" class="primary" id="btn-sheet-close">${escapeHtml(dict.presetsDoneBtn)}</button>
        </div>
      `;
    }
  } else if (s.kind === 'addProject') {
    title = dict.presetsAddProject;
    backKind = 'presets';
    const unconfigured = (state.presetsData?.knownProjects || []).filter((p) => !p.configured);
    const recentHtml =
      unconfigured.length > 0
        ? `<div class="mute small" style="margin-bottom:6px;">${escapeHtml(dict.presetsRecentProjects)}</div>` +
          unconfigured
            .map(
              (p) => `<button type="button" class="choice" data-add-known-path="${escapeHtml(p.path)}" data-add-known-label="${escapeHtml(p.label || '')}" title="${escapeHtml(p.path)}">
                ${icon('folder', 17)}
                <span>${escapeHtml(p.label || p.path)}<small>${escapeHtml(p.path)}</small></span>
                ${icon('plus', 16)}
              </button>`,
            )
            .join('')
        : '';
    body = `
      ${recentHtml}
      <form class="sheet-form" id="form-add-project">
        <input type="text" id="input-project-path" required autocomplete="off" placeholder="${escapeHtml(dict.presetsPathPlaceholder)}" aria-label="${escapeHtml(dict.presetsPathPlaceholder)}" />
        <button type="submit" class="primary">${escapeHtml(dict.presetsAddBtn)}</button>
      </form>
    `;
  } else if (s.kind === 'customModel') {
    title = dict.presetsCustomTitle;
    sizeCls = 'short';
    backKind = 'presets';
    body = `
      <form class="sheet-form" id="form-custom-model" data-custom-stage="${escapeHtml(s.stage)}">
        <input type="text" id="input-custom-model" required maxlength="100" autocomplete="off" placeholder="${escapeHtml(dict.presetsCustomPlaceholder)}" aria-label="${escapeHtml(dict.presetsCustomPlaceholder)}" />
        <button type="submit" class="primary">${escapeHtml(dict.presetsSaveBtn)}</button>
      </form>
    `;
  } else if (s.kind === 'clear') {
    const finishedCount = Array.isArray(s.runIds) ? s.runIds.length : getClearableRunIds().length;
    title = dict.clearModalTitle;
    sizeCls = 'short';
    body = `<p class="question">${escapeHtml(dict.clearModalDesc(finishedCount))}</p><div class="confirm"><button type="button" class="subtle" id="btn-sheet-close">${escapeHtml(dict.cancel)}</button><button type="button" class="danger" id="btn-confirm-clear">${escapeHtml(dict.confirmClear)}</button></div>`;
  } else if (s.kind === 'stop') {
    title = dict.stopModalTitle;
    sizeCls = 'short';
    body = `<p class="question">${escapeHtml(dict.stopModalDesc(s.title || s.runId))}</p><div class="confirm"><button type="button" class="subtle" id="btn-sheet-close">${escapeHtml(dict.cancel)}</button><button type="button" class="danger" id="btn-confirm-stop">${escapeHtml(dict.confirmStop)}</button></div>`;
  } else if (s.kind === 'removeProject') {
    title = dict.presetsRemoveModalTitle;
    sizeCls = 'short';
    backKind = 'presets';
    body = `<p class="question">${escapeHtml(dict.presetsRemoveModalDesc(s.label || s.path))}</p><div class="confirm"><button type="button" class="subtle" data-sheet-back="presets">${escapeHtml(dict.cancel)}</button><button type="button" class="danger" id="btn-confirm-remove-project">${escapeHtml(dict.presetsRemoveProject)}</button></div>`;
  } else if (s.kind === 'resetGlobal') {
    title = dict.presetsResetModalTitle;
    sizeCls = 'short';
    backKind = 'presets';
    body = `<p class="question">${escapeHtml(dict.presetsResetModalDesc)}</p><div class="confirm"><button type="button" class="subtle" data-sheet-back="presets">${escapeHtml(dict.cancel)}</button><button type="button" class="danger" id="btn-confirm-reset-global">${escapeHtml(dict.presetsResetConfirm)}</button></div>`;
  } else if (s.kind === 'resetProject') {
    title = dict.presetsResetProject;
    sizeCls = 'short';
    backKind = 'presets';
    body = `<p class="question">${escapeHtml(dict.presetsRemoveModalDesc(state.presetScope.split('/').filter(Boolean).pop() || state.presetScope))}</p><div class="confirm"><button type="button" class="subtle" data-sheet-back="presets">${escapeHtml(dict.cancel)}</button><button type="button" class="danger" id="btn-confirm-reset-project">${escapeHtml(dict.presetsResetConfirm)}</button></div>`;
  }

  const backHtml = backKind
    ? `<button type="button" class="subtle" style="width:30px;height:30px;padding:0;" data-sheet-back="${backKind}" title="${escapeHtml(dict.back)}" aria-label="${escapeHtml(dict.back)}">${icon('left', 16)}</button>`
    : '';
  const kindChanged = state.lastSheetKind !== s.kind;
  state.lastSheetKind = s.kind;

  // Mount backdrop & sheet ONCE so async loads and preset edits NEVER replay entrance animations or flash!
  const existingPanel = document.getElementById('sheet-panel');
  if (!existingPanel) {
    root.innerHTML = `
      <div class="sheet-backdrop" id="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="sheet ${sizeCls}" id="sheet-panel">
          <div class="dialog-head between">
            <div class="flex">
              <span id="sheet-back-slot">${backHtml}</span>
              <h2 id="sheet-title">${escapeHtml(title)}</h2>
            </div>
            <button type="button" class="close-btn" id="btn-sheet-x" title="${escapeHtml(dict.close)}" aria-label="${escapeHtml(dict.close)}">${icon('x', 16)}</button>
          </div>
          <div class="dialog-body" id="sheet-body">${body}</div>
        </div>
      </div>
    `;
    state.lastHtml.sheetBody = body;
    const panelEl = document.getElementById('sheet-panel');
    panelEl?.addEventListener('scroll', () => closePopover(), { passive: true });
  } else {
    existingPanel.className = `sheet ${sizeCls}`.trim();
    const backSlot = document.getElementById('sheet-back-slot');
    if (backSlot && backSlot.innerHTML !== backHtml) backSlot.innerHTML = backHtml;
    const titleEl = document.getElementById('sheet-title');
    if (titleEl && titleEl.textContent !== title) titleEl.textContent = title;
    const bodyEl = document.getElementById('sheet-body');
    if (bodyEl && state.lastHtml.sheetBody !== body) {
      cancelSliderDrag();
      const focusedSliderStage = !kindChanged ? document.activeElement?.getAttribute?.('data-effort-slider') || '' : '';
      const prevTop = kindChanged ? 0 : existingPanel.scrollTop;
      state.lastHtml.sheetBody = body;
      bodyEl.innerHTML = body;
      existingPanel.scrollTop = prevTop;
      if (focusedSliderStage) {
        const nextSlider = bodyEl.querySelector(`[data-effort-slider="${CSS.escape(focusedSliderStage)}"]`);
        if (nextSlider instanceof HTMLElement) nextSlider.focus({ preventScroll: true });
      }
    }
  }

  if (kindChanged) {
    if (s.kind === 'addProject') root.querySelector('#input-project-path')?.focus();
    if (s.kind === 'customModel') root.querySelector('#input-custom-model')?.focus();
  }
}

function render({ force = false, fromPoll = false, animateHero = false } = {}) {
  const fp = computeRenderFingerprint();
  if (!force && fp === state.lastFingerprint) {
    updateLiveTimers();
    return;
  }
  state.lastFingerprint = fp;

  const dict = t();
  document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : 'en';

  renderHeader(dict);
  renderHero(dict, { animate: animateHero });
  renderRoleCard(dict);
  if (state.view === 'detail' && state.selectedRunId) {
    renderDetailBoard(dict, { fromPoll });
  } else {
    renderListRail(dict);
    renderFeedList(dict);
  }
  renderSheet(dict);
}

function updateLiveTimers() {
  const runsById = new Map((state.snapshot.runs || []).map((r) => [r.runId, r]));
  if (state.selectedDetail) runsById.set(state.selectedDetail.runId, state.selectedDetail);
  document.querySelectorAll('[data-live-dur]').forEach((el) => {
    const run = runsById.get(el.getAttribute('data-live-dur'));
    if (run && run.status === 'running') {
      el.textContent = formatDuration(liveDurationMs(run));
    }
  });
  document.querySelectorAll('[data-live-clock]').forEach((el) => {
    const run = runsById.get(el.getAttribute('data-live-clock'));
    if (run && run.status === 'running') {
      const ms = liveDurationMs(run);
      const nextHtml = formatClockHtml(ms);
      if (el.innerHTML !== nextHtml) {
        el.classList.toggle('long', ms >= 3600 * 1000);
        el.innerHTML = nextHtml;
      }
    }
  });
}

/* ---------- Delegated Event Listeners (Single Registration, Zero Leaks) ---------- */

function closeActiveSheet() {
  cancelSliderDrag();
  closePopover();
  state.sheet = null;
  render({ force: true });
}

function clearSearchInput() {
  state.searchQuery = '';
  state.lastHtml.rail = null;
  const q = document.getElementById('query');
  if (q instanceof HTMLInputElement) {
    q.value = '';
    q.closest('.search')?.classList.remove('has-val');
  }
}

document.addEventListener('click', (ev) => {
  const target = ev.target;
  if (!(target instanceof Element)) return;

  if (target.id === 'popover-backdrop') {
    closePopover();
    return;
  }

  if (target.id === 'sheet-backdrop') {
    closeActiveSheet();
    return;
  }

  const btn = target.closest('button');
  if (!btn || btn.disabled) return;

  const id = btn.id;
  if (id === 'btn-preset-scope-popover') return openPresetScopePopover(btn);
  if (id === 'btn-presets') return openPresetsSheet();
  if (id === 'btn-refresh' || id === 'btn-hero-refresh') return fetchSnapshot();
  if (id === 'btn-more') {
    state.sheet = { kind: 'more' };
    return render({ force: true });
  }
  if (id === 'btn-prev-active' || id === 'btn-next-active') {
    const active = (state.snapshot.runs || []).filter((r) => r.status === 'running');
    if (active.length > 1) {
      const idx = Math.max(0, active.findIndex((r) => r.runId === state.focusedRunId));
      const nextIdx = (idx + (id === 'btn-next-active' ? 1 : -1) + active.length) % active.length;
      state.focusedRunId = active[nextIdx].runId;
      render({ force: true, animateHero: true });
    }
    return;
  }
  if (id === 'btn-role-swap') return enqueueRoleMutation({ swap: true }, { animateSwap: true });
  if (id === 'btn-role-menu') return openRolesSheet();
  if (id === 'btn-role-scope' || id === 'btn-sheet-role-scope') {
    return openRoleScopePopover(btn);
  }
  if (id === 'btn-role-clear-project') {
    if (state.sheet?.kind !== 'roles') return;
    return enqueueRoleMutation(
      { clearProject: true },
      { isClear: true, scopeOverride: state.sheet.scope, expectedRevisionOverride: state.sheet.revision },
    );
  }
  if (id === 'btn-back') return backToList();
  if (id === 'btn-clear-search') {
    clearSearchInput();
    render({ force: true });
    return;
  }
  if (id === 'btn-reset-filter') {
    state.filter = 'all';
    clearSearchInput();
    render({ force: true });
    return;
  }
  if (id === 'btn-toggle-meta') {
    state.metaOpen = !state.metaOpen;
    render({ force: true });
    return;
  }
  if (id === 'btn-toggle-events') {
    state.eventsExpanded = !state.eventsExpanded;
    render({ force: true });
    return;
  }
  if (id === 'btn-hero-attach' || id === 'btn-attach-detail') return handleAttachContext();
  if (id === 'btn-hero-copy' || id === 'btn-copy-detail') return handleCopyCurrentDetail();
  if (id === 'btn-sheet-close' || id === 'btn-sheet-x') return closeActiveSheet();
  if (id === 'btn-menu-lang') return handleToggleLocale();
  if (id === 'btn-menu-fold') {
    const groups = groupRuns(getMatchingRuns());
    const shouldFold = groups.some((g) => !state.collapsedGroups.has(g.key));
    state.collapsedGroups.clear();
    if (shouldFold) groups.forEach((g) => state.collapsedGroups.add(g.key));
    closeActiveSheet();
    return;
  }
  if (id === 'btn-menu-clear') {
    state.sheet = { kind: 'clear', runIds: getClearableRunIds() };
    render({ force: true });
    return;
  }
  if (id === 'btn-confirm-clear') return handleClearFinished();
  if (id === 'btn-confirm-stop' && state.sheet?.kind === 'stop') return handleStopRun(state.sheet.runId);
  if (id === 'btn-open-add-project') {
    state.sheet = { kind: 'addProject' };
    render({ force: true });
    return;
  }
  if (id === 'btn-preset-reset') {
    state.sheet = { kind: state.presetScope === '__global__' ? 'resetGlobal' : 'resetProject' };
    render({ force: true });
    return;
  }
  if (id === 'btn-preset-remove') {
    const entry = state.presetsData?.presets?.projects?.[state.presetScope];
    state.sheet = {
      kind: 'removeProject',
      path: state.presetScope,
      label: entry?.label || state.presetScope,
    };
    render({ force: true });
    return;
  }
  if (id === 'btn-confirm-remove-project' && state.sheet?.kind === 'removeProject') {
    return removeProjectPreset(state.sheet.path);
  }
  if (id === 'btn-confirm-reset-global') return resetGlobalPresets();
  if (id === 'btn-confirm-reset-project') return resetCurrentProjectPreset();

  if (btn.hasAttribute('data-sheet-back')) {
    const back = btn.getAttribute('data-sheet-back');
    if (back === 'roles') return openRolesSheet();
    cancelSliderDrag();
    state.sheet = back ? { kind: back } : null;
    render({ force: true });
    return;
  }
  if (btn.hasAttribute('data-filter')) {
    state.filter = btn.getAttribute('data-filter') || 'all';
    render({ force: true });
    return;
  }
  if (btn.hasAttribute('data-toggle-group')) {
    const key = btn.getAttribute('data-toggle-group');
    if (key) {
      if (state.collapsedGroups.has(key)) state.collapsedGroups.delete(key);
      else state.collapsedGroups.add(key);
      render({ force: true });
    }
    return;
  }
  if (btn.hasAttribute('data-open-run')) {
    const runId = btn.getAttribute('data-open-run');
    if (runId) openDetail(runId);
    return;
  }
  if (btn.hasAttribute('data-probe-run')) {
    const runId = btn.getAttribute('data-probe-run');
    const tab = btn.getAttribute('data-probe-tab');
    if (runId) {
      if (state.view === 'detail' && state.selectedRunId === runId) {
        state.detailTab = tab || 'activity';
        render({ force: true });
      } else {
        openDetail(runId, tab);
      }
    }
    return;
  }
  if (btn.hasAttribute('data-stop-run')) {
    ev.stopPropagation();
    const runId = btn.getAttribute('data-stop-run');
    const title = btn.getAttribute('data-stop-title') || runId;
    if (runId) {
      state.sheet = { kind: 'stop', runId, title };
      render({ force: true });
    }
    return;
  }
  if (btn.hasAttribute('data-detail-tab')) {
    const nextTab = btn.getAttribute('data-detail-tab');
    if (nextTab && nextTab !== state.detailTab) {
      state.detailTab = nextTab;
      render({ force: true });
    }
    return;
  }
  if (btn.hasAttribute('data-open-file')) {
    const fp = btn.getAttribute('data-open-file');
    if (fp) handleOpenFile(fp);
    return;
  }
  if (btn.hasAttribute('data-pick-role')) {
    if (state.sheet?.kind !== 'roles') return;
    const profile = btn.getAttribute('data-pick-role');
    if (profile && ROLE_PROFILES.includes(profile)) {
      enqueueRoleMutation(
        { profile },
        { scopeOverride: state.sheet.scope, expectedRevisionOverride: state.sheet.revision },
      );
    }
    return;
  }
  if (btn.hasAttribute('data-pick-role-scope')) {
    const nextScope = btn.getAttribute('data-pick-role-scope') || '__global__';
    closePopover();
    state.roleScope = nextScope;
    if (state.sheet?.kind === 'roles') return openRolesSheet();
    render({ force: true });
    return;
  }
  if (btn.hasAttribute('data-open-model-popover')) {
    const stage = btn.getAttribute('data-open-model-popover');
    if (stage) openStageModelPopover(stage, btn);
    return;
  }
  if (btn.hasAttribute('data-pick-preset-scope')) {
    const nextScope = btn.getAttribute('data-pick-preset-scope') || '__global__';
    closePopover();
    state.presetScope = nextScope;
    state.scopeChangeSeq += 1;
    render({ force: true });
    return;
  }
  if (btn.hasAttribute('data-pick-preset-model')) {
    const stage = btn.getAttribute('data-pick-preset-model');
    const val = btn.getAttribute('data-model-value') ?? '';
    closePopover();
    if (stage) {
      if (val === '__custom__') {
        state.sheet = { kind: 'customModel', stage };
        render({ force: true });
      } else {
        updateStageField(stage, 'model', val);
      }
    }
    return;
  }
  if (btn.hasAttribute('data-reset-stage')) {
    const stage = btn.getAttribute('data-reset-stage');
    closePopover();
    if (stage) resetSingleStage(stage);
    return;
  }
  if (btn.hasAttribute('data-add-known-path')) {
    const p = btn.getAttribute('data-add-known-path');
    const l = btn.getAttribute('data-add-known-label') || '';
    if (p) addProjectPreset(p, l);
  }
});

// Codex-style discrete pill slider pointer dragging & click-to-snap
let activeSliderDrag = null;

function computeSliderIndexFromClientX(sliderEl, clientX) {
  const stops = JSON.parse(sliderEl.getAttribute('data-stops') || '[""]');
  const maxIdx = Math.max(1, stops.length - 1);
  const rect = sliderEl.getBoundingClientRect();
  const usable = Math.max(1, rect.width - 30);
  const raw = (clientX - rect.left - 15) / usable;
  return Math.max(0, Math.min(maxIdx, Math.round(raw * maxIdx)));
}

function cancelSliderDrag(ev = null) {
  if (!activeSliderDrag) return;
  if (ev && ev.pointerId !== undefined && ev.pointerId !== activeSliderDrag.pointerId) return;
  const { slider, startIdx, pointerId } = activeSliderDrag;
  activeSliderDrag = null;
  slider.classList.remove('is-dragging');
  try {
    slider.releasePointerCapture(pointerId);
  } catch {}
  if (slider.isConnected) applySliderVisual(slider, startIdx);
}

document.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  const target = ev.target;
  if (!(target instanceof Element)) return;
  const slider = target.closest('.effort-slider');
  if (!slider) return;
  closePopover();
  ev.preventDefault();
  const stage = slider.getAttribute('data-effort-slider') || '';
  const stops = JSON.parse(slider.getAttribute('data-stops') || '[""]');
  const startIdx = Number(slider.getAttribute('data-index') || 0);
  const nextIdx = computeSliderIndexFromClientX(slider, ev.clientX);
  slider.classList.add('is-dragging');
  try {
    slider.setPointerCapture(ev.pointerId);
  } catch {}
  applySliderVisual(slider, nextIdx);
  activeSliderDrag = { slider, stage, stops, startIdx, currentIdx: nextIdx, pointerId: ev.pointerId };
});

document.addEventListener('pointermove', (ev) => {
  if (!activeSliderDrag || ev.pointerId !== activeSliderDrag.pointerId) return;
  if (!activeSliderDrag.slider.isConnected || state.sheet?.kind !== 'presets') {
    cancelSliderDrag();
    return;
  }
  const nextIdx = computeSliderIndexFromClientX(activeSliderDrag.slider, ev.clientX);
  if (nextIdx !== activeSliderDrag.currentIdx) {
    activeSliderDrag.currentIdx = nextIdx;
    applySliderVisual(activeSliderDrag.slider, nextIdx);
  }
});

function finishSliderDrag(ev) {
  if (!activeSliderDrag || ev.pointerId !== activeSliderDrag.pointerId) return;
  const { slider, stage, stops, startIdx, currentIdx } = activeSliderDrag;
  activeSliderDrag = null;
  slider.classList.remove('is-dragging');
  try {
    slider.releasePointerCapture(ev.pointerId);
  } catch {}
  if (!slider.isConnected || state.sheet?.kind !== 'presets') return;
  if (stage && currentIdx !== startIdx) {
    updateStageField(stage, 'effort', stops[currentIdx] || '');
  }
}

document.addEventListener('pointerup', finishSliderDrag);
document.addEventListener('pointercancel', cancelSliderDrag);
document.addEventListener('lostpointercapture', cancelSliderDrag);

document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (!(el instanceof HTMLInputElement)) return;
  if (el.id === 'query') {
    state.searchQuery = el.value;
    el.closest('.search')?.classList.toggle('has-val', el.value.length > 0);
    renderFeedList(t());
  }
});

document.addEventListener('focusout', (ev) => {
  const el = ev.target;
  if (el instanceof HTMLInputElement && el.id === 'query') {
    setTimeout(() => {
      if (document.activeElement?.id !== 'query') render();
    }, 0);
  }
});

document.addEventListener('submit', (ev) => {
  const form = ev.target;
  if (!(form instanceof HTMLFormElement)) return;
  ev.preventDefault();
  if (form.id === 'form-add-project') {
    const input = form.querySelector('#input-project-path');
    if (input) addProjectPreset(input.value);
  } else if (form.id === 'form-custom-model') {
    const stage = form.getAttribute('data-custom-stage');
    const input = form.querySelector('#input-custom-model');
    const val = String(input?.value || '').trim();
    if (!val || /\s/.test(val) || val === '__custom__') {
      showToast(t().presetsInvalidModel);
      input?.focus();
      return;
    }
    if (stage) updateStageField(stage, 'model', val, { reopenPresets: true });
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.isComposing || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.key === 'Escape') {
    if (activeSliderDrag) {
      cancelSliderDrag();
      return;
    }
    if (state.popoverOpen) {
      closePopover();
      return;
    }
    if (state.sheet) {
      closeActiveSheet();
      return;
    }
    if (ev.target instanceof HTMLInputElement && ev.target.id === 'query') {
      ev.preventDefault();
      clearSearchInput();
      ev.target.blur();
      render({ force: true });
      return;
    }
    if (state.view === 'detail') {
      backToList();
      return;
    }
  }
  if (ev.target instanceof Element && ev.target.classList.contains('effort-slider')) {
    const slider = ev.target;
    const stops = JSON.parse(slider.getAttribute('data-stops') || '[""]');
    const maxIdx = Math.max(1, stops.length - 1);
    const curIdx = Number(slider.getAttribute('data-index') || 0);
    let nextIdx = curIdx;
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') nextIdx = Math.max(0, curIdx - 1);
    else if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') nextIdx = Math.min(maxIdx, curIdx + 1);
    else if (ev.key === 'Home') nextIdx = 0;
    else if (ev.key === 'End') nextIdx = maxIdx;
    else return;
    ev.preventDefault();
    if (nextIdx !== curIdx) {
      const stage = slider.getAttribute('data-effort-slider') || '';
      applySliderVisual(slider, nextIdx);
      if (stage) updateStageField(stage, 'effort', stops[nextIdx] || '');
    }
    return;
  }
  if (state.sheet || (ev.target instanceof Element && ev.target.matches('input,textarea,select'))) return;
  if (ev.key === '/' && state.view === 'list') {
    ev.preventDefault();
    document.getElementById('query')?.focus();
  }
  if (state.view === 'list' && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
    const active = (state.snapshot.runs || []).filter((r) => r.status === 'running');
    if (active.length > 1) {
      const idx = Math.max(0, active.findIndex((r) => r.runId === state.focusedRunId));
      const nextIdx = (idx + (ev.key === 'ArrowRight' ? 1 : -1) + active.length) % active.length;
      state.focusedRunId = active[nextIdx].runId;
      render({ force: true, animateHero: true });
    }
  }
});

window.addEventListener('scroll', syncScrolledClass, { passive: true });
window.addEventListener('resize', () => {
  closePopover();
  syncScrolledClass();
}, { passive: true });
document.getElementById('feed')?.addEventListener('scroll', syncScrolledClass, { passive: true });

// Register SDK handlers BEFORE connect() so no initial notification is missed.
app.ontoolinput = () => {
  if (!state.hasInitialData) {
    state.loading = true;
    render({ force: true });
  }
};

app.ontoolresult = (result) => {
  if (result?.isError) {
    if (!state.hasInitialData) {
      state.error = result.content?.[0]?.text || 'Failed to load runs';
      state.loading = false;
      render({ force: true });
    }
    return;
  }
  if (result?.structuredContent?.runs && !state.hasInitialData) {
    applyIncomingSnapshot(result.structuredContent);
    state.hasInitialData = true;
    if (!state.localeSaving) applySnapshotLocale(state.snapshot);
    state.loading = false;
    state.error = '';
    render({ force: true });
    schedulePoll();
    prefetchPresets();
  }
};

app.onhostcontextchanged = (ctx) => {
  applyThemeContext(ctx);
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state.pollTimer) clearTimeout(state.pollTimer);
  } else {
    fetchSnapshot({ fromPoll: true });
  }
});

async function boot() {
  render({ force: true });
  await app.connect();
  state.hostCapabilities = app.getHostCapabilities() || {};
  applyThemeContext(app.getHostContext());
  render({ force: true });
  state.tickTimer = setInterval(updateLiveTimers, 1000);
  if (!state.hasInitialData) {
    setTimeout(() => {
      if (!state.hasInitialData && !state.inFlight) fetchSnapshot();
    }, 120);
  }
}

boot().catch((err) => {
  state.error = err instanceof Error ? err.message : String(err);
  state.loading = false;
  render({ force: true });
});
