#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addProjectPresetOnDisk,
  clearFinishedRuns,
  clearProjectRoleOnDisk,
  getPresetsSnapshot,
  getRoleSnapshot,
  getRunDetail,
  listRuns,
  patchStageFieldOnDisk,
  PRESET_STAGES,
  removeProjectPresetOnDisk,
  resetGlobalPresetsOnDisk,
  resolveStateDir,
  roleEnvOverride,
  ROLE_PROFILES,
  saveGlobalPresetsOnDisk,
  setRoleOnDisk,
  stopRun,
  swapRoleOnDisk,
  UI_PREF_VALUES,
  upsertProjectPresetOnDisk,
  writePresets,
  writeUiPrefs,
} from './store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_INFO = {
  name: 'codex-worker-monitor',
  version: '0.1.0',
};

const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);
const DEFAULT_PROTOCOL_VERSION = '2025-11-25';

const APP_URI = 'ui://codex-monitor/app.html';
const APP_MIME = 'text/html;profile=mcp-app';
const DEFAULT_APP_HTML_PATH = path.join(__dirname, 'app.html');

function resolveAppHtmlPath(env = process.env) {
  const override = String(env.CODEX_MONITOR_APP_HTML || '').trim();
  return override ? path.resolve(override) : DEFAULT_APP_HTML_PATH;
}

function buildToolsList() {
  return [
    {
      name: 'open_codex_monitor',
      title: 'Codex Monitor',
      description:
        'Open the Codex Worker monitor side panel showing live and recent local Codex CLI runs.',
      inputSchema: {
        type: 'object',
        properties: {
          cwd: { type: 'string', description: 'Directory for effective role lookup.' },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 200,
            description: 'Maximum number of recent runs to include (default: 40).',
          },
        },
        additionalProperties: false,
      },
      _meta: {
        ui: {
          resourceUri: APP_URI,
        },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: 'Codex Monitor' },
            { type: 'global', title: 'Codex Monitor' },
          ],
        },
      },
    },
    {
      name: 'codex_monitor_list_runs',
      title: 'List Codex runs',
      description: 'Return live and recent Codex Worker runs for the monitor UI.',
      inputSchema: {
        type: 'object',
        properties: {
          cwd: { type: 'string', description: 'Directory for effective role lookup.' },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 200,
          },
        },
        additionalProperties: false,
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    {
      name: 'codex_monitor_get_run',
      title: 'Get Codex run detail',
      description: 'Return activity timeline, touched files, log tail, and report for one run.',
      inputSchema: {
        type: 'object',
        properties: {
          runId: {
            type: 'string',
            minLength: 1,
            maxLength: 128,
          },
        },
        required: ['runId'],
        additionalProperties: false,
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    {
      name: 'codex_monitor_clear_history',
      title: 'Clear finished Codex runs',
      description: 'Remove finished run metadata entries while keeping active runs untouched.',
      inputSchema: {
        type: 'object',
        properties: {
          runIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional list of confirmed finished runIds to clear.',
          },
        },
        additionalProperties: false,
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    {
      name: 'codex_monitor_set_prefs',
      title: 'Update Codex Monitor UI preferences',
      description: 'Persist the display locale or default design director, or both.',
      inputSchema: {
        type: 'object',
        properties: Object.fromEntries(Object.entries(UI_PREF_VALUES).map(
          ([key, values]) => [key, { type: 'string', enum: values }],
        )),
        minProperties: 1,
        additionalProperties: false,
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    {
      name: 'codex_monitor_get_role',
      title: 'Get Codex Worker role',
      description: 'Read the role settings and effective role for an optional working directory.',
      inputSchema: {
        type: 'object',
        properties: { cwd: { type: 'string' } },
        additionalProperties: false,
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'codex_monitor_set_role',
      title: 'Update Codex Worker role',
      description: 'Set or swap a role, or clear a project override.',
      inputSchema: {
        type: 'object',
        properties: {
          scope: { enum: ['global', 'project'] },
          projectPath: { type: 'string', pattern: '^/' },
          profile: { enum: ROLE_PROFILES },
          swap: { const: true },
          clearProject: { const: true },
          expectedRevision: { type: 'integer', minimum: 0 },
        },
        required: ['scope'],
        oneOf: [{ required: ['profile'] }, { required: ['swap'] }, { required: ['clearProject'] }],
        if: { properties: { scope: { const: 'project' } } },
        then: { required: ['projectPath'] },
        else: { not: { anyOf: [{ required: ['projectPath'] }, { required: ['clearProject'] }] } },
        additionalProperties: false,
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'codex_monitor_get_presets',
      title: 'Get Codex model and effort presets',
      description: 'Read global and per-project model/effort stage presets for the monitor UI.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    {
      name: 'codex_monitor_save_presets',
      title: 'Save Codex model and effort presets',
      description: 'Patch one preset field, save or reset global presets, add a missing project, upsert or remove one project, or replace all presets.',
      inputSchema: {
        type: 'object',
        properties: {
          global: { type: 'object' },
          projects: { type: 'object' },
          resetGlobal: { const: true },
          patchField: {
            type: 'object',
            properties: {
              scope: { enum: ['global', 'project'] },
              projectPath: { type: 'string', minLength: 1 },
              label: { type: 'string' },
              stage: { enum: PRESET_STAGES },
              field: { enum: ['model', 'effort'] },
              value: { type: 'string' },
            },
            required: ['scope', 'stage', 'field', 'value'],
            oneOf: [
              { properties: { scope: { const: 'global' } }, not: { required: ['projectPath'] } },
              { properties: { scope: { const: 'project' } }, required: ['projectPath'] },
            ],
            additionalProperties: false,
          },
          addProject: {
            type: 'object',
            properties: {
              path: { type: 'string', minLength: 1 },
              label: { type: 'string' },
            },
            required: ['path'],
            additionalProperties: false,
          },
          upsertProject: {
            type: 'object',
            properties: {
              path: { type: 'string', minLength: 1 },
              label: { type: 'string' },
              stages: { type: 'object' },
            },
            required: ['path'],
            additionalProperties: false,
          },
          removeProject: { type: 'string', minLength: 1 },
        },
        oneOf: [
          { required: ['resetGlobal'], maxProperties: 1 },
          { required: ['patchField'], maxProperties: 1 },
          { required: ['addProject'], maxProperties: 1 },
          { required: ['upsertProject'], maxProperties: 1 },
          { required: ['removeProject'], maxProperties: 1 },
          { required: ['global'], maxProperties: 1 },
          { required: ['global', 'projects'], maxProperties: 2 },
        ],
        additionalProperties: false,
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    {
      name: 'codex_monitor_stop_run',
      title: 'Stop a running Codex task',
      description: 'Safely send SIGTERM to a verified running run_codex.sh wrapper process.',
      inputSchema: {
        type: 'object',
        properties: {
          runId: {
            type: 'string',
            minLength: 1,
            maxLength: 128,
          },
        },
        required: ['runId'],
        additionalProperties: false,
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
  ];
}

function buildResourcesList() {
  return [
    {
      uri: APP_URI,
      name: 'Codex Worker Monitor',
      description: 'Interactive side-pane monitor for local Codex Worker runs.',
      mimeType: APP_MIME,
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
  ];
}

function savePresets(stateDir, args, env) {
  const keys = Object.keys(args);
  if (keys.length === 2 && Object.hasOwn(args, 'global') && Object.hasOwn(args, 'projects')) {
    return writePresets(stateDir, args, env);
  }
  if (keys.length !== 1) throw new Error('Specify exactly one presets operation');

  switch (keys[0]) {
    case 'resetGlobal':
      if (args.resetGlobal !== true) throw new Error('resetGlobal must be true');
      return resetGlobalPresetsOnDisk(stateDir, env);
    case 'global':
      return saveGlobalPresetsOnDisk(stateDir, args.global, env);
    case 'patchField': {
      const patch = args.patchField;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) ||
          Object.keys(patch).some((key) => !['scope', 'projectPath', 'label', 'stage', 'field', 'value'].includes(key)) ||
          (Object.hasOwn(patch, 'label') && typeof patch.label !== 'string')) {
        throw new Error('Invalid patchField object');
      }
      if (patch.scope === 'project' && typeof patch.projectPath !== 'string') {
        throw new Error('Project patchField requires a projectPath');
      }
      if (patch.scope === 'global' && Object.hasOwn(patch, 'projectPath')) {
        throw new Error('Global patchField cannot include a projectPath');
      }
      return patchStageFieldOnDisk(stateDir, patch, env);
    }
    case 'addProject': {
      const entry = args.addProject;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
          Object.keys(entry).some((key) => !['path', 'label'].includes(key)) ||
          !Object.hasOwn(entry, 'path') || typeof entry.path !== 'string' || entry.path.length === 0 ||
          (Object.hasOwn(entry, 'label') && typeof entry.label !== 'string')) {
        throw new Error('addProject requires a non-empty path and accepts an optional label');
      }
      return addProjectPresetOnDisk(stateDir, entry.path, entry.label, env);
    }
    case 'upsertProject': {
      const entry = args.upsertProject;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
          Object.keys(entry).some((key) => !['path', 'label', 'stages'].includes(key)) ||
          typeof entry.path !== 'string' ||
          (entry.label !== undefined && typeof entry.label !== 'string')) {
        throw new Error('upsertProject requires a path and accepts optional label and stages');
      }
      return upsertProjectPresetOnDisk(stateDir, entry.path, entry, env);
    }
    case 'removeProject':
      if (typeof args.removeProject !== 'string') throw new Error('removeProject must be a path');
      return removeProjectPresetOnDisk(stateDir, args.removeProject, env);
    default:
      throw new Error('Invalid presets operation');
  }
}

function saveRole(stateDir, args, env) {
  roleEnvOverride(env);
  const actions = ['profile', 'swap', 'clearProject'].filter((key) => Object.hasOwn(args, key));
  if (actions.length !== 1 || Object.keys(args).some((key) =>
    !['scope', 'projectPath', 'expectedRevision', ...actions].includes(key))) {
    throw new Error('Specify exactly one role operation');
  }
  if (actions[0] === 'profile') return setRoleOnDisk(stateDir, args, env);
  if (args[actions[0]] !== true) throw new Error(`${actions[0]} must be true`);
  return actions[0] === 'swap'
    ? swapRoleOnDisk(stateDir, args, env)
    : clearProjectRoleOnDisk(stateDir, args, env);
}

function formatSummaryLine(snapshot) {
  const { counts } = snapshot;
  if (counts.total === 0) {
    return 'Codex Monitor ready — no runs recorded yet.';
  }
  const parts = [];
  if (counts.running > 0) parts.push(`${counts.running} running`);
  if (counts.ok > 0) parts.push(`${counts.ok} completed`);
  if (counts.failed > 0) parts.push(`${counts.failed} failed`);
  if (counts.other > 0) parts.push(`${counts.other} other`);
  return `Codex Monitor: ${parts.join(', ')} (${counts.total} total).`;
}

export function handleRequest(request, env = process.env) {
  if (!request || typeof request !== 'object') {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request' },
    };
  }

  const { id, method, params = {} } = request;
  const isNotification = id === undefined;

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return null;
  }

  if (isNotification) {
    return null;
  }

  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

  try {
    if (method === 'initialize') {
      const requestedVersion =
        typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      const negotiatedVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
        ? requestedVersion
        : DEFAULT_PROTOCOL_VERSION;
      return ok({
        protocolVersion: negotiatedVersion,
        capabilities: {
          tools: {},
          resources: {},
        },
        serverInfo: SERVER_INFO,
      });
    }

    if (method === 'ping') {
      return ok({});
    }

    if (method === 'tools/list') {
      return ok({ tools: buildToolsList() });
    }

    if (method === 'resources/list') {
      return ok({ resources: buildResourcesList() });
    }

    if (method === 'resources/read') {
      const uri = params && typeof params.uri === 'string' ? params.uri : '';
      if (uri !== APP_URI) {
        return fail(-32002, `Unknown resource URI: ${uri}`);
      }
      const htmlPath = resolveAppHtmlPath(env);
      if (!fs.existsSync(htmlPath)) {
        return fail(-32603, `Monitor UI bundle not found at ${htmlPath}`);
      }
      const html = fs.readFileSync(htmlPath, 'utf8');
      return ok({
        contents: [
          {
            uri: APP_URI,
            mimeType: APP_MIME,
            text: html,
            _meta: {
              ui: {
                prefersBorder: false,
              },
            },
          },
        ],
      });
    }

    if (method === 'tools/call') {
      const name = params && typeof params.name === 'string' ? params.name : '';
      const args =
        params && params.arguments && typeof params.arguments === 'object'
          ? params.arguments
          : {};
      const stateDir = resolveStateDir(env);

      if (name === 'open_codex_monitor' || name === 'codex_monitor_list_runs') {
        const snapshot = listRuns(stateDir, { limit: args.limit, cwd: args.cwd }, env);
        return ok({
          content: [{ type: 'text', text: formatSummaryLine(snapshot) }],
          structuredContent: snapshot,
        });
      }

      if (name === 'codex_monitor_get_run') {
        const runId = typeof args.runId === 'string' ? args.runId : '';
        const detail = getRunDetail(stateDir, runId);
        if (!detail) {
          return ok({
            isError: true,
            content: [{ type: 'text', text: `Run not found: ${runId}` }],
            structuredContent: { error: 'not_found', runId },
          });
        }
        return ok({
          content: [
            {
              type: 'text',
              text: `${detail.title} [${detail.status}] (${detail.model || 'default'})`,
            },
          ],
          structuredContent: detail,
        });
      }

      if (name === 'codex_monitor_clear_history') {
        if (args.runIds !== undefined && !Array.isArray(args.runIds)) {
          return ok({
            isError: true,
            content: [{ type: 'text', text: 'Invalid runIds parameter: expected an array of run IDs.' }],
            structuredContent: { error: 'invalid_run_ids' },
          });
        }
        const cleared = clearFinishedRuns(
          stateDir,
          Array.isArray(args.runIds) ? { runIds: args.runIds } : undefined,
        );
        const snapshot = listRuns(stateDir, {}, env);
        return ok({
          content: [
            {
              type: 'text',
              text: `Cleared ${cleared.removed} finished run(s); ${cleared.kept} kept.`,
            },
          ],
          structuredContent: { ...cleared, snapshot },
        });
      }

      if (name === 'codex_monitor_set_prefs') {
        try {
          const prefs = writeUiPrefs(stateDir, args);
          return ok({
            content: [{ type: 'text', text: 'Updated monitor preferences.' }],
            structuredContent: { prefs },
          });
        } catch (err) {
          const message = err.code ? 'Check that the preferences folder is writable.' : err.message;
          return ok({
            isError: true,
            content: [{ type: 'text', text: `Could not save monitor preferences. ${message}` }],
            structuredContent: { error: 'invalid_prefs' },
          });
        }
      }

      if (name === 'codex_monitor_get_role' || name === 'codex_monitor_set_role') {
        try {
          if (name === 'codex_monitor_get_role') {
            if (Object.keys(args).some((key) => key !== 'cwd' || typeof args.cwd !== 'string')) {
              throw new Error('Expected an optional cwd string');
            }
            const role = getRoleSnapshot(stateDir, args, env);
            if (role.status === 'error') {
              return ok({
                isError: true,
                content: [{ type: 'text', text: role.errorMessage }],
                structuredContent: role,
              });
            }
            return ok({
              content: [{ type: 'text', text: `Role: ${role.effective.profile} (${role.effective.source})` }],
              structuredContent: role,
            });
          }
          const saved = saveRole(stateDir, args, env);
          const role = getRoleSnapshot(stateDir, { cwd: args.projectPath }, env);
          if (saved.conflict) {
            return ok({
              isError: true,
              content: [{ type: 'text', text: 'Role settings changed. Review the latest revision and retry.' }],
              structuredContent: { conflict: true, currentRevision: role.revision, role },
            });
          }
          return ok({
            content: [{ type: 'text', text: 'Saved Codex Worker role settings.' }],
            structuredContent: { conflict: false, changed: true, role },
          });
        } catch (err) {
          return ok({
            isError: true,
            content: [{ type: 'text', text: err.message }],
            structuredContent: { error: 'invalid_role', message: err.message },
          });
        }
      }

      if (name === 'codex_monitor_get_presets') {
        const presetData = getPresetsSnapshot(stateDir, env);
        return ok({
          content: [{ type: 'text', text: `Loaded presets (${Object.keys(presetData.presets.projects).length} project override(s)).` }],
          structuredContent: presetData,
        });
      }

      if (name === 'codex_monitor_save_presets') {
        try {
          savePresets(stateDir, args, env);
          const presetData = getPresetsSnapshot(stateDir, env);
          return ok({
            content: [{ type: 'text', text: args.resetGlobal === true ? 'Reset global presets.' : 'Saved Codex Worker presets.' }],
            structuredContent: presetData,
          });
        } catch (err) {
          return ok({
            isError: true,
            content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
            structuredContent: { error: 'invalid_presets', message: err instanceof Error ? err.message : String(err) },
          });
        }
      }

      if (name === 'codex_monitor_stop_run') {
        const runId = typeof args.runId === 'string' ? args.runId : '';
        const res = stopRun(stateDir, runId);
        const snapshot = listRuns(stateDir, {}, env);
        if (!res.stopped) {
          return ok({
            isError: true,
            content: [{ type: 'text', text: `Could not stop run (${res.reason}).` }],
            structuredContent: { ...res, snapshot },
          });
        }
        return ok({
          content: [{ type: 'text', text: `Sent SIGTERM to run ${runId} (pid ${res.pid}).` }],
          structuredContent: { ...res, snapshot },
        });
      }

      return fail(-32601, `Unknown tool: ${name}`);
    }

    return fail(-32601, `Method not found: ${method}`);
  } catch (err) {
    return fail(-32603, err instanceof Error ? err.message : String(err));
  }
}

function startStdioServer() {
  let buffer = Buffer.alloc(0);
  let framingMode = null; // 'lsp' | 'ndjson'

  function writeMessage(message) {
    const json = JSON.stringify(message);
    if (framingMode === 'lsp') {
      const bytes = Buffer.byteLength(json, 'utf8');
      process.stdout.write(`Content-Length: ${bytes}\r\n\r\n${json}`);
    } else {
      process.stdout.write(`${json}\n`);
    }
  }

  function dispatchRawJson(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      writeMessage({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' },
      });
      return;
    }
    const response = handleRequest(parsed, process.env);
    if (response) {
      writeMessage(response);
    }
  }

  function drainBuffer() {
    while (buffer.length > 0) {
      if (!framingMode) {
        const preview = buffer.slice(0, 64).toString('utf8');
        if (/^\s*Content-Length:/i.test(preview)) {
          framingMode = 'lsp';
        } else if (/^\s*[\[{]/.test(preview)) {
          framingMode = 'ndjson';
        } else if (preview.includes('\n')) {
          framingMode = 'ndjson';
        } else {
          return;
        }
      }

      if (framingMode === 'lsp') {
        const sepIdx = buffer.indexOf('\r\n\r\n');
        if (sepIdx === -1) return;
        const headerText = buffer.slice(0, sepIdx).toString('utf8');
        const match = /Content-Length:\s*(\d+)/i.exec(headerText);
        if (!match) {
          buffer = buffer.slice(sepIdx + 4);
          continue;
        }
        const length = Number.parseInt(match[1], 10);
        const total = sepIdx + 4 + length;
        if (buffer.length < total) return;
        const payload = buffer.slice(sepIdx + 4, total).toString('utf8');
        buffer = buffer.slice(total);
        dispatchRawJson(payload);
      } else {
        const nlIdx = buffer.indexOf(0x0a);
        if (nlIdx === -1) return;
        const line = buffer.slice(0, nlIdx).toString('utf8');
        buffer = buffer.slice(nlIdx + 1);
        dispatchRawJson(line);
      }
    }
  }

  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    drainBuffer();
  });

  process.stdin.on('end', () => {
    if (framingMode !== 'lsp' && buffer.length > 0) {
      dispatchRawJson(buffer.toString('utf8'));
      buffer = Buffer.alloc(0);
    }
  });
}

function isMainEntry() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return path.resolve(process.argv[1]) === __filename;
  }
}

if (isMainEntry()) {
  startStdioServer();
}
