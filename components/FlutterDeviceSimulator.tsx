'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Battery,
  CheckCircle2,
  Cpu,
  Eye,
  Layers,
  Minus,
  Moon,
  Plus,
  RectangleHorizontal,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Tablet,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  buildFlutterSimulation,
  SIMULATED_DEVICES,
  SimulatedAppState,
  SimulatedDeviceId,
  SimulatedThemeMode,
  WidgetTreeNode,
} from '@/lib/flutter-simulator';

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

export default function FlutterDeviceSimulator({
  dartCode,
  pubspecYaml,
  quickFixCount,
  onApplyQuickFixes,
  layout = 'compact',
}: FlutterDeviceSimulatorProps) {
  const [deviceId, setDeviceId] = useState<SimulatedDeviceId>('iphone-16-pro');
  const [themeMode, setThemeMode] = useState<SimulatedThemeMode>('light');
  const [appState, setAppState] = useState<SimulatedAppState>('data');
  const [textScale, setTextScale] = useState<1 | 1.3 | 1.6>(1);
  const [showPerfOverlay, setShowPerfOverlay] = useState(true);
  const [showSemanticsOverlay, setShowSemanticsOverlay] = useState(false);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [reloadNonce, setReloadNonce] = useState(0);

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
  const [eventLog, setEventLog] = useState<string[]>([
    'Simulator mounted · Dart 3 widget tree synced',
  ]);

  const activeDevice =
    SIMULATED_DEVICES.find((d) => d.id === deviceId) ?? SIMULATED_DEVICES[0];

  const simulation = useMemo(
    () => buildFlutterSimulation(dartCode, pubspecYaml, activeDevice),
    [dartCode, pubspecYaml, activeDevice]
  );

  const pushLog = (entry: string) => {
    setEventLog((prev) => [entry, ...prev].slice(0, 6));
  };

  const showToast = (msg: string) => {
    setDeviceSnackbar(msg);
    setTimeout(() => {
      setDeviceSnackbar((current) => (current === msg ? null : current));
    }, 2400);
  };

  const handleHotReload = () => {
    setReloadNonce((n) => n + 1);
    setCheckoutDone(false);
    pushLog(`Hot Reload #${reloadNonce + 1} · Widget tree rebuilt`);
    showToast(`Hot Reload completed (${simulation.performance.estimatedFrameMs}ms)`);
  };

  const handleResetSimulation = () => {
    setAppState('data');
    setCartItems(INITIAL_CART);
    setCheckoutDone(false);
    setOrders(INITIAL_ORDERS);
    setOrderFilter('All');
    setAuthPhase('idle');
    setDroppableBlockedTaps(0);
    setDeviceSnackbar(null);
    pushLog('Simulation state reset to initial fixture');
  };

  const handleCheckoutSubmit = () => {
    if (appState === 'null_edge' && simulation.hasBangOperator) {
      pushLog('Exception: Null check operator used on a null value (couponCode!)');
      return;
    }
    setAppState('loading');
    pushLog('CheckoutPage: ref.read(checkoutRepoProvider).placeOrder()');
    setTimeout(() => {
      setAppState('data');
      setCheckoutDone(true);
      if (simulation.hasAsyncContextGap) {
        pushLog('Warning: Navigator called after await without context.mounted');
        showToast('Order placed (Warning: unguarded context after await)');
      } else {
        pushLog('Navigated to /order-success safely with context.mounted');
        showToast('Order #MK-4092 confirmed');
      }
    }, 450);
  };

  const handleArchiveLatestOrder = () => {
    setAppState('loading');
    pushLog('OrderController: AsyncLoading -> archiving latest active order');
    setTimeout(() => {
      setOrders((prev) => {
        const idx = prev.findIndex((o) => o.status === 'Active');
        if (idx === -1) return prev;
        const copy = [...prev];
        copy[idx] = { ...copy[idx], status: 'Archived' };
        return copy;
      });
      setAppState('data');
      pushLog('OrderController: AsyncData updated cleanly via AsyncValue.guard');
      showToast('Latest order archived');
    }, 400);
  };

  const handleBlocSignIn = () => {
    if (authPhase === 'loading') {
      setDroppableBlockedTaps((c) => c + 1);
      pushLog('bloc_concurrency(droppable): Ignored duplicate AuthLoginSubmitted tap');
      return;
    }
    setAuthPhase('loading');
    pushLog('AuthBloc.add(AuthLoginSubmitted) -> emitting AuthLoading');
    setTimeout(() => {
      setAuthPhase('authenticated');
      pushLog('AuthBloc emitted AuthAuthenticated("usr_momken_84")');
      showToast('Signed in via AuthBloc');
    }, 650);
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

  const renderTreeNodes = (node: WidgetTreeNode, depth = 0) => (
    <div key={node.id} className="space-y-1">
      <div
        style={{ paddingLeft: `${depth * 14}px` }}
        className="flex items-center justify-between gap-2 py-0.5 text-xs"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-mono text-slate-400">{depth > 0 ? '└' : '•'}</span>
          <span
            className={`truncate font-mono font-medium ${
              node.warning ? 'text-amber-700' : 'text-slate-800'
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
      </div>
      {node.children?.map((child) => renderTreeNodes(child, depth + 1))}
    </div>
  );

  const renderDeviceScreenBody = () => {
    // 1. Null-safety simulated runtime crash if user tests null edge while bang operator exists
    if (appState === 'null_edge' && simulation.hasBangOperator) {
      return (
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
                onClick={onApplyQuickFixes}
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
      );
    }

    // 2. Loading State
    if (appState === 'loading') {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <RefreshCw className="h-7 w-7 animate-spin text-sky-600" />
          <div className="font-medium">
            {simulation.scenarioKind === 'riverpod_orders'
              ? 'AsyncLoading<List<OrderEntity>>'
              : simulation.scenarioKind === 'bloc_auth'
                ? 'AuthLoading'
                : 'Building frame...'}
          </div>
          <p className={`text-xs ${mutedText}`}>
            Simulating asynchronous state emission
          </p>
        </div>
      );
    }

    // 3. Error State
    if (appState === 'error') {
      return (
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
              pushLog('User tapped Retry -> recovered state');
            }}
            className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          >
            Retry Request
          </button>
        </div>
      );
    }

    // 4. Empty State
    if (appState === 'empty') {
      return (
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
      );
    }

    // 5. Scenario: Checkout Page
    if (simulation.scenarioKind === 'checkout') {
      const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.qty, 0);
      return (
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
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    simulation.hasDeprecatedOpacity
                      ? 'border-sky-300/70 bg-sky-500/15 text-sky-900 dark:text-sky-200'
                      : 'border-sky-600/20 bg-sky-600/10 text-sky-800 dark:text-sky-200'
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
                              prev.map((p) => (p.id === item.id ? { ...p, qty: p.qty + 1 } : p))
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
              </>
            )}
          </div>

          {!checkoutDone && (
            <div className="mt-3 border-t border-slate-200/70 pt-2.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className={mutedText}>Order Total</span>
                <span className="font-mono font-bold tabular-nums">${subtotal}.00</span>
              </div>
              <button
                type="button"
                onClick={handleCheckoutSubmit}
                className="w-full rounded-lg bg-sky-700 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                {simulation.extractedButtons[0] ?? 'Confirm Purchase'}
              </button>
            </div>
          )}
        </div>
      );
    }

    // 6. Scenario: Riverpod Orders Controller
    if (simulation.scenarioKind === 'riverpod_orders') {
      const visibleOrders =
        orderFilter === 'All'
          ? orders
          : orders.filter((o) => o.status === orderFilter);

      return (
        <div className={`flex h-full flex-col justify-between p-3.5 ${scaleFactorClass}`}>
          <div className="space-y-3 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div className={`flex items-center gap-1 rounded-lg p-1 ${subSurfaceBg} border`}>
                {(['All', 'Active', 'Archived'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setOrderFilter(tab)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                      orderFilter === tab
                        ? 'bg-sky-700 text-white'
                        : `${mutedText} hover:text-slate-900`
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[10px] text-emerald-700">
                CancelToken active
              </span>
            </div>

            <div className="space-y-2">
              {visibleOrders.map((order) => (
                <div
                  key={order.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${subSurfaceBg}`}
                >
                  <div>
                    <div className="font-mono text-xs font-semibold">{order.id}</div>
                    <div className={`text-[11px] ${mutedText}`}>{order.customer}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-xs font-semibold tabular-nums">
                      {order.total}
                    </div>
                    <div
                      className={`text-[10px] font-medium ${
                        order.status === 'Active' ? 'text-sky-700' : mutedText
                      }`}
                    >
                      {order.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleArchiveLatestOrder}
            className="mt-3 w-full rounded-lg bg-sky-700 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            {simulation.extractedButtons[0] ?? 'Archive Latest'}
          </button>
        </div>
      );
    }

    // 7. Scenario: BLoC + Freezed Auth
    if (simulation.scenarioKind === 'bloc_auth') {
      return (
        <div className={`flex h-full flex-col justify-between p-4 ${scaleFactorClass}`}>
          {authPhase === 'authenticated' ? (
            <div className="my-auto space-y-3 text-center">
              <ShieldCheck className="mx-auto h-9 w-9 text-emerald-600" />
              <div className="font-semibold">AuthAuthenticated</div>
              <div className={`font-mono text-xs ${mutedText}`}>userId: usr_momken_84</div>
              <p className={`text-xs ${mutedText}`}>
                Secured via flutter_secure_storage &amp; droppable() transformer.
              </p>
              <button
                type="button"
                onClick={() => {
                  setAuthPhase('idle');
                  setDroppableBlockedTaps(0);
                  pushLog('AuthBloc emitted AuthIdle (signed out)');
                }}
                className={`w-full rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  isDark
                    ? 'border-slate-600 text-slate-100 hover:bg-slate-800'
                    : 'border-slate-300 text-slate-900 hover:bg-slate-100'
                }`}
              >
                Sign Out
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div>
                  <div className="font-display text-base font-bold">Enterprise Sign In</div>
                  <p className={`mt-0.5 text-xs ${mutedText}`}>
                    BLoC 9.x · droppable() duplicate tap guard
                  </p>
                </div>

                <div className="space-y-2">
                  <div>
                    <label
                      htmlFor="sim-auth-email"
                      className={`mb-1 block text-[11px] font-medium ${mutedText}`}
                    >
                      Work Email
                    </label>
                    <input
                      id="sim-auth-email"
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-xs focus:border-sky-600 focus:outline-none ${subSurfaceBg}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sim-auth-pw"
                      className={`mb-1 block text-[11px] font-medium ${mutedText}`}
                    >
                      Password
                    </label>
                    <input
                      id="sim-auth-pw"
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-xs focus:border-sky-600 focus:outline-none ${subSurfaceBg}`}
                    />
                  </div>
                </div>

                {droppableBlockedTaps > 0 && (
                  <div className="rounded-md bg-sky-50 px-2.5 py-1.5 font-mono text-[11px] text-sky-800">
                    droppable() dropped {droppableBlockedTaps} duplicate tap
                    {droppableBlockedTaps > 1 ? 's' : ''}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleBlocSignIn}
                className="mt-4 w-full rounded-lg bg-sky-700 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                {authPhase === 'loading' ? 'Signing In (AuthLoading)...' : 'Submit Sign In'}
              </button>
            </>
          )}
        </div>
      );
    }

    // 8. Custom / Live Edited Dart Buffer Preview
    return (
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
              Add Text(&apos;...&apos;) or ElevatedButton widgets in the editor to render live elements.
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
                pushLog(`onPressed: ${btnLabel}`);
                showToast(`Tapped "${btnLabel}"`);
              }}
              className="w-full rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              {btnLabel}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white">
      {/* Simulator Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Flutter Device Preview &amp; State Simulator
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{activeDevice.label}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeDevice.width}×{activeDevice.height}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeDevice.targetHz}Hz target</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                simulation.performance.jankRisk === 'critical'
                  ? 'font-semibold text-red-700'
                  : simulation.performance.jankRisk === 'elevated'
                    ? 'font-semibold text-amber-700'
                    : 'font-semibold text-emerald-700'
              }
            >
              {simulation.performance.estimatedFrameMs} ms/frame ({simulation.performance.estimatedFps}{' '}
              FPS)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {quickFixCount > 0 && onApplyQuickFixes && (
            <button
              type="button"
              onClick={() => {
                onApplyQuickFixes();
                pushLog(`Applied ${quickFixCount} quick fixes and hot-reloaded`);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="tabular-nums">Fix &amp; Reload ({quickFixCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleHotReload}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5 text-sky-700" />
            <span>Hot Reload</span>
          </button>
          <button
            type="button"
            onClick={handleResetSimulation}
            aria-label="Reset simulation state"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Interactive Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
          {SIMULATED_DEVICES.map((dev) => (
            <button
              key={dev.id}
              type="button"
              onClick={() => setDeviceId(dev.id)}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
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

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="sim-state-select" className="sr-only">
            Simulated App State
          </label>
          <select
            id="sim-state-select"
            value={appState}
            onChange={(e) => {
              const next = e.target.value as SimulatedAppState;
              setAppState(next);
              pushLog(`Switched simulated state -> ${next}`);
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="data">State: Data / Idle</option>
            <option value="loading">State: Loading</option>
            <option value="empty">State: Empty</option>
            <option value="error">State: Sealed Failure</option>
            <option value="null_edge">State: Null Edge Case</option>
          </select>

          <button
            type="button"
            onClick={() =>
              setTextScale((prev) => (prev === 1 ? 1.3 : prev === 1.3 ? 1.6 : 1))
            }
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 tabular-nums hover:bg-slate-50"
          >
            <span>Text {textScale.toFixed(1)}x</span>
          </button>

          <button
            type="button"
            onClick={() => setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={themeMode === 'light' ? 'Switch device to dark theme' : 'Switch device to light theme'}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {themeMode === 'light' ? (
              <Sun className="h-3.5 w-3.5 text-amber-600" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-sky-700" />
            )}
            <span>{themeMode === 'light' ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPerfOverlay((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              showPerfOverlay
                ? 'border-sky-700 bg-sky-50 text-sky-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>Perf Overlay</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSemanticsOverlay((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              showSemanticsOverlay
                ? 'border-sky-700 bg-sky-50 text-sky-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Semantics</span>
          </button>

          <button
            type="button"
            onClick={() => setOrientation((prev) => (prev === 'portrait' ? 'landscape' : 'portrait'))}
            aria-label={`Toggle device orientation (current: ${orientation})`}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              orientation === 'landscape'
                ? 'border-sky-700 bg-sky-50 text-sky-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RectangleHorizontal className="h-3.5 w-3.5" />
            <span>{orientation === 'portrait' ? 'Portrait' : 'Landscape'}</span>
          </button>
        </div>
      </div>

      {/* Main Viewport: Device + Inspector */}
      <div
        className={`grid grid-cols-1 divide-y divide-slate-200 ${
          layout === 'expanded' ? 'lg:grid-cols-12 lg:divide-x lg:divide-y-0' : ''
        }`}
      >
        {/* Device Bezel Stage */}
        <div
          className={`flex flex-col items-center justify-center bg-slate-100/70 p-4 sm:p-6 ${
            layout === 'expanded' ? 'lg:col-span-6' : ''
          }`}
        >
          <div
            data-testid="flutter-device-frame"
            className={`${frameWidthClass} overflow-hidden rounded-[2rem] border-[6px] border-slate-900 bg-slate-900 shadow-lg`}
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
              <span className="font-display text-sm font-semibold">{simulation.appBarTitle}</span>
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

            {/* Simulated Flutter Body */}
            <div
              className={`relative overflow-hidden ${surfaceBg} ${
                orientation === 'landscape' ? 'h-[280px]' : 'h-[370px]'
              }`}
            >
              {renderDeviceScreenBody()}

              {showSemanticsOverlay && (
                <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-sky-500/80 bg-sky-500/5 p-2">
                  <div className="flex items-center justify-between font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    <span>SemanticsNode: Tap Targets ≥48dp</span>
                    <span>Scale {textScale.toFixed(1)}x</span>
                  </div>
                </div>
              )}

              {deviceSnackbar && (
                <div className="absolute inset-x-3 bottom-3 rounded-lg bg-slate-950 px-3 py-2 text-xs font-medium text-white shadow-md">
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
        </div>

        {/* Widget Inspector, Frame Budget & Runtime Event Log */}
        <div
          className={`flex flex-col divide-y divide-slate-200 ${
            layout === 'expanded' ? 'lg:col-span-6' : ''
          }`}
        >
          {/* Frame Budget Summary */}
          <div className="bg-slate-50/50 p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
              <span>Frame Budget ({activeDevice.targetHz}Hz Target)</span>
              <span className="font-mono tabular-nums">
                {simulation.performance.estimatedFrameMs}ms / {simulation.performance.budgetMs}ms
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-4 border-t border-slate-200 pt-3 text-xs">
              <div>
                <div className="text-slate-500">UI Thread</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {simulation.performance.uiThreadMs} ms
                </div>
              </div>
              <div>
                <div className="text-slate-500">Raster Thread</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {simulation.performance.rasterThreadMs} ms
                </div>
              </div>
              <div>
                <div className="text-slate-500">Retained Handles</div>
                <div
                  className={`font-mono font-semibold tabular-nums ${
                    simulation.performance.retainedHandles > 0
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {simulation.performance.retainedHandles}
                </div>
              </div>
            </div>
          </div>

          {/* Live Widget Tree */}
          <div className="p-5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Simulated Widget Element Tree
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Reload #{reloadNonce}
              </span>
            </div>
            <div className="space-y-0.5">{renderTreeNodes(simulation.widgetTree)}</div>
          </div>

          {/* Runtime Action Log */}
          <div className="p-5">
            <div className="mb-2 text-xs font-semibold text-slate-900">
              Interactive Simulation Event Log
            </div>
            <ul className="space-y-1.5 font-mono text-[11px] text-slate-600">
              {eventLog.map((entry, idx) => (
                <li key={`${entry}-${idx}`} className="truncate">
                  {idx === 0 ? '› ' : '· '}
                  {entry}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
