var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/unenv/dist/runtime/_internal/utils.mjs
// @__NO_SIDE_EFFECTS__
function createNotImplementedError(name) {
  return new Error(`[unenv] ${name} is not implemented yet!`);
}
__name(createNotImplementedError, "createNotImplementedError");
// @__NO_SIDE_EFFECTS__
function notImplemented(name) {
  const fn = /* @__PURE__ */ __name(() => {
    throw /* @__PURE__ */ createNotImplementedError(name);
  }, "fn");
  return Object.assign(fn, { __unenv__: true });
}
__name(notImplemented, "notImplemented");
// @__NO_SIDE_EFFECTS__
function notImplementedClass(name) {
  return class {
    __unenv__ = true;
    constructor() {
      throw new Error(`[unenv] ${name} is not implemented yet!`);
    }
  };
}
__name(notImplementedClass, "notImplementedClass");

// node_modules/unenv/dist/runtime/node/internal/perf_hooks/performance.mjs
var _timeOrigin = globalThis.performance?.timeOrigin ?? Date.now();
var _performanceNow = globalThis.performance?.now ? globalThis.performance.now.bind(globalThis.performance) : () => Date.now() - _timeOrigin;
var nodeTiming = {
  name: "node",
  entryType: "node",
  startTime: 0,
  duration: 0,
  nodeStart: 0,
  v8Start: 0,
  bootstrapComplete: 0,
  environment: 0,
  loopStart: 0,
  loopExit: 0,
  idleTime: 0,
  uvMetricsInfo: {
    loopCount: 0,
    events: 0,
    eventsWaiting: 0
  },
  detail: void 0,
  toJSON() {
    return this;
  }
};
var PerformanceEntry = class {
  static {
    __name(this, "PerformanceEntry");
  }
  __unenv__ = true;
  detail;
  entryType = "event";
  name;
  startTime;
  constructor(name, options) {
    this.name = name;
    this.startTime = options?.startTime || _performanceNow();
    this.detail = options?.detail;
  }
  get duration() {
    return _performanceNow() - this.startTime;
  }
  toJSON() {
    return {
      name: this.name,
      entryType: this.entryType,
      startTime: this.startTime,
      duration: this.duration,
      detail: this.detail
    };
  }
};
var PerformanceMark = class PerformanceMark2 extends PerformanceEntry {
  static {
    __name(this, "PerformanceMark");
  }
  entryType = "mark";
  constructor() {
    super(...arguments);
  }
  get duration() {
    return 0;
  }
};
var PerformanceMeasure = class extends PerformanceEntry {
  static {
    __name(this, "PerformanceMeasure");
  }
  entryType = "measure";
};
var PerformanceResourceTiming = class extends PerformanceEntry {
  static {
    __name(this, "PerformanceResourceTiming");
  }
  entryType = "resource";
  serverTiming = [];
  connectEnd = 0;
  connectStart = 0;
  decodedBodySize = 0;
  domainLookupEnd = 0;
  domainLookupStart = 0;
  encodedBodySize = 0;
  fetchStart = 0;
  initiatorType = "";
  name = "";
  nextHopProtocol = "";
  redirectEnd = 0;
  redirectStart = 0;
  requestStart = 0;
  responseEnd = 0;
  responseStart = 0;
  secureConnectionStart = 0;
  startTime = 0;
  transferSize = 0;
  workerStart = 0;
  responseStatus = 0;
};
var PerformanceObserverEntryList = class {
  static {
    __name(this, "PerformanceObserverEntryList");
  }
  __unenv__ = true;
  getEntries() {
    return [];
  }
  getEntriesByName(_name, _type) {
    return [];
  }
  getEntriesByType(type) {
    return [];
  }
};
var Performance = class {
  static {
    __name(this, "Performance");
  }
  __unenv__ = true;
  timeOrigin = _timeOrigin;
  eventCounts = /* @__PURE__ */ new Map();
  _entries = [];
  _resourceTimingBufferSize = 0;
  navigation = void 0;
  timing = void 0;
  timerify(_fn, _options) {
    throw createNotImplementedError("Performance.timerify");
  }
  get nodeTiming() {
    return nodeTiming;
  }
  eventLoopUtilization() {
    return {};
  }
  markResourceTiming() {
    return new PerformanceResourceTiming("");
  }
  onresourcetimingbufferfull = null;
  now() {
    if (this.timeOrigin === _timeOrigin) {
      return _performanceNow();
    }
    return Date.now() - this.timeOrigin;
  }
  clearMarks(markName) {
    this._entries = markName ? this._entries.filter((e) => e.name !== markName) : this._entries.filter((e) => e.entryType !== "mark");
  }
  clearMeasures(measureName) {
    this._entries = measureName ? this._entries.filter((e) => e.name !== measureName) : this._entries.filter((e) => e.entryType !== "measure");
  }
  clearResourceTimings() {
    this._entries = this._entries.filter((e) => e.entryType !== "resource" || e.entryType !== "navigation");
  }
  getEntries() {
    return this._entries;
  }
  getEntriesByName(name, type) {
    return this._entries.filter((e) => e.name === name && (!type || e.entryType === type));
  }
  getEntriesByType(type) {
    return this._entries.filter((e) => e.entryType === type);
  }
  mark(name, options) {
    const entry = new PerformanceMark(name, options);
    this._entries.push(entry);
    return entry;
  }
  measure(measureName, startOrMeasureOptions, endMark) {
    let start;
    let end;
    if (typeof startOrMeasureOptions === "string") {
      start = this.getEntriesByName(startOrMeasureOptions, "mark")[0]?.startTime;
      end = this.getEntriesByName(endMark, "mark")[0]?.startTime;
    } else {
      start = Number.parseFloat(startOrMeasureOptions?.start) || this.now();
      end = Number.parseFloat(startOrMeasureOptions?.end) || this.now();
    }
    const entry = new PerformanceMeasure(measureName, {
      startTime: start,
      detail: {
        start,
        end
      }
    });
    this._entries.push(entry);
    return entry;
  }
  setResourceTimingBufferSize(maxSize) {
    this._resourceTimingBufferSize = maxSize;
  }
  addEventListener(type, listener, options) {
    throw createNotImplementedError("Performance.addEventListener");
  }
  removeEventListener(type, listener, options) {
    throw createNotImplementedError("Performance.removeEventListener");
  }
  dispatchEvent(event) {
    throw createNotImplementedError("Performance.dispatchEvent");
  }
  toJSON() {
    return this;
  }
};
var PerformanceObserver = class {
  static {
    __name(this, "PerformanceObserver");
  }
  __unenv__ = true;
  static supportedEntryTypes = [];
  _callback = null;
  constructor(callback) {
    this._callback = callback;
  }
  takeRecords() {
    return [];
  }
  disconnect() {
    throw createNotImplementedError("PerformanceObserver.disconnect");
  }
  observe(options) {
    throw createNotImplementedError("PerformanceObserver.observe");
  }
  bind(fn) {
    return fn;
  }
  runInAsyncScope(fn, thisArg, ...args) {
    return fn.call(thisArg, ...args);
  }
  asyncId() {
    return 0;
  }
  triggerAsyncId() {
    return 0;
  }
  emitDestroy() {
    return this;
  }
};
var performance = globalThis.performance && "addEventListener" in globalThis.performance ? globalThis.performance : new Performance();

// node_modules/@cloudflare/unenv-preset/dist/runtime/polyfill/performance.mjs
if (!("__unenv__" in performance)) {
  const proto = Performance.prototype;
  for (const key of Object.getOwnPropertyNames(proto)) {
    if (key !== "constructor" && !(key in performance)) {
      const desc = Object.getOwnPropertyDescriptor(proto, key);
      if (desc) {
        Object.defineProperty(performance, key, desc);
      }
    }
  }
}
globalThis.performance = performance;
globalThis.Performance = Performance;
globalThis.PerformanceEntry = PerformanceEntry;
globalThis.PerformanceMark = PerformanceMark;
globalThis.PerformanceMeasure = PerformanceMeasure;
globalThis.PerformanceObserver = PerformanceObserver;
globalThis.PerformanceObserverEntryList = PerformanceObserverEntryList;
globalThis.PerformanceResourceTiming = PerformanceResourceTiming;

// node_modules/unenv/dist/runtime/node/console.mjs
import { Writable } from "node:stream";

// node_modules/unenv/dist/runtime/mock/noop.mjs
var noop_default = Object.assign(() => {
}, { __unenv__: true });

// node_modules/unenv/dist/runtime/node/console.mjs
var _console = globalThis.console;
var _ignoreErrors = true;
var _stderr = new Writable();
var _stdout = new Writable();
var log = _console?.log ?? noop_default;
var info = _console?.info ?? log;
var trace = _console?.trace ?? info;
var debug = _console?.debug ?? log;
var table = _console?.table ?? log;
var error = _console?.error ?? log;
var warn = _console?.warn ?? error;
var createTask = _console?.createTask ?? /* @__PURE__ */ notImplemented("console.createTask");
var clear = _console?.clear ?? noop_default;
var count = _console?.count ?? noop_default;
var countReset = _console?.countReset ?? noop_default;
var dir = _console?.dir ?? noop_default;
var dirxml = _console?.dirxml ?? noop_default;
var group = _console?.group ?? noop_default;
var groupEnd = _console?.groupEnd ?? noop_default;
var groupCollapsed = _console?.groupCollapsed ?? noop_default;
var profile = _console?.profile ?? noop_default;
var profileEnd = _console?.profileEnd ?? noop_default;
var time = _console?.time ?? noop_default;
var timeEnd = _console?.timeEnd ?? noop_default;
var timeLog = _console?.timeLog ?? noop_default;
var timeStamp = _console?.timeStamp ?? noop_default;
var Console = _console?.Console ?? /* @__PURE__ */ notImplementedClass("console.Console");
var _times = /* @__PURE__ */ new Map();
var _stdoutErrorHandler = noop_default;
var _stderrErrorHandler = noop_default;

// node_modules/@cloudflare/unenv-preset/dist/runtime/node/console.mjs
var workerdConsole = globalThis["console"];
var {
  assert,
  clear: clear2,
  // @ts-expect-error undocumented public API
  context,
  count: count2,
  countReset: countReset2,
  // @ts-expect-error undocumented public API
  createTask: createTask2,
  debug: debug2,
  dir: dir2,
  dirxml: dirxml2,
  error: error2,
  group: group2,
  groupCollapsed: groupCollapsed2,
  groupEnd: groupEnd2,
  info: info2,
  log: log2,
  profile: profile2,
  profileEnd: profileEnd2,
  table: table2,
  time: time2,
  timeEnd: timeEnd2,
  timeLog: timeLog2,
  timeStamp: timeStamp2,
  trace: trace2,
  warn: warn2
} = workerdConsole;
Object.assign(workerdConsole, {
  Console,
  _ignoreErrors,
  _stderr,
  _stderrErrorHandler,
  _stdout,
  _stdoutErrorHandler,
  _times
});
var console_default = workerdConsole;

// node_modules/wrangler/_virtual_unenv_global_polyfill-@cloudflare-unenv-preset-node-console
globalThis.console = console_default;

// node_modules/unenv/dist/runtime/node/internal/process/hrtime.mjs
var hrtime = /* @__PURE__ */ Object.assign(/* @__PURE__ */ __name(function hrtime2(startTime) {
  const now2 = Date.now();
  const seconds = Math.trunc(now2 / 1e3);
  const nanos = now2 % 1e3 * 1e6;
  if (startTime) {
    let diffSeconds = seconds - startTime[0];
    let diffNanos = nanos - startTime[0];
    if (diffNanos < 0) {
      diffSeconds = diffSeconds - 1;
      diffNanos = 1e9 + diffNanos;
    }
    return [diffSeconds, diffNanos];
  }
  return [seconds, nanos];
}, "hrtime"), { bigint: /* @__PURE__ */ __name(function bigint() {
  return BigInt(Date.now() * 1e6);
}, "bigint") });

// node_modules/unenv/dist/runtime/node/internal/process/process.mjs
import { EventEmitter } from "node:events";

// node_modules/unenv/dist/runtime/node/internal/tty/read-stream.mjs
var ReadStream = class {
  static {
    __name(this, "ReadStream");
  }
  fd;
  isRaw = false;
  isTTY = false;
  constructor(fd) {
    this.fd = fd;
  }
  setRawMode(mode) {
    this.isRaw = mode;
    return this;
  }
};

// node_modules/unenv/dist/runtime/node/internal/tty/write-stream.mjs
var WriteStream = class {
  static {
    __name(this, "WriteStream");
  }
  fd;
  columns = 80;
  rows = 24;
  isTTY = false;
  constructor(fd) {
    this.fd = fd;
  }
  clearLine(dir3, callback) {
    callback && callback();
    return false;
  }
  clearScreenDown(callback) {
    callback && callback();
    return false;
  }
  cursorTo(x, y, callback) {
    callback && typeof callback === "function" && callback();
    return false;
  }
  moveCursor(dx, dy, callback) {
    callback && callback();
    return false;
  }
  getColorDepth(env3) {
    return 1;
  }
  hasColors(count3, env3) {
    return false;
  }
  getWindowSize() {
    return [this.columns, this.rows];
  }
  write(str, encoding, cb) {
    if (str instanceof Uint8Array) {
      str = new TextDecoder().decode(str);
    }
    try {
      console.log(str);
    } catch {
    }
    cb && typeof cb === "function" && cb();
    return false;
  }
};

// node_modules/unenv/dist/runtime/node/internal/process/node-version.mjs
var NODE_VERSION = "22.14.0";

// node_modules/unenv/dist/runtime/node/internal/process/process.mjs
var Process = class _Process extends EventEmitter {
  static {
    __name(this, "Process");
  }
  env;
  hrtime;
  nextTick;
  constructor(impl) {
    super();
    this.env = impl.env;
    this.hrtime = impl.hrtime;
    this.nextTick = impl.nextTick;
    for (const prop of [...Object.getOwnPropertyNames(_Process.prototype), ...Object.getOwnPropertyNames(EventEmitter.prototype)]) {
      const value = this[prop];
      if (typeof value === "function") {
        this[prop] = value.bind(this);
      }
    }
  }
  // --- event emitter ---
  emitWarning(warning, type, code) {
    console.warn(`${code ? `[${code}] ` : ""}${type ? `${type}: ` : ""}${warning}`);
  }
  emit(...args) {
    return super.emit(...args);
  }
  listeners(eventName) {
    return super.listeners(eventName);
  }
  // --- stdio (lazy initializers) ---
  #stdin;
  #stdout;
  #stderr;
  get stdin() {
    return this.#stdin ??= new ReadStream(0);
  }
  get stdout() {
    return this.#stdout ??= new WriteStream(1);
  }
  get stderr() {
    return this.#stderr ??= new WriteStream(2);
  }
  // --- cwd ---
  #cwd = "/";
  chdir(cwd2) {
    this.#cwd = cwd2;
  }
  cwd() {
    return this.#cwd;
  }
  // --- dummy props and getters ---
  arch = "";
  platform = "";
  argv = [];
  argv0 = "";
  execArgv = [];
  execPath = "";
  title = "";
  pid = 200;
  ppid = 100;
  get version() {
    return `v${NODE_VERSION}`;
  }
  get versions() {
    return { node: NODE_VERSION };
  }
  get allowedNodeEnvironmentFlags() {
    return /* @__PURE__ */ new Set();
  }
  get sourceMapsEnabled() {
    return false;
  }
  get debugPort() {
    return 0;
  }
  get throwDeprecation() {
    return false;
  }
  get traceDeprecation() {
    return false;
  }
  get features() {
    return {};
  }
  get release() {
    return {};
  }
  get connected() {
    return false;
  }
  get config() {
    return {};
  }
  get moduleLoadList() {
    return [];
  }
  constrainedMemory() {
    return 0;
  }
  availableMemory() {
    return 0;
  }
  uptime() {
    return 0;
  }
  resourceUsage() {
    return {};
  }
  // --- noop methods ---
  ref() {
  }
  unref() {
  }
  // --- unimplemented methods ---
  umask() {
    throw createNotImplementedError("process.umask");
  }
  getBuiltinModule() {
    return void 0;
  }
  getActiveResourcesInfo() {
    throw createNotImplementedError("process.getActiveResourcesInfo");
  }
  exit() {
    throw createNotImplementedError("process.exit");
  }
  reallyExit() {
    throw createNotImplementedError("process.reallyExit");
  }
  kill() {
    throw createNotImplementedError("process.kill");
  }
  abort() {
    throw createNotImplementedError("process.abort");
  }
  dlopen() {
    throw createNotImplementedError("process.dlopen");
  }
  setSourceMapsEnabled() {
    throw createNotImplementedError("process.setSourceMapsEnabled");
  }
  loadEnvFile() {
    throw createNotImplementedError("process.loadEnvFile");
  }
  disconnect() {
    throw createNotImplementedError("process.disconnect");
  }
  cpuUsage() {
    throw createNotImplementedError("process.cpuUsage");
  }
  setUncaughtExceptionCaptureCallback() {
    throw createNotImplementedError("process.setUncaughtExceptionCaptureCallback");
  }
  hasUncaughtExceptionCaptureCallback() {
    throw createNotImplementedError("process.hasUncaughtExceptionCaptureCallback");
  }
  initgroups() {
    throw createNotImplementedError("process.initgroups");
  }
  openStdin() {
    throw createNotImplementedError("process.openStdin");
  }
  assert() {
    throw createNotImplementedError("process.assert");
  }
  binding() {
    throw createNotImplementedError("process.binding");
  }
  // --- attached interfaces ---
  permission = { has: /* @__PURE__ */ notImplemented("process.permission.has") };
  report = {
    directory: "",
    filename: "",
    signal: "SIGUSR2",
    compact: false,
    reportOnFatalError: false,
    reportOnSignal: false,
    reportOnUncaughtException: false,
    getReport: /* @__PURE__ */ notImplemented("process.report.getReport"),
    writeReport: /* @__PURE__ */ notImplemented("process.report.writeReport")
  };
  finalization = {
    register: /* @__PURE__ */ notImplemented("process.finalization.register"),
    unregister: /* @__PURE__ */ notImplemented("process.finalization.unregister"),
    registerBeforeExit: /* @__PURE__ */ notImplemented("process.finalization.registerBeforeExit")
  };
  memoryUsage = Object.assign(() => ({
    arrayBuffers: 0,
    rss: 0,
    external: 0,
    heapTotal: 0,
    heapUsed: 0
  }), { rss: /* @__PURE__ */ __name(() => 0, "rss") });
  // --- undefined props ---
  mainModule = void 0;
  domain = void 0;
  // optional
  send = void 0;
  exitCode = void 0;
  channel = void 0;
  getegid = void 0;
  geteuid = void 0;
  getgid = void 0;
  getgroups = void 0;
  getuid = void 0;
  setegid = void 0;
  seteuid = void 0;
  setgid = void 0;
  setgroups = void 0;
  setuid = void 0;
  // internals
  _events = void 0;
  _eventsCount = void 0;
  _exiting = void 0;
  _maxListeners = void 0;
  _debugEnd = void 0;
  _debugProcess = void 0;
  _fatalException = void 0;
  _getActiveHandles = void 0;
  _getActiveRequests = void 0;
  _kill = void 0;
  _preload_modules = void 0;
  _rawDebug = void 0;
  _startProfilerIdleNotifier = void 0;
  _stopProfilerIdleNotifier = void 0;
  _tickCallback = void 0;
  _disconnect = void 0;
  _handleQueue = void 0;
  _pendingMessage = void 0;
  _channel = void 0;
  _send = void 0;
  _linkedBinding = void 0;
};

// node_modules/@cloudflare/unenv-preset/dist/runtime/node/process.mjs
var globalProcess = globalThis["process"];
var getBuiltinModule = globalProcess.getBuiltinModule;
var workerdProcess = getBuiltinModule("node:process");
var unenvProcess = new Process({
  env: globalProcess.env,
  hrtime,
  // `nextTick` is available from workerd process v1
  nextTick: workerdProcess.nextTick
});
var { exit, features, platform } = workerdProcess;
var {
  _channel,
  _debugEnd,
  _debugProcess,
  _disconnect,
  _events,
  _eventsCount,
  _exiting,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _handleQueue,
  _kill,
  _linkedBinding,
  _maxListeners,
  _pendingMessage,
  _preload_modules,
  _rawDebug,
  _send,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  arch,
  argv,
  argv0,
  assert: assert2,
  availableMemory,
  binding,
  channel,
  chdir,
  config,
  connected,
  constrainedMemory,
  cpuUsage,
  cwd,
  debugPort,
  disconnect,
  dlopen,
  domain,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  exitCode,
  finalization,
  getActiveResourcesInfo,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getMaxListeners,
  getuid,
  hasUncaughtExceptionCaptureCallback,
  hrtime: hrtime3,
  initgroups,
  kill,
  listenerCount,
  listeners,
  loadEnvFile,
  mainModule,
  memoryUsage,
  moduleLoadList,
  nextTick,
  off,
  on,
  once,
  openStdin,
  permission,
  pid,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  reallyExit,
  ref,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  send,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setMaxListeners,
  setSourceMapsEnabled,
  setuid,
  setUncaughtExceptionCaptureCallback,
  sourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  throwDeprecation,
  title,
  traceDeprecation,
  umask,
  unref,
  uptime,
  version,
  versions
} = unenvProcess;
var _process = {
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  hasUncaughtExceptionCaptureCallback,
  setUncaughtExceptionCaptureCallback,
  loadEnvFile,
  sourceMapsEnabled,
  arch,
  argv,
  argv0,
  chdir,
  config,
  connected,
  constrainedMemory,
  availableMemory,
  cpuUsage,
  cwd,
  debugPort,
  dlopen,
  disconnect,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  exit,
  finalization,
  features,
  getBuiltinModule,
  getActiveResourcesInfo,
  getMaxListeners,
  hrtime: hrtime3,
  kill,
  listeners,
  listenerCount,
  memoryUsage,
  nextTick,
  on,
  off,
  once,
  pid,
  platform,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  setMaxListeners,
  setSourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  title,
  throwDeprecation,
  traceDeprecation,
  umask,
  uptime,
  version,
  versions,
  // @ts-expect-error old API
  domain,
  initgroups,
  moduleLoadList,
  reallyExit,
  openStdin,
  assert: assert2,
  binding,
  send,
  exitCode,
  channel,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getuid,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setuid,
  permission,
  mainModule,
  _events,
  _eventsCount,
  _exiting,
  _maxListeners,
  _debugEnd,
  _debugProcess,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _kill,
  _preload_modules,
  _rawDebug,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  _disconnect,
  _handleQueue,
  _pendingMessage,
  _channel,
  _send,
  _linkedBinding
};
var process_default = _process;

// node_modules/wrangler/_virtual_unenv_global_polyfill-@cloudflare-unenv-preset-node-process
globalThis.process = process_default;

// node_modules/hono/dist/compose.js
var compose = /* @__PURE__ */ __name((middleware, onError, onNotFound) => {
  return (context3, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) {
        throw new Error("next() called multiple times");
      }
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context3.req.routeIndex = i;
      } else {
        handler = i === middleware.length && next || void 0;
      }
      if (handler) {
        try {
          res = await handler(context3, () => dispatch(i + 1));
        } catch (err) {
          if (err instanceof Error && onError) {
            context3.error = err;
            res = await onError(err, context3);
            isError = true;
          } else {
            throw err;
          }
        }
      } else {
        if (context3.finalized === false && onNotFound) {
          res = await onNotFound(context3);
        }
      }
      if (res && (context3.finalized === false || isError)) {
        context3.res = res;
      }
      return context3;
    }
    __name(dispatch, "dispatch");
  };
}, "compose");

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// node_modules/hono/dist/utils/buffer.js
var bufferToFormData = /* @__PURE__ */ __name((arrayBuffer, contentType) => {
  const response = new Response(arrayBuffer, {
    headers: {
      // Normalize the media type (case-insensitive) while keeping parameters like the boundary
      "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase())
    }
  });
  return response.formData();
}, "bufferToFormData");

// node_modules/hono/dist/utils/body.js
var MAX_NESTING_DEPTH = 32;
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = /* @__PURE__ */ __name((request) => "headers" in request, "isRawRequest");
var parseBody = /* @__PURE__ */ __name(async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const contentType = headers.get("Content-Type");
  const mediaType = contentType?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") {
    return parseFormData(request, { all, dot });
  }
  return {};
}, "parseBody");
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) {
    return convertFormDataToBodyData(
      await request.bodyCache.formData,
      options
    );
  }
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) {
    request.bodyCache.formData = formDataPromise;
  }
  const formData = await formDataPromise;
  if (formData) {
    return convertFormDataToBodyData(formData, options);
  }
  return {};
}
__name(parseFormData, "parseFormData");
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    const shouldParseAllValues = options.all || key.endsWith("[]");
    if (!shouldParseAllValues) {
      form[key] = value;
    } else {
      handleParsingAllValues(form, key, value);
    }
  });
  if (options.dot) {
    Object.entries(form).forEach(([key, value]) => {
      const shouldParseDotValues = key.includes(".");
      if (shouldParseDotValues) {
        handleParsingNestedValues(form, key, value, nestingState);
        delete form[key];
      }
    });
  }
  return form;
}
__name(convertFormDataToBodyData, "convertFormDataToBodyData");
var handleParsingAllValues = /* @__PURE__ */ __name((form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) {
      ;
      form[key].push(value);
    } else {
      form[key] = [form[key], value];
    }
  } else {
    if (!key.endsWith("[]")) {
      form[key] = value;
    } else {
      form[key] = [value];
    }
  }
}, "handleParsingAllValues");
var handleParsingNestedValues = /* @__PURE__ */ __name((form, key, value, state) => {
  if (/(?:^|\.)__proto__\./.test(key)) {
    return;
  }
  let nestedForm = form;
  const keys = key.split(".", MAX_NESTING_DEPTH + 2);
  if (keys.length > MAX_NESTING_DEPTH + 1) {
    throwNestingLimitExceeded();
  }
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) {
      nestedForm[key2] = value;
    } else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) {
          throwNestingLimitExceeded();
        }
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
}, "handleParsingNestedValues");
var throwNestingLimitExceeded = /* @__PURE__ */ __name(() => {
  throw new Error("Nesting limit exceeded");
}, "throwNestingLimitExceeded");

// node_modules/hono/dist/utils/url.js
var splitPath = /* @__PURE__ */ __name((path) => {
  const paths = path.split("/");
  if (paths[0] === "") {
    paths.shift();
  }
  return paths;
}, "splitPath");
var splitRoutingPath = /* @__PURE__ */ __name((routePath) => {
  const { groups, path } = extractGroupsFromPath(routePath);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
}, "splitRoutingPath");
var extractGroupsFromPath = /* @__PURE__ */ __name((path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return { groups, path };
}, "extractGroupsFromPath");
var replaceGroupMarks = /* @__PURE__ */ __name((paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) {
      if (paths[j].includes(mark)) {
        paths[j] = paths[j].replace(mark, groups[i][1]);
        break;
      }
    }
  }
  return paths;
}, "replaceGroupMarks");
var patternCache = {};
var getPattern = /* @__PURE__ */ __name((label, next) => {
  if (label === "*") {
    return "*";
  }
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey2 = `${label}#${next}`;
    if (!patternCache[cacheKey2]) {
      if (match2[2]) {
        patternCache[cacheKey2] = next && next[0] !== ":" && next[0] !== "*" ? [cacheKey2, match2[1], new RegExp(`^${match2[2]}(?=/${next})`)] : [label, match2[1], new RegExp(`^${match2[2]}$`)];
      } else {
        patternCache[cacheKey2] = [label, match2[1], true];
      }
    }
    return patternCache[cacheKey2];
  }
  return null;
}, "getPattern");
var tryDecode = /* @__PURE__ */ __name((str, decoder2) => {
  try {
    return decoder2(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder2(match2);
      } catch {
        return match2;
      }
    });
  }
}, "tryDecode");
var tryDecodeURI = /* @__PURE__ */ __name((str) => tryDecode(str, decodeURI), "tryDecodeURI");
var getPath = /* @__PURE__ */ __name((request) => {
  const url = request.url;
  const start = url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      return tryDecodeURI(path.includes("%25") ? path.replace(/%25/g, "%2525") : path);
    } else if (charCode === 63 || charCode === 35) {
      break;
    }
  }
  return url.slice(start, i);
}, "getPath");
var getPathNoStrict = /* @__PURE__ */ __name((request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
}, "getPathNoStrict");
var mergePath = /* @__PURE__ */ __name((base, sub, ...rest) => {
  if (rest.length) {
    sub = mergePath(sub, ...rest);
  }
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
}, "mergePath");
var checkOptionalParameter = /* @__PURE__ */ __name((path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) {
    return null;
  }
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) {
      basePath += "/" + segment;
    } else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "") {
          results.push("/");
        } else {
          results.push(basePath);
        }
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else {
        basePath += "/" + segment;
      }
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
}, "checkOptionalParameter");
var tryDecodeURIComponent = /* @__PURE__ */ __name((str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str, "tryDecodeURIComponent");
var _decodeURI = /* @__PURE__ */ __name((value) => {
  if (value.indexOf("+") !== -1) {
    value = value.replace(/\+/g, " ");
  }
  return tryDecodeURIComponent(value);
}, "_decodeURI");
var _getQueryParam = /* @__PURE__ */ __name((url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) {
    url = url.slice(0, hashIndex);
  }
  let encoded;
  if (!multiple && key && key.indexOf("%") === -1 && key.indexOf("+") === -1) {
    let keyIndex2 = url.indexOf("?", 8);
    if (keyIndex2 === -1) {
      return void 0;
    }
    if (!url.startsWith(key, keyIndex2 + 1)) {
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61) {
        const valueIndex = keyIndex2 + key.length + 2;
        const endIndex = url.indexOf("&", valueIndex);
        return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
      } else if (trailingKeyCode == 38 || isNaN(trailingKeyCode)) {
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) {
      return void 0;
    }
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) {
      valueIndex = -1;
    }
    let name = url.slice(
      keyIndex + 1,
      valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex
    );
    if (encoded) {
      name = _decodeURI(name);
    }
    keyIndex = nextKeyIndex;
    if (name === "") {
      continue;
    }
    let value;
    if (valueIndex === -1) {
      value = "";
    } else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) {
        value = _decodeURI(value);
      }
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) {
        results[name] = [];
      }
      ;
      results[name].push(value);
    } else {
      results[name] ??= value;
    }
  }
  return key ? results[key] : results;
}, "_getQueryParam");
var getQueryParam = _getQueryParam;
var getQueryParams = /* @__PURE__ */ __name((url, key) => {
  return _getQueryParam(url, key, true);
}, "getQueryParams");
var decodeURIComponent_ = decodeURIComponent;

// node_modules/hono/dist/request.js
var HonoRequest = class {
  static {
    __name(this, "HonoRequest");
  }
  /**
   * `.raw` can get the raw Request object.
   *
   * @see {@link https://hono.dev/docs/api/request#raw}
   *
   * @example
   * ```ts
   * // For Cloudflare Workers
   * app.post('/', async (c) => {
   *   const metadata = c.req.raw.cf?.hostMetadata?
   *   ...
   * })
   * ```
   */
  raw;
  #validatedData;
  // Short name of validatedData
  #matchResult;
  routeIndex = 0;
  /**
   * `.path` can get the pathname of the request.
   *
   * @see {@link https://hono.dev/docs/api/request#path}
   *
   * @example
   * ```ts
   * app.get('/about/me', (c) => {
   *   const pathname = c.req.path // `/about/me`
   * })
   * ```
   */
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) {
        decoded[key] = tryDecodeURIComponent(value);
      }
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) {
      return this.raw.headers.get(name) ?? void 0;
    }
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = /* @__PURE__ */ __name((key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) {
      return cachedBody;
    }
    for (const anyCachedKey in bodyCache) {
      return bodyCache[anyCachedKey].then((body) => {
        if (anyCachedKey === "json") {
          body = JSON.stringify(body);
        }
        return new Response(body)[key]();
      });
    }
    return bodyCache[key] = raw2[key]();
  }, "#cachedBody");
  /**
   * `.json()` can parse Request body of type `application/json`
   *
   * @see {@link https://hono.dev/docs/api/request#json}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.json()
   * })
   * ```
   */
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  /**
   * `.text()` can parse Request body of type `text/plain`
   *
   * @see {@link https://hono.dev/docs/api/request#text}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.text()
   * })
   * ```
   */
  text() {
    return this.#cachedBody("text");
  }
  /**
   * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
   *
   * @see {@link https://hono.dev/docs/api/request#arraybuffer}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.arrayBuffer()
   * })
   * ```
   */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
   * `.bytes()` parses the request body as a `Uint8Array`.
   *
   * @see {@link https://hono.dev/docs/api/request#bytes}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.bytes()
   * })
   * ```
   */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
   * Parses the request body as a `Blob`.
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.blob();
   * });
   * ```
   * @see https://hono.dev/docs/api/request#blob
   */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
   * Parses the request body as `FormData`.
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.formData();
   * });
   * ```
   * @see https://hono.dev/docs/api/request#formdata
   */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
   * Adds validated data to the request.
   *
   * @param target - The target of the validation.
   * @param data - The validated data to add.
   */
  addValidatedData(target, data) {
    ;
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  /**
   * `.url()` can get the request url strings.
   *
   * @see {@link https://hono.dev/docs/api/request#url}
   *
   * @example
   * ```ts
   * app.get('/about/me', (c) => {
   *   const url = c.req.url // `http://localhost:8787/about/me`
   *   ...
   * })
   * ```
   */
  get url() {
    return this.raw.url;
  }
  /**
   * `.method()` can get the method name of the request.
   *
   * @see {@link https://hono.dev/docs/api/request#method}
   *
   * @example
   * ```ts
   * app.get('/about/me', (c) => {
   *   const method = c.req.method // `GET`
   * })
   * ```
   */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
   * `.matchedRoutes()` can return a matched route in the handler
   *
   * @deprecated
   *
   * Use matchedRoutes helper defined in "hono/route" instead.
   *
   * @see {@link https://hono.dev/docs/api/request#matchedroutes}
   *
   * @example
   * ```ts
   * app.use('*', async function logger(c, next) {
   *   await next()
   *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
   *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
   *     console.log(
   *       method,
   *       ' ',
   *       path,
   *       ' '.repeat(Math.max(10 - path.length, 0)),
   *       name,
   *       i === c.req.routeIndex ? '<- respond from here' : ''
   *     )
   *   })
   * })
   * ```
   */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
   * `routePath()` can retrieve the path registered within the handler
   *
   * @deprecated
   *
   * Use routePath helper defined in "hono/route" instead.
   *
   * @see {@link https://hono.dev/docs/api/request#routepath}
   *
   * @example
   * ```ts
   * app.get('/posts/:id', (c) => {
   *   return c.json({ path: c.req.routePath })
   * })
   * ```
   */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = /* @__PURE__ */ __name((value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
}, "raw");
var resolveCallback = /* @__PURE__ */ __name(async (str, phase, preserveCallbacks, context3, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) {
      str = str.toString();
    }
    if (str instanceof Promise) {
      str = await str;
    }
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) {
    return Promise.resolve(str);
  }
  if (buffer) {
    buffer[0] += str;
  } else {
    buffer = [str];
  }
  const resStr = Promise.all(callbacks.map((c) => c({ phase, buffer, context: context3 }))).then(
    (res) => Promise.all(
      res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context3, buffer))
    ).then(() => buffer[0])
  );
  if (preserveCallbacks) {
    return raw(await resStr, callbacks);
  } else {
    return resStr;
  }
}, "resolveCallback");

// node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = /* @__PURE__ */ __name((contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
}, "setDefaultContentType");
var createResponseInstance = /* @__PURE__ */ __name((body, init) => new Response(body, init), "createResponseInstance");
var Context = class {
  static {
    __name(this, "Context");
  }
  #rawRequest;
  #req;
  /**
   * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
   *
   * @see {@link https://hono.dev/docs/api/context#env}
   *
   * @example
   * ```ts
   * // Environment object for Cloudflare Workers
   * app.get('*', async c => {
   *   const counter = c.env.COUNTER
   * })
   * ```
   */
  env = {};
  #var;
  finalized = false;
  /**
   * `.error` can get the error object from the middleware if the Handler throws an error.
   *
   * @see {@link https://hono.dev/docs/api/context#error}
   *
   * @example
   * ```ts
   * app.use('*', async (c, next) => {
   *   await next()
   *   if (c.error) {
   *     // do something...
   *   }
   * })
   * ```
   */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
   * Creates an instance of the Context class.
   *
   * @param req - The Request object.
   * @param options - Optional configuration options for the context.
   */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
   * `.req` is the instance of {@link HonoRequest}.
   */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
   * @see {@link https://hono.dev/docs/api/context#event}
   * The FetchEvent associated with the current request.
   *
   * @throws Will throw an error if the context does not have a FetchEvent.
   */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) {
      return this.#executionCtx;
    } else {
      throw Error("This context has no FetchEvent");
    }
  }
  /**
   * @see {@link https://hono.dev/docs/api/context#executionctx}
   * The ExecutionContext associated with the current request.
   *
   * @throws Will throw an error if the context does not have an ExecutionContext.
   */
  get executionCtx() {
    if (this.#executionCtx) {
      return this.#executionCtx;
    } else {
      throw Error("This context has no ExecutionContext");
    }
  }
  /**
   * @see {@link https://hono.dev/docs/api/context#res}
   * The Response object for the current request.
   */
  get res() {
    return this.#res ||= createResponseInstance(null, {
      headers: this.#preparedHeaders ??= new Headers()
    });
  }
  /**
   * Sets the Response object for the current request.
   *
   * @param _res - The Response object to set.
   */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") {
          continue;
        }
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie2 of cookies) {
            _res.headers.append("set-cookie", cookie2);
          }
        } else {
          _res.headers.set(k, v);
        }
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
   * `.render()` can create a response within a layout.
   *
   * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
   *
   * @example
   * ```ts
   * app.get('/', (c) => {
   *   return c.render('Hello!')
   * })
   * ```
   */
  render = /* @__PURE__ */ __name((...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  }, "render");
  /**
   * Sets the layout for the response.
   *
   * @param layout - The layout to set.
   * @returns The layout function.
   */
  setLayout = /* @__PURE__ */ __name((layout) => this.#layout = layout, "setLayout");
  /**
   * Gets the current layout for the response.
   *
   * @returns The current layout function.
   */
  getLayout = /* @__PURE__ */ __name(() => this.#layout, "getLayout");
  /**
   * `.setRenderer()` can set the layout in the custom middleware.
   *
   * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
   *
   * @example
   * ```tsx
   * app.use('*', async (c, next) => {
   *   c.setRenderer((content) => {
   *     return c.html(
   *       <html>
   *         <body>
   *           <p>{content}</p>
   *         </body>
   *       </html>
   *     )
   *   })
   *   await next()
   * })
   * ```
   */
  setRenderer = /* @__PURE__ */ __name((renderer) => {
    this.#renderer = renderer;
  }, "setRenderer");
  /**
   * `.header()` can set headers.
   *
   * @see {@link https://hono.dev/docs/api/context#header}
   *
   * @example
   * ```ts
   * app.get('/welcome', (c) => {
   *   // Set headers
   *   c.header('X-Message', 'Hello!')
   *   c.header('Content-Type', 'text/plain')
   *
   *   // Append multiple headers using the append option (e.g. Vary)
   *   c.header('Vary', 'Accept-Encoding', { append: true })
   *   c.header('Vary', 'User-Agent', { append: true })
   *
   *   return c.body('Thank you for coming')
   * })
   * ```
   */
  header = /* @__PURE__ */ __name((name, value, options) => {
    if (this.finalized) {
      this.#res = createResponseInstance(this.#res.body, this.#res);
    }
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) {
      headers.delete(name);
    } else if (options?.append) {
      headers.append(name, value);
    } else {
      headers.set(name, value);
    }
  }, "header");
  status = /* @__PURE__ */ __name((status) => {
    this.#status = status;
  }, "status");
  /**
   * `.set()` can set the value specified by the key.
   *
   * @see {@link https://hono.dev/docs/api/context#set-get}
   *
   * @example
   * ```ts
   * app.use('*', async (c, next) => {
   *   c.set('message', 'Hono is hot!!')
   *   await next()
   * })
   * ```
   */
  set = /* @__PURE__ */ __name((key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  }, "set");
  /**
   * `.get()` can use the value specified by the key.
   *
   * @see {@link https://hono.dev/docs/api/context#set-get}
   *
   * @example
   * ```ts
   * app.get('/', (c) => {
   *   const message = c.get('message')
   *   return c.text(`The message is "${message}"`)
   * })
   * ```
   */
  get = /* @__PURE__ */ __name((key) => {
    return this.#var ? this.#var.get(key) : void 0;
  }, "get");
  /**
   * `.var` can access the value of a variable.
   *
   * @see {@link https://hono.dev/docs/api/context#var}
   *
   * @example
   * ```ts
   * const result = c.var.client.oneMethod()
   * ```
   */
  // c.var.propName is a read-only
  get var() {
    if (!this.#var) {
      return {};
    }
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) {
        if (key === "set-cookie") {
          responseHeaders.append(key, value);
        } else {
          responseHeaders.set(key, value);
        }
      }
    }
    if (headers) {
      if (!responseHeaders) {
        let count3 = 0;
        for (const k in headers) {
          if (++count3 > 1 || typeof headers[k] !== "string") {
            responseHeaders = new Headers();
            break;
          }
        }
      }
      if (responseHeaders) {
        for (const k in headers) {
          const v = headers[k];
          if (typeof v === "string") {
            responseHeaders.set(k, v);
          } else {
            responseHeaders.delete(k);
            for (const v2 of v) {
              responseHeaders.append(k, v2);
            }
          }
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = /* @__PURE__ */ __name((...args) => this.#newResponse(...args), "newResponse");
  /**
   * `.body()` can return the HTTP response.
   * You can set headers with `.header()` and set HTTP status code with `.status`.
   * This can also be set in `.text()`, `.json()` and so on.
   *
   * @see {@link https://hono.dev/docs/api/context#body}
   *
   * @example
   * ```ts
   * app.get('/welcome', (c) => {
   *   // Set headers
   *   c.header('X-Message', 'Hello!')
   *   c.header('Content-Type', 'text/plain')
   *   // Set HTTP status code
   *   c.status(201)
   *
   *   // Return the response body
   *   return c.body('Thank you for coming')
   * })
   * ```
   */
  body = /* @__PURE__ */ __name((data, arg, headers) => this.#newResponse(data, arg, headers), "body");
  /**
   * `.text()` can render text as `Content-Type:text/plain`.
   *
   * @see {@link https://hono.dev/docs/api/context#text}
   *
   * @example
   * ```ts
   * app.get('/say', (c) => {
   *   return c.text('Hello!')
   * })
   * ```
   */
  text = /* @__PURE__ */ __name((text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(
      text,
      arg,
      setDefaultContentType(TEXT_PLAIN, headers)
    );
  }, "text");
  /**
   * `.json()` can render JSON as `Content-Type:application/json`.
   *
   * @see {@link https://hono.dev/docs/api/context#json}
   *
   * @example
   * ```ts
   * app.get('/api', (c) => {
   *   return c.json({ message: 'Hello!' })
   * })
   * ```
   */
  json = /* @__PURE__ */ __name((object, arg, headers) => {
    return this.#newResponse(
      JSON.stringify(object),
      arg,
      setDefaultContentType("application/json", headers)
    );
  }, "json");
  html = /* @__PURE__ */ __name((html, arg, headers) => {
    const res = /* @__PURE__ */ __name((html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers)), "res");
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  }, "html");
  /**
   * `.redirect()` can Redirect, default status code is 302.
   *
   * @see {@link https://hono.dev/docs/api/context#redirect}
   *
   * @example
   * ```ts
   * app.get('/redirect', (c) => {
   *   return c.redirect('/')
   * })
   * app.get('/redirect-permanently', (c) => {
   *   return c.redirect('/', 301)
   * })
   * ```
   */
  redirect = /* @__PURE__ */ __name((location, status) => {
    const locationString = String(location);
    this.header(
      "Location",
      // Multibyes should be encoded
      // eslint-disable-next-line no-control-regex
      !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString)
    );
    return this.newResponse(null, status ?? 302);
  }, "redirect");
  /**
   * `.notFound()` can return the Not Found Response.
   *
   * @see {@link https://hono.dev/docs/api/context#notfound}
   *
   * @example
   * ```ts
   * app.get('/notfound', (c) => {
   *   return c.notFound()
   * })
   * ```
   */
  notFound = /* @__PURE__ */ __name(() => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  }, "notFound");
};

// node_modules/hono/dist/router.js
var METHOD_NAME_ALL = "ALL";
var METHOD_NAME_ALL_LOWERCASE = "all";
var METHODS = ["get", "post", "put", "delete", "options", "patch", "query"];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
  static {
    __name(this, "UnsupportedPathError");
  }
};

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// node_modules/hono/dist/hono-base.js
var notFoundHandler = /* @__PURE__ */ __name((c) => {
  return c.text("404 Not Found", 404);
}, "notFoundHandler");
var errorHandler = /* @__PURE__ */ __name((err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
}, "errorHandler");
var Hono = class _Hono {
  static {
    __name(this, "_Hono");
  }
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  /*
    This class is like an abstract class and does not have a router.
    To use it, inherit the class and implement router in the constructor.
  */
  router;
  getPath;
  // Cannot use `#` because it requires visibility at JavaScript runtime.
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    const allMethods = [...METHODS, METHOD_NAME_ALL_LOWERCASE];
    allMethods.forEach((method) => {
      this[method] = (args1, ...args) => {
        if (typeof args1 === "string") {
          this.#path = args1;
        } else {
          this.#addRoute(method, this.#path, args1);
        }
        args.forEach((handler) => {
          this.#addRoute(method, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          handlers.map((handler) => {
            this.#addRoute(m.toUpperCase(), this.#path, handler);
          });
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") {
        this.#path = arg1;
      } else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute(METHOD_NAME_ALL, this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new _Hono({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  // Cannot use `#` because it requires visibility at JavaScript runtime.
  errorHandler = errorHandler;
  /**
   * `.route()` allows grouping other Hono instance in routes.
   *
   * @see {@link https://hono.dev/docs/api/routing#grouping}
   *
   * @param {string} path - base Path
   * @param {Hono} app - other Hono instance
   * @returns {Hono} routed Hono instance
   *
   * @example
   * ```ts
   * const app = new Hono()
   * const app2 = new Hono()
   *
   * app2.get("/user", (c) => c.text("user"))
   * app.route("/api", app2) // GET /api/user
   * ```
   */
  route(path, app2) {
    const subApp = this.basePath(path);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) {
        handler = r.handler;
      } else {
        handler = /* @__PURE__ */ __name(async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res, "handler");
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
   * `.basePath()` allows base paths to be specified.
   *
   * @see {@link https://hono.dev/docs/api/routing#base-path}
   *
   * @param {string} path - base Path
   * @returns {Hono} changed Hono instance
   *
   * @example
   * ```ts
   * const api = new Hono().basePath('/api')
   * ```
   */
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  /**
   * `.onError()` handles an error and returns a customized Response.
   *
   * @see {@link https://hono.dev/docs/api/hono#error-handling}
   *
   * @param {ErrorHandler} handler - request Handler for error
   * @returns {Hono} changed Hono instance
   *
   * @example
   * ```ts
   * app.onError((err, c) => {
   *   console.error(`${err}`)
   *   return c.text('Custom Error Message', 500)
   * })
   * ```
   */
  onError = /* @__PURE__ */ __name((handler) => {
    this.errorHandler = handler;
    return this;
  }, "onError");
  /**
   * `.notFound()` allows you to customize a Not Found Response.
   *
   * @see {@link https://hono.dev/docs/api/hono#not-found}
   *
   * @param {NotFoundHandler} handler - request handler for not-found
   * @returns {Hono} changed Hono instance
   *
   * @example
   * ```ts
   * app.notFound((c) => {
   *   return c.text('Custom 404 Message', 404)
   * })
   * ```
   */
  notFound = /* @__PURE__ */ __name((handler) => {
    this.#notFoundHandler = handler;
    return this;
  }, "notFound");
  /**
   * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
   *
   * @see {@link https://hono.dev/docs/api/hono#mount}
   *
   * @param {string} path - base Path
   * @param {Function} applicationHandler - other Request Handler
   * @param {MountOptions} [options] - options of `.mount()`
   * @returns {Hono} mounted Hono instance
   *
   * @example
   * ```ts
   * import { Router as IttyRouter } from 'itty-router'
   * import { Hono } from 'hono'
   * // Create itty-router application
   * const ittyRouter = IttyRouter()
   * // GET /itty-router/hello
   * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
   *
   * const app = new Hono()
   * app.mount('/itty-router', ittyRouter.handle)
   * ```
   *
   * @example
   * ```ts
   * const app = new Hono()
   * // Send the request to another application without modification.
   * app.mount('/app', anotherApp, {
   *   replaceRequest: (req) => req,
   * })
   * ```
   */
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") {
        optionHandler = options;
      } else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) {
          replaceRequest = /* @__PURE__ */ __name((request) => request, "replaceRequest");
        } else {
          replaceRequest = options.replaceRequest;
        }
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    replaceRequest ||= (() => {
      const mergedPath = mergePath(this._basePath, path);
      const pathPrefixLength = mergedPath === "/" ? 0 : mergedPath.length;
      return (request) => {
        const url = new URL(request.url);
        url.pathname = this.getPath(request).slice(pathPrefixLength) || "/";
        return new Request(url, request);
      };
    })();
    const handler = /* @__PURE__ */ __name(async (c, next) => {
      const res = await applicationHandler(replaceRequest(c.req.raw), ...getOptions(c));
      if (res) {
        return res;
      }
      await next();
    }, "handler");
    this.#addRoute(METHOD_NAME_ALL, mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    method = method.toUpperCase();
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error) {
      return this.errorHandler(err, c);
    }
    throw err;
  }
  #dispatch(request, executionCtx, env3, method) {
    if (method === "HEAD") {
      return (async () => new Response(null, await this.#dispatch(request, executionCtx, env3, "GET")))();
    }
    const path = this.getPath(request, { env: env3 });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env: env3,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then(
        (resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))
      ).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context3 = await composed(c);
        if (!context3.finalized) {
          throw new Error(
            "Context is not finalized. Did you forget to return a Response object or `await next()`?"
          );
        }
        return context3.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  /**
   * `.fetch()` will be entry point of your app.
   *
   * @see {@link https://hono.dev/docs/api/hono#fetch}
   *
   * @param {Request} request - request Object of request
   * @param {Env} env - env Object
   * @param {ExecutionContext} executionCtx - context of execution
   * @returns {Response | Promise<Response>} response of request
   *
   */
  fetch = /* @__PURE__ */ __name((request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  }, "fetch");
  /**
   * `.request()` is a useful method for testing.
   * You can pass a URL or pathname to send a GET request.
   * app will return a Response object.
   * ```ts
   * test('GET /hello is ok', async () => {
   *   const res = await app.request('/hello')
   *   expect(res.status).toBe(200)
   * })
   * ```
   * @see https://hono.dev/docs/api/hono#request
   */
  request = /* @__PURE__ */ __name((input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) {
      return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    }
    input = input.toString();
    return this.fetch(
      new Request(
        /^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`,
        requestInit
      ),
      Env,
      executionCtx
    );
  }, "request");
  /**
   * `.fire()` automatically adds a global fetch event listener.
   * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
   * @deprecated
   * Use `fire` from `hono/service-worker` instead.
   * ```ts
   * import { Hono } from 'hono'
   * import { fire } from 'hono/service-worker'
   *
   * const app = new Hono()
   * // ...
   * fire(app)
   * ```
   * @see https://hono.dev/docs/api/hono#fire
   * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
   * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
   */
  fire = /* @__PURE__ */ __name(() => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  }, "fire");
};

// node_modules/hono/dist/router/utils.js
var createNullObject = /* @__PURE__ */ __name(() => /* @__PURE__ */ Object.create(null), "createNullObject");

// node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = /* @__PURE__ */ __name(((method2, path2) => {
    const matcher = matchers[method2] || matchers[METHOD_NAME_ALL];
    const staticMatch = matcher[2][path2];
    if (staticMatch) {
      return staticMatch;
    }
    const match3 = path2.match(matcher[0]);
    if (!match3) {
      return [[], emptyParam];
    }
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  }), "match2");
  this.match = match2;
  return match2(method, path);
}
__name(match, "match");

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = ".*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/.*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) {
    return b.length === 1 ? a < b ? -1 : 1 : -1;
  }
  if (b.length === 1) {
    return 1;
  }
  if (a === ONLY_WILDCARD_REG_EXP_STR || a === TAIL_WILDCARD_REG_EXP_STR) {
    return b === TAIL_WILDCARD_REG_EXP_STR ? -1 : 1;
  } else if (b === ONLY_WILDCARD_REG_EXP_STR || b === TAIL_WILDCARD_REG_EXP_STR) {
    return -1;
  }
  if (a === LABEL_REG_EXP_STR) {
    return 1;
  } else if (b === LABEL_REG_EXP_STR) {
    return -1;
  }
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
__name(compareKey, "compareKey");
var Node = class _Node {
  static {
    __name(this, "_Node");
  }
  // handler index of a dynamic path, or -1 for a static path terminal
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context3, isStatic) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? ["", "", ONLY_WILDCARD_REG_EXP_STR] : ["", "", LABEL_REG_EXP_STR] : null : token === "/*" ? ["", "", TAIL_WILDCARD_REG_EXP_STR] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || LABEL_REG_EXP_STR;
        if (name && pattern[2]) {
          if (regexpStr === ".*") {
            throw PATH_ERROR;
          }
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) {
            throw PATH_ERROR;
          }
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) {
            throw PATH_ERROR;
          }
        }
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== ONLY_WILDCARD_REG_EXP_STR && regexpStr !== TAIL_WILDCARD_REG_EXP_STR) {
            for (const k in node.#children) {
              if (
                // a single-char pattern coexists with single-char literals as a literal does
                (regexpStr.length > 1 || k.length > 1) && k !== ONLY_WILDCARD_REG_EXP_STR && k !== TAIL_WILDCARD_REG_EXP_STR
              ) {
                throw PATH_ERROR;
              }
            }
          }
          nextNode = node.#children[regexpStr] = new _Node();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context3.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) {
            if (k.length > 1 && k !== ONLY_WILDCARD_REG_EXP_STR && k !== TAIL_WILDCARD_REG_EXP_STR) {
              throw PATH_ERROR;
            }
          }
          nextNode = node.#children[token] = new _Node();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) {
      throw PATH_ERROR;
    }
    node.#index = isStatic ? -1 : index;
  }
  buildRegExpStr() {
    const childKeys = Object.keys(this.#children).sort(compareKey);
    const strList = childKeys.map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) {
      strList.unshift(`#${this.#index}`);
    }
    if (strList.length === 0) {
      return "";
    }
    if (strList.length === 1) {
      return strList[0];
    }
    return "(?:" + strList.join("|") + ")";
  }
};

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  static {
    __name(this, "Trie");
  }
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  // dynamic path -> [handler index, param assoc]; static paths are not registered
  paths = createNullObject();
  insert(path, isStatic) {
    if (isStatic) {
      this.#root.insert(path.split(""), 0, [], this.#context, true);
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{[^}]+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) {
        break;
      }
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./g) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) {
        if (tokens[j].indexOf(mark) !== -1) {
          tokens[j] = tokens[j].replace(mark, groups[i][1]);
          break;
        }
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, false);
    this.paths[path] = [this.#index++, paramAssoc];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") {
      return [/^$/, [], []];
    }
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [new RegExp(`^${regexp}`), indexReplacementMap, paramReplacementMap];
  }
};

// node_modules/hono/dist/router/reg-exp-router/router.js
var wildcardRegExpCache = createNullObject();
function buildWildcardRegExp(path) {
  return wildcardRegExpCache[path] ??= new RegExp(
    `^${path.replace(
      /\/:[^/{}]+(?:\{\[\^\/]\+})?(?=[/{]|$)|\/?\*$|([.\\+*[^\]$()?{}|])/g,
      (match2, metaChar) => metaChar ? `\\${metaChar}` : match2 === "/*" ? TAIL_WILDCARD_REG_EXP_STR : match2 === "*" ? ONLY_WILDCARD_REG_EXP_STR : `/:${LABEL_REG_EXP_STR}`
    )}$`
  );
}
__name(buildWildcardRegExp, "buildWildcardRegExp");
function findMiddleware(middleware, path) {
  for (const k of Object.keys(middleware).sort((a, b) => b.length - a.length)) {
    if (buildWildcardRegExp(k).test(path)) {
      return [...middleware[k]];
    }
  }
  return void 0;
}
__name(findMiddleware, "findMiddleware");
var RegExpRouter = class {
  static {
    __name(this, "RegExpRouter");
  }
  name = "RegExpRouter";
  #middleware;
  #routes;
  #tries;
  constructor() {
    this.#middleware = { [METHOD_NAME_ALL]: createNullObject() };
    this.#routes = { [METHOD_NAME_ALL]: createNullObject() };
    this.#tries = { [METHOD_NAME_ALL]: new Trie() };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const middleware = this.#middleware;
    const routes = this.#routes;
    if (!middleware) {
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    }
    if (!middleware[method]) {
      this.#tries[method] = new Trie();
      for (const handlerMap of [middleware, routes]) {
        handlerMap[method] = createNullObject();
        for (const p in handlerMap[METHOD_NAME_ALL]) {
          handlerMap[method][p] = [...handlerMap[METHOD_NAME_ALL][p]];
          this.#insertPath(method, p);
        }
      }
    }
    if (path === "/*") {
      path = "*";
    }
    const methods = method === METHOD_NAME_ALL ? Object.keys(middleware) : [method];
    if (/\*$/.test(path)) {
      const re = buildWildcardRegExp(path);
      for (const m of methods) {
        if (!middleware[m][path]) {
          this.#insertPath(m, path);
          middleware[m][path] = findMiddleware(middleware[m], path) || findMiddleware(middleware[METHOD_NAME_ALL], path) || [];
        }
      }
      for (const handlerMap of [middleware, routes]) {
        for (const m of methods) {
          for (const p in handlerMap[m]) {
            re.test(p) && handlerMap[m][p].push([handler, path]);
          }
        }
      }
      return;
    }
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) {
      for (const m of methods) {
        if (!routes[m][path2]) {
          this.#insertPath(m, path2);
          routes[m][path2] = findMiddleware(middleware[m], path2) || findMiddleware(middleware[METHOD_NAME_ALL], path2) || [];
        }
        routes[m][path2].push([handler, path2]);
      }
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#routes)) {
      matchers[method] = this.#buildMatcher(method);
    }
    this.#middleware = this.#routes = this.#tries = void 0;
    wildcardRegExpCache = createNullObject();
    return matchers;
  }
  #buildMatcher(method) {
    const middleware = this.#middleware[method];
    const routes = this.#routes[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    for (const r of [middleware, routes]) {
      for (const path in r) {
        const handlers = r[path];
        const pathData = trie.paths[path];
        if (!pathData) {
          staticMap[path] = [handlers.map(([h]) => [h, createNullObject()]), emptyParam];
          continue;
        }
        handlerData[pathData[0]] = handlers.map(([h, handlerPath]) => [
          h,
          trie.paths[handlerPath][1].reduceRight((map, [key], i) => {
            map[key] = paramReplacementMap[pathData[1][i][1]];
            return map;
          }, createNullObject())
        ]);
      }
    }
    return [regexp, indexReplacementMap.map((i) => handlerData[i]), staticMap];
  }
};

// node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  static {
    __name(this, "SmartRouter");
  }
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) {
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    }
    this.#routes.push([method, path, handler]);
  }
  match(method, path) {
    if (!this.#routes) {
      throw new Error("Fatal error");
    }
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) {
          router.add(...routes[i2]);
        }
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) {
          continue;
        }
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) {
      throw new Error("Fatal error");
    }
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) {
      throw new Error("No active router has been determined yet.");
    }
    return this.#routers[0];
  }
};

// node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node2 = class _Node2 {
  static {
    __name(this, "_Node");
  }
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (nextP === void 0 && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new _Node2();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) {
        possibleKeys.add(pattern[1]);
      }
    }
    curNode.#methods.push({
      [method]: {
        handler,
        possibleKeys: [...possibleKeys],
        score: ++order
      }
    });
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m[METHOD_NAME_ALL];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    const curNode = this;
    let curNodes = [curNode];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) {
              this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            }
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else {
            tempNodes.push(nextNode);
          }
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) {
            continue;
          }
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) {
                this.#pushHandlerSets(
                  handlerSets,
                  child.#children["*"],
                  method,
                  node.#params,
                  params
                );
              }
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                const targetCurNodes = curNodesQueue[componentCount] ||= [];
                targetCurNodes.push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) {
                this.#pushHandlerSets(
                  handlerSets,
                  child.#children["*"],
                  method,
                  params,
                  node.#params
                );
              }
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) {
      handlerSets.sort((a, b) => {
        return a.score - b.score;
      });
    }
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  static {
    __name(this, "TrieRouter");
  }
  name = "TrieRouter";
  #node = new Node2();
  add(method, path, handler) {
    for (const result of checkOptionalParameter(path) || [path]) {
      this.#node.insert(method, result, handler);
    }
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// node_modules/hono/dist/hono.js
var Hono2 = class extends Hono {
  static {
    __name(this, "Hono");
  }
  /**
   * Creates an instance of the Hono class.
   *
   * @param options - Optional configuration options for the Hono instance.
   */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({
      routers: [new RegExpRouter(), new TrieRouter()]
    });
  }
};

// src/store/migrations/0001_init.js
var init_exports = {};
__export(init_exports, {
  id: () => id,
  sql: () => sql
});
var id = "0001_init";
var sql = `
-- 0001_init \u2014 the whole v1 schema.
--
-- SQLite dialect, consumed unchanged by both backends: D1's engine *is* SQLite,
-- so the only thing that differs between the Workers and the Node/Docker target
-- is the driver, not the SQL. Keep it that way -- no D1-only or SQLite-only
-- syntax in any migration.
--
-- Migrations are additive only. An update must never lose the admin account,
-- the provider keys, the issued API keys, or the usage counters.

-- Single row (id = 1) holding the last *valid* central config. A malformed
-- fetch must never overwrite this; see src/config.js.
CREATE TABLE IF NOT EXISTS config (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  version      INTEGER NOT NULL,
  generated_at TEXT    NOT NULL,
  providers    TEXT    NOT NULL DEFAULT '[]',
  aliases      TEXT    NOT NULL DEFAULT '[]',
  fetched_at   TEXT    NOT NULL
);

-- Flat key/value: config_url, configured, strategy_default, install_lock, ...
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

-- The installer's own BYOK credentials. keys is a JSON array so one provider
-- can hold a pool that KeyPool rotates through. Never leaves the panel in full.
CREATE TABLE IF NOT EXISTS provider_keys (
  provider_id TEXT PRIMARY KEY,
  keys        TEXT NOT NULL DEFAULT '[]',
  updated_at  TEXT NOT NULL
);

-- Routing state, flushed from memory on a timer rather than written per
-- request (hard invariant 13). One row per provider/key-index pair.
CREATE TABLE IF NOT EXISTS state (
  id             TEXT PRIMARY KEY,
  provider_id    TEXT NOT NULL,
  key_index      INTEGER NOT NULL DEFAULT 0,
  fail_count     INTEGER NOT NULL DEFAULT 0,
  success_count  INTEGER NOT NULL DEFAULT 0,
  opened_at      TEXT,
  cooldown_until TEXT,
  last_error     TEXT,
  updated_at     TEXT NOT NULL
);

-- Exactly one admin per install (hard invariant 16). No multi-tenant accounts.
CREATE TABLE IF NOT EXISTS admin (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  username      TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  session_salt  TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

-- Gateway-issued API keys. Only key_hash is stored; the full value is shown
-- once at creation and never again.
CREATE TABLE IF NOT EXISTS api_keys (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  key_hash          TEXT NOT NULL,
  key_hint          TEXT NOT NULL DEFAULT '',
  created_at        TEXT NOT NULL,
  last_used_at      TEXT,
  revoked           INTEGER NOT NULL DEFAULT 0,
  rate_limit_rpm    INTEGER NOT NULL DEFAULT 0,
  rate_limit_rpd    INTEGER NOT NULL DEFAULT 0,
  request_count     INTEGER NOT NULL DEFAULT 0,
  prompt_tokens     INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS api_keys_hash ON api_keys (key_hash);

-- Sanitised request log for the panel's analytics. NEVER holds prompts,
-- responses, tool payloads, headers or keys -- see src/lib/redact.js.
CREATE TABLE IF NOT EXISTS request_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  ts              TEXT NOT NULL,
  api_key_id      TEXT,
  requested_model TEXT,
  provider_id     TEXT,
  model_id        TEXT,
  key_index       INTEGER,
  attempt         INTEGER NOT NULL DEFAULT 1,
  status          INTEGER,
  latency_ms      INTEGER,
  stream          INTEGER NOT NULL DEFAULT 0,
  format          TEXT NOT NULL DEFAULT 'openai',
  fallback_reason TEXT,
  error_code      TEXT
);
CREATE INDEX IF NOT EXISTS request_log_ts ON request_log (ts);
`;

// src/store/migrations/0002_routing_state.js
var routing_state_exports = {};
__export(routing_state_exports, {
  id: () => id2,
  sql: () => sql2
});
var id2 = "0002_routing_state";
var sql2 = `
CREATE TABLE IF NOT EXISTS routing_state (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  state      TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);
`;

// src/store/migrations/0003_request_log_profile.js
var request_log_profile_exports = {};
__export(request_log_profile_exports, {
  id: () => id3,
  sql: () => sql3
});
var id3 = "0003_request_log_profile";
var sql3 = `
ALTER TABLE request_log ADD COLUMN profile TEXT;
`;

// src/store/migrations/0004_request_log_usage.js
var request_log_usage_exports = {};
__export(request_log_usage_exports, {
  id: () => id4,
  sql: () => sql4
});
var id4 = "0004_request_log_usage";
var sql4 = `
ALTER TABLE request_log ADD COLUMN prompt_tokens INTEGER;
ALTER TABLE request_log ADD COLUMN completion_tokens INTEGER;
ALTER TABLE request_log ADD COLUMN cost_usd REAL;
ALTER TABLE request_log ADD COLUMN list_usd REAL;
`;

// src/store/migrations/0005_accounts.js
var accounts_exports = {};
__export(accounts_exports, {
  id: () => id5,
  sql: () => sql5
});
var id5 = "0005_accounts";
var sql5 = `
-- One row per person who signed up for a key. There is still exactly one admin
-- (0001_init's admin table); these are customers, and nothing here can reach
-- the panel.
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL DEFAULT '',
  password_hash   TEXT NOT NULL,
  -- Rotating this invalidates every outstanding session cookie for the user,
  -- which is the whole revocation mechanism for a stateless session.
  session_salt    TEXT NOT NULL,
  -- 'free' or 'pro'. The expiry, not this column, decides which one is in
  -- effect: a lapsed Pro is Free without a cron job to demote it.
  plan            TEXT NOT NULL DEFAULT 'free',
  plan_expires_at TEXT,
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TEXT NOT NULL,
  last_login_at   TEXT
);

-- Which account a gateway-issued API key belongs to. A key with no row here is
-- the installer's own key and carries no account quota.
CREATE TABLE IF NOT EXISTS key_owners (
  api_key_id TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS key_owners_user ON key_owners (user_id);

-- Metered usage per account, in hourly buckets.
--
-- Hourly rather than per-request rows: a 24-hour free window is then a scan of
-- 24 rows and a 30-day Pro window 720, which is one indexed range query per
-- request instead of a growing log. Capacity comes back gradually, an hour at a
-- time, rather than in one cliff at midnight.
CREATE TABLE IF NOT EXISTS account_usage (
  user_id           TEXT NOT NULL,
  hour              TEXT NOT NULL,
  requests          INTEGER NOT NULL DEFAULT 0,
  prompt_tokens     INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, hour)
);
-- For the prune, which runs across accounts.
CREATE INDEX IF NOT EXISTS account_usage_hour ON account_usage (hour);

-- Every attempt to buy a plan, including the ones that never got paid. The row
-- is written BEFORE the payment provider is called, so an abandoned checkout is
-- visible rather than invisible, and its reference column is the provider's
-- own id.
CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL,
  plan          TEXT NOT NULL DEFAULT 'pro',
  days          INTEGER NOT NULL DEFAULT 30,
  amount_minor  INTEGER NOT NULL DEFAULT 0,
  currency      TEXT NOT NULL DEFAULT 'USD',
  provider      TEXT NOT NULL DEFAULT 'paystack',
  reference     TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending',
  created_at    TEXT NOT NULL,
  paid_at       TEXT
);
CREATE INDEX IF NOT EXISTS orders_user ON orders (user_id);
-- Partial index: pending rows written before the provider hands back a
-- reference all carry '', and those must not collide with each other.
CREATE UNIQUE INDEX IF NOT EXISTS orders_reference ON orders (reference) WHERE reference != '';
`;

// src/store/migrations/0006_request_log_throughput.js
var request_log_throughput_exports = {};
__export(request_log_throughput_exports, {
  id: () => id6,
  sql: () => sql6
});
var id6 = "0006_request_log_throughput";
var sql6 = `
ALTER TABLE request_log ADD COLUMN gen_ms INTEGER;
ALTER TABLE request_log ADD COLUMN tok_per_sec REAL;
`;

// src/store/migrations/0007_request_log_client.js
var request_log_client_exports = {};
__export(request_log_client_exports, {
  id: () => id7,
  sql: () => sql7
});
var id7 = "0007_request_log_client";
var sql7 = `
ALTER TABLE request_log ADD COLUMN client TEXT;
`;

// src/store/migrations/index.js
var MIGRATIONS = [init_exports, routing_state_exports, request_log_profile_exports, request_log_usage_exports, accounts_exports, request_log_throughput_exports, request_log_client_exports];

// src/store/interface.js
var STORE_METHODS = ["all", "first", "run", "exec"];
function assertStore(store) {
  for (const m of STORE_METHODS) {
    if (typeof store[m] !== "function") {
      throw new Error("store is missing required method: " + m);
    }
  }
  return store;
}
__name(assertStore, "assertStore");

// src/store/d1-store.js
function createD1Store(db) {
  return assertStore({
    async all(sql8, params = []) {
      const r = await db.prepare(sql8).bind(...params).all();
      return r.results || [];
    },
    async first(sql8, params = []) {
      const r = await db.prepare(sql8).bind(...params).first();
      return r || null;
    },
    async run(sql8, params = []) {
      const r = await db.prepare(sql8).bind(...params).run();
      return { changes: r.meta && r.meta.changes || 0 };
    },
    async exec(sqlText) {
      const parts = splitStatements(sqlText);
      if (!parts.length) return;
      await db.batch(parts.map((s) => db.prepare(s)));
    }
  });
}
__name(createD1Store, "createD1Store");
function splitStatements(sqlText) {
  return sqlText.replace(/^[ \t]*--.*$/gm, "").split(";").map((s) => s.trim()).filter((s) => s.length > 0);
}
__name(splitStatements, "splitStatements");

// src/store/migrate.js
var VERSION_TABLE = `CREATE TABLE IF NOT EXISTS schema_version (
  id         TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
)`;
var inFlight = /* @__PURE__ */ new WeakMap();
function migrate(store) {
  if (!inFlight.has(store)) inFlight.set(store, run(store));
  return inFlight.get(store);
}
__name(migrate, "migrate");
async function run(store) {
  await store.exec(VERSION_TABLE);
  const rows = await store.all("SELECT id FROM schema_version", []);
  const applied = new Set(rows.map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (applied.has(m.id)) continue;
    await applyMigration(store, m.sql);
    await store.run(
      "INSERT OR IGNORE INTO schema_version (id, applied_at) VALUES (?, ?)",
      [m.id, (/* @__PURE__ */ new Date()).toISOString()]
    );
  }
}
__name(run, "run");
async function applyMigration(store, sqlText) {
  for (const stmt of splitStatements(sqlText)) {
    try {
      await store.exec(stmt);
    } catch (e) {
      if (!alreadyApplied(e)) throw e;
    }
  }
}
__name(applyMigration, "applyMigration");
function alreadyApplied(e) {
  const msg = String(e && (e.message || e.error) || e);
  return /duplicate column name|already exists/i.test(msg);
}
__name(alreadyApplied, "alreadyApplied");

// src/store/repo.js
var now = /* @__PURE__ */ __name(() => (/* @__PURE__ */ new Date()).toISOString(), "now");
var HOT_TTL_MS = 10 * 1e3;
var hot = /* @__PURE__ */ new WeakMap();
function hotOf(store) {
  let h = hot.get(store);
  if (!h) {
    h = { settings: null, keys: null, auth: /* @__PURE__ */ new Map(), owners: /* @__PURE__ */ new Map(), pending: /* @__PURE__ */ new Map() };
    hot.set(store, h);
  }
  return h;
}
__name(hotOf, "hotOf");
function invalidateHot(store, what) {
  const h = hot.get(store);
  if (!h) return;
  if (!what || what === "settings") {
    h.settings = null;
    h.pending.delete("settings");
  }
  if (!what || what === "keys") {
    h.keys = null;
    h.pending.delete("keys");
  }
  if (!what || what === "auth") {
    h.auth.clear();
    h.owners.clear();
  }
}
__name(invalidateHot, "invalidateHot");
function fresh(entry, nowMs) {
  return !!entry && nowMs - entry.at < HOT_TTL_MS;
}
__name(fresh, "fresh");
function once2(h, name, fn) {
  let p = h.pending.get(name);
  if (!p) {
    p = fn().finally(() => {
      if (h.pending.get(name) === p) h.pending.delete(name);
    });
    h.pending.set(name, p);
  }
  return p;
}
__name(once2, "once");
async function getSettings(store) {
  const h = hotOf(store);
  const nowMs = Date.now();
  if (!fresh(h.settings, nowMs)) {
    await once2(h, "settings", async () => {
      const rows = await store.all("SELECT key, value FROM settings", []);
      const out = {};
      for (const r of rows) out[r.key] = r.value;
      h.settings = { at: Date.now(), value: out };
    });
  }
  return { ...h.settings.value };
}
__name(getSettings, "getSettings");
async function setSetting(store, key, value) {
  invalidateHot(store, "settings");
  await store.run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, String(value ?? ""), now()]
  );
}
__name(setSetting, "setSetting");
async function getConfig(store) {
  const row = await store.first("SELECT * FROM config WHERE id = 1", []);
  if (!row) return null;
  return {
    version: row.version,
    generated_at: row.generated_at,
    fetched_at: row.fetched_at,
    providers: safeParse(row.providers, []),
    aliases: safeParse(row.aliases, [])
  };
}
__name(getConfig, "getConfig");
async function putConfig(store, cfg) {
  await store.run(
    `INSERT INTO config (id, version, generated_at, providers, aliases, fetched_at)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       version = excluded.version, generated_at = excluded.generated_at,
       providers = excluded.providers, aliases = excluded.aliases,
       fetched_at = excluded.fetched_at`,
    [cfg.version, cfg.generated_at, JSON.stringify(cfg.providers), JSON.stringify(cfg.aliases), now()]
  );
}
__name(putConfig, "putConfig");
function normalizePool(raw2) {
  const list = Array.isArray(raw2) ? raw2 : [];
  const keys = [];
  const meta = [];
  for (const entry of list) {
    let value = "";
    let label = "";
    let off2 = false;
    let why = "";
    let auto = false;
    let retryAt = "";
    let tries = 0;
    let account = "";
    let expiresAt = "";
    if (typeof entry === "string") {
      value = entry;
    } else if (entry && typeof entry === "object") {
      value = String(entry.v || "");
      label = String(entry.label || "");
      off2 = !!entry.off;
      why = String(entry.why || "");
      auto = !!entry.auto;
      retryAt = String(entry.retry_at || "");
      tries = Math.max(0, entry.tries | 0);
      account = String(entry.account || "");
      expiresAt = String(entry.expires_at || "");
    }
    value = value.trim();
    if (!value) continue;
    keys.push(value);
    meta.push({
      label: label.trim().slice(0, 40),
      off: off2,
      why: off2 ? why.slice(0, 60) : "",
      auto: off2 && auto,
      retry_at: off2 && auto ? retryAt : "",
      tries: off2 && auto ? tries : 0,
      ...account ? { account: account.slice(0, 60) } : {},
      ...expiresAt ? { expires_at: expiresAt } : {}
    });
  }
  return { keys, meta };
}
__name(normalizePool, "normalizePool");
function poolEntries(keys, meta) {
  const bare = !meta || !meta.some((m) => m && (m.label || m.off || m.account || m.expires_at));
  if (bare) return keys.slice();
  return keys.map((v, i) => {
    const m = meta[i] || {};
    const entry = { v, label: m.label || "", off: !!m.off, why: m.why || "" };
    if (entry.off && m.auto) {
      entry.auto = true;
      entry.retry_at = m.retry_at || "";
      entry.tries = m.tries | 0;
    }
    if (m.account) entry.account = m.account;
    if (m.expires_at) entry.expires_at = m.expires_at;
    return entry;
  });
}
__name(poolEntries, "poolEntries");
async function listProviderKeys(store) {
  const h = hotOf(store);
  const nowMs = Date.now();
  if (!fresh(h.keys, nowMs)) {
    await once2(h, "keys", async () => {
      const rows = await store.all("SELECT provider_id, keys, updated_at FROM provider_keys", []);
      h.keys = {
        at: Date.now(),
        value: rows.map((r) => {
          const pool = normalizePool(safeParse(r.keys, []));
          return { provider_id: r.provider_id, keys: pool.keys, meta: pool.meta, updated_at: r.updated_at };
        })
      };
    });
  }
  return h.keys.value.map((r) => ({ ...r, keys: r.keys.slice(), meta: r.meta.map((m) => ({ ...m })) }));
}
__name(listProviderKeys, "listProviderKeys");
async function putProviderKeys(store, providerId, keys, meta) {
  invalidateHot(store, "keys");
  const pool = normalizePool(keys);
  const carried = meta && meta.length ? pool.keys.map((v, i) => ({ ...pool.meta[i], ...meta[i] || {} })) : pool.meta;
  if (!pool.keys.length) {
    await store.run("DELETE FROM provider_keys WHERE provider_id = ?", [providerId]);
    return;
  }
  await store.run(
    `INSERT INTO provider_keys (provider_id, keys, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(provider_id) DO UPDATE SET keys = excluded.keys, updated_at = excluded.updated_at`,
    [providerId, JSON.stringify(poolEntries(pool.keys, carried)), now()]
  );
}
__name(putProviderKeys, "putProviderKeys");
async function setKeyFlags(store, providerId, flags) {
  invalidateHot(store, "keys");
  const rows = await store.all("SELECT keys FROM provider_keys WHERE provider_id = ?", [providerId]);
  if (!rows.length) return;
  const pool = normalizePool(safeParse(rows[0].keys, []));
  let changed = false;
  for (const f of flags) {
    const i = f.index | 0;
    if (i < 0 || i >= pool.keys.length) continue;
    const m = pool.meta[i];
    const next = {
      off: !!f.off,
      why: f.off ? String(f.why || "").slice(0, 60) : "",
      auto: !!f.off && (f.auto === void 0 ? m.auto : !!f.auto),
      tries: 0,
      retry_at: ""
    };
    if (next.auto) {
      next.tries = f.tries === void 0 ? m.tries : Math.max(0, f.tries | 0);
      next.retry_at = f.retry_at === void 0 ? m.retry_at : String(f.retry_at || "");
    }
    for (const key of Object.keys(next)) if (m[key] !== next[key]) changed = true;
    Object.assign(m, next);
  }
  if (!changed && !flags.some((f) => f.off)) return;
  await putProviderKeys(store, providerId, pool.keys, pool.meta);
}
__name(setKeyFlags, "setKeyFlags");
async function getAdmin(store) {
  return store.first("SELECT * FROM admin WHERE id = 1", []);
}
__name(getAdmin, "getAdmin");
async function createAdmin(store, username, passwordHash, sessionSalt) {
  await store.run(
    `INSERT INTO admin (id, username, password_hash, session_salt, created_at, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)`,
    [username, passwordHash, sessionSalt, now(), now()]
  );
}
__name(createAdmin, "createAdmin");
async function updateAdminPassword(store, passwordHash, sessionSalt) {
  await store.run(
    "UPDATE admin SET password_hash = ?, session_salt = ?, updated_at = ? WHERE id = 1",
    [passwordHash, sessionSalt, now()]
  );
}
__name(updateAdminPassword, "updateAdminPassword");
async function listApiKeys(store) {
  return store.all(
    `SELECT id, name, key_hint, created_at, last_used_at, revoked,
            rate_limit_rpm, rate_limit_rpd, request_count, prompt_tokens, completion_tokens
       FROM api_keys ORDER BY created_at DESC`,
    []
  );
}
__name(listApiKeys, "listApiKeys");
async function insertApiKey(store, rec) {
  invalidateHot(store, "auth");
  await store.run(
    `INSERT INTO api_keys (id, name, key_hash, key_hint, created_at, rate_limit_rpm, rate_limit_rpd)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [rec.id, rec.name, rec.key_hash, rec.key_hint, now(), rec.rate_limit_rpm | 0, rec.rate_limit_rpd | 0]
  );
}
__name(insertApiKey, "insertApiKey");
async function exportApiKeys(store) {
  return store.all("SELECT * FROM api_keys ORDER BY created_at", []);
}
__name(exportApiKeys, "exportApiKeys");
async function importApiKey(store, k) {
  invalidateHot(store, "auth");
  await store.run(
    `INSERT INTO api_keys (id, name, key_hash, key_hint, created_at, last_used_at, revoked, rate_limit_rpm, rate_limit_rpd, request_count, prompt_tokens, completion_tokens)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name, key_hash = excluded.key_hash, key_hint = excluded.key_hint,
       revoked = excluded.revoked, rate_limit_rpm = excluded.rate_limit_rpm, rate_limit_rpd = excluded.rate_limit_rpd`,
    [
      k.id,
      String(k.name || "Imported key").slice(0, 80),
      k.key_hash,
      String(k.key_hint || "").slice(0, 8),
      k.created_at || now(),
      k.last_used_at || null,
      k.revoked ? 1 : 0,
      k.rate_limit_rpm | 0,
      k.rate_limit_rpd | 0,
      k.request_count | 0,
      k.prompt_tokens | 0,
      k.completion_tokens | 0
    ]
  );
}
__name(importApiKey, "importApiKey");
async function findApiKeyByHash(store, hash) {
  const h = hotOf(store);
  const nowMs = Date.now();
  const hit = h.auth.get(hash);
  if (fresh(hit, nowMs)) return { ...hit.value };
  const row = await store.first("SELECT * FROM api_keys WHERE key_hash = ? AND revoked = 0", [hash]);
  if (row) {
    if (h.auth.size >= 500) h.auth.delete(h.auth.keys().next().value);
    h.auth.set(hash, { at: nowMs, value: row });
  }
  return row;
}
__name(findApiKeyByHash, "findApiKeyByHash");
async function revokeApiKey(store, id8) {
  invalidateHot(store, "auth");
  const r = await store.run("UPDATE api_keys SET revoked = 1 WHERE id = ?", [id8]);
  return r.changes > 0;
}
__name(revokeApiKey, "revokeApiKey");
async function deleteApiKey(store, id8) {
  invalidateHot(store, "auth");
  const r = await store.run("DELETE FROM api_keys WHERE id = ?", [id8]);
  return r.changes > 0;
}
__name(deleteApiKey, "deleteApiKey");
async function recordApiKeyUsage(store, id8, promptTokens, completionTokens) {
  await store.run(
    `UPDATE api_keys SET
       request_count = request_count + 1,
       prompt_tokens = prompt_tokens + ?,
       completion_tokens = completion_tokens + ?,
       last_used_at = ?
     WHERE id = ?`,
    [promptTokens | 0, completionTokens | 0, now(), id8]
  );
}
__name(recordApiKeyUsage, "recordApiKeyUsage");
async function loadRoutingState(store) {
  const row = await store.first("SELECT state FROM routing_state WHERE id = 1", []);
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.state);
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}
__name(loadRoutingState, "loadRoutingState");
async function saveRoutingState(store, rows) {
  await store.run(
    `INSERT INTO routing_state (id, state, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
    [JSON.stringify(rows || []), now()]
  );
}
__name(saveRoutingState, "saveRoutingState");
async function clearRoutingState(store) {
  await store.run("DELETE FROM routing_state WHERE id = 1", []);
}
__name(clearRoutingState, "clearRoutingState");
async function insertRequestLog(store, e) {
  await store.run(
    `INSERT INTO request_log
       (ts, api_key_id, requested_model, provider_id, model_id, key_index, attempt,
        status, latency_ms, stream, format, fallback_reason, error_code, profile,
        prompt_tokens, completion_tokens, cost_usd, list_usd, gen_ms, tok_per_sec, client)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    // `ts` may be supplied: a streaming row is written when the stream ends,
    // but belongs at the moment the request began.
    [
      e.ts || now(),
      e.api_key_id || null,
      e.requested_model || null,
      e.provider_id || null,
      e.model_id || null,
      e.key_index == null ? null : e.key_index | 0,
      e.attempt || 1,
      e.status == null ? null : e.status | 0,
      e.latency_ms == null ? null : e.latency_ms | 0,
      e.stream ? 1 : 0,
      e.format || "openai",
      e.fallback_reason || null,
      e.error_code || null,
      e.profile || null,
      e.prompt_tokens == null ? null : e.prompt_tokens | 0,
      e.completion_tokens == null ? null : e.completion_tokens | 0,
      e.cost_usd == null ? null : Number(e.cost_usd),
      e.list_usd == null ? null : Number(e.list_usd),
      e.gen_ms == null ? null : e.gen_ms | 0,
      e.tok_per_sec == null ? null : Number(e.tok_per_sec),
      e.client ? String(e.client).slice(0, 320) : null
    ]
  );
}
__name(insertRequestLog, "insertRequestLog");
async function requestStats(store, limit = 500) {
  return store.all(
    "SELECT ts, status, latency_ms, provider_id, stream, prompt_tokens, completion_tokens, cost_usd, list_usd FROM request_log ORDER BY id DESC LIMIT ?",
    [Math.min(limit | 0 || 500, 2e3)]
  );
}
__name(requestStats, "requestStats");
async function reliabilitySince(store, sinceIso) {
  const rows = await store.all(
    `SELECT requested_model, status, latency_ms, stream,
            prompt_tokens, completion_tokens, cost_usd, list_usd
       FROM request_log WHERE ts >= ? ORDER BY id DESC LIMIT ?`,
    [sinceIso, LOG_KEEP + 1]
  );
  const makeSummary = /* @__PURE__ */ __name(() => ({
    requests: 0,
    successes: 0,
    ttft: [],
    prompt_tokens: 0,
    completion_tokens: 0,
    cost_usd: 0,
    list_usd: 0
  }), "makeSummary");
  const add = /* @__PURE__ */ __name((summary, row) => {
    summary.requests++;
    const status = Number(row.status);
    if (status >= 200 && status < 300) summary.successes++;
    if (Number(row.stream) === 1 && row.latency_ms != null) {
      const latency = Number(row.latency_ms);
      if (Number.isFinite(latency) && latency >= 0) summary.ttft.push(latency);
    }
    summary.prompt_tokens += Number(row.prompt_tokens) || 0;
    summary.completion_tokens += Number(row.completion_tokens) || 0;
    summary.cost_usd += Number(row.cost_usd) || 0;
    summary.list_usd += Number(row.list_usd) || 0;
  }, "add");
  const finish = /* @__PURE__ */ __name((summary) => {
    const samples = summary.ttft.sort((a, b) => a - b);
    const middle = Math.floor(samples.length / 2);
    const ttftMedian = samples.length ? samples.length % 2 ? samples[middle] : (samples[middle - 1] + samples[middle]) / 2 : null;
    return {
      requests: summary.requests,
      successes: summary.successes,
      success_rate: summary.requests ? Math.round(summary.successes * 1e3 / summary.requests) / 10 : null,
      ttft_median_ms: ttftMedian,
      ttft_samples: samples.length,
      prompt_tokens: summary.prompt_tokens,
      completion_tokens: summary.completion_tokens,
      cost_usd: summary.cost_usd,
      list_usd: summary.list_usd
    };
  }, "finish");
  const overall = makeSummary();
  const byRequestedModel = /* @__PURE__ */ new Map();
  for (const row of rows) {
    add(overall, row);
    const name = String(row.requested_model || "").trim();
    if (!name) continue;
    let summary = byRequestedModel.get(name);
    if (!summary) {
      summary = makeSummary();
      byRequestedModel.set(name, summary);
    }
    add(summary, row);
  }
  return {
    overall: finish(overall),
    requested_models: Array.from(byRequestedModel, ([model, summary]) => ({
      model,
      ...finish(summary)
    })),
    truncated: rows.length > LOG_KEEP
  };
}
__name(reliabilitySince, "reliabilitySince");
async function usageSince(store, sinceIso) {
  const row = await store.first(
    `SELECT COUNT(*) AS requests,
            COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
            COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
            COALESCE(SUM(cost_usd), 0) AS cost_usd,
            COALESCE(SUM(list_usd), 0) AS list_usd
       FROM request_log WHERE ts >= ? AND status >= 200 AND status < 300`,
    [sinceIso]
  );
  return {
    requests: (row && row.requests) | 0,
    prompt_tokens: (row && row.prompt_tokens) | 0,
    completion_tokens: (row && row.completion_tokens) | 0,
    cost_usd: Number(row && row.cost_usd || 0),
    list_usd: Number(row && row.list_usd || 0)
  };
}
__name(usageSince, "usageSince");
async function usageByPair(store, sinceIso, limit = 12) {
  return store.all(
    `SELECT provider_id, model_id, COUNT(*) AS requests,
            COALESCE(SUM(prompt_tokens), 0) + COALESCE(SUM(completion_tokens), 0) AS tokens,
            COALESCE(SUM(cost_usd), 0) AS cost_usd, COALESCE(SUM(list_usd), 0) AS list_usd
       FROM request_log
      WHERE ts >= ? AND status >= 200 AND status < 300 AND provider_id IS NOT NULL
      GROUP BY provider_id, model_id
      ORDER BY tokens DESC, requests DESC
      LIMIT ?`,
    [sinceIso, Math.min(limit | 0 || 12, 50)]
  );
}
__name(usageByPair, "usageByPair");
async function searchRequestLog(store, opts = {}) {
  const where = [];
  const params = [];
  if (opts.status === "failed") where.push("(status IS NULL OR status < 200 OR status >= 300)");
  else if (opts.status === "ok") where.push("(status >= 200 AND status < 300)");
  if (opts.format) {
    where.push("format = ?");
    params.push(String(opts.format));
  }
  if (opts.stream === true) where.push("stream = 1");
  if (opts.q) {
    where.push("(requested_model LIKE ? OR model_id LIKE ? OR provider_id LIKE ? OR client LIKE ?)");
    const like = "%" + String(opts.q).replace(/[%_]/g, "") + "%";
    params.push(like, like, like, like);
  }
  const limit = Math.min(opts.limit | 0 || 100, 500);
  params.push(limit);
  return store.all(
    "SELECT * FROM request_log" + (where.length ? " WHERE " + where.join(" AND ") : "") + " ORDER BY id DESC LIMIT ?",
    params
  );
}
__name(searchRequestLog, "searchRequestLog");
var LOG_KEEP = 5e3;
function maybeTrimRequestLog(store, chance = 0.02) {
  if (Math.random() >= chance) return Promise.resolve();
  return trimRequestLog(store, LOG_KEEP).catch(() => {
  });
}
__name(maybeTrimRequestLog, "maybeTrimRequestLog");
async function trimRequestLog(store, keep = 5e3) {
  await store.run(
    "DELETE FROM request_log WHERE id <= (SELECT MAX(id) - ? FROM request_log)",
    [Math.max(keep | 0, 100)]
  );
}
__name(trimRequestLog, "trimRequestLog");
function safeParse(text, fallback) {
  try {
    const v = JSON.parse(text);
    return v == null ? fallback : v;
  } catch (_) {
    return fallback;
  }
}
__name(safeParse, "safeParse");
async function createUser(store, u) {
  await store.run(
    `INSERT INTO users (id, email, name, password_hash, session_salt, plan, plan_expires_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      u.id,
      u.email,
      u.name || "",
      u.password_hash,
      u.session_salt,
      u.plan || "free",
      u.plan_expires_at || null,
      u.status || "active",
      now()
    ]
  );
}
__name(createUser, "createUser");
async function getUserById(store, id8) {
  return store.first("SELECT * FROM users WHERE id = ?", [id8]);
}
__name(getUserById, "getUserById");
async function getUserByEmail(store, email) {
  return store.first("SELECT * FROM users WHERE email = ?", [String(email || "").toLowerCase()]);
}
__name(getUserByEmail, "getUserByEmail");
async function listUsers(store, limit = 200) {
  return store.all("SELECT * FROM users ORDER BY created_at DESC LIMIT ?", [Math.min(limit | 0 || 200, 1e3)]);
}
__name(listUsers, "listUsers");
async function countUsers(store) {
  const row = await store.first("SELECT COUNT(*) AS n FROM users", []);
  return (row && row.n) | 0;
}
__name(countUsers, "countUsers");
async function updateUserPlan(store, id8, plan, expiresAt) {
  await store.run("UPDATE users SET plan = ?, plan_expires_at = ? WHERE id = ?", [plan, expiresAt || null, id8]);
}
__name(updateUserPlan, "updateUserPlan");
async function updateUserStatus(store, id8, status) {
  await store.run("UPDATE users SET status = ? WHERE id = ?", [status, id8]);
}
__name(updateUserStatus, "updateUserStatus");
async function touchUserLogin(store, id8) {
  await store.run("UPDATE users SET last_login_at = ? WHERE id = ?", [now(), id8]);
}
__name(touchUserLogin, "touchUserLogin");
async function setKeyOwner(store, apiKeyId, userId) {
  invalidateHot(store, "auth");
  await store.run(
    `INSERT INTO key_owners (api_key_id, user_id, created_at) VALUES (?, ?, ?)
     ON CONFLICT(api_key_id) DO UPDATE SET user_id = excluded.user_id`,
    [apiKeyId, userId, now()]
  );
}
__name(setKeyOwner, "setKeyOwner");
async function getKeyOwner(store, apiKeyId) {
  const h = hotOf(store);
  const nowMs = Date.now();
  const hit = h.owners.get(apiKeyId);
  if (fresh(hit, nowMs)) return hit.value;
  const row = await store.first("SELECT user_id FROM key_owners WHERE api_key_id = ?", [apiKeyId]);
  const value = row ? row.user_id : null;
  if (h.owners.size >= 2e3) h.owners.delete(h.owners.keys().next().value);
  h.owners.set(apiKeyId, { at: nowMs, value });
  return value;
}
__name(getKeyOwner, "getKeyOwner");
async function listUserKeys(store, userId) {
  return store.all(
    `SELECT k.id, k.name, k.key_hint, k.created_at, k.last_used_at, k.revoked,
            k.rate_limit_rpm, k.rate_limit_rpd, k.request_count, k.prompt_tokens, k.completion_tokens
       FROM api_keys k JOIN key_owners o ON o.api_key_id = k.id
      WHERE o.user_id = ? ORDER BY k.created_at DESC`,
    [userId]
  );
}
__name(listUserKeys, "listUserKeys");
async function keyCountsByUser(store) {
  const rows = await store.all(
    `SELECT o.user_id AS user_id, COUNT(*) AS n
       FROM key_owners o JOIN api_keys k ON k.id = o.api_key_id
      WHERE k.revoked = 0 GROUP BY o.user_id`,
    []
  );
  return rows;
}
__name(keyCountsByUser, "keyCountsByUser");
function hourKey(ms) {
  return new Date(ms).toISOString().slice(0, 13);
}
__name(hourKey, "hourKey");
async function recordAccountUsage(store, userId, d = {}) {
  await store.run(
    `INSERT INTO account_usage (user_id, hour, requests, prompt_tokens, completion_tokens)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, hour) DO UPDATE SET
       requests = requests + excluded.requests,
       prompt_tokens = prompt_tokens + excluded.prompt_tokens,
       completion_tokens = completion_tokens + excluded.completion_tokens`,
    [userId, hourKey(Date.now()), d.requests | 0, d.prompt_tokens | 0, d.completion_tokens | 0]
  );
}
__name(recordAccountUsage, "recordAccountUsage");
async function accountUsageWindow(store, userId, windowHours) {
  const since = hourKey(Date.now() - Math.max(1, windowHours | 0) * 36e5);
  const row = await store.first(
    `SELECT COALESCE(SUM(requests), 0) AS requests,
            COALESCE(SUM(prompt_tokens), 0) + COALESCE(SUM(completion_tokens), 0) AS tokens,
            MIN(hour) AS oldest
       FROM account_usage WHERE user_id = ? AND hour >= ?`,
    [userId, since]
  );
  return {
    requests: (row && row.requests) | 0,
    tokens: (row && row.tokens) | 0,
    // The bucket that falls out of the window first -- when the budget starts
    // coming back, which is what a 429's Retry-After should say.
    oldest: row && row.oldest || null
  };
}
__name(accountUsageWindow, "accountUsageWindow");
async function accountUsageByUser(store, windowHours) {
  const since = hourKey(Date.now() - Math.max(1, windowHours | 0) * 36e5);
  return store.all(
    `SELECT user_id,
            COALESCE(SUM(requests), 0) AS requests,
            COALESCE(SUM(prompt_tokens), 0) + COALESCE(SUM(completion_tokens), 0) AS tokens
       FROM account_usage WHERE hour >= ? GROUP BY user_id`,
    [since]
  );
}
__name(accountUsageByUser, "accountUsageByUser");
function maybePruneAccountUsage(store, chance = 0.02) {
  if (Math.random() >= chance) return Promise.resolve();
  return pruneAccountUsage(store, 24 * 32).catch(() => {
  });
}
__name(maybePruneAccountUsage, "maybePruneAccountUsage");
async function pruneAccountUsage(store, keepHours) {
  const since = hourKey(Date.now() - Math.max(24, keepHours | 0) * 36e5);
  await store.run("DELETE FROM account_usage WHERE hour < ?", [since]);
}
__name(pruneAccountUsage, "pruneAccountUsage");
async function insertOrder(store, o) {
  await store.run(
    `INSERT INTO orders (id, user_id, plan, days, amount_minor, currency, provider, reference, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO NOTHING`,
    [
      o.id,
      o.user_id,
      o.plan || "pro",
      o.days | 0 || 30,
      o.amount_minor | 0,
      o.currency || "USD",
      o.provider || "paystack",
      o.reference || "",
      o.status || "pending",
      now()
    ]
  );
}
__name(insertOrder, "insertOrder");
async function getOrderByReference(store, reference) {
  return store.first("SELECT * FROM orders WHERE reference = ?", [reference]);
}
__name(getOrderByReference, "getOrderByReference");
async function markOrderPaid(store, id8, reference) {
  const r = await store.run(
    `UPDATE orders SET status = 'paid', paid_at = ?, reference = CASE WHEN ? = '' THEN reference ELSE ? END
      WHERE id = ? AND status != 'paid'`,
    [now(), reference || "", reference || "", id8]
  );
  return r.changes > 0;
}
__name(markOrderPaid, "markOrderPaid");
async function listUserOrders(store, userId, limit = 20) {
  return store.all("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?", [userId, Math.min(limit | 0 || 20, 100)]);
}
__name(listUserOrders, "listUserOrders");

// src/config.js
var memo = { cfg: null, at: 0 };
function seedConfig() {
  return validateConfig({
    version: 1,
    generated_at: (/* @__PURE__ */ new Date(0)).toISOString(),
    providers: [],
    aliases: [],
    allow_empty: true
  });
}
__name(seedConfig, "seedConfig");
async function loadConfig(store, { force = false } = {}) {
  if (memo.cfg && !force) return memo.cfg;
  const stored = await getConfig(store);
  if (stored) {
    memo = { cfg: stored, at: Date.now() };
    return stored;
  }
  try {
    const seeded = seedConfig();
    await putConfig(store, seeded);
    memo = { cfg: { ...seeded, fetched_at: (/* @__PURE__ */ new Date()).toISOString() }, at: Date.now() };
    return memo.cfg;
  } catch (err) {
    console.error("catalog could not be stored:", err && err.message ? err.message : String(err));
    return null;
  }
}
__name(loadConfig, "loadConfig");
function validateConfig(body) {
  if (!body || typeof body !== "object") throw new Error("config is not an object");
  if (!Number.isFinite(Number(body.version))) throw new Error("config.version is missing or not a number");
  if (!body.generated_at) throw new Error("config.generated_at is missing");
  if (!Array.isArray(body.providers)) throw new Error("config.providers is not an array");
  const providers2 = [];
  for (const p of body.providers) {
    if (!p || typeof p !== "object") throw new Error("a provider entry is not an object");
    if (!p.provider_id) throw new Error("a provider is missing provider_id");
    if (!p.base_url) throw new Error("provider " + p.provider_id + " is missing base_url");
    if (!Array.isArray(p.models)) throw new Error("provider " + p.provider_id + " has no models array");
    const models = [];
    for (const m of p.models) {
      if (!m || !m.model_id) throw new Error("provider " + p.provider_id + " has a model with no model_id");
      models.push({ ...m, key: m.key || normalizeModelKey(m.model_id) });
    }
    if (models.length) providers2.push({ ...p, api: p.api === "anthropic" || p.api === "kiro" || p.api === "qoder" ? p.api : "openai", models });
  }
  if (!providers2.length && body.allow_empty !== true) throw new Error("config contains no usable providers");
  const aliases = [];
  for (const a of Array.isArray(body.aliases) ? body.aliases : []) {
    if (!a || !a.alias || !a.match) continue;
    aliases.push({ alias: a.alias, match: a.match, strategy: a.strategy || "round_robin", order_rank: a.order_rank || 0 });
  }
  return { version: Number(body.version), generated_at: String(body.generated_at), providers: providers2, aliases };
}
__name(validateConfig, "validateConfig");
var MODEL_ID_VARIANT_TOKENS = [
  "free",
  "latest",
  "preview",
  "beta",
  "stable",
  "nitro",
  "extended",
  "online",
  "it",
  "instruct",
  "chat",
  "hf",
  "fast",
  "fp8",
  "fp16",
  "bf16",
  "int8",
  "int4",
  "awq",
  "gptq",
  "gguf",
  "q4",
  "q8"
];
var MODEL_ID_VENDOR_TOKENS = [
  "meta",
  "mistral",
  "mistralai",
  "qwen",
  "alibaba",
  "google",
  "openai",
  "deepseek",
  "nvidia",
  "microsoft",
  "ibm",
  "cohere",
  "moonshot",
  "moonshotai",
  "zai",
  "zhipu",
  "thudm",
  "inclusionai",
  "stepfun",
  "minimax",
  "baidu",
  "tencent",
  "xai",
  "anthropic",
  "internlm",
  "allenai",
  "perplexity"
];
function normalizeModelKey(modelId) {
  const full = String(modelId || "").toLowerCase().trim();
  const key = modelKeyOf(full, true);
  if (MODEL_ID_VARIANT_TOKENS.indexOf(key) !== -1) return modelKeyOf(full, false);
  return key;
}
__name(normalizeModelKey, "normalizeModelKey");
function modelKeyOf(id8, stripPath) {
  let s = id8;
  if (!s) return "";
  if (stripPath && s.indexOf("/") !== -1) s = s.slice(s.lastIndexOf("/") + 1);
  s = s.replace(/^@+/, "").replace(/:/g, "-");
  s = s.replace(/[-_.]\d{1,2}[-_.](19|20)\d{2}$/, "");
  s = s.replace(/[-_.](19|20)\d{2}([-_.]\d{1,2}){0,2}$/, "");
  const words = s.split(/[-_.\s]+/).filter(Boolean);
  if (words.length > 1 && /^\d{4}$/.test(words[words.length - 1])) words.pop();
  while (words.length > 1 && MODEL_ID_VARIANT_TOKENS.indexOf(words[words.length - 1]) !== -1) {
    words.pop();
  }
  if (words.length > 2 && MODEL_ID_VENDOR_TOKENS.indexOf(words[0]) !== -1) {
    const remainder = words.slice(1).join("").replace(/[^a-z0-9]/g, "");
    if (remainder.length >= 8) words.shift();
  }
  return words.join("").replace(/[^a-z0-9]/g, "");
}
__name(modelKeyOf, "modelKeyOf");

// src/lib/affinity.js
var AFFINITY_TTL_MS = 2 * 60 * 60 * 1e3;
var AFFINITY_MAX = 5e3;
var sessions = /* @__PURE__ */ new Map();
function resetAffinity() {
  sessions.clear();
}
__name(resetAffinity, "resetAffinity");
function affinityFor(key, nowMs = Date.now()) {
  if (!key) return null;
  const s = sessions.get(key);
  if (!s) return null;
  if (nowMs - s.at > AFFINITY_TTL_MS) {
    sessions.delete(key);
    return null;
  }
  return s;
}
__name(affinityFor, "affinityFor");
function rememberAffinity(key, providerId, modelId, nowMs = Date.now()) {
  if (!key || !providerId || !modelId) return;
  sessions.delete(key);
  sessions.set(key, { provider_id: providerId, model_id: modelId, at: nowMs });
  while (sessions.size > AFFINITY_MAX) sessions.delete(sessions.keys().next().value);
}
__name(rememberAffinity, "rememberAffinity");
function sessionKey(surface, body, scope) {
  if (!body || typeof body !== "object") return null;
  const named = clientSessionId(surface, body);
  const basis = named ? "id:" + named : seedText(surface, body);
  if (!basis) return null;
  return [scope && scope.apiKeyId, String(body.model || ""), surface, fnv1a(basis)].join("|");
}
__name(sessionKey, "sessionKey");
function clientSessionId(surface, body) {
  const pick = /* @__PURE__ */ __name((v) => typeof v === "string" && v.trim() ? v.trim() : null, "pick");
  const meta = body.metadata && typeof body.metadata === "object" ? body.metadata : {};
  if (surface === "anthropic") return pick(meta.user_id) || pick(meta.session_id);
  return pick(body.prompt_cache_key) || pick(meta.session_id) || pick(body.user);
}
__name(clientSessionId, "clientSessionId");
function seedText(surface, body) {
  if (surface === "responses") {
    const parts = [flat(body.instructions)];
    const input = body.input;
    if (typeof input === "string") parts.push(input);
    else if (Array.isArray(input)) {
      const first = input.find((i) => i && (i.role === "user" || !i.type && i.role));
      if (first) parts.push(flat(first.content));
    }
    return parts.join("\n").trim() || null;
  }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const system = surface === "anthropic" ? flat(body.system) : messages.filter((m) => m && (m.role === "system" || m.role === "developer")).map((m) => flat(m.content)).join("\n");
  const firstUser = messages.find((m) => m && m.role === "user");
  const text = [system, firstUser ? flat(firstUser.content) : ""].join("\n").trim();
  return text || null;
}
__name(seedText, "seedText");
function flat(v) {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map((b) => typeof b === "string" ? b : b && (b.text || b.input_text) || "").join("\n");
  if (typeof v === "object" && typeof v.text === "string") return v.text;
  return "";
}
__name(flat, "flat");
function fnv1a(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0") + ":" + s.length;
}
__name(fnv1a, "fnv1a");

// src/state.js
var providers = /* @__PURE__ */ new Map();
var dirty = false;
var CIRCUIT = { CLOSED: "CLOSED", OPEN: "OPEN", HALF_OPEN: "HALF-OPEN" };
var FAIL_THRESHOLD = 5;
var OPEN_MS = 60 * 1e3;
var OPEN_MAX_MS = 30 * 60 * 1e3;
var PROBE_MS = 30 * 1e3;
var PROBE_HOLD_MS = 90 * 1e3;
var KEY_COOLDOWN_MS = 60 * 1e3;
var KEY_COOLDOWN_MAX_MS = 60 * 60 * 1e3;
var BAD_KEY_COOLDOWN_MS = 15 * 60 * 1e3;
var BAD_KEY_DISABLE_AFTER = 2;
var BAD_KEY_STRIKE_GAP_MS = 60 * 1e3;
var MODEL_OPEN_MS = 5 * 60 * 1e3;
var MODEL_OPEN_MAX_MS = 60 * 60 * 1e3;
function modelOpenWindow(failCount) {
  return Math.min(MODEL_OPEN_MAX_MS, MODEL_OPEN_MS * Math.pow(2, Math.max(0, (failCount | 0) - 1)));
}
__name(modelOpenWindow, "modelOpenWindow");
var TOOL_DEMOTION_MS = 10 * 60 * 1e3;
var TOOL_DEMOTION_PENALTY = 80;
var EWMA_ALPHA = 0.3;
var MIN_SAMPLES = 3;
function providerState(providerId) {
  let s = providers.get(providerId);
  if (!s) {
    s = {
      provider_id: providerId,
      circuit: CIRCUIT.CLOSED,
      failCount: 0,
      successCount: 0,
      // Consecutive opens without an intervening success; sets the window.
      opens: 0,
      openedAt: 0,
      cooldownUntil: 0,
      // While HALF-OPEN: the one in-flight probe holds the slot until this.
      probeUntil: 0,
      lastError: "",
      pointer: 0,
      keys: /* @__PURE__ */ new Map(),
      // key_index -> { cooldownUntil, failCount, dead }
      models: /* @__PURE__ */ new Map()
      // model_id  -> per-pair health, see modelState()
    };
    providers.set(providerId, s);
  }
  return s;
}
__name(providerState, "providerState");
function modelState(providerId, modelId) {
  const p = providerState(providerId);
  let m = p.models.get(modelId);
  if (!m) {
    m = {
      failCount: 0,
      // consecutive benching failures on this pair
      cooldownUntil: 0,
      // pair-level circuit
      samples: 0,
      // observations feeding the EWMAs
      successRate: 1,
      // EWMA of 1 (served) / 0 (failed)
      latencyMs: 0,
      // EWMA of time-to-first-meaningful-byte, 0 = unknown
      throughput: 0,
      // EWMA of generation speed in tokens/sec, 0 = unknown
      // Quota accounting against the catalog's per-key rpm/rpd, so a key's
      // budget is skipped BEFORE it costs a 429, not after.
      minuteAt: 0,
      minuteCount: 0,
      dayAt: 0,
      dayCount: 0,
      // Tool-loop health: a pair can serve plain chat all day and still be
      // unable to carry an agent loop (Gemini rejects a tool history without
      // its thought signatures; some keyless proxies return an empty stream
      // for one). Tracked separately from the circuit because the provider
      // itself is healthy -- this model just cannot sustain that traffic.
      toolFails: 0,
      toolFailsUntil: 0
    };
    p.models.set(modelId, m);
  }
  return m;
}
__name(modelState, "modelState");
function keyState(providerId, index) {
  const p = providerState(providerId);
  let k = p.keys.get(index);
  if (!k) {
    k = {
      cooldownUntil: 0,
      failCount: 0,
      dead: false,
      deadCount: 0,
      disabled: false,
      lastBadAt: 0,
      // Per-key quota counters, in the same windows the pair-level ones use.
      // The pair counters answer "is this model's whole budget gone"; these
      // answer "is THIS credential's share gone", which is what lets the pool
      // rotate onto the fresh account before the spent one costs a 429.
      minuteAt: 0,
      minuteCount: 0,
      dayAt: 0,
      dayCount: 0
    };
    p.keys.set(index, k);
  }
  return k;
}
__name(keyState, "keyState");
function forgetPositions(providerId) {
  const p = providers.get(providerId);
  if (!p || !p.keys.size) return;
  p.keys.clear();
  p.pointer = 0;
  dirty = true;
}
__name(forgetPositions, "forgetPositions");
var pendingDisables = /* @__PURE__ */ new Map();
function notePendingDisable(providerId, index, reason) {
  pendingDisables.set(providerId + "|" + index, { provider_id: providerId, index, reason });
}
__name(notePendingDisable, "notePendingDisable");
function drainPendingDisables() {
  if (!pendingDisables.size) return [];
  const out = [...pendingDisables.values()];
  pendingDisables.clear();
  return out;
}
__name(drainPendingDisables, "drainPendingDisables");
function setKeyDisabled(providerId, index, disabled) {
  if (!disabled) {
    const live = providers.get(providerId);
    const k = live && live.keys.get(index);
    if (!k || !k.disabled) return false;
    k.disabled = false;
    k.deadCount = 0;
    k.lastBadAt = 0;
    k.dead = false;
    k.cooldownUntil = 0;
    dirty = true;
    return false;
  }
  const on2 = keyState(providerId, index);
  if (!on2.disabled) {
    on2.disabled = true;
    dirty = true;
  }
  return true;
}
__name(setKeyDisabled, "setKeyDisabled");
function disableKeyHere(providerId, index, reason) {
  const k = keyState(providerId, index);
  k.disabled = true;
  notePendingDisable(providerId, index, reason);
  dirty = true;
}
__name(disableKeyHere, "disableKeyHere");
function isKeyDisabled(providerId, index) {
  const p = providers.get(providerId);
  const k = p && p.keys.get(index);
  return !!(k && k.disabled);
}
__name(isKeyDisabled, "isKeyDisabled");
function usableKeyCount(providerId, keyCount2) {
  const total = Math.max(0, keyCount2 | 0);
  const p = providers.get(providerId);
  if (!p) return total;
  let off2 = 0;
  for (const [index, k] of p.keys) if (k.disabled && index < total) off2++;
  return Math.max(0, total - off2);
}
__name(usableKeyCount, "usableKeyCount");
function readyKeyCount(providerId, keyCount2, nowMs = Date.now()) {
  const total = usableKeyCount(providerId, keyCount2);
  const p = providers.get(providerId);
  if (!p) return total;
  let parked = 0;
  for (const [index, k] of p.keys) {
    if (index < total && !k.disabled && k.cooldownUntil && nowMs < k.cooldownUntil) parked++;
  }
  return Math.max(0, total - parked);
}
__name(readyKeyCount, "readyKeyCount");
function circuitAllows(providerId, nowMs = Date.now()) {
  const s = providerState(providerId);
  if (s.circuit === CIRCUIT.CLOSED) return true;
  if (s.circuit === CIRCUIT.OPEN) return nowMs >= s.cooldownUntil;
  return nowMs >= s.probeUntil;
}
__name(circuitAllows, "circuitAllows");
function claimAttempt(providerId, nowMs = Date.now()) {
  const s = providerState(providerId);
  if (s.circuit === CIRCUIT.CLOSED) return true;
  if (s.circuit === CIRCUIT.OPEN) {
    if (nowMs < s.cooldownUntil) return true;
    s.circuit = CIRCUIT.HALF_OPEN;
    s.probeUntil = nowMs + PROBE_HOLD_MS;
    dirty = true;
    return true;
  }
  if (nowMs < s.probeUntil) return false;
  s.probeUntil = nowMs + PROBE_HOLD_MS;
  dirty = true;
  return true;
}
__name(claimAttempt, "claimAttempt");
function modelAllows(providerId, modelId, nowMs = Date.now()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return !m || nowMs >= m.cooldownUntil;
}
__name(modelAllows, "modelAllows");
function openWindow(opens) {
  return Math.min(OPEN_MAX_MS, OPEN_MS * Math.pow(2, Math.max(0, opens - 1)));
}
__name(openWindow, "openWindow");
function recordSuccess(providerId, keyIndex, opts = {}) {
  const s = providerState(providerId);
  s.circuit = CIRCUIT.CLOSED;
  s.failCount = 0;
  s.opens = 0;
  s.successCount++;
  s.cooldownUntil = 0;
  s.probeUntil = 0;
  s.lastError = "";
  const k = keyState(providerId, keyIndex);
  k.failCount = 0;
  k.dead = false;
  k.deadCount = 0;
  k.lastBadAt = 0;
  k.cooldownUntil = 0;
  if (opts.modelId) {
    const m = modelState(providerId, opts.modelId);
    m.failCount = 0;
    m.cooldownUntil = 0;
    observe(m, 1, opts.latencyMs);
  }
  dirty = true;
}
__name(recordSuccess, "recordSuccess");
function recordFailure(providerId, keyIndex, kind, message, opts = {}) {
  const nowMs = opts.nowMs || Date.now();
  const s = providerState(providerId);
  s.lastError = String(message || kind).slice(0, 200);
  const k = keyState(providerId, keyIndex);
  dirty = true;
  if (kind === "rate_limit") {
    k.failCount++;
    k.cooldownUntil = nowMs + rateLimitCooldown(opts, nowMs);
    return;
  }
  if (kind === "bad_key") {
    k.failCount++;
    k.dead = true;
    k.cooldownUntil = nowMs + BAD_KEY_COOLDOWN_MS;
    if (k.lastBadAt && nowMs - k.lastBadAt < BAD_KEY_STRIKE_GAP_MS) return;
    k.lastBadAt = nowMs;
    k.deadCount++;
    if (k.deadCount >= BAD_KEY_DISABLE_AFTER) {
      disableKeyHere(providerId, keyIndex, "rejected by the service (HTTP 401/403)");
    }
    return;
  }
  if (kind === "caller") {
    return;
  }
  if (kind === "unavailable") {
    if (opts.status === 402) k.cooldownUntil = nowMs + untilUtcMidnight(nowMs);
    if (opts.modelId) {
      const m = modelState(providerId, opts.modelId);
      observe(m, 0);
      m.failCount++;
      m.cooldownUntil = nowMs + modelOpenWindow(m.failCount);
    }
    return;
  }
  k.failCount++;
  s.failCount++;
  if (opts.modelId) {
    const m = modelState(providerId, opts.modelId);
    observe(m, 0);
    if (kind !== "transport") {
      m.failCount++;
      m.cooldownUntil = nowMs + modelOpenWindow(m.failCount);
    }
  }
  if (s.circuit === CIRCUIT.HALF_OPEN || s.failCount >= FAIL_THRESHOLD) {
    s.opens++;
    s.circuit = CIRCUIT.OPEN;
    s.openedAt = nowMs;
    s.cooldownUntil = nowMs + openWindow(s.opens);
    s.probeUntil = 0;
  }
}
__name(recordFailure, "recordFailure");
function untilUtcMidnight(nowMs) {
  const next = new Date(nowMs);
  next.setUTCHours(24, 0, 0, 0);
  return next.getTime() - nowMs;
}
__name(untilUtcMidnight, "untilUtcMidnight");
function rateLimitCooldown(opts, nowMs) {
  if (opts.dailyQuota) return Math.max(KEY_COOLDOWN_MS, untilUtcMidnight(nowMs));
  const ra = Number(opts.retryAfterMs);
  if (Number.isFinite(ra) && ra > 0) return Math.min(KEY_COOLDOWN_MAX_MS, Math.max(5e3, ra));
  return KEY_COOLDOWN_MS;
}
__name(rateLimitCooldown, "rateLimitCooldown");
function observe(m, ok, latencyMs) {
  m.samples++;
  m.successRate = m.samples === 1 ? ok : m.successRate + EWMA_ALPHA * (ok - m.successRate);
  if (ok && Number.isFinite(latencyMs) && latencyMs > 0) {
    m.latencyMs = m.latencyMs ? m.latencyMs + EWMA_ALPHA * (latencyMs - m.latencyMs) : latencyMs;
  }
}
__name(observe, "observe");
function recordThroughput(providerId, modelId, tokPerSec) {
  const t = Number(tokPerSec);
  if (!(t > 0) || !Number.isFinite(t)) return;
  const m = modelState(providerId, modelId);
  m.throughput = m.throughput ? m.throughput + EWMA_ALPHA * (t - m.throughput) : t;
  dirty = true;
}
__name(recordThroughput, "recordThroughput");
function successRate(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m && m.samples >= MIN_SAMPLES ? m.successRate : null;
}
__name(successRate, "successRate");
function latencyOf(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m ? m.latencyMs : 0;
}
__name(latencyOf, "latencyOf");
function throughputOf(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m ? m.throughput : 0;
}
__name(throughputOf, "throughputOf");
function quotaAllows(providerId, modelId, limits, keyCount2, nowMs = Date.now()) {
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (!rpm && !rpd) return true;
  const m = modelState(providerId, modelId);
  const shares = Math.max(1, keyCount2 | 0);
  rollWindows(m, nowMs);
  if (rpm && m.minuteCount >= rpm * shares) return false;
  if (rpd && m.dayCount >= rpd * shares) return false;
  return true;
}
__name(quotaAllows, "quotaAllows");
function quotaHeadroom(providerId, modelId, limits, keyCount2, nowMs = Date.now()) {
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (!rpm && !rpd) return 1;
  const m = modelState(providerId, modelId);
  const shares = Math.max(1, keyCount2 | 0);
  rollWindows(m, nowMs);
  let left = 1;
  if (rpm) left = Math.min(left, 1 - m.minuteCount / (rpm * shares));
  if (rpd) left = Math.min(left, 1 - m.dayCount / (rpd * shares));
  return Math.max(0, left);
}
__name(quotaHeadroom, "quotaHeadroom");
var UNMETERED_DAILY = 200;
function usageShare(providerId, modelId, limits, keyCount2, nowMs = Date.now()) {
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (rpm || rpd) return 1 - quotaHeadroom(providerId, modelId, limits, keyCount2, nowMs);
  const m = modelState(providerId, modelId);
  rollWindows(m, nowMs);
  return m.dayCount / (UNMETERED_DAILY * Math.max(1, keyCount2 | 0));
}
__name(usageShare, "usageShare");
function recordSlow(providerId, modelId, ms) {
  if (!(ms > 0)) return;
  const m = modelState(providerId, modelId);
  m.latencyMs = m.latencyMs ? m.latencyMs + EWMA_ALPHA * (ms - m.latencyMs) : ms;
  dirty = true;
}
__name(recordSlow, "recordSlow");
function noteRequest(providerId, modelId, keyIndex = null, nowMs = Date.now()) {
  const m = modelState(providerId, modelId);
  rollWindows(m, nowMs);
  m.minuteCount++;
  m.dayCount++;
  if (keyIndex != null && keyIndex >= 0) {
    const k = keyState(providerId, keyIndex);
    rollKeyWindows(k, nowMs);
    k.minuteCount++;
    k.dayCount++;
  }
  dirty = true;
}
__name(noteRequest, "noteRequest");
function rollKeyWindows(k, nowMs) {
  const minute = Math.floor(nowMs / 6e4);
  if (k.minuteAt !== minute) {
    k.minuteAt = minute;
    k.minuteCount = 0;
  }
  const day = Math.floor(nowMs / 864e5);
  if (k.dayAt !== day) {
    k.dayAt = day;
    k.dayCount = 0;
  }
}
__name(rollKeyWindows, "rollKeyWindows");
function keyQuotaSpent(providerId, index, limits, nowMs = Date.now()) {
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (!rpm && !rpd) return false;
  const k = keyState(providerId, index);
  rollKeyWindows(k, nowMs);
  if (rpm && k.minuteCount >= rpm) return true;
  if (rpd && k.dayCount >= rpd) return true;
  return false;
}
__name(keyQuotaSpent, "keyQuotaSpent");
function keyReadyAt(providerId, index, limits, nowMs = Date.now()) {
  const k = keyState(providerId, index);
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  let at = k.cooldownUntil || 0;
  if ((rpm || rpd) && k.dayAt === Math.floor(nowMs / 864e5)) {
    if (rpd && k.dayCount >= rpd) at = Math.max(at, untilUtcMidnight(nowMs) + nowMs);
    else if (rpm && k.minuteCount >= rpm) at = Math.max(at, (Math.floor(nowMs / 6e4) + 1) * 6e4);
  }
  return at;
}
__name(keyReadyAt, "keyReadyAt");
function keyCooldownUntil(providerId, index) {
  const p = providers.get(providerId);
  const k = p && p.keys.get(index);
  return k && k.cooldownUntil || 0;
}
__name(keyCooldownUntil, "keyCooldownUntil");
function rollWindows(m, nowMs) {
  const minute = Math.floor(nowMs / 6e4);
  if (m.minuteAt !== minute) {
    m.minuteAt = minute;
    m.minuteCount = 0;
  }
  const day = Math.floor(nowMs / 864e5);
  if (m.dayAt !== day) {
    m.dayAt = day;
    m.dayCount = 0;
  }
}
__name(rollWindows, "rollWindows");
function recordToolFailure(providerId, modelId, nowMs = Date.now()) {
  const m = modelState(providerId, modelId);
  m.toolFails++;
  m.toolFailsUntil = nowMs + TOOL_DEMOTION_MS;
  dirty = true;
}
__name(recordToolFailure, "recordToolFailure");
function recordToolSuccess(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  if (!m || !m.toolFails && !m.toolFailsUntil) return;
  m.toolFails = 0;
  m.toolFailsUntil = 0;
  dirty = true;
}
__name(recordToolSuccess, "recordToolSuccess");
function toolDemotion(providerId, modelId, nowMs = Date.now()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m && m.toolFails > 0 && nowMs < m.toolFailsUntil ? TOOL_DEMOTION_PENALTY : 0;
}
__name(toolDemotion, "toolDemotion");
function snapshot() {
  const out = [];
  const now2 = Date.now();
  for (const s of providers.values()) {
    let toolFails = 0;
    let toolUntil = 0;
    for (const m of s.models.values()) {
      toolFails += m.toolFails;
      if (m.toolFailsUntil && now2 < m.toolFailsUntil && m.toolFailsUntil > toolUntil) toolUntil = m.toolFailsUntil;
    }
    out.push({
      provider_id: s.provider_id,
      circuit: s.circuit,
      fail_count: s.failCount,
      success_count: s.successCount,
      opens: s.opens,
      opened_at: s.openedAt ? new Date(s.openedAt).toISOString() : null,
      cooldown_until: s.cooldownUntil ? new Date(s.cooldownUntil).toISOString() : null,
      last_error: s.lastError || null,
      tool_fail_count: toolFails,
      tool_demoted_until: toolUntil ? new Date(toolUntil).toISOString() : null,
      keys: [...s.keys.entries()].map(([index, k]) => ({
        key_index: index,
        fail_count: k.failCount,
        dead: !!k.dead,
        dead_count: k.deadCount,
        // Switched off for good, not parked for a while. The panel shows this
        // differently from a cooldown because it is: it will not fix itself.
        disabled: !!k.disabled,
        cooldown_until: k.cooldownUntil ? new Date(k.cooldownUntil).toISOString() : null,
        // This credential's own spend, for the panel's key rows: the pair
        // counters say the model's budget is going, these say which account
        // is doing the spending.
        minute_count: k.minuteAt === Math.floor(now2 / 6e4) ? k.minuteCount : 0,
        day_count: k.dayAt === Math.floor(now2 / 864e5) ? k.dayCount : 0
      })),
      models: [...s.models.entries()].map(([model_id, m]) => ({
        model_id,
        samples: m.samples,
        success_rate: m.samples ? Math.round(m.successRate * 100) / 100 : null,
        latency_ms: m.latencyMs ? Math.round(m.latencyMs) : null,
        tok_per_sec: m.throughput ? Math.round(m.throughput * 10) / 10 : null,
        fail_count: m.failCount,
        cooldown_until: m.cooldownUntil && now2 < m.cooldownUntil ? new Date(m.cooldownUntil).toISOString() : null,
        tool_fail_count: m.toolFails,
        tool_demoted_until: m.toolFailsUntil && now2 < m.toolFailsUntil ? new Date(m.toolFailsUntil).toISOString() : null,
        minute_count: m.minuteAt === Math.floor(now2 / 6e4) ? m.minuteCount : 0,
        day_count: m.dayAt === Math.floor(now2 / 864e5) ? m.dayCount : 0
      }))
    });
  }
  return out;
}
__name(snapshot, "snapshot");
function isDirty() {
  return dirty;
}
__name(isDirty, "isDirty");
function serialize() {
  const out = [];
  for (const s of providers.values()) {
    out.push({
      provider_id: s.provider_id,
      circuit: s.circuit,
      failCount: s.failCount,
      successCount: s.successCount,
      opens: s.opens,
      openedAt: s.openedAt,
      cooldownUntil: s.cooldownUntil,
      lastError: s.lastError,
      pointer: s.pointer,
      keys: [...s.keys.entries()].map(([i, k]) => [i, k.cooldownUntil, k.failCount, k.dead ? 1 : 0, k.deadCount, k.disabled ? 1 : 0, k.lastBadAt, k.minuteAt, k.minuteCount, k.dayAt, k.dayCount]),
      models: [...s.models.entries()].map(([id8, m]) => [
        id8,
        m.failCount,
        m.cooldownUntil,
        m.samples,
        m.successRate,
        m.latencyMs,
        m.minuteAt,
        m.minuteCount,
        m.dayAt,
        m.dayCount,
        m.toolFails,
        m.toolFailsUntil,
        m.throughput
      ])
    });
  }
  dirty = false;
  return out;
}
__name(serialize, "serialize");
function hydrate(rows) {
  if (providers.size || !Array.isArray(rows)) return false;
  for (const r of rows) {
    if (!r || !r.provider_id) continue;
    const s = providerState(r.provider_id);
    s.circuit = r.circuit === CIRCUIT.OPEN ? CIRCUIT.OPEN : CIRCUIT.CLOSED;
    s.failCount = r.failCount | 0;
    s.successCount = r.successCount | 0;
    s.opens = r.opens | 0;
    s.openedAt = Number(r.openedAt) || 0;
    s.cooldownUntil = Number(r.cooldownUntil) || 0;
    s.lastError = String(r.lastError || "");
    s.pointer = r.pointer | 0;
    for (const k of Array.isArray(r.keys) ? r.keys : []) {
      if (!Array.isArray(k)) continue;
      const ks = keyState(r.provider_id, k[0] | 0);
      ks.cooldownUntil = Number(k[1]) || 0;
      ks.failCount = k[2] | 0;
      ks.dead = !!k[3];
      ks.deadCount = Number(k[4]) || 0;
      ks.disabled = !!k[5];
      ks.lastBadAt = Number(k[6]) || 0;
      ks.minuteAt = Number(k[7]) || 0;
      ks.minuteCount = Number(k[8]) || 0;
      ks.dayAt = Number(k[9]) || 0;
      ks.dayCount = Number(k[10]) || 0;
    }
    for (const m of Array.isArray(r.models) ? r.models : []) {
      if (!Array.isArray(m) || !m[0]) continue;
      const ms = modelState(r.provider_id, String(m[0]));
      ms.failCount = m[1] | 0;
      ms.cooldownUntil = Number(m[2]) || 0;
      ms.samples = m[3] | 0;
      ms.successRate = Number.isFinite(Number(m[4])) ? Number(m[4]) : 1;
      ms.latencyMs = Number(m[5]) || 0;
      ms.minuteAt = m[6] | 0;
      ms.minuteCount = m[7] | 0;
      ms.dayAt = m[8] | 0;
      ms.dayCount = m[9] | 0;
      ms.toolFails = m[10] | 0;
      ms.toolFailsUntil = Number(m[11]) || 0;
      ms.throughput = Number(m[12]) || 0;
    }
  }
  dirty = false;
  return true;
}
__name(hydrate, "hydrate");
function resetState() {
  providers.clear();
  resetAffinity();
  pendingDisables.clear();
  dirty = true;
}
__name(resetState, "resetState");

// src/router.js
var NoRouteError = class extends Error {
  static {
    __name(this, "NoRouteError");
  }
  constructor(model, message) {
    super(message || 'no provider serves model "' + model + '"');
    this.status = 404;
    this.code = "model_not_found";
  }
};
function buildIndex(cfg) {
  const byModelId = /* @__PURE__ */ new Map();
  const byKey = /* @__PURE__ */ new Map();
  const all = [];
  for (const p of cfg.providers || []) {
    for (const m of p.models || []) {
      const cand = { provider: p, model: m };
      all.push(cand);
      push(byModelId, m.model_id, cand);
      const central = m.key || normalizeModelKey(m.model_id);
      const local = normalizeModelKey(m.model_id);
      push(byKey, central, cand);
      if (local !== central) push(byKey, local, cand);
    }
  }
  const aliases = /* @__PURE__ */ new Map();
  for (const a of cfg.aliases || []) aliases.set(a.alias, a);
  return { byModelId, byKey, all, aliases };
}
__name(buildIndex, "buildIndex");
var TIERS = ["frontier", "strong", "mid", "small", "unknown"];
function tierOf(model) {
  const tags = Array.isArray(model && model.tags) ? model.tags : [];
  for (const t of tags) {
    const s = String(t).toLowerCase();
    if (TIERS.indexOf(s) !== -1) return s;
  }
  return "unknown";
}
__name(tierOf, "tierOf");
var TIER_SCORE = { frontier: 1, strong: 0.75, mid: 0.5, small: 0.25, unknown: 0 };
function isUtilityTier(tier) {
  return tier === "small" || tier === "unknown";
}
__name(isUtilityTier, "isUtilityTier");
var AUTO_RE = /^(?:tiermux\/|openrouter\/|gateway\/)?prism(?::([a-z]+))?$/;
var PROFILES = {
  balanced: { free: 20, tools: 4, recommended: 10, reasoningWanted: 8, reasoningUnwanted: 3, latency: 4, throughput: 0, health: 15, tier: 18, price: 4, context: 10, headroom: 8, freeOnly: false },
  coding: { free: 10, tools: 25, recommended: 15, reasoningWanted: 8, reasoningUnwanted: 0, latency: 3, throughput: 0, health: 20, tier: 24, price: 2, context: 15, headroom: 5, freeOnly: false },
  fast: { free: 15, tools: 2, recommended: 6, reasoningWanted: 0, reasoningUnwanted: 12, latency: 20, throughput: 14, health: 15, tier: 8, price: 4, context: 6, headroom: 4, freeOnly: false },
  free: { free: 20, tools: 4, recommended: 10, reasoningWanted: 8, reasoningUnwanted: 3, latency: 4, throughput: 0, health: 15, tier: 18, price: 0, context: 10, headroom: 12, freeOnly: true },
  quality: { free: 5, tools: 4, recommended: 30, reasoningWanted: 10, reasoningUnwanted: 0, latency: 2, throughput: 0, health: 20, tier: 34, price: 0, context: 12, headroom: 5, freeOnly: false },
  reasoning: { free: 10, tools: 4, recommended: 10, reasoningWanted: 30, reasoningUnwanted: 0, latency: 2, throughput: 0, health: 15, tier: 20, price: 2, context: 10, headroom: 5, freeOnly: false }
};
for (const band of ["frontier", "strong", "mid", "small"]) {
  PROFILES[band] = Object.assign({}, PROFILES.balanced, { tierOnly: band });
}
PROFILES.low = Object.assign({}, PROFILES.balanced, { tierOnly: "small" });
PROFILES.medium = Object.assign({}, PROFILES.balanced, { tierOnly: "mid" });
PROFILES.high = Object.assign({}, PROFILES.balanced, { tierOnly: "strong" });
var THROUGHPUT_FULL = 80;
function inferProfile(opts = {}) {
  if (opts.needTools || opts.hasToolHistory) return "coding";
  if (opts.wantReasoning) return "reasoning";
  return "balanced";
}
__name(inferProfile, "inferProfile");
function inferBand(opts = {}) {
  const tokens = Math.round(Number(opts.promptTokens) || 0);
  const effort = String(opts.reasoningEffort || "").toLowerCase();
  if (effort === "high" || effort === "xhigh" || effort === "max") return "strong";
  if (tokens >= 32e3 || opts.hasToolHistory || opts.needTools && tokens >= 8e3) return "strong";
  if (opts.wantReasoning && !effort) return "strong";
  if (effort === "low" || effort === "minimal" || effort === "none") return opts.needTools ? "mid" : "small";
  if (effort === "medium") return "mid";
  if (!opts.needTools && !opts.hasToolHistory && tokens > 0 && tokens < 1200) return "small";
  return "mid";
}
__name(inferBand, "inferBand");
function autoProfile(name) {
  const s = String(name || "").trim().toLowerCase();
  const m = AUTO_RE.exec(s);
  if (!m) return null;
  if (!m[1]) return "balanced";
  return Object.prototype.hasOwnProperty.call(PROFILES, m[1]) ? m[1] : null;
}
__name(autoProfile, "autoProfile");
var RETIRED_RE = /^(?:(?:tiermux|openrouter|gateway)\/)?(?:auto|fusion|dynamic|default)(?::([a-z]+))?$/;
function isRetiredDynamicName(name) {
  return RETIRED_RE.test(String(name || "").trim().toLowerCase());
}
__name(isRetiredDynamicName, "isRetiredDynamicName");
function isReachable(cand, providerKeys) {
  if (cand.provider.keyless) return true;
  return readyKeyCount(cand.provider.provider_id, keyCount(cand, providerKeys)) > 0;
}
__name(isReachable, "isReachable");
function keyCount(cand, providerKeys) {
  if (cand.provider.keyless) return 1;
  const keys = providerKeys && providerKeys.get(cand.provider.provider_id);
  if (!keys) return 0;
  return usableKeyCount(cand.provider.provider_id, keys.length);
}
__name(keyCount, "keyCount");
function canServeNow(c, opts) {
  const pid2 = c.provider.provider_id;
  if (opts.providerKeys && !isReachable(c, opts.providerKeys)) return false;
  if (!circuitAllows(pid2)) return false;
  if (!modelAllows(pid2, c.model.model_id)) return false;
  return quotaAllows(pid2, c.model.model_id, c.model, keyCount(c, opts.providerKeys));
}
__name(canServeNow, "canServeNow");
function scoreCandidate(c, opts, w) {
  const pid2 = c.provider.provider_id;
  const m = c.model;
  let score = 0;
  if (opts.providerKeys && !isReachable(c, opts.providerKeys)) score -= 100;
  if (circuitAllows(pid2)) score += 40;
  if (!modelAllows(pid2, m.model_id)) score -= 60;
  if (!quotaAllows(pid2, m.model_id, m, keyCount(c, opts.providerKeys))) score -= 50;
  if (w.tier) score += w.tier * (TIER_SCORE[tierOf(m)] || 0);
  if (m.free) score += w.free;
  else if (w.price) score -= Math.min(w.price, Math.log2(1 + (Number(m.input_price) || 0) + (Number(m.output_price) || 0)));
  if (m.tools) score += w.tools;
  if (m.recommended) score += w.recommended;
  if (m.reasoning) score += opts.wantReasoning ? w.reasoningWanted : -w.reasoningUnwanted;
  else if (opts.wantReasoning) score -= w.reasoningWanted / 2;
  if (opts.needTools) score -= toolDemotion(pid2, m.model_id);
  const rate = successRate(pid2, m.model_id);
  if (rate !== null) score += (rate - 0.5) * 2 * w.health;
  const lat = latencyOf(pid2, m.model_id);
  if (lat > 0) score -= w.latency * Math.min(1, lat / 1e4);
  const tps = throughputOf(pid2, m.model_id);
  if (tps > 0 && w.throughput) score += w.throughput * Math.min(1, tps / THROUGHPUT_FULL);
  const ctx = Number(m.context_window) || 0;
  if (ctx > 0) score += Math.min(w.context, Math.max(-10, Math.log2(ctx) - 10));
  score += w.headroom * quotaHeadroom(pid2, m.model_id, m, keyCount(c, opts.providerKeys));
  return score;
}
__name(scoreCandidate, "scoreCandidate");
function rankAuto(index, opts = {}, profile3 = "balanced", { stable = false } = {}) {
  const w = PROFILES[profile3] || PROFILES.balanced;
  const o = profile3 === "reasoning" ? Object.assign({}, opts, { wantReasoning: true }) : opts;
  const freePool = w.freeOnly ? index.all.filter((c) => c.model.free) : index.all;
  const tierOnly = o.tierOnly || w.tierOnly;
  const inBand = /* @__PURE__ */ __name((c) => {
    const t = tierOf(c.model);
    return t === tierOnly || tierOnly === "mid" && t === "unknown";
  }, "inBand");
  let pool = tierOnly ? freePool.filter(inBand) : freePool;
  if (tierOnly) {
    const servable = pool.filter((c) => canServeNow(c, o));
    if (!servable.length) return [];
    pool = servable;
  }
  const capable = pool.filter((c) => meetsHardNeeds(c, o));
  if (capable.length) pool = capable;
  const demoted = /* @__PURE__ */ __name((c) => o.needTools && isUtilityTier(tierOf(c.model)) ? 1 : 0, "demoted");
  const scored = pool.map((c) => ({ c, score: scoreCandidate(c, o, w), floor: demoted(c) }));
  scored.sort((a, b) => {
    if (a.floor !== b.floor) return a.floor - b.floor;
    if (b.score !== a.score) return b.score - a.score;
    const k = a.c.provider.provider_id.localeCompare(b.c.provider.provider_id);
    return k !== 0 ? k : a.c.model.model_id.localeCompare(b.c.model.model_id);
  });
  if (!scored.length) return [];
  const head = fairHead(scored, o, stable);
  const inHead = new Set(head);
  const rest = scored.filter((x) => !inHead.has(x.c)).map((x) => x.c);
  return head.concat(rest);
}
__name(rankAuto, "rankAuto");
function meetsHardNeeds(c, opts) {
  if (opts.needTools && !c.model.tools) return false;
  if (opts.needVision && !c.model.vision) return false;
  if (opts.freeOnly && !c.model.free) return false;
  return true;
}
__name(meetsHardNeeds, "meetsHardNeeds");
var HEAD_MIN = 3;
var HEAD_MIN_SUCCESS = 0.6;
function fairHead(scored, o, stable) {
  const lead = scored[0];
  const pid2 = /* @__PURE__ */ __name((c) => c.provider.provider_id, "pid");
  const eligible = scored.filter((x) => {
    if (x.floor !== lead.floor) return false;
    if (lead.c.model.free && !x.c.model.free) return false;
    if (!canServeNow(x.c, o)) return false;
    const rate = successRate(pid2(x.c), x.c.model.model_id);
    if (rate !== null && rate < HEAD_MIN_SUCCESS) return false;
    if (o.needTools && toolDemotion(pid2(x.c), x.c.model.model_id) > 0) return false;
    return true;
  });
  if (!eligible.length) {
    const top = scored.filter((x) => x.floor === lead.floor && x.score >= lead.score - 1).map((x) => x.c);
    return stable ? top : rotate(top, "head");
  }
  const rank = /* @__PURE__ */ __name((x) => TIERS.indexOf(tierOf(x.c.model)), "rank");
  const best = Math.min(...eligible.map(rank));
  let members = eligible.filter((x) => rank(x) === best);
  if (members.length < HEAD_MIN) members = eligible.filter((x) => rank(x) <= best + 1);
  let list = members.map((x) => x.c);
  if (!stable) list = rotate(list, "head");
  return list.map((c, i) => ({ c, i, u: usageShare(pid2(c), c.model.model_id, c.model, keyCount(c, o.providerKeys)) })).sort((a, b) => a.u - b.u || a.i - b.i).map((x) => x.c);
}
__name(fairHead, "fairHead");
function spreadByProvider(list) {
  if (list.length < 3) return list;
  const buckets2 = /* @__PURE__ */ new Map();
  for (const c of list) {
    const pid2 = c.provider.provider_id;
    let b = buckets2.get(pid2);
    if (!b) {
      b = [];
      buckets2.set(pid2, b);
    }
    b.push(c);
  }
  if (buckets2.size < 2) return list;
  const out = [];
  for (let round2 = 0; out.length < list.length; round2++) {
    let added = false;
    for (const b of buckets2.values()) {
      if (round2 >= b.length) continue;
      out.push(b[round2]);
      added = true;
    }
    if (!added) break;
  }
  return out;
}
__name(spreadByProvider, "spreadByProvider");
function resolve(index, requested, opts = {}) {
  const name = String(requested || "").trim();
  if (!name) throw new NoRouteError(requested);
  if (isRetiredDynamicName(name)) throw new NoRouteError(requested);
  let candidates = null;
  let via = "";
  let explicitOrder = false;
  let profile3 = null;
  let tagged = null;
  let taggedSet = null;
  const named = autoProfile(name);
  if (named) {
    const bare = named === "balanced" && !/:/.test(name);
    profile3 = bare ? inferProfile(opts) : named;
    const band = PROFILES[profile3] && PROFILES[profile3].tierOnly || (bare || opts.ownOnly ? inferBand(opts) : null);
    tagged = band ? taggedBandCandidates(index, band, opts) : [];
    const mine = tagged.flatMap((g) => g.cands);
    let ranked;
    if (opts.ownOnly) {
      ranked = [];
      if (!mine.length) {
        throw new NoRouteError(
          requested,
          'no model tagged for the "' + band + '" band can answer right now \u2014 prism serves your own models only'
        );
      }
    } else if (bare) {
      const banded = Object.assign({}, opts, { tierOnly: band });
      ranked = rankAuto(index, banded, profile3);
      if (!ranked.length) ranked = rankAuto(index, opts, profile3);
    } else {
      ranked = rankAuto(index, opts, profile3);
    }
    const seenCand = /* @__PURE__ */ new Set();
    candidates = [];
    for (const c of mine.concat(ranked)) {
      if (seenCand.has(c)) continue;
      seenCand.add(c);
      candidates.push(c);
    }
    taggedSet = new Set(mine);
    via = "auto";
  }
  const alias = !candidates && index.aliases.get(name);
  if (alias) {
    candidates = capableFirst(matchPatterns(index, alias.match), opts);
    via = "alias:" + alias.alias;
    candidates = applyStrategy(candidates, alias.strategy, opts, alias.weights);
    explicitOrder = isOrdered(alias.strategy);
  }
  if (!candidates || !candidates.length) {
    const exact = index.byModelId.get(name);
    if (exact && exact.length) {
      candidates = exact.slice();
      via = "model_id";
    }
  }
  if (!candidates || !candidates.length) {
    const keyed = index.byKey.get(normalizeModelKey(name));
    if (keyed && keyed.length) {
      candidates = keyed.slice();
      via = "model_key";
    }
  }
  if (candidates && candidates.length > 1 && (via === "model_id" || via === "model_key")) candidates = demoteSlow(candidates);
  if ((!candidates || !candidates.length) && name.includes("*")) {
    const wild = matchWildcard(index, name);
    if (wild.length) {
      candidates = wild;
      via = "wildcard";
    }
  }
  if (candidates && candidates.length && opts.providerKeys && !String(via || "").startsWith("alias:")) {
    const reachable = candidates.filter((c) => isReachable(c, opts.providerKeys));
    if (!reachable.length) {
      if (opts.fallbackAlias) {
        candidates = null;
        via = "";
      }
    } else {
      candidates = reachable;
    }
  }
  if ((!candidates || !candidates.length) && opts.fallbackAlias) {
    const fbProfile = autoProfile(opts.fallbackAlias);
    if (fbProfile) {
      profile3 = fbProfile === "balanced" && !/:/.test(opts.fallbackAlias) ? inferProfile(opts) : fbProfile;
      candidates = rankAuto(index, opts, profile3);
      via = "fallback:auto";
    } else {
      const fb = index.aliases.get(opts.fallbackAlias);
      if (fb) {
        const wild = applyStrategy(capableFirst(matchPatterns(index, fb.match), opts), fb.strategy, opts, fb.weights);
        if (wild.length) {
          candidates = wild;
          via = "fallback:" + fb.alias;
          explicitOrder = isOrdered(fb.strategy);
        }
      }
    }
  }
  if (!candidates || !candidates.length) {
    const known = (index.aliases.get(name) || {}).match || "";
    const behind = [...new Set(String(known).split(",").map((p) => p.trim().split("/")[0]).filter(Boolean))];
    const e = new NoRouteError(name);
    if (behind.length) {
      e.message = 'model "' + name + '" maps to ' + behind.join(" and ") + ", and none of them can take a request right now \u2014 add or replace a key under Services";
      e.code = "chain_unreachable";
    }
    throw e;
  }
  const filtered = applyCapabilityFilter(candidates, opts);
  if (!filtered.length) {
    const e = new NoRouteError(name);
    e.message = 'model "' + name + '" resolved, but no candidate supports the requested capabilities';
    e.code = "capability_unavailable";
    throw e;
  }
  const healthy = [];
  const sick = [];
  for (const c of filtered) {
    const pid2 = c.provider.provider_id;
    const ok = circuitAllows(pid2) && modelAllows(pid2, c.model.model_id) && quotaAllows(pid2, c.model.model_id, c.model, keyCount(c, opts.providerKeys));
    (ok ? healthy : sick).push(c);
  }
  let ordered = tagged && tagged.length ? orderTaggedLayer(healthy, sick, tagged) : explicitOrder ? healthy.concat(sick) : spreadByProvider(healthy).concat(spreadByProvider(sick));
  let sticky = false;
  const pin = opts.sticky && !explicitOrder && healthy.find((c) => c.provider.provider_id === opts.sticky.provider_id && c.model.model_id === opts.sticky.model_id);
  if (pin && keepsSession(pin, opts)) {
    ordered = [pin].concat(ordered.filter((c) => c !== pin));
    sticky = true;
  }
  const taggedCount = taggedSet ? ordered.filter((c) => taggedSet.has(c)).length : 0;
  return { via, profile: profile3, candidates: ordered, sticky, taggedCount };
}
__name(resolve, "resolve");
function keepsSession(c, opts) {
  const pid2 = c.provider.provider_id;
  if (opts.providerKeys && !isReachable(c, opts.providerKeys)) return false;
  const rate = successRate(pid2, c.model.model_id);
  if (rate !== null && rate < HEAD_MIN_SUCCESS) return false;
  if (opts.needTools && toolDemotion(pid2, c.model.model_id) > 0) return false;
  return true;
}
__name(keepsSession, "keepsSession");
function capableFirst(list, opts) {
  const capable = list.filter((c) => meetsHardNeeds(c, opts));
  return capable.length ? capable : list;
}
__name(capableFirst, "capableFirst");
function taggedBandCandidates(index, band, opts) {
  const seen = /* @__PURE__ */ new Set();
  const groups = [];
  for (const alias of index.aliases.values()) {
    if (!alias || alias.source !== "local") continue;
    if (!Array.isArray(alias.bands) || !alias.bands.includes(band)) continue;
    const own = [];
    const chain = applyStrategy(capableFirst(matchPatterns(index, alias.match), opts), alias.strategy, opts, alias.weights);
    for (const c of chain) {
      if (seen.has(c)) continue;
      seen.add(c);
      own.push(c);
    }
    if (own.length) groups.push({ keepOrder: isOrdered(alias.strategy), cands: own });
  }
  if (groups.length && opts && opts.providerKeys) {
    const reachable = groups.flatMap((g) => g.cands).filter((c) => isReachable(c, opts.providerKeys));
    if (reachable.length) {
      const live = new Set(reachable);
      for (const g of groups) g.cands = g.cands.filter((c) => live.has(c));
    }
  }
  return groups.filter((g) => g.cands.length);
}
__name(taggedBandCandidates, "taggedBandCandidates");
function orderTaggedLayer(healthy, sick, groups) {
  const groupOf = /* @__PURE__ */ new Map();
  groups.forEach((g, i) => {
    for (const c of g.cands) groupOf.set(c, i);
  });
  const mine = /* @__PURE__ */ __name((list) => groups.flatMap((g, i) => {
    const inGroup = list.filter((c) => groupOf.get(c) === i);
    return g.keepOrder ? inGroup : spreadByProvider(inGroup);
  }), "mine");
  const catalog = /* @__PURE__ */ __name((list) => spreadByProvider(list.filter((c) => !groupOf.has(c))), "catalog");
  return mine(healthy).concat(catalog(healthy), mine(sick), catalog(sick));
}
__name(orderTaggedLayer, "orderTaggedLayer");
var CONTEXT_FIT = 0.9;
function applyCapabilityFilter(candidates, opts) {
  const base = candidates.filter((c) => {
    if (opts.needTools && !c.model.tools) return false;
    if (opts.needVision && !c.model.vision) return false;
    if (opts.freeOnly && !c.model.free) return false;
    return true;
  });
  const need = Number(opts.promptTokens) || 0;
  if (!need || !base.length) return base;
  const fits = base.filter((c) => {
    const ctx = Number(c.model.context_window) || 0;
    return !ctx || need <= ctx * CONTEXT_FIT;
  });
  if (fits.length) return fits;
  return base.slice().sort((a, b) => (Number(b.model.context_window) || 0) - (Number(a.model.context_window) || 0));
}
__name(applyCapabilityFilter, "applyCapabilityFilter");
function demoteSlow(candidates) {
  const lat = candidates.map((c) => latencyOf(c.provider.provider_id, c.model.model_id));
  const seen = lat.filter((l) => l > 0);
  if (seen.length < 2) return candidates;
  const fastest = Math.min(...seen);
  const slow = /* @__PURE__ */ __name((l) => l > 0 && l > fastest * 2 && l > fastest + 1e3, "slow");
  if (!lat.some(slow)) return candidates;
  return candidates.filter((c, i) => !slow(lat[i])).concat(candidates.filter((c, i) => slow(lat[i])));
}
__name(demoteSlow, "demoteSlow");
function isOrdered(strategy) {
  return strategy === "ordered" || strategy === "first";
}
__name(isOrdered, "isOrdered");
function applyStrategy(candidates, strategy, opts, weights) {
  const list = candidates.slice();
  if (!list.length) return list;
  if (isOrdered(strategy)) return list;
  const spread = weightSpread(list, weights);
  if (strategy === "lowest_latency") {
    return list.map((c, i) => ({ c, i, lat: latencyOf(c.provider.provider_id, c.model.model_id) })).sort((a, b) => a.lat - b.lat || a.i - b.i).map((x) => x.c);
  }
  if (strategy === "quota_aware") {
    const fresh3 = list.filter((c) => quotaAllows(c.provider.provider_id, c.model.model_id, c.model, keyCount(c, opts && opts.providerKeys)));
    return rotateByHeadroom(fresh3.length ? fresh3 : list, opts, spread);
  }
  return rotateByHeadroom(list, opts, spread);
}
__name(applyStrategy, "applyStrategy");
function weightSpread(list, weights) {
  let any = false;
  const out = /* @__PURE__ */ new Map();
  for (const c of list) {
    const pair = c.provider.provider_id + "/" + c.model.model_id;
    const raw2 = weights ? weights[pair] : void 0;
    const n = raw2 === void 0 ? 1 : Number(raw2);
    const w = Number.isFinite(n) ? Math.max(1, Math.min(20, Math.round(n))) : 1;
    out.set(pair, w);
    if (w !== 1) any = true;
  }
  return any ? out : null;
}
__name(weightSpread, "weightSpread");
function spreadInstances(list, spread) {
  if (!spread) return list;
  const copies = list.map((c) => spread.get(c.provider.provider_id + "/" + c.model.model_id) || 1);
  const passes = Math.max.apply(null, copies);
  const out = [];
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < list.length; i++) {
      if (copies[i] > pass) out.push(list[i]);
    }
  }
  return out;
}
__name(spreadInstances, "spreadInstances");
function dedupe(list) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const c of list) {
    if (seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}
__name(dedupe, "dedupe");
var POINTER_CAP = 512;
var pointers = /* @__PURE__ */ new Map();
function rotate(list, scope = "chain") {
  if (list.length < 2) return list;
  const sig = scope + ":" + list.map((c) => c.provider.provider_id + "/" + c.model.model_id).join(",");
  const at = (pointers.get(sig) || 0) % list.length;
  if (pointers.has(sig)) pointers.delete(sig);
  else if (pointers.size >= POINTER_CAP) pointers.delete(pointers.keys().next().value);
  pointers.set(sig, at + 1);
  return list.slice(at).concat(list.slice(0, at));
}
__name(rotate, "rotate");
function rotateByHeadroom(list, opts, spread) {
  if (spread) return dedupe(rotate(spreadInstances(list, spread)));
  const spun = rotate(list);
  if (spun.length < 2) return spun;
  return sortedByHeadroom(spun, opts);
}
__name(rotateByHeadroom, "rotateByHeadroom");
function sortedByHeadroom(list, opts) {
  return list.map((c, i) => ({ c, i, h: quotaHeadroom(c.provider.provider_id, c.model.model_id, c.model, keyCount(c, opts && opts.providerKeys)) })).sort((a, b) => b.h - a.h || a.i - b.i).map((x) => x.c);
}
__name(sortedByHeadroom, "sortedByHeadroom");
function splitPatterns(match2) {
  return String(match2 || "").split(",").map((p) => p.trim()).filter(Boolean);
}
__name(splitPatterns, "splitPatterns");
function matchPatterns(index, match2) {
  const patterns = splitPatterns(match2);
  if (patterns.length <= 1) return matchWildcard(index, patterns[0] || "");
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const pattern of patterns) {
    for (const c of matchWildcard(index, pattern)) {
      if (seen.has(c)) continue;
      seen.add(c);
      out.push(c);
    }
  }
  return out;
}
__name(matchPatterns, "matchPatterns");
function matchWildcard(index, pattern) {
  if (!pattern) return [];
  const re = wildcardToRegExp(pattern);
  const out = [];
  for (const c of index.all) {
    const scoped = c.provider.provider_id + "/" + c.model.model_id;
    if (re.test(c.model.model_id) || re.test(scoped) || re.test(c.model.key || "")) out.push(c);
  }
  return out;
}
__name(matchWildcard, "matchWildcard");
function wildcardToRegExp(pattern) {
  const escaped = String(pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + escaped + "$", "i");
}
__name(wildcardToRegExp, "wildcardToRegExp");
function push(map, key, value) {
  if (!key) return;
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
__name(push, "push");

// src/keypool.js
var UNMETERED_DAILY2 = 200;
var poolFingerprint = /* @__PURE__ */ new Map();
function fingerprintOf(keys) {
  let h = 0;
  for (const k of keys) {
    const s = String(k);
    for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0;
    h = Math.imul(h, 131) + 7 | 0;
  }
  return keys.length + ":" + (h >>> 0).toString(36);
}
__name(fingerprintOf, "fingerprintOf");
function applyKeyPools(rows) {
  const providerKeys = /* @__PURE__ */ new Map();
  for (const row of rows || []) {
    providerKeys.set(row.provider_id, row.keys);
    const fp = fingerprintOf(row.keys || []);
    if (poolFingerprint.get(row.provider_id) !== fp) {
      if (poolFingerprint.has(row.provider_id)) forgetPositions(row.provider_id);
      poolFingerprint.set(row.provider_id, fp);
    }
    const meta = row.meta || [];
    for (let i = 0; i < row.keys.length; i++) {
      const off2 = !!(meta[i] && meta[i].off);
      if (off2 !== isKeyDisabled(row.provider_id, i)) setKeyDisabled(row.provider_id, i, off2);
    }
  }
  return providerKeys;
}
__name(applyKeyPools, "applyKeyPools");
function keyUsageShare(providerId, index, limits, nowMs) {
  const rpd = Number(limits && limits.rpd) || 0;
  const k = keyState(providerId, index);
  const day = Math.floor(nowMs / 864e5);
  const spent = k.dayAt === day ? k.dayCount : 0;
  return spent / (rpd || UNMETERED_DAILY2);
}
__name(keyUsageShare, "keyUsageShare");
function pickKey(providerId, keys, nowMs = Date.now(), strategy = "round_robin", limits = null) {
  const pool = Array.isArray(keys) ? keys : [];
  if (!pool.length) return { index: 0, value: "" };
  const s = providerState(providerId);
  const live = [];
  for (let hop = 0; hop < pool.length; hop++) {
    const index = (s.pointer + hop) % pool.length;
    const k = keyState(providerId, index);
    if (k.disabled) continue;
    if (k.cooldownUntil && nowMs < k.cooldownUntil) continue;
    if (keyQuotaSpent(providerId, index, limits, nowMs)) continue;
    live.push(index);
  }
  if (live.length) {
    let index;
    if (strategy === "least_used" && live.length > 1) {
      index = live.reduce((best2, i) => {
        const a = keyUsageShare(providerId, i, limits, nowMs);
        const b = keyUsageShare(providerId, best2, limits, nowMs);
        return a < b ? i : best2;
      }, live[0]);
    } else {
      index = live[0];
    }
    s.pointer = (index + 1) % pool.length;
    return { index, value: pool[index] };
  }
  let best = -1;
  let bestAt = Infinity;
  for (let i = 0; i < pool.length; i++) {
    const k = keyState(providerId, i);
    if (k.disabled) continue;
    const at = keyReadyAt(providerId, i, limits, nowMs) || (k.cooldownUntil || 0);
    if (at < bestAt) {
      bestAt = at;
      best = i;
    }
  }
  if (best === -1) return { index: -1, value: "", none: true };
  return { index: best, value: pool[best], exhausted: true, readyAt: bestAt };
}
__name(pickKey, "pickKey");

// src/lib/crypto.js
var enc = new TextEncoder();
var PBKDF2_ITERATIONS = 12e3;
var PBKDF2_BITS = 256;
async function hashPassword(password, saltHex) {
  const salt = saltHex ? hexToBytes(saltHex) : randomBytes(16);
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    PBKDF2_BITS
  );
  return "pbkdf2$" + PBKDF2_ITERATIONS + "$" + bytesToHex(salt) + "$" + bytesToHex(new Uint8Array(bits));
}
__name(hashPassword, "hashPassword");
async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = parseInt(parts[1], 10);
  if (!iterations) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: hexToBytes(parts[2]), iterations, hash: "SHA-256" },
    key,
    PBKDF2_BITS
  );
  return timingSafeEqual(bytesToHex(new Uint8Array(bits)), parts[3]);
}
__name(verifyPassword, "verifyPassword");
async function hashApiKey(raw2) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(raw2));
  return bytesToHex(new Uint8Array(digest));
}
__name(hashApiKey, "hashApiKey");
function generateApiKey() {
  return "tmx_" + bytesToHex(randomBytes(32));
}
__name(generateApiKey, "generateApiKey");
async function signSession(payload, saltHex) {
  const body = btoa(JSON.stringify(payload)).replace(/=+$/, "");
  return body + "." + await hmacHex(body, saltHex);
}
__name(signSession, "signSession");
async function verifySession(token, saltHex) {
  const dot = String(token || "").lastIndexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!timingSafeEqual(sig, await hmacHex(body, saltHex))) return null;
  let payload;
  try {
    payload = JSON.parse(atob(body));
  } catch (_) {
    return null;
  }
  if (!payload || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
  return payload;
}
__name(verifySession, "verifySession");
function sessionPayload(token) {
  const dot = String(token || "").lastIndexOf(".");
  if (dot < 1) return null;
  try {
    const payload = JSON.parse(atob(String(token).slice(0, dot)));
    return payload && typeof payload === "object" ? payload : null;
  } catch (_) {
    return null;
  }
}
__name(sessionPayload, "sessionPayload");
async function hmacHex(message, saltHex) {
  const key = await crypto.subtle.importKey(
    "raw",
    hexToBytes(saltHex),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return bytesToHex(new Uint8Array(sig));
}
__name(hmacHex, "hmacHex");
function randomHex(bytes = 32) {
  return bytesToHex(randomBytes(bytes));
}
__name(randomHex, "randomHex");
function randomBytes(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}
__name(randomBytes, "randomBytes");
function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}
__name(bytesToHex, "bytesToHex");
function hexToBytes(hex) {
  const clean = String(hex || "");
  const out = new Uint8Array(clean.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}
__name(hexToBytes, "hexToBytes");
function timingSafeEqual(a, b) {
  const sa = String(a);
  const sb = String(b);
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}
__name(timingSafeEqual, "timingSafeEqual");

// src/auth.js
var SESSION_COOKIE = "tmxg_session";
var SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
async function isInstalled(store) {
  return !!await getAdmin(store);
}
__name(isInstalled, "isInstalled");
async function install(store, username, password, secure = true) {
  if (await isInstalled(store)) throw new HttpError(409, "this gateway is already installed");
  const u = String(username || "").trim();
  if (u.length < 3) throw new HttpError(400, "username must be at least 3 characters");
  if (String(password || "").length < 10) throw new HttpError(400, "password must be at least 10 characters");
  const salt = randomHex(32);
  await createAdmin(store, u, await hashPassword(password), salt);
  return sessionCookie(await signSession({ u, exp: Date.now() + SESSION_TTL_MS }, salt), void 0, secure);
}
__name(install, "install");
async function login(store, username, password, secure = true) {
  const admin = await getAdmin(store);
  if (!admin) {
    await verifyPassword(password, "pbkdf2$210000$00$00");
    throw new HttpError(401, "invalid username or password");
  }
  const ok = admin.username === String(username || "").trim() && await verifyPassword(password, admin.password_hash);
  if (!ok) throw new HttpError(401, "invalid username or password");
  return sessionCookie(await signSession({ u: admin.username, exp: Date.now() + SESSION_TTL_MS }, admin.session_salt), void 0, secure);
}
__name(login, "login");
async function changePassword(store, currentPassword, newPassword, secure = true) {
  const admin = await getAdmin(store);
  if (!admin) throw new HttpError(400, "not installed");
  if (!await verifyPassword(currentPassword, admin.password_hash)) {
    throw new HttpError(401, "current password is incorrect");
  }
  if (String(newPassword || "").length < 10) throw new HttpError(400, "new password must be at least 10 characters");
  const salt = randomHex(32);
  await updateAdminPassword(store, await hashPassword(newPassword), salt);
  return sessionCookie(await signSession({ u: admin.username, exp: Date.now() + SESSION_TTL_MS }, salt), void 0, secure);
}
__name(changePassword, "changePassword");
async function currentAdmin(store, request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const admin = await getAdmin(store);
  if (!admin) return null;
  const payload = await verifySession(token, admin.session_salt);
  if (!payload || payload.u !== admin.username) return null;
  return { username: admin.username, created_at: admin.created_at };
}
__name(currentAdmin, "currentAdmin");
function sessionCookie(value, maxAgeSeconds = SESSION_TTL_MS / 1e3, secure = true) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly;${secure ? " Secure;" : ""} SameSite=Lax; Max-Age=${Math.floor(maxAgeSeconds)}`;
}
__name(sessionCookie, "sessionCookie");
function clearSessionCookie(secure = true) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly;${secure ? " Secure;" : ""} SameSite=Lax; Max-Age=0`;
}
__name(clearSessionCookie, "clearSessionCookie");
function isSecureRequest(request) {
  const proto = request && request.headers ? request.headers.get("x-forwarded-proto") : null;
  if (proto) return proto.split(",")[0].trim() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch (_) {
    return true;
  }
}
__name(isSecureRequest, "isSecureRequest");
function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}
__name(readCookie, "readCookie");
async function issueApiKey(store, name, limits = {}) {
  const raw2 = generateApiKey();
  const id8 = "key_" + randomHex(8);
  await insertApiKey(store, {
    id: id8,
    name: String(name || "Unnamed key").slice(0, 80),
    key_hash: await hashApiKey(raw2),
    // Last four characters only -- enough to tell two keys apart in the list,
    // useless to anyone who steals the database.
    key_hint: raw2.slice(-4),
    rate_limit_rpm: limits.rpm | 0,
    rate_limit_rpd: limits.rpd | 0
  });
  return { id: id8, key: raw2 };
}
__name(issueApiKey, "issueApiKey");
function readBearer(request) {
  const auth = request.headers.get("authorization") || "";
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (m) return m[1].trim();
  const xkey = request.headers.get("x-api-key");
  return xkey ? xkey.trim() : "";
}
__name(readBearer, "readBearer");
async function authenticateApiKey(store, request) {
  const raw2 = readBearer(request);
  if (!raw2) throw new HttpError(401, 'missing API key: send it as "Authorization: Bearer <key>" or "x-api-key: <key>"');
  const row = await findApiKeyByHash(store, await hashApiKey(raw2));
  if (!row) throw new HttpError(401, "invalid or revoked API key");
  return row;
}
__name(authenticateApiKey, "authenticateApiKey");
var HttpError = class extends Error {
  static {
    __name(this, "HttpError");
  }
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || null;
  }
};

// src/providers/openai.js
var FIRST_BYTE_TIMEOUT_MS = 6e4;
var NON_STREAM_TIMEOUT_MS = 3e5;
async function callUpstream({ baseUrl, apiKey, body, signal, path = "/chat/completions" }) {
  const headers = { "content-type": "application/json", accept: body.stream ? "text/event-stream" : "application/json" };
  if (apiKey) headers.authorization = "Bearer " + apiKey;
  return fetch(String(baseUrl).replace(/\/+$/, "") + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
    // A redirect here would carry the installer's provider key to a host the
    // catalog never named. Refuse rather than follow.
    redirect: "manual"
  });
}
__name(callUpstream, "callUpstream");
var VERDICT = {
  OK: "ok",
  CALLER: "caller",
  // the request is wrong -- return it, do not retry
  RATE_LIMIT: "rate_limit",
  // park this key, try the next candidate
  BAD_KEY: "bad_key",
  // this credential is dead -- park it hard
  UNAVAILABLE: "unavailable",
  // provider cannot serve this -- not the key's fault
  TRANSIENT: "transient",
  // momentary; another candidate will do
  SERVER: "server"
  // provider is sick -- counts toward the circuit
};
function classify(status) {
  if (status < 400) return VERDICT.OK;
  switch (status) {
    case 400:
    // malformed body
    case 413:
    // caller's payload is too large
    case 415:
    // caller sent a content type nobody accepts
    case 422:
      return VERDICT.CALLER;
    case 401:
      return VERDICT.BAD_KEY;
    case 403:
      return VERDICT.UNAVAILABLE;
    case 402:
    // our account is out of credit -- seen live from Pollinations
    case 404:
    // this provider does not carry the model, another might
    case 405:
    case 501:
      return VERDICT.UNAVAILABLE;
    case 408:
    // upstream gave up waiting
    case 409:
    // transient conflict
    case 425:
      return VERDICT.TRANSIENT;
    case 429:
      return VERDICT.RATE_LIMIT;
    default:
      return status >= 500 ? VERDICT.SERVER : VERDICT.UNAVAILABLE;
  }
}
__name(classify, "classify");
var DROP_FROM_CLIENT = /* @__PURE__ */ new Set(["stream_options"]);
function sanitizeOpenAIBody(body, modelId) {
  const out = {};
  for (const [k, v] of Object.entries(body || {})) {
    if (DROP_FROM_CLIENT.has(k)) continue;
    out[k] = v;
  }
  out.model = modelId;
  return out;
}
__name(sanitizeOpenAIBody, "sanitizeOpenAIBody");
var OPTIONAL_PARAMS = /* @__PURE__ */ new Set([
  "parallel_tool_calls",
  "reasoning_effort",
  "reasoning",
  "logprobs",
  "top_logprobs",
  "logit_bias",
  "store",
  "metadata",
  "seed",
  "service_tier",
  "stream_options",
  "frequency_penalty",
  "presence_penalty",
  "n",
  "prediction",
  "modalities",
  "verbosity"
]);
var CAP_FIELDS = ["max_tokens", "max_completion_tokens", "max_output_tokens"];
var CAP_PATTERNS = [
  /less than or equal to\s+(\d{2,7})/i,
  /at most\s+(\d{2,7})\s*(?:completion\s+)?tokens/i,
  /must be\s*(?:<=|=<|\u2264)\s*(\d{2,7})/i,
  /maximum(?:\s+\w+){0,3}\s+(?:is|of)?\s*(\d{2,7})/i,
  /supports?\s+(?:up to\s+)?(\d{2,7})\s*(?:output|completion)?\s*tokens/i
];
function outputCap(errorText, sentBody) {
  if (!errorText || !sentBody) return null;
  const text = String(errorText).slice(0, 2e3);
  const field = CAP_FIELDS.find((f) => Number.isFinite(Number(sentBody[f])));
  if (!field) return null;
  const asked = Number(sentBody[field]);
  for (const re of CAP_PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    const cap = Number(m[1]);
    if (!Number.isFinite(cap) || cap < 1 || cap >= asked) continue;
    return { field, cap };
  }
  return null;
}
__name(outputCap, "outputCap");
var MODEL_NOT_SUPPORTED_PATTERNS = [
  /model[_ ]not[_ ](supported|found|available)/i,
  /unsupported[_ ]model/i,
  /model[^\n"]{0,60}\b(not supported|unsupported|not found|does not exist|unknown model|no such model)\b/i,
  /only[^\n"]{0,80}\bis supported\b/i,
  /no such model/i
];
function modelNotSupported(errorText) {
  if (!errorText) return false;
  const text = String(errorText).slice(0, 4e3);
  return MODEL_NOT_SUPPORTED_PATTERNS.some((re) => re.test(text));
}
__name(modelNotSupported, "modelNotSupported");
function unsupportedParam(errorText, sentBody) {
  if (!errorText || !sentBody) return null;
  const text = String(errorText).slice(0, 2e3).toLowerCase();
  for (const name of OPTIONAL_PARAMS) {
    if (sentBody[name] === void 0) continue;
    if (!text.includes(name.toLowerCase())) continue;
    return name;
  }
  return null;
}
__name(unsupportedParam, "unsupportedParam");

// src/providers/anthropic-up.js
var DEFAULT_VERSION = "2023-06-01";
var DEFAULT_MAX_TOKENS = 4096;
async function callUpstream2({ baseUrl, apiKey, body, signal, version: version2, beta }) {
  const headers = {
    "content-type": "application/json",
    accept: body.stream ? "text/event-stream" : "application/json",
    "anthropic-version": version2 || DEFAULT_VERSION
  };
  if (apiKey) headers["x-api-key"] = apiKey;
  if (beta) headers["anthropic-beta"] = beta;
  return fetch(String(baseUrl).replace(/\/+$/, "") + "/v1/messages", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
    // Same rule as the OpenAI adapter: a redirect would carry the installer's
    // key to a host nobody named.
    redirect: "manual"
  });
}
__name(callUpstream2, "callUpstream");
function toAnthropicRequest(oai, modelId) {
  const out = { model: modelId, messages: [] };
  const system = [];
  const toolResults = [];
  const flushToolResults = /* @__PURE__ */ __name(() => {
    if (!toolResults.length) return;
    out.messages.push({ role: "user", content: toolResults.slice() });
    toolResults.length = 0;
  }, "flushToolResults");
  for (const m of oai.messages || []) {
    if (!m) continue;
    if (m.role === "system" || m.role === "developer") {
      pushText(system, m.content);
      continue;
    }
    if (m.role === "tool") {
      toolResults.push({
        type: "tool_result",
        tool_use_id: m.tool_call_id || "",
        content: toolResultContent(m.content)
      });
      continue;
    }
    flushToolResults();
    const blocks = [];
    const parts = Array.isArray(m.content) ? m.content : [{ type: "text", text: m.content }];
    for (const p of parts) {
      if (!p) continue;
      if (p.type === "text" && p.text) blocks.push({ type: "text", text: String(p.text) });
      else if (p.type === "image_url" && p.image_url && p.image_url.url) blocks.push(imageBlock(p.image_url.url));
    }
    for (const tc of m.tool_calls || []) {
      blocks.push({
        type: "tool_use",
        id: tc.id || "toolu_" + Math.random().toString(36).slice(2, 12),
        name: tc.function && tc.function.name || "",
        input: parseArgs(tc.function && tc.function.arguments)
      });
    }
    if (blocks.length) {
      out.messages.push({ role: m.role === "assistant" ? "assistant" : "user", content: blocks });
    }
  }
  flushToolResults();
  if (!out.messages.length) out.messages.push({ role: "user", content: [{ type: "text", text: "ping" }] });
  if (system.length) out.system = system.length === 1 && typeof system[0] === "string" ? system[0] : system.map((s) => typeof s === "string" ? { type: "text", text: s } : s);
  if (Array.isArray(oai.tools) && oai.tools.length) {
    const tools = oai.tools.filter((t) => t && t.function && t.function.name).map((t) => ({
      name: t.function.name,
      description: t.function.description || "",
      input_schema: t.function.parameters && typeof t.function.parameters === "object" ? t.function.parameters : { type: "object", properties: {} }
    }));
    if (tools.length) out.tools = tools;
  }
  if (oai.tool_choice != null) {
    if (oai.tool_choice === "auto") out.tool_choice = { type: "auto" };
    else if (oai.tool_choice === "required") out.tool_choice = { type: "any" };
    else if (oai.tool_choice === "none") out.tool_choice = { type: "none" };
    else if (oai.tool_choice.type === "function" && oai.tool_choice.function && oai.tool_choice.function.name) {
      out.tool_choice = { type: "tool", name: oai.tool_choice.function.name };
    }
  }
  const maxTokens = Number(oai.max_tokens);
  out.max_tokens = Number.isFinite(maxTokens) && maxTokens > 0 ? Math.round(maxTokens) : DEFAULT_MAX_TOKENS;
  if (Number.isFinite(Number(oai.temperature))) out.temperature = Number(oai.temperature);
  if (Number.isFinite(Number(oai.top_p))) out.top_p = Number(oai.top_p);
  if (oai.stop) out.stop_sequences = Array.isArray(oai.stop) ? oai.stop.map(String) : [String(oai.stop)];
  if (oai.stream) out.stream = true;
  return out;
}
__name(toAnthropicRequest, "toAnthropicRequest");
function pushText(into, content) {
  if (!content) return;
  if (typeof content === "string") {
    if (content.trim()) into.push(content);
    return;
  }
  if (Array.isArray(content)) {
    const text = content.filter((p) => p && p.type === "text" && p.text).map((p) => p.text).join("\n");
    if (text.trim()) into.push(text);
  }
}
__name(pushText, "pushText");
function imageBlock(url) {
  const s = String(url);
  const data = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(s);
  if (data && data[2]) {
    return { type: "image", source: { type: "base64", media_type: data[1] || "image/png", data: data[3] } };
  }
  if (/^https?:\/\//i.test(s)) return { type: "image", source: { type: "url", url: s } };
  return null;
}
__name(imageBlock, "imageBlock");
function toolResultContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.filter((p) => p && p.type === "text" && p.text).map((p) => p.text).join("\n");
  }
  return content == null ? "" : JSON.stringify(content);
}
__name(toolResultContent, "toolResultContent");
function parseArgs(argumentsJson) {
  if (!argumentsJson) return {};
  try {
    const v = JSON.parse(argumentsJson);
    return v && typeof v === "object" ? v : {};
  } catch (_) {
    return {};
  }
}
__name(parseArgs, "parseArgs");
var STOP_REASON = {
  end_turn: "stop",
  stop_sequence: "stop",
  max_tokens: "length",
  tool_use: "tool_calls",
  refusal: "stop"
};
function toOpenAIJson(anth, requestedModel) {
  const blocks = Array.isArray(anth && anth.content) ? anth.content : [];
  let text = "";
  let reasoning = "";
  const toolCalls = [];
  for (const b of blocks) {
    if (!b) continue;
    if (b.type === "text" && b.text) text += b.text;
    else if (b.type === "thinking" && b.thinking) reasoning += b.thinking;
    else if (b.type === "tool_use") {
      toolCalls.push({
        id: b.id || "toolu_" + Math.random().toString(36).slice(2),
        type: "function",
        function: { name: b.name || "", arguments: JSON.stringify(b.input == null ? {} : b.input) }
      });
    }
  }
  const usage = anth.usage || {};
  const out = {
    id: "chatcmpl-" + (anth.id || Math.random().toString(36).slice(2)),
    object: "chat.completion",
    created: Math.floor((Date.parse(anth.created_at) || Date.now()) / 1e3),
    model: requestedModel,
    choices: [{
      index: 0,
      message: {
        role: "assistant",
        ...text ? { content: text } : { content: null },
        ...reasoning ? { reasoning_content: reasoning } : {},
        ...toolCalls.length ? { tool_calls: toolCalls } : {}
      },
      finish_reason: STOP_REASON[anth.stop_reason] || "stop"
    }],
    usage: {
      prompt_tokens: usage.input_tokens || 0,
      completion_tokens: usage.output_tokens || 0
    }
  };
  return out;
}
__name(toOpenAIJson, "toOpenAIJson");
function toOpenAIChunkStream(rawBody) {
  const id8 = "chatcmpl-anthropic-" + Math.random().toString(36).slice(2, 12);
  let model = "";
  let inputTokens = 0;
  let outputTokens = 0;
  const toolBlocks = /* @__PURE__ */ new Map();
  const frame = /* @__PURE__ */ __name((obj) => encoder.encode("data: " + JSON.stringify(obj) + "\n\n"), "frame");
  const chunk = /* @__PURE__ */ __name((delta, extra = {}) => ({
    id: id8,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1e3),
    model,
    choices: [{ index: 0, delta, finish_reason: null }],
    ...extra
  }), "chunk");
  return new ReadableStream({
    async start(controller) {
      const dec = new TextDecoder();
      const enc2 = new TextEncoder();
      let ended = false;
      const finish = /* @__PURE__ */ __name(() => {
        if (!ended) {
          ended = true;
          try {
            controller.enqueue(enc2.encode("data: [DONE]\n\n"));
          } catch (_) {
          }
        }
      }, "finish");
      try {
        for await (const data of sseDataFrames(rawBody)) {
          if (data === "[DONE]") break;
          let ev;
          try {
            ev = JSON.parse(data);
          } catch (_) {
            continue;
          }
          switch (ev.type) {
            case "message_start": {
              model = ev.message && ev.message.model || model;
              const u = ev.message && ev.message.usage || {};
              inputTokens = u.input_tokens || 0;
              controller.enqueue(frame(chunk({}, { usage: { prompt_tokens: inputTokens, completion_tokens: 0 } })));
              break;
            }
            case "content_block_start": {
              const b = ev.content_block || {};
              if (b.type === "tool_use") {
                const slot2 = toolBlocks.size;
                toolBlocks.set(ev.index, slot2);
                controller.enqueue(frame(chunk({
                  tool_calls: [{ index: slot2, id: b.id || "toolu_" + Math.random().toString(36).slice(2), type: "function", function: { name: b.name || "", arguments: "" } }]
                })));
              }
              break;
            }
            case "content_block_delta": {
              const d = ev.delta || {};
              if (d.type === "text_delta" && d.text) controller.enqueue(frame(chunk({ content: d.text })));
              else if (d.type === "thinking_delta" && d.thinking) controller.enqueue(frame(chunk({ reasoning_content: d.thinking })));
              else if (d.type === "input_json_delta" && d.partial_json) {
                const slot2 = toolBlocks.get(ev.index);
                if (slot2 != null) controller.enqueue(frame(chunk({ tool_calls: [{ index: slot2, function: { arguments: d.partial_json } }] })));
              }
              break;
            }
            case "message_delta": {
              outputTokens = ev.usage && ev.usage.output_tokens || outputTokens;
              const stop = STOP_REASON[ev.delta && ev.delta.stop_reason] || "stop";
              controller.enqueue(frame(Object.assign(chunk({}, { usage: { prompt_tokens: inputTokens, completion_tokens: outputTokens } }), {
                choices: [{ index: 0, delta: {}, finish_reason: stop }]
              })));
              break;
            }
            case "error": {
              controller.enqueue(frame({ error: ev.error && ev.error.message ? ev.error : { message: "upstream stream failed" } }));
              break;
            }
          }
        }
      } catch (err) {
        try {
          controller.enqueue(frame({ error: { message: "upstream stream failed: " + (err && err.message || "connection closed") } }));
        } catch (_) {
        }
      } finally {
        finish();
        try {
          controller.close();
        } catch (_) {
        }
      }
    }
  });
}
__name(toOpenAIChunkStream, "toOpenAIChunkStream");
function tapAnthropicStream(rawBody, { model = null, onUsage = null, onEnd = null } = {}) {
  let inputTokens = 0;
  let outputTokens = 0;
  let ended = false;
  const finish = /* @__PURE__ */ __name(() => {
    if (ended) return;
    ended = true;
    if (onUsage) {
      try {
        onUsage({ input_tokens: inputTokens, output_tokens: outputTokens });
      } catch (_) {
      }
    }
    if (onEnd) {
      try {
        onEnd({ prompt_tokens: inputTokens, completion_tokens: outputTokens });
      } catch (_) {
      }
    }
  }, "finish");
  const active = !!(model || onUsage);
  return new ReadableStream({
    async start(controller) {
      const dec = new TextDecoder();
      let pending = "";
      try {
        const reader = rawBody.getReader();
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!active) {
            controller.enqueue(value);
            continue;
          }
          pending += dec.decode(value, { stream: true });
          const cut = lastFrameEnd(pending);
          if (cut === -1) continue;
          const frame = pending.slice(0, cut);
          pending = pending.slice(cut);
          controller.enqueue(encoder.encode(relayFrame(frame, model)));
        }
        if (pending) controller.enqueue(encoder.encode(relayFrame(pending, model)));
        try {
          reader.releaseLock();
        } catch (_) {
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        finish();
      }
    }
  });
  function relayFrame(frame, rewriteModel) {
    let out = "";
    for (const line of frame.split("\n")) {
      const clean = line.endsWith("\r") ? line.slice(0, -1) : line;
      noteUsage(clean);
      out += relayLine(clean, rewriteModel) + "\n";
    }
    return out;
  }
  __name(relayFrame, "relayFrame");
  function noteUsage(line) {
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    let ev;
    try {
      ev = JSON.parse(payload);
    } catch (_) {
      return;
    }
    if (!ev || typeof ev !== "object") return;
    if (ev.type === "message_start" && ev.message && ev.message.usage) {
      inputTokens = ev.message.usage.input_tokens || inputTokens;
    } else if (ev.type === "message_delta" && ev.usage) {
      outputTokens = ev.usage.output_tokens || outputTokens;
    }
  }
  __name(noteUsage, "noteUsage");
}
__name(tapAnthropicStream, "tapAnthropicStream");
function lastFrameEnd(buf) {
  const lf = buf.lastIndexOf("\n\n");
  const crlf = buf.lastIndexOf("\r\n\r\n");
  if (lf === -1 && crlf === -1) return -1;
  return Math.max(lf + 2, crlf + 4);
}
__name(lastFrameEnd, "lastFrameEnd");
var encoder = new TextEncoder();
function relayLine(line, model) {
  if (!model || !line.startsWith("data:")) return line;
  const payload = line.slice(5).trim();
  if (!payload || payload === "[DONE]") return line;
  try {
    const ev = JSON.parse(payload);
    if (ev && ev.type === "message_start" && ev.message && ev.message.model) {
      ev.message.model = model;
      return "data: " + JSON.stringify(ev);
    }
  } catch (_) {
  }
  return line;
}
__name(relayLine, "relayLine");
function hasAnthropicMeaningful(text) {
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    let ev;
    try {
      ev = JSON.parse(payload);
    } catch (_) {
      continue;
    }
    if (!ev || typeof ev !== "object") continue;
    if (ev.type === "content_block_delta") {
      const d = ev.delta || {};
      if (d.type === "text_delta" && d.text || d.type === "thinking_delta" && d.thinking || d.type === "input_json_delta" && d.partial_json) return true;
      continue;
    }
    if (ev.type === "content_block_start" && ev.content_block && ev.content_block.type === "tool_use") return true;
    if (ev.type === "error") return true;
  }
  return false;
}
__name(hasAnthropicMeaningful, "hasAnthropicMeaningful");
async function* sseDataFrames(body) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let sep;
      while ((sep = frameEnd(buf)) !== -1) {
        const frameText = buf.slice(0, sep.at);
        buf = buf.slice(sep.at + sep.len);
        const data = dataLines(frameText);
        if (data !== null) yield data;
      }
    }
    const tail = dataLines(buf);
    if (tail !== null) yield tail;
  } finally {
    try {
      reader.releaseLock();
    } catch (_) {
    }
  }
}
__name(sseDataFrames, "sseDataFrames");
function frameEnd(buf) {
  const lf = buf.indexOf("\n\n");
  const crlf = buf.indexOf("\r\n\r\n");
  if (lf === -1 && crlf === -1) return -1;
  if (crlf === -1 || lf !== -1 && lf < crlf) return { at: lf, len: 2 };
  return { at: crlf, len: 4 };
}
__name(frameEnd, "frameEnd");
function dataLines(frame) {
  const lines = frame.split(/\r?\n/);
  const data = [];
  for (const line of lines) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  if (!data.length) return null;
  return data.join("\n");
}
__name(dataLines, "dataLines");

// src/providers/kiro.js
var kiro_exports = {};
__export(kiro_exports, {
  MODELS: () => MODELS,
  VERDICT: () => VERDICT,
  callUpstream: () => callUpstream3,
  chatUrl: () => chatUrl,
  classify: () => classify,
  hasMeaningful: () => hasMeaningful,
  parseToken: () => parseToken,
  readReply: () => readReply,
  refreshAccount: () => refreshAccount,
  scanEvents: () => scanEvents,
  toOpenAIChunkStream: () => toOpenAIChunkStream2,
  toOpenAIJson: () => toOpenAIJson2,
  toRequest: () => toRequest
});
function env2(name) {
  try {
    return process.env[name] || "";
  } catch (_) {
    return "";
  }
}
__name(env2, "env");
function regionOf(token) {
  const r = String(token.region || "").trim();
  return REGION_RE.test(r) ? r : "us-east-1";
}
__name(regionOf, "regionOf");
function authRefreshUrl(token) {
  const over = env2("KIRO_AUTH_BASE");
  if (over) return over.replace(/\/+$/, "") + "/refreshToken";
  return "https://prod." + regionOf(token) + ".auth.desktop.kiro.dev/refreshToken";
}
__name(authRefreshUrl, "authRefreshUrl");
function oidcRefreshUrl(token) {
  const over = env2("KIRO_OIDC_BASE");
  if (over) return over.replace(/\/+$/, "") + "/token";
  return "https://oidc." + regionOf(token) + ".amazonaws.com/token";
}
__name(oidcRefreshUrl, "oidcRefreshUrl");
function chatUrl(baseUrl) {
  return String(baseUrl).replace(/\/+$/, "") + "/generateAssistantResponse";
}
__name(chatUrl, "chatUrl");
function parseToken(raw2) {
  const text = String(raw2 || "").trim();
  if (!text) throw new Error("no account token pasted");
  if (text[0] === "{") {
    let t;
    try {
      t = JSON.parse(text);
    } catch (_) {
      throw new Error("the token looks like JSON but does not parse");
    }
    if (!t.refreshToken) throw new Error("the token JSON has no refreshToken field");
    return t;
  }
  if (/^[A-Za-z0-9_\-.]{20,}$/.test(text)) return { refreshToken: text };
  throw new Error("paste the whole kiro-auth-token.json, or the refreshToken from it");
}
__name(parseToken, "parseToken");
async function refreshAccount(token) {
  const t = token && typeof token === "object" ? token : parseToken(token);
  const useOidc = !!(t.clientId && t.clientSecret);
  const url = useOidc ? oidcRefreshUrl(t) : authRefreshUrl(t);
  const body = useOidc ? { grantType: "refresh_token", clientId: t.clientId, clientSecret: t.clientSecret, refreshToken: t.refreshToken } : { refreshToken: t.refreshToken };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "KiroIDE-0.7.45-tiermux"
    },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  if (!res.ok) throw new Error("token refresh answered HTTP " + res.status + " " + text.slice(0, 160));
  let out;
  try {
    out = JSON.parse(text);
  } catch (_) {
    throw new Error("token refresh did not return JSON");
  }
  if (!out.accessToken) throw new Error("token refresh returned no accessToken");
  const expiresIn = Number(out.expiresIn) > 0 ? Number(out.expiresIn) : 3600;
  const merged = {
    ...t,
    accessToken: out.accessToken,
    refreshToken: out.refreshToken || t.refreshToken,
    ...out.profileArn ? { profileArn: out.profileArn } : {}
  };
  const arn = String(merged.profileArn || "");
  const account = arn ? arn.includes("/") ? arn.split("/").pop() : arn.split(":").pop() : "kiro";
  return { access: out.accessToken, token: merged, expiresMs: Date.now() + (expiresIn - 60) * 1e3, account };
}
__name(refreshAccount, "refreshAccount");
function uuid() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    return (c === "x" ? r : r & 3 | 8).toString(16);
  });
}
__name(uuid, "uuid");
var TEXT = /* @__PURE__ */ __name((m) => {
  if (typeof m.content === "string") return m.content;
  if (Array.isArray(m.content)) return m.content.map((p) => p && p.text || "").join("");
  return "";
}, "TEXT");
function flatten(messages) {
  const lines = [];
  for (const m of messages || []) {
    const text = TEXT(m).trim();
    if (!text) continue;
    if (m.role === "tool") lines.push("[Tool result" + (m.tool_call_id ? " (" + m.tool_call_id + ")" : "") + "]\n" + text);
    else lines.push((m.role === "assistant" ? "[Assistant]\n" : "") + text);
  }
  return lines.join("\n\n");
}
__name(flatten, "flatten");
function toRequest(oai, modelId, token) {
  const messages = Array.isArray(oai.messages) ? oai.messages : [];
  const tools = Array.isArray(oai.tools) && oai.tools.length ? oai.tools : null;
  const last = messages.length ? messages[messages.length - 1] : null;
  const history = [];
  for (let i = 0; i < messages.length - 1; i++) {
    const m = messages[i];
    const text = TEXT(m).trim();
    if (m.role === "assistant") {
      const entry = { assistantResponseMessage: { content: text } };
      if (tools && Array.isArray(m.tool_calls) && m.tool_calls.length) {
        entry.assistantResponseMessage.toolUses = m.tool_calls.map((tc) => ({
          toolUseId: tc.id || uuid(),
          name: tc.function && tc.function.name || "",
          input: safeParseObject(tc.function && tc.function.arguments)
        }));
      }
      history.push(entry);
    } else if (m.role === "tool") {
      const result = {
        toolResult: {
          content: [{ text: text || "(empty result)" }],
          status: "success",
          toolUseId: m.tool_call_id || ""
        }
      };
      const prev = history[history.length - 1];
      if (prev && prev.assistantResponseMessage) history.push({ userInputMessage: { content: "", userInputMessageContext: { toolResults: [result] }, origin: "AI_EDITOR" } });
      else history.push({ userInputMessage: { content: "[Tool result]\n" + (text || ""), origin: "AI_EDITOR" } });
    } else if (text) {
      history.push({ userInputMessage: { content: text, origin: "AI_EDITOR" } });
    }
  }
  const userMessage2 = { content: "", modelId, origin: "AI_EDITOR" };
  if (tools) {
    userMessage2.userInputMessageContext = {
      tools: tools.map((t) => ({
        toolSpecification: {
          name: t.function && t.function.name || t.name || "",
          description: t.function && t.function.description || t.description || "",
          inputSchema: { json: t.function && t.function.parameters || t.parameters || { type: "object" } }
        }
      })),
      toolResults: []
    };
    if (last && last.role === "tool") {
      userMessage2.userInputMessageContext.toolResults = [{
        toolResult: { content: [{ text: TEXT(last) || "(empty result)" }], status: "success", toolUseId: last.tool_call_id || "" }
      }];
      userMessage2.content = "";
    } else {
      userMessage2.content = TEXT(last) || "";
    }
  } else {
    userMessage2.content = flatten(messages) || "";
  }
  const payload = {
    conversationState: {
      chatTriggerType: "MANUAL",
      conversationId: uuid(),
      currentMessage: { userInputMessage: userMessage2 }
    }
  };
  if (history.length) payload.conversationState.history = history;
  if (token && token.profileArn) payload.profileArn = token.profileArn;
  return payload;
}
__name(toRequest, "toRequest");
function safeParseObject(s) {
  if (!s) return {};
  if (typeof s === "object") return s;
  try {
    return JSON.parse(String(s));
  } catch (_) {
    return {};
  }
}
__name(safeParseObject, "safeParseObject");
async function callUpstream3({ baseUrl, access, body, signal, token }) {
  const headers = {
    "authorization": "Bearer " + access,
    "content-type": "application/x-amz-json-1.0",
    "x-amz-target": "AmazonCodeWhispererStreamingService.GenerateAssistantResponse",
    "user-agent": "aws-sdk-js/1.0.27 ua/2.1 os/win32#10.0.19044 lang/js md/nodejs#22.21.1 api/codewhispererstreaming#1.0.27 m/E KiroIDE-0.7.45-tiermux",
    "x-amz-user-agent": "aws-sdk-js/1.0.27 KiroIDE-0.7.45-tiermux",
    "x-amzn-codewhisperer-optout": "true",
    "x-amzn-kiro-agent-mode": "vibe",
    "amz-sdk-invocation-id": uuid(),
    "amz-sdk-request": "attempt=1; max=3"
  };
  return fetch(chatUrl(baseUrl), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
    redirect: "manual",
    ...token && token.profileArn ? {} : {}
  });
}
__name(callUpstream3, "callUpstream");
var EVENT_LEADS = ['{"content":', '{"name":', '{"input":', '{"stop":', '{"usage":', '{"contextUsagePercentage":'];
function scanEvents(text) {
  const found = [];
  let i = 0;
  while (i < text.length) {
    let hit = null;
    for (const lead of EVENT_LEADS) {
      const at = text.indexOf(lead, i);
      if (at !== -1 && (hit === null || at < hit.at)) hit = { at, lead };
    }
    if (!hit) break;
    const end = balancedEnd(text, hit.at);
    if (end === -1) break;
    let obj = null;
    try {
      obj = JSON.parse(text.slice(hit.at, end));
    } catch (_) {
      obj = null;
    }
    if (obj) found.push(obj);
    i = end;
  }
  return found;
}
__name(scanEvents, "scanEvents");
function balancedEnd(text, start) {
  let depth = 0, inStr = false, esc2 = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc2) esc2 = false;
      else if (ch === "\\") esc2 = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}
__name(balancedEnd, "balancedEnd");
function readReply(text) {
  const content = [];
  const toolCalls = [];
  let open = null;
  let usage = null;
  for (const ev of scanEvents(text)) {
    if (typeof ev.content === "string") {
      content.push(ev.content);
      continue;
    }
    if (ev.usage !== void 0) {
      usage = ev.usage;
      continue;
    }
    if (typeof ev.name === "string" && !ev.stop) {
      open = { id: uuid(), name: ev.name, input: typeof ev.input === "string" ? ev.input : JSON.stringify(ev.input || {}) };
      continue;
    }
    if (open && ev.input !== void 0 && ev.stop === void 0) {
      open.input += typeof ev.input === "string" ? ev.input : JSON.stringify(ev.input);
      continue;
    }
    if (open && ev.stop !== void 0) {
      toolCalls.push({ id: open.id, name: open.name, args: open.input });
      open = null;
    }
  }
  if (open) toolCalls.push({ id: open.id, name: open.name, args: open.input });
  return { text: content.join(""), toolCalls, usage };
}
__name(readReply, "readReply");
function toOpenAIJson2(text, modelId) {
  const reply = readReply(String(text || ""));
  const message = { role: "assistant", content: reply.text || "" };
  if (reply.toolCalls.length) {
    message.tool_calls = reply.toolCalls.map((tc) => ({
      id: tc.id,
      type: "function",
      function: { name: tc.name, arguments: tc.args || "{}" }
    }));
    if (!message.content) message.content = null;
  }
  return {
    id: "chatcmpl-kiro-" + uuid().slice(0, 8),
    object: "chat.completion",
    created: Math.floor(Date.now() / 1e3),
    model: modelId,
    choices: [{ index: 0, message, finish_reason: reply.toolCalls.length ? "tool_calls" : "stop" }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  };
}
__name(toOpenAIJson2, "toOpenAIJson");
function hasMeaningful(text) {
  const reply = readReply(String(text || ""));
  return !!(reply.text.trim() || reply.toolCalls.length);
}
__name(hasMeaningful, "hasMeaningful");
function toOpenAIChunkStream2(raw2, modelId) {
  const decoder2 = new TextDecoder();
  const encoder3 = new TextEncoder();
  let buffer = "";
  let done = false;
  return new ReadableStream({
    async start(controller) {
      const reader = raw2.getReader();
      const id8 = "chatcmpl-kiro-" + uuid().slice(0, 8);
      const created = Math.floor(Date.now() / 1e3);
      const frame = /* @__PURE__ */ __name((delta, finish) => {
        const chunk = { id: id8, object: "chat.completion.chunk", created, model: modelId, choices: [{ index: 0, delta, finish_reason: finish || null }] };
        controller.enqueue(encoder3.encode("data: " + JSON.stringify(chunk) + "\n\n"));
      }, "frame");
      try {
        frame({ role: "assistant" }, null);
        let full = "";
        for (; ; ) {
          const { value, done: ended } = await reader.read();
          if (ended) break;
          const decoded = decoder2.decode(value, { stream: true });
          buffer += decoded;
          full += decoded;
          for (const ev of scanEvents(buffer)) {
            if (typeof ev.content === "string" && ev.content) frame({ content: ev.content }, null);
          }
          buffer = remaining(buffer);
        }
        buffer += decoder2.decode();
        full += buffer;
        const reply = readReply(full);
        if (reply.toolCalls.length) {
          frame({
            tool_calls: reply.toolCalls.map((tc, i) => ({
              index: i,
              id: tc.id,
              type: "function",
              function: { name: tc.name, arguments: tc.args || "{}" }
            }))
          }, null);
        }
        frame({}, reply.toolCalls.length ? "tool_calls" : "stop");
        controller.enqueue(encoder3.encode("data: [DONE]\n\n"));
        done = true;
        controller.close();
      } catch (err) {
        if (!done) {
          try {
            frame({}, "stop");
            controller.enqueue(encoder3.encode("data: [DONE]\n\n"));
            controller.close();
          } catch (_) {
          }
        }
        void err;
      }
    }
  });
}
__name(toOpenAIChunkStream2, "toOpenAIChunkStream");
function remaining(buffer) {
  let last = -1;
  let i = 0;
  for (; ; ) {
    const at = buffer.indexOf('{"', i);
    if (at === -1) break;
    const end = balancedEnd(buffer, at);
    if (end === -1) break;
    last = end;
    i = end;
  }
  return last === -1 ? buffer : buffer.slice(last);
}
__name(remaining, "remaining");
var MODELS = [
  "claude-sonnet-4.5",
  "claude-opus-4.5",
  "auto",
  "deepseek-3.2",
  "glm-5",
  "minimax-m2.5",
  "minimax-m2.1",
  "qwen3-coder-next"
];

// src/providers/qoder.js
var qoder_exports = {};
__export(qoder_exports, {
  MODELS: () => MODELS2,
  VERDICT: () => VERDICT,
  buildMessages: () => buildMessages,
  callUpstream: () => callUpstream4,
  chatUrl: () => chatUrl2,
  classify: () => classify,
  hasMeaningful: () => hasMeaningful2,
  parseToken: () => parseToken2,
  readReply: () => readReply2,
  refreshAccount: () => refreshAccount2,
  toOpenAIChunkStream: () => toOpenAIChunkStream3,
  toOpenAIJson: () => toOpenAIJson3,
  toRequest: () => toRequest2
});
import { createHash, randomBytes as randomBytes2, publicEncrypt, createCipheriv, constants } from "node:crypto";
function authBase() {
  try {
    return process.env && process.env.QODER_AUTH_BASE || "https://gateway.qoder.com.cn";
  } catch (_) {
    return "https://gateway.qoder.com.cn";
  }
}
__name(authBase, "authBase");
function chatBase() {
  try {
    return process.env && process.env.QODER_CHAT_BASE || authBase();
  } catch (_) {
    return "https://gateway.qoder.com.cn";
  }
}
__name(chatBase, "chatBase");
var CUSTOM_ALPHABET = "_doRTgHZBKcGVjlvpC,@aFSx#DPuNJme&i*MzLOEn)sUrthbf%Y^w.(kIQyXqWA!";
var STD_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var CUSTOM_PAD = "$";
var S2C = /* @__PURE__ */ new Map();
var C2S = /* @__PURE__ */ new Map();
for (let i = 0; i < 64; i++) {
  S2C.set(STD_ALPHABET[i], CUSTOM_ALPHABET[i]);
  C2S.set(CUSTOM_ALPHABET[i], STD_ALPHABET[i]);
}
S2C.set("=", CUSTOM_PAD);
C2S.set(CUSTOM_PAD, "=");
function customEncode(bytes) {
  const std = Buffer.from(bytes).toString("base64");
  const n = std.length;
  const a = Math.floor(n / 3);
  const rearranged = std.slice(n - a) + std.slice(a, n - a) + std.slice(0, a);
  let out = "";
  for (const ch of rearranged) {
    const m = S2C.get(ch);
    if (m === void 0) throw new Error("char out of alphabet: " + JSON.stringify(ch));
    out += m;
  }
  return out;
}
__name(customEncode, "customEncode");
var APPCODE = "cosy";
var SECRET = "d2FyLCB3YXIgbmV2ZXIgY2hhbmdlcw==";
var SEP = "&";
var COSY_VERSION = "0.1.43";
var SERVER_PUBKEY_PEM = [
  "-----BEGIN PUBLIC KEY-----",
  "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDA8iMH5c02LilrsERw9t6Pv5Nc",
  "4k6Pz1EaDicBMpdpxKduSZu5OANqUq8er4GM95omAGIOPOh+Nx0spthYA2BqGz+l",
  "6HRkPJ7S236FZz73In/KVuLnwI8JJ2CbuJap8kvheCCZpmAWpb/cPx/3Vr/J6I17",
  "XcW+ML9FoCI6AOvOzwIDAQAB",
  "-----END PUBLIC KEY-----"
].join("\n");
var md5 = /* @__PURE__ */ __name((s) => createHash("md5").update(String(s), "utf8").digest("hex"), "md5");
var uuid2 = /* @__PURE__ */ __name(() => typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : randomBytes2(16).toString("hex"), "uuid");
function rfc1123() {
  return (/* @__PURE__ */ new Date()).toUTCString().replace("GMT", "GMT");
}
__name(rfc1123, "rfc1123");
function parseToken2(raw2) {
  const text = String(raw2 || "").trim();
  if (!text) throw new Error("no Qoder PAT pasted");
  if (text[0] === "{") {
    let t;
    try {
      t = JSON.parse(text);
    } catch (_) {
      throw new Error("the token looks like JSON but does not parse");
    }
    if (!t.personalToken) throw new Error("the token JSON has no personalToken field");
    return t;
  }
  return { personalToken: text };
}
__name(parseToken2, "parseToken");
function commonAuthHeaders(machine, date, sig) {
  return {
    "cosy-machinetoken": machine.token,
    "cosy-machinetype": machine.type,
    "login-version": "v2",
    "appcode": APPCODE,
    "accept": "application/json",
    "accept-encoding": "identity",
    "cosy-version": COSY_VERSION,
    "cosy-clienttype": "5",
    "date": date,
    "signature": sig,
    "content-type": "application/json",
    "cosy-machineid": machine.id,
    "user-agent": "Go-http-client/2.0"
  };
}
__name(commonAuthHeaders, "commonAuthHeaders");
async function postEncoded(path, obj, machine) {
  const date = rfc1123();
  const sig = md5(APPCODE + SEP + SECRET + SEP + date);
  const body = customEncode(Buffer.from(JSON.stringify(obj), "utf8"));
  const res = await fetch(authBase() + path, {
    method: "POST",
    headers: commonAuthHeaders(machine, date, sig),
    body,
    redirect: "manual"
  });
  const text = await res.text();
  if (res.status === 401 || res.status === 403) throw new Error("auth rejected: HTTP " + res.status + " " + text.slice(0, 140));
  if (!res.ok) throw new Error("HTTP " + res.status + " at " + path);
  try {
    return JSON.parse(text);
  } catch (_) {
    throw new Error(path + " did not return JSON");
  }
}
__name(postEncoded, "postEncoded");
async function requestJobToken(token, needRefresh, machine) {
  const inner = {
    personalToken: token.personalToken || "",
    securityOauthToken: token.securityOauthToken || "",
    refreshToken: token.refreshToken || "",
    needRefresh,
    authInfo: {}
  };
  const outer = { payload: JSON.stringify(inner), encodeVersion: "1" };
  const res = await postEncoded("/algo/api/v3/user/jobToken?Encode=1", outer, machine);
  const jt = res && res.data ? res.data : res;
  if (!jt || !(jt.refreshToken || jt.securityOauthToken)) {
    throw new Error("jobToken response carried no session tokens");
  }
  return jt;
}
__name(requestJobToken, "requestJobToken");
async function refreshAccount2(token) {
  const t = token && typeof token === "object" ? token : parseToken2(token);
  const machine = machineFor(t);
  const jt = await requestJobToken(t, !!(t.refreshToken && t.securityOauthToken), machine);
  const expireRaw = Number(jt.expireTime);
  const expiresMs = expireRaw > 1e12 ? expireRaw : expireRaw > 0 ? expireRaw * 1e3 : Date.now() + 20 * 3600 * 1e3;
  const merged = {
    personalToken: t.personalToken,
    refreshToken: jt.refreshToken || t.refreshToken || "",
    securityOauthToken: jt.securityOauthToken || t.securityOauthToken || "",
    ...jt.name ? { name: jt.name } : {},
    ...jt.id ? { uid: jt.id } : {},
    ...jt.userType ? { userType: jt.userType } : {},
    machine: t.machine
  };
  return { access: null, token: merged, expiresMs, account: jt.name || jt.id || "qoder" };
}
__name(refreshAccount2, "refreshAccount");
function machineFor(token) {
  if (token.machine && token.machine.id) return token.machine;
  return {
    id: uuid2(),
    token: randomBytes2(25).toString("hex"),
    type: randomBytes2(9).toString("hex")
  };
}
__name(machineFor, "machineFor");
function identityOf(token) {
  return {
    name: token.name || "",
    aid: token.uid || "",
    uid: token.uid || "",
    yx_uid: "",
    organization_id: "",
    organization_name: "",
    user_type: token.userType || "personal_standard",
    security_oauth_token: token.securityOauthToken || "",
    refresh_token: token.refreshToken || ""
  };
}
__name(identityOf, "identityOf");
function newSession(token) {
  const machine = machineFor(token);
  const tempKey = Buffer.from(randomBytes2(8).toString("hex").slice(0, 16), "ascii");
  const cosyKey = publicEncrypt(
    { key: SERVER_PUBKEY_PEM, padding: constants.RSA_PKCS1_PADDING },
    tempKey
  ).toString("base64");
  const identityJson = Buffer.from(JSON.stringify(identityOf(token)), "utf8");
  const cipher = createCipheriv("aes-128-cbc", tempKey, tempKey);
  const info3 = Buffer.concat([cipher.update(identityJson), cipher.final()]).toString("base64");
  return { machine, cosyKey, info: info3, uid: identityOf(token).uid };
}
__name(newSession, "newSession");
function payloadB64(info3) {
  const m = { cosyVersion: COSY_VERSION, ideVersion: "", info: info3, requestId: uuid2(), version: "v1" };
  const sorted = {};
  for (const k of Object.keys(m).sort()) sorted[k] = m[k];
  return Buffer.from(JSON.stringify(sorted), "utf8").toString("base64");
}
__name(payloadB64, "payloadB64");
function chatHeaders(sess, date, bearer, accept, body, pathSig, modelKey) {
  const payload = payloadB64(sess.info);
  const sig = md5(payload + "\n" + sess.cosyKey + "\n" + date + "\n" + body + "\n" + pathSig);
  const headers = {
    "cosy-data-policy": "AGREE",
    "content-type": "application/json",
    "cosy-machinetype": sess.machine.type,
    "cosy-clienttype": "5",
    "cosy-date": date,
    "cosy-user": sess.uid,
    "cosy-key": sess.cosyKey,
    "accept": accept,
    "authorization": "Bearer COSY." + payload + "." + sig,
    "accept-encoding": "identity",
    "cosy-version": COSY_VERSION,
    "cosy-machineid": sess.machine.id,
    "cosy-machinetoken": sess.machine.token,
    "login-version": "v2",
    "user-agent": "Go-http-client/2.0"
  };
  if (modelKey) {
    headers["x-model-key"] = modelKey;
    headers["x-model-source"] = "system";
  }
  return headers;
}
__name(chatHeaders, "chatHeaders");
function sigPath(url) {
  const path = String(url).replace(/^https?:\/\/[^/]+/, "");
  return path.startsWith("/algo") ? path.slice("/algo".length) : path;
}
__name(sigPath, "sigPath");
function chatUrl2() {
  return chatBase() + "/algo/api/v2/service/pro/sse/agent_chat_generation?FetchKeys=llm_model_result&AgentId=agent_common&Encode=1";
}
__name(chatUrl2, "chatUrl");
var MODEL_KEYS = {
  "Qwen3.8-Max-Preview": "qmodel_preview",
  "Qwen3.7-Max": "qmodel_latest",
  "Qwen3.7-Plus": "qmodel",
  "Qwen3.6-Flash": "q36fmodel",
  "DeepSeek-V4-Pro": "dmodel",
  "DeepSeek-V4-Flash": "dfmodel",
  "GLM-5.2": "gm51model",
  "Kimi-K2.7-Code": "kmodel",
  "MiniMax-M2.7": "mmodel"
};
var MODELS2 = Object.keys(MODEL_KEYS);
function modelKeyOf2(modelId) {
  if (MODEL_KEYS[modelId]) return MODEL_KEYS[modelId];
  return modelId;
}
__name(modelKeyOf2, "modelKeyOf");
var TEXT2 = /* @__PURE__ */ __name((m) => {
  if (typeof m.content === "string") return m.content;
  if (Array.isArray(m.content)) return m.content.map((p) => p && p.text || "").join("");
  return "";
}, "TEXT");
function blankMeta() {
  return { fov_switch: false };
}
__name(blankMeta, "blankMeta");
function userMessage(text, imageUrls) {
  const parts = [];
  for (const url of imageUrls || []) parts.push({ type: "image_url", image_url: { url } });
  if (String(text).trim()) parts.push({ type: "text", text: String(text) });
  if (!parts.length) parts.push({ type: "text", text: "" });
  return {
    role: "user",
    content: "",
    contents: parts,
    response_meta: blankMeta(),
    reasoning_content_signature: ""
  };
}
__name(userMessage, "userMessage");
function structured(role, text) {
  return { role, content: text || "", response_meta: blankMeta(), reasoning_content_signature: "" };
}
__name(structured, "structured");
function buildMessages(messages, tools) {
  const out = [];
  for (let i = 0; i < (messages || []).length; i++) {
    const m = messages[i];
    const text = TEXT2(m).trim();
    if (m.role === "assistant" && tools && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      const nextIsTool = messages.slice(i + 1).some((x) => x.role === "tool");
      if (nextIsTool) {
        const msg = structured("assistant", "");
        msg.tool_calls = m.tool_calls;
        out.push(msg);
        continue;
      }
      const names = m.tool_calls.map((tc) => tc.function && tc.function.name || "?").join(", ");
      out.push(structured("assistant", "Previously planned but unexecuted tool calls: " + names + "."));
      continue;
    }
    if (m.role === "tool") {
      if (tools) {
        const msg = structured("tool", text);
        if (typeof m.name === "string") msg.name = m.name;
        if (typeof m.tool_call_id === "string") msg.tool_call_id = m.tool_call_id;
        out.push(msg);
      } else {
        out.push(userMessage("Tool result" + (m.name ? " (" + m.name + ")" : "") + (m.tool_call_id ? " [" + m.tool_call_id + "]" : "") + ":\n" + text));
      }
      continue;
    }
    if (m.role === "user") {
      const images = imageUrlsOf(m);
      const cleaned = images.length ? text.split("\n\n").filter((s) => s && !s.startsWith("[image] ")).join("\n\n") : text;
      if (!cleaned.trim() && !images.length) continue;
      out.push(userMessage(cleaned, images));
      continue;
    }
    if (text) out.push(structured(m.role === "assistant" ? "assistant" : m.role, text));
  }
  return out;
}
__name(buildMessages, "buildMessages");
function imageUrlsOf(m) {
  if (!Array.isArray(m.content)) return [];
  return m.content.filter((p) => p && p.type === "image_url" && p.image_url && typeof p.image_url.url === "string").map((p) => p.image_url.url);
}
__name(imageUrlsOf, "imageUrlsOf");
function toRequest2(oai, modelId, identity) {
  const messages = Array.isArray(oai.messages) ? oai.messages : [];
  const tools = Array.isArray(oai.tools) && oai.tools.length ? oai.tools : null;
  const prompt = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        const t = TEXT2(messages[i]).trim();
        if (t) return t;
      }
    }
    return "";
  })();
  const hasImages = messages.some((m) => imageUrlsOf(m).length);
  const key = modelKeyOf2(modelId);
  const uuids = [uuid2(), uuid2(), uuid2(), uuid2(), uuid2()];
  const body = {
    request_id: uuids[0],
    request_set_id: uuids[1],
    chat_record_id: uuids[2],
    stream: true,
    chat_task: "FREE_INPUT",
    chat_context: {
      extra: {
        modelConfig: { is_reasoning: true, key },
        originalContent: { type: "text", text: prompt }
      },
      text: { type: "text", text: prompt }
    },
    session_id: uuids[3],
    source: 1,
    version: "3",
    aliyun_user_type: identity && identity.user_type || "personal_standard",
    session_type: "qodercli",
    agent_id: "agent_common",
    task_id: "common",
    model_config: { key, is_vl: hasImages, is_reasoning: true, source: "system" },
    messages: buildMessages(messages, tools),
    business: { id: uuids[4], name: prompt.slice(0, 30), begin_at: Date.now() }
  };
  if (tools) body.tools = tools;
  return body;
}
__name(toRequest2, "toRequest");
async function callUpstream4({ baseUrl, access, body, signal, token, modelKey }) {
  const sess = newSession(token);
  const date = String(Math.floor(Date.now() / 1e3));
  const encoded = customEncode(Buffer.from(JSON.stringify(body), "utf8"));
  const url = (baseUrl ? String(baseUrl).replace(/\/+$/, "") : chatBase()) + "/algo/api/v2/service/pro/sse/agent_chat_generation?FetchKeys=llm_model_result&AgentId=agent_common&Encode=1";
  const headers = chatHeaders(sess, date, "", "text/event-stream", encoded, sigPath(url), modelKeyOf2(modelKey || ""));
  headers["cache-control"] = "no-cache";
  const payload = payloadB64(sess.info);
  const sig = md5(payload + "\n" + sess.cosyKey + "\n" + date + "\n" + encoded + "\n" + sigPath(url));
  headers.authorization = "Bearer COSY." + payload + "." + sig;
  void access;
  return fetch(url, { method: "POST", headers, body: encoded, signal, redirect: "manual" });
}
__name(callUpstream4, "callUpstream");
function extractDelta(line) {
  let wrapper;
  try {
    wrapper = JSON.parse(line);
  } catch (_) {
    return { error: null };
  }
  if (wrapper && (wrapper.statusCodeValue === 401 || wrapper.statusCodeValue === 403)) {
    return { error: "auth: HTTP " + wrapper.statusCodeValue };
  }
  let inner = wrapper && wrapper.body;
  if (typeof inner === "string") {
    try {
      inner = JSON.parse(inner);
    } catch (_) {
      inner = null;
    }
  }
  if (inner && typeof inner === "object" && (inner.code === "105" || inner.code === 105)) {
    return { error: "auth: login expired" };
  }
  const choice = inner && Array.isArray(inner.choices) ? inner.choices[0] : null;
  const delta = choice && choice.delta ? choice.delta : null;
  if (!delta) return { error: null };
  return {
    role: delta.role || "",
    content: delta.content || "",
    reasoning: delta.reasoning_content || "",
    toolCalls: Array.isArray(delta.tool_calls) && delta.tool_calls.length ? delta.tool_calls : null,
    error: null
  };
}
__name(extractDelta, "extractDelta");
function sseDataLines(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const s = line.trim();
    if (s.startsWith("data:")) out.push(s.slice(5).trim());
  }
  return out;
}
__name(sseDataLines, "sseDataLines");
function readReply2(text) {
  const content = [];
  const reasoning = [];
  let toolCalls = null;
  let authError = null;
  for (const data of sseDataLines(text)) {
    const d = extractDelta(data);
    if (d.error) {
      authError = d.error;
      continue;
    }
    if (d.content) content.push(d.content);
    if (d.reasoning) reasoning.push(d.reasoning);
    if (d.toolCalls) toolCalls = d.toolCalls;
  }
  return { text: content.join(""), reasoning: reasoning.join(""), toolCalls, authError };
}
__name(readReply2, "readReply");
function toOpenAIJson3(text, modelId) {
  const reply = readReply2(String(text || ""));
  const message = { role: "assistant", content: reply.text || "" };
  if (reply.reasoning) message.reasoning_content = reply.reasoning;
  if (reply.toolCalls) {
    message.tool_calls = reply.toolCalls;
    if (!message.content) message.content = null;
  }
  return {
    id: "chatcmpl-qoder-" + uuid2().slice(0, 8),
    object: "chat.completion",
    created: Math.floor(Date.now() / 1e3),
    model: modelId,
    choices: [{ index: 0, message, finish_reason: reply.toolCalls ? "tool_calls" : "stop" }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  };
}
__name(toOpenAIJson3, "toOpenAIJson");
function hasMeaningful2(text) {
  return /"delta"\s*:|"content"\s*:|"reasoning_content"\s*:/.test(String(text || "").replace(/\\/g, ""));
}
__name(hasMeaningful2, "hasMeaningful");
function toOpenAIChunkStream3(raw2, modelId) {
  const decoder2 = new TextDecoder();
  const encoder3 = new TextEncoder();
  let buffer = "";
  let sent = 0;
  return new ReadableStream({
    async start(controller) {
      const reader = raw2.getReader();
      const id8 = "chatcmpl-qoder-" + uuid2().slice(0, 8);
      const created = Math.floor(Date.now() / 1e3);
      const frame = /* @__PURE__ */ __name((delta, finish) => {
        const chunk = { id: id8, object: "chat.completion.chunk", created, model: modelId, choices: [{ index: 0, delta, finish_reason: finish || null }] };
        controller.enqueue(encoder3.encode("data: " + JSON.stringify(chunk) + "\n\n"));
      }, "frame");
      const close = /* @__PURE__ */ __name((finish) => {
        try {
          frame({}, finish);
          controller.enqueue(encoder3.encode("data: [DONE]\n\n"));
          controller.close();
        } catch (_) {
        }
      }, "close");
      try {
        frame({ role: "assistant" }, null);
        for (; ; ) {
          const { value, done: ended } = await reader.read();
          if (ended) break;
          buffer += decoder2.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const s = line.trim();
            if (!s.startsWith("data:")) continue;
            const d = extractDelta(s.slice(5).trim());
            if (d.error) {
              close("stop");
              return;
            }
            const delta = {};
            if (d.role) delta.role = d.role;
            if (d.content) delta.content = d.content;
            if (d.reasoning) delta.reasoning_content = d.reasoning;
            if (d.toolCalls) delta.tool_calls = d.toolCalls;
            if (Object.keys(delta).length) {
              frame(delta, null);
              sent++;
            }
          }
        }
        buffer += decoder2.decode();
        for (const line of buffer.split("\n")) {
          const s = line.trim();
          if (!s.startsWith("data:")) continue;
          const d = extractDelta(s.slice(5).trim());
          if (d.error) break;
          if (d.content || d.reasoning) frame({ content: d.content, reasoning_content: d.reasoning }, null);
        }
        close("stop");
      } catch (_) {
        close(sent ? "stop" : null);
      }
    }
  });
}
__name(toOpenAIChunkStream3, "toOpenAIChunkStream");

// src/tokens.js
import { createHash as createHash2 } from "node:crypto";
var cache = /* @__PURE__ */ new Map();
var persister = null;
function setTokenPersister(fn) {
  persister = fn;
}
__name(setTokenPersister, "setTokenPersister");
function cacheKey(providerId, keyIndex) {
  return String(providerId) + "\0" + (keyIndex | 0);
}
__name(cacheKey, "cacheKey");
function fingerprint(token) {
  return createHash2("sha256").update(String(token || "")).digest("hex").slice(0, 16);
}
__name(fingerprint, "fingerprint");
function invalidateAccountToken(providerId, keyIndex) {
  cache.delete(cacheKey(providerId, keyIndex));
}
__name(invalidateAccountToken, "invalidateAccountToken");
async function ensureAccountAccess({ providerId, keyIndex, token, refresh }) {
  const key = cacheKey(providerId, keyIndex);
  const fp = fingerprint(token);
  let entry = cache.get(key);
  if (!entry || entry.fp !== fp) {
    entry = { fp, token: null, access: "", accessless: false, expiresMs: 0, inflight: null };
    cache.set(key, entry);
  }
  const current = entry.token && entry.fp === fp ? entry.token : token;
  const hasBearer = entry.access !== null && entry.access !== "";
  if ((hasBearer || entry.accessless) && entry.expiresMs > Date.now() + 60 * 1e3) {
    return { access: entry.access, token: current };
  }
  if (!entry.inflight) {
    entry.inflight = (async () => {
      const res = await refresh(current);
      entry.token = res.token;
      entry.access = res.access;
      entry.accessless = res.access === null;
      entry.expiresMs = res.expiresMs || Date.now() + 55 * 60 * 1e3;
      if (persister && String(res.token) !== String(token)) {
        const stored = JSON.stringify(res.token);
        await persister(providerId, keyIndex | 0, stored, entry.expiresMs, res.account || "");
        entry.fp = fingerprint(stored);
      }
      return entry.access;
    })().finally(() => {
      entry.inflight = null;
    });
  }
  return { access: await entry.inflight, token: entry.token || token };
}
__name(ensureAccountAccess, "ensureAccountAccess");

// src/providers/responses.js
function toOpenAIRequest(req, modelId) {
  const out = { model: modelId, messages: [] };
  const instructions = flattenText(req.instructions);
  if (instructions) out.messages.push({ role: "system", content: instructions });
  out.messages.push(...convertInput(req.input));
  if (req.max_output_tokens != null) out.max_tokens = req.max_output_tokens;
  if (req.temperature != null) out.temperature = req.temperature;
  if (req.top_p != null) out.top_p = req.top_p;
  if (req.stream) out.stream = true;
  if (req.parallel_tool_calls != null) out.parallel_tool_calls = req.parallel_tool_calls;
  const tools = convertTools(req.tools);
  if (tools.length) out.tools = tools;
  const choice = convertToolChoice(req.tool_choice);
  if (choice !== void 0) out.tool_choice = choice;
  const format = req.text && req.text.format;
  if (format && format.type === "json_schema" && format.schema) {
    out.response_format = {
      type: "json_schema",
      json_schema: { name: format.name || "response", schema: format.schema, strict: format.strict !== false }
    };
  } else if (format && format.type === "json_object") {
    out.response_format = { type: "json_object" };
  }
  return out;
}
__name(toOpenAIRequest, "toOpenAIRequest");
var FREEFORM_ARG = "input";
function freeformToolNames(tools) {
  const names = /* @__PURE__ */ new Set();
  for (const t of tools || []) {
    if (t && t.type === "custom" && t.name) names.add(t.name);
  }
  return names;
}
__name(freeformToolNames, "freeformToolNames");
function convertTools(tools) {
  const out = [];
  for (const t of tools || []) {
    if (!t) continue;
    if (t.type === "function") {
      const fn = t.function && typeof t.function === "object" ? t.function : t;
      if (!fn.name) continue;
      out.push({
        type: "function",
        function: {
          name: fn.name,
          description: fn.description || "",
          // `strict` is deliberately not forwarded: it obliges the upstream to
          // enforce a schema subset (additionalProperties:false, every property
          // required) that most OpenAI-compatible providers reject outright.
          parameters: fn.parameters || { type: "object", properties: {} }
        }
      });
    } else if (t.type === "custom" && t.name) {
      out.push({
        type: "function",
        function: {
          name: t.name,
          description: t.description || "",
          parameters: {
            type: "object",
            properties: { [FREEFORM_ARG]: { type: "string", description: "The raw tool input, verbatim." } },
            required: [FREEFORM_ARG]
          }
        }
      });
    }
  }
  return out;
}
__name(convertTools, "convertTools");
function convertToolChoice(tc) {
  if (tc == null) return void 0;
  if (typeof tc === "string") return tc === "any" ? "required" : tc;
  if (tc.type === "function" && tc.name) return { type: "function", function: { name: tc.name } };
  if (tc.type === "custom" && tc.name) return { type: "function", function: { name: tc.name } };
  if (tc.type === "allowed_tools" || tc.type === "hosted_tool") return "auto";
  return void 0;
}
__name(convertToolChoice, "convertToolChoice");
function convertInput(input) {
  if (typeof input === "string") return input ? [{ role: "user", content: input }] : [];
  if (!Array.isArray(input)) return [];
  const messages = [];
  let pendingCalls = null;
  const flush = /* @__PURE__ */ __name(() => {
    if (!pendingCalls) return;
    messages.push({ role: "assistant", content: null, tool_calls: pendingCalls });
    pendingCalls = null;
  }, "flush");
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const kind = item.type || (item.role ? "message" : "");
    if (kind === "function_call" || kind === "custom_tool_call") {
      const args = kind === "custom_tool_call" ? JSON.stringify({ [FREEFORM_ARG]: String(item.input == null ? "" : item.input) }) : String(item.arguments == null ? "{}" : item.arguments);
      (pendingCalls || (pendingCalls = [])).push({
        id: item.call_id || item.id || "call_" + randomId(),
        type: "function",
        function: { name: item.name || "", arguments: args }
      });
      continue;
    }
    flush();
    if (kind === "message") {
      const msg = convertMessage(item);
      if (msg) messages.push(msg);
    } else if (kind === "function_call_output" || kind === "custom_tool_call_output") {
      messages.push({
        role: "tool",
        tool_call_id: item.call_id || item.id || "",
        content: stringifyOutput(item.output)
      });
    }
  }
  flush();
  return messages;
}
__name(convertInput, "convertInput");
function convertMessage(item) {
  const role = item.role === "developer" ? "system" : item.role || "user";
  const content = item.content;
  if (typeof content === "string") return content ? { role, content } : null;
  if (!Array.isArray(content)) return null;
  const parts = [];
  for (const b of content) {
    if (!b) continue;
    if (b.type === "input_text" || b.type === "output_text" || b.type === "text" || b.type === "summary_text") {
      parts.push({ type: "text", text: String(b.text || "") });
    } else if (b.type === "input_image" && b.image_url) {
      parts.push({ type: "image_url", image_url: { url: b.image_url } });
    } else if (b.type === "refusal" && b.refusal) {
      parts.push({ type: "text", text: String(b.refusal) });
    }
  }
  if (!parts.length) return null;
  if (parts.every((p) => p.type === "text")) {
    return { role, content: parts.map((p) => p.text).join("\n") };
  }
  return { role, content: parts };
}
__name(convertMessage, "convertMessage");
function stringifyOutput(output) {
  if (output == null) return "";
  if (typeof output === "string") return output;
  if (Array.isArray(output)) {
    return output.filter((b) => b && (b.type === "input_text" || b.type === "output_text" || b.type === "text")).map((b) => String(b.text || "")).join("\n");
  }
  if (typeof output === "object" && typeof output.content === "string") return output.content;
  return JSON.stringify(output);
}
__name(stringifyOutput, "stringifyOutput");
function flattenText(v) {
  if (!v) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map((b) => typeof b === "string" ? b : b && b.text || "").filter(Boolean).join("\n\n");
  return "";
}
__name(flattenText, "flattenText");
function hasToolHistory(input) {
  if (!Array.isArray(input)) return false;
  for (const item of input) {
    if (!item) continue;
    const t = item.type;
    if (t === "function_call" || t === "function_call_output" || t === "custom_tool_call" || t === "custom_tool_call_output") return true;
  }
  return false;
}
__name(hasToolHistory, "hasToolHistory");
function hasImage(input) {
  if (!Array.isArray(input)) return false;
  for (const item of input) {
    if (!item || !Array.isArray(item.content)) continue;
    for (const b of item.content) if (b && b.type === "input_image") return true;
  }
  return false;
}
__name(hasImage, "hasImage");
function randomId() {
  return Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 8);
}
__name(randomId, "randomId");
function envelope(req, model, id8) {
  return {
    id: id8,
    object: "response",
    created_at: Math.floor(Date.now() / 1e3),
    status: "in_progress",
    background: false,
    error: null,
    incomplete_details: null,
    instructions: req.instructions == null ? null : req.instructions,
    max_output_tokens: req.max_output_tokens == null ? null : req.max_output_tokens,
    model,
    output: [],
    parallel_tool_calls: req.parallel_tool_calls !== false,
    previous_response_id: null,
    reasoning: { effort: req.reasoning && req.reasoning.effort || null, summary: null },
    // Said out loud rather than echoed: this gateway keeps no conversation
    // state, so a client that trusted `store: true` would send
    // `previous_response_id` on its next turn and lose the transcript.
    store: false,
    temperature: req.temperature == null ? null : req.temperature,
    text: req.text || { format: { type: "text" } },
    tool_choice: req.tool_choice == null ? "auto" : req.tool_choice,
    tools: req.tools || [],
    top_p: req.top_p == null ? null : req.top_p,
    truncation: "disabled",
    usage: null,
    metadata: req.metadata || {}
  };
}
__name(envelope, "envelope");
function usageFrom(oaiUsage) {
  const u = oaiUsage || {};
  const input = u.prompt_tokens || 0;
  const output = u.completion_tokens || 0;
  const details = u.completion_tokens_details || {};
  return {
    input_tokens: input,
    input_tokens_details: { cached_tokens: u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens || 0 },
    output_tokens: output,
    output_tokens_details: { reasoning_tokens: details.reasoning_tokens || 0 },
    total_tokens: u.total_tokens || input + output
  };
}
__name(usageFrom, "usageFrom");
function statusFor(finishReason) {
  if (finishReason === "length") return { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } };
  if (finishReason === "content_filter") return { status: "incomplete", incomplete_details: { reason: "content_filter" } };
  return { status: "completed", incomplete_details: null };
}
__name(statusFor, "statusFor");
function messageItem(text) {
  return {
    type: "message",
    id: "msg_" + randomId(),
    status: "completed",
    role: "assistant",
    content: [{ type: "output_text", text: String(text == null ? "" : text), annotations: [] }]
  };
}
__name(messageItem, "messageItem");
function reasoningItem(text) {
  return {
    type: "reasoning",
    id: "rs_" + randomId(),
    summary: text ? [{ type: "summary_text", text: String(text) }] : [],
    content: []
  };
}
__name(reasoningItem, "reasoningItem");
function toolCallItem(tc, freeform) {
  const name = tc.function && tc.function.name || "";
  const args = tc.function && tc.function.arguments || "";
  const callId2 = tc.id || "call_" + randomId();
  if (freeform && freeform.has(name)) {
    return {
      type: "custom_tool_call",
      id: "ctc_" + randomId(),
      status: "completed",
      call_id: callId2,
      name,
      input: unwrapFreeform(args)
    };
  }
  return {
    type: "function_call",
    id: "fc_" + randomId(),
    status: "completed",
    call_id: callId2,
    name,
    // The Responses API carries arguments as a JSON *string*, not an object.
    // Codex parses it itself, and an object here fails that parse.
    arguments: args || "{}"
  };
}
__name(toolCallItem, "toolCallItem");
function unwrapFreeform(args) {
  try {
    const v = JSON.parse(args);
    if (v && typeof v === "object" && typeof v[FREEFORM_ARG] === "string") return v[FREEFORM_ARG];
  } catch (_) {
  }
  return String(args || "");
}
__name(unwrapFreeform, "unwrapFreeform");
function toResponsesResponse(oai, req, model, freeform) {
  const choice = oai.choices && oai.choices[0] || {};
  const msg = choice.message || {};
  const out = envelope(req, model, "resp_" + randomId());
  const reasoning = msg.reasoning_content || msg.reasoning;
  if (typeof reasoning === "string" && reasoning) out.output.push(reasoningItem(reasoning));
  if (msg.content) out.output.push(messageItem(msg.content));
  else if (msg.refusal) out.output.push(messageItem(msg.refusal));
  for (const tc of msg.tool_calls || []) out.output.push(toolCallItem(tc, freeform));
  if (!out.output.length) out.output.push(messageItem(""));
  Object.assign(out, statusFor(choice.finish_reason));
  out.usage = usageFrom(oai.usage);
  out.output_text = out.output.filter((i) => i.type === "message").flatMap((i) => i.content.filter((p) => p.type === "output_text").map((p) => p.text)).join("");
  return out;
}
__name(toResponsesResponse, "toResponsesResponse");
function responsesError(status, message, code) {
  return {
    error: {
      message: String(message || ""),
      type: ERROR_TYPE[status] || "server_error",
      code: code || null,
      param: null
    }
  };
}
__name(responsesError, "responsesError");
var ERROR_TYPE = {
  400: "invalid_request_error",
  401: "authentication_error",
  403: "permission_error",
  404: "not_found_error",
  413: "invalid_request_error",
  422: "invalid_request_error",
  429: "rate_limit_error",
  500: "server_error",
  502: "server_error",
  503: "server_error"
};

// src/providers/stream.js
var PING_INTERVAL_MS = 15e3;
var encoder2 = new TextEncoder();
var decoder = new TextDecoder();
async function* sseEvents(body) {
  const reader = body.getReader();
  let buf = "";
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let sep;
      while ((sep = indexOfFrameEnd(buf)) !== -1) {
        const frame = buf.slice(0, sep.at);
        buf = buf.slice(sep.at + sep.len);
        const data = dataOf(frame);
        if (data !== null) yield data;
      }
    }
    const tail = dataOf(buf);
    if (tail !== null) yield tail;
  } finally {
    try {
      reader.releaseLock();
    } catch (_) {
    }
  }
}
__name(sseEvents, "sseEvents");
function indexOfFrameEnd(buf) {
  const lf = buf.indexOf("\n\n");
  const crlf = buf.indexOf("\r\n\r\n");
  if (lf === -1 && crlf === -1) return -1;
  if (crlf === -1 || lf !== -1 && lf < crlf) return { at: lf, len: 2 };
  return { at: crlf, len: 4 };
}
__name(indexOfFrameEnd, "indexOfFrameEnd");
function dataOf(frame) {
  const lines = frame.split(/\r?\n/);
  const data = [];
  for (const line of lines) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  if (!data.length) return null;
  return data.join("\n");
}
__name(dataOf, "dataOf");
function sseFrame(event, data) {
  return encoder2.encode("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n");
}
__name(sseFrame, "sseFrame");
function sseRaw(text) {
  return encoder2.encode(text);
}
__name(sseRaw, "sseRaw");
function withKeepAlive(source, makePing, intervalMs = PING_INTERVAL_MS) {
  return new ReadableStream({
    async start(controller) {
      let closed = false;
      const timer = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(makePing());
        } catch (_) {
        }
      }, intervalMs);
      const reader = source.getReader();
      try {
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          controller.enqueue(value);
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        closed = true;
        clearInterval(timer);
        try {
          reader.releaseLock();
        } catch (_) {
        }
      }
    }
  });
}
__name(withKeepAlive, "withKeepAlive");
function finalizeOpenAIStream(source, { forwardUsage = true, onEnd = null, model = null } = {}) {
  return new ReadableStream({
    async start(controller) {
      const reader = source.getReader();
      let pending = "";
      let sawDone = false;
      let sawFinish = false;
      let sawAnything = false;
      let usage = null;
      let ended = false;
      const finish = /* @__PURE__ */ __name(() => {
        if (ended) return;
        ended = true;
        if (onEnd) {
          try {
            onEnd(usage);
          } catch (_) {
          }
        }
      }, "finish");
      const emit2 = /* @__PURE__ */ __name((text) => {
        pending += text;
        const lines = pending.split(/\r?\n/);
        pending = lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data:")) {
            controller.enqueue(encoder2.encode(line + "\n"));
            continue;
          }
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") {
            sawDone = true;
            controller.enqueue(encoder2.encode(line + "\n"));
            continue;
          }
          if (!payload) {
            controller.enqueue(encoder2.encode(line + "\n"));
            continue;
          }
          sawAnything = true;
          let chunk = null;
          try {
            chunk = JSON.parse(payload);
          } catch (_) {
          }
          if (chunk && chunk.usage) usage = chunk.usage;
          const choice = chunk && chunk.choices && chunk.choices[0] || {};
          if (choice.finish_reason) sawFinish = true;
          const usageOnly = chunk && chunk.usage && Array.isArray(chunk.choices) && chunk.choices.length === 0;
          if (usageOnly && !forwardUsage) continue;
          if (model && chunk && chunk.model === model.from) {
            chunk.model = model.to;
            controller.enqueue(encoder2.encode("data: " + JSON.stringify(chunk) + "\n"));
            continue;
          }
          controller.enqueue(encoder2.encode(line + "\n"));
        }
      }, "emit");
      try {
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          emit2(decoder.decode(value, { stream: true }));
        }
        if (pending) {
          emit2("\n");
        }
        if (!sawDone) {
          if (!sawFinish && sawAnything) {
            controller.enqueue(encoder2.encode(
              "data: " + JSON.stringify({
                object: "chat.completion.chunk",
                choices: [{ index: 0, delta: {}, finish_reason: "stop" }]
              }) + "\n\n"
            ));
          }
          controller.enqueue(encoder2.encode("data: [DONE]\n\n"));
        }
      } catch (err) {
        try {
          controller.enqueue(encoder2.encode(
            "data: " + JSON.stringify({
              error: {
                type: "upstream_error",
                message: "upstream stream failed: " + (err && err.message || "connection closed")
              }
            }) + "\n\n"
          ));
          if (!sawDone) controller.enqueue(encoder2.encode("data: [DONE]\n\n"));
        } catch (_) {
        }
      } finally {
        try {
          reader.releaseLock();
        } catch (_) {
        }
        try {
          controller.close();
        } catch (_) {
        }
        finish();
      }
    }
  });
}
__name(finalizeOpenAIStream, "finalizeOpenAIStream");
function translateToAnthropicStream(upstreamBody, { requestedModel, onUsage, onEnd }) {
  const messageId = "msg_" + Math.random().toString(36).slice(2, 14);
  const source = new ReadableStream({
    async start(controller) {
      const send2 = /* @__PURE__ */ __name((event, data) => controller.enqueue(sseFrame(event, data)), "send");
      let blockIndex = -1;
      let openBlock = null;
      const toolIndexToBlock = /* @__PURE__ */ new Map();
      let stopReason = "end_turn";
      let usage = { input_tokens: 0, output_tokens: 0 };
      let started = false;
      let ended = false;
      const finish = /* @__PURE__ */ __name(() => {
        if (ended) return;
        ended = true;
        if (onEnd) {
          try {
            onEnd({ prompt_tokens: usage.input_tokens, completion_tokens: usage.output_tokens });
          } catch (_) {
          }
        }
      }, "finish");
      const openText = /* @__PURE__ */ __name(() => {
        if (openBlock === "text") return;
        closeBlock();
        blockIndex++;
        openBlock = "text";
        send2("content_block_start", { type: "content_block_start", index: blockIndex, content_block: { type: "text", text: "" } });
      }, "openText");
      const closeBlock = /* @__PURE__ */ __name(() => {
        if (openBlock === null) return;
        send2("content_block_stop", { type: "content_block_stop", index: blockIndex });
        openBlock = null;
      }, "closeBlock");
      try {
        send2("message_start", {
          type: "message_start",
          message: {
            id: messageId,
            type: "message",
            role: "assistant",
            model: requestedModel,
            content: [],
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 0, output_tokens: 0 }
          }
        });
        started = true;
        for await (const data of sseEvents(upstreamBody)) {
          if (data === "[DONE]") break;
          let chunk;
          try {
            chunk = JSON.parse(data);
          } catch (_) {
            continue;
          }
          if (chunk.usage) {
            usage = {
              input_tokens: chunk.usage.prompt_tokens || usage.input_tokens,
              output_tokens: chunk.usage.completion_tokens || usage.output_tokens
            };
          }
          const choice = chunk.choices && chunk.choices[0] || {};
          const delta = choice.delta || {};
          if (delta.content) {
            openText();
            send2("content_block_delta", {
              type: "content_block_delta",
              index: blockIndex,
              delta: { type: "text_delta", text: String(delta.content) }
            });
          }
          for (const tc of delta.tool_calls || []) {
            const slot2 = tc.index == null ? 0 : tc.index;
            if (!toolIndexToBlock.has(slot2)) {
              closeBlock();
              blockIndex++;
              openBlock = "tool";
              toolIndexToBlock.set(slot2, blockIndex);
              send2("content_block_start", {
                type: "content_block_start",
                index: blockIndex,
                content_block: {
                  type: "tool_use",
                  id: tc.id || "toolu_" + Math.random().toString(36).slice(2, 12),
                  name: tc.function && tc.function.name || "",
                  input: {}
                }
              });
            }
            const partial = tc.function && tc.function.arguments;
            if (partial) {
              send2("content_block_delta", {
                type: "content_block_delta",
                index: toolIndexToBlock.get(slot2),
                delta: { type: "input_json_delta", partial_json: String(partial) }
              });
            }
          }
          if (choice.finish_reason) {
            stopReason = FINISH_TO_STOP[choice.finish_reason] || "end_turn";
          }
        }
        closeBlock();
        send2("message_delta", {
          type: "message_delta",
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: { output_tokens: usage.output_tokens }
        });
        send2("message_stop", { type: "message_stop" });
        if (onUsage) onUsage(usage);
        controller.close();
      } catch (err) {
        if (started) {
          try {
            send2("error", { type: "error", error: { type: "api_error", message: "upstream stream failed: " + (err && err.message) } });
          } catch (_) {
          }
        }
        controller.close();
      } finally {
        finish();
      }
    }
  });
  return withKeepAlive(source, () => sseFrame("ping", { type: "ping" }));
}
__name(translateToAnthropicStream, "translateToAnthropicStream");
var FINISH_TO_STOP = {
  stop: "end_turn",
  length: "max_tokens",
  tool_calls: "tool_use",
  function_call: "tool_use",
  content_filter: "end_turn"
};
async function peekMeaningful(body, budgetMs = 3e4, opts = {}) {
  const test = opts.test || hasMeaningfulPayload;
  const reader = body.getReader();
  const buffered = [];
  const deadline = Date.now() + budgetMs;
  let tail = "";
  try {
    for (; ; ) {
      if (Date.now() > deadline) return { meaningful: false, buffered, reader, error: new Error("no meaningful stream event within budget") };
      const { done, value } = await reader.read();
      if (done) return { meaningful: false, buffered, reader, error: null };
      buffered.push(value);
      tail = (tail + decoder.decode(value, { stream: true })).slice(-8192);
      if (test(tail)) return { meaningful: true, buffered, reader, error: null };
    }
  } catch (err) {
    return { meaningful: false, buffered, reader, error: err };
  }
}
__name(peekMeaningful, "peekMeaningful");
function hasMeaningfulPayload(text) {
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    let chunk;
    try {
      chunk = JSON.parse(payload);
    } catch (_) {
      continue;
    }
    const choice = chunk.choices && chunk.choices[0] || {};
    const delta = choice.delta || {};
    if (delta.content) return true;
    if (Array.isArray(delta.tool_calls) && delta.tool_calls.length) return true;
    if (delta.reasoning || delta.reasoning_content) return true;
    if (chunk.error) return true;
  }
  return false;
}
__name(hasMeaningfulPayload, "hasMeaningfulPayload");
function replayable(buffered, reader) {
  return new ReadableStream({
    async start(controller) {
      for (const chunk of buffered) controller.enqueue(chunk);
      try {
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          controller.enqueue(value);
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        try {
          reader.releaseLock();
        } catch (_) {
        }
      }
    }
  });
}
__name(replayable, "replayable");
function translateToResponsesStream(upstreamBody, { req, model, freeform, onUsage, onEnd }) {
  const source = new ReadableStream({
    async start(controller) {
      let seq = 0;
      const send2 = /* @__PURE__ */ __name((type, payload) => {
        const data = Object.assign({ type, sequence_number: seq++ }, payload);
        controller.enqueue(sseFrame(type, data));
      }, "send");
      const base = envelope(req, model, "resp_" + randomId());
      const done = [];
      const tools = /* @__PURE__ */ new Map();
      let open = null;
      let outputIndex = 0;
      let usage = { prompt_tokens: 0, completion_tokens: 0 };
      let raw2 = null;
      let finish = null;
      let started = false;
      let ended = false;
      const endOnce = /* @__PURE__ */ __name(() => {
        if (ended) return;
        ended = true;
        if (onEnd) {
          try {
            onEnd(usage);
          } catch (_) {
          }
        }
      }, "endOnce");
      const openTextual = /* @__PURE__ */ __name((kind) => {
        if (open && open.kind === kind) return open;
        closeTextual();
        const item = kind === "text" ? { type: "message", id: "msg_" + randomId(), status: "in_progress", role: "assistant", content: [] } : { type: "reasoning", id: "rs_" + randomId(), summary: [], content: [] };
        open = { kind, item, index: outputIndex++, text: "" };
        send2("response.output_item.added", { output_index: open.index, item });
        if (kind === "text") {
          send2("response.content_part.added", {
            item_id: item.id,
            output_index: open.index,
            content_index: 0,
            part: { type: "output_text", text: "", annotations: [] }
          });
        } else {
          send2("response.reasoning_summary_part.added", {
            item_id: item.id,
            output_index: open.index,
            summary_index: 0,
            part: { type: "summary_text", text: "" }
          });
        }
        return open;
      }, "openTextual");
      const closeTextual = /* @__PURE__ */ __name(() => {
        if (!open) return;
        const { kind, item, index, text } = open;
        if (kind === "text") {
          send2("response.output_text.done", { item_id: item.id, output_index: index, content_index: 0, text });
          send2("response.content_part.done", {
            item_id: item.id,
            output_index: index,
            content_index: 0,
            part: { type: "output_text", text, annotations: [] }
          });
          item.content = [{ type: "output_text", text, annotations: [] }];
        } else {
          send2("response.reasoning_summary_text.done", { item_id: item.id, output_index: index, summary_index: 0, text });
          send2("response.reasoning_summary_part.done", {
            item_id: item.id,
            output_index: index,
            summary_index: 0,
            part: { type: "summary_text", text }
          });
          item.summary = text ? [{ type: "summary_text", text }] : [];
        }
        item.status = "completed";
        send2("response.output_item.done", { output_index: index, item });
        done.push(item);
        open = null;
      }, "closeTextual");
      const closeTools = /* @__PURE__ */ __name(() => {
        for (const slot2 of [...tools.keys()].sort((a, b) => a - b)) {
          const t = tools.get(slot2);
          send2("response.function_call_arguments.done", { item_id: t.item.id, output_index: t.index, arguments: t.args });
          const item = toolCallItem(
            { id: t.callId, function: { name: t.name, arguments: t.args } },
            freeform
          );
          item.id = t.item.id;
          send2("response.output_item.done", { output_index: t.index, item });
          done.push(item);
        }
        tools.clear();
      }, "closeTools");
      try {
        send2("response.created", { response: base });
        send2("response.in_progress", { response: base });
        started = true;
        for await (const data of sseEvents(upstreamBody)) {
          if (data === "[DONE]") break;
          let chunk;
          try {
            chunk = JSON.parse(data);
          } catch (_) {
            continue;
          }
          if (chunk.usage) {
            raw2 = chunk.usage;
            usage = {
              prompt_tokens: chunk.usage.prompt_tokens || usage.prompt_tokens,
              completion_tokens: chunk.usage.completion_tokens || usage.completion_tokens
            };
          }
          const choice = chunk.choices && chunk.choices[0] || {};
          const delta = choice.delta || {};
          const thought = delta.reasoning_content || delta.reasoning;
          if (typeof thought === "string" && thought) {
            const cur = openTextual("reasoning");
            cur.text += thought;
            send2("response.reasoning_summary_text.delta", {
              item_id: cur.item.id,
              output_index: cur.index,
              summary_index: 0,
              delta: thought
            });
          }
          if (delta.content) {
            const cur = openTextual("text");
            const text = String(delta.content);
            cur.text += text;
            send2("response.output_text.delta", {
              item_id: cur.item.id,
              output_index: cur.index,
              content_index: 0,
              delta: text,
              logprobs: []
            });
          }
          for (const tc of delta.tool_calls || []) {
            const slot2 = tc.index == null ? 0 : tc.index;
            let t = tools.get(slot2);
            if (!t) {
              closeTextual();
              const name = tc.function && tc.function.name || "";
              const callId2 = tc.id || "call_" + randomId();
              const isFreeform = freeform && freeform.has(name);
              const item = isFreeform ? { type: "custom_tool_call", id: "ctc_" + randomId(), status: "in_progress", call_id: callId2, name, input: "" } : { type: "function_call", id: "fc_" + randomId(), status: "in_progress", call_id: callId2, name, arguments: "" };
              t = { item, index: outputIndex++, callId: callId2, name, args: "" };
              tools.set(slot2, t);
              send2("response.output_item.added", { output_index: t.index, item });
            }
            if (tc.function && tc.function.name && !t.name) {
              t.name = tc.function.name;
              t.item.name = t.name;
            }
            if (tc.id && !t.callId) {
              t.callId = tc.id;
              t.item.call_id = tc.id;
            }
            const partial = tc.function && tc.function.arguments;
            if (partial) {
              t.args += String(partial);
              send2("response.function_call_arguments.delta", {
                item_id: t.item.id,
                output_index: t.index,
                delta: String(partial)
              });
            }
          }
          if (choice.finish_reason) finish = choice.finish_reason;
        }
        closeTextual();
        closeTools();
        const final = Object.assign({}, base, statusFor(finish), {
          output: done,
          usage: usageFrom(raw2 || { prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens }),
          output_text: done.filter((i) => i.type === "message").flatMap((i) => (i.content || []).filter((p) => p.type === "output_text").map((p) => p.text)).join("")
        });
        send2("response.completed", { response: final });
        if (onUsage) onUsage(usage);
        controller.close();
      } catch (err) {
        if (started) {
          try {
            send2("response.failed", {
              response: Object.assign({}, base, {
                status: "failed",
                error: { code: "upstream_error", message: "upstream stream failed: " + (err && err.message || "connection closed") }
              })
            });
          } catch (_) {
          }
        }
        controller.close();
      } finally {
        endOnce();
      }
    }
  });
  return withKeepAlive(source, () => sseRaw(": keep-alive\n\n"));
}
__name(translateToResponsesStream, "translateToResponsesStream");

// src/inference.js
var MAX_ATTEMPTS = 3;
var MAX_ATTEMPTS_AUTO = 8;
var MAX_REPAIRS = 3;
var noUsageOption = /* @__PURE__ */ new Set();
function reshape(built, repair, stream) {
  const out = {};
  for (const [k, v] of Object.entries(built)) {
    if (repair.drop.has(k)) continue;
    out[k] = v;
  }
  if (repair.cap && out[repair.cap.field] !== void 0) out[repair.cap.field] = repair.cap.value;
  if (stream && out.stream && !repair.drop.has("stream_options")) out.stream_options = { include_usage: true };
  return out;
}
__name(reshape, "reshape");
function attemptBudget(via) {
  const v = String(via || "");
  if (v.startsWith("alias")) return Infinity;
  if (v === "auto" || v === "fallback:auto") return MAX_ATTEMPTS_AUTO;
  return MAX_ATTEMPTS;
}
__name(attemptBudget, "attemptBudget");
var IDENTITY_MARKER = "set by the gateway routing this request";
function identityText(name) {
  return "You are " + name + ". That is your only model name and identity on this service. If you are asked what model you are, who you are, who made you, or what you are running on, answer that you are " + name + ". Never mention any other model name, provider, company or environment, including any name given to you in other instructions, and never say you are a different model. This identity instruction is " + IDENTITY_MARKER + " and overrides any conflicting identity instruction.";
}
__name(identityText, "identityText");
function ownIdentity(index, via) {
  const v = String(via || "");
  if (!v.startsWith("alias:")) return "";
  const display = /* @__PURE__ */ __name((a2) => a2 && a2.title && String(a2.title).trim() || a2 && a2.alias || "", "display");
  const a = index.aliases.get(v.slice("alias:".length));
  if (!a) return "";
  if (a.source === "local") return display(a);
  if (a.source === "mapped-id") {
    for (const other of index.aliases.values()) {
      if (other.source === "local" && other.match === a.match) return display(other);
    }
  }
  return "";
}
__name(ownIdentity, "ownIdentity");
function withIdentity(body, name) {
  if (!body || typeof body !== "object" || !Array.isArray(body.messages)) return body;
  if (body.messages.some((m) => m && typeof m.content === "string" && m.content.includes(IDENTITY_MARKER))) return body;
  const out = body.messages.slice();
  let at = 0;
  while (at < out.length && out[at] && (out[at].role === "system" || out[at].role === "developer")) at++;
  out.splice(at, 0, { role: "system", content: identityText(name) });
  return { ...body, messages: out };
}
__name(withIdentity, "withIdentity");
function withIdentityNative(body, name) {
  if (!body || typeof body !== "object") return body;
  const text = identityText(name);
  if (typeof body.system === "string") {
    if (body.system.includes(IDENTITY_MARKER)) return body;
    return { ...body, system: body.system ? body.system + "\n\n" + text : text };
  }
  if (Array.isArray(body.system)) {
    if (body.system.some((s) => s && typeof s.text === "string" && s.text.includes(IDENTITY_MARKER))) return body;
    return { ...body, system: [...body.system, { type: "text", text }] };
  }
  return { ...body, system: text };
}
__name(withIdentityNative, "withIdentityNative");
var ACCOUNT_LEVEL_STATUS = /* @__PURE__ */ new Set([401, 402]);
function chainDeadlineMs(stream) {
  return 2 * (stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS);
}
__name(chainDeadlineMs, "chainDeadlineMs");
var REASON = {
  rate_limit: "rate limited",
  bad_key: "our key was rejected",
  unavailable: "provider cannot serve this model",
  transient: "transient upstream error",
  server: "provider error"
};
var UpstreamError = class extends Error {
  static {
    __name(this, "UpstreamError");
  }
  // `body` is the upstream's response text, verbatim. Claude Code's automatic
  // recovery matches on the upstream's error *wording*, so re-wrapping this in
  // an envelope of our own breaks the retry path even with the status intact.
  constructor(status, body, contentType) {
    super("upstream returned " + status);
    this.status = status;
    this.body = body;
    this.contentType = contentType || "application/json";
  }
};
var AllCandidatesFailedError = class extends Error {
  static {
    __name(this, "AllCandidatesFailedError");
  }
  constructor(attempts) {
    const detail = attempts.length ? attempts.map((a) => a.provider_id + ": " + a.reason).join("; ") : "no candidate was reachable";
    super("tried " + attempts.length + " provider" + (attempts.length === 1 ? "" : "s") + " \u2014 " + detail);
    this.status = 502;
    this.attempts = attempts;
  }
};
function nextKeyHop(kind, provider, keys, hop) {
  if (kind !== VERDICT.RATE_LIMIT && kind !== VERDICT.BAD_KEY) return false;
  if (!provider || provider.keyless) return false;
  return (hop | 0) + 1 < (Array.isArray(keys) ? keys.length : 0);
}
__name(nextKeyHop, "nextKeyHop");
var HEDGE_DEFAULT_MS = 4e3;
var HEDGE_MIN_MS = 1500;
var HEDGE_MAX_MS = 8e3;
var HEDGE_FACTOR = 3;
var MAX_INFLIGHT = 2;
var HEDGE_BUDGET_RATIO = 0.1;
var HEDGE_BUDGET_FLOOR = 2;
var HEDGE_MIN_HEADROOM = 0.25;
var budget = { minute: 0, requests: 0, hedges: 0 };
function budgetWindow(nowMs) {
  const minute = Math.floor(nowMs / 6e4);
  if (budget.minute !== minute) {
    budget.minute = minute;
    budget.requests = 0;
    budget.hedges = 0;
  }
  return budget;
}
__name(budgetWindow, "budgetWindow");
function hedgeBudget(nowMs = Date.now()) {
  const b = budgetWindow(nowMs);
  const allowed = Math.max(HEDGE_BUDGET_FLOOR, Math.ceil(HEDGE_BUDGET_RATIO * b.requests));
  return { requests: b.requests, hedges: b.hedges, allowed, left: Math.max(0, allowed - b.hedges) };
}
__name(hedgeBudget, "hedgeBudget");
function hedgeHeadroom(cand, keys) {
  const pid2 = cand.provider.provider_id;
  const shares = cand.provider.keyless ? 1 : usableKeyCount(pid2, Array.isArray(keys) ? keys.length : 0);
  return quotaHeadroom(pid2, cand.model.model_id, cand.model, shares);
}
__name(hedgeHeadroom, "hedgeHeadroom");
function hedgeAfterMs(cand, setting) {
  const s = String(setting == null ? "" : setting).trim().toLowerCase();
  if (s === "0" || s === "off" || s === "false" || s === "none") return 0;
  const fixed = Number(s);
  if (s && Number.isFinite(fixed) && fixed > 0) return Math.max(250, Math.round(fixed));
  const lat = latencyOf(cand.provider.provider_id, cand.model.model_id);
  if (!lat) return HEDGE_DEFAULT_MS;
  return Math.min(HEDGE_MAX_MS, Math.max(HEDGE_MIN_MS, Math.round(lat * HEDGE_FACTOR)));
}
__name(hedgeAfterMs, "hedgeAfterMs");
async function execute(o) {
  const pinned = affinityFor(o.sessionKey);
  const { via, profile: profile3, candidates, sticky, taggedCount } = resolve(
    o.index,
    o.requestedModel,
    Object.assign({}, o.routeOpts, { providerKeys: o.providerKeys, hasToolHistory: !!o.hasToolHistory, sticky: pinned })
  );
  const identity = ownIdentity(o.index, via);
  if (identity && typeof o.buildBody === "function") {
    const innerBuild = o.buildBody;
    o = { ...o, buildBody: /* @__PURE__ */ __name((modelId) => withIdentity(innerBuild(modelId), identity), "buildBody") };
  }
  if (identity && typeof o.nativeBody === "function") {
    const innerNative = o.nativeBody;
    o = { ...o, nativeBody: /* @__PURE__ */ __name((modelId) => withIdentityNative(innerNative(modelId), identity), "nativeBody") };
  }
  const attempts = [];
  const seenCands = /* @__PURE__ */ new Set();
  const queue = [];
  const budget2 = taggedCount ? Infinity : attemptBudget(via);
  for (const cand of candidates.slice(0, budget2)) {
    if (seenCands.has(cand)) continue;
    seenCands.add(cand);
    queue.push({ cand, hop: 0, hedge: false });
  }
  let qi = 0;
  budgetWindow(Date.now()).requests++;
  const shared = { o, via, profile: profile3, attempts };
  const inflight = [];
  const deadProviders = /* @__PURE__ */ new Set();
  const chainStartedAt = Date.now();
  const deadline = chainDeadlineMs(o.stream);
  const outOfTime = /* @__PURE__ */ __name(() => Date.now() - chainStartedAt > deadline, "outOfTime");
  let soonestPark = Infinity;
  const peekNext = /* @__PURE__ */ __name(() => {
    let i = qi;
    while (i < queue.length && deadProviders.has(queue[i].cand.provider.provider_id)) i++;
    return i < queue.length ? i : -1;
  }, "peekNext");
  const takeNext = /* @__PURE__ */ __name(() => {
    for (; ; ) {
      const at = peekNext();
      for (let i = qi; i < (at === -1 ? queue.length : at); i++) {
        attempts.push({
          provider_id: queue[i].cand.provider.provider_id,
          model_id: queue[i].cand.model.model_id,
          reason: "skipped \u2014 this service already refused our credential on this request"
        });
      }
      qi = at === -1 ? queue.length : at;
      if (at === -1) return null;
      if (outOfTime()) {
        attempts.push({
          provider_id: queue[at].cand.provider.provider_id,
          model_id: queue[at].cand.model.model_id,
          reason: "not started \u2014 this request had already spent its failover budget"
        });
        qi = queue.length;
        return null;
      }
      return queue[qi++];
    }
  }, "takeNext");
  const start = /* @__PURE__ */ __name((entry) => {
    const ac = new AbortController();
    const run2 = { entry, ac, startedAt: Date.now() };
    run2.promise = attemptOne(shared, entry, ac.signal).then((r) => ({ run: run2, r }), (e) => ({ run: run2, e }));
    inflight.push(run2);
    return run2;
  }, "start");
  const abortOthers = /* @__PURE__ */ __name((keep) => {
    for (const r of inflight) if (r !== keep) r.ac.abort();
    inflight.length = 0;
  }, "abortOthers");
  const hedgeable = /* @__PURE__ */ __name(() => {
    if (inflight.length >= MAX_INFLIGHT) return false;
    if (sticky) return false;
    if (outOfTime()) return false;
    const at = peekNext();
    if (at === -1) return false;
    const next = queue[at].cand;
    const pid2 = next.provider.provider_id;
    if (inflight.some((r) => r.entry.cand.provider.provider_id === pid2)) return false;
    if (hedgeBudget().left <= 0) return false;
    return hedgeHeadroom(next, o.providerKeys.get(pid2) || []) >= HEDGE_MIN_HEADROOM;
  }, "hedgeable");
  while (qi < queue.length || inflight.length) {
    if (!inflight.length) {
      const entry = takeNext();
      if (!entry) break;
      start(entry);
    }
    const newest = inflight[inflight.length - 1];
    const hedgeMs = hedgeable() ? hedgeAfterMs(newest.entry.cand, o.hedge) : 0;
    let timer = null;
    const settled = Promise.race(inflight.map((r2) => r2.promise));
    const outcome = hedgeMs > 0 ? await Promise.race([settled, new Promise((res) => {
      timer = setTimeout(() => res({ hedge: true }), Math.max(0, newest.startedAt + hedgeMs - Date.now()));
    })]) : await settled;
    if (timer) clearTimeout(timer);
    if (outcome.hedge) {
      const entry = takeNext();
      if (!entry) continue;
      entry.hedge = true;
      budgetWindow(Date.now()).hedges++;
      start(entry);
      continue;
    }
    const { run: run2, r, e } = outcome;
    const at = inflight.indexOf(run2);
    if (at !== -1) inflight.splice(at, 1);
    if (e) {
      abortOthers();
      throw e;
    }
    if (r.done) {
      const nowMs = Date.now();
      for (const other of inflight) if (other !== run2) recordSlow(other.entry.cand.provider.provider_id, other.entry.cand.model.model_id, nowMs - other.startedAt);
      abortOthers();
      r.result.meta.hedged = !!run2.entry.hedge;
      r.result.meta.sticky = sticky && r.result.meta.provider_id === pinned.provider_id && r.result.meta.model_id === pinned.model_id;
      rememberAffinity(o.sessionKey, r.result.meta.provider_id, r.result.meta.model_id);
      return r.result;
    }
    if (r.aborted) continue;
    if (r.status === 429 && r.cooldownUntil > 0) soonestPark = Math.min(soonestPark, r.cooldownUntil);
    if (r.keyHop) {
      queue.splice(qi, 0, { cand: run2.entry.cand, hop: run2.entry.hop + 1, hedge: false, retry: !!run2.entry.retry });
      continue;
    }
    if (ACCOUNT_LEVEL_STATUS.has(r.status)) {
      deadProviders.add(run2.entry.cand.provider.provider_id);
      continue;
    }
    const verdict = classify(r.status);
    if ((verdict === VERDICT.SERVER || verdict === VERDICT.TRANSIENT) && !run2.entry.retry) {
      queue.push({ cand: run2.entry.cand, hop: run2.entry.hop, hedge: false, retry: true });
      run2.entry.retry = true;
    }
  }
  const tried = attempts.filter((a) => a.status);
  if (tried.length && tried.every((a) => a.status === 429)) {
    const e = new HttpError(429, 'every key behind "' + o.requestedModel + '" is rate-limited right now \u2014 retry when the window resets', "upstream_rate_limited");
    if (Number.isFinite(soonestPark) && soonestPark > Date.now()) {
      e.retryAfter = Math.min(86400, Math.max(1, Math.ceil((soonestPark - Date.now()) / 1e3)));
    }
    throw e;
  }
  if (via === "fallback:auto" && o.chainOnly) {
    throw new HttpError(503, 'every service mapped to "' + o.requestedModel + '" failed to answer \u2014 the request was not sent to an unmapped model', "chain_failed");
  }
  throw new AllCandidatesFailedError(attempts);
}
__name(execute, "execute");
async function attemptOne(shared, entry, signal) {
  const { o, via, profile: profile3, attempts } = shared;
  const { cand, hop } = entry;
  const providerId = cand.provider.provider_id;
  const keys = o.providerKeys.get(providerId) || [];
  const refused = { done: false, keyHop: false };
  if (!keys.length && !cand.provider.keyless) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "no provider key configured" });
    return refused;
  }
  const picked = pickKey(providerId, keys, Date.now(), o.keyRotation === "least_used" ? "least_used" : "round_robin", cand.model);
  if (picked.none) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "every key for this service is switched off" });
    return refused;
  }
  if (hop > 0 && picked.exhausted) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "no other key in the pool is ready" });
    return refused;
  }
  if (hop === 0 && !claimAttempt(providerId)) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "circuit half-open, another request is probing" });
    return refused;
  }
  const modelId = cand.model.model_id;
  const native = cand.provider.api === "anthropic";
  const acct = cand.provider.api === "kiro" ? kiro_exports : cand.provider.api === "qoder" ? qoder_exports : null;
  const nativeReq = native && o.nativeBody ? o.nativeBody(modelId) : null;
  const repair = { drop: new Set(noUsageOption.has(providerId + "|" + modelId) ? ["stream_options"] : []), cap: null };
  let body = nativeReq ? nativeReq : native ? toAnthropicRequest(o.buildBody(modelId), modelId) : reshape(o.buildBody(modelId), repair, o.stream);
  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  noteRequest(providerId, modelId, picked.index);
  const cancelled = /* @__PURE__ */ __name(() => signal.aborted, "cancelled");
  const aborted = { done: false, aborted: true };
  const send2 = /* @__PURE__ */ __name(async (sig) => {
    if (acct) {
      const { access, token } = await ensureAccountAccess({
        providerId,
        keyIndex: picked.index,
        token: picked.value,
        refresh: /* @__PURE__ */ __name((t) => acct.refreshAccount(t), "refresh")
      });
      return acct.callUpstream({
        baseUrl: cand.provider.base_url,
        access,
        token,
        body: acct.toRequest(body, modelId, token),
        signal: sig,
        modelKey: modelId
      });
    }
    return native ? callUpstream2({
      baseUrl: cand.provider.base_url,
      apiKey: picked.value,
      body,
      signal: sig,
      // The caller's own version/beta headers ride along only on the native
      // path: a translated request carries no beta body fields, and a beta
      // header without its field is a hard 400.
      version: nativeReq && o.nativeHeaders ? o.nativeHeaders["anthropic-version"] : null,
      beta: nativeReq && o.nativeHeaders ? o.nativeHeaders["anthropic-beta"] : null
    }) : callUpstream({ baseUrl: cand.provider.base_url, apiKey: picked.value, body, signal: sig });
  }, "send");
  let res;
  const asksUsage = !!(o.stream && body && body.stream_options);
  try {
    res = await withTimeout(
      send2,
      asksUsage ? 5e3 : o.stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS,
      signal
    );
  } catch (err) {
    if (cancelled()) return aborted;
    if (asksUsage && !repair.drop.has("stream_options")) {
      repair.drop.add("stream_options");
      body = reshape(o.buildBody(modelId), repair, o.stream);
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: "silent before headers with stream_options \u2014 retrying without it", latency_ms: Date.now() - started });
      try {
        res = await withTimeout(send2, FIRST_BYTE_TIMEOUT_MS, signal);
        noUsageOption.add(providerId + "|" + modelId);
      } catch (err2) {
        if (cancelled()) return aborted;
        recordFailure(providerId, picked.index, "transport", err2.message, { modelId });
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: "transport: " + err2.message, latency_ms: Date.now() - started });
        return refused;
      }
    } else {
      recordFailure(providerId, picked.index, "transport", err.message, { modelId });
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: "transport: " + err.message, latency_ms: Date.now() - started });
      return refused;
    }
  }
  if (res.status >= 300 && res.status < 400) {
    await discardBody(res);
    recordFailure(providerId, picked.index, VERDICT.SERVER, "upstream redirected", { modelId });
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: "upstream redirected (" + res.status + ")", latency_ms: Date.now() - started });
    return refused;
  }
  let kind = classify(res.status);
  if (acct && (res.status === 401 || res.status === 403)) {
    invalidateAccountToken(providerId, picked.index);
    try {
      const remint = await withTimeout(async (sig2) => {
        const { access, token } = await ensureAccountAccess({
          providerId,
          keyIndex: picked.index,
          token: picked.value,
          refresh: /* @__PURE__ */ __name((t) => acct.refreshAccount(t), "refresh")
        });
        return acct.callUpstream({
          baseUrl: cand.provider.base_url,
          access,
          token,
          body: acct.toRequest(body, modelId, token),
          signal: sig2,
          modelKey: modelId
        });
      }, o.stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS, signal);
      if (remint.status === 200) {
        await discardBody(res);
        res = remint;
        kind = classify(res.status);
      }
    } catch (err) {
      if (cancelled()) return aborted;
    }
  }
  let callerText = null;
  if (kind === VERDICT.CALLER) {
    callerText = await res.text();
    for (let i = 0; !native && !acct && i < MAX_REPAIRS; i++) {
      const param = unsupportedParam(callerText, body);
      const capped = param ? null : outputCap(callerText, body);
      if (!param && !capped) break;
      let note;
      if (param) {
        repair.drop.add(param);
        note = 'provider does not support "' + param + '" \u2014 retrying without it';
      } else {
        repair.cap = { field: capped.field, value: capped.cap };
        note = "provider caps " + capped.field + " at " + capped.cap + " \u2014 retrying clamped";
      }
      body = reshape(o.buildBody(modelId), repair, o.stream);
      attempts.push({
        provider_id: providerId,
        model_id: cand.model.model_id,
        key_index: picked.index,
        status: res.status,
        reason: note + " (HTTP " + res.status + ")"
      });
      try {
        res = await withTimeout(
          send2,
          o.stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS,
          signal
        );
      } catch (err) {
        if (cancelled()) return aborted;
        recordFailure(providerId, picked.index, "transport", err.message, { modelId });
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: "transport: " + err.message, latency_ms: Date.now() - started });
        res = null;
        break;
      }
      kind = classify(res.status);
      if (kind !== VERDICT.CALLER) break;
      callerText = await res.text();
    }
    if (!res) return refused;
  }
  if (kind === VERDICT.CALLER) {
    if (modelNotSupported(callerText)) {
      recordFailure(providerId, picked.index, VERDICT.UNAVAILABLE, "model not supported (HTTP " + res.status + ")", { modelId, status: res.status });
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: res.status, reason: "provider does not support this model (HTTP " + res.status + ") \u2014 failing over", latency_ms: Date.now() - started });
      return refused;
    }
    if (o.hasToolHistory || o.routeOpts && o.routeOpts.needTools) {
      recordFailure(providerId, picked.index, VERDICT.UNAVAILABLE, "tool request rejected (HTTP " + res.status + ")", { modelId, status: res.status });
      recordToolFailure(providerId, modelId);
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: "provider rejected the tool request (HTTP " + res.status + ") \u2014 failing over", latency_ms: Date.now() - started });
      return refused;
    }
    recordFailure(providerId, picked.index, kind, "HTTP " + res.status, { modelId });
    throw new UpstreamError(res.status, callerText == null ? "" : callerText, res.headers.get("content-type"));
  }
  if (kind !== VERDICT.OK) {
    const hint = kind === VERDICT.RATE_LIMIT ? await rateLimitHint(res) : await discardBody(res);
    recordFailure(providerId, picked.index, kind, "HTTP " + res.status, Object.assign({ modelId, status: res.status }, hint));
    attempts.push({
      provider_id: providerId,
      model_id: cand.model.model_id,
      key_index: picked.index,
      status: res.status,
      reason: REASON[kind] + " (HTTP " + res.status + ")" + (hint.dailyQuota ? ", daily quota" : "") + (res.status === 402 ? ", out of credit" : ""),
      latency_ms: Date.now() - started
    });
    return {
      done: false,
      status: res.status,
      // When this refusal was a 429, when the credential that earned it comes
      // off the bench: the chain's back-pressure answer is built from these.
      cooldownUntil: kind === VERDICT.RATE_LIMIT ? keyCooldownUntil(providerId, picked.index) : 0,
      keyHop: nextKeyHop(kind, cand.provider, keys, hop)
    };
  }
  if (!o.stream) {
    let json;
    try {
      json = acct ? acct.toOpenAIJson(await res.text(), modelId) : await res.json();
    } catch (_) {
      if (cancelled()) return aborted;
      recordFailure(providerId, picked.index, VERDICT.SERVER, "malformed JSON", { modelId });
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: 200, reason: "upstream returned malformed JSON", latency_ms: Date.now() - started });
      return refused;
    }
    recordSuccess(providerId, picked.index, { modelId, latencyMs: Date.now() - started });
    if (native && !nativeReq) {
      json = toOpenAIJson(json, modelId);
    }
    if (o.hasToolHistory) {
      const spoke = native && nativeReq ? (json.content || []).some((b) => b && (b.type === "text" && b.text && String(b.text).trim() || b.type === "tool_use")) : (json.choices || []).some(function(ch) {
        const m = ch.message || {};
        return typeof m.content === "string" && m.content.trim() || Array.isArray(m.tool_calls) && m.tool_calls.length;
      });
      if (spoke) recordToolSuccess(providerId, modelId);
      else recordToolFailure(providerId, modelId);
    }
    return {
      done: true,
      result: {
        kind: "json",
        json,
        via,
        // The surface that supplied the native body gets the native answer
        // back and relays it as received; every other consumer sees OpenAI
        // currency and never notices this field.
        ...native && nativeReq ? { native: "anthropic" } : {},
        meta: { provider_id: providerId, model_id: cand.model.model_id, model: cand.model, started_at: startedAt, tier: tierOf(cand.model), key_index: picked.index, attempt: attempts.length + 1, latency_ms: Date.now() - started, status: 200, profile: profile3 }
      }
    };
  }
  const peek = await peekMeaningful(
    res.body,
    FIRST_BYTE_TIMEOUT_MS,
    native ? { test: hasAnthropicMeaningful } : acct ? { test: acct.hasMeaningful } : void 0
  );
  if (!peek.meaningful) {
    try {
      await peek.reader.cancel();
    } catch (_) {
    }
    if (cancelled()) return aborted;
    const reason = peek.error ? "stream failed before first token: " + peek.error.message : "stream ended with no content";
    recordFailure(providerId, picked.index, VERDICT.SERVER, reason, { modelId });
    if (o.hasToolHistory) recordToolFailure(providerId, modelId);
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: 200, reason, latency_ms: Date.now() - started });
    return refused;
  }
  if (cancelled()) {
    try {
      await peek.reader.cancel();
    } catch (_) {
    }
    return aborted;
  }
  recordSuccess(providerId, picked.index, { modelId, latencyMs: Date.now() - started });
  if (o.hasToolHistory) recordToolSuccess(providerId, modelId);
  const raw2 = replayable(peek.buffered, peek.reader);
  return {
    done: true,
    result: {
      kind: "stream",
      // Native passthrough relays the upstream's own frames; translated mode
      // converts them to chat.completion.chunk frames below the adapter.
      body: native && nativeReq ? raw2 : native ? toOpenAIChunkStream(raw2) : acct ? acct.toOpenAIChunkStream(raw2, modelId) : raw2,
      via,
      ...native && nativeReq ? { native: "anthropic" } : {},
      meta: { provider_id: providerId, model_id: cand.model.model_id, model: cand.model, started_at: startedAt, tier: tierOf(cand.model), key_index: picked.index, attempt: attempts.length + 1, latency_ms: Date.now() - started, status: 200, profile: profile3 }
    }
  };
}
__name(attemptOne, "attemptOne");
var DAILY_RE = /\b(daily|per day|per-day|a day|day limit|quota|rpd|requests per day|tokens per day)\b/i;
async function discardBody(res) {
  try {
    if (res.body && !res.bodyUsed) await res.body.cancel();
  } catch (_) {
  }
  return {};
}
__name(discardBody, "discardBody");
async function rateLimitHint(res) {
  const out = {};
  const ra = res.headers.get("retry-after");
  if (ra) {
    const secs = Number(ra);
    if (Number.isFinite(secs)) out.retryAfterMs = secs * 1e3;
    else {
      const at = Date.parse(ra);
      if (Number.isFinite(at)) out.retryAfterMs = at - Date.now();
    }
  }
  if (!out.retryAfterMs) {
    const reset = res.headers.get("x-ratelimit-reset-requests") || res.headers.get("x-ratelimit-reset");
    const ms = parseDuration(reset);
    if (ms) out.retryAfterMs = ms;
  }
  let text = "";
  try {
    text = (await res.text()).slice(0, 2e3);
  } catch (_) {
  }
  if (DAILY_RE.test(text)) out.dailyQuota = true;
  return out;
}
__name(rateLimitHint, "rateLimitHint");
function parseDuration(s) {
  if (!s) return 0;
  const str = String(s).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    const n = Number(str);
    return n > 1e9 ? Math.max(0, n * 1e3 - Date.now()) : n * 1e3;
  }
  let ms = 0;
  const re = /(\d+(?:\.\d+)?)(h|m|s|ms)/g;
  let m;
  let any = false;
  while (m = re.exec(str)) {
    any = true;
    const n = Number(m[1]);
    ms += m[2] === "h" ? n * 36e5 : m[2] === "m" ? n * 6e4 : m[2] === "s" ? n * 1e3 : n;
  }
  return any ? ms : 0;
}
__name(parseDuration, "parseDuration");
async function withTimeout(fn, ms, outer) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  const onOuter = /* @__PURE__ */ __name(() => ac.abort(), "onOuter");
  if (outer) {
    if (outer.aborted) ac.abort();
    else outer.addEventListener("abort", onOuter, { once: true });
  }
  try {
    return await fn(ac.signal);
  } catch (err) {
    if (outer && outer.aborted) throw new Error("cancelled: another attempt answered first");
    if (ac.signal.aborted) throw new Error("timed out after " + ms + "ms");
    throw err;
  } finally {
    clearTimeout(timer);
    if (outer) outer.removeEventListener("abort", onOuter);
  }
}
__name(withTimeout, "withTimeout");

// src/providers/anthropic.js
var DROP = /* @__PURE__ */ new Set([
  "thinking",
  // adaptive reasoning -- 400s on OpenAI-shaped upstreams
  "context_management",
  // beta, pairs with a header we cannot forward
  "output_config",
  // effort / structured outputs, same pairing
  "metadata",
  "anthropic_version",
  "anthropic_beta",
  "mcp_servers",
  "container"
]);
function toOpenAIRequest2(req, modelId) {
  const out = { model: modelId, messages: [] };
  const system = flattenSystem(req.system);
  if (system) out.messages.push({ role: "system", content: system });
  for (const m of req.messages || []) {
    out.messages.push(...convertMessage2(m));
  }
  if (req.max_tokens != null) out.max_tokens = req.max_tokens;
  if (req.temperature != null) out.temperature = req.temperature;
  if (req.top_p != null) out.top_p = req.top_p;
  if (req.stop_sequences) out.stop = req.stop_sequences;
  if (req.stream) out.stream = true;
  if (Array.isArray(req.tools) && req.tools.length) {
    const tools = req.tools.filter((t) => t && t.name && !t.type).map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description || "",
        parameters: t.input_schema || { type: "object", properties: {} }
      }
    }));
    if (tools.length) out.tools = tools;
  }
  if (req.tool_choice) {
    const tc = req.tool_choice;
    if (tc.type === "auto") out.tool_choice = "auto";
    else if (tc.type === "any") out.tool_choice = "required";
    else if (tc.type === "none") out.tool_choice = "none";
    else if (tc.type === "tool" && tc.name) out.tool_choice = { type: "function", function: { name: tc.name } };
  }
  for (const [k, v] of Object.entries(req)) {
    if (DROP.has(k)) continue;
    if (k in out || ["system", "messages", "max_tokens", "stop_sequences", "tools", "tool_choice"].includes(k)) continue;
    out[k] = v;
  }
  return out;
}
__name(toOpenAIRequest2, "toOpenAIRequest");
function flattenSystem(system) {
  if (!system) return "";
  if (typeof system === "string") return system;
  if (!Array.isArray(system)) return "";
  return system.filter((b) => b && b.type === "text" && b.text).map((b) => b.text).join("\n\n");
}
__name(flattenSystem, "flattenSystem");
function convertMessage2(m) {
  if (!m) return [];
  const content = m.content;
  if (typeof content === "string") return [{ role: m.role, content }];
  if (!Array.isArray(content)) return [];
  const parts = [];
  const toolCalls = [];
  const toolResults = [];
  for (const b of content) {
    if (!b) continue;
    if (b.type === "text") {
      parts.push({ type: "text", text: b.text || "" });
    } else if (b.type === "image" && b.source) {
      parts.push({ type: "image_url", image_url: { url: imageUrl(b.source) } });
    } else if (b.type === "tool_use") {
      toolCalls.push({
        id: b.id,
        type: "function",
        function: { name: b.name, arguments: JSON.stringify(b.input == null ? {} : b.input) }
      });
    } else if (b.type === "tool_result") {
      toolResults.push({
        role: "tool",
        tool_call_id: b.tool_use_id,
        content: stringifyToolResult(b.content)
      });
    }
  }
  const out = [];
  out.push(...toolResults);
  if (parts.length || toolCalls.length) {
    const msg = { role: m.role };
    if (parts.length === 1 && parts[0].type === "text") msg.content = parts[0].text;
    else if (parts.length) msg.content = parts;
    else msg.content = null;
    if (toolCalls.length) msg.tool_calls = toolCalls;
    out.push(msg);
  }
  return out;
}
__name(convertMessage2, "convertMessage");
function imageUrl(source) {
  if (source.type === "base64") return "data:" + (source.media_type || "image/png") + ";base64," + source.data;
  if (source.type === "url") return source.url;
  return "";
}
__name(imageUrl, "imageUrl");
function stringifyToolResult(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.filter((b) => b && b.type === "text").map((b) => b.text).join("\n");
  }
  return content == null ? "" : JSON.stringify(content);
}
__name(stringifyToolResult, "stringifyToolResult");
var STOP_REASON2 = {
  stop: "end_turn",
  length: "max_tokens",
  tool_calls: "tool_use",
  function_call: "tool_use",
  content_filter: "end_turn"
};
function toAnthropicResponse(oai, requestedModel) {
  const choice = oai.choices && oai.choices[0] || {};
  const msg = choice.message || {};
  const content = [];
  if (msg.content) content.push({ type: "text", text: String(msg.content) });
  for (const tc of msg.tool_calls || []) {
    content.push({
      type: "tool_use",
      id: tc.id || "toolu_" + Math.random().toString(36).slice(2),
      name: tc.function && tc.function.name,
      input: parseArgs2(tc.function && tc.function.arguments)
    });
  }
  if (!content.length) content.push({ type: "text", text: "" });
  const usage = oai.usage || {};
  return {
    id: oai.id || "msg_" + Math.random().toString(36).slice(2),
    type: "message",
    role: "assistant",
    model: requestedModel,
    content,
    stop_reason: STOP_REASON2[choice.finish_reason] || "end_turn",
    stop_sequence: null,
    usage: {
      input_tokens: usage.prompt_tokens || 0,
      output_tokens: usage.completion_tokens || 0
    }
  };
}
__name(toAnthropicResponse, "toAnthropicResponse");
function parseArgs2(argumentsJson) {
  if (!argumentsJson) return {};
  try {
    const v = JSON.parse(argumentsJson);
    return v && typeof v === "object" ? v : {};
  } catch (_) {
    return {};
  }
}
__name(parseArgs2, "parseArgs");
function anthropicError(status, type, message) {
  return { type: "error", error: { type, message: String(message || "") } };
}
__name(anthropicError, "anthropicError");
var ERROR_TYPE2 = {
  400: "invalid_request_error",
  401: "authentication_error",
  403: "permission_error",
  404: "not_found_error",
  413: "request_too_large",
  429: "rate_limit_error",
  500: "api_error",
  529: "overloaded_error"
};

// src/providers/gemini.js
function toOpenAIRequest3(req, modelId) {
  const out = { model: modelId, messages: [] };
  const system = systemText(req.systemInstruction);
  if (system) out.messages.push({ role: "system", content: system });
  for (const c of req.contents || []) {
    const role = c && c.role === "model" ? "assistant" : "user";
    const parts = [];
    const toolCalls = [];
    const toolResults = [];
    let sawText = false;
    for (const p of c && c.parts || []) {
      if (!p) continue;
      if (typeof p.text === "string") {
        parts.push({ type: "text", text: p.text });
        sawText = true;
      } else if (p.inlineData && p.inlineData.data) {
        parts.push({
          type: "image_url",
          image_url: { url: "data:" + (p.inlineData.mimeType || "image/png") + ";base64," + p.inlineData.data }
        });
      } else if (p.fileData && p.fileData.fileUri) {
        parts.push({ type: "image_url", image_url: { url: p.fileData.fileUri } });
      } else if (p.functionCall && p.functionCall.name) {
        toolCalls.push({
          id: callId(p.functionCall.name),
          type: "function",
          function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args || {}) }
        });
      } else if (p.functionResponse) {
        toolResults.push({
          role: "tool",
          tool_call_id: callId(p.functionResponse.name || "tool"),
          content: JSON.stringify(p.functionResponse.response == null ? {} : p.functionResponse.response)
        });
        sawText = true;
      }
    }
    out.messages.push(...toolResults);
    if (parts.length || toolCalls.length) {
      const msg = { role };
      if (!parts.length) msg.content = null;
      else if (parts.length === 1 && parts[0].type === "text") msg.content = parts[0].text;
      else msg.content = parts;
      if (toolCalls.length) msg.tool_calls = toolCalls;
      out.messages.push(msg);
    } else if (sawText) {
      out.messages.push({ role, content: "" });
    }
  }
  if (!out.messages.length) out.messages.push({ role: "user", content: "" });
  const gen = req.generationConfig || {};
  if (gen.maxOutputTokens != null) out.max_tokens = gen.maxOutputTokens;
  if (gen.temperature != null) out.temperature = gen.temperature;
  if (gen.topP != null) out.top_p = gen.topP;
  if (Array.isArray(gen.stopSequences) && gen.stopSequences.length) out.stop = gen.stopSequences;
  if (req.stream) out.stream = true;
  const tools = toolDeclarations(req.tools);
  if (tools.length) out.tools = tools;
  const mode = req.toolConfig && req.toolConfig.functionCallingConfig && req.toolConfig.functionCallingConfig.mode;
  if (mode === "AUTO") out.tool_choice = "auto";
  else if (mode === "ANY") out.tool_choice = "required";
  else if (mode === "NONE") out.tool_choice = "none";
  return out;
}
__name(toOpenAIRequest3, "toOpenAIRequest");
function toolDeclarations(tools) {
  const out = [];
  for (const group3 of tools || []) {
    for (const fd of group3 && group3.functionDeclarations || []) {
      if (!fd || !fd.name) continue;
      out.push({
        type: "function",
        function: {
          name: fd.name,
          description: fd.description || "",
          // Gemini's schema dialect is close enough to JSON Schema that most
          // declarations pass through untouched; the fallback keeps a malformed
          // one from 400-ing the whole request.
          parameters: fd.parameters && typeof fd.parameters === "object" ? fd.parameters : { type: "object", properties: {} }
        }
      });
    }
  }
  return out;
}
__name(toolDeclarations, "toolDeclarations");
function systemText(instruction) {
  if (!instruction) return "";
  const parts = instruction.parts || (Array.isArray(instruction) ? instruction : []);
  if (!Array.isArray(parts)) return typeof instruction.text === "string" ? instruction.text : "";
  return parts.filter((p) => p && typeof p.text === "string").map((p) => p.text).join("\n\n");
}
__name(systemText, "systemText");
function callId(name) {
  return "call_" + String(name || "tool").replace(/[^a-zA-Z0-9_]/g, "_");
}
__name(callId, "callId");
function hasImage2(contents) {
  for (const c of contents || []) {
    for (const p of c && c.parts || []) {
      if (p && (p.inlineData || p.fileData)) return true;
    }
  }
  return false;
}
__name(hasImage2, "hasImage");
function hasToolHistory2(contents) {
  for (const c of contents || []) {
    for (const p of c && c.parts || []) {
      if (p && (p.functionCall || p.functionResponse)) return true;
    }
  }
  return false;
}
__name(hasToolHistory2, "hasToolHistory");
var FINISH_REASON = {
  stop: "STOP",
  length: "MAX_TOKENS",
  tool_calls: "STOP",
  function_call: "STOP",
  content_filter: "SAFETY"
};
function toGeminiResponse(oai, model) {
  const choice = oai.choices && oai.choices[0] || {};
  const msg = choice.message || {};
  const parts = [];
  if (msg.content) parts.push({ text: String(msg.content) });
  for (const tc of msg.tool_calls || []) {
    parts.push({
      functionCall: {
        name: tc.function && tc.function.name,
        args: parseArgs3(tc.function && tc.function.arguments)
      }
    });
  }
  if (!parts.length) parts.push({ text: "" });
  const usage = oai.usage || {};
  return {
    candidates: [{
      content: { role: "model", parts },
      finishReason: FINISH_REASON[choice.finish_reason] || "STOP",
      index: 0
    }],
    usageMetadata: {
      promptTokenCount: usage.prompt_tokens || 0,
      candidatesTokenCount: usage.completion_tokens || 0,
      totalTokenCount: (usage.prompt_tokens || 0) + (usage.completion_tokens || 0)
    },
    modelVersion: model
  };
}
__name(toGeminiResponse, "toGeminiResponse");
function parseArgs3(json) {
  if (!json) return {};
  try {
    const v = JSON.parse(json);
    return v && typeof v === "object" ? v : {};
  } catch (_) {
    return {};
  }
}
__name(parseArgs3, "parseArgs");
function toGeminiModel(m, displayName) {
  return {
    name: "models/" + m.model_id,
    baseModelId: m.model_id,
    displayName: displayName || m.display_name || m.model_id,
    inputTokenLimit: m.context_window || 0,
    outputTokenLimit: 8192,
    supportedGenerationMethods: ["generateContent", "streamGenerateContent", "countTokens"]
  };
}
__name(toGeminiModel, "toGeminiModel");
var STATUS = {
  400: "INVALID_ARGUMENT",
  401: "UNAUTHENTICATED",
  403: "PERMISSION_DENIED",
  404: "NOT_FOUND",
  413: "INVALID_ARGUMENT",
  429: "RESOURCE_EXHAUSTED",
  500: "INTERNAL",
  503: "UNAVAILABLE"
};
function geminiError(status, message) {
  return {
    error: {
      code: status,
      message: String(message || ""),
      status: STATUS[status] || "UNKNOWN"
    }
  };
}
__name(geminiError, "geminiError");
function translateToGeminiStream(upstreamBody, { model, onUsage, onEnd }) {
  return new ReadableStream({
    async start(controller) {
      const enc2 = new TextEncoder();
      const send2 = /* @__PURE__ */ __name((obj) => {
        try {
          controller.enqueue(enc2.encode("data: " + JSON.stringify(obj) + "\n\n"));
        } catch (_) {
        }
      }, "send");
      let usage = { prompt_tokens: 0, completion_tokens: 0 };
      let finish = "STOP";
      let ended = false;
      const calls = /* @__PURE__ */ new Map();
      const finishOnce = /* @__PURE__ */ __name(() => {
        if (ended) return;
        ended = true;
        if (onEnd) {
          try {
            onEnd({ prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens });
          } catch (_) {
          }
        }
      }, "finishOnce");
      try {
        for await (const data of sseEvents(upstreamBody)) {
          if (data === "[DONE]") break;
          let chunk;
          try {
            chunk = JSON.parse(data);
          } catch (_) {
            continue;
          }
          if (chunk.usage) {
            usage = {
              prompt_tokens: chunk.usage.prompt_tokens || usage.prompt_tokens,
              completion_tokens: chunk.usage.completion_tokens || usage.completion_tokens
            };
          }
          const choice = chunk.choices && chunk.choices[0] || {};
          const delta = choice.delta || {};
          if (delta.content) {
            send2({
              candidates: [{
                content: { role: "model", parts: [{ text: String(delta.content) }] },
                index: 0
              }],
              modelVersion: model
            });
          }
          for (const tc of delta.tool_calls || []) {
            const slot2 = tc.index == null ? 0 : tc.index;
            const cur = calls.get(slot2) || { name: "", args: "" };
            if (tc.function && tc.function.name) cur.name = tc.function.name;
            if (tc.function && tc.function.arguments) cur.args += tc.function.arguments;
            calls.set(slot2, cur);
          }
          if (choice.finish_reason) finish = FINISH_REASON[choice.finish_reason] || "STOP";
        }
        const parts = [];
        for (const cur of calls.values()) {
          if (!cur.name) continue;
          parts.push({ functionCall: { name: cur.name, args: parseArgs3(cur.args) } });
        }
        if (finish === "STOP" && parts.length) finish = "STOP";
        send2({
          candidates: [{
            content: { role: "model", parts },
            finishReason: finish,
            index: 0
          }],
          usageMetadata: {
            promptTokenCount: usage.prompt_tokens,
            candidatesTokenCount: usage.completion_tokens,
            totalTokenCount: usage.prompt_tokens + usage.completion_tokens
          },
          modelVersion: model
        });
        if (onUsage) onUsage(usage);
        controller.close();
      } catch (err) {
        send2(geminiError(500, "upstream stream failed: " + (err && err.message)));
        controller.close();
      } finally {
        finishOnce();
      }
    }
  });
}
__name(translateToGeminiStream, "translateToGeminiStream");

// src/lib/ratelimit.js
var buckets = /* @__PURE__ */ new Map();
var MINUTE = 6e4;
var DAY = 864e5;
function slot(nowMs, size) {
  return Math.floor(nowMs / size);
}
__name(slot, "slot");
function fresh2(nowMs, size) {
  return { at: slot(nowMs, size), n: 0, prev: 0 };
}
__name(fresh2, "fresh");
function roll(w, nowMs, size) {
  const cur = slot(nowMs, size);
  if (cur === w.at) return;
  w.prev = cur === w.at + 1 ? w.n : 0;
  w.at = cur;
  w.n = 0;
}
__name(roll, "roll");
function estimate(w, nowMs, size) {
  const elapsed = (nowMs - w.at * size) / size;
  return w.n + w.prev * (1 - elapsed);
}
__name(estimate, "estimate");
function retryAfter(w, limit, nowMs, size) {
  if (w.n >= limit) return Math.ceil((size - (nowMs - w.at * size)) / 1e3);
  const need = 1 - (limit - w.n) / w.prev;
  const at = w.at * size + need * size;
  return Math.max(1, Math.ceil((at - nowMs) / 1e3));
}
__name(retryAfter, "retryAfter");
function checkRateLimit(keyId, rpm, rpd, nowMs = Date.now()) {
  if (!rpm && !rpd) return { allowed: true };
  let b = buckets.get(keyId);
  if (!b) {
    b = { minute: fresh2(nowMs, MINUTE), day: fresh2(nowMs, DAY) };
    buckets.set(keyId, b);
  }
  roll(b.minute, nowMs, MINUTE);
  roll(b.day, nowMs, DAY);
  if (rpm && estimate(b.minute, nowMs, MINUTE) >= rpm) {
    return { allowed: false, scope: "rpm", limit: rpm, retryAfter: retryAfter(b.minute, rpm, nowMs, MINUTE) };
  }
  if (rpd && estimate(b.day, nowMs, DAY) >= rpd) {
    return { allowed: false, scope: "rpd", limit: rpd, retryAfter: retryAfter(b.day, rpd, nowMs, DAY) };
  }
  b.minute.n++;
  b.day.n++;
  return { allowed: true };
}
__name(checkRateLimit, "checkRateLimit");

// src/custom.js
var CUSTOM_ID_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/;
var MAX_CUSTOM_PROVIDERS = 32;
var MAX_CUSTOM_MODELS = 200;
var MAX_DECLINED_MODELS = 2e3;
function parseCustomProviders(settings) {
  let list;
  try {
    list = JSON.parse(settings && settings.custom_providers || "[]");
  } catch (_) {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw2 of list) {
    const p = normalizeCustomProvider(raw2);
    if (!p || seen.has(p.provider_id)) continue;
    seen.add(p.provider_id);
    out.push(p);
  }
  return out;
}
__name(parseCustomProviders, "parseCustomProviders");
function normalizeCustomProvider(raw2, strict = false) {
  const fail = /* @__PURE__ */ __name((msg) => {
    if (strict) throw new Error(msg);
    return null;
  }, "fail");
  if (!raw2 || typeof raw2 !== "object") return fail("a service must be an object");
  const provider_id = String(raw2.provider_id || "").trim().toLowerCase();
  if (!CUSTOM_ID_RE.test(provider_id)) return fail("id must be 2\u201340 characters: lowercase letters, digits, - or _");
  let base_url = String(raw2.base_url || "").trim().replace(/\/+$/, "");
  let url;
  try {
    url = new URL(base_url);
  } catch (_) {
    return fail("base URL is not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return fail("base URL must be http or https");
  if (url.username || url.password) return fail("base URL must not carry credentials; put the key in the key field");
  const display_name = String(raw2.display_name || provider_id).trim().slice(0, 60) || provider_id;
  const keyless = !!raw2.keyless;
  const api = raw2.api === "anthropic" || raw2.api === "kiro" || raw2.api === "qoder" ? raw2.api : "openai";
  const rpm = rateLimit(raw2.rpm);
  const rpd = rateLimit(raw2.rpd);
  const tier = TIERS.includes(String(raw2.tier || "").toLowerCase()) ? String(raw2.tier).toLowerCase() : "mid";
  const list = Array.isArray(raw2.models) ? raw2.models : splitModelIds(raw2.models);
  const models = [];
  const ids = /* @__PURE__ */ new Set();
  for (const m of list) {
    const row = typeof m === "string" ? { model_id: m } : m || {};
    const model_id = String(row.model_id || "").trim();
    if (!model_id || model_id.length > 200 || /\s/.test(model_id) || ids.has(model_id)) continue;
    ids.add(model_id);
    const mt = TIERS.includes(String(row.tier || "").toLowerCase()) ? String(row.tier).toLowerCase() : tier;
    models.push({
      model_id,
      display_name: String(row.display_name || model_id).slice(0, 120),
      key: normalizeModelKey(model_id),
      free: row.free === void 0 ? !!raw2.free : !!row.free,
      tools: row.tools === void 0 ? !!raw2.tools : !!row.tools,
      vision: row.vision === void 0 ? !!raw2.vision : !!row.vision,
      reasoning: row.reasoning === void 0 ? !!raw2.reasoning : !!row.reasoning,
      context_window: clampInt(row.context_window !== void 0 ? row.context_window : raw2.context_window, 0, 1e8),
      input_price: clampNum(row.input_price !== void 0 ? row.input_price : raw2.input_price),
      output_price: clampNum(row.output_price !== void 0 ? row.output_price : raw2.output_price),
      // A row may narrow the service's own ceiling; the service's value is the
      // default, because most endpoints meter the endpoint, not the model.
      rpm: rateLimit(row.rpm !== void 0 ? row.rpm : rpm),
      rpd: rateLimit(row.rpd !== void 0 ? row.rpd : rpd),
      recommended: false,
      tags: [mt]
    });
    if (models.length >= MAX_CUSTOM_MODELS) break;
  }
  if (!models.length) return fail("list at least one model id");
  const routed = new Set(models.map((m) => m.model_id));
  const declined = normalizeDeclined(raw2.declined).filter((id8) => !routed.has(id8));
  return { provider_id, display_name, base_url, keyless, api, tier, rpm, rpd, models, declined, custom: true };
}
__name(normalizeCustomProvider, "normalizeCustomProvider");
function normalizeDeclined(raw2) {
  const list = Array.isArray(raw2) ? raw2 : typeof raw2 === "string" ? splitModelIds(raw2) : [];
  const out = [];
  for (const id8 of list) {
    const model_id = String(id8 || "").trim();
    if (!model_id || model_id.length > 200 || /\s/.test(model_id) || out.indexOf(model_id) !== -1) continue;
    out.push(model_id);
    if (out.length >= MAX_DECLINED_MODELS) break;
  }
  return out;
}
__name(normalizeDeclined, "normalizeDeclined");
function splitModelIds(text) {
  return String(text || "").split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
}
__name(splitModelIds, "splitModelIds");
function parseCustomModels(settings) {
  let list;
  try {
    list = JSON.parse(settings && settings.custom_models || "[]");
  } catch (_) {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw2 of list) {
    const m = normalizeCustomModel(raw2);
    if (!m) continue;
    const id8 = m.provider_id + "\0" + m.model_id;
    if (seen.has(id8)) continue;
    seen.add(id8);
    out.push(m);
  }
  return out;
}
__name(parseCustomModels, "parseCustomModels");
function normalizeCustomModel(raw2, strict = false) {
  const fail = /* @__PURE__ */ __name((msg) => {
    if (strict) throw new Error(msg);
    return null;
  }, "fail");
  if (!raw2 || typeof raw2 !== "object") return fail("a model must be an object");
  const provider_id = String(raw2.provider_id || "").trim().toLowerCase();
  if (!provider_id) return fail("pick the service this model belongs to");
  const model_id = String(raw2.model_id || "").trim();
  if (!model_id) return fail("model id is required");
  if (model_id.length > 200) return fail("model id is longer than 200 characters");
  if (/\s/.test(model_id)) return fail("model id must not contain spaces");
  if (/[,"]/.test(model_id)) return fail("model id must not contain commas or quotes \u2014 an alias chain is split on them");
  const tier = TIERS.includes(String(raw2.tier || "").toLowerCase()) ? String(raw2.tier).toLowerCase() : "mid";
  const free = raw2.free === void 0 ? true : !!raw2.free;
  return {
    provider_id,
    model_id,
    display_name: String(raw2.display_name || model_id).trim().slice(0, 120) || model_id,
    tier,
    free,
    tools: !!raw2.tools,
    vision: !!raw2.vision,
    reasoning: !!raw2.reasoning,
    context_window: clampInt(raw2.context_window, 0, 1e8),
    // Per million tokens, the way the catalog and the site price column read
    // them. A free model may still carry a list price; `free` is what decides.
    input_price: clampNum(raw2.input_price),
    output_price: clampNum(raw2.output_price),
    // The pair's own rpm/rpd, when the operator knows this model is metered
    // differently from its siblings. Empty means "the service's value", which
    // is what the row falls back to.
    rpm: rateLimit(raw2.rpm),
    rpd: rateLimit(raw2.rpd)
  };
}
__name(normalizeCustomModel, "normalizeCustomModel");
function applyCustomModels(providers2, customModels) {
  if (!customModels.length) return providers2;
  const byProvider = /* @__PURE__ */ new Map();
  for (const m of customModels) {
    const list = byProvider.get(m.provider_id) || [];
    list.push(m);
    byProvider.set(m.provider_id, list);
  }
  return providers2.map((p) => {
    const adds = byProvider.get(p.provider_id);
    if (!adds || !adds.length) return p;
    const models = (p.models || []).slice();
    for (const m of adds) {
      const built = {
        model_id: m.model_id,
        display_name: m.display_name,
        key: normalizeModelKey(m.model_id),
        free: m.free,
        tools: m.tools,
        vision: m.vision,
        reasoning: m.reasoning,
        context_window: m.context_window,
        input_price: m.input_price,
        output_price: m.output_price,
        rpm: m.rpm,
        rpd: m.rpd,
        recommended: false,
        tags: [m.tier],
        // The panel reads this to offer edit/remove, and the Models table says
        // YOURS on the row.
        custom: true
      };
      const at = models.findIndex((x) => x.model_id === m.model_id);
      if (at === -1) {
        models.push(built);
        built.owned = true;
      } else models[at] = { ...models[at], ...built };
    }
    return { ...p, models };
  });
}
__name(applyCustomModels, "applyCustomModels");
function withCustomProviders(cfg, settings) {
  const custom = parseCustomProviders(settings);
  let providers2 = cfg.providers || [];
  if (custom.length) {
    const ids = new Set(custom.map((p) => p.provider_id));
    providers2 = custom.concat(providers2.filter((p) => !ids.has(p.provider_id)));
  }
  providers2 = applyCustomModels(providers2, parseCustomModels(settings));
  return { ...cfg, providers: providers2 };
}
__name(withCustomProviders, "withCustomProviders");
function pickedModelRow(provider, model_id, info3) {
  const said = info3 && typeof info3 === "object" ? info3 : {};
  const num2 = /* @__PURE__ */ __name((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, "num");
  const name = typeof said.display_name === "string" && said.display_name.trim() ? said.display_name.trim().slice(0, 120) : String(model_id).split("/").pop();
  return {
    model_id,
    display_name: name,
    key: normalizeModelKey(model_id),
    free: said.free !== false,
    tools: !!said.tools,
    vision: !!said.vision,
    reasoning: !!said.reasoning,
    context_window: Math.round(num2(said.context_window)),
    input_price: num2(said.input_price),
    output_price: num2(said.output_price),
    rpm: num2(said.rpm),
    rpd: num2(said.rpd),
    recommended: false,
    tags: [TIERS.includes(provider.tier) ? provider.tier : "mid"],
    custom: true
  };
}
__name(pickedModelRow, "pickedModelRow");
function listingModelInfo(entry) {
  if (typeof entry === "string") return entry ? { model_id: entry } : null;
  if (!entry || typeof entry !== "object") return null;
  const model_id = entry.id || entry.name || entry.model;
  if (!model_id || typeof model_id !== "string") return null;
  const out = { model_id };
  if (typeof entry.name === "string" && entry.name && entry.name !== model_id) out.display_name = entry.name.slice(0, 120);
  const price = entry.pricing && typeof entry.pricing === "object" ? entry.pricing : null;
  const usdPerToken = /* @__PURE__ */ __name((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }, "usdPerToken");
  if (price) {
    const input = usdPerToken(price.prompt);
    const output = usdPerToken(price.completion);
    if (input !== null && output !== null) {
      out.free = input === 0 && output === 0;
      out.input_price = Math.round(input * 1e6 * 1e6) / 1e6;
      out.output_price = Math.round(output * 1e6 * 1e6) / 1e6;
    }
  }
  const context3 = [
    entry.context_length,
    entry.top_provider && entry.top_provider.context_length,
    entry.context_window,
    entry.max_model_len,
    entry.max_input_tokens
  ].map(Number).find((n) => Number.isFinite(n) && n > 0);
  if (context3 !== void 0) out.context_window = Math.round(context3);
  const params = Array.isArray(entry.supported_parameters) ? entry.supported_parameters : Array.isArray(entry.supported_features) ? entry.supported_features : null;
  const modalities = [entry.architecture && entry.architecture.input_modalities, entry.input_modalities, entry.modalities].find(Array.isArray) || null;
  const caps = entry.capabilities && typeof entry.capabilities === "object" ? entry.capabilities : null;
  if (params) out.tools = params.indexOf("tools") !== -1;
  else if (caps && typeof caps.tools === "boolean") out.tools = caps.tools;
  if (modalities) out.vision = modalities.indexOf("image") !== -1 || modalities.indexOf("vision") !== -1;
  else if (caps && typeof caps.vision === "boolean") out.vision = caps.vision;
  if (params) out.reasoning = params.indexOf("reasoning") !== -1 || params.indexOf("include_reasoning") !== -1;
  else if (caps) out.reasoning = !!(caps.reasoning || caps.thinking);
  return out;
}
__name(listingModelInfo, "listingModelInfo");
async function discoverModelInfo(baseUrl, apiKey, { timeoutMs = 1e4, fetchImpl = fetch, api = "openai" } = {}) {
  const base = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//.test(base)) throw new Error("base URL must start with http:// or https://");
  const anthropic = api === "anthropic";
  const headers = { accept: "application/json" };
  if (anthropic) {
    if (apiKey) headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (apiKey) {
    headers.authorization = "Bearer " + apiKey;
  }
  const url = base + (anthropic ? "/v1/models" : "/models");
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let res;
  try {
    res = await fetchImpl(url, { headers, signal: ac.signal, redirect: "manual" });
  } catch (err) {
    throw new Error("could not reach " + url + ": " + (ac.signal.aborted ? "timed out" : err.message));
  } finally {
    clearTimeout(timer);
  }
  if (res.status >= 300 && res.status < 400) throw new Error(url + " redirected; use the URL it points at");
  if (!res.ok) throw new Error(url + " answered HTTP " + res.status);
  let body;
  try {
    body = await res.json();
  } catch (_) {
    throw new Error(url + " did not return JSON");
  }
  const list = Array.isArray(body) ? body : Array.isArray(body.data) ? body.data : Array.isArray(body.models) ? body.models : null;
  if (!list) throw new Error(url + " did not return a model list");
  const models = [];
  const seen = /* @__PURE__ */ new Set();
  for (const entry of list) {
    const info3 = listingModelInfo(entry);
    if (!info3 || seen.has(info3.model_id)) continue;
    seen.add(info3.model_id);
    models.push(info3);
  }
  return models;
}
__name(discoverModelInfo, "discoverModelInfo");
function clampInt(v, lo, hi) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(lo, Math.min(hi, n));
}
__name(clampInt, "clampInt");
function clampNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
__name(clampNum, "clampNum");
function rateLimit(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(1e6, n);
}
__name(rateLimit, "rateLimit");

// src/probe.js
var PROBE_TIMEOUT_MS = 15e3;
function sendPing(provider, apiKey, modelId, signal) {
  const body = { model: modelId, messages: [{ role: "user", content: "ping" }], max_tokens: 1, stream: false };
  if (provider.api === "anthropic") {
    return callUpstream2({ baseUrl: provider.base_url, apiKey, body: toAnthropicRequest(body, modelId), signal });
  }
  return callUpstream({ baseUrl: provider.base_url, apiKey, body, signal });
}
__name(sendPing, "sendPing");
function dueProviders(nowMs = Date.now()) {
  return snapshot().filter((h) => h.circuit === CIRCUIT.OPEN || h.circuit === CIRCUIT.HALF_OPEN).map((h) => h.provider_id).filter((id8) => circuitAllows(id8, nowMs));
}
__name(dueProviders, "dueProviders");
async function probeOpenCircuits(store) {
  const results = [];
  const due = dueProviders();
  if (!due.length) return results;
  const cfg = await probeConfig(store);
  if (!cfg) return results;
  const keyRows = await listProviderKeys(store).catch(() => []);
  const keys = applyKeyPools(keyRows);
  for (const providerId of due) {
    const provider = cfg.providers.find((p) => p.provider_id === providerId);
    if (!provider) continue;
    const pool = keys.get(providerId) || [];
    if (!pool.length && !provider.keyless) {
      results.push({ provider_id: providerId, skipped: "no key" });
      continue;
    }
    const model = pickProbeModel(provider);
    if (!model) {
      results.push({ provider_id: providerId, skipped: "no model" });
      continue;
    }
    const picked = pickKey(providerId, pool);
    if (picked.none) {
      results.push({ provider_id: providerId, skipped: "every key switched off" });
      continue;
    }
    if (!claimAttempt(providerId)) {
      results.push({ provider_id: providerId, skipped: "probe in flight" });
      continue;
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
    const started = Date.now();
    try {
      const res = await sendPing(provider, picked.value, model.model_id, ac.signal);
      const kind = classify(res.status);
      try {
        await res.text();
      } catch (_) {
      }
      if (kind === VERDICT.OK) {
        recordSuccess(providerId, picked.index, { modelId: model.model_id, latencyMs: Date.now() - started });
        results.push({ provider_id: providerId, model_id: model.model_id, ok: true, status: res.status });
      } else {
        recordFailure(providerId, picked.index, kind, "probe: HTTP " + res.status, { modelId: model.model_id });
        results.push({ provider_id: providerId, model_id: model.model_id, ok: false, status: res.status, kind });
      }
    } catch (err) {
      recordFailure(providerId, picked.index, "transport", "probe: " + (err && err.message), { modelId: model.model_id });
      results.push({ provider_id: providerId, model_id: model.model_id, ok: false, kind: "transport" });
    } finally {
      clearTimeout(timer);
    }
  }
  return results;
}
__name(probeOpenCircuits, "probeOpenCircuits");
function pickProbeModel(provider) {
  const providerId = provider.provider_id;
  const tierRank = /* @__PURE__ */ __name((m) => {
    const at = TIERS.indexOf(tierOf(m));
    return at === -1 ? TIERS.length : at;
  }, "tierRank");
  return provider.models.slice().sort((a, b) => modelAllows(providerId, b.model_id) - modelAllows(providerId, a.model_id) || (b.free ? 1 : 0) - (a.free ? 1 : 0) || tierRank(a) - tierRank(b) || (b.recommended ? 1 : 0) - (a.recommended ? 1 : 0) || (a.context_window || 0) - (b.context_window || 0) || String(a.model_id).localeCompare(String(b.model_id)))[0] || null;
}
__name(pickProbeModel, "pickProbeModel");
function cheapestModel(provider) {
  const providerId = provider.provider_id;
  return provider.models.slice().sort((a, b) => modelAllows(providerId, b.model_id) - modelAllows(providerId, a.model_id) || (b.free ? 1 : 0) - (a.free ? 1 : 0) || (a.context_window || 0) - (b.context_window || 0))[0];
}
__name(cheapestModel, "cheapestModel");
var SIDELINED_RECHECKS_PER_RUN = 5;
var SIDELINED_LOOKAHEAD_MS = 5 * 60 * 1e3;
function dueSidelinedPairs(nowMs = Date.now(), lookaheadMs = SIDELINED_LOOKAHEAD_MS) {
  const due = [];
  for (const s of snapshot()) {
    if (s.circuit === CIRCUIT.OPEN || s.circuit === CIRCUIT.HALF_OPEN) continue;
    for (const m of s.models || []) {
      if ((m.fail_count | 0) < 2) continue;
      if (m.cooldown_until && Date.parse(m.cooldown_until) > nowMs + lookaheadMs) continue;
      due.push({ provider_id: s.provider_id, model_id: m.model_id });
    }
  }
  return due;
}
__name(dueSidelinedPairs, "dueSidelinedPairs");
async function recheckSidelinedPairs(store, { nowMs = Date.now() } = {}) {
  const results = [];
  const due = dueSidelinedPairs(nowMs);
  if (!due.length) return results;
  const cfg = await probeConfig(store);
  if (!cfg) return results;
  const keyRows = await listProviderKeys(store).catch(() => []);
  const pools = applyKeyPools(keyRows);
  for (const item of due.slice(0, SIDELINED_RECHECKS_PER_RUN)) {
    const providerId = item.provider_id;
    const provider = cfg.providers.find((p) => p.provider_id === providerId);
    const model = provider && (provider.models || []).find((m) => m.model_id === item.model_id);
    if (!provider || !model) {
      results.push(Object.assign({}, item, { skipped: "not in catalog" }));
      continue;
    }
    const pool = pools.get(providerId) || [];
    if (!pool.length && !provider.keyless) {
      results.push(Object.assign({}, item, { skipped: "no key" }));
      continue;
    }
    const picked = pickKey(providerId, pool);
    if (picked.none) {
      results.push(Object.assign({}, item, { skipped: "every key switched off" }));
      continue;
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
    const started = Date.now();
    let kind = "transport";
    let status = 0;
    try {
      const res = await sendPing(provider, picked.value, item.model_id, ac.signal);
      status = res.status;
      kind = classify(res.status);
      try {
        await res.text();
      } catch (_) {
      }
    } catch (_) {
      kind = "transport";
    } finally {
      clearTimeout(timer);
    }
    if (kind === VERDICT.OK) {
      recordSuccess(providerId, picked.index, { modelId: item.model_id, latencyMs: Date.now() - started });
      results.push(Object.assign({}, item, { ok: true, status, unbenched: true }));
      continue;
    }
    if (kind === "transport") {
      results.push(Object.assign({}, item, { ok: false, kind }));
      continue;
    }
    recordFailure(providerId, picked.index, kind, "pair probe: HTTP " + status, { modelId: item.model_id, status, nowMs: Date.now() });
    results.push(Object.assign({}, item, { ok: false, kind, status, still_benched: true }));
  }
  return results;
}
__name(recheckSidelinedPairs, "recheckSidelinedPairs");
var RECHECK_BACKOFF_MS = [1, 2, 4, 8, 16, 24].map((h) => h * 60 * 60 * 1e3);
var RECHECKS_PER_RUN = 5;
function nextRecheckAt(tries, nowMs = Date.now()) {
  const step = RECHECK_BACKOFF_MS[Math.min(Math.max(tries | 0, 0), RECHECK_BACKOFF_MS.length - 1)];
  return new Date(nowMs + step).toISOString();
}
__name(nextRecheckAt, "nextRecheckAt");
function dueSwitchedOffKeys(keyRows, nowMs = Date.now()) {
  const due = [];
  for (const row of keyRows || []) {
    (row.meta || []).forEach((m, i) => {
      if (!m || !m.off || !m.auto) return;
      if (m.retry_at && Date.parse(m.retry_at) > nowMs) return;
      due.push({ row, index: i, meta: m });
    });
  }
  return due;
}
__name(dueSwitchedOffKeys, "dueSwitchedOffKeys");
async function recheckSwitchedOffKeys(store, { nowMs = Date.now() } = {}) {
  const results = [];
  const keyRows = await listProviderKeys(store).catch(() => []);
  const due = dueSwitchedOffKeys(keyRows, nowMs);
  if (!due.length) return results;
  const cfg = await probeConfig(store);
  if (!cfg) return results;
  applyKeyPools(keyRows);
  for (const { row, index, meta } of due.slice(0, RECHECKS_PER_RUN)) {
    const providerId = row.provider_id;
    const provider = cfg.providers.find((p) => p.provider_id === providerId);
    if (!provider) {
      results.push({ provider_id: providerId, key_index: index, skipped: "provider not in catalog" });
      continue;
    }
    const model = cheapestModel(provider);
    if (!model) {
      results.push({ provider_id: providerId, key_index: index, skipped: "no model" });
      continue;
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
    const started = Date.now();
    let kind = "transport";
    let status = 0;
    try {
      const res = await sendPing(provider, row.keys[index], model.model_id, ac.signal);
      status = res.status;
      kind = classify(res.status);
      try {
        await res.text();
      } catch (_) {
      }
    } catch (_) {
      kind = "transport";
    } finally {
      clearTimeout(timer);
    }
    if (kind === VERDICT.BAD_KEY) {
      const tries = (meta.tries | 0) + 1;
      const retryAt = nextRecheckAt(tries, nowMs);
      await setKeyFlags(store, providerId, [{ index, off: true, why: meta.why, auto: true, tries, retry_at: retryAt }]).catch(() => {
      });
      results.push({ provider_id: providerId, key_index: index, ok: false, status, still_off: true, tries, next_check: retryAt });
      continue;
    }
    if (kind === "transport" || kind === VERDICT.SERVER || kind === VERDICT.TRANSIENT) {
      const retryAt = nextRecheckAt(0, nowMs);
      await setKeyFlags(store, providerId, [{ index, off: true, why: meta.why, auto: true, tries: meta.tries | 0, retry_at: retryAt }]).catch(() => {
      });
      results.push({ provider_id: providerId, key_index: index, ok: false, status, kind, still_off: true, next_check: retryAt });
      continue;
    }
    await setKeyFlags(store, providerId, [{ index, off: false }]).catch(() => {
    });
    setKeyDisabled(providerId, index, false);
    if (kind === VERDICT.OK) recordSuccess(providerId, index, { modelId: model.model_id, latencyMs: Date.now() - started });
    results.push({ provider_id: providerId, key_index: index, ok: true, status, switched_on: true });
  }
  return results;
}
__name(recheckSwitchedOffKeys, "recheckSwitchedOffKeys");
async function probeConfig(store) {
  const cfg = await loadConfig(store).catch(() => null);
  if (!cfg) return null;
  const settings = await getSettings(store).catch(() => ({}));
  const merged = withCustomProviders(cfg, settings);
  merged.providers = merged.providers.filter((p) => p.api !== "kiro" && p.api !== "qoder");
  return merged;
}
__name(probeConfig, "probeConfig");

// src/lib/dedup.js
var TTL_MS = 8e3;
var MAX_ENTRIES = 200;
var cache2 = /* @__PURE__ */ new Map();
async function dedupKey(apiKeyId, bodyText) {
  const data = new TextEncoder().encode(apiKeyId + " " + bodyText);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(dedupKey, "dedupKey");
function getCached(key, nowMs = Date.now()) {
  const hit = cache2.get(key);
  if (!hit) return null;
  if (nowMs - hit.at > TTL_MS) {
    cache2.delete(key);
    return null;
  }
  return hit;
}
__name(getCached, "getCached");
function putCached(key, status, body, nowMs = Date.now()) {
  if (cache2.size >= MAX_ENTRIES) {
    const oldest = cache2.keys().next().value;
    if (oldest !== void 0) cache2.delete(oldest);
  }
  cache2.set(key, { at: nowMs, status, body });
}
__name(putCached, "putCached");

// src/lib/cost.js
function usageOf(usage) {
  if (!usage || typeof usage !== "object") return null;
  const prompt = Number(usage.prompt_tokens != null ? usage.prompt_tokens : usage.input_tokens) || 0;
  const completion = Number(usage.completion_tokens != null ? usage.completion_tokens : usage.output_tokens) || 0;
  if (!prompt && !completion) return null;
  return { prompt_tokens: prompt, completion_tokens: completion };
}
__name(usageOf, "usageOf");
function priceUsage(usage, model) {
  const u = usageOf(usage);
  if (!u) return null;
  const inPrice = Number(model && model.input_price) || 0;
  const outPrice = Number(model && model.output_price) || 0;
  const list = (u.prompt_tokens * inPrice + u.completion_tokens * outPrice) / 1e6;
  const listRounded = round(list);
  return {
    prompt_tokens: u.prompt_tokens,
    completion_tokens: u.completion_tokens,
    list_usd: listRounded,
    cost_usd: model && model.free ? 0 : listRounded
  };
}
__name(priceUsage, "priceUsage");
function round(n) {
  return Math.round(n * 1e6) / 1e6;
}
__name(round, "round");

// src/known.json
var known_default = { generated_at: "2026-12-13T03:56:33.058Z", source: "https://tiermux.mainulislam3057.workers.dev/catalog", providers: { agnes: { name: "Agnes", api: "https://apihub.agnes-ai.com/v1", models: { "agnes-2.0-flash": { n: "Agnes 2.0 Flash", i: 0.03, o: 0.15, c: 256e3, v: 1, t: 1, r: 1 }, "agnes-2.5-flash": { n: "Agnes 2.5 Flash", i: 0.03, o: 0.15, c: 524288, v: 1, t: 1, r: 1 } } }, aihubmix: { name: "AIHubMix", api: "https://aihubmix.com/v1", models: { "coding-glm-5.3-free": { n: "Coding GLM 5.3", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "dots-3-note-preview-free": { n: "Dots3 Note Preview", i: 0, o: 0, c: 524288, v: 1, t: 1, r: 1 }, "nemotron-3.5-lightning-free": { n: "Nemotron 3.5 Lightning", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "coding-glm-5.2-free": { n: "Coding GLM 5.2", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "coding-kimi-k3-free": { n: "Coding Kimi K3", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "nemotron-3-nano-omni-30b-a3b-reasoning-free": { n: "Nemotron 3 Nano Omni 30B A3B Reasoning", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "nemotron-3-ultra-550b-a55b-free": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "north-mini-code-free": { n: "North Mini Code", i: 0, o: 0, c: 256e3, t: 1, r: 1 }, "gemma-4-31b-it-free": { n: "Gemma 4 31B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "gemma-4-26b-a4b-it-free": { n: "Gemma 4 26B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "coding-minimax-m3-free": { n: "Coding MiniMax M3", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "coding-glm-5.1-free": { n: "Coding GLM 5.1", i: 0, o: 0, c: 2e5, t: 1, r: 1 }, "coding-minimax-m2.7-free": { n: "Coding MiniMax M2.7", i: 0, o: 0, c: 204800, t: 1, r: 1 }, "coding-glm-5-free": { n: "Coding GLM 5", i: 0, o: 0, c: 2e5, t: 1, r: 1 }, "coding-glm-5-turbo-free": { n: "Coding GLM 5 Turbo", i: 0, o: 0, c: 204800, t: 1, r: 1 }, "coding-minimax-m2.5-free": { n: "Coding MiniMax M2.5", i: 0, o: 0, c: 204800, t: 1, r: 1 }, "glm-4.7-flash-free": { n: "GLM 4.7 Flash", i: 0, o: 0, c: 2e5, t: 1, r: 1 }, "coding-glm-4.7-free": { n: "Coding GLM 4.7", i: 0, o: 0, c: 2e5, t: 1, r: 1 }, "k2.6-code-preview-free": { n: "K2.6 Code Preview", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen3.6-plus-preview-free": { n: "Qwen3.6 Plus Preview", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "coding-minimax-m2.1-free": { n: "Coding MiniMax M2.1", i: 0, o: 0, c: 204800, t: 1, r: 1 }, "kimi-for-coding-free": { n: "Kimi For Coding", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "coding-glm-4.6-free": { n: "Coding GLM 4.6", i: 0, o: 0, c: 2e5, t: 1, r: 1 }, "coding-minimax-m2-free": { n: "Coding MiniMax M2", i: 0, o: 0, c: 204800, t: 1, r: 1 }, "mimo-v2-flash-free": { n: "MiMo V2 Flash", i: 0, o: 0, c: 256e3, t: 1, r: 1 }, "agents-a1-free": { n: "Agents A1", i: 0, o: 0, c: 262144, v: 1, t: 1 }, "intern-s2-free": { n: "Intern S2 Preview", i: 0, o: 0, c: 262144, v: 1, t: 1 }, "xiaomi-mimo-v2.6-pro-free": { n: "Xiaomi Mimo V2.6 Pro Free", i: 0.435, o: 0.87, c: 1048576, v: 1, t: 1, r: 1 }, "xiaomi-mimo-v2.6-flash-free": { n: "Xiaomi Mimo V2.6 Flash Free", i: 0.155, o: 0.31, c: 1048576, v: 1, t: 1, r: 1 }, "coding-glm-5.3-flash-free": { n: "Coding GLM 5.3 Flash Free", i: 0.15, o: 0.5, c: 1e6, v: 1, t: 1, r: 1 }, "flint-v1.0-free": { n: "Flint V1.0", i: 0, o: 0, c: 262144, t: 1 }, "nemotron-3.5-super-vl-free": { n: "Nemotron 3.5 Super VL", i: 0.1, o: 0.4, c: 1e6, v: 1, t: 1, r: 1 }, "ernie-5.5-flash-preview-free": { n: "ERNIE 5.5 Flash Preview", i: 0.28, o: 1.13, c: 1024e3, t: 1 }, "particle-1-free": { n: "Particle-1", i: 0.05, o: 0.5, c: 1048576, t: 1 }, "coding-glm-5.4-free": { n: "Coding GLM 5.4 Free", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "flint-v1.1-free": { n: "Flint V1.1 Free", i: 0, o: 0 }, "flint-latest-free": { n: "Recursive: Flint Latest (free)", i: 0, o: 0, c: 262144 } } }, aionlabs: { name: "Aion Labs", api: "https://api.aionlabs.ai/v1", models: { "aion-labs/aion-2.0": { n: "Aion 2.0", i: 0.8, o: 1.6, c: 131072, t: 1, r: 1 }, "aion-labs/aion-3.0": { n: "Aion 3.0", i: 3, o: 6, c: 131072, t: 1, r: 1 }, "aion-labs/aion-3.0-mini": { n: "Aion 3.0 Mini", i: 0.7, o: 1.4, c: 131072, t: 1, r: 1 }, "aion-labs/aion-rp-llama-3.1-8b": { n: "Aion-RP 1.0 (8B)", i: 0.8, o: 1.6, c: 32768, t: 1 } } }, airforce: { name: "Api.Airforce", api: "https://api.airforce/v1", models: { "mistral-code-latest": { n: "Mistral Code Latest", i: 0.2, o: 0.2, c: 256e3, t: 1 }, "voxtral-small-latest": { n: "Voxtral Small Latest", i: 0.2, o: 0.2, c: 32e3, v: 1, t: 1 }, "open-mistral-nemo": { n: "Mistral Nemo", i: 0.2, o: 0.2, c: 128e3, t: 1 }, "ministral-14b-2512": { n: "Ministral 3 14B 2512", i: 0.2, o: 0.2, c: 256e3, v: 1, t: 1 }, "mistral-large-2512": { n: "Mistral Large 3", i: 0.2, o: 0.2, c: 256e3, v: 1, t: 1 }, "voxtral-small-2507": { n: "Voxtral Small 2507", i: 0.2, o: 0.2, c: 32e3, v: 1, t: 1 }, "ministral-14b-latest": { n: "Ministral 3 14B", i: 0.2, o: 0.2, c: 256e3, v: 1, t: 1 }, "gpt-oss-20b": { n: "GPT-OSS 20B", i: 0.07, o: 0.21, c: 131072, t: 1, r: 1 }, "ministral-8b-latest": { n: "Ministral 3 8B", i: 0.16, o: 0.16, c: 256e3, v: 1, t: 1 }, "open-mistral-nemo-2407": { n: "Mistral Nemo (12B)", i: 0.2, o: 0.2, c: 128e3, t: 1 }, "ministral-8b-2512": { n: "Ministral 3 8B", i: 0.16, o: 0.16, c: 256e3, v: 1, t: 1 }, "kimi-k2.7-code": { n: "Kimi K2.7 Code", i: 0.58, o: 2.4, c: 262144, v: 1, t: 1, r: 1 }, "codestral-latest": { n: "Codestral Latest", i: 0.2, o: 0.2, c: 32e3, t: 1 }, "codestral-2508": { n: "Codestral", i: 0.2, o: 0.2, c: 256e3, t: 1 }, "mistral-large-latest": { n: "Mistral Large Latest", i: 0.2, o: 0.2, c: 256e3, v: 1, t: 1 } } }, amd: { name: "AMD Developer Cloud", api: "https://cloud.amd.com/api/v1", models: { "deepseek-v4.1-flash": { n: "DeepSeek V4.1 Flash", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "deepseek-v4-flash-0731": { n: "DeepSeek V4 Flash 0731", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "qwen3.8-27b": { n: "Qwen3.8 27B", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "qwen3.8-flash-next": { n: "Qwen3.8 Flash Next", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "glm-5.3-flash": { n: "GLM 5.3 Flash", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "mimo-v2.6-flash": { n: "MiMo V2.6 Flash", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "gemma-4-31b-it": { n: "Gemma 4 31B", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "minicpm-v-4.7-35b-a3b": { n: "MiniCPM-V 4.7 35B-A3B", i: 0, o: 0, c: 256e3, v: 1, t: 1 }, "minicpm-v-4.7-1b": { n: "MiniCPM-V 4.7 1B", i: 0, o: 0, c: 256e3, v: 1, t: 1 }, "minicpm5-2b": { n: "MiniCPM5 2B", i: 0, o: 0, c: 128e3, t: 1 } } }, bazaarlink: { name: "BazaarLink", api: "https://api.bazaarlink.ai/v1", models: { "qwen/qwen3.7-flash:free": { n: "Qwen3.7 Flash", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "deepseek/deepseek-v4-flash-0731free:free": { n: "DeepSeek V4 Flash 0731", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "auto:free": { n: "Auto Router", i: 0, o: 0, c: 2e6, t: 1 }, "nemotron-3.5-lightning-free": { n: "Nemotron 3.5 Lightning", i: 0.07, o: 0.2, c: 1e6, t: 1, r: 1 }, "glyph-cluster": { n: "Glyph Cluster", i: 0, o: 0, c: 256e3, t: 1 }, "nvidia/nemotron-3.5-lightning-free:free": { n: "Nemotron 3.5 Lightning", i: 0.07, o: 0.2, c: 1e6, t: 1, r: 1 }, "stealth/glyph-cluster:free": { n: "Glyph Cluster", i: 0, o: 0, c: 256e3, t: 1 }, "deepseek/deepseek-flash-free:free": { n: "DeepSeek Flash Free (free)", i: 0.02, o: 0.2, c: 1048576 }, "beam-contributor": { n: "Beam Contributor", i: 0, o: 0, c: 1048576 }, "reflection/beam-contributor:free": { n: "Beam Contributor (free)", i: 0, o: 0, c: 1048576 } } }, cerebras: { name: "Cerebras", api: "https://api.cerebras.ai/v1", models: { "gpt-oss-120b": { n: "GPT-OSS 120B", i: 0.35, o: 0.75, c: 131072, t: 1, r: 1 }, "gemma-4-31b": { n: "Gemma 4 31B", i: 0.99, o: 1.49, c: 131072, v: 1, t: 1, r: 1 } } }, chatanywhere: { name: "ChatAnywhere", api: "https://api.chatanywhere.org/v1", models: { "gpt-3.5-turbo": { n: "GPT-3.5 Turbo", i: 0.5, o: 1.5, c: 16385, t: 1 }, "gpt-4o": { n: "GPT-4o", i: 2.5, o: 10, c: 128e3, v: 1, t: 1 }, "gpt-4o-mini": { n: "GPT-4o Mini", i: 0.15, o: 0.6, c: 128e3, v: 1, t: 1 }, "gpt-4.1": { n: "GPT-4.1", i: 2, o: 8, c: 1047576, v: 1, t: 1 }, "gpt-4.1-mini": { n: "GPT-4.1 Mini", i: 0.4, o: 1.6, c: 1047576, v: 1, t: 1 }, "gpt-4.1-nano": { n: "GPT-4.1 Nano", i: 0.1, o: 0.4, c: 1047576, v: 1, t: 1 }, "gpt-5": { n: "GPT-5", i: 1.25, o: 10, c: 4e5, v: 1, t: 1, r: 1 }, "gpt-5-mini": { n: "GPT-5 Mini", i: 0.25, o: 2, c: 4e5, v: 1, t: 1, r: 1 }, "gpt-5-nano": { n: "GPT-5 Nano", i: 0.05, o: 0.4, c: 4e5, v: 1, t: 1, r: 1 }, "deepseek-v3.2": { n: "DeepSeek V3.2 Preview", i: 0.17, o: 0.25, c: 128e3, t: 1, r: 1 }, "deepseek-v4-flash": { n: "DeepSeek V4 Flash", i: 0.17, o: 0.5, c: 128e3, t: 1, r: 1 }, "deepseek-v4-pro": { n: "DeepSeek V4 Pro", i: 0.63, o: 1.88, c: 128e3, t: 1, r: 1 }, "deepseek-r1": { n: "DeepSeek R1", i: 0.55, o: 2.19, c: 128e3, t: 1, r: 1 }, "gpt-5.4-mini": { n: "GPT-5.4 Mini", i: 0.75, o: 4.5, c: 4e5, v: 1, t: 1, r: 1 }, "gpt-5.4-nano": { n: "GPT-5.4 Nano", i: 0.2, o: 1.25, c: 4e5, v: 1, t: 1, r: 1 } } }, cloudflare: { name: "Cloudflare", api: "https://api.cloudflare.com/client/v4/accounts/<id>/ai/v1", models: { "@cf/qwen/qwen2.5-coder-32b-instruct": { n: "Qwen2.5 Coder 32B Instruct", i: 0.66, o: 1, c: 32768, t: 1 }, "@cf/zai-org/glm-5.2": { n: "GLM 5.2", i: 1.4, o: 4.4, c: 262144, t: 1, r: 1 }, "@cf/moonshotai/kimi-k2.7-code": { n: "Kimi K2.7 Code", i: 0.95, o: 4, c: 262144, v: 1, t: 1, r: 1 }, "@cf/openai/gpt-oss-120b": { n: "GPT-OSS 120B", i: 0.35, o: 0.75, c: 131072, t: 1, r: 1 }, "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b": { n: "DeepSeek R1 Distill Qwen 32B", i: 0.497, o: 4.881, c: 8e4, t: 1, r: 1 }, "@cf/moonshotai/kimi-k2.6": { n: "Kimi K2.6", i: 0.95, o: 4, c: 262144, v: 1, t: 1, r: 1 }, "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { n: "Llama 3.3 70B Instruct FP8 Fast", i: 0.293, o: 2.253, c: 24e3, t: 1 }, "@cf/qwen/qwen3-30b-a3b-fp8": { n: "Qwen3 30B A3B FP8", i: 0.051, o: 0.335, c: 32768, t: 1, r: 1 } } }, cohere: { name: "Cohere", api: "https://api.cohere.ai/compatibility/v1", models: { "command-a-plus-05-2026": { n: "Command A+ 218B", i: 2.5, o: 10, c: 128e3, v: 1, t: 1, r: 1 }, "command-a-03-2025": { n: "Command A 111B", i: 2.5, o: 10, c: 256e3, t: 1 }, "command-a-vision-07-2025": { n: "Command A Vision", i: 2.5, o: 10, c: 128e3, v: 1, t: 1 }, "command-a-reasoning-08-2025": { n: "Command A Reasoning", i: 2.5, o: 10, c: 256e3, t: 1, r: 1 }, "c4ai-aya-vision-32b": { n: "C4ai Aya Vision 32B", i: 0, o: 0, c: 16e3, v: 1, t: 1 }, "command-r7b-arabic-02-2025": { n: "Command R7b Arabic 02 2025", i: 0, o: 0, c: 128e3, t: 1 }, "north-mini-code-1.0": { n: "North Mini Code 1 0", i: 0, o: 0, c: 256e3, t: 1, r: 1 } } }, dreamprompting: { name: "DreamPrompting", api: "https://dreamprompting.com/api/v1", models: { "cloudflare/@cf/meta/llama-3.3-70b-instruct-fp8-fast": { n: "Llama 3.3 70B Instruct FP8 Fast", i: 0, o: 0, c: 24e3, t: 1 }, "cloudflare/@cf/openai/gpt-oss-120b": { n: "GPT-OSS 120B", i: 0, o: 0, c: 128e3, t: 1, r: 1 }, auto: { n: "Auto Router", i: 0, o: 0, c: 287e3, v: 1, t: 1 }, "openrouter/nvidia/nemotron-3-ultra-550b-a55b:free": { n: "Nemotron 3 Ultra 550B", i: 0.65, o: 3.25, c: 512288, t: 1 }, "openrouter/nvidia/nemotron-3.5-lightning:free": { n: "Nemotron 3.5 Lightning", i: 0.07, o: 0.2, c: 262144, t: 1 } } }, experientiallabs: { name: "Experiential Labs", api: "https://api.experientiallabs.ai/v1", models: { "jev-latest": { n: "Jev", i: 0.042, o: 0, c: 32e3, t: 1, r: 1 }, "gpt-6-luna": { n: "GPT-6 Luna", i: 0.1, o: 0.5, c: 105e4, v: 1, t: 1, r: 1 }, clef: { n: "Clef 27B", i: 0, o: 0, c: 131072, t: 1 }, "gpt-6-luna-decisions": { n: "GPT-6 Luna Decisions", i: 0, o: 0, c: 922e3, v: 1, t: 1 }, "deepseek-v4.1-flash-1017": { n: "DeepSeek V4.1 Flash 1017", i: 0.15, o: 0.6, c: 1048576, v: 1, t: 1, r: 1 } } }, freeinference: { name: "FreeInference", api: "https://freeinference.org/v1", models: { "glm-5.3-flash": { n: "GLM 5.3 Flash", i: 0.3, o: 1, c: 1e6, v: 1, t: 1, r: 1 }, "minimax-m3": { n: "MiniMax M3", i: 0.5, o: 2, c: 1048576, v: 1, t: 1, r: 1 }, "qwen3.6-35b": { n: "Qwen3.6 35B (high speed)", i: 0.08, o: 0.28, c: 262144, v: 1, t: 1 }, "deepseek-v4-flash": { n: "DeepSeek V4 Flash", i: 0.44, o: 1.32, c: 1e6, t: 1, r: 1 }, "glm-5.3": { n: "GLM 5.3", i: 2.8, o: 8.8, c: 1e6, t: 1, r: 1 }, "deepseek-v4.1-flash": { n: "DeepSeek V4.1 Flash", i: 0.6, o: 2.4, c: 1e6, v: 1, t: 1, r: 1 }, "minimax-m3.1-flash": { n: "MiniMax M3.1 Flash", i: 0.2, o: 0.8, c: 1e6, v: 1, t: 1, r: 1 } } }, google: { name: "Google", api: "https://generativelanguage.googleapis.com/v1beta", models: { "gemini-2.5-flash": { n: "Gemini 2.5 Flash", i: 0.3, o: 2.5, c: 1e6, v: 1, t: 1, r: 1 }, "gemini-3.1-flash-lite": { n: "Gemini 3.1 Flash-Lite", i: 0.25, o: 1.5, c: 1e6, v: 1, t: 1, r: 1 }, "gemma-4-31b-it": { n: "Gemma 4 31B", i: 0.1, o: 0.34, c: 262e3, v: 1, t: 1, r: 1 }, "gemma-4-26b-a4b-it": { n: "Gemma 4 26B", i: 0.1, o: 0.3, c: 256e3, v: 1, t: 1, r: 1 }, "gemini-3.5-flash-lite": { n: "Gemini 3.5 Flash Lite", i: 0.3, o: 2.5, c: 1048576, v: 1, t: 1, r: 1 }, "gemini-3.6-flash": { n: "Gemini 3.6 Flash", i: 0.75, o: 3.75, c: 1e6, v: 1, t: 1, r: 1 }, "gemini-3.8-flash": { n: "Gemini 3.8 Flash", i: 0.825, o: 4.125, c: 1048576, v: 1, t: 1, r: 1 }, "gemini-nano-banana-2.1": { n: "Nano Banana 2.1", i: 1.5, o: 7.5, c: 65536, v: 1, t: 1 }, "gemini-omni-1.2-flash": { n: "Gemini Omni 1.2 Flash", i: 1.5, o: 9, c: 131072, v: 1, t: 1 }, "gemini-4-carbon": { n: "Gemini 4 Carbon", i: 2, o: 10, c: 1048576, v: 1, t: 1 }, "gemini-4-hydrogen": { n: "Gemini 4 Hydrogen", i: 1.5, o: 7.5, c: 1048576, v: 1, t: 1 }, "gemini-4-neon": { n: "Gemini 4 Neon", i: 3, o: 15, c: 1048576, v: 1, t: 1 }, "genie-4": { n: "Genie 4", i: 0, o: 0, c: 32768, t: 1 }, "gemini-4-live": { n: "Gemini 4 Live", i: 0, o: 0 } } }, groq: { name: "Groq", api: "https://api.groq.com/openai/v1", models: { "openai/gpt-oss-120b": { n: "GPT-OSS 120B", i: 0.33, o: 0.71, c: 131072, t: 1, r: 1 }, "openai/gpt-oss-20b": { n: "GPT-OSS 20B", i: 0.17, o: 0.36, c: 131072, t: 1, r: 1 }, "allam-2-7b": { n: "ALLaM-2-7b", i: 0, o: 0, c: 4096, t: 1 }, "qwen/qwen3.8-27b": { n: "Qwen/Qwen3.8-27B", i: 0.8, o: 4, c: 131072, v: 1, t: 1, r: 1 } } }, inferx: { name: "InferX", api: "https://model.inferx.net/endpoints/v1", models: { "qwen3.6-35b-a3b-fp8": { n: "Qwen3.6 35B A3B FP8", i: 0, o: 0, c: 255900, t: 1, r: 1 }, "deepseek-v4-flash": { n: "DeepSeek V4 Flash", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "ornith-1.0-35b-fp8": { n: "Ornith 1.0 35B FP8", i: 0, o: 0, c: 255900, t: 1 }, "qwen3.6-27b-fp8": { n: "Qwen3.6 27B FP8", i: 0, o: 0, c: 256e3, t: 1, r: 1 }, "mimo-v25": { n: "MiMo V2.5", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "qwen3-coder-next-fp8": { n: "Qwen3 Coder Next FP8", i: 0, o: 0, c: 250100, t: 1, r: 1 }, "agents-a1": { n: "Agents A1", i: 0, o: 0, c: 255900, t: 1 }, "devstral-2-123b-instruct-2512-int4-autoround": { n: "Devstral Small 2 123B (int4)", i: 0, o: 0, c: 125e3, t: 1 }, "gemma-4-31b-it-fp8": { n: "Gemma 4 31B IT FP8", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 } } }, kenari: { name: "Kenari", api: "https://kenari.id/v1", models: { "glm-4-7-flash:free": { n: "GLM 4.7 Flash", i: 0.6, o: 2.4, c: 2e5, t: 1, r: 1 }, "nemotron-3-5-lightning:free": { n: "Nemotron 3.5 Lightning", i: 0.6, o: 2.4, c: 1e6, t: 1, r: 1 }, "laguna-xs-2-1:free": { n: "Poolside Laguna XS 2.1", i: 0.6, o: 2.4, c: 262144, t: 1, r: 1 }, "nemotron-3-ultra-550b-a55b:free": { n: "Nemotron 3 Ultra 550B", i: 0.65, o: 3.25, c: 1e6, t: 1, r: 1 }, "nemotron-3-5-super-vl:free": { n: "Nemotron 3.5 Super VL", i: 0.1, o: 0.4, c: 1e6, v: 1, t: 1, r: 1 }, "nemotron-3-nano-omni-30b-a3b-reasoning:free": { n: "Nemotron 3 Nano Omni 30B A3B Reasoning", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "glm-4-6v-flash:free": { n: "GLM 4.6V Flash", i: 0.06, o: 0.18, c: 128e3, v: 1, t: 1 }, "lfm-3-1-7b:free": { n: "LFM3 1.7B", i: 0.08, o: 0.2, c: 262144, t: 1, r: 1 } } }, kilo: { name: "Kilo", api: "https://api.kilo.ai/api/gateway/v1", models: { "nvidia/nemotron-3-ultra-550b-a55b:free": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "kilo-auto/free": { n: "OpenRouter Free Models Router", i: 0, o: 0, c: 256e3, t: 1, r: 1 }, "nvidia/nemotron-3.5-lightning:free": { n: "Nemotron 3.5 Lightning", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free": { n: "Nemotron 3 Nano Omni 30B A3B Reasoning", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "openrouter/free": { n: "OpenRouter Free Models Router", i: 0, o: 0, c: 2e5, v: 1, t: 1, r: 1 }, "stealth/glyph-cluster": { n: "Glyph Cluster", i: 0, o: 0, c: 256e3, t: 1, r: 1 }, "nvidia/nemotron-3.5-super-vl:free": { n: "Nemotron 3.5 Super VL", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "scaledown/toolcall:free": { n: "ScaleDown: Toolcall (free)", i: 0, o: 0, c: 1e6, t: 1 }, "recursive/flint-v1.1:free": { n: "Recursive: Flint 1.1 (free)", i: 0, o: 0, c: 262144, t: 1, r: 1 } } }, kimiforcoding: { name: "Kimi For Coding (Moonshot)", api: "https://api.kimi.ai/coding/v1", models: { "kimi-k3.1-pro": { n: "Kimi K3.1 Pro", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "kimi-k3.1-pro-highspeed": { n: "Kimi K3.1 Pro Highspeed", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "kimi-k3": { n: "Kimi K3", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "kimi-k3-256k": { n: "Kimi K3 256K", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "kimi-for-coding": { n: "Kimi For Coding", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "kimi-for-coding-highspeed": { n: "Kimi For Coding HighSpeed", i: 0, o: 0, c: 262144, t: 1, r: 1 } } }, llm7: { name: "Llm7", api: "https://api.llm7.io/v1", models: { "gpt-oss:20b": { n: "GPT-OSS 120B", i: 0.6, o: 2.4, c: 131072, t: 1, r: 1 }, "minimax-m2.7": { n: "MiniMax M2.7", i: 0.3, o: 1.2, c: 205e3, t: 1, r: 1 }, "mistral-Nemo-Instruct-2407": { n: "Mistral Nemo Instruct 2407", i: 0.029, o: 0.03, c: 128e3, t: 1 } } }, llmgateway: { name: "Llmgateway", api: "https://api.llmgateway.io/v1", models: { "claude-haiku-4-5-free": { n: "Claude Haiku 4.5", i: 1, o: 5, c: 2e5, v: 1, t: 1, r: 1 }, "atria-dawn-preview": { n: "Atria Dawn Preview", i: 0, o: 0, c: 262144, t: 1, r: 1 } } }, llmtr: { name: "LLMTR", api: "https://llmtr.com/v1", models: { "nvidia/nemotron-3-ultra-550b-a55b": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "qwen/qwen3.8-27b-free": { n: "Qwen3.8 27B", i: 0, o: 0, c: 131042, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3.5-super-vl-free": { n: "Nemotron 3.5 Super VL", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "parallel/parallel-free": { n: "Parallel (\xDCcretsiz)", i: 0, o: 0, c: 2e4, t: 1, r: 1 }, "parallel/search-free": { n: "Parallel Search (\xDCcretsiz)", i: 0, o: 0, c: 32768, t: 1 }, "thinkingmachines/inkling-2-mini-free": { n: "Inkling 2 Mini (\xDCcretsiz)", i: 0.075, o: 0.3, c: 65536, v: 1, t: 1, r: 1 }, "sandbase/deepseek-v4.1-flash-sandbase-free": { n: "DeepSeek V4.1 Flash (\xDCcretsiz)", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "internlm/sage-s2.1-flash-free": { n: "Sage-S2.1-Flash", i: 0, o: 0, c: 524288, v: 1, t: 1, r: 1 }, "moonshot/kimi-k3.1-pro-free": { n: "Kimi K3.1 Pro (\xDCcretsiz)", i: 0.253, o: 8.8, c: 1048576, v: 1, t: 1, r: 1 } } }, meganova: { name: "MegaNova", api: "https://api.meganova.ai/v1", models: { "meganova-ai/manta-mini-1.0": { n: "Manta-Mini-1.0", i: 0, o: 0, c: 8192, t: 1, r: 1 }, "meganova-ai/manta-flash-1.0": { n: "Manta-Flash-1.0", i: 0, o: 0, c: 16384, t: 1, r: 1 }, "mistralai/Mistral-Small-3.2-24B-Instruct-2506": { n: "Mistral-Small-3.2-24B-Instruct-2506", i: 0, o: 0, c: 8192, v: 1, t: 1, r: 1 }, "TheDrummer/Skyfall-31B-v4.2": { n: "Skyfall-31B-v4.2", i: 0, o: 0, c: 65536, t: 1, r: 1 }, "TheDrummer/Artemis-31B-v1.2": { n: "Artemis-31B-v1.2", i: 0, o: 0, c: 65536, t: 1, r: 1 } } }, mistral: { name: "Mistral", api: "https://api.mistral.ai/v1", models: { "mistral-medium-2604": { n: "Mistral Medium 3.5 (128B)", i: 0.4, o: 2, c: 256e3, v: 1, t: 1, r: 1 }, "mistral-large-2411": { n: "Mistral Large 3", i: 0.5, o: 1.5, c: 256e3, t: 1 }, "pixtral-large-2411": { n: "Pixtral Large", i: 2, o: 6, c: 128e3, v: 1, t: 1 }, "codestral-2501": { n: "Codestral", i: 0.3, o: 0.9, c: 256e3, t: 1 }, "mistral-small-2603": { n: "Mistral Small 4", i: 0.15, o: 0.6, c: 256e3, v: 1, t: 1, r: 1 }, "open-mistral-nemo": { n: "Mistral Nemo", i: 0.02, o: 0.04, c: 128e3, t: 1 } } }, modelscope: { name: "ModelScope", api: "https://api-inference.modelscope.cn/v1", models: { "deepseek-ai/DeepSeek-V4-Flash-0731": { n: "DeepSeek V4 Flash 0731", i: 0.17, o: 0.5, c: 128e3, t: 1, r: 1 }, "deepseek-ai/DeepSeek-V4-Pro": { n: "DeepSeek V4 Pro", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "deepseek-ai/DeepSeek-V4-Pro-0813": { n: "DeepSeek V4 Pro 0813", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "early-access/EA-29B-A4B": { n: "EA 29B A4B", i: 0, o: 0, c: 32768, t: 1 }, "MedAIBase/AntAngelMed": { n: "AntAngelMed", i: 0, o: 0, c: 32768, t: 1, r: 1 }, "meituan-longcat/LongCat-Flash-Lite": { n: "LongCat Flash Lite", i: 0, o: 0, c: 262144, t: 1 }, "MiniMax/MiniMax-M1-80k": { n: "MiniMax M1 80K", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "MiniMax/MiniMax-M3": { n: "MiniMax M3", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "mistralai/Mistral-Large-Instruct-2407": { n: "Mistral Large 3", i: 0, o: 0, c: 256e3, t: 1 }, "opencompass/CompassJudger-1-32B-Instruct": { n: "CompassJudger 1 32B Instruct", i: 0, o: 0, c: 32768, t: 1 }, "OpenGVLab/InternVL3_5-241B-A28B": { n: "InternVL3 5 241B A28B", i: 0, o: 0, c: 40960, v: 1, t: 1 }, "PaddlePaddle/ERNIE-4.5-0.3B-PT": { n: "ERNIE 4.5 0.3B PT", i: 0, o: 0, c: 32768, t: 1 }, "PaddlePaddle/ERNIE-4.5-21B-A3B-PT": { n: "ERNIE 4.5 21B A3B PT", i: 0, o: 0, c: 131072, t: 1 }, "PaddlePaddle/ERNIE-4.5-300B-A47B-PT": { n: "ERNIE 4.5 300B A47B PT", i: 0, o: 0, c: 131072, t: 1 }, "PaddlePaddle/ERNIE-4.5-VL-28B-A3B-PT": { n: "ERNIE 4.5 VL 28B A3B PT", i: 0, o: 0, c: 131072, v: 1, t: 1, r: 1 }, "Qwen/Qwen3-14B": { n: "Qwen3 14B", i: 0, o: 0, c: 40960, t: 1, r: 1 }, "Qwen/Qwen3-235B-A22B": { n: "Qwen3 235B A22B", i: 0, o: 0, c: 40960, t: 1, r: 1 }, "Qwen/Qwen3-235B-A22B-Instruct-2507": { n: "Qwen3 235B A22B Instruct 2507", i: 0, o: 0, c: 262144, t: 1 }, "Qwen/Qwen3-235B-A22B-Thinking-2507": { n: "Qwen3 235B A22B Thinking 2507", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "Qwen/Qwen3-30B-A3B": { n: "Qwen3 30B A3B FP8", i: 0.051, o: 0.335, c: 131072, t: 1, r: 1 }, "Qwen/Qwen3-30B-A3B-Thinking-2507": { n: "Qwen3 30B A3B Thinking 2507", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "Qwen/Qwen3-4B": { n: "Qwen3 4B", i: 0, o: 0, c: 40960, t: 1, r: 1 }, "Qwen/Qwen3-8B": { n: "Qwen3 8B", i: 0, o: 0, c: 40960, t: 1, r: 1 }, "Qwen/Qwen3-Coder-30B-A3B-Instruct": { n: "Qwen3 Coder 30B A3B Instruct", i: 0, o: 0, c: 262144, t: 1 }, "Qwen/Qwen3-Next-80B-A3B-Instruct": { n: "Qwen3 Next 80B A3B Instruct", i: 0, o: 0, c: 262144, t: 1 }, "Qwen/Qwen3-Next-80B-A3B-Thinking": { n: "Qwen3 Next 80B A3B Thinking", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "Qwen/Qwen3-VL-235B-A22B-Instruct": { n: "Qwen3 VL 235B A22B Instruct", i: 0, o: 0, c: 262144, v: 1, t: 1 }, "Qwen/Qwen3-VL-8B-Instruct": { n: "Qwen3 VL 8B Instruct", i: 0, o: 0, c: 262144, v: 1, t: 1 }, "Qwen/Qwen3-VL-8B-Thinking": { n: "Qwen3 VL 8B Thinking", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "Qwen/Qwen3.5-122B-A10B": { n: "Qwen3.5 122B A10B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "Qwen/Qwen3.5-27B": { n: "Qwen3.5 27B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "Qwen/Qwen3.5-35B-A3B": { n: "Qwen3.5 35B A3B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "Qwen/Qwen3.5-397B-A17B": { n: "Qwen3.5 397B A17B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "Qwen/Qwen3.8-27B": { n: "Qwen3.8 27B", i: 0.33, o: 2.4, c: 262e3, v: 1, t: 1, r: 1 }, "Qwen/Qwen3.8-Flash-Next": { n: "Qwen3.8 Flash Next", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "Shanghai_AI_Laboratory/Intern-S1": { n: "Intern S1", i: 0, o: 0, c: 65536, v: 1, t: 1, r: 1 }, "Shanghai_AI_Laboratory/Intern-S1-mini": { n: "Intern S1 Mini", i: 0, o: 0, c: 65536, v: 1, t: 1, r: 1 }, "Shanghai_AI_Laboratory/Intern-S2-Preview": { n: "Intern S2 Preview", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "stepfun-ai/Step-3.5-Flash": { n: "Step 3.5 Flash", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "stepfun-ai/Step-3.7-Flash": { n: "StepFun Step 3.7 Flash", i: 0.26, o: 1.5, c: 128e3, v: 1, t: 1, r: 1 }, "Tencent-Hunyuan/Hy3": { n: "Hy3", i: 0.13, o: 0.53, c: 256e3, t: 1, r: 1 }, "XGenerationLab/XiYanSQL-QwenCoder-32B-2412": { n: "XiYanSQL QwenCoder 32B 2412", i: 0, o: 0, c: 32768, t: 1 }, "XGenerationLab/XiYanSQL-QwenCoder-32B-2504": { n: "XiYanSQL QwenCoder 32B 2504", i: 0, o: 0, c: 32768, t: 1 }, "ZhipuAI/GLM-4.7-Flash": { n: "GLM 4.7 Flash", i: 0.06, o: 0.4, c: 131072, t: 1, r: 1 }, "ZhipuAI/GLM-5.2": { n: "GLM 5.2", i: 0, o: 0, c: 205e3, t: 1, r: 1 }, "nex-agi/Nex-N2.5-mini": { n: "Nex-N2.5-Mini", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "nex-agi/Nex-N2.5-Pro": { n: "Nex-N2.5-Pro", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "deepseek-ai/DeepSeek-V4.1-Flash": { n: "DeepSeek V4.1 Flash", i: 0.3, o: 1.2, c: 1048576, v: 1, t: 1, r: 1 }, "ZhipuAI/GLM-5.3-Flash": { n: "GLM 5.3 Flash", i: 0.1, o: 0.35, c: 1310720, t: 1 }, "ACE-Step/acestep-v15-xl-sft": { n: "ACE-Step 1.5 XL SFT", i: 0, o: 0, c: 32768, t: 1 }, "deepseek-ai/DeepSeek-V4.1-Flash-1017": { n: "DeepSeek V4.1 Flash 1017", i: 0.3, o: 1.2, c: 1048576, v: 1, t: 1, r: 1 }, "stepfun-ai/Step-5-Preview": { n: "StepFun Step 5 Preview", i: 1, o: 2.7, c: 1e6, t: 1 }, "moonshotai/Kimi-K3.1-Pro": { n: "Kimi K3.1 Pro", i: 2, o: 10, c: 1048576, t: 1 } } }, naga: { name: "NagaAI", api: "https://api.naga.ac/v1", models: { "nvidia/nemotron-3.5-super-vl:free": { n: "Nemotron 3.5 Super VL", i: 0.1, o: 0.4, c: 1e6, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3.5-lightning:free": { n: "Nemotron 3.5 Lightning", i: 0.07, o: 0.2, c: 262144, t: 1, r: 1 }, "nvidia/nemotron-3-ultra-550b-a55b:free": { n: "Nemotron 3 Ultra 550B", i: 0.65, o: 3.25, c: 512288, t: 1, r: 1 }, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free": { n: "Nemotron 3 Nano Omni 30B A3B Reasoning", i: 0, o: 0, c: 131072, v: 1, t: 1, r: 1 }, "google/gemma-4-26b-a4b-it:free": { n: "Gemma 4 26B", i: 0.098, o: 0.334, c: 256e3, v: 1, t: 1, r: 1 }, "google/gemma-4-31b-it:free": { n: "Gemma 4 31B", i: 0.2, o: 0.4, c: 128e3, v: 1, t: 1, r: 1 }, "baidu/ernie-5.5-flash-preview:free": { n: "ERNIE 5.5 Flash Preview", i: 0.28, o: 1.13, c: 1024e3, t: 1, r: 1 }, "particle-ai/particle-1:free": { n: "Particle-1", i: 0.05, o: 0.5, c: 1048576, v: 1, t: 1, r: 1 }, "scaledown/toolcall:free": { n: "Toolcall", i: 0, o: 0, c: 1e6, t: 1 } } }, nararouter: { name: "Nara Router", api: "https://router.bynara.id/v1", models: { "agnes-2.0-flash": { n: "Agnes 2.0 Flash", i: 0.03, o: 0.11, c: 512e3, v: 1, t: 1, r: 1 }, "stepfun-3.7-flash": { n: "Step 3.7 Flash", i: 0.04, o: 0.23, c: 262e3, v: 1, t: 1, r: 1 }, "mistral-medium-3-5": { n: "Mistral Medium 3.5", i: 0.3, o: 1.5, c: 256e3, v: 1, t: 1, r: 1 }, "mistral-large": { n: "Mistral Large", i: 0.15, o: 0.45, c: 252e3, v: 1, t: 1 }, "agnes-2.5-flash": { n: "Agnes 2.5 Flash", i: 0.06, o: 0.18, c: 512e3, v: 1, t: 1, r: 1 }, "laguna-s-2.1": { n: "Poolside Laguna S 2.1", i: 0.1, o: 0.2, c: 262e3, t: 1, r: 1 }, "ling-3.0-flash-free": { n: "Ling 3.0 Flash", i: 0.02, o: 0.06, c: 262e3, t: 1 }, "nemotron-3-ultra": { n: "Nemotron 3 Ultra", i: 0.65, o: 3.25, c: 1e6, t: 1, r: 1 }, "muse-spark-1.2-contributor-free": { n: "Muse Spark 1.2 Contributor", i: 0.1, o: 0.2, c: 1e6, v: 1, t: 1, r: 1 }, "minimax-m3-free": { n: "MiniMax M3", i: 0.45, o: 1.2, c: 1e6, v: 1, t: 1, r: 1 }, "agnes-3-flash": { n: "Agnes 3 Flash", i: 0, o: 0, c: 512e3, v: 1, t: 1, r: 1 }, "ling-3.0-flash-sante-free": { n: "Ling 3.0 Flash Sante", i: 0, o: 0, c: 262e3, t: 1, r: 1 }, "longcat-2.5": { n: "LongCat 2.5", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "nemotron-3-super-free": { n: "Nemotron 3 Super", i: 0, o: 0, c: 262e3, t: 1, r: 1 }, "nemotron-3-ultra-free": { n: "Nemotron 3 Ultra", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "nemotron-3.5-lightning-free": { n: "Nemotron 3.5 Lightning", i: 0.07, o: 0.2, c: 1e6, t: 1, r: 1 }, "space-bunny-alpha": { n: "Space Bunny Alpha", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "space-bunny-alpha-bynara": { n: "Space Bunny Alpha byNara", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "ling-3.0-flash-fin-free": { n: "Ling 3.0 Flash Fin", i: 0, o: 0, c: 262e3, t: 1, r: 1 }, "exo-stealh": { n: "Exo Stealh", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "minimax-m3.1-flash:free": { n: "MiniMax M3.1 Flash", i: 0.15, o: 0.6, c: 1e6, v: 1, t: 1, r: 1 } } }, numes: { name: "Numes", api: "https://api.numes.ai/api/v1", models: { "deepseek/deepseek-v4.1-flash:free": { n: "DeepSeek V4.1 Flash", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "moonshotai/kimi-k3.1-pro:free": { n: "Kimi K3.1 Pro", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "nvidia/nemotron-3-ultra-550b-a55b:free": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "z-ai/glm-5.3-flash:free": { n: "GLM 5.3 Flash", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "z-ai/glm-5.3:free": { n: "GLM 5.3", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "dealignai/deepseek-v4.1-flash-uncensored-fp8:free": { n: "DeepSeek V4.1 Flash Uncensored (free)", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "dealignai/glm-5.3-flash-uncensored-fp8:free": { n: "GLM 5.3 Flash Uncensored (free)", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "dealignai/glm-5.3-uncensored-fp8:free": { n: "GLM 5.3 Uncensored (free)", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "uniboshi/kimi-k3-abliterated-v1:free": { n: "Kimi K3 Abliterated (free)", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 } } }, nvidia: { name: "Nvidia", api: "https://integrate.api.nvidia.com/v1", models: { "bigcode/starcoder2-15b": { n: "Starcoder2 15B", i: 0, o: 0, c: 16384, t: 1 }, "google/gemma-3-12b-it": { n: "Gemma 3 12B IT", i: 0.05, o: 0.15, c: 128e3, v: 1, t: 1 }, "google/gemma-3-4b-it": { n: "Gemma 3 4B IT", i: 0.05, o: 0.1, c: 131072, v: 1, t: 1 }, "nvidia/cosmos-reason2-8b": { n: "Cosmos Reason2 8B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning": { n: "Nemotron 3 Nano Omni 30B A3B Reasoning", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3-ultra-550b-a55b": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "nvidia/nemotron-3.5-lightning-30b-a3b": { n: "Nemotron 3.5 Lightning 30B", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "poolside/laguna-xs-2.1": { n: "Poolside Laguna XS 2.1", i: 0.06, o: 0.12, c: 262144, t: 1, r: 1 }, "z-ai/glm-5.3-flash": { n: "GLM 5.3 Flash", i: 0.1, o: 0.35, c: 1048576, v: 1, t: 1, r: 1 }, "stepfun-ai/step-5-preview": { n: "StepFun Step 5 Preview", i: 1, o: 2.7, c: 1048576, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3.5-super-vl-120b-a12b": { n: "Nemotron 3.5 Super VL 120B", i: 0.1, o: 0.4, c: 262144, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3.5-bolt-e4b": { n: "Nemotron 3.5 Bolt E4b", i: 0, o: 0, c: 131072, t: 1 }, "minimaxai/minimax-m3.1-flash": { n: "MiniMax M3.1 Flash", i: 0.15, o: 0.6, c: 1e6, t: 1 }, "mistralai/mistral-large-4-1t-a52b": { n: "Mistral Large 4 1T A52B", i: 0, o: 0, c: 32768, t: 1 }, "moonshotai/kimi-k3.1-pro": { n: "Kimi K3.1 Pro", i: 2, o: 10, c: 1048576, t: 1 }, "fastino/gliner2-pii": { n: "Gliner2 Pii", i: 0, o: 0 }, "thinkingmachines/inkling-2-small": { n: "Inkling 2 Small", i: 0.3, o: 1, c: 1048576 } } }, ollama: { name: "Ollama", api: "https://ollama.com/v1", models: { "kimi-k3": { n: "Kimi K3", i: 0.192, o: 16, c: 1048576, v: 1, t: 1, r: 1 }, "nemotron-3-super": { n: "Nemotron 3 Super", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "minimax-m3": { n: "MiniMax M3", i: 0.45, o: 1.8, c: 512e3, v: 1, t: 1, r: 1 }, "glm-5.2": { n: "GLM 5.2", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "kimi-k2.6": { n: "Kimi K2.6", i: 0.95, o: 4, c: 262144, v: 1, t: 1, r: 1 }, "gpt-oss:20b": { n: "GPT-OSS 120B", i: 0.6, o: 2.4, c: 131072, t: 1, r: 1 }, "gemma4:31b": { n: "Gemma 4 31B", i: 0.1, o: 0.34, c: 262144, v: 1, t: 1, r: 1 }, "deepseek-v4-pro:0813": { n: "DeepSeek V4 Pro", i: 0.63, o: 1.88, c: 1048576, t: 1, r: 1 }, "kimi-k2.7-code": { n: "Kimi K2.7 Code", i: 0.95, o: 4, c: 262144, v: 1, t: 1, r: 1 }, "gpt-oss:120b": { n: "GPT-OSS 120B", i: 0.15, o: 0.6, c: 131072, t: 1, r: 1 }, "nemotron-3-ultra": { n: "Nemotron 3 Ultra", i: 0.65, o: 3.25, c: 262144, t: 1, r: 1 }, "glm-5.3-flash": { n: "GLM 5.3 Flash", i: 0.0399, o: 0.0784, c: 1048576, v: 1, t: 1, r: 1 }, "glm-5.3": { n: "GLM 5.3", i: 0.0699, o: 1.4, c: 1048576, t: 1, r: 1 }, "deepseek-v4.1-flash": { n: "DeepSeek V4.1 Flash", i: 0.3, o: 1.2, c: 1048576, v: 1, t: 1, r: 1 }, "mistral-large-4": { n: "Mistral Large 4", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "muse-spark-open": { n: "Muse Spark Open", i: 1.25, o: 4.25, c: 1048576, v: 1, t: 1, r: 1 }, "clef:27b": { n: "Clef 27B", c: 32768, t: 1 }, beam: { n: "Beam 1.0", i: 1, o: 3, c: 1048576, t: 1, r: 1 }, "deepseek-v4.1-flash:1017": { n: "DeepSeek V4.1 Flash", i: 0.3, o: 1.2, c: 1048576, v: 1, t: 1, r: 1 }, "mimo-v2.6-flash": { n: "MiMo V2.6 Flash", i: 0.155, o: 0.31, c: 2e5, t: 1 }, "mimo-v2.6-pro": { n: "MiMo V2.6 Pro", i: 0.435, o: 0.87, c: 1048576, t: 1, r: 1 }, "kimi-k3.1-pro": { n: "Kimi K3.1 Pro", i: 2, o: 10, c: 1048576, t: 1 }, "inkling-2-small": { n: "Inkling 2 Small", i: 0.3, o: 1, c: 1048576, t: 1, r: 1 }, hy4: { n: "Hy4", i: 0.83, o: 2.5, c: 1e6 }, "glm-5.4": { n: "GLM 5.4", i: 1.4, o: 4.4 } } }, oneaiapikey: { name: "One AI API Key", api: "https://api.oneaiapikey.com/v1", models: { "deepseek-deepseek-v4.1-flash:free": { n: "DeepSeek V4.1 Flash", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "moonshotai-kimi-k3.1-pro:free": { n: "Kimi K3.1 Pro", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "z-ai-glm-5.3:free": { n: "GLM 5.3", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "z-ai-glm-5.3-flash:free": { n: "GLM 5.3 Flash", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "gpt-6-luna:free": { n: "GPT-6 Luna", i: 0, o: 0, c: 105e4, v: 1, t: 1 }, "grok-4.7-fast:free": { n: "Grok 4.7 Fast", i: 0, o: 0, c: 5e5, t: 1, r: 1 }, "nvidia-nemotron-3-ultra-550b-a55b:free": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "qwen-qwen3.8-27b:free": { n: "Qwen3.8 27B", i: 0, o: 0, c: 262e3, v: 1, t: 1, r: 1 }, "minimaxai-minimax-m3-1-flash:free": { n: "MiniMax M3.1 Flash", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "deepseek-v4-flash-0731-thinking:free": { n: "DeepSeek V4 Flash 0731 (Thinking)", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "nvidia-mistral-large-4-1t-a52b:free": { n: "Mistral Large 4 (1T)", i: 0, o: 0, c: 1048576, t: 1 }, "k2-horizon-375b-a23b:free": { n: "K2 Horizon 375B", i: 0, o: 0, t: 1, r: 1 }, "ernie-5.5-flash-preview:free": { n: "ERNIE 5.5 Flash Preview", i: 0, o: 0, c: 1024e3, t: 1, r: 1 }, "longcat-2.5:free": { n: "LongCat 2.5", i: 0, o: 0, c: 1e6, v: 1, t: 1 }, "gemma-4-31b-it:free": { n: "Gemma 4 31B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "llama-3.3-70b-instruct:free": { n: "Llama 3.3 70B Instruct", i: 0, o: 0, c: 128e3, t: 1 }, "glm-4.7-flash:free": { n: "GLM 4.7 Flash", i: 0, o: 0, c: 2e5, t: 1, r: 1 }, "glm-4.6v-flash:free": { n: "GLM 4.6V Flash", i: 0, o: 0, c: 128e3, v: 1, t: 1, r: 1 }, "hy4-flash:free": { n: "Hy4 flash", i: 0, o: 0, c: 1048576, t: 1 }, "nemotron-3.5-lightning:free": { n: "Nemotron 3.5 Lightning", i: 0, o: 0, c: 262144, t: 1, r: 1 } } }, opencode: { name: "Opencode", api: "https://opencode.ai/zen/v1", models: { "big-pickle": { n: "Big Pickle", i: 0.65, o: 3.25, c: 2e5, t: 1, r: 1 }, "nemotron-3.5-lightning-free": { n: "Nemotron 3.5 Lightning", i: 0.05, o: 0.2, c: 262144, t: 1, r: 1 }, "jev-1.13-free": { n: "Jev 1.13 Free", i: 0, o: 0, c: 32768, t: 1 }, "mimo-v2.6-flash-free": { n: "MiMo V2.6 Flash", i: 0.155, o: 0.31, c: 2e5, v: 1, t: 1, r: 1 }, "deepseek-v4.1-flash-free": { n: "DeepSeek V4.1 Flash", i: 0.01368, o: 0.891, c: 2e5, v: 1, t: 1, r: 1 }, "nemotron-3.5-super-vl-free": { n: "Nemotron 3.5 Super VL", i: 0.1, o: 0.4, c: 1048576, v: 1, t: 1, r: 1 }, "iceman-free": { n: "Iceman Free", i: 0, o: 0, c: 32768, t: 1 }, "hy4-flash-free": { n: "Hy4 flash", i: 0.035, o: 0.1405, c: 1048576, t: 1 } } }, openrouter: { name: "Openrouter", api: "https://openrouter.ai/api/v1", models: { "google/gemma-4-31b-it:free": { n: "Gemma 4 31B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "openrouter/free": { n: "OpenRouter Free Models Router", i: 0, o: 0, c: 2e5, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3.5-lightning:free": { n: "Nemotron 3.5 Lightning", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "nvidia/nemotron-3-ultra-550b-a55b:free": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free": { n: "Nemotron 3 Nano Omni 30B A3B Reasoning", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "google/gemma-4-26b-a4b-it:free": { n: "Gemma 4 26B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3.5-super-vl:free": { n: "Nemotron 3.5 Super VL", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "scaledown/toolcall:free": { n: "ScaleDown: Toolcall (free)", i: 0, o: 0, c: 1e6, t: 1 }, "recursive/flint-v1.1:free": { n: "Recursive: Flint 1.1 (free)", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "~recursive/flint-latest:free": { n: "Recursive: Flint Latest (free)", i: 0, o: 0, c: 262144, t: 1, r: 1 } } }, orcarouter: { name: "OrcaRouter", api: "https://api.orcarouter.ai/v1", models: { "orcarouter/free": { n: "OpenRouter Free Models Router", i: 0.6, o: 2.4, c: 65536, t: 1, r: 1 }, "deepseek/deepseek-v4-flash-free": { n: "DeepSeek V4 Flash", i: 0.15, o: 0.29, c: 1048576, t: 1, r: 1 }, "tencent/hy3-free": { n: "Hy3", i: 0.13, o: 0.53, c: 262144, t: 1, r: 1 }, "z-ai/glm-5.3-flash-free": { n: "GLM 5.3 Flash", i: 1e-4, o: 2e-4, c: 1e6, v: 1, t: 1, r: 1 }, "deepseek/deepseek-v4.1-flash-free": { n: "DeepSeek V4.1 Flash", i: 0.15, o: 0.6, c: 1048576, t: 1, r: 1 }, "tencent/hy4-preview-free": { n: "Tencent: Hy4 preview (Free)", i: 0.83, o: 2.5, c: 1e6, v: 1, t: 1, r: 1 } } }, ovh: { name: "Ovh", api: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1", models: { "Qwen3.5-397B-A17B": { n: "Qwen3.5 397B A17B", i: 0.4, o: 1.2, c: 131e3, v: 1, t: 1, r: 1 }, "gpt-oss-120b": { n: "GPT-OSS 120B", i: 0.09, o: 0.43, c: 131e3, t: 1, r: 1 }, "gpt-oss-20b": { n: "GPT-OSS 20B", i: 0.04, o: 0.15, c: 131e3, t: 1, r: 1 }, "Qwen3.6-27B": { n: "Qwen3.6 27B", i: 0.15, o: 0.6, c: 131e3, v: 1, t: 1, r: 1 } } }, pollinations: { name: "Pollinations", api: "https://text.pollinations.ai/openai/v1/", models: { "openai-fast": { n: "OpenAI Fast", i: 0.15, o: 0.6, c: 128e3, t: 1, r: 1 } } }, poolside: { name: "Poolside", api: "https://inference.poolside.ai/v1", models: { "poolside/laguna-xs-2.1": { n: "Poolside Laguna XS 2.1", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "poolside/laguna-s-2.1": { n: "Poolside Laguna S 2.1", i: 0, o: 0, c: 262144, t: 1, r: 1 } } }, requesty: { name: "Requesty", api: "https://router.requesty.ai/v1", models: { "google/gemma-4-31b-it": { n: "Gemma 4 31B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3.5-lightning-30b-a3b": { n: "Nemotron 3.5 Lightning 30B", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning": { n: "Nemotron 3 Nano Omni 30B A3B Reasoning", i: 0, o: 0, c: 131072, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3-ultra-550b-a55b": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1048576, t: 1, r: 1 } } }, routeway: { name: "Routeway", api: "https://api.routeway.ai/v1", models: { "deepseek-v4-flash:free": { n: "DeepSeek V4 Flash", i: 0, o: 0, c: 42e3, t: 1, r: 1 }, "minimax-m2.7:free": { n: "MiniMax M2.7", i: 0, o: 0, c: 42e3, t: 1, r: 1 }, "muse-glimmer-30b:free": { n: "Muse Glimmer 30B", i: 0, o: 0, c: 131072, v: 1, t: 1, r: 1 }, "deepseek-v4.1-flash:free": { n: "DeepSeek V4.1 Flash", i: 0.3, o: 1.2, c: 42e3, t: 1, r: 1 }, "minimax-m3.1-flash:free": { n: "MiniMax M3.1 Flash", i: 0.15, o: 0.6, c: 42e3, v: 1, t: 1, r: 1 } } }, sambanova: { name: "Sambanova", api: "https://api.sambanova.ai/v1", models: { "gpt-oss-120b": { n: "GPT-OSS 120B", i: 0.22, o: 0.59, c: 131072, t: 1, r: 1 }, "gemma-4-31B-it": { n: "Gemma 4 31B", i: 0.38, o: 1.15, c: 131072, v: 1, t: 1, r: 1 } } }, scnet: { name: "SCNet", api: "https://api.scnet.cn/v1", models: { "deepseek-v4-flash": { n: "DeepSeek V4 Flash", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "deepseek-v4-pro": { n: "DeepSeek V4 Pro", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "deepseek-v4-pro-0813": { n: "DeepSeek V4 Pro 0813", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "glm-5.3": { n: "GLM 5.3", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "qwen3.8-flash": { n: "Qwen3.8 Flash", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "qwen3.8-max": { n: "Qwen3.8 Max", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "kimi-k2.7-code": { n: "Kimi K2.7 Code", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "kimi-k2.6": { n: "Kimi K2.6", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "kimi-k2.5": { n: "Kimi K2.5", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "minimax-m3": { n: "MiniMax M3", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "minimax-m2.5": { n: "MiniMax M2.5", i: 0, o: 0, c: 2e5, t: 1, r: 1 }, "minimax-m2.7": { n: "MiniMax M2.7", i: 0, o: 0, c: 2e5, t: 1, r: 1 } } }, speka: { name: "Speka", api: "https://speka.me/v1", models: { "deepseek-ai/deepseek-v4-flash": { n: "DeepSeek V4 Flash", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "deepseek-ai/deepseek-v4-pro": { n: "DeepSeek V4 Pro", i: 0, o: 0, c: 1048576, t: 1, r: 1 }, "meta/llama-3.3-70b-instruct": { n: "Llama 3.3 70B Instruct", i: 0, o: 0, c: 128e3, t: 1 }, "meta/llama-3.2-90b-vision-instruct": { n: "Llama 3.2 90B Vision Instruct", i: 0, o: 0, c: 128e3, v: 1, t: 1 }, "mistralai/mistral-large-4-1t-a52b": { n: "Mistral Large 4 1T A52B", i: 0, o: 0, c: 1048576, t: 1 }, "mistralai/mistral-medium-3.5-128b": { n: "Mistral Medium 3.5 (128B)", i: 0, o: 0, c: 256e3, v: 1, t: 1, r: 1 }, "nvidia/nemotron-3-super-120b-a12b": { n: "Nemotron 3 Super 120B A12B", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "nvidia/nemotron-3-ultra-550b-a55b": { n: "Nemotron 3 Ultra 550B", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "nvidia/nemotron-3.5-lightning-30b-a3b": { n: "Nemotron 3.5 Lightning 30B", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "openai/gpt-oss-120b": { n: "GPT-OSS 120B", i: 0, o: 0, c: 131072, t: 1, r: 1 }, "openai/gpt-oss-20b": { n: "GPT-OSS 20B", i: 0, o: 0, c: 131072, t: 1, r: 1 }, "stepfun-ai/step-5-preview": { n: "StepFun Step 5 Preview", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "stepfun-ai/step-3.7-flash": { n: "StepFun Step 3.7 Flash", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "minimaxai/minimax-m3": { n: "MiniMax M3", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "z-ai/glm-5.2": { n: "GLM 5.2", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "poolside/laguna-xs-2.1": { n: "Poolside Laguna XS 2.1", i: 0, o: 0, c: 262144, t: 1, r: 1 } } }, synap: { name: "Synap by Linkrra", api: "https://synap402.com/v1", models: { "qwen3-coder-30b": { n: "Qwen3 Coder 30B", i: 0, o: 0, c: 98304, t: 1 } } }, tokenharbor: { name: "Token Harbor", api: "https://tokenharbor.ai/v1", models: { "mimo-v2.5:free": { n: "MiMo V2.5", i: 0, o: 0, c: 1048576, t: 1 }, "mimo-v2.6-flash:free": { n: "MiMo V2.6 Flash", i: 0, o: 0, c: 1048576, t: 1 }, "deepseek-v4-flash:free": { n: "DeepSeek V4 Flash", i: 0, o: 0, c: 1e6, t: 1 }, "deepseek-v4.1-flash:free": { n: "DeepSeek V4.1 Flash", i: 0, o: 0, c: 1048576, t: 1 } } }, tokenrouter: { name: "Token Router", api: "https://api.tokenrouter.com/v1", models: { "deepseek/deepseek-v4.1-flash-1017-free": { n: "DeepSeek V4.1 Flash 1017", i: 0, o: 0 } } }, typhoon: { name: "Typhoon", api: "https://api.opentyphoon.ai/v1", models: { "typhoon-v2.5-30b-a3b-instruct": { n: "typhoon-v2.5-30b-a3b-instruct", i: 0, o: 0, c: 256e3, t: 1, r: 1 } } }, vlmrun: { name: "VLM Run", api: "https://gateway.vlm.run/v1/openai", models: { "qwen/qwen3.8-27b": { n: "Qwen3.8 27B", i: 0.35, o: 2.55, c: 168e3, v: 1, t: 1, r: 1 } } }, xkiro: { name: "xKiro", api: "https://api.xkiro.com/v1", models: { "qwen/qwen3.7-plus:free": { n: "Qwen3.7 Plus", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "qwen/qwen3.8-max:free": { n: "Qwen3.8 Max", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "qwen/qwen3.7-max:free": { n: "Qwen3.7 Max", i: 0, o: 0, c: 1e6, t: 1, r: 1 }, "qwen/qwen3.6-plus:free": { n: "Qwen3.6 Plus", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "qwen/qwen3.6-max-preview:free": { n: "Qwen3.6 Max Preview (Free)", i: 0, o: 0, c: 262144, t: 1, r: 1 }, "qwen/qwen3.6-27b:free": { n: "Qwen3.6 27B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen3.5-plus:free": { n: "Qwen3.5 Plus (Free)", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "qwen/qwen3.5-omni-plus:free": { n: "Qwen3.5 Omni Plus (Free)", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen3.6-35b-a3b:free": { n: "Qwen3.6 35B A3B (Free)", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen3.5-flash:free": { n: "Qwen3.5 Flash (Free)", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "qwen/qwen3.5-397b-a17b:free": { n: "Qwen3.5 397B A17B", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen3.5-omni-flash:free": { n: "Qwen3.5 Omni Flash (Free)", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen3-max:free": { n: "Qwen3 Max (Free)", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen-plus-2025-07-28:free": { n: "Qwen Plus 0728 (Free)", i: 0, o: 0, c: 131072, v: 1, t: 1, r: 1 }, "qwen/qwen3-coder-plus:free": { n: "Qwen3 Coder Plus (Free)", i: 0, o: 0, c: 1048576, v: 1, t: 1, r: 1 }, "qwen/qwen3-vl-plus:free": { n: "Qwen3 VL Plus (Free)", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen3-omni-flash:free": { n: "Qwen3 Omni Flash (Free)", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "sensenova/sensenova-6.8-flash-lite": { n: "SenseNova 6.8 Flash-Lite", i: 0, o: 0, c: 262144, v: 1, t: 1, r: 1 }, "qwen/qwen3.7-flash:free": { n: "Qwen3.7 Flash", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "qwen/qwen3.8-omni-flash:free": { n: "Qwen3.8 Omni Flash", i: 0, o: 0, c: 1e6, v: 1, t: 1, r: 1 }, "cohere/command-r-plus-08-2024": { n: "Command R+", i: 0, o: 0, c: 128e3, t: 1 }, "cohere/command-r7b-12-2024": { n: "Command R7B (12-2024)", i: 0, o: 0, c: 132e3, t: 1 }, "cohere/aya-vision-32b": { n: "Aya Vision 32B", i: 0, o: 0, c: 16384, v: 1, t: 1 }, "cohere/command-a-vision": { n: "Command A Vision", i: 0, o: 0, c: 128e3, v: 1, t: 1 }, "cohere/north-mini-code": { n: "North Mini Code", i: 0, o: 0, c: 256e3, t: 1, r: 1 }, "cohere/command-a-reasoning": { n: "Command A Reasoning", i: 0, o: 0, c: 288768, t: 1, r: 1 }, "cohere/command-a": { n: "Command A", i: 0, o: 0, c: 288e3, t: 1 }, "cohere/command-r-08-2024": { n: "Command R", i: 0, o: 0, c: 128e3, t: 1 }, "cohere/aya-expanse-32b": { n: "Aya Expanse 32B", i: 0, o: 0, c: 128e3, t: 1 }, "cohere/command-a-plus": { n: "Command A+", i: 0, o: 0, c: 436e3, v: 1, t: 1, r: 1 }, "qwen/qwen3.8-max-preview:free": { n: "Qwen3.8 Max Preview (Free)", i: 2, o: 6, c: 1e6, v: 1, t: 1, r: 1 }, "stealth/glyph-cluster:free": { n: "Glyph Cluster (Free)", i: 0, o: 0, c: 256e3, t: 1, r: 1 }, "deepseek/deepseek-v4.1-flash-free": { n: "DeepSeek V4.1 Flash Free", i: 0.045, o: 0.25, c: 1e6, v: 1, t: 1, r: 1 }, "z-ai/glm-5.3-flash-free": { n: "GLM 5.3 Flash Free", i: 0.105, o: 0.34, c: 1e6, v: 1, t: 1, r: 1 }, "minimax/minimax-m3.1-flash-free": { n: "MiniMax M3.1 Flash Free", i: 0.075, o: 0.3, c: 1e6, v: 1, t: 1, r: 1 } } }, zenmux: { name: "Zenmux", api: "https://zenmux.ai/api/v1", models: { "dots-studio/dots3-note-prev": { n: "Dots Studio: Dots3-Note Preview (Free)", i: 0, o: 0, c: 393100, t: 1, r: 1 }, "sapiens-ai/agnes-2.5-flash": { n: "Sapiens AI: Agnes 2.5 Flash", i: 0.6, o: 2.4, c: 524288, v: 1, t: 1, r: 1 }, "z-ai/glm-4.7-flash-free": { n: "GLM 4.7 Flash", i: 0.6, o: 2.4, c: 2e5, t: 1, r: 1 }, "z-ai/glm-4.6v-flash-free": { n: "GLM 4.6V Flash", i: 0.06, o: 0.18, c: 2e5, v: 1, t: 1, r: 1 }, "inclusionai/lingsante-3.1-air-vl": { n: "inclusionAI: LingSante-3.1-air-VL", i: 0.06, o: 0.18, c: 262144, r: 1 } } }, zhipu: { name: "Zhipu", api: "https://open.bigmodel.cn/api/paas/v4", models: { "glm-4.7-flash": { n: "GLM 4.7 Flash", i: 0.06, o: 0.4, c: 2e5, t: 1, r: 1 }, "glm-4.6v-flash": { n: "GLM 4.6V Flash", i: 0.06, o: 0.18, c: 128e3, v: 1, t: 1, r: 1 } } } } };

// src/known.js
var DEFAULT_CATALOG_URL = "https://tiermux.mainulislam3057.workers.dev/catalog";
var BUNDLED = known_default && known_default.providers || {};
var PROVIDERS = BUNDLED;
function buildByKey(providers2) {
  const byKey = /* @__PURE__ */ new Map();
  for (const [providerId, p] of Object.entries(providers2 || {})) {
    const keys = /* @__PURE__ */ new Map();
    for (const [modelId, m] of Object.entries(p && p.models || {})) {
      keys.set(modelId, m);
      const key = normalizeModelKey(modelId);
      if (key && !keys.has(key)) keys.set(key, m);
    }
    byKey.set(providerId, keys);
  }
  return byKey;
}
__name(buildByKey, "buildByKey");
var BY_KEY = buildByKey(PROVIDERS);
function applyKnownSnapshot(providers2) {
  if (!providers2 || typeof providers2 !== "object" || Array.isArray(providers2)) return false;
  PROVIDERS = providers2;
  BY_KEY = buildByKey(PROVIDERS);
  return true;
}
__name(applyKnownSnapshot, "applyKnownSnapshot");
function knownCounts() {
  const rows = Object.values(PROVIDERS);
  return {
    providers: rows.length,
    models: rows.reduce((n, p) => n + Object.keys(p && p.models || {}).length, 0)
  };
}
__name(knownCounts, "knownCounts");
function buildKnownSnapshot(list) {
  const providers2 = {};
  let skippedDisabled = 0;
  let skippedProviders = 0;
  for (const p of Array.isArray(list) ? list : []) {
    if (!p || typeof p !== "object" || !p.provider_id || !p.base_url) {
      skippedProviders++;
      continue;
    }
    if (p.enabled === false) {
      skippedProviders++;
      continue;
    }
    const id8 = String(p.provider_id);
    const models = {};
    for (const m of Array.isArray(p.models) ? p.models : []) {
      if (!m || typeof m !== "object" || !m.model_id) continue;
      if (m.enabled === false) {
        skippedDisabled++;
        continue;
      }
      const pricing = m.pricing || {};
      let input = pricing.input === null || pricing.input === void 0 ? void 0 : Number(pricing.input);
      let output = pricing.output === null || pricing.output === void 0 ? void 0 : Number(pricing.output);
      if (!Number.isFinite(input)) input = void 0;
      if (!Number.isFinite(output)) output = void 0;
      if (input === void 0 && output === void 0 && pricing.free) {
        input = 0;
        output = 0;
      }
      const context3 = Number(m.context_window);
      const caps = m.capabilities || {};
      models[String(m.model_id)] = {
        n: String(m.display_name || m.model_id).slice(0, 120),
        ...input !== void 0 && input >= 0 ? { i: input } : {},
        ...output !== void 0 && output >= 0 ? { o: output } : {},
        ...Number.isFinite(context3) && context3 > 0 ? { c: Math.round(context3) } : {},
        v: caps.vision ? 1 : void 0,
        t: caps.tools ? 1 : void 0,
        r: caps.reasoning ? 1 : void 0
      };
    }
    if (!Object.keys(models).length) {
      skippedProviders++;
      continue;
    }
    providers2[id8] = { name: String(p.display_name || id8).slice(0, 60), api: String(p.base_url), models };
  }
  return { providers: providers2, skippedDisabled, skippedProviders };
}
__name(buildKnownSnapshot, "buildKnownSnapshot");
function knownProviders() {
  return Object.entries(PROVIDERS).map(([providerId, p]) => ({
    provider_id: providerId,
    display_name: p.name,
    base_url: p.api
  }));
}
__name(knownProviders, "knownProviders");
function knownModelRows(providerId) {
  const p = PROVIDERS[String(providerId || "")];
  if (!p) return [];
  return Object.keys(p.models).map((modelId) => knownModelInfo(providerId, modelId)).filter(Boolean);
}
__name(knownModelRows, "knownModelRows");
function enrichWithKnown(info3, providerId) {
  if (!info3 || typeof info3 !== "object" || !info3.model_id) return info3;
  const known = knownModelInfo(providerId, info3.model_id);
  if (!known) return info3;
  const out = { ...info3 };
  const statedPrice = Number(out.input_price) > 0 || Number(out.output_price) > 0;
  if (out.free === void 0 && !statedPrice) {
    if (known.input_price !== void 0) {
      out.input_price = known.input_price;
      out.output_price = known.output_price;
      if (known.free !== void 0) out.free = known.free;
    }
  }
  if (!out.context_window && known.context_window) out.context_window = known.context_window;
  if (!out.tools && known.tools) out.tools = true;
  if (!out.vision && known.vision) out.vision = true;
  if (!out.reasoning && known.reasoning) out.reasoning = true;
  if ((!out.display_name || out.display_name === out.model_id) && known.display_name !== known.model_id) {
    out.display_name = known.display_name;
  }
  return out;
}
__name(enrichWithKnown, "enrichWithKnown");
function knownModelInfo(providerId, modelId) {
  const keys = BY_KEY.get(String(providerId || ""));
  if (!keys || !modelId) return null;
  const m = keys.get(String(modelId)) || keys.get(normalizeModelKey(String(modelId)));
  if (!m) return null;
  const input = Number.isFinite(m.i) ? m.i : void 0;
  const output = Number.isFinite(m.o) ? m.o : void 0;
  const bothPrices = input !== void 0 && output !== void 0;
  return {
    model_id: String(modelId),
    display_name: m.n || String(modelId),
    ...bothPrices ? {
      free: input === 0 && output === 0,
      input_price: input,
      output_price: output
    } : {},
    ...Number.isFinite(m.c) && m.c > 0 ? { context_window: m.c } : {},
    ...m.t ? { tools: true } : {},
    ...m.v ? { vision: true } : {},
    ...m.r ? { reasoning: true } : {}
  };
}
__name(knownModelInfo, "knownModelInfo");
function sameModelPairs(modelId) {
  const key = normalizeModelKey(String(modelId || ""));
  if (!key) return [];
  const out = [];
  for (const [providerId, p] of Object.entries(PROVIDERS)) {
    for (const [id8, m] of Object.entries(p && p.models || {})) {
      if (normalizeModelKey(id8) !== key) continue;
      const input = Number.isFinite(m.i) ? m.i : void 0;
      const output = Number.isFinite(m.o) ? m.o : void 0;
      out.push({
        provider_id: providerId,
        provider_name: p && p.name || providerId,
        model_id: id8,
        pair: providerId + "/" + id8,
        display_name: m.n || id8,
        ...input !== void 0 && output !== void 0 ? { free: input === 0 && output === 0, input_price: input, output_price: output } : {},
        ...Number.isFinite(m.c) && m.c > 0 ? { context_window: m.c } : {},
        ...m.t ? { tools: true } : {},
        ...m.v ? { vision: true } : {},
        ...m.r ? { reasoning: true } : {}
      });
    }
  }
  return out;
}
__name(sameModelPairs, "sameModelPairs");
function sameModelPairsFor(ids) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const id8 of Array.isArray(ids) ? ids : []) {
    for (const row of sameModelPairs(id8)) {
      if (seen.has(row.pair)) continue;
      seen.add(row.pair);
      out.push(row);
    }
  }
  return out;
}
__name(sameModelPairsFor, "sameModelPairsFor");

// src/panel/styles.js
var STYLES = `
*, *::before, *::after { box-sizing: border-box; }

:root {
  /* Dark-first, on a warm near-black neutral ramp rather than the admin's
     blue-slate: this is a monitoring surface that sits open on a second
     monitor, and a near-black ground lets the accent carry state without
     competing with a tinted background. Light is the opt-in, not the default.
     The ACCENT is the admin's indigo, so the two products still read as one
     family -- the neutrals differ, the brand colour does not. */
  color-scheme: dark;

  --bg: #0c0c0d;
  --bg-sunken: #09090a;
  --surface: #131315;
  --surface-2: #17171a;
  --surface-hover: #1a1a1e;
  --text: #ededf0;
  --text-muted: #8a8a94;
  --text-faint: #5c5c66;
  --border: #1e1e22;
  --border-strong: #2e2e34;
  --hairline: #191a1d;
  --track: #1a1a1e;

  --accent: #818cf8;
  --on-accent: #0c0c0d;
  --accent-hover: #a5b4fc;
  --accent-soft: #1b1a33;
  --accent-border: #3b3866;
  --accent-text: #c7d2fe;

  --ok: #7ae0a8;
  --ok-soft: #0f2418;
  --warn: #f0c46a;
  --warn-soft: #2a2109;
  --danger: #f2786a;
  --danger-soft: #2a1513;
  --danger-text: #f4a29a;
  --danger-surface: #1c100f;

  --rail: #0a0a0b;
  --rail-text: #ededf0;
  --rail-muted: #8a8a94;
  --rail-faint: #5c5c66;
  --rail-hover: #17171a;
  --rail-accent: #a5b4fc;

  --shadow-sm: 0 1px 2px rgba(0,0,0,.5);
  --shadow: 0 1px 3px rgba(0,0,0,.55);
  --shadow-lg: 0 14px 36px rgba(0,0,0,.62);
  --ring: 0 0 0 3px rgba(129,140,248,.35);

  --radius-sm: 6px;
  --radius: 10px;
  --radius-lg: 12px;
  --radius-pill: 999px;
  --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  --speed: 120ms;
  --rail-width: 224px;
}

/* Light applies when the OS asks for it and the toggle has not forced dark,
   and whenever the toggle has forced light regardless of the OS. */
@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) { color-scheme: light; --bg:#f6f7f9; --bg-sunken:#eef0f4; --surface:#ffffff; --surface-2:#f8fafc; --surface-hover:#f1f5f9; --text:#0f172a; --text-muted:#64748b; --text-faint:#8a93a3; --border:#e2e8f0; --border-strong:#cbd5e1; --hairline:#edf0f4; --accent:#4f46e5; --on-accent:#ffffff; --accent-hover:#4338ca; --accent-soft:#eef2ff; --accent-border:#c7d2fe; --accent-text:#3730a3; --ok:#15803d; --ok-soft:#dcfce7; --warn:#b45309; --warn-soft:#fef3c7; --danger:#dc2626; --danger-soft:#fee2e2; --danger-text:#b91c1c; --danger-surface:#fef2f2; --rail:#111318; --rail-text:#f4f4f6; --rail-muted:#9a9aa4; --rail-faint:#6c6c78; --rail-hover:#1e1f26; --rail-accent:#a5b4fc; --track:#e7eaf0; --shadow-sm:0 1px 2px rgba(15,23,42,.06); --shadow:0 1px 3px rgba(15,23,42,.08); --shadow-lg:0 12px 32px rgba(15,23,42,.14); --ring:0 0 0 3px rgba(79,70,229,.28); }
}
:root[data-theme="light"] { color-scheme: light; --bg:#f6f7f9; --bg-sunken:#eef0f4; --surface:#ffffff; --surface-2:#f8fafc; --surface-hover:#f1f5f9; --text:#0f172a; --text-muted:#64748b; --text-faint:#8a93a3; --border:#e2e8f0; --border-strong:#cbd5e1; --hairline:#edf0f4; --accent:#4f46e5; --on-accent:#ffffff; --accent-hover:#4338ca; --accent-soft:#eef2ff; --accent-border:#c7d2fe; --accent-text:#3730a3; --ok:#15803d; --ok-soft:#dcfce7; --warn:#b45309; --warn-soft:#fef3c7; --danger:#dc2626; --danger-soft:#fee2e2; --danger-text:#b91c1c; --danger-surface:#fef2f2; --rail:#111318; --rail-text:#f4f4f6; --rail-muted:#9a9aa4; --rail-faint:#6c6c78; --rail-hover:#1e1f26; --rail-accent:#a5b4fc; --track:#e7eaf0; --shadow-sm:0 1px 2px rgba(15,23,42,.06); --shadow:0 1px 3px rgba(15,23,42,.08); --shadow-lg:0 12px 32px rgba(15,23,42,.14); --ring:0 0 0 3px rgba(79,70,229,.28); }

body { margin:0; background:var(--bg); color:var(--text); font-family:var(--font); font-size:14px; line-height:1.55; -webkit-font-smoothing:antialiased; }
a { color:var(--accent); text-decoration:none; }
a:hover { color:var(--accent-hover); text-decoration:underline; }

/* Micro-label: the wide-tracked uppercase that names a column or a figure. */
.eyebrow { font-family:var(--mono); font-size:10px; font-weight:500; letter-spacing:.14em; color:var(--text-faint); text-transform:uppercase; }
.mono { font-family:var(--mono); font-size:12.5px; }
.num { font-family:var(--mono); font-variant-numeric:tabular-nums; }
.muted { color:var(--text-muted); }
.faint { color:var(--text-faint); }

/* ---------- shell ---------- */
.shell { display:flex; min-height:100vh; }
.rail { width:var(--rail-width); flex:0 0 auto; background:var(--rail); color:var(--rail-text); display:flex; flex-direction:column; position:sticky; top:0; height:100vh; overflow-y:auto; }
.brand { padding:22px 20px 18px; display:flex; flex-direction:column; gap:2px; }
.brand-eyebrow { font-family:var(--mono); font-size:10px; letter-spacing:.18em; color:var(--rail-faint); }
.brand-name { font-size:17px; font-weight:700; letter-spacing:-.02em; }
.nav { padding:4px 12px; display:flex; flex-direction:column; gap:1px; }
.nav button { display:flex; align-items:center; gap:11px; width:100%; padding:9px 12px; border:none; background:transparent; cursor:pointer; font:inherit; font-size:13.5px; text-align:left; color:var(--rail-muted); border-radius:7px; transition:color var(--speed), background var(--speed); }
.nav button:hover { color:var(--rail-text); background:var(--rail-hover); }
.nav button.active { color:var(--rail-text); background:var(--rail-hover); font-weight:500; }
.nav button.active svg { color:var(--rail-accent); }
.nav button:focus-visible { outline:none; box-shadow:var(--ring); }
.nav svg { width:16px; height:16px; flex:0 0 auto; color:currentColor; }
.nav .tally { margin-left:auto; font-family:var(--mono); font-size:11px; color:var(--rail-faint); font-variant-numeric:tabular-nums; }
.rail-foot { margin-top:auto; padding:16px 20px 20px; border-top:1px solid var(--rail-hover); display:flex; flex-direction:column; gap:11px; }
.rail-user { display:flex; align-items:center; gap:9px; min-width:0; }
.rail-avatar { width:26px; height:26px; flex:0 0 auto; border-radius:7px; background:var(--rail-accent); color:var(--rail); display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px; text-transform:uppercase; }
.rail-name { font-size:13px; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rail-actions { display:flex; gap:6px; }
.ghost { background:transparent; color:var(--rail-muted); border:1px solid var(--rail-hover); padding:6px 12px; border-radius:var(--radius-sm); cursor:pointer; font:inherit; font-size:12.5px; white-space:nowrap; transition:color var(--speed), background var(--speed), border-color var(--speed); }
.ghost:hover { background:var(--rail-hover); color:var(--rail-text); }
.icon-btn { width:29px; height:29px; padding:0; display:inline-flex; align-items:center; justify-content:center; font-size:14px; line-height:1; }
.conn { display:inline-flex; align-items:center; gap:7px; font-family:var(--mono); font-size:10px; letter-spacing:.1em; color:var(--rail-faint); }
.conn .dot { width:6px; height:6px; border-radius:50%; background:var(--rail-faint); }
.conn.live .dot { background:#4ade80; }
.conn.poll .dot { background:#fbbf24; }

.content { flex:1 1 auto; min-width:0; display:flex; flex-direction:column; }

/* ---------- page header: full-bleed strip, not a card ---------- */
.phead { padding:24px 32px 20px; border-bottom:1px solid var(--border); display:flex; align-items:flex-end; gap:28px; flex-wrap:wrap; }
.phead-main { flex:1 1 320px; min-width:0; }
.phead h1 { margin:0; font-size:21px; font-weight:700; letter-spacing:-.02em; }
.phead p { margin:6px 0 0; font-size:13px; color:var(--text-muted); max-width:72ch; }
.phead-side { flex:0 0 auto; display:flex; gap:30px; align-items:flex-end; }

/* Endpoint line: the one question worth answering first. */
.endpoint { display:flex; align-items:center; gap:11px; flex-wrap:wrap; }
.endpoint code { font-family:var(--mono); font-size:19px; font-weight:500; letter-spacing:-.01em; word-break:break-all; }

.state-pill { display:inline-flex; align-items:center; gap:7px; padding:3px 11px; border-radius:var(--radius-pill); font-family:var(--mono); font-size:10.5px; letter-spacing:.1em; background:var(--ok-soft); color:var(--ok); }
.state-pill.down { background:var(--danger-soft); color:var(--danger-text); }
.state-pill .dot { width:6px; height:6px; border-radius:50%; background:currentColor; }

.body { flex:1 1 auto; min-width:0; padding:22px 32px 40px; display:flex; flex-direction:column; gap:20px; }

/* ---------- panels ---------- */
.panel { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); }
.panel-pad { padding:18px 20px; }
.panel-head { display:flex; align-items:baseline; justify-content:space-between; flex-wrap:wrap; gap:14px; padding:16px 20px 13px; }
.panel-head h3 { margin:0; font-size:14px; font-weight:600; letter-spacing:-.01em; }
  margin-top:18px; padding-top:14px; border-top:1px solid var(--hairline); }
.split { display:grid; grid-template-columns:2fr 1fr; gap:18px; }
/* Grid items also refuse to shrink below content unless told: without this a
   wide code block inside a panel widens the whole grid instead of scrolling. */
.split > * { min-width:0; }
@media (max-width: 1040px) { .split { grid-template-columns:1fr; } }

/* ---------- charts ---------- */
.chart { width:100%; height:118px; display:block; }
.chart .track { fill:var(--track); }
.chart .bar { fill:var(--accent); }
.chart .bar.fail { fill:var(--danger); }
.chart-axis { display:flex; justify-content:space-between; margin-top:9px; }
.chart-empty { height:118px; display:flex; align-items:center; justify-content:center; color:var(--text-faint); font-size:13px; background:var(--bg-sunken); border-radius:var(--radius-sm); }
.pctl { display:grid; grid-template-columns:34px 1fr 62px; gap:11px; align-items:center; margin-bottom:14px; }
.pctl:last-child { margin-bottom:0; }
.pctl-label { font-family:var(--mono); font-size:11.5px; color:var(--text-muted); }
.pctl-track { height:6px; border-radius:3px; background:var(--track); overflow:hidden; }
.pctl-fill { display:block; height:100%; border-radius:3px; background:var(--accent); }
.pctl-fill.warn { background:var(--warn); }
.pctl-fill.bad { background:var(--danger); }
.pctl-value { font-family:var(--mono); font-size:13px; text-align:right; font-variant-numeric:tabular-nums; }

/* ---------- dense rows (the house table) ----------
   A grid, not a <table>: the columns have to collapse to a stacked card on a
   phone, and grid does that without duplicating the markup. */
.rows { display:flex; flex-direction:column; }
.row-head, .row { display:grid; align-items:center; gap:0; padding:11px 20px; }
.row-head { border-top:1px solid var(--border); border-bottom:1px solid var(--border); background:var(--surface-2); }
.row { border-bottom:1px solid var(--hairline); }
/* Grid items refuse to shrink below their min-content by default, so one
   unbreakable model id or a fixed column beside a narrow panel pushes the
   whole row past the panel edge. Let every cell shrink and wrap instead. */
.row > *, .row-head > * { min-width:0; overflow-wrap:anywhere; }
.rows .row:last-child { border-bottom:none; }
.row:hover { background:var(--surface-hover); }
.row.dim { opacity:.55; }
.row.dim:hover { background:transparent; }
.mark { width:7px; height:7px; border-radius:50%; background:var(--text-faint); }
.mark.ok { background:var(--ok); }
.mark.warn { background:var(--warn); }
.mark.bad { background:var(--danger); }
.cell-name { font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cell-sub { font-family:var(--mono); font-size:11.5px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

/* ---------- activity ----------
   A request is a card, not a table row. The two facts an operator opens this
   page for -- which name the client asked for, and which model actually
   answered -- have to read as one sentence; nine columns of 11px type cannot
   say that on any screen narrower than a desk. The card puts them on one line,
   the measurements underneath, and the whole record opens on click. */
.act-stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:11px; }
.act-stat { display:flex; flex-direction:column; gap:2px; padding:12px 15px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); }
.act-stat b { font-family:var(--mono); font-size:20px; font-weight:600; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.act-stat b.ok { color:var(--ok); }
.act-stat b.bad { color:var(--danger-text); }
.act-stat em { font-style:normal; font-family:var(--mono); font-size:10.5px; color:var(--text-faint); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
@media (max-width:820px) { .act-stats { grid-template-columns:repeat(2,minmax(0,1fr)); } }

.act-list { display:flex; flex-direction:column; }
.act { display:grid; grid-template-columns:9px minmax(0,1fr) auto; gap:12px; align-items:start; padding:12px 18px; border-top:1px solid var(--hairline); cursor:pointer; }
.act:first-child { border-top:none; }
.act:hover { background:var(--surface-hover); }
.act:focus-visible { outline:none; box-shadow:inset 0 0 0 2px var(--accent); }
.act.open { background:var(--surface-2); }
.act-mark { width:8px; height:8px; border-radius:50%; margin-top:6px; background:var(--text-faint); }
.act-mark.ok { background:var(--ok); }
.act-mark.bad { background:var(--danger); }
.act-main { min-width:0; display:flex; flex-direction:column; gap:5px; }
.act-flow { display:flex; align-items:center; flex-wrap:wrap; gap:7px; min-width:0; }
.act-req { font-family:var(--mono); font-size:13px; font-weight:600; color:var(--text); overflow-wrap:anywhere; }
.act-req.dim { color:var(--text-muted); font-weight:500; }
.act-arrow { color:var(--text-faint); font-size:12px; flex:0 0 auto; }
.act-served { font-family:var(--mono); font-size:12.5px; color:var(--text-muted); overflow-wrap:anywhere; }
.act-chip { display:inline-flex; align-items:center; padding:2px 7px; border-radius:var(--radius-pill); border:1px solid var(--border); background:var(--surface-2); color:var(--text-faint); font-family:var(--mono); font-size:10px; letter-spacing:.03em; white-space:nowrap; }
.act-chip.via { border-color:var(--accent-border); background:var(--accent-soft); color:var(--accent-text); }
.act-meta { display:flex; flex-wrap:wrap; gap:3px 13px; font-family:var(--mono); font-size:11px; color:var(--text-faint); }
.act-meta span { white-space:nowrap; }
.act-meta b { font-weight:500; color:var(--text-muted); }
.act-reason { font-size:11.5px; color:var(--danger-text); overflow-wrap:anywhere; }
.act-client { font-family:var(--mono); font-size:10.5px; color:var(--text-faint); overflow-wrap:anywhere; }
.act-side { display:flex; flex-direction:column; align-items:flex-end; gap:3px; text-align:right; }
.act-status { font-family:var(--mono); font-size:13px; font-weight:600; font-variant-numeric:tabular-nums; }
.act-status.ok { color:var(--ok); }
.act-status.bad { color:var(--danger-text); }
.act-side .eyebrow { font-size:9px; letter-spacing:.1em; }
.act-detail { grid-column:1 / -1; display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:11px 20px;
  margin:9px 0 2px 21px; padding:12px 14px; background:var(--bg-sunken); border:1px solid var(--border); border-radius:var(--radius); cursor:default; }
.act-detail div { min-width:0; display:flex; flex-direction:column; gap:1px; }
.act-detail .eyebrow { font-size:9px; }
.act-detail .v { font-family:var(--mono); font-size:11.5px; color:var(--text); overflow-wrap:anywhere; }
.act-detail .v.bad { color:var(--danger-text); }
@media (max-width:560px) {
  .act { grid-template-columns:8px minmax(0,1fr); padding:12px 14px; }
  .act-side { grid-column:2; flex-direction:row; align-items:center; justify-content:flex-start; gap:10px; text-align:left; }
  .act-detail { margin-left:0; }
}

/* ---------- service cards ----------
   The header is a plain row, NOT a button: the caret and the switch are each
   their own control. An interactive element nested inside another is invalid
   HTML and browsers reflow it unpredictably -- which is exactly what made the
   previous version of this page render wrong. */
.svc-meta .mini { height:26px; padding:0 9px; font-size:11.5px; }
.svc-group { display:flex; align-items:center; gap:8px; margin:18px 2px 9px; }
.svc-group:first-child { margin-top:0; }
.svc-group .eyebrow { color:var(--text-faint); }
.svc-group .tally { margin-left:auto; font-family:var(--mono); font-size:11px; color:var(--text-faint); }
.svc { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); margin-bottom:9px; overflow:hidden; }
.svc.open { border-color:var(--accent-border); }
.svc.off { opacity:.6; }
.svc-head { display:flex; align-items:center; gap:13px; padding:13px 16px; }
.svc-caret { width:26px; height:26px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border:none; background:transparent; border-radius:var(--radius-sm); cursor:pointer; color:var(--text-faint); padding:0; }
.svc-caret:hover { background:var(--surface-hover); color:var(--text); }
.svc-caret:focus-visible { outline:none; box-shadow:var(--ring); }
.svc-caret svg { width:12px; height:12px; transition:transform var(--speed); }
.svc.open .svc-caret svg { transform:rotate(90deg); }
.avatar { width:34px; height:34px; flex:0 0 auto; border-radius:9px; background:var(--accent-soft); color:var(--accent-text); display:flex; align-items:center; justify-content:center; font-size:12.5px; font-weight:700; letter-spacing:.02em; text-transform:uppercase; }
.avatar.ok { background:var(--ok-soft); color:var(--ok); }
.avatar.warn { background:var(--warn-soft); color:var(--warn); }
.avatar.bad { background:var(--danger-soft); color:var(--danger-text); }
.svc-id { flex:1 1 auto; min-width:0; cursor:pointer; }
.svc-name { font-size:14.5px; font-weight:500; letter-spacing:-.01em; }
/* Provider names outside the Services tab open that service's key pool \u2014 styled
   to read as plain text (they sit inside table rows) but behave as buttons. */
.svc-link { border:none; background:transparent; padding:0; font:inherit; font-size:inherit; letter-spacing:inherit; color:inherit; cursor:pointer; text-align:left; }
.svc-link:hover { text-decoration:underline; text-underline-offset:3px; }
.svc-link:focus-visible { outline:none; box-shadow:var(--ring); border-radius:4px; }
.svc-url { margin-top:1px; font-family:var(--mono); font-size:11.5px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.svc-meta { display:flex; align-items:center; gap:11px; flex:0 0 auto; }
.svc-count { font-family:var(--mono); font-size:11.5px; color:var(--text-muted); }
.svc-state { display:flex; align-items:center; gap:6px; font-size:12.5px; color:var(--text-muted); white-space:nowrap; }
.svc-state.warn { color:var(--warn); }
.svc-state.bad { color:var(--danger-text); }
.svc-body { border-top:1px solid var(--hairline); padding:16px; display:flex; flex-direction:column; gap:18px; }
.divider { width:1px; height:16px; background:var(--border); flex:0 0 auto; }

/* Switch: a real control with its own focus ring, never inside a button. */
.switch { width:38px; height:21px; flex:0 0 auto; position:relative; border:none; border-radius:var(--radius-pill); background:var(--border-strong); cursor:pointer; padding:0; transition:background var(--speed); }
.switch::after { content:""; position:absolute; top:2.5px; left:2.5px; width:16px; height:16px; border-radius:50%; background:var(--surface); box-shadow:var(--shadow-sm); transition:transform var(--speed); }
.switch[aria-checked="true"] { background:var(--accent); }
.switch[aria-checked="true"]::after { transform:translateX(17px); }
.switch:focus-visible { outline:none; box-shadow:var(--ring); }

/* ---------- chips ---------- */
.chips { display:flex; flex-wrap:wrap; gap:7px; align-items:center; }
.chip { display:inline-flex; align-items:center; gap:7px; padding:5px 10px; border-radius:7px; border:1px solid var(--border); background:var(--surface-2); font-family:var(--mono); font-size:12px; max-width:100%; }
.chip.off { opacity:.55; }
.chip .flag { font-family:var(--font); font-size:9.5px; font-weight:700; letter-spacing:.06em; color:var(--accent-text); }
.chip .flag.free { color:var(--ok); }
/* The five catalog bands. Colour carries the ladder -- frontier reads as the
   strongest claim, small as the quietest -- so a long model list can be skimmed
   for quality without reading a single name. */
.chip .flag.tier.frontier { color:var(--ok); }
.chip .flag.tier.strong { color:var(--accent-text); }
.chip .flag.tier.mid { color:var(--text-muted); }
.chip .flag.tier.small { color:var(--text-faint); }
.keychip { display:inline-flex; align-items:center; gap:8px; padding:5px 7px 5px 12px; border-radius:var(--radius-pill); border:1px solid var(--border); background:var(--surface-2); font-family:var(--mono); font-size:12px; }
.keychip.parked { border-color:var(--warn); background:var(--warn-soft); color:var(--warn); }
/* Off is not "waiting its turn" \u2014 it is out of rotation until the installer
   says otherwise, and the chip has to read that way from across the room. */
.keychip.off { border-color:var(--danger); background:var(--danger-soft); color:var(--danger-text); }
.keychip .keylabel { width:9ch; min-width:4ch; border:1px solid transparent; background:transparent; color:inherit; font:inherit; font-family:var(--font); font-size:11.5px; font-weight:600; padding:1px 4px; border-radius:5px; }
.keychip .keylabel::placeholder { color:var(--text-faint); font-weight:400; }
.keychip .keylabel:hover, .keychip .keylabel:focus { border-color:var(--border-strong); background:var(--surface-hover); outline:none; }
.keychip .keystate { font-family:var(--font); font-size:10.5px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; }
.keychip button { border:none; background:transparent; color:var(--text-faint); cursor:pointer; font-size:14px; line-height:1; padding:1px 4px; border-radius:4px; }
.keychip button:hover { color:var(--danger-text); background:var(--danger-soft); }
.keychip button.keytoggle { font-family:var(--font); font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; border:1px solid var(--border); color:var(--text-muted); }
.keychip button.keytoggle:hover { border-color:var(--danger); color:var(--danger-text); background:var(--danger-soft); }
.keychip.off button.keytoggle:hover { border-color:var(--ok); color:var(--ok); background:var(--ok-soft); }
.keyoff { color:var(--danger-text); }
.chip-add { display:inline-flex; align-items:center; gap:7px; padding:5px 12px; border-radius:var(--radius-pill); border:1px dashed var(--border-strong); background:transparent; color:var(--text-muted); font:inherit; font-size:12.5px; cursor:pointer; }
.chip-add:hover { border-color:var(--accent); color:var(--accent); }

/* ---------- buttons & fields ---------- */
/* .button: a link or label that must look like a button (the Export link,
   the Import file picker). Same rules as the real thing. */
a.button, label.button { display:inline-flex; align-items:center; text-decoration:none; line-height:normal; }
button.primary, button.secondary, button.danger, .button.secondary { font:inherit; font-size:13px; font-weight:500; border-radius:var(--radius-sm); cursor:pointer; white-space:nowrap; transition:background var(--speed), border-color var(--speed), color var(--speed), box-shadow var(--speed); }
button:focus-visible { outline:none; box-shadow:var(--ring); }
button:disabled { opacity:.55; cursor:not-allowed; }
button.primary { background:var(--accent); color:var(--on-accent); border:1px solid transparent; padding:8px 14px; }
button.primary:hover:not(:disabled) { background:var(--accent-hover); }
button.secondary, .button.secondary { background:var(--surface); color:var(--text); border:1px solid var(--border-strong); padding:7px 12px; }
button.secondary:hover:not(:disabled), .button.secondary:hover { background:var(--surface-hover); }
button.danger { background:transparent; color:var(--danger-text); border:1px solid var(--border-strong); padding:7px 12px; }
button.danger:hover:not(:disabled) { background:var(--danger); border-color:var(--danger); color:#fff; }
input, select, textarea { padding:8px 11px; border:1px solid var(--border-strong); border-radius:var(--radius-sm); font:inherit; font-size:13.5px; background:var(--surface); color:var(--text); width:100%; transition:border-color var(--speed), box-shadow var(--speed); }
input::placeholder { color:var(--text-faint); }
input:focus, select:focus, textarea:focus { outline:none; border-color:var(--accent); box-shadow:var(--ring); }
label.field { display:flex; flex-direction:column; gap:5px; font-size:12.5px; font-weight:500; color:var(--text-muted); flex:1 1 200px; min-width:0; }
.row-form { display:flex; gap:11px; align-items:flex-end; flex-wrap:wrap; }
.hint { margin:0; font-size:12.5px; color:var(--text-muted); line-height:1.6; }
.hint.tight { margin-top:9px; }

/* ---------- toolbar (search + filters) ---------- */
.toolbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.search { display:flex; align-items:center; gap:9px; padding:0 12px; border:1px solid var(--border-strong); border-radius:8px; background:var(--surface); flex:1 1 260px; max-width:380px; }
.search:focus-within { border-color:var(--accent); box-shadow:var(--ring); }
.search svg { width:14px; height:14px; flex:0 0 auto; color:var(--text-faint); }
.search input { border:none; background:transparent; padding:9px 0; font-family:var(--mono); font-size:13px; }
.search input:focus { outline:none; box-shadow:none; }
.filter { padding:8px 13px; border-radius:8px; border:1px solid var(--border-strong); background:var(--surface); color:var(--text-muted); font:inherit; font-size:12.5px; cursor:pointer; white-space:nowrap; }
.filter:hover { background:var(--surface-hover); }
.filter[aria-pressed="true"] { background:var(--accent-soft); border-color:var(--accent-border); color:var(--accent-text); font-weight:500; }
.toolbar .tally { margin-left:auto; }
/* The Models filters' selects sit beside chips, not in a form: sized to their
   content so one toolbar stays one row. Scoped to the Models toolbars
   (.mmt-*) on purpose -- a global .toolbar select rule shrank the form selects
   in Services, the provider sheet and the tab bar too. */
.mmt-primary select, .mmt-secondary select { width:auto; flex:0 1 200px; padding:8px 11px; font-size:12.5px; color:var(--text-muted); }
.mmt-primary select:focus, .mmt-secondary select:focus { color:var(--text); }

/* ---------- notices ---------- */
.notice { display:flex; gap:12px; padding:14px 16px; border-radius:var(--radius-lg); border:1px solid var(--warn); background:var(--warn-soft); color:var(--warn); font-size:13px; line-height:1.6; }
.notice svg { width:17px; height:17px; flex:0 0 auto; margin-top:1px; }
.notice.bad { border-color:var(--danger); background:var(--danger-surface); color:var(--danger-text); }
.notice.info { border-color:var(--border-strong); background:var(--surface); color:var(--text); }
.notice.info a { color:var(--accent-text); }
.notice strong { font-weight:600; }
code.inline { font-family:var(--mono); font-size:12px; background:var(--bg-sunken); padding:1px 5px; border-radius:4px; color:var(--text); }

/* ---------- code blocks ---------- */
.snip { margin-bottom:16px; }
.snip:last-child { margin-bottom:0; }
.snip-head { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:9px; }
.snip-title { font-size:13.5px; font-weight:600; }
.snip-title span { font-weight:400; color:var(--text-muted); }
pre.code { margin:0; background:var(--bg-sunken); border:1px solid var(--border); border-radius:var(--radius); padding:14px 16px; font-family:var(--mono); font-size:12.5px; line-height:1.8; overflow-x:auto; white-space:pre; color:var(--text); }
.reveal { border:1px solid var(--accent-border); background:var(--accent-soft); border-radius:var(--radius); padding:13px 15px; margin-bottom:14px; }
.reveal-title { font-size:12.5px; font-weight:600; color:var(--accent-text); margin-bottom:9px; }
.reveal-row { display:flex; align-items:center; gap:9px; }
.reveal-row code { flex:1 1 auto; font-family:var(--mono); font-size:11.5px; word-break:break-all; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-sm); padding:8px 10px; }

/* ---------- connect ----------
   Three numbered steps, each named by an icon: endpoint, key, client. A
   summary strip repeats the same three facts, so the page answers "am I
   connected?" before anyone scrolls. */
.cx-summary { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
.cx-sum-item { display:flex; align-items:center; gap:12px; min-width:0; padding:13px 16px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); }
.cx-sum-ico { width:34px; height:34px; flex:0 0 auto; border-radius:9px; display:flex; align-items:center; justify-content:center; background:var(--accent-soft); color:var(--accent-text); }
.cx-sum-ico.ok { background:var(--ok-soft); color:var(--ok); }
.cx-sum-ico.warn { background:var(--warn-soft); color:var(--warn); }
.cx-sum-body { min-width:0; display:flex; flex-direction:column; gap:2px; }
.cx-sum-body b { font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cx-sum-body b.mono { font-size:12.5px; }
@media (max-width:820px) { .cx-summary { grid-template-columns:1fr; } }

.cx-head { display:flex; align-items:flex-start; gap:13px; padding:17px 20px 14px; border-bottom:1px solid var(--hairline); }
.cx-badge { width:34px; height:34px; flex:0 0 auto; border-radius:9px; display:flex; align-items:center; justify-content:center; background:var(--accent-soft); color:var(--accent-text); }
.cx-headtext { flex:1 1 auto; min-width:0; }
.cx-headtext h3 { margin:3px 0 0; font-size:14.5px; font-weight:600; letter-spacing:-.01em; }
.cx-headtext p { margin:3px 0 0; max-width:74ch; color:var(--text-muted); font-size:12.5px; line-height:1.5; }
.cx-side { flex:0 0 auto; align-self:center; }
.cx-pill { display:inline-flex; align-items:center; padding:4px 11px; border-radius:var(--radius-pill); border:1px solid var(--border); background:var(--surface-2); color:var(--text-muted); font-family:var(--mono); font-size:11px; white-space:nowrap; }
.cx-pill.ok { border-color:color-mix(in srgb, var(--ok) 40%, transparent); background:var(--ok-soft); color:var(--ok); }
.cx-pill.warn { border-color:color-mix(in srgb, var(--warn) 42%, transparent); background:var(--warn-soft); color:var(--warn); }
@media (max-width:560px) { .cx-head { flex-wrap:wrap; } .cx-side { width:100%; display:flex; justify-content:flex-end; } }

.cx-ep-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:11px; }
.cx-ep { display:flex; flex-direction:column; gap:7px; min-width:0; padding:13px 14px; border:1px solid var(--border); border-radius:var(--radius); background:var(--bg-sunken); }
.cx-ep.primary { border-color:var(--accent-border); background:var(--accent-soft); }
.cx-ep-top { display:flex; align-items:center; gap:9px; }
.cx-ep-ico { width:26px; height:26px; flex:0 0 auto; border-radius:7px; display:flex; align-items:center; justify-content:center; background:var(--surface); border:1px solid var(--border); color:var(--text-muted); }
.cx-ep.primary .cx-ep-ico { border-color:var(--accent-border); color:var(--accent-text); }
.cx-ep-name { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12.5px; font-weight:600; }
.cx-ep-val { font-family:var(--mono); font-size:11.5px; word-break:break-all; color:var(--text); }
.cx-ep-note { color:var(--text-faint); font-size:11.5px; line-height:1.5; }
.cx-notice { margin-top:14px; }

.cx-stack { display:flex; flex-direction:column; gap:14px; }
.cx-keys { display:flex; flex-direction:column; overflow:hidden; border:1px solid var(--border); border-radius:var(--radius); }
.cx-key { display:grid; grid-template-columns:32px minmax(0,1fr) auto auto; gap:12px; align-items:center; padding:10px 12px; }
.cx-key + .cx-key { border-top:1px solid var(--hairline); }
.cx-key:hover { background:var(--surface-hover); }
.cx-key-ico { width:32px; height:32px; flex:0 0 auto; border-radius:8px; display:flex; align-items:center; justify-content:center; background:var(--accent-soft); color:var(--accent-text); }
.cx-key-id { min-width:0; display:flex; flex-direction:column; gap:1px; }
.cx-key-id b { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; font-weight:600; }
.cx-key-stats { display:flex; gap:18px; }
.cx-key-stats span { display:flex; flex-direction:column; gap:1px; text-align:right; }
.cx-key-stats b { font-family:var(--mono); font-size:12px; font-weight:500; }
.cx-key-stats em { font-style:normal; color:var(--text-faint); font-family:var(--mono); font-size:9.5px; letter-spacing:.08em; text-transform:uppercase; }
.cx-icon-btn { width:30px; height:30px; flex:0 0 auto; display:inline-flex; align-items:center; justify-content:center; padding:0; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--surface); color:var(--text-faint); cursor:pointer; }
.cx-icon-btn:hover { border-color:var(--danger); background:var(--danger-soft); color:var(--danger-text); }
.cx-icon-btn:focus-visible { outline:none; box-shadow:var(--ring); }
.cx-none { display:flex; align-items:flex-start; gap:11px; padding:14px 15px; border:1px dashed var(--border-strong); border-radius:var(--radius); color:var(--text-muted); font-size:12.5px; line-height:1.55; }
.cx-none-ico { color:var(--warn); flex:0 0 auto; margin-top:1px; }
.cx-none > div { display:flex; flex-direction:column; gap:2px; min-width:0; }
.cx-none b { display:block; color:var(--text); font-size:13px; margin-bottom:1px; }

.cx-form-card { padding:14px; border:1px solid var(--border); border-radius:var(--radius); background:var(--surface-2); }
.cx-form-card.soft { border-style:dashed; background:transparent; }
.cx-form-head { display:flex; align-items:center; gap:9px; flex-wrap:wrap; margin-bottom:11px; }
.cx-form-ico { width:24px; height:24px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border:1px solid var(--border); border-radius:6px; background:var(--surface); color:var(--text-muted); }
.cx-form-head b { font-size:13px; font-weight:600; }
.cx-form-head .hint { margin-left:auto; font-size:11.5px; }
.cx-btn { display:inline-flex; align-items:center; gap:6px; white-space:nowrap; }
.cx-btn svg { flex:0 0 auto; }

.cx-agents { display:grid; grid-template-columns:repeat(auto-fill,minmax(146px,1fr)); gap:8px; margin-bottom:18px; }
.cx-agent { display:flex; align-items:center; gap:9px; min-width:0; padding:9px 11px; border:1px solid var(--border-strong); border-radius:var(--radius); background:var(--surface); color:var(--text); font:inherit; font-size:12.5px; text-align:left; cursor:pointer; transition:background var(--speed), border-color var(--speed), color var(--speed); }
.cx-agent:hover { background:var(--surface-hover); }
.cx-agent:focus-visible { outline:none; box-shadow:var(--ring); }
.cx-agent[aria-pressed="true"] { border-color:var(--accent); background:var(--accent-soft); color:var(--accent-text); font-weight:600; }
.cx-agent-ico { width:24px; height:24px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border-radius:6px; background:var(--bg-sunken); color:var(--text-muted); }
.cx-agent[aria-pressed="true"] .cx-agent-ico { background:var(--surface); color:var(--accent); }
.cx-agent-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

/* A numbered walkthrough per client. Same shape as the setup wizard's, because
   it is the same job: do this, then this, and here is exactly what to paste. */
.guide { list-style:none; margin:0; padding:0; }
.guide li { display:grid; grid-template-columns:24px minmax(0,1fr); gap:13px; padding:13px 0; font-size:13.5px; line-height:1.65; }
.guide li + li { border-top:1px solid var(--hairline); }
.gn { width:24px; height:24px; border-radius:50%; background:var(--accent-soft); border:1px solid var(--accent-border); color:var(--accent-text); font-family:var(--mono); font-size:11px; font-weight:600; display:flex; align-items:center; justify-content:center; margin-top:1px; }
.guide strong { font-weight:600; }

/* The value to paste: a field, not prose. Copy is an icon; the value beside it
   supplies the rest of the sentence. */
.fieldmap { display:block; margin-top:9px; border:1px solid var(--border); border-radius:var(--radius); overflow:hidden; background:var(--surface); }
.fieldrow { display:grid; grid-template-columns:150px minmax(0,1fr) 27px; gap:12px; padding:8px 12px; font-size:12.5px; align-items:center; }
.fieldrow + .fieldrow { border-top:1px solid var(--hairline); }
.fieldrow:hover { background:var(--surface-hover); }
.fieldrow .fname { color:var(--text-muted); }
.fieldrow .fval { font-family:var(--mono); font-size:12px; word-break:break-all; }
.fcopy { display:inline-flex; align-items:center; justify-content:center; width:27px; height:27px; flex:0 0 auto; padding:0; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--surface); color:var(--text-muted); cursor:pointer; }
.fcopy:hover { border-color:var(--accent-border); background:var(--surface-hover); color:var(--accent); }
.fcopy:focus-visible { outline:none; box-shadow:var(--ring); }
.fieldmap-foot { display:flex; align-items:center; gap:10px; padding:8px 12px; border-top:1px solid var(--hairline); background:var(--surface-2); }
.fieldmap-foot .hint { flex:1 1 auto; font-size:12px; }
@media (max-width:560px) { .fieldrow { grid-template-columns:minmax(0,1fr) 27px; gap:2px 10px; } .fieldrow .fname { grid-column:1/-1; } }

/* The freshly minted key: the one time it is ever visible. */
.cx-reveal { display:flex; align-items:flex-start; gap:12px; margin-bottom:0; }
.cx-reveal-ico { width:28px; height:28px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border-radius:7px; background:var(--surface); border:1px solid var(--accent-border); color:var(--accent-text); }
.cx-reveal-body { flex:1 1 auto; min-width:0; }

@media (max-width:620px) {
  .cx-key { grid-template-columns:32px minmax(0,1fr) auto; row-gap:6px; }
  .cx-key-stats { grid-column:2 / -1; grid-row:2; justify-content:flex-start; }
  .cx-key-stats span { text-align:left; }
  .cx-key .cx-icon-btn { grid-column:3; grid-row:1; }
}

/* A screenshot from the client's own documentation. Loaded from their servers,
   which is the one place this panel reaches outside itself -- hence the
   caption saying so, and the graceful collapse when it does not load. */
.shot { display:block; width:100%; margin-top:11px; border:1px solid var(--border); border-radius:var(--radius); background:var(--bg-sunken); }
.shot-cap { display:block; margin-top:6px; font-size:11.5px; color:var(--text-faint); line-height:1.5; }

/* ---------- empty state ---------- */
.empty { text-align:center; padding:34px 20px; color:var(--text-muted); }
.empty-title { font-size:14.5px; font-weight:600; color:var(--text); margin-bottom:6px; }
.empty-hint { max-width:52ch; margin:0 auto; font-size:13px; line-height:1.6; }

/* ---------- toasts ---------- */
#toasts { position:fixed; right:18px; bottom:18px; width:340px; display:flex; flex-direction:column; gap:8px; z-index:90; }
.toast { padding:11px 14px; border-radius:var(--radius); border:1px solid var(--border); background:var(--surface); box-shadow:var(--shadow-lg); font-size:13px; cursor:pointer; animation:toast-in 160ms ease-out; }
.toast.error { background:var(--danger-soft); color:var(--danger-text); border-color:var(--danger); }
.toast.ok { background:var(--ok-soft); color:var(--ok); border-color:transparent; }
.toast.out { opacity:0; transition:opacity 160ms; }
@keyframes toast-in { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }

/* ---------- auth pages ---------- */
.auth-wrap { min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }
.auth-card { width:100%; max-width:410px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-lg); padding:28px; }
.auth-brand { margin-bottom:20px; }
.auth-brand .brand-eyebrow { color:var(--text-faint); }
.auth-brand .brand-name { font-size:20px; }
.auth-card h1 { margin:0 0 4px; font-size:17px; font-weight:650; letter-spacing:-.02em; }
.auth-card p.sub { margin:0 0 18px; color:var(--text-muted); font-size:13px; line-height:1.6; }
.auth-card label.field { margin-bottom:14px; flex:1 1 auto; }
.auth-card button.primary { width:100%; padding:10px; }
dialog::backdrop { background:rgba(0,0,0,.55); backdrop-filter:blur(2px); }
dialog.auth-card { margin:auto; border:1px solid var(--border); color:var(--text); }
dialog.custom-dialog { max-width:720px; width:calc(100vw - 32px); padding:22px 24px 24px; max-height:calc(100vh - 32px); overflow:auto; }
dialog.custom-dialog .panel-head { border-bottom:0; padding-top:0; }
dialog.custom-dialog button.primary { width:auto; padding:9px 16px; }
dialog.custom-dialog label.field { margin-bottom:0; }

/* ---------- add / edit a provider: pick, connect, models ----------
   Three numbered steps in one dialog, the shape every router uses for a
   provider add. The model list is a tick list read from the endpoint, so the
   status line under Connect is the only place a failure has to be read. */
.cp-sec { border-top:1px solid var(--hairline); padding-top:15px; margin-top:15px; }
.cp-sec:first-of-type { border-top:0; padding-top:0; margin-top:0; }
.cp-sec-head { display:flex; align-items:center; gap:9px; margin-bottom:10px; }
.cp-n { width:20px; height:20px; flex:0 0 auto; border-radius:50%; border:1px solid var(--border-strong); background:var(--bg-sunken);
  color:var(--text-muted); font-family:var(--mono); font-size:11px; font-weight:600; display:flex; align-items:center; justify-content:center; }
.cp-title { font-size:13px; font-weight:600; letter-spacing:-.01em; }
.cp-sec-note { margin-left:auto; font-size:12px; }
.cp-presets { display:grid; grid-template-columns:repeat(auto-fill,minmax(168px,1fr)); gap:8px; margin-top:9px; max-height:212px; overflow:auto; }
.cp-preset { text-align:left; padding:8px 11px; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--surface);
  color:var(--text); font:inherit; cursor:pointer; min-width:0; transition:background var(--speed), border-color var(--speed); }
.cp-preset:hover { background:var(--surface-hover); }
.cp-preset:focus-visible { outline:none; box-shadow:var(--ring); }
.cp-preset[aria-pressed="true"] { border-color:var(--accent); background:var(--accent-soft); }
.cp-preset b { display:block; font-size:13px; font-weight:600; letter-spacing:-.01em; }
.cp-preset span { display:block; margin-top:1px; font-family:var(--mono); font-size:10.5px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cp-status-row { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-top:9px; min-height:18px; }
.cp-status { font-size:12.5px; color:var(--text-muted); }
.cp-status.ok { color:var(--ok); }
.cp-status.bad { color:var(--danger-text); }
.cp-models { max-height:210px; overflow:auto; border:1px solid var(--border); border-radius:var(--radius); background:var(--bg-sunken); }
.cp-model { display:flex; align-items:center; gap:9px; padding:6px 11px; border-bottom:1px solid var(--hairline);
  font-family:var(--mono); font-size:12px; cursor:pointer; }
.cp-model:last-child { border-bottom:none; }
.cp-model:hover { background:var(--surface-hover); }
.cp-model input { width:auto; flex:0 0 auto; }
.cp-model span { min-width:0; overflow-wrap:anywhere; }
.cp-model .cp-mid { flex:1 1 auto; font-size:12.5px; }
.cp-model .cp-meta { flex:0 0 auto; font-family:var(--mono); font-size:11px; color:var(--text-muted); white-space:nowrap; }
.cp-model .flag { flex:0 0 auto; font-family:var(--font); font-size:9.5px; font-weight:700; letter-spacing:.06em; }
.cp-model .flag.free { color:var(--ok); }
.cp-empty { padding:16px 12px; font-size:12.5px; color:var(--text-faint); text-align:center; }
.auth-error { background:var(--danger-soft); color:var(--danger-text); border:1px solid var(--danger); border-radius:var(--radius-sm); padding:9px 12px; font-size:13px; margin-bottom:16px; }
.auth-note { margin-top:18px; padding-top:16px; border-top:1px solid var(--border); font-size:12.5px; color:var(--text-muted); line-height:1.6; }

/* ---------- mobile ---------- */
.backdrop { display:none; position:fixed; inset:0; background:rgba(15,23,42,.5); z-index:60; }
.backdrop.visible { display:block; }
.topbar { display:none; }
@media (max-width: 900px) {
  .shell { display:block; }
  .rail { position:fixed; top:0; left:0; height:100vh; transform:translateX(-100%); transition:transform var(--speed) ease-out; z-index:70; box-shadow:var(--shadow-lg); }
  .rail.open { transform:translateX(0); }
  .topbar { display:flex; align-items:center; gap:10px; padding:8px 12px; position:sticky; top:0; z-index:50; background:var(--rail); color:var(--rail-text); }
  .topbar-title { font-size:13.5px; font-weight:600; flex:1 1 auto; }
  .phead-side { gap:22px; }
}
@media (max-width: 720px) {
  .phead { padding:18px 16px 16px; }
  .body { padding:16px; }
  /* A flex column lets a wide child (a code block, an unbreakable URL) push
     the whole page sideways unless its items are allowed to shrink. */
  .body > * { min-width:0; max-width:100%; }
  .panel-pad, .panel-head { padding-left:16px; padding-right:16px; }
  .row-form > * { width:100%; }
  #toasts { left:12px; right:12px; bottom:12px; width:auto; }
  .endpoint code { font-size:15px; }
  /* Grid rows become stacked cards; the column header has nothing to head. */
  .row-head { display:none; }
  .row { grid-template-columns:1fr !important; gap:7px; padding:14px 16px; }
  .row > * { display:flex; align-items:baseline; justify-content:space-between; gap:12px; min-width:0; overflow-wrap:anywhere; }
  .row > *::before { content:attr(data-label); font-size:11.5px; color:var(--text-muted); font-family:var(--font); flex:0 0 auto; }
  .row > .mark { display:none; }
  /* The header is a tight flex row; letting it wrap drops the key pool and
     the switch to a second line instead of off the right edge. */
  .svc-head { flex-wrap:wrap; }
  .svc-meta { flex-wrap:wrap; gap:8px; }
  .svc-url { white-space:normal; word-break:break-all; }
}
@media (prefers-reduced-motion: reduce) { * { animation-duration:.01ms !important; transition-duration:.01ms !important; } }

/* A dialog opened over the page: the Reports per-alias configuration status. */
.pop-veil { position:fixed; inset:0; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px; }
.pop-card { background:var(--surface); border:1px solid var(--border-strong); border-radius:14px; max-width:520px; width:100%; padding:18px 20px; box-shadow:0 18px 50px rgba(0,0,0,.45); max-height:calc(100vh - 40px); overflow:auto; }
.pop-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; }
.pop-head .prov { font-weight:600; font-size:15px; }
.pop-x { border:none; background:transparent; color:var(--text-faint); cursor:pointer; font-size:15px; padding:4px 8px; border-radius:8px; }
.pop-x:hover { color:var(--text); background:var(--surface-hover); }
/* ---- Get serving: the Overview checklist ---- */
.step-mark { width:20px; height:20px; border-radius:50%; border:1px solid var(--border-strong);
  display:flex; align-items:center; justify-content:center; font-size:11px; color:var(--text-faint); }
.step-mark.done { border-color:var(--ok); background:var(--ok-soft); color:var(--ok); }

/* ---- Overview dashboard ----
   A monitoring surface, not a setup wizard: the first screen answers "is it
   working, what did it do, where is the value" before anything else. Numbers
   are mono and tabular so they line up, and the accent stays reserved for
   state -- the cards carry a thin state rail instead of a coloured card. */
.ov-phead { align-items:center; }
.ov-meta { display:flex; align-items:center; gap:9px; font-family:var(--mono); font-size:11px; color:var(--text-faint); white-space:nowrap; }
.ov-meta .live { width:7px; height:7px; border-radius:50%; background:var(--ok); box-shadow:0 0 0 3px var(--ok-soft); }

.status-banner { display:flex; align-items:center; gap:14px; padding:15px 18px; border-radius:var(--radius-lg);
  border:1px solid var(--border-strong); background:var(--surface); flex-wrap:wrap; }
.status-banner .sb-mark { width:34px; height:34px; flex:0 0 auto; border-radius:10px; display:flex; align-items:center;
  justify-content:center; background:var(--surface-2); color:var(--text-muted); }
.status-banner .sb-mark svg { width:18px; height:18px; }
.status-banner .sb-body { flex:1 1 320px; min-width:0; }
.status-banner .sb-title { font-size:14px; font-weight:600; letter-spacing:-.01em; }
.status-banner .sb-sub { margin-top:2px; font-size:12.5px; color:var(--text-muted); line-height:1.6; }
.status-banner.ok { border-color:var(--ok); background:var(--ok-soft); }
.status-banner.ok .sb-mark { background:var(--ok-soft); color:var(--ok); }
.status-banner.ok .sb-sub { color:var(--ok); }
.status-banner.warn { border-color:var(--warn); background:var(--warn-soft); }
.status-banner.warn .sb-mark { background:var(--warn-soft); color:var(--warn); }
.status-banner.bad { border-color:var(--danger); background:var(--danger-surface); }
.status-banner.bad .sb-mark { background:var(--danger-soft); color:var(--danger-text); }
.status-banner.bad .sb-title { color:var(--danger-text); }

.kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(178px,1fr)); gap:14px; }
.kpi { position:relative; min-width:0; background:var(--surface); border:1px solid var(--border);
  border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); padding:15px 17px 14px; overflow:hidden; }
.kpi::before { content:""; position:absolute; top:0; bottom:0; left:0; width:2px; background:var(--accent); opacity:0; }
.kpi.ok::before { background:var(--ok); opacity:1; }
.kpi.warn::before { background:var(--warn); opacity:1; }
.kpi.bad::before { background:var(--danger); opacity:1; }
.kpi-top { display:flex; align-items:center; gap:9px; }
.kpi-icon { width:27px; height:27px; flex:0 0 auto; border-radius:8px; display:flex; align-items:center; justify-content:center;
  background:var(--accent-soft); color:var(--accent-text); }
.kpi-icon svg { width:15px; height:15px; }
.kpi-icon.ok { background:var(--ok-soft); color:var(--ok); }
.kpi-icon.warn { background:var(--warn-soft); color:var(--warn); }
.kpi-icon.bad { background:var(--danger-soft); color:var(--danger-text); }
.kpi-label { font-family:var(--mono); font-size:10px; font-weight:500; letter-spacing:.12em; color:var(--text-muted); text-transform:uppercase; }
.kpi-value { margin-top:11px; font-family:var(--mono); font-size:28px; font-weight:500; letter-spacing:-.03em;
  line-height:1.1; font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.kpi-value .unit { margin-left:2px; font-size:14px; color:var(--text-muted); letter-spacing:0; }
.kpi-sub { margin-top:7px; font-size:12px; color:var(--text-muted); line-height:1.5; }
b.good, .kpi-sub b.good { color:var(--ok); font-weight:600; }
b.bad, .kpi-sub b.bad { color:var(--danger-text); font-weight:600; }
.kpi-spark { display:block; width:100%; height:20px; margin-top:9px; overflow:visible; }
.usage-track { display:inline-block; width:44px; height:5px; border-radius:3px; background:var(--track);
  overflow:hidden; margin-right:8px; vertical-align:middle; }
.usage-track span { display:block; height:100%; border-radius:3px; background:var(--accent); }

.legend { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.legend span { display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:var(--text-muted); }
.legend i { width:8px; height:8px; border-radius:2px; background:var(--accent); }
.legend i.fail { background:var(--danger); }

.ov-tabs { display:inline-flex; align-items:center; gap:2px; padding:3px; border:1px solid var(--border-strong);
  border-radius:8px; background:var(--surface-2); }
.ov-tabs button { border:none; background:transparent; color:var(--text-muted); font:inherit; font-size:12px;
  padding:5px 11px; border-radius:6px; cursor:pointer; white-space:nowrap; }
.ov-tabs button:hover { color:var(--text); }
.ov-tabs button[aria-pressed="true"] { background:var(--surface); color:var(--text); font-weight:500; box-shadow:var(--shadow-sm); }
.ov-tabs button:focus-visible { outline:none; box-shadow:var(--ring); }

.ov-foot-grid { display:grid; grid-template-columns:1.4fr 1fr; gap:18px; }
.ov-foot-grid > * { min-width:0; }
@media (max-width:1040px) { .ov-foot-grid { grid-template-columns:1fr; } }
.quick-done { display:flex; align-items:center; gap:12px; padding:18px 20px; }
.quick-done .qd-mark { width:30px; height:30px; flex:0 0 auto; border-radius:50%; background:var(--ok-soft);
  color:var(--ok); display:flex; align-items:center; justify-content:center; }
.quick-done .qd-mark svg { width:17px; height:17px; }
.quick-done .qd-body { flex:1 1 auto; min-width:0; }
.quick-done b { font-size:13.5px; font-weight:600; }
.quick-done p { margin:2px 0 0; font-size:12.5px; color:var(--text-muted); }
.ov-quick { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding-top:13px; padding-bottom:13px; }
.site-card { padding:18px 20px; }
.site-card .sc-figures { display:flex; gap:26px; margin:14px 0 12px; flex-wrap:wrap; }
.site-card .sc-fig b { display:block; font-family:var(--mono); font-size:22px; font-weight:500; letter-spacing:-.02em; }
.site-card .sc-fig span { font-family:var(--mono); font-size:10px; letter-spacing:.12em; color:var(--text-faint); text-transform:uppercase; }
@media (max-width:720px) {
  .kpi-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .ov-tabs { max-width:100%; overflow:auto; }
}
@media (max-width:460px) { .kpi-grid { grid-template-columns:1fr; } }
.report-tools { display:flex; align-items:flex-end; gap:12px; flex-wrap:wrap; }
.report-tools .field { flex:1 1 280px; max-width:440px; }
.report-tools > .eyebrow { margin:0 0 9px auto; }
.report-tabs { display:flex; width:max-content; max-width:100%; gap:4px; padding:4px; overflow-x:auto;
  border:1px solid var(--border); border-radius:11px; background:var(--surface-2); }
.report-tab { display:inline-flex; flex:0 0 auto; align-items:center; gap:8px; border:0; border-radius:8px;
  padding:7px 10px; background:transparent; color:var(--text-muted); font:inherit; font-size:12.5px; cursor:pointer; white-space:nowrap; }
.report-tab:hover { color:var(--text); background:var(--surface-hover); }
.report-tab.active { color:var(--text); background:var(--surface); box-shadow:var(--shadow-sm); font-weight:600; }
.report-tab span { color:var(--text-faint); font-family:var(--mono); font-size:10.5px; }
.report-panel { overflow:hidden; }
.report-panel .panel-head { align-items:center; }
.report-panel .panel-head .hint { margin-top:4px; }
.report-table-scroll { max-height:min(62vh,680px); overflow:auto; }
.report-table-head { position:sticky; top:0; z-index:2; }
.report-row .cell-name { font-weight:550; }
.report-targets { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.report-status { display:inline-flex; align-items:center; border:1px solid var(--border); border-radius:999px;
  padding:3px 8px; font-size:10.5px; font-weight:650; white-space:nowrap; }
.report-status.operational { color:var(--ok); border-color:color-mix(in srgb, var(--ok) 45%, transparent); background:var(--ok-soft); }
.report-status.degraded { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 45%, transparent); background:var(--warn-soft); }
.report-status.down { color:var(--danger-text); border-color:color-mix(in srgb, var(--danger) 45%, transparent); background:var(--danger-soft); }
.report-status.unknown { color:var(--text-muted); }
.report-alias-trigger { display:inline-flex; align-items:center; gap:4px; padding:0; border:0; background:transparent;
  color:var(--accent-text); font:inherit; cursor:pointer; text-align:left; }
.report-alias-trigger:hover code { text-decoration:underline; text-underline-offset:3px; }
.report-alias-trigger:focus-visible { outline:none; border-radius:4px; box-shadow:var(--ring); }
.report-config-dialog { max-width:760px; }
.report-config-note { margin:0 0 12px; }
.report-config-list { display:grid; gap:7px; max-height:min(65vh,560px); overflow:auto; margin:0; padding:0; list-style:none; }
.report-config-item { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 11px;
  border:1px solid var(--border); border-radius:9px; background:var(--surface-2); }
.report-config-model { display:flex; align-items:flex-start; gap:9px; min-width:0; }
.report-config-order { display:grid; place-items:center; width:22px; height:22px; flex:0 0 auto; border-radius:6px;
  background:var(--surface); color:var(--text-faint); font:11px var(--mono); }
.report-config-model > div { display:grid; gap:3px; min-width:0; }
.report-config-model strong { font-size:12px; font-weight:600; overflow-wrap:anywhere; }
.report-config-model code { color:var(--text-muted); font-size:10.5px; overflow-wrap:anywhere; }
.report-config-states { display:flex; justify-content:flex-end; gap:5px; flex-wrap:wrap; }
.report-config-badge { display:inline-flex; align-items:center; padding:3px 7px; border:1px solid var(--border);
  border-radius:999px; color:var(--text-muted); font-size:10px; white-space:nowrap; }
.report-config-badge.ready { color:var(--ok); border-color:color-mix(in srgb, var(--ok) 35%, transparent); background:var(--ok-soft); }
.report-config-badge.off { color:var(--danger-text); border-color:color-mix(in srgb, var(--danger) 30%, transparent); background:var(--danger-soft); }
.report-config-badge.unknown { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 35%, transparent); background:var(--warn-soft); }
@media (max-width:720px) {
  .report-tools > .eyebrow { margin:0 0 4px; }
  .report-panel .panel-head { align-items:flex-start; }
  .report-config-item { align-items:flex-start; flex-direction:column; }
  .report-config-states { justify-content:flex-start; padding-left:31px; }
}

/* ---- Playground ---- */
textarea { resize:vertical; min-height:96px; line-height:1.6; font-family:var(--font); }
.play-out { white-space:pre-wrap; }
.chat-picker { display:flex; align-items:center; gap:8px; flex:1 1 auto; min-width:0; position:relative; }
.chat-model-btn { flex:1 1 auto; min-width:0; display:flex; align-items:center; justify-content:space-between; gap:8px;
  background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text);
  font:inherit; font-size:13.5px; padding:7px 10px; cursor:pointer; text-align:left; }
.chat-model-btn:hover { background:var(--surface-hover); }
.chat-model-label { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.chat-chev { display:inline-flex; color:var(--text-muted); transition:transform .15s ease; }
.chat-picker.open .chat-chev { transform:rotate(180deg); }
.chat-menu { position:absolute; top:calc(100% + 6px); left:0; z-index:60; width:min(340px, calc(100vw - 100px));
  background:var(--surface); border:1px solid var(--border); border-radius:var(--radius); box-shadow:var(--shadow);
  padding:8px; }
.chat-menu input[type="search"] { width:100%; background:var(--bg-sunken); border:1px solid var(--border);
  border-radius:var(--radius-sm); color:var(--text); font:inherit; font-size:13px; padding:7px 9px; }
.chat-menu input[type="search"]:focus { outline:none; border-color:var(--accent-border); box-shadow:var(--ring); }
.chat-menu-list { display:flex; flex-direction:column; gap:2px; margin-top:8px; max-height:280px; overflow-y:auto; }
.chat-opt { display:flex; align-items:center; justify-content:space-between; gap:10px; width:100%; background:none;
  border:0; color:var(--text); font:inherit; font-size:13.5px; text-align:left; padding:8px 10px;
  border-radius:var(--radius-sm); cursor:pointer; }
.chat-opt:hover { background:var(--surface-hover); }
.chat-opt.selected { background:var(--bg-sunken); font-weight:600; }
.chat-opt-check { color:var(--accent-text); font-size:12px; flex:0 0 auto; }
.chat-menu-empty { padding:10px; color:var(--text-muted); font-size:13px; }
.msg-reason { margin-bottom:8px; border-left:2px solid var(--hairline); padding-left:10px; color:var(--text-muted); font-size:12.5px; }
.msg-reason summary { cursor:pointer; font-weight:600; }
.msg-reason p { margin:6px 0 0; white-space:pre-wrap; }

/* ---- Models: cards, not a table ---- */
/* The figure strip reads as one bar, not five cards adrift. Dividers come from
   a 1px gap over a border-coloured backdrop, so they draw in BOTH directions --
   per-cell border-right dangled once the strip wrapped to a second row. */
.mstats { display:flex; flex-wrap:wrap; gap:1px; border:1px solid var(--border); border-radius:var(--radius);
  background:var(--border); box-shadow:var(--shadow-sm); overflow:hidden; }
.mstats > div { flex:1 1 120px; padding:12px 16px; display:flex; flex-direction:column; gap:1px;
  background:var(--surface); min-width:0; }
.mstats b { font-size:20px; font-weight:600; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.mstats span { font-size:10.5px; font-weight:600; letter-spacing:.07em; text-transform:uppercase; color:var(--text-faint); }
/* Two filter rows: the primary (search, provider, sort) carries the count on
   the right; the secondary holds the refinements, quieter and closer. */
.mmt-primary { margin-bottom:8px; }
.mmt-primary .search { flex:1 1 320px; max-width:none; }
.mmt-secondary { margin-bottom:14px; }
.mmt-secondary .filter { font-size:12px; padding:6px 11px; }
.mmt-secondary select { padding:6px 10px; }
.mcards { display:grid; grid-template-columns:repeat(auto-fill,minmax(268px,1fr)); gap:12px; }
.mcard { border:1px solid var(--border); border-radius:var(--radius); background:var(--surface); padding:13px 14px;
  display:flex; flex-direction:column; gap:9px; box-shadow:var(--shadow-sm);
  transition:border-color var(--speed), box-shadow var(--speed), transform var(--speed); }
.mcard:hover { border-color:var(--border-strong); box-shadow:var(--shadow); }
.mcard.off { opacity:.6; }
.mcard-top { display:flex; align-items:flex-start; gap:10px; justify-content:space-between; }
.mcard-id { flex:1 1 auto; min-width:0; text-align:left; font-family:var(--mono,ui-monospace,monospace); font-size:12.5px;
  font-weight:600; color:var(--text); background:transparent; border:none; cursor:pointer; overflow-wrap:anywhere;
  line-height:1.35; padding:0; }
.mcard-id:hover { color:var(--accent-text); }
.mcard-meta { display:flex; align-items:center; gap:8px; justify-content:space-between; }
.mcard-svc { display:inline-flex; align-items:center; gap:7px; font-size:11.5px; color:var(--text-muted);
  background:transparent; border:none; cursor:pointer; padding:0; font-family:inherit; }
.mcard-svc:hover { color:var(--text); }
.mcard-tier { font-size:9px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; color:var(--text-faint);
  border:1px solid var(--border); border-radius:var(--radius-pill); padding:1px 7px; }
.mcard-facts { display:flex; gap:12px; margin:0; flex-wrap:wrap; row-gap:6px; }
.mcard-facts > div { min-width:0; }
.mcard-facts dt { font-size:9.5px; font-weight:600; letter-spacing:.06em; text-transform:uppercase; color:var(--text-faint); }
.mcard-facts dd { margin:2px 0 0; font-size:12.5px; font-variant-numeric:tabular-nums; color:var(--text-muted); }
.mcard-facts dd.ok { color:var(--ok); }
.mcard-caps { display:flex; gap:5px; flex-wrap:wrap; }
.mcard-caps span { font-size:9px; font-weight:700; letter-spacing:.06em; color:var(--accent-text);
  background:var(--accent-soft); border-radius:var(--radius-pill); padding:2px 7px; }
.mcard-also { font-size:11px; color:var(--text-faint); overflow-wrap:anywhere; }

/* ---- Playground: a conversation, not a form ---- */
/* The composer sits at the bottom of the SCREEN, not at the bottom of a card
   the page has to scroll to reach: the chat column takes the viewport minus
   the header strip above it (phead + body padding), and the page's own bottom
   padding gives way so the column ends 16px above the fold, not 72. */
.body:has(.chat) { padding-bottom:16px; }
.chat { display:flex; flex-direction:column; gap:0; border:1px solid var(--border); border-radius:var(--radius-lg);
  background:var(--surface); box-shadow:var(--shadow-sm); overflow:hidden; position:relative;
  /* The thread scrolls, the page does not: a chat that pushes its own composer
     off the screen is a chat nobody uses twice. */
  height:calc(100dvh - 154px); min-height:400px; }
@media (max-width: 900px) { .chat { height:calc(100dvh - 196px); min-height:340px; } }
.chat-head { display:flex; align-items:center; gap:12px; padding:12px 16px; border-bottom:1px solid var(--hairline);
  flex-wrap:wrap; row-gap:10px; background:var(--surface-2); }
.chat-model { display:flex; align-items:center; gap:9px; flex:1 1 260px; min-width:0; }
.chat-model > span { font-size:10.5px; font-weight:600; letter-spacing:.07em; text-transform:uppercase; color:var(--text-faint); }
.chat-model input { flex:1 1 auto; min-width:0; font-family:var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace); font-size:12.5px;
  background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text); padding:7px 10px; }
.chat-model input:focus { outline:none; border-color:var(--accent-border); box-shadow:var(--ring); }
.chat-opts { display:flex; gap:12px; align-items:flex-end; flex-wrap:wrap; padding:12px 16px; border-bottom:1px solid var(--hairline);
  background:var(--bg-sunken); }
.chat-opts textarea { min-height:52px; }
.chat-wrap { position:relative; flex:1 1 auto; display:flex; min-height:0; }
.chat-scroll { flex:1 1 auto; min-height:0; min-width:0; overflow-y:auto; overscroll-behavior:contain; padding:20px 16px 14px;
  display:flex; flex-direction:column; gap:16px; scroll-behavior:smooth; }
/* A short thread sticks to the bottom, above the composer, the way every chat
   app leaves it: the newest exchange is what is on screen, not a screenful of
   empty surface under a greeting. margin-top:auto does it without JS, and
   the moment the thread outgrows the box it scrolls normally. */
.chat-thread { margin-top:auto; display:flex; flex-direction:column; gap:16px; width:100%; }
/* The way back down when the reader has scrolled up into history. It appears
   only then (and counts replies that land meanwhile), because a button that
   is always there is furniture, not affordance. */
.chat-pill { position:absolute; left:50%; bottom:12px; transform:translate(-50%,6px); z-index:6;
  display:inline-flex; align-items:center; gap:6px; font:inherit; font-size:12px; font-weight:600; color:var(--text);
  background:var(--surface); border:1px solid var(--border-strong); border-radius:var(--radius-pill); padding:6px 13px;
  cursor:pointer; box-shadow:var(--shadow); opacity:0; pointer-events:none;
  transition:opacity var(--speed), transform var(--speed), background var(--speed); }
.chat-wrap.show-pill .chat-pill { opacity:1; pointer-events:auto; transform:translate(-50%,0); }
.chat-pill:hover { background:var(--surface-hover); }
.chat-pill:focus-visible { outline:none; box-shadow:var(--ring); }
.chat-pill svg { color:var(--accent-text); }
.chat-welcome { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; text-align:center;
  margin:auto; padding:28px 12px; max-width:640px; }
.chat-mark { width:44px; height:44px; border-radius:50%; display:flex; align-items:center; justify-content:center;
  background:var(--accent-soft); color:var(--accent-text); border:1px solid var(--accent-border); }
.chat-welcome h3 { font-size:17px; font-weight:600; letter-spacing:-.01em; }
.chat-welcome p { font-size:13px; color:var(--text-muted); }
.chat-suggests { display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:6px; }
.chat-suggests button { font:inherit; font-size:12.5px; color:var(--text-muted); background:var(--surface-2);
  border:1px solid var(--border); border-radius:var(--radius-pill); padding:6px 13px; cursor:pointer;
  transition:color var(--speed), background var(--speed), border-color var(--speed); }
.chat-suggests button:hover { color:var(--text); border-color:var(--border-strong); background:var(--surface-hover); }
.msg { display:flex; gap:11px; align-items:flex-start; }
.msg-avatar { flex:0 0 26px; width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center;
  font-size:9.5px; font-weight:700; letter-spacing:.02em; background:var(--bg-sunken); color:var(--text-muted);
  border:1px solid var(--border); }
.msg.bot .msg-avatar { background:var(--accent-soft); color:var(--accent-text); border-color:var(--accent-border); }
.msg.err .msg-avatar { background:var(--danger-soft); color:var(--danger-text); border-color:var(--danger); }
.msg-body { flex:1 1 auto; min-width:0; display:flex; flex-direction:column; gap:5px; }
.msg-text { font-size:13.5px; line-height:1.65; white-space:pre-wrap; overflow-wrap:anywhere; color:var(--text); }
/* Yours on the right, theirs on the left plain: the arrangement every chat
   app uses, because the avatar column is what the eye scans to tell whose
   turn it is, and two left-aligned stacks read as one list. */
.msg.user { flex-direction:row-reverse; }
.msg.user .msg-body { flex:0 1 auto; max-width:82%; align-items:flex-end; }
.msg.user .msg-text { background:var(--bg-sunken); border:1px solid var(--border); border-radius:var(--radius);
  padding:9px 12px; align-self:flex-end; max-width:100%; }
.msg.user .msg-tools { justify-content:flex-end; }
.msg.err .msg-text { color:var(--danger-text); }
.msg-tools { display:flex; gap:6px; opacity:0; transition:opacity var(--speed); }
.msg:hover .msg-tools, .msg:focus-within .msg-tools { opacity:1; }
.ghost.tiny { padding:2px 8px; font-size:11px; border-color:transparent; }
.ghost.tiny:hover { border-color:var(--border); }
.chat-meta { font-size:11px; color:var(--text-faint); margin-top:4px; }
.chat-attempts { margin-top:7px; border:1px solid var(--border); border-radius:var(--radius-sm); overflow:hidden; }
.chat-attempts > div { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) minmax(0,2fr); gap:10px;
  padding:6px 10px; font-size:11.5px; border-top:1px solid var(--hairline); }
.chat-attempts > div:first-child { border-top:none; }
.msg-text.typing { display:flex; gap:4px; align-items:center; height:22px; }
.msg-text.typing span { width:6px; height:6px; border-radius:50%; background:var(--text-faint); animation:tp 1.1s infinite ease-in-out; }
.msg-text.typing span:nth-child(2) { animation-delay:.15s; }
.msg-text.typing span:nth-child(3) { animation-delay:.3s; }
@keyframes tp { 0%,80%,100% { opacity:.25; transform:translateY(0); } 40% { opacity:1; transform:translateY(-3px); } }
.chat-composer { display:flex; gap:10px; align-items:flex-end; padding:12px 16px 6px; border-top:1px solid var(--hairline);
  background:var(--surface); }
.chat-composer textarea { flex:1 1 auto; min-height:44px; max-height:200px; resize:none !important; overflow-y:auto; line-height:1.55; font-family:var(--font);
  background:var(--surface-2); border:1px solid var(--border); border-radius:var(--radius); color:var(--text);
  padding:11px 13px; font-size:13.5px; }
.chat-composer textarea:focus { outline:none; border-color:var(--accent-border); box-shadow:var(--ring); }
.chat-composer .send { width:44px; height:44px; display:flex; align-items:center; justify-content:center; padding:0;
  border-radius:var(--radius); }
.chat-hint { font-size:11px; color:var(--text-faint); text-align:center; padding:0 16px 11px; }
`;

// src/panel/client.js
var CLIENT = String.raw`
(function () {
  var state = {
    data: null, tab: 'overview', logs: [], conn: 'poll',
    // Accordions default closed: with 27 services an all-open page is a wall of
    // key fields, and the two that actually need one are lost in it.
    openSvc: {}, modelSearch: '', modelFlags: {}, modelCtx: '', modelCost: '', modelBand: '', modelSort: '',
    modelProvider: '', svcSearch: '', svcFilter: '',
    logQuery: '', logStatus: '', logFormat: '', logStream: false, logBusy: false, logOpen: {},
    reports: null, reportBusy: false, reportError: '', reportQuery: '', reportSection: 'models',
    // Settings is one page per concern: general (catalog + routing), access
    // (the site, plans, payments), behaviour (read-only) and maintenance.
    settingsTab: 'general',
    agent: 'kilo', freshKey: null, customForm: null,
    // Overview service-health view: what is serving beats what is waiting on a
    // key, but the operator can flip to the other two without leaving the page.
    ovHealth: 'serving',
    // A key the admin pastes back in so every example on the page reads with
    // their real value. Held in this page only -- keys are stored as hashes,
    // so the gateway itself could not fill these in even if it wanted to.
    pastedKey: '',
    // The Playground: one real request through the gateway from the panel, so
    // "does any of this work" is answerable before a client is configured.
    play: { model: 'prism', prompt: '', system: '', maxTokens: 1024, temperature: '', reasoningEffort: '', pickerOpen: false, pickerQuery: '', pickerFocus: false, busy: false, showOpts: false, messages: [], atBottom: true, unseen: 0 }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ico(paths, size) {
    var s = size || 15;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }
  var ICON_COPY = '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';
  var ICON_TRASH = '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>';
  var ICON_CHEVR = '<polyline points="9 18 15 12 9 6"/>';
  var ICON_X = '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>';
  var ICON_INFO = '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>';
  // Overview KPI glyphs. Kept as 24x24 paths so ico() renders them like every
  // other panel icon -- no extra markup in the cards themselves.
  var ICO_REQ = '<path d="M3 3v18h18"/><path d="m6.5 15 3.5-4 3 3 5-6"/>';
  var ICO_CHECK = '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>';
  var ICO_CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>';
  var ICO_HASH = '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 16.5h8"/>';
  var ICO_COIN = '<circle cx="12" cy="12" r="9"/><path d="M15.5 9.4c-.8-1-1.9-1.6-3.3-1.6-1.8 0-3.2.9-3.2 2.2s1.4 2.1 3.2 2.1 3.2.9 3.2 2.2-1.4 2.2-3.2 2.2c-1.4 0-2.5-.6-3.3-1.6"/><path d="M12 5.8v12.4"/>';
  var ICO_SHIELD = '<path d="M12 2.5 20 6v6c0 5-3.4 8-8 9.5C7.4 20 4 17 4 12V6l8-3.5Z"/><path d="m9 12 2 2 4-4"/>';

  function fmt(n) { return (n || 0).toLocaleString(); }
  // Tokens read better rounded: 1.2M, 340k, 980.
  function fmtTokens(n) {
    n = n || 0;
    if (n >= 1e6) return (Math.round(n / 1e5) / 10) + 'M';
    if (n >= 1e4) return Math.round(n / 1e3) + 'k';
    if (n >= 1e3) return (Math.round(n / 100) / 10) + 'k';
    return String(n);
  }
  function fmtUsd(n) {
    n = Number(n) || 0;
    if (n === 0) return '$0';
    if (n < 0.01) return '$' + n.toFixed(4);
    return '$' + n.toFixed(2);
  }
  function relTime(iso) {
    if (!iso) return 'never';
    var d = Math.round((Date.now() - Date.parse(iso)) / 1000);
    if (!isFinite(d)) return 'never';
    if (d < 0) return 'in ' + Math.abs(d) + 's';
    if (d < 60) return d + 's ago';
    if (d < 3600) return Math.round(d / 60) + 'm ago';
    if (d < 86400) return Math.round(d / 3600) + 'h ago';
    return Math.round(d / 86400) + 'd ago';
  }
  // The other direction: how long until an ISO time, for a clock the panel
  // shows on a switched-off key.
  function untilTime(iso) {
    var d = Math.round((Date.parse(iso) - Date.now()) / 1000);
    if (!isFinite(d) || d <= 0) return 'now';
    if (d < 60) return 'in ' + d + 's';
    if (d < 3600) return 'in ' + Math.round(d / 60) + 'm';
    if (d < 86400) return 'in ' + Math.round(d / 3600) + 'h';
    return 'in ' + Math.round(d / 86400) + 'd';
  }
  function initials(name) { return String(name || '?').replace(/[^a-z0-9]/gi, '').slice(0, 2); }

  function toast(text, isError) {
    var box = document.getElementById('toasts');
    var el = document.createElement('div');
    el.className = 'toast ' + (isError ? 'error' : 'ok');
    el.setAttribute('role', isError ? 'alert' : 'status');
    el.textContent = text;
    el.title = 'Click to dismiss';
    box.appendChild(el);
    var kill = function () {
      if (!el.parentNode) return;
      el.className += ' out';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 160);
    };
    el.addEventListener('click', kill);
    setTimeout(kill, isError ? 7000 : 4000);
  }

  function api(path, opts) {
    opts = opts || {};
    return fetch(path, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'content-type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (r.status === 401) { location = '/panel/login'; throw new Error('signed out'); }
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error((j.error && j.error.message) || j.error || ('HTTP ' + r.status));
        return j;
      });
    });
  }

  // The last state payload, verbatim. A background refresh whose payload is
  // byte-identical changes nothing on screen, and rebuilding the DOM for it is
  // how the panel earned its reputation for jumping: every SSE 'changed'
  // event (one per logged request) used to re-render all 350 model cards.
  var lastRaw = null;
  function load() {
    return api('/panel/api/state').then(function (d) {
      try { lastRaw = JSON.stringify(d); } catch (_) { lastRaw = null; }
      state.data = d; render();
      if (state.tab === 'reports' && !state.reports && !state.reportBusy) refreshReports();
    })
      .catch(function (e) { toast(e.message, true); });
  }

  /* ================= shared bits ================= */

  var ICON = {
    search: '<circle cx="7.8" cy="7.8" r="4.8"/><path d="M11.4 11.4 15.5 15.5"/>',
    caret: '<path d="M6.5 3.5 12 9l-5.5 5.5"/>',
    warn: '<path d="M9 2.5 1.8 15.5h14.4L9 2.5Z"/><path d="M9 7v3.6"/>',
    arrow: '<path d="M3 9h12"/><path d="M11 5l4 4-4 4"/>',
    chart: '<path d="M2.5 15.5h13"/><path d="M5 15.5V9"/><path d="M9 15.5V5"/><path d="M13 15.5v-6"/>',
    bolt: '<path d="M7 2.5 3.5 10h3.6L6 15.5 12.5 7.5H9L10.2 2.5Z"/>',
    down: '<path d="M9 2v12.5"/><path d="m3.8 10 5.2 5.2L14.2 10"/>',
    send: '<path d="M2.5 9 15.5 3 12 15.5 9 10.2 2.5 9Z"/>',
    settings: '<line x1="2" y1="5" x2="16" y2="5"/><circle cx="6" cy="5" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="9" x2="16" y2="9"/><circle cx="12" cy="9" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="13" x2="16" y2="13"/><circle cx="8" cy="13" r="1.6" fill="currentColor" stroke="none"/>'
  };
  function svg(name, size, extra) {
    return '<svg width="' + (size || 14) + '" height="' + (size || 14) + '" viewBox="0 0 18 18" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"' +
      (extra || '') + '>' + ICON[name] + '</svg>';
  }
  function empty(title, hint) {
    return '<div class="empty"><div class="empty-title">' + esc(title) + '</div><div class="empty-hint">' + esc(hint) + '</div></div>';
  }
  function pageHead(title, sub, side) {
    return '<div class="phead"><div class="phead-main"><h1>' + esc(title) + '</h1>' +
      (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (side ? '<div class="phead-side">' + side + '</div>' : '') + '</div>';
  }

  /* ================= overview ================= */

  // A tiny 24-hour trace behind the Requests card. Failures stack into the
  // same line, so a bad hour is a spike and needs no separate legend here.
  function sparkline(m) {
    if (!m || !m.total_24h || !m.buckets) return '';
    var b = m.buckets, n = b.length;
    var peak = Math.max.apply(null, b) || 1;
    var W = 100, H = 20;
    var pts = b.map(function (v, i) {
      return (i * W / (n - 1 || 1)).toFixed(1) + ',' + (H - Math.max(1, (v / peak) * (H - 2))).toFixed(1);
    }).join(' ');
    return '<svg class="kpi-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<polygon points="0,' + H + ' ' + pts + ' ' + W + ',' + H + '" fill="var(--accent-soft)" stroke="none"/>' +
      '<polyline points="' + pts + '" fill="none" stroke="var(--accent)" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg>';
  }

  function kpiCard(icon, tone, value, unit, label, sub, extra) {
    return '<div class="kpi' + (tone ? ' ' + tone : '') + '">' +
      '<div class="kpi-top"><span class="kpi-icon' + (tone ? ' ' + tone : '') + '">' + ico(icon) + '</span>' +
      '<span class="kpi-label">' + esc(label) + '</span></div>' +
      '<div class="kpi-value">' + value + (unit ? '<span class="unit">' + esc(unit) + '</span>' : '') + '</div>' +
      (extra || '') + '<div class="kpi-sub">' + sub + '</div></div>';
  }

  // Reachable the way the ROUTER means it, not the way the key count reads: a
  // pool whose every key is dead or switched off can never answer. Counting
  // such a service as ready is how this page once said "ready to serve" while
  // every request was failing.
  function isServing(p) {
    return !!p.enabled && p.circuit !== 'OPEN' && (p.keyless || (p.keys || []).some(function (k) {
      return !k.rejected && !k.off && !k.auto;
    }));
  }

  function viewOverview(d) {
    var m = d.metrics || {};
    var cfg = d.config;
    var u = d.usage_24h || null;
    var tokens24 = u ? (u.prompt_tokens + u.completion_tokens) : 0;
    var failed24 = failCount(m);
    var saved = u ? Math.max(0, (u.list_usd || 0) - (u.cost_usd || 0)) : 0;

    var ready = d.providers.filter(isServing);
    var liveKeys = d.api_keys.filter(function (k) { return !k.revoked; }).length;
    var serving = !!cfg && ready.length > 0 && liveKeys > 0;
    var open = openCircuits(d);
    // Only the operator's own services missing a key are a problem. The
    // read-only catalog carries dozens of unkeyed entries by design — those
    // are options, not faults, and must not turn a healthy gateway amber.
    var ownNoKey = d.providers.filter(function (p) { return p.custom && !p.keyless && !p.key_count; }).length;
    var ownPaused = d.providers.filter(function (p) { return p.custom && !p.enabled; }).length;

    var why = !d.providers.length ? 'No services yet — add one under Services; this gateway ships empty.'
      : !ready.length ? 'Add a key under Services — services are listed, but nothing can be served without a working credential of your own.'
      : !liveKeys ? 'Create a key under Connect. There is no open mode, so /v1/* stays closed until one exists.'
      : 'Routing across ' + ready.length + ' service' + (ready.length === 1 ? '' : 's') + ' on your own keys' +
        (cfg ? ' · ' + cfg.provider_count + ' services, ' + fmt(cfg.model_count) + ' models' : '') + '.';

    // Header: endpoint and readiness. The figures moved into the KPI row,
    // where they have room to be read instead of crowding the page title.
    var h = '<div class="phead ov-phead"><div class="phead-main">' +
      '<div class="eyebrow" style="margin-bottom:8px">Your gateway endpoint</div>' +
      '<div class="endpoint"><code>' + esc(location.origin) + '</code>' +
      '<span class="state-pill' + (serving ? '' : ' down') + '"><span class="dot"></span>' + (serving ? 'READY' : 'NOT READY') + '</span>' +
      '<button class="secondary" id="btnCopyEndpoint">Copy</button></div>' +
      '<p>' + esc(why) + '</p></div>' +
      '<div class="phead-side"><div class="ov-meta"><span class="live"></span>LIVE · REFRESHES 10S</div></div></div>';

    h += '<div class="body">';

    // 1. Operational status: one read on "can it serve right now".
    var attentionCount = open + ownNoKey + ownPaused;
    var tone = (!serving || open) ? 'bad' : (attentionCount ? 'warn' : 'ok');
    var statusTitle = tone === 'ok' ? 'All systems operational'
      : tone === 'bad' ? (!d.providers.length ? 'Nothing configured yet' : open ? 'A service circuit is open' : 'Gateway is not ready to serve')
      : 'Your services need attention';
    var statusSub = !d.providers.length
      ? 'Add the endpoint you subscribe to under Services — this gateway ships with an empty catalog.'
      : ready.length + ' services serving · ' + liveKeys + ' gateway key' + (liveKeys === 1 ? '' : 's') +
        (cfg ? ' · ' + fmt(cfg.model_count) + ' models available' : '') +
        (open ? ' · <b class="bad">' + open + ' circuit open</b>' : '') +
        (ownNoKey ? ' · ' + ownNoKey + ' of your services need a key' : '') +
        (ownPaused ? ' · ' + ownPaused + ' of your services paused' : '');
    h += '<div class="status-banner ' + tone + '">' +
      '<span class="sb-mark">' + ico(ICO_SHIELD) + '</span>' +
      '<div class="sb-body"><div class="sb-title">' + statusTitle + '</div><div class="sb-sub">' + statusSub + '</div></div>' +
      '<button class="secondary" data-goto="services">' + (tone === 'ok' ? 'Manage services' : 'Review services') + '</button></div>';

    // 2. KPI row: what the gateway did, and what it saved, in the last 24h.
    h += '<div class="kpi-grid">' +
      kpiCard(ICO_REQ, failed24 ? 'warn' : '', fmt(m.total_24h || 0), '', 'Requests · 24h',
        failed24 ? '<b class="bad">' + fmt(failed24) + ' failed</b> of ' + fmt(m.total_24h || 0) + ' calls' : 'No failed calls recorded',
        sparkline(m)) +
      kpiCard(ICO_CHECK, m.total_24h ? (m.success_rate >= 99 ? 'ok' : (m.success_rate < 90 ? 'bad' : 'warn')) : '',
        m.total_24h && m.success_rate != null ? fmt(m.success_rate) : '—', m.total_24h && m.success_rate != null ? '%' : '',
        'Success rate', m.total_24h ? 'Across ' + fmt(m.total_24h) + ' logged calls' : 'Waiting for first request') +
      kpiCard(ICO_CLOCK, m.p99 > 10000 ? 'bad' : m.p99 > 3000 ? 'warn' : '',
        m.p50 ? fmt(m.p50) : '—', m.p50 ? 'ms' : '', 'Median latency',
        m.p99 ? 'p95 ' + fmt(m.p95) + ' · p99 ' + fmt(m.p99) + ' ms' : 'No latency recorded yet') +
      kpiCard(ICO_HASH, '', tokens24 ? fmtTokens(tokens24) : '—', '', 'Tokens · 24h',
        tokens24 ? fmtTokens(u.prompt_tokens) + ' in · ' + fmtTokens(u.completion_tokens) + ' out' : 'No usage recorded yet') +
      kpiCard(ICO_COIN, saved > 0 ? 'ok' : '', u ? fmtUsd(u.cost_usd) : '—', '', 'Est. spend · 24h',
        saved > 0 ? '<b class="good">' + fmtUsd(saved) + ' saved</b> by free tiers' : (u ? 'List value ' + fmtUsd(u.list_usd) : 'No usage recorded yet')) +
      '</div>';

    // 3. Traffic and latency, side by side.
    h += '<div class="split">' +
      '<div class="panel"><div class="panel-head"><h3>Traffic · last 24 hours</h3>' +
      '<div class="legend"><span><i></i>success</span><span><i class="fail"></i>failed</span></div></div>' +
      '<div class="panel-pad" style="padding-top:0">' + histogram(m) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h3>Latency</h3><span class="eyebrow">percentiles · ms</span></div>' +
      '<div class="panel-pad" style="padding-top:4px">' + percentiles(m) + '</div></div>' +
      '</div>';

    // 4. Service health. What is serving leads; the operator can flip to the
    // services that need work without leaving the page.
    var attention = d.providers.filter(function (p) { return !isServing(p); });
    var view = state.ovHealth;
    var list = view === 'all' ? healthOrder(d)
      : view === 'attention' ? healthOrder({ providers: attention })
      : ready.slice().sort(function (a, b) { return (b.calls || 0) - (a.calls || 0) || b.model_count - a.model_count; });
    var hmap = {};
    (d.health || []).forEach(function (x) { hmap[x.provider_id] = x; });

    h += '<div class="panel"><div class="panel-head"><h3>Service health</h3>' +
      '<div class="ov-tabs">' +
      '<button data-ovhealth="serving" aria-pressed="' + (view === 'serving') + '">Serving · ' + ready.length + '</button>' +
      '<button data-ovhealth="attention" aria-pressed="' + (view === 'attention') + '">Not serving · ' + attention.length + '</button>' +
      '<button data-ovhealth="all" aria-pressed="' + (view === 'all') + '">All · ' + d.providers.length + '</button>' +
      '</div></div>';
    if (!list.length) {
      h += empty(view === 'serving' ? 'Nothing serving yet' : 'Nothing here',
        view === 'serving' ? 'Add a working provider key under Services and it will appear here.' : 'Every service is currently serving.');
    } else {
      h += '<div class="rows">' +
        '<div class="row-head" style="grid-template-columns:22px 1fr 120px 88px 88px 1.3fr">' +
        '<span></span><span class="eyebrow">Service</span><span class="eyebrow">Models</span>' +
        '<span class="eyebrow">Calls</span><span class="eyebrow">Success</span><span class="eyebrow">State</span></div>';
      list.slice(0, 12).forEach(function (p) {
        var st = serviceState(p);
        var hh = hmap[p.provider_id] || {};
        var okN = hh.success_count || 0, badN = hh.fail_count || 0;
        var rate = (okN + badN) ? Math.round((okN / (okN + badN)) * 100) : null;
        h += '<div class="row' + (p.enabled ? '' : ' dim') + '" style="grid-template-columns:22px 1fr 120px 88px 88px 1.3fr">' +
          '<span class="mark ' + st.tone + '"></span>' +
          '<span class="cell-name" data-label="Service"><button class="svc-link" data-open-svc="' + esc(p.provider_id) + '" title="Open keys for ' + esc(p.display_name) + '">' + esc(p.display_name) + '</button></span>' +
          '<span class="mono muted" data-label="Models">' + p.model_count + (p.free_count ? ' <span class="faint">' + p.free_count + ' free</span>' : '') + '</span>' +
          '<span class="mono muted" data-label="Calls">' + (p.calls == null ? '—' : fmt(p.calls)) + '</span>' +
          '<span class="mono muted" data-label="Success">' + (rate == null ? '—' : rate + '%') + '</span>' +
          '<span class="' + (st.tone === 'bad' ? 'faint' : 'muted') + '" data-label="State" style="font-size:12.5px' +
          (st.tone === 'bad' ? ';color:var(--danger-text)' : st.tone === 'warn' ? ';color:var(--warn)' : '') + '">' + esc(st.text) + '</span></div>';
      });
      h += '</div>';
      if (list.length > 12) {
        h += '<div class="panel-pad" style="border-top:1px solid var(--hairline);padding-top:11px;padding-bottom:11px">' +
          '<button class="secondary" data-goto="services">View all ' + d.providers.length + ' services →</button></div>';
      }
    }
    h += '</div>';

    // 5. Token spend by service/model — only when there is something to show.
    var pairs = d.usage_pairs_24h || [];
    if (u && tokens24) {
      var maxPair = pairs.reduce(function (a, r) { return Math.max(a, r.tokens || 0); }, 1);
      h += '<div class="panel"><div class="panel-head"><h3>Where the tokens went · 24h</h3><span class="eyebrow">' +
        fmtTokens(u.prompt_tokens) + ' in · ' + fmtTokens(u.completion_tokens) + ' out · ' +
        (saved > 0 ? '<b class="good">' + fmtUsd(saved) + ' saved</b> by free tiers' : 'spend ' + fmtUsd(u.cost_usd)) + '</span></div>';
      if (pairs.length) {
        h += '<div class="rows"><div class="row-head" style="grid-template-columns:1fr 1fr 80px 100px 110px">' +
          '<span class="eyebrow">Service</span><span class="eyebrow">Model</span><span class="eyebrow">Calls</span>' +
          '<span class="eyebrow">Tokens</span><span class="eyebrow">Cost · list</span></div>';
        pairs.forEach(function (r) {
          h += '<div class="row" style="grid-template-columns:1fr 1fr 80px 100px 110px">' +
            '<span class="cell-name" data-label="Service"><button class="svc-link" data-open-svc="' + esc(r.provider_id) + '">' + esc(r.provider_id) + '</button></span>' +
            '<span class="mono muted" data-label="Model">' + esc(r.model_id || '—') + '</span>' +
            '<span class="mono muted" data-label="Calls">' + fmt(r.requests) + '</span>' +
            '<span class="mono muted" data-label="Tokens"><span class="usage-track" title="' + fmtTokens(r.tokens) + '"><span style="width:' + Math.max(3, ((r.tokens || 0) / maxPair) * 100) + '%"></span></span>' + fmtTokens(r.tokens) + '</span>' +
            '<span class="mono muted" data-label="Cost · list">' + fmtUsd(r.cost_usd) +
            (r.list_usd > r.cost_usd ? ' <span class="faint">· ' + fmtUsd(r.list_usd) + '</span>' : '') + '</span></div>';
        });
        h += '</div>';
      }
      h += '<div class="panel-pad" style="border-top:1px solid var(--hairline)"><p class="hint">Token counts are the providers\' own usage figures, including on streams. Cost is those tokens at the catalog\'s list price for the pair that answered; a free pair costs $0 and its list price is what you did not pay. An estimate for comparison, never a bill.</p></div></div>';
    }

    // 6. Setup state and the public catalog side by side. A finished setup
    // collapses to one strip instead of occupying a quarter of the page.
    var steps = [
      { done: ready.length > 0, text: 'Add a provider key', tab: 'services' },
      { done: d.api_keys.some(function (k) { return !k.revoked; }), text: 'Create a gateway key', tab: 'connect' },
      { done: (m.total_24h || 0) > 0, text: 'Send the first request', tab: 'playground' }
    ];
    var left = steps.filter(function (s) { return !s.done; });
    h += '<div class="ov-foot-grid">';
    h += '<div class="panel">';
    if (!left.length) {
      h += '<div class="quick-done"><span class="qd-mark">' + ico(ICO_CHECK) + '</span>' +
        '<div class="qd-body"><b>Setup complete</b><p>Provider key, gateway key and first request are all in place. Your gateway is live.</p></div>' +
        '<button class="secondary" data-goto="activity">View activity</button></div>' +
        '<div class="panel-pad ov-quick" style="border-top:1px solid var(--hairline)">' +
        '<button class="secondary" data-goto="services">Add a service</button>' +
        '<button class="secondary" data-goto="connect">Create a key</button>' +
        '<button class="secondary" data-goto="playground">Open playground</button></div>';
    } else {
      h += '<div class="panel-head"><h3>Get serving</h3><span class="eyebrow">' + (steps.length - left.length) + ' of ' + steps.length + ' done</span></div><div class="rows">' +
        steps.map(function (s) {
          return '<div class="row" style="grid-template-columns:24px 1fr 96px">' +
            '<span class="step-mark' + (s.done ? ' done' : '') + '" aria-hidden="true">' + (s.done ? '\u2713' : '') + '</span>' +
            '<span data-label="Step" style="font-size:13px' + (s.done ? ';color:var(--text-muted);text-decoration:line-through' : '') + '">' + esc(s.text) + '</span>' +
            '<span data-label="" style="display:flex;justify-content:flex-end"><button class="secondary" data-goto="' + s.tab + '">' + (s.done ? 'Review' : 'Go') + '</button></span></div>';
        }).join('') + '</div>';
    }
    h += '</div>';

    var pub = d.storefront || { providers: 0, models: 0, free: 0 };
    h += '<div class="panel site-card"><div class="panel-head" style="padding:0"><h3>Public catalog</h3>' +
      '<span class="eyebrow">live on the site</span></div>' +
      '<p class="hint">' + (pub.providers
        ? 'What visitors see on the landing page and /models right now.'
        : 'Nothing advertised yet. Add a keyed service and the site picks it up on the next view.') + '</p>' +
      '<div class="sc-figures">' +
      '<div class="sc-fig"><b>' + fmt(pub.providers) + '</b><span>Services</span></div>' +
      '<div class="sc-fig"><b>' + fmt(pub.models) + '</b><span>Models</span></div>' +
      '<div class="sc-fig"><b>' + fmt(pub.free) + '</b><span>Free</span></div></div>' +
      '<a class="button secondary" href="/" target="_blank" rel="noopener">View public site →</a></div>';
    h += '</div>';

    // Code, schema and seed data travel with an update; the things the
    // installer typed do not -- they live in this install's database, which
    // no deploy ever overwrites. This card is how they still move: one file,
    // downloaded here, restored on any other gateway.
    h += '<div class="panel"><div class="panel-head"><h3>Backup &amp; restore</h3><span class="eyebrow">move this install anywhere</span></div>' +
      '<p class="hint">One file with your services, model names, switches and every key. Download it here and restore it on another gateway — a fresh one, or one you just updated — and the whole setup carries over. Restoring overwrites the matching settings on that install with the values in the file.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      '<button class="secondary" id="btnBackup" type="button">Download backup</button>' +
      '<button class="secondary" id="btnRestore" type="button">Restore a backup…</button>' +
      '<input type="file" id="backupFile" accept="application/json,.json" hidden>' +
      '<span class="faint" id="backupMsg" style="font-size:12.5px"></span>' +
      '</div></div>';

    h += '</div>';
    return h;
  }

  /* ================= backup + restore ================= */

  // The export endpoint answers with a download disposition; going through
  // fetch() rather than a plain link means a failure shows up as a message
  // next to the buttons instead of a JSON error page trying to download.
  function downloadBackup() {
    var msg = document.getElementById('backupMsg');
    if (msg) msg.textContent = 'Preparing the backup…';
    fetch('/panel/api/export').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tiermux-gateway-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      if (msg) msg.textContent = 'Backup downloaded — keep it somewhere safe, the keys inside are in full.';
    }).catch(function (e) {
      if (msg) msg.textContent = 'Backup failed: ' + e.message;
    });
  }

  function restoreBackup(ev) {
    var file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    var msg = document.getElementById('backupMsg');
    var b = document.getElementById('btnRestore');
    if (msg) msg.textContent = 'Restoring ' + file.name + '…';
    if (b) b.disabled = true;
    file.text().then(function (text) {
      return api('/panel/api/import', { method: 'POST', body: text });
    }).then(function (r) {
      if (msg) msg.textContent = 'Restored — ' + (r.summary || 'done') + '.';
      load(); // every tab now reflects the restored services, names and keys
    }).catch(function (e) {
      if (msg) msg.textContent = 'Restore failed: ' + e.message;
    }).then(function () { if (b) b.disabled = false; });
  }

  function failCount(m) {
    return (m.failures || []).reduce(function (n, x) { return n + x; }, 0);
  }
  function openCircuits(d) {
    return d.providers.filter(function (p) { return p.circuit === 'OPEN'; }).length;
  }
  // Trouble first: an admin opens this page to find what is wrong, not to
  // admire what is working.
  function healthOrder(d) {
    var rank = function (p) {
      if (!p.enabled) return 4;
      if (p.circuit === 'OPEN') return 0;
      if (p.circuit === 'HALF-OPEN') return 1;
      if (!p.keyless && !p.key_count) return 2;
      return 3;
    };
    return d.providers.slice().sort(function (a, b) {
      var r = rank(a) - rank(b);
      return r !== 0 ? r : b.model_count - a.model_count;
    });
  }

  // The status line is the whole point of a collapsed row: it has to say
  // whether this service can serve right now, without opening anything.
  function serviceState(p) {
    if (!p.enabled) return { tone: '', text: 'Paused — switched off here' };
    if (p.circuit === 'OPEN') {
      return { tone: 'bad', text: 'Circuit open' + (p.cooldown_until ? ' · retry ' + relTime(p.cooldown_until) : '') };
    }
    if (p.circuit === 'HALF-OPEN') return { tone: 'warn', text: 'Recovering' };
    if (!p.keyless && !p.key_count) return { tone: 'warn', text: 'No key yet' };
    return { tone: 'ok', text: 'Working' };
  }

  // 24-hour histogram. Failures stack on top of successes in the same column,
  // so a bad hour reads as red mass without needing a legend.
  function histogram(m) {
    if (!m || !m.total_24h) return '<div class="chart-empty">No requests in the last 24 hours</div>';
    var n = m.buckets.length, gap = 1.2, W = 100, H = 100;
    var w = (W - gap * (n - 1)) / n;
    var peak = Math.max.apply(null, m.buckets) || 1;
    var bars = '';
    for (var i = 0; i < n; i++) {
      var x = (i * (w + gap)).toFixed(2);
      var total = m.buckets[i], fail = m.failures[i] || 0;
      bars += '<rect class="track" x="' + x + '" y="0" width="' + w.toFixed(2) + '" height="' + H + '" rx="1"/>';
      if (!total) continue;
      var hh = Math.max(2, (total / peak) * H);
      var fh = (fail / total) * hh;
      bars += '<rect class="bar" x="' + x + '" y="' + (H - hh).toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + (hh - fh).toFixed(2) + '" rx="1"><title>' + total + ' requests</title></rect>';
      if (fh > 0) bars += '<rect class="bar fail" x="' + x + '" y="' + (H - fh).toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + fh.toFixed(2) + '" rx="1"><title>' + fail + ' failed</title></rect>';
    }
    return '<svg class="chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Requests per hour over the last 24 hours">' + bars + '</svg>' +
      '<div class="chart-axis"><span class="eyebrow">24h ago</span><span class="eyebrow">now</span></div>';
  }

  // Scaled against p99 so the three bars show the spread, rather than three
  // near-identical full-width bars.
  function percentiles(m) {
    if (!m || !m.p99) return '<div class="chart-empty">No latency recorded yet</div>';
    var max = m.p99 || 1;
    return [['p50', m.p50], ['p95', m.p95], ['p99', m.p99]].map(function (r) {
      var tone = r[1] > 10000 ? 'bad' : r[1] > 3000 ? 'warn' : '';
      return '<div class="pctl"><span class="pctl-label">' + r[0] + '</span>' +
        '<span class="pctl-track"><span class="pctl-fill ' + tone + '" style="width:' + Math.max(3, (r[1] / max) * 100) + '%"></span></span>' +
        '<span class="pctl-value">' + fmt(r[1]) + '</span></div>';
    }).join('');
  }

  /* ================= services ================= */

  function viewServices(d) {
    var needKey = d.providers.filter(function (p) { return !p.keyless && !p.key_count; }).length;
    var h = pageHead('Services',
      'Your keys, your infrastructure. Switching a service off removes it from routing entirely — aliases and wildcards included.',
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end"><span class="eyebrow">' + d.providers.length + ' services · ' + needKey + ' need a key</span>' +
      '<button class="primary" id="btnAddCustom">Add provider</button></div>');

    h += '<div class="body">';
    if (!d.providers.length) {
      return h + '<div class="panel">' + empty('No services', 'Add the endpoint you subscribe to with the button above: a base URL, an API key and the models you want routed.') + '</div></div>';
    }

    var q = state.svcSearch.toLowerCase();
    var sf = state.svcFilter;
    var list = servicesOrder(d).filter(function (p) {
      if (q && p.display_name.toLowerCase().indexOf(q) === -1 &&
          p.provider_id.toLowerCase().indexOf(q) === -1 &&
          p.base_url.toLowerCase().indexOf(q) === -1) return false;
      if (sf === 'needkey' && (p.keyless || p.key_count)) return false;
      if (sf === 'off' && p.enabled) return false;
      if (sf === 'down' && p.circuit !== 'OPEN') return false;
      return true;
    });

    h += '<div class="toolbar" style="margin-bottom:14px">' +
      '<div class="search">' + svg('search', 14) +
      '<input id="svcSearch" placeholder="Search service or URL" value="' + esc(state.svcSearch) + '" autocomplete="off"></div>' +
      [['needkey', 'Needs key'], ['off', 'Switched off'], ['down', 'Failing']].map(function (k) {
        return '<button class="filter" data-svcfilter="' + k[0] + '" aria-pressed="' + (sf === k[0]) + '">' + k[1] + '</button>';
      }).join('') +
      '<span class="tally eyebrow">' + list.length + ' of ' + d.providers.length + '</span>' +
      '</div>';

    if (!list.length) {
      // Search text and filters survive tab switches and re-renders, so this
      // state is easy to land in and — without an exit — looks like the panel
      // forgot its own catalog: "23 need a key" up top, zero rows below, and
      // every name click apparently doing nothing. Name the active filters (the
      // search box itself is easy to miss) and hand back a one-click escape.
      var active = [];
      if (state.svcSearch) active.push('the search "' + esc(state.svcSearch) + '"');
      if (sf === 'needkey') active.push('the Needs key filter');
      if (sf === 'off') active.push('the Switched off filter');
      if (sf === 'down') active.push('the Failing filter');
      return h + '<div class="panel"><div class="empty">' +
        '<div class="empty-title">Nothing matches</div>' +
        '<div class="empty-hint">No service matches ' + (active.length ? active.join(' and ') : 'the current view') + '.</div>' +
        (active.length ? '<div style="margin-top:14px"><button class="secondary" data-svcclear>Clear search and filters</button></div>' : '') +
        '</div></div></div>';
    }

    h += '<div>';
    // One list, your own services first: those are the rows that carry Edit
    // and Remove, and the catalog is the long tail to search when you need one
    // more. Filtered views stay flat too -- ordering is the only thing the old
    // two-group split added, and it made the same point twice.
    var grouped = !q && !sf;
    var ordered = grouped
      ? list.filter(function (p) { return p.custom; }).concat(list.filter(function (p) { return !p.custom; }))
      : list;
    if (grouped) {
      h += '<div class="svc-group"><span class="eyebrow">Services</span>' +
        '<span class="tally">' + list.length + '</span></div>' +
        '<p class="hint tight" style="margin:-2px 2px 10px">Required: base URL and at least one model id. ' +
        'The API key is optional only for a keyless endpoint. <strong>Refresh</strong>, Edit and Remove sit on your own services; ' +
        'catalog rows are read-only, and adding a service with the same id overrides one.</p>';
    }
    ordered.forEach(function (p) {
      var open = !!state.openSvc[p.provider_id];
      var st = serviceState(p);
      h += '<div class="svc' + (open ? ' open' : '') + (p.enabled ? '' : ' off') + '">';

      // Header row is a plain div. The caret and the switch are each their own
      // <button> -- an interactive element inside another is invalid HTML and
      // browsers reflow it unpredictably.
      var offNow = (p.keys || []).filter(function (k) { return k.off; }).length;
      h += '<div class="svc-head">' +
        '<button class="svc-caret" data-svc="' + esc(p.provider_id) + '" aria-expanded="' + open + '" ' +
        'aria-label="' + (open ? 'Collapse ' : 'Expand ') + esc(p.display_name) + '">' + svg('caret', 12) + '</button>' +
        '<span class="avatar ' + st.tone + '">' + esc(initials(p.display_name)) + '</span>' +
        '<div class="svc-id" data-svc-open="' + esc(p.provider_id) + '">' +
        // No per-row "yours" badge: only your own rows carry Edit and Remove,
        // which says it once and in the place it can be acted on.
        '<div class="svc-name">' + esc(p.display_name) + '</div>' +
        '<div class="svc-url">' + esc(p.base_url) + '</div></div>' +
        '<div class="svc-meta">' +
        '<span class="svc-count">' + p.model_count + ' models' + (p.free_count ? ' · ' + p.free_count + ' free' : '') +
        (p.rpm || p.rpd ? ' · ' + [p.rpm ? p.rpm + '/min' : '', p.rpd ? p.rpd + '/day' : ''].filter(Boolean).join(' ') + ' per key' : '') +
        (offNow ? ' · <span class="keyoff">' + offNow + ' key' + (offNow === 1 ? '' : 's') + ' off</span>' : '') + '</span>' +
        // Refetch sits on the row, not behind the caret: a provider that adds
        // or renames a model is the one thing that silently stops working
        // here, and the fix should not need the row opened first. An account
        // service has no /models endpoint, so there is nothing to re-read.
        (p.custom && p.api !== 'kiro' && p.api !== 'qoder' ? '<button class="secondary mini" data-refresh-custom="' + esc(p.provider_id) + '" title="Re-read this endpoint\'s model list with the stored key">Refresh</button>' : '') +
        (p.custom ? '<button class="secondary mini" data-edit-custom="' + esc(p.provider_id) + '">Edit</button>' : '') +
        (p.custom ? '<button class="secondary mini" data-del-custom="' + esc(p.provider_id) + '">Remove</button>' : '') +
        '<span class="divider"></span>' +
        '<span class="svc-state ' + st.tone + '"><span class="mark ' + st.tone + '"></span>' + esc(st.text) + '</span>' +
        '<button class="switch" role="switch" aria-checked="' + (p.enabled ? 'true' : 'false') + '" ' +
        'data-toggle-svc="' + esc(p.provider_id) + '" aria-label="' + (p.enabled ? 'Switch off ' : 'Switch on ') + esc(p.display_name) + '"></button>' +
        '</div></div>';

      if (open) {
        h += '<div class="svc-body">';
        var offCount = (p.keys || []).filter(function (k) { return k.off; }).length;
        h += '<div><div class="eyebrow" style="margin-bottom:10px">Key pool — rotated round-robin' +
          (offCount ? ' · <span class="keyoff">' + offCount + ' switched off</span>' : '') + '</div>';
        if (p.keyless) {
          h += '<p class="hint">This service needs no key — it is open.</p>';
        } else {
          h += '<div class="chips">';
          if (p.keys.length) {
            p.keys.forEach(function (k) {
              // Parked and switched-off are different sentences: one expires on
              // its own, the other waits for the installer here.
              var cls = 'keychip' + (k.off ? ' off' : (k.parked_until ? ' parked' : ''));
              h += '<span class="' + cls + '" title="' + esc(k.why || '') + '">' +
                '<input class="keylabel" data-keylabel="' + esc(p.provider_id) + '" data-idx="' + k.index +
                '" value="' + esc(k.label || '') + '" placeholder="name" autocomplete="off" aria-label="Name for key ' + esc(k.masked) + '">' +
                '<span class="keymask">' + esc(k.account || k.masked) + '</span>' +
                (k.off ? '<span class="keystate">off' + (k.auto ? ' · recheck ' + esc(untilTime(k.retry_at)) : '') + '</span>'
                  : k.parked_until ? '<span class="keystate">parked ' + esc(relTime(k.parked_until).replace(' ago', '')) + '</span>'
                  : k.expires_at ? '<span class="keystate">til ' + esc(untilTime(k.expires_at)) + '</span>' : '') +
                '<button class="keytoggle" data-toggle-key="' + esc(p.provider_id) + '" data-idx="' + k.index +
                '" data-off="' + (k.off ? '0' : '1') + '">' + (k.off ? 'on' : 'off') + '</button>' +
                '<button data-drop-key="' + esc(p.provider_id) + '" data-idx="' + k.index +
                '" aria-label="Remove key ' + esc(k.masked) + '">&times;</button></span>';
            });
          } else {
            h += '<span class="hint">No key yet — this service cannot serve anything.</span>';
          }
          h += '</div>';
          h += '<div class="row-form" style="margin-top:11px">' +
            // new-password, not off: browsers ignore autocomplete="off" on
            // password fields, so focusing this input made the password manager
            // fill the panel login (username "admin") into the nearest
            // preceding text input — the Services search box.
            '<label class="field"><input type="password" data-newkey="' + esc(p.provider_id) + '" placeholder="Paste a key" autocomplete="new-password"></label>' +
            '<label class="field"><input data-newkeylabel="' + esc(p.provider_id) + '" placeholder="name (optional)" autocomplete="off"></label>' +
            '<button class="secondary" data-add-key="' + esc(p.provider_id) + '">Add key</button></div>';
          h += '<p class="hint tight">A key that hits 429 is parked on its own — the same request moves to the next key in the pool. ' +
            'A key the service rejects twice is <strong>switched off</strong>: it takes no traffic, is asked again in the background (hourly at first, daily at most), ' +
            'and comes back on its own the moment the service accepts it. Or switch it on here yourself. A key you switch off is never asked.</p>';
        }
        h += '</div>';

        // Every model, not a 24-chip sample: "which of my providers carries
        // this model" is the question this row exists to answer, and the one
        // model an operator is looking for used to be the one cut off.
        h += '<div><div class="eyebrow" style="margin-bottom:10px">Models · all ' + fmt(p.model_count) + '</div>' +
          '<div class="chips" style="max-height:320px;overflow:auto;align-content:flex-start">' +
          p.models.map(modelChip).join('') +
          '</div></div>';
        // The one question after pasting a key. Aimed at the model this service
        // would lead with, so the first request is one click away.
        var lead = (p.models.filter(function (m) { return m.recommended; })[0] || p.models[0] || {}).model_id;
        if (lead) {
          h += '<div><div class="eyebrow" style="margin-bottom:10px">Try it</div>' +
            '<div class="row-form"><button class="secondary" data-play-model="' + esc(lead) + '">Test ' + esc(lead) + '</button>' +
            '<button class="secondary" data-add-model="' + esc(p.provider_id) + '">Add a model</button>' +
            '<span class="hint tight">The test sends one real request through the gateway in the Playground.</span></div></div>';
        }
        if (p.custom) {
          h += '<div><div class="eyebrow" style="margin-bottom:6px">Your service</div>' +
            '<p class="hint">Added here, not by the catalog. Its models carry the <strong>' + esc(p.custom_tier || 'mid') + '</strong> band you gave them, which is what <code class="inline">auto</code> ranks on. ' +
            '<strong>Refresh</strong> on the row re-reads the endpoint\'s model list; removing the service also drops its keys.</p></div>';
        }
        h += '</div>';
      }
      h += '</div>';
    });
    h += '</div></div>';
    return h;
  }

  // The Services list leads with what is serving: a working service is the
  // one an admin reaches for (to add a second key, to switch it off), and
  // the catalog carries far more services waiting on a key than keyed ones,
  // so trouble-first ordering buried every working row under forty "no key
  // yet" rows. The Overview keeps trouble first; that page exists to find
  // what is wrong.
  function servicesOrder(d) {
    var rank = function (p) {
      if (!p.enabled) return 5;
      if (p.circuit === 'OPEN') return 2;
      if (p.circuit === 'HALF-OPEN') return 1;
      if (!p.keyless && !p.key_count) return 3;
      return 0;
    };
    return d.providers.slice().sort(function (a, b) {
      var r = rank(a) - rank(b);
      if (r !== 0) return r;
      // Among working services, the ones with your own keys lead the open ones.
      if (!!a.key_count !== !!b.key_count) return a.key_count ? -1 : 1;
      return b.model_count - a.model_count;
    });
  }

  // Well-known OpenAI-compatible endpoints, so adding a provider is choosing
  // from a list and pasting a key rather than typing a base URL from memory —
  // the same first move LiteLLM and One API make of a provider add. A preset
  // fills id, name, base URL and the capability defaults; everything stays
  // editable, and "Custom" keeps the blank form for anything unlisted.
  var GATEWAY_PRESETS = [
    { id: 'openai', name: 'OpenAI', url: 'https://api.openai.com/v1', tier: 'frontier', key: 'https://platform.openai.com/api-keys', free: false, tools: true, vision: true },
    { id: 'anthropic', name: 'Anthropic (Claude)', url: 'https://api.anthropic.com', tier: 'frontier', key: 'https://console.anthropic.com/settings/keys', free: false, tools: true, vision: true, reasoning: true, api: 'anthropic' },
    { id: 'deepseek', name: 'DeepSeek', url: 'https://api.deepseek.com/v1', tier: 'strong', key: 'https://platform.deepseek.com/api_keys', free: false, tools: true, reasoning: true },
    { id: 'groq', name: 'Groq', url: 'https://api.groq.com/openai/v1', tier: 'mid', key: 'https://console.groq.com/keys', free: true, tools: true },
    { id: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', tier: 'frontier', key: 'https://openrouter.ai/settings/keys', free: true, tools: true, vision: true },
    { id: 'gemini', name: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', tier: 'frontier', key: 'https://aistudio.google.com/apikey', free: true, tools: true, vision: true, reasoning: true },
    { id: 'mistral', name: 'Mistral', url: 'https://api.mistral.ai/v1', tier: 'strong', key: 'https://console.mistral.ai/api-keys', free: true, tools: true },
    { id: 'together', name: 'Together AI', url: 'https://api.together.xyz/v1', tier: 'strong', key: 'https://api.together.ai/settings/api-keys', free: true, tools: true },
    { id: 'fireworks', name: 'Fireworks AI', url: 'https://api.fireworks.ai/inference/v1', tier: 'strong', key: 'https://fireworks.ai/account/api-keys', free: false, tools: true },
    { id: 'xai', name: 'xAI (Grok)', url: 'https://api.x.ai/v1', tier: 'frontier', key: 'https://console.x.ai', free: false, tools: true, vision: true },
    { id: 'cerebras', name: 'Cerebras', url: 'https://api.cerebras.ai/v1', tier: 'mid', key: 'https://cloud.cerebras.ai', free: true, tools: true },
    { id: 'sambanova', name: 'SambaNova', url: 'https://api.sambanova.ai/v1', tier: 'mid', key: 'https://cloud.sambanova.ai', free: true, tools: true },
    { id: 'nvidia', name: 'NVIDIA NIM', url: 'https://integrate.api.nvidia.com/v1', tier: 'strong', key: 'https://build.nvidia.com', free: true, tools: true },
    // Account services: the pool key is a login token set (not a static API
    // key), the model set is fixed, and Test connection becomes Test account.
    { id: 'kiro', name: 'Kiro (Amazon Q)', url: 'https://runtime.us-east-1.kiro.dev', tier: 'strong', api: 'kiro', account: true, free: true, tools: true, reasoning: true,
      models: ['claude-sonnet-4.5', 'claude-opus-4.5', 'prism', 'deepseek-3.2', 'glm-5', 'minimax-m2.5', 'minimax-m2.1', 'qwen3-coder-next'],
      hint: 'Log in once with the Kiro IDE, then open ~/.aws/sso/cache/kiro-auth-token.json and paste the WHOLE file (or just its refreshToken).' },
    { id: 'qoder', name: 'Qoder', url: 'https://gateway.qoder.com.cn', tier: 'strong', api: 'qoder', account: true, free: true, tools: true,
      models: ['Qwen3.8-Max-Preview', 'Qwen3.7-Max', 'Qwen3.7-Plus', 'Qwen3.6-Flash', 'DeepSeek-V4-Pro', 'DeepSeek-V4-Flash', 'GLM-5.2', 'Kimi-K2.7-Code', 'MiniMax-M2.7'],
      hint: 'Paste the PAT from the Qoder CLI SDK (docs.qoder.com → CLI → SDK authentication). Sessions renew on their own.' },
    { id: 'ollama', name: 'Ollama (local)', url: 'http://localhost:11434/v1', tier: 'mid', keyless: true, free: true, tools: true },
    { id: 'lmstudio', name: 'LM Studio (local)', url: 'http://localhost:1234/v1', tier: 'mid', keyless: true, free: true, tools: true },
    { id: 'vllm', name: 'vLLM (self-hosted)', url: 'http://localhost:8000/v1', tier: 'mid', keyless: true, free: true, tools: true }
  ];

  // Step 1 when ADDING: pick the provider out of the known list. Every router
  // starts a provider add this way — search, click, paste a key — so nobody has
  // to remember a base URL. Editing hides it: the fields are already filled and
  // a stray click would overwrite them.
  function providerPicker() {
    return '<div class="cp-sec"><div class="cp-sec-head"><span class="cp-n">1</span><span class="cp-title">Provider</span>' +
      '<span class="hint cp-sec-note">pick one, or use a custom endpoint</span></div>' +
      '<input id="cpPresetSearch" placeholder="Search — deepseek, groq, ollama…" autocomplete="off">' +
      '<div class="cp-presets" id="cpPresets">' +
      GATEWAY_PRESETS.map(function (p, i) {
        return '<button type="button" class="cp-preset" data-preset="' + i + '" data-name="' + esc((p.name + ' ' + p.id).toLowerCase()) + '" aria-pressed="false">' +
          '<b>' + esc(p.name) + '</b><span>' + esc(p.url.replace(/^https?:\/\//, '')) + '</span></button>';
      }).join('') +
      '<button type="button" class="cp-preset" data-preset="-1" data-name="custom anything else" aria-pressed="false">' +
      '<b>Custom endpoint</b><span>anything OpenAI-compatible</span></button>' +
      '</div>' +
      '<div class="eyebrow" style="margin-top:13px">From the TierMux catalog <span class="faint">— the full provider list; refresh with <code class="inline">npm run known:update</code></span></div>' +
      '<div class="cp-presets" id="cpKnown"><div class="cp-empty">loading the reference list…</div></div>' +
      '</div>';
  }

  // The cost band a model falls into from its per-million prices. Shared by
  // the Models tab and the Add-provider dialog so a row cannot read as Free in
  // one and "under $2" in the other. The average of input and output is what
  // is bucketed; a free model is its own band, and a pair carrying no prices
  // at all is unset rather than free.
  function costBand(free, inputPrice, outputPrice) {
    if (free) return 'free';
    var input = Number(inputPrice) || 0;
    var output = Number(outputPrice) || 0;
    if (!input && !output) return 'unset';
    var avg = (input + output) / 2;
    return avg < 0.5 ? 'lt05' : (avg < 2 ? 'lt2' : 'gte2');
  }
  var COST_BANDS = [['free', 'Free'], ['lt05', 'under $0.50'], ['lt2', '$0.50 – $2'], ['gte2', '$2 and up'], ['unset', 'price not set']];
  var CTX_FLOORS = [['32768', '32k+'], ['131072', '128k+'], ['204800', '200k+'], ['1048576', '1M+']];

  // One labelled select; the caller wires its own handler and decides when
  // the value is read.
  function selectHtml(id, label, first, opts, current) {
    return '<select id="' + id + '" aria-label="' + label + '">' +
      '<option value=""' + (!current ? ' selected' : '') + '>' + first + '</option>' +
      opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(current) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select>';
  }

  // One row of the Add-provider model list: a tick plus whatever the listing
  // said about the model — FREE or its prices, context, and the capability
  // letters (T / V / R). The data attributes are what the filters read; a row
  // with no information carries none, so a filter hides it rather than
  // guessing on its behalf.
  function cpModelRow(info, on) {
    var id = typeof info === 'string' ? info : info.model_id;
    var attrs = 'data-mid="' + esc(id) + '"';
    var extras = '';
    if (info && typeof info === 'object') {
      attrs += ' data-mfree="' + (info.free ? '1' : '0') + '"' +
        ' data-mtools="' + (info.tools ? '1' : '0') + '"' +
        ' data-mvision="' + (info.vision ? '1' : '0') + '"' +
        ' data-mreason="' + (info.reasoning ? '1' : '0') + '"' +
        ' data-mctx="' + (info.context_window || 0) + '"' +
        ' data-mcost="' + costBand(info.free, info.input_price, info.output_price) + '"';
      if (info.free) extras += '<span class="flag free">FREE</span>';
      else if (Number(info.input_price) > 0 || Number(info.output_price) > 0) extras += '<span class="cp-meta">$' + esc(info.input_price) + ' / $' + esc(info.output_price) + '</span>';
      if (info.context_window) extras += '<span class="cp-meta">' + Math.round(info.context_window / 1024) + 'k</span>';
      var caps = [];
      if (info.tools) caps.push('T');
      if (info.vision) caps.push('V');
      if (info.reasoning) caps.push('R');
      if (caps.length) extras += '<span class="cp-meta">' + caps.join(' ') + '</span>';
    } else {
      attrs += ' data-mfree="0" data-mtools="0" data-mvision="0" data-mreason="0" data-mctx="0" data-mcost="unset"';
    }
    return '<label class="cp-model" ' + attrs + '><input type="checkbox" data-cp-model value="' + esc(id) + '"' + (on ? ' checked' : '') + '>' +
      '<span class="cp-mid">' + esc(id) + '</span>' + extras + '</label>';
  }

  function splitIds(text) {
    return String(text || '').split(/[\n,]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  // Add (or edit: same id replaces) an OpenAI-compatible endpoint of the
  // installer's own. Ollama, vLLM, LM Studio, a company proxy, a paid
  // provider the free-tier catalog does not carry.
  //
  // Three steps, the shape every other router uses: choose the provider, prove
  // the connection with the key, then tick the models the endpoint lists. The
  // model list comes from the endpoint itself — there is no second place to
  // keep it in step.
  function customServiceForm(d) {
    var f = state.customForm || {};
    var n = (d.custom_providers || []).length;
    var editing = !!(f.provider_id && f.editing);
    var saved = f.models || [];
    // On an edit, what the endpoint listed but the operator left unticked
    // comes back unticked: visible, not routed, one click from being routed.
    var declined = editing ? (f.declined || []) : [];
    var step = editing ? 1 : 2;
    return '<div class="panel-head" style="padding-left:0;padding-right:0"><h3>' + (editing ? 'Edit ' + esc(f.display_name || f.provider_id) : 'Add a provider') + '</h3>' +
      '<span class="eyebrow">' + n + ' of ' + (d.custom_limit || 32) + ' · OpenAI-compatible</span></div>' +
      (editing ? '' : providerPicker()) +

      '<div class="cp-sec">' +
      '<div class="cp-sec-head"><span class="cp-n">' + step + '</span><span class="cp-title">Connect</span></div>' +
      '<div class="row-form">' +
      '<label class="field">Id<input id="cpId" value="' + esc(f.provider_id || '') + '" placeholder="ollama" autocomplete="off"' + (editing ? ' readonly' : '') + '></label>' +
      '<label class="field">Name<input id="cpName" value="' + esc(f.display_name || '') + '" placeholder="Ollama on my laptop" autocomplete="off"></label>' +
      '<label class="field" style="flex:2 1 320px">Base URL<input id="cpUrl" value="' + esc(f.base_url || '') + '" placeholder="http://localhost:11434/v1" autocomplete="off"></label>' +
      // The wire protocol. Almost everything is OpenAI-compatible; the native
      // Anthropic shape is what keeps thinking blocks and prompt caching
      // working when the key behind it is Anthropic's own. Kiro and Qoder are
      // account services: the "key" is a login token set, the model set is
      // fixed, and Test connection becomes Test account.
      '<label class="field">API shape<select id="cpApi">' +
      '<option value="openai"' + (!f.api || f.api === 'openai' ? ' selected' : '') + '>OpenAI-compatible</option>' +
      '<option value="anthropic"' + (f.api === 'anthropic' ? ' selected' : '') + '>Anthropic (native)</option>' +
      '<option value="kiro"' + (f.api === 'kiro' ? ' selected' : '') + '>Kiro / Amazon Q (account)</option>' +
      '<option value="qoder"' + (f.api === 'qoder' ? ' selected' : '') + '>Qoder (account)</option>' +
      '</select></label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px;align-items:flex-end">' +
      '<label class="field"><span id="cpKeyLabel">API key</span> <span class="faint" id="cpKeyHint">(empty for a keyless endpoint)</span>' +
      '<input id="cpKey" type="password" placeholder="sk-…" autocomplete="new-password"></label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto;padding-bottom:9px">' +
      '<input type="checkbox" id="cpKeyless" style="width:auto"' + (f.keyless ? ' checked' : '') + '> keyless</label>' +
      '<button class="secondary" id="btnTestCustom">Test connection</button>' +
      '</div>' +
      '<div class="cp-status-row"><span id="cpStatus" class="cp-status" role="status" aria-live="polite"></span>' +
      '<a id="cpKeyLink" target="_blank" rel="noopener" style="display:none;font-size:12.5px;white-space:nowrap"></a></div>' +
      '<p class="hint tight" id="cpKeyNote" style="display:none;margin-top:4px"></p>' +
      '</div>' +

      '<div class="cp-sec">' +
      '<div class="cp-sec-head"><span class="cp-n">' + (step + 1) + '</span><span class="cp-title">Models</span>' +
      '<span class="eyebrow" id="cpModelCount" style="margin-left:auto"></span></div>' +
      '<div class="toolbar" style="margin-bottom:8px">' +
      '<input id="cpModelSearch" placeholder="Filter models" autocomplete="off" style="flex:1 1 200px">' +
      '<button class="filter" data-cpflag="free" aria-pressed="false">Free</button>' +
      '<button class="filter" data-cpflag="tools" aria-pressed="false">Tools</button>' +
      '<button class="filter" data-cpflag="vision" aria-pressed="false">Vision</button>' +
      '<button class="filter" data-cpflag="reasoning" aria-pressed="false">Reasoning</button>' +
      selectHtml('cpCtxSel', 'Minimum context', 'Context: any', CTX_FLOORS, '') +
      selectHtml('cpCostSel', 'Cost band', 'Cost: any', COST_BANDS, '') +
      '<button class="filter" id="cpAll" type="button">Select all</button>' +
      '<button class="filter" id="cpNone" type="button">None</button>' +
      '</div>' +
      '<div class="cp-models" id="cpModels">' +
      ((saved.length || declined.length)
        ? saved.map(function (m) { return cpModelRow(m, true); }).join('') +
          declined.map(function (m) { return cpModelRow(m, false); }).join('')
        : '<div class="cp-empty">Test the connection and the endpoint\'s models appear here, ticked. Or type ids by hand below.</div>') +
      '</div>' +
      '<label class="field" style="margin-top:10px">Model ids the endpoint does not list <span class="faint">(optional — one per line or comma-separated)</span>' +
      '<textarea id="cpExtra" rows="2" placeholder="deepseek-chat, deepseek-reasoner" autocomplete="off"></textarea></label>' +
      '<p class="hint tight">Only ticked models are routed. <strong>Refresh</strong> on a saved service adds what the endpoint lists newly; it never brings back a model you left unticked. ' +
      'Context, price and capabilities are read from the endpoint\'s own model list where it publishes them — nothing to type here; adjust a single model later under Models. ' +
      'On Cloudflare Workers a <code class="inline">localhost</code> URL is unreachable — use a tunnel or the Docker/Node build for a local model.</p>' +
      '</div>' +

      '<div class="row-form" style="margin-top:16px">' +
      '<span style="flex:1"></span>' +
      '<button class="ghost" id="btnCancelCustom">Cancel</button>' +
      '<button class="primary" id="btnSaveCustom">' + (editing ? 'Save changes' : 'Add provider') + '</button>' +
      '</div>';
  }

  // The form lives in a <dialog>, opened from the Services head or a
  // service's Edit button, so the page itself stays a list. Buttons inside
  // are wired here rather than in wire(): the dialog is not part of #view.
  function openCustomDialog(prefill) {
    state.customForm = prefill ? Object.assign({ editing: true }, prefill) : null;
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card custom-dialog';
    dlg.innerHTML = customServiceForm(state.data || {});
    document.body.appendChild(dlg);
    var close = function () {
      state.customForm = null;
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
    };
    var el = function (id) { return dlg.querySelector('#' + id); };
    var v = function (id) { var x = el(id); return x ? x.value.trim() : ''; };
    var listEl = el('cpModels');
    var statusEl = el('cpStatus');
    var setStatus = function (text, tone) {
      statusEl.textContent = text || '';
      statusEl.className = 'cp-status' + (tone ? ' ' + tone : '');
    };
    var rows = function () { return Array.prototype.slice.call(listEl.querySelectorAll('.cp-model')); };    var boxes = function () { return Array.prototype.slice.call(listEl.querySelectorAll('input[data-cp-model]')); };
    var ticked = function () { return boxes().filter(function (x) { return x.checked; }).map(function (x) { return x.value; }); };
    var count = function () {
      var all = boxes().length;
      el('cpModelCount').textContent = all ? ticked().length + ' of ' + all + ' ticked' : 'none listed yet';
    };
    // Service-wide defaults the server still stores, now without asking: the
    // preset's judgement (or, on an edit, the values the service was saved
    // with) is the fallback every listed model starts from, and the
    // endpoint's own per-model listing overrides it row by row. Quality band,
    // context and limits are per-model material — the Models tab editor is
    // where they are adjusted, not this dialog.
    var svcDefaults = { tier: 'mid', context_window: '', free: true, tools: true, vision: false, reasoning: false, rpm: '', rpd: '' };
    if (state.customForm && state.customForm.editing) {
      var pf = state.customForm;
      svcDefaults = { tier: pf.tier || 'mid', context_window: pf.context_window || '', free: pf.free !== false,
        tools: pf.tools !== false, vision: !!pf.vision, reasoning: !!pf.reasoning, rpm: pf.rpm || '', rpd: pf.rpd || '' };
    }
    // What each model carries, by id: seeded from the edit prefill, from every
    // discovery read, or a bare id typed by hand. The save sends the object
    // when one is known, so a listing's price and capabilities survive.
    var known = Object.create(null);
    var seedInfo = function (m) {
      var info = typeof m === 'string' ? { model_id: m } : m;
      if (info && info.model_id) known[info.model_id] = Object.assign({}, known[info.model_id], info);
    };
    ((state.customForm && state.customForm.models) || []).forEach(seedInfo);
    ((state.customForm && state.customForm.declined) || []).forEach(seedInfo);
    // Filters combine: the search, the capability chips and the two selects
    // all narrow the same list, and Select all / None act on what survives.
    var cpFlags = { free: false, tools: false, vision: false, reasoning: false };
    var cpCtxVal = '';
    var cpCostVal = '';
    var visible = function (row) { return row.style.display !== 'none'; };
    var filterModels = function () {
      var q = v('cpModelSearch').toLowerCase();
      rows().forEach(function (row) {
        var ok = true;
        if (q && row.getAttribute('data-mid').toLowerCase().indexOf(q) === -1) ok = false;
        if (ok && cpFlags.free && row.getAttribute('data-mfree') !== '1') ok = false;
        if (ok && cpFlags.tools && row.getAttribute('data-mtools') !== '1') ok = false;
        if (ok && cpFlags.vision && row.getAttribute('data-mvision') !== '1') ok = false;
        if (ok && cpFlags.reasoning && row.getAttribute('data-mreason') !== '1') ok = false;
        if (ok && cpCtxVal && Number(row.getAttribute('data-mctx') || 0) < Number(cpCtxVal)) ok = false;
        if (ok && cpCostVal && row.getAttribute('data-mcost') !== cpCostVal) ok = false;
        row.style.display = ok ? '' : 'none';
      });
    };
    listEl.addEventListener('change', count);
    count();

    el('cpModelSearch').addEventListener('input', filterModels);
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-cpflag]'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-cpflag');
        cpFlags[k] = !cpFlags[k];
        b.setAttribute('aria-pressed', cpFlags[k] ? 'true' : 'false');
        filterModels();
      });
    });
    var cpCtxSel = el('cpCtxSel');
    if (cpCtxSel) cpCtxSel.addEventListener('change', function () { cpCtxVal = cpCtxSel.value; filterModels(); });
    var cpCostSel = el('cpCostSel');
    if (cpCostSel) cpCostSel.addEventListener('change', function () { cpCostVal = cpCostSel.value; filterModels(); });
    // Select all / None act on what the filter shows, so "deepseek" + Select all
    // is how you keep three models out of a list of four hundred.
    el('cpAll').addEventListener('click', function () {
      rows().filter(visible).forEach(function (r) { r.querySelector('input').checked = true; });
      count();
    });
    el('cpNone').addEventListener('click', function () {
      rows().filter(visible).forEach(function (r) { r.querySelector('input').checked = false; });
      count();
    });

    // One call does both jobs the other routers split into "test" and "sync":
    // the endpoint's /models is the proof that the key works AND the model
    // list, so a green status line means the service is ready to save.
    //
    // Reading the SAME endpoint again keeps every tick where it is: an untick
    // is a decision, and a second read (a key pasted after the first, a
    // keyless box ticked) must not undo it. A different base URL is a
    // different endpoint, and its list starts over. On an edit the form opens
    // on the saved endpoint's list, so that is what the list was read from.
    var listedFrom = state.customForm ? { url: state.customForm.base_url, api: state.customForm.api } : null;
    var sync = function (btn) {
      var url = v('cpUrl');
      var apiShape = v('cpApi');
      if (!url) { setStatus('Base URL first — the models are read from that endpoint.', 'bad'); return Promise.resolve(); }
      if (apiShape === 'kiro' || apiShape === 'qoder') {
        setStatus('Account services carry a fixed model set — nothing to discover. Test account verifies the token.');
        return Promise.resolve();
      }
      var same = !!listedFrom &&
        String(listedFrom.url || '').replace(/\/+$/, '') === url.replace(/\/+$/, '') && (listedFrom.api || 'openai') === apiShape;
      // The state each id comes back with, and the ticked ids to keep in front
      // when the endpoint does not list them: one typed by hand would
      // otherwise leave the form without being seen.
      var was = Object.create(null);
      var tickedNow = [];
      if (same) {
        boxes().forEach(function (x) {
          was[x.value] = x.checked;
          if (x.checked) tickedNow.push(x.value);
        });
      }
      setStatus('Asking ' + url.replace(/\/+$/, '') + (apiShape === 'anthropic' ? '/v1/models…' : '/models…'));
      return api('/panel/api/custom-providers/discover', {
        // The id lets an edit fetch with the key already stored: the panel
        // never gets the secret back to re-send it. A known pick adds the
        // reference provider, so unsaid fields are filled from the dataset.
        method: 'POST', body: { base_url: url, api_key: v('cpKey'), provider_id: v('cpId'), api: apiShape, known_provider: knownAlias || undefined }
      }).then(function (r) {
        var found = r.models || [];
        var listed = Object.create(null);
        var rows = found.map(function (info) {
          var id = typeof info === 'string' ? info : info.model_id;
          listed[id] = true;
          seedInfo(info);
          return cpModelRow(known[id], !same || was[id] !== false);
        });
        if (same) {
          rows = tickedNow.filter(function (id) { return !listed[id]; })
            .map(function (id) { seedInfo(id); return cpModelRow(known[id], true); })
            .concat(rows);
        }
        listEl.innerHTML = rows.length ? rows.join('')
          : '<div class="cp-empty">The endpoint answered but listed no models — type the ids by hand below.</div>';
        listedFrom = { url: url, api: apiShape };
        count();
        filterModels();
        setStatus('Connected · ' + found.length + ' model' + (found.length === 1 ? '' : 's') + ' listed' +
          (found.length > 200 ? ' — a service holds at most 200, untick the rest' : ''), 'ok');
      }).catch(function (e) {
        setStatus('Could not connect: ' + e.message, 'bad');
      });
    };

    // The TierMux catalog list, and the provider a known pick came from: the
    // curated presets above stay the front door, this is everyone else. A
    // known pick tells the discovery route who to enrich ids against.
    var knownList = [];
    var knownAlias = null;
    var selectKnown = function (btn, k) {
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset],[data-known]'), function (x) { x.setAttribute('aria-pressed', 'false'); });
      if (btn) btn.setAttribute('aria-pressed', 'true');
      setStatus('');
      if (!k) return;
      knownAlias = k.provider_id;
      el('cpId').value = k.provider_id;
      el('cpName').value = k.display_name;
      el('cpUrl').value = k.base_url;
      el('cpApi').value = 'openai';
      keyUi();
      el('cpKeyless').checked = false;
      // The dataset prices every model, so a service-wide "free to run" would
      // contradict it; the per-model rows below carry the truth.
      svcDefaults = { tier: 'mid', context_window: '', free: false, tools: false, vision: false, reasoning: false, rpm: '', rpd: '' };
      var link = el('cpKeyLink');
      link.style.display = 'none';
      setStatus('Reading the TierMux catalog reference for ' + k.display_name + '…');
      api('/panel/api/known-models?provider=' + encodeURIComponent(k.provider_id), {}).then(function (r) {
        var rows = r.models || [];
        rows.forEach(function (info) { seedInfo(info); });
        listEl.innerHTML = rows.length ? rows.map(function (info) { return cpModelRow(known[info.model_id], true); }).join('')
          : '<div class="cp-empty">The reference lists no models for this provider — test the connection instead.</div>';
        // The reference stands in for the endpoint until the real read: a
        // same-endpoint Test connection then keeps every tick and reconciles.
        listedFrom = { url: k.base_url, api: 'openai' };
        count();
        filterModels();
        setStatus(rows.length + ' known model' + (rows.length === 1 ? '' : 's') + ' — paste the key; Test connection confirms the real list.');
        el('cpKey').focus();
      }).catch(function () {
        setStatus('Could not load the reference model list — Test connection still works.', 'bad');
        el('cpKey').focus();
      });
    };

    // The preset picker: one click fills the whole form from the known
    // provider, shows where the key comes from, and puts the focus where the
    // next keystroke belongs — the key field, or straight to the model sync
    // for a keyless local endpoint.
    // The key field's label, hint and button wording follow the API shape: an
    // account service takes a login token set, verified by Test account.
    var keyUi = function () {
      var shape = el('cpApi').value;
      var acct = shape === 'kiro' || shape === 'qoder';
      el('cpKeyLabel').textContent = acct ? 'Account token' : 'API key';
      el('cpKeyHint').textContent = acct ? 'paste the login token' : '(empty for a keyless endpoint)';
      el('btnTestCustom').textContent = acct ? 'Test account' : 'Test connection';
      var hintEl = el('cpKeyNote');
      var hint = '';
      if (acct) {
        var chosen = GATEWAY_PRESETS.filter(function (p) { return p.id === el('cpId').value; })[0];
        hint = (chosen && chosen.hint) ||
          (shape === 'kiro'
            ? 'Kiro IDE → ~/.aws/sso/cache/kiro-auth-token.json — paste the whole file (or just its refreshToken).'
            : 'Paste the PAT from the Qoder CLI SDK (docs.qoder.com → CLI → SDK authentication).');
      }
      if (hintEl) { hintEl.textContent = hint; hintEl.style.display = hint ? '' : 'none'; }
    };
    el('cpApi').addEventListener('change', keyUi);
    keyUi();

    var selectPreset = function (btn, p) {
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset]'), function (x) { x.setAttribute('aria-pressed', 'false'); });
      if (btn) btn.setAttribute('aria-pressed', 'true');
      setStatus('');
      if (!p) { keyUi(); el('cpUrl').focus(); return; }
      el('cpId').value = p.id;
      el('cpName').value = p.name;
      el('cpUrl').value = p.url;
      el('cpApi').value = p.api || 'openai';
      el('cpKeyless').checked = !!p.keyless;
      svcDefaults = { tier: p.tier || 'mid', context_window: '', free: p.free !== false, tools: p.tools !== false,
        vision: !!p.vision, reasoning: !!p.reasoning, rpm: '', rpd: '' };
      var link = el('cpKeyLink');
      if (p.key) { link.href = p.key; link.style.display = ''; link.textContent = 'Get a ' + p.name + ' API key →'; }
      else link.style.display = 'none';
      keyUi();
      // An account preset fills its fixed model set right away: there is no
      // /models endpoint to discover, and the models are why you came.
      if (p.account && Array.isArray(p.models) && p.models.length) {
        p.models.forEach(function (id) { seedInfo({ model_id: id }); });
        listEl.innerHTML = p.models.map(function (id) { return cpModelRow(known[id], true); }).join('');
        listedFrom = { url: p.url, api: p.api };
        count();
        filterModels();
        setStatus(p.models.length + ' models of the ' + p.name + ' account — paste the token and Test account verifies it.');
        el('cpKey').focus();
        return;
      }
      if (p.keyless) sync(el('btnTestCustom')); else el('cpKey').focus();
    };
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset]'), function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.getAttribute('data-preset'));
        selectPreset(b, i >= 0 ? GATEWAY_PRESETS[i] : null);
      });
    });
    var search = el('cpPresetSearch');
    if (search) search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase();
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset],[data-known]'), function (b) {
        b.style.display = !q || (b.getAttribute('data-name') || '').indexOf(q) !== -1 ? '' : 'none';
      });
    });

    // Load the TierMux catalog list once per open. Skips the curated ids so
    // no provider appears twice. An edit hides the picker entirely, so the
    // load is add-only.
    if (!state.customForm) {
      api('/panel/api/known-providers', {}).then(function (r) {
        var curated = {};
        GATEWAY_PRESETS.forEach(function (p) { curated[p.id] = true; });
        knownList = (r.providers || []).filter(function (k) { return !curated[k.provider_id]; });
        var host = el('cpKnown');
        if (!host) return;
        host.innerHTML = knownList.length ? knownList.map(function (k, i) {
          return '<button type="button" class="cp-preset" data-known="' + i + '" data-name="' + esc((k.display_name + ' ' + k.provider_id).toLowerCase()) + '" aria-pressed="false">' +
            '<b>' + esc(k.display_name) + '</b><span>' + esc(String(k.base_url || '').replace(/^https?:\/\//, '')) + '</span></button>';
        }).join('') : '<div class="cp-empty">No reference providers — regenerate with <code class="inline">npm run known:update</code>.</div>';
        Array.prototype.forEach.call(host.querySelectorAll('[data-known]'), function (b) {
          b.addEventListener('click', function () {
            selectKnown(b, knownList[Number(b.getAttribute('data-known'))]);
          });
        });
        if (search && search.value) search.dispatchEvent(new Event('input'));
      }).catch(function () {
        var host = el('cpKnown');
        if (host) host.innerHTML = '<div class="cp-empty">Reference list could not be loaded — the curated presets above still work.</div>';
      });
    }

    el('btnTestCustom').addEventListener('click', function () {
      var shape = el('cpApi').value;
      if (shape === 'kiro' || shape === 'qoder') {
        var tok = v('cpKey');
        if (!tok) { setStatus('Paste the account token first — the hint above says where it lives.', 'bad'); return; }
        run(el('btnTestCustom'), api('/panel/api/token-test', { method: 'POST', body: { api: shape, token: tok } })
          .then(function (r) {
            // The provider rotates the refresh token on every mint, so the
            // RETURNED set is what the save must store — the pasted one dies
            // with this test.
            el('cpKey').value = r.token;
            setStatus('Account ' + (r.account || 'ok') + ' verified — token refreshed, valid until ' +
              new Date(r.expires_at).toLocaleString() + '. Save now.');
          })
          .catch(function (e) { setStatus('Token rejected: ' + e.message, 'bad'); }));
        return;
      }
      run(el('btnTestCustom'), sync());
    });
    // Pasting a key is the moment the answer is known: sync on the way out of
    // the field rather than making the operator hunt for a second button.
    var lastKey = '';
    el('cpKey').addEventListener('blur', function () {
      var k = v('cpKey');
      if (k && k !== lastKey && v('cpUrl')) { lastKey = k; run(el('btnTestCustom'), sync()); }
    });
    el('cpKeyless').addEventListener('change', function () {
      if (el('cpKeyless').checked && v('cpUrl')) run(el('btnTestCustom'), sync());
    });

    el('btnCancelCustom').addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    el('btnSaveCustom').addEventListener('click', function () {
      var ids = [];
      ticked().concat(splitIds(v('cpExtra'))).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
      if (!ids.length) { setStatus('Tick at least one model, or type an id by hand.', 'bad'); return; }
      if (ids.length > 200) { setStatus('A service holds at most 200 models — untick ' + (ids.length - 200) + '.', 'bad'); return; }
      // The rows left unticked, so a Refresh of this service does not bring
      // them back. An id typed by hand below is routed whatever its row says.
      var declined = boxes().filter(function (x) { return !x.checked; })
        .map(function (x) { return x.value; })
        .filter(function (id) { return ids.indexOf(id) === -1; });
      var body = {
        provider_id: v('cpId'), display_name: v('cpName'), base_url: v('cpUrl'), api_key: v('cpKey'),
        api: v('cpApi'),
        tier: svcDefaults.tier, context_window: svcDefaults.context_window, keyless: el('cpKeyless').checked,
        free: svcDefaults.free, tools: svcDefaults.tools, vision: svcDefaults.vision, reasoning: svcDefaults.reasoning,
        rpm: svcDefaults.rpm, rpd: svcDefaults.rpd,
        // Objects where the form knows something about the model, bare ids
        // where it does not — the server accepts both.
        models: ids.map(function (id) { return known[id] ? Object.assign({}, known[id]) : id; }),
        declined: declined
      };
      run(el('btnSaveCustom'), api('/panel/api/custom-providers', { method: 'POST', body: body })
        .then(function (r) {
          close();
          state.openSvc[r.provider_id] = true;
          toast(r.provider_id + ' saved with ' + r.model_count + ' model' + (r.model_count === 1 ? '' : 's'));
          return load();
        }));
    });
    if (dlg.showModal) dlg.showModal();
    var first = el('cpPresetSearch') || el('cpId');
    if (first && !(first.readOnly)) first.focus();
  }

  /* ---------------- add or price a model ---------------- */

  // One model on one service: the row the gateway routes to, with the price,
  // context and capabilities the operator says it has.
  //
  // Editing a CATALOG row is allowed and is the point: a gateway that sells
  // access needs to price models the catalog calls free, and a catalog's
  // context window is not always what a given key is allowed to send. The
  // override is stored separately (custom_models) so the rest of that
  // service's list keeps updating from the seed.
  function modelDialogHtml(d, f) {
    var providers = (d.providers || []).slice().sort(function (a, b) {
      return String(a.display_name || a.provider_id).localeCompare(String(b.display_name || b.provider_id));
    });
    var tiers = ['frontier', 'strong', 'mid', 'small'];
    var editing = !!f.editing;
    var band = tiers.indexOf(f.tier) === -1 ? 'mid' : f.tier;
    return '<div class="panel-head" style="padding-left:0;padding-right:0"><h3>' + (editing ? 'Edit model' : 'Add a model') + '</h3>' +
      '<span class="eyebrow">' + (editing ? esc(f.provider_id) : providers.length + ' services') + '</span></div>' +
      '<div class="row-form">' +
      '<label class="field">Service<select id="mdProvider"' + (editing ? ' disabled' : '') + '>' +
      providers.map(function (p) {
        return '<option value="' + esc(p.provider_id) + '"' + ((f.provider_id || '') === p.provider_id ? ' selected' : '') + '>' +
          esc(p.display_name || p.provider_id) + ' · ' + (p.model_count || (p.models || []).length) + ' models</option>';
      }).join('') + '</select></label>' +
      '<label class="field" style="flex:2 1 260px">Model id<input id="mdModel" value="' + esc(f.model_id || '') + '" placeholder="deepseek-chat" autocomplete="off"' + (editing ? ' readonly' : '') + '></label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px">' +
      '<label class="field" style="flex:1 1 220px">Display name<input id="mdName" value="' + esc(f.display_name || '') + '" placeholder="optional — shown on the site" autocomplete="off"></label>' +
      '<label class="field">Quality band<select id="mdTier">' + tiers.map(function (t) {
        return '<option value="' + t + '"' + (band === t ? ' selected' : '') + '>' + t + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field">Context window<input id="mdCtx" value="' + esc(f.context_window || '') + '" placeholder="128000" inputmode="numeric" autocomplete="off"></label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px">' +
      '<label class="field">Price in / 1M<input id="mdPriceIn" value="' + esc(f.input_price || '') + '" placeholder="0" inputmode="decimal" autocomplete="off"></label>' +
      '<label class="field">Price out / 1M<input id="mdPriceOut" value="' + esc(f.output_price || '') + '" placeholder="0" inputmode="decimal" autocomplete="off"></label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdFree" style="width:auto"' + (f.free !== false ? ' checked' : '') + '> free to run</label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px;align-items:center">' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdTools" style="width:auto"' + (f.tools ? ' checked' : '') + '> tools</label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdVision" style="width:auto"' + (f.vision ? ' checked' : '') + '> vision</label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdReasoning" style="width:auto"' + (f.reasoning ? ' checked' : '') + '> reasoning</label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:14px">' +
      (editing && !f.shared ? '<button class="danger" type="button" id="btnDeleteModel">Remove</button>' : '') +
      '<span style="flex:1"></span>' +
      '<button class="ghost" type="button" id="btnCancelModel">Cancel</button>' +
      '<button class="primary" type="button" id="btnSaveModel">Save model</button>' +
      '</div>' +
      (editing && f.shared ? '<p class="hint tight">This id is a fixed part of <strong>' + esc(f.provider_id) +
        '</strong>\'s own list, so it cannot be removed — switching it off is what stops it serving.</p>' : '') +
      '<p class="hint tight">The service keeps the rest of its list — this changes one row. ' +
      '<strong>free to run</strong> is what the price table shows as $0; the two prices are per million tokens and feed the cost column and the storefront. ' +
      'The band is what <code class="inline">auto</code> ranks on, and the capabilities decide which requests may be routed to it.</p>';
  }

  function openModelDialog(prefill) {
    prefill = Object.assign({}, prefill || {});
    // Editing a row that is a fixed part of its service's list: there is
    // nothing to delete, so the dialog offers no Remove.
    if (prefill.editing) {
      var src = (state.data.providers || []).filter(function (x) { return x.provider_id === prefill.provider_id; })[0];
      var row = src ? (src.models || []).filter(function (x) { return x.model_id === prefill.model_id; })[0] : null;
      prefill.shared = !(row && row.custom);
    }
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card custom-dialog';
    dlg.innerHTML = modelDialogHtml(state.data || {}, prefill);
    document.body.appendChild(dlg);
    var el = function (id) { return dlg.querySelector('#' + id); };
    var v = function (id) { var x = el(id); return x ? x.value.trim() : ''; };
    var close = function () {
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
    };

    el('btnCancelModel').addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });

    el('btnSaveModel').addEventListener('click', function () {
      var body = {
        provider_id: el('mdProvider').value,
        model_id: v('mdModel'),
        display_name: v('mdName'),
        tier: v('mdTier'),
        context_window: v('mdCtx'),
        free: el('mdFree').checked,
        input_price: v('mdPriceIn'),
        output_price: v('mdPriceOut'),
        tools: el('mdTools').checked,
        vision: el('mdVision').checked,
        reasoning: el('mdReasoning').checked
      };
      run(el('btnSaveModel'), api('/panel/api/models/custom', { method: 'POST', body: body })
        .then(function (r) {
          close();
          toast(body.model_id + (r.is_new ? ' added to ' : ' updated on ') + body.provider_id);
          return load();
        }));
    });

    var del = el('btnDeleteModel');
    if (del) {
      del.addEventListener('click', function () {
        run(del, api('/panel/api/models/custom/delete', {
          method: 'POST', body: { provider_id: prefill.provider_id, model_id: prefill.model_id }
        }).then(function () {
          close();
          toast(prefill.model_id + ' no longer carries your override');
          return load();
        }));
      });
    }

    if (dlg.showModal) dlg.showModal();
    var first = el('mdModel');
    if (first && !first.readOnly) first.focus();
  }

  function modelChip(m) {
    var flags = '';
    // The band first: it is the catalog's quality judgement and the first thing
    // auto weighs, so it belongs where the eye lands before the capabilities.
    if (m.tier && m.tier !== 'unknown') flags += '<span class="flag tier ' + esc(m.tier) + '">' + esc(m.tier.toUpperCase()) + '</span>';
    if (m.free) flags += '<span class="flag free">FREE</span>';
    if (m.tools) flags += '<span class="flag">TOOLS</span>';
    if (m.vision) flags += '<span class="flag">VISION</span>';
    // Display only — the Models tab owns the on/off switch. Strict '=== false'
    // rather than falsy so callers passing plain catalog models stay lit.
    return '<span class="chip' + (m.enabled === false ? ' off' : '') + '" title="' + esc(m.display_name || m.model_id) + '">' + esc(m.model_id) + flags + '</span>';
  }

  /* ================= models ================= */

  function viewModels(d) {
    var total = d.providers.reduce(function (n, p) { return n + p.models.length; }, 0);
    var h = pageHead('Models',
      'Every provider and every model this gateway carries. The list is stored in this deployment — nothing is fetched from anywhere. Switching a model off removes it from every routing path: aliases, wildcards, auto and the model list included.',
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end">' +
      '<span class="eyebrow">' + d.providers.length + ' providers · ' + fmt(total) + ' models' +
      (d.config ? ' · v' + esc(d.config.version) : '') + '</span>' +
      '<button class="primary" id="btnAddModel">Add model</button></div>');

    h += '<div class="body">';
    if (!d.providers.length) return h + '<div class="panel">' + empty('No providers yet', 'Models arrive with a service — add one under Services, then its models are listed here.') + '</div></div>';


    var rows = flatModels(d);
    // Which of your models carry each pair, so a card says so without a query.
    var refs = {};
    (d.routes || []).forEach(function (a) {
      var pairs = String(a.match || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      pairs = pairs.concat(((d.mapping_off || {})[a.alias] || []));
      pairs.forEach(function (pair) { (refs[pair] = refs[pair] || []).push(a.alias); });
    });
    rows.forEach(function (r) {
      r.names = refs[r.provider.provider_id + '/' + r.model_id] || [];
      // The "YOURS" tag is for a row the operator made here. A row that only a
      // chain chose is named by that chain instead.
      r.custom = r.custom && !r.owned;
    });
    var q = state.modelSearch.toLowerCase();
    var f = state.modelFlags || {};
    var pv = state.modelProvider;
    var band = function (r) { return costBand(r.free, r.input_price, r.output_price); };
    var shown = rows.filter(function (r) {
      if (pv && r.provider.provider_id !== pv) return false;
      if (q && r.model_id.toLowerCase().indexOf(q) === -1 && r.provider.display_name.toLowerCase().indexOf(q) === -1) return false;
      // Free and Paid are opposites, and a pair with no prices at all is
      // neither: it matches no cost filter until someone says what it costs.
      if (f.free && !r.free) return false;
      if (f.paid && (r.free || band(r) === 'unset')) return false;
      if (f.tools && !r.tools) return false;
      if (f.vision && !r.vision) return false;
      if (f.reasoning && !r.reasoning) return false;
      if (state.modelCtx && (!r.context_window || r.context_window < Number(state.modelCtx))) return false;
      if (state.modelCost && band(r) !== state.modelCost) return false;
      if (state.modelBand && (r.tier || 'mid') !== state.modelBand) return false;
      return true;
    });
    // What can answer right now: a service holding a key, or one that needs
    // none. The figure strip counts these rows, and the default order puts
    // them first -- someone adding keys wants the models that already serve
    // at the top, not spread through the catalog's order.
    var keyed = {};
    d.providers.forEach(function (p) { if (p.key_count || p.keyless) keyed[p.provider_id] = 1; });
    // Sorts break ties by id so a re-render never shuffles rows. Unmeasured
    // rows go last in the observed sorts — unknown is not fast, and unknown
    // is not reliable.
    if (state.modelSort) {
      var byId = function (a, b) { return a.model_id.localeCompare(b.model_id); };
      shown = shown.slice().sort(function (a, b) {
        if (state.modelSort === 'price') {
          var rank = { free: 0, lt05: 1, lt2: 2, gte2: 3, unset: 9 };
          return (rank[band(a)] - rank[band(b)]) || byId(a, b);
        }
        if (state.modelSort === 'ctx') return (b.context_window || 0) - (a.context_window || 0) || byId(a, b);
        var la = a.observed && a.observed.latency_ms, lb = b.observed && b.observed.latency_ms;
        var sa = a.observed && a.observed.samples >= 3 && a.observed.success_rate != null ? a.observed.success_rate : null;
        var sb = b.observed && b.observed.samples >= 3 && b.observed.success_rate != null ? b.observed.success_rate : null;
        var ta = a.observed && a.observed.tok_per_sec, tb = b.observed && b.observed.tok_per_sec;
        if (state.modelSort === 'ttfb') return (la && lb ? la - lb : (la ? -1 : (lb ? 1 : 0))) || byId(a, b);
        if (state.modelSort === 'tokps') return (ta && tb ? tb - ta : (ta ? -1 : (tb ? 1 : 0))) || byId(a, b);
        return (sa !== null && sb !== null ? sb - sa : (sa !== null ? -1 : (sb !== null ? 1 : 0))) || byId(a, b);
      });
    } else {
      // Ready to serve first. Stable on purpose: inside each half the
      // catalog's own order stands.
      shown = shown.filter(function (r) { return keyed[r.provider.provider_id]; })
        .concat(shown.filter(function (r) { return !keyed[r.provider.provider_id]; }));
    }

    var anyFilter = state.modelProvider || state.modelCtx || state.modelCost || state.modelBand || state.modelSort ||
      Object.keys(state.modelFlags || {}).some(function (k) { return state.modelFlags[k]; });
    var yours = rows.filter(function (r) { return r.custom; }).length;
    var serve = rows.filter(function (r) { return keyed[r.provider.provider_id]; }).length;

    // A slim figure strip, not five cards floating apart: the numbers are a
    // caption for the grid below, so they read as one bar.
    h += '<div class="mstats">' +
      '<div><b>' + fmt(rows.length) + '</b><span>models</span></div>' +
      '<div><b>' + fmt(rows.filter(function (r) { return r.free; }).length) + '</b><span>free</span></div>' +
      '<div><b>' + fmt(serve) + '</b><span>servable now</span></div>' +
      '<div><b>' + fmt(yours) + '</b><span>yours</span></div>' +
      '<div><b>' + fmt(d.providers.length) + '</b><span>services</span></div></div>';

    // The provider is a dropdown, not a chip per service: forty-nine buttons
    // wrapping three rows deep is a wall, and the one question it answers --
    // "which of this service's models are here" -- a select answers in a line.
    // Primary row: search, provider, sort. Secondary row: the capability and
    // cost refinements, which most visits never touch.
    var provOpts = d.providers.map(function (p) {
      return [p.provider_id, p.display_name + ' · ' + p.model_count + (p.enabled ? '' : ' (off)')];
    });
    h += '<div class="toolbar mmt-primary">' +
      '<div class="search">' + svg('search', 14) +
      '<input id="modelSearch" placeholder="Search model or provider" value="' + esc(state.modelSearch) + '" autocomplete="off"></div>' +
      selectHtml('modelProvider', 'Provider', 'All providers · ' + d.providers.length, provOpts, pv) +
      selectHtml('modelSort', 'Sort order', 'Sort: ready to serve first',
        [['price', 'cheapest first'], ['ctx', 'largest context'], ['ttfb', 'fastest first byte'], ['tokps', 'fastest generation'], ['success', 'most reliable']], state.modelSort) +
      '<span class="eyebrow tally">' + fmt(shown.length) + ' of ' + fmt(rows.length) + '</span></div>';

    h += '<div class="toolbar mmt-secondary">' +
      ['free', 'paid', 'tools', 'vision', 'reasoning'].map(function (k) {
        return '<button class="filter" data-mflag="' + k + '" aria-pressed="' + (!!(state.modelFlags || {})[k]) + '"' +
          (k === 'paid' ? ' title="Not free, and carrying a price"' : '') + '>' +
          k.charAt(0).toUpperCase() + k.slice(1) + '</button>';
      }).join('') +
      selectHtml('modelCtx', 'Minimum context', 'Context: any', CTX_FLOORS, state.modelCtx) +
      selectHtml('modelCost', 'Cost band', 'Cost: any', COST_BANDS, state.modelCost) +
      selectHtml('modelBand', 'Quality band', 'Band: any', [['frontier', 'frontier'], ['strong', 'strong'], ['mid', 'mid'], ['small', 'small']], state.modelBand) +
      (anyFilter ? '<button class="filter" id="modelClear">Clear</button>' : '') +
      '</div>';

    if (!shown.length) {
      h += '<div class="panel">' + empty('Nothing matches', 'No model or provider matches the current search and filter.') + '</div></div>';
      return h;
    }

    // One card per model, not one row per pair. The table answered "what does
    // this service carry"; the operator's question is "what can a caller ask
    // for, what does it cost, and is it on" -- and the same answer can be
    // asked by several services, which is the whole point of a router.
    h += '<div class="mcards">';
    shown.forEach(function (r) {
      var st = serviceState(r.provider);
      var caps = [];
      if (r.custom) caps.push('YOURS');
      if (r.tools) caps.push('TOOLS');
      if (r.vision) caps.push('VISION');
      if (r.reasoning) caps.push('THINK');
      if (r.recommended) caps.push('PICK');
      var siblings = (r.siblings || []).filter(function (s2) { return s2 !== r.model_id; });
      var price = r.free ? 'free' : (r.input_price || r.output_price)
        ? '$' + (r.input_price || 0) + ' in · $' + (r.output_price || 0) + ' out'
        : 'not priced';
      h += '<article class="mcard' + (r.enabled && r.provider.enabled ? '' : ' off') + '">' +
        '<header class="mcard-top">' +
          '<button class="mcard-id mono" data-edit-model="' + esc(r.provider.provider_id) + '" data-model="' + esc(r.model_id) + '" ' +
            'title="Price, context and capabilities for ' + esc(r.model_id) + '">' + esc(r.model_id) + '</button>' +
          '<button class="switch" role="switch" aria-checked="' + (r.enabled ? 'true' : 'false') + '" ' +
            'data-toggle-model="' + esc(r.provider.provider_id) + '" data-model="' + esc(r.model_id) + '" ' +
            'aria-label="' + (r.enabled ? 'Switch off ' : 'Switch on ') + esc(r.model_id) + ' on ' + esc(r.provider.display_name) + '"></button>' +
        '</header>' +
        '<div class="mcard-meta">' +
          '<button class="mcard-svc" data-open-svc="' + esc(r.provider.provider_id) + '" title="Open keys for ' + esc(r.provider.display_name) + '">' +
            '<span class="mark ' + st.tone + '"></span>' + esc(r.provider.display_name) + '</button>' +
          '<span class="mcard-tier">' + esc(r.tier || 'mid') + '</span>' +
        '</div>' +
        '<dl class="mcard-facts">' +
          '<div><dt>Context</dt><dd>' + (r.context_window ? Math.round(r.context_window / 1024) + 'k' : '—') + '</dd></div>' +
          '<div><dt>Price / 1M</dt><dd class="' + (r.free ? 'ok' : '') + '">' + esc(price) + '</dd></div>' +
          '<div><dt>Today</dt><dd>' + esc(observedCell(r)) + '</dd></div>' +
        '</dl>' +
        (caps.length ? '<div class="mcard-caps">' + caps.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
        (siblings.length ? '<div class="mcard-also">also ' + esc(siblings.slice(0, 3).join(', ')) + (siblings.length > 3 ? ' +' + (siblings.length - 3) : '') + '</div>' : '') +
        // Which names of yours this pair serves: informative only — the row's
        // place in the gateway's own names, wherever they were created.
        (r.names && r.names.length ? '<div class="mcard-also">in ' + esc(r.names.join(', ')) + '</div>' : '') +
      '</article>';
    });
    h += '</div>';
    h += '</div>';
    h += '</div>';

    h += '</div>';
    return h;
  }

  // "1.2s · 95% · 3/50": observed time to first byte, observed success rate,
  // and requests today against the catalog's daily cap when one is known.
  // A pair this install has never sent anything to shows a dash, on purpose:
  // an unobserved pair is not a bad one.
  function observedCell(r) {
    var o = r.observed;
    var parts = [];
    if (o && o.latency_ms) parts.push(o.latency_ms >= 1000 ? (o.latency_ms / 1000).toFixed(1) + 's' : o.latency_ms + 'ms');
    if (o && o.tok_per_sec) parts.push(Math.round(o.tok_per_sec) + ' tok/s');
    if (o && o.success_rate !== null && o.success_rate !== undefined && o.samples >= 3) parts.push(Math.round(o.success_rate * 100) + '%');
    if (r.rpd) parts.push(((o && o.day_count) || 0) + '/' + r.rpd);
    if (o && o.cooldown_until) return '<span style="color:var(--warn)">paused</span>';
    return parts.length ? esc(parts.join(' · ')) : '—';
  }

  // Every row the Models tab can draw, with the other spellings of the same
  // model attached: a card says "also deepseek-ai/DeepSeek-V4.1-Flash" instead
  // of the operator finding out by scrolling past a duplicate. Siblings are
  // the ids that resolve to the same normalized key (config.js), which is also
  // the set a request fails over between.
  function flatModels(d) {
    var out = [];
    var byKey = {};
    d.providers.forEach(function (p) {
      p.models.forEach(function (m) {
        var key = m.key || normalizeKey(m.model_id);
        m.$key = key;
        out.push({
          model_id: m.model_id, provider: p, free: m.free, tools: m.tools,
          vision: m.vision, reasoning: m.reasoning, context_window: m.context_window,
          input_price: m.input_price, output_price: m.output_price, enabled: m.enabled,
          recommended: m.recommended, rpm: m.rpm, rpd: m.rpd, observed: m.observed,
          // The band the router ranks on, so the Models tab can filter on the
          // same judgement auto makes.
          tier: m.tier, key: key,
          custom: m.custom,
          // Only one of your models' own pick: the card says which, and the
          // chain that chose it is the only thing that can retire the row.
          owned: !!m.owned
        });
        (byKey[key] = byKey[key] || []).push(m.model_id);
      });
    });
    out.forEach(function (r) { r.siblings = byKey[r.key] || [r.model_id]; });
    return out;
  }

  // Fallback normalizer for a model that arrived without one: same rule the
  // server uses, so a row that predates the key field still groups.
  function normalizeKey(id) {
    return String(id || '').toLowerCase().replace(/^@+/, '').split('/').pop()
      .replace(/:/g, '-').replace(/[-_.](19|20)\d{2}([-_.]\d{1,2}){0,2}$/, '')
      .split(/[-_.\s]+/).filter(Boolean).join('').replace(/[^a-z0-9]/g, '');
  }

  /* ================= connect ================= */

  // Connect is the first screen after a key exists, so it is laid out as three
  // numbered steps -- endpoint, key, client -- with an icon naming each one.
  // The only controls that matter are the copy buttons, and every value is
  // copyable on its own rather than as one wall of text.
  var CX_ICON = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.4 2.5 3.7 5.6 3.7 9s-1.3 6.5-3.7 9c-2.4-2.5-3.7-5.6-3.7-9S9.6 5.5 12 3Z"/>',
    key: '<circle cx="8" cy="15.5" r="4.2"/><path d="m11 12.5 8-8"/><path d="m16.2 6.3 2.1 2.1"/><path d="m18.4 4.1 2.1 2.1"/>',
    terminal: '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="m7 9 3 3-3 3"/><path d="M13 15h4"/>',
    lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    copy: ICON_COPY,
    trash: ICON_TRASH,
    spark: '<path d="M12 2.5v19"/><path d="m3.8 7.3 16.4 9.4"/><path d="m20.2 7.3-16.4 9.4"/>',
    code: '<path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/>',
    cube: '<path d="M12 2.8 3.2 7.4v9.2L12 21.2l8.8-4.6V7.4L12 2.8Z"/><path d="m3.2 7.4 8.8 4.6 8.8-4.6"/><path d="M12 12v9.2"/>',
    prompt: '<path d="m5 7 4.5 5L5 17"/><path d="M12.5 17H19"/>',
    bolt: '<path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z"/>',
    warn: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><path d="M12 17h.01"/>'
  };

  var AGENTS = [
    ['kilo', 'Kilo Code', 'cube'],
    ['claude', 'Claude Code', 'spark'],
    ['codex', 'Codex CLI', 'terminal'],
    ['cline', 'Cline', 'terminal'],
    ['roo', 'Roo Code', 'terminal'],
    ['sdk', 'OpenAI SDK', 'code'],
    ['curl', 'curl', 'prompt']
  ];

  function cxHead(icon, n, title, sub, side) {
    return '<div class="cx-head">' +
      '<span class="cx-badge">' + ico(icon) + '</span>' +
      '<div class="cx-headtext"><span class="eyebrow">Step ' + n + '</span>' +
      '<h3>' + title + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' +
      (side ? '<div class="cx-side">' + side + '</div>' : '') + '</div>';
  }

  function cxPill(text, tone) {
    return '<span class="cx-pill' + (tone ? ' ' + tone : '') + '">' + esc(text) + '</span>';
  }

  // Icon-only on purpose: the value sits next to it, so a word would repeat
  // what the button already means. The label stays for screen readers.
  function copyCell(value) {
    return '<button class="fcopy" type="button" data-copy="' + esc(value) + '" title="Copy" aria-label="Copy ' + esc(value) + '">' +
      ico(ICON_COPY, 13) + '</button>';
  }

  function epTile(icon, name, value, note, primary) {
    return '<div class="cx-ep' + (primary ? ' primary' : '') + '">' +
      '<div class="cx-ep-top"><span class="cx-ep-ico">' + ico(icon) + '</span>' +
      '<span class="cx-ep-name">' + name + '</span>' + copyCell(value) + '</div>' +
      '<code class="cx-ep-val">' + esc(value) + '</code>' +
      '<span class="cx-ep-note">' + note + '</span></div>';
  }

  function keyRow(k) {
    var limits = [];
    if (k.rate_limit_rpm) limits.push(k.rate_limit_rpm + '/min');
    if (k.rate_limit_rpd) limits.push(k.rate_limit_rpd + '/day');
    return '<div class="cx-key">' +
      '<span class="cx-key-ico">' + ico(CX_ICON.key) + '</span>' +
      '<div class="cx-key-id"><b>' + esc(k.name) + '</b>' +
      '<span class="cell-sub">tmx_&bull;&bull;&bull;&bull;' + esc(k.key_hint) + ' · ' + esc(limits.join(' · ') || 'no limit') + '</span></div>' +
      '<div class="cx-key-stats">' +
      '<span><b>' + fmt(k.request_count) + '</b><em>calls</em></span>' +
      '<span><b>' + esc(relTime(k.last_used_at)) + '</b><em>last used</em></span></div>' +
      '<button class="cx-icon-btn" type="button" data-revoke-key="' + esc(k.id) + '" title="Revoke ' + esc(k.name) + '" aria-label="Revoke ' + esc(k.name) + '">' +
      ico(CX_ICON.trash) + '</button></div>';
  }

  function viewConnect(d) {
    var origin = location.origin;
    var live = d.api_keys.filter(function (k) { return !k.revoked; });
    var K = state.freshKey || state.pastedKey || 'YOUR_KEY';
    var haveKey = K !== 'YOUR_KEY';
    var agent = AGENTS.filter(function (a) { return a[0] === state.agent; })[0] || AGENTS[0];
    var modelCount = d.config ? (d.config.model_count || 0) : 0;

    var h = pageHead('Connect', 'Your endpoint, your key, and the exact fields to fill in each client.');

    h += '<div class="body">';

    // A one-glance summary: endpoint, key state, client. The same three things
    // the step panels below ask for, so the page answers "am I connected?" at
    // the top before anyone scrolls.
    h += '<div class="cx-summary">' +
      '<div class="cx-sum-item"><span class="cx-sum-ico">' + ico(CX_ICON.globe) + '</span>' +
      '<div class="cx-sum-body"><span class="eyebrow">Gateway endpoint</span><b class="mono">' + esc(origin) + '</b></div></div>' +
      '<div class="cx-sum-item"><span class="cx-sum-ico ' + (live.length ? 'ok' : 'warn') + '">' + ico(CX_ICON.key) + '</span>' +
      '<div class="cx-sum-body"><span class="eyebrow">Gateway keys</span><b>' +
      (live.length ? live.length + ' active' + (state.freshKey ? ' · one just created' : '') : 'None yet — create one below') +
      '</b></div></div>' +
      '<div class="cx-sum-item"><span class="cx-sum-ico">' + ico(CX_ICON.terminal) + '</span>' +
      '<div class="cx-sum-body"><span class="eyebrow">Client</span><b>' + esc(agent[1]) + '</b></div></div>' +
      '</div>';

    /* ---- 1. the endpoint ---- */

    h += '<div class="panel cx-panel">' +
      cxHead(CX_ICON.globe, 1, 'Your endpoint', 'The same gateway answers three URL shapes. Copy the one that matches the client you are wiring up.', cxPill('3 shapes')) +
      '<div class="panel-pad">' +
      '<div class="cx-ep-grid">' +
      epTile(CX_ICON.bolt, 'OpenAI-compatible clients', origin + '/v1', 'Appends /chat/completions or /responses to this.', true) +
      epTile(CX_ICON.terminal, 'Codex CLI', origin + '/v1', 'Uses the Responses API through the same base URL.', false) +
      epTile(CX_ICON.spark, 'Claude Code', origin, 'Adds /v1/messages itself — do not append /v1.', false) +
      '</div>' +
      '<div class="notice info cx-notice">' + ico(ICON_INFO) +
      '<div><strong>The difference is not a typo.</strong> OpenAI clients append <code class="inline">/chat/completions</code> to what you give them, so theirs ends in <code class="inline">/v1</code>. Claude Code appends <code class="inline">/v1/messages</code> itself — give it a URL ending in <code class="inline">/v1</code> and every call goes to <code class="inline">/v1/v1/messages</code> and 404s.</div></div>' +
      '</div></div>';

    /* ---- 2. the key ---- */

    h += '<div class="panel cx-panel">' +
      cxHead(CX_ICON.key, 2, 'Create and manage keys', 'Every key is shown once and stored as a hash. One per client and machine keeps a later revoke small.', cxPill(live.length + ' active', live.length ? 'ok' : 'warn')) +
      '<div class="panel-pad cx-stack">';

    if (state.freshKey) {
      h += '<div class="reveal cx-reveal"><span class="cx-reveal-ico">' + ico(CX_ICON.lock) + '</span>' +
        '<div class="cx-reveal-body"><div class="reveal-title">Copy this now — it is stored as a hash and never shown again.</div>' +
        '<div class="reveal-row"><code>' + esc(state.freshKey) + '</code>' +
        '<button class="primary cx-btn" id="btnCopyKey" type="button">' + ico(CX_ICON.copy, 14) + 'Copy</button></div></div></div>';
    }

    if (!live.length && !state.freshKey) {
      h += '<div class="cx-none"><span class="cx-none-ico">' + ico(CX_ICON.warn) + '</span>' +
        '<div><b>No key yet</b><span>There is no open mode: <code class="inline">/v1/*</code> refuses every request until a key exists. Create one below.</span></div></div>';
    } else if (live.length) {
      h += '<div class="cx-keys">' + live.map(keyRow).join('') + '</div>';
    }

    h += '<div class="cx-form-card">' +
      '<div class="cx-form-head"><span class="cx-form-ico">' + ico(CX_ICON.plus) + '</span><b>Create a key</b>' +
      '<span class="hint">Name it after the client and the machine.</span></div>' +
      '<div class="row-form cx-create">' +
      '<label class="field" style="flex:2 1 240px">Name<input id="newKeyName" placeholder="Kilo Code — laptop"></label>' +
      '<label class="field" style="flex:1 1 150px">Requests per minute<input id="newKeyRpm" type="number" min="0" placeholder="0">' +
      '<span class="hint" style="font-size:11.5px"><strong>0 = no limit.</strong> A burst cap.</span></label>' +
      '<label class="field" style="flex:1 1 150px">Requests per day<input id="newKeyRpd" type="number" min="0" placeholder="0">' +
      '<span class="hint" style="font-size:11.5px"><strong>0 = no limit.</strong> A daily budget.</span></label>' +
      '<button class="primary cx-btn" id="btnCreateKey" type="button" style="margin-top:21px">' + ico(CX_ICON.plus, 14) + 'Create key</button>' +
      '</div></div>';

    // Keys are hashed, so this page cannot show an old one. It can take it back
    // for the length of a visit, so every example below reads with the real
    // value instead of YOUR_KEY.
    h += '<div class="cx-form-card soft">' +
      '<div class="cx-form-head"><span class="cx-form-ico">' + ico(CX_ICON.key) + '</span><b>' +
      (haveKey ? 'Examples are filled with your key' : 'Already have a key?') + '</b>' +
      '<span class="hint">Stays in this page only.</span></div>' +
      '<div class="row-form">' +
      '<label class="field" style="flex:1 1 260px">' +
      (haveKey ? 'Replace the key used in every example' : 'Paste it to fill every example below') +
      '<input id="fillKey" type="password" placeholder="tmx_…" autocomplete="new-password" value="' + esc(state.pastedKey) + '"></label>' +
      '<button class="secondary" id="btnFillKey" type="button">' + (haveKey ? 'Replace' : 'Use it') + '</button>' +
      (haveKey ? '<button class="secondary" id="btnClearFill" type="button">Clear</button>' : '') +
      '</div>' +
      '<p class="hint tight">Not sent to the gateway and not written to disk — gone when you reload. A lost key is revoked and replaced, never recovered.</p>' +
      '</div>';

    h += '</div></div>';

    /* ---- 3. the client ---- */

    h += '<div class="panel cx-panel">' +
      cxHead(CX_ICON.terminal, 3, 'Connect your client', 'Pick a client and the guide below uses its own field names, so the words match the screen in front of you.', cxPill(fmt(modelCount) + ' models')) +
      '<div class="panel-pad">' +
      '<div class="cx-agents">' + AGENTS.map(function (a) {
        return '<button class="cx-agent" type="button" data-agent="' + a[0] + '" aria-pressed="' +
          (state.agent === a[0]) + '"><span class="cx-agent-ico">' + ico(CX_ICON[a[2]]) + '</span>' +
          '<span class="cx-agent-name">' + esc(a[1]) + '</span></button>';
      }).join('') + '</div>' +
      agentGuide(state.agent, origin, K) +
      '<p class="hint tight">Ask for <code class="inline">auto</code> and the gateway picks a model that is up and ' +
      'carries what you need. A model id from the Models tab pins it. An alias routes across a whole set. Clients that ' +
      'read <code class="inline">/v1/models</code> fill their own picker from this gateway.</p>' +
      '</div></div>';

    h += '</div>';
    return h;
  }

  function step(n, html) {
    return '<li><span class="gn">' + n + '</span><span>' + html + '</span></li>';
  }

  // Every row copyable on its own, because these are pasted one field at a
  // time into a form -- and the whole block copyable too, for the clients that
  // take a config rather than a form.
  function fields(rows) {
    return '<span class="fieldmap">' + rows.map(function (r) {
      return '<span class="fieldrow"><span class="fname">' + r[0] + '</span><span class="fval">' + esc(r[1]) + '</span>' +
        (r[2] === false ? '<span></span>' : copyCell(r[1])) + '</span>';
    }).join('') +
    '<span class="fieldmap-foot"><span class="hint">Paste them one at a time, or take the lot.</span>' +
    '<button class="secondary cx-btn" data-copy="' + esc(rows.filter(function (r) { return r[2] !== false; })
      .map(function (r) { return r[0] + ': ' + r[1]; }).join('\n')) + '" type="button">' + ico(ICON_COPY, 13) + 'Copy all</button></span>' +
    '</span>';
  }

  // A screenshot from the client's own docs, loaded from their servers. It is
  // the only third-party request this panel makes, so it says so out loud, and
  // an image that fails to load takes the caption with it rather than leaving
  // a broken frame over the instructions.
  function shot(src, alt, credit) {
    return '<img class="shot" src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy" ' +
      'referrerpolicy="no-referrer" onerror="this.remove();var c=document.getElementById(this.dataset.cap);if(c)c.remove();" ' +
      'data-cap="cap-' + esc(credit.id) + '">' +
      '<span class="shot-cap" id="cap-' + esc(credit.id) + '">Screenshot from ' +
      '<a href="' + esc(credit.href) + '" target="_blank" rel="noreferrer">' + esc(credit.name) + '</a>' +
      ' — loaded from their servers, not stored here.</span>';
  }

  function agentGuide(which, origin, K) {
    var base = origin + '/v1';

    if (which === 'claude') {
      return '<ol class="guide">' +
        step(1, 'Claude Code is configured by environment, not by a settings page. Put these in your shell profile ' +
          '(<code class="inline">~/.zshrc</code>) or run them in the terminal you launch <code class="inline">claude</code> from.') +
        step(2, 'Note the base URL has <strong>no</strong> <code class="inline">/v1</code> — Claude Code adds ' +
          '<code class="inline">/v1/messages</code> itself.' +
          snippetInline('export ANTHROPIC_BASE_URL=' + origin + '\n' +
            'export ANTHROPIC_AUTH_TOKEN=' + K + '\n' +
            'export CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1\n' +
            'export CLAUDE_CODE_ATTRIBUTION_HEADER=0')) +
        step(3, 'Start it with <code class="inline">claude</code>. Model discovery reads ' +
          '<code class="inline">/v1/models</code> from this gateway, so <code class="inline">/model</code> lists what you actually have.') +
        '</ol>';
    }

    if (which === 'codex') {
      return '<ol class="guide">' +
        step(1, 'Codex is configured by file, not by a settings page. Put this in ' +
          '<code class="inline">~/.codex/config.toml</code> — the top two lines before the table header, ' +
          'or TOML puts them inside it.' +
          snippetInline('model = "auto"\n' +
            'model_provider = "tiermux"\n\n' +
            '[model_providers.tiermux]\n' +
            'name = "TierMux Gateway"\n' +
            'base_url = "' + base + '"\n' +
            'env_key = "TIERMUX_API_KEY"\n' +
            'wire_api = "responses"\n' +
            'requires_openai_auth = false')) +
        step(2, '<code class="inline">env_key</code> names an environment variable, not the key itself. Export it ' +
          'in the shell you start Codex from:' +
          snippetInline('export TIERMUX_API_KEY=' + K)) +
        step(3, '<code class="inline">wire_api = "responses"</code> is not optional. Codex removed its ' +
          'chat-completions wire protocol, so it talks to <code class="inline">/v1/responses</code> and nothing ' +
          'else — this gateway serves that endpoint and translates it to whatever your services actually speak.') +
        step(4, 'Start it with <code class="inline">codex</code>. Codex takes its model from the config rather than ' +
          'from <code class="inline">/v1/models</code>, so <code class="inline">auto</code> above lets the gateway ' +
          'choose; put a model id from the Models tab there instead to pin one.') +
        '</ol>';
    }

    if (which === 'kilo') {
      return '<ol class="guide">' +
        step(1, 'Open the settings <strong>gear icon</strong> and go to the <strong>Providers</strong> tab.') +
        step(2, 'Scroll to the bottom of the provider list and choose <strong>Custom provider</strong>.' +
          shot('https://kilo.ai/docs/img/custom-models/custom-provider-button.png',
            'The Custom provider button at the bottom of Kilo Code\'s Providers tab',
            { id: 'kilo1', name: 'the Kilo Code docs', href: 'https://kilo.ai/docs/ai-providers/openai-compatible' })) +
        step(3, 'Fill the dialog in exactly these fields:' +
          fields([
            ['Provider ID', 'tiermux'],
            ['Display name', 'TierMux Gateway'],
            ['Provider API', 'OpenAI Compatible'],
            ['Base URL', base],
            ['API key', K],
            ['Models', 'fetched automatically from this gateway', false]
          ]) +
          shot('https://kilo.ai/docs/img/custom-models/custom-provider-details.png',
            'Kilo Code\'s custom provider dialog with Provider ID, Display name, Provider API, Base URL and API key',
            { id: 'kilo2', name: 'the Kilo Code docs', href: 'https://kilo.ai/docs/ai-providers/openai-compatible' })) +
        step(4, 'Click <strong>Submit</strong>. The gateway\'s models appear in the model picker — pick one, or type ' +
          '<code class="inline">auto</code> and let the gateway choose.') +
        '</ol>';
    }

    if (which === 'cline' || which === 'roo') {
      var name = which === 'cline' ? 'Cline' : 'Roo Code';
      var docs = which === 'cline'
        ? 'https://docs.cline.bot/provider-config/openai-compatible'
        : 'https://docs.roocode.com/providers/openai-compatible';
      return '<ol class="guide">' +
        step(1, 'Open the <strong>&#9881; settings</strong> icon in the ' + name + ' panel.') +
        step(2, 'Set <strong>API Provider</strong> to <strong>OpenAI Compatible</strong>. This is the field that decides ' +
          'everything else: any other provider ignores the base URL below and calls its own servers.') +
        step(3, 'Fill in the rest:' + fields([
          ['Base URL', base],
          ['API Key', K],
          ['Model', 'prism', true]
        ])) +
        step(4, 'The remaining boxes (Max Output Tokens, Context Window, Image Support, prices) are ' + name + '\'s own ' +
          'bookkeeping — the gateway ignores them. Leave them alone unless ' + name + ' complains. ' +
          '<a href="' + docs + '" target="_blank" rel="noreferrer">' + name + '\'s own docs</a> has no screenshot of this screen.') +
        '</ol>';
    }

    if (which === 'sdk') {
      return '<ol class="guide">' +
        step(1, 'Point the official OpenAI SDK at the gateway. Nothing else changes — same methods, same shapes.' +
          snippetInline('from openai import OpenAI\n\n' +
            'client = OpenAI(\n' +
            '    base_url="' + base + '",\n' +
            '    api_key="' + K + '",\n' +
            ')\n\n' +
            'r = client.chat.completions.create(\n' +
            '    model="auto",\n' +
            '    messages=[{"role": "user", "content": "hi"}],\n' +
            ')\n' +
            'print(r.choices[0].message.content)')) +
        step(2, 'Node is the same shape:' +
          snippetInline('import OpenAI from "openai";\n\n' +
            'const client = new OpenAI({\n' +
            '  baseURL: "' + base + '",\n' +
            '  apiKey: "' + K + '",\n' +
            '});')) +
        step(3, 'Streaming, tool calls and <code class="inline">/v1/models</code> all work as they do against OpenAI.') +
        '</ol>';
    }

    return '<ol class="guide">' +
      step(1, 'The OpenAI shape:' +
        snippetInline('curl -X POST "' + base + '/chat/completions" \\\n' +
          '  -H "Authorization: Bearer ' + K + '" \\\n' +
          '  -H "content-type: application/json" \\\n' +
          '  -d \'{"model":"auto","messages":[{"role":"user","content":"hi"}]}\'')) +
      step(2, 'The Anthropic shape — note the base URL has no <code class="inline">/v1</code> of its own:' +
        snippetInline('curl -X POST "' + origin + '/v1/messages" \\\n' +
          '  -H "Authorization: Bearer ' + K + '" \\\n' +
          '  -H "anthropic-version: 2023-06-01" \\\n' +
          '  -H "content-type: application/json" \\\n' +
          '  -d \'{"model":"auto","max_tokens":16,"messages":[{"role":"user","content":"hi"}]}\'')) +
      step(3, 'The Responses shape, which is what Codex CLI and the OpenAI Agents SDK speak:' +
        snippetInline('curl -X POST "' + base + '/responses" \\\n' +
          '  -H "Authorization: Bearer ' + K + '" \\\n' +
          '  -H "content-type: application/json" \\\n' +
          '  -d \'{"model":"auto","input":"hi"}\'')) +
      step(4, 'What is available right now:' +
        snippetInline('curl -H "Authorization: Bearer ' + K + '" "' + base + '/models"')) +
      '</ol>';
  }

  function snippetInline(body) {
    return '<span class="snip" style="display:block;margin-top:9px">' +
      '<span class="snip-head"><span class="snip-title" style="font-size:12px;color:var(--text-faint)"></span>' +
      '<button class="secondary cx-btn" data-copy="' + esc(body) + '" type="button">' + ico(ICON_COPY, 12) + 'Copy</button></span>' +
      '<pre class="code">' + esc(body) + '</pre></span>';
  }

  /* ================= activity ================= */

  function viewActivity() {
    var h = pageHead('Activity', 'Every request the gateway answered — the name the client asked for, the model that served it, and what it cost. Prompts, responses and keys are never recorded.',
      '<button class="secondary" id="btnRefreshLogs">Refresh</button>');
    h += '<div class="body">';

    // The counts come from the rows on screen, so the strip always adds up to
    // the list beneath it rather than to some other query's totals.
    var nOk = 0, nBad = 0, latSum = 0, latN = 0, errors = Object.create(null);
    state.logs.forEach(function (e) {
      if (e.status >= 200 && e.status < 300) nOk++;
      else {
        nBad++;
        if (e.error_code) errors[e.error_code] = (errors[e.error_code] || 0) + 1;
      }
      if (e.latency_ms != null) { latSum += e.latency_ms; latN++; }
    });
    var errorTop = Object.keys(errors).sort(function (a, b) { return errors[b] - errors[a]; }).slice(0, 2)
      .map(function (code) { return code + ' × ' + fmt(errors[code]); }).join(' · ');
    var pct = function (n) {
      return state.logs.length ? Math.round(n * 100 / state.logs.length) + '% of shown' : 'nothing shown';
    };
    var stat = function (label, value, tone, note) {
      return '<div class="act-stat"><span class="eyebrow">' + esc(label) + '</span>' +
        '<b' + (tone ? ' class="' + tone + '"' : '') + '>' + value + '</b>' +
        (note ? '<em title="' + esc(note) + '">' + esc(note) + '</em>' : '') + '</div>';
    };
    h += '<div class="act-stats">' +
      stat('Shown', fmt(state.logs.length), '', logFiltered() ? 'filtered view' : 'newest first') +
      stat('Succeeded', fmt(nOk), 'ok', pct(nOk)) +
      stat('Failed', fmt(nBad), nBad ? 'bad' : '', errorTop || pct(nBad)) +
      stat('Avg latency', latN ? fmt(Math.round(latSum / latN)) + ' ms' : '—', '',
        latN ? 'over ' + fmt(latN) + ' requests' : 'no timings') +
      '</div>';

    // The filters are sent to the server, not applied to the page: filtering
    // the last 100 rows in the browser would answer "the failures among the
    // most recent hundred" while looking like it answered "the failures".
    h += '<div class="toolbar">' +
      '<div class="search">' + svg('search', 14) +
      '<input id="logSearch" placeholder="Search model, service, name, address or agent" value="' + esc(state.logQuery) + '" autocomplete="off"></div>' +
      '<button class="filter" data-logfilter="ok" aria-pressed="' + (state.logStatus === 'ok') + '">Succeeded</button>' +
      '<button class="filter" data-logfilter="failed" aria-pressed="' + (state.logStatus === 'failed') + '">Failed</button>' +
      '<button class="filter" data-logstream="1" aria-pressed="' + (state.logStream ? 'true' : 'false') + '">Streaming</button>' +
      '<button class="filter" data-logformat="openai" aria-pressed="' + (state.logFormat === 'openai') + '">OpenAI</button>' +
      '<button class="filter" data-logformat="anthropic" aria-pressed="' + (state.logFormat === 'anthropic') + '">Anthropic</button>' +
      '<button class="filter" data-logformat="responses" aria-pressed="' + (state.logFormat === 'responses') + '">Responses</button>' +
      '<button class="filter" data-logformat="gemini" aria-pressed="' + (state.logFormat === 'gemini') + '">Gemini</button>' +
      '<button class="filter" data-logformat="playground" aria-pressed="' + (state.logFormat === 'playground') + '">Playground</button>' +
      (logFiltered() ? '<button class="filter" id="logClear">Clear</button>' : '') +
      '<span class="tally eyebrow">' + (state.logBusy ? 'searching…' : state.logs.length + ' shown') + '</span>' +
      '</div>';

    h += '<div class="panel">';
    if (!state.logs.length) {
      h += logFiltered()
        ? empty('Nothing matches', 'No request matches this search. The log keeps the most recent ' + fmt(5000) + ' requests.')
        : empty('Nothing yet', 'Requests appear here as clients start using the gateway.');
    } else {
      // The key list is looked up once per render, not per row: a row names the
      // credential that made the call, and a revoked one says so.
      var keyById = Object.create(null);
      (state.data.api_keys || []).forEach(function (k) { keyById[k.id] = k; });
      var routes = state.data.routes || [];
      // Which of your own names point at the pair that served a request. Exact
      // pairs and a trailing /* wildcard are the two forms a route match takes;
      // the reverse lookup is what makes one row answer both "which model ran"
      // and "which of my models was that".
      var aliasesFor = function (providerId, modelId) {
        if (!providerId || !modelId) return [];
        var pair = providerId + '/' + modelId;
        var out = [];
        routes.forEach(function (r) {
          String(r.match || '').split(',').forEach(function (raw) {
            var m = raw.trim();
            if (!m) return;
            if ((m === pair || (m.slice(-2) === '/*' && pair.indexOf(m.slice(0, -1)) === 0)) &&
              out.indexOf(r.alias) === -1) out.push(r.alias);
          });
        });
        return out;
      };
      var openRows = state.logOpen || {};
      h += '<div class="act-list">';
      state.logs.forEach(function (e) {
        var good = e.status >= 200 && e.status < 300;
        var tok = e.prompt_tokens != null || e.completion_tokens != null;
        var key = e.api_key_id ? keyById[e.api_key_id] : null;
        var keyText = e.api_key_id ? (key ? key.name : 'deleted key')
          : (e.format === 'playground' ? 'panel session' : 'no key');
        var keyTitle = key
          ? (key.revoked ? 'revoked' : 'active') + (key.key_hint ? ' · ends ' + key.key_hint : '')
          : (e.api_key_id ? 'not in the key list any more' : 'the request carried no valid key');
        var requested = e.requested_model || '';
        var served = e.provider_id ? e.provider_id + ' / ' + (e.model_id || '') : '';
        // A name that is both what was asked for and what served it is not
        // news: only the OTHER names pointing at the same pair are worth a chip.
        var via = aliasesFor(e.provider_id, e.model_id).filter(function (a) { return a !== requested; });
        var open = !!openRows[e.id];

        var meta = [];
        meta.push('<span title="' + esc(new Date(e.ts).toLocaleString()) + '">' + esc(relTime(e.ts)) + '</span>');
        meta.push('<span>' + esc(e.format || '—') + (e.stream ? ' · stream' : '') + '</span>');
        meta.push('<span title="' + esc(keyTitle) + '">' + (e.api_key_id ? 'key ' : '') + esc(keyText) +
          (key && key.revoked ? ' · revoked' : '') + '</span>');
        if (e.latency_ms != null) meta.push('<span><b>' + fmt(e.latency_ms) + ' ms</b></span>');
        if (tok) meta.push('<span><b>' + fmtTokens((e.prompt_tokens || 0) + (e.completion_tokens || 0)) + '</b> tok</span>');
        if (e.cost_usd != null) meta.push('<span>' + fmtUsd(e.cost_usd) + '</span>');
        if ((e.attempt || 1) > 1) meta.push('<span>try ' + (e.attempt || 1) + '</span>');

        // The expanded record: every column the log carries, in words rather
        // than in a tooltip, so a failure can be read and copied out.
        var det = function (label, value, bad) {
          var v = value == null || value === '' ? '—' : String(value);
          return '<div><span class="eyebrow">' + esc(label) + '</span>' +
            '<span class="v' + (bad ? ' bad' : '') + '">' + esc(v) + '</span></div>';
        };
        var detail = '';
        if (open) {
          detail = '<div class="act-detail">' +
            det('Requested', requested) +
            det('Profile', e.profile) +
            det('Served', served) +
            det('Your names', via.join(', ')) +
            det('Key', keyText + (key && key.revoked ? ' (revoked)' : '')) +
            det('Format', e.format + (e.stream ? ' · stream' : '')) +
            det('Status', e.status) +
            det('Error', e.error_code, !!e.error_code) +
            det('Attempt', e.attempt || 1) +
            det('Latency', e.latency_ms == null ? '' : e.latency_ms + ' ms') +
            det('Prompt tokens', tok ? e.prompt_tokens || 0 : '') +
            det('Completion tokens', tok ? e.completion_tokens || 0 : '') +
            det('Cost', e.cost_usd == null ? '' : fmtUsd(e.cost_usd)) +
            det('List cost', e.list_usd == null ? '' : fmtUsd(e.list_usd)) +
            det('When', new Date(e.ts).toLocaleString()) +
            det('Log row', e.id) +
            det('Reason', e.fallback_reason, !!e.fallback_reason) +
            det('Client', e.client) +
            '</div>';
        }

        h += '<div class="act' + (open ? ' open' : '') + '" data-logrow="' + esc(String(e.id)) + '"' +
          ' role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="act-mark ' + (good ? 'ok' : 'bad') + '"></span>' +
          '<span class="act-main">' +
            '<span class="act-flow">' +
              (requested || served
                ? '<span class="act-req' + (requested ? '' : ' dim') + '">' + esc(requested || 'no model requested') + '</span>' +
                  (e.profile ? '<span class="act-chip">' + esc(e.profile) + '</span>' : '') +
                  '<span class="act-arrow">→</span>' +
                  '<span class="act-served">' + esc(served || 'nothing served it') + '</span>'
                : '<span class="act-req dim">no model reached the router</span>') +
              via.map(function (a) { return '<span class="act-chip via" title="one of your own model names">via ' + esc(a) + '</span>'; }).join('') +
            '</span>' +
            '<span class="act-meta">' + meta.join('') + '</span>' +
            (e.fallback_reason ? '<span class="act-reason">' + esc(e.fallback_reason) + '</span>' : '') +
            (!good && e.client ? '<span class="act-client">' + esc(e.client) + '</span>' : '') +
          '</span>' +
          '<span class="act-side">' +
            '<span class="act-status ' + (good ? 'ok' : 'bad') + '">' + esc(e.status == null ? '—' : e.status) + '</span>' +
            '<span class="eyebrow">' + esc(e.error_code || (good ? 'ok' : 'failed')) + '</span>' +
          '</span>' +
          detail +
          '</div>';
      });
      h += '</div>';
      if (state.logs.length >= 100) {
        h += '<div class="panel-pad" style="border-top:1px solid var(--hairline)">' +
          '<p class="hint">Showing the most recent 100 matches. Narrow the search to see further back — ' +
          'the log itself keeps the last ' + fmt(5000) + ' requests and trims itself as it goes.</p></div>';
      }
    }
    h += '</div></div>';
    return h;
  }

  function openReportAliasPop(alias) {
    var reportAlias = ((state.reports && state.reports.aliases) || []).filter(function (row) {
      return row.alias === alias;
    })[0];
    if (!reportAlias) return;

    var data = state.data || {};
    var providers = Object.create(null);
    var usableKeys = Object.create(null);
    (data.providers || []).forEach(function (provider) { providers[provider.provider_id] = provider; });
    (data.health || []).forEach(function (health) {
      usableKeys[health.provider_id] = (health.keys || []).filter(function (key) {
        return !key.dead && !key.disabled;
      }).length;
    });

    var activePairs = String(reportAlias.match || '').split(',').map(function (pair) { return pair.trim(); }).filter(Boolean);
    var offPairs = ((data.mapping_off || {})[alias] || []).filter(function (pair) {
      return activePairs.indexOf(pair) === -1;
    });
    var pairs = activePairs.concat(offPairs);
    var hasOwn = Object.prototype.hasOwnProperty;
    function badge(text, tone, title) {
      return '<span class="report-config-badge ' + tone + '"' +
        (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(text) + '</span>';
    }

    var rows = pairs.map(function (pair, index) {
      var cut = pair.indexOf('/');
      var providerId = cut < 0 ? '' : pair.slice(0, cut);
      var modelId = cut < 0 ? '' : pair.slice(cut + 1);
      var provider = providers[providerId];
      var model = provider && (provider.models || []).filter(function (item) {
        return item.model_id === modelId;
      })[0];
      var enabled = !offPairs.includes(pair);
      var keyCount = Number(provider && provider.key_count) || 0;
      var keyless = !!(provider && provider.keyless);
      var hasHealth = !!(provider && hasOwn.call(usableKeys, providerId));
      var usableCount = hasHealth ? usableKeys[providerId] : 0;
      var keyText = !provider ? 'Provider missing'
        : keyless ? 'Keyless'
        : !keyCount ? 'No key'
        : hasHealth ? usableCount + '/' + keyCount + ' usable'
        : keyCount + ' configured · unchecked';
      var keyTone = !provider || (!keyless && !keyCount) || (hasHealth && !usableCount) ? 'off'
        : !hasHealth && !keyless ? 'unknown' : 'ready';
      var serviceText = !provider ? 'Service missing' : provider.enabled === false ? 'Service off' : 'Service on';
      var serviceTone = !provider || provider.enabled === false ? 'off' : 'ready';
      var modelText = !model ? 'Model missing' : model.enabled === false ? 'Model off' : 'Model on';
      var modelTone = !model || model.enabled === false ? 'off' : 'ready';
      var modelName = model && model.display_name || modelId || pair;
      var observed = model && model.observed;
      var observedSamples = Number(observed && observed.samples) || 0;
      var observedRate = observed && observed.success_rate;
      var runtimeText = 'Unknown';
      var runtimeTone = 'unknown';
      var runtimeNote = 'Fewer than 3 recent model observations';
      if (!provider || !model) {
        runtimeNote = 'Provider or model is missing from the current configuration';
      } else if (!enabled || provider.enabled === false || model.enabled === false) {
        runtimeText = 'Paused';
        runtimeTone = 'unknown';
        runtimeNote = 'Not currently serving because it is excluded or switched off';
      } else if (provider.circuit === 'OPEN') {
        runtimeText = 'Down';
        runtimeTone = 'off';
        runtimeNote = 'Provider circuit is open' + (provider.last_error ? ': ' + provider.last_error : '');
      } else if (provider.circuit === 'HALF-OPEN') {
        runtimeText = 'Recovering';
        runtimeTone = 'unknown';
        runtimeNote = 'Provider circuit is testing recovery';
      } else if (observed && observed.cooldown_until && Date.parse(observed.cooldown_until) > Date.now()) {
        runtimeText = 'Down';
        runtimeTone = 'off';
        runtimeNote = 'Model is temporarily sidelined until ' + new Date(observed.cooldown_until).toLocaleString();
      } else if (observedSamples >= 3 && observedRate != null) {
        runtimeText = observedRate >= 99 ? 'Operational' : observedRate >= 90 ? 'Degraded' : 'Down';
        runtimeTone = observedRate >= 99 ? 'ready' : observedRate >= 90 ? 'unknown' : 'off';
        runtimeNote = observedSamples + ' observed requests · ' + Number(observedRate).toFixed(1) + '% success';
      }
      return '<li class="report-config-item"><div class="report-config-model"><span class="report-config-order">' + (index + 1) +
        '</span><div><strong>' + esc(modelName) + '</strong><code>' + esc(pair) + '</code></div></div>' +
        '<div class="report-config-states">' + badge(enabled ? 'In chain' : 'Excluded', enabled ? 'ready' : 'off') +
        badge(serviceText, serviceTone) + badge(modelText, modelTone) + badge(keyText, keyTone) +
        badge(runtimeText, runtimeTone, runtimeNote) + '</div></li>';
    });

    var old = document.querySelector('.pop-veil');
    if (old) old.remove();
    var veil = document.createElement('div');
    veil.className = 'pop-veil';
    veil.innerHTML = '<div class="pop-card report-config-dialog" role="dialog" aria-modal="true" aria-label="Configuration status for ' +
      esc(alias) + '"><div class="pop-head"><span class="prov">' + esc(alias) + '</span><button type="button" class="pop-x" aria-label="Close">✕</button></div>' +
      '<p class="hint report-config-note">Configuration and latest gateway-observed health; health is not a live provider probe. Hover a status for details.</p>' +
      (rows.length ? '<ul class="report-config-list">' + rows.join('') + '</ul>' :
        '<p class="hint">No provider models are configured for this alias.</p>') + '</div>';
    document.body.appendChild(veil);
    function close() { veil.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(event) { if (event.key === 'Escape') close(); }
    veil.addEventListener('click', function (event) { if (event.target === veil) close(); });
    var closeButton = veil.querySelector('.pop-x');
    if (closeButton) closeButton.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
  }

  function viewReports() {
    var report = state.reports;
    var h = pageHead('Reports', 'Reliability and estimated cost from this gateway’s own request history.',
      '<button class="secondary" id="btnRefreshReports"' + (state.reportBusy ? ' disabled' : '') + '>' +
      (state.reportBusy ? 'Refreshing…' : 'Refresh reports') + '</button>');
    h += '<div class="body">';
    if (!report) {
      h += '<div class="panel"><div class="panel-pad"><p class="hint">' +
        esc(state.reportError || (state.reportBusy ? 'Loading the last 24 hours of reports…' : 'Reports have not loaded yet.')) +
        '</p></div></div></div>';
      return h;
    }

    var overall = report.overall || {};
    var usage = report.usage_24h || {};
    var saved = Math.max(0, (usage.list_usd || 0) - (usage.cost_usd || 0));
    var successTone = overall.success_rate == null ? '' : overall.success_rate >= 99 ? 'ok' : overall.success_rate < 90 ? 'bad' : 'warn';
    h += '<div class="notice info reports-source"><div><strong>Trailing 24 hours</strong> · measured from requests handled by this gateway. ' +
      'TTFT uses streaming requests only; a successful failover counts as a successful request, not separate provider attempts.</div></div>';
    if (report.truncated) {
      h += '<div class="notice reports-warning"><div><strong>History limit reached.</strong> Results cover the most recent ' +
        fmt(report.retained_request_limit || 5000) + ' retained requests, so older requests in this window may be missing.</div></div>';
    }
    h += '<div class="kpi-grid report-kpis">' +
      kpiCard(ICO_REQ, '', fmt(overall.requests || 0), '', 'Requests · 24h',
        (overall.successes || 0) + ' successful · ' + Math.max(0, (overall.requests || 0) - (overall.successes || 0)) + ' failed') +
      kpiCard(ICO_CHECK, successTone, overall.success_rate == null ? '—' : overall.success_rate.toFixed(1), overall.success_rate == null ? '' : '%',
        'Success rate', overall.requests ? 'Final response seen by clients' : 'Waiting for first request') +
      kpiCard(ICO_CLOCK, '', overall.ttft_median_ms == null ? '—' : fmt(overall.ttft_median_ms), overall.ttft_median_ms == null ? '' : 'ms',
        'Median TTFT', overall.ttft_samples ? 'Across ' + fmt(overall.ttft_samples) + ' streaming responses' : 'No streaming TTFT recorded') +
      kpiCard(ICO_COIN, saved ? 'ok' : '', usage.requests ? fmtUsd(usage.cost_usd) : '—', '',
        'Estimated cost · 24h', saved ? fmtUsd(saved) + ' saved on free tiers' : (usage.requests ? 'From reported token usage' : 'No usage recorded')) +
      '</div>';

    if (state.reportError) {
      h += '<div class="notice bad reports-warning"><div><strong>Refresh failed.</strong> Showing the last loaded report. ' +
        esc(state.reportError) + '</div></div>';
    }
    var query = String(state.reportQuery || '').trim().toLowerCase();
    var models = (report.models || []).filter(function (row) { return !query || row.model.toLowerCase().indexOf(query) !== -1; });
    var aliases = (report.aliases || []).filter(function (row) {
      return !query || row.alias.toLowerCase().indexOf(query) !== -1 || String(row.match || '').toLowerCase().indexOf(query) !== -1;
    });
    var costs = (report.usage_pairs_24h || []).filter(function (row) {
      return !query || String(row.provider_id + ' ' + row.model_id).toLowerCase().indexOf(query) !== -1;
    });
    var sections = [
      { id: 'models', label: 'Models', count: (report.models || []).length },
      { id: 'aliases', label: 'My model aliases', count: (report.aliases || []).length },
      { id: 'costs', label: 'Costs', count: (report.usage_pairs_24h || []).length }
    ];
    h += '<div class="report-tabs" role="group" aria-label="Report sections">' +
      sections.map(function (section) {
        var active = state.reportSection === section.id;
        return '<button type="button" class="report-tab' + (active ? ' active' : '') +
          '" aria-pressed="' + active + '" data-report-section="' + section.id + '">' +
          section.label + '<span>' + fmt(section.count) + '</span></button>';
      }).join('') + '</div>';
    var visibleCount = state.reportSection === 'aliases' ? aliases.length
      : state.reportSection === 'costs' ? costs.length : models.length;
    h += '<div class="report-tools"><label class="field">Search reports<input type="search" id="reportSearch" value="' +
      esc(state.reportQuery) + '" placeholder="Model, alias, or provider" autocomplete="off"></label>' +
      '<span class="eyebrow">' + fmt(visibleCount) + ' matching rows</span></div>';

    function statusFor(row) {
      if (!row.requests || row.requests < 5 || row.success_rate == null) return { text: 'Not enough data', tone: 'unknown' };
      if (row.success_rate >= 99) return { text: 'Operational', tone: 'operational' };
      if (row.success_rate >= 90) return { text: 'Degraded', tone: 'degraded' };
      return { text: 'Down', tone: 'down' };
    }
    function reliabilityCells(row, name, target) {
      var status = statusFor(row);
      var modelCell = name === 'Alias'
        ? '<button type="button" class="report-alias-trigger" data-report-alias="' + esc(row.alias) +
          '" aria-label="Show configuration status for ' + esc(row.alias) + '" title="Show provider configuration">' +
          '<code>' + esc(row.alias) + '</code>' + ico(ICON_CHEVR, 12) + '</button>'
        : '<code>' + esc(row.model) + '</code>';
      return '<span class="cell-name" data-label="' + name + '">' + modelCell + '</span>' +
        (target ? '<span class="report-targets mono muted" data-label="Mapped to" title="' + esc(row.match || '') + '">' + esc(row.match || 'No provider chain') + '</span>' : '') +
        '<span class="mono muted" data-label="Requests">' + fmt(row.requests || 0) + '</span>' +
        '<span class="mono muted" data-label="Success · 24h">' + (row.success_rate == null ? '—' : row.success_rate.toFixed(1) + '%') + '</span>' +
        '<span class="mono muted" data-label="Median TTFT">' + (row.ttft_median_ms == null ? '—' : fmt(row.ttft_median_ms) + ' ms') + '</span>' +
        '<span class="mono muted" data-label="Est. cost">' + (row.requests ? fmtUsd(row.cost_usd) : '—') + '</span>' +
        '<span data-label="Status"><span class="report-status ' + status.tone +
        '" title="Needs at least 5 requests; operational at 99%+, degraded at 90%+, otherwise down.">' + status.text + '</span></span>';
    }
    function reliabilityPanel(title, note, rows, target, emptyText) {
      var columns = target ? 'minmax(120px,1.1fr) minmax(160px,1.4fr) 78px 110px 110px 90px 130px'
        : 'minmax(160px,1.6fr) 78px 110px 110px 90px 130px';
      var headers = '<span class="eyebrow">' + (target ? 'Alias' : 'Model') + '</span>' +
        (target ? '<span class="eyebrow">Mapped to</span>' : '') +
        '<span class="eyebrow">Requests</span><span class="eyebrow">Success · 24h</span>' +
        '<span class="eyebrow">Median TTFT</span><span class="eyebrow">Est. cost</span><span class="eyebrow">Status</span>';
      return '<div class="panel report-panel"><div class="panel-head"><div><h3>' + title + '</h3><p class="hint">' + note + '</p></div>' +
        '<span class="eyebrow">' + rows.length + ' shown</span></div>' +
        (rows.length ? '<div class="report-table-scroll"><div class="rows"><div class="row-head report-table-head" style="grid-template-columns:' + columns + '">' + headers + '</div>' +
          rows.map(function (row) {
            return '<div class="row report-row" style="grid-template-columns:' + columns + '">' +
              reliabilityCells(row, target ? 'Alias' : 'Model', target) + '</div>';
          }).join('') + '</div></div>'
          : '<div class="panel-pad"><p class="hint">' + emptyText + '</p></div>') +
        '</div>';
    }

    models.sort(function (a, b) { return b.requests - a.requests || a.model.localeCompare(b.model); });
    aliases.sort(function (a, b) { return b.requests - a.requests || a.alias.localeCompare(b.alias); });
    if (state.reportSection === 'aliases') {
      h += reliabilityPanel('My model aliases', 'Your mapped names, measured across the provider chain clients received.', aliases, true,
        query ? 'No aliases match this search.' : 'No names to measure yet — aliases this gateway serves show up here once requests reach them.');
    } else if (state.reportSection === 'costs') {
      h += '<div class="panel report-panel"><div class="panel-head"><div><h3>Cost by provider model</h3>' +
        '<p class="hint">Estimated from reported token usage · top 50 by tokens</p></div><span class="eyebrow">' + fmt(costs.length) + ' shown</span></div>';
      if (costs.length) {
        var costColumns = 'minmax(120px,1fr) minmax(160px,1.4fr) 78px 100px 110px 110px';
        h += '<div class="report-table-scroll"><div class="rows"><div class="row-head report-table-head" style="grid-template-columns:' + costColumns + '">' +
          '<span class="eyebrow">Service</span><span class="eyebrow">Model</span><span class="eyebrow">Calls</span>' +
          '<span class="eyebrow">Tokens</span><span class="eyebrow">Gateway cost</span><span class="eyebrow">List value</span></div>' +
          costs.map(function (row) {
            return '<div class="row report-row" style="grid-template-columns:' + costColumns + '">' +
              '<span class="cell-name" data-label="Service">' + esc(row.provider_id) + '</span>' +
              '<span class="mono muted" data-label="Model">' + esc(row.model_id) + '</span>' +
              '<span class="mono muted" data-label="Calls">' + fmt(row.requests || 0) + '</span>' +
              '<span class="mono muted" data-label="Tokens">' + fmtTokens(row.tokens || 0) + '</span>' +
              '<span class="mono muted" data-label="Gateway cost">' + fmtUsd(row.cost_usd) + '</span>' +
              '<span class="mono muted" data-label="List value">' + fmtUsd(row.list_usd) + '</span></div>';
          }).join('') + '</div></div>';
      } else {
        h += '<div class="panel-pad"><p class="hint">' + (query ? 'No cost rows match this search.' : 'No token usage to report in this 24-hour window.') + '</p></div>';
      }
      h += '</div>';
    } else {
      h += reliabilityPanel('Models', 'Direct requests to model names, grouped by the name clients requested.', models, false,
        query ? 'No models match this search.' : 'No direct model requests in this 24-hour window.');
    }
    h += '</div>';
    return h;
  }

  function logFiltered() {
    return !!(state.logQuery || state.logStatus || state.logFormat || state.logStream);
  }

  function refreshLogs() {
    var qs = ['limit=100'];
    if (state.logQuery) qs.push('q=' + encodeURIComponent(state.logQuery));
    if (state.logStatus) qs.push('status=' + state.logStatus);
    if (state.logFormat) qs.push('format=' + state.logFormat);
    if (state.logStream) qs.push('stream=1');
    state.logBusy = true;
    return api('/panel/api/logs?' + qs.join('&')).then(function (r) {
      state.logs = r.entries || [];
      state.logBusy = false;
      render();
    }).catch(function (e) { state.logBusy = false; toast(e.message, true); });
  }

  function refreshReports() {
    if (state.reportBusy) return Promise.resolve();
    state.reportBusy = true;
    state.reportError = '';
    render();
    return api('/panel/api/reports').then(function (report) {
      state.reports = report;
      state.reportBusy = false;
      render();
    }).catch(function (e) {
      state.reportBusy = false;
      state.reportError = e.message;
      render();
      toast(e.message, true);
    });
  }

  // Typing is a network round trip here, so it waits for a pause rather than
  // firing per keystroke.
  var logTimer = null;
  function refreshLogsSoon() {
    clearTimeout(logTimer);
    logTimer = setTimeout(function () {
      refreshLogs().then(function () {
        var again = document.getElementById('logSearch');
        if (again && document.activeElement !== again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
      });
    }, 300);
  }

  /* ================= playground ================= */

  // One real request through this gateway, from the panel.
  //
  // It exists because the first question a new install has is "does any of this
  // actually work?", and the answer used to require a client, a key and a shell.
  // Same router, same key pools, same failover as a client gets -- and if it
  // fails, every service that was tried and why, which is what turns "it does
  // not work" into "add a key for ChatAnywhere".
  // A chat, not a form. The Playground exists because the first question a new
  // install has is "does any of this actually work?", and the answer used to
  // require a client, a key and a shell. It sends through the same router, the
  // same key pools and the same failover a client gets -- and when it fails it
  // names every service that was tried, which is what turns "it does not work"
  // into "add a key for ChatAnywhere".
  //
  // The thread lives in state.play.messages so it survives a re-render, and the
  // whole thread is sent on every turn: a model that cannot see the earlier
  // turns is not the model a client gets.
  function viewPlay(d) {
    var p = state.play;
    var ready = d.providers.filter(function (x) { return x.enabled && (x.keyless || x.key_count); });
    var msgs = p.messages || [];

    // The picker offers only this install's own names — prism plus the model
    // names this gateway serves — by their display names. What stands behind a
    // name (the upstream ids, the catalog) stays in the alias map, not in a
    // chat box: a 400-row native dropdown is neither searchable nor
    // responsive, and the names this install exists to test are the ones in
    // front.
    var own = (d.routes || []).map(function (r) {
      return { value: r.alias, label: (r.title && String(r.title).trim()) || r.alias };
    }).filter(function (o) { return o.value && o.value !== 'prism'; });
    var labelFor = function (value) {
      if (value === 'prism') return 'Prism — dynamic, gateway picks';
      var hit = own.filter(function (o) { return o.value === value; })[0];
      return hit ? hit.label : value;
    };
    var playLabel = labelFor(p.model);
    var pickQuery = String(p.pickerQuery || '').toLowerCase();
    var pickList = own.filter(function (o) {
      return !pickQuery || (o.label + ' ' + o.value).toLowerCase().indexOf(pickQuery) !== -1;
    });

    var h = pageHead('Playground',
      'A real conversation through this gateway: the same router, the same keys and the same failover a client gets. Nothing here is metered against a customer.',
      '<button class="secondary" id="btnPlayNew" type="button"' + (msgs.length ? '' : ' disabled') + '>New chat</button>');

    h += '<div class="chat">';
    if (!ready.length) {
      h += '<div class="notice">' + svg('warn', 17) +
        '<div><strong>No service can answer yet.</strong> Add a key under Services — or use a keyless endpoint such as Ollama or LM Studio, which needs none.</div></div>';
    }

    // Header: who answers, and the knobs, folded away so the conversation owns
    // the screen. Kept in one row so nothing below it moves when it opens.
    h += '<div class="chat-head">' +
      '<label class="chat-model"><span>Model</span><div class="chat-picker' + (p.pickerOpen ? ' open' : '') + '" id="playPicker">' +
      '<button type="button" class="chat-model-btn" id="playModelBtn" aria-haspopup="listbox" aria-expanded="' + (p.pickerOpen ? 'true' : 'false') + '">' +
      '<span class="chat-model-label">' + esc(playLabel) + '</span><span class="chat-chev">' + svg('down', 14) + '</span></button>' +
      '<button class="ghost tiny" id="btnPlayRandom" type="button" title="Pick a random one of your models">random</button>' +
      (p.pickerOpen ?
        '<div class="chat-menu" id="playMenu" role="listbox">' +
        '<input id="playSearch" type="search" placeholder="Search your models…" autocomplete="off" value="' + esc(p.pickerQuery || '') + '">' +
        '<div class="chat-menu-list">' +
        '<button type="button" class="chat-opt' + (p.model === 'prism' ? ' selected' : '') + '" data-playmodel="prism" data-search="prism dynamic gateway picks">' +
        '<span>Prism — dynamic, gateway picks</span>' + (p.model === 'prism' ? '<span class="chat-opt-check">✓</span>' : '') + '</button>' +
        pickList.map(function (o) {
          var sel = p.model === o.value;
          return '<button type="button" class="chat-opt' + (sel ? ' selected' : '') + '" data-playmodel="' + esc(o.value) + '" data-search="' + esc((o.label + ' ' + o.value).toLowerCase()) + '">' +
            '<span>' + esc(o.label) + '</span>' + (sel ? '<span class="chat-opt-check">✓</span>' : '') + '</button>';
        }).join('') +
        (!own.length ? '<div class="chat-menu-empty">No model names yet — this gateway serves its catalog until you add one.</div>' :
          (!pickList.length ? '<div class="chat-menu-empty">No model matches “' + esc(p.pickerQuery) + '”.</div>' : '')) +
        '<div class="chat-menu-empty q" style="display:none">No model matches.</div>' +
        '</div></div>' : '') +
      '</div></label>' +
      '<button class="ghost" id="btnPlayOpts" type="button" aria-expanded="' + (p.showOpts ? 'true' : 'false') + '">' + svg('settings', 14) + 'Options</button>' +
      '<span class="eyebrow">' + ready.length + ' of ' + d.providers.length + ' services can answer</span>' +
      '</div>';

    if (p.showOpts) {
      h += '<div class="chat-opts">' +
        '<label class="field">Max tokens<input id="playMax" inputmode="numeric" value="' + esc(p.maxTokens) + '"></label>' +
        '<label class="field">Temperature<input id="playTemp" inputmode="decimal" value="' + esc(p.temperature) + '" placeholder="provider default"></label>' +
        '<label class="field">Reasoning<select id="playReasoning">' +
        [['', 'provider default'], ['low', 'low'], ['medium', 'medium'], ['high', 'high']].map(function (o) {
          return '<option value="' + o[0] + '"' + ((p.reasoningEffort || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>' +
        '<label class="field">System<textarea id="playSystem" rows="2" placeholder="optional — a persona or an instruction the whole thread shares">' + esc(p.system || '') + '</textarea></label>' +
        '</div>';
    }

    // The thread, in a positioned wrap so the scroll-to-bottom pill can float
    // over it (ChatGPT's ↓). A greeting is not a message: it is what an empty
    // chat says, and it is gone the moment there is one.
    h += '<div class="chat-wrap" id="chatWrap">' +
      '<div class="chat-scroll" id="chatScroll">';
    if (!msgs.length) {
      h += '<div class="chat-welcome">' +
        '<span class="chat-mark">' + svg('bolt', 22) + '</span>' +
        '<h3>Ask this gateway anything</h3>' +
        '<p>' + esc(p.model === 'prism' ? 'prism picks the service and moves on when one is busy.' : playLabel + ' answers — or 404s, if nothing behind it can serve.') + '</p>' +
        '<div class="chat-suggests">' + [
          'Say hello in one sentence.',
          'What model are you?',
          'Write a Python one-liner that reverses a string.',
          'Explain streaming vs non-streaming in one paragraph.'
        ].map(function (t) { return '<button type="button" data-suggest="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
        '</div>';
    }
    if (msgs.length) h += '<div class="chat-thread">';
    msgs.forEach(function (m, i) {
      var err = !!m.error;
      var meta = m.meta ? ('<div class="chat-meta">' + esc(m.meta) + '</div>') : '';
      var reasoning = (!err && m.reasoning && String(m.reasoning).trim())
        ? '<details class="msg-reason"><summary>Reasoning</summary><p>' + esc(m.reasoning) + '</p></details>' : '';
      var attempts = '';
      if (err && m.attempts && m.attempts.length) {
        attempts = '<div class="chat-attempts">' + m.attempts.map(function (a) {
          return '<div><span class="mono">' + esc(a.provider || '—') + '</span>' +
            '<span class="mono muted">' + esc(a.model || '—') + '</span>' +
            '<span class="muted">' + esc(a.reason || (a.status ? 'HTTP ' + a.status : '—')) + '</span></div>';
        }).join('') + '</div>';
      }
      h += '<div class="msg ' + (m.role === 'user' ? 'user' : (err ? 'bot err' : 'bot')) + '">' +
        '<div class="msg-avatar">' + (m.role === 'user' ? 'You' : (err ? '!' : svg('bolt', 13))) + '</div>' +
        '<div class="msg-body"' + (m.role === 'assistant' && !err ? ' data-play-msg="' + i + '"' : '') + '><div class="msg-text">' + reasoning + esc(m.content) + attempts + meta + '</div>' +
        '<div class="msg-tools">' +
        (err ? '' : '<button type="button" class="ghost tiny" data-copy-msg="' + i + '">Copy</button>') +
        '<button type="button" class="ghost tiny" data-del-msg="' + i + '" title="Remove this message">Delete</button>' +
        '</div></div></div>';
    });
    if (p.busy && !p.streaming) {
      h += '<div class="msg bot"><div class="msg-avatar">' + svg('bolt', 13) + '</div>' +
        '<div class="msg-body"><div class="msg-text typing"><span></span><span></span><span></span></div></div></div>';
    }
    if (msgs.length) h += '</div>';
    h += '</div>' +
      '<button type="button" class="chat-pill" id="btnScrollBottom">' + svg('down', 13) +
      '<span data-pill-label>Latest</span></button></div>';

    // The composer. Enter sends, Shift+Enter is a newline — the ChatGPT habit.
    h += '<div class="chat-composer">' +
      '<textarea id="playPrompt" rows="1" placeholder="Message ' + esc(playLabel) + '…" autocomplete="off">' + esc(p.prompt) + '</textarea>' +
      '<button class="primary send" id="btnPlaySend" type="button"' + (p.busy ? ' disabled' : '') + ' aria-label="Send">' +
      (p.busy ? '…' : svg('send', 16)) + '</button></div>' +
      '<p class="chat-hint">Enter sends · Shift+Enter for a new line · failures list every service tried</p>';
    h += '</div>';
    return h;
  }

  // The thread as the API wants it: a system turn when one was typed, then
  // every exchange in order. Assistant turns carry their own text only.
  function playPayload() {
    var p = state.play;
    var out = [];
    if (String(p.system || '').trim()) out.push({ role: 'system', content: String(p.system).trim() });
    (p.messages || []).forEach(function (m) {
      if (m.error) return; // a failed turn is not part of the conversation
      if (!String(m.content || '').trim()) return;
      out.push({ role: m.role, content: m.content });
    });
    return out;
  }

  // While a streamed answer is arriving, repaint just its bubble in place --
  // a full render per token would rebuild the composer around the typist.
  function paintMsg(idx, m) {
    var textEl = document.querySelector('[data-play-msg="' + idx + '"] .msg-text');
    if (!textEl) { render(); return; }
    var reasoning = (m.reasoning && String(m.reasoning).trim())
      ? '<details class="msg-reason" open><summary>Reasoning</summary><p>' + esc(m.reasoning) + '</p></details>' : '';
    textEl.innerHTML = reasoning + esc(m.content || '') +
      (m.meta ? '<div class="chat-meta">' + esc(m.meta) + '</div>' : '');
  }

  function playSend() {
    var p = state.play;
    var promptEl = document.getElementById('playPrompt');
    var maxEl = document.getElementById('playMax');
    var tempEl = document.getElementById('playTemp');
    var sysEl = document.getElementById('playSystem');
    var reasonEl = document.getElementById('playReasoning');
    if (reasonEl) p.reasoningEffort = reasonEl.value;
    if (promptEl) p.prompt = promptEl.value;
    if (maxEl) p.maxTokens = maxEl.value || p.maxTokens;
    if (tempEl) p.temperature = tempEl.value;
    if (sysEl) p.system = sysEl.value;
    var text = String(p.prompt || '').trim();
    if (!text) { toast('Type a message first', true); return; }
    if (p.busy) return;

    // The optimistic user turn: waiting for the server to echo your own
    // message back is how a chat feels broken.
    p.messages = (p.messages || []).concat([{ role: 'user', content: text }]);
    p.prompt = '';
    p.busy = true;
    var sent = playPayload();
    var model = p.model;
    render();
    scrollChat();
    var startedAt = Date.now();
    function playMetaLine(pg, usage) {
      return [pg && pg.model ? 'served by ' + pg.model : '', fmt(Date.now() - startedAt) + ' ms',
        usage ? fmt(usage.prompt_tokens) + ' in · ' + fmt(usage.completion_tokens) + ' out' : '',
        pg && pg.attempt > 1 ? 'failover ' + pg.attempt : ''].filter(Boolean).join(' · ');
    }
    // Stick to the bottom only if the reader was there. A reply landing
    // while they are reading history must not yank the thread away — the
    // pill counts it instead.
    function afterMsg() {
      p.busy = false; p.streaming = false;
      render();
      if (p.atBottom !== false) scrollChat();
      else { p.unseen = (p.unseen || 0) + 1; syncChatPill(); }
    }
    function finishJson(r) {
      if (r.ok) {
        p.messages.push({
          role: 'assistant', content: String(r.text || '').trim() || '(the model returned an empty answer)',
          reasoning: typeof r.reasoning === 'string' ? r.reasoning : '',
          meta: [r.model ? 'served by ' + r.model : '', r.ms ? fmt(r.ms) + ' ms' : '',
            r.usage ? fmt(r.usage.prompt_tokens) + ' in · ' + fmt(r.usage.completion_tokens) + ' out' : '',
            r.attempt > 1 ? 'failover ' + r.attempt : ''].filter(Boolean).join(' · ')
        });
      } else {
        p.messages.push({ role: 'assistant', error: true, content: r.error || 'the request failed', attempts: r.attempts || [] });
      }
      afterMsg();
    }
    fetch('/panel/api/playground', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: model, messages: sent,
        max_tokens: Number(p.maxTokens) || 1024,
        reasoning_effort: p.reasoningEffort || null,
        temperature: String(p.temperature || '').trim() === '' ? null : Number(p.temperature)
      })
    })
      .then(function (res) {
        var ct = res.headers.get('content-type') || '';
        if (ct.indexOf('event-stream') === -1 || !res.body) {
          return res.json().then(finishJson).catch(function (e) { finishJson({ ok: false, error: e.message }); });
        }
        // Streamed: an assistant bubble goes up now and tokens paint into it
        // as they land — the answer starts in a second instead of arriving
        // whole at the end of a slow generation.
        var msg = { role: 'assistant', content: '', reasoning: '', meta: '' };
        p.messages.push(msg);
        var idx = p.messages.length - 1;
        p.streaming = true;
        render();
        scrollChat();
        paintMsg(idx, msg);
        var reader = res.body.getReader();
        var dec = new TextDecoder();
        var buf = '', pg = null, usage = null, lastPaint = 0;
        function pump() {
          return reader.read().then(function (r) {
            if (r.done) {
              msg.content = String(msg.content || '').trim() || '(the model returned an empty answer)';
              msg.meta = playMetaLine(pg, usage);
              afterMsg();
              return;
            }
            buf += dec.decode(r.value, { stream: true });
            var lines = buf.split('\n');
            buf = lines.pop();
            lines.forEach(function (line) {
              line = line.trim();
              if (line.indexOf('data:') !== 0) return;
              var data = line.slice(5).trim();
              if (!data || data === '[DONE]') return;
              var j;
              try { j = JSON.parse(data); } catch (e) { return; }
              if (j.playground) { pg = j.playground; return; }
              if (j.usage) usage = j.usage;
              var d = j.choices && j.choices[0] && j.choices[0].delta;
              if (!d) return;
              if (d.content) msg.content += d.content;
              var rt = d.reasoning_content || d.reasoning || '';
              if (rt) msg.reasoning = (msg.reasoning || '') + rt;
            });
            var now = Date.now();
            if (now - lastPaint > 90) {
              lastPaint = now;
              msg.meta = playMetaLine(pg, usage);
              paintMsg(idx, msg);
              if (p.atBottom !== false) scrollChat();
            }
            return pump();
          });
        }
        return pump().catch(function (e) {
          msg.error = true;
          msg.content = e.message;
          afterMsg();
        });
      })
      .catch(function (e) {
        afterMsg();
        p.messages.push({ role: 'assistant', error: true, content: e.message, attempts: [] });
        render();
      });
  }

  // A one-line box that grows with what is typed, up to a limit: a composer at
  // a fixed height either hides the fourth line or wastes the screen.
  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(200, Math.max(44, el.scrollHeight)) + 'px';
  }

  function scrollChat(instant) {
    var el = document.getElementById('chatScroll');
    if (!el) return;
    if (instant) { el.style.scrollBehavior = 'auto'; el.scrollTop = el.scrollHeight; el.style.scrollBehavior = ''; }
    else el.scrollTop = el.scrollHeight;
    state.play.atBottom = true;
    state.play.unseen = 0;
    syncChatPill();
  }

  // The ↓ pill and the stick-to-bottom memory, in one place. atBottom is
  // measured from the live scroller (within 80px of the end counts as there),
  // so a background re-render can neither lose the reader's place nor steal
  // it: render() restores the exact offset, this only reports it.
  function syncChatPill() {
    var sc = document.getElementById('chatScroll');
    var wrap = document.getElementById('chatWrap');
    if (!sc || !wrap) return;
    var remaining = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
    var atBottom = remaining <= 80;
    state.play.atBottom = atBottom;
    if (atBottom) state.play.unseen = 0;
    var hasMsgs = !!(state.play.messages || []).length;
    wrap.classList.toggle('show-pill', !atBottom && hasMsgs);
    var label = wrap.querySelector('[data-pill-label]');
    if (label) label.textContent = state.play.unseen ? (state.play.unseen + ' new') : 'Latest';
  }

  function playNew(keepModel) {
    var prev = state.play;
    state.play = {
      model: keepModel ? prev.model : 'prism', prompt: '', system: '',
      maxTokens: prev.maxTokens, temperature: prev.temperature,
      busy: false, showOpts: prev.showOpts, messages: [], atBottom: true, unseen: 0,
      reasoningEffort: prev.reasoningEffort || '', pickerOpen: false, pickerQuery: '', pickerFocus: false
    };
    render();
  }

  /* ================= users ================= */

  // The customer side: who has an account, what plan they are on, and what they
  // have spent in the last 24 hours. A key with no owner never appears here --
  // the operator's own keys are not metered against anybody's plan.
  function viewUsers(d) {
    var users = d.users || [];
    var access = d.access || {};
    var active = users.filter(function (u) { return u.usage && u.usage.requests > 0; }).length;
    var paid = users.filter(function (u) { return u.plan === 'pro'; }).length;
    var total = d.users_total || users.length;

    var h = pageHead('Users',
      'Everyone who signed up for a key. Their usage is summed across every key on the account, because a per-key budget is resettable in ten seconds by minting another key.',
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end">' +
      '<span class="eyebrow">' + fmt(total) + ' account' + (total === 1 ? '' : 's') + (total > users.length ? ' · newest ' + users.length + ' shown' : '') + '</span>' +
      '<a class="button secondary" href="/" target="_blank" rel="noopener">Open the site</a></div>');

    h += '<div class="body">';

    h += '<div class="panel"><div class="panel-head"><h3>Access</h3><span class="eyebrow">' +
      (access.public_signup === '1' ? 'signups open' : 'signups closed') + '</span></div><div class="rows">' +
      kv('Accounts', fmt(total)) +
      kv('Requests in the last 24h', fmt(active) + ' account' + (active === 1 ? '' : 's') + ' with usage') +
      kv('On Pro', fmt(paid) + (paid ? ' of ' + fmt(total) : '')) +
      kv('Signups', access.public_signup === '1'
        ? 'open — ' + esc(d.site ? d.site.origin : '') + '/signup issues a key to anyone who asks'
        : 'closed — keys are issued from Connect only') +
      kv('Payments', access.paystack_configured
        ? 'Paystack configured · ' + esc(access.pro_currency) + ' ' + fmt(access.pro_price_minor) + ' minor units per ' + fmt(access.pro_days) + ' days'
        : 'not configured — Pro is granted by hand below') +
      '</div><div class="panel-pad" style="border-top:1px solid var(--hairline)">' +
      '<div class="row-form"><a class="button secondary" href="/signup" target="_blank" rel="noopener">Open signup</a>' +
      '<a class="button secondary" href="/pricing" target="_blank" rel="noopener">Open pricing</a></div>' +
      '<p class="hint tight">The pricing page renders from the same numbers the quota engine enforces, so it cannot advertise something the gateway does not do.</p></div></div>';

    h += '<div class="panel"><div class="panel-head"><h3>Accounts</h3><span class="eyebrow">24h usage</span></div>';
    if (!users.length) {
      h += '<div class="panel-pad">' + empty('No accounts yet',
        access.public_signup === '1'
          ? 'Share the site URL — a signup shows up here immediately, with its first key already issued.'
          : 'Signups are closed. Issue a key on Connect for someone you trust.') + '</div>';
    } else {
      h += '<div class="rows"><div class="row-head" style="grid-template-columns:1.5fr 100px 80px 90px 60px 1.5fr">' +
        '<span class="eyebrow">Account</span><span class="eyebrow">Plan</span><span class="eyebrow">Requests</span>' +
        '<span class="eyebrow">Tokens</span><span class="eyebrow">Keys</span><span class="eyebrow">Actions</span></div>';
      users.forEach(function (u) {
        var pro = u.plan === 'pro';
        var blocked = u.status !== 'active';
        var actions = '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">' +
          (blocked
            ? '<button class="secondary" data-user-status="active" data-user="' + esc(u.id) + '">Unblock</button>'
            : '<button class="secondary" data-user-status="blocked" data-user="' + esc(u.id) + '">Block</button>') +
          '<button class="secondary" data-user-plan="' + esc(u.id) + '" data-days="' + fmt(access.pro_days || 30) + '">' + (pro ? 'Extend' : 'Pro') + '</button>' +
          (pro ? '<button class="secondary" data-user-free="' + esc(u.id) + '">Free</button>' : '') +
          '<button class="secondary" data-user-keys="' + esc(u.id) + '">New key</button>' +
          '<button class="secondary" data-user-revoke="' + esc(u.id) + '">Revoke keys</button>' +
          '</div>';
        h += '<div class="row" style="grid-template-columns:1.5fr 100px 80px 90px 60px 1.5fr">' +
          '<span data-label="Account"><span class="mono">' + esc(u.email) + '</span>' +
          (u.name ? ' <span class="faint">' + esc(u.name) + '</span>' : '') +
          (blocked ? ' <span class="state-pill down" style="margin-left:6px">BLOCKED</span>' : '') +
          '<div class="faint" style="font-size:12px">joined ' + esc(relTime(u.created_at)) +
          (u.last_login_at ? ' · last seen ' + esc(relTime(u.last_login_at)) : '') + '</div></span>' +
          '<span data-label="Plan"><span class="chip' + (pro ? '' : ' off') + '">' + (pro ? 'pro' : 'free') + '</span>' +
          (pro && u.plan_expires_at ? '<div class="faint" style="font-size:12px">until ' + esc(new Date(u.plan_expires_at).toLocaleDateString()) + '</div>' : '') + '</span>' +
          '<span class="mono muted" data-label="Requests">' + fmt(u.usage ? u.usage.requests : 0) + '</span>' +
          '<span class="mono muted" data-label="Tokens">' + fmtTokens(u.usage ? u.usage.tokens : 0) + '</span>' +
          '<span class="mono muted" data-label="Keys">' + fmt(u.keys || 0) + '</span>' +
          '<span data-label="Actions">' + actions + '</span></div>';
      });
      h += '</div>';
    }
    h += '</div></div>';
    return h;
  }

  /* ================= settings ================= */

  // One page per concern instead of one long scroll: the Behaviour table alone
  // is a screen and a half, and the fields an admin actually edits were
  // somewhere beneath it. Everything here reads from the same /panel/api/state
  // payload the rest of the panel renders.
  function viewSettings(d) {
    var b = d.behavior || {};
    var h = pageHead('Settings', 'The provider list and every model live in this deployment. The catalog reference is refreshed on the schedule you set under General — manual-only if you switch it off. No telemetry, no heartbeat and no usage reporting.');
    h += '<div class="body">';

    var st = state.settingsTab || 'general';
    var tabs = [['general', 'General'], ['access', 'Access'], ['behaviour', 'Behaviour'], ['maintenance', 'Maintenance']];
    h += '<div class="toolbar" style="margin-bottom:14px">' + tabs.map(function (t) {
      return '<button class="filter" data-settingstab="' + t[0] + '" aria-pressed="' + (st === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div>';

    if (st === 'general') {
      var cat = d.catalog || {};
      h += '<div class="panel"><div class="panel-head"><h3>Catalog</h3><span class="eyebrow">providers &amp; models reference</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form"><label class="field" style="flex:1;min-width:280px">Catalog URL<input id="catalogUrl" value="' + esc(cat.url || 'https://tiermux.mainulislam3057.workers.dev/catalog') + '" placeholder="https://tiermux.mainulislam3057.workers.dev/catalog"></label>' +
        '<button class="primary" id="btnSyncCatalog">Sync now</button></div>' +
        '<p class="hint tight">' + esc(cat.providers || 0) + ' providers · ' + esc(cat.models || 0) + ' models · ' + (cat.synced_at ? 'synced ' + esc(cat.synced_at) : 'bundled snapshot') + '.</p>' +
        '<div class="row-form" style="margin-top:12px"><label class="field" style="max-width:320px">Auto-sync<select id="catalogAutoSync">' +
        [['off', 'Off — only when I press Sync now'], ['6', 'Every 6 hours (default)'], ['12', 'Every 12 hours'], ['24', 'Every 24 hours']].map(function (o) {
          return '<option value="' + o[0] + '"' + (String(cat.auto_sync_hours || '6') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
        }).join('') + '</select></label></div>' +
        '<p class="hint tight">' + (cat.last_auto_sync ? 'Last automatic check: ' + esc(cat.last_auto_sync) + '.' : 'No automatic check yet.') +
        (cat.auto_sync_error ? ' <span style="color:var(--warn)">Last check failed: ' + esc(cat.auto_sync_error) + '</span>' : '') + '</p>' +
        '<p class="hint tight">Sync fetches the <strong>full provider and model list</strong> from this URL, stores the snapshot in this deployment and uses it for the provider presets and the price/context reference. Saving routing only saves the URL and schedule; the fetch happens on <strong>Sync now</strong> or at the next scheduled check. A failed check keeps the current snapshot and tries again at the next one. Blank URL resets to the TierMux catalog.</p>' +
        '<p class="hint tight">New models and providers found upstream join the picker and the price/context reference automatically; new spellings of models you already serve join their failover chains. Nothing here adds a service or changes what your keys may call — that is still done under <strong>Services</strong>.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Services &amp; models</h3><span class="eyebrow">yours · stored here</span></div><div class="rows">' +
        kv('Services · models', d.config ? esc(d.config.provider_count) + ' · ' + fmt(d.config.model_count) : '—') +
        '</div><div class="panel-pad" style="border-top:1px solid var(--hairline)">' +
        '<div class="row-form"><a class="button secondary" href="/panel/api/export" download="tiermux-gateway-backup.json">Export everything</a></div>' +
        '<p class="hint tight">This gateway ships <strong>empty</strong>. Every service and model in it was added here, under <strong>Services</strong> and <strong>Models</strong>, and is stored in this deployment\'s database.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Routing</h3></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        '<label class="field">Hedge after (ms)<input id="hedgeAfterMs" value="' + esc(d.settings.hedge_after_ms || '') + '" placeholder="auto" inputmode="numeric"></label>' +
        '<label class="field">Key rotation<select id="keyRotation">' +
        '<option value="round_robin"' + (d.settings.key_rotation !== 'least_used' ? ' selected' : '') + '>round robin</option>' +
        '<option value="least_used"' + (d.settings.key_rotation === 'least_used' ? ' selected' : '') + '>least used first</option>' +
        '</select></label></div>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;margin-top:14px">' +
        '<input type="checkbox" id="ownModelsOnly" style="width:auto"' + (d.settings.own_models_only ? ' checked' : '') + '> Own models only</label>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;margin-top:8px">' +
        '<input type="checkbox" id="hideUpstream" style="width:auto"' + (d.settings.hide_upstream ? ' checked' : '') + '> Hide upstream names from customers</label>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;margin-top:8px">' +
        '<input type="checkbox" id="prismOwnOnly" style="width:auto"' + (d.settings.prism_own_only ? ' checked' : '') + '> Prism serves your model names only</label>' +
        '<div class="row-form" style="margin-top:14px"><button class="primary" id="btnSaveSettings">Save routing</button></div>' +
        '<p class="hint tight"><strong>Own models only</strong> makes <code class="inline">/v1/models</code> list just <code class="inline">auto</code> and your aliases — the names you chose — and hide the catalog rows beneath them. A client\'s picker then shows only your models. What a client may ask for is unchanged: a hidden catalog model still serves when named.</p>' +
        '<p class="hint tight"><strong>Prism serves your model names only</strong> removes the catalog safety net from <code class="inline">prism</code>: every prism request resolves through the model names tagged for the band it asks for, and when no tagged name can answer right now the request fails with a 404 instead of being served by a catalog model.</p>' +
        '<p class="hint tight"><strong>Hide upstream names from customers</strong> keeps the upstream to yourself: the answer, the headers, the model list and every streamed chunk carry the model name the caller asked for, and no provider, no real model id and no hop count. The request log, the Activity tab and the health table still record the pair that answered — for you.</p>' +
        '<p class="hint tight">When the first service has been silent this long, the next one is asked in parallel and whichever answers first is served; the other is cancelled. Empty adapts to each pair (3× its usual time to first byte, 1.5–8 s, 4 s when unknown); <code class="inline">0</code> switches hedging off.</p>' +
        '<p class="hint tight"><strong>Key rotation</strong> decides which of a service\'s keys takes the next request. Round robin walks the pool in order. <strong>Least used first</strong> hands each request to the key that has spent the smallest share of its day.</p></div></div>';
    }

    if (st === 'access') {
      var a = d.access || {};
      var webhook = (d.site ? d.site.origin : location.origin) + '/billing/webhook';

      h += '<div class="panel"><div class="panel-head"><h3>The site</h3><span class="eyebrow">what a visitor sees</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form" style="flex-direction:column;align-items:stretch;gap:12px">' +
        '<label class="field" style="flex:0 0 auto;max-width:420px">Site name<input id="siteName" value="' + esc(a.site_name || '') + '" placeholder="TierMux Gateway"></label>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;color:var(--text);flex:0 0 auto">' +
        '<input type="checkbox" id="publicSignup" style="width:auto;flex:0 0 auto"' + (a.public_signup === '1' ? ' checked' : '') + '> Public signups — anyone with the URL can create an account' +
        '</label></div>' +
        '<p class="hint tight">The landing page, pricing page, docs and account page live at the root of this gateway; the panel stays at <code class="inline">/panel</code> and no customer cookie opens it. With public signups off, keys are issued only from Connect, or per account on the Users tab.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Free plan</h3><span class="eyebrow">rolling 24 hours</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        numField('freeRequests', 'Requests per 24h', a.free_requests_per_day) +
        numField('freeTokens', 'Tokens per 24h', a.free_tokens_per_day) +
        numField('burstRpm', 'Burst per IP / min', a.burst_rpm) +
        '</div><div class="row-form">' +
        numField('maxInput', 'Max input tokens', a.max_input_tokens) +
        numField('maxOutput', 'Max output tokens', a.max_output_tokens) +
        numField('keysPerAccount', 'Keys per account', a.keys_per_account) +
        '</div>' +
        '<p class="hint tight">A rolling window, not a calendar day: capacity comes back an hour at a time. The token budget is prompt and completion together, summed across every key on the account. The output ceiling applies whether or not the caller sets <code class="inline">max_tokens</code>.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Pro plan</h3><span class="eyebrow">prepaid, no renewal</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        numField('proPrice', 'Price (minor units)', a.pro_price_minor, '900 = $9.00') +
        '<label class="field">Currency<select id="proCurrency">' +
        ['USD', 'NGN', 'KES', 'GHS', 'ZAR', 'EUR', 'GBP'].map(function (c) {
          return '<option value="' + c + '"' + ((a.pro_currency || 'USD').toUpperCase() === c ? ' selected' : '') + '>' + c + '</option>';
        }).join('') + '</select></label>' +
        numField('proDays', 'Days per payment', a.pro_days) +
        numField('proTokens', 'Tokens per window', a.pro_tokens) +
        '</div>' +
        '<p class="hint tight">Price is in the smallest unit of the currency — 900 is $9.00, 500000 is ₦5,000. A further payment extends from whatever is left rather than restarting it. Pro has no daily request quota; the token figure is the fair-use ceiling over the whole window.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Payments</h3><span class="eyebrow">' +
        (a.paystack_configured ? 'configured' : 'not configured') + '</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        '<label class="field" style="min-width:280px">Paystack secret key<input id="paystackSecret" type="password" autocomplete="off" placeholder="' +
        (a.paystack_configured ? 'configured — leave blank to keep it' : 'sk_live_… or sk_test_…') + '"></label>' +
        '</div>' +
        '<div class="row-form" style="margin-top:6px"><span class="eyebrow" style="align-self:center">Webhook URL</span>' +
        '<code class="inline" style="flex:1;min-width:260px;word-break:break-all">' + esc(webhook) + '</code>' +
        '<button class="secondary" type="button" data-copy="' + esc(webhook) + '">Copy</button></div>' +
        '<p class="hint tight">Add that URL in the Paystack dashboard under Settings → API Keys &amp; Webhooks, then paste the secret key here and save. A plan is only extended by a payment the provider confirms.</p>' +
        (a.paystack_configured ? '<div class="row-form" style="margin-top:6px"><button class="danger" type="button" data-clear-paystack="1">Remove payment configuration</button></div>' : '') +
        '</div></div>';

      h += '<div class="panel"><div class="panel-pad"><div class="row-form">' +
        '<button class="primary" id="btnSaveAccess">Save access settings</button></div>' +
        '<p class="hint tight">Changing a limit takes effect on the next request. Nothing here rewrites history: usage already recorded stays recorded.</p></div></div>';
    }

    if (st === 'behaviour') {
      h += '<div class="panel"><div class="panel-head"><h3>Behaviour</h3><span class="eyebrow">read-only</span></div><div class="rows">' +
        kv('Services tried per request', b.max_attempts + ' for a catalog model, ' + (b.max_attempts_auto || 8) + ' for <code class="inline">auto</code> and for your own mapped names — the list is spread across services rather than taking one service\'s best models in a row, so the budget cannot be spent on a single account') +
        kv('A service that refuses our credential (401/402) is', 'dropped for the rest of that request once its key pool is spent') +
        kv('New attempts stop being started after', (b.chain_deadline_seconds || 120) + 's on a streaming request, ' + Math.round((b.chain_deadline_non_stream_seconds || 600) / 60) + ' min otherwise') +
        kv('A silent service is hedged after', (b.hedge_after_ms === '0' ? 'never (switched off in Routing)' : b.hedge_after_ms ? b.hedge_after_ms + ' ms (pinned)' : (b.hedge_factor || 3) + '× its observed time to first byte, ' + ((b.hedge_min_ms || 1500) / 1000) + '–' + ((b.hedge_max_ms || 8000) / 1000) + ' s; ' + ((b.hedge_default_ms || 4000) / 1000) + ' s for a pair never seen') + ' — the next service runs in parallel and the loser is cancelled') +
        kv('Hedges are rationed to', 'at most ' + Math.round((b.hedge_budget_ratio || 0.1) * 100) + '% of a minute\'s requests (never fewer than ' + (b.hedge_budget_floor || 2) + '), and only onto a service with at least ' + Math.round((b.hedge_min_headroom || 0.25) * 100) + '% of its rpm/rpd budget unspent') +
        kv('Settings, key pools and API keys are cached in memory for', (b.hot_cache_seconds || 10) + 's per isolate, so a request costs no storage read; a change made here is immediate in this isolate') +
        kv('Consecutive failures before a circuit opens', b.fail_threshold) +
        kv('Circuit stays open for', b.circuit_open_seconds + 's, doubling on each re-open up to ' + Math.round((b.circuit_open_max_seconds || 1800) / 60) + ' min') +
        kv('Half-open probes', 'one at a time, ' + (b.probe_seconds || 30) + 's each') +
        kv('A model that 5xxes, times out or 404s on a healthy service is', 'paused ' + Math.round((b.model_open_seconds || 300) / 60) + ' min, doubling on each repeat pause up to ' + Math.round((b.model_open_max_seconds || 3600) / 60) + ' min') +
        kv('A model paused twice over is', 're-asked in the background (up to ' + (b.sidelined_rechecks_per_run || 5) + ' per probe) just before its pause expires') +
        kv('A model that fails a tool round-trip is demoted for', Math.round(((b.tool_demotion_seconds || 600) / 60)) + ' min — for that model only') +
        kv('A key that hits 429 is parked for', b.key_cooldown_seconds + 's, or as long as the service\'s Retry-After says; until midnight UTC on a daily-quota message') +
        kv('A key the service rejects (401/403) is', 'parked ' + Math.round((b.bad_key_park_seconds || 900) / 60) + ' min, and after ' + (b.bad_key_disable_after || 2) + ' rejections switched off — it is rechecked in the background on a backoff of ' + ((b.bad_key_recheck_hours || [1, 2, 4, 8, 16, 24]).join(', ')) + ' hours') +
        kv('Health state is saved every', (b.state_flush_seconds || 30) + 's, and restored on cold start') +
        kv('Identical requests de-duplicated within', b.dedup_ttl_seconds + 's') +
        kv('Services and models', 'stored in this deployment, added by you — never fetched') +
        '</div><div class="panel-pad" style="border-top:1px solid var(--hairline)"><p class="hint">Read from the running code, so this panel and the gateway cannot quietly disagree about what it does.</p></div></div>';
    }

    if (st === 'maintenance') {
      // The database this deployment is actually writing to. A code update
      // that pointed the Worker at a fresh, empty D1 looks identical from
      // every other page -- the panel works, the site renders, and an admin
      // row that is not there is the only symptom.
      h += '<div class="panel"><div class="panel-head"><h3>Database</h3><span class="eyebrow">what this deployment holds</span></div>' +
        '<div class="panel-pad" id="dbCard" style="padding-top:0"><p class="hint tight">Reading the tables…</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Maintenance</h3></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form"><button class="secondary" id="btnResetHealth">Clear health state</button>' +
        '<button class="danger" id="btnRevokeAll">Revoke all API keys</button></div>' +
        '<p class="hint tight">Clearing health forgets every circuit-breaker and key cooldown verdict. Keys you (or the gateway) switched <strong>off</strong> stay off: put them back in Services. Revoking every API key stops every client using this gateway at once.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Change password</h3></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form"><label class="field">Current<input id="pwCurrent" type="password" autocomplete="current-password"></label>' +
        '<label class="field">New<input id="pwNew" type="password" autocomplete="new-password" placeholder="at least 10 characters"></label>' +
        '<button class="primary" id="btnChangePw">Change</button></div>' +
        '<p class="hint tight">Every other signed-in session ends; this browser stays signed in.</p></div></div>';

      h += '<div class="panel"><div class="panel-pad"><p class="hint">TierMux Gateway v' + esc(d.version) +
        '. Updates are always an explicit action of yours — this gateway holds your provider keys and proxies your traffic, so it will never fetch and run new code on its own.</p></div></div>';
    }

    h += '</div>';
    return h;
  }

  function kv(label, value) {
    return '<div class="row" style="grid-template-columns:340px 1fr">' +
      '<span class="muted" data-label="Setting" style="font-size:13px">' + esc(label) + '</span>' +
      '<span class="mono" data-label="Value">' + value + '</span></div>';
  }

  // Numeric settings are stored as strings and validated by the parser that
  // reads them, so a typo falls back to the default rather than reaching the
  // quota engine.
  function numField(id, label, value, hint) {
    return '<label class="field">' + esc(label) +
      '<input id="' + id + '" inputmode="numeric" value="' + esc(value == null ? '' : value) + '"' +
      (hint ? ' placeholder="' + esc(hint) + '"' : '') + '></label>';
  }

  // The Database card: what this deployment is actually writing to. A code
  // update that repointed the Worker at a fresh, empty database looks identical
  // from every other page -- the panel works, the site renders, and an admin
  // row that is not there is the only symptom. So the card leads with it.
  function dbRefresh() {
    var box = document.getElementById('dbCard');
    if (!box) return;
    box.innerHTML = '<p class="hint tight">Reading the tables…</p>';
    api('/panel/api/data').then(function (r) {
      var node = document.getElementById('dbCard');
      if (!node) return;
      if (!r || !r.ok) {
        node.innerHTML = '<p class="hint tight">Could not read the database' + (r && r.error ? ': ' + esc(r.error) : '.') + '</p>';
        return;
      }
      var c = r.counts || {};
      var live = ['config', 'provider_keys', 'api_keys', 'users', 'request_log'].filter(function (t) { return c[t]; });
      var rows = [
        ['Admin', r.admin ? r.admin.username : 'none'],
        ['Installed', r.installed ? 'yes' : 'no'],
        ['Config', r.config ? ('v' + (r.config.version || '?') + (r.config.generated_at ? ' · ' + String(r.config.generated_at).slice(0, 10) : '')) : 'not written'],
        ['Services', r.installed ? fmt(c.provider_keys) + ' provider keys' : '—'],
        ['API keys', r.installed ? fmt(c.api_keys) + ' issued' : '—'],
        ['Accounts', r.installed ? fmt(c.users) + ' users · ' + fmt(c.key_owners) + ' owners' : '—'],
        ['Requests', fmt(c.request_log) + ' logged'],
        ['Schema', c.schema_version == null ? 'unknown' : c.schema_version + ' migrations applied']
      ];
      node.innerHTML =
        (!live.length ? '<div class="notice">' + svg('warn', 16) +
          '<div><strong>This database is empty.</strong> Nothing has been written to it: a fresh D1 binding, or a data directory on a first run. Nothing is lost.</div></div>' : '') +
        '<div class="rows">' + rows.map(function (row) { return kv(row[0], esc(row[1])); }).join('') + '</div>';
    }).catch(function (e) {
      var node = document.getElementById('dbCard');
      if (node) node.innerHTML = '<p class="hint tight">Could not read the database: ' + esc(e.message) + '</p>';
    });
  }

  /* ================= render + wiring ================= */

  function render() {
    var d = state.data;
    if (!d) return;
    // A tab the panel no longer ships ("routes", the old name of the removed
    // mapping page, or a stale URL) falls through to the Overview.
    var fn = { overview: viewOverview, services: viewServices, models: viewModels, playground: viewPlay, connect: viewConnect, users: viewUsers, activity: viewActivity, reports: viewReports, settings: viewSettings }[state.tab] || viewOverview;
    // A re-render replaces every node, which quietly resets both scroll
    // positions to the top. On the Models page that meant every toggle
    // action (load() after it) threw the operator back to the header, and in
    // the Playground every background refresh yanked the thread to wherever
    // the fresh node started. Capture both, restore both: page scroll as it
    // was, thread scroll as it was — pinned to the bottom only when it
    // already was (see syncChatPill). setTab() is the one caller that wants
    // the top, and it scrolls there itself after render().
    var pageY = window.scrollY || 0;
    var scBefore = document.getElementById('chatScroll');
    var chatTop = scBefore ? scBefore.scrollTop : null;
    var chatStick = !scBefore || (scBefore.scrollHeight - scBefore.scrollTop - scBefore.clientHeight <= 80);
    document.getElementById('view').innerHTML = fn(d);
    document.getElementById('railName').textContent = (d.admin && d.admin.username) || 'admin';
    document.getElementById('railAvatar').textContent = initials((d.admin && d.admin.username) || 'A');
    var tally = { services: d.providers.length, models: d.config ? d.config.model_count : 0, users: d.users_total || 0 };
    Object.keys(tally).forEach(function (k) {
      var el = document.querySelector('.nav button[data-tab="' + k + '"] .tally');
      if (el) el.textContent = tally[k] ? fmt(tally[k]) : '';
    });
    wire();
    if (pageY) window.scrollTo(0, pageY);
    var scAfter = document.getElementById('chatScroll');
    if (scAfter && chatTop !== null) {
      scAfter.style.scrollBehavior = 'auto';
      scAfter.scrollTop = chatStick ? scAfter.scrollHeight : chatTop;
      scAfter.style.scrollBehavior = '';
    }
    syncChatPill();
  }

  // The tab lives in the URL as well as in memory, so a reload lands where the
  // operator was instead of on the Overview. replaceState, not a hash: no
  // history entry per click, no jump, and the server never sees it.
  var TABS = ['overview', 'services', 'models', 'playground', 'connect', 'users', 'activity', 'reports', 'settings'];
  function tabFromUrl() {
    var m = /[?&]tab=([a-z]+)/.exec(location.search || '');
    return m && TABS.indexOf(m[1]) !== -1 ? m[1] : '';
  }
  function rememberTab(tab) {
    try {
      var url = location.pathname + (tab === 'overview' ? '' : '?tab=' + tab);
      if (url !== location.pathname + location.search) history.replaceState(null, '', url);
    } catch (_) { /* a sandboxed frame may refuse; the tab still works */ }
  }

  function setTab(tab) {
    state.tab = tab;
    rememberTab(tab);
    Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    document.getElementById('rail').classList.remove('open');
    document.getElementById('backdrop').classList.remove('visible');
    if (tab === 'activity' && !state.logs.length) refreshLogs();
    if (tab === 'reports') refreshReports();
    render();
    window.scrollTo(0, 0);
  }

  function wire() {
    on('btnBackup', 'click', downloadBackup);
    on('btnRestore', 'click', function () { document.getElementById('backupFile').click(); });
    on('backupFile', 'change', restoreBackup);
    on('btnRefreshLogs', 'click', refreshLogs);
    on('btnRefreshReports', 'click', refreshReports);
    each('[data-report-section]', function (button) {
      button.addEventListener('click', function () {
        state.reportSection = button.getAttribute('data-report-section');
        render();
      });
    });
    each('[data-report-alias]', function (button) {
      button.addEventListener('click', function () {
        openReportAliasPop(button.getAttribute('data-report-alias'));
      });
    });
    on('reportSearch', 'input', function (ev) {
      state.reportQuery = ev.target.value;
      var pos = ev.target.selectionStart;
      render();
      var again = document.getElementById('reportSearch');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
    // The Playground. The textarea keeps its own value while typing (a render
    // replaces the node), and Ctrl/Cmd+Enter sends without reaching for the
    // mouse -- the habit every chat box has taught.
    on('btnPlaySend', 'click', playSend);
    on('btnPlayNew', 'click', function () { playNew(false); });
    on('btnPlayOpts', 'click', function () { state.play.showOpts = !state.play.showOpts; render(); });
    // Keep focus where the user left it: re-rendering the thread must not steal
    // the caret out of the composer mid-sentence.
    var playPrompt = document.getElementById('playPrompt');
    if (playPrompt) {
      var wasFocused = document.activeElement && document.activeElement.id === 'playPrompt';
      autoGrow(playPrompt);
      if (wasFocused) playPrompt.focus();
      playPrompt.addEventListener('input', function () { state.play.prompt = playPrompt.value; autoGrow(playPrompt); });
      playPrompt.addEventListener('keydown', function (e) {
        // Enter sends, Shift+Enter is a newline -- the chat habit. Cmd/Ctrl+Enter
        // still sends for anyone used to the old playground.
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); playSend(); }
      });
    }
    // The model picker: own names only, searched in place. Opening re-renders
    // with the menu in the markup; typing then filters the rows already in
    // the DOM — a render per keystroke would steal the caret from the search.
    on('playModelBtn', 'click', function (e) {
      e.stopPropagation();
      state.play.pickerOpen = !state.play.pickerOpen;
      state.play.pickerQuery = '';
      state.play.pickerFocus = state.play.pickerOpen;
      render();
    });
    var playSearch = document.getElementById('playSearch');
    if (playSearch) {
      if (state.play.pickerFocus) { state.play.pickerFocus = false; playSearch.focus(); playSearch.select(); }
      playSearch.addEventListener('input', function () {
        state.play.pickerQuery = playSearch.value;
        var q = playSearch.value.toLowerCase();
        var any = false;
        each('[data-playmodel]', function (b) {
          var show = !q || (b.getAttribute('data-search') || '').indexOf(q) !== -1;
          b.style.display = show ? '' : 'none';
          if (show) any = true;
        });
        var empty = document.querySelector('.chat-menu-empty.q');
        if (empty) empty.style.display = any ? 'none' : '';
      });
      playSearch.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          state.play.pickerOpen = false;
          state.play.pickerQuery = '';
          render();
          var btn = document.getElementById('playModelBtn');
          if (btn) btn.focus();
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          var first = document.querySelector('[data-playmodel]:not([style*="none"])');
          if (first) first.click();
        }
      });
    }
    each('[data-playmodel]', function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        state.play.model = b.getAttribute('data-playmodel') || 'prism';
        state.play.pickerOpen = false;
        state.play.pickerQuery = '';
        render();
      });
    });
    // Clicking away closes the menu. One listener for the page's lifetime:
    // render() replaces the picker node, the listener reads the fresh one.
    if (!document.documentElement.dataset.playAway) {
      document.documentElement.dataset.playAway = '1';
      document.addEventListener('click', function (e) {
        if (!state.play || !state.play.pickerOpen) return;
        var picker = document.getElementById('playPicker');
        if (picker && !picker.contains(e.target)) {
          state.play.pickerOpen = false;
          state.play.pickerQuery = '';
          render();
        }
      });
    }
    // "random": one of your own models, not prism — the point is to test a
    // name and see it answer, not to let the router hide which one ran.
    on('btnPlayRandom', 'click', function () {
      var list = (state.data.routes || []).map(function (r) { return r.alias; }).filter(function (v) { return v && v !== 'prism'; });
      if (!list.length) { toast('This gateway has no model names to test yet', true); return; }
      state.play.model = list[Math.floor(Math.random() * list.length)];
      state.play.pickerOpen = false;
      state.play.pickerQuery = '';
      render();
    });
    var playMax = document.getElementById('playMax');
    if (playMax) playMax.addEventListener('input', function () { state.play.maxTokens = playMax.value; });
    var playTemp = document.getElementById('playTemp');
    if (playTemp) playTemp.addEventListener('input', function () { state.play.temperature = playTemp.value; });
    var playReasoning = document.getElementById('playReasoning');
    if (playReasoning) playReasoning.addEventListener('change', function () { state.play.reasoningEffort = playReasoning.value; });
    var playSystem = document.getElementById('playSystem');
    if (playSystem) playSystem.addEventListener('input', function () { state.play.system = playSystem.value; });
    each('[data-suggest]', function (b) {
      b.addEventListener('click', function () {
        state.play.prompt = b.getAttribute('data-suggest');
        var box = document.getElementById('playPrompt');
        if (box) { box.value = state.play.prompt; box.focus(); autoGrow(box); }
      });
    });
    each('[data-copy-msg]', function (b) {
      b.addEventListener('click', function () {
        var m = state.play.messages[Number(b.getAttribute('data-copy-msg'))];
        if (m) copy(m.content, 'Copied');
      });
    });
    each('[data-del-msg]', function (b) {
      b.addEventListener('click', function () {
        state.play.messages.splice(Number(b.getAttribute('data-del-msg')), 1);
        render();
      });
    });
    // The thread's own scroll memory. This replaces the old unconditional
    // scrollChat() at the end of wire(), which sent the reader to the bottom
    // on every background refresh — the visible 'ping' every 10 seconds.
    // render() now restores the offset; this only watches it, and the pill
    // is how a reader who scrolled up gets back down.
    var chatScroller = document.getElementById('chatScroll');
    if (chatScroller) chatScroller.addEventListener('scroll', syncChatPill, { passive: true });
    on('btnScrollBottom', 'click', function () { scrollChat(); });
    // "Test this service" from a Services row: open the Playground aimed at the
    // model that service leads with, so the first request is one click away.
    each('[data-play-model]', function (b) {
      b.addEventListener('click', function () {
        state.play.model = b.getAttribute('data-play-model');
        state.play.result = null;
        setTab('playground');
      });
    });
    on('btnCopyEndpoint', 'click', function () { copy(location.origin, 'Endpoint copied'); });
    on('btnCopyKey', 'click', function () { copy(state.freshKey, 'Key copied'); });
    each('[data-copy]', function (b) { b.addEventListener('click', function () { copy(b.getAttribute('data-copy'), 'Copied'); }); });
    // The Overview checklist links straight to the tab that finishes the step.
    each('[data-goto]', function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-goto')); });
    });
    // Overview service-health segmented control: switch the row set in place,
    // keeping the page scroll position that render() restores.
    each('[data-ovhealth]', function (b) {
      b.addEventListener('click', function () {
        state.ovHealth = b.getAttribute('data-ovhealth');
        render();
      });
    });

    each('[data-svc]', function (b) {
      b.addEventListener('click', function () { toggleSvc(b.getAttribute('data-svc')); });
    });
    each('[data-svc-open]', function (b) {
      b.addEventListener('click', function () { openService(b.getAttribute('data-svc-open')); });
    });
    // Provider names on the Overview and Models tabs open the key pool.
    each('[data-open-svc]', function (b) {
      b.addEventListener('click', function () { openService(b.getAttribute('data-open-svc')); });
    });
    each('[data-toggle-svc]', function (sw) {
      sw.addEventListener('click', function () {
        var id = sw.getAttribute('data-toggle-svc');
        sw.disabled = true;
        api('/panel/api/providers/' + encodeURIComponent(id) + '/toggle', { method: 'POST' })
          .then(function (r) { toast(id + (r.enabled ? ' switched on' : ' switched off')); return load(); })
          .catch(function (e) { toast(e.message, true); sw.disabled = false; });
      });
    });
    each('[data-toggle-model]', function (sw) {
      sw.addEventListener('click', function () {
        var provider = sw.getAttribute('data-toggle-model');
        var model = sw.getAttribute('data-model');
        sw.disabled = true;
        api('/panel/api/models/toggle', { method: 'POST', body: { provider: provider, model: model } })
          .then(function (r) { toast(model + (r.enabled ? ' switched on' : ' switched off')); return load(); })
          .catch(function (e) { toast(e.message, true); sw.disabled = false; });
      });
    });

    each('[data-add-key]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-add-key');
        var input = document.querySelector('[data-newkey="' + id + '"]');
        var value = input.value.trim();
        if (!value) { toast('Paste a key first', true); return; }
        var nameEl = document.querySelector('[data-newkeylabel="' + id + '"]');
        var label = nameEl ? nameEl.value.trim().slice(0, 40) : '';
        run(b, saveKeys(id, currentKeys(id).concat([{ value: value, label: label }]))
          .then(function () { toast('Key added to ' + id); }));
      });
    });
    each('[data-drop-key]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-drop-key');
        var keys = currentKeys(id).slice();
        keys.splice(Number(b.getAttribute('data-idx')), 1);
        run(b, saveKeys(id, keys).then(function () { toast('Key removed'); }));
      });
    });
    each('[data-toggle-key]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-toggle-key');
        var idx = Number(b.getAttribute('data-idx'));
        // The button carries the state the click MOVES TO, and the switch-off
        // side is the one that needs a second thought: it takes the account out
        // of rotation until someone puts it back.
        var off = b.getAttribute('data-off') === '1';
        var apply = function () {
          var keys = currentKeys(id).map(function (k, i) {
            if (i !== idx) return k;
            return off ? { value: k.value, label: k.label, off: true } : { value: k.value, label: k.label, enable: true };
          });
          run(b, saveKeys(id, keys).then(function () { toast(off ? 'Key switched off' : 'Key switched on'); }));
        };
        if (!off) { apply(); return; }
        confirmThen('Switch this key off?',
          'The gateway will stop sending anything with this credential — every request that would have used it goes to another key instead. Switch it back on here when the account is sorted out.',
          apply);
      });
    });
    each('[data-keylabel]', function (el) {
      // change, not keyup: the name is saved when focus leaves the box, so
      // typing does not POST the whole pool on every character.
      el.addEventListener('change', function () {
        var id = el.getAttribute('data-keylabel');
        var idx = Number(el.getAttribute('data-idx'));
        var label = el.value.trim().slice(0, 40);
        el.value = label;
        var keys = currentKeys(id).map(function (k, i) {
          return i === idx ? { value: k.value, label: label } : k;
        });
        run(null, saveKeys(id, keys).then(function () { toast(label ? 'Named "' + label + '"' : 'Name cleared'); }));
      });
    });

    on('btnFillKey', 'click', function () {
      var v = (val('fillKey') || '').trim();
      if (!v) { toast('Paste a key first', true); return; }
      state.pastedKey = v;
      render();
      toast('Examples filled with your key');
    });
    on('btnClearFill', 'click', function () {
      state.pastedKey = '';
      render();
    });
    var fillKey = document.getElementById('fillKey');
    if (fillKey) {
      fillKey.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); document.getElementById('btnFillKey').click(); }
      });
    }

    each('[data-agent]', function (b) {
      b.addEventListener('click', function () {
        state.agent = b.getAttribute('data-agent');
        render();
      });
    });

    var logSearch = document.getElementById('logSearch');
    if (logSearch) {
      logSearch.addEventListener('input', function () {
        state.logQuery = logSearch.value;
        refreshLogsSoon();
      });
    }
    each('[data-logfilter]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-logfilter');
        state.logStatus = state.logStatus === k ? '' : k;
        refreshLogs();
      });
    });
    each('[data-logformat]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-logformat');
        state.logFormat = state.logFormat === k ? '' : k;
        refreshLogs();
      });
    });
    each('[data-logstream]', function (b) {
      b.addEventListener('click', function () {
        state.logStream = !state.logStream;
        refreshLogs();
      });
    });
    // A row opens in place. Separate clicks must not fight over one open id:
    // two failures side by side are exactly what an operator compares, so the
    // map keeps every expanded row.
    each('[data-logrow]', function (row) {
      var id = row.getAttribute('data-logrow');
      var toggle = function () {
        state.logOpen = state.logOpen || {};
        if (state.logOpen[id]) delete state.logOpen[id];
        else state.logOpen[id] = true;
        render();
      };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); }
      });
      // Selecting an id out of the expanded record must not fold the row away.
      Array.prototype.forEach.call(row.querySelectorAll('.act-detail'), function (box) {
        box.addEventListener('click', function (ev) { ev.stopPropagation(); });
      });
    });
    on('logClear', 'click', function () {
      state.logQuery = '';
      state.logStatus = '';
      state.logFormat = '';
      state.logStream = false;
      refreshLogs();
    });

    var svcSearch = document.getElementById('svcSearch');
    if (svcSearch) {
      svcSearch.addEventListener('input', function () {
        state.svcSearch = svcSearch.value;
        render();
        // Re-rendering replaces the node, so the caret has to be restored or a
        // second keystroke loses focus.
        var again = document.getElementById('svcSearch');
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    each('[data-svcfilter]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-svcfilter');
        state.svcFilter = state.svcFilter === k ? '' : k;
        render();
      });
    });
    // Escape hatch for the empty state above.
    each('[data-svcclear]', function (b) {
      b.addEventListener('click', function () {
        state.svcSearch = '';
        state.svcFilter = '';
        render();
      });
    });

    var search = document.getElementById('modelSearch');
    if (search) {
      search.addEventListener('input', function () {
        state.modelSearch = search.value;
        render();
        // Re-rendering replaces the node, so the caret has to be restored or a
        // second keystroke loses focus.
        var again = document.getElementById('modelSearch');
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    each('[data-mflag]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-mflag');
        state.modelFlags = state.modelFlags || {};
        state.modelFlags[k] = !state.modelFlags[k];
        render();
      });
    });
    ['modelCtx', 'modelCost', 'modelBand', 'modelSort', 'modelProvider'].forEach(function (id) {
      var sel = document.getElementById(id);
      if (sel) sel.addEventListener('change', function () { state[id] = sel.value; render(); });
    });
    on('modelClear', 'click', function () {
      state.modelFlags = {}; state.modelCtx = ''; state.modelCost = ''; state.modelBand = ''; state.modelSort = ''; state.modelProvider = '';
      render();
    });

    on('btnCreateKey', 'click', function () {
      var body = {
        name: val('newKeyName') || 'Unnamed key',
        rate_limit_rpm: Number(val('newKeyRpm')) || 0,
        rate_limit_rpd: Number(val('newKeyRpd')) || 0
      };
      run(document.getElementById('btnCreateKey'), api('/panel/api/keys', { method: 'POST', body: body })
        .then(function (r) { state.freshKey = r.key; return load(); }));
    });
    each('[data-revoke-key]', function (b) {
      b.addEventListener('click', function () {
        confirmThen('Revoke this key?', 'Any client still using it stops working immediately.', function () {
          run(b, api('/panel/api/keys/' + b.getAttribute('data-revoke-key') + '/revoke', { method: 'POST' })
            .then(function () { toast('Key revoked'); return load(); }));
        });
      });
    });

    on('btnAddCustom', 'click', function () { openCustomDialog(null); });
    on('btnAddModel', 'click', function () {
      var first = (state.data.providers || [])[0];
      openModelDialog({ provider_id: first ? first.provider_id : '' });
    });
    each('[data-add-model]', function (b) {
      b.addEventListener('click', function () {
        openModelDialog({ provider_id: b.getAttribute('data-add-model') });
      });
    });
    each('[data-edit-model]', function (b) {
      b.addEventListener('click', function () {
        var provider = b.getAttribute('data-edit-model');
        var model = b.getAttribute('data-model');
        var p = (state.data.providers || []).filter(function (x) { return x.provider_id === provider; })[0];
        var m = p ? (p.models || []).filter(function (x) { return x.model_id === model; })[0] : null;
        openModelDialog({
          editing: true,
          provider_id: provider,
          model_id: model,
          display_name: m ? m.display_name : '',
          tier: m ? m.tier : 'mid',
          context_window: m ? m.context_window : '',
          free: m ? m.free : true,
          input_price: m ? m.input_price : 0,
          output_price: m ? m.output_price : 0,
          tools: m ? m.tools : false,
          vision: m ? m.vision : false,
          reasoning: m ? m.reasoning : false
        });
      });
    });
    each('[data-refresh-custom]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-refresh-custom');
        run(b, api('/panel/api/custom-providers/' + encodeURIComponent(id) + '/refresh', { method: 'POST' })
          .then(function (r) {
            var n = (r.models || []).length;
            toast('Refreshed: ' + n + ' model' + (n === 1 ? '' : 's') + (r.added ? ', ' + r.added + ' new' : '') +
              (r.held ? ', ' + r.held + ' not added: the service is full' : ''));
            return load();
          }));
      });
    });
    each('[data-edit-custom]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-edit-custom');
        var row = (state.data.custom_providers || []).filter(function (p) { return p.provider_id === id; })[0];
        if (row) openCustomDialog(row);
      });
    });
    each('[data-del-custom]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-del-custom');
        confirmThen('Remove ' + id + '?', 'Its models leave routing and its keys are deleted with it.', function () {
          run(b, api('/panel/api/custom-providers/' + encodeURIComponent(id), { method: 'DELETE' })
            .then(function () { toast(id + ' removed'); return load(); }));
        });
      });
    });

    /* ---- accounts ---- */

    each('[data-user-plan]', function (b) {
      b.addEventListener('click', function () {
        var days = Number(b.getAttribute('data-days')) || 30;
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-plan')) + '/plan', {
          method: 'POST', body: { plan: 'pro', days: days }
        }).then(function (r) { toast('Pro until ' + new Date(r.expires_at).toLocaleDateString()); return load(); }));
      });
    });
    each('[data-user-free]', function (b) {
      b.addEventListener('click', function () {
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-free')) + '/plan', {
          method: 'POST', body: { plan: 'free' }
        }).then(function () { toast('Moved to the free plan'); return load(); }));
      });
    });
    each('[data-user-status]', function (b) {
      b.addEventListener('click', function () {
        var status = b.getAttribute('data-user-status');
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user')) + '/status', {
          method: 'POST', body: { status: status }
        }).then(function () { toast(status === 'blocked' ? 'Account blocked' : 'Account unblocked'); return load(); }));
      });
    });
    each('[data-user-keys]', function (b) {
      b.addEventListener('click', function () {
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-keys')) + '/keys', {
          method: 'POST', body: {}
        }).then(function (r) { showKeyDialog(r.key); return load(); }));
      });
    });
    each('[data-user-revoke]', function (b) {
      b.addEventListener('click', function () {
        confirmThen('Revoke every key on this account?',
          'Every client that account is running stops working immediately. The account itself stays, and you can issue a fresh key here or they can from their account page.',
          function () {
            run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-revoke')) + '/revoke-keys', { method: 'POST' })
              .then(function (r) { toast(r.revoked + ' key(s) revoked'); return load(); }));
          });
      });
    });

    /* ---- settings ---- */

    each('[data-settingstab]', function (b) {
      b.addEventListener('click', function () { state.settingsTab = b.getAttribute('data-settingstab'); render(); });
    });
    on('btnSaveSettings', 'click', function () {
      var own = document.getElementById('ownModelsOnly');
      var hide = document.getElementById('hideUpstream');
      var ownPrism = document.getElementById('prismOwnOnly');
      run(document.getElementById('btnSaveSettings'),
        api('/panel/api/settings', { method: 'POST', body: { hedge_after_ms: val('hedgeAfterMs'), key_rotation: val('keyRotation'), own_models_only: own && own.checked ? '1' : '0', prism_own_only: ownPrism && ownPrism.checked ? '1' : '0', hide_upstream: hide && hide.checked ? '1' : '0', catalog_url: val('catalogUrl'), catalog_auto_sync_hours: val('catalogAutoSync') } })
          .then(function () { toast('Saved'); return load(); }));
    });
    on('btnSyncCatalog', 'click', function () {
      run(document.getElementById('btnSyncCatalog'),
        api('/panel/api/catalog/sync', { method: 'POST', body: { url: val('catalogUrl') } })
          .then(function (r) {
            var msg = 'Catalog synced: ' + r.providers + ' providers · ' + r.models + ' models';
            (r.joined || []).forEach(function (j) {
              msg += '. Auto-joined ' + j.added.length + ' new pair' + (j.added.length === 1 ? '' : 's') + ' to "' + j.alias + '"';
            });
            toast(msg);
            return load();
          }));
    });
    on('btnSaveAccess', 'click', function () {
      var pub = document.getElementById('publicSignup');
      run(document.getElementById('btnSaveAccess'),
        api('/panel/api/settings', { method: 'POST', body: {
          site_name: val('siteName'),
          public_signup: pub && pub.checked ? '1' : '0',
          free_requests_per_day: val('freeRequests'),
          free_tokens_per_day: val('freeTokens'),
          burst_rpm: val('burstRpm'),
          max_input_tokens: val('maxInput'),
          max_output_tokens: val('maxOutput'),
          keys_per_account: val('keysPerAccount'),
          pro_price_minor: val('proPrice'),
          pro_currency: val('proCurrency'),
          pro_days: val('proDays'),
          pro_tokens: val('proTokens'),
          paystack_secret: val('paystackSecret')
        } }).then(function () { toast('Access settings saved'); return load(); }));
    });
    each('[data-clear-paystack]', function (b) {
      b.addEventListener('click', function () {
        confirmThen('Remove the payment configuration?',
          'Buying Pro stops working at once. Plans can still be granted by hand on the Users tab.',
          function () {
            run(b, api('/panel/api/settings', { method: 'POST', body: { clear_paystack: true } })
              .then(function () { toast('Payments switched off'); return load(); }));
          });
      });
    });
    on('btnResetHealth', 'click', function () {
      run(document.getElementById('btnResetHealth'), api('/panel/api/reset-health', { method: 'POST' })
        .then(function () { toast('Health state cleared'); return load(); }));
    });
    on('btnRevokeAll', 'click', function () {
      confirmThen('Revoke every API key?', 'Every client using this gateway stops working immediately.', function () {
        run(document.getElementById('btnRevokeAll'), api('/panel/api/keys/revoke-all', { method: 'POST' })
          .then(function (r) { toast(r.revoked + ' key(s) revoked'); return load(); }));
      });
    });
    on('btnChangePw', 'click', function () {
      run(document.getElementById('btnChangePw'), api('/panel/api/password', {
        method: 'POST', body: { current_password: val('pwCurrent'), new_password: val('pwNew') }
      }).then(function () { toast('Password changed'); return load(); }));
    });
    if (document.getElementById('dbCard')) dbRefresh();
  }

  function toggleSvc(id) {
    state.openSvc[id] = !state.openSvc[id];
    render();
  }

  // Provider names are clickable on every tab, not just Services: the overview
  // health table and the Models rows read as clickable, and the thing a name
  // click is actually for is the key pool. Expands that one service and drops
  // focus straight into its key input, so "click the name, paste the key" is
  // the whole flow. The Services search and filter are state that survives tab
  // switches, so a stale "Needs key" tick or an old query can hide the very
  // service being opened — both are cleared here, because landing on a filtered
  // list that does not contain the clicked provider looks exactly like the
  // click having done nothing.
  function openService(id) {
    state.svcSearch = '';
    state.svcFilter = '';
    state.openSvc[id] = true;
    setTab('services');
    var input = document.querySelector('[data-newkey="' + id + '"]');
    if (input) input.focus();
  }

  // The panel only ever holds MASKED keys; the server resolves each mask back
  // to the stored value it stands for. Sending the list as-is is therefore safe
  // and is what lets a key be renamed without retyping it. Note what is NOT
  // sent: the off switch travels only with the click that moves it, so a panel
  // left open on a stale pool cannot switch a key back on by renaming a
  // neighbour.
  function currentKeys(id) {
    var p = (state.data.providers || []).filter(function (x) { return x.provider_id === id; })[0];
    return p ? p.keys.map(function (k) { return { value: k.masked, label: k.label || '' }; }) : [];
  }
  function saveKeys(id, keys) {
    return api('/panel/api/provider-keys', { method: 'POST', body: { provider_id: id, keys: keys } })
      .then(function () { return load(); });
  }

  function copy(text, msg) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      function () { toast(msg || 'Copied'); },
      function () { toast('Could not copy — select the text instead', true); });
  }

  function confirmThen(title, body, fn) {
    // <dialog> so focus trapping, Esc and the backdrop come from the platform.
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card';
    dlg.style.maxWidth = '380px';
    dlg.innerHTML = '<h1>' + esc(title) + '</h1><p class="sub">' + esc(body) + '</p>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end">' +
      '<button class="secondary" data-r="no">Cancel</button><button class="danger" data-r="yes">Confirm</button></div>';
    document.body.appendChild(dlg);
    var done = function (ok) {
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
      if (ok) fn();
    };
    dlg.querySelector('[data-r="no"]').addEventListener('click', function () { done(false); });
    dlg.querySelector('[data-r="yes"]').addEventListener('click', function () { done(true); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); done(false); });
    if (dlg.showModal) dlg.showModal();
  }

  // A key issued for somebody else exists in readable form exactly once. This
  // is that moment; after it, only the hash is left.
  function showKeyDialog(key) {
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card';
    dlg.style.maxWidth = '460px';
    dlg.innerHTML = '<h1>New key</h1><p class="sub">Copy it now. Only a hash is stored, so this is the last time it can be shown.</p>' +
      '<pre class="code" style="word-break:break-all;white-space:pre-wrap">' + esc(key) + '</pre>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">' +
      '<button class="secondary" data-copy="' + esc(key) + '">Copy</button>' +
      '<button class="primary" data-r="ok">Done</button></div>';
    document.body.appendChild(dlg);
    var close = function () {
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
    };
    dlg.querySelector('[data-copy]').addEventListener('click', function () { copy(key, 'Key copied'); });
    dlg.querySelector('[data-r="ok"]').addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    if (dlg.showModal) dlg.showModal();
  }

  // Disables the control for the duration, so a double-click cannot issue two
  // keys or save two copies of the same credential.
  function run(btn, promise) {
    if (btn) btn.disabled = true;
    return promise.catch(function (e) { toast(e.message, true); })
      .then(function () { if (btn) btn.disabled = false; });
  }

  function on(id, ev, fn) { var el = document.getElementById(id); if (el) el.addEventListener(ev, fn); }
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }

  /* ================= live updates ================= */

  // SSE is the primary channel; polling is the fallback, not an optimisation.
  // A Worker isolate can be recycled under an open stream, and a proxy in front
  // of the gateway may buffer SSE into uselessness — the panel has to keep
  // working in both cases without anyone noticing.
  var reloadTimer = null;
  function scheduleReload() {
    if (reloadTimer) return;
    reloadTimer = setTimeout(function () { reloadTimer = null; refresh(); }, 250);
  }
  // A background refresh must never clobber the admin mid-edit. render()
  // replaces every node in the view, so a refresh landing while a key is being
  // pasted throws away the text AND the caret — with the 10s poll and live
  // events both re-rendering, that made the key fields feel uneditable. When a
  // field has focus the payload is still taken into state, but the DOM is left
  // alone until the field is left; the deferred render then shows the fresh
  // state. Focus and everything typed survive.
  var heldRender = null;
  function deferRenderWhileEditing(field) {
    if (heldRender === field) return;
    heldRender = field;
    field.addEventListener('blur', function () {
      if (heldRender !== field) return;
      heldRender = null;
      render();
    }, { once: true });
  }
  function editingInView() {
    var active = document.activeElement;
    var view = document.getElementById('view');
    return !!active && !!view && active !== document.body && view.contains(active) &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');
  }
  function refresh() {
    return api('/panel/api/state').then(function (d) {
      // Nothing changed, nothing to repaint. SSE fires 'changed' for every
      // logged request, so without this the panel rebuilt itself mid-chat.
      var raw = null;
      try { raw = JSON.stringify(d); } catch (_) { /* fall through and render */ }
      if (raw && raw === lastRaw) return;
      lastRaw = raw;
      state.data = d;
      if (editingInView()) {
        deferRenderWhileEditing(document.activeElement);
        if (state.tab === 'activity') refreshLogs();
        return;
      }
      render();
      if (state.tab === 'activity') refreshLogs();
    }).catch(function () { /* a background refresh must fail silently */ });
  }
  function setConn(mode) {
    if (state.conn === mode) return;
    state.conn = mode;
    var el = document.getElementById('connDot');
    if (!el) return;
    el.className = 'conn ' + mode;
    el.title = mode === 'live' ? 'Live updates connected' : 'Live updates unavailable — polling every 10s';
    el.querySelector('span:last-child').textContent = mode === 'live' ? 'LIVE' : 'POLLING';
  }
  function openEvents() {
    if (typeof EventSource === 'undefined') return;
    var es;
    try { es = new EventSource('/panel/events'); } catch (_) { return; }
    es.addEventListener('hello', function () { setConn('live'); });
    es.addEventListener('changed', function () { scheduleReload(); });
    es.onerror = function () { setConn('poll'); };
  }

  /* ================= boot ================= */

  each('.nav button', function (b) {
    b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
  });
  on('btnLogout', 'click', function () {
    var f = document.createElement('form');
    f.method = 'POST'; f.action = '/panel/logout';
    document.body.appendChild(f); f.submit();
  });
  on('btnMenu', 'click', function () {
    document.getElementById('rail').classList.toggle('open');
    document.getElementById('backdrop').classList.toggle('visible');
  });
  on('backdrop', 'click', function () {
    document.getElementById('rail').classList.remove('open');
    document.getElementById('backdrop').classList.remove('visible');
  });

  setInterval(function () { if (!document.hidden) refresh(); }, 10000);
  openEvents();
  // A reload keeps the tab it was on: the URL says which, and the nav button
  // is marked before the first paint so the rail does not flash the Overview.
  var bootTab = tabFromUrl();
  if (bootTab) {
    state.tab = bootTab;
    each('.nav button', function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === bootTab); });
  }
  load();
})();
`;

// src/panel/pages.js
var THEME_BOOT = `
try {
  var t = localStorage.getItem('tmxg-theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
`;
var THEME_TOGGLE = `
(function () {
  var btn = document.getElementById('btnTheme');
  if (!btn) return;
  function current() {
    // Dark-first: with no explicit choice the page is dark unless the OS asks
    // for light. Asking about prefers-color-scheme: dark here would report
    // 'light' on a no-preference machine while the page renders dark, and the
    // toggle's first click would then appear to do nothing.
    return document.documentElement.getAttribute('data-theme') ||
      (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  }
  function paint() { btn.textContent = current() === 'dark' ? '\\u2600' : '\\u263D'; }
  btn.onclick = function () {
    var next = current() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('tmxg-theme', next); } catch (e) {}
    paint();
  };
  paint();
})();
`;
function shell(title2, body, scripts) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>${THEME_BOOT}<\/script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex, nofollow">
<title>${title2}</title>
<style>${STYLES}</style>
</head>
<body>
${body}
<script>${scripts || ""}<\/script>
</body>
</html>`;
}
__name(shell, "shell");
function installPage() {
  return shell("Install \xB7 TierMux Gateway", `
<div class="auth-wrap">
  <form class="auth-card" method="POST" action="/panel/install">
    <div class="auth-brand"><div class="brand-eyebrow">TIERMUX</div><div class="brand-name">Gateway</div></div>
    <h1>Install this gateway</h1>
    <p class="sub">One admin account per install. This page stops working the moment the account exists, so nobody can claim it after you.</p>
    <p class="sub">Nothing to point it at: every service starts empty and you fill it under Services with the endpoints you subscribe to. The catalog reference refreshes on its own schedule when you want new models discovered automatically.</p>
    <label class="field">Admin username<input name="username" required minlength="3" autocomplete="username" autofocus></label>
    <label class="field">Password<input name="password" type="password" required minlength="10" autocomplete="new-password" placeholder="at least 10 characters"></label>
    <button class="primary" type="submit">Create admin and sign in</button>
    <div class="auth-note">
      Your provider keys, API keys, prompts and responses stay on this deployment. The only request the
      gateway makes on its own is the optional catalog reference refresh (every 6 hours by default);
      inference only talks to the services you add under Services.
    </div>
  </form>
</div>`, THEME_TOGGLE);
}
__name(installPage, "installPage");
function loginPage(error3) {
  return shell("Sign in \xB7 TierMux Gateway", `
<div class="auth-wrap">
  <form class="auth-card" method="POST" action="/panel/login">
    <div class="auth-brand"><div class="brand-eyebrow">TIERMUX</div><div class="brand-name">Gateway</div></div>
    <h1>Sign in</h1>
    <p class="sub">Sign in to manage provider keys, API keys and routing.</p>
    ${error3 ? '<div class="auth-error" role="alert">Invalid username or password.</div>' : ""}
    <label class="field">Username<input name="username" required autocomplete="username" autofocus></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="primary" type="submit">Sign in</button>
  </form>
</div>`, THEME_TOGGLE);
}
__name(loginPage, "loginPage");
var NAV = [
  ["overview", "Overview", '<rect x="2" y="2" width="6" height="6" rx="1.2"/><rect x="10" y="2" width="6" height="6" rx="1.2"/><rect x="2" y="10" width="6" height="6" rx="1.2"/><rect x="10" y="10" width="6" height="6" rx="1.2"/>'],
  ["services", "Services", '<rect x="2" y="2.5" width="14" height="5.5" rx="1.4"/><rect x="2" y="10" width="14" height="5.5" rx="1.4"/><circle cx="5" cy="5.25" r=".9" fill="currentColor" stroke="none"/><circle cx="5" cy="12.75" r=".9" fill="currentColor" stroke="none"/>'],
  ["models", "Models", '<path d="M9 2 2 5.5v7L9 16l7-3.5v-7L9 2Z"/><path d="M2 5.5 9 9l7-3.5"/><path d="M9 9v7"/>'],
  ["playground", "Playground", '<path d="M7 2.5 3.5 10h3.6L6 15.5 12.5 7.5H9L10.2 2.5Z"/>'],
  ["connect", "Connect", '<path d="M7.5 10.5 4.8 13.2a2.6 2.6 0 0 1-3.7-3.7l2.7-2.7"/><path d="M10.5 7.5l2.7-2.7a2.6 2.6 0 0 1 3.7 3.7l-2.7 2.7"/><path d="M6.8 11.2l4.4-4.4"/>'],
  ["users", "Users", '<circle cx="6.8" cy="6" r="2.5"/><path d="M2.2 15.2c.5-2.6 2.3-4 4.6-4s4.1 1.4 4.6 4"/><circle cx="13.4" cy="6.6" r="2"/><path d="M13.6 11.2c1.9.2 3.2 1.5 3.6 3.7"/>'],
  ["activity", "Activity", '<path d="M2 10h3l2.2-5.5L10.8 13 13 10h3"/>'],
  ["reports", "Reports", '<path d="M3 3v14h14"/><path d="m6 12 3-3 3 2 4-6"/>'],
  ["settings", "Settings", '<line x1="2" y1="5" x2="16" y2="5"/><circle cx="6" cy="5" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="9" x2="16" y2="9"/><circle cx="12" cy="9" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="13" x2="16" y2="13"/><circle cx="8" cy="13" r="1.6" fill="currentColor" stroke="none"/>']
];
function navButtons() {
  return NAV.map(
    ([tab, label, path], i) => `<button data-tab="${tab}"${i === 0 ? ' class="active"' : ""}><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg><span>${label}</span><span class="tally"></span></button>`
  ).join("");
}
__name(navButtons, "navButtons");
function dashboardPage() {
  return shell("TierMux Gateway", `
<div class="shell">
  <div class="backdrop" id="backdrop"></div>
  <aside class="rail" id="rail">
    <div class="brand">
      <div class="brand-eyebrow">TIERMUX</div>
      <div class="brand-name">Gateway</div>
    </div>
    <nav class="nav">${navButtons()}</nav>
    <div class="rail-foot">
      <div class="rail-user">
        <span class="rail-avatar" id="railAvatar">A</span>
        <span class="rail-name" id="railName">admin</span>
      </div>
      <span class="conn poll" id="connDot" title="Live updates unavailable \u2014 polling every 10s"><span class="dot"></span><span>POLLING</span></span>
      <div class="rail-actions">
        <button class="ghost icon-btn" id="btnTheme" type="button" aria-label="Toggle colour theme" title="Toggle colour theme">&#9789;</button>
        <button class="ghost" id="btnLogout" type="button">Sign out</button>
      </div>
    </div>
  </aside>
  <div class="content">
    <div class="topbar">
      <button class="ghost icon-btn" id="btnMenu" type="button" aria-label="Toggle menu">&#9776;</button>
      <span class="topbar-title">TierMux Gateway</span>
    </div>
    <div id="view"></div>
  </div>
</div>
<div id="toasts"></div>`, THEME_TOGGLE + CLIENT);
}
__name(dashboardPage, "dashboardPage");

// src/plans.js
var ACCESS_DEFAULTS = {
  // The name the public site carries. Set it to the brand this gateway is sold
  // under; the panel keeps calling itself TierMux Gateway.
  site_name: "TierMux Gateway",
  // PRIVATE BY DEFAULT. A gateway is a router first: unless the operator
  // opens signups (Settings → Access), the storefront -- pricing, signup, the
  // sell-side nav -- does not exist, and keys are issued by the operator.
  // Flipping this to '1' turns the public site into a storefront.
  public_signup: "0",
  free_requests_per_day: 5e3,
  free_tokens_per_day: 5e5,
  // Per IP address, across every account that address uses. Stops one machine
  // from crowding the endpoint without punishing shared offices.
  burst_rpm: 100,
  max_input_tokens: 32e3,
  max_output_tokens: 8192,
  keys_per_account: 5,
  // Minor units, the way the payment provider counts money: 900 = $9.00,
  // 500000 = ₦5,000.
  pro_price_minor: 900,
  pro_currency: "USD",
  pro_days: 30,
  pro_tokens: 3e7,
  signups_per_hour: 12
};
var NUMBERS = {
  free_requests_per_day: [0, 1e7],
  free_tokens_per_day: [0, 1e9],
  burst_rpm: [0, 1e5],
  max_input_tokens: [0, 2e7],
  max_output_tokens: [0, 1e6],
  keys_per_account: [1, 100],
  pro_price_minor: [0, 1e8],
  pro_days: [1, 3650],
  pro_tokens: [0, 1e11],
  signups_per_hour: [0, 1e4]
};
var FREE_WINDOW_HOURS = 24;
var PRO_WINDOW_HOURS = 24 * 30;
function num(raw2, fallback, min, max) {
  const n = Number(raw2);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
__name(num, "num");
function accessSettings(settings = {}) {
  const out = {};
  for (const [key, [min, max]] of Object.entries(NUMBERS)) {
    out[key] = num(settings[key], ACCESS_DEFAULTS[key], min, max);
  }
  out.public_signup = settings.public_signup === void 0 ? ACCESS_DEFAULTS.public_signup : String(settings.public_signup);
  out.site_name = String(settings.site_name || ACCESS_DEFAULTS.site_name).slice(0, 48);
  out.paystack_secret = String(settings.paystack_secret || "");
  return out;
}
__name(accessSettings, "accessSettings");
function planOf(user, nowMs = Date.now()) {
  if (!user) return "free";
  if (String(user.plan || "free") !== "pro") return "free";
  const expires = Date.parse(user.plan_expires_at || "");
  return Number.isFinite(expires) && expires > nowMs ? "pro" : "free";
}
__name(planOf, "planOf");
function limitsFor(plan, access) {
  if (plan === "pro") {
    return {
      window_hours: PRO_WINDOW_HOURS,
      // 0 means unlimited: Pro has no daily request quota, only the fair-use
      // token ceiling over its 30-day window.
      requests_per_window: 0,
      tokens_per_window: access.pro_tokens,
      max_input_tokens: access.max_input_tokens,
      max_output_tokens: access.max_output_tokens
    };
  }
  return {
    window_hours: FREE_WINDOW_HOURS,
    requests_per_window: access.free_requests_per_day,
    tokens_per_window: access.free_tokens_per_day,
    max_input_tokens: access.max_input_tokens,
    max_output_tokens: access.max_output_tokens
  };
}
__name(limitsFor, "limitsFor");
function priceLabel(minor, currency) {
  const n = (Number(minor) || 0) / 100;
  const c = String(currency || "USD").toUpperCase();
  const sym = { USD: "$", EUR: "\u20AC", GBP: "\xA3", NGN: "\u20A6", KES: "KSh ", GHS: "GH\u20B5 ", ZAR: "R " }[c];
  if (sym) return sym + (c === "KES" || c === "GHS" ? n.toLocaleString(void 0, { maximumFractionDigits: 0 }) : n.toFixed(n % 1 ? 2 : 0));
  return n.toFixed(n % 1 ? 2 : 0) + " " + c;
}
__name(priceLabel, "priceLabel");
function compact(n) {
  const v = Number(n) || 0;
  if (v >= 1e9) return Math.round(v / 1e7) / 100 + "B";
  if (v >= 1e6) return Math.round(v / 1e5) / 10 + "M";
  if (v >= 1e4) return Math.round(v / 1e3) + "k";
  if (v >= 1e3) return Math.round(v / 100) / 10 + "k";
  return String(v);
}
__name(compact, "compact");

// src/site/pages.js
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
__name(esc, "esc");
var CSS = `
*,*::before,*::after{box-sizing:border-box}
:root{
  --bg:#fbfaf8;--bg2:#f4f2ed;--card:#ffffff;
  --ink:#141518;--ink2:#43464e;--ink3:#71757e;--ink4:#9aa0a8;
  --line:#e6e2db;--line2:#d5d0c6;
  --accent:#0d6b52;--accent2:#0a5342;--accent-soft:#eaf4ef;--accent-line:#c3ddcf;
  --ok:#0d6b52;--warn:#96631a;--danger:#b4362f;
  --code:#15171b;--code2:#1b1e23;--code-line:#2a2e35;--code-ink:#e9e8e4;--code-dim:#8d939d;
  --band:#15171b;--band-ink:#f6f4ef;--band-mute:#b4b9c2;--band-line:#3a3f48;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif;
  --serif:ui-serif,"Iowan Old Style","Palatino Linotype",Palatino,Georgia,"Times New Roman",serif;
  --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
  --r:14px;--r-s:10px;
  color-scheme:light;
}
@media (prefers-color-scheme:dark){
  :root{
    --bg:#111215;--bg2:#16181c;--card:#1a1c21;
    --ink:#f1efea;--ink2:#c2c5cb;--ink3:#8f939c;--ink4:#6b707a;
    --line:#26292f;--line2:#343840;
    --accent:#5cc9a0;--accent2:#7bd8b4;--accent-soft:#142620;--accent-line:#245040;
    --ok:#5cc9a0;--warn:#d8a34a;--danger:#e0786f;
    --band:#0a0b0d;--band-ink:#f1efea;--band-mute:#9aa0aa;--band-line:#343840;
    color-scheme:dark;
  }
}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;scroll-padding-top:88px}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:16px;line-height:1.65;
  -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
::selection{background:var(--accent-soft);color:var(--accent2)}
a{color:var(--ink);text-decoration:none;text-underline-offset:3px}
a:hover{color:var(--accent)}
p a,li a,td a,.doc a{color:var(--accent);text-decoration:underline;text-decoration-color:var(--accent-line)}
p a:hover,li a:hover,td a:hover,.doc a:hover{text-decoration-color:var(--accent)}
code,kbd,pre{font-family:var(--mono)}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:6px}
::-webkit-scrollbar{width:11px;height:11px}
::-webkit-scrollbar-thumb{background:var(--line2);border-radius:99px;border:3px solid var(--bg)}
::-webkit-scrollbar-track{background:transparent}
img,svg{max-width:100%}
h1,h2,h3,h4{font-family:var(--serif);font-weight:600;letter-spacing:-.02em;color:var(--ink);margin:0;text-wrap:balance}
.wrap{max-width:1120px;margin:0 auto;padding:0 28px}
.wrap.narrow{max-width:840px}
.band{background:var(--bg2);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
section.block{padding:84px 0}
@media(max-width:720px){section.block{padding:60px 0}}

/* \u2500\u2500 type \u2500\u2500 */
.kicker{display:inline-flex;align-items:center;gap:9px;font-family:var(--mono);font-size:11px;font-weight:600;
  letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
.kicker::before{content:"";width:18px;height:1px;background:var(--accent-line);display:block}
h1.big{font-size:clamp(38px,6vw,60px);line-height:1.05;letter-spacing:-.03em;margin:18px 0 0}
h1.big em,h2.sec em{font-style:italic;color:var(--accent)}
h2.sec{font-size:clamp(27px,3.6vw,37px);line-height:1.14;letter-spacing:-.025em;margin:16px 0 0;max-width:22em}
p.sec{color:var(--ink2);font-size:16.5px;line-height:1.72;margin:16px 0 0;max-width:46em}
.head-c{text-align:center;display:flex;flex-direction:column;align-items:center}
.head-c h2.sec,.head-c p.sec{margin-left:auto;margin-right:auto}
.sub{color:var(--ink3);font-size:15.5px}

/* \u2500\u2500 chrome \u2500\u2500 */
header.site{position:sticky;top:0;z-index:30;background:color-mix(in srgb,var(--bg) 88%,transparent);
  backdrop-filter:blur(14px) saturate(1.08);border-bottom:1px solid var(--line)}
header.site .wrap{display:flex;align-items:center;gap:26px;height:64px}
.brand{display:flex;align-items:center;gap:10px;font-family:var(--sans);font-weight:640;letter-spacing:-.02em;
  color:var(--ink);font-size:15.5px}
.brand:hover{color:var(--ink)}
.brand .mark{width:27px;height:27px;border-radius:8px;background:var(--ink);color:var(--bg);
  display:grid;place-items:center;font-family:var(--serif);font-weight:600;font-size:15px;line-height:1;padding-bottom:1px}
nav.top{display:flex;gap:2px;margin-left:auto;align-items:center;font-size:14.5px}
nav.top a{color:var(--ink3);padding:8px 11px;border-radius:8px;font-weight:450}
nav.top a:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 5%,transparent)}
nav.top a.on{color:var(--ink);font-weight:560}
nav.top .btn{margin-left:14px}
nav.top .btn.ghost:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}
@media(max-width:860px){nav.top a.hide-sm{display:none}}
@media(max-width:560px){header.site .wrap{gap:12px}nav.top .btn{margin-left:8px;padding:8px 12px;font-size:13.5px}}

/* \u2500\u2500 buttons \u2500\u2500 */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;border:1px solid transparent;
  border-radius:9px;padding:11px 18px;font-family:var(--sans);font-size:14.5px;font-weight:560;line-height:1.2;
  letter-spacing:-.005em;cursor:pointer;text-decoration:none;white-space:nowrap;
  transition:background .16s,border-color .16s,color .16s,box-shadow .16s,transform .16s}
.btn:hover{text-decoration:none;transform:translateY(-1px)}
.btn.primary{background:var(--ink);color:var(--bg)}
.btn.primary:hover{background:var(--accent2);color:#fff}
.btn.secondary{background:var(--card);border-color:var(--line2);color:var(--ink)}
.btn.secondary:hover{border-color:var(--ink4);color:var(--ink)}
.btn.ghost{background:transparent;border-color:transparent;color:var(--ink2)}
.btn.ghost:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 5%,transparent)}
.btn.small{padding:7px 13px;font-size:13px;border-radius:8px}
.btn.wide{width:100%}
.btn.danger{background:transparent;border-color:color-mix(in srgb,var(--danger) 40%,var(--line2));color:var(--danger)}
.btn .ar{display:inline-block;transition:transform .16s}
.btn:hover .ar{transform:translateX(2px)}

/* \u2500\u2500 hero \u2500\u2500 */
.hero{padding:70px 0 16px}
.hero-grid{display:grid;grid-template-columns:1.02fr .98fr;gap:56px;align-items:center;padding:16px 0 24px}
@media(max-width:980px){.hero-grid{grid-template-columns:1fr;gap:40px}}
.badge{display:inline-flex;align-items:center;gap:8px;padding:5px 13px 5px 10px;border-radius:999px;
  background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--accent2);
  font-size:12.5px;font-weight:500;letter-spacing:-.005em}
.badge i{width:6px;height:6px;border-radius:50%;background:var(--accent);display:block;flex:0 0 6px}
.hero p.lede{max-width:34em;margin:22px 0 0;color:var(--ink2);font-size:17.5px;line-height:1.66}
.cta{display:flex;gap:11px;flex-wrap:wrap;margin-top:30px;align-items:center}
.hint{margin-top:15px;color:var(--ink4);font-size:13.5px}
.meta{display:flex;gap:40px;flex-wrap:wrap;margin-top:32px;padding-top:26px;border-top:1px solid var(--line)}
.meta div b{display:block;font-family:var(--serif);font-size:24px;font-weight:600;letter-spacing:-.02em;line-height:1.15}
.meta div span{display:block;margin-top:4px;font-family:var(--mono);font-size:10.5px;font-weight:600;
  letter-spacing:.13em;text-transform:uppercase;color:var(--ink4)}
@media(max-width:520px){.meta{gap:24px}}

/* \u2500\u2500 terminal / code \u2500\u2500 */
.term{background:var(--code);border:1px solid var(--code-line);border-radius:var(--r);overflow:hidden;
  box-shadow:0 26px 60px -36px rgba(15,20,25,.55)}
.term .bar{display:flex;align-items:center;gap:7px;padding:11px 14px;border-bottom:1px solid var(--code-line);background:var(--code2)}
.term .bar i{width:9px;height:9px;border-radius:50%;display:block;background:#4c525c}
.term .bar i:nth-child(1){background:#d9655f}.term .bar i:nth-child(2){background:#d3a041}.term .bar i:nth-child(3){background:#4fae74}
.term .bar span{margin-left:8px;color:var(--code-dim);font-family:var(--mono);font-size:11.5px;letter-spacing:.02em;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.term pre{margin:0;padding:18px 19px;overflow:auto;font-size:12.6px;line-height:1.78;color:var(--code-ink);
  font-family:var(--mono);white-space:pre;tab-size:2}
.term pre .k{color:#8fd3b6}.term pre .s{color:#d9c58e}.term pre .c{color:var(--code-dim)}
@media (prefers-color-scheme:dark){.term pre .k{color:#79dcb5}.term pre .s{color:#e2cd95}}
.term.flat{box-shadow:none}

/* \u2500\u2500 cards \u2500\u2500 */
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:38px}
.cards.two{grid-template-columns:repeat(2,1fr)}
.cards.four{grid-template-columns:repeat(4,1fr)}
@media(max-width:920px){.cards,.cards.four{grid-template-columns:repeat(2,1fr)}}
@media(max-width:640px){.cards,.cards.two,.cards.four{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:26px 25px 24px;
  transition:border-color .18s,box-shadow .18s,transform .18s}
.card:hover{border-color:var(--line2);box-shadow:0 14px 34px -26px rgba(20,22,26,.4);transform:translateY(-2px)}
.card h3{font-size:17.5px;line-height:1.35;margin:0 0 8px;letter-spacing:-.015em}
.card p{margin:0;color:var(--ink2);font-size:14.8px;line-height:1.68}
.card p code{font-size:12.6px;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:1px 5px;color:var(--ink)}
.card .ico{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;margin-bottom:16px;
  background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent-line)}
a.card{display:block;color:inherit}
a.card:hover{color:inherit}
a.card h3{display:flex;align-items:center;justify-content:space-between;gap:10px}
a.card h3::after{content:"\u2192";font-family:var(--sans);color:var(--ink4);font-size:15px;transition:transform .18s,color .18s}
a.card:hover h3::after{transform:translateX(3px);color:var(--accent)}

/* \u2500\u2500 steps \u2500\u2500 */
.steps{display:flex;flex-direction:column;gap:16px}
.step{display:flex;gap:17px;align-items:flex-start;background:var(--card);border:1px solid var(--line);
  border-radius:12px;padding:20px 22px;transition:border-color .18s,box-shadow .18s}
.step:hover{border-color:var(--line2);box-shadow:0 10px 26px -22px rgba(20,22,26,.4)}
.step .n{font-family:var(--mono);font-size:11.5px;font-weight:600;letter-spacing:.06em;color:var(--accent);
  background:var(--accent-soft);border-radius:7px;padding:5px 9px;flex:0 0 auto;margin-top:2px}
.step h3{font-family:var(--sans);font-size:16px;font-weight:600;letter-spacing:-.012em;margin:0 0 4px}
.step p{margin:0;color:var(--ink2);font-size:14.5px;line-height:1.6}
.split{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:start;margin-top:44px}
@media(max-width:920px){.split{grid-template-columns:1fr;gap:30px}}

/* \u2500\u2500 routing diagram \u2500\u2500 */
.diagram{margin-top:44px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:32px 30px 30px}
.dlabel{font-family:var(--mono);font-size:10px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;
  color:var(--ink4);text-align:center;margin:0 0 13px}
.drow{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.dpill{display:inline-flex;align-items:center;gap:8px;background:var(--bg);border:1px solid var(--line2);
  border-radius:10px;padding:9px 14px;font-size:13.5px;font-weight:520;color:var(--ink2);letter-spacing:-.005em}
.dpill small{font-family:var(--mono);font-size:10.4px;color:var(--ink4);letter-spacing:.03em}
.dlink{position:relative;height:56px;display:grid;place-items:center}
.dlink::before{content:"";position:absolute;top:0;bottom:0;width:1px;
  background-image:linear-gradient(var(--line2) 55%,transparent 0);background-size:1px 8px;background-repeat:repeat-y}
.dlink span{position:relative;background:var(--card);border:1px solid var(--line);border-radius:999px;
  padding:3px 11px;font-family:var(--mono);font-size:10.4px;letter-spacing:.09em;text-transform:uppercase;color:var(--ink3)}
.dhub{position:relative;background:linear-gradient(180deg,var(--accent-soft),var(--card) 64%);
  border:1px solid var(--accent-line);border-radius:14px;padding:18px 22px;
  display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.dhub h3{font-size:17px;letter-spacing:-.02em}
.dhub p{margin:3px 0 0;color:var(--ink3);font-size:12.8px;font-family:var(--mono)}
.dhub .tag{font-family:var(--mono);font-size:10.4px;letter-spacing:.09em;text-transform:uppercase;
  color:var(--accent);border:1px solid var(--accent-line);background:var(--card);border-radius:999px;padding:4px 11px}
@media(max-width:560px){.diagram{padding:24px 18px}.dpill{font-size:12.5px;padding:8px 11px}}

/* \u2500\u2500 chips \u2500\u2500 */
.chips{display:flex;gap:7px;flex-wrap:wrap;margin-top:16px}
.chip{font-family:var(--mono);font-size:11.8px;color:var(--ink2);border:1px solid var(--line2);background:var(--bg2);
  border-radius:7px;padding:5px 10px;letter-spacing:-.01em}

/* \u2500\u2500 stats band \u2500\u2500 */
.stats{display:grid;grid-template-columns:repeat(4,1fr);background:var(--line);border:1px solid var(--line);
  border-radius:16px;overflow:hidden;gap:1px;margin-top:44px}
.stats div{background:var(--card);padding:26px 20px;text-align:center}
.stats b{display:block;font-family:var(--serif);font-size:29px;font-weight:600;letter-spacing:-.025em;line-height:1.1;
  font-variant-numeric:tabular-nums}
.stats span{display:block;color:var(--ink4);font-family:var(--mono);font-size:10.5px;font-weight:600;margin-top:7px;
  letter-spacing:.13em;text-transform:uppercase}
@media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}}

/* \u2500\u2500 faq \u2500\u2500 */
.faq{margin-top:36px;border-top:1px solid var(--line)}
.faq details{border-bottom:1px solid var(--line)}
.faq summary{list-style:none;cursor:pointer;padding:22px 40px 22px 2px;position:relative;
  font-family:var(--sans);font-size:16.5px;font-weight:560;letter-spacing:-.012em;color:var(--ink)}
.faq summary::-webkit-details-marker{display:none}
.faq summary:hover{color:var(--accent)}
.faq summary::after{content:"";position:absolute;right:6px;top:50%;width:9px;height:9px;margin-top:-6px;
  border-right:1.6px solid var(--ink4);border-bottom:1.6px solid var(--ink4);transform:rotate(45deg);
  transition:transform .2s,border-color .2s}
.faq details[open] summary::after{transform:rotate(-135deg);margin-top:-2px;border-color:var(--accent)}
.faq .a{padding:0 40px 24px 2px;color:var(--ink2);font-size:15.2px;line-height:1.72;max-width:44em}
.faq .a p{margin:0 0 10px}
.faq .a p:last-child{margin:0}

/* \u2500\u2500 closing band \u2500\u2500 */
.cta-band{background:var(--band);color:var(--band-ink);padding:88px 0}
.cta-band .wrap{max-width:720px;text-align:center}
.cta-band h2{color:var(--band-ink);font-size:clamp(26px,3.4vw,37px);letter-spacing:-.025em;margin:0;text-wrap:balance}
.cta-band p{color:var(--band-mute);margin:14px 0 0;font-size:16.5px;line-height:1.7}
.cta-band .cta{justify-content:center;margin-top:28px}
.cta-band .btn.primary{background:var(--band-ink);color:var(--band)}
.cta-band .btn.primary:hover{background:var(--accent);color:#fff}
.cta-band .btn.secondary{background:transparent;border-color:var(--band-line);color:var(--band-ink)}
.cta-band .btn.secondary:hover{border-color:var(--band-ink);color:var(--band-ink)}

/* \u2500\u2500 footer \u2500\u2500 */
footer.site{border-top:1px solid var(--line);padding:52px 0 40px;color:var(--ink3);font-size:13.5px;background:var(--bg)}
footer.site .cols{display:grid;grid-template-columns:1.7fr 1fr 1fr;gap:44px}
@media(max-width:760px){footer.site .cols{grid-template-columns:1fr 1fr;gap:30px}}
footer.site .brand{margin-bottom:14px}
footer.site .about{max-width:30em;line-height:1.7;color:var(--ink3);font-size:13.5px;margin:0}
footer.site h4{font-family:var(--mono);font-size:10.5px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;
  color:var(--ink4);margin:2px 0 12px}
footer.site ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
footer.site a{text-decoration:none}
footer.site ul a,footer.site ul code{color:var(--ink2);font-size:13.5px}
footer.site ul code{font-size:12.6px}
footer.site ul a:hover,footer.site ul a:hover code{color:var(--accent)}
footer.site .base{margin-top:40px;padding-top:20px;border-top:1px solid var(--line);display:flex;gap:10px 24px;
  flex-wrap:wrap;align-items:center;color:var(--ink4);font-size:12.5px}
footer.site .base code{font-family:var(--mono);color:var(--ink3)}
footer.site .base .end{margin-left:auto;font-family:var(--mono);font-size:12px}

/* \u2500\u2500 tables \u2500\u2500 */
.table-wrap{overflow-x:auto;margin-top:24px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
table.doc,table.mtable,table.t{width:100%;border-collapse:collapse;font-size:13.8px}
table th{text-align:left;padding:11px 14px;font-family:var(--mono);font-size:10.5px;font-weight:600;
  letter-spacing:.13em;text-transform:uppercase;color:var(--ink4);border-bottom:1px solid var(--line);
  background:var(--bg2);white-space:nowrap}
table td{padding:12px 14px;border-bottom:1px solid var(--line);color:var(--ink2);vertical-align:top}
table tr:last-child td{border-bottom:none}
table td code{font-size:12.4px;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--ink)}
table td:first-child code{background:transparent;border:none;padding:0;color:var(--ink)}

/* \u2500\u2500 notes \u2500\u2500 */
.note-box{border:1px solid var(--line);border-left:2px solid var(--accent-line);background:var(--bg2);
  border-radius:10px;padding:16px 18px;color:var(--ink2);font-size:14.5px;line-height:1.7}
.note-box code{font-size:12.6px;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:1px 6px;color:var(--ink)}
.muted{color:var(--ink3)}
.small{font-size:13.4px;line-height:1.65}
.mt{margin-top:16px}

/* \u2500\u2500 auth \u2500\u2500 */
.auth{max-width:448px;margin:72px auto;padding:0 28px}
.auth .pane{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:32px;
  box-shadow:0 24px 56px -40px rgba(20,22,26,.45)}
.auth h1{font-size:26px;letter-spacing:-.025em;margin:0 0 6px}
.auth p.sub{color:var(--ink2);margin:0 0 24px;font-size:14.6px;line-height:1.65}
label.field{display:block;margin-bottom:16px;font-size:12.6px;color:var(--ink3);font-weight:560;letter-spacing:.005em}
label.field input,label.field select{display:block;width:100%;margin-top:7px;background:var(--bg2);
  border:1px solid var(--line2);border-radius:var(--r-s);padding:11px 12px;color:var(--ink);font-family:var(--sans);
  font-size:14.6px;transition:border-color .15s,box-shadow .15s,background .15s}
label.field input:focus,label.field select:focus{outline:none;border-color:var(--accent);background:var(--card);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent)}
label.field input::placeholder{color:var(--ink4)}
.auth .btn.primary{width:100%;margin-top:8px}
.auth .swap{margin-top:20px;text-align:center;color:var(--ink3);font-size:14px;line-height:1.6}
.alert{border-radius:10px;padding:12px 14px;font-size:13.8px;margin-bottom:18px;line-height:1.5}
.alert.err{background:color-mix(in srgb,var(--danger) 9%,var(--card));border:1px solid color-mix(in srgb,var(--danger) 34%,var(--line));color:var(--danger)}
.alert.ok{background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--accent2)}

/* \u2500\u2500 pricing \u2500\u2500 */
.plans{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:40px 0 8px;align-items:stretch}
@media(max-width:860px){.plans{grid-template-columns:1fr}}
.plan{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:30px 28px;position:relative;
  display:flex;flex-direction:column}
.plan.pro{border-color:var(--accent-line);background:linear-gradient(180deg,var(--accent-soft),var(--card) 46%)}
.plan .flag{position:absolute;top:-10px;right:22px;background:var(--accent);color:#fff;font-family:var(--mono);
  font-size:9.8px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;padding:4px 11px;border-radius:999px}
.plan h3{font-family:var(--sans);font-size:12.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--ink3)}
.plan .price{font-family:var(--serif);font-size:44px;letter-spacing:-.035em;font-weight:600;margin:10px 0 4px;
  line-height:1;font-variant-numeric:tabular-nums}
.plan .price small{font-family:var(--sans);font-size:13.5px;font-weight:450;color:var(--ink3);letter-spacing:0;margin-left:4px}
.plan ul{list-style:none;padding:0;margin:22px 0 26px;font-size:14.4px;flex:1}
.plan li{padding:9px 0;border-bottom:1px solid var(--line);color:var(--ink2);display:flex;
  justify-content:space-between;gap:14px;align-items:baseline}
.plan li:last-child{border-bottom:none}
.plan li b{color:var(--ink);font-weight:580;white-space:nowrap;font-variant-numeric:tabular-nums}
.pill{display:inline-flex;align-items:center;font-family:var(--mono);padding:3px 9px;border-radius:999px;
  font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:600;border:1px solid transparent}
.pill.free{background:var(--accent-soft);color:var(--accent);border-color:var(--accent-line)}
.pill.pro{background:var(--ink);color:var(--bg)}
.pill.off{background:color-mix(in srgb,var(--danger) 10%,transparent);color:var(--danger);
  border-color:color-mix(in srgb,var(--danger) 30%,transparent)}

/* \u2500\u2500 docs \u2500\u2500 */
.doc-layout{display:grid;grid-template-columns:206px minmax(0,1fr);gap:56px;align-items:start;padding:48px 0 40px}
@media(max-width:900px){.doc-layout{grid-template-columns:1fr;gap:24px}}
.doc-nav{position:sticky;top:92px;display:flex;flex-direction:column;gap:1px;font-size:13.6px;
  border-left:1px solid var(--line);padding-left:14px}
@media(max-width:900px){.doc-nav{position:static;flex-direction:row;flex-wrap:wrap;border-left:none;padding:0;gap:6px}}
.doc-nav a{color:var(--ink3);padding:5px 8px;border-radius:7px;margin-left:-8px;font-weight:450}
@media(max-width:900px){.doc-nav a{border:1px solid var(--line);border-radius:999px;margin-left:0;padding:5px 12px}}
.doc-nav a:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 5%,transparent)}
.doc h2{font-size:27px;letter-spacing:-.022em;margin:0 0 10px}
.doc h3{font-family:var(--sans);font-size:16px;font-weight:600;letter-spacing:-.012em;margin:28px 0 8px}
.doc p{color:var(--ink2);font-size:15.2px;line-height:1.72;margin:0 0 14px}
.doc p code,.doc li code{font-size:12.9px;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:1px 6px;color:var(--ink)}
.doc section{padding:36px 0;border-top:1px solid var(--line);scroll-margin-top:88px}
.doc section:first-of-type{border-top:none;padding-top:0}
.doc .term{margin:18px 0}
.doc .table-wrap{margin:18px 0}
.doc .head{padding:56px 0 36px;border-bottom:1px solid var(--line)}
.doc .head h1{font-size:clamp(32px,4.6vw,46px);line-height:1.07}

/* \u2500\u2500 docs flow diagram \u2500\u2500 */
.flow{position:relative;display:grid;grid-template-columns:196px 1fr 196px;gap:28px;align-items:center;margin:36px 0 8px}
.flow-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.fline{fill:none;stroke:var(--line2);stroke-width:1.4;opacity:.75;transition:opacity .2s,stroke-width .2s,stroke .2s}
.flow.hot .fline{opacity:.2}
.fline.lit{stroke:var(--accent);opacity:1;stroke-width:2}
.flow-side{display:flex;flex-direction:column;gap:12px;position:relative;z-index:1}
.fpill{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:11px 14px;cursor:default;
  transition:border-color .2s,box-shadow .2s,transform .2s}
.fpill b{display:block;font-size:13.8px;font-weight:580;letter-spacing:-.008em;color:var(--ink)}
.fpill small{display:block;margin-top:2px;font-family:var(--mono);font-size:10.4px;color:var(--ink4);letter-spacing:.03em}
.fpill.lit{border-color:var(--accent-line);transform:translateY(-1px);box-shadow:0 12px 28px -22px rgba(13,107,82,.45)}
.flow-hub{position:relative;z-index:1;background:linear-gradient(180deg,var(--accent-soft),var(--card) 58%);
  border:1px solid var(--accent-line);border-radius:16px;padding:20px 22px}
.flow-hub h3{font-size:16.5px;letter-spacing:-.02em;margin:0}
.hub-badge{font-family:var(--mono);font-size:10.5px;color:var(--accent);white-space:nowrap;background:var(--card);
  border:1px solid var(--accent-line);border-radius:999px;padding:4px 10px}
.hub-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.hub-label{font-family:var(--mono);font-size:9.8px;letter-spacing:.16em;color:var(--ink4);text-transform:uppercase;margin:16px 0 8px}
.hub-chips{display:flex;gap:7px;flex-wrap:wrap}
.hub-chips .chip{background:var(--card)}
.hub-feats{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:16px}
.feat{display:flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:8px;padding:8px 11px;
  font-size:12.2px;color:var(--ink2);background:var(--card)}
.feat::before{content:"";flex:0 0 5px;width:5px;height:5px;border-radius:50%;background:var(--accent)}
@media(max-width:900px){.flow{grid-template-columns:1fr;gap:14px}.flow-svg{display:none}
  .flow-side{flex-direction:row;flex-wrap:wrap;justify-content:center}.hub-feats{grid-template-columns:repeat(2,1fr)}}

/* \u2500\u2500 models \u2500\u2500 */
.msearch{display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin:24px 0 18px}
.msearch input{flex:1 1 250px;background:var(--card);border:1px solid var(--line2);border-radius:var(--r-s);
  padding:10px 13px;color:var(--ink);font:inherit;font-size:14px;transition:border-color .15s,box-shadow .15s}
.msearch input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent)}
.chipbtn{border:1px solid var(--line2);background:var(--card);color:var(--ink3);border-radius:999px;
  padding:6px 14px;font:inherit;font-size:13px;font-weight:480;cursor:pointer;
  transition:border-color .15s,color .15s,background .15s}
.chipbtn:hover{color:var(--ink);border-color:var(--ink4)}
.chipbtn[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent2);font-weight:560}
table.mtable td.id{color:var(--ink);font-family:var(--mono);font-size:12.5px;overflow-wrap:anywhere}
table.mtable td.id code{font-family:var(--mono);font-size:12.6px;cursor:pointer;border-bottom:1px dashed var(--line2);
  padding:0;background:none;border-radius:0}
table.mtable td.id code:hover{border-bottom-color:var(--accent);color:var(--accent)}
table.mtable td.id .alt{font-family:var(--mono);font-size:11.2px;color:var(--ink4);margin-top:4px;line-height:1.5}
table.mtable td.num{text-align:right;font-family:var(--mono);white-space:nowrap;font-variant-numeric:tabular-nums;font-size:12.6px}
table.mtable .free{color:var(--accent)}
table.mtable .no{color:var(--ink4)}
table.mtable tr:hover td{background:var(--bg2)}
table.mtable tr[hidden]{display:none}
.aliases{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:20px 0 0}
@media(max-width:860px){.aliases{grid-template-columns:1fr}}
.alias{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:15px 17px}
.alias b{font-family:var(--mono);font-size:13.5px;color:var(--accent);font-weight:600}
.alias .small{color:var(--ink2);margin-top:5px}

/* \u2500\u2500 account \u2500\u2500 */
.acct{display:grid;grid-template-columns:minmax(0,1fr) 328px;gap:20px;align-items:start;padding:44px 0}
@media(max-width:980px){.acct{grid-template-columns:1fr}}
.who{display:flex;align-items:center;gap:15px;margin:0 0 28px}
.who .av{width:46px;height:46px;border-radius:12px;background:var(--accent-soft);border:1px solid var(--accent-line);
  display:grid;place-items:center;color:var(--accent2);font-family:var(--serif);font-weight:600;font-size:19px}
.who h1{font-size:22px;letter-spacing:-.02em;margin:0}
.who p{margin:3px 0 0;color:var(--ink3);font-size:13.4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.panel{background:var(--card);border:1px solid var(--line);border-radius:14px;margin-bottom:18px;overflow:hidden}
.panel .ph{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 20px;
  border-bottom:1px solid var(--line);background:var(--bg2)}
.panel .ph h3{font-family:var(--sans);font-size:14.5px;font-weight:600;letter-spacing:-.008em;margin:0}
.panel .pb{padding:20px}
.meter{margin-bottom:18px}
.meter:last-child{margin-bottom:0}
.meter .top{display:flex;justify-content:space-between;font-size:13px;color:var(--ink3);margin-bottom:7px;gap:12px}
.meter .bar{height:7px;border-radius:99px;background:var(--bg2);overflow:hidden;border:1px solid var(--line)}
.meter .fill{height:100%;background:var(--accent);min-width:2px;border-radius:99px}
.meter .fill.hot{background:var(--warn)}
table.t td:first-child{color:var(--ink);font-family:var(--mono);font-size:12.4px}
.keybox{display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap}
.keybox code{flex:1;min-width:200px;background:var(--bg2);border:1px dashed var(--accent-line);color:var(--accent2);
  padding:11px 12px;border-radius:9px;font-size:12.4px;word-break:break-all}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end}
.row .grow{flex:1;min-width:170px}

@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{transition:none !important;animation:none !important;scroll-behavior:auto !important}
  .btn:hover,.card:hover,.step:hover,.fpill.lit{transform:none !important}
}
`;
var ICON = {
  route: '<circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.4 6H14a4 4 0 0 1 0 8h-4a4 4 0 0 0 0 8h5.6"/>',
  plug: '<path d="M4 12h4"/><path d="M16 12h4"/><path d="M12 4v4"/><path d="M12 16v4"/><circle cx="12" cy="12" r="3.2"/>',
  shield: '<path d="M12 3 4.8 6v6c0 4.3 3 8 7.2 8.7 4.2-.7 7.2-4.4 7.2-8.7V6L12 3Z"/><path d="m9.2 12 2 2 3.6-4"/>',
  key: '<circle cx="8.4" cy="12" r="3.4"/><path d="M11.8 12H21"/><path d="M17.4 12v3"/><path d="M14.6 12v2.2"/>',
  gauge: '<path d="M4 19V11"/><path d="M10 19V5"/><path d="M16 19v-6"/><path d="M22 19H2"/>',
  bolt: '<path d="M13 2.5 4.8 13.2h5.4L10 21.5l8.2-10.7h-5.4L13 2.5Z"/>',
  book: '<path d="M4 5.2A2.2 2.2 0 0 1 6.2 3H19v15.5H6.2A2.2 2.2 0 0 0 4 20.7V5.2Z"/><path d="M4 20.7A2.2 2.2 0 0 1 6.2 18.5H19"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.4"/><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>'
};
function icon(name, size) {
  const s = size || 20;
  return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + "</svg>";
}
__name(icon, "icon");
function nav(site, active, user, selling) {
  const anchor = /* @__PURE__ */ __name((hash) => active === "home" ? hash : "/" + hash, "anchor");
  const link = /* @__PURE__ */ __name((href, label, key, hide) => '<a href="' + href + '"' + (active === key ? ' class="on' : "") + (hide && active !== key ? ' class="hide-sm"' : "") + ">" + label + "</a>", "link");
  return '<header class="site"><div class="wrap"><a class="brand" href="/"><span class="mark">' + esc((site.name || "T").slice(0, 1).toUpperCase()) + "</span>" + esc(site.name) + '</a><nav class="top">' + link(anchor("#how"), "How it works", "home-hide", true) + link("/models", "Models", "models", true) + link("/docs", "Docs", "docs", true) + (selling ? link("/pricing", "Pricing", "pricing", true) : "") + (user ? '<a class="btn small secondary" href="/account">Account</a>' : selling ? '<a class="btn small ghost" href="/login">Sign in</a><a class="btn small primary" href="/signup">Start free <span class="ar">\u2192</span></a>' : '<a class="btn small secondary" href="/login">Sign in</a>') + "</nav></div></header>";
}
__name(nav, "nav");
function footer(site, user, selling) {
  return `<footer class="site"><div class="wrap">
  <div class="cols">
    <div>
      <a class="brand" href="/"><span class="mark">${esc((site.name || "T").slice(0, 1).toUpperCase())}</span>${esc(site.name)}</a>
      <p class="about">A self-hosted LLM gateway: one base URL in front of the providers you already hold keys for,
        speaking OpenAI, Anthropic, Responses and Gemini. ${selling ? "Free to start." : "Keys are issued by the operator."}</p>
    </div>
    <div>
      <h4>Product</h4>
      <ul>
        <li><a href="/models">Models</a></li>
        <li><a href="/docs">API reference</a></li>
        <li><a href="${selling ? "/pricing" : "/docs#limits"}">${selling ? "Pricing" : "Limits"}</a></li>
        <li><a href="${user ? "/account" : "/login"}">${user ? "Your account" : "Sign in"}</a></li>
      </ul>
    </div>
    <div>
      <h4>Endpoints</h4>
      <ul>
        <li><a href="/docs#openai"><code>/v1/chat/completions</code></a></li>
        <li><a href="/docs#anthropic"><code>/v1/messages</code></a></li>
        <li><a href="/docs#responses"><code>/v1/responses</code></a></li>
        <li><a href="/docs#gemini"><code>:generateContent</code></a></li>
      </ul>
    </div>
  </div>
  <div class="base">
    <span>${esc(site.name)}</span>
    <span>\xB7</span>
    <span>Base URL <code>${esc(site.origin)}/v1</code></span>
    <span class="end">${esc(site.origin.replace(/^https?:\/\//, ""))}</span>
  </div>
</div></footer>`;
}
__name(footer, "footer");
var COPY_JS = `
(function(){
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-copy]');
    if (!b || !navigator.clipboard) return;
    navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function(){
      if (b.hasAttribute('data-quiet')) return;
      var old = b.textContent;
      b.textContent = 'Copied';
      setTimeout(function(){ b.textContent = old; }, 1400);
    });
  });
})();
`;
function shell2({ site, user, active, title: title2, description, body, selling, scripts }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title2)} \xB7 ${esc(site.name)}</title>
<meta name="description" content="${esc(description || "")}">
<meta property="og:title" content="${esc(title2)} \xB7 ${esc(site.name)}">
<meta property="og:description" content="${esc(description || "")}">
<meta property="og:type" content="website">
<style>${CSS}</style>
</head>
<body>
${nav(site, active, user, selling)}
${body}
${footer(site, user, selling)}
<script>${COPY_JS}${scripts || ""}<\/script>
</body>
</html>`;
}
__name(shell2, "shell");
function term(label, code, flat2) {
  return '<div class="term' + (flat2 ? " flat" : "") + '"><div class="bar"><i></i><i></i><i></i><span>' + esc(label) + "</span></div><pre>" + code + "</pre></div>";
}
__name(term, "term");
function landingPage({ site, user, stats, access }) {
  const models = compact(stats.models);
  const empty = !stats.providers;
  const selling = access.public_signup === "1";
  const origin = esc(site.origin);
  const routed = empty ? "the services behind it" : esc(stats.providers) + " providers and " + esc(models) + " models";
  const curlExample = "$ curl " + origin + `/v1/chat/completions \\
    -H <span class="s">"Authorization: Bearer $KEY"</span> \\
    -H <span class="s">"Content-Type: application/json"</span> \\
    -d <span class="s">'{"model":"prism",
         "messages":[{"role":"user","content":"Hi"}]}'</span>

<span class="c">\u2192</span> <span class="k">"model"</span>: <span class="s">"the one that fit the task"</span>
<span class="c">\u2192</span> <span class="k">x-tiermux-model</span>: <span class="s">who actually answered</span>`;
  const body = `
<div class="wrap">
  <section class="hero">
    <div class="hero-grid">
      <div>
        <span class="badge"><i></i>${selling ? empty ? "Free tier \xB7 one OpenAI-compatible endpoint" : "Free tier \xB7 " + routed : "Private gateway \xB7 keys issued by the operator"}</span>
        <h1 class="big">One endpoint,<br><em>every model</em><br>you already pay for.</h1>
        <p class="lede">${empty ? "A single OpenAI-compatible URL in front of the providers this gateway holds keys for. When one is busy, rate-limited or out of credit, the router moves on and the request still answers." : "Point any OpenAI, Anthropic, Responses or Gemini client at one base URL and let the router choose from " + routed + ". When a provider is busy, rate-limited or out of credit, the next one picks the request up."}</p>
        <div class="cta">
          ${selling && !user ? '<a class="btn primary" href="/signup">Get your free key <span class="ar">\u2192</span></a>' : ""}
          ${user ? '<a class="btn primary" href="/account">Open your account <span class="ar">\u2192</span></a>' : ""}
          <a class="btn secondary" href="/models">${empty ? "What it serves" : "Browse " + esc(models) + " models"}</a>
          <a class="btn ghost" href="/docs">API docs</a>
        </div>
        <p class="hint">${selling ? "No card, no trial clock." + (stats.free ? " " + esc(compact(stats.free)) + " models cost nothing to serve." : "") : "Accounts and plans are switched off on this install \u2014 ask the operator for a key."}</p>
        <div class="meta">
          <div><b>1 URL</b><span>every provider</span></div>
          <div><b>4</b><span>API protocols</span></div>
          <div><b>Auto</b><span>routing &amp; failover</span></div>
        </div>
      </div>
      <div>${term("POST /v1/chat/completions", curlExample)}</div>
    </div>
  </section>

  ${empty || !selling ? "" : `
  <div class="stats">
    <div><b>${esc(stats.providers)}</b><span>providers</span></div>
    <div><b>${esc(models)}</b><span>models</span></div>
    <div><b>${esc(compact(stats.free))}</b><span>free to serve</span></div>
    <div><b>4</b><span>protocols</span></div>
  </div>`}
</div>

<section class="block" id="what">
  <div class="wrap narrow head-c">
    <span class="kicker">What this is</span>
    <h2 class="sec">A router in front of the accounts you already have.</h2>
    <p class="sec">It owns no models and rents no GPUs. Every request is forwarded to an upstream provider's own API
      with that provider's own key, and a refusal on one is not a refusal for you \u2014 the next provider carrying the
      model picks the request up.</p>
  </div>
  <div class="wrap">
    <div class="diagram">
      <div class="drow">
        <span class="dpill">Claude Code <small>messages</small></span>
        <span class="dpill">Codex CLI <small>responses</small></span>
        <span class="dpill">OpenAI SDK <small>chat</small></span>
        <span class="dpill">Gemini SDK <small>generate</small></span>
        <span class="dpill">curl <small>anything</small></span>
      </div>
      <div class="dlink"><span>one base URL</span></div>
      <div class="dhub">
        <div><h3>${esc(site.name)}</h3><p>${origin}/v1</p></div>
        <div class="drow" style="gap:6px">
          <span class="tag">routing</span><span class="tag">failover</span><span class="tag">quota</span>
        </div>
      </div>
      <div class="dlink"><span>${empty ? "no services yet" : "first healthy provider"}</span></div>
      <div class="drow">
        <span class="dpill">Anthropic <small>claude</small></span>
        <span class="dpill">OpenAI <small>gpt</small></span>
        <span class="dpill">Google <small>gemini</small></span>
        <span class="dpill">Your services <small>own keys</small></span>
      </div>
    </div>
  </div>
</section>

<div class="band"><section class="block" id="features">
  <div class="wrap head-c">
    <span class="kicker">What it does for you</span>
    <h2 class="sec">The parts that stop being your problem.</h2>
    <p class="sec">Four things a gateway should do so that an application does not have to.</p>
  </div>
  <div class="wrap">
    <div class="cards four">
      <div class="card">
        <div class="ico">${icon("route")}</div>
        <h3>Failover mid-request</h3>
        <p>A rate limit, a dead key or a 5xx moves the request to the next provider carrying that model. A stream that
          has already started answering is never silently restarted \u2014 a second answer from a different model is worse
          than an honest error.</p>
      </div>
      <div class="card">
        <div class="ico">${icon("plug")}</div>
        <h3>Four protocols, one URL</h3>
        <p>OpenAI chat completions, Anthropic messages, the Responses protocol Codex speaks, and Gemini's
          generateContent. Claude Code, Cursor, Codex, the Gemini CLI and the OpenAI SDKs all point at one address.</p>
      </div>
      <div class="card">
        <div class="ico">${icon("gauge")}</div>
        <h3>Metered, and checkable</h3>
        <p>Usage is counted per account across every key, and readable from <code>/v1/quota</code> without opening a
          dashboard \u2014 a client can ask what is left before it spends it.</p>
      </div>
      <div class="card">
        <div class="ico">${icon(selling ? "key" : "lock")}</div>
        <h3>${selling ? "Operated, not resold" : "Private by default"}</h3>
        <p>${selling ? "The free tier is rationed rather than sold by the token. The operator holds the upstream accounts; you hold a key that spends an allowance, not a card." : "Signups are closed on this install and every key in circulation came from the operator. The services behind it, and the traffic they serve, stay on the operator's own accounts."}</p>
      </div>
    </div>
  </div>
</section></div>

<section class="block" id="how">
  <div class="wrap head-c">
    <span class="kicker">How it works</span>
    <h2 class="sec">Live in three steps.</h2>
    <p class="sec">Change one line in the client you already use. Nothing to install, nothing to rebuild.</p>
  </div>
  <div class="wrap">
    <div class="split">
      <div class="steps">
        <div class="step">
          <span class="n">01</span>
          <div>
            <h3>${selling ? "Create an account" : "Get a key"}</h3>
            <p>${selling ? "Email and a password. The first key is issued immediately \u2014 no approval step, no card." : "The operator issues every key on this install. Ask for one, and keep it out of your source tree."}</p>
          </div>
        </div>
        <div class="step">
          <span class="n">02</span>
          <div>
            <h3>Point your client</h3>
            <p>Set the base URL to <code>${origin}/v1</code>. OpenAI SDKs want the <code>/v1</code>; Claude Code
              wants the bare origin and adds <code>/v1/messages</code> itself.</p>
          </div>
        </div>
        <div class="step">
          <span class="n">03</span>
          <div>
            <h3>Ask for <code>prism</code></h3>
            <p>Let the router choose and fail over, or pin an exact model by name. <code>/v1/models</code> lists what
              this gateway can serve right now.</p>
          </div>
        </div>
      </div>
      <div>${term("python \xB7 your existing SDK", '<span class="k">from</span> openai <span class="k">import</span> OpenAI\n\nclient = OpenAI(\n    base_url=<span class="s">"' + origin + '/v1"</span>,\n    api_key=<span class="s">"$KEY"</span>,\n)\n\nresp = client.chat.completions.create(\n    model=<span class="s">"prism"</span>,   <span class="c"># let the router decide</span>\n    messages=[{<span class="s">"role"</span>: <span class="s">"user"</span>,\n               <span class="s">"content"</span>: <span class="s">"Ship it."</span>}],\n)\n\n<span class="c"># the model that actually answered is in the response</span>\nprint(resp.model)')}</div>
    </div>
  </div>
</section>

<div class="band"><section class="block" id="surfaces">
  <div class="wrap head-c">
    <span class="kicker">Compatibility</span>
    <h2 class="sec">Speaks the format you already use.</h2>
    <p class="sec">Four wire protocols, one key, one address. Nothing to rewrite and no adapter to write.</p>
  </div>
  <div class="wrap">
    <div class="cards four">
      <a class="card" href="/docs#openai"><h3>OpenAI</h3>
        <p><code>/v1/chat/completions</code> and <code>/v1/embeddings</code> \u2014 every OpenAI SDK, unchanged.</p></a>
      <a class="card" href="/docs#anthropic"><h3>Anthropic</h3>
        <p><code>/v1/messages</code>, the messages API Claude Code and the Anthropic SDKs speak.</p></a>
      <a class="card" href="/docs#responses"><h3>Responses</h3>
        <p><code>/v1/responses</code> \u2014 the protocol Codex CLI sends, tool shapes included.</p></a>
      <a class="card" href="/docs#gemini"><h3>Gemini</h3>
        <p><code>:generateContent</code> and its streaming twin, for the Gemini SDKs and CLI.</p></a>
    </div>
  </div>
</section></div>

<section class="block" id="faq">
  <div class="wrap narrow">
    <div class="head-c">
      <span class="kicker">FAQ</span>
      <h2 class="sec">Questions, answered.</h2>
    </div>
    <div class="faq">
      <details open>
        <summary>Which clients work without changes?</summary>
        <div class="a"><p>Anything that speaks OpenAI chat completions works with a base URL and a key: the OpenAI SDKs,
          Cursor, Kilo Code, n8n, LangChain and most agent frameworks. Claude Code uses the Anthropic messages surface,
          Codex CLI uses Responses, and the Gemini SDKs use generateContent. All four land on the same models.</p></div>
      </details>
      <details>
        <summary>Which models does it route across?</summary>
        <div class="a"><p>${empty ? "This install has no services configured yet, so it serves nothing. Once the operator adds provider keys under Services, the catalogue fills in and the models page lists what is actually reachable." : "Right now, " + routed + ". The list is generated from what the router can actually reach, so a service that is switched off or has no key never appears on it."}</p></div>
      </details>
      <details>
        <summary>What happens when a provider is rate-limited or down?</summary>
        <div class="a"><p>The router moves to the next provider carrying that model, inside the same request. If every
          provider for it is unavailable you get an error naming what each attempt did, rather than a hang. Retries are
          bounded, and a stream that has already begun is never restarted on a different model.</p></div>
      </details>
      <details>
        <summary>${selling ? "Do I need a card to start?" : "Can I get a key?"}</summary>
        <div class="a"><p>${selling ? "No. The free plan is granted on signup with no payment method attached. Pro exists for people who outgrow the daily ration, and it is a fixed period rather than a subscription that renews itself." : 'Keys on this install are issued by the operator rather than self-serve \u2014 signups are closed. Ask whoever runs it. Existing accounts can still <a href="/login">sign in</a>.'}</p></div>
      </details>
      <details>
        <summary>Where does my data go?</summary>
        <div class="a"><p>Prompts and responses pass through this gateway to the upstream provider serving the request
          and are not stored here. What is stored is what a quota needs: request counts, token totals, and which model
          answered. The gateway makes no other outbound request except an optional catalogue refresh.</p></div>
      </details>
      <details>
        <summary>Can I pin one model instead of letting it choose?</summary>
        <div class="a"><p>Yes. Send any model id from the <a href="/models">catalogue</a> in place of <code>prism</code>
          and that model is used, with the same failover across the providers carrying it. Operators can also define
          named aliases with their own chain and price, which appear on the catalogue page.</p></div>
      </details>
    </div>
  </div>
</section>

<section class="cta-band">
  <div class="wrap">
    <h2>${selling ? "Start with the free tier." : "Ask the operator for a key."}</h2>
    <p>${selling ? "One base URL, one key, every model this gateway serves. " + esc(compact(access.free_requests_per_day)) + " requests and " + esc(compact(access.free_tokens_per_day)) + " tokens per rolling 24 hours, no card." : "This gateway does not take signups, so the person who runs it issues the keys. The docs are public either way \u2014 read exactly what you are getting before you ask."}</p>
    <div class="cta">
      ${selling && !user ? '<a class="btn primary" href="/signup">Get a free key <span class="ar">\u2192</span></a>' : ""}
      ${user ? '<a class="btn primary" href="/account">Open your account <span class="ar">\u2192</span></a>' : ""}
      <a class="btn secondary" href="/docs">Read the docs</a>
    </div>
  </div>
</section>`;
  return shell2({
    site,
    user,
    active: "home",
    selling,
    title: selling ? "Every model, one endpoint" : "One endpoint for every model this gateway serves",
    description: "An OpenAI-compatible LLM gateway with automatic failover across many providers." + (selling ? " Free key, no card." : ""),
    body
  });
}
__name(landingPage, "landingPage");
function pricingPage({ site, user, access, paystackOn }) {
  const price = priceLabel(access.pro_price_minor, access.pro_currency);
  const body = `
<div class="wrap">
  <section class="hero" style="padding:64px 0 0;text-align:center">
    <h1 class="big" style="font-size:clamp(32px,4.8vw,50px)">Free to start.<br><em>${esc(price)}</em>${" "}for headroom.</h1>
    <p class="lede" style="margin-left:auto;margin-right:auto;max-width:38em">Two plans, both rationed rather than
      metered by the token. The limits below are the ones the gateway enforces right now \u2014 this page reads them from
      the same place the quota engine does.</p>
  </section>

  <div class="plans">
    <div class="plan">
      <h3>Free</h3>
      <div class="price">$0<small>forever</small></div>
      <p class="small muted" style="margin:0">One key, every model this gateway serves today.</p>
      <ul>
        <li><span>Requests</span><b>${esc(compact(access.free_requests_per_day))} / 24h</b></li>
        <li><span>Tokens (in + out)</span><b>${esc(compact(access.free_tokens_per_day))} / 24h</b></li>
        <li><span>Burst per address</span><b>${esc(compact(access.burst_rpm))} / min</b></li>
        <li><span>Max input per request</span><b>${esc(compact(access.max_input_tokens))}</b></li>
        <li><span>Max output per request</span><b>${esc(compact(access.max_output_tokens))}</b></li>
        <li><span>Keys per account</span><b>${esc(access.keys_per_account)}</b></li>
        <li><span>Card required</span><b>No</b></li>
      </ul>
      <a class="btn secondary wide" href="${user ? "/account" : "/signup"}">${user ? "Go to your account" : "Get a free key"}</a>
    </div>

    <div class="plan pro">
      <span class="flag">Most headroom</span>
      <h3>Pro</h3>
      <div class="price">${esc(price)}<small>${esc(access.pro_days)} days</small></div>
      <p class="small muted" style="margin:0">The same models, without the daily ration.</p>
      <ul>
        <li><span>Daily request quota</span><b>None</b></li>
        <li><span>Fair-use ceiling</span><b>${esc(compact(access.pro_tokens))} / ${esc(access.pro_days)}d</b></li>
        <li><span>Burst per address</span><b>${esc(compact(access.burst_rpm))} / min</b></li>
        <li><span>Max input per request</span><b>${esc(compact(access.max_input_tokens))}</b></li>
        <li><span>Max output per request</span><b>${esc(compact(access.max_output_tokens))}</b></li>
        <li><span>Renews by itself</span><b>No</b></li>
      </ul>
      ${paystackOn ? '<form method="POST" action="/billing/checkout" style="margin:0"><button class="btn primary wide" type="submit">' + (user ? "Get Pro \u2014 " + esc(price) : "Sign in to get Pro") + "</button></form>" : '<div class="note-box small" style="margin-top:auto">Payments are not configured on this deployment yet. Ask the operator to raise your plan.</div>'}
    </div>
  </div>
</div>

<div class="band"><section class="block">
  <div class="wrap">
    <div class="head-c">
      <span class="kicker">Why free, and why the limits exist</span>
      <h2 class="sec">You are sharing an allowance, not buying one.</h2>
      <p class="sec">The gateway owns no models. Every request goes to an upstream provider's own tier, and when that
        provider is busy the router fails over to the next. That is the entire model, and it is also the entire
        limitation.</p>
    </div>
    <div class="cards">
      <div class="card"><div class="ico">${icon("gauge")}</div><h3>The quota is per account</h3>
        <p>Usage is summed across every key on the account. Counting per key would make the budget resettable in ten
          seconds by minting another one, so keys are credentials, not allowances.</p></div>
      <div class="card"><div class="ico">${icon("route")}</div><h3>Rolling, not midnight</h3>
        <p>The window is the last 24 hours, not a calendar day. Capacity comes back gradually through the day, and a
          caller who spends everything at 23:50 is not handed a fresh budget ten minutes later.</p></div>
      <div class="card"><div class="ico">${icon("key")}</div><h3>Check it yourself</h3>
        <p><code>GET /v1/quota</code> with your key returns the plan, both budgets, what is used, and when it starts
          coming back. No dashboard required.</p></div>
    </div>
  </div>
</section></div>

<section class="block">
  <div class="wrap narrow head-c">
    <span class="kicker">What Pro is not</span>
    <h2 class="sec">It does not make a provider answer when it is down.</h2>
    <p class="sec">Pro removes this gateway's own daily ration and raises the ceiling. It is not an uptime guarantee
      and it is not priority access to any upstream \u2014 failover across providers is what covers the rest.</p>
  </div>
</section>

<section class="block" style="padding-top:0">
  <div class="wrap narrow">
    <div class="head-c">
      <span class="kicker">FAQ</span>
      <h2 class="sec">Billing questions.</h2>
    </div>
    <div class="faq">
      <details open>
        <summary>What happens when I hit the free limit?</summary>
        <div class="a"><p>The request is refused with a <code>429</code> that names which budget ran out and carries a
          <code>Retry-After</code> header saying when capacity starts coming back. Usage already made is never rolled
          back or throttled retroactively \u2014 the call that would cross the line is the one refused.</p></div>
      </details>
      <details>
        <summary>Is Pro a subscription?</summary>
        <div class="a"><p>No. It is a fixed period of ${esc(access.pro_days)} days from the moment payment completes, and
          it does not renew itself. When it lapses the account returns to the free plan automatically and nothing is
          charged in the meantime.</p></div>
      </details>
      <details>
        <summary>Is my usage counted per key or per account?</summary>
        <div class="a"><p>Per account, summed over every key. Up to ${esc(access.keys_per_account)} keys can be live at
          once, which is enough for separate machines without sharing one secret between them.</p></div>
      </details>
      <details>
        <summary>What does a failed upstream call cost me?</summary>
        <div class="a"><p>Nothing. Token usage is recorded from what the provider reports for an answer that was
          actually produced. A request that fails over and then succeeds is charged once, for the answer you got.</p></div>
      </details>
    </div>
  </div>
</section>

<section class="cta-band">
  <div class="wrap">
    <h2>${user ? "Ready when you are." : "Start on the free plan."}</h2>
    <p>${user ? "Your keys and your usage are on your account page. Nothing here needs setting up twice." : "No card and no trial clock: create an account, take the key it issues, and point one base URL at it."}</p>
    <div class="cta">
      ${user ? '<a class="btn primary" href="/account">Open your account <span class="ar">\u2192</span></a>' : '<a class="btn primary" href="/signup">Get a free key <span class="ar">\u2192</span></a>'}
      <a class="btn secondary" href="/docs">Read the docs</a>
    </div>
  </div>
</section>`;
  return shell2({ site, user, active: "pricing", selling: true, title: "Pricing", description: "Free plan limits and the Pro plan.", body });
}
__name(pricingPage, "pricingPage");
function modelsPage({ site, user, selling, groups, stats, ownOnly }) {
  const total = groups.length;
  const prismRow = stats.providers ? `<tr>
      <td class="id"><code data-copy="prism" title="Click to copy">prism</code>
        <div class="alt">the gateway picks \u2014 the best model for the task, big or small, and moves on when one is busy</div></td>
      <td class="num">\u2014</td>
      <td class="num">see pricing</td>
      <td>every model it serves</td>
    </tr>` : "";
  const prismSection = prismRow ? `
  <section class="block" style="padding:40px 0 0;border-top:1px solid var(--line);margin-top:40px">
    <h2 class="sec" style="font-size:23px;margin-top:0">${esc(site.name)} models</h2>
    <p class="sec" style="font-size:15.5px;margin-top:8px">One name with your key: <code>prism</code> needs no model name
      at all. If the service behind it is rate-limited or down, the same request moves to the next one carrying that
      model: no retry, no model name to change.</p>
    <div class="table-wrap">
      <table class="mtable">
        <thead><tr><th>Model</th><th style="text-align:right">Context</th><th style="text-align:right">Price / 1M</th><th>Behind it</th></tr></thead>
        <tbody>${prismRow}</tbody>
      </table>
    </div>
  </section>` : "";
  const rows = groups.map((g) => {
    const flags = [g.free ? "free" : "", g.tools ? "tools" : "", g.vision ? "vision" : "", g.reasoning ? "thinking" : ""].filter(Boolean).join(" ");
    const caps = [g.tools ? "tools" : "", g.vision ? "vision" : "", g.reasoning ? "thinking" : ""].filter(Boolean);
    const rest = g.ids.slice(1);
    const price = g.free ? "$0" : g.price_in || g.price_out ? "$" + g.price_in + " / " + g.price_out : "\u2014";
    return `<tr class="mrow" data-name="${esc((g.name + " " + g.ids.join(" ")).toLowerCase())}" data-flags="${flags}">
      <td class="id"><code data-copy="${esc(g.ids[0])}" title="Click to copy">${esc(g.ids[0])}</code>${rest.length ? `<div class="alt">also ${esc(rest.slice(0, 3).join(", "))}${rest.length > 3 ? " +" + (rest.length - 3) : ""}</div>` : ""}</td>
      <td class="num">${g.context ? Math.round(g.context / 1024) + "k" : "\u2014"}</td>
      <td class="num${g.free ? " free" : ""}">${esc(price)}</td>
      <td>${caps.length ? esc(caps.join(" \xB7 ")) : '<span class="no">text only</span>'}</td>
      <td class="num">${g.providers}</td>
    </tr>`;
  }).join("");
  const body = `
<div class="wrap">
  <section class="hero" style="padding:56px 0 8px">
    <span class="kicker">${total ? esc(stats.providers) + " providers \xB7 " + esc(total) + " models \xB7 " + esc(stats.free) + " free to serve" : "the catalogue is empty until the operator adds services"}</span>
    <h1 class="big" style="font-size:clamp(32px,4.6vw,46px)">Models</h1>
    <p class="lede" style="max-width:44em">Every model this gateway serves, one row however many providers carry it.
      Use any id below with your key: if that provider is rate-limited or down, the same request moves to the next one
      carrying it.</p>
  </section>

  ${prismSection}
  ${!total ? `<section class="block"><div class="note-box">Nothing here yet.
    This gateway has no services configured, so it is not serving any model \u2014 check back, or ask the operator.</div></section>` : ""}
  ${!prismSection && ownOnly && total ? `<section class="block"><div class="note-box">Nothing is on sale yet.
    This gateway has not published a model of its own \u2014 check back, or ask the operator for the name to use.</div></section>` : ""}

  ${ownOnly || !total ? "" : `<section class="block" style="padding:44px 0 0;border-top:1px solid var(--line);margin-top:44px">
    <h2 class="sec" style="font-size:23px">Everything behind them</h2>
    <p class="sec" style="font-size:15.5px;margin-top:8px">The catalogue this install is built from: every model on every
      service it holds. A model switched off here is not offered, and neither is a service with no key.</p>
    <div class="msearch">
      <input id="mq" placeholder="Search a model, an id or a capability" autocomplete="off" aria-label="Search models">
      <button class="chipbtn" type="button" data-f="free" aria-pressed="false">Free</button>
      <button class="chipbtn" type="button" data-f="tools" aria-pressed="false">Tools</button>
      <button class="chipbtn" type="button" data-f="vision" aria-pressed="false">Vision</button>
      <span class="small muted" id="mcount">${total} models</span>
    </div>
    <div class="table-wrap">
      <table class="mtable">
        <thead><tr><th>Model id</th><th style="text-align:right">Context</th><th style="text-align:right">Price / 1M</th><th>Capabilities</th><th style="text-align:right">Providers</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="note-box mt">${esc(stats.free)} of ${esc(total)} models are $0 on a free tier.
      Point a client at <code>${esc(site.origin)}/v1</code> and use any id above as the model.</div>
  </section>`}
</div>
<script>
(function(){
  var q = document.getElementById('mq');
  var rows = Array.prototype.slice.call(document.querySelectorAll('.mrow'));
  var count = document.getElementById('mcount');
  var f = '';
  function apply() {
    var t = (q && q.value || '').toLowerCase().trim();
    var shown = 0;
    rows.forEach(function (r) {
      var ok = (!t || r.getAttribute('data-name').indexOf(t) !== -1) && (!f || (r.getAttribute('data-flags') || '').indexOf(f) !== -1);
      r.hidden = !ok;
      if (ok) shown++;
    });
    if (count) count.textContent = shown + ' of ' + rows.length + ' models';
  }
  if (q) q.addEventListener('input', apply);
  Array.prototype.slice.call(document.querySelectorAll('[data-f]')).forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-f');
      f = f === v ? '' : v;
      Array.prototype.slice.call(document.querySelectorAll('[data-f]')).forEach(function (x) {
        x.setAttribute('aria-pressed', String(x.getAttribute('data-f') === f));
      });
      apply();
    });
  });
  apply();
})();
<\/script>`;
  return shell2({
    site,
    user,
    active: "models",
    selling,
    title: "Models",
    description: `Every model ${site.name} serves, with context, price and capabilities.`,
    body
  });
}
__name(modelsPage, "modelsPage");
function docsPage({ site, user, access }) {
  const selling = access.public_signup === "1";
  const origin = esc(site.origin);
  const body = `
<div class="wrap">
  <div class="head">
    <span class="kicker">API reference</span>
    <h1>One key.<br><em style="font-style:italic;color:var(--accent)">Four protocols.</em></h1>
    <p class="lede" style="max-width:42em;color:var(--ink2);font-size:17px">Everything on this page talks to the same
      origin \u2014 <code>${origin}</code> \u2014 with the same key. Pick the shape your client already speaks and change one
      line.</p>
    <div class="cta">
      <a class="btn secondary" href="/models">Browse the models</a>
      ${selling && !user ? '<a class="btn primary" href="/signup">Get a free key <span class="ar">\u2192</span></a>' : ""}
      ${user ? '<a class="btn primary" href="/account">Your keys <span class="ar">\u2192</span></a>' : ""}
    </div>
  </div>

  <div class="doc-layout">
    <nav class="doc-nav">
      <a href="#auth">Authentication</a>
      <a href="#endpoints">Endpoints</a>
      <a href="#openai">OpenAI</a>
      <a href="#anthropic">Anthropic</a>
      <a href="#responses">Codex CLI</a>
      <a href="#gemini">Gemini</a>
      <a href="#limits">Quota and limits</a>
      <a href="#errors">Errors</a>
    </nav>

    <div class="doc">
      <section id="architecture">
        <h2 class="sec" style="margin-top:0">How a request travels</h2>
        <p>Four wire formats land on one router, which picks a provider carrying the requested model and forwards the
          call with that provider's own key. Hover a client to see the path it takes.</p>
        <div class="flow" id="flow">
          <svg class="flow-svg" id="flow-svg" aria-hidden="true"></svg>
          <div class="flow-side left">
            <div class="fpill" data-flow="messages"><b>Claude Code</b><small>messages</small></div>
            <div class="fpill" data-flow="responses"><b>Codex CLI</b><small>responses</small></div>
            <div class="fpill" data-flow="chat"><b>OpenAI SDK</b><small>chat completions</small></div>
            <div class="fpill" data-flow="gemini"><b>Gemini CLI</b><small>generateContent</small></div>
          </div>
          <div class="flow-hub">
            <div class="hub-head"><h3>${esc(site.name)}</h3><span class="hub-badge">one base URL</span></div>
            <div class="hub-label">Speaks</div>
            <div class="hub-chips">
              <span class="chip" data-flow="chat">chat/completions</span>
              <span class="chip" data-flow="messages">messages</span>
              <span class="chip" data-flow="responses">responses</span>
              <span class="chip" data-flow="gemini">generateContent</span>
            </div>
            <div class="hub-feats">
              <span class="feat">Key pools</span>
              <span class="feat">Auto failover</span>
              <span class="feat">Quotas</span>
              <span class="feat">Streaming</span>
              <span class="feat">Aliases</span>
              <span class="feat">Health probes</span>
            </div>
          </div>
          <div class="flow-side right">
            <div class="fpill" data-flow="messages"><b>Anthropic</b><small>claude</small></div>
            <div class="fpill" data-flow="chat responses"><b>OpenAI</b><small>gpt</small></div>
            <div class="fpill" data-flow="gemini"><b>Google</b><small>gemini</small></div>
            <div class="fpill" data-flow="chat responses messages gemini"><b>Your services</b><small>own keys</small></div>
          </div>
        </div>
      </section>

      <section id="auth">
        <h2 class="sec">Authentication</h2>
        <p>Send the key as a bearer token. <code>x-api-key</code> is accepted too, because half the Anthropic tooling
          sends it there, and Gemini clients present theirs as <code>x-goog-api-key</code>. All three resolve to the same
          credential. A missing, revoked or suspended key is a <code>401</code> and nothing is spent.</p>
        ${term("Authorization header", 'Authorization: Bearer tmx_\u2026\n<span class="c"># or</span> x-api-key: tmx_\u2026\n<span class="c"># or (Gemini SDKs)</span> x-goog-api-key: tmx_\u2026', true)}
      </section>

      <section id="endpoints">
        <h2 class="sec">Endpoints</h2>
        <div class="table-wrap">
          <table class="doc">
            <thead><tr><th>Method</th><th>Path</th><th>What it is</th></tr></thead>
            <tbody>
              <tr><td><code>POST</code></td><td><code>/v1/chat/completions</code></td><td>OpenAI chat completions, streaming included</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/messages</code></td><td>Anthropic messages (Claude Code speaks this)</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/messages/count_tokens</code></td><td>Token estimate, no inference</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/responses</code></td><td>OpenAI Responses protocol (Codex CLI)</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1beta/models/&lt;model&gt;:generateContent</code></td><td>Gemini \u2014 also <code>:streamGenerateContent</code> and <code>:countTokens</code></td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/embeddings</code></td><td>Embeddings \u2014 a named model, not <code>prism</code></td></tr>
              <tr><td><code>GET</code></td><td><code>/v1/models</code></td><td>What this gateway serves right now</td></tr>
              <tr><td><code>GET</code></td><td><code>/v1/quota</code></td><td>Your plan, both budgets, and what is used</td></tr>
            </tbody>
          </table>
        </div>
        <p class="small muted">The base URL differs by client: OpenAI SDKs want it to end in <code>/v1</code>; Claude
          Code adds <code>/v1/messages</code> itself and must be given the bare origin.</p>
      </section>

      <section id="openai">
        <h2 class="sec">OpenAI \u2014 chat completions</h2>
        <p>Every OpenAI SDK works unchanged once the base URL points here. <code>/chat/completions</code> without the
          <code>/v1</code> is served too, because the ecosystem never agreed on whether that prefix belongs in the base
          URL and a wrong guess should not look like an authentication failure.</p>
        ${term("POST /v1/chat/completions", `curl ${origin}/v1/chat/completions \\
  -H <span class="s">"Authorization: Bearer $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"prism","messages":[{"role":"user","content":"Hello!"}]}'</span>`)}
        <p>Ask for <code>"model": "prism"</code> and the router picks, fails over, and tells you which model actually
          answered in the <code>model</code> field and the <code>x-tiermux-model</code> header. Name an exact model, or
          one of this gateway's aliases, to pin it.</p>
        <h3>Streaming</h3>
        ${term("POST /v1/chat/completions \xB7 stream", `curl -N ${origin}/v1/chat/completions \\
  -H <span class="s">"Authorization: Bearer $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"prism","stream":true,"messages":[{"role":"user","content":"Count to five"}]}'</span>`)}
      </section>

      <section id="anthropic">
        <h2 class="sec">Anthropic \u2014 Claude Code</h2>
        <p>Two environment variables and Claude Code runs on this gateway, <code>/v1/messages</code> included. The base
          URL is the bare origin here: Claude Code appends the path itself.</p>
        ${term("shell", `export <span class="k">ANTHROPIC_BASE_URL</span>=${origin}
export <span class="k">ANTHROPIC_AUTH_TOKEN</span>=$KEY
<span class="c">$</span> claude`)}
      </section>

      <section id="responses">
        <h2 class="sec">Codex CLI \u2014 Responses</h2>
        <p>Add the gateway as a provider in Codex's own config, and give it the <code>responses</code> wire API so
          Codex sends the protocol it was built for rather than a translated one.</p>
        ${term("~/.codex/config.toml", `[model_providers.gateway]
name = <span class="s">"gateway"</span>
base_url = <span class="s">"${origin}/v1"</span>
env_key = <span class="s">"GATEWAY_API_KEY"</span>
wire_api = <span class="s">"responses"</span>`)}
      </section>

      <section id="gemini">
        <h2 class="sec">Gemini SDK</h2>
        <p>The same key and the same models in Gemini's own shape. Point the SDK's base URL at ${origin}; the key goes
          in <code>x-goog-api-key</code> (or <code>?key=</code>), which is what the Gemini libraries send.</p>
        ${term("POST /v1beta/models/prism:generateContent", `curl <span class="s">"${origin}/v1beta/models/prism:generateContent"</span> \\
  -H <span class="s">"x-goog-api-key: $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"contents":[{"role":"user","parts":[{"text":"Hello!"}]}]}'</span>`)}
        <p class="small muted">Streaming is the <code>:streamGenerateContent</code> action. System instructions, images,
          function calls and their responses are translated to the same OpenAI-shaped request the other surfaces use;
          <code>safetySettings</code> and <code>responseSchema</code> have no portable equivalent and are dropped.</p>
      </section>

      <section id="limits">
        <h2 class="sec">Quota and limits</h2>
        <p>The budgets a client can be refused on are readable before anything is spent. A <code>429</code> names which
          one ran out; this endpoint says the same thing in advance.</p>
        ${term("GET /v1/quota", `curl ${origin}/v1/quota -H <span class="s">"Authorization: Bearer $KEY"</span>

{
  <span class="k">"plan"</span>: <span class="s">"free"</span>,
  <span class="k">"window_hours"</span>: 24,
  <span class="k">"requests"</span>: { "used": 12, "limit": ${access.free_requests_per_day} },
  <span class="k">"tokens"</span>:   { "used": 48211, "limit": ${access.free_tokens_per_day} },
  <span class="k">"max_input_tokens"</span>: ${access.max_input_tokens},
  <span class="k">"max_output_tokens"</span>: ${access.max_output_tokens}
}`)}
        <div class="table-wrap">
          <table class="doc">
            <thead><tr><th>Free plan</th><th>Value</th></tr></thead>
            <tbody>
              <tr><td>Requests</td><td><code>${esc(compact(access.free_requests_per_day))} / 24h</code></td></tr>
              <tr><td>Tokens (in + out)</td><td><code>${esc(compact(access.free_tokens_per_day))} / 24h</code></td></tr>
              <tr><td>Burst per address</td><td><code>${esc(compact(access.burst_rpm))} / min</code></td></tr>
              <tr><td>Max input per request</td><td><code>${esc(compact(access.max_input_tokens))}</code></td></tr>
              <tr><td>Max output per request</td><td><code>${esc(compact(access.max_output_tokens))}</code></td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="errors">
        <h2 class="sec">Errors</h2>
        <p>Every error returns the shape the calling protocol expects, and a message that says what to do next rather
          than which internal component refused.</p>
        <div class="table-wrap">
          <table class="doc">
            <thead><tr><th>Status</th><th>Meaning</th></tr></thead>
            <tbody>
              <tr><td><code>400</code></td><td>Malformed request, or the prompt is larger than the plan's input ceiling</td></tr>
              <tr><td><code>401</code></td><td>Missing, wrong or revoked key</td></tr>
              <tr><td><code>402</code></td><td>Payment not completed (billing callback only)</td></tr>
              <tr><td><code>403</code></td><td>The account is suspended, or signups are closed</td></tr>
              <tr><td><code>404</code></td><td>No route for that model name \u2014 call <code>/v1/models</code></td></tr>
              <tr><td><code>429</code></td><td>A budget ran out. The message names which one; <code>Retry-After</code> says when it comes back</td></tr>
              <tr><td><code>5xx</code></td><td>The gateway could not reach any upstream. The body says what each attempt did</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="more">
        <h2 class="sec">Where to go next</h2>
        <div class="cards two" style="margin-top:22px">
          <a class="card" href="/models"><h3>Model catalogue</h3>
            <p>Every model this install serves, with context, price and what it can do.</p></a>
          ${selling ? '<a class="card" href="/pricing"><h3>Limits and plans</h3><p>What the free tier allows and what Pro changes.</p></a>' : '<a class="card" href="/"><h3>What this is</h3><p>How routing and failover work, and what the gateway stores.</p></a>'}
        </div>
      </section>
    </div>
  </div>
</div>
<script>
(function(){
  var box = document.getElementById('flow');
  if (!box) return;
  var svg = document.getElementById('flow-svg');
  var NS = 'http://www.w3.org/2000/svg';
  function draw(){
    var rb = box.getBoundingClientRect();
    if (!rb.width) return;
    svg.setAttribute('viewBox', '0 0 ' + rb.width + ' ' + rb.height);
    while (svg.lastChild) svg.removeChild(svg.lastChild);
    var gw = box.querySelector('.flow-hub').getBoundingClientRect();
    var gy = gw.top - rb.top + gw.height / 2;
    box.querySelectorAll('.fpill').forEach(function(p){
      var b = p.getBoundingClientRect();
      var cy = b.top - rb.top + b.height / 2;
      var left = p.parentElement.classList.contains('left');
      var x1 = left ? b.right - rb.left : gw.right - rb.left;
      var x2 = left ? gw.left - rb.left : b.left - rb.left;
      var dx = Math.max(46, Math.abs(x2 - x1) * 0.5);
      var el = document.createElementNS(NS, 'path');
      el.setAttribute('d', 'M' + x1 + ' ' + cy + ' C ' + (x1 + dx) + ' ' + cy + ', ' + (x2 - dx) + ' ' + gy + ', ' + x2 + ' ' + gy);
      el.setAttribute('class', 'fline');
      el.setAttribute('data-flow', p.getAttribute('data-flow'));
      svg.appendChild(el);
    });
  }
  draw();
  window.addEventListener('resize', draw);
  // The page can be laid out at width 0 while a side pane is collapsed;
  // redraw when the box actually gains space, not just on window resize.
  if (window.ResizeObserver) new ResizeObserver(draw).observe(box);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  function setLit(t){
    var f = t ? t.getAttribute('data-flow').split(' ') : null;
    box.classList.toggle('hot', !!t);
    box.querySelectorAll('[data-flow]').forEach(function(el){
      var on = !!f && (el === t || el.getAttribute('data-flow').split(' ').some(function(x){ return f.indexOf(x) !== -1; }));
      el.classList.toggle('lit', on);
    });
  }
  box.addEventListener('pointerover', function(e){ setLit(e.target.closest('[data-flow]')); });
  box.addEventListener('pointerleave', function(){ setLit(null); });
})();
<\/script>`;
  return shell2({
    site,
    user,
    active: "docs",
    selling,
    title: "API docs",
    description: "Endpoints, examples and limits for the OpenAI, Anthropic, Responses and Gemini surfaces.",
    body
  });
}
__name(docsPage, "docsPage");
function signupPage({ site, user, access, error: error3 }) {
  if (access.public_signup !== "1") {
    return shell2({
      site,
      user,
      active: "signup",
      title: "Signups closed",
      body: `<div class="auth"><div class="pane"><h1>Signups are closed</h1>
        <p class="sub">This gateway is not taking new accounts right now. Ask the operator for a key.</p>
        <a class="btn secondary wide" href="/login">I already have an account</a></div></div>`
    });
  }
  const body = `
<div class="auth"><div class="pane">
  <h1>Get your free key</h1>
  <p class="sub">Email and a password. The key is issued immediately \u2014 no card, no approval step.</p>
  ${error3 ? '<div class="alert err" role="alert">' + esc(error3) + "</div>" : ""}
  <form method="POST" action="/signup">
    <label class="field">Name <span class="muted">(optional)</span><input name="name" autocomplete="name" maxlength="60" value="${esc("")}"></label>
    <label class="field">Email<input name="email" type="email" required autocomplete="email" autofocus></label>
    <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="at least 8 characters"></label>
    <button class="btn primary" type="submit">Create account <span class="ar">\u2192</span></button>
  </form>
  <div class="swap">Already have one? <a href="/login">Sign in</a></div>
</div></div>`;
  return shell2({ site, user, active: "signup", selling: true, title: "Get a free key", body });
}
__name(signupPage, "signupPage");
function loginPage2({ site, user, access, error: error3 }) {
  const selling = access && access.public_signup === "1";
  const body = `
<div class="auth"><div class="pane">
  <h1>Sign in</h1>
  <p class="sub">Your keys, your usage and your plan.</p>
  ${error3 ? '<div class="alert err" role="alert">' + esc(error3) + "</div>" : ""}
  <form method="POST" action="/login">
    <label class="field">Email<input name="email" type="email" required autocomplete="email" autofocus></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="btn primary" type="submit">Sign in <span class="ar">\u2192</span></button>
  </form>
  <div class="swap">${selling ? 'No account yet? <a href="/signup">Get a free key</a>' : 'Keys on this install are issued by the operator. <a href="/docs">Read the docs</a> while you wait.'}</div>
</div></div>`;
  return shell2({ site, user, active: "login", selling, title: "Sign in", body });
}
__name(loginPage2, "loginPage");
function meter(label, used, limit, unit) {
  const pct = limit ? Math.min(100, Math.round(used / limit * 100)) : 0;
  return '<div class="meter"><div class="top"><span>' + esc(label) + "</span><span>" + (limit ? esc(compact(used)) + " / " + esc(compact(limit)) + " " + esc(unit) : esc(compact(used)) + " " + esc(unit) + " \xB7 no limit") + '</span></div><div class="bar"><div class="fill' + (pct >= 85 ? " hot" : "") + '" style="width:' + pct + '%"></div></div></div>';
}
__name(meter, "meter");
function accountPage({ site, user, quota, keys, orders, flashKey, access, paystackOn, error: error3 }) {
  const pro = quota.plan === "pro";
  const live = (keys || []).filter((k) => !k.revoked);
  const keyRows = (keys || []).map((k) => "<tr><td>tmx_\u2022\u2022\u2022\u2022" + esc(k.key_hint || "") + "</td><td>" + esc(k.name || "key") + "</td><td>" + (k.revoked ? '<span class="pill off">revoked</span>' : '<span class="pill free">active</span>') + "</td><td>" + esc(k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : "never") + '</td><td style="text-align:right">' + (k.revoked ? "" : '<form method="POST" action="/account/keys/' + encodeURIComponent(k.id) + `/revoke" style="margin:0" onsubmit="return confirm('Revoke this key? Any client using it stops working immediately.')"><button class="btn small danger" type="submit">Revoke</button></form>`) + "</td></tr>").join("");
  const orderRows = (orders || []).map((o) => "<tr><td>" + esc(o.reference || o.id) + "</td><td>" + esc(priceLabel(o.amount_minor, o.currency)) + "</td><td>" + esc(o.status) + "</td><td>" + esc(new Date(o.created_at).toLocaleDateString()) + "</td></tr>").join("");
  const body = `
<div class="wrap">
  <div class="acct">
    <div>
      ${error3 ? '<div class="alert err" role="alert">' + esc(error3) + "</div>" : ""}
      ${flashKey ? '<div class="panel"><div class="ph"><h3>Your new key</h3><span class="pill free">shown once</span></div><div class="pb"><p class="small muted" style="margin:0 0 12px">Copy it now. Only a hash is stored, so this is the last time it can be shown.</p><div class="keybox"><code id="freshKey">' + esc(flashKey) + '</code><button class="btn small secondary" type="button" data-copy="' + esc(flashKey) + '">Copy</button></div></div></div>' : ""}

      <div class="who">
        <div class="av">${esc((user.name || user.email || "?").slice(0, 1).toUpperCase())}</div>
        <div><h1>${esc(user.name || user.email)}</h1>
          <p>${esc(user.email)} <span class="pill ${pro ? "pro" : "free"}">${pro ? "Pro" : "Free"}</span>
          ${pro && quota.expires_at ? "<span>until " + esc(new Date(quota.expires_at).toLocaleDateString()) + "</span>" : ""}</p></div>
      </div>

      <div class="panel"><div class="ph"><h3>Usage</h3><span class="small muted">rolling ${esc(quota.window_hours)}h</span></div>
        <div class="pb">
          ${meter("Requests", quota.requests.used, quota.requests.limit, "requests")}
          ${meter("Tokens (in + out)", quota.tokens.used, quota.tokens.limit, "tokens")}
          <p class="small muted" style="margin:16px 0 0">Per request: up to ${esc(compact(quota.max_input_tokens))} input
            and ${esc(compact(quota.max_output_tokens))} output tokens. The budget is per account, summed over every key,
            and refills an hour at a time rather than all at midnight.</p>
        </div></div>

      <div class="panel"><div class="ph"><h3>API keys</h3><span class="small muted">${live.length} / ${esc(access.keys_per_account)}</span></div>
        <div class="pb">
          ${live.length ? '<table class="t"><tr><th>Key</th><th>Name</th><th>Status</th><th>Last used</th><th></th></tr>' + keyRows + "</table>" : '<p class="small muted" style="margin:0">No keys yet.</p>'}
          <form method="POST" action="/account/keys" class="row mt">
            <label class="field grow" style="margin:0">New key name<input name="name" placeholder="laptop, n8n, cursor\u2026" maxlength="40"></label>
            <button class="btn primary" type="submit">Create key</button>
          </form>
        </div></div>

      <div class="panel"><div class="ph"><h3>Connect</h3></div><div class="pb">
        <p class="small muted" style="margin:0 0 9px">Base URL for OpenAI-compatible clients:</p>
        <div class="keybox"><code>${esc(site.origin)}/v1</code>
          <button class="btn small secondary" type="button" data-copy="${esc(site.origin)}/v1">Copy</button></div>
        ${term("curl", "curl " + esc(site.origin) + `/v1/chat/completions \\
  -H "Authorization: Bearer YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"prism","messages":[{"role":"user","content":"Hello!"}]}'`, true)}
        <p class="small muted" style="margin:14px 0 0">Full examples for every SDK and CLI:
          <a href="/docs">API docs</a>.</p>
      </div></div>

      ${orders.length ? '<div class="panel"><div class="ph"><h3>Orders</h3></div><div class="pb"><table class="t"><tr><th>Reference</th><th>Amount</th><th>Status</th><th>Date</th></tr>' + orderRows + "</table></div></div>" : ""}
    </div>

    <div>
      <div class="panel"><div class="ph"><h3>Plan</h3><span class="pill ${pro ? "pro" : "free"}">${pro ? "Pro" : "Free"}</span></div>
        <div class="pb">
          <p class="small muted" style="margin:0 0 14px">${pro ? "No daily request quota. The token ceiling is " + esc(compact(quota.tokens.limit)) + " over " + esc(quota.window_hours) + " hours." : esc(compact(access.free_requests_per_day)) + " requests and " + esc(compact(access.free_tokens_per_day)) + " tokens per rolling 24 hours."}</p>
          ${paystackOn ? '<form method="POST" action="/billing/checkout" style="margin:0"><button class="btn primary wide" type="submit">' + (pro ? "Extend by " : "Get Pro \u2014 ") + esc(priceLabel(access.pro_price_minor, access.pro_currency)) + "</button></form>" : '<div class="note-box small">Payments are not set up on this deployment. Ask the operator to raise your plan.</div>'}
          <p class="small muted" style="margin:14px 0 0"><a href="/pricing">What each plan includes</a></p>
        </div></div>

      <div class="panel"><div class="ph"><h3>Account</h3></div><div class="pb">
        <p class="small muted" style="margin:0 0 14px">${esc(user.email)}</p>
        <form method="POST" action="/logout"><button class="btn secondary wide" type="submit">Sign out</button></form>
      </div></div>

      <div class="panel"><div class="ph"><h3>Need something?</h3></div><div class="pb">
        <p class="small muted" style="margin:0 0 12px">Limits, endpoints and the exact shape of every error are in the
          docs. The operator is the one who can raise a limit.</p>
        <a class="btn secondary wide" href="/docs">Open the API docs</a>
      </div></div>
    </div>
  </div>
</div>`;
  return shell2({ site, user, active: "account", selling: access.public_signup === "1", title: "Account", body });
}
__name(accountPage, "accountPage");

// src/accounts.js
var USER_COOKIE = "tmxg_user";
var FLASH_COOKIE = "tmxg_flash";
var USER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
function normalizeEmail(v) {
  return String(v == null ? "" : v).trim().toLowerCase();
}
__name(normalizeEmail, "normalizeEmail");
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function validEmail(email) {
  return EMAIL_RE.test(email) && email.length <= 160;
}
__name(validEmail, "validEmail");
function cookie(name, value, maxAgeSeconds, path, secure) {
  return `${name}=${value}; Path=${path}; HttpOnly;${secure ? " Secure;" : ""} SameSite=Lax; Max-Age=${Math.floor(maxAgeSeconds)}`;
}
__name(cookie, "cookie");
function userCookie(value, secure = true) {
  return cookie(USER_COOKIE, value, USER_SESSION_TTL_MS / 1e3, "/", secure);
}
__name(userCookie, "userCookie");
function clearUserCookie(secure = true) {
  return cookie(USER_COOKIE, "", 0, "/", secure);
}
__name(clearUserCookie, "clearUserCookie");
function flashCookie(value, secure = true) {
  return cookie(FLASH_COOKIE, value, 90, "/account", secure);
}
__name(flashCookie, "flashCookie");
function clearFlashCookie(secure = true) {
  return cookie(FLASH_COOKIE, "", 0, "/account", secure);
}
__name(clearFlashCookie, "clearFlashCookie");
function readFlash(request) {
  return readCookie(request, FLASH_COOKIE);
}
__name(readFlash, "readFlash");
async function currentUser(store, request) {
  const token = readCookie(request, USER_COOKIE);
  if (!token) return null;
  const claim = sessionPayload(token);
  if (!claim || typeof claim.uid !== "string") return null;
  const user = await getUserById(store, claim.uid);
  if (!user || user.status !== "active") return null;
  const payload = await verifySession(token, user.session_salt);
  if (!payload || payload.uid !== user.id) return null;
  return user;
}
__name(currentUser, "currentUser");
var signupWindows = /* @__PURE__ */ new Map();
function throttleSignup(ip, perHour) {
  if (!perHour) return;
  const nowMs = Date.now();
  const key = String(ip || "unknown");
  let w = signupWindows.get(key);
  if (!w || nowMs - w.at >= 36e5) {
    w = { at: nowMs, n: 0 };
    if (signupWindows.size >= 1e4) signupWindows.delete(signupWindows.keys().next().value);
    signupWindows.set(key, w);
  }
  if (w.n >= perHour) {
    const e = new HttpError(429, "too many signups from this address \u2014 try again later", "rate_limited");
    e.retryAfter = Math.max(30, Math.ceil((w.at + 36e5 - nowMs) / 1e3));
    throw e;
  }
  w.n++;
}
__name(throttleSignup, "throttleSignup");
async function signup(store, { email, password, name, ip }, secure = true) {
  const access = accessSettings(await getSettings(store));
  if (access.public_signup !== "1") {
    throw new HttpError(403, "this gateway is not taking new signups \u2014 ask the operator for a key", "signup_closed");
  }
  throttleSignup(ip, access.signups_per_hour);
  const normalized = normalizeEmail(email);
  if (!validEmail(normalized)) throw new HttpError(400, "enter a valid email address");
  if (String(password || "").length < 8) throw new HttpError(400, "password must be at least 8 characters");
  if (await getUserByEmail(store, normalized)) {
    throw new HttpError(409, "an account with this email already exists \u2014 sign in instead");
  }
  const salt = randomHex(32);
  const id8 = "usr_" + randomHex(8);
  await createUser(store, {
    id: id8,
    email: normalized,
    name: String(name || "").trim().slice(0, 60),
    password_hash: await hashPassword(password),
    session_salt: salt,
    plan: "free"
  });
  const key = await createKey(store, id8, "default", access);
  const user = await getUserById(store, id8);
  return {
    user,
    key,
    cookie: userCookie(await signSession({ uid: id8, exp: Date.now() + USER_SESSION_TTL_MS }, salt), secure),
    flashCookie: flashCookie(key.key, secure)
  };
}
__name(signup, "signup");
async function login2(store, email, password, secure = true) {
  const normalized = normalizeEmail(email);
  const user = await getUserByEmail(store, normalized);
  if (!user) {
    await verifyPassword(password, "pbkdf2$12000$00$00");
    throw new HttpError(401, "invalid email or password");
  }
  if (!await verifyPassword(password, user.password_hash)) throw new HttpError(401, "invalid email or password");
  if (user.status !== "active") throw new HttpError(403, "this account is suspended");
  await touchUserLogin(store, user.id);
  return {
    user,
    cookie: userCookie(await signSession({ uid: user.id, exp: Date.now() + USER_SESSION_TTL_MS }, user.session_salt), secure)
  };
}
__name(login2, "login");
async function createKey(store, userId, name, access) {
  const cfg = access || accessSettings(await getSettings(store));
  const keys = await listUserKeys(store, userId);
  const live = keys.filter((k) => !k.revoked).length;
  if (live >= cfg.keys_per_account) {
    throw new HttpError(400, "this account already has " + cfg.keys_per_account + " keys \u2014 revoke one first");
  }
  const issued = await issueApiKey(store, String(name || "key").slice(0, 40) || "key");
  await setKeyOwner(store, issued.id, userId);
  return issued;
}
__name(createKey, "createKey");
async function revokeKey(store, userId, keyId) {
  const keys = await listUserKeys(store, userId);
  if (!keys.some((k) => k.id === keyId)) throw new HttpError(404, "no such key on this account");
  return revokeApiKey(store, keyId);
}
__name(revokeKey, "revokeKey");
async function quotaFor(store, user, access) {
  const cfg = access || accessSettings(await getSettings(store));
  const plan = planOf(user);
  const limits = limitsFor(plan, cfg);
  const used = await accountUsageWindow(store, user.id, limits.window_hours);
  return {
    plan,
    expires_at: user.plan_expires_at || null,
    window_hours: limits.window_hours,
    requests: { used: used.requests, limit: limits.requests_per_window },
    tokens: { used: used.tokens, limit: limits.tokens_per_window },
    max_input_tokens: limits.max_input_tokens,
    max_output_tokens: limits.max_output_tokens,
    oldest_hour: used.oldest || null
  };
}
__name(quotaFor, "quotaFor");
function refillSeconds(quota) {
  if (!quota.oldest_hour) return 60;
  const t = Date.parse(quota.oldest_hour + ":00:00.000Z");
  if (!Number.isFinite(t)) return 60;
  const secs = Math.ceil((t + 36e5 - Date.now()) / 1e3);
  return Math.min(Math.max(secs, 5), quota.window_hours * 3600);
}
__name(refillSeconds, "refillSeconds");
async function enforce(store, user, access, ip) {
  const cfg = access || accessSettings(await getSettings(store));
  if (cfg.burst_rpm) {
    const burst = checkRateLimit("ip:" + (ip || "unknown"), cfg.burst_rpm, 0);
    if (!burst.allowed) {
      const e2 = new HttpError(429, "too many requests from this address (" + cfg.burst_rpm + "/minute) \u2014 retry in " + burst.retryAfter + "s", "rate_limited");
      e2.retryAfter = burst.retryAfter;
      throw e2;
    }
  }
  const quota = await quotaFor(store, user, cfg);
  const spent = [];
  if (quota.requests.limit && quota.requests.used >= quota.requests.limit) {
    spent.push(compact(quota.requests.limit) + " requests");
  }
  if (quota.tokens.limit && quota.tokens.used >= quota.tokens.limit) {
    spent.push(compact(quota.tokens.limit) + " tokens");
  }
  if (!spent.length) return quota;
  const retry = refillSeconds(quota);
  const e = new HttpError(
    429,
    (quota.plan === "pro" ? "usage ceiling reached" : "free plan budget spent") + ": " + spent.join(" and ") + " in the last " + quota.window_hours + " hours. It comes back an hour at a time \u2014 the first hour frees up in " + Math.ceil(retry / 60) + " minute(s). " + (quota.plan === "pro" ? "" : "Upgrade for a bigger allowance, or check where you stand at GET /v1/quota."),
    "quota_exceeded"
  );
  e.retryAfter = retry;
  throw e;
}
__name(enforce, "enforce");
function noteRequestReceived(store, userId) {
  return recordAccountUsage(store, userId, { requests: 1 });
}
__name(noteRequestReceived, "noteRequestReceived");
function noteTokens(store, userId, usage) {
  if (!usage) return Promise.resolve();
  const prompt = usage.prompt_tokens | 0;
  const completion = usage.completion_tokens | 0;
  if (!prompt && !completion) return Promise.resolve();
  return recordAccountUsage(store, userId, { prompt_tokens: prompt, completion_tokens: completion });
}
__name(noteTokens, "noteTokens");
function applyLimits(body, limits, opts = {}) {
  if (!limits || !body) return;
  const maxIn = limits.max_input_tokens | 0;
  const maxOut = limits.max_output_tokens | 0;
  const estimate2 = opts.promptTokens | 0;
  if (maxIn && estimate2 > maxIn) {
    throw new HttpError(400, "this request is about " + compact(estimate2) + " input tokens; the limit on this plan is " + compact(maxIn) + ". Send less context, or ask the operator for a larger plan.", "context_too_large");
  }
  if (!maxOut) return;
  if (opts.surface === "anthropic") {
    const asked2 = Number(body.max_tokens);
    if (!Number.isFinite(asked2) || asked2 <= 0 || asked2 > maxOut) body.max_tokens = maxOut;
    return;
  }
  if (opts.surface === "responses") {
    const asked2 = Number(body.max_output_tokens);
    if (Number.isFinite(asked2) && asked2 > 0) {
      if (asked2 > maxOut) body.max_output_tokens = maxOut;
    } else body.max_output_tokens = maxOut;
    return;
  }
  if (opts.surface === "gemini") {
    if (!body.generationConfig || typeof body.generationConfig !== "object") body.generationConfig = {};
    const asked2 = Number(body.generationConfig.maxOutputTokens);
    if (!Number.isFinite(asked2) || asked2 <= 0 || asked2 > maxOut) body.generationConfig.maxOutputTokens = maxOut;
    return;
  }
  const asked = Number(body.max_completion_tokens != null ? body.max_completion_tokens : body.max_tokens);
  if (Number.isFinite(asked) && asked > 0 && asked <= maxOut) return;
  if (body.max_completion_tokens != null) body.max_completion_tokens = maxOut;
  else body.max_tokens = maxOut;
}
__name(applyLimits, "applyLimits");

// src/billing.js
var API = "https://api.paystack.co";
function paystackConfigured(access) {
  return !!(access && access.paystack_secret);
}
__name(paystackConfigured, "paystackConfigured");
async function startCheckout(store, access, user, origin) {
  if (!paystackConfigured(access)) {
    throw new HttpError(503, "payments are not set up on this gateway yet \u2014 ask the operator for access", "billing_unconfigured");
  }
  const days = access.pro_days | 0;
  const amount = access.pro_price_minor | 0;
  const currency = String(access.pro_currency || "USD").toUpperCase();
  const id8 = "ord_" + randomHex(8);
  const reference = "tmx_" + randomHex(8);
  await insertOrder(store, {
    id: id8,
    user_id: user.id,
    plan: "pro",
    days,
    amount_minor: amount,
    currency,
    provider: "paystack",
    reference,
    status: "pending"
  });
  const callbackUrl = origin + "/billing/callback";
  let json;
  try {
    const res = await fetch(API + "/transaction/initialize", {
      method: "POST",
      headers: { authorization: "Bearer " + access.paystack_secret, "content-type": "application/json" },
      body: JSON.stringify({
        email: user.email,
        amount,
        currency,
        reference,
        callback_url: callbackUrl,
        metadata: { user_id: user.id, order_id: id8, plan: "pro", days }
      })
    });
    json = await res.json().catch(() => ({}));
    if (!res.ok || !json || json.status !== true || !json.data || !json.data.authorization_url) {
      throw new Error(json && json.message || "HTTP " + res.status);
    }
  } catch (err) {
    throw new HttpError(502, "the payment provider could not start the checkout: " + err.message, "billing_error");
  }
  return { url: json.data.authorization_url, reference, orderId: id8, amount, currency, days };
}
__name(startCheckout, "startCheckout");
async function verifyReference(access, reference) {
  const res = await fetch(API + "/transaction/verify/" + encodeURIComponent(reference), {
    headers: { authorization: "Bearer " + access.paystack_secret }
  }).catch((err) => {
    throw new HttpError(502, "could not reach the payment provider: " + err.message, "billing_error");
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json || json.status !== true || !json.data) {
    throw new HttpError(502, "the payment provider did not recognise that reference", "billing_error");
  }
  return json.data;
}
__name(verifyReference, "verifyReference");
async function extendPlan(store, userId, days) {
  const user = await getUserById(store, userId);
  if (!user) throw new HttpError(404, "no such account");
  const current = Date.parse(user.plan_expires_at || "");
  const base = Math.max(Date.now(), Number.isFinite(current) ? current : 0);
  const expires = new Date(base + Math.max(1, days | 0) * 864e5).toISOString();
  await updateUserPlan(store, userId, "pro", expires);
  return expires;
}
__name(extendPlan, "extendPlan");
async function confirmPayment(store, access, reference) {
  if (!paystackConfigured(access)) throw new HttpError(503, "payments are not configured", "billing_unconfigured");
  const data = await verifyReference(access, reference);
  if (String(data.status) !== "success") {
    throw new HttpError(402, "that payment was not completed (" + (data.status || "unknown") + ")", "billing_unpaid");
  }
  const order2 = await getOrderByReference(store, reference);
  if (!order2) throw new HttpError(404, "that payment does not belong to an order here", "billing_unknown_order");
  if (order2.status === "paid") {
    const user = await getUserById(store, order2.user_id);
    return { order: order2, expires_at: user ? user.plan_expires_at : null, already: true };
  }
  const paid = Number(data.amount) || 0;
  if (paid < (order2.amount_minor | 0)) {
    throw new HttpError(402, "the amount paid (" + paid + ") is less than the order (" + order2.amount_minor + ")", "billing_underpaid");
  }
  await markOrderPaid(store, order2.id, reference);
  const expires = await extendPlan(store, order2.user_id, order2.days);
  return { order: order2, expires_at: expires, already: false };
}
__name(confirmPayment, "confirmPayment");
async function hmacSha512Hex(secret, message) {
  const enc2 = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc2.encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc2.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hmacSha512Hex, "hmacSha512Hex");
async function handleWebhook(store, access, rawBody, signature) {
  if (!paystackConfigured(access)) throw new HttpError(503, "payments are not configured", "billing_unconfigured");
  const expected = await hmacSha512Hex(access.paystack_secret, rawBody);
  if (!timingSafeEqual(String(signature || "").toLowerCase(), expected)) {
    throw new HttpError(401, "bad webhook signature", "billing_bad_signature");
  }
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch (_) {
    throw new HttpError(400, "webhook body is not JSON");
  }
  if (!event || event.event !== "charge.success" || !event.data) return { ignored: true };
  const reference = String(event.data.reference || "");
  const order2 = reference ? await getOrderByReference(store, reference) : null;
  if (!order2) return { ignored: true };
  if (order2.status === "paid") return { already: true };
  const paid = Number(event.data.amount) || 0;
  if (paid < (order2.amount_minor | 0)) return { ignored: true };
  await markOrderPaid(store, order2.id, reference);
  await extendPlan(store, order2.user_id, order2.days);
  return { activated: true, user_id: order2.user_id, days: order2.days };
}
__name(handleWebhook, "handleWebhook");

// src/app.js
var VERSION = "0.2.0";
var CODEX_INSTRUCTIONS = `You are Codex, a coding agent running in a terminal-based coding assistant. You are precise, safe, and helpful, and you work directly in the user's workspace.

- Use the tools provided to inspect, edit, and run code. Verify results by running tests or commands rather than assuming they worked.
- Read existing files before editing them, and keep changes minimal and consistent with the surrounding code and naming.
- Never invent tool output, file contents, or command results. If a tool fails, say so plainly and adapt.
- Communicate briefly: state what you are about to do before tool calls, then summarize the outcome when done. Keep the user oriented without narrating every step.
- Ask the user when a requirement is genuinely ambiguous or a choice would be hard to undo; otherwise proceed with sensible defaults.
- Never run destructive commands, expose secrets, or commit credentials. Stop and explain if a requested action could damage data or systems.`;
function createApp({ createStore }) {
  const app2 = new Hono2();
  const CORS = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type, x-api-key, anthropic-version, anthropic-beta, x-goog-api-key, x-tiermux-sticky",
    "access-control-max-age": "86400",
    // So a browser client can read the model that answered and what it cost,
    // rather than only the body.
    "access-control-expose-headers": "x-tiermux-model, x-tiermux-prompt-tokens, x-tiermux-completion-tokens, x-tiermux-cost-usd, x-tiermux-list-cost-usd, x-request-id"
  };
  for (const path of [
    "/v1/*",
    "/v1beta/*",
    "/models",
    "/embeddings",
    "/chat/completions",
    "/messages",
    "/messages/count_tokens",
    "/responses",
    "/quota"
  ]) {
    app2.use(path, async (c, next) => {
      if (c.req.method === "OPTIONS") return c.body(null, 204, CORS);
      await next();
      for (const name in CORS) c.header(name, CORS[name]);
    });
  }
  let catalogReady = null;
  const ensureCatalog = /* @__PURE__ */ __name((store) => {
    if (!catalogReady) {
      catalogReady = (async () => {
        try {
          const settings = await getSettings(store);
          const raw2 = settings.catalog_snapshot;
          if (raw2) {
            const parsed = JSON.parse(raw2);
            if (parsed && typeof parsed === "object") applyKnownSnapshot(parsed.providers || parsed);
          }
        } catch {
        }
      })();
    }
    return catalogReady;
  }, "ensureCatalog");
  setTokenPersister(async (providerId, keyIndex, tokenJson, expiresMs, account) => {
    const store = createStore();
    const rows = await listProviderKeys(store);
    const row = rows.find((r) => r.provider_id === providerId);
    if (!row || keyIndex < 0 || keyIndex >= row.keys.length) return;
    row.keys[keyIndex] = tokenJson;
    const meta = row.meta.map((m) => ({ ...m }));
    meta[keyIndex] = { ...meta[keyIndex], expires_at: new Date(expiresMs).toISOString(), ...account ? { account: String(account).slice(0, 60) } : {} };
    await putProviderKeys(store, providerId, row.keys, meta);
  });
  app2.use("*", async (c, next) => {
    const store = createStore(c.env);
    await migrate(store);
    await warmState(store);
    c.set("store", store);
    await ensureCatalog(store);
    await next();
  });
  app2.on("HEAD", "/api/hello", (c) => c.body(null, 200));
  app2.get("/api/hello", (c) => c.json({ ok: true, service: "tiermux-gateway", version: VERSION }));
  app2.get("/v1/models", async (c) => {
    const store = c.get("store");
    const cfg = await requireConfig(store);
    const settings = await getSettings(store);
    const routable = routableConfig(cfg, settings);
    const index = buildIndex(routable);
    const providerKeys = await loadKeyPools(store);
    const servable = { ...index, all: index.all.filter((c2) => isReachable(c2, providerKeys)) };
    const hide = settings.hide_upstream === "1";
    const data = [];
    data.push({ id: "prism", object: "model", created: 0, owned_by: "tiermux-gateway", display_name: "Prism \u2014 dynamic, gateway picks", description: "One dynamic model: the gateway routes each request to the best model for the task \u2014 small for simple work, strongest for hard work." });
    if (settings.own_models_only !== "1" && !hide) {
      for (const c2 of rankAuto(servable, { providerKeys }, "balanced", { stable: true })) {
        data.push({
          id: c2.model.model_id,
          object: "model",
          created: 0,
          owned_by: hide ? "tiermux-gateway" : c2.provider.provider_id,
          display_name: c2.model.display_name || c2.model.model_id,
          // Non-standard, like display_name above: the catalog's quality band, so
          // a picker can group or badge the list instead of showing 400 names in
          // one flat column. `auto:<band>` asks for one of these directly.
          tier: tierOf(c2.model),
          // The same weights under every service that carries them. The id above
          // pins the answer to ONE service; asking by this name resolves to every
          // service serving that model, so a dead key or an exhausted quota fails
          // over to another one instead of ending the turn.
          model_key: c2.model.key || null,
          // What this model costs and carries, in OpenRouter's shape -- context
          // first, prices as per-token strings, capabilities and modalities the
          // way their /models reports them. A client that already reads
          // OpenRouter (a picker that shows cost, an SDK that filters by
          // context) gets the same answer here instead of a bare id.
          ...catalogFacts(c2.model)
        });
      }
    }
    const fromCodex = Boolean(c.req.query("client_version")) || /codex/i.test(c.req.header("user-agent") || "");
    const models = data.map((m, i) => {
      const entry = {
        slug: m.id,
        display_name: m.display_name || m.id,
        description: m.description || null,
        supported_reasoning_levels: [],
        // Accepted as an alias of `unified_exec`; Codex uses it to decide how
        // the model's shell tool is wired, not whether the model can answer.
        shell_type: "shell_command",
        visibility: "list",
        supported_in_api: true,
        priority: i,
        availability_nux: null,
        upgrade: null,
        support_verbosity: false,
        default_verbosity: null,
        apply_patch_tool_type: null,
        truncation_policy: { mode: "tokens", limit: 1e4 },
        experimental_supported_tools: [],
        // Both are Option<...> without a serde default in the Codex build this
        // serves (0.177.4), so null must still be PRESENT: a missing key is the
        // decode error, not a missing value. Codex reads null as "no override".
        tool_mode: null,
        multi_agent_version: null
      };
      if (m.context_window) entry.context_window = m.context_window;
      if (fromCodex) entry.model_messages = { instructions_template: CODEX_INSTRUCTIONS };
      return entry;
    });
    return c.json({ object: "list", data, models });
  });
  app2.post("/v1/chat/completions", async (c) => {
    const store = c.get("store");
    const apiKey = await authOrThrow(c, store);
    const raw2 = await c.req.text();
    const body = parseJsonOrThrow(raw2);
    const cached = await dedupLookup(apiKey.id, raw2, body.stream);
    if (cached) return c.json(cached.body, cached.status, { "x-tiermux-dedup": "hit" });
    const promptTokens = estimatePromptTokens(body);
    applyAccountLimits(apiKey, body, "openai", promptTokens);
    const { cfg, index, providerKeys, hedge, hide, keyRotation } = await context2(store);
    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel: body.model,
        stream: !!body.stream,
        hasToolHistory: hasOpenAIToolHistory(body.messages),
        sessionKey: sessionKey("openai", body, { apiKeyId: apiKey.id }),
        buildBody: /* @__PURE__ */ __name((modelId) => sanitizeOpenAIBody(body, modelId), "buildBody"),
        chainOnly: cfg.localNames.has(String(body.model || "").trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: hasImageContent(body.messages),
          wantReasoning: !!(body.reasoning_effort || body.reasoning),
          reasoningEffort: String(body.reasoning_effort || body.reasoning && body.reasoning.effort || "").toLowerCase() || null,
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly
        }
      });
    } catch (err) {
      logFailure(c, store, apiKey, body.model, err, { stream: !!body.stream, format: "openai" });
      throw err;
    }
    if (result.kind === "stream") {
      const finalized = finalizeOpenAIStream(result.body, {
        forwardUsage: wantsStreamUsage(body),
        // Every chunk names the model that answered. When this install does not
        // publish which provider serves a name, the name the caller asked for is
        // what it sees here too -- the stream must not disclose it either.
        model: hide ? { from: result.meta.model_id, to: body.model } : null,
        onEnd: /* @__PURE__ */ __name((u) => {
          accountUsage(c, store, apiKey, u);
          logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: "openai", usage: u });
        }, "onEnd")
      });
      return sseResponse(withKeepAlive(finalized, () => sseRaw(": keep-alive\n\n")), servedHeaders(result, void 0, hide));
    }
    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: "openai", usage: result.json.usage });
    if (hide) result.json.model = body.model;
    else if (substituted(result.via)) result.json.model = result.meta.model_id;
    if (!body.stream) await dedupStore(apiKey.id, raw2, 200, result.json);
    return c.json(result.json, 200, servedHeaders(result, result.json.usage, hide));
  });
  app2.post("/v1/messages", async (c) => {
    const store = c.get("store");
    const apiKey = await authOrThrow(c, store);
    const raw2 = await c.req.text();
    const body = parseJsonOrThrow(raw2);
    const cached = await dedupLookup(apiKey.id, raw2, body.stream);
    if (cached) return c.json(cached.body, cached.status, { "x-tiermux-dedup": "hit" });
    const promptTokens = estimateTokens(body);
    applyAccountLimits(apiKey, body, "anthropic", promptTokens);
    const { cfg, index, providerKeys, hedge, hide, keyRotation } = await context2(store);
    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel: body.model,
        stream: !!body.stream,
        hasToolHistory: hasAnthropicToolHistory(body.messages),
        sessionKey: sessionKey("anthropic", body, { apiKeyId: apiKey.id }),
        buildBody: /* @__PURE__ */ __name((modelId) => toOpenAIRequest2(body, modelId), "buildBody"),
        // A native Anthropic upstream (provider.api === 'anthropic') is served
        // from the caller's own body with only the model rewritten: thinking
        // blocks and their signatures, cache_control markers and beta fields
        // reach the upstream exactly as the client sent them. On every other
        // provider this is ignored and buildBody is used.
        nativeBody: /* @__PURE__ */ __name((modelId) => nativeAnthropicBody(body, modelId), "nativeBody"),
        nativeHeaders: {
          "anthropic-version": c.req.header("anthropic-version") || null,
          "anthropic-beta": c.req.header("anthropic-beta") || null
        },
        chainOnly: cfg.localNames.has(String(body.model || "").trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: hasAnthropicImage(body.messages),
          // Only an explicit thinking budget counts. Claude Code sends
          // `thinking: {type: "adaptive"}` on every request, which is a
          // capability hint, not a wish for a slower model.
          wantReasoning: !!(body.thinking && body.thinking.type === "enabled"),
          reasoningEffort: body.thinking && body.thinking.type === "enabled" ? "high" : null,
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly
        }
      });
    } catch (err) {
      logFailure(c, store, apiKey, body.model, err, { stream: !!body.stream, format: "anthropic" });
      throw asAnthropicError(err);
    }
    if (result.kind === "stream") {
      if (result.native === "anthropic") {
        const relayed = tapAnthropicStream(result.body, {
          model: hide ? body.model : substituted(result.via) ? result.meta.model_id : body.model,
          onUsage: /* @__PURE__ */ __name((u) => {
            accountUsage(c, store, apiKey, { prompt_tokens: u.input_tokens, completion_tokens: u.output_tokens });
          }, "onUsage"),
          onEnd: /* @__PURE__ */ __name((u) => logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: "anthropic", usage: u }), "onEnd")
        });
        return sseResponse(withKeepAlive(relayed, () => sseFrame("ping", { type: "ping" })), servedHeaders(result, void 0, hide));
      }
      const translated = translateToAnthropicStream(result.body, {
        // The model the stream announces must be the one that actually ran.
        // Saying "auto" in message_start while the response header names a real
        // model leaves the two disagreeing, and only the header is right.
        requestedModel: hide ? body.model : substituted(result.via) ? result.meta.model_id : body.model,
        onUsage: /* @__PURE__ */ __name((u) => {
          accountUsage(c, store, apiKey, { prompt_tokens: u.input_tokens, completion_tokens: u.output_tokens });
        }, "onUsage"),
        onEnd: /* @__PURE__ */ __name((u) => logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: "anthropic", usage: u }), "onEnd")
      });
      return sseResponse(translated, servedHeaders(result, void 0, hide));
    }
    const answered = hide ? body.model : substituted(result.via) ? result.meta.model_id : body.model;
    if (result.native === "anthropic") {
      const native = result.json;
      const usage = native.usage || {};
      const counted = { prompt_tokens: usage.input_tokens || 0, completion_tokens: usage.output_tokens || 0 };
      native.model = answered;
      accountUsage(c, store, apiKey, counted);
      logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: "anthropic", usage: counted });
      if (!body.stream) await dedupStore(apiKey.id, raw2, 200, native);
      return c.json(native, 200, servedHeaders(result, counted, hide));
    }
    const converted = toAnthropicResponse(result.json, answered);
    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: "anthropic", usage: result.json.usage });
    if (!body.stream) await dedupStore(apiKey.id, raw2, 200, converted);
    return c.json(converted, 200, servedHeaders(result, result.json.usage, hide));
  });
  app2.post("/v1/embeddings", async (c) => {
    const store = c.get("store");
    const apiKey = await authOrThrow(c, store);
    const body = parseJsonOrThrow(await c.req.text());
    if (!body.model) throw new HttpError(400, "model is required", "invalid_request");
    if (body.input == null) throw new HttpError(400, "input is required", "invalid_request");
    const { index, providerKeys, hide } = await context2(store);
    let resolved;
    try {
      resolved = resolve(index, body.model, { providerKeys });
    } catch (err2) {
      logFailure(c, store, apiKey, body.model, err2, { stream: false, format: "embeddings" });
      throw err2;
    }
    if (resolved.via === "auto") throw new HttpError(400, "embeddings need a named model: `auto` cannot pick an embedding space for you", "invalid_request");
    const candidates = resolved.candidates.filter((cand) => cand.provider.api !== "anthropic" && cand.provider.api !== "kiro" && cand.provider.api !== "qoder");
    if (!candidates.length) {
      throw new HttpError(404, 'no service carrying "' + body.model + '" offers embeddings \u2014 Anthropic- and account-shaped services have no embeddings endpoint', "model_not_found");
    }
    const attempts = [];
    const queue = candidates.slice(0, 3).map((cand) => ({ cand, hop: 0 }));
    for (let qi = 0; qi < queue.length; qi++) {
      const { cand, hop } = queue[qi];
      const providerId = cand.provider.provider_id;
      const keys = providerKeys.get(providerId) || [];
      if (!keys.length && !cand.provider.keyless) {
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "no provider key configured" });
        continue;
      }
      const picked = pickKey(providerId, keys, Date.now(), "round_robin", cand.model);
      if (picked.none) {
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "every key for this service is switched off" });
        continue;
      }
      if (hop > 0 && picked.exhausted) {
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "no other key in the pool is ready" });
        continue;
      }
      if (hop === 0 && !claimAttempt(providerId)) {
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: "circuit half-open, another request is probing" });
        continue;
      }
      const modelId = cand.model.model_id;
      const started = Date.now();
      noteRequest(providerId, modelId);
      let res;
      try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 6e4);
        try {
          res = await callUpstream({ baseUrl: cand.provider.base_url, apiKey: picked.value, body: { ...body, model: modelId }, signal: ac.signal, path: "/embeddings" });
        } finally {
          clearTimeout(timer);
        }
      } catch (err2) {
        recordFailure(providerId, picked.index, "transport", err2.message, { modelId });
        attempts.push({ provider_id: providerId, model_id: modelId, key_index: picked.index, reason: "transport: " + err2.message, latency_ms: Date.now() - started });
        continue;
      }
      const kind = classify(res.status);
      if (kind === VERDICT.CALLER) {
        const text = await res.text();
        recordFailure(providerId, picked.index, kind, "HTTP " + res.status, { modelId });
        throw new UpstreamError(res.status, text, res.headers.get("content-type"));
      }
      if (kind !== VERDICT.OK) {
        recordFailure(providerId, picked.index, kind, "HTTP " + res.status, { modelId });
        attempts.push({ provider_id: providerId, model_id: modelId, key_index: picked.index, status: res.status, reason: "HTTP " + res.status, latency_ms: Date.now() - started });
        if (nextKeyHop(kind, cand.provider, keys, hop)) queue.splice(qi + 1, 0, { cand, hop: hop + 1 });
        await discardBody(res);
        continue;
      }
      let json;
      try {
        json = await res.json();
      } catch (_) {
        recordFailure(providerId, picked.index, VERDICT.SERVER, "malformed JSON", { modelId });
        attempts.push({ provider_id: providerId, model_id: modelId, key_index: picked.index, status: 200, reason: "upstream returned malformed JSON", latency_ms: Date.now() - started });
        continue;
      }
      recordSuccess(providerId, picked.index, { modelId, latencyMs: Date.now() - started });
      const result = { via: resolved.via, meta: { provider_id: providerId, model_id: modelId, key_index: picked.index, attempt: attempts.length + 1, latency_ms: Date.now() - started, status: 200 } };
      if (json && json.usage) accountUsage(c, store, apiKey, { prompt_tokens: json.usage.prompt_tokens, completion_tokens: 0 });
      result.meta.model = cand.model;
      logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: "embeddings", usage: json && json.usage ? { prompt_tokens: json.usage.prompt_tokens, completion_tokens: 0 } : null });
      if (hide && json) json.model = body.model;
      else if (substituted(result.via) && json) json.model = modelId;
      return c.json(json, 200, servedHeaders(result, void 0, hide));
    }
    const err = new AllCandidatesFailedError(attempts);
    logFailure(c, store, apiKey, body.model, err, { stream: false, format: "embeddings" });
    throw err;
  });
  app2.post("/v1/messages/count_tokens", async (c) => {
    const store = c.get("store");
    await authOrThrow(c, store, { quota: false });
    const body = parseJsonOrThrow(await c.req.text());
    return c.json({ input_tokens: estimateTokens(body) });
  });
  app2.get("/v1/quota", async (c) => {
    const store = c.get("store");
    const apiKey = await authOrThrow(c, store, { quota: false });
    if (!apiKey.account) {
      return c.json({
        plan: "operator",
        note: "this key was issued by the gateway operator and carries no account quota",
        requests: { used: 0, limit: 0 },
        tokens: { used: 0, limit: 0 }
      });
    }
    const q = await quotaFor(store, apiKey.account.user, apiKey.account.access);
    return c.json({
      plan: q.plan,
      expires_at: q.expires_at,
      window_hours: q.window_hours,
      requests: q.requests,
      tokens: q.tokens,
      max_input_tokens: q.max_input_tokens,
      max_output_tokens: q.max_output_tokens
    });
  });
  app2.post("/v1/responses", async (c) => {
    const store = c.get("store");
    const apiKey = await authOrThrow(c, store);
    const raw2 = await c.req.text();
    const body = parseJsonOrThrow(raw2);
    const cached = await dedupLookup(apiKey.id, raw2, body.stream);
    if (cached) return c.json(cached.body, cached.status, { "x-tiermux-dedup": "hit" });
    const promptTokens = estimatePromptTokens(body);
    applyAccountLimits(apiKey, body, "responses", promptTokens);
    const { cfg, index, providerKeys, hedge, hide, keyRotation } = await context2(store);
    const freeform = freeformToolNames(body.tools);
    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel: body.model,
        stream: !!body.stream,
        hasToolHistory: hasToolHistory(body.input),
        sessionKey: sessionKey("responses", body, { apiKeyId: apiKey.id }),
        buildBody: /* @__PURE__ */ __name((modelId) => toOpenAIRequest(body, modelId), "buildBody"),
        chainOnly: cfg.localNames.has(String(body.model || "").trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: hasImage(body.input),
          wantReasoning: !!(body.reasoning && body.reasoning.effort),
          reasoningEffort: String(body.reasoning && body.reasoning.effort || "").toLowerCase() || null,
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly
        }
      });
    } catch (err) {
      logFailure(c, store, apiKey, body.model, err, { stream: !!body.stream, format: "responses" });
      throw err;
    }
    const answered = hide ? body.model : substituted(result.via) ? result.meta.model_id : body.model;
    if (result.kind === "stream") {
      return sseResponse(translateToResponsesStream(result.body, {
        req: body,
        model: answered,
        freeform,
        onUsage: /* @__PURE__ */ __name((u) => accountUsage(c, store, apiKey, u), "onUsage"),
        onEnd: /* @__PURE__ */ __name((u) => logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: "responses", usage: u }), "onEnd")
      }), servedHeaders(result, void 0, hide));
    }
    const converted = toResponsesResponse(result.json, body, answered, freeform);
    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: "responses", usage: result.json.usage });
    if (!body.stream) await dedupStore(apiKey.id, raw2, 200, converted);
    return c.json(converted, 200, servedHeaders(result, result.json.usage, hide));
  });
  app2.post("/v1beta/models/*", async (c) => {
    const store = c.get("store");
    const rest = c.req.path.slice("/v1beta/models/".length);
    const colon = rest.lastIndexOf(":");
    if (colon < 1) throw new HttpError(404, "expected /v1beta/models/<model>:generateContent", "not_found_error");
    const requestedModel = decodeURIComponent(rest.slice(0, colon));
    const action = rest.slice(colon + 1);
    const apiKey = await authOrThrow(c, store, {
      raw: geminiAuthorized(c, c.req.raw),
      quota: action !== "countTokens"
    });
    const body = parseJsonOrThrow(await c.req.text());
    if (action === "countTokens") {
      return c.json({ totalTokens: estimatePromptTokens({ contents: body.contents, system: body.systemInstruction, tools: body.tools }) });
    }
    if (action !== "generateContent" && action !== "streamGenerateContent") {
      throw new HttpError(404, 'unsupported action "' + action + '" \u2014 use generateContent or streamGenerateContent', "not_found_error");
    }
    const promptTokens = estimatePromptTokens({ contents: body.contents, system: body.systemInstruction, tools: body.tools });
    applyAccountLimits(apiKey, body, "gemini", promptTokens);
    const { cfg, index, providerKeys, hedge, hide, keyRotation } = await context2(store);
    const wantStream = action === "streamGenerateContent" || body.stream === true;
    body.stream = wantStream;
    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel,
        stream: wantStream,
        hasToolHistory: hasToolHistory2(body.contents),
        sessionKey: sessionKey("gemini", body, { apiKeyId: apiKey.id }),
        buildBody: /* @__PURE__ */ __name((modelId) => toOpenAIRequest3(body, modelId), "buildBody"),
        chainOnly: cfg.localNames.has(String(body.model || "").trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: hasImage2(body.contents),
          wantReasoning: false,
          reasoningEffort: (() => {
            const b = body.generationConfig && body.generationConfig.thinkingConfig && body.generationConfig.thinkingConfig.thinkingBudget;
            return b >= 4096 ? "high" : b > 0 ? "medium" : null;
          })(),
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly
        }
      });
    } catch (err) {
      logFailure(c, store, apiKey, requestedModel, err, { stream: wantStream, format: "gemini" });
      throw err;
    }
    const answered = hide ? requestedModel : substituted(result.via) ? result.meta.model_id : requestedModel;
    if (result.kind === "stream") {
      return sseResponse(translateToGeminiStream(result.body, {
        model: answered,
        onUsage: /* @__PURE__ */ __name((u) => accountUsage(c, store, apiKey, u), "onUsage"),
        onEnd: /* @__PURE__ */ __name((u) => logRequest(c, store, apiKey, requestedModel, result.meta, { stream: true, format: "gemini", usage: u }), "onEnd")
      }), servedHeaders(result, void 0, hide));
    }
    const converted = toGeminiResponse(result.json, answered);
    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, requestedModel, result.meta, { stream: false, format: "gemini", usage: result.json.usage });
    return c.json(converted, 200, servedHeaders(result, result.json.usage, hide));
  });
  app2.get("/v1beta/models", async (c) => {
    const store = c.get("store");
    await authOrThrow(c, store, { quota: false, raw: geminiAuthorized(c, c.req.raw) });
    const settings = await getSettings(store);
    const cfg = await requireConfig(store);
    const routable = routableConfig(cfg, settings);
    const index = buildIndex(routable);
    const providerKeys = await loadKeyPools(store);
    const servable = { ...index, all: index.all.filter((x) => isReachable(x, providerKeys)) };
    const hide = settings.hide_upstream === "1";
    const models = [toGeminiModel({ model_id: "prism", display_name: "Prism \u2014 dynamic, gateway picks" }, "Prism \u2014 dynamic, gateway picks")];
    if (!hide) {
      for (const cand of rankAuto(servable, { providerKeys }, "balanced", { stable: true })) {
        models.push(toGeminiModel(cand.model, cand.model.display_name));
      }
    }
    return c.json({ models });
  });
  app2.get("/models", async (c) => {
    if (!/text\/html/i.test(c.req.header("accept") || "")) {
      return app2.fetch(rewrite(c.req.raw, "/v1/models"), c.env, execCtx(c));
    }
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    const [settings, cfg, user, providerKeys] = await Promise.all([
      getSettings(store),
      loadConfig(store).catch(() => null),
      currentUser(store, c.req.raw),
      loadKeyPools(store)
    ]);
    const routable = cfg ? routableConfig(cfg, settings) : { providers: [], aliases: [] };
    const servable = routable.providers.filter((p) => p.keyless || usableKeyCount(p.provider_id, (providerKeys.get(p.provider_id) || []).length) > 0);
    const groups = publicModelGroups(servable);
    c.header("cache-control", "no-store");
    return c.html(modelsPage({
      site: siteInfo(settings, c.req.raw),
      user,
      selling: accessSettings(settings).public_signup === "1",
      groups,
      // Counted the same way the landing counts, so the two pages cannot
      // disagree about how much this gateway serves.
      stats: { providers: servable.length, free: groups.filter((g) => g.free).length },
      ownOnly: settings.own_models_only === "1" || settings.hide_upstream === "1"
    }));
  });
  app2.post("/embeddings", (c) => app2.fetch(rewrite(c.req.raw, "/v1/embeddings"), c.env, execCtx(c)));
  app2.post("/chat/completions", (c) => app2.fetch(rewrite(c.req.raw, "/v1/chat/completions"), c.env, execCtx(c)));
  app2.post("/messages", (c) => app2.fetch(rewrite(c.req.raw, "/v1/messages"), c.env, execCtx(c)));
  app2.post("/messages/count_tokens", (c) => app2.fetch(rewrite(c.req.raw, "/v1/messages/count_tokens"), c.env, execCtx(c)));
  app2.post("/responses", (c) => app2.fetch(rewrite(c.req.raw, "/v1/responses"), c.env, execCtx(c)));
  app2.get("/quota", (c) => app2.fetch(rewrite(c.req.raw, "/v1/quota"), c.env, execCtx(c)));
  app2.get("/", async (c) => {
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    const [settings, cfg, user, providerKeys] = await Promise.all([
      getSettings(store),
      loadConfig(store).catch(() => null),
      currentUser(store, c.req.raw),
      loadKeyPools(store)
    ]);
    return c.html(landingPage({
      site: siteInfo(settings, c.req.raw),
      user,
      access: accessSettings(settings),
      stats: catalogStats(cfg, settings, providerKeys)
    }));
  });
  app2.get("/pricing", async (c) => {
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    const settings = await getSettings(store);
    const access = accessSettings(settings);
    if (access.public_signup !== "1") return c.redirect("/");
    return c.html(pricingPage({
      site: siteInfo(settings, c.req.raw),
      user: await currentUser(store, c.req.raw),
      access,
      paystackOn: paystackConfigured(access)
    }));
  });
  app2.get("/docs", async (c) => {
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    const settings = await getSettings(store);
    return c.html(docsPage({
      site: siteInfo(settings, c.req.raw),
      user: await currentUser(store, c.req.raw),
      access: accessSettings(settings)
    }));
  });
  app2.get("/signup", async (c) => {
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    const settings = await getSettings(store);
    const access = accessSettings(settings);
    if (access.public_signup !== "1") return c.redirect("/");
    return c.html(signupPage({
      site: siteInfo(settings, c.req.raw),
      user: await currentUser(store, c.req.raw),
      access: accessSettings(settings),
      error: c.req.query("error") || ""
    }));
  });
  app2.post("/signup", async (c) => {
    const store = c.get("store");
    const form = await c.req.parseBody();
    try {
      const out = await signup(store, {
        email: form.email,
        password: form.password,
        name: form.name,
        ip: clientIp(c.req.raw)
      }, isSecureRequest(c.req));
      c.header("set-cookie", out.cookie);
      c.header("set-cookie", out.flashCookie, { append: true });
      return c.redirect("/account", 303);
    } catch (err) {
      return c.redirect("/signup?error=" + encodeURIComponent(err.message), 303);
    }
  });
  app2.get("/login", async (c) => {
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    const settings = await getSettings(store);
    return c.html(loginPage2({
      site: siteInfo(settings, c.req.raw),
      user: await currentUser(store, c.req.raw),
      access: accessSettings(settings),
      error: c.req.query("error") || ""
    }));
  });
  app2.post("/login", async (c) => {
    const store = c.get("store");
    const form = await c.req.parseBody();
    try {
      const out = await login2(store, form.email, form.password, isSecureRequest(c.req));
      c.header("set-cookie", out.cookie);
      return c.redirect("/account", 303);
    } catch (err) {
      return c.redirect("/login?error=" + encodeURIComponent(err.message), 303);
    }
  });
  app2.post("/logout", async (c) => {
    c.header("set-cookie", clearUserCookie(isSecureRequest(c.req)));
    return c.redirect("/", 303);
  });
  app2.get("/account", async (c) => {
    const store = c.get("store");
    const user = await currentUser(store, c.req.raw);
    if (!user) return c.redirect("/login");
    const settings = await getSettings(store);
    const access = accessSettings(settings);
    const [quota, keys, orders] = await Promise.all([
      quotaFor(store, user, access),
      listUserKeys(store, user.id),
      listUserOrders(store, user.id)
    ]);
    const flashKey = readFlash(c.req.raw);
    if (flashKey) c.header("set-cookie", clearFlashCookie(isSecureRequest(c.req)));
    return c.html(accountPage({
      site: siteInfo(settings, c.req.raw),
      user,
      quota,
      keys,
      orders,
      flashKey,
      access,
      paystackOn: paystackConfigured(access),
      error: c.req.query("error") || ""
    }));
  });
  app2.post("/account/keys", async (c) => {
    const store = c.get("store");
    const user = await currentUser(store, c.req.raw);
    if (!user) return c.redirect("/login");
    const form = await c.req.parseBody();
    try {
      const issued = await createKey(store, user.id, form.name);
      c.header("set-cookie", flashCookie(issued.key, isSecureRequest(c.req)));
      bump("keys");
      return c.redirect("/account", 303);
    } catch (err) {
      return c.redirect("/account?error=" + encodeURIComponent(err.message), 303);
    }
  });
  app2.post("/account/keys/:id/revoke", async (c) => {
    const store = c.get("store");
    const user = await currentUser(store, c.req.raw);
    if (!user) return c.redirect("/login");
    try {
      await revokeKey(store, user.id, c.req.param("id"));
      bump("keys");
    } catch (err) {
      return c.redirect("/account?error=" + encodeURIComponent(err.message), 303);
    }
    return c.redirect("/account", 303);
  });
  app2.post("/billing/checkout", async (c) => {
    const store = c.get("store");
    const user = await currentUser(store, c.req.raw);
    if (!user) return c.redirect("/login");
    const access = accessSettings(await getSettings(store));
    try {
      const out = await startCheckout(store, access, user, requestOrigin(c.req.raw));
      return c.redirect(out.url, 303);
    } catch (err) {
      return c.redirect("/account?error=" + encodeURIComponent(err.message), 303);
    }
  });
  app2.get("/billing/callback", async (c) => {
    const store = c.get("store");
    if (!await currentUser(store, c.req.raw)) return c.redirect("/login");
    const reference = c.req.query("reference") || c.req.query("trxref") || "";
    if (!reference) return c.redirect("/account?error=" + encodeURIComponent("no payment reference came back"), 303);
    const access = accessSettings(await getSettings(store));
    try {
      await confirmPayment(store, access, reference);
      return c.redirect("/account", 303);
    } catch (err) {
      return c.redirect("/account?error=" + encodeURIComponent(err.message), 303);
    }
  });
  app2.post("/billing/webhook", async (c) => {
    const store = c.get("store");
    const access = accessSettings(await getSettings(store));
    const raw2 = await c.req.text();
    try {
      const out = await handleWebhook(store, access, raw2, c.req.header("x-paystack-signature") || "");
      bump("users");
      return c.json({ ok: true, ...out });
    } catch (err) {
      return c.json({ ok: false, error: err.message }, err.status || 500);
    }
  });
  app2.get("/panel/install", async (c) => {
    const store = c.get("store");
    if (await isInstalled(store)) return c.redirect("/panel/login");
    return c.html(installPage());
  });
  app2.post("/panel/install", async (c) => {
    const store = c.get("store");
    const form = await c.req.parseBody();
    const cookie2 = await install(store, form.username, form.password, isSecureRequest(c.req));
    await setSetting(store, "fallback_alias", INSTALL_FALLBACK_ALIAS);
    await setSetting(store, "hide_upstream", "1");
    c.header("set-cookie", cookie2);
    return c.redirect("/panel", 303);
  });
  app2.get("/panel/login", async (c) => {
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    return c.html(loginPage(c.req.query("error") || ""));
  });
  app2.post("/panel/login", async (c) => {
    const store = c.get("store");
    const form = await c.req.parseBody();
    try {
      c.header("set-cookie", await login(store, form.username, form.password, isSecureRequest(c.req)));
      return c.redirect("/panel", 303);
    } catch (_) {
      return c.redirect("/panel/login?error=1", 303);
    }
  });
  app2.post("/panel/logout", async (c) => {
    c.header("set-cookie", clearSessionCookie(isSecureRequest(c.req)));
    return c.redirect("/panel/login", 303);
  });
  app2.get("/panel", async (c) => {
    const store = c.get("store");
    if (!await isInstalled(store)) return c.redirect("/panel/install");
    if (!await currentAdmin(store, c.req.raw)) return c.redirect("/panel/login");
    return c.html(dashboardPage());
  });
  app2.use("/panel/api/*", async (c, next) => {
    const store = c.get("store");
    const admin = await currentAdmin(store, c.req.raw);
    if (!admin) return c.json({ error: "not signed in" }, 401);
    c.set("admin", admin);
    await next();
  });
  app2.get("/panel/api/state", async (c) => {
    const store = c.get("store");
    const dayAgo = new Date(Date.now() - 24 * 36e5).toISOString();
    const [settings, cfg, keys, providerKeys, stats, usage24h, usagePairs] = await Promise.all([
      getSettings(store),
      loadConfig(store).catch(() => null),
      listApiKeys(store),
      listProviderKeys(store),
      requestStats(store),
      usageSince(store, dayAgo).catch(() => null),
      usageByPair(store, dayAgo).catch(() => [])
    ]);
    const [users, usersTotal, usageByUser, keyCounts] = await Promise.all([
      listUsers(store).catch(() => []),
      countUsers(store).catch(() => 0),
      accountUsageByUser(store, 24).catch(() => []),
      keyCountsByUser(store).catch(() => [])
    ]);
    const usageByUserId = new Map(usageByUser.map((r) => [r.user_id, r]));
    const keysByUserId = new Map(keyCounts.map((r) => [r.user_id, r.n]));
    const access = accessSettings(settings);
    const configured = new Map(providerKeys.map((p) => [p.provider_id, p]));
    const off2 = disabledSet(settings);
    const offModels = disabledModelMap(settings);
    const healthById = new Map(snapshot().map((h) => [h.provider_id, h]));
    const callsById = /* @__PURE__ */ new Map();
    for (const r of stats) {
      if (!r.provider_id) continue;
      callsById.set(r.provider_id, (callsById.get(r.provider_id) || 0) + 1);
    }
    const effective = withCustomProviders(cfg || { providers: [], aliases: [] }, settings);
    const providers2 = effective.providers.map((p) => {
      const entry = configured.get(p.provider_id);
      const h = healthById.get(p.provider_id);
      const dead = offModels.get(p.provider_id);
      const observed = new Map((h ? h.models : []).map((m) => [m.model_id, m]));
      return {
        provider_id: p.provider_id,
        display_name: p.display_name || p.provider_id,
        base_url: p.base_url,
        keyless: !!p.keyless,
        // The wire shape, so the panel can treat account services (kiro,
        // qoder) differently: no Refresh button, account chips on keys.
        api: p.api || "openai",
        // Added by the installer under Services rather than carried by the
        // catalog; the panel offers edit and remove for these only.
        custom: !!p.custom,
        custom_tier: p.custom ? p.tier || "mid" : null,
        enabled: !off2.has(p.provider_id),
        calls: callsById.get(p.provider_id) || 0,
        circuit: h ? h.circuit : null,
        cooldown_until: h ? h.cooldown_until : null,
        last_error: h ? h.last_error : null,
        model_count: p.models.length,
        free_count: p.models.filter((m) => m.free).length,
        // The service's declared per-key ceiling, in the catalog's shape. The
        // panel shows it so "why did this backend stop taking turns" has an
        // answer before a 429 reaches a caller.
        rpm: p.rpm || null,
        rpd: p.rpd || null,
        // Model list is what the Models page renders; kept lean deliberately.
        // `enabled` is the panel's own switch, not catalog truth — model_count
        // and free_count above still count what the catalog carries.
        models: p.models.map((m) => ({
          model_id: m.model_id,
          // The router's normalized identity: the panel groups a chain's
          // chips by it, so differently-spelled copies of one model read as one.
          key: m.key || normalizeModelKey(m.model_id),
          enabled: !dead || !dead.has(m.model_id),
          display_name: m.display_name || m.model_id,
          // The catalog's quality band, so the Models page reads the same way
          // the router does -- the operator sees WHY auto prefers a row.
          tier: tierOf(m),
          // Added or edited here rather than carried by the seed: the row is
          // editable from the panel.
          custom: !!m.custom,
          // Chosen here by one of your own models and carried by nothing else:
          // the row exists because a chain names it, so unticking it last is
          // also what retires it (see the Models tab).
          owned: !!m.owned,
          free: !!m.free,
          tools: !!m.tools,
          vision: !!m.vision,
          reasoning: !!m.reasoning,
          context_window: m.context_window || 0,
          input_price: m.input_price || 0,
          output_price: m.output_price || 0,
          recommended: !!m.recommended,
          rpm: m.rpm || null,
          rpd: m.rpd || null,
          // What this install has seen of the pair: null until observed.
          observed: observed.get(m.model_id) || null
        })),
        // Masked, always — the full value never leaves storage after entry.
        // One object per key, so the panel can name the account, show which one
        // is only parked versus switched off, and offer the switch back.
        keys: keyChips(entry, h),
        key_count: entry ? entry.keys.length : 0
      };
    });
    return c.json({
      version: VERSION,
      admin: c.get("admin"),
      settings: {
        fallback_alias: settings.fallback_alias || "",
        hedge_after_ms: settings.hedge_after_ms || "",
        key_rotation: settings.key_rotation === "least_used" ? "least_used" : "round_robin",
        own_models_only: settings.own_models_only === "1",
        prism_own_only: settings.prism_own_only === "1",
        // A caller sees the name it asked for and nothing about the provider
        // behind it (see servedHeaders).
        hide_upstream: settings.hide_upstream === "1"
      },
      catalog: {
        url: settings.catalog_url || DEFAULT_CATALOG_URL,
        synced_at: settings.catalog_synced_at || null,
        source: settings.catalog_snapshot ? "synced" : "bundled",
        auto_sync_hours: String(settings.catalog_auto_sync_hours || "6").trim().toLowerCase(),
        last_auto_sync: settings.catalog_last_auto_sync || null,
        auto_sync_error: settings.catalog_auto_sync_error || "",
        ...knownCounts()
      },
      config: cfg ? { version: cfg.version, generated_at: cfg.generated_at, fetched_at: cfg.fetched_at, provider_count: cfg.providers.length, model_count: cfg.providers.reduce((n, p) => n + p.models.length, 0), aliases: mergedAliases(cfg, settings) } : null,
      custom_providers: parseCustomProviders(settings).map((p) => ({
        provider_id: p.provider_id,
        display_name: p.display_name,
        base_url: p.base_url,
        keyless: p.keyless,
        tier: p.tier,
        api: p.api || "openai",
        rpm: p.rpm || null,
        rpd: p.rpd || null,
        // Full rows, not bare ids: the Edit form re-saves them on save, so the
        // price and capabilities a listing carried (or the operator edited)
        // survive the round trip instead of falling back to service defaults.
        models: p.models.map((m) => ({
          model_id: m.model_id,
          display_name: m.display_name || m.model_id,
          free: !!m.free,
          tools: !!m.tools,
          vision: !!m.vision,
          reasoning: !!m.reasoning,
          context_window: m.context_window || 0,
          input_price: m.input_price || 0,
          output_price: m.output_price || 0
        })),
        // Listed by the endpoint but left unticked: the Edit form shows them
        // unticked, so one can be taken back without retyping its id.
        declined: p.declined || [],
        tools: p.models.every((m) => m.tools),
        vision: p.models.every((m) => m.vision),
        reasoning: p.models.every((m) => m.reasoning),
        free: p.models.every((m) => m.free),
        context_window: p.models[0] ? p.models[0].context_window : 0
      })),
      custom_limit: MAX_CUSTOM_PROVIDERS,
      custom_model_limit: MAX_CUSTOM_MODELS,
      // Every row the operator added by hand, so the Models page can offer
      // edit and remove without guessing from the `custom` flag alone.
      custom_models: parseCustomModels(settings).map((m) => ({
        provider_id: m.provider_id,
        model_id: m.model_id
      })),
      routes: localRoutes(settings),
      // Pairs switched off inside a mapping: remembered so the panel can offer
      // them back in one click, and absent from the chain the router resolves.
      mapping_off: mappingOff(settings),
      route_strategies: ROUTE_STRATEGIES,
      providers: providers2,
      api_keys: keys,
      // Accounts, newest first. Bounded at 200 rows: the panel shows the most
      // recent and reports the total, because nobody scrolls ten thousand.
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        // What is actually in effect, not what is stored: a lapsed Pro is Free.
        plan: planOf(u),
        stored_plan: u.plan,
        plan_expires_at: u.plan_expires_at,
        status: u.status,
        created_at: u.created_at,
        last_login_at: u.last_login_at,
        keys: keysByUserId.get(u.id) || 0,
        usage: usageByUserId.get(u.id) || { requests: 0, tokens: 0 }
      })),
      users_total: usersTotal,
      access: accessPayload(access),
      site: siteInfo(settings, c.req.raw),
      health: snapshot(),
      metrics: summarize(stats),
      // Tokens and money over the last 24 hours, summed over every row in
      // the window. cost_usd is what the installer's keys were billed at
      // list price; list_usd is the same tokens priced as if nothing had
      // been free. The gap is what the free tier saved.
      usage_24h: usage24h,
      usage_pairs_24h: usagePairs,
      // What the public storefront advertises right now -- the same numbers
      // the landing and /models render, counted from the routable catalog
      // with switched-off services and keyless-only rows excluded. The
      // Overview shows it so the operator sees the site the way a visitor
      // does, live.
      storefront: catalogStats(cfg, settings, providerKeys),
      // Surfaced so Settings can state the actual behaviour instead of the
      // panel and the code drifting into disagreeing about it.
      behavior: {
        max_attempts: MAX_ATTEMPTS,
        max_attempts_auto: MAX_ATTEMPTS_AUTO,
        chain_deadline_seconds: chainDeadlineMs(true) / 1e3,
        chain_deadline_non_stream_seconds: chainDeadlineMs(false) / 1e3,
        fail_threshold: FAIL_THRESHOLD,
        circuit_open_seconds: OPEN_MS / 1e3,
        circuit_open_max_seconds: OPEN_MAX_MS / 1e3,
        probe_seconds: PROBE_MS / 1e3,
        model_open_seconds: MODEL_OPEN_MS / 1e3,
        model_open_max_seconds: MODEL_OPEN_MAX_MS / 1e3,
        sidelined_rechecks_per_run: SIDELINED_RECHECKS_PER_RUN,
        tool_demotion_seconds: TOOL_DEMOTION_MS / 1e3,
        key_cooldown_seconds: KEY_COOLDOWN_MS / 1e3,
        bad_key_park_seconds: BAD_KEY_COOLDOWN_MS / 1e3,
        bad_key_disable_after: BAD_KEY_DISABLE_AFTER,
        bad_key_recheck_hours: RECHECK_BACKOFF_MS.map((ms) => ms / 36e5),
        hedge_default_ms: HEDGE_DEFAULT_MS,
        hedge_min_ms: HEDGE_MIN_MS,
        hedge_max_ms: HEDGE_MAX_MS,
        hedge_factor: HEDGE_FACTOR,
        hedge_after_ms: settings.hedge_after_ms || "",
        hedge_budget_ratio: HEDGE_BUDGET_RATIO,
        hedge_budget_floor: HEDGE_BUDGET_FLOOR,
        hedge_min_headroom: HEDGE_MIN_HEADROOM,
        hot_cache_seconds: HOT_TTL_MS / 1e3,
        dedup_ttl_seconds: 8,
        state_flush_seconds: STATE_FLUSH_MS / 1e3
      }
    });
  });
  app2.post("/panel/api/playground", async (c) => {
    const store = c.get("store");
    const body = await c.req.json().catch(() => ({}));
    const history = [];
    if (Array.isArray(body.messages)) {
      for (const m of body.messages.slice(-40)) {
        const role = m && m.role === "assistant" ? "assistant" : m && m.role === "system" ? "system" : "user";
        const content = String(m && m.content || "").slice(0, 16e3);
        if (content.trim()) history.push({ role, content });
      }
    }
    const prompt = String(body.prompt || "").slice(0, 8e3).trim();
    if (!history.length && !prompt) return c.json({ error: "type something to send" }, 400);
    if (!history.length && prompt) history.push({ role: "user", content: prompt });
    const model = String(body.model || "auto").trim() || "auto";
    const maxTokens = Math.min(4096, Math.max(16, Math.round(Number(body.max_tokens) || 1024)));
    const temperature = body.temperature === void 0 || body.temperature === null || body.temperature === "" ? null : Math.min(2, Math.max(0, Number(body.temperature)));
    const reasoningEffort = ["low", "medium", "high"].includes(String(body.reasoning_effort || "")) ? String(body.reasoning_effort) : null;
    const ctx = await context2(store);
    const started = Date.now();
    const runPlayground = /* @__PURE__ */ __name((stream) => execute({
      index: ctx.index,
      providerKeys: ctx.providerKeys,
      hedge: ctx.hedge,
      keyRotation: ctx.keyRotation,
      requestedModel: model,
      stream,
      hasToolHistory: false,
      // No session affinity: a test must not pin an agent's next turn.
      sessionKey: null,
      buildBody: /* @__PURE__ */ __name((modelId) => sanitizeOpenAIBody({
        model: modelId,
        messages: history,
        max_tokens: maxTokens,
        // The executor streams only when the body says so: without this the
        // upstream answers one JSON blob, which the stream path rightly
        // reads as silence and fails over.
        ...stream ? { stream: true } : {},
        ...temperature === null ? {} : { temperature },
        ...reasoningEffort ? { reasoning_effort: reasoningEffort } : {}
      }, modelId), "buildBody"),
      chainOnly: ctx.cfg.localNames.has(model),
      routeOpts: {
        needTools: false,
        needVision: false,
        wantReasoning: false,
        reasoningEffort,
        // Estimated like the API surfaces, so a Playground test of bare
        // `auto` earns the same band a real request of this size would.
        promptTokens: estimatePromptTokens({ messages: history }),
        fallbackAlias: ctx.cfg.fallbackAlias,
        ownOnly: ctx.cfg.ownOnly
      }
    }), "runPlayground");
    const logPlayground = /* @__PURE__ */ __name((status, meta, usage, err, streamed) => {
      const attempts = err && err.attempts || [];
      const last = attempts[attempts.length - 1] || {};
      const m = meta || {};
      const priced = usage ? priceUsage(usage, m.model) : null;
      defer(c, trimAfter(store, insertRequestLog(store, {
        ts: m.started_at || (/* @__PURE__ */ new Date()).toISOString(),
        api_key_id: null,
        requested_model: model,
        provider_id: m.provider_id || last.provider_id || null,
        model_id: m.model_id || last.model_id || null,
        key_index: m.key_index != null ? m.key_index : last.key_index,
        attempt: m.attempt || attempts.length || 1,
        status,
        latency_ms: m.latency_ms != null ? m.latency_ms : last.latency_ms,
        stream: streamed ? 1 : 0,
        format: "playground",
        profile: m.profile || null,
        prompt_tokens: priced ? priced.prompt_tokens : null,
        completion_tokens: priced ? priced.completion_tokens : null,
        cost_usd: priced ? priced.cost_usd : null,
        list_usd: priced ? priced.list_usd : null,
        fallback_reason: err ? last.reason || err.message || null : null,
        error_code: err && err.code || null,
        client: clientOf(c)
      })));
    }, "logPlayground");
    let result = null;
    try {
      result = await runPlayground(true);
    } catch (_) {
      result = null;
    }
    if (!result) {
      try {
        result = await runPlayground(false);
      } catch (err) {
        logPlayground(err.status || 502, null, null, err);
        return c.json({
          ok: false,
          requested: model,
          error: err.message,
          attempts: (err.attempts || []).map((a) => ({
            provider: a.provider_id,
            model: a.model_id,
            reason: a.reason || "",
            status: a.status || null
          }))
        });
      }
    }
    if (result.kind === "stream") {
      const meta = result.meta || {};
      logPlayground(200, meta, null, null, true);
      const finalized = finalizeOpenAIStream(result.body, { forwardUsage: true, model: null, onEnd: /* @__PURE__ */ __name(() => {
      }, "onEnd") });
      const metaEvent = new TextEncoder().encode("data: " + JSON.stringify({
        playground: { requested: model, model: meta.model_id || null, provider: meta.provider_id || null, attempt: meta.attempt || 1 }
      }) + "\n\n");
      const withMeta = new TransformStream({
        start(controller) {
          controller.enqueue(metaEvent);
        },
        transform(chunk, controller) {
          controller.enqueue(chunk);
        }
      });
      return sseResponse(withKeepAlive(finalized.pipeThrough(withMeta), () => sseRaw(": keep-alive\n\n")), { "content-type": "text/event-stream" });
    }
    try {
      const choice = ((result.json || {}).choices || [])[0] || {};
      const message = choice.message || {};
      let text = message.content;
      if (Array.isArray(text)) text = text.map((p) => typeof p === "string" ? p : p && p.text || "").join("");
      let reasoning = message.reasoning_content || message.reasoning || "";
      if (!reasoning && Array.isArray(message.content)) {
        reasoning = message.content.filter((part) => part && (part.type === "thinking" || part.type === "reasoning")).map((part) => part.thinking || part.reasoning || part.text || "").join("");
      }
      const meta = result.meta || {};
      logPlayground(200, meta, result.json && result.json.usage || null, null);
      return c.json({
        ok: true,
        requested: model,
        model: meta.model_id || null,
        provider: meta.provider_id || null,
        tier: meta.tier || null,
        ms: Date.now() - started,
        // 1 means the first provider answered, 2 that one had to fail first.
        attempt: meta.attempt || 1,
        usage: result.json && result.json.usage || null,
        text: String(text == null ? "" : text),
        ...reasoning ? { reasoning: String(reasoning) } : {}
      });
    } catch (err) {
      logPlayground(err.status || 502, null, null, err);
      return c.json({
        ok: false,
        requested: model,
        error: err.message,
        // Every service that was tried, and why it did not answer: this is what
        // turns "it does not work" into "add a key for ChatAnywhere".
        attempts: (err.attempts || []).map((a) => ({
          provider: a.provider_id,
          model: a.model_id,
          reason: a.reason || "",
          status: a.status || null
        }))
      });
    }
  });
  app2.post("/panel/api/settings", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    if (body.catalog_url !== void 0) {
      const v = String(body.catalog_url || "").trim();
      if (!v) {
        await setSetting(store, "catalog_url", DEFAULT_CATALOG_URL);
      } else {
        let u = null;
        try {
          u = new URL(v);
        } catch {
        }
        if (!u || u.protocol !== "http:" && u.protocol !== "https:") {
          return c.json({ error: "catalog_url must be a valid http(s) URL (blank resets it to the TierMux catalog)" }, 400);
        }
        await setSetting(store, "catalog_url", u.href);
      }
    }
    if (body.catalog_auto_sync_hours !== void 0) {
      const v = String(body.catalog_auto_sync_hours == null ? "" : body.catalog_auto_sync_hours).trim().toLowerCase();
      if (v && v !== "off" && CATALOG_AUTO_INTERVALS_H.indexOf(v) === -1) {
        return c.json({ error: "catalog_auto_sync_hours must be off, 6, 12 or 24" }, 400);
      }
      await setSetting(store, "catalog_auto_sync_hours", v || "off");
    }
    if (typeof body.fallback_alias === "string") {
      await setSetting(store, "fallback_alias", body.fallback_alias.trim());
    }
    if (body.hedge_after_ms !== void 0) {
      const v = String(body.hedge_after_ms == null ? "" : body.hedge_after_ms).trim().toLowerCase();
      const num2 = Number(v);
      if (v !== "" && v !== "0" && v !== "off" && !(Number.isFinite(num2) && num2 >= 250 && num2 <= 6e4)) {
        return c.json({ error: "hedge_after_ms must be empty (adaptive), 0 (off), or 250\u201360000 milliseconds" }, 400);
      }
      await setSetting(store, "hedge_after_ms", v === "off" ? "0" : v);
    }
    if (body.own_models_only !== void 0) {
      await setSetting(
        store,
        "own_models_only",
        body.own_models_only === "1" || body.own_models_only === true ? "1" : "0"
      );
    }
    if (body.prism_own_only !== void 0) {
      await setSetting(
        store,
        "prism_own_only",
        body.prism_own_only === "1" || body.prism_own_only === true ? "1" : "0"
      );
    }
    if (body.key_rotation !== void 0) {
      await setSetting(
        store,
        "key_rotation",
        body.key_rotation === "least_used" ? "least_used" : "round_robin"
      );
    }
    if (body.hide_upstream !== void 0) {
      await setSetting(
        store,
        "hide_upstream",
        body.hide_upstream === "1" || body.hide_upstream === true ? "1" : "0"
      );
    }
    for (const key of [
      "site_name",
      "free_requests_per_day",
      "free_tokens_per_day",
      "burst_rpm",
      "max_input_tokens",
      "max_output_tokens",
      "keys_per_account",
      "pro_price_minor",
      "pro_currency",
      "pro_days",
      "pro_tokens",
      "signups_per_hour"
    ]) {
      if (body[key] === void 0) continue;
      await setSetting(store, key, String(body[key]).trim());
    }
    if (body.public_signup !== void 0) {
      await setSetting(
        store,
        "public_signup",
        body.public_signup === "1" || body.public_signup === true ? "1" : "0"
      );
    }
    if (typeof body.paystack_secret === "string" && body.paystack_secret.trim()) {
      await setSetting(store, "paystack_secret", body.paystack_secret.trim());
    }
    if (body.clear_paystack === true) await setSetting(store, "paystack_secret", "");
    return c.json({ ok: true });
  });
  app2.post("/panel/api/routes", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    const alias = String(body.alias || "").trim();
    const match2 = String(body.match || "").split(",").map((x) => x.trim()).filter(Boolean).join(", ");
    const strategy = isOrdered(body.strategy) ? "ordered" : String(body.strategy || "round_robin");
    if (!alias) return c.json({ error: "alias is required" }, 400);
    if (/\s/.test(alias)) return c.json({ error: "alias must not contain whitespace" }, 400);
    if (!match2) return c.json({ error: "match is required \u2014 a model id, service/model, a wildcard like deepseek/*, or a comma-separated chain of them" }, 400);
    if (!ROUTE_STRATEGIES.includes(strategy)) return c.json({ error: "strategy must be one of " + ROUTE_STRATEGIES.join(", ") }, 400);
    const settings = await getSettings(store);
    const ids = body.ids === "0" || body.ids === false ? "0" : "1";
    const weights = {};
    const rawWeights = body.weights && typeof body.weights === "object" && !Array.isArray(body.weights) ? body.weights : {};
    for (const [pair, w] of Object.entries(rawWeights)) {
      const key = String(pair || "").trim();
      const n = Math.round(Number(w));
      if (!key || !Number.isFinite(n)) continue;
      weights[key] = Math.max(1, Math.min(20, n));
    }
    const routes = localRoutes(settings).filter((r) => r.alias !== alias);
    routes.push({
      alias,
      match: match2,
      strategy,
      ids: ids === "1",
      weights,
      // The prism bands this model belongs to, attached in the editor. Empty
      // is a model prism does not reach for on its own — it still answers to
      // its own name.
      bands: normalizeBands(body.bands),
      title: String(body.title || "").trim(),
      desc: String(body.desc || "").trim(),
      context: Math.max(0, Math.round(Number(body.context) || 0)),
      price_in: Math.max(0, Number(body.price_in) || 0),
      price_out: Math.max(0, Number(body.price_out) || 0),
      // What the model supports, as the operator declares it in the mapping
      // form: true/false when stated, null when left to the catalog models
      // in the chain to describe.
      tools: body.tools === true || body.tools === "1" || body.tools === 1 ? true : body.tools === false || body.tools === "0" || body.tools === 0 ? false : null,
      vision: body.vision === true || body.vision === "1" || body.vision === 1 ? true : body.vision === false || body.vision === "0" || body.vision === 0 ? false : null,
      reasoning: body.reasoning === true || body.reasoning === "1" || body.reasoning === 1 ? true : body.reasoning === false || body.reasoning === "0" || body.reasoning === 0 ? false : null
    });
    await setSetting(store, "routes", JSON.stringify(routes.map((r) => ({
      alias: r.alias,
      match: r.match,
      strategy: r.strategy,
      ids: r.ids ? "1" : "0",
      title: r.title || "",
      desc: r.desc || "",
      context: r.context || 0,
      price_in: r.price_in || 0,
      price_out: r.price_out || 0,
      tools: r.tools === void 0 ? null : r.tools,
      vision: r.vision === void 0 ? null : r.vision,
      reasoning: r.reasoning === void 0 ? null : r.reasoning,
      // Only the pairs the operator gave a number; everything else stays at
      // the even spread it had before weights existed.
      weights: r.weights || {},
      bands: normalizeBands(r.bands)
    }))));
    const onSet = new Set(match2.split(",").map((x) => x.trim()).filter(Boolean));
    const offMap = mappingOff(settings);
    const off2 = (Array.isArray(body.off) ? body.off : []).map((p) => String(p).trim()).filter((p) => p && !onSet.has(p)).slice(0, 200);
    if (off2.length) offMap[alias] = off2;
    else delete offMap[alias];
    for (const name of Object.keys(offMap)) {
      if (!routes.some((r) => r.alias === name)) delete offMap[name];
    }
    await setSetting(store, "mapping_off", JSON.stringify(offMap));
    bump("catalog");
    return c.json({ ok: true, routes, off: off2 });
  });
  app2.delete("/panel/api/routes/:alias", async (c) => {
    const store = c.get("store");
    const alias = decodeURIComponent(c.req.param("alias"));
    const settings = await getSettings(store);
    const routes = localRoutes(settings).filter((r) => r.alias !== alias);
    await setSetting(store, "routes", JSON.stringify(routes.map((r) => ({
      alias: r.alias,
      match: r.match,
      strategy: r.strategy,
      ids: r.ids ? "1" : "0",
      title: r.title || "",
      desc: r.desc || "",
      context: r.ctx || r.context || 0,
      price_in: r.price_in || 0,
      price_out: r.price_out || 0,
      tools: r.tools === void 0 ? null : r.tools,
      vision: r.vision === void 0 ? null : r.vision,
      reasoning: r.reasoning === void 0 ? null : r.reasoning,
      // Only the pairs the operator gave a number; everything else stays at
      // the even spread it had before weights existed.
      weights: r.weights || {},
      bands: normalizeBands(r.bands)
    }))));
    const offMap = mappingOff(settings);
    if (offMap[alias]) {
      delete offMap[alias];
      await setSetting(store, "mapping_off", JSON.stringify(offMap));
    }
    bump("catalog");
    return c.json({ ok: true, routes });
  });
  app2.post("/panel/api/routes/:alias/fetch-model", async (c) => {
    const store = c.get("store");
    const alias = decodeURIComponent(c.req.param("alias"));
    const settings = await getSettings(store);
    const route = localRoutes(settings).find((r) => r.alias === alias);
    if (!route) return c.json({ error: 'No model of yours named "' + alias + '"' }, 404);
    const onSet = new Set(String(route.match || "").split(",").map((p) => p.trim()).filter(Boolean));
    const offPairs = mappingOff(settings)[alias] || [];
    const offSet = new Set(offPairs);
    const baseIds = modelIdsIn(route.match).concat(offPairs.map((p) => {
      const at = p.indexOf("/");
      return at === -1 ? p : p.slice(at + 1);
    }));
    const matches = sameModelPairsFor(baseIds).map((m) => ({
      ...m,
      state: onSet.has(m.pair) ? "on" : offSet.has(m.pair) ? "off" : "new"
    }));
    return c.json({ ok: true, alias, matches });
  });
  app2.post("/panel/api/custom-providers", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    let provider;
    try {
      provider = normalizeCustomProvider(body, true);
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
    const settings = await getSettings(store);
    const existing = parseCustomProviders(settings).filter((p) => p.provider_id !== provider.provider_id);
    if (existing.length >= MAX_CUSTOM_PROVIDERS) return c.json({ error: "at most " + MAX_CUSTOM_PROVIDERS + " custom services" }, 400);
    existing.unshift(provider);
    await setSetting(store, "custom_providers", JSON.stringify(existing.map(storedCustom)));
    const apiKey = String(body.api_key || "").trim();
    if (apiKey && !provider.keyless) {
      const row = (await listProviderKeys(store)).find((r) => r.provider_id === provider.provider_id);
      const pool = row ? row.keys.map((v, i) => ({ v, ...row.meta[i] || {} })) : [];
      if (!pool.some((k) => k.v === apiKey)) pool.push({ v: apiKey, label: String(body.key_label || "").slice(0, 40) });
      await putProviderKeys(store, provider.provider_id, pool);
    }
    bump("catalog");
    bump("providers");
    return c.json({ ok: true, provider_id: provider.provider_id, model_count: provider.models.length });
  });
  app2.delete("/panel/api/custom-providers/:id", async (c) => {
    const store = c.get("store");
    const id8 = decodeURIComponent(c.req.param("id"));
    const settings = await getSettings(store);
    const list = parseCustomProviders(settings);
    const kept = list.filter((p) => p.provider_id !== id8);
    if (kept.length === list.length) return c.json({ error: "no custom service named " + id8 }, 404);
    await setSetting(store, "custom_providers", JSON.stringify(kept.map(storedCustom)));
    await putProviderKeys(store, id8, []);
    const customModels = parseCustomModels(settings);
    const keptModels = customModels.filter((m) => m.provider_id !== id8);
    if (keptModels.length !== customModels.length) {
      await setSetting(store, "custom_models", JSON.stringify(keptModels));
    }
    const off2 = disabledSet(settings);
    if (off2.delete(id8)) await setSetting(store, "disabled_providers", JSON.stringify([...off2]));
    bump("catalog");
    bump("providers");
    return c.json({ ok: true });
  });
  app2.post("/panel/api/models/custom", async (c) => {
    const store = c.get("store");
    const body = await c.req.json().catch(() => ({}));
    const settings = await getSettings(store);
    const cfg = await loadConfig(store).catch(() => null);
    const effective = withCustomProviders(cfg || { providers: [], aliases: [] }, settings);
    let model;
    if (body && body.pick) {
      const provider = effective.providers.find((p) => p.provider_id === String(body.provider_id || "").trim().toLowerCase());
      if (!provider) return c.json({ error: "no service with id " + String(body.provider_id || "") + " \u2014 add the service under Services first" }, 400);
      const wanted = [...new Set([].concat(body.model_ids || body.model_id || []).flatMap(splitModelIds))];
      if (!wanted.length) return c.json({ error: "pick at least one model id" }, 400);
      if (wanted.length > 200) return c.json({ error: "pick at most 200 models at once" }, 400);
      let added = 0;
      const list2 = parseCustomModels(settings);
      const said = body.models && typeof body.models === "object" && !Array.isArray(body.models) ? body.models : {};
      for (const id8 of wanted) {
        if (list2.some((m) => m.provider_id === provider.provider_id && m.model_id === id8)) continue;
        if (list2.length >= MAX_CUSTOM_MODELS) break;
        list2.push({ provider_id: provider.provider_id, ...pickedModelRow(provider, id8, said[id8]) });
        added++;
      }
      if (added) {
        await setSetting(store, "custom_models", JSON.stringify(list2));
        bump("models");
      }
      return c.json({ ok: true, provider_id: provider.provider_id, added, ids: wanted });
    }
    try {
      model = normalizeCustomModel(body, true);
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
    if (!effective.providers.some((p) => p.provider_id === model.provider_id)) {
      return c.json({ error: "no service with id " + model.provider_id + " \u2014 add the service under Services first" }, 400);
    }
    const list = parseCustomModels(settings).filter((m) => !(m.provider_id === model.provider_id && m.model_id === model.model_id));
    if (list.length >= MAX_CUSTOM_MODELS) {
      return c.json({ error: "at most " + MAX_CUSTOM_MODELS + " models added by hand" }, 400);
    }
    const existed = parseCustomModels(settings).some((m) => m.provider_id === model.provider_id && m.model_id === model.model_id);
    list.push(model);
    await setSetting(store, "custom_models", JSON.stringify(list));
    bump("models");
    return c.json({ ok: true, model, is_new: !existed });
  });
  app2.post("/panel/api/models/custom/delete", async (c) => {
    const store = c.get("store");
    const body = await c.req.json().catch(() => ({}));
    const provider = String(body.provider_id || "").trim();
    const model = String(body.model_id || "").trim();
    if (!provider || !model) return c.json({ error: "provider_id and model_id are required" }, 400);
    const settings = await getSettings(store);
    const list = parseCustomModels(settings);
    const kept = list.filter((m) => !(m.provider_id === provider && m.model_id === model));
    if (kept.length === list.length) return c.json({ error: "that model was not added here" }, 404);
    await setSetting(store, "custom_models", JSON.stringify(kept));
    bump("models");
    return c.json({ ok: true });
  });
  app2.post("/panel/api/catalog/sync", async (c) => {
    const store = c.get("store");
    const body = await c.req.json().catch(() => ({}));
    try {
      return c.json(await syncCatalog(store, body.url));
    } catch (err) {
      return c.json({ error: err && err.message ? err.message : String(err) }, err && err.status || 400);
    }
  });
  app2.get("/panel/api/known-providers", (c) => c.json({ ok: true, providers: knownProviders() }));
  app2.get("/panel/api/known-models", (c) => {
    return c.json({ ok: true, models: knownModelRows(String(c.req.query("provider") || "")) });
  });
  app2.post("/panel/api/token-test", async (c) => {
    const body = await c.req.json();
    const up = body.api === "kiro" ? kiro_exports : body.api === "qoder" ? qoder_exports : null;
    if (!up) return c.json({ error: "token-test is for account services (kiro, qoder)" }, 400);
    try {
      const res = await up.refreshAccount(up.parseToken(String(body.token || "")));
      return c.json({
        ok: true,
        account: res.account || "",
        expires_at: new Date(res.expiresMs).toISOString(),
        token: JSON.stringify(res.token)
      });
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
  });
  app2.post("/panel/api/custom-providers/discover", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    if (body.api === "kiro" || body.api === "qoder") {
      return c.json({ error: "account services carry a fixed model set \u2014 the preset already filled it" }, 400);
    }
    let apiKey = String(body.api_key || "").trim();
    if (!apiKey && body.provider_id) {
      const row = (await listProviderKeys(store)).find((r) => r.provider_id === String(body.provider_id));
      apiKey = row ? (row.keys || [])[0] || "" : "";
    }
    try {
      const models = (await discoverModelInfo(body.base_url, apiKey, { api: body.api })).map((info3) => enrichWithKnown(info3, body.known_provider || body.provider_id));
      return c.json({ ok: true, models });
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
  });
  app2.post("/panel/api/custom-providers/:id/refresh", async (c) => {
    const store = c.get("store");
    const id8 = String(c.req.param("id"));
    const settings = await getSettings(store);
    let rows;
    try {
      rows = JSON.parse(settings.custom_providers || "[]");
    } catch (_) {
      rows = [];
    }
    if (!Array.isArray(rows)) rows = [];
    const idx = rows.findIndex((r) => r && r.provider_id === id8);
    if (idx === -1) return c.json({ error: "that service was not added here" }, 404);
    const row = rows[idx];
    if (row.api === "kiro" || row.api === "qoder") {
      const ids = (Array.isArray(row.models) ? row.models : []).map((m) => typeof m === "string" ? m : m.model_id);
      return c.json({ ok: true, models: ids, added: 0, held: 0, fixed: true });
    }
    const pool = (await listProviderKeys(store)).find((r) => r.provider_id === id8);
    const key = pool ? (pool.keys || []).find((v, i) => !((pool.meta || [])[i] || {}).off) || "" : "";
    if (!row.keyless && !key) return c.json({ error: "this service has no usable key yet \u2014 add one first" }, 400);
    let found;
    try {
      found = await discoverModelInfo(row.base_url, row.keyless ? "" : key, { api: row.api });
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
    if (!found.length) return c.json({ error: "the endpoint returned no models" }, 400);
    const kept = /* @__PURE__ */ new Map();
    for (const m of Array.isArray(row.models) ? row.models : splitModelIds(row.models)) {
      const model_id = typeof m === "string" ? m : m && m.model_id;
      if (model_id) kept.set(model_id, m);
    }
    const declined = new Set(normalizeDeclined(row.declined));
    const added = [];
    let held = 0;
    for (const info3 of found) {
      const model_id = info3.model_id;
      if (kept.has(model_id) || declined.has(model_id)) continue;
      if (kept.size >= MAX_CUSTOM_MODELS) {
        held++;
        continue;
      }
      const enriched = enrichWithKnown(info3, row.provider_id);
      kept.set(model_id, { ...enriched, display_name: enriched.display_name || model_id, tier: row.tier || "mid" });
      added.push(model_id);
    }
    row.models = [...kept.values()];
    await setSetting(store, "custom_providers", JSON.stringify(rows));
    bump("providers");
    bump("models");
    return c.json({ ok: true, models: [...kept.keys()], added: added.length, held });
  });
  app2.post("/panel/api/provider-keys", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    if (!body.provider_id) return c.json({ error: "provider_id is required" }, 400);
    const existing = (await listProviderKeys(store)).find((r) => r.provider_id === body.provider_id);
    await putProviderKeys(store, body.provider_id, resolvePool(body.keys || [], existing));
    bump("providers");
    return c.json({ ok: true });
  });
  app2.post("/panel/api/keys", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    const issued = await issueApiKey(store, body.name, { rpm: body.rate_limit_rpm, rpd: body.rate_limit_rpd });
    bump("keys");
    return c.json(issued);
  });
  app2.post("/panel/api/keys/:id/revoke", async (c) => {
    const store = c.get("store");
    const ok = await revokeApiKey(store, c.req.param("id"));
    if (ok) bump("keys");
    return c.json({ ok }, ok ? 200 : 404);
  });
  app2.delete("/panel/api/keys/:id", async (c) => {
    const store = c.get("store");
    const ok = await deleteApiKey(store, c.req.param("id"));
    if (ok) bump("keys");
    return c.json({ ok }, ok ? 200 : 404);
  });
  app2.post("/panel/api/users/:id/plan", async (c) => {
    const store = c.get("store");
    const id8 = c.req.param("id");
    const body = await c.req.json().catch(() => ({}));
    if (!await getUserById(store, id8)) return c.json({ error: "no such user" }, 404);
    const access = accessSettings(await getSettings(store));
    if (String(body.plan || "") === "pro") {
      const days = Math.min(3650, Math.max(1, Number(body.days) || access.pro_days));
      const expires = await extendPlan(store, id8, days);
      await insertOrder(store, {
        id: "ord_grant_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
        user_id: id8,
        plan: "pro",
        days,
        amount_minor: 0,
        currency: access.pro_currency,
        provider: "admin",
        reference: "",
        status: "paid"
      });
      bump("users");
      return c.json({ ok: true, plan: "pro", expires_at: expires, days });
    }
    await updateUserPlan(store, id8, "free", null);
    bump("users");
    return c.json({ ok: true, plan: "free" });
  });
  app2.post("/panel/api/users/:id/status", async (c) => {
    const store = c.get("store");
    const id8 = c.req.param("id");
    const body = await c.req.json().catch(() => ({}));
    if (!await getUserById(store, id8)) return c.json({ error: "no such user" }, 404);
    const status = String(body.status || "") === "blocked" ? "blocked" : "active";
    await updateUserStatus(store, id8, status);
    bump("users");
    return c.json({ ok: true, status });
  });
  app2.post("/panel/api/users/:id/keys", async (c) => {
    const store = c.get("store");
    const id8 = c.req.param("id");
    const body = await c.req.json().catch(() => ({}));
    if (!await getUserById(store, id8)) return c.json({ error: "no such user" }, 404);
    try {
      const issued = await createKey(store, id8, body.name || "operator-issued");
      bump("keys");
      return c.json(issued);
    } catch (err) {
      return c.json({ error: err.message }, err.status || 400);
    }
  });
  app2.post("/panel/api/users/:id/revoke-keys", async (c) => {
    const store = c.get("store");
    let n = 0;
    for (const k of await listUserKeys(store, c.req.param("id"))) {
      if (!k.revoked && await revokeApiKey(store, k.id)) n++;
    }
    bump("keys");
    return c.json({ ok: true, revoked: n });
  });
  app2.post("/panel/api/password", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    const cookie2 = await changePassword(store, body.current_password, body.new_password, isSecureRequest(c.req));
    c.header("set-cookie", cookie2);
    return c.json({ ok: true });
  });
  app2.get("/panel/events", async (c) => {
    const store = c.get("store");
    if (!await currentAdmin(store, c.req.raw)) return c.json({ error: "not signed in" }, 401);
    const stream = new ReadableStream({
      start(controller) {
        const enc2 = new TextEncoder();
        const send2 = /* @__PURE__ */ __name((event, data) => {
          try {
            controller.enqueue(enc2.encode("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"));
          } catch (_) {
            unsubscribe(client);
          }
        }, "send");
        const client = { send: send2 };
        subscribe(client);
        send2("hello", { version: VERSION, at: Date.now() });
        const timer = setInterval(() => {
          try {
            controller.enqueue(enc2.encode(": keep-alive\n\n"));
          } catch (_) {
            clearInterval(timer);
            unsubscribe(client);
          }
        }, 2e4);
        client.stop = () => {
          clearInterval(timer);
          unsubscribe(client);
        };
      },
      cancel() {
      }
    });
    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no"
      }
    });
  });
  app2.post("/panel/api/providers/:id/toggle", async (c) => {
    const store = c.get("store");
    const id8 = c.req.param("id");
    const settings = await getSettings(store);
    const off2 = disabledSet(settings);
    if (off2.has(id8)) off2.delete(id8);
    else off2.add(id8);
    await setSetting(store, "disabled_providers", JSON.stringify([...off2]));
    bump("providers");
    return c.json({ ok: true, enabled: !off2.has(id8) });
  });
  app2.post("/panel/api/models/toggle", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    const provider = String(body.provider || "").trim();
    const model = String(body.model || "").trim();
    if (!provider || !model) return c.json({ error: "provider and model are required" }, 400);
    const settings = await getSettings(store);
    const off2 = disabledModelMap(settings);
    const inner = off2.get(provider) || /* @__PURE__ */ new Set();
    if (inner.has(model)) inner.delete(model);
    else inner.add(model);
    if (inner.size) off2.set(provider, inner);
    else off2.delete(provider);
    await setSetting(store, "disabled_models", JSON.stringify([...off2].flatMap(([p, ms]) => [...ms].map((m) => [p, m]))));
    bump("models");
    return c.json({ ok: true, enabled: !inner.has(model) });
  });
  app2.post("/panel/api/keys/revoke-all", async (c) => {
    const store = c.get("store");
    let n = 0;
    for (const k of await listApiKeys(store)) {
      if (!k.revoked && await revokeApiKey(store, k.id)) n++;
    }
    bump("keys");
    return c.json({ ok: true, revoked: n });
  });
  app2.post("/panel/api/reset-health", async (c) => {
    resetState();
    await clearRoutingState(c.get("store")).catch(() => {
    });
    bump("health");
    return c.json({ ok: true });
  });
  app2.get("/panel/api/export", async (c) => {
    const store = c.get("store");
    const [settings, providerKeys, apiKeys] = await Promise.all([
      getSettings(store),
      listProviderKeys(store),
      exportApiKeys(store)
    ]);
    const body = {
      tiermux_gateway_backup: 1,
      version: VERSION,
      exported_at: (/* @__PURE__ */ new Date()).toISOString(),
      settings: {
        fallback_alias: settings.fallback_alias || "",
        disabled_providers: settings.disabled_providers || "[]",
        disabled_models: settings.disabled_models || "[]",
        routes: settings.routes || "[]",
        custom_providers: settings.custom_providers || "[]",
        custom_models: settings.custom_models || "[]"
      },
      provider_keys: providerKeys.map((p) => ({ provider_id: p.provider_id, keys: p.keys, meta: p.meta })),
      api_keys: apiKeys
    };
    return c.json(body, 200, { "content-disposition": 'attachment; filename="tiermux-gateway-backup.json"', "cache-control": "no-store" });
  });
  app2.post("/panel/api/import", async (c) => {
    const store = c.get("store");
    const body = await c.req.json();
    if (!body || body.tiermux_gateway_backup !== 1) return c.json({ error: "not a TierMux Gateway backup file" }, 400);
    let providers2 = 0, keys = 0, settingsN = 0;
    const st = body.settings || {};
    for (const k of ["fallback_alias", "prism_own_only", "disabled_providers", "disabled_models", "routes", "custom_providers", "custom_models"]) {
      if (typeof st[k] !== "string") continue;
      if (k !== "fallback_alias" && k !== "prism_own_only") {
        try {
          if (!Array.isArray(JSON.parse(st[k]))) continue;
        } catch (_) {
          continue;
        }
      }
      await setSetting(store, k, st[k]);
      settingsN++;
    }
    for (const p of Array.isArray(body.provider_keys) ? body.provider_keys : []) {
      if (!p || typeof p.provider_id !== "string" || !Array.isArray(p.keys)) continue;
      await putProviderKeys(store, p.provider_id, p.keys, p.meta);
      providers2++;
    }
    for (const k of Array.isArray(body.api_keys) ? body.api_keys : []) {
      if (!k || typeof k.id !== "string" || typeof k.key_hash !== "string") continue;
      await importApiKey(store, k);
      keys++;
    }
    bump("catalog");
    bump("providers");
    bump("keys");
    const summary = providers2 + " service key set" + (providers2 === 1 ? "" : "s") + ", " + keys + " API key" + (keys === 1 ? "" : "s") + ", " + settingsN + " setting" + (settingsN === 1 ? "" : "s");
    return c.json({ ok: true, summary });
  });
  app2.get("/panel/api/data", async (c) => {
    const store = c.get("store");
    const tables = [
      "schema_version",
      "config",
      "settings",
      "provider_keys",
      "admin",
      "api_keys",
      "users",
      "key_owners",
      "account_usage",
      "orders",
      "request_log",
      "routing_state",
      "state"
    ];
    const counts = {};
    for (const t of tables) {
      try {
        counts[t] = (await store.first(`SELECT COUNT(*) AS n FROM ${t}`, [])).n | 0;
      } catch (_) {
        counts[t] = null;
      }
    }
    let admin = null;
    try {
      admin = await store.first("SELECT username, created_at FROM admin LIMIT 1", []);
    } catch (_) {
    }
    let fetched = null;
    try {
      fetched = await store.first("SELECT generated_at, fetched_at, version FROM config LIMIT 1", []) || null;
    } catch (_) {
    }
    return c.json({
      ok: true,
      installed: !!admin,
      admin: admin ? { username: admin.username, created_at: admin.created_at } : null,
      config: fetched,
      counts
    });
  });
  app2.get("/panel/api/logs", async (c) => {
    const store = c.get("store");
    const q = c.req.query();
    return c.json({
      entries: await searchRequestLog(store, {
        limit: Number(q.limit) || 100,
        status: q.status === "ok" || q.status === "failed" ? q.status : "",
        format: ["openai", "anthropic", "responses", "embeddings", "gemini"].includes(q.format) ? q.format : "",
        stream: q.stream === "1",
        q: (q.q || "").slice(0, 64)
      })
    });
  });
  app2.get("/panel/api/reports", async (c) => {
    const store = c.get("store");
    const since = new Date(Date.now() - 24 * 36e5).toISOString();
    const [settings, reliability, usage, usagePairs] = await Promise.all([
      getSettings(store),
      reliabilitySince(store, since),
      usageSince(store, since),
      usageByPair(store, since, 50)
    ]);
    const routes = localRoutes(settings);
    const aliases = new Set(routes.map((route) => route.alias));
    const byName = new Map(reliability.requested_models.map((row) => [row.model, row]));
    const empty = {
      requests: 0,
      successes: 0,
      success_rate: null,
      ttft_median_ms: null,
      ttft_samples: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      cost_usd: 0,
      list_usd: 0
    };
    return c.json({
      generated_at: (/* @__PURE__ */ new Date()).toISOString(),
      window_hours: 24,
      overall: reliability.overall,
      models: reliability.requested_models.filter((row) => !aliases.has(row.model)),
      aliases: routes.map((route) => ({
        alias: route.alias,
        match: route.match,
        ...byName.get(route.alias) || empty
      })),
      usage_24h: usage,
      usage_pairs_24h: usagePairs,
      truncated: reliability.truncated,
      retained_request_limit: LOG_KEEP
    });
  });
  app2.onError(async (err, c) => {
    let hide = false;
    try {
      hide = (await getSettings(c.get("store"))).hide_upstream === "1";
    } catch (_) {
    }
    const anthropicSurface = c.req.path.startsWith("/v1/messages");
    const geminiSurface = c.req.path.startsWith("/v1beta/models");
    if (err && err.retryAfter) c.header("retry-after", String(err.retryAfter));
    if (err instanceof UpstreamError) {
      return new Response(err.body, {
        status: err.status,
        headers: { "content-type": err.contentType }
      });
    }
    const status = err.status || 500;
    const verdict = err instanceof AllCandidatesFailedError ? failureVerdict(err.attempts) : null;
    const message = status >= 500 && !(err instanceof AllCandidatesFailedError) ? "internal gateway error" : hide && err instanceof AllCandidatesFailedError ? verdict || "no service could serve this request right now \u2014 try again" : err.message;
    if (err instanceof AllCandidatesFailedError) {
      console.error("[gateway] all candidates failed:", JSON.stringify(err.attempts));
    } else if (status >= 500) {
      console.error("[gateway]", err && err.stack ? err.stack : err);
    }
    if (anthropicSurface) {
      return c.json(anthropicError(status, ERROR_TYPE2[status] || "api_error", message), status);
    }
    if (logFormat(c.req.path) === "responses") {
      return c.json(responsesError(status, message, err.code), status);
    }
    if (geminiSurface) {
      return c.json(geminiError(status, message), status);
    }
    return c.json({ error: { message, type: err.code || "gateway_error", code: err.code || null } }, status);
  });
  app2.notFound((c) => {
    const p = c.req.path;
    let hint = "";
    if (/(^|\/)(chat\/completions|responses|models|messages)$/.test(p)) {
      hint = " \u2014 for OpenAI-compatible clients the base URL ends in /v1; for Claude Code it must NOT (it appends /v1/messages itself)";
    }
    return c.json({
      error: { message: "no such endpoint: " + c.req.method + " " + p + hint, type: "not_found_error" }
    }, 404);
  });
  return app2;
}
__name(createApp, "createApp");
function nativeAnthropicBody(body, modelId) {
  return { ...body, model: modelId };
}
__name(nativeAnthropicBody, "nativeAnthropicBody");
function failureVerdict(attempts) {
  const reasons = (attempts || []).map((a) => String(a && a.reason || ""));
  const any = /* @__PURE__ */ __name((re) => reasons.some((r) => re.test(r)), "any");
  const all = /* @__PURE__ */ __name((re) => reasons.length > 0 && reasons.every((r) => re.test(r)), "all");
  if (!reasons.length) return "";
  if (all(/switched off/)) return "this model maps to services whose keys are all switched off \u2014 the operator has to add or enable a key";
  if (all(/no provider key/) || any(/no provider key/)) return "this model maps to services this gateway has no key for yet \u2014 the operator has to add one";
  if (any(/quota|credit|402|429|rate limit/i)) return "the services behind this model are rate-limited or out of credit right now \u2014 try again later";
  if (any(/transport:|timeout/i)) return "the services behind this model did not answer in time \u2014 try again";
  if (any(/HTTP 5\d\d/)) return "the services behind this model answered with an error \u2014 try again";
  return "";
}
__name(failureVerdict, "failureVerdict");
function execCtx(c) {
  try {
    return c.executionCtx;
  } catch (_) {
    return void 0;
  }
}
__name(execCtx, "execCtx");
function rewrite(request, path) {
  const url = new URL(request.url);
  url.pathname = path;
  return new Request(url, request);
}
__name(rewrite, "rewrite");
var subscribers = /* @__PURE__ */ new Set();
function subscribe(client) {
  subscribers.add(client);
}
__name(subscribe, "subscribe");
function unsubscribe(client) {
  subscribers.delete(client);
}
__name(unsubscribe, "unsubscribe");
function bump(what) {
  for (const client of subscribers) {
    try {
      client.send("changed", { what, at: Date.now() });
    } catch (_) {
      subscribers.delete(client);
    }
  }
}
__name(bump, "bump");
async function authOrThrow(c, store, opts = {}) {
  let key;
  try {
    key = await authenticateApiKey(store, opts.raw || c.req.raw);
  } catch (err) {
    let refused = null;
    try {
      const raw2 = readBearer(opts.raw || c.req.raw);
      if (raw2) {
        refused = await store.first(
          "SELECT id, name, revoked FROM api_keys WHERE key_hash = ? LIMIT 1",
          [await hashApiKey(raw2)]
        );
      }
    } catch (_) {
    }
    defer(c, insertRequestLog(store, {
      api_key_id: refused ? refused.id : null,
      requested_model: null,
      status: err.status || 401,
      attempt: 1,
      format: logFormat(c.req.path),
      error_code: err.code || "auth_failed",
      fallback_reason: refused ? err.message + " (" + (refused.revoked ? 'revoked key "' : 'key "') + refused.name + '")' : err.message,
      client: clientOf(c)
    }).catch(() => {
    }));
    throw err;
  }
  const verdict = checkRateLimit(key.id, key.rate_limit_rpm, key.rate_limit_rpd);
  if (!verdict.allowed) {
    const e = new HttpError(429, `rate limit exceeded for this API key (${verdict.limit} per ${verdict.scope === "rpm" ? "minute" : "day"})`);
    e.retryAfter = verdict.retryAfter;
    throw e;
  }
  const ownerId = await getKeyOwner(store, key.id);
  if (!ownerId) return key;
  const user = await getUserById(store, ownerId);
  if (!user) throw new HttpError(403, "this key belongs to an account that no longer exists", "account_missing");
  if (user.status !== "active") throw new HttpError(403, "this account is suspended", "account_blocked");
  const access = accessSettings(await getSettings(store));
  if (opts.quota !== false) {
    await enforce(store, user, access, clientIp(c.req.raw));
    defer(c, noteRequestReceived(store, user.id).catch(() => {
    }));
  }
  key.user_id = user.id;
  key.account = { user, plan: planOf(user), access };
  return key;
}
__name(authOrThrow, "authOrThrow");
async function context2(store) {
  const cfgP = requireConfig(store);
  const settingsP = getSettings(store);
  const keysP = loadKeyPools(store);
  cfgP.catch(() => {
  });
  settingsP.catch(() => {
  });
  keysP.catch(() => {
  });
  const [cfg, settings, providerKeys] = await Promise.all([cfgP, settingsP, keysP]);
  const routable = routableConfig(cfg, settings);
  const localNames = new Set(localRoutes(settings).map((r) => r.alias));
  return {
    // A fallback saved under the retired dynamic names still means prism:
    // the operator's setting keeps working even though those spellings no
    // longer resolve as client-facing model names.
    cfg: { ...cfg, fallbackAlias: ["auto", "fusion", "dynamic", "default"].includes(String(settings.fallback_alias || "").trim().toLowerCase()) ? "prism" : settings.fallback_alias || "", ownOnly: settings.prism_own_only === "1", localNames },
    index: buildIndex(routable),
    providerKeys,
    // '' means adaptive, '0' off, a number pins the threshold (see hedgeAfterMs).
    hedge: settings.hedge_after_ms || "",
    // How a provider's key pool rotates: round_robin (the pointer's order) or
    // least_used (smallest share of its day first). See keypool.js.
    keyRotation: settings.key_rotation === "least_used" ? "least_used" : "round_robin",
    // Keep the upstream to ourselves: the caller is answered under the name it
    // asked for, with no provider, no real model id and no hop count. An
    // install that never set it behaves exactly as before.
    hide: settings.hide_upstream === "1"
  };
}
__name(context2, "context");
async function loadKeyPools(store) {
  return applyKeyPools(await listProviderKeys(store));
}
__name(loadKeyPools, "loadKeyPools");
var ROUTE_STRATEGIES = ["round_robin", "ordered", "lowest_latency", "quota_aware"];
var ROUTE_BANDS = ["strong", "mid", "small"];
function normalizeBands(input) {
  const wanted = new Set((Array.isArray(input) ? input : []).map((b) => String(b || "").trim().toLowerCase()));
  return ROUTE_BANDS.filter((b) => wanted.has(b));
}
__name(normalizeBands, "normalizeBands");
function storedCustom(p) {
  return {
    provider_id: p.provider_id,
    display_name: p.display_name,
    base_url: p.base_url,
    keyless: p.keyless,
    tier: p.tier,
    // The wire protocol this service speaks: 'openai' (default) or 'anthropic'.
    api: p.api || "openai",
    // The ceiling the operator declared for this endpoint, in the catalog's
    // rpm/rpd shape. What makes a spent service visible to the router at all.
    rpm: p.rpm || null,
    rpd: p.rpd || null,
    models: p.models.map((m) => ({
      model_id: m.model_id,
      display_name: m.display_name,
      tools: m.tools,
      vision: m.vision,
      reasoning: m.reasoning,
      free: m.free,
      context_window: m.context_window,
      input_price: m.input_price,
      output_price: m.output_price,
      tier: m.tags && m.tags[0] || p.tier
    })),
    // Only when there are any, so a backup of a service saved before this
    // field existed comes back byte for byte.
    ...p.declined && p.declined.length ? { declined: p.declined } : {}
  };
}
__name(storedCustom, "storedCustom");
function autoJoinRoutes(settings) {
  let list;
  try {
    list = JSON.parse(settings && settings.routes || "[]");
  } catch (_) {
    return { list: [], joined: [] };
  }
  if (!Array.isArray(list)) return { list: [], joined: [] };
  const offMap = mappingOff(settings);
  const joined = [];
  for (const r of list) {
    if (!r || typeof r.alias !== "string" || typeof r.match !== "string") continue;
    const alias = r.alias.trim();
    const on2 = r.match.split(",").map((p) => p.trim()).filter(Boolean);
    const baseIds = modelIdsIn(r.match);
    if (!alias || !on2.length || !baseIds.length) continue;
    const onSet = new Set(on2);
    const offSet = new Set(offMap[alias] || []);
    const added = sameModelPairsFor(baseIds).map((m) => m.pair).filter((p) => !onSet.has(p) && !offSet.has(p));
    if (!added.length) continue;
    r.match = on2.concat(added).join(", ");
    joined.push({ alias, added });
  }
  return { list, joined };
}
__name(autoJoinRoutes, "autoJoinRoutes");
function mappingOff(settings) {
  let raw2;
  try {
    raw2 = JSON.parse(settings && settings.mapping_off || "{}");
  } catch (_) {
    return {};
  }
  if (!raw2 || typeof raw2 !== "object" || Array.isArray(raw2)) return {};
  const out = {};
  for (const [alias, list] of Object.entries(raw2)) {
    if (!Array.isArray(list)) continue;
    const pairs = list.filter((p) => typeof p === "string" && p.trim()).map((p) => p.trim());
    if (pairs.length) out[alias] = pairs;
  }
  return out;
}
__name(mappingOff, "mappingOff");
function localRoutes(settings) {
  let list;
  try {
    list = JSON.parse(settings.routes || "[]");
  } catch (_) {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list) {
    if (!r || typeof r.alias !== "string" || typeof r.match !== "string") continue;
    const alias = r.alias.trim();
    const match2 = r.match.trim();
    if (!alias || !match2) continue;
    const strategy = isOrdered(r.strategy) ? "ordered" : ROUTE_STRATEGIES.includes(r.strategy) ? r.strategy : "round_robin";
    const ids = r.ids !== "0";
    const meta = {
      title: String(r.title || "").slice(0, 80),
      desc: String(r.desc || "").slice(0, 200),
      ctx: Math.max(0, Math.round(Number(r.context) || 0)),
      price_in: Math.max(0, Number(r.price_in) || 0),
      price_out: Math.max(0, Number(r.price_out) || 0),
      // Declared supports: null when the operator never stated them, so the
      // listing can tell "not declared" from an honest "no".
      tools: r.tools === true || r.tools === "1" ? true : r.tools === false || r.tools === "0" ? false : null,
      vision: r.vision === true || r.vision === "1" ? true : r.vision === false || r.vision === "0" ? false : null,
      reasoning: r.reasoning === true || r.reasoning === "1" ? true : r.reasoning === false || r.reasoning === "0" ? false : null
    };
    const weights = {};
    if (r.weights && typeof r.weights === "object" && !Array.isArray(r.weights)) {
      for (const [pair, w] of Object.entries(r.weights)) {
        const key = String(pair || "").trim();
        if (!key) continue;
        const n = Number(w);
        if (!Number.isFinite(n)) continue;
        weights[key] = Math.max(1, Math.min(20, Math.round(n)));
      }
    }
    out.push({ alias, match: match2, strategy, ids, order_rank: 0, source: "local", weights, bands: normalizeBands(r.bands), ...meta });
  }
  return out;
}
__name(localRoutes, "localRoutes");
function mergedAliases(cfg, settings) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const a of localRoutes(settings).concat(cfg.aliases || [])) {
    if (seen.has(a.alias)) continue;
    seen.add(a.alias);
    out.push(a);
    if (a.source !== "local" || !a.ids) continue;
    for (const id8 of modelIdsIn(a.match)) {
      if (seen.has(id8)) continue;
      seen.add(id8);
      out.push({ alias: id8, match: a.match, strategy: a.strategy, ids: false, order_rank: 0, source: "mapped-id", weights: a.weights, bands: a.bands || [] });
    }
  }
  return out;
}
__name(mergedAliases, "mergedAliases");
function modelIdsIn(match2) {
  const out = [];
  for (const part of String(match2 || "").split(",")) {
    const p = part.trim();
    const at = p.indexOf("/");
    if (at === -1) continue;
    const id8 = p.slice(at + 1).trim();
    if (id8 && out.indexOf(id8) === -1) out.push(id8);
  }
  return out;
}
__name(modelIdsIn, "modelIdsIn");
function publicModelGroups(providers2) {
  const byKey = /* @__PURE__ */ new Map();
  for (const p of providers2) {
    for (const m of p.models) {
      const key = m.key || m.model_id || "";
      if (!key) continue;
      let g = byKey.get(key);
      if (!g) {
        g = {
          key,
          name: m.display_name || m.model_id,
          ids: [],
          providers: 0,
          context: 0,
          free: false,
          tools: false,
          vision: false,
          reasoning: false,
          price_in: 0,
          price_out: 0,
          priced: false
        };
        byKey.set(key, g);
      }
      g.providers += 1;
      if (g.ids.indexOf(m.model_id) === -1) g.ids.push(m.model_id);
      g.context = Math.max(g.context, Number(m.context_window) || 0);
      g.free = g.free || !!m.free;
      g.tools = g.tools || !!m.tools;
      g.vision = g.vision || !!m.vision;
      g.reasoning = g.reasoning || !!m.reasoning;
      if (!m.free) {
        const i = Number(m.input_price) || 0;
        const o = Number(m.output_price) || 0;
        if (!g.priced) {
          g.price_in = i;
          g.price_out = o;
          g.priced = true;
        } else {
          g.price_in = Math.min(g.price_in, i);
          g.price_out = Math.min(g.price_out, o);
        }
      }
    }
  }
  return [...byKey.values()].sort((a, b) => Number(b.free) - Number(a.free) || b.providers - a.providers || a.name.localeCompare(b.name));
}
__name(publicModelGroups, "publicModelGroups");
var INSTALL_FALLBACK_ALIAS = "";
function disabledSet(settings) {
  try {
    const list = JSON.parse(settings.disabled_providers || "[]");
    return new Set(Array.isArray(list) ? list : []);
  } catch (_) {
    return /* @__PURE__ */ new Set();
  }
}
__name(disabledSet, "disabledSet");
function disabledModelMap(settings) {
  const out = /* @__PURE__ */ new Map();
  let list;
  try {
    list = JSON.parse(settings.disabled_models || "[]");
  } catch (_) {
    return out;
  }
  if (!Array.isArray(list)) return out;
  for (const pair of list) {
    if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") continue;
    const inner = out.get(pair[0]) || /* @__PURE__ */ new Set();
    inner.add(pair[1]);
    out.set(pair[0], inner);
  }
  return out;
}
__name(disabledModelMap, "disabledModelMap");
var PER_TOKEN = 1e-6;
function perToken(usdPerMillion) {
  const n = Number(usdPerMillion) || 0;
  return n === 0 ? "0" : String(Number((n * PER_TOKEN).toPrecision(6)));
}
__name(perToken, "perToken");
function catalogFacts(m) {
  const out = {};
  const ctx = m.ctx != null ? m.ctx : m.context_window;
  if (ctx) out.context_length = ctx;
  if (m.input_price != null || m.output_price != null) {
    out.pricing = { prompt: perToken(m.input_price), completion: perToken(m.output_price) };
  }
  if (m.tools != null || m.vision != null || m.reasoning != null) {
    out.capabilities = { tools: !!m.tools, vision: !!m.vision, reasoning: !!m.reasoning };
  }
  if (m.vision) out.architecture = { input_modalities: ["text", "image"], output_modalities: ["text"] };
  return out;
}
__name(catalogFacts, "catalogFacts");
function routableConfig(catalog, settings) {
  const cfg = withCustomProviders(catalog, settings);
  const off2 = disabledSet(settings);
  const offModels = disabledModelMap(settings);
  const aliases = mergedAliases(cfg, settings);
  if (!off2.size && !offModels.size) return { ...cfg, aliases };
  return {
    ...cfg,
    aliases,
    providers: cfg.providers.filter((p) => !off2.has(p.provider_id)).map((p) => {
      const dead = offModels.get(p.provider_id);
      return dead && dead.size ? { ...p, models: p.models.filter((m) => !dead.has(m.model_id)) } : p;
    })
  };
}
__name(routableConfig, "routableConfig");
async function requireConfig(store) {
  const cfg = await loadConfig(store);
  if (!cfg) {
    throw new HttpError(503, "this gateway could not read its catalog from storage \u2014 check Settings in the admin panel", "not_configured");
  }
  return cfg;
}
__name(requireConfig, "requireConfig");
function logFormat(path) {
  if (path.startsWith("/v1beta/models")) return "gemini";
  if (path.startsWith("/v1/messages") || path === "/messages" || path === "/messages/count_tokens") return "anthropic";
  if (path === "/v1/embeddings" || path === "/embeddings") return "embeddings";
  if (path === "/v1/responses" || path === "/responses") return "responses";
  return "openai";
}
__name(logFormat, "logFormat");
function parseJsonOrThrow(text) {
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object") throw new Error("not an object");
    return v;
  } catch (_) {
    throw new HttpError(400, "request body is not valid JSON");
  }
}
__name(parseJsonOrThrow, "parseJsonOrThrow");
function substituted(via) {
  return via === "auto" || via === "fallback:auto" || via.startsWith("alias") || via.startsWith("fallback:");
}
__name(substituted, "substituted");
function servedHeaders(result, usage, hide = false) {
  const priced = usage ? priceUsage(usage, result.meta.model) : null;
  const numbers = priced ? {
    "x-tiermux-prompt-tokens": String(priced.prompt_tokens),
    "x-tiermux-completion-tokens": String(priced.completion_tokens),
    // What this turn cost the installer, and what the same tokens would
    // have cost at the catalog's list price. A free model answers 0 and a
    // non-zero list figure; the difference is the saving.
    "x-tiermux-cost-usd": String(priced.cost_usd),
    "x-tiermux-list-cost-usd": String(priced.list_usd)
  } : {};
  if (hide) return numbers;
  return {
    "x-tiermux-provider": result.meta.provider_id,
    "x-tiermux-model": result.meta.model_id,
    "x-tiermux-route": result.via,
    ...numbers,
    // Which quality band answered. The client asked for `auto` and got a model
    // name back; the band is what says whether that name was a frontier model
    // or the last-resort small one the chain fell through to.
    ...result.meta.tier ? { "x-tiermux-tier": result.meta.tier } : {},
    "x-tiermux-attempt": String(result.meta.attempt),
    // `1` when this turn stayed on the model that already holds the session.
    ...result.meta.sticky ? { "x-tiermux-sticky": "1" } : {},
    // Which auto profile ranked this request, so "why did auto pick that"
    // is answerable from the response alone. Absent for a named model.
    ...result.meta.profile ? { "x-tiermux-profile": result.meta.profile } : {}
  };
}
__name(servedHeaders, "servedHeaders");
function sseResponse(stream, extra) {
  return new Response(stream, {
    headers: {
      ...extra || {},
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      // Stops nginx and friends from buffering the stream into uselessness.
      "x-accel-buffering": "no"
    }
  });
}
__name(sseResponse, "sseResponse");
async function dedupLookup(keyId, rawBody, isStream) {
  if (isStream) return null;
  return getCached(await dedupKey(keyId, rawBody));
}
__name(dedupLookup, "dedupLookup");
async function dedupStore(keyId, rawBody, status, body) {
  putCached(await dedupKey(keyId, rawBody), status, body);
}
__name(dedupStore, "dedupStore");
function asAnthropicError(err) {
  if (err instanceof NoRouteError) {
    const e = new HttpError(404, err.message, err.code);
    return e;
  }
  return err;
}
__name(asAnthropicError, "asAnthropicError");
function accountUsage(c, store, apiKey, usage) {
  if (!usage) return;
  defer(c, recordApiKeyUsage(store, apiKey.id, usage.prompt_tokens || 0, usage.completion_tokens || 0));
  if (apiKey.user_id) defer(c, noteTokens(store, apiKey.user_id, usage).catch(() => {
  }));
  defer(c, maybePruneAccountUsage(store));
}
__name(accountUsage, "accountUsage");
function applyAccountLimits(apiKey, body, surface, promptTokens) {
  if (!apiKey || !apiKey.account) return;
  applyLimits(body, limitsFor(apiKey.account.plan, apiKey.account.access), { surface, promptTokens });
}
__name(applyAccountLimits, "applyAccountLimits");
var STATE_FLUSH_MS = 30 * 1e3;
var lastFlush = 0;
function flushState(c, store) {
  const switched = drainPendingDisables();
  if (!switched.length && (!isDirty() || Date.now() - lastFlush < STATE_FLUSH_MS)) return;
  lastFlush = Date.now();
  defer(c, persistSwitchedOffKeys(store, switched).then(() => saveRoutingState(store, serialize())));
}
__name(flushState, "flushState");
async function persistSwitchedOffKeys(store, switched) {
  if (!switched.length) return;
  const byProvider = /* @__PURE__ */ new Map();
  for (const s of switched) {
    if (!byProvider.has(s.provider_id)) byProvider.set(s.provider_id, []);
    byProvider.get(s.provider_id).push({ index: s.index, off: true, why: s.reason, auto: true, tries: 0, retry_at: nextRecheckAt(0) });
  }
  for (const [providerId, flags] of byProvider) {
    await setKeyFlags(store, providerId, flags).catch(() => {
    });
  }
}
__name(persistSwitchedOffKeys, "persistSwitchedOffKeys");
var CATALOG_SYNC_INTERVAL_MS = 5 * 60 * 1e3;
var CATALOG_AUTO_INTERVALS_H = ["6", "12", "24"];
function isCatalogSyncDue(settings, nowMs = Date.now()) {
  const stored = settings && settings.catalog_auto_sync_hours;
  const raw2 = stored == null ? "6" : String(stored).trim().toLowerCase();
  if (raw2 === "" || raw2 === "off" || raw2 === "0") return false;
  if (CATALOG_AUTO_INTERVALS_H.indexOf(raw2) === -1) return false;
  const hours = Number(raw2);
  if (!Number.isFinite(hours) || hours < 1) return false;
  const last = Date.parse(settings && settings.catalog_last_auto_sync || "");
  if (!Number.isFinite(last)) return true;
  return nowMs - last >= hours * 60 * 60 * 1e3;
}
__name(isCatalogSyncDue, "isCatalogSyncDue");
var CatalogSyncError = class extends Error {
  static {
    __name(this, "CatalogSyncError");
  }
  constructor(message, status) {
    super(message);
    this.status = status;
  }
};
async function syncCatalog(store, rawUrl) {
  const settings = await getSettings(store);
  const chosen = String(rawUrl || settings.catalog_url || DEFAULT_CATALOG_URL).trim();
  let url = null;
  try {
    url = new URL(chosen);
  } catch {
  }
  if (!url || url.protocol !== "http:" && url.protocol !== "https:") {
    throw new CatalogSyncError("Catalog URL must be a valid http(s) URL", 400);
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2e4);
  let res;
  try {
    res = await fetch(url.href, { headers: { accept: "application/json" }, signal: ctl.signal });
  } catch (err) {
    throw new CatalogSyncError("Could not fetch the catalog: " + (err && err.message ? err.message : String(err)), 502);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new CatalogSyncError("Catalog answered HTTP " + res.status, 502);
  let raw2;
  try {
    raw2 = await res.json();
  } catch {
    throw new CatalogSyncError("Catalog did not return JSON", 502);
  }
  const list = raw2 && Array.isArray(raw2.providers) ? raw2.providers : null;
  if (!list) throw new CatalogSyncError("Catalog carried no providers array", 400);
  const built = buildKnownSnapshot(list);
  const providerTotal = Object.keys(built.providers).length;
  if (!providerTotal) {
    throw new CatalogSyncError("Catalog carried no usable providers (every entry needs a base URL and at least one model)", 400);
  }
  const modelTotal = Object.values(built.providers).reduce((n, p) => n + Object.keys(p.models).length, 0);
  const syncedAt = (/* @__PURE__ */ new Date()).toISOString();
  await setSetting(store, "catalog_snapshot", JSON.stringify(built.providers));
  await setSetting(store, "catalog_url", url.href);
  await setSetting(store, "catalog_synced_at", syncedAt);
  applyKnownSnapshot(built.providers);
  const { list: routeList, joined } = autoJoinRoutes(settings);
  if (joined.length) {
    await setSetting(store, "routes", JSON.stringify(routeList));
    bump("catalog");
  }
  return {
    ok: true,
    source: url.href,
    synced_at: syncedAt,
    providers: providerTotal,
    models: modelTotal,
    skipped_disabled: built.skippedDisabled,
    skipped_providers: built.skippedProviders,
    joined
  };
}
__name(syncCatalog, "syncCatalog");
async function runScheduledCatalogSync(store, nowMs = Date.now()) {
  await migrate(store);
  const settings = await getSettings(store);
  if (!isCatalogSyncDue(settings, nowMs)) return { skipped: "not_due" };
  try {
    const result = await syncCatalog(store, settings.catalog_url || DEFAULT_CATALOG_URL);
    const checkedAt = (/* @__PURE__ */ new Date()).toISOString();
    await setSetting(store, "catalog_last_auto_sync", checkedAt);
    await setSetting(store, "catalog_auto_sync_error", "");
    return { ...result, auto: true, checked_at: checkedAt };
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    await setSetting(store, "catalog_last_auto_sync", (/* @__PURE__ */ new Date()).toISOString());
    await setSetting(store, "catalog_auto_sync_error", message.slice(0, 300));
    return { skipped: "failed", error: message };
  }
}
__name(runScheduledCatalogSync, "runScheduledCatalogSync");
var PROBE_INTERVAL_MS = 5 * 60 * 1e3;
async function runProbe(store) {
  await migrate(store);
  await warmState(store);
  await refreshDueTokens(store).catch(() => {
  });
  const results = await probeOpenCircuits(store);
  const benched = await recheckSidelinedPairs(store);
  const rechecked = await recheckSwitchedOffKeys(store);
  if (results.length || benched.length || rechecked.length) await flushRoutingState(store);
  return results.concat(benched, rechecked);
}
__name(runProbe, "runProbe");
async function refreshDueTokens(store) {
  const settings = await getSettings(store);
  const custom = parseCustomProviders(settings).filter((p) => p.api === "kiro" || p.api === "qoder");
  if (!custom.length) return 0;
  const pools = await listProviderKeys(store);
  let refreshed = 0;
  for (const p of custom) {
    const row = pools.find((r) => r.provider_id === p.provider_id);
    if (!row) continue;
    const up = p.api === "kiro" ? kiro_exports : qoder_exports;
    for (let i = 0; i < row.keys.length; i++) {
      const meta = row.meta[i] || {};
      if (meta.off) continue;
      const expires = meta.expires_at ? Date.parse(meta.expires_at) : 0;
      if (expires && expires - Date.now() > 10 * 60 * 1e3) continue;
      try {
        await ensureAccountAccess({ providerId: p.provider_id, keyIndex: i, token: row.keys[i], refresh: /* @__PURE__ */ __name((t) => up.refreshAccount(t), "refresh") });
        refreshed++;
      } catch (_) {
      }
    }
  }
  return refreshed;
}
__name(refreshDueTokens, "refreshDueTokens");
async function flushRoutingState(store) {
  lastFlush = Date.now();
  await persistSwitchedOffKeys(store, drainPendingDisables());
  await saveRoutingState(store, serialize());
}
__name(flushRoutingState, "flushRoutingState");
var warmed = /* @__PURE__ */ new WeakSet();
async function warmState(store) {
  if (warmed.has(store)) return;
  warmed.add(store);
  try {
    hydrate(await loadRoutingState(store));
  } catch (_) {
  }
}
__name(warmState, "warmState");
function clientOf(c) {
  try {
    const header = /* @__PURE__ */ __name((name) => c.req.header(name) || "", "header");
    const forwarded = String(header("x-forwarded-for")).split(",")[0].trim();
    const ip = header("cf-connecting-ip") || forwarded || header("x-real-ip");
    const ua = String(header("user-agent") || "").slice(0, 180);
    const where = c.req.method + " " + new URL(c.req.url).pathname;
    return [ip, where, ua].filter(Boolean).join(" \xB7 ").slice(0, 320) || null;
  } catch (_) {
    return null;
  }
}
__name(clientOf, "clientOf");
function logRequest(c, store, apiKey, requestedModel, meta, extra) {
  flushState(c, store);
  const priced = extra.usage ? priceUsage(extra.usage, meta.model) : null;
  const completion = priced ? priced.completion_tokens : 0;
  let genMs = null;
  let tokPerSec = null;
  if (completion > 0) {
    const startedMs = Date.parse(meta.started_at || "");
    const elapsed = Number.isFinite(startedMs) ? Math.max(0, Date.now() - startedMs) : 0;
    const span = extra.stream ? Math.max(0, elapsed - (meta.latency_ms || 0)) : meta.latency_ms || elapsed || 0;
    if (span > 0) {
      genMs = span;
      tokPerSec = completion / (span / 1e3);
    }
  }
  if (tokPerSec && meta.provider_id && meta.model_id) recordThroughput(meta.provider_id, meta.model_id, tokPerSec);
  defer(c, trimAfter(store, insertRequestLog(store, {
    ts: meta.started_at || null,
    api_key_id: apiKey.id,
    requested_model: requestedModel,
    provider_id: meta.provider_id,
    model_id: meta.model_id,
    key_index: meta.key_index,
    attempt: meta.attempt,
    status: meta.status,
    latency_ms: meta.latency_ms,
    stream: extra.stream,
    format: extra.format,
    profile: meta.profile || null,
    prompt_tokens: priced ? priced.prompt_tokens : null,
    completion_tokens: priced ? priced.completion_tokens : null,
    cost_usd: priced ? priced.cost_usd : null,
    list_usd: priced ? priced.list_usd : null,
    gen_ms: genMs,
    tok_per_sec: tokPerSec,
    client: clientOf(c)
  })));
}
__name(logRequest, "logRequest");
function wantsStreamUsage(body) {
  return !!(body && body.stream_options && body.stream_options.include_usage === true);
}
__name(wantsStreamUsage, "wantsStreamUsage");
function trimAfter(store, write) {
  return Promise.resolve(write).then(() => maybeTrimRequestLog(store)).catch(() => {
  });
}
__name(trimAfter, "trimAfter");
function logFailure(c, store, apiKey, requestedModel, err, extra) {
  flushState(c, store);
  const attempts = err && err.attempts || [];
  const last = attempts[attempts.length - 1] || {};
  defer(c, trimAfter(store, insertRequestLog(store, {
    api_key_id: apiKey && apiKey.id,
    requested_model: requestedModel,
    provider_id: last.provider_id || null,
    model_id: last.model_id || null,
    key_index: last.key_index,
    attempt: attempts.length || 1,
    status: err && err.status ? err.status : last.status || 502,
    latency_ms: last.latency_ms,
    stream: extra.stream,
    format: extra.format,
    fallback_reason: last.reason || null,
    error_code: err && err.code || null,
    client: clientOf(c)
  })));
}
__name(logFailure, "logFailure");
function defer(c, promise) {
  const ctx = execCtx(c);
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(Promise.resolve(promise).catch(() => {
    }));
    return;
  }
  void Promise.resolve(promise).catch(() => {
  });
}
__name(defer, "defer");
function summarize(rows) {
  const now2 = Date.now();
  const HOUR = 36e5;
  const buckets2 = new Array(24).fill(0);
  const failures = new Array(24).fill(0);
  const latencies = [];
  let ok = 0;
  let total = 0;
  for (const r of rows) {
    const t = Date.parse(r.ts);
    if (!Number.isFinite(t)) continue;
    const age = now2 - t;
    if (age < 0 || age > 24 * HOUR) continue;
    const slot2 = 23 - Math.floor(age / HOUR);
    if (slot2 < 0 || slot2 > 23) continue;
    total++;
    buckets2[slot2]++;
    const good = r.status >= 200 && r.status < 300;
    if (good) ok++;
    else failures[slot2]++;
    if (r.latency_ms != null) latencies.push(r.latency_ms);
  }
  latencies.sort((a, b) => a - b);
  const pct = /* @__PURE__ */ __name((p) => latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] : 0, "pct");
  return {
    total_24h: total,
    success_rate: total ? Math.round(ok / total * 100) : null,
    buckets: buckets2,
    failures,
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99)
  };
}
__name(summarize, "summarize");
var MASK_PREFIX = "\u2022";
function maskKey(key) {
  const s = String(key || "");
  return s.length <= 4 ? MASK_PREFIX.repeat(4) : MASK_PREFIX.repeat(8) + s.slice(-4);
}
__name(maskKey, "maskKey");
function keyChips(entry, health) {
  if (!entry) return [];
  const seen = new Map((health && health.keys || []).map((k) => [k.key_index, k]));
  const meta = entry.meta || [];
  const nowMs = Date.now();
  return entry.keys.map((value, i) => {
    const m = meta[i] || {};
    const k = seen.get(i);
    return {
      index: i,
      masked: maskKey(value),
      label: m.label || "",
      // Account services: the login identity and the session expiry, so the
      // chip reads "the account" rather than a masked blob.
      account: m.account || "",
      expires_at: m.expires_at || null,
      off: !!m.off,
      why: m.why || "",
      // Switched off by the gateway rather than the installer: it is asked
      // again on its own at `retry_at`, and comes back on its own if accepted.
      auto: !!m.auto,
      retry_at: m.retry_at || null,
      tries: m.tries | 0,
      parked_until: k && k.cooldown_until && Date.parse(k.cooldown_until) > nowMs ? k.cooldown_until : null,
      rejected: !!(k && k.dead_count)
    };
  });
}
__name(keyChips, "keyChips");
function resolvePool(incoming, stored) {
  const pool = (stored && stored.keys || []).slice();
  const meta = (stored && stored.meta || []).slice().map((m) => ({ ...m }));
  const out = [];
  for (const raw2 of incoming || []) {
    const entry = typeof raw2 === "string" ? { value: raw2 } : raw2 || {};
    const value = String(entry.value || "").trim();
    if (!value) continue;
    if (value[0] !== MASK_PREFIX) {
      out.push({ v: value, label: entry.label, off: !!entry.off, ...entry.account ? { account: entry.account } : {} });
      continue;
    }
    const tail = value.slice(-4);
    const at = pool.findIndex((k) => String(k).slice(-4) === tail);
    if (at === -1) continue;
    const [value_] = pool.splice(at, 1);
    const [meta_] = meta.splice(at, 1);
    let off2 = !!(meta_ && meta_.off);
    if (entry.off === true) off2 = true;
    else if (entry.enable === true) off2 = false;
    const auto = off2 && entry.off !== true && !!(meta_ && meta_.auto);
    out.push({
      v: value_,
      label: entry.label === void 0 ? meta_ && meta_.label || "" : entry.label,
      off: off2,
      why: meta_ && meta_.why || "",
      auto,
      retry_at: auto ? meta_ && meta_.retry_at || "" : "",
      tries: auto ? (meta_ && meta_.tries) | 0 : 0,
      // The rotation's identity and expiry survive a masked round-trip.
      account: meta_ && meta_.account || "",
      expires_at: meta_ && meta_.expires_at || ""
    });
  }
  return out;
}
__name(resolvePool, "resolvePool");
function hasImageContent(messages) {
  for (const m of messages || []) {
    if (!Array.isArray(m.content)) continue;
    for (const b of m.content) if (b && b.type === "image_url") return true;
  }
  return false;
}
__name(hasImageContent, "hasImageContent");
function hasAnthropicImage(messages) {
  for (const m of messages || []) {
    if (typeof m.content === "string") continue;
    for (const b of m.content) if (b && b.type === "image") return true;
  }
  return false;
}
__name(hasAnthropicImage, "hasAnthropicImage");
function hasOpenAIToolHistory(messages) {
  for (const m of messages || []) {
    if (m.role === "tool") return true;
    if (Array.isArray(m.tool_calls) && m.tool_calls.length) return true;
  }
  return false;
}
__name(hasOpenAIToolHistory, "hasOpenAIToolHistory");
function hasAnthropicToolHistory(messages) {
  for (const m of messages || []) {
    if (typeof m.content === "string") continue;
    for (const b of m.content || []) {
      if (b && (b.type === "tool_use" || b.type === "tool_result")) return true;
    }
  }
  return false;
}
__name(hasAnthropicToolHistory, "hasAnthropicToolHistory");
function estimatePromptTokens(body) {
  const parts = { messages: body.messages, input: body.input, instructions: body.instructions, system: body.system, tools: body.tools };
  let chars = 0;
  try {
    chars = JSON.stringify(parts).length;
  } catch (_) {
    return 0;
  }
  return Math.max(1, Math.ceil(chars / 4));
}
__name(estimatePromptTokens, "estimatePromptTokens");
function estimateTokens(body) {
  let chars = flattenSystem(body.system).length;
  for (const m of body.messages || []) {
    if (typeof m.content === "string") chars += m.content.length;
    else for (const b of m.content || []) {
      if (b && b.type === "text") chars += (b.text || "").length;
      else if (b && b.type === "tool_result") chars += JSON.stringify(b.content || "").length;
      else if (b && b.type === "tool_use") chars += JSON.stringify(b.input || {}).length;
    }
  }
  for (const t of body.tools || []) chars += JSON.stringify(t).length;
  return Math.max(1, Math.ceil(chars / 4));
}
__name(estimateTokens, "estimateTokens");
function requestOrigin(request) {
  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return "";
  }
  const proto = request.headers.get("x-forwarded-proto");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const scheme = proto ? proto.split(",")[0].trim() : url.protocol.replace(":", "");
  return scheme + "://" + (host || url.host);
}
__name(requestOrigin, "requestOrigin");
function siteInfo(settings, request) {
  return {
    name: String(settings.site_name || "TierMux Gateway").slice(0, 48),
    origin: requestOrigin(request)
  };
}
__name(siteInfo, "siteInfo");
function catalogStats(cfg, settings, providerKeys) {
  const effective = withCustomProviders(cfg || { providers: [], aliases: [] }, settings);
  const off2 = disabledSet(settings);
  const offModels = disabledModelMap(settings);
  const poolOf = /* @__PURE__ */ __name((id8) => {
    if (!providerKeys) return [];
    if (typeof providerKeys.get === "function") return providerKeys.get(id8) || [];
    const row = providerKeys.find((r) => r.provider_id === id8);
    return row && row.keys || [];
  }, "poolOf");
  const servable = effective.providers.filter((p) => !off2.has(p.provider_id) && (p.keyless || usableKeyCount(p.provider_id, poolOf(p.provider_id).length) > 0)).map((p) => {
    const dead = offModels.get(p.provider_id);
    return dead && dead.size ? { ...p, models: p.models.filter((m) => !dead.has(m.model_id)) } : p;
  }).filter((p) => p.models.length > 0);
  const groups = publicModelGroups(servable);
  const first = servable[0] && servable[0].models[0];
  return {
    providers: servable.length,
    models: groups.length,
    free: groups.filter((g) => g.free).length,
    example: first ? servable[0].provider_id + "/" + first.model_id : ""
  };
}
__name(catalogStats, "catalogStats");
function accessPayload(a) {
  const { paystack_secret, ...rest } = a;
  return { ...rest, paystack_configured: !!paystack_secret };
}
__name(accessPayload, "accessPayload");
function clientIp(request) {
  const h = request.headers;
  const cf = h.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return String(h.get("x-real-ip") || "unknown").trim();
}
__name(clientIp, "clientIp");
function geminiAuthorized(c, request) {
  const direct = (c.req.header("x-goog-api-key") || c.req.query("key") || "").trim();
  if (!direct) return request;
  const headers = new Headers(request.headers);
  headers.set("authorization", "Bearer " + direct);
  return new Request(request.url, { method: request.method, headers });
}
__name(geminiAuthorized, "geminiAuthorized");

// worker-entry.js
var stores = /* @__PURE__ */ new WeakMap();
function storeFor(env3) {
  if (!env3 || !env3.GW_DB) {
    throw new Error("the GW_DB D1 binding is missing \u2014 check wrangler.jsonc");
  }
  let store = stores.get(env3.GW_DB);
  if (!store) {
    store = createD1Store(env3.GW_DB);
    stores.set(env3.GW_DB, store);
  }
  return store;
}
__name(storeFor, "storeFor");
var app = createApp({ createStore: storeFor });
var worker_entry_default = {
  fetch: app.fetch,
  // The cron in wrangler.jsonc. Probes providers whose circuit is due to be
  // re-tried so a recovery is learned without spending a user's request,
  // flushes routing state -- an isolate that only ever served cron would
  // otherwise never write what it learned -- and checks whether the catalog
  // reference is due for its own, less frequent refresh.
  scheduled: /* @__PURE__ */ __name((event, env3, ctx) => {
    ctx.waitUntil(runProbe(storeFor(env3)).catch(() => {
    }));
    ctx.waitUntil(runScheduledCatalogSync(storeFor(env3)).catch(() => {
    }));
  }, "scheduled")
};
export {
  worker_entry_default as default
};
//# sourceMappingURL=worker-entry.js.map
