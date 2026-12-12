import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';

const ToggleAuxPaneResultSchema = z
  .object({
    isError: z.boolean().optional(),
  })
  .passthrough();

const app = new App({ name: 'codex-worker-monitor', version: '0.1.0' }, {});

const STRINGS = {
  en: {
    brand: 'Codex Monitor',
    idle: 'Idle',
    runningCount: (n) => `${n} running`,
    refresh: 'Refresh',
    presetsTitle: 'Model & Effort Presets',
    presetsTitleActive: (n) => `Model & Effort Presets (${n} customized)`,
    presetsResetGlobal: 'Reset global',
    presetsResetProject: 'Reset project',
    presetsResetModalTitle: 'Reset global presets?',
    presetsResetModalDesc:
      'Clear all global model and effort overrides back to Skill/Codex defaults? Any per-project overrides will remain untouched.',
    presetsResetConfirm: 'Reset global',
    presetsScope: 'Scope',
    presetsGlobal: 'Global default',
    presetsAddProject: 'Add project',
    presetsRecentProjects: 'Recent projects',
    presetsPathPlaceholder: '/path/to/project',
    presetsAddBtn: 'Add',
    presetsRemoveProject: 'Remove override',
    presetsRemoveModalTitle: 'Remove project preset?',
    presetsRemoveModalDesc: (name) =>
      `Remove custom overrides for "${name}"? Runs in this project will inherit the global preset.`,
    presetsStages: 'Stage Defaults',
    presetsModel: 'Model',
    presetsEffort: 'Effort',
    presetsInheritGlobal: (val) => (val ? `Inherit global (${val})` : 'Inherit default'),
    presetsFollowDefault: 'Codex default',
    presetsCustomOption: 'Custom model…',
    presetsCustomPlaceholder: 'Enter model ID, press Enter',
    presetsNote:
      'Priority: explicit CLI flags > project preset > global preset > env vars > Codex default. Pass <code>--stage</code> from <code>run_codex.sh</code> to apply. High-spend models or effort tiers (such as <code>ultra</code>) explicitly configured here count as pre-approved.',
    presetsSaved: 'Presets saved',
    presetsSaveFailed: (m) => `Save failed: ${m}`,
    presetsInvalidPath: 'Please enter an absolute directory path (starting with /)',
    stagePlan: 'Plan',
    stagePlanHint: 'Blind architecture & critique',
    stageFrontend: 'Frontend',
    stageFrontendHint: 'UI, layout & visual craft',
    stageBackend: 'Backend',
    stageBackendHint: 'Core logic & APIs',
    stageReview: 'Review',
    stageReviewHint: 'Read-only audits',
    stageTrim: 'Resume / Trim',
    stageTrimHint: 'Follow-ups & diff cleanup',
    stageImagegen: 'Image Gen',
    stageImagegenHint: 'Batched page illustrations',
    roleBarLabel: 'Collaboration role',
    roleScopeTitle: 'Role Scope',
    roleGlobal: 'Global',
    roleSwapBtn: 'Swap',
    roleSwapTitle: (target) => `Swap role to ${target} (applies to next task)`,
    roleClearProject: 'Clear project override',
    roleNextTaskHint: 'Applies to next task · running tasks keep their role',
    roleDisabledHint: 'Role storage disabled via environment',
    roleErrorHint: (m) => `Role config error: ${m || 'invalid file'}`,
    roleEnvBadge: (name) => `ENV: ${name}`,
    roleEnvMenuNote: (name) => `CODEX_WORKER_ROLE overrides active runs to ${name}. Saving below updates persisted disk defaults only.`,
    roleSavedEnvHint: (saved, active) => `Saved ${saved} on disk (CODEX_WORKER_ROLE keeps runs on ${active})`,
    roleStandardName: 'Standard',
    roleStandardShort: 'AGY FE · Codex BE',
    roleStandardDesc: 'Antigravity leads frontend & visual polish; Codex leads backend & logic',
    roleSwappedName: 'Swapped',
    roleSwappedShort: 'Codex FE · AGY BE',
    roleSwappedDesc: 'Codex leads frontend & UI design; Antigravity leads backend & QA',
    roleSupervisorName: 'Supervisor',
    roleSupervisorShort: 'Codex Full-Stack',
    roleSupervisorDesc: 'Codex writes all code by milestone; Antigravity supervises & verifies',
    roleCodexLeadName: 'Codex Lead',
    roleCodexLeadShort: 'AGY Full-Stack',
    roleCodexLeadDesc: 'Antigravity writes all code; Codex leads architecture, contracts & review',
    metaRole: 'Role',
    toastRoleUpdated: (name) => `Role set to ${name} (next task)`,
    toastRoleCleared: (name) => `Project override cleared (inherits ${name})`,
    toastRoleConflict: 'Role changed elsewhere — synced latest state',
    toastRoleFailed: (m) => `Role update failed: ${m}`,
    stopRun: 'Stop run',
    stopModalTitle: 'Stop running task?',
    stopModalDesc: (title) =>
      `Send SIGTERM to "${title}" and terminate its Codex process group? Any files already edited will remain in place.`,
    confirmStop: 'Stop task',
    toastStopped: 'Stop signal sent (SIGTERM)',
    toastStopFailed: (m) => `Stop failed: ${m}`,
    clearFinished: 'Clear finished runs',
    clearModalTitle: 'Clear finished runs?',
    clearModalDesc: (n) =>
      `This will remove ${n} finished monitor entr${n === 1 ? 'y' : 'ies'}. Active runs and original log files are never deleted.`,
    cancel: 'Cancel',
    confirmClear: 'Clear history',
    switchLangTitle: 'Switch to Chinese',
    langButton: '中文',
    filterAll: 'All',
    filterRunning: 'Running',
    filterFinished: 'Finished',
    emptyRunningTitle: 'All quiet',
    emptyRunningDesc: 'Active Codex runs will appear here live.',
    emptyFinishedTitle: 'No finished runs',
    emptyFinishedDesc: 'Completed runs will be archived here.',
    emptyAllTitle: 'No Codex runs yet',
    emptyAllDesc: 'Runs started via <code>run_codex.sh</code> show up here.',
    emptyViewAll: 'View all runs',
    monitorError: 'Monitor error',
    back: 'Back to list',
    loadingRun: 'Loading run…',
    loadingDetails: 'Loading details…',
    metaModeSandbox: 'Mode / Sandbox',
    metaDurationTokens: 'Duration / Tokens',
    metaEffort: 'Effort',
    metaProject: 'Project',
    metaTaskGroup: 'Task / Conversation',
    groupRunning: (n) => `${n} active`,
    defaultVal: 'default',
    touchedFiles: (n) => `Touched Files (${n})`,
    activity: (n) => `Activity (${n})`,
    showAllEvents: (n) => `Show all ${n} events`,
    collapseEvents: 'Show fewer',
    output: 'Output',
    tabReport: 'Report',
    tabLog: 'Log Tail',
    waitingReport: 'Waiting for final report…',
    noReport: '(No final report written)',
    noLog: '(No log output yet)',
    copy: 'Copy',
    attach: 'Attach to input',
    cmdUnit: (n) => `${n} cmd`,
    fileUnit: (n) => `${n} file${n === 1 ? '' : 's'}`,
    statusRunning: 'Running',
    statusOk: 'Completed',
    statusFailed: 'Failed',
    statusInterrupted: 'Interrupted',
    statusStale: 'Stopped unexpectedly',
    activityCompletedFiles: (n) => `Completed · ${n} file${n === 1 ? '' : 's'} touched`,
    activityCompletedCmds: (n) => `Completed · ${n} command${n === 1 ? '' : 's'} ran`,
    activityCompleted: 'Completed',
    activityInterrupted: (code) => `Interrupted (exit ${code})`,
    activityFailed: (code) => `Failed (exit ${code})`,
    activityStale: 'Stopped unexpectedly (no live process)',
    toastCleared: (n) => (n > 0 ? `Cleared ${n} finished run${n === 1 ? '' : 's'}` : 'Nothing to clear'),
    toastClearFailed: (m) => `Clear failed: ${m}`,
    toastLoadFailed: (m) => `Load failed: ${m}`,
    toastFileUnavailable: 'File view unavailable on this surface',
    toastFileUnsupported: 'Host does not support opening files here',
    toastAttached: 'Attached run summary to next message',
    toastAttachFailed: (m) => `Attach failed: ${m}`,
    toastCopied: 'Copied to clipboard',
    toastCopyUnavailable: 'Clipboard unavailable',
    toastLangSwitched: 'Switched to English',
  },
  zh: {
    brand: 'Codex 监控',
    idle: '空闲',
    runningCount: (n) => `${n} 个运行中`,
    refresh: '刷新',
    presetsTitle: '模型与档位预设',
    presetsTitleActive: (n) => `模型与档位预设（已自定义 ${n} 项）`,
    presetsResetGlobal: '恢复默认',
    presetsResetProject: '重置项目预设',
    presetsResetModalTitle: '重置全局预设？',
    presetsResetModalDesc:
      '将全局默认的所有环节清空并恢复跟随 Skill / Codex 默认策略；已单独配置的项目预设不受影响。',
    presetsResetConfirm: '确认重置',
    presetsScope: '生效范围',
    presetsGlobal: '全局默认',
    presetsAddProject: '添加项目',
    presetsRecentProjects: '近期项目（点选即加）',
    presetsPathPlaceholder: '输入绝对路径，如 /Users/.../my-app',
    presetsAddBtn: '添加',
    presetsRemoveProject: '移除项目预设',
    presetsRemoveModalTitle: '移除该项目预设？',
    presetsRemoveModalDesc: (name) =>
      `移除「${name}」的自定义模型与档位配置后，该项目将回退继承全局默认预设。`,
    presetsStages: '分环节预设',
    presetsModel: '执行模型',
    presetsEffort: '推理档位',
    presetsInheritGlobal: (val) => (val ? `继承全局 (${val})` : '跟随默认'),
    presetsFollowDefault: '跟随 Codex 默认',
    presetsCustomOption: '自定义模型…',
    presetsCustomPlaceholder: '输入模型名后回车确认',
    presetsNote:
      '生效优先级：当次显式指定 > 项目预设 > 全局预设 > 环境变量 > Codex 默认。运行 <code>run_codex.sh --stage &lt;环节&gt;</code> 时自动套用；在此主动预设的高耗模型与推理档位（如 <code>ultra</code>）均视为已预先授权。',
    presetsSaved: '预设已保存',
    presetsSaveFailed: (m) => `保存失败：${m}`,
    presetsInvalidPath: '请输入以 / 开头的绝对目录路径',
    stagePlan: '架构规划 (plan)',
    stagePlanHint: '双盲方案与互批',
    stageFrontend: '前端设计 (frontend)',
    stageFrontendHint: '界面布局与视觉打磨',
    stageBackend: '后端开发 (backend)',
    stageBackendHint: '独立后端与纯逻辑',
    stageReview: '代码审查 (review)',
    stageReviewHint: '只读审计与验收',
    stageTrim: '返修裁剪 (trim)',
    stageTrimHint: '续跑修复与精简',
    stageImagegen: '批量出图 (imagegen)',
    stageImagegenHint: '页面插画与配图',
    roleBarLabel: '协作角色分工',
    roleScopeTitle: '生效范围',
    roleGlobal: '全局',
    roleSwapBtn: '互换',
    roleSwapTitle: (target) => `一键互换为「${target}」（下一任务生效）`,
    roleClearProject: '清除该项目覆写',
    roleNextTaskHint: '下一任务生效 · 运行中任务保持原分工',
    roleDisabledHint: '角色存储已被环境变量禁用',
    roleErrorHint: (m) => `角色配置异常：${m || '文件格式无效'}`,
    roleEnvBadge: (name) => `环境变量: ${name}`,
    roleEnvMenuNote: (name) => `当前受 CODEX_WORKER_ROLE 覆盖，实际执行固定为「${name}」；下方仅修改磁盘持久化默认配置。`,
    roleSavedEnvHint: (saved, active) => `磁盘已保存「${saved}」（受环境变量覆盖，实际仍为「${active}」）`,
    roleStandardName: '标准分工',
    roleStandardShort: 'AGY 前端 · Codex 后端',
    roleStandardDesc: 'Antigravity 主写前端与视觉，Codex 主写后端与纯逻辑',
    roleSwappedName: '角色互换',
    roleSwappedShort: 'Codex 前端 · AGY 后端',
    roleSwappedDesc: 'Codex 主写前端与视觉设计，Antigravity 负责后端与实屏验收',
    roleSupervisorName: 'Codex 全托管',
    roleSupervisorShort: 'Codex 全栈编码',
    roleSupervisorDesc: 'Codex 按里程碑全栈编码，Antigravity 负责总控与验收',
    roleCodexLeadName: 'AGY 全栈主写',
    roleCodexLeadShort: 'AGY 编码 · Codex 领衔',
    roleCodexLeadDesc: 'Antigravity 全栈编码，Codex 负责架构提案、契约与终审',
    metaRole: '协作角色',
    toastRoleUpdated: (name) => `已切至「${name}」· 下一任务生效`,
    toastRoleCleared: (name) => `已清除项目覆写，现继承「${name}」`,
    toastRoleConflict: '其他面板刚改过角色，已自动同步最新状态',
    toastRoleFailed: (m) => `角色切换失败：${m}`,
    stopRun: '停止任务',
    stopModalTitle: '停止正在运行的任务？',
    stopModalDesc: (title) =>
      `将向「${title}」发送 SIGTERM 信号并安全清理整个 Codex 子进程组；已经写入的文件改动会保留。`,
    confirmStop: '确认停止',
    toastStopped: '已发送安全停止信号',
    toastStopFailed: (m) => `停止失败：${m}`,
    clearFinished: '清理已完成记录',
    clearModalTitle: '清理已完成记录？',
    clearModalDesc: (n) =>
      `将移除 ${n} 条已结束的监控记录；正在运行的任务和原始日志文件不会被删除。`,
    cancel: '取消',
    confirmClear: '确认清理',
    switchLangTitle: '切换为英文',
    langButton: 'EN',
    filterAll: '全部',
    filterRunning: '运行中',
    filterFinished: '已完成',
    emptyRunningTitle: '当前没有运行中的任务',
    emptyRunningDesc: '新的 Codex 任务启动后会实时显示在这里',
    emptyFinishedTitle: '暂无已完成记录',
    emptyFinishedDesc: '任务结束后会自动归档在这里',
    emptyAllTitle: '暂无 Codex 任务',
    emptyAllDesc: '通过 <code>run_codex.sh</code> 启动的任务会显示在这里',
    emptyViewAll: '查看全部记录',
    monitorError: '监控读取异常',
    back: '返回列表',
    loadingRun: '正在加载任务…',
    loadingDetails: '正在加载详情…',
    metaModeSandbox: '模式 / 沙箱',
    metaDurationTokens: '耗时 / Token',
    metaEffort: '推理强度',
    metaProject: '所属项目',
    metaTaskGroup: '所属任务 / 对话',
    groupRunning: (n) => `${n} 运行中`,
    defaultVal: '默认',
    touchedFiles: (n) => `改动文件 (${n})`,
    activity: (n) => `执行轨迹 (${n})`,
    showAllEvents: (n) => `展开全部 ${n} 条轨迹`,
    collapseEvents: '收起',
    output: '输出内容',
    tabReport: '最终报告',
    tabLog: '实时日志',
    waitingReport: '等待生成最终报告…',
    noReport: '（未生成最终报告）',
    noLog: '（暂无日志输出）',
    copy: '复制',
    attach: '附到输入框',
    cmdUnit: (n) => `${n} 条命令`,
    fileUnit: (n) => `${n} 个文件`,
    statusRunning: '运行中',
    statusOk: '已完成',
    statusFailed: '失败',
    statusInterrupted: '已中断',
    statusStale: '已异常退出',
    activityCompletedFiles: (n) => `已完成 · 改动 ${n} 个文件`,
    activityCompletedCmds: (n) => `已完成 · 执行 ${n} 条命令`,
    activityCompleted: '已完成',
    activityInterrupted: (code) => `已中断（退出码 ${code}）`,
    activityFailed: (code) => `执行失败（退出码 ${code}）`,
    activityStale: '进程已异常退出',
    toastCleared: (n) => (n > 0 ? `已清理 ${n} 条历史记录` : '没有可清理的记录'),
    toastClearFailed: (m) => `清理失败：${m}`,
    toastLoadFailed: (m) => `加载失败：${m}`,
    toastFileUnavailable: '当前视图无法打开文件预览',
    toastFileUnsupported: '当前宿主不支持从面板直接打开文件',
    toastAttached: '已将任务摘要附到下一条消息',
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

const state = {
  locale: detectDefaultLocale(''),
  localePinned: false,
  localeSeq: 0,
  localeSaving: false,
  view: 'list', // 'list' | 'detail' | 'presets'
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
  roleScope: '__global__', // '__global__' | project absolute path
  roleDropdown: null, // null | { rect }
  roleSaving: false,
  roleSaveEpoch: 0,
  roleMutationSeq: 0,
  roleSaveQueue: Promise.resolve(),
  filter: 'all', // 'all' | 'running' | 'finished'
  collapsedGroups: new Set(),
  selectedRunId: null,
  selectedDetail: null,
  detailSeq: 0,
  eventsExpanded: false,
  outputTab: 'report', // 'report' | 'log'
  presetsData: null,
  presetsError: '',
  presetScope: '__global__', // '__global__' | project absolute path
  scopeChangeSeq: 0,
  showAddProject: false,
  customPathInput: '',
  customModelStages: new Set(),
  openDropdown: null, // null | { stage, field: 'model'|'effort', rect }
  presetsSaveQueue: Promise.resolve(),
  hostCapabilities: {},
  loading: true,
  hasInitialData: false,
  error: '',
  toast: '',
  toastTimer: null,
  modal: null, // null | { kind: 'clear' } | { kind: 'stop', runId, title } | { kind: 'removeProject', path, label }
  pollTimer: null,
  tickTimer: null,
  inFlight: false,
  lastRenderFingerprint: '',
};

function t() {
  return STRINGS[state.locale] || STRINGS.en;
}

const ICONS = {
  codex:
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 8.8h2.6l1.4-4 2 6.4 1.5-4.1 1.2 1.7h3.7"/></svg>',
  refresh:
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7"/><path d="M13.5 2.8v2.7h-2.7"/></svg>',
  trash:
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 4.2h10.4"/><path d="M6 4.2V2.8h4v1.4"/><path d="M4.5 4.2l.6 8.8h5.8l.6-8.8"/></svg>',
  back:
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5L5.5 8 10 12.5"/></svg>',
  running:
    '<svg class="spin" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="8" r="5.5" opacity="0.24"/><path d="M13.5 8A5.5 5.5 0 0 0 8 2.5"/></svg>',
  ok:
    '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-6.5"/></svg>',
  failed:
    '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>',
  warn:
    '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 4.2v4.6"/><circle cx="8" cy="11.8" r="1" fill="currentColor" stroke="none"/></svg>',
  attach:
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12.6 7.4L7.2 12.8a3.2 3.2 0 0 1-4.5-4.5l6-6a2.1 2.1 0 1 1 3 3l-5.8 5.8a1 1 0 0 1-1.4-1.4l5.1-5.1"/></svg>',
  copy:
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.4"/><path d="M3.5 10.5H3a1.4 1.4 0 0 1-1.4-1.4V3a1.4 1.4 0 0 1 1.4-1.4h6.1A1.4 1.4 0 0 1 10.5 3v.5"/></svg>',
  chevron:
    '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.2L8 9.8l3.5-3.6"/></svg>',
  chat:
    '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 7.7a5.3 5.3 0 0 1-5.5 5.1c-.9 0-1.7-.2-2.5-.6L2.5 13.2l.9-2.5A4.9 4.9 0 0 1 2.5 7.7C2.5 4.8 5 2.5 8 2.5s5.5 2.3 5.5 5.2Z"/><path d="M5.8 7.6h4.4" stroke-opacity="0.7"/></svg>',
  folder:
    '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6c.4 0 .8.2 1.1.5l.8 1h4.5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-7Z"/></svg>',
  tag:
    '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 7.8V3.8A1.3 1.3 0 0 1 3.8 2.5h4a1.3 1.3 0 0 1 .9.4l4.5 4.5a1.3 1.3 0 0 1 0 1.8l-3.9 3.9a1.3 1.3 0 0 1-1.8 0L2.9 8.7a1.3 1.3 0 0 1-.4-.9Z"/><circle cx="5.7" cy="5.7" r="0.9" fill="currentColor" stroke="none"/></svg>',
  sliders:
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="5.5" cy="4.5" r="1.4" fill="var(--bg-1)"/><circle cx="10.5" cy="8" r="1.4" fill="var(--bg-1)"/><circle cx="6.5" cy="11.5" r="1.4" fill="var(--bg-1)"/></svg>',
  stop:
    '<svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor"><rect x="3" y="3" width="10" height="10" rx="2"/></svg>',
  plus:
    '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>',
  globe:
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.6"/><ellipse cx="8" cy="8" rx="2.5" ry="5.6"/><path d="M2.6 8h10.8"/></svg>',
  check:
    '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.4l3 3 6.4-6.6"/></svg>',
  swap:
    '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5h9.5M10 3l2.5 2.5L10 8"/><path d="M13 10.5H3.5M6 8l-2.5 2.5L6 13"/></svg>',
  roles:
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="5.2" r="2.2"/><path d="M2 12.6c.4-2 1.8-3.1 3.5-3.1s3.1 1.1 3.5 3.1"/><circle cx="11.2" cy="5.8" r="1.8"/><path d="M9.6 12.6c.3-1.4 1.3-2.3 2.5-2.3 1.1 0 2 .8 2.3 2.3"/></svg>',
};

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function replaceMarkdownLinksLinear(text) {
  let out = '';
  let i = 0;
  let nextMid = text.indexOf('](', 0);
  while (i < text.length) {
    if (nextMid === -1) {
      out += text.slice(i);
      break;
    }
    const openBracket = text.indexOf('[', i);
    if (openBracket === -1 || openBracket >= nextMid) {
      if (openBracket === -1) {
        out += text.slice(i);
        break;
      }
      nextMid = text.indexOf('](', openBracket + 1);
      continue;
    }
    // Jump directly to the last '[' before nextMid so consecutive '[' are visited once total.
    const lastOpen = text.lastIndexOf('[', nextMid - 1);
    const startBracket = lastOpen >= openBracket ? lastOpen : openBracket;
    const closeParen = text.indexOf(')', nextMid + 2);
    if (closeParen === -1) {
      out += text.slice(i);
      break;
    }
    const label = text.slice(startBracket + 1, nextMid);
    const url = text.slice(nextMid + 2, closeParen);
    if (!label || !url || label.includes(']') || url.includes('(')) {
      out += text.slice(i, nextMid + 2);
      i = nextMid + 2;
      nextMid = text.indexOf('](', i);
      continue;
    }
    out += text.slice(i, startBracket) + `<code>${label}</code>`;
    i = closeParen + 1;
    nextMid = text.indexOf('](', i);
  }
  return out;
}

function renderInlineMarkdown(raw) {
  let out = escapeHtml(raw);
  // Inline code first so emphasis inside code spans is untouched.
  const codeTokens = [];
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Linear O(N) link scan (avoid catastrophic regex backtracking on long `[` lines).
  out = replaceMarkdownLinksLinear(out);
  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)] || '');
  return out;
}

function renderSimpleMarkdown(mdText) {
  const lines = String(mdText || '').split(/\r?\n/);
  const blocks = [];
  let inCode = false;
  let codeLines = [];
  let listType = null; // 'ul' | 'ol'
  let listItems = [];

  const flushList = () => {
    if (!listType || listItems.length === 0) return;
    blocks.push(`<${listType}>${listItems.map((item) => `<li>${item}</li>`).join('')}</${listType}>`);
    listType = null;
    listItems = [];
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      flushList();
      if (inCode) {
        blocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      continue;
    }
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      blocks.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
      continue;
    }
    const ulMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(renderInlineMarkdown(ulMatch[1]));
      continue;
    }
    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(renderInlineMarkdown(olMatch[1]));
      continue;
    }
    flushList();
    blocks.push(`<p>${renderInlineMarkdown(trimmed)}</p>`);
  }

  if (inCode && codeLines.length > 0) {
    blocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  flushList();
  return blocks.join('');
}

function localizedActivity(run) {
  const dict = t();
  if (run.status === 'ok') {
    if (run.editedFileCount > 0) return dict.activityCompletedFiles(run.editedFileCount);
    if (run.commandCount > 0) return dict.activityCompletedCmds(run.commandCount);
    return dict.activityCompleted;
  }
  if (run.status === 'interrupted') return dict.activityInterrupted(run.exitCode ?? '—');
  if (run.status === 'failed') return dict.activityFailed(run.exitCode ?? '—');
  if (run.status === 'stale') return dict.activityStale;
  const raw = String(run.currentActivity || '');
  if (state.locale === 'zh') {
    if (raw === 'Starting Codex worker…') return '正在启动 Codex…';
    if (raw === 'Codex session initialized') return 'Codex 会话已就绪';
    if (raw.startsWith('Running: ')) return `执行中：${raw.slice('Running: '.length)}`;
    if (raw.startsWith('Thinking: ')) return `思考中：${raw.slice('Thinking: '.length)}`;
    if (raw.startsWith('Edited ')) return `已修改 ${raw.slice('Edited '.length)}`;
    const ranMatch = /^Ran \(([^)]+)\):\s*(.*)$/.exec(raw);
    if (ranMatch) return `刚执行 (${ranMatch[1]})：${ranMatch[2]}`;
  }
  return raw || '—';
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${String(mins % 60).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function liveDurationMs(run) {
  if (run.status === 'running' && run.startedAt) {
    const startMs = Date.parse(run.startedAt);
    if (Number.isFinite(startMs)) return Math.max(0, Date.now() - startMs);
  }
  return run.durationMs;
}

function formatTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M tok`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k tok`;
  return `${n} tok`;
}

function isHighTierRun(model, effort) {
  const eff = String(effort || '').trim().toLowerCase();
  if (eff === 'ultra' || eff === 'persistent') return true;
  const m = String(model || '').trim();
  if (!m) return false;
  if (/^gpt-6\.3-astra$/i.test(m)) return false;
  return /(?:astra|ultra|max|pro\b|o3\b)/i.test(m);
}

function statusIconHtml(status) {
  const dict = t();
  if (status === 'running') {
    return `<span class="status-icon status-running" title="${escapeHtml(dict.statusRunning)}">${ICONS.running}</span>`;
  }
  if (status === 'ok') {
    return `<span class="status-icon status-ok" title="${escapeHtml(dict.statusOk)}">${ICONS.ok}</span>`;
  }
  if (status === 'failed') {
    return `<span class="status-icon status-failed" title="${escapeHtml(dict.statusFailed)}">${ICONS.failed}</span>`;
  }
  const title =
    status === 'interrupted'
      ? dict.statusInterrupted
      : status === 'stale'
        ? dict.statusStale
        : status;
  return `<span class="status-icon status-${escapeHtml(status)}" title="${escapeHtml(title)}">${ICONS.warn}</span>`;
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
  if (state.toastTimer) clearTimeout(state.toastTimer);
  render({ force: true });
  state.toastTimer = setTimeout(() => {
    state.toast = '';
    render({ force: true });
  }, 2200);
}

function applyThemeContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
    document.documentElement.setAttribute('data-theme', ctx.theme);
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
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

function filteredRuns() {
  const runs = state.snapshot.runs || [];
  if (state.filter === 'running') return runs.filter((r) => r.status === 'running');
  if (state.filter === 'finished') return runs.filter((r) => r.status !== 'running');
  return runs;
}

function computeRenderFingerprint() {
  let viewKey;
  if (state.view === 'presets') {
    viewKey = {
      v: 'presets',
      scope: state.presetScope,
      add: state.showAddProject,
      dd: state.openDropdown ? `${state.openDropdown.stage}:${state.openDropdown.field}` : '',
      customStages: Array.from(state.customModelStages).sort(),
      pErr: state.presetsError,
      data: state.presetsData,
    };
  } else if (state.view === 'detail' && state.selectedRunId) {
    viewKey = {
      v: 'detail',
      id: state.selectedRunId,
      tab: state.outputTab,
      exp: state.eventsExpanded,
      d: state.selectedDetail
        ? {
            status: state.selectedDetail.status,
            model: state.selectedDetail.model,
            effort: state.selectedDetail.effort,
            sandbox: state.selectedDetail.sandbox,
            role: state.selectedDetail.role || '',
            tokensUsed: state.selectedDetail.tokensUsed,
            events: state.selectedDetail.events,
            editedFiles: state.selectedDetail.editedFiles,
            reportLen: (state.selectedDetail.report || '').length,
            tailHash: (state.selectedDetail.tailLines || []).join('\n'),
            logBytes: state.selectedDetail.logBytes,
          }
        : null,
    };
  } else {
    const roleState = getRoleData();
    viewKey = {
      v: 'list',
      filter: state.filter,
      collapsed: Array.from(state.collapsedGroups).sort(),
      presetCount: state.snapshot.activePresetCount || 0,
      roleStatus: roleState.status || 'ok',
      roleErr: roleState.errorMessage || '',
      roleEnv: roleState.envOverride || '',
      roleRev: roleState.revision ?? 0,
      roleGlobal: roleState.global || 'standard',
      roleProjects: roleState.projects || {},
      roleKnown: (roleState.knownProjects || []).map((p) => `${p.path}:${p.role}:${p.persistedProfile}:${p.effectiveProfile}`),
      roleScope: state.roleScope,
      roleMenu: Boolean(state.roleDropdown),
      roleSaving: state.roleSaving,
      counts: state.snapshot.counts,
      runs: (state.snapshot.runs || []).map((r) => ({
        id: r.runId,
        status: r.status,
        title: r.title,
        model: r.model,
        effort: r.effort,
        role: r.role || '',
        activity: r.currentActivity,
        cmd: r.commandCount,
        files: r.editedFileCount,
        tok: r.tokensUsed,
        gKey: r.groupKey,
        gTitle: r.groupTitle,
      })),
    };
  }
  return JSON.stringify({
    locale: state.locale,
    modal: state.modal,
    toast: state.toast,
    err: state.error,
    loading: state.loading,
    viewKey,
  });
}

function hasActiveTextSelection() {
  const sel = window.getSelection?.();
  return Boolean(sel && !sel.isCollapsed && String(sel).trim().length > 0);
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
    if (listRes?.isError) {
      const msg = listRes.content?.[0]?.text || 'Failed to load runs';
      if (!state.hasInitialData) {
        state.error = msg;
      }
    } else if (listRes?.structuredContent?.runs) {
      applyIncomingSnapshot(listRes.structuredContent, { reqRoleSeq });
      state.hasInitialData = true;
      if (!state.localeSaving && reqLocaleSeq === state.localeSeq) {
        applySnapshotLocale(state.snapshot);
      }
      state.error = '';
    }
    if (state.view === 'detail' && state.selectedRunId) {
      const targetRunId = state.selectedRunId;
      const reqSeq = ++state.detailSeq;
      const detailRes = await app.callServerTool({
        name: 'codex_monitor_get_run',
        arguments: { runId: targetRunId },
      });
      if (reqSeq !== state.detailSeq || state.selectedRunId !== targetRunId) {
        return;
      }
      if (detailRes?.structuredContent && !detailRes.isError) {
        state.selectedDetail = detailRes.structuredContent;
      } else {
        state.selectedRunId = null;
        state.selectedDetail = null;
        state.view = 'list';
      }
    }
  } catch (err) {
    if (!state.hasInitialData) {
      state.error = err instanceof Error ? err.message : String(err);
    }
  } finally {
    state.loading = false;
    state.inFlight = false;
    // Never clobber an active drag-selection or presets form during silent background polling.
    if (!fromPoll || (!hasActiveTextSelection() && state.view !== 'presets')) {
      render({ fromPoll });
    }
    schedulePoll();
  }
}

function schedulePoll() {
  if (state.pollTimer) clearTimeout(state.pollTimer);
  if (document.hidden) return;
  const hasRunning = (state.snapshot.counts?.running || 0) > 0;
  const interval = hasRunning ? 1200 : 4000;
  state.pollTimer = setTimeout(() => {
    fetchSnapshot({ fromPoll: true });
  }, interval);
}

async function openDetail(runId) {
  const reqSeq = ++state.detailSeq;
  state.roleDropdown = null;
  state.view = 'detail';
  state.selectedRunId = runId;
  state.selectedDetail = null;
  state.eventsExpanded = false;
  state.outputTab = 'report';
  render({ force: true, resetScroll: true });
  try {
    const res = await app.callServerTool({
      name: 'codex_monitor_get_run',
      arguments: { runId },
    });
    if (reqSeq !== state.detailSeq || state.selectedRunId !== runId) {
      return;
    }
    if (res?.structuredContent && !res.isError) {
      state.selectedDetail = res.structuredContent;
      if (!state.selectedDetail.report && state.selectedDetail.tailLines?.length) {
        state.outputTab = 'log';
      }
    }
  } catch (err) {
    if (reqSeq !== state.detailSeq) return;
    showToast(t().toastLoadFailed(err instanceof Error ? err.message : String(err)));
  }
  render({ force: true, resetScroll: true });
}

async function openPresetsView() {
  state.view = 'presets';
  state.showAddProject = false;
  state.presetsError = '';
  state.customModelStages.clear();
  render({ force: true, resetScroll: true });
  try {
    const res = await app.callServerTool({
      name: 'codex_monitor_get_presets',
      arguments: {},
    });
    if (res?.isError) {
      state.presetsError = res.content?.[0]?.text || 'Failed to load presets';
    } else if (res?.structuredContent) {
      state.presetsData = res.structuredContent;
      state.presetsError = '';
      if (
        state.presetScope !== '__global__' &&
        !Object.prototype.hasOwnProperty.call(
          state.presetsData.presets?.projects || {},
          state.presetScope,
        )
      ) {
        state.presetScope = '__global__';
      }
    } else {
      state.presetsError = 'Empty presets response';
    }
  } catch (err) {
    state.presetsError = err instanceof Error ? err.message : String(err);
  }
  render({ force: true });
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

function enqueuePresetsMutation(buildRequestArgs, { selectScope = null } = {}) {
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
        if (state.presetsData) {
          state.presetsData = { ...state.presetsData, presets: next };
        }
        if (selectScope !== null) {
          state.presetScope = selectScope;
        }
        render({ force: true });
        const res = await app.callServerTool({
          name: 'codex_monitor_save_presets',
          arguments: requestArgs,
        });
        if (res?.isError) {
          throw new Error(res.structuredContent?.message || 'error');
        }
        if (res?.structuredContent?.presets) {
          state.presetsData = res.structuredContent;
        }
        showToast(t().presetsSaved);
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

async function updateStageField(stage, field, value) {
  const scope = state.presetScope;
  return enqueuePresetsMutation((next) => {
    if (scope === '__global__') {
      next.global[stage] = { ...(next.global[stage] || { model: '', effort: '' }), [field]: value };
      return { patchField: { scope: 'global', stage, field, value } };
    }
    const entry = next.projects[scope];
    if (!entry) return;
    entry.stages[stage] = { ...(entry.stages[stage] || { model: '', effort: '' }), [field]: value };
    return { patchField: { scope: 'project', projectPath: scope, label: entry.label, stage, field, value } };
  });
}

async function addProjectPreset(rawPath, label = '') {
  const raw = String(rawPath || '').trim();
  if (!raw.startsWith('/')) {
    showToast(t().presetsInvalidPath);
    return;
  }
  const normalized = normalizeClientPath(raw);
  const derivedLabel = label || normalized.split('/').filter(Boolean).pop() || normalized;
  state.showAddProject = false;
  state.customPathInput = '';
  state.customModelStages.clear();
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
    { selectScope: normalized },
  );
}

async function removeProjectPreset(projectPath) {
  state.customModelStages.clear();
  state.modal = null;
  return enqueuePresetsMutation(
    (next) => {
      delete next.projects[projectPath];
      return { removeProject: projectPath };
    },
    { selectScope: '__global__' },
  );
}

async function resetCurrentScope() {
  const scope = state.presetScope;
  state.customModelStages.clear();
  state.openDropdown = null;
  return enqueuePresetsMutation((next) => {
    const entry = next.projects[scope];
    if (!entry) return;
    entry.stages = {};
    return { upsertProject: { path: scope, label: entry.label, stages: entry.stages } };
  });
}

async function resetGlobalPresets() {
  state.customModelStages.clear();
  state.openDropdown = null;
  state.modal = null;
  render({ force: true });
  state.presetsSaveQueue = state.presetsSaveQueue
    .catch(() => {})
    .then(async () => {
      try {
        // Server-side reset clears only `global` while preserving latest on-disk `projects`.
        const res = await app.callServerTool({
          name: 'codex_monitor_save_presets',
          arguments: { resetGlobal: true },
        });
        if (res?.isError) {
          showToast(t().presetsSaveFailed(res.structuredContent?.message || 'error'));
          render({ force: true });
          return;
        }
        if (res?.structuredContent?.presets) {
          state.presetsData = res.structuredContent;
        }
        showToast(t().presetsSaved);
        render({ force: true });
      } catch (err) {
        showToast(t().presetsSaveFailed(err instanceof Error ? err.message : String(err)));
        render({ force: true });
      }
    });
  return state.presetsSaveQueue;
}

async function handleStopRun(runId) {
  state.modal = null;
  render({ force: true });
  try {
    const res = await app.callServerTool({
      name: 'codex_monitor_stop_run',
      arguments: { runId },
    });
    if (res?.structuredContent?.snapshot) {
      applyIncomingSnapshot(res.structuredContent.snapshot);
    }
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

async function handleToggleLocale() {
  const nextLocale = state.locale === 'zh' ? 'en' : 'zh';
  const mySeq = ++state.localeSeq;
  state.locale = nextLocale;
  state.localePinned = true;
  state.localeSaving = true;
  render({ force: true });
  try {
    await app.callServerTool({
      name: 'codex_monitor_set_prefs',
      arguments: { locale: nextLocale },
    });
  } catch {
    // Keep the in-memory toggle even if server persistence fails.
  } finally {
    if (mySeq === state.localeSeq) {
      state.localeSaving = false;
    }
  }
  showToast(t().toastLangSwitched);
}

function openClearModal() {
  const counts = state.snapshot.counts || {};
  const finishedCount = Math.max(0, (counts.total || 0) - (counts.running || 0));
  if (finishedCount === 0) return;
  state.modal = { kind: 'clear' };
  render({ force: true });
}

function closeModal() {
  if (!state.modal) return;
  state.modal = null;
  render({ force: true });
}

async function handleClearFinished() {
  state.modal = null;
  render({ force: true });
  try {
    const res = await app.callServerTool({
      name: 'codex_monitor_clear_history',
      arguments: {},
    });
    if (res?.structuredContent?.snapshot) {
      applyIncomingSnapshot(res.structuredContent.snapshot);
    }
    const removed = res?.structuredContent?.removed ?? 0;
    showToast(t().toastCleared(removed));
  } catch (err) {
    showToast(t().toastClearFailed(err instanceof Error ? err.message : String(err)));
  }
  render({ force: true });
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
    if (res?.isError) {
      showToast(t().toastFileUnavailable);
    }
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

async function handleCopyReport() {
  if (!state.selectedDetail) return;
  const text = buildContextSnippet(state.selectedDetail);
  try {
    await navigator.clipboard.writeText(text);
    showToast(t().toastCopied);
  } catch {
    showToast(t().toastCopyUnavailable);
  }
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

function groupIconHtml(kind) {
  if (kind === 'conversation') return `<span class="group-icon">${ICONS.chat}</span>`;
  if (kind === 'task') return `<span class="group-icon">${ICONS.tag}</span>`;
  return `<span class="group-icon">${ICONS.folder}</span>`;
}

function formatModelBadge(run, dict) {
  const model = run.model || dict.defaultVal;
  const effort = String(run.effort || '').trim();
  return effort ? `${model} · ${effort}` : model;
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
    return { name: dict.roleSwappedName, short: dict.roleSwappedShort, desc: dict.roleSwappedDesc };
  }
  if (profile === 'supervisor') {
    return { name: dict.roleSupervisorName, short: dict.roleSupervisorShort, desc: dict.roleSupervisorDesc };
  }
  if (profile === 'codex-lead') {
    return { name: dict.roleCodexLeadName, short: dict.roleCodexLeadShort, desc: dict.roleCodexLeadDesc };
  }
  return { name: dict.roleStandardName, short: dict.roleStandardShort, desc: dict.roleStandardDesc };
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
  const persistedSource = isGlobal
    ? roleData.globalSource || 'default'
    : projEntry?.persistedSource || (exactOverride ? `project:${scope}` : 'global');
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
  const effectiveSource = envOverride
    ? 'env'
    : isGlobal
      ? persistedSource
      : projEntry?.effectiveSource || persistedSource;
  const scopeLabel = isGlobal
    ? t().roleGlobal
    : projEntry?.label || scope.split('/').filter(Boolean).pop() || scope;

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
    effectiveSource,
    scopeLabel,
    knownProjects: known,
  };
}

function getCurrentRoleContext() {
  return resolveScopeRole(getRoleData(), state.roleScope);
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

function enqueueRoleMutation(actionPayload, { isClear = false } = {}) {
  if (state.roleSaving) return state.roleSaveQueue;
  const capturedScope = state.roleScope;
  const capturedRoleData = getRoleData();
  if ((capturedRoleData.status || 'ok') !== 'ok') return state.roleSaveQueue;
  const capturedRevision = Number.isInteger(capturedRoleData.revision) ? capturedRoleData.revision : 0;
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
        if (res?.isError) {
          throw new Error(sc?.message || res.content?.[0]?.text || 'error');
        }
        const savedRoleData = getRoleData();
        const savedCtx = resolveScopeRole(savedRoleData, capturedScope);
        const serverPersistedProfile =
          capturedScope !== '__global__' && ROLE_PROFILES.includes(sc?.role?.targetPersisted?.profile)
            ? sc.role.targetPersisted.profile
            : savedCtx.persistedProfile;
        const resolvedActiveProfile = savedCtx.envOverride || serverPersistedProfile;
        const persistedMeta = getRoleMeta(serverPersistedProfile);
        if (savedCtx.envOverride) {
          showToast(t().roleSavedEnvHint(persistedMeta.name, getRoleMeta(savedCtx.envOverride).name));
        } else if (isClear) {
          showToast(t().toastRoleCleared(persistedMeta.name));
        } else {
          showToast(t().toastRoleUpdated(persistedMeta.name));
        }
        notifyRoleContextBestEffort(
          resolvedActiveProfile,
          capturedScope === '__global__' ? 'global' : capturedScope,
          savedCtx.envOverride,
        );
      } catch (err) {
        state.roleSaveEpoch += 1;
        showToast(t().toastRoleFailed(err instanceof Error ? err.message : String(err)));
      } finally {
        state.roleSaving = false;
        render({ force: true });
      }
    });
  return state.roleSaveQueue;
}

function handleSwapRole() {
  if (state.roleSaving) return;
  state.roleDropdown = null;
  return enqueueRoleMutation({ swap: true });
}

function handleSelectRole(profile) {
  if (state.roleSaving || !ROLE_PROFILES.includes(profile)) return;
  state.roleDropdown = null;
  return enqueueRoleMutation({ profile });
}

function handleClearProjectRole() {
  if (state.roleSaving || state.roleScope === '__global__') return;
  state.roleDropdown = null;
  return enqueueRoleMutation({ clearProject: true }, { isClear: true });
}

function renderRoleBar(dict) {
  const ctx = getCurrentRoleContext();
  if (ctx.status === 'disabled' || ctx.status === 'error') {
    const note =
      ctx.status === 'disabled' ? dict.roleDisabledHint : dict.roleErrorHint(ctx.errorMessage);
    const activeMeta = getRoleMeta(ctx.activeProfile, dict);
    return `<div class="role-bar is-unavailable" role="region" aria-label="${escapeHtml(dict.roleBarLabel)}">
      <button class="role-trigger" type="button" disabled title="${escapeHtml(note)}">
        <span class="role-trigger-icon">${ICONS.roles}</span>
        <span class="role-trigger-text">
          ${ctx.envOverride ? `<span class="role-name">${escapeHtml(activeMeta.name)}</span>` : ''}
          <span class="role-status-note">${escapeHtml(note)}</span>
        </span>
        ${ctx.envOverride ? `<span class="role-env-badge">${escapeHtml(dict.roleEnvBadge(activeMeta.name))}</span>` : ''}
      </button>
      <button class="role-swap-btn" type="button" disabled title="${escapeHtml(note)}">
        ${ICONS.swap}
        <span>${escapeHtml(dict.roleSwapBtn)}</span>
      </button>
    </div>`;
  }

  const displayProfile = ctx.activeProfile;
  const meta = getRoleMeta(displayProfile, dict);
  const swapMeta = getRoleMeta(ctx.swapTarget, dict);
  const open = Boolean(state.roleDropdown);
  const scopeClass = !ctx.isGlobal && ctx.projectOverride ? ' is-project' : '';
  const envBadge = ctx.envOverride
    ? `<span class="role-env-badge" title="${escapeHtml(dict.roleEnvMenuNote(meta.name))}">${escapeHtml(dict.roleEnvBadge(meta.name))}</span>`
    : '';

  return `<div class="role-bar" role="region" aria-label="${escapeHtml(dict.roleBarLabel)}">
    <button class="role-trigger${open ? ' is-open' : ''}" type="button" id="btn-role-menu" ${state.roleSaving ? 'disabled' : ''} aria-expanded="${open}" aria-haspopup="listbox" title="${escapeHtml(meta.desc)}">
      <span class="role-trigger-icon">${ICONS.roles}</span>
      <span class="role-trigger-text">
        <span class="role-name">${escapeHtml(meta.name)}</span>
        <span class="role-split">${escapeHtml(meta.short)}</span>
      </span>
      ${envBadge}
      <span class="role-scope-pill${scopeClass}" title="${escapeHtml(ctx.isGlobal ? dict.roleGlobal : state.roleScope)}">${escapeHtml(ctx.scopeLabel)}</span>
      <span class="dropdown-chevron">${ICONS.chevron}</span>
    </button>
    <button class="role-swap-btn" type="button" id="btn-role-swap" ${state.roleSaving ? 'disabled' : ''} title="${escapeHtml(dict.roleSwapTitle(swapMeta.name))}" aria-label="${escapeHtml(dict.roleSwapTitle(swapMeta.name))}">
      ${ICONS.swap}
      <span>${escapeHtml(dict.roleSwapBtn)}</span>
    </button>
  </div>`;
}

function renderRoleDropdownMenu() {
  if (state.view !== 'list' || !state.roleDropdown || state.roleSaving) return '';
  const { rect } = state.roleDropdown;
  const dict = t();
  const ctx = getCurrentRoleContext();
  if (ctx.status !== 'ok') return '';
  const projects = ctx.knownProjects || [];
  const showScopeSection = projects.length > 0 || !ctx.isGlobal;
  const renderedProjects = projects.slice();
  if (!ctx.isGlobal && !renderedProjects.some((p) => p.path === state.roleScope)) {
    renderedProjects.unshift({
      path: state.roleScope,
      label: ctx.scopeLabel,
      role: ctx.projectOverride,
    });
  }

  const scopeChips = [
    `<button class="role-scope-chip${ctx.isGlobal ? ' active' : ''}" type="button" data-role-scope="__global__"><span>${escapeHtml(dict.roleGlobal)}</span></button>`,
    ...renderedProjects.map((p) => {
      const active = state.roleScope === p.path;
      const label = p.label || p.path.split('/').filter(Boolean).pop() || p.path;
      return `<button class="role-scope-chip${active ? ' active' : ''}" type="button" data-role-scope="${escapeHtml(p.path)}" title="${escapeHtml(p.path)}"><span>${escapeHtml(label)}</span></button>`;
    }),
  ].join('');

  const envNoticeHtml = ctx.envOverride
    ? `<div class="role-menu-env-note">${escapeHtml(dict.roleEnvMenuNote(getRoleMeta(ctx.envOverride, dict).name))}</div>`
    : '';

  const profileItems = ROLE_PROFILES.map((profile) => {
    const meta = getRoleMeta(profile, dict);
    const selected = ctx.persistedProfile === profile && (ctx.isGlobal || Boolean(ctx.projectOverride));
    return `<button class="dropdown-item${selected ? ' is-selected' : ''}" type="button" role="option" data-role-pick="${escapeHtml(profile)}" aria-selected="${selected}">
      <span class="dropdown-check">${selected ? ICONS.check : ''}</span>
      <span class="dropdown-item-body">
        <span class="dropdown-item-label">${escapeHtml(meta.name)} · ${escapeHtml(meta.short)}</span>
        <span class="role-item-desc">${escapeHtml(meta.desc)}</span>
      </span>
    </button>`;
  }).join('');

  const clearItem =
    !ctx.isGlobal && ctx.projectOverride
      ? `<div class="dropdown-divider"></div>
         <button class="dropdown-item is-custom" type="button" id="btn-role-clear-project">
           <span class="dropdown-check"></span>
           <span class="dropdown-item-body"><span class="dropdown-item-label">${escapeHtml(dict.roleClearProject)}</span></span>
         </button>`
      : '';

  const menuWidth = Math.max(rect.width, 256);
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
  const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 12);
  const maxHeight = Math.max(140, Math.min(360, spaceBelow));
  const posStyle = `left:${Math.round(left)}px;top:${Math.round(rect.bottom + 5)}px;width:${Math.round(menuWidth)}px;max-height:${Math.round(maxHeight)}px;`;

  return `<div class="dropdown-menu" id="role-dropdown-menu" role="listbox" style="${posStyle}">
    ${envNoticeHtml}
    ${
      showScopeSection
        ? `<div class="role-menu-head">
            <span class="role-menu-caption">${escapeHtml(dict.roleScopeTitle)}</span>
            <div class="role-scope-list">${scopeChips}</div>
          </div>
          <div class="dropdown-divider"></div>`
        : ''
    }
    ${profileItems}
    ${clearItem}
    <div class="role-menu-foot">${escapeHtml(dict.roleNextTaskHint)}</div>
  </div>`;
}

function renderRunCard(run, dict, groupTitle) {
  const badgeText = formatModelBadge(run, dict);
  const highTier = isHighTierRun(run.model, run.effort) ? ' high-tier' : '';
  const tokenStr = formatTokens(run.tokensUsed);
  const durStr = formatDuration(liveDurationMs(run));
  const activityText = localizedActivity(run);
  const showProject = run.projectName && run.projectName !== groupTitle;
  const roleTag =
    run.role && run.role !== 'standard'
      ? `<span class="meta-tag role-tag">${escapeHtml(getRoleMeta(run.role, dict).name)}</span>`
      : '';
  const tags = [
    `<span class="meta-tag">${escapeHtml(run.mode)}</span>`,
    roleTag,
    showProject ? `<span class="meta-tag">${escapeHtml(run.projectName)}</span>` : '',
    run.commandCount > 0 ? `<span class="meta-tag meta-mono">${escapeHtml(dict.cmdUnit(run.commandCount))}</span>` : '',
    run.editedFileCount > 0
      ? `<span class="meta-tag meta-mono">${escapeHtml(dict.fileUnit(run.editedFileCount))}</span>`
      : '',
    tokenStr ? `<span class="meta-tag meta-mono">${escapeHtml(tokenStr)}</span>` : '',
  ]
    .filter(Boolean)
    .join('');

  return `<div class="run-card${run.status === 'running' ? ' is-running' : ''}" role="button" tabindex="0" data-open-run="${escapeHtml(run.runId)}">
    <div class="card-top">
      ${statusIconHtml(run.status)}
      <span class="card-title" title="${escapeHtml(run.title)}">${escapeHtml(run.title)}</span>
      <span class="model-badge${highTier}" title="${escapeHtml(badgeText)}"><span class="model-badge-text">${escapeHtml(badgeText)}</span></span>
    </div>
    <div class="card-activity" title="${escapeHtml(activityText)}">${escapeHtml(activityText)}</div>
    <div class="card-footer">
      <div class="card-meta-left">${tags}</div>
      <div class="card-dur-group">
        <span class="card-dur" data-live-dur="${escapeHtml(run.runId)}">${escapeHtml(durStr)}</span>
        ${
          run.status === 'running'
            ? `<button class="card-stop-btn" type="button" data-stop-run="${escapeHtml(run.runId)}" data-stop-title="${escapeHtml(run.title)}" title="${escapeHtml(dict.stopRun)}" aria-label="${escapeHtml(dict.stopRun)}">${ICONS.stop}</button>`
            : ''
        }
      </div>
    </div>
  </div>`;
}

function renderListSkeleton() {
  const card = (w1, w2) => `<div class="skeleton-card">
    <div class="skeleton-row">
      <span class="skeleton-circle"></span>
      <span class="skeleton-line" style="flex:1;height:13px;"></span>
      <span class="skeleton-line" style="width:${w1}px;height:18px;"></span>
    </div>
    <div style="padding-left:26px;"><span class="skeleton-line" style="width:${w2}%;height:11px;"></span></div>
    <div class="skeleton-tags">
      <span class="skeleton-line" style="width:44px;height:18px;"></span>
      <span class="skeleton-line" style="width:68px;height:18px;"></span>
      <span class="skeleton-line" style="width:52px;height:18px;"></span>
    </div>
  </div>`;
  return `<div class="group-list">
    <div class="task-group">
      <div class="skeleton-row" style="padding:5px 8px;">
        <span class="skeleton-line" style="width:18px;height:18px;border-radius:5px;"></span>
        <span class="skeleton-line" style="width:46%;height:12px;"></span>
      </div>
      ${card(96, 68)}
      ${card(84, 54)}
      ${card(92, 60)}
    </div>
  </div>`;
}

function renderDetailSkeleton() {
  return `<div class="section">
      <div class="stat-card">
        <div class="stat-grid">
          <div class="stat-cell"><span class="skeleton-line" style="width:50%;height:10px;"></span><div style="margin-top:6px;"><span class="skeleton-line" style="width:76%;height:12px;"></span></div></div>
          <div class="stat-cell"><span class="skeleton-line" style="width:55%;height:10px;"></span><div style="margin-top:6px;"><span class="skeleton-line" style="width:70%;height:12px;"></span></div></div>
          <div class="stat-cell"><span class="skeleton-line" style="width:40%;height:10px;"></span><div style="margin-top:6px;"><span class="skeleton-line" style="width:56%;height:12px;"></span></div></div>
          <div class="stat-cell"><span class="skeleton-line" style="width:45%;height:10px;"></span><div style="margin-top:6px;"><span class="skeleton-line" style="width:82%;height:12px;"></span></div></div>
        </div>
      </div>
    </div>
    <div class="section">
      <div class="skeleton-card" style="gap:10px;">
        <span class="skeleton-line" style="width:88%;height:11px;"></span>
        <span class="skeleton-line" style="width:74%;height:11px;"></span>
        <span class="skeleton-line" style="width:92%;height:11px;"></span>
        <span class="skeleton-line" style="width:62%;height:11px;"></span>
      </div>
    </div>`;
}

function renderListView() {
  const dict = t();
  const allRuns = state.snapshot.runs || [];
  const totalCount = allRuns.length;
  const runningCount = allRuns.filter((r) => r.status === 'running').length;
  const finishedCount = Math.max(0, totalCount - runningCount);
  const runs = filteredRuns();
  const groups = groupRuns(runs);

  const emptyTitle =
    state.filter === 'running'
      ? dict.emptyRunningTitle
      : state.filter === 'finished'
        ? dict.emptyFinishedTitle
        : dict.emptyAllTitle;
  const emptyDesc =
    state.filter === 'running'
      ? dict.emptyRunningDesc
      : state.filter === 'finished'
        ? dict.emptyFinishedDesc
        : dict.emptyAllDesc;
  const showViewAllBtn = state.filter !== 'all' && totalCount > 0;

  const cardsHtml =
    state.loading && !state.hasInitialData
      ? renderListSkeleton()
      : groups.length === 0
        ? `<div class="empty-state">
            <span class="empty-icon-wrap">${ICONS.codex}</span>
            <strong>${escapeHtml(emptyTitle)}</strong>
            <p>${emptyDesc}</p>
            ${
              showViewAllBtn
                ? `<button class="btn empty-action" type="button" data-filter="all">${escapeHtml(dict.emptyViewAll)}</button>`
                : ''
            }
          </div>`
        : `<div class="group-list">${groups
            .map((group) => {
              const isCollapsed = state.collapsedGroups.has(group.key);
              const runCards = isCollapsed
                ? ''
                : `<div class="group-runs">${group.runs
                    .map((run) => renderRunCard(run, dict, group.title))
                    .join('')}</div>`;
              return `<section class="task-group">
                <button class="group-header" type="button" data-toggle-group="${escapeHtml(group.key)}" aria-expanded="${!isCollapsed}">
                  <span class="group-chevron${isCollapsed ? ' collapsed' : ''}">${ICONS.chevron}</span>
                  ${groupIconHtml(group.kind)}
                  <span class="group-title" title="${escapeHtml(group.title)}">${escapeHtml(group.title)}</span>
                  ${
                    group.runningCount > 0
                      ? `<span class="group-running-badge"><span class="pulse-dot"></span>${escapeHtml(dict.groupRunning(group.runningCount))}</span>`
                      : ''
                  }
                </button>
                ${runCards}
              </section>`;
            })
            .join('')}</div>`;

  return `
    <header class="topbar">
      <div class="brand">
        <span class="brand-icon">${ICONS.codex}</span>
        <span class="brand-title">${escapeHtml(dict.brand)}</span>
        <span class="live-pill${runningCount > 0 ? '' : ' idle'}">
          <span class="pulse-dot"></span>
          ${escapeHtml(runningCount > 0 ? dict.runningCount(runningCount) : dict.idle)}
        </span>
      </div>
      <div class="actions">
        <button class="icon-btn" type="button" id="btn-presets" title="${escapeHtml((state.snapshot.activePresetCount || 0) > 0 ? dict.presetsTitleActive(state.snapshot.activePresetCount) : dict.presetsTitle)}" aria-label="${escapeHtml(dict.presetsTitle)}">${ICONS.sliders}${(state.snapshot.activePresetCount || 0) > 0 ? '<span class="btn-indicator-dot"></span>' : ''}</button>
        <button class="btn lang-btn" type="button" id="btn-lang" title="${escapeHtml(dict.switchLangTitle)}" aria-label="${escapeHtml(dict.switchLangTitle)}">${escapeHtml(dict.langButton)}</button>
        <button class="icon-btn" type="button" id="btn-refresh" title="${escapeHtml(dict.refresh)}" aria-label="${escapeHtml(dict.refresh)}">${ICONS.refresh}</button>
        <button class="icon-btn" type="button" id="btn-clear" title="${escapeHtml(dict.clearFinished)}" aria-label="${escapeHtml(dict.clearFinished)}" ${finishedCount === 0 ? 'disabled' : ''}>${ICONS.trash}</button>
      </div>
    </header>
    ${renderRoleBar(dict)}
    <nav class="filter-bar" aria-label="Filter runs">
      <button class="filter-tab${state.filter === 'all' ? ' active' : ''}" type="button" data-filter="all"><span class="filter-tab-inner"><span>${escapeHtml(dict.filterAll)}</span><span class="filter-count">${totalCount}</span></span></button>
      <button class="filter-tab${state.filter === 'running' ? ' active' : ''}" type="button" data-filter="running"><span class="filter-tab-inner"><span>${escapeHtml(dict.filterRunning)}</span><span class="filter-count">${runningCount}</span></span></button>
      <button class="filter-tab${state.filter === 'finished' ? ' active' : ''}" type="button" data-filter="finished"><span class="filter-tab-inner"><span>${escapeHtml(dict.filterFinished)}</span><span class="filter-count">${finishedCount}</span></span></button>
    </nav>
    <main class="content">
      ${state.error ? `<div class="empty-state"><strong>${escapeHtml(dict.monitorError)}</strong><p>${escapeHtml(state.error)}</p></div>` : cardsHtml}
    </main>
  `;
}

function renderDetailView() {
  const dict = t();
  const detail = state.selectedDetail;
  if (!detail) {
    return `
      <header class="detail-header">
        <button class="icon-btn" type="button" id="btn-back" title="${escapeHtml(dict.back)}" aria-label="${escapeHtml(dict.back)}">${ICONS.back}</button>
        <span class="detail-title">${escapeHtml(dict.loadingRun)}</span>
      </header>
      <main class="content">${renderDetailSkeleton()}</main>
    `;
  }

  const badgeText = formatModelBadge(detail, dict);
  const highTier = isHighTierRun(detail.model, detail.effort) ? ' high-tier' : '';
  const durStr = formatDuration(liveDurationMs(detail));
  const tokenStr = formatTokens(detail.tokensUsed) || '—';
  const canAttach = Boolean(state.hostCapabilities?.updateModelContext);
  const showGroupRow = Boolean(detail.groupTitle && detail.groupTitle !== detail.projectName);

  const filesSection =
    detail.editedFiles?.length > 0
      ? `<section class="section">
          <div class="section-title"><span>${escapeHtml(dict.touchedFiles(detail.editedFiles.length))}</span></div>
          <div class="file-list">
            ${detail.editedFiles
              .map((f) => {
                const base = f.path.split('/').pop() || f.path;
                return `<button class="file-chip" type="button" data-open-file="${escapeHtml(f.path)}" title="${escapeHtml(f.path)}">
                  ${f.status ? `<span class="file-flag">${escapeHtml(f.status)}</span>` : ''}
                  <span class="file-name">${escapeHtml(base)}</span>
                </button>`;
              })
              .join('')}
          </div>
        </section>`
      : '';

  const allEvents = (detail.events || []).slice().reverse();
  const visibleEvents = state.eventsExpanded ? allEvents : allEvents.slice(0, 6);
  const eventsSection =
    allEvents.length > 0
      ? `<section class="section">
          <div class="section-title"><span>${escapeHtml(dict.activity(allEvents.length))}</span></div>
          <div class="timeline">
            ${visibleEvents
              .map((ev) => {
                const isErr = String(ev.status || '').startsWith('exit');
                const dotClass =
                  ev.kind === 'file'
                    ? 'file'
                    : ev.status === 'ok'
                      ? 'ok'
                      : isErr
                        ? 'err'
                        : 'run';
                const statusClass = ev.status === 'ok' ? ' ok' : isErr ? ' err' : '';
                const rightLabel =
                  ev.kind === 'exec'
                    ? [ev.status, ev.duration].filter(Boolean).join(' · ')
                    : ev.status || '';
                return `<div class="event-row">
                  <span class="event-dot ${dotClass}"></span>
                  <span class="event-summary" title="${escapeHtml(ev.summary)}">${escapeHtml(ev.summary)}</span>
                  <span class="event-status${statusClass}">${escapeHtml(rightLabel)}</span>
                </div>`;
              })
              .join('')}
          </div>
          ${
            allEvents.length > 6
              ? `<button class="text-link-btn" type="button" id="btn-toggle-events">${escapeHtml(
                  state.eventsExpanded ? dict.collapseEvents : dict.showAllEvents(allEvents.length),
                )}</button>`
              : ''
          }
        </section>`
      : '';

  const outputHtml =
    state.outputTab === 'report'
      ? detail.report
        ? `<div class="report-box" data-scroll-box="output">${renderSimpleMarkdown(detail.report)}</div>`
        : `<div class="report-box report-muted" data-scroll-box="output">${escapeHtml(
            detail.status === 'running' ? dict.waitingReport : dict.noReport,
          )}</div>`
      : `<pre class="log-box" data-scroll-box="output">${escapeHtml(
          (detail.tailLines || []).join('\n') || dict.noLog,
        )}</pre>`;

  return `
    <header class="detail-header">
      <button class="icon-btn" type="button" id="btn-back" title="${escapeHtml(dict.back)}" aria-label="${escapeHtml(dict.back)}">${ICONS.back}</button>
      ${statusIconHtml(detail.status)}
      <span class="detail-title" title="${escapeHtml(detail.title)}">${escapeHtml(detail.title)}</span>
      <span class="model-badge${highTier}" title="${escapeHtml(badgeText)}"><span class="model-badge-text">${escapeHtml(badgeText)}</span></span>
      <button class="btn lang-btn" type="button" id="btn-lang" title="${escapeHtml(dict.switchLangTitle)}" aria-label="${escapeHtml(dict.switchLangTitle)}">${escapeHtml(dict.langButton)}</button>
    </header>
    <main class="content">
      <section class="section">
        <div class="stat-card">
          <div class="stat-grid">
            <div class="stat-cell">
              <div class="stat-label">${escapeHtml(dict.metaModeSandbox)}</div>
              <div class="stat-value">${escapeHtml(detail.mode)} · ${escapeHtml(detail.sandbox || dict.defaultVal)}</div>
            </div>
            <div class="stat-cell">
              <div class="stat-label">${escapeHtml(dict.metaDurationTokens)}</div>
              <div class="stat-value"><span data-live-dur="${escapeHtml(detail.runId)}">${escapeHtml(durStr)}</span> · ${escapeHtml(tokenStr)}</div>
            </div>
            <div class="stat-cell${showGroupRow || detail.role ? ' has-full-after' : ''}">
              <div class="stat-label">${escapeHtml(dict.metaEffort)}</div>
              <div class="stat-value">${escapeHtml(detail.effort || dict.defaultVal)}</div>
            </div>
            <div class="stat-cell${showGroupRow || detail.role ? ' has-full-after' : ''}">
              <div class="stat-label">${escapeHtml(dict.metaProject)}</div>
              <div class="stat-value" title="${escapeHtml(detail.cwd || '')}">${escapeHtml(detail.projectName || detail.cwd || '—')}</div>
            </div>
            ${
              detail.role
                ? `<div class="stat-cell full-row${showGroupRow ? ' has-full-after' : ''}">
                    <div class="stat-label">${escapeHtml(dict.metaRole)}</div>
                    <div class="stat-value">${escapeHtml(getRoleMeta(detail.role, dict).name)} (${escapeHtml(detail.role)})</div>
                  </div>`
                : ''
            }
            ${
              showGroupRow
                ? `<div class="stat-cell full-row">
                    <div class="stat-label">${escapeHtml(dict.metaTaskGroup)}</div>
                    <div class="stat-value" title="${escapeHtml(detail.groupTitle)}">${escapeHtml(detail.groupTitle)}</div>
                  </div>`
                : ''
            }
          </div>
        </div>
      </section>
      ${filesSection}
      ${eventsSection}
      <section class="section">
        <div class="section-title">
          <span>${escapeHtml(dict.output)}</span>
          <div class="pane-tabs">
            <button class="pane-tab${state.outputTab === 'report' ? ' active' : ''}" type="button" data-output-tab="report">${escapeHtml(dict.tabReport)}</button>
            <button class="pane-tab${state.outputTab === 'log' ? ' active' : ''}" type="button" data-output-tab="log">${escapeHtml(dict.tabLog)}</button>
          </div>
        </div>
        ${outputHtml}
      </section>
    </main>
    <footer class="detail-footer">
      <div class="footer-left">
        <button class="btn" type="button" id="btn-copy">${ICONS.copy}<span>${escapeHtml(dict.copy)}</span></button>
        ${
          detail.status === 'running'
            ? `<button class="btn btn-danger" type="button" id="btn-stop-detail">${ICONS.stop}<span>${escapeHtml(dict.stopRun)}</span></button>`
            : ''
        }
      </div>
      ${canAttach ? `<button class="btn btn-primary" type="button" id="btn-attach">${ICONS.attach}<span>${escapeHtml(dict.attach)}</span></button>` : ''}
    </footer>
  `;
}

function stageMeta(stage, dict) {
  if (stage === 'plan') return { name: dict.stagePlan, hint: dict.stagePlanHint };
  if (stage === 'frontend') return { name: dict.stageFrontend, hint: dict.stageFrontendHint };
  if (stage === 'backend') return { name: dict.stageBackend, hint: dict.stageBackendHint };
  if (stage === 'review') return { name: dict.stageReview, hint: dict.stageReviewHint };
  if (stage === 'trim') return { name: dict.stageTrim, hint: dict.stageTrimHint };
  return { name: dict.stageImagegen, hint: dict.stageImagegenHint };
}

function getModelCatalog() {
  const fromServer = state.presetsData?.modelCatalog;
  if (Array.isArray(fromServer) && fromServer.length > 0) return fromServer;
  const fallback = state.presetsData?.knownModels || ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.2-astra'];
  return fallback.map((slug) => ({ slug, displayName: slug, efforts: EFFORT_OPTIONS }));
}

function getEffortsForStage(stage) {
  const presets = state.presetsData?.presets || { global: {}, projects: {} };
  const isGlobal = state.presetScope === '__global__';
  const curModel = isGlobal
    ? presets.global?.[stage]?.model
    : presets.projects?.[state.presetScope]?.stages?.[stage]?.model || presets.global?.[stage]?.model;
  if (!curModel) return EFFORT_OPTIONS;
  const match = getModelCatalog().find((m) => m.slug === curModel);
  return match?.efforts?.length ? match.efforts : EFFORT_OPTIONS;
}

function formatModelDisplay(slug) {
  if (!slug) return '';
  const match = getModelCatalog().find((m) => m.slug === slug);
  return match?.displayName || slug;
}

function renderPresetsView() {
  const dict = t();
  const data = state.presetsData;
  if (!data) {
    return `
      <header class="detail-header">
        <button class="icon-btn" type="button" id="btn-back" title="${escapeHtml(dict.back)}" aria-label="${escapeHtml(dict.back)}">${ICONS.back}</button>
        <span class="detail-title">${escapeHtml(dict.presetsTitle)}</span>
      </header>
      <main class="content">${
        state.presetsError
          ? `<div class="empty-state"><strong>${escapeHtml(dict.monitorError)}</strong><p>${escapeHtml(state.presetsError)}</p></div>`
          : renderDetailSkeleton()
      }</main>
    `;
  }

  const presets = data.presets || { global: {}, projects: {} };
  const projectEntries = Object.entries(presets.projects || {});
  const isGlobal = state.presetScope === '__global__';
  const activeProject = isGlobal ? null : presets.projects[state.presetScope];
  const activeStages = isGlobal ? presets.global || {} : activeProject?.stages || {};
  const hasActiveOverrides = PRESET_STAGES.some((s) => activeStages[s]?.model || activeStages[s]?.effort);
  const globalStages = presets.global || {};
  const unconfiguredRecent = (data.knownProjects || []).filter((p) => !p.configured);

  const scopeChipsHtml = [
    `<button class="scope-chip${isGlobal ? ' active' : ''}" type="button" data-preset-scope="__global__">${ICONS.globe}<span class="scope-chip-text">${escapeHtml(dict.presetsGlobal)}</span></button>`,
    ...projectEntries.map(([projPath, entry]) => {
      const label = entry.label || projPath.split('/').pop() || projPath;
      return `<button class="scope-chip${state.presetScope === projPath ? ' active' : ''}" type="button" data-preset-scope="${escapeHtml(projPath)}" title="${escapeHtml(projPath)}">${ICONS.folder}<span class="scope-chip-text">${escapeHtml(label)}</span></button>`;
    }),
  ].join('');

  const addProjectHtml = state.showAddProject
    ? `<div class="add-project-box">
        ${
          unconfiguredRecent.length > 0
            ? `<div>
                <div class="field-label" style="margin-bottom:5px;">${escapeHtml(dict.presetsRecentProjects)}</div>
                <div class="recent-projects">
                  ${unconfiguredRecent
                    .map(
                      (p) =>
                        `<button class="recent-proj-btn" type="button" data-pick-project="${escapeHtml(p.path)}" data-pick-label="${escapeHtml(p.label)}" title="${escapeHtml(p.path)}">${ICONS.plus}<span>${escapeHtml(p.label)}</span></button>`,
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }
        <div class="input-row">
          <input class="text-input" id="input-project-path" type="text" value="${escapeHtml(state.customPathInput)}" placeholder="${escapeHtml(dict.presetsPathPlaceholder)}" />
          <button class="btn btn-primary" type="button" id="btn-confirm-add-project">${escapeHtml(dict.presetsAddBtn)}</button>
        </div>
      </div>`
    : '';

  const stageRowsHtml = PRESET_STAGES.map((stage) => {
    const meta = stageMeta(stage, dict);
    const cur = activeStages[stage] || { model: '', effort: '' };
    const glob = globalStages[stage] || { model: '', effort: '' };
    const isCustomMode = state.customModelStages.has(stage);
    const defaultModelLabel = isGlobal
      ? dict.presetsFollowDefault
      : dict.presetsInheritGlobal(glob.model ? formatModelDisplay(glob.model) : '');
    const defaultEffortLabel = isGlobal
      ? dict.presetsFollowDefault
      : dict.presetsInheritGlobal(glob.effort);

    const modelOpen = state.openDropdown?.stage === stage && state.openDropdown?.field === 'model';
    const effortOpen = state.openDropdown?.stage === stage && state.openDropdown?.field === 'effort';

    const modelControl = isCustomMode
      ? `<input class="text-input" type="text" data-custom-model-stage="${escapeHtml(stage)}" value="${escapeHtml(cur.model || '')}" placeholder="${escapeHtml(dict.presetsCustomPlaceholder)}" />`
      : `<button class="dropdown-trigger${modelOpen ? ' is-open' : ''}${!cur.model ? ' is-placeholder' : ''}" type="button" data-dd-trigger="model" data-dd-stage="${escapeHtml(stage)}" aria-expanded="${modelOpen}" aria-haspopup="listbox">
          <span class="dropdown-value${cur.model ? ' is-mono' : ''}">${escapeHtml(cur.model ? formatModelDisplay(cur.model) : defaultModelLabel)}</span>
          <span class="dropdown-chevron">${ICONS.chevron}</span>
        </button>`;

    const effortControl = `<button class="dropdown-trigger${effortOpen ? ' is-open' : ''}${!cur.effort ? ' is-placeholder' : ''}" type="button" data-dd-trigger="effort" data-dd-stage="${escapeHtml(stage)}" aria-expanded="${effortOpen}" aria-haspopup="listbox">
        <span class="dropdown-value${cur.effort ? ' is-mono' : ''}">${escapeHtml(cur.effort || defaultEffortLabel)}</span>
        <span class="dropdown-chevron">${ICONS.chevron}</span>
      </button>`;

    return `<div class="stage-row">
      <div class="stage-head">
        <span class="stage-name">${escapeHtml(meta.name)}</span>
        <span class="stage-hint">${escapeHtml(meta.hint)}</span>
      </div>
      <div class="stage-controls">
        <div class="field-stack">
          <span class="field-label">${escapeHtml(dict.presetsModel)}</span>
          ${modelControl}
        </div>
        <div class="field-stack">
          <span class="field-label">${escapeHtml(dict.presetsEffort)}</span>
          ${effortControl}
        </div>
      </div>
    </div>`;
  }).join('');

  return `
    <header class="detail-header">
      <button class="icon-btn" type="button" id="btn-back" title="${escapeHtml(dict.back)}" aria-label="${escapeHtml(dict.back)}">${ICONS.back}</button>
      <span class="detail-title">${escapeHtml(dict.presetsTitle)}</span>
      <button class="btn lang-btn" type="button" id="btn-lang" title="${escapeHtml(dict.switchLangTitle)}" aria-label="${escapeHtml(dict.switchLangTitle)}">${escapeHtml(dict.langButton)}</button>
    </header>
    <main class="content">
      <section class="section">
        <div class="section-title">
          <span>${escapeHtml(dict.presetsScope)}</span>
          <button class="text-link-btn" style="margin-top:0;" type="button" id="btn-toggle-add-project">${ICONS.plus}<span>${escapeHtml(dict.presetsAddProject)}</span></button>
        </div>
        <div class="scope-chips">${scopeChipsHtml}</div>
        ${addProjectHtml}
      </section>
      ${
        !isGlobal && activeProject
          ? `<section class="section">
              <div class="scope-meta-bar">
                <span class="scope-path" title="${escapeHtml(state.presetScope)}">${escapeHtml(state.presetScope)}</span>
                <button class="danger-link-btn" type="button" id="btn-remove-project">${escapeHtml(dict.presetsRemoveProject)}</button>
              </div>
            </section>`
          : ''
      }
      <section class="section">
        <div class="section-title">
          <span>${escapeHtml(dict.presetsStages)}</span>
          ${
            hasActiveOverrides
              ? isGlobal
                ? `<button class="danger-link-btn" type="button" id="btn-reset-global">${escapeHtml(dict.presetsResetGlobal)}</button>`
                : `<button class="danger-link-btn" type="button" id="btn-reset-project">${escapeHtml(dict.presetsResetProject)}</button>`
              : ''
          }
        </div>
        <div class="stage-list">${stageRowsHtml}</div>
      </section>
      <div class="preset-note">${dict.presetsNote}</div>
    </main>
  `;
}

function renderDropdownMenu() {
  if (state.view !== 'presets' || !state.openDropdown || !state.presetsData) return '';
  const { stage, field, rect } = state.openDropdown;
  const dict = t();
  const presets = state.presetsData.presets || { global: {}, projects: {} };
  const isGlobal = state.presetScope === '__global__';
  const activeStages = isGlobal
    ? presets.global || {}
    : presets.projects?.[state.presetScope]?.stages || {};
  const globalStages = presets.global || {};
  const cur = activeStages[stage] || { model: '', effort: '' };
  const glob = globalStages[stage] || { model: '', effort: '' };

  let itemsHtml = '';
  if (field === 'model') {
    const defaultLabel = isGlobal
      ? dict.presetsFollowDefault
      : dict.presetsInheritGlobal(glob.model ? formatModelDisplay(glob.model) : '');
    const catalog = getModelCatalog();
    const hasCurrent = !cur.model || catalog.some((m) => m.slug === cur.model);
    const list = hasCurrent
      ? catalog
      : [{ slug: cur.model, displayName: cur.model, efforts: EFFORT_OPTIONS }, ...catalog];

    itemsHtml = [
      `<button class="dropdown-item${!cur.model ? ' is-selected' : ''}" type="button" role="option" data-dd-pick="" aria-selected="${!cur.model}">
        <span class="dropdown-check">${!cur.model ? ICONS.check : ''}</span>
        <span class="dropdown-item-body"><span class="dropdown-item-label">${escapeHtml(defaultLabel)}</span></span>
      </button>`,
      `<div class="dropdown-divider"></div>`,
      ...list.map((m) => {
        const selected = cur.model === m.slug;
        return `<button class="dropdown-item${selected ? ' is-selected' : ''}" type="button" role="option" data-dd-pick="${escapeHtml(m.slug)}" title="${escapeHtml(m.slug)}" aria-selected="${selected}">
          <span class="dropdown-check">${selected ? ICONS.check : ''}</span>
          <span class="dropdown-item-body">
            <span class="dropdown-item-label">${escapeHtml(m.displayName || m.slug)}</span>
          </span>
        </button>`;
      }),
      `<div class="dropdown-divider"></div>`,
      `<button class="dropdown-item is-custom" type="button" role="option" data-dd-pick="__custom__">
        <span class="dropdown-check"></span>
        <span class="dropdown-item-body"><span class="dropdown-item-label">${escapeHtml(dict.presetsCustomOption)}</span></span>
      </button>`,
    ].join('');
  } else {
    const defaultLabel = isGlobal
      ? dict.presetsFollowDefault
      : dict.presetsInheritGlobal(glob.effort);
    const allowedEfforts = getEffortsForStage(stage);
    const effortsList =
      cur.effort && !allowedEfforts.includes(cur.effort)
        ? [cur.effort, ...allowedEfforts]
        : allowedEfforts;

    itemsHtml = [
      `<button class="dropdown-item${!cur.effort ? ' is-selected' : ''}" type="button" role="option" data-dd-pick="" aria-selected="${!cur.effort}">
        <span class="dropdown-check">${!cur.effort ? ICONS.check : ''}</span>
        <span class="dropdown-item-body"><span class="dropdown-item-label">${escapeHtml(defaultLabel)}</span></span>
      </button>`,
      `<div class="dropdown-divider"></div>`,
      ...effortsList.map((eff) => {
        const selected = cur.effort === eff;
        return `<button class="dropdown-item${selected ? ' is-selected' : ''}" type="button" role="option" data-dd-pick="${escapeHtml(eff)}" aria-selected="${selected}">
          <span class="dropdown-check">${selected ? ICONS.check : ''}</span>
          <span class="dropdown-item-body"><span class="dropdown-item-label">${escapeHtml(eff)}</span></span>
        </button>`;
      }),
    ].join('');
  }

  const menuWidth = Math.max(rect.width, field === 'model' ? 196 : 152);
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
  const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 12);
  const spaceAbove = Math.max(0, rect.top - 12);
  const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(100, Math.min(248, openUp ? spaceAbove : spaceBelow));
  const posStyle = openUp
    ? `left:${Math.round(left)}px;bottom:${Math.round(window.innerHeight - rect.top + 5)}px;width:${Math.round(menuWidth)}px;max-height:${Math.round(maxHeight)}px;`
    : `left:${Math.round(left)}px;top:${Math.round(rect.bottom + 5)}px;width:${Math.round(menuWidth)}px;max-height:${Math.round(maxHeight)}px;`;

  return `<div class="dropdown-menu" id="dropdown-menu" role="listbox" style="${posStyle}">${itemsHtml}</div>`;
}

function renderModal() {
  if (!state.modal) return '';
  const dict = t();
  let title = '';
  let desc = '';
  let confirmLabel = '';

  if (state.modal.kind === 'clear') {
    const counts = state.snapshot.counts || {};
    const finishedCount = Math.max(0, (counts.total || 0) - (counts.running || 0));
    if (finishedCount === 0) return '';
    title = dict.clearModalTitle;
    desc = dict.clearModalDesc(finishedCount);
    confirmLabel = dict.confirmClear;
  } else if (state.modal.kind === 'stop') {
    title = dict.stopModalTitle;
    desc = dict.stopModalDesc(state.modal.title || state.modal.runId);
    confirmLabel = dict.confirmStop;
  } else if (state.modal.kind === 'removeProject') {
    title = dict.presetsRemoveModalTitle;
    desc = dict.presetsRemoveModalDesc(state.modal.label || state.modal.path);
    confirmLabel = dict.presetsRemoveProject;
  } else if (state.modal.kind === 'resetGlobal') {
    title = dict.presetsResetModalTitle;
    desc = dict.presetsResetModalDesc;
    confirmLabel = dict.presetsResetConfirm;
  } else {
    return '';
  }

  return `
    <div class="modal-backdrop" id="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-card">
        <h3 class="modal-title" id="modal-title">${escapeHtml(title)}</h3>
        <p class="modal-desc">${escapeHtml(desc)}</p>
        <div class="modal-actions">
          <button class="btn" type="button" id="btn-modal-cancel">${escapeHtml(dict.cancel)}</button>
          <button class="btn btn-danger" type="button" id="btn-modal-confirm">${escapeHtml(confirmLabel)}</button>
        </div>
      </div>
    </div>
  `;
}

function captureScrollPositions(root) {
  const main = root.querySelector('.content');
  const outBox = root.querySelector('[data-scroll-box="output"]');
  return {
    mainTop: main ? main.scrollTop : 0,
    outTop: outBox ? outBox.scrollTop : 0,
    outLeft: outBox ? outBox.scrollLeft : 0,
    outAtBottom: outBox
      ? outBox.scrollHeight - outBox.scrollTop - outBox.clientHeight <= 24
      : false,
  };
}

function restoreScrollPositions(root, saved, { fromPoll = false } = {}) {
  const main = root.querySelector('.content');
  if (main) {
    main.scrollTop = saved.mainTop;
  }
  const outBox = root.querySelector('[data-scroll-box="output"]');
  if (outBox) {
    outBox.scrollLeft = saved.outLeft;
    const isLiveLog =
      fromPoll &&
      state.outputTab === 'log' &&
      state.selectedDetail?.status === 'running' &&
      saved.outAtBottom;
    outBox.scrollTop = isLiveLog ? outBox.scrollHeight : saved.outTop;
  }
}

function render({ force = false, fromPoll = false, resetScroll = false } = {}) {
  const root = document.getElementById('app');
  if (!root) return;

  const fingerprint = computeRenderFingerprint();
  if (!force && fingerprint === state.lastRenderFingerprint) {
    updateLiveTimers();
    return;
  }
  state.lastRenderFingerprint = fingerprint;

  const savedScroll = resetScroll ? null : captureScrollPositions(root);

  const viewHtml =
    state.view === 'presets'
      ? renderPresetsView()
      : state.view === 'detail' && state.selectedRunId
        ? renderDetailView()
        : renderListView();

  root.innerHTML =
    viewHtml +
    renderDropdownMenu() +
    renderRoleDropdownMenu() +
    renderModal() +
    (state.toast ? `<div class="toast" role="status">${escapeHtml(state.toast)}</div>` : '');

  if (savedScroll) {
    restoreScrollPositions(root, savedScroll, { fromPoll });
  }

  root.querySelector('#btn-presets')?.addEventListener('click', () => {
    state.roleDropdown = null;
    openPresetsView();
  });
  root.querySelector('#btn-role-swap')?.addEventListener('click', () => handleSwapRole());
  root.querySelector('#btn-role-menu')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (state.roleDropdown) {
      state.roleDropdown = null;
    } else {
      const r = ev.currentTarget.getBoundingClientRect();
      state.roleDropdown = { rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width } };
    }
    render({ force: true });
  });
  root.querySelectorAll('[data-role-scope]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      state.roleScope = el.getAttribute('data-role-scope') || '__global__';
      render({ force: true });
    });
  });
  root.querySelectorAll('[data-role-pick]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const profile = el.getAttribute('data-role-pick');
      if (profile) handleSelectRole(profile);
    });
  });
  root.querySelector('#btn-role-clear-project')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    handleClearProjectRole();
  });
  root.querySelector('#btn-lang')?.addEventListener('click', () => handleToggleLocale());
  root.querySelector('#btn-refresh')?.addEventListener('click', () => fetchSnapshot());
  root.querySelector('#btn-clear')?.addEventListener('click', () => openClearModal());
  root.querySelector('#btn-modal-cancel')?.addEventListener('click', () => closeModal());
  root.querySelector('#btn-modal-confirm')?.addEventListener('click', () => {
    if (!state.modal) return;
    if (state.modal.kind === 'clear') handleClearFinished();
    else if (state.modal.kind === 'stop') handleStopRun(state.modal.runId);
    else if (state.modal.kind === 'removeProject') removeProjectPreset(state.modal.path);
    else if (state.modal.kind === 'resetGlobal') resetGlobalPresets();
  });
  root.querySelector('#modal-backdrop')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) closeModal();
  });
  root.querySelector('#btn-back')?.addEventListener('click', () => {
    state.detailSeq += 1;
    state.view = 'list';
    state.selectedRunId = null;
    state.selectedDetail = null;
    state.showAddProject = false;
    state.openDropdown = null;
    state.customModelStages.clear();
    render({ force: true, resetScroll: true });
    fetchSnapshot();
  });
  root.querySelector('#btn-toggle-events')?.addEventListener('click', () => {
    state.eventsExpanded = !state.eventsExpanded;
    render({ force: true });
  });
  root.querySelector('#btn-copy')?.addEventListener('click', () => handleCopyReport());
  root.querySelector('#btn-attach')?.addEventListener('click', () => handleAttachContext());
  root.querySelector('#btn-stop-detail')?.addEventListener('click', () => {
    if (!state.selectedDetail) return;
    state.modal = {
      kind: 'stop',
      runId: state.selectedDetail.runId,
      title: state.selectedDetail.title,
    };
    render({ force: true });
  });

  // Presets view events
  root.querySelector('#btn-toggle-add-project')?.addEventListener('click', () => {
    state.showAddProject = !state.showAddProject;
    render({ force: true });
    if (state.showAddProject) {
      root.querySelector('#input-project-path')?.focus();
    }
  });
  const pathInput = root.querySelector('#input-project-path');
  if (pathInput) {
    pathInput.addEventListener('input', (ev) => {
      state.customPathInput = ev.target.value;
    });
    pathInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') addProjectPreset(pathInput.value);
    });
  }
  root.querySelector('#btn-confirm-add-project')?.addEventListener('click', () => {
    const val = root.querySelector('#input-project-path')?.value || state.customPathInput;
    addProjectPreset(val);
  });
  root.querySelectorAll('[data-pick-project]').forEach((el) => {
    el.addEventListener('click', () => {
      addProjectPreset(el.getAttribute('data-pick-project'), el.getAttribute('data-pick-label') || '');
    });
  });
  root.querySelectorAll('[data-preset-scope]').forEach((el) => {
    el.addEventListener('click', () => {
      state.presetScope = el.getAttribute('data-preset-scope') || '__global__';
      state.scopeChangeSeq += 1;
      state.openDropdown = null;
      state.customModelStages.clear();
      render({ force: true });
    });
  });
  root.querySelector('#btn-remove-project')?.addEventListener('click', () => {
    state.openDropdown = null;
    const entry = state.presetsData?.presets?.projects?.[state.presetScope];
    state.modal = {
      kind: 'removeProject',
      path: state.presetScope,
      label: entry?.label || state.presetScope,
    };
    render({ force: true });
  });
  root.querySelector('#btn-reset-global')?.addEventListener('click', () => {
    state.openDropdown = null;
    state.modal = { kind: 'resetGlobal' };
    render({ force: true });
  });
  root.querySelector('#btn-reset-project')?.addEventListener('click', () => resetCurrentScope());
  root.querySelectorAll('[data-dd-trigger]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const field = el.getAttribute('data-dd-trigger');
      const stage = el.getAttribute('data-dd-stage');
      if (!field || !stage) return;
      if (state.openDropdown?.stage === stage && state.openDropdown?.field === field) {
        state.openDropdown = null;
      } else {
        const r = el.getBoundingClientRect();
        state.openDropdown = {
          stage,
          field,
          rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width },
        };
      }
      render({ force: true });
    });
  });
  root.querySelectorAll('[data-dd-pick]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!state.openDropdown) return;
      const { stage, field } = state.openDropdown;
      const val = el.getAttribute('data-dd-pick') ?? '';
      state.openDropdown = null;
      if (field === 'model' && val === '__custom__') {
        state.customModelStages.add(stage);
        render({ force: true });
        root.querySelector(`[data-custom-model-stage="${stage}"]`)?.focus();
        return;
      }
      updateStageField(stage, field, val);
    });
  });
  root.querySelectorAll('[data-custom-model-stage]').forEach((el) => {
    const commit = () => {
      const stage = el.getAttribute('data-custom-model-stage');
      if (!stage) return;
      state.customModelStages.delete(stage);
      updateStageField(stage, 'model', el.value.trim());
    };
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') commit();
      else if (ev.key === 'Escape') {
        state.customModelStages.delete(el.getAttribute('data-custom-model-stage'));
        render({ force: true });
      }
    });
    el.addEventListener('blur', commit);
  });
  const mainScroller = root.querySelector('.content');
  if (mainScroller && (state.openDropdown || state.roleDropdown)) {
    mainScroller.addEventListener(
      'scroll',
      () => {
        if (state.openDropdown || state.roleDropdown) {
          state.openDropdown = null;
          state.roleDropdown = null;
          render({ force: true });
        }
      },
      { passive: true, once: true },
    );
  }

  root.querySelectorAll('[data-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      state.filter = el.getAttribute('data-filter') || 'all';
      render({ force: true, resetScroll: true });
    });
  });

  root.querySelectorAll('[data-toggle-group]').forEach((el) => {
    el.addEventListener('click', () => {
      const key = el.getAttribute('data-toggle-group');
      if (!key) return;
      if (state.collapsedGroups.has(key)) {
        state.collapsedGroups.delete(key);
      } else {
        state.collapsedGroups.add(key);
      }
      render({ force: true });
    });
  });

  root.querySelectorAll('[data-stop-run]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const runId = el.getAttribute('data-stop-run');
      const title = el.getAttribute('data-stop-title') || runId;
      if (!runId) return;
      state.modal = { kind: 'stop', runId, title };
      render({ force: true });
    });
  });

  root.querySelectorAll('[data-open-run]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-open-run');
      if (id) openDetail(id);
    });
    el.addEventListener('keydown', (ev) => {
      if (ev.target !== el) return;
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        const id = el.getAttribute('data-open-run');
        if (id) openDetail(id);
      }
    });
  });

  root.querySelectorAll('[data-open-file]').forEach((el) => {
    el.addEventListener('click', () => {
      const filePath = el.getAttribute('data-open-file');
      if (filePath) handleOpenFile(filePath);
    });
  });

  root.querySelectorAll('[data-output-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      const nextTab = el.getAttribute('data-output-tab') || 'report';
      if (nextTab === state.outputTab) return;
      state.outputTab = nextTab;
      render({ force: true });
      const outBox = root.querySelector('[data-scroll-box="output"]');
      if (outBox) outBox.scrollTop = 0;
    });
  });
}

function updateLiveTimers() {
  const runsById = new Map((state.snapshot.runs || []).map((r) => [r.runId, r]));
  if (state.selectedDetail) {
    runsById.set(state.selectedDetail.runId, state.selectedDetail);
  }
  document.querySelectorAll('[data-live-dur]').forEach((el) => {
    const id = el.getAttribute('data-live-dur');
    const run = id ? runsById.get(id) : null;
    if (run && run.status === 'running') {
      el.textContent = formatDuration(liveDurationMs(run));
    }
  });
}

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
    if (!state.localeSaving) {
      applySnapshotLocale(state.snapshot);
    }
    state.loading = false;
    state.error = '';
    render({ force: true });
    schedulePoll();
  }
};

app.onhostcontextchanged = (ctx) => {
  applyThemeContext(ctx);
};

document.addEventListener('click', (ev) => {
  let changed = false;
  if (state.openDropdown && !ev.target?.closest?.('#dropdown-menu')) {
    state.openDropdown = null;
    changed = true;
  }
  if (state.roleDropdown && !ev.target?.closest?.('#role-dropdown-menu') && !ev.target?.closest?.('#btn-role-menu')) {
    state.roleDropdown = null;
    changed = true;
  }
  if (changed) render({ force: true });
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (state.openDropdown || state.roleDropdown) {
      state.openDropdown = null;
      state.roleDropdown = null;
      render({ force: true });
    } else if (state.modal) {
      closeModal();
    }
  }
});

window.addEventListener('resize', () => {
  if (state.openDropdown || state.roleDropdown) {
    state.openDropdown = null;
    state.roleDropdown = null;
    render({ force: true });
  }
});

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
  // Reuse host-delivered ontoolresult when available; otherwise fetch immediately.
  if (!state.hasInitialData) {
    setTimeout(() => {
      if (!state.hasInitialData && !state.inFlight) {
        fetchSnapshot();
      }
    }, 120);
  }
}

boot().catch((err) => {
  state.error = err instanceof Error ? err.message : String(err);
  state.loading = false;
  render({ force: true });
});
