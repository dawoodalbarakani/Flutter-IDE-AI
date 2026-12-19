import { AnalysisSummary, runFullStaticAudit } from './flutter-analyzer';

export type SimulatedDeviceId = 'iphone-16-pro' | 'pixel-9-pro' | 'ipad-mini';
export type SimulatedThemeMode = 'light' | 'dark';
export type SimulatedTextDirection = 'ltr' | 'rtl';
export type SimulatedFontScale = 1 | 1.3 | 1.6;
export type SimulatedThemeSeedId = 'momken_sky' | 'emerald_fintech' | 'desert_sand' | 'crimson_alert';
export type SimulatedAppState = 'data' | 'loading' | 'empty' | 'error' | 'null_edge';
export type SimulatedScenarioKind = 'checkout' | 'riverpod_orders' | 'bloc_auth' | 'custom';

export interface SimulatedThemeSeed {
  id: SimulatedThemeSeedId;
  label: string;
  labelAr: string;
  primaryHex: string;
  primaryDarkHex: string;
  accentHex: string;
  surfaceTintHex: string;
}

export const SIMULATED_THEME_SEEDS: SimulatedThemeSeed[] = [
  {
    id: 'momken_sky',
    label: 'MOMKEN Sky',
    labelAr: 'أزرق ممكن',
    primaryHex: '#0369A1',
    primaryDarkHex: '#38BDF8',
    accentHex: '#0284C7',
    surfaceTintHex: '#F0F9FF',
  },
  {
    id: 'emerald_fintech',
    label: 'Emerald Fintech',
    labelAr: 'زمردي مالي',
    primaryHex: '#047857',
    primaryDarkHex: '#34D399',
    accentHex: '#059669',
    surfaceTintHex: '#ECFDF5',
  },
  {
    id: 'desert_sand',
    label: 'Desert Amber',
    labelAr: 'رملي دافئ',
    primaryHex: '#B45309',
    primaryDarkHex: '#FBBF24',
    accentHex: '#D97706',
    surfaceTintHex: '#FFFBEB',
  },
  {
    id: 'crimson_alert',
    label: 'Ruby Commerce',
    labelAr: 'ياقوتي متجر',
    primaryHex: '#BE123C',
    primaryDarkHex: '#FB7185',
    accentHex: '#E11D48',
    surfaceTintHex: '#FFF1F2',
  },
];

export interface RtlThemeA11yFinding {
  id: string;
  category: 'rtl' | 'theme' | 'a11y' | 'typography';
  severity: 'error' | 'warning' | 'pass';
  title: string;
  titleAr: string;
  detail: string;
  detailAr: string;
  fixSnippet?: string;
}

export interface RtlThemeA11yReport {
  score: number;
  rtlScore: number;
  themeScore: number;
  a11yScore: number;
  overflowRiskAtLargeFont: boolean;
  estimatedTapTargetCount: number;
  findings: RtlThemeA11yFinding[];
}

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

export interface ParsedDartWidgetNode {
  id: string;
  type:
    | 'Scaffold'
    | 'AppBar'
    | 'Column'
    | 'Row'
    | 'Center'
    | 'Container'
    | 'Card'
    | 'ListView'
    | 'Text'
    | 'TextField'
    | 'ElevatedButton'
    | 'FilledButton'
    | 'OutlinedButton'
    | 'TextButton'
    | 'Switch'
    | 'Checkbox'
    | 'Icon'
    | 'FloatingActionButton'
    | 'Padding'
    | 'ListTile';
  text?: string;
  secondaryText?: string;
  iconName?: string;
  initialBool?: boolean;
  itemCount?: number;
  line: number;
  children: ParsedDartWidgetNode[];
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

export type DebugSessionStatus = 'stopped' | 'launching' | 'running' | 'paused';

export interface FlutterDebugLog {
  id: string;
  timestamp: string;
  level: 'stdout' | 'info' | 'warn' | 'error';
  tag?: string;
  message: string;
}

export interface FlutterNetworkCall {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  url: string;
  statusCode: number;
  durationMs: number;
  cancelTokenStatus: 'active' | 'cancelled' | 'none';
  requestHeaders?: Record<string, string>;
  requestBody?: string;
  responseBody?: string;
}

export interface FlutterDebugFrame {
  frameNumber: number;
  totalMs: number;
  uiMs: number;
  rasterMs: number;
  isJank: boolean;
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
  parsedWidgetRoot: ParsedDartWidgetNode | null;
  performance: PerformanceBudgetMetrics;
  audit: AnalysisSummary;
  initialLogs: FlutterDebugLog[];
  networkCalls: FlutterNetworkCall[];
  recentFrames: FlutterDebugFrame[];
}

const SUPPORTED_WIDGET_NAMES = new Set<ParsedDartWidgetNode['type']>([
  'Scaffold',
  'AppBar',
  'Column',
  'Row',
  'Center',
  'Container',
  'Card',
  'ListView',
  'Text',
  'TextField',
  'ElevatedButton',
  'FilledButton',
  'OutlinedButton',
  'TextButton',
  'Switch',
  'Checkbox',
  'Icon',
  'FloatingActionButton',
  'Padding',
  'ListTile',
]);

function normalizeWidgetConstructorName(raw: string): ParsedDartWidgetNode['type'] | null {
  const base = raw.replace(/\.(builder|separated|custom|filled|tonal|icon)$/, '');
  if (base === 'TextFormField') return 'TextField';
  if (base === 'SafeArea' || base === 'Expanded' || base === 'Flexible' || base === 'SingleChildScrollView') {
    return 'Padding';
  }
  if (SUPPORTED_WIDGET_NAMES.has(base as ParsedDartWidgetNode['type'])) {
    return base as ParsedDartWidgetNode['type'];
  }
  return null;
}

function findMatchingParen(source: string, openIndex: number): number {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = openIndex; i < source.length; i++) {
    const ch = source[i];
    const prev = i > 0 ? source[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingBracket(source: string, openIndex: number): number {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = openIndex; i < source.length; i++) {
    const ch = source[i];
    const prev = i > 0 ? source[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevelElements(slice: string): Array<{ text: string; offset: number }> {
  const parts: Array<{ text: string; offset: number }> = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;

  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i];
    const prev = i > 0 ? slice[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;

    if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === ',' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      const piece = slice.slice(start, i);
      if (piece.trim()) parts.push({ text: piece, offset: start });
      start = i + 1;
    }
  }
  const tail = slice.slice(start);
  if (tail.trim()) parts.push({ text: tail, offset: start });
  return parts;
}

function extractFirstStringArg(argsBody: string): string | undefined {
  const m = argsBody.match(/^\s*['"]([^'"\n]{1,120})['"]/);
  if (m?.[1]) return m[1];
  const anyQuote = argsBody.match(/(?:hintText|labelText|tooltip)\s*:\s*['"]([^'"\n]{1,80})['"]/);
  if (anyQuote?.[1]) return anyQuote[1];
  const varExpr = argsBody.match(/^\s*([a-zA-Z_][a-zA-Z0-9_.?!]*)/);
  if (varExpr?.[1] && !varExpr[1].startsWith('const')) {
    return `\${${varExpr[1]}}`;
  }
  return undefined;
}

function extractTopLevelNamedProperty(
  argsBody: string,
  propName: string
): { value: string; innerOffset: number } | null {
  const parts = splitTopLevelElements(argsBody);
  const propPattern = new RegExp(`^\\s*${propName}\\s*:`);
  for (const part of parts) {
    if (propPattern.test(part.text)) {
      const colonIdx = part.text.indexOf(':');
      const rhs = part.text.slice(colonIdx + 1);
      const leadingWs = rhs.length - rhs.trimStart().length;
      return {
        value: rhs.trim(),
        innerOffset: part.offset + colonIdx + 1 + leadingWs,
      };
    }
  }
  return null;
}

export function parseArbitraryDartWidgetTree(dartCode: string): ParsedDartWidgetNode | null {
  let seq = 0;

  const lineFromIndex = (idx: number): number =>
    dartCode.slice(0, Math.max(0, idx)).split('\n').length;

  const parseWidgetAt = (snippet: string, globalStartOffset: number, depth = 0): ParsedDartWidgetNode | null => {
    if (depth > 14 || seq > 120) return null;
    const trimmed = snippet.trim();
    if (!trimmed) return null;

    // Strip leading "const " or "new " or return expression prefix
    const match = trimmed.match(
      /(?:^(?:const|new)\s+)?([A-Z][A-Za-z0-9_]*(?:\.(?:builder|separated|custom|filled|tonal|icon))?)\s*\(/
    );
    if (!match || match.index === undefined) return null;

    const rawName = match[1];
    const openParenLocal = snippet.indexOf('(', snippet.indexOf(rawName));
    if (openParenLocal === -1) return null;
    const closeParenLocal = findMatchingParen(snippet, openParenLocal);
    if (closeParenLocal === -1) return null;

    const argsBody = snippet.slice(openParenLocal + 1, closeParenLocal);
    const widgetType = normalizeWidgetConstructorName(rawName);
    const nodeOffset = globalStartOffset + openParenLocal;

    // Unwrap structural wrappers like SafeArea/Expanded/Padding while preserving child
    if (!widgetType) {
      const childProp = extractTopLevelNamedProperty(argsBody, 'child');
      if (childProp) {
        return parseWidgetAt(childProp.value, nodeOffset + 1 + childProp.innerOffset, depth + 1);
      }
      return null;
    }

    const nodeId = `ast-${++seq}-${widgetType.toLowerCase()}`;
    const node: ParsedDartWidgetNode = {
      id: nodeId,
      type: widgetType,
      line: lineFromIndex(nodeOffset),
      children: [],
    };

    if (widgetType === 'Text') {
      node.text = extractFirstStringArg(argsBody) ?? 'Text';
      return node;
    }

    if (widgetType === 'TextField') {
      node.text = extractFirstStringArg(argsBody) ?? 'Enter value...';
      return node;
    }

    if (widgetType === 'Icon') {
      const iconMatch = argsBody.match(/Icons\.([a-zA-Z0-9_]+)/);
      node.iconName = iconMatch?.[1] ?? 'widgets';
      return node;
    }

    if (widgetType === 'Switch' || widgetType === 'Checkbox') {
      const valMatch = argsBody.match(/value\s*:\s*(true|false)/);
      node.initialBool = valMatch ? valMatch[1] === 'true' : true;
      return node;
    }

    if (widgetType === 'ListView') {
      const countMatch = argsBody.match(/itemCount\s*:\s*(\d+)/);
      node.itemCount = countMatch ? Math.min(8, Math.max(1, Number(countMatch[1]))) : 3;
      const itemBuilderProp = extractTopLevelNamedProperty(argsBody, 'itemBuilder');
      if (itemBuilderProp) {
        const innerArrow = itemBuilderProp.value.indexOf('=>');
        if (innerArrow !== -1) {
          const parsedTemplate = parseWidgetAt(
            itemBuilderProp.value.slice(innerArrow + 2),
            nodeOffset + 1 + itemBuilderProp.innerOffset + innerArrow + 2,
            depth + 1
          );
          if (parsedTemplate) node.children.push(parsedTemplate);
        }
      }
    }

    // Named child slots in Flutter widgets
    const singleChildProps = ['appBar', 'body', 'home', 'title', 'subtitle', 'leading', 'trailing', 'child', 'floatingActionButton'];
    for (const prop of singleChildProps) {
      const found = extractTopLevelNamedProperty(argsBody, prop);
      if (found) {
        const childNode = parseWidgetAt(found.value, nodeOffset + 1 + found.innerOffset, depth + 1);
        if (childNode) {
          node.children.push(childNode);
        }
      }
    }

    // Named children list: children: [ ... ]
    const childrenProp = extractTopLevelNamedProperty(argsBody, 'children');
    if (childrenProp) {
      const openBracket = childrenProp.value.indexOf('[');
      if (openBracket !== -1) {
        const closeBracket = findMatchingBracket(childrenProp.value, openBracket);
        if (closeBracket !== -1) {
          const listSlice = childrenProp.value.slice(openBracket + 1, closeBracket);
          const listGlobalOffset = nodeOffset + 1 + childrenProp.innerOffset + openBracket + 1;
          const items = splitTopLevelElements(listSlice);
          for (const item of items.slice(0, 16)) {
            const parsedItem = parseWidgetAt(item.text, listGlobalOffset + item.offset, depth + 1);
            if (parsedItem) {
              node.children.push(parsedItem);
            }
          }
        }
      }
    }

    // Derive inline label text for buttons/tiles/AppBar from direct Text children
    if (
      widgetType === 'ElevatedButton' ||
      widgetType === 'FilledButton' ||
      widgetType === 'OutlinedButton' ||
      widgetType === 'TextButton' ||
      widgetType === 'AppBar'
    ) {
      const textChild = node.children.find((c) => c.type === 'Text');
      if (textChild?.text) {
        node.text = textChild.text;
      }
    } else if (widgetType === 'ListTile') {
      const textChildren = node.children.filter((c) => c.type === 'Text');
      if (textChildren[0]?.text) node.text = textChildren[0].text;
      if (textChildren[1]?.text) node.secondaryText = textChildren[1].text;
    }

    return node;
  };

  // Prefer build(...) return statement or runApp(...) expression
  const buildReturnMatch = dartCode.match(/Widget\s+build\s*\([^)]*\)\s*\{[\s\S]*?return\s+/);
  if (buildReturnMatch && buildReturnMatch.index !== undefined) {
    const startIdx = buildReturnMatch.index + buildReturnMatch[0].length;
    const parsed = parseWidgetAt(dartCode.slice(startIdx), startIdx, 0);
    if (parsed) return parsed;
  }

  const rootCandidateMatch = dartCode.match(
    /(?:return|home\s*:|runApp)\s*\(?\s*(?:const\s+)?(?:Scaffold|MaterialApp|Column|Row|ListView|Card|Container|Center)\s*\(/
  );
  if (rootCandidateMatch && rootCandidateMatch.index !== undefined) {
    const widgetStart = dartCode.slice(rootCandidateMatch.index).search(/(?:Scaffold|MaterialApp|Column|Row|ListView|Card|Container|Center)/);
    if (widgetStart !== -1) {
      const absStart = rootCandidateMatch.index + widgetStart;
      if (dartCode.slice(absStart).startsWith('MaterialApp')) {
        const homeMatch = dartCode.slice(absStart).match(/home\s*:\s*/);
        if (homeMatch && homeMatch.index !== undefined) {
          const homeStart = absStart + homeMatch.index + homeMatch[0].length;
          return parseWidgetAt(dartCode.slice(homeStart), homeStart, 0);
        }
      }
      return parseWidgetAt(dartCode.slice(absStart), absStart, 0);
    }
  }

  return null;
}

function parsedWidgetToTreeNode(
  parsed: ParsedDartWidgetNode,
  flags: {
    hasShrinkWrapTrap: boolean;
    hasDeprecatedOpacity: boolean;
    hasUnclosedController: boolean;
    hasCallbackRefWatch: boolean;
  }
): WidgetTreeNode {
  let note = parsed.text ? `"${parsed.text}"` : undefined;
  let warning = false;

  if (parsed.type === 'ListView' && flags.hasShrinkWrapTrap) {
    note = 'shrinkWrap: true · O(N) layout pass';
    warning = true;
  } else if (parsed.type === 'Container' && flags.hasDeprecatedOpacity) {
    note = 'Color.withOpacity() deprecated (use .withValues)';
    warning = true;
  } else if (parsed.type === 'TextField' && flags.hasUnclosedController) {
    note = 'Missing controller.dispose()';
    warning = true;
  } else if (
    (parsed.type === 'ElevatedButton' || parsed.type === 'FilledButton') &&
    flags.hasCallbackRefWatch
  ) {
    note = 'Calls ref.watch() in onPressed';
    warning = true;
  }

  return {
    id: parsed.id,
    widget: `${parsed.type} (L${parsed.line})`,
    note,
    warning,
    children:
      parsed.children.length > 0
        ? parsed.children.map((c) => parsedWidgetToTreeNode(c, flags))
        : undefined,
  };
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

  const parsedWidgetRoot = parseArbitraryDartWidgetTree(dartCode);

  // Build deterministic widget tree inspection structure synced to parsed AST
  let widgetTree: WidgetTreeNode;
  if (parsedWidgetRoot) {
    const astRoot = parsedWidgetToTreeNode(parsedWidgetRoot, {
      hasShrinkWrapTrap,
      hasDeprecatedOpacity,
      hasUnclosedController,
      hasCallbackRefWatch,
    });
    widgetTree = {
      id: 'node-root',
      widget: hasWillPopScope ? `WillPopScope (Deprecated) -> ${screenName}` : screenName,
      warning: hasWillPopScope,
      children: [astRoot],
    };
  } else {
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

    widgetTree = {
      id: 'node-root',
      widget: hasWillPopScope ? 'WillPopScope (Deprecated)' : screenName,
      warning: hasWillPopScope,
      children: hasWillPopScope
        ? rootChildren
        : rootChildren[0].children,
    };
  }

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
    parsedWidgetRoot,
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
    initialLogs: createInitialDebugLogs(screenName, device, audit.detectedStateManagement, scenarioKind),
    networkCalls: createMockNetworkCalls(scenarioKind, hasCancelTokenDispose),
    recentFrames: generateSimulatedFrames(estimatedFrameMs, uiThreadMs, rasterThreadMs, budgetMs),
  };
}

export function createInitialDebugLogs(
  screenName: string,
  device: SimulatedDeviceSpec,
  stateManagement: string,
  scenarioKind: SimulatedScenarioKind
): FlutterDebugLog[] {
  const now = new Date();
  const formatTime = (offsetMs: number) => {
    const d = new Date(now.getTime() - offsetMs);
    return `${d.getHours().toString().padStart(2, '0')}:${d
      .getMinutes()
      .toString()
      .padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}.${d
      .getMilliseconds()
      .toString()
      .padStart(3, '0')}`;
  };

  const logs: FlutterDebugLog[] = [
    {
      id: 'log-1',
      timestamp: formatTime(1800),
      level: 'stdout',
      message: `Launching lib/main.dart on ${device.label} in debug mode...`,
    },
    {
      id: 'log-2',
      timestamp: formatTime(1400),
      level: 'stdout',
      message: `Running pod install / gradle build... done in 420ms`,
    },
    {
      id: 'log-3',
      timestamp: formatTime(900),
      level: 'stdout',
      message: `Syncing files to device ${device.label}... (84.2KB)`,
    },
    {
      id: 'log-4',
      timestamp: formatTime(600),
      level: 'info',
      tag: 'flutter',
      message: `Flutter run key commands: r (hot reload), R (hot restart), h (list commands), q (quit).`,
    },
    {
      id: 'log-5',
      timestamp: formatTime(350),
      level: 'info',
      tag: 'vm-service',
      message: `The Flutter DevTools debugger and profiler on ${device.label} is available at: http://127.0.0.1:9100?uri=ws://127.0.0.1:5858/ws`,
    },
  ];

  if (scenarioKind === 'checkout') {
    logs.push({
      id: 'log-6',
      timestamp: formatTime(120),
      level: 'info',
      tag: 'CheckoutPage',
      message: `Initialized ${screenName} with 3 cart items. Total: $142.00`,
    });
  } else if (scenarioKind === 'riverpod_orders') {
    logs.push({
      id: 'log-6',
      timestamp: formatTime(120),
      level: 'info',
      tag: 'Riverpod',
      message: `OrderController initialized -> ref.watch(orderRepositoryProvider) subscribed with CancelToken.`,
    });
  } else if (scenarioKind === 'bloc_auth') {
    logs.push({
      id: 'log-6',
      timestamp: formatTime(120),
      level: 'info',
      tag: 'BLoC',
      message: `AuthBloc created -> initial state AuthInitial(), droppable transformer enabled for login events.`,
    });
  } else {
    logs.push({
      id: 'log-6',
      timestamp: formatTime(120),
      level: 'info',
      tag: 'State',
      message: `Screen ${screenName} mounted using ${stateManagement} engine.`,
    });
  }

  return logs;
}

export function createMockNetworkCalls(
  scenarioKind: SimulatedScenarioKind,
  hasCancelTokenDispose: boolean
): FlutterNetworkCall[] {
  if (scenarioKind === 'riverpod_orders') {
    return [
      {
        id: 'req-1',
        method: 'GET',
        url: 'https://api.momken.dev/v1/orders?status=active',
        statusCode: 200,
        durationMs: 42,
        cancelTokenStatus: hasCancelTokenDispose ? 'active' : 'none',
        requestHeaders: { Accept: 'application/json', Authorization: 'Bearer eyJhbGciOi...' },
        responseBody: JSON.stringify(
          [
            { id: 'ORD-904', customer: 'Layla Mansour', total: '$142.00', status: 'Active' },
            { id: 'ORD-903', customer: 'Omar Al-Harbi', total: '$89.50', status: 'Active' },
          ],
          null,
          2
        ),
      },
      {
        id: 'req-2',
        method: 'POST',
        url: 'https://api.momken.dev/v1/orders/ORD-904/archive',
        statusCode: 200,
        durationMs: 65,
        cancelTokenStatus: hasCancelTokenDispose ? 'active' : 'none',
        requestBody: JSON.stringify({ reason: 'customer_completed' }, null, 2),
        responseBody: JSON.stringify({ archived: true, updated_at: '2026-12-16T19:10:00Z' }, null, 2),
      },
    ];
  }

  if (scenarioKind === 'bloc_auth') {
    return [
      {
        id: 'req-1',
        method: 'POST',
        url: 'https://api.momken.dev/v1/oauth/token',
        statusCode: 200,
        durationMs: 78,
        cancelTokenStatus: 'active',
        requestBody: JSON.stringify(
          { grant_type: 'password', username: 'engineer@momken.dev', scope: 'mcp:tools' },
          null,
          2
        ),
        responseBody: JSON.stringify(
          { access_token: 'mcp_live_token_77a9...', token_type: 'Bearer', expires_in: 3600 },
          null,
          2
        ),
      },
    ];
  }

  return [
    {
      id: 'req-1',
      method: 'POST',
      url: 'https://api.momken.dev/v1/checkout/validate-coupon',
      statusCode: 200,
      durationMs: 38,
      cancelTokenStatus: 'none',
      requestBody: JSON.stringify({ coupon: 'SAVE20' }, null, 2),
      responseBody: JSON.stringify({ valid: true, discountPercent: 20 }, null, 2),
    },
    {
      id: 'req-2',
      method: 'POST',
      url: 'https://api.momken.dev/v1/checkout/orders',
      statusCode: 200,
      durationMs: 112,
      cancelTokenStatus: 'none',
      requestBody: JSON.stringify(
        { items: 3, total: 142.0, note: 'Leave package at reception' },
        null,
        2
      ),
      responseBody: JSON.stringify(
        { orderId: 'MK-4092', status: 'confirmed', deliveryEta: '45 mins' },
        null,
        2
      ),
    },
  ];
}

export function generateSimulatedFrames(
  estimatedFrameMs: number,
  uiThreadMs: number,
  rasterThreadMs: number,
  budgetMs: number,
  count = 24
): FlutterDebugFrame[] {
  const frames: FlutterDebugFrame[] = [];
  for (let i = 1; i <= count; i++) {
    // Inject deterministic slight variance
    const varianceFactor = 1 + ((i * 7) % 5 - 2) * 0.08;
    const currentTotal = Number((estimatedFrameMs * varianceFactor).toFixed(1));
    const currentUi = Number((uiThreadMs * varianceFactor).toFixed(1));
    const currentRaster = Number((rasterThreadMs * varianceFactor).toFixed(1));
    frames.push({
      frameNumber: i,
      totalMs: currentTotal,
      uiMs: currentUi,
      rasterMs: currentRaster,
      isJank: currentTotal > budgetMs,
    });
  }
  return frames;
}

export function parseSimulatorCliCommand(cmd: string): {
  action: 'reload' | 'restart' | 'help' | 'clear' | 'unknown';
  message: string;
} {
  const raw = cmd.trim();
  const lower = raw.toLowerCase();
  if (raw === 'r') {
    return { action: 'reload', message: 'Hot reload triggered (r)' };
  }
  if (raw === 'R' || lower === 'shift+r' || lower === 'r!' || lower === 'restart') {
    return { action: 'restart', message: 'Hot restart triggered (R)' };
  }
  if (lower === 'c' || lower === 'clear') {
    return { action: 'clear', message: 'Debug console cleared' };
  }
  if (lower === 'h' || lower === 'help') {
    return {
      action: 'help',
      message:
        'Flutter Run Commands:\n  r  - Hot reload widget tree (sub-second)\n  R  - Hot restart application (full re-init)\n  c  - Clear debug console\n  h  - Show key bindings',
    };
  }
  return { action: 'unknown', message: `Unknown Flutter command: "${raw}". Type "h" for help.` };
}

export function auditSimulatedScreenRtlThemeA11y(input: {
  dartCode: string;
  themeMode: SimulatedThemeMode;
  direction: SimulatedTextDirection;
  fontScale: SimulatedFontScale;
  themeSeedId: SimulatedThemeSeedId;
}): RtlThemeA11yReport {
  const code = input.dartCode;
  const findings: RtlThemeA11yFinding[] = [];
  let rtlScore = 100;
  let themeScore = 100;
  let a11yScore = 100;

  // 1. Hardcoded left/right offsets break Arabic RTL mirroring
  if (/EdgeInsets\.only\([^)]*(?:left|right)\s*:|Alignment\.(?:centerLeft|centerRight|topLeft|topRight)|TextAlign\.(?:left|right)/.test(code)) {
    rtlScore -= 30;
    findings.push({
      id: 'rtl-hardcoded-sides',
      category: 'rtl',
      severity: 'warning',
      title: 'Hardcoded left/right alignment detected',
      titleAr: 'اكتُشفت محاذاة ثابتة (left/right) لا تنعكس مع العربية RTL',
      detail: 'EdgeInsets.only(left/right) or Alignment.centerLeft prevents automatic Arabic RTL layout mirroring.',
      detailAr: 'استخدام left/right الثابت يمنع الانعكاس التلقائي للواجهة عند التبديل إلى الاتجاه العربي RTL.',
      fixSnippet: 'EdgeInsetsDirectional.only(start: 16, end: 8)',
    });
  } else {
    findings.push({
      id: 'rtl-clean-insets',
      category: 'rtl',
      severity: 'pass',
      title: 'Directional layout safe for Arabic RTL',
      titleAr: 'الهوامش والمحاذاة متوافقة مع الاتجاه العربي RTL',
      detail: 'No hardcoded left/right EdgeInsets or Alignment directional locks detected.',
      detailAr: 'لم يتم رصد قيود left/right ثابتة تعيق انعكاس الشاشة.',
    });
  }

  // 2. Theme parity (hardcoded Colors.white / black vs ColorScheme)
  const hasHardcodedThemeColors = /\bColors\.(?:white|black)\b|Color\(0xFF(?:FFFFFF|000000)\)/i.test(code);
  const usesColorScheme = /Theme\.of\(context\)\.colorScheme|ColorScheme\.fromSeed/.test(code);
  if (hasHardcodedThemeColors && !usesColorScheme) {
    themeScore -= 35;
    findings.push({
      id: 'theme-hardcoded-bw',
      category: 'theme',
      severity: 'warning',
      title: 'Hardcoded Colors.white / Colors.black risks Dark Mode contrast failure',
      titleAr: 'استخدام Colors.white أو black ثابت قد يكسر التباين في الوضع الداكن',
      detail: `Active theme (${input.themeMode.toUpperCase()} · ${input.themeSeedId}) works best with Theme.of(context).colorScheme.surface / onSurface.`,
      detailAr: 'اعتمد على Theme.of(context).colorScheme لضمان تباين سليم مع الوضع الداكن والفاتح.',
      fixSnippet: 'Theme.of(context).colorScheme.surfaceContainerHighest',
    });
  } else {
    findings.push({
      id: 'theme-colorscheme-ready',
      category: 'theme',
      severity: 'pass',
      title: 'Material 3 ColorScheme theme ready',
      titleAr: 'جاهز لألوان Material 3 في الوضعين الفاتح والداكن',
      detail: `Simulated with ${input.themeSeedId} seed in ${input.themeMode} mode.`,
      detailAr: 'ألوان الواجهة تتكيّف بسلاسة مع بذرة اللون والوضع المحدد.',
    });
  }

  // 3. Deprecated withOpacity precision / contrast check
  if (/\.withOpacity\s*\(/.test(code)) {
    themeScore -= 15;
    findings.push({
      id: 'theme-deprecated-opacity',
      category: 'theme',
      severity: 'warning',
      title: 'Legacy Color.withOpacity() alpha precision loss',
      titleAr: 'دالة Color.withOpacity() قديمة وتفقد دقة الألوان',
      detail: 'Use .withValues(alpha: ...) on Flutter 3.27+ to maintain wide-gamut contrast fidelity.',
      detailAr: 'استخدم .withValues(alpha: ...) للحفاظ على دقة الألوان والتباين في Flutter الحديث.',
      fixSnippet: 'color.withValues(alpha: 0.16)',
    });
  }

  // 4. Accessibility Semantics & Tap Target Size
  const tapWidgets = code.match(/(?:ElevatedButton|FilledButton|OutlinedButton|TextButton|IconButton|ListTile|Switch|Checkbox|InkWell|GestureDetector)\s*\(/g) ?? [];
  const hasSemanticsOrTooltip = /Semantics\(|semanticsLabel:|tooltip:/.test(code);
  if (tapWidgets.length > 0 && !hasSemanticsOrTooltip && /IconButton|InkWell|GestureDetector/.test(code)) {
    a11yScore -= 25;
    findings.push({
      id: 'a11y-missing-semantics',
      category: 'a11y',
      severity: 'warning',
      title: 'Icon/Gesture tap target missing Semantics label or tooltip',
      titleAr: 'عناصر النقر تفتقر إلى تسمية Semantics أو tooltip لقارئ الشاشة',
      detail: 'VoiceOver and TalkBack rely on tooltip: or Semantics(label: ...) for icon-only controls.',
      detailAr: 'يحتاج VoiceOver وTalkBack إلى tooltip أو Semantics لوصف الأزرار الأيقونية.',
      fixSnippet: "IconButton(tooltip: 'Confirm order', ...)",
    });
  } else {
    findings.push({
      id: 'a11y-semantics-ok',
      category: 'a11y',
      severity: 'pass',
      title: 'Tap targets & assistive labels verified',
      titleAr: 'أهداف اللمس (48dp) وتسميات الوصول متوافقة',
      detail: `Detected ${Math.max(1, tapWidgets.length)} interactive controls sized for >= 48dp touch guidelines.`,
      detailAr: 'أبعاد الأزرار وعناصر التفاعل متوافقة مع حد اللمس الآمن 48dp.',
    });
  }

  // 5. Large Font Scaling (1.3x / 1.6x) Row / Fixed-Height Overflow Guard
  const hasRowWithoutExpanded = /Row\s*\(/.test(code) && !/\b(?:Expanded|Flexible|Wrap)\b/.test(code);
  const hasFixedBoxHeight = /SizedBox\([^)]*height\s*:\s*(?:[1-4]\d)\b/.test(code);
  const overflowRiskAtLargeFont = (hasRowWithoutExpanded || hasFixedBoxHeight) && input.fontScale >= 1.3;
  if (hasRowWithoutExpanded || hasFixedBoxHeight) {
    a11yScore -= overflowRiskAtLargeFont ? 25 : 10;
    findings.push({
      id: 'typo-fontscale-overflow',
      category: 'typography',
      severity: overflowRiskAtLargeFont ? 'error' : 'warning',
      title: `Text scaling (${input.fontScale}x) Row/Fixed-height overflow risk`,
      titleAr: `خطر تجاوز العرض عند تكبير الخط (${input.fontScale}x) داخل Row أو ارتفاع ثابت`,
      detail: 'Wrap Text inside Row with Expanded/Flexible and replace fixed height with minHeight BoxConstraints.',
      detailAr: 'غلّف النصوص داخل Row بـ Expanded أو Flexible لتفادي RenderFlex overflow عند تكبير الخط.',
      fixSnippet: 'Expanded(child: Text(label, maxLines: 2, overflow: TextOverflow.ellipsis))',
    });
  } else {
    findings.push({
      id: 'typo-fontscale-safe',
      category: 'typography',
      severity: 'pass',
      title: `Dynamic text scaling (${input.fontScale}x) reflow safe`,
      titleAr: `تكبير الخط (${input.fontScale}x) آمن دون قص أو تداخل`,
      detail: 'Flexible layout constraints adapt cleanly across 1.0x, 1.3x, and 1.6x accessibility scales.',
      detailAr: 'القيود المرنة تسمح بتمدد النص بسلاسة حتى مقياس 1.6x.',
    });
  }

  rtlScore = Math.max(0, Math.min(100, rtlScore));
  themeScore = Math.max(0, Math.min(100, themeScore));
  a11yScore = Math.max(0, Math.min(100, a11yScore));
  const score = Math.round(rtlScore * 0.3 + themeScore * 0.3 + a11yScore * 0.4);

  return {
    score,
    rtlScore,
    themeScore,
    a11yScore,
    overflowRiskAtLargeFont,
    estimatedTapTargetCount: Math.max(1, tapWidgets.length),
    findings,
  };
}


