const crypto = require('crypto');
const { sendBotSecurityCommand } = require('./botCommandService');

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingRunScripts = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingAgentStarts = new Map();

const DEFAULT_RUN_TIMEOUT_MS = 600_000;
const DEFAULT_AGENT_START_TIMEOUT_MS = 45_000;

function tryResolveRunScriptPending(msg) {
  if (!msg?.id) return false;

  const runPending = pendingRunScripts.get(msg.id);
  if (runPending) {
    if (msg.t === 'scriptDone') {
      clearTimeout(runPending.timer);
      pendingRunScripts.delete(msg.id);
      runPending.resolve(msg.d ?? { ok: true });
      return true;
    }
    if (msg.t === 'error') {
      clearTimeout(runPending.timer);
      pendingRunScripts.delete(msg.id);
      const err = new Error(msg.d || 'Script failed');
      err.status = 400;
      runPending.reject(err);
      return true;
    }
  }

  const agentPending = pendingAgentStarts.get(msg.id);
  if (agentPending) {
    if (msg.t === 'agentStarted' || msg.t === 'browseAgentStarted' || msg.t === 'consoleAgentStarted') {
      clearTimeout(agentPending.timer);
      pendingAgentStarts.delete(msg.id);
      agentPending.resolve(msg.d ?? { ok: true });
      return true;
    }
    if (msg.t === 'error') {
      clearTimeout(agentPending.timer);
      pendingAgentStarts.delete(msg.id);
      const err = new Error(msg.d || 'Could not start agent');
      err.status = 400;
      agentPending.reject(err);
      return true;
    }
  }

  return false;
}

function requestRunScript(key, botWs, options) {
  const scriptUrl = String(options?.scriptUrl ?? '').trim();
  if (!scriptUrl) {
    return Promise.reject(Object.assign(new Error('scriptUrl is required'), { status: 400 }));
  }

  const timeoutMs =
    Number(options?.timeoutMs) >= 0 ? Number(options.timeoutMs) : DEFAULT_RUN_TIMEOUT_MS;
  const waitMs =
    Number(options?.waitTimeoutMs) > 0 ? Number(options.waitTimeoutMs) : timeoutMs + 120_000;

  return new Promise((resolve, reject) => {
    const id =
      typeof options?.id === 'string' && options.id.trim()
        ? options.id.trim()
        : crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingRunScripts.delete(id);
      const err = new Error('Script run timed out waiting for completion');
      err.status = 504;
      reject(err);
    }, waitMs);

    pendingRunScripts.set(id, { resolve, reject, timer });

    const d = {
      timeoutMs,
      busyKey: options?.busyKey ? String(options.busyKey).trim() : 'script',
      signalExit: options?.signalExit !== false,
    };
    if (options?.env && typeof options.env === 'object') {
      d.env = options.env;
    }

    try {
      sendBotSecurityCommand(key, botWs, { t: 'runScript', id, scriptUrl, d });
    } catch (err) {
      clearTimeout(timer);
      pendingRunScripts.delete(id);
      reject(err);
    }
  });
}

function requestStartAgent(key, botWs, options) {
  const scriptUrl = String(options?.scriptUrl ?? '').trim();
  const agent = String(options?.agent ?? '').trim();
  if (!scriptUrl || !agent) {
    return Promise.reject(Object.assign(new Error('scriptUrl and agent are required'), { status: 400 }));
  }

  const waitMs =
    Number(options?.waitTimeoutMs) > 0 ? Number(options.waitTimeoutMs) : DEFAULT_AGENT_START_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingAgentStarts.delete(id);
      const err = new Error('Agent did not start in time');
      err.status = 504;
      reject(err);
    }, waitMs);

    pendingAgentStarts.set(id, { resolve, reject, timer });

    const d = {
      agent,
      restartMs: options?.restartMs,
      busyStarting: options?.busyStarting,
    };
    if (options?.env && typeof options.env === 'object') {
      d.env = options.env;
    }

    try {
      sendBotSecurityCommand(key, botWs, { t: 'startAgent', id, scriptUrl, d });
    } catch (err) {
      clearTimeout(timer);
      pendingAgentStarts.delete(id);
      reject(err);
    }
  });
}

function requestStopAgent(key, botWs, agent, noRestart = false) {
  const name = String(agent ?? '').trim();
  if (!name) {
    return Promise.reject(Object.assign(new Error('agent is required'), { status: 400 }));
  }
  sendBotSecurityCommand(key, botWs, {
    t: 'stopAgent',
    d: { agent: name, noRestart: Boolean(noRestart) },
  });
}

module.exports = {
  tryResolveRunScriptPending,
  requestRunScript,
  requestStartAgent,
  requestStopAgent,
};
