'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  AlertTriangle,
  Battery,
  Check,
  CheckCircle2,
  Copy,
  CornerDownLeft,
  Cpu,
  Eye,
  Globe,
  Languages,
  Layers,
  LayoutGrid,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RectangleHorizontal,
  RefreshCw,
  Search,
  Smartphone,
  Square,
  Sun,
  Tablet,
  Terminal,
  Trash2,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  auditSimulatedScreenRtlThemeA11y,
  buildFlutterSimulation,
  DebugSessionStatus,
  FlutterDebugFrame,
  FlutterDebugLog,
  FlutterNetworkCall,
  ParsedDartWidgetNode,
  parseSimulatorCliCommand,
  SIMULATED_DEVICES,
  SIMULATED_THEME_SEEDS,
  SimulatedAppState,
  SimulatedDeviceId,
  SimulatedTextDirection,
  SimulatedThemeMode,
  SimulatedThemeSeedId,
  WidgetTreeNode,
} from '@/lib/flutter-simulator';
import { useI18n } from '@/lib/i18n';

interface FlutterDeviceSimulatorProps {
  dartCode: string;
  pubspecYaml: string;
  quickFixCount: number;
  onApplyQuickFixes?: () => void;
  layout?: 'compact' | 'expanded';
}

interface SimCartItem {
  id: string;
  title: string;
  price: number;
  qty: number;
}

interface SimOrder {
  id: string;
  customer: string;
  total: string;
  status: 'Active' | 'Archived';
}

type DevToolsTab = 'console' | 'inspector' | 'network' | 'timeline' | 'a11y_lab';

const SEED_THEME_CLASSES: Record<
  SimulatedThemeSeedId,
  {
    btnBg: string;
    btnText: string;
    badgeBg: string;
    dotBg: string;
    borderTint: string;
  }
> = {
  momken_sky: {
    btnBg: 'bg-sky-700 hover:bg-sky-800',
    btnText: 'text-sky-700 dark:text-sky-300',
    badgeBg: 'border-sky-600/25 bg-sky-600/10 text-sky-800 dark:text-sky-200',
    dotBg: 'bg-sky-600',
    borderTint: 'border-sky-600',
  },
  emerald_fintech: {
    btnBg: 'bg-emerald-700 hover:bg-emerald-800',
    btnText: 'text-emerald-700 dark:text-emerald-300',
    badgeBg: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-800 dark:text-emerald-200',
    dotBg: 'bg-emerald-600',
    borderTint: 'border-emerald-600',
  },
  desert_sand: {
    btnBg: 'bg-amber-700 hover:bg-amber-800',
    btnText: 'text-amber-700 dark:text-amber-300',
    badgeBg: 'border-amber-600/25 bg-amber-600/10 text-amber-900 dark:text-amber-200',
    dotBg: 'bg-amber-600',
    borderTint: 'border-amber-600',
  },
  crimson_alert: {
    btnBg: 'bg-rose-700 hover:bg-rose-800',
    btnText: 'text-rose-700 dark:text-rose-300',
    badgeBg: 'border-rose-600/25 bg-rose-600/10 text-rose-800 dark:text-rose-200',
    dotBg: 'bg-rose-600',
    borderTint: 'border-rose-600',
  },
};

const INITIAL_CART: SimCartItem[] = [
  { id: 'c1', title: 'Artisan Matcha Tin', price: 28, qty: 1 },
  { id: 'c2', title: 'Pour-Over Ceramic Dripper', price: 42, qty: 1 },
  { id: 'c3', title: 'Thermal Travel Tumbler', price: 34, qty: 2 },
];

const INITIAL_ORDERS: SimOrder[] = [
  { id: 'ORD-904', customer: 'Layla Mansour', total: '$142.00', status: 'Active' },
  { id: 'ORD-903', customer: 'Omar Al-Harbi', total: '$89.50', status: 'Active' },
  { id: 'ORD-902', customer: 'Nadia Karim', total: '$210.00', status: 'Archived' },
];

function getLogTimestamp(): string {
  const d = new Date();
  return `${d.getHours().toString().padStart(2, '0')}:${d
    .getMinutes()
    .toString()
    .padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}.${d
    .getMilliseconds()
    .toString()
    .padStart(3, '0')}`;
}

interface AstWidgetRendererProps {
  node: ParsedDartWidgetNode;
  subSurfaceBg: string;
  mutedText: string;
  astTextStates: Record<string, string>;
  astBoolStates: Record<string, boolean>;
  inspectModeEnabled: boolean;
  debugPaintEnabled: boolean;
  inspectedWidgetHover: string | null;
  onSetInspectedHover: (name: string | null) => void;
  onInspectNode: (widgetName: string, nodeId: string) => void;
  onSetAstText: (id: string, value: string) => void;
  onSetAstBool: (id: string, value: boolean) => void;
  onPushLog: (msg: string, level: 'stdout' | 'info' | 'warn' | 'error', tag?: string) => void;
  onShowToast: (msg: string) => void;
}

function AstWidgetRenderer({
  node,
  subSurfaceBg,
  mutedText,
  astTextStates,
  astBoolStates,
  inspectModeEnabled,
  debugPaintEnabled,
  inspectedWidgetHover,
  onSetInspectedHover,
  onInspectNode,
  onSetAstText,
  onSetAstBool,
  onPushLog,
  onShowToast,
}: AstWidgetRendererProps) {
  const sharedProps = {
    subSurfaceBg,
    mutedText,
    astTextStates,
    astBoolStates,
    inspectModeEnabled,
    debugPaintEnabled,
    inspectedWidgetHover,
    onSetInspectedHover,
    onInspectNode,
    onSetAstText,
    onSetAstBool,
    onPushLog,
    onShowToast,
  };

  let content: React.ReactNode = null;
  switch (node.type) {
    case 'Scaffold':
      content = (
        <div className="flex h-full flex-col justify-between gap-2.5 overflow-y-auto p-3">
          <div className="space-y-2.5">
            {node.children
              .filter((c) => c.type !== 'AppBar' && c.type !== 'FloatingActionButton')
              .map((child) => (
                <AstWidgetRenderer key={child.id} node={child} {...sharedProps} />
              ))}
          </div>
          {node.children
            .filter((c) => c.type === 'FloatingActionButton')
            .map((fab) => (
              <div key={fab.id} className="flex justify-end pt-1">
                <AstWidgetRenderer node={fab} {...sharedProps} />
              </div>
            ))}
        </div>
      );
      break;
    case 'AppBar':
      content = null;
      break;
    case 'Column':
    case 'Padding':
    case 'Center':
      content = (
        <div
          className={`space-y-2.5 ${
            node.type === 'Center' ? 'flex flex-col items-center justify-center text-center' : ''
          }`}
        >
          {node.children.map((child) => (
            <AstWidgetRenderer key={child.id} node={child} {...sharedProps} />
          ))}
        </div>
      );
      break;
    case 'Row':
      content = (
        <div className="flex flex-wrap items-center gap-2">
          {node.children.map((child) => (
            <div key={child.id} className="min-w-0 flex-1">
              <AstWidgetRenderer node={child} {...sharedProps} />
            </div>
          ))}
        </div>
      );
      break;
    case 'Container':
    case 'Card':
      content = (
        <div
          className={`rounded-lg border p-2.5 ${
            node.type === 'Card' ? 'shadow-xs' : ''
          } ${subSurfaceBg}`}
        >
          {node.children.length > 0 ? (
            <div className="space-y-1.5">
              {node.children.map((child) => (
                <AstWidgetRenderer key={child.id} node={child} {...sharedProps} />
              ))}
            </div>
          ) : (
            <div className={`font-mono text-[11px] ${mutedText}`}>Container</div>
          )}
        </div>
      );
      break;
    case 'ListView': {
      const count = Math.min(4, node.itemCount ?? 3);
      const tpl = node.children[0];
      content = (
        <div className="space-y-1.5">
          {Array.from({ length: count }).map((_, idx) => (
            <div key={`${node.id}-row-${idx}`} className={`rounded-lg border p-2 ${subSurfaceBg}`}>
              {tpl ? (
                <AstWidgetRenderer node={tpl} {...sharedProps} />
              ) : (
                <span className="text-xs">Item #{idx + 1}</span>
              )}
            </div>
          ))}
        </div>
      );
      break;
    }
    case 'ListTile': {
      const trailingChild = node.children.find((c) => c.type === 'Switch' || c.type === 'Checkbox');
      content = (
        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="min-w-0">
            <div className="truncate font-semibold">{node.text ?? 'ListTile'}</div>
            {node.secondaryText && (
              <div className={`truncate text-[11px] ${mutedText}`}>{node.secondaryText}</div>
            )}
          </div>
          {trailingChild && <AstWidgetRenderer node={trailingChild} {...sharedProps} />}
        </div>
      );
      break;
    }
    case 'Text':
      content = <div className="break-words text-xs font-medium">{node.text ?? 'Text'}</div>;
      break;
    case 'TextField': {
      const val = astTextStates[node.id] ?? '';
      content = (
        <input
          type="text"
          value={val}
          onChange={(e) => onSetAstText(node.id, e.target.value)}
          placeholder={node.text ?? 'Enter text...'}
          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-sky-600 focus:outline-none ${subSurfaceBg}`}
        />
      );
      break;
    }
    case 'Switch': {
      const checked = astBoolStates[node.id] ?? node.initialBool ?? true;
      content = (
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => {
            const next = !checked;
            onSetAstBool(node.id, next);
            onPushLog(`Switch toggled -> ${next}`, 'info', 'AST');
          }}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
            checked ? 'bg-sky-700' : 'bg-slate-300'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              checked ? 'translate-x-4.5' : 'translate-x-1'
            }`}
          />
        </button>
      );
      break;
    }
    case 'Checkbox': {
      const checked = astBoolStates[node.id] ?? node.initialBool ?? false;
      content = (
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => {
            onSetAstBool(node.id, e.target.checked);
            onPushLog(`Checkbox -> ${e.target.checked}`, 'info', 'AST');
          }}
          className="h-4 w-4 rounded border-slate-300 text-sky-700"
        />
      );
      break;
    }
    case 'Icon':
      content = (
        <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] text-sky-700">
          Icon({node.iconName ?? 'star'})
        </span>
      );
      break;
    case 'FloatingActionButton':
      content = (
        <button
          type="button"
          onClick={() => {
            onPushLog('FloatingActionButton.onPressed()', 'info', 'AST');
            onShowToast('FAB pressed');
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-700 text-sm font-bold text-white shadow hover:bg-sky-800"
        >
          +
        </button>
      );
      break;
    case 'ElevatedButton':
    case 'FilledButton':
    case 'OutlinedButton':
    case 'TextButton': {
      const label = node.text ?? 'Action';
      const btnClass =
        node.type === 'OutlinedButton'
          ? 'border border-sky-700 text-sky-700 hover:bg-sky-50'
          : node.type === 'TextButton'
            ? 'text-sky-700 hover:bg-sky-50'
            : 'bg-sky-700 text-white hover:bg-sky-800';
      content = (
        <button
          type="button"
          onClick={() => {
            onPushLog(`${node.type}(L${node.line}).onPressed -> "${label}"`, 'info', 'AST');
            onShowToast(`Tapped "${label}"`);
          }}
          className={`w-full rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${btnClass}`}
        >
          {label}
        </button>
      );
      break;
    }
    default:
      content = null;
  }

  if (content === null) return null;
  if (!inspectModeEnabled && !debugPaintEnabled) return <>{content}</>;

  const widgetName = `${node.type} (L${node.line})`;
  const isHovered = inspectedWidgetHover === widgetName;
  return (
    <div
      onMouseEnter={() => onSetInspectedHover(widgetName)}
      onMouseLeave={() => onSetInspectedHover(null)}
      onClick={(e) => {
        if (inspectModeEnabled) {
          e.stopPropagation();
          onInspectNode(widgetName, node.id);
        }
      }}
      className={`relative transition-all ${
        debugPaintEnabled ? 'border border-sky-400 bg-sky-400/5' : ''
      } ${
        inspectModeEnabled
          ? 'cursor-crosshair hover:outline hover:outline-2 hover:outline-sky-500'
          : ''
      }`}
    >
      {inspectModeEnabled && isHovered && (
        <span className="pointer-events-none absolute -top-3.5 left-1 z-30 rounded bg-sky-900 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white shadow">
          {widgetName}
        </span>
      )}
      {content}
    </div>
  );
}

export default function FlutterDeviceSimulator({
  dartCode,
  pubspecYaml,
  quickFixCount,
  onApplyQuickFixes,
  layout = 'compact',
}: FlutterDeviceSimulatorProps) {
  const { locale, t } = useI18n();

  // Device & Display Controls
  const [deviceId, setDeviceId] = useState<SimulatedDeviceId>('iphone-16-pro');
  const [themeMode, setThemeMode] = useState<SimulatedThemeMode>('light');
  const [textDirection, setTextDirection] = useState<SimulatedTextDirection>('ltr');
  const [themeSeedId, setThemeSeedId] = useState<SimulatedThemeSeedId>('momken_sky');
  const [simViewMode, setSimViewMode] = useState<'single' | 'matrix'>('single');
  const [appState, setAppState] = useState<SimulatedAppState>('data');
  const [textScale, setTextScale] = useState<1 | 1.3 | 1.6>(1);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [reloadNonce, setReloadNonce] = useState(0);

  // Debugger & DevTools State
  const [debugStatus, setDebugStatus] = useState<DebugSessionStatus>('running');
  const [activeDevToolsTab, setActiveDevToolsTab] = useState<DevToolsTab>('console');
  const [debugPaintEnabled, setDebugPaintEnabled] = useState(false);
  const [inspectModeEnabled, setInspectModeEnabled] = useState(false);
  const [slowAnimationsEnabled, setSlowAnimationsEnabled] = useState(false);
  const [showPerfOverlay] = useState(true);
  const [showSemanticsOverlay, setShowSemanticsOverlay] = useState(false);
  const [selectedWidgetNodeId, setSelectedWidgetNodeId] = useState<string>('node-root');
  const [inspectedWidgetHover, setInspectedWidgetHover] = useState<string | null>(null);

  // Monotonic sequence refs for pure IDs
  const logSeqRef = useRef(100);
  const reqSeqRef = useRef(10);

  // Interactive CLI Input in Debug Console
  const [cliInput, setCliInput] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'stdout' | 'info' | 'warn' | 'error'>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [copiedLogId, setCopiedLogId] = useState(false);

  // Network Profiler selected request
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>('req-1');

  // Interactive simulated Flutter screen states
  const [cartItems, setCartItems] = useState<SimCartItem[]>(INITIAL_CART);
  const [notesInput, setNotesInput] = useState('Leave package at reception');
  const [checkoutDone, setCheckoutDone] = useState(false);

  const [orders, setOrders] = useState<SimOrder[]>(INITIAL_ORDERS);
  const [orderFilter, setOrderFilter] = useState<'All' | 'Active' | 'Archived'>('All');

  const [authEmail, setAuthEmail] = useState('engineer@momken.dev');
  const [authPassword, setAuthPassword] = useState('••••••••••••');
  const [authPhase, setAuthPhase] = useState<'idle' | 'loading' | 'authenticated'>('idle');
  const [droppableBlockedTaps, setDroppableBlockedTaps] = useState(0);

  const [deviceSnackbar, setDeviceSnackbar] = useState<string | null>(null);
  const [previewRenderMode, setPreviewRenderMode] = useState<'auto' | 'ast'>('auto');
  const [astBoolStates, setAstBoolStates] = useState<Record<string, boolean>>({});
  const [astTextStates, setAstTextStates] = useState<Record<string, string>>({});
  const consoleBottomRef = useRef<HTMLDivElement | null>(null);

  const activeDevice =
    SIMULATED_DEVICES.find((d) => d.id === deviceId) ?? SIMULATED_DEVICES[0];

  const simulation = useMemo(
    () => buildFlutterSimulation(dartCode, pubspecYaml, activeDevice),
    [dartCode, pubspecYaml, activeDevice]
  );

  const rtlThemeA11yReport = useMemo(
    () =>
      auditSimulatedScreenRtlThemeA11y({
        dartCode,
        themeMode,
        direction: textDirection,
        fontScale: textScale,
        themeSeedId,
      }),
    [dartCode, themeMode, textDirection, textScale, themeSeedId]
  );

  const activeSeedClasses = SEED_THEME_CLASSES[themeSeedId];

  // Dynamic log stream starting with realistic launch logs
  const [debugLogs, setDebugLogs] = useState<FlutterDebugLog[]>(simulation.initialLogs);
  const [networkCalls, setNetworkCalls] = useState<FlutterNetworkCall[]>(simulation.networkCalls);
  const [frameTimeline, setFrameTimeline] = useState<FlutterDebugFrame[]>(simulation.recentFrames);

  // Adjust state during render if device or screen changes per React docs
  const [prevSyncKey, setPrevSyncKey] = useState(() => `${deviceId}-${simulation.screenName}`);
  const currentSyncKey = `${deviceId}-${simulation.screenName}`;
  if (prevSyncKey !== currentSyncKey) {
    setPrevSyncKey(currentSyncKey);
    setDebugLogs(simulation.initialLogs);
    setNetworkCalls(simulation.networkCalls);
    setFrameTimeline(simulation.recentFrames);
  }

  const pushLog = useCallback(
    (
      message: string,
      level: 'stdout' | 'info' | 'warn' | 'error' = 'info',
      tag?: string
    ) => {
      logSeqRef.current += 1;
      const newLog: FlutterDebugLog = {
        id: `log-${logSeqRef.current}`,
        timestamp: getLogTimestamp(),
        level,
        tag,
        message,
      };
      setDebugLogs((prev) => [...prev, newLog]);
    },
    []
  );

  const showToast = useCallback((msg: string) => {
    setDeviceSnackbar(msg);
    setTimeout(() => {
      setDeviceSnackbar((current) => (current === msg ? null : current));
    }, 2400);
  }, []);

  // Debug Toolbar Handlers
  const handleStartDebugging = useCallback(() => {
    setDebugStatus('launching');
    pushLog(
      `flutter run -d ${activeDevice.id} --debug --target=lib/main.dart`,
      'stdout'
    );
    pushLog('Connecting to Dart VM Service on ws://127.0.0.1:5858/ws...', 'info', 'vm');
    setTimeout(() => {
      setDebugStatus('running');
      pushLog(
        `Debug session active on ${activeDevice.label} (Impeller 120Hz pipeline ready)`,
        'info',
        'engine'
      );
      showToast(`Flutter Debugger attached (${activeDevice.targetHz}Hz)`);
    }, 450);
  }, [activeDevice.id, activeDevice.label, activeDevice.targetHz, pushLog, showToast]);

  const handlePauseDebugging = useCallback(() => {
    setDebugStatus('paused');
    pushLog(
      `Debugger paused at breakpoint: ${simulation.screenName}.build()`,
      'warn',
      'debugger'
    );
    showToast('Paused at breakpoint (F5 to continue)');
  }, [pushLog, showToast, simulation.screenName]);

  const handleResumeDebugging = useCallback(() => {
    setDebugStatus('running');
    pushLog('Debugger resumed execution', 'info', 'debugger');
    showToast('Resumed execution');
  }, [pushLog, showToast]);

  const handleStopDebugging = useCallback(() => {
    setDebugStatus('stopped');
    pushLog('Debugger detached from Dart VM Service. Session terminated.', 'stdout');
    showToast('Debug session stopped');
  }, [pushLog, showToast]);

  const handleHotReload = useCallback(() => {
    if (debugStatus === 'stopped') {
      showToast('Debugger stopped. Click "Run Debug" to start.');
      return;
    }
    setReloadNonce((n) => n + 1);
    setCheckoutDone(false);
    const elapsed = 28;
    pushLog(
      `Performing hot reload... Reloaded 1 of 42 libraries in ${elapsed}ms.`,
      'stdout'
    );
    pushLog(`Widget tree rebuilt (${simulation.performance.estimatedFrameMs}ms frame estimate)`, 'info', 'rebuild');
    showToast(`⚡ Hot Reload completed in ${elapsed}ms`);
  }, [debugStatus, pushLog, showToast, simulation.performance.estimatedFrameMs]);

  const handleHotRestart = useCallback(() => {
    if (debugStatus === 'stopped') {
      showToast('Debugger stopped. Click "Run Debug" to start.');
      return;
    }
    setReloadNonce((n) => n + 1);
    setAppState('data');
    setCartItems(INITIAL_CART);
    setCheckoutDone(false);
    setOrders(INITIAL_ORDERS);
    setOrderFilter('All');
    setAuthPhase('idle');
    setDroppableBlockedTaps(0);
    setDeviceSnackbar(null);
    pushLog('Performing hot restart... Application restarted in 380ms.', 'stdout');
    pushLog('State trees reinitialized (main() re-executed cleanly).', 'info', 'restart');
    showToast('🔄 Hot Restart completed');
  }, [debugStatus, pushLog, showToast]);

  // Keyboard Shortcuts for Flutter Debugging (F5, r, R)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 'F5' && !e.shiftKey) {
        e.preventDefault();
        if (debugStatus === 'stopped') {
          handleStartDebugging();
        } else if (debugStatus === 'paused') {
          handleResumeDebugging();
        }
      } else if (e.key === 'F5' && e.shiftKey) {
        e.preventDefault();
        handleStopDebugging();
      } else if (e.key === 'r' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault();
        handleHotReload();
      } else if (e.key === 'R' && e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleHotRestart();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    debugStatus,
    handleHotReload,
    handleHotRestart,
    handleResumeDebugging,
    handleStartDebugging,
    handleStopDebugging,
  ]);

  const handleStepOver = () => {
    pushLog('Debugger step over -> line advanced', 'info', 'debugger');
    showToast('Stepped over instruction');
  };

  const handleCliSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliInput.trim()) return;
    const cmd = cliInput.trim();
    pushLog(`> ${cmd}`, 'stdout');
    setCliInput('');

    const parsed = parseSimulatorCliCommand(cmd);
    if (parsed.action === 'reload') {
      handleHotReload();
    } else if (parsed.action === 'restart') {
      handleHotRestart();
    } else if (parsed.action === 'clear') {
      setDebugLogs([]);
    } else if (parsed.action === 'help') {
      pushLog(parsed.message, 'info', 'help');
    } else {
      pushLog(parsed.message, 'warn');
    }
  };

  const handleCheckoutSubmit = () => {
    if (appState === 'null_edge' && simulation.hasBangOperator) {
      setDebugStatus('paused');
      pushLog(
        'Unhandled Exception: Null check operator used on a null value in CheckoutPage.couponCode!',
        'error',
        'runtime'
      );
      showToast('Exception: Null check operator used on a null value');
      return;
    }

    setAppState('loading');
    pushLog('CheckoutPage: ref.read(checkoutRepoProvider).placeOrder()', 'info', 'Riverpod');
    reqSeqRef.current += 1;
    const newReq: FlutterNetworkCall = {
      id: `req-${reqSeqRef.current}`,
      method: 'POST',
      url: 'https://api.momken.dev/v1/checkout/orders',
      statusCode: 200,
      durationMs: 98,
      cancelTokenStatus: 'none',
      requestBody: JSON.stringify({ items: cartItems.length, note: notesInput }, null, 2),
      responseBody: JSON.stringify({ orderId: 'MK-4092', status: 'confirmed' }, null, 2),
    };
    setNetworkCalls((prev) => [newReq, ...prev]);

    setTimeout(() => {
      setAppState('data');
      setCheckoutDone(true);
      if (simulation.hasAsyncContextGap) {
        pushLog(
          'Warning: Do not use BuildContexts across async gaps without checking context.mounted.',
          'warn',
          'lint'
        );
        showToast('Order placed (Warning: unguarded context after await)');
      } else {
        pushLog('Navigated to /order-success safely with context.mounted.', 'info', 'router');
        showToast('Order #MK-4092 confirmed');
      }
    }, slowAnimationsEnabled ? 1400 : 450);
  };

  const handleArchiveLatestOrder = () => {
    setAppState('loading');
    pushLog('OrderController: AsyncLoading -> archiving latest active order', 'info', 'Riverpod');
    reqSeqRef.current += 1;
    const newReq: FlutterNetworkCall = {
      id: `req-${reqSeqRef.current}`,
      method: 'POST',
      url: 'https://api.momken.dev/v1/orders/archive',
      statusCode: 200,
      durationMs: 54,
      cancelTokenStatus: simulation.hasCancelTokenDispose ? 'active' : 'none',
      requestBody: JSON.stringify({ target: 'ORD-904' }, null, 2),
      responseBody: JSON.stringify({ success: true }, null, 2),
    };
    setNetworkCalls((prev) => [newReq, ...prev]);

    setTimeout(() => {
      setOrders((prev) => {
        const idx = prev.findIndex((o) => o.status === 'Active');
        if (idx === -1) return prev;
        const copy = [...prev];
        copy[idx] = { ...copy[idx], status: 'Archived' };
        return copy;
      });
      setAppState('data');
      pushLog('OrderController: AsyncData updated cleanly via AsyncValue.guard', 'info', 'Riverpod');
      showToast('Latest order archived');
    }, slowAnimationsEnabled ? 1200 : 400);
  };

  const handleBlocSignIn = () => {
    if (authPhase === 'loading') {
      setDroppableBlockedTaps((c) => c + 1);
      pushLog('bloc_concurrency(droppable): Ignored duplicate AuthLoginSubmitted event', 'warn', 'BLoC');
      return;
    }
    setAuthPhase('loading');
    pushLog('AuthBloc.add(AuthLoginSubmitted) -> emitting AuthLoading', 'info', 'BLoC');
    reqSeqRef.current += 1;
    const newReq: FlutterNetworkCall = {
      id: `req-${reqSeqRef.current}`,
      method: 'POST',
      url: 'https://api.momken.dev/v1/oauth/token',
      statusCode: 200,
      durationMs: 76,
      cancelTokenStatus: 'active',
      requestBody: JSON.stringify({ email: authEmail, scope: 'mcp:tools' }, null, 2),
      responseBody: JSON.stringify({ access_token: 'mcp_live_token_77a9...', token_type: 'Bearer' }, null, 2),
    };
    setNetworkCalls((prev) => [newReq, ...prev]);

    setTimeout(() => {
      setAuthPhase('authenticated');
      pushLog('AuthBloc emitted AuthAuthenticated("usr_momken_84")', 'info', 'BLoC');
      showToast('Signed in via AuthBloc');
    }, slowAnimationsEnabled ? 1800 : 650);
  };

  const isDark = themeMode === 'dark';
  const surfaceBg = isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900';
  const subSurfaceBg = isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-50 border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const scaleFactorClass =
    textScale === 1 ? 'text-[12px]' : textScale === 1.3 ? 'text-[14px]' : 'text-[16px]';

  const frameWidthClass =
    orientation === 'landscape'
      ? 'w-full max-w-[540px]'
      : deviceId === 'ipad-mini'
        ? 'w-full max-w-[440px]'
        : deviceId === 'pixel-9-pro'
          ? 'w-full max-w-[348px]'
          : 'w-full max-w-[336px]';

  const filteredLogs = useMemo(() => {
    return debugLogs.filter((l) => {
      if (logFilter !== 'all' && l.level !== logFilter) return false;
      if (logSearchQuery.trim()) {
        const q = logSearchQuery.trim().toLowerCase();
        return (
          l.message.toLowerCase().includes(q) ||
          (l.tag && l.tag.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [debugLogs, logFilter, logSearchQuery]);

  const selectedNetworkCall = useMemo(
    () => networkCalls.find((n) => n.id === selectedNetworkId) ?? networkCalls[0],
    [networkCalls, selectedNetworkId]
  );

  // Inspector Tree Renderer
  const renderTreeNodes = (node: WidgetTreeNode, depth = 0) => {
    const isSelected = selectedWidgetNodeId === node.id;
    return (
      <div key={node.id} className="space-y-1">
        <button
          type="button"
          onClick={() => setSelectedWidgetNodeId(node.id)}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={`flex w-full items-center justify-between gap-2 rounded py-1 pr-2 text-left text-xs transition-colors ${
            isSelected
              ? 'bg-sky-100 text-sky-950 font-semibold'
              : 'hover:bg-slate-100 text-slate-800'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-mono text-slate-400">{depth > 0 ? '└' : '•'}</span>
            <span
              className={`truncate font-mono ${
                node.warning ? 'text-amber-700 font-semibold' : ''
              }`}
            >
              {node.widget}
            </span>
          </div>
          {node.note && (
            <span
              className={`min-w-0 truncate text-right font-mono text-[11px] ${
                node.warning ? 'text-amber-700' : 'text-slate-500'
              }`}
            >
              {node.note}
            </span>
          )}
        </button>
        {node.children?.map((child) => renderTreeNodes(child, depth + 1))}
      </div>
    );
  };

  // Inspect mode helper overlay wrapper for interactive screen elements
  const wrapWithInspect = (widgetName: string, nodeId: string, children: React.ReactNode) => {
    if (!inspectModeEnabled && !debugPaintEnabled) return children;
    const isHovered = inspectedWidgetHover === widgetName;
    return (
      <div
        onMouseEnter={() => setInspectedWidgetHover(widgetName)}
        onMouseLeave={() => setInspectedWidgetHover(null)}
        onClick={(e) => {
          if (inspectModeEnabled) {
            e.stopPropagation();
            setSelectedWidgetNodeId(nodeId);
            setActiveDevToolsTab('inspector');
            showToast(`Inspected <${widgetName}>`);
          }
        }}
        className={`relative transition-all ${
          debugPaintEnabled ? 'border border-sky-400 bg-sky-400/5' : ''
        } ${
          inspectModeEnabled
            ? 'cursor-crosshair hover:outline hover:outline-2 hover:outline-sky-500'
            : ''
        }`}
      >
        {inspectModeEnabled && isHovered && (
          <span className="pointer-events-none absolute -top-3.5 left-1 z-30 rounded bg-sky-900 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white shadow">
            {widgetName}
          </span>
        )}
        {children}
      </div>
    );
  };

  const handleInspectAstNode = useCallback(
    (widgetName: string, nodeId: string) => {
      setSelectedWidgetNodeId(nodeId);
      setActiveDevToolsTab('inspector');
      showToast(`Inspected <${widgetName}>`);
    },
    [showToast]
  );

  const handleSetAstText = useCallback((id: string, value: string) => {
    setAstTextStates((prev) => ({ ...prev, [id]: value }));
  }, []);

  const handleSetAstBool = useCallback((id: string, value: boolean) => {
    setAstBoolStates((prev) => ({ ...prev, [id]: value }));
  }, []);

  const useAstPreview =
    Boolean(simulation.parsedWidgetRoot) &&
    (previewRenderMode === 'ast' || simulation.scenarioKind === 'custom');

  return (
    <div className="min-w-0 max-w-full overflow-x-hidden flex flex-col rounded-xl border border-slate-200 bg-white">
      {/* 1. VS Code / Android Studio Style Debug Runner Bar */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-3 py-2.5 text-white sm:gap-3 sm:px-5">
        {/* Left: Debug State Badge + Target Engine */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                debugStatus === 'running'
                  ? 'bg-emerald-400 animate-pulse'
                  : debugStatus === 'paused'
                    ? 'bg-amber-400 animate-ping'
                    : debugStatus === 'launching'
                      ? 'bg-sky-400 animate-spin'
                      : 'bg-slate-500'
              }`}
            />
            <span className="font-display text-xs font-bold tracking-tight">
              {debugStatus === 'running'
                ? t.simRunning
                : debugStatus === 'paused'
                  ? t.simPaused
                  : debugStatus === 'launching'
                    ? t.simLaunching
                    : t.simStopped}
            </span>
          </div>

          <span className="hidden text-slate-500 sm:inline">|</span>

          <div className="hidden items-center gap-2 font-mono text-[11px] text-slate-300 md:flex">
            <span>{activeDevice.label}</span>
            <span>·</span>
            <span>{textDirection.toUpperCase()}</span>
            <span>·</span>
            <span className="text-emerald-400">{activeDevice.targetHz}Hz Impeller</span>
          </div>
        </div>

        {/* Right: Debug Execution Controls (F5, Hot Reload, Restart, Pause, Stop) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {debugStatus === 'stopped' ? (
            <button
              type="button"
              onClick={handleStartDebugging}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow transition-colors hover:bg-emerald-500"
              title="Start Debugging (F5)"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{t.simRunDebug}</span>
            </button>
          ) : debugStatus === 'paused' ? (
            <button
              type="button"
              onClick={handleResumeDebugging}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow transition-colors hover:bg-emerald-500"
              title="Continue Execution (F5)"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{t.simContinue}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePauseDebugging}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-500"
              title="Pause Execution"
            >
              <Pause className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.simPause}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleHotReload}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white shadow transition-colors hover:bg-sky-600"
            title="Hot Reload (r)"
          >
            <Zap className="h-3.5 w-3.5 text-amber-300" />
            <span>{t.simHotReload}</span>
          </button>

          <button
            type="button"
            onClick={handleHotRestart}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
            title="Hot Restart (Shift+R)"
          >
            <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden sm:inline">{t.simRestart}</span>
          </button>

          {debugStatus !== 'stopped' && (
            <button
              type="button"
              onClick={handleStopDebugging}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-red-900 bg-red-950/80 px-2 py-1.5 text-xs font-medium text-red-200 hover:bg-red-900 hover:text-white"
              title="Stop Debugging (Shift+F5)"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span className="sr-only sm:not-sr-only">{t.simStop}</span>
            </button>
          )}

          {quickFixCount > 0 && onApplyQuickFixes && (
            <button
              type="button"
              onClick={() => {
                onApplyQuickFixes();
                pushLog(`Applied ${quickFixCount} quick fixes and hot-reloaded`, 'info');
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Fix ({quickFixCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Secondary Simulator & Device Options Toolbar */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-2.5 sm:gap-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {/* Device Model Picker */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
            {SIMULATED_DEVICES.map((dev) => (
              <button
                key={dev.id}
                type="button"
                onClick={() => setDeviceId(dev.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors sm:px-2.5 ${
                  deviceId === dev.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {dev.id === 'ipad-mini' ? (
                  <Tablet className="h-3 w-3" />
                ) : (
                  <Smartphone className="h-3 w-3" />
                )}
                <span>{dev.platform}</span>
              </button>
            ))}
          </div>

          {/* Simulated App State dropdown */}
          <select
            id="sim-state-select"
            value={appState}
            onChange={(e) => {
              const next = e.target.value as SimulatedAppState;
              setAppState(next);
              pushLog(`State set to: ${next}`, 'info', 'state');
            }}
            className="max-w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="data">State: Data / Idle</option>
            <option value="loading">State: Loading</option>
            <option value="empty">State: Empty</option>
            <option value="error">State: Sealed Failure</option>
            <option value="null_edge">State: Null Edge Case (!)</option>
          </select>

          {simulation.parsedWidgetRoot && simulation.scenarioKind !== 'custom' && (
            <button
              type="button"
              onClick={() => setPreviewRenderMode((m) => (m === 'ast' ? 'auto' : 'ast'))}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                previewRenderMode === 'ast'
                  ? 'border-sky-700 bg-sky-50 text-sky-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Toggle between interactive preset screen and live parsed Dart AST widget renderer"
            >
              <span>{previewRenderMode === 'ast' ? 'AST Live View' : 'Preset Screen'}</span>
            </button>
          )}
        </div>

        {/* Visual Inspection, RTL, Theme Seed & Matrix Controls */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
          {/* Single vs Matrix 4x Toggle */}
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => setSimViewMode('single')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                simViewMode === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-3 w-3" />
              <span>{t.simSingleView}</span>
            </button>
            <button
              type="button"
              onClick={() => setSimViewMode('matrix')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                simViewMode === 'matrix'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3 w-3 text-sky-700" />
              <span>{t.simMatrixView}</span>
            </button>
          </div>

          {/* LTR / Arabic RTL Toggle */}
          <button
            type="button"
            onClick={() => {
              const nextDir: SimulatedTextDirection = textDirection === 'ltr' ? 'rtl' : 'ltr';
              setTextDirection(nextDir);
              pushLog(`Directionality switched -> TextDirection.${nextDir}`, 'info', 'rtl');
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors ${
              textDirection === 'rtl'
                ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle Flutter Directionality (LTR / RTL)"
          >
            <Languages className="h-3.5 w-3.5 text-emerald-700" />
            <span>{textDirection === 'rtl' ? t.simDirectionRtl : t.simDirectionLtr}</span>
          </button>

          {/* Material 3 ColorScheme Seed Selector */}
          <div className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1">
            <span className="text-[11px] text-slate-500">{t.simThemeSeedLabel}:</span>
            {SIMULATED_THEME_SEEDS.map((seed) => {
              const active = themeSeedId === seed.id;
              return (
                <button
                  key={seed.id}
                  type="button"
                  onClick={() => setThemeSeedId(seed.id)}
                  aria-label={locale === 'ar' ? seed.labelAr : seed.label}
                  title={locale === 'ar' ? seed.labelAr : seed.label}
                  className={`h-3.5 w-3.5 rounded-full transition-transform ${
                    SEED_THEME_CLASSES[seed.id].dotBg
                  } ${active ? 'scale-110 ring-2 ring-slate-900 ring-offset-1' : 'opacity-70 hover:opacity-100'}`}
                />
              );
            })}
          </div>

          {/* Debug Paint Toggle */}
          <button
            type="button"
            onClick={() => setDebugPaintEnabled((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium transition-colors ${
              debugPaintEnabled
                ? 'border-sky-700 bg-sky-50 text-sky-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle Debug Paint (Layout Guidelines)"
          >
            <Layers className="h-3.5 w-3.5 text-sky-700" />
            <span>{t.simDebugPaint}</span>
          </button>

          {/* Inspect Widget Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              setInspectModeEnabled((prev) => !prev);
              if (!inspectModeEnabled) setActiveDevToolsTab('inspector');
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium transition-colors ${
              inspectModeEnabled
                ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Inspect Element Mode"
          >
            <Eye className="h-3.5 w-3.5 text-emerald-700" />
            <span>{t.simInspect}</span>
          </button>

          {/* Semantics Overlay Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowSemanticsOverlay((prev) => !prev);
              if (!showSemanticsOverlay) setActiveDevToolsTab('a11y_lab');
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors ${
              showSemanticsOverlay
                ? 'border-sky-700 bg-sky-50 text-sky-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle Semantics Tap-Target Overlay"
          >
            <Accessibility className="h-3.5 w-3.5 text-sky-700" />
            <span>A11y {rtlThemeA11yReport.score}%</span>
          </button>

          {/* Slow Animations Toggle */}
          <button
            type="button"
            onClick={() => setSlowAnimationsEnabled((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors ${
              slowAnimationsEnabled
                ? 'border-amber-700 bg-amber-50 text-amber-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Slow Animations (0.2x speed)"
          >
            <span>{t.simSlowMo}</span>
          </button>

          {/* Text scale & Theme & Orientation */}
          <button
            type="button"
            onClick={() =>
              setTextScale((prev) => (prev === 1 ? 1.3 : prev === 1.3 ? 1.6 : 1))
            }
            className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-50"
          >
            {textScale.toFixed(1)}x
          </button>

          <button
            type="button"
            onClick={() => setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'))}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-50"
            title="Toggle Theme"
          >
            {themeMode === 'light' ? <Sun className="h-3.5 w-3.5 text-amber-600" /> : <Moon className="h-3.5 w-3.5 text-sky-700" />}
          </button>

          <button
            type="button"
            onClick={() => setOrientation((prev) => (prev === 'portrait' ? 'landscape' : 'portrait'))}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-50"
            title="Rotate Device"
          >
            <RectangleHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3. Main Stage: Device Bezel / Matrix View (Left) + Flutter DevTools Console (Right) */}
      <div
        className={`grid min-w-0 grid-cols-1 divide-y divide-slate-200 ${
          layout === 'expanded' ? 'lg:grid-cols-12 lg:divide-x lg:divide-y-0' : ''
        }`}
      >
        {/* Device Screen Bezel OR 4-Device Matrix View */}
        <div
          className={`flex min-w-0 flex-col items-center justify-center bg-slate-100/70 p-3 sm:p-5 ${
            layout === 'expanded' ? 'lg:col-span-5' : ''
          }`}
        >
          {simViewMode === 'matrix' ? (
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    id: 'm1',
                    label: 'iPhone 16 Pro · Light · LTR · 1.0x',
                    devId: 'iphone-16-pro' as SimulatedDeviceId,
                    dark: false,
                    dir: 'ltr' as SimulatedTextDirection,
                    scale: 1 as const,
                    badge: '393dp',
                  },
                  {
                    id: 'm2',
                    label: 'Pixel 9 Pro · Dark · LTR · 1.0x',
                    devId: 'pixel-9-pro' as SimulatedDeviceId,
                    dark: true,
                    dir: 'ltr' as SimulatedTextDirection,
                    scale: 1 as const,
                    badge: '412dp',
                  },
                  {
                    id: 'm3',
                    label: 'iPad Mini · Tablet · Light · 1.0x',
                    devId: 'ipad-mini' as SimulatedDeviceId,
                    dark: false,
                    dir: 'ltr' as SimulatedTextDirection,
                    scale: 1 as const,
                    badge: '744dp',
                  },
                  {
                    id: 'm4',
                    label: `Arabic RTL · ${themeMode === 'dark' ? 'Dark' : 'Light'} · 1.6x`,
                    devId: 'iphone-16-pro' as SimulatedDeviceId,
                    dark: themeMode === 'dark',
                    dir: 'rtl' as SimulatedTextDirection,
                    scale: 1.6 as const,
                    badge: 'RTL 1.6x',
                  },
                ] as const
              ).map((card) => {
                const cardOverflowRisk = card.scale >= 1.3 && rtlThemeA11yReport.overflowRiskAtLargeFont;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setDeviceId(card.devId);
                      setThemeMode(card.dark ? 'dark' : 'light');
                      setTextDirection(card.dir);
                      setTextScale(card.scale);
                      setSimViewMode('single');
                    }}
                    dir={card.dir}
                    className={`flex flex-col overflow-hidden rounded-xl border-2 text-start transition-all hover:border-sky-600 ${
                      card.dark
                        ? 'border-slate-700 bg-slate-900 text-slate-100'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  >
                    <div
                      className={`flex w-full items-center justify-between border-b px-3 py-1.5 text-[10px] font-semibold ${
                        card.dark ? 'border-slate-800 bg-slate-950 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="truncate">{card.label}</span>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] ${activeSeedClasses.badgeBg}`}>
                        {card.badge}
                      </span>
                    </div>
                    <div className={`w-full space-y-2 p-3 ${card.scale >= 1.6 ? 'text-[14px]' : 'text-[11px]'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display font-bold">
                          {card.dir === 'rtl' ? `${simulation.appBarTitle} (RTL)` : simulation.appBarTitle}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] opacity-70">
                          {simulation.performance.estimatedFps}Hz
                        </span>
                      </div>
                      <div className="space-y-1">
                        {(simulation.extractedTexts.length > 0
                          ? simulation.extractedTexts.slice(0, 2)
                          : [simulation.screenName, simulation.detectedStateManagement]
                        ).map((txt, i) => (
                          <div
                            key={i}
                            className={`truncate rounded border px-2 py-1 ${
                              card.dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-50'
                            }`}
                          >
                            {txt}
                          </div>
                        ))}
                      </div>
                      {cardOverflowRisk && (
                        <div className="flex items-center gap-1 rounded bg-amber-500/20 px-2 py-1 font-mono text-[10px] font-semibold text-amber-500">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span className="truncate">{t.simA11yOverflowWarn}</span>
                        </div>
                      )}
                      <div className={`w-full rounded-md px-2.5 py-1.5 text-center text-[11px] font-semibold text-white ${activeSeedClasses.btnBg}`}>
                        {simulation.extractedButtons[0] ?? 'Primary Action'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
          <div
            data-testid="flutter-device-frame"
            dir={textDirection}
            className={`${frameWidthClass} overflow-hidden rounded-[2rem] border-[6px] border-slate-900 bg-slate-900 shadow-xl transition-all`}
          >
            {/* Device Status Bar */}
            <div
              className={`flex items-center justify-between px-5 pb-1.5 pt-2.5 text-[11px] font-semibold tabular-nums ${
                isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'
              }`}
            >
              <span>9:41</span>
              {deviceId === 'iphone-16-pro' ? (
                <div className="h-3.5 w-20 rounded-full bg-slate-950" aria-hidden="true" />
              ) : deviceId === 'pixel-9-pro' ? (
                <div className="h-2.5 w-2.5 rounded-full bg-slate-950" aria-hidden="true" />
              ) : (
                <span className="font-mono text-[10px] text-slate-400">iPadOS</span>
              )}
              <div className="flex items-center gap-1.5">
                <Wifi className="h-3 w-3" />
                <Battery className="h-3.5 w-3.5" />
              </div>
            </div>

            {/* Flutter AppBar */}
            <div
              className={`flex items-center justify-between border-b px-4 py-2.5 ${
                isDark
                  ? 'border-slate-800 bg-slate-900 text-slate-100'
                  : 'border-slate-200 bg-white text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-semibold">{simulation.appBarTitle}</span>
                {slowAnimationsEnabled && (
                  <span className="rounded bg-amber-500/20 px-1 py-0.2 font-mono text-[9px] text-amber-700">
                    0.2x
                  </span>
                )}
              </div>
              <span className={`font-mono text-[10px] ${mutedText}`}>
                {simulation.detectedStateManagement}
              </span>
            </div>

            {/* Optional Flutter PerformanceOverlay Strip */}
            {showPerfOverlay && (
              <div className="border-b border-slate-800 bg-slate-950 px-3 py-1.5 font-mono text-[10px] text-slate-200 tabular-nums">
                <div className="flex items-center justify-between">
                  <span>
                    UI: {simulation.performance.uiThreadMs}ms · GPU:{' '}
                    {simulation.performance.rasterThreadMs}ms
                  </span>
                  <span
                    className={
                      simulation.performance.jankRisk === 'critical'
                        ? 'font-semibold text-red-400'
                        : simulation.performance.jankRisk === 'elevated'
                          ? 'font-semibold text-amber-400'
                          : 'font-semibold text-emerald-400'
                    }
                  >
                    {simulation.performance.estimatedFps} Hz
                  </span>
                </div>
                <div className="mt-1 grid h-1.5 w-full grid-cols-12 gap-0.5 overflow-hidden rounded bg-slate-800">
                  {Array.from({ length: 12 }).map((_, idx) => {
                    const high =
                      simulation.performance.jankRisk === 'critical' && idx % 3 === 1;
                    const warn =
                      simulation.performance.jankRisk === 'elevated' && idx % 4 === 2;
                    return (
                      <div
                        key={idx}
                        className={
                          high
                            ? 'bg-red-500'
                            : warn
                              ? 'bg-amber-400'
                              : 'bg-emerald-500'
                        }
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Simulated Flutter Screen Body */}
            <div
              className={`relative overflow-hidden ${surfaceBg} ${
                orientation === 'landscape' ? 'h-[280px]' : 'h-[370px]'
              }`}
            >
              {/* Paused Screen */}
              {debugStatus === 'paused' ? (
                <div className="flex h-full flex-col justify-between bg-amber-950/90 p-4 text-amber-50">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 font-mono text-xs font-bold text-amber-300">
                      <Pause className="h-4 w-4 shrink-0 text-amber-300" />
                      <span>Dart VM Breakpoint Hit</span>
                    </div>
                    <p className="font-mono text-xs leading-relaxed text-amber-100">
                      Thread 1 (main) suspended in {simulation.screenName}.dart
                    </p>
                    <div className="rounded border border-amber-500/40 bg-black/40 p-2.5 font-mono text-[11px] leading-relaxed text-amber-200">
                      <code>Line 48: final code = widget.couponCode!;</code>
                    </div>
                    <p className="font-mono text-[11px] text-amber-300">
                      Call Stack: [0] CheckoutSummaryCardState._submitOrder()
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-3">
                    <button
                      type="button"
                      onClick={handleResumeDebugging}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Continue (F5)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStepOver}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-900/60 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-900"
                    >
                      <CornerDownLeft className="h-3.5 w-3.5" />
                      <span>Step Over</span>
                    </button>
                  </div>
                </div>
              ) : debugStatus === 'stopped' ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <Square className="h-8 w-8 text-slate-400" />
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Application Detached
                  </div>
                  <p className={`text-xs ${mutedText}`}>
                    The debug session was terminated. Press F5 or click below to launch flutter run.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartDebugging}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Start Debugging (F5)</span>
                  </button>
                </div>
              ) : appState === 'null_edge' && simulation.hasBangOperator ? (
                <div className="flex h-full flex-col justify-between bg-red-900 p-4 text-red-50">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 font-mono text-xs font-bold text-amber-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Flutter ErrorWidget</span>
                    </div>
                    <p className="font-mono text-xs leading-relaxed">
                      _CastError: Null check operator used on a null value
                    </p>
                    <p className="font-mono text-[11px] leading-relaxed text-red-200">
                      Detected unsafe `!` operator in {simulation.screenName}. Replace `couponCode!` with a
                      safe null fallback (`?? &apos;NONE&apos;`) or pattern match.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {quickFixCount > 0 && onApplyQuickFixes && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyQuickFixes();
                          pushLog('Applied quick fixes and reloaded widget tree', 'info');
                        }}
                        className="w-full rounded-lg bg-white px-3 py-2 text-xs font-semibold text-red-900 transition-colors hover:bg-red-50"
                      >
                        Apply Safe Quick Fixes
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAppState('data')}
                      className="w-full rounded-lg border border-red-400/50 px-3 py-1.5 text-xs font-medium text-red-100 hover:bg-red-800"
                    >
                      Restore Non-Null Input
                    </button>
                  </div>
                </div>
              ) : appState === 'loading' ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <RefreshCw
                    className={`h-7 w-7 animate-spin text-sky-600 ${
                      slowAnimationsEnabled ? 'duration-1000' : ''
                    }`}
                  />
                  <div className="font-medium">
                    {simulation.scenarioKind === 'riverpod_orders'
                      ? 'AsyncLoading<List<OrderEntity>>'
                      : simulation.scenarioKind === 'bloc_auth'
                        ? 'AuthLoading'
                        : 'Building frame...'}
                  </div>
                  <p className={`text-xs ${mutedText}`}>
                    Simulating asynchronous state emission {slowAnimationsEnabled ? '(0.2x slow)' : ''}
                  </p>
                </div>
              ) : appState === 'error' ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <AlertTriangle className="h-8 w-8 text-amber-600" />
                  <div className="font-semibold">NetworkFailure.timeout</div>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    Dart 3 sealed failure handled gracefully inside AsyncValue.when(error: ...)
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAppState('data');
                      pushLog('User tapped Retry -> recovered state', 'info');
                    }}
                    className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    Retry Request
                  </button>
                </div>
              ) : appState === 'empty' ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <Layers className={`h-8 w-8 ${mutedText}`} />
                  <div className="font-semibold">No Records Yet</div>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    Empty state rendered safely without null dereference.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAppState('data')}
                    className="rounded-lg border border-sky-700 px-4 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50"
                  >
                    Load Sample Data
                  </button>
                </div>
              ) : !useAstPreview && simulation.scenarioKind === 'checkout' ? (
                <div className={`flex h-full flex-col justify-between p-3.5 ${scaleFactorClass}`}>
                  <div className="space-y-3 overflow-y-auto pr-0.5">
                    {checkoutDone ? (
                      <div className={`rounded-lg border p-4 text-center ${subSurfaceBg}`}>
                        <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
                        <div className="mt-2 font-semibold">Order #MK-4092 Placed</div>
                        <p className={`mt-1 text-xs ${mutedText}`}>
                          Route transitioned to /order-success
                        </p>
                        <button
                          type="button"
                          onClick={() => setCheckoutDone(false)}
                          className="mt-3 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Back to Cart
                        </button>
                      </div>
                    ) : (
                      <>
                        {wrapWithInspect(
                          'Container (CouponBanner)',
                          'node-banner',
                          <div
                            className={`rounded-lg border px-3 py-2 text-xs ${
                              simulation.hasDeprecatedOpacity
                                ? 'border-amber-300/70 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                                : activeSeedClasses.badgeBg
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium">
                                Coupon:{' '}
                                <span className="font-mono font-semibold">
                                  {appState === 'null_edge' ? 'NONE (safe)' : 'SAVE20'}
                                </span>
                              </span>
                              {simulation.hasDeprecatedOpacity && (
                                <span className="font-mono text-[10px] text-amber-700">
                                  .withOpacity()
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {wrapWithInspect(
                          'ListView.builder',
                          'node-list',
                          <div
                            className={`space-y-2 rounded-lg p-1 ${
                              showPerfOverlay && simulation.hasShrinkWrapTrap
                                ? 'border border-dashed border-amber-500'
                                : ''
                            }`}
                          >
                            {showPerfOverlay && simulation.hasShrinkWrapTrap && (
                              <div className="px-1 font-mono text-[10px] font-semibold text-amber-700">
                                shrinkWrap: true · O(N) layout pass
                              </div>
                            )}
                            {cartItems.map((item) => (
                              <div
                                key={item.id}
                                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${subSurfaceBg}`}
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-medium">{item.title}</div>
                                  <div className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
                                    ${item.price}.00
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Decrease ${item.title}`}
                                    onClick={() =>
                                      setCartItems((prev) =>
                                        prev.map((p) =>
                                          p.id === item.id ? { ...p, qty: Math.max(1, p.qty - 1) } : p
                                        )
                                      )
                                    }
                                    className={`flex h-6 w-6 items-center justify-center rounded border ${subSurfaceBg}`}
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="w-4 text-center font-mono text-xs tabular-nums">
                                    {item.qty}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Increase ${item.title}`}
                                    onClick={() =>
                                      setCartItems((prev) =>
                                        prev.map((p) =>
                                          p.id === item.id ? { ...p, qty: p.qty + 1 } : p
                                        )
                                      )
                                    }
                                    className={`flex h-6 w-6 items-center justify-center rounded border ${subSurfaceBg}`}
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {wrapWithInspect(
                          'TextField (DeliveryNotes)',
                          'node-input',
                          <div>
                            <label
                              htmlFor="sim-notes-input"
                              className={`mb-1 flex items-center justify-between text-[11px] font-medium ${mutedText}`}
                            >
                              <span>Delivery Notes</span>
                              {simulation.hasUnclosedController && (
                                <span className="font-mono text-red-600">unclosed controller</span>
                              )}
                            </label>
                            <input
                              id="sim-notes-input"
                              type="text"
                              value={notesInput}
                              onChange={(e) => setNotesInput(e.target.value)}
                              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-sky-600 focus:outline-none ${subSurfaceBg}`}
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {!checkoutDone && (
                    <div className="mt-3 border-t border-slate-200/70 pt-2.5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className={mutedText}>Order Total</span>
                        <span className="font-mono font-bold tabular-nums">
                          ${cartItems.reduce((acc, item) => acc + item.price * item.qty, 0)}.00
                        </span>
                      </div>
                      {wrapWithInspect(
                        'ElevatedButton (ConfirmPurchase)',
                        'node-cta',
                        <button
                          type="button"
                          onClick={handleCheckoutSubmit}
                          className={`w-full rounded-lg px-3 py-2.5 text-xs font-semibold text-white transition-colors ${activeSeedClasses.btnBg}`}
                        >
                          {simulation.extractedButtons[0] ?? 'Confirm Purchase'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : !useAstPreview && simulation.scenarioKind === 'riverpod_orders' ? (
                <div className={`flex h-full flex-col justify-between p-3.5 ${scaleFactorClass}`}>
                  <div className="space-y-3 overflow-y-auto">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`flex items-center gap-1 rounded-lg p-1 ${subSurfaceBg} border`}>
                        {(['All', 'Active', 'Archived'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setOrderFilter(tab)}
                            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                              orderFilter === tab
                                ? 'bg-sky-700 text-white shadow-xs'
                                : `${mutedText} hover:text-slate-800`
                            }`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {orderFilter === 'All'
                          ? orders.length
                          : orders.filter((o) => o.status === orderFilter).length}{' '}
                        items
                      </span>
                    </div>

                    {wrapWithInspect(
                      'ListView.builder (Sliver)',
                      'node-list',
                      <div className="space-y-2">
                        {(orderFilter === 'All'
                          ? orders
                          : orders.filter((o) => o.status === orderFilter)
                        ).map((ord) => (
                          <div
                            key={ord.id}
                            className={`flex items-center justify-between rounded-lg border p-3 ${subSurfaceBg}`}
                          >
                            <div>
                              <div className="font-semibold">{ord.customer}</div>
                              <div className={`font-mono text-[11px] ${mutedText}`}>
                                {ord.id} · {ord.status}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-bold tabular-nums">{ord.total}</div>
                              <span
                                className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  ord.status === 'Active'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                                    : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {ord.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 border-t border-slate-200/70 pt-2.5">
                    {wrapWithInspect(
                      'FilledButton (ArchiveOrder)',
                      'node-cta',
                      <button
                        type="button"
                        onClick={handleArchiveLatestOrder}
                        className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${activeSeedClasses.btnBg}`}
                      >
                        Archive Latest Active Order
                      </button>
                    )}
                  </div>
                </div>
              ) : !useAstPreview && simulation.scenarioKind === 'bloc_auth' ? (
                <div className={`flex h-full flex-col justify-between p-4 ${scaleFactorClass}`}>
                  <div className="space-y-3.5">
                    <div>
                      <h3 className="font-display text-base font-semibold">Welcome back</h3>
                      <p className={`text-xs ${mutedText}`}>
                        BLoC 9.x state machine with droppable transformer
                      </p>
                    </div>

                    {authPhase === 'authenticated' ? (
                      <div className={`rounded-lg border p-4 text-center ${subSurfaceBg}`}>
                        <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
                        <div className="mt-2 font-semibold">Authenticated</div>
                        <p className={`mt-0.5 text-xs ${mutedText}`}>usr_momken_84 (OAuth scope: mcp:tools)</p>
                        <button
                          type="button"
                          onClick={() => setAuthPhase('idle')}
                          className="mt-3 rounded bg-sky-700 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Sign Out
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {wrapWithInspect(
                          'TextField (Email)',
                          'node-input',
                          <div>
                            <label className={`block text-[11px] font-medium ${mutedText}`}>
                              Email address
                            </label>
                            <input
                              type="email"
                              value={authEmail}
                              onChange={(e) => setAuthEmail(e.target.value)}
                              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs ${subSurfaceBg}`}
                            />
                          </div>
                        )}

                        {wrapWithInspect(
                          'TextField (Password)',
                          'node-input',
                          <div>
                            <label className={`block text-[11px] font-medium ${mutedText}`}>
                              Password
                            </label>
                            <input
                              type="password"
                              value={authPassword}
                              onChange={(e) => setAuthPassword(e.target.value)}
                              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs ${subSurfaceBg}`}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {authPhase !== 'authenticated' && (
                    <div className="space-y-1.5 pt-2">
                      {droppableBlockedTaps > 0 && (
                        <div className="text-center font-mono text-[10px] text-amber-700">
                          droppable blocked {droppableBlockedTaps} duplicate taps
                        </div>
                      )}
                      {wrapWithInspect(
                        'ElevatedButton (LoginSubmit)',
                        'node-cta',
                        <button
                          type="button"
                          onClick={handleBlocSignIn}
                          disabled={authPhase === 'loading'}
                          className={`w-full rounded-lg px-3 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${activeSeedClasses.btnBg}`}
                        >
                          {authPhase === 'loading' ? 'Authenticating...' : 'Sign In with BLoC'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : useAstPreview && simulation.parsedWidgetRoot ? (
                <div className={`h-full overflow-y-auto ${scaleFactorClass}`}>
                  <AstWidgetRenderer
                    node={simulation.parsedWidgetRoot}
                    subSurfaceBg={subSurfaceBg}
                    mutedText={mutedText}
                    astTextStates={astTextStates}
                    astBoolStates={astBoolStates}
                    inspectModeEnabled={inspectModeEnabled}
                    debugPaintEnabled={debugPaintEnabled}
                    inspectedWidgetHover={inspectedWidgetHover}
                    onSetInspectedHover={setInspectedWidgetHover}
                    onInspectNode={handleInspectAstNode}
                    onSetAstText={handleSetAstText}
                    onSetAstBool={handleSetAstBool}
                    onPushLog={pushLog}
                    onShowToast={showToast}
                  />
                </div>
              ) : (
                <div className={`flex h-full flex-col justify-between p-4 ${scaleFactorClass}`}>
                  <div className="space-y-2.5 overflow-y-auto">
                    <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                      <div className={`font-mono text-[10px] tracking-wide ${mutedText}`}>
                        Parsed Widget Class
                      </div>
                      <div className="mt-0.5 font-semibold">{simulation.screenName}</div>
                      <div className={`mt-0.5 text-[11px] ${mutedText}`}>
                        {simulation.detectedStateManagement}
                      </div>
                    </div>

                    {simulation.extractedTexts.length > 0 ? (
                      <div className="space-y-1.5">
                        {simulation.extractedTexts.map((txt, idx) => (
                          <div
                            key={`${txt}-${idx}`}
                            className={`rounded-lg border px-3 py-2 text-xs ${subSurfaceBg}`}
                          >
                            {txt}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className={`text-xs ${mutedText}`}>
                        Add Scaffold, Column, Text(&apos;...&apos;), TextField, Switch, or FilledButton widgets in the editor to render live elements.
                      </p>
                    )}
                  </div>

                  <div className="mt-3 space-y-2">
                    {(simulation.extractedButtons.length > 0
                      ? simulation.extractedButtons
                      : ['Trigger Primary Action']
                    ).map((btnLabel, idx) => (
                      <button
                        key={`${btnLabel}-${idx}`}
                        type="button"
                        onClick={() => {
                          pushLog(`onPressed: ${btnLabel}`, 'info');
                          showToast(`Tapped "${btnLabel}"`);
                        }}
                        className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${activeSeedClasses.btnBg}`}
                      >
                        {btnLabel}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showSemanticsOverlay && (
                <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-sky-500/80 bg-sky-500/5 p-2">
                  <div className="flex items-center justify-between font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    <span>SemanticsNode: Tap Targets ≥48dp</span>
                    <span>Scale {textScale.toFixed(1)}x</span>
                  </div>
                </div>
              )}

              {deviceSnackbar && (
                <div className="absolute inset-x-3 bottom-3 z-40 rounded-lg bg-slate-950 px-3 py-2 text-xs font-medium text-white shadow-lg animate-in fade-in slide-in-from-bottom-2">
                  {deviceSnackbar}
                </div>
              )}
            </div>

            {/* Device Home Indicator */}
            <div
              className={`flex justify-center py-2 ${isDark ? 'bg-slate-900' : 'bg-white'}`}
              aria-hidden="true"
            >
              <div className="h-1 w-24 rounded-full bg-slate-400/60" />
            </div>
          </div>
          )}
        </div>

        {/* Flutter DevTools & Debugger Workspace (Right) */}
        <div
          className={`flex min-w-0 flex-col bg-white ${
            layout === 'expanded' ? 'lg:col-span-7' : ''
          }`}
        >
          {/* DevTools Tab Strip */}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:px-4">
            <div className="flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setActiveDevToolsTab('console')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  activeDevToolsTab === 'console'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Terminal className="h-3.5 w-3.5 text-sky-700" />
                <span>{t.simTabConsole}</span>
                <span className="font-mono text-[10px] text-slate-400">({debugLogs.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDevToolsTab('inspector')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  activeDevToolsTab === 'inspector'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-emerald-700" />
                <span>{t.simTabInspector}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDevToolsTab('network')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  activeDevToolsTab === 'network'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="h-3.5 w-3.5 text-blue-700" />
                <span>{t.simTabNetwork}</span>
                <span className="font-mono text-[10px] text-slate-400">({networkCalls.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDevToolsTab('timeline')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  activeDevToolsTab === 'timeline'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cpu className="h-3.5 w-3.5 text-amber-700" />
                <span>{t.simTabTimeline}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDevToolsTab('a11y_lab')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  activeDevToolsTab === 'a11y_lab'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Accessibility className="h-3.5 w-3.5 text-sky-700" />
                <span>{t.simTabA11yLab}</span>
                <span className="font-mono text-[10px] text-slate-500">({rtlThemeA11yReport.score}%)</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Reload #{reloadNonce} · {simulation.performance.estimatedFps} FPS
              </span>
            </div>
          </div>

          {/* TAB 1: DEBUG CONSOLE */}
          {activeDevToolsTab === 'console' && (
            <div className="flex min-w-0 flex-1 flex-col">
              {/* Console Filter Bar */}
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 text-xs sm:px-4">
                <div className="flex flex-wrap items-center gap-1">
                  {(['all', 'stdout', 'info', 'warn', 'error'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLogFilter(lvl)}
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium uppercase transition-colors ${
                        logFilter === lvl
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>

                <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                  <div className="relative min-w-0 flex-1 sm:flex-none">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={logSearchQuery}
                      onChange={(e) => setLogSearchQuery(e.target.value)}
                      placeholder="Filter console..."
                      className="w-full max-w-[160px] rounded border border-slate-200 bg-slate-50 py-1 pl-6 pr-2 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const allText = debugLogs.map((l) => `[${l.timestamp}] [${l.level}] ${l.message}`).join('\n');
                      navigator.clipboard.writeText(allText);
                      setCopiedLogId(true);
                      setTimeout(() => setCopiedLogId(false), 1500);
                    }}
                    className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                    title="Copy Console Output"
                  >
                    {copiedLogId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDebugLogs([])}
                    className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                    title="Clear Console"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Log Stream Output Box */}
              <div className="max-h-[360px] min-h-[260px] flex-1 overflow-y-auto bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-200">
                {filteredLogs.length === 0 ? (
                  <div className="py-8 text-center text-slate-500">
                    No log entries match the current filter.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredLogs.map((entry) => (
                      <div
                        key={entry.id}
                        className={`flex items-start gap-2 ${
                          entry.level === 'error'
                            ? 'text-red-400'
                            : entry.level === 'warn'
                              ? 'text-amber-300'
                              : entry.level === 'stdout'
                                ? 'text-sky-300'
                                : 'text-slate-300'
                        }`}
                      >
                        <span className="shrink-0 text-[10px] text-slate-500 tabular-nums">
                          {entry.timestamp}
                        </span>
                        {entry.tag && (
                          <span className="shrink-0 rounded bg-slate-800 px-1 py-0.2 text-[10px] text-slate-400">
                            [{entry.tag}]
                          </span>
                        )}
                        <span className="break-all">{entry.message}</span>
                      </div>
                    ))}
                    <div ref={consoleBottomRef} />
                  </div>
                )}
              </div>

              {/* Interactive Flutter Run CLI input bar */}
              <form
                onSubmit={handleCliSubmit}
                className="flex min-w-0 items-center gap-2 border-t border-slate-800 bg-slate-950 px-3 py-2 text-xs"
              >
                <span className="shrink-0 font-mono text-emerald-400">flutter &gt;</span>
                <input
                  type="text"
                  value={cliInput}
                  onChange={(e) => setCliInput(e.target.value)}
                  placeholder="r (reload), R (restart), c, h..."
                  className="min-w-0 flex-1 bg-transparent font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  Send ↵
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: WIDGET INSPECTOR */}
          {activeDevToolsTab === 'inspector' && (
            <div className="grid flex-1 grid-cols-1 divide-y divide-slate-200 md:grid-cols-12 md:divide-x md:divide-y-0">
              {/* Tree View */}
              <div className="p-3.5 md:col-span-7">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>Widget Hierarchy Tree</span>
                  <span className="font-mono text-[10px] text-slate-400">Select to inspect</span>
                </div>
                <div className="max-h-[360px] overflow-y-auto rounded border border-slate-200 bg-slate-50/50 p-2">
                  {renderTreeNodes(simulation.widgetTree)}
                </div>
              </div>

              {/* Node Inspector Details Box */}
              <div className="space-y-3 p-3.5 text-xs md:col-span-5">
                <div className="font-semibold text-slate-800">Widget Properties</div>
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px]">
                  <div>
                    <span className="text-slate-500">Selected Node: </span>
                    <span className="font-bold text-sky-800">{selectedWidgetNodeId}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Target Platform: </span>
                    <span className="text-slate-900">{activeDevice.platform}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">RenderObject: </span>
                    <span className="text-slate-900">RenderFlex / RenderBox</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Constraints: </span>
                    <span className="text-slate-900">BoxConstraints(w={activeDevice.width}.0, h=unbounded)</span>
                  </div>
                  <div>
                    <span className="text-slate-500">State Management: </span>
                    <span className="text-emerald-700">{simulation.detectedStateManagement}</span>
                  </div>
                </div>

                <div className="rounded-lg border border-sky-100 bg-sky-50/70 p-3 text-xs text-sky-950">
                  <div className="font-semibold">DevTools Tip</div>
                  <p className="mt-1 leading-relaxed text-sky-800">
                    Toggle <span className="font-semibold">&ldquo;Inspect&rdquo;</span> at the top toolbar to hover and click any button, banner, or list item directly inside the device screen!
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: NETWORK PROFILER */}
          {activeDevToolsTab === 'network' && (
            <div className="grid flex-1 grid-cols-1 divide-y divide-slate-200 md:grid-cols-12 md:divide-x md:divide-y-0">
              {/* Request Table */}
              <div className="overflow-x-auto p-3.5 md:col-span-6">
                <div className="mb-2 text-xs font-semibold text-slate-800">
                  HTTP &amp; Dio Requests ({networkCalls.length})
                </div>
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] text-slate-500">
                      <th className="py-1">METHOD</th>
                      <th className="py-1">STATUS</th>
                      <th className="py-1">LATENCY</th>
                      <th className="py-1">CANCEL_TOKEN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {networkCalls.map((req) => (
                      <tr
                        key={req.id}
                        onClick={() => setSelectedNetworkId(req.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedNetworkId === req.id
                            ? 'bg-sky-50 font-bold text-sky-900'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <td className="py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              req.method === 'GET'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {req.method}
                          </span>
                        </td>
                        <td className="py-2 text-emerald-700">{req.statusCode} OK</td>
                        <td className="py-2 tabular-nums">{req.durationMs}ms</td>
                        <td className="py-2">
                          <span
                            className={`rounded px-1 py-0.2 text-[10px] ${
                              req.cancelTokenStatus === 'active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {req.cancelTokenStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Request Payload / Response Details */}
              <div className="space-y-2 p-3.5 text-xs md:col-span-6">
                <div className="font-semibold text-slate-800">Request &amp; Response Details</div>
                {selectedNetworkCall ? (
                  <div className="space-y-2">
                    <div className="rounded border border-slate-200 bg-slate-50 p-2 font-mono text-[11px]">
                      <div className="text-slate-500">URL:</div>
                      <div className="break-all font-semibold text-slate-900">{selectedNetworkCall.url}</div>
                    </div>
                    {selectedNetworkCall.requestBody && (
                      <div>
                        <div className="font-mono text-[10px] font-bold text-slate-500">REQUEST BODY:</div>
                        <pre className="max-h-24 overflow-x-auto rounded bg-slate-950 p-2 font-mono text-[10px] text-sky-200">
                          {selectedNetworkCall.requestBody}
                        </pre>
                      </div>
                    )}
                    {selectedNetworkCall.responseBody && (
                      <div>
                        <div className="font-mono text-[10px] font-bold text-slate-500">RESPONSE JSON:</div>
                        <pre className="max-h-36 overflow-x-auto rounded bg-slate-950 p-2 font-mono text-[10px] text-emerald-300">
                          {selectedNetworkCall.responseBody}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-slate-500">Select a request to inspect payloads</div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: 120HZ FRAME TIMELINE & MEMORY PROFILER */}
          {activeDevToolsTab === 'timeline' && (
            <div className="space-y-4 p-4 text-xs">
              {/* Frame Timeline Bar Graph */}
              <div>
                <div className="flex items-center justify-between font-semibold text-slate-800">
                  <span>120Hz / 60Hz Frame Budget Timeline (Last 24 Frames)</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    Budget: {simulation.performance.budgetMs}ms · Avg: {simulation.performance.estimatedFrameMs}ms
                  </span>
                </div>

                <div className="mt-2.5 flex h-24 items-end gap-1 rounded-lg border border-slate-200 bg-slate-950 p-2.5">
                  {frameTimeline.map((f) => {
                    const maxScale = Math.max(20, simulation.performance.budgetMs * 1.8);
                    const heightPercent = Math.min(100, Math.max(12, (f.totalMs / maxScale) * 100));
                    return (
                      <div
                        key={f.frameNumber}
                        className="group relative flex-1"
                        style={{ height: `${heightPercent}%` }}
                      >
                        <div
                          className={`h-full w-full rounded-t transition-colors ${
                            f.isJank
                              ? 'bg-amber-400 group-hover:bg-amber-300'
                              : 'bg-emerald-400 group-hover:bg-emerald-300'
                          }`}
                        />
                        <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] text-white shadow group-hover:block">
                          #{f.frameNumber}: {f.totalMs}ms
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-500">
                  <span>Older frames</span>
                  <span className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-emerald-600">
                      <span className="inline-block h-2 w-2 rounded bg-emerald-500" /> &lt;{simulation.performance.budgetMs}ms
                    </span>
                    <span className="flex items-center gap-1 text-amber-600">
                      <span className="inline-block h-2 w-2 rounded bg-amber-400" /> Jank Spike
                    </span>
                  </span>
                  <span>Latest frame</span>
                </div>
              </div>

              {/* Thread & Memory Breakdown */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">UI Thread</div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                    {simulation.performance.uiThreadMs} ms
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">GPU Raster</div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                    {simulation.performance.rasterThreadMs} ms
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Dart Heap</div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                    28.4 MB
                  </div>
                </div>
                <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Garbage Collector</div>
                  <button
                    type="button"
                    onClick={() => {
                      pushLog('Manual GC triggered: Collected 4.2 MB', 'info', 'gc');
                      showToast('Garbage Collection triggered (4.2MB freed)');
                    }}
                    className="mt-1 rounded bg-slate-800 px-2 py-1 font-mono text-[10px] font-semibold text-white hover:bg-slate-700"
                  >
                    Trigger GC
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: RTL, MATERIAL 3 THEME & ACCESSIBILITY LAB */}
          {activeDevToolsTab === 'a11y_lab' && (
            <div className="space-y-4 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-900">{t.simA11yLabHeading}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTextDirection((d) => (d === 'ltr' ? 'rtl' : 'ltr'))}
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {textDirection.toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode((m) => (m === 'light' ? 'dark' : 'light'))}
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {themeMode === 'dark' ? 'Dark' : 'Light'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextScale((s) => (s === 1.6 ? 1 : 1.6))}
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {textScale.toFixed(1)}x
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimViewMode((m) => (m === 'matrix' ? 'single' : 'matrix'))}
                    className="rounded bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800"
                  >
                    {simViewMode === 'matrix' ? t.simSingleView : t.simMatrixView}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">{t.simA11yOverall}</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {rtlThemeA11yReport.score}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">{t.simA11yRtlScore}</div>
                  <div className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums">
                    {rtlThemeA11yReport.rtlScore}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">{t.simA11yThemeScore}</div>
                  <div className="mt-1 font-mono text-lg font-bold text-sky-800 tabular-nums">
                    {rtlThemeA11yReport.themeScore}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">{t.simA11yTargets}</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {rtlThemeA11yReport.estimatedTapTargetCount} · 48dp
                  </div>
                </div>
              </div>

              <div className="max-h-[280px] divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                {rtlThemeA11yReport.findings.map((finding) => (
                  <div key={finding.id} className="space-y-1.5 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                        {finding.severity === 'error' ? (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                        ) : finding.severity === 'warning' ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        )}
                        <span>{locale === 'ar' ? finding.titleAr : finding.title}</span>
                      </div>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600">
                        {finding.category}
                      </span>
                    </div>
                    <p className="text-slate-600">{locale === 'ar' ? finding.detailAr : finding.detail}</p>
                    {finding.fixSnippet && (
                      <pre className="overflow-x-auto rounded bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-emerald-300">
                        {finding.fixSnippet}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
