export const ROLE_PROFILES = ['standard', 'swapped', 'supervisor', 'codex-lead', 'solo'];

export const ROLE_SWAP_MAP = {
  standard: 'swapped',
  swapped: 'standard',
  supervisor: 'codex-lead',
  'codex-lead': 'supervisor',
  solo: 'standard',
};

export const DESIGN_DIRECTOR_MODES = ['auto', 'codex', 'antigravity', 'subagent'];

export const ROLE_PREFS_STRINGS = {
  en: {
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
    roleSupervisorDesc: 'Codex builds full-stack milestones; Antigravity supervises & verifies (saves AGY quota)',
    roleSupervisorChoiceSub: 'Antigravity Supervise & QA · Codex Full stack (saves AGY quota)',
    roleCodexLeadName: 'Codex Lead',
    roleCodexLeadAgy: 'Full stack',
    roleCodexLeadCodex: 'Architecture',
    roleCodexLeadDesc: 'Antigravity writes all code; Codex only leads architecture & review (saves Codex quota)',
    roleCodexLeadChoiceSub: 'Antigravity Full stack · Codex Architecture & Review (saves Codex quota)',
    roleSoloName: 'AGY Solo',
    roleSoloAgy: 'Full stack',
    roleSoloCodex: 'Standby',
    roleSoloDesc: 'Antigravity full-stack + fresh subagent planning & review; zero Codex calls (quota fallback; one-off Codex review anytime)',
    roleSoloChoiceSub: 'Zero Codex calls · Quota fallback (one-off Codex review anytime)',
    roleExitSoloTitle: (target) => `Exit Solo and switch back to ${target}`,
    activityQuotaLimit: 'Quota / rate limit reached',
    quotaBannerText: 'Codex quota or rate limit reached — avoid retrying. Switch to AGY Solo to keep shipping, then invoke Codex for a final review once quota resets.',
    quotaSwitchProjectSoloBtn: (name) => `Switch ${name} to AGY Solo`,
    quotaSwitchGlobalSoloBtn: 'Switch global role to AGY Solo',
    quotaChooseScopeBtn: 'Choose role scope',
    quotaAlreadySoloProjectHint: (name) => `${name} is already on AGY Solo — implicit Codex calls are blocked.`,
    quotaAlreadySoloGlobalHint: 'Global role is already on AGY Solo — implicit Codex calls are blocked.',
    roleAddProject: 'Add project path',
    roleAddProjectTitle: 'Add project for role scope',
    roleAddProjectHint: 'Enter an absolute repository path to configure a project-specific role (including Solo).',
    roleInvalidPath: 'Enter an absolute path starting with /',
    directorTitle: 'Default Design Director',
    directorTag: 'Global · Manual only',
    directorAutoName: 'Auto',
    directorAutoSub: 'Non-author side',
    directorCodexName: 'Codex',
    directorCodexSub: 'Cross-model critique',
    directorAgyName: 'Antigravity',
    directorAgySub: 'Direct live critique',
    directorSubagentName: 'Fresh Subagent',
    directorSubagentSub: 'Fresh-context critique',
    directorHint: 'Only used when you explicitly ask for a visual critique without naming a role — never auto-triggers.',
    directorSoloFallbackHint: 'Solo blocks implicit Codex calls — unnamed critiques will use a fresh subagent unless you explicitly name Codex.',
    directorDisabledHint: 'State storage is disabled — Design Director preference cannot be saved.',
    toastDirectorUpdated: (name) => `Default Design Director: ${name}`,
    toastDirectorFailed: (m) => `Preference update failed: ${m}`,
  },
  zh: {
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
    roleSupervisorDesc: 'Codex 按里程碑全栈编码，Antigravity 总控验收（省 AGY 额度）',
    roleSupervisorChoiceSub: 'Antigravity 总控验收 · Codex 全栈编码（省 AGY 额度）',
    roleCodexLeadName: 'AGY 全栈主写',
    roleCodexLeadAgy: '全栈编码',
    roleCodexLeadCodex: '架构终审',
    roleCodexLeadDesc: 'Antigravity 全栈编码，Codex 仅做架构提案与终审（省 Codex 额度）',
    roleCodexLeadChoiceSub: 'Antigravity 全栈编码 · Codex 架构与终审（省 Codex 额度）',
    roleSoloName: 'AGY Solo',
    roleSoloAgy: '全栈实现',
    roleSoloCodex: '待命',
    roleSoloDesc: 'Antigravity 全栈 + 干净子代理规划/终审，零调 Codex（没额度兜底，可随时单次点名终审）',
    roleSoloChoiceSub: '零调 Codex · 没额度兜底，可按需单次点名终审',
    roleExitSoloTitle: (target) => `退出 Solo 并切回「${target}」`,
    activityQuotaLimit: '额度 / 限流已达上限',
    quotaBannerText: '检测到 Codex 额度或速率已达上限，请勿反复重试。可先切换至 AGY Solo 继续开发，额度恢复后再单次点名小柯终审。',
    quotaSwitchProjectSoloBtn: (name) => `将「${name}」切至 AGY Solo`,
    quotaSwitchGlobalSoloBtn: '将全局切至 AGY Solo',
    quotaChooseScopeBtn: '选择角色范围',
    quotaAlreadySoloProjectHint: (name) => `「${name}」已处于 AGY Solo，隐式 Codex 调用已拦截。`,
    quotaAlreadySoloGlobalHint: '全局已处于 AGY Solo，隐式 Codex 调用已拦截。',
    roleAddProject: '添加项目路径',
    roleAddProjectTitle: '添加项目到角色范围',
    roleAddProjectHint: '输入绝对仓库路径，即可为从未调过 Codex 的新项目单独配置角色（如 Solo）。',
    roleInvalidPath: '请输入以 / 开头的绝对路径',
    directorTitle: '设计总监默认偏好',
    directorTag: '全局 · 仅手动触发',
    directorAutoName: '自动',
    directorAutoSub: '优先由非作者审阅',
    directorCodexName: 'Codex',
    directorCodexSub: '跨模型看屏审阅',
    directorAgyName: 'Antigravity',
    directorAgySub: '直接看屏审阅',
    directorSubagentName: '干净子代理',
    directorSubagentSub: '全新视角独立审阅',
    directorHint: '仅在你主动要求审视觉且未点名角色时生效，绝不自动触发。',
    directorSoloFallbackHint: '当前为 Solo 模式：未点名时默认改用干净子代理，当轮显式点名 Codex 仍可单次调用。',
    directorDisabledHint: '状态存储已被环境变量禁用，设计总监偏好无法持久化。',
    toastDirectorUpdated: (name) => `设计总监默认偏好：${name}`,
    toastDirectorFailed: (m) => `偏好保存失败：${m}`,
  },
};

export function normalizeDesignDirector(value) {
  return DESIGN_DIRECTOR_MODES.includes(value) ? value : 'auto';
}

export function getRoleMeta(profile, dict) {
  if (profile === 'swapped') {
    return {
      name: dict.roleSwappedName,
      agy: dict.roleSwappedAgy,
      codex: dict.roleSwappedCodex,
      desc: dict.roleSwappedDesc,
      choiceSub: `Antigravity ${dict.roleSwappedAgy} · Codex ${dict.roleSwappedCodex}`,
    };
  }
  if (profile === 'supervisor') {
    return {
      name: dict.roleSupervisorName,
      agy: dict.roleSupervisorAgy,
      codex: dict.roleSupervisorCodex,
      desc: dict.roleSupervisorDesc,
      choiceSub: dict.roleSupervisorChoiceSub || `Antigravity ${dict.roleSupervisorAgy} · Codex ${dict.roleSupervisorCodex}`,
    };
  }
  if (profile === 'codex-lead') {
    return {
      name: dict.roleCodexLeadName,
      agy: dict.roleCodexLeadAgy,
      codex: dict.roleCodexLeadCodex,
      desc: dict.roleCodexLeadDesc,
      choiceSub: dict.roleCodexLeadChoiceSub || `Antigravity ${dict.roleCodexLeadAgy} · Codex ${dict.roleCodexLeadCodex}`,
    };
  }
  if (profile === 'solo') {
    return {
      name: dict.roleSoloName,
      agy: dict.roleSoloAgy,
      codex: dict.roleSoloCodex,
      desc: dict.roleSoloDesc,
      choiceSub: dict.roleSoloChoiceSub,
    };
  }
  return {
    name: dict.roleStandardName,
    agy: dict.roleStandardAgy,
    codex: dict.roleStandardCodex,
    desc: dict.roleStandardDesc,
    choiceSub: `Antigravity ${dict.roleStandardAgy} · Codex ${dict.roleStandardCodex}`,
  };
}

export function getDesignDirectorMeta(mode, dict) {
  const safe = normalizeDesignDirector(mode);
  if (safe === 'codex') return { name: dict.directorCodexName, sub: dict.directorCodexSub };
  if (safe === 'antigravity') return { name: dict.directorAgyName, sub: dict.directorAgySub };
  if (safe === 'subagent') return { name: dict.directorSubagentName, sub: dict.directorSubagentSub };
  return { name: dict.directorAutoName, sub: dict.directorAutoSub };
}

export function resolveScopeRole(roleData, scope, dict, pendingPreview = null) {
  const status = roleData.status || 'ok';
  const errorMessage = roleData.errorMessage || '';
  const globalRole = ROLE_PROFILES.includes(roleData.global) ? roleData.global : 'standard';
  const envOverride = ROLE_PROFILES.includes(roleData.envOverride) ? roleData.envOverride : '';
  const isGlobal = scope === '__global__';
  const known = Array.isArray(roleData.knownProjects) ? roleData.knownProjects : [];
  const projEntry = !isGlobal ? known.find((p) => p.path === scope) : null;
  const exactOverride = !isGlobal ? roleData.projects?.[scope] || projEntry?.role || '' : '';
  const matchedPreview = !isGlobal && !projEntry && pendingPreview?.path === scope ? pendingPreview : null;

  const persistedProfile = isGlobal
    ? globalRole
    : ROLE_PROFILES.includes(projEntry?.persistedProfile)
      ? projEntry.persistedProfile
      : ROLE_PROFILES.includes(exactOverride)
        ? exactOverride
        : ROLE_PROFILES.includes(matchedPreview?.profile)
          ? matchedPreview.profile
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
    ? dict.roleGlobal
    : projEntry?.label || scope.split('/').filter(Boolean).pop() || scope;

  const persistedSource = isGlobal
    ? 'global'
    : typeof projEntry?.persistedSource === 'string' && projEntry.persistedSource
      ? projEntry.persistedSource
      : exactOverride
        ? 'project'
        : typeof matchedPreview?.source === 'string' && matchedPreview.source
          ? matchedPreview.source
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

function normalizeQuotaScopePath(rawPath) {
  const trimmed = String(rawPath || '').trim();
  if (!trimmed.startsWith('/') || trimmed === '(session default)') return '';
  return trimmed.length > 1 ? trimmed.replace(/\/+$/, '') : trimmed;
}

export function resolveQuotaBannerTarget(detail, roleData, dict) {
  if (!detail || !roleData) return null;
  const targetPath = normalizeQuotaScopePath(detail.projectPath || detail.cwd);
  const projects = roleData.projects && typeof roleData.projects === 'object' ? roleData.projects : {};
  const projectKeys = Object.keys(projects);
  const known = Array.isArray(roleData.knownProjects) ? roleData.knownProjects : [];

  if (targetPath) {
    let matchedPrefix = '';
    for (const key of projectKeys) {
      const normKey = normalizeQuotaScopePath(key);
      if (normKey && (targetPath === normKey || targetPath.startsWith(`${normKey}/`))) {
        if (normKey.length > matchedPrefix.length) matchedPrefix = key;
      }
    }
    const exactKnown = known.find((p) => normalizeQuotaScopePath(p.path) === targetPath);
    const scope = matchedPrefix || exactKnown?.path || targetPath;
    const ctx = resolveScopeRole(roleData, scope, dict);
    const label = ctx.scopeLabel || scope.split('/').filter(Boolean).pop() || scope;
    return {
      mode: 'project',
      scope,
      label,
      ctx,
      canSwitchSolo: (ctx.status || 'ok') === 'ok' && !ctx.envOverride && ctx.activeProfile !== 'solo',
      alreadySolo: ctx.activeProfile === 'solo',
    };
  }

  const ctx = resolveScopeRole(roleData, '__global__', dict);
  const hasProjectOverrides = projectKeys.length > 0;
  return {
    mode: hasProjectOverrides ? 'ambiguous' : 'global',
    scope: hasProjectOverrides ? '' : '__global__',
    label: '',
    ctx,
    canSwitchSolo: !hasProjectOverrides && (ctx.status || 'ok') === 'ok' && !ctx.envOverride && ctx.activeProfile !== 'solo',
    chooseScope: hasProjectOverrides && (ctx.status || 'ok') === 'ok' && !ctx.envOverride,
    alreadySolo: !hasProjectOverrides && ctx.activeProfile === 'solo',
  };
}

export function buildRoleScopePopoverHtml({ roleData, activeScope, dict, pendingPreview, icon, escapeHtml }) {
  const ctx = resolveScopeRole(roleData, activeScope, dict, pendingPreview);
  const known = ctx.knownProjects || [];
  const rows = [
    `<button type="button" class="popover-item${ctx.isGlobal ? ' is-picked' : ''}" data-pick-role-scope="__global__" role="menuitem">
      ${icon('globe', 15)}
      <span><span class="ellipsis">${escapeHtml(dict.roleGlobal)}</span><small class="ellipsis">${escapeHtml(getRoleMeta(ctx.globalRole, dict).name)}</small></span>
      ${ctx.isGlobal ? icon('check', 16, 2.3) : ''}
    </button>`,
  ];
  if (known.length > 0) {
    rows.push('<div class="popover-sep" role="separator"></div>');
    for (const p of known) {
      const picked = activeScope === p.path;
      const label = p.label || p.path.split('/').filter(Boolean).pop() || p.path;
      const itemCtx = resolveScopeRole(roleData, p.path, dict);
      const sub = p.role
        ? getRoleMeta(p.role, dict).name
        : String(itemCtx.persistedSource || '').startsWith('project')
          ? dict.roleInheritParent(getRoleMeta(itemCtx.persistedProfile, dict).name)
          : dict.roleInheritShort;
      rows.push(`<button type="button" class="popover-item${picked ? ' is-picked' : ''}" data-pick-role-scope="${escapeHtml(p.path)}" title="${escapeHtml(p.path)}" role="menuitem">
        ${icon('folder', 15)}
        <span><span class="ellipsis">${escapeHtml(label)}</span><small class="ellipsis">${escapeHtml(sub)}</small></span>
        ${picked ? icon('check', 16, 2.3) : ''}
      </button>`);
    }
  }
  rows.push(
    '<div class="popover-sep" role="separator"></div>',
    `<button type="button" class="popover-item is-accent" data-add-role-project role="menuitem">
      ${icon('plus', 15)}
      <span><span class="ellipsis">${escapeHtml(dict.roleAddProject)}</span></span>
    </button>`,
  );
  return rows.join('');
}

export function buildRoleCardHtml({ ctx, dict, roleScope, roleSaving, icon, escapeHtml }) {
  const meta = getRoleMeta(ctx.activeProfile, dict);
  if (ctx.status === 'disabled' || ctx.status === 'error') {
    const note = ctx.status === 'disabled' ? dict.roleDisabledHint : dict.roleErrorHint(ctx.errorMessage);
    return {
      unavailable: true,
      html: `
        <div class="between role-top-row">
          <button type="button" class="role-name" id="btn-role-menu" title="${escapeHtml(dict.roleTitle)}">
            <span class="ellipsis">${escapeHtml(meta.name)}</span>
            ${icon('down', 13, 2)}
          </button>
          ${ctx.envOverride ? `<span class="env-chip">${escapeHtml(dict.roleEnvBadge(meta.name))}</span>` : ''}
        </div>
        <p class="role-note-line">${escapeHtml(note)}</p>
      `,
    };
  }

  const swapMeta = getRoleMeta(ctx.swapTarget, dict);
  const isSolo = ctx.activeProfile === 'solo';
  const swapTitle = isSolo ? dict.roleExitSoloTitle(swapMeta.name) : dict.roleSwapTitle(swapMeta.name);
  const scopeClass = !ctx.isGlobal && ctx.projectOverride ? ' is-project' : '';

  return {
    unavailable: false,
    html: `
      <div class="between role-top-row">
        <button type="button" class="role-name" id="btn-role-menu" ${roleSaving ? 'disabled' : ''} title="${escapeHtml(meta.desc)}">
          <span class="ellipsis">${escapeHtml(meta.name)}</span>
          ${icon('down', 13, 2)}
        </button>
        <button type="button" class="scope${scopeClass}" id="btn-role-scope" ${roleSaving ? 'disabled' : ''} aria-haspopup="menu" aria-expanded="false" title="${escapeHtml(ctx.isGlobal ? dict.roleGlobal : roleScope)}">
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
        <button type="button" class="circle" id="btn-role-swap" ${roleSaving ? 'disabled' : ''} title="${escapeHtml(swapTitle)}" aria-label="${escapeHtml(swapTitle)}">
          ${icon('swap', 16)}
        </button>
        <div class="worker${isSolo ? ' is-standby' : ''}">
          <div>
            <span>Codex</span>
            <small>${escapeHtml(meta.codex)}</small>
          </div>
          <span class="worker-icon">${icon('codex', 21)}</span>
        </div>
      </div>
    `,
  };
}

export function buildRolesSheetHtml({
  ctx,
  dict,
  designDirector,
  directorSaving,
  storageAvailable,
  roleSaving,
  icon,
  escapeHtml,
}) {
  const envNotice = ctx.envOverride
    ? `<div class="env-banner">${escapeHtml(dict.roleEnvMenuNote(getRoleMeta(ctx.envOverride, dict).name))}</div>`
    : '';
  let roleSection = '';
  if (ctx.status === 'disabled' || ctx.status === 'error') {
    const note = ctx.status === 'disabled' ? dict.roleDisabledHint : dict.roleErrorHint(ctx.errorMessage);
    roleSection = `${envNotice}<p class="role-note-line">${escapeHtml(note)}</p>`;
  } else {
    const choices = ROLE_PROFILES.map((profile) => {
      const meta = getRoleMeta(profile, dict);
      const selected = ctx.persistedProfile === profile && (ctx.isGlobal || Boolean(ctx.projectOverride));
      return `<button type="button" class="choice${selected ? ' picked' : ''}" data-pick-role="${profile}" ${roleSaving ? 'disabled' : ''} aria-pressed="${selected}">
        <span>${escapeHtml(meta.name)}<small>${escapeHtml(meta.choiceSub)}</small></span>
        ${selected ? icon('check', 18, 2.3) : ''}
      </button>`;
    }).join('');
    roleSection = `
      ${envNotice}
      <div class="between scope-label">
        <span>${escapeHtml(dict.presetsScope)}</span>
        <div class="flex" style="gap:6px;">
          <button type="button" class="soft" id="btn-sheet-role-scope" aria-haspopup="menu" aria-expanded="false">
            ${icon(ctx.isGlobal ? 'globe' : 'folder', 14)}
            <span class="ellipsis">${escapeHtml(ctx.scopeLabel)}</span>
            ${icon('down', 12)}
          </button>
          <button type="button" class="circle" id="btn-role-add-project" data-add-role-project title="${escapeHtml(dict.roleAddProject)}" aria-label="${escapeHtml(dict.roleAddProject)}">
            ${icon('plus', 15)}
          </button>
        </div>
      </div>
      ${choices}
      ${
        !ctx.isGlobal && ctx.projectOverride
          ? `<button type="button" class="link" id="btn-role-clear-project">${escapeHtml(dict.roleClearProject)}</button>`
          : ''
      }
      <p class="note">${escapeHtml(dict.roleNextTaskHint)}</p>
    `;
  }

  const activeDirector = normalizeDesignDirector(designDirector);
  const directorOptions = DESIGN_DIRECTOR_MODES.map((mode) => {
    const meta = getDesignDirectorMeta(mode, dict);
    const picked = activeDirector === mode;
    return `<button type="button" class="director-opt${picked ? ' picked' : ''}" data-pick-director="${mode}" ${directorSaving || !storageAvailable ? 'disabled' : ''} aria-pressed="${picked}">
      <span class="director-opt-text">
        <strong>${escapeHtml(meta.name)}</strong>
        <small>${escapeHtml(meta.sub)}</small>
      </span>
      ${picked ? icon('check', 15, 2.3) : ''}
    </button>`;
  }).join('');

  const soloConflictNote =
    ctx.activeProfile === 'solo' && activeDirector === 'codex'
      ? `<p class="director-warn">${escapeHtml(dict.directorSoloFallbackHint)}</p>`
      : '';
  const directorNote = !storageAvailable
    ? `<p class="role-note-line sheet-foot-note">${escapeHtml(dict.directorDisabledHint)}</p>`
    : `<p class="note sheet-foot-note">${escapeHtml(dict.directorHint)}</p>`;

  return `
    ${roleSection}
    <div class="sheet-divider"></div>
    <div class="director-head">
      <span class="director-title">${escapeHtml(dict.directorTitle)}</span>
      <span class="director-tag">${escapeHtml(dict.directorTag)}</span>
    </div>
    <div class="director-grid">${directorOptions}</div>
    ${soloConflictNote}
    ${directorNote}
  `;
}
