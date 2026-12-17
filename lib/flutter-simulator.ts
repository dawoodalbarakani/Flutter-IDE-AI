import { AnalysisSummary, runFullStaticAudit } from './flutter-analyzer';

export type SimulatedDeviceId = 'iphone-16-pro' | 'pixel-9-pro' | 'ipad-mini';
export type SimulatedThemeMode = 'light' | 'dark';
export type SimulatedAppState = 'data' | 'loading' | 'empty' | 'error' | 'null_edge';
export type SimulatedScenarioKind = 'checkout' | 'riverpod_orders' | 'bloc_auth' | 'custom';

export interface SimulatedDeviceSpec {
  id: SimulatedDeviceId;
  label: string;
  platform: 'iOS' | 'Android' | 'iPadOS';
  width: number;
  height: number;
  targetHz: 60 | 120;
}

export const SIMULATED_DEVICES: SimulatedDeviceSpec[] = [
  {
    id: 'iphone-16-pro',
    label: 'iPhone 16 Pro',
    platform: 'iOS',
    width: 393,
    height: 852,
    targetHz: 120,
  },
  {
    id: 'pixel-9-pro',
    label: 'Pixel 9 Pro',
    platform: 'Android',
    width: 412,
    height: 915,
    targetHz: 120,
  },
  {
    id: 'ipad-mini',
    label: 'iPad Mini',
    platform: 'iPadOS',
    width: 744,
    height: 1133,
    targetHz: 60,
  },
];

export interface WidgetTreeNode {
  id: string;
  widget: string;
  note?: string;
  warning?: boolean;
  children?: WidgetTreeNode[];
}

export interface PerformanceBudgetMetrics {
  estimatedFrameMs: number;
  budgetMs: number;
  estimatedFps: number;
  jankRisk: 'nominal' | 'elevated' | 'critical';
  uiThreadMs: number;
  rasterThreadMs: number;
  retainedHandles: number;
  rebuildWarnings: string[];
}

export interface FlutterSimulationModel {
  scenarioKind: SimulatedScenarioKind;
  screenName: string;
  appBarTitle: string;
  detectedStateManagement: string;
  extractedTexts: string[];
  extractedButtons: string[];
  hasShrinkWrapTrap: boolean;
  hasBangOperator: boolean;
  hasDeprecatedOpacity: boolean;
  hasUnclosedController: boolean;
  hasAsyncContextGap: boolean;
  hasCallbackRefWatch: boolean;
  hasWillPopScope: boolean;
  hasDroppableConcurrency: boolean;
  hasCancelTokenDispose: boolean;
  widgetTree: WidgetTreeNode;
  performance: PerformanceBudgetMetrics;
  audit: AnalysisSummary;
}

function extractScreenName(dartCode: string): string {
  const classMatch = dartCode.match(
    /class\s+([A-Z][A-Za-z0-9_]*)\s+extends\s+(?:ConsumerStatefulWidget|ConsumerWidget|StatefulWidget|StatelessWidget|Bloc<[A-Za-z0-9_,\s]+>|_\$[A-Za-z0-9_]+)/
  );
  if (classMatch?.[1]) return classMatch[1];

  const genericClassMatch = dartCode.match(/class\s+([A-Z][A-Za-z0-9_]*)/);
  return genericClassMatch?.[1] ?? 'FlutterPreviewScreen';
}

function extractQuotedTexts(dartCode: string): string[] {
  const results: string[] = [];
  const textRegex = /Text\(\s*(?:const\s+)?['"]([^'"\n]{1,60})['"]/g;
  let match: RegExpExecArray | null;
  while ((match = textRegex.exec(dartCode)) !== null) {
    const val = match[1].trim();
    if (val && !results.includes(val)) {
      results.push(val);
    }
  }
  return results.slice(0, 8);
}

function extractButtonLabels(dartCode: string): string[] {
  const results: string[] = [];
  const btnRegex =
    /(?:ElevatedButton|FilledButton|OutlinedButton|TextButton)[\s\S]{0,180}?Text\(\s*(?:const\s+)?['"]([^'"\n]{1,40})['"]\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = btnRegex.exec(dartCode)) !== null) {
    const label = match[1].trim();
    if (label && !results.includes(label)) {
      results.push(label);
    }
  }
  return results.slice(0, 4);
}

function detectScenarioKind(dartCode: string, screenName: string): SimulatedScenarioKind {
  const lower = `${screenName}\n${dartCode}`.toLowerCase();
  if (lower.includes('checkoutpage') || lower.includes('confirm purchase') || lower.includes('couponcode')) {
    return 'checkout';
  }
  if (lower.includes('ordercontroller') || lower.includes('ordersheader') || lower.includes('archiveorder')) {
    return 'riverpod_orders';
  }
  if (lower.includes('authbloc') || lower.includes('authloginsubmitted') || lower.includes('authauthenticated')) {
    return 'bloc_auth';
  }
  return 'custom';
}

export function buildFlutterSimulation(
  dartCode: string,
  pubspecYaml: string = '',
  device: SimulatedDeviceSpec = SIMULATED_DEVICES[0]
): FlutterSimulationModel {
  const audit = runFullStaticAudit(dartCode, pubspecYaml);
  const screenName = extractScreenName(dartCode);
  const scenarioKind = detectScenarioKind(dartCode, screenName);
  const extractedTexts = extractQuotedTexts(dartCode);
  const extractedButtons = extractButtonLabels(dartCode);

  const hasShrinkWrapTrap = /shrinkWrap\s*:\s*true/.test(dartCode);
  const hasBangOperator = /\w+!(?![=])/.test(dartCode);
  const hasDeprecatedOpacity = /\.withOpacity\s*\(/.test(dartCode) || /\bOpacity\s*\(/.test(dartCode);
  const hasUnclosedController = audit.diagnostics.some(
    (d) => d.ruleId === 'missing_controller_dispose'
  );
  const hasAsyncContextGap = audit.diagnostics.some(
    (d) => d.ruleId === 'use_build_context_synchronously'
  );
  const hasCallbackRefWatch = audit.diagnostics.some(
    (d) => d.ruleId === 'riverpod_watch_in_callback'
  );
  const hasWillPopScope = /\bWillPopScope\b/.test(dartCode);
  const hasDroppableConcurrency = /droppable\s*\(/.test(dartCode);
  const hasCancelTokenDispose = /ref\.onDispose\s*\(/.test(dartCode);

  // Build deterministic widget tree inspection structure
  const bodyChildren: WidgetTreeNode[] = [];
  if (hasDeprecatedOpacity) {
    bodyChildren.push({
      id: 'node-banner',
      widget: 'Container',
      note: /\.withOpacity\s*\(/.test(dartCode)
        ? 'Color.withOpacity() deprecated (use .withValues)'
        : 'Opacity saveLayer pass',
      warning: true,
    });
  }
  if (/ListView\.builder/.test(dartCode) || scenarioKind === 'riverpod_orders') {
    bodyChildren.push({
      id: 'node-list',
      widget: 'ListView.builder',
      note: hasShrinkWrapTrap ? 'shrinkWrap: true · O(N) layout pass' : 'Sliver / lazy viewport',
      warning: hasShrinkWrapTrap,
    });
  }
  if (/TextEditingController|TextField|TextFormField/.test(dartCode) || scenarioKind === 'bloc_auth') {
    bodyChildren.push({
      id: 'node-input',
      widget: 'TextField',
      note: hasUnclosedController ? 'Missing controller.dispose()' : 'Lifecycle managed',
      warning: hasUnclosedController,
    });
  }
  if (extractedButtons.length > 0 || scenarioKind !== 'custom') {
    bodyChildren.push({
      id: 'node-cta',
      widget: /FilledButton/.test(dartCode) ? 'FilledButton' : 'ElevatedButton',
      note: hasCallbackRefWatch ? 'Calls ref.watch() in onPressed' : 'ref.read() / Bloc.add()',
      warning: hasCallbackRefWatch,
    });
  }

  const rootChildren: WidgetTreeNode[] = [
    {
      id: 'node-scaffold',
      widget: 'Scaffold',
      children: [
        {
          id: 'node-appbar',
          widget: 'AppBar',
          note: extractedTexts[0] ?? screenName,
        },
        {
          id: 'node-body',
          widget: /Column\s*\(/.test(dartCode) ? 'Column' : 'SafeArea',
          children: bodyChildren,
        },
      ],
    },
  ];

  const widgetTree: WidgetTreeNode = {
    id: 'node-root',
    widget: hasWillPopScope ? 'WillPopScope (Deprecated)' : screenName,
    warning: hasWillPopScope,
    children: hasWillPopScope
      ? rootChildren
      : rootChildren[0].children,
  };

  // Frame budget estimation grounded strictly in detected static traps
  const budgetMs = Number((1000 / device.targetHz).toFixed(1));
  let uiThreadMs = 2.4;
  let rasterThreadMs = 1.8;
  const rebuildWarnings: string[] = [];

  if (hasShrinkWrapTrap) {
    uiThreadMs += 9.8;
    rasterThreadMs += 4.2;
    rebuildWarnings.push('ListView(shrinkWrap: true) forces full O(N) child layout on every frame.');
  }
  if (hasDeprecatedOpacity) {
    rasterThreadMs += 3.1;
    rebuildWarnings.push('SaveLayer / legacy alpha blending increases GPU raster passes.');
  }
  if (hasCallbackRefWatch) {
    uiThreadMs += 1.9;
    rebuildWarnings.push('ref.watch() inside onPressed subscribes during event callback.');
  }
  if (hasAsyncContextGap) {
    rebuildWarnings.push('Async gap before Navigator.of(context) lacks context.mounted check.');
  }
  if (hasUnclosedController) {
    rebuildWarnings.push('TextEditingController is never disposed in State.dispose().');
  }

  uiThreadMs = Number(uiThreadMs.toFixed(1));
  rasterThreadMs = Number(rasterThreadMs.toFixed(1));
  const estimatedFrameMs = Number((uiThreadMs + rasterThreadMs).toFixed(1));
  const estimatedFps = Math.min(
    device.targetHz,
    Math.max(18, Math.round(1000 / Math.max(estimatedFrameMs, 1000 / device.targetHz)))
  );

  let jankRisk: PerformanceBudgetMetrics['jankRisk'] = 'nominal';
  if (estimatedFrameMs > 16.6) {
    jankRisk = 'critical';
  } else if (estimatedFrameMs > budgetMs) {
    jankRisk = 'elevated';
  }

  const appBarTitle =
    scenarioKind === 'checkout'
      ? 'Checkout'
      : scenarioKind === 'riverpod_orders'
        ? 'Orders'
        : scenarioKind === 'bloc_auth'
          ? 'Sign In'
          : extractedTexts[0] ?? screenName;

  return {
    scenarioKind,
    screenName,
    appBarTitle,
    detectedStateManagement: audit.detectedStateManagement,
    extractedTexts,
    extractedButtons,
    hasShrinkWrapTrap,
    hasBangOperator,
    hasDeprecatedOpacity,
    hasUnclosedController,
    hasAsyncContextGap,
    hasCallbackRefWatch,
    hasWillPopScope,
    hasDroppableConcurrency,
    hasCancelTokenDispose,
    widgetTree,
    performance: {
      estimatedFrameMs,
      budgetMs,
      estimatedFps,
      jankRisk,
      uiThreadMs,
      rasterThreadMs,
      retainedHandles: hasUnclosedController ? 1 : 0,
      rebuildWarnings,
    },
    audit,
  };
}
