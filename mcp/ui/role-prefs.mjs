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
    roleSoloName: 'AGY Solo',
    roleSoloAgy: 'Full stack',
    roleSoloCodex: 'Standby',
    roleSoloDesc: 'Antigravity runs full-stack with fresh subagent planning & review; zero Codex calls',
    roleSoloChoiceSub: 'Antigravity full stack · Subagent blind plan & review (no Codex)',
    roleExitSoloTitle: (target) => `Exit Solo and switch back to ${target}`,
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
    roleSoloName: 'AGY Solo',
    roleSoloAgy: '全栈实现',
    roleSoloCodex: '待命',
    roleSoloDesc: 'Antigravity 全栈实现并由干净子代理负责双盲规划与终审，零调 Codex',
    roleSoloChoiceSub: 'Antigravity 全栈 · 子代理双盲规划与终审（零调 Codex）',
    roleExitSoloTitle: (target) => `退出 Solo 并切回「${target}」`,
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
      choiceSub: `Antigravity ${dict.roleSupervisorAgy} · Codex ${dict.roleSupervisorCodex}`,
    };
  }
  if (profile === 'codex-lead') {
    return {
      name: dict.roleCodexLeadName,
      agy: dict.roleCodexLeadAgy,
      codex: dict.roleCodexLeadCodex,
      desc: dict.roleCodexLeadDesc,
      choiceSub: `Antigravity ${dict.roleCodexLeadAgy} · Codex ${dict.roleCodexLeadCodex}`,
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
