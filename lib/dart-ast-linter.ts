import { analyzeDartCode, applyDartQuickFixes, FlutterDiagnostic } from './flutter-analyzer';

export type AstLintStrictness = 'standard' | 'strict_null_safety' | 'very_good';

export type AstFindingKind =
  | 'null_safety'
  | 'code_smell'
  | 'dart3_idiom'
  | 'lifecycle'
  | 'performance';

export interface AstLintFinding {
  id: string;
  ruleId: string;
  kind: AstFindingKind;
  severity: 'error' | 'warning' | 'info';
  line: number;
  column: number;
  endColumn: number;
  astScope: string;
  title: string;
  explanation: string;
  suggestion: string;
  beforeSnippet?: string;
  afterSnippet?: string;
  fixable: boolean;
  quickFixLabel?: string;
}

export type DartAstNodeType =
  | 'import'
  | 'class'
  | 'sealed_class'
  | 'enum'
  | 'field'
  | 'constructor'
  | 'method'
  | 'switch_expr';

export interface DartAstNode {
  id: string;
  type: DartAstNodeType;
  name: string;
  detail: string;
  line: number;
  endLine: number;
  nullableCount: number;
  hasLate?: boolean;
  children: DartAstNode[];
}

export interface AstRuleDescriptor {
  ruleId: string;
  kind: AstFindingKind;
  defaultSeverity: 'error' | 'warning' | 'info';
  title: string;
  summary: string;
  fixable: boolean;
}

export interface DartAstAnalysisResult {
  nodes: DartAstNode[];
  findings: AstLintFinding[];
  metrics: {
    totalLines: number;
    astNodeCount: number;
    nullableTypes: number;
    lateDeclarations: number;
    sealedTypes: number;
    bangOperators: number;
    nullSafetyCount: number;
    codeSmellCount: number;
    dart3IdiomCount: number;
    errorCount: number;
    warningCount: number;
    infoCount: number;
    maxNestingDepth: number;
    cyclomaticComplexity: number;
  };
}

export interface DartAstPreset {
  id: string;
  label: string;
  filePath: string;
  description: string;
  code: string;
}

export const DART3_AST_RULE_CATALOG: AstRuleDescriptor[] = [
  {
    ruleId: 'avoid_null_bang_operator',
    kind: 'null_safety',
    defaultSeverity: 'warning',
    title: 'Unsafe null-assertion operator (!)',
    summary: 'Flags postfix `!` assertions that throw TypeError at runtime when null.',
    fixable: false,
  },
  {
    ruleId: 'avoid_uninitialized_late_field',
    kind: 'null_safety',
    defaultSeverity: 'warning',
    title: 'Uninitialized late field hazard',
    summary: 'Detects `late` fields without inline initializers that risk LateInitializationError.',
    fixable: false,
  },
  {
    ruleId: 'avoid_untyped_dynamic',
    kind: 'null_safety',
    defaultSeverity: 'warning',
    title: 'Untyped dynamic disables null safety',
    summary: 'Replaces raw `dynamic` parameters/variables with `Object?`, generics, or sealed types.',
    fixable: false,
  },
  {
    ruleId: 'prefer_null_aware_operators',
    kind: 'null_safety',
    defaultSeverity: 'info',
    title: 'Verbose null-check ternary (use ?. or ??)',
    summary: 'Simplifies `x != null ? x.foo() : null` or `x == null ? fallback : x`.',
    fixable: true,
  },
  {
    ruleId: 'non_exhaustive_sealed_switch',
    kind: 'dart3_idiom',
    defaultSeverity: 'error',
    title: 'Non-exhaustive switch on sealed hierarchy',
    summary: 'Verifies switch blocks handle every declared subclass of a Dart 3 `sealed class`.',
    fixable: false,
  },
  {
    ruleId: 'prefer_pattern_matching_over_cast',
    kind: 'dart3_idiom',
    defaultSeverity: 'info',
    title: 'Redundant `as` cast after `is` type check',
    summary: 'Dart 3 promotes checked locals automatically or supports `if (x case Type(:final field))`.',
    fixable: true,
  },
  {
    ruleId: 'avoid_empty_catch_block',
    kind: 'code_smell',
    defaultSeverity: 'error',
    title: 'Swallowed exception in empty catch block',
    summary: 'Empty `catch (e) {}` silently hides failures; log, wrap in sealed Failure, or rethrow.',
    fixable: false,
  },
  {
    ruleId: 'deep_nesting_smell',
    kind: 'code_smell',
    defaultSeverity: 'warning',
    title: 'Deeply nested control flow (>= 4 levels)',
    summary: 'Suggests early-return guard clauses to flatten nested conditionals.',
    fixable: false,
  },
  {
    ruleId: 'long_method_smell',
    kind: 'code_smell',
    defaultSeverity: 'warning',
    title: 'Long method (> 28 lines)',
    summary: 'Identifies oversized functions that hurt readability and unit test isolation.',
    fixable: false,
  },
  {
    ruleId: 'avoid_mutable_public_field',
    kind: 'code_smell',
    defaultSeverity: 'info',
    title: 'Mutable public field in state/model class',
    summary: 'Recommends `final` fields to keep Dart 3 state models immutable.',
    fixable: false,
  },
  {
    ruleId: 'prefer_string_interpolation',
    kind: 'code_smell',
    defaultSeverity: 'info',
    title: 'String concatenation with `+` instead of interpolation',
    summary: 'Replaces `a + b` string concatenation with idiomatic Dart interpolation.',
    fixable: true,
  },
  {
    ruleId: 'avoid_print_in_production',
    kind: 'code_smell',
    defaultSeverity: 'info',
    title: 'Raw print() call in application source',
    summary: 'Replaces `print(...)` with `debugPrint(...)` or structured `dart:developer` logging.',
    fixable: true,
  },
  {
    ruleId: 'deprecated_with_opacity',
    kind: 'dart3_idiom',
    defaultSeverity: 'warning',
    title: 'Deprecated Color.withOpacity()',
    summary: 'Migrates `.withOpacity(v)` to `.withValues(alpha: v)` for wide-gamut color fidelity.',
    fixable: true,
  },
  {
    ruleId: 'missing_controller_dispose',
    kind: 'lifecycle',
    defaultSeverity: 'error',
    title: 'Undisposed controller / StreamSubscription',
    summary: 'Flags TextEditingController, AnimationController, or StreamSubscription leaks.',
    fixable: false,
  },
];

export const DART3_AST_PRESETS: DartAstPreset[] = [
  {
    id: 'null-safety-pitfalls',
    label: 'Null-Safety Pitfalls (!, late)',
    filePath: 'lib/features/profile/domain/session_parser.dart',
    description:
      'Demonstrates postfix ! assertions, uninitialized late fields, untyped dynamic, and verbose null ternaries.',
    code: `import 'package:flutter/foundation.dart';

class SessionParser {
  late String activeRegion;
  String? cachedToken;
  String lastError = '';

  String resolveDisplayName(dynamic payload, String? nickname) {
    final safeName = nickname == null ? 'Guest' : nickname;
    final tokenLen = cachedToken != null ? cachedToken.length : 0;
    final userId = payload['id']!;
    print('Parsing user ' + userId.toString());
    if (tokenLen == 0) {
      return safeName;
    }
    return safeName + ' (' + activeRegion + ')';
  }
}`,
  },
  {
    id: 'sealed-switch-patterns',
    label: 'Sealed Switch & Cast Smells',
    filePath: 'lib/features/payments/domain/payment_result.dart',
    description:
      'Dart 3 sealed hierarchy with a non-exhaustive switch omission and redundant is/as type casts.',
    code: `sealed class PaymentResult {
  const PaymentResult();
}

final class PaymentSucceeded extends PaymentResult {
  const PaymentSucceeded(this.receiptId);
  final String receiptId;
}

final class PaymentDeclined extends PaymentResult {
  const PaymentDeclined(this.reason);
  final String reason;
}

final class PaymentTimedOut extends PaymentResult {
  const PaymentTimedOut();
}

String describePayment(PaymentResult result) {
  if (result is PaymentDeclined) {
    final declined = result as PaymentDeclined;
    return 'Declined: ' + declined.reason;
  }

  switch (result) {
    case PaymentSucceeded(:final receiptId):
      return 'Paid: $receiptId';
    case PaymentDeclined(:final reason):
      return 'Failed: $reason';
  }
}`,
  },
  {
    id: 'code-smells-nesting',
    label: 'Code Smells, Deep Nesting & Leaks',
    filePath: 'lib/features/sync/data/sync_worker.dart',
    description:
      'Empty catch block, 4-level nested conditionals, unclosed StreamSubscription, and mutable public state.',
    code: `import 'dart:async';

class SyncWorker {
  StreamSubscription<int>? _sub;
  int retryBudget = 3;

  Future<bool> syncBatch(List<String?> items, bool force) async {
    try {
      if (items.isNotEmpty) {
        for (final item in items) {
          if (item != null) {
            if (item.startsWith('sync_') && force) {
              if (retryBudget > 0) {
                print('Syncing item: ' + item);
                retryBudget--;
              }
            }
          }
        }
      }
      return true;
    } catch (e) {}
    return false;
  }
}`,
  },
  {
    id: 'dart3-clean-reference',
    label: 'Clean Dart 3 Sound Null-Safe Model',
    filePath: 'lib/features/checkout/domain/checkout_outcome.dart',
    description:
      'Idiomatic Dart 3 sealed hierarchy, immutable final fields, exhaustive switch expression, and zero smells.',
    code: `sealed class CheckoutOutcome {
  const CheckoutOutcome();
}

final class CheckoutConfirmed extends CheckoutOutcome {
  const CheckoutConfirmed({required this.orderId, required this.totalCents});
  final String orderId;
  final int totalCents;
}

final class CheckoutRejected extends CheckoutOutcome {
  const CheckoutRejected({required this.code});
  final String code;
}

final class CheckoutOfflineQueued extends CheckoutOutcome {
  const CheckoutOfflineQueued();
}

(String title, bool canRetry) summarizeOutcome(CheckoutOutcome outcome) {
  return switch (outcome) {
    CheckoutConfirmed(:final orderId) => ('Order $orderId confirmed', false),
    CheckoutRejected(:final code) => ('Payment declined ($code)', true),
    CheckoutOfflineQueued() => ('Saved offline for retry', true),
  };
}`,
  },
];

function stripLineComments(line: string): string {
  const idx = line.indexOf('//');
  return idx === -1 ? line : line.slice(0, idx);
}

function findMatchingBraceLine(lines: string[], startIdx: number): number {
  let depth = 0;
  let opened = false;
  for (let i = startIdx; i < lines.length; i++) {
    const clean = stripLineComments(lines[i]);
    for (const ch of clean) {
      if (ch === '{') {
        depth++;
        opened = true;
      } else if (ch === '}') {
        depth--;
        if (opened && depth <= 0) {
          return i + 1;
        }
      }
    }
  }
  return startIdx + 1;
}

function parseDartAstOutline(lines: string[]): {
  nodes: DartAstNode[];
  sealedMap: Map<string, string[]>;
  nullableTypes: number;
  lateDeclarations: number;
  maxNestingDepth: number;
  cyclomaticComplexity: number;
} {
  const nodes: DartAstNode[] = [];
  const sealedMap = new Map<string, string[]>();
  let nullableTypes = 0;
  let lateDeclarations = 0;
  let currentBraceDepth = 0;
  let maxBraceDepth = 0;
  let cyclomaticComplexity = 1;

  // Dedicated full-file pass for lexical/null-safety/complexity counts (never skipped by class blocks)
  for (const raw of lines) {
    const clean = stripLineComments(raw);
    const trimmed = clean.trim();
    if (!trimmed) continue;

    const nullableMatches = clean.match(/\b[A-Za-z_][A-Za-z0-9_<>,\s]*\?(?![.?=:])/g);
    if (nullableMatches) nullableTypes += nullableMatches.length;

    if (/\blate\s+(?:final\s+)?[A-Za-z_]/.test(trimmed)) {
      lateDeclarations++;
    }

    if (/\b(if|else if|for|while|case|catch)\b|\?\?|\?[^.:]/.test(trimmed)) {
      cyclomaticComplexity++;
    }

    for (const ch of clean) {
      if (ch === '{') {
        currentBraceDepth++;
        if (currentBraceDepth > maxBraceDepth) maxBraceDepth = currentBraceDepth;
      } else if (ch === '}') {
        currentBraceDepth = Math.max(0, currentBraceDepth - 1);
      }
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const clean = stripLineComments(raw);
    const trimmed = clean.trim();
    const lineNum = i + 1;

    // Import directive
    const impMatch = trimmed.match(/^import\s+['"]([^'"]+)['"]\s*;/);
    if (impMatch) {
      nodes.push({
        id: `ast-imp-${lineNum}`,
        type: 'import',
        name: impMatch[1],
        detail: 'import directive',
        line: lineNum,
        endLine: lineNum,
        nullableCount: 0,
        children: [],
      });
      continue;
    }

    // Sealed / regular / final class declaration
    const classMatch = trimmed.match(
      /^(?:(sealed|final|base|interface|abstract)\s+)*class\s+([A-Z]\w*)(?:\s+extends\s+([A-Z]\w*))?/
    );
    if (classMatch) {
      const modifier = classMatch[1] ?? '';
      const className = classMatch[2];
      const baseName = classMatch[3];
      const isSealed = /\bsealed\s+class\b/.test(trimmed);
      const endLine = findMatchingBraceLine(lines, i);

      if (isSealed && !sealedMap.has(className)) {
        sealedMap.set(className, []);
      }
      if (baseName && sealedMap.has(baseName)) {
        sealedMap.get(baseName)!.push(className);
      }

      const children: DartAstNode[] = [];
      for (let j = i + 1; j < endLine - 1; j++) {
        const inner = stripLineComments(lines[j]).trim();
        const innerLine = j + 1;
        if (!inner) continue;

        const ctorMatch = inner.match(new RegExp(`^(const\\s+|factory\\s+)?(${className}(?:\\.\\w+)?)\\s*\\(`));
        if (ctorMatch) {
          children.push({
            id: `ast-ctor-${innerLine}`,
            type: 'constructor',
            name: ctorMatch[2],
            detail: ctorMatch[1] ? ctorMatch[1].trim() : 'constructor',
            line: innerLine,
            endLine: innerLine,
            nullableCount: (inner.match(/\?(?![.?=:])/g) ?? []).length,
            children: [],
          });
          continue;
        }

        const methodMatch = inner.match(
          /^(?:@\w+\s+)*(?:Future(?:Or)?<[^>]+>|[A-Za-z_][\w<>,?\s]*|\([^)]+\))\s+([a-z_]\w*)\s*\([^)]*\)\s*(?:async\s*)?\{/
        );
        if (
          methodMatch &&
          !/^(if|for|while|switch|catch|return)\b/.test(inner)
        ) {
          const mEnd = findMatchingBraceLine(lines, j);
          children.push({
            id: `ast-method-${innerLine}`,
            type: 'method',
            name: `${methodMatch[1]}()`,
            detail: /\basync\b/.test(inner) ? 'async method' : 'method',
            line: innerLine,
            endLine: mEnd,
            nullableCount: (lines.slice(j, mEnd).join('\n').match(/\?(?![.?=:])/g) ?? []).length,
            children: [],
          });
          j = mEnd - 1;
          continue;
        }

        const fieldMatch = inner.match(
          /^(late\s+)?(final\s+)?([A-Za-z_][\w<>,?]*)\s+([a-z_]\w*)\s*(?:=|;)/
        );
        if (fieldMatch && !inner.startsWith('return ')) {
          children.push({
            id: `ast-field-${innerLine}`,
            type: 'field',
            name: fieldMatch[4],
            detail: `${fieldMatch[1] ?? ''}${fieldMatch[2] ?? ''}${fieldMatch[3]}`.trim(),
            line: innerLine,
            endLine: innerLine,
            nullableCount: fieldMatch[3].includes('?') ? 1 : 0,
            hasLate: Boolean(fieldMatch[1]),
            children: [],
          });
        }
      }

      nodes.push({
        id: `ast-class-${lineNum}`,
        type: isSealed ? 'sealed_class' : 'class',
        name: className,
        detail: isSealed
          ? 'sealed class'
          : baseName
            ? `${modifier ? `${modifier} ` : ''}class extends ${baseName}`
            : `${modifier ? `${modifier} ` : ''}class`,
        line: lineNum,
        endLine,
        nullableCount: children.reduce((acc, c) => acc + c.nullableCount, 0),
        children,
      });
      i = endLine - 1;
      continue;
    }

    // Enum
    const enumMatch = trimmed.match(/^enum\s+([A-Z]\w*)/);
    if (enumMatch) {
      const endLine = findMatchingBraceLine(lines, i);
      nodes.push({
        id: `ast-enum-${lineNum}`,
        type: 'enum',
        name: enumMatch[1],
        detail: 'enum',
        line: lineNum,
        endLine,
        nullableCount: 0,
        children: [],
      });
      i = endLine - 1;
      continue;
    }

    // Top-level function
    const fnMatch = trimmed.match(
      /^(?:Future(?:Or)?<[^>]+>|[A-Za-z_][\w<>,?\s]*|\([^)]+\))\s+([a-z_]\w*)\s*\([^)]*\)\s*(?:async\s*)?\{/
    );
    if (fnMatch && !/^(if|for|while|switch|catch|return)\b/.test(trimmed)) {
      const endLine = findMatchingBraceLine(lines, i);
      nodes.push({
        id: `ast-fn-${lineNum}`,
        type: 'method',
        name: `${fnMatch[1]}()`,
        detail: /\basync\b/.test(trimmed) ? 'top-level async fn' : 'top-level function',
        line: lineNum,
        endLine,
        nullableCount: (lines.slice(i, endLine).join('\n').match(/\?(?![.?=:])/g) ?? []).length,
        children: [],
      });
      i = endLine - 1;
    }
  }

  return {
    nodes,
    sealedMap,
    nullableTypes,
    lateDeclarations,
    maxNestingDepth: Math.max(0, maxBraceDepth - 1),
    cyclomaticComplexity,
  };
}

function findAstScopeForLine(nodes: DartAstNode[], line: number): string {
  for (const node of nodes) {
    if (line >= node.line && line <= node.endLine) {
      for (const child of node.children) {
        if (line >= child.line && line <= child.endLine) {
          return `${node.name} · ${child.name}`;
        }
      }
      return node.name;
    }
  }
  return 'Top-level scope';
}

function mapLegacyCategoryToKind(diag: FlutterDiagnostic): AstFindingKind {
  if (diag.category === 'Null Safety') return 'null_safety';
  if (diag.category === 'Performance') return 'performance';
  if (diag.category === 'Memory Leak') return 'lifecycle';
  if (diag.category === 'Modern Flutter API') return 'dart3_idiom';
  return 'code_smell';
}

export function runDartAstAnalysis(
  source: string,
  options?: {
    strictness?: AstLintStrictness;
    disabledRules?: string[];
  }
): DartAstAnalysisResult {
  const strictness = options?.strictness ?? 'strict_null_safety';
  const disabled = new Set(options?.disabledRules ?? []);

  if (!source.trim()) {
    return {
      nodes: [],
      findings: [],
      metrics: {
        totalLines: 0,
        astNodeCount: 0,
        nullableTypes: 0,
        lateDeclarations: 0,
        sealedTypes: 0,
        bangOperators: 0,
        nullSafetyCount: 0,
        codeSmellCount: 0,
        dart3IdiomCount: 0,
        errorCount: 0,
        warningCount: 0,
        infoCount: 0,
        maxNestingDepth: 0,
        cyclomaticComplexity: 0,
      },
    };
  }

  const lines = source.split('\n');
  const parsed = parseDartAstOutline(lines);
  const findings: AstLintFinding[] = [];
  const seenKey = new Set<string>();
  let bangOperators = 0;

  const addFinding = (f: Omit<AstLintFinding, 'id' | 'astScope'>) => {
    if (disabled.has(f.ruleId)) return;
    const dedupeKey = `${f.ruleId}:${f.line}`;
    if (seenKey.has(dedupeKey)) return;
    seenKey.add(dedupeKey);

    let severity = f.severity;
    if (strictness === 'strict_null_safety' && f.kind === 'null_safety' && severity === 'warning') {
      severity = 'error';
    }
    if (strictness === 'very_good' && severity === 'info') {
      severity = 'warning';
    }

    findings.push({
      ...f,
      id: `${f.ruleId}-L${f.line}`,
      severity,
      astScope: findAstScopeForLine(parsed.nodes, f.line),
    });
  };

  // AST-level node inspections
  for (const node of parsed.nodes) {
    // Methods > 28 lines
    const checkMethodLength = (m: DartAstNode) => {
      const length = m.endLine - m.line + 1;
      const limit = strictness === 'very_good' ? 22 : 28;
      if (m.type === 'method' && length > limit) {
        addFinding({
          ruleId: 'long_method_smell',
          kind: 'code_smell',
          severity: 'warning',
          line: m.line,
          column: 1,
          endColumn: lines[m.line - 1]?.length ?? 1,
          title: `Long function ${m.name} (${length} lines > ${limit})`,
          explanation:
            'Oversized functions accumulate multiple responsibilities and obscure null-promotion branches.',
          suggestion:
            'Extract cohesive sub-steps into private pure helpers or smaller StatelessWidget classes.',
          fixable: false,
        });
      }
    };

    if (node.type === 'method') checkMethodLength(node);
    for (const child of node.children) {
      checkMethodLength(child);

      // Uninitialized `late` field
      if (child.type === 'field' && child.hasLate) {
        const lineText = lines[child.line - 1] ?? '';
        if (!lineText.includes('=')) {
          addFinding({
            ruleId: 'avoid_uninitialized_late_field',
            kind: 'null_safety',
            severity: 'warning',
            line: child.line,
            column: Math.max(1, lineText.indexOf('late') + 1),
            endColumn: lineText.length,
            title: `Uninitialized late field '${child.name}' risks LateInitializationError`,
            explanation:
              'Reading an uninitialized `late` variable before assignment throws a fatal LateInitializationError at runtime.',
            suggestion:
              'Pass as a required constructor parameter (`required this.' +
              child.name +
              '`) or declare as nullable (`String?`) and promote locally.',
            beforeSnippet: lineText.trim(),
            afterSnippet: lineText.trim().replace(/^late\s+/, 'final ').replace(/;$/, '; // Pass via constructor'),
            fixable: false,
          });
        }
      }

      // Mutable public field
      if (child.type === 'field' && !child.name.startsWith('_')) {
        const lineText = lines[child.line - 1] ?? '';
        if (!/\bfinal\b|\bconst\b/.test(lineText) && !child.hasLate) {
          addFinding({
            ruleId: 'avoid_mutable_public_field',
            kind: 'code_smell',
            severity: 'info',
            line: child.line,
            column: 1,
            endColumn: lineText.length,
            title: `Mutable public field '${child.name}' in ${node.name}`,
            explanation:
              'Mutable public state prevents const construction and introduces aliasing bugs across widget rebuilds.',
            suggestion: 'Mark field `final` and expose state transitions through copyWith() or Riverpod/BLoC.',
            beforeSnippet: lineText.trim(),
            afterSnippet: `final ${lineText.trim()}`,
            fixable: false,
          });
        }
      }
    }
  }

  // Line-by-line AST token & smell rules
  let braceDepth = 0;
  let deepNestingReportedLine = -1;

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const clean = stripLineComments(rawLine);
    const trimmed = clean.trim();
    if (!trimmed) return;

    // Track nesting depth inside blocks
    for (const ch of clean) {
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    }

    if (braceDepth >= 5 && deepNestingReportedLine === -1) {
      deepNestingReportedLine = lineNum;
      addFinding({
        ruleId: 'deep_nesting_smell',
        kind: 'code_smell',
        severity: 'warning',
        line: lineNum,
        column: 1,
        endColumn: rawLine.length,
        title: `Deeply nested control flow (depth ${braceDepth - 1})`,
        explanation:
          'Deeply nested `if`/`for` pyramids force readers to track multiple state preconditions simultaneously.',
        suggestion: 'Invert conditions into early-return guard clauses (`if (item == null) continue;`).',
        fixable: false,
      });
    } else if (braceDepth <= 2) {
      deepNestingReportedLine = -1;
    }

    // Postfix `!` null assertion (excluding `!=` and string literals roughly)
    const bangMatch = clean.match(/([\w\)\]]+)!(?=\s*(?:\.|,|;|\)|\]))/);
    if (bangMatch && !/!=/.test(clean.slice(Math.max(0, (bangMatch.index ?? 0) - 1), (bangMatch.index ?? 0) + bangMatch[0].length + 1))) {
      bangOperators++;
      const col = (bangMatch.index ?? 0) + bangMatch[1].length + 1;
      addFinding({
        ruleId: 'avoid_null_bang_operator',
        kind: 'null_safety',
        severity: 'warning',
        line: lineNum,
        column: col,
        endColumn: col + 1,
        title: 'Unsafe null-assertion operator (!)',
        explanation:
          'Postfix `!` opts out of compile-time null safety and crashes with a TypeError if the operand is null.',
        suggestion:
          'Use Dart 3 local promotion (`if (val case final v?) ...`) or null-coalescing (`val ?? fallback`).',
        beforeSnippet: trimmed,
        afterSnippet: `${trimmed.replace(/([\w\)\]]+)!/, '$1')} // Guard for null first`,
        fixable: false,
      });
    }

    // Redundant null ternary: `x != null ? x.foo : null` or `x != null ? x.foo : fallback`
    const nullCheckTernary = clean.match(
      /(\w+)\s*!=\s*null\s*\?\s*\1\.([\w.()]+)\s*:\s*([^;\n]+)/
    );
    if (nullCheckTernary) {
      const col = (nullCheckTernary.index ?? 0) + 1;
      const fallback = nullCheckTernary[3].trim();
      const replacement =
        fallback === 'null'
          ? `${nullCheckTernary[1]}?.${nullCheckTernary[2]}`
          : `${nullCheckTernary[1]}?.${nullCheckTernary[2]} ?? ${fallback}`;
      addFinding({
        ruleId: 'prefer_null_aware_operators',
        kind: 'null_safety',
        severity: 'info',
        line: lineNum,
        column: col,
        endColumn: col + nullCheckTernary[0].length,
        title: 'Verbose null-check ternary can use null-aware access (?.)',
        explanation:
          'Checking `!= null` solely to invoke a member adds noise over Dart null-aware `?.` and `??`.',
        suggestion: `Simplify to \`${replacement}\`.`,
        beforeSnippet: nullCheckTernary[0],
        afterSnippet: replacement,
        fixable: true,
        quickFixLabel: 'Convert to ?. operator',
      });
    }

    const nullFallbackTernary = clean.match(
      /(\w+)\s*==\s*null\s*\?\s*([^:]+?)\s*:\s*\1\b/
    );
    if (nullFallbackTernary) {
      const col = (nullFallbackTernary.index ?? 0) + 1;
      addFinding({
        ruleId: 'prefer_null_aware_operators',
        kind: 'null_safety',
        severity: 'info',
        line: lineNum,
        column: col,
        endColumn: col + nullFallbackTernary[0].length,
        title: 'Verbose null fallback ternary can use ??',
        explanation: 'Using a ternary to pick a default when null duplicates Dart `??` semantics.',
        suggestion: `Simplify to \`${nullFallbackTernary[1]} ?? ${nullFallbackTernary[2].trim()}\`.`,
        beforeSnippet: nullFallbackTernary[0],
        afterSnippet: `${nullFallbackTernary[1]} ?? ${nullFallbackTernary[2].trim()}`,
        fixable: true,
        quickFixLabel: 'Convert to ?? operator',
      });
    }

    // Empty catch block smell
    if (/\bcatch\s*\([^)]*\)\s*\{\s*\}/.test(clean) || (/\bcatch\s*\([^)]*\)\s*\{$/.test(trimmed) && (lines[idx + 1]?.trim() === '}'))) {
      addFinding({
        ruleId: 'avoid_empty_catch_block',
        kind: 'code_smell',
        severity: 'error',
        line: lineNum,
        column: Math.max(1, clean.indexOf('catch') + 1),
        endColumn: rawLine.length,
        title: 'Empty catch block silently swallows exceptions',
        explanation:
          'Swallowing exceptions masks network timeouts, parsing bugs, and state corruption during production runs.',
        suggestion: 'Log stack trace with context, rethrow, or map into a sealed Failure state.',
        beforeSnippet: trimmed,
        afterSnippet: 'catch (e, st) { Error.throwWithStackTrace(e, st); }',
        fixable: false,
      });
    }

    // Redundant `as Type` cast inside `if (x is Type)` block
    const isMatch = clean.match(/if\s*\(\s*(\w+)\s+is\s+([A-Z]\w*)\s*\)/);
    if (isMatch) {
      const nextBlock = lines.slice(idx + 1, Math.min(lines.length, idx + 6)).join('\n');
      const castRegex = new RegExp(`\\b${isMatch[1]}\\s+as\\s+${isMatch[2]}\\b`);
      if (castRegex.test(nextBlock)) {
        addFinding({
          ruleId: 'prefer_pattern_matching_over_cast',
          kind: 'dart3_idiom',
          severity: 'info',
          line: lineNum + 1,
          column: 1,
          endColumn: lines[lineNum]?.length ?? 1,
          title: `Redundant 'as ${isMatch[2]}' cast after 'is' check`,
          explanation:
            'Dart 3 sound type promotion automatically narrows local variables and supports destructuring via `if (val case Type(:final prop))`.',
          suggestion: `Remove \`as ${isMatch[2]}\` and rely on Dart 3 automatic promotion.`,
          beforeSnippet: `${isMatch[1]} as ${isMatch[2]}`,
          afterSnippet: isMatch[1],
          fixable: true,
          quickFixLabel: 'Remove redundant cast',
        });
      }
    }

    // String `+` concatenation smell
    if (/['"][^'"]*['"]\s*\+\s*[\w.'"]/.test(clean) && !trimmed.startsWith('import ')) {
      addFinding({
        ruleId: 'prefer_string_interpolation',
        kind: 'code_smell',
        severity: 'info',
        line: lineNum,
        column: Math.max(1, clean.indexOf('+') + 1),
        endColumn: rawLine.length,
        title: 'String concatenation using `+` operator',
        explanation: 'Using `+` to join strings violates Effective Dart style and hurts readability.',
        suggestion: "Prefer Dart string interpolation (`'Prefix $value'`).",
        fixable: true,
        quickFixLabel: 'Convert to string interpolation',
      });
    }
  });

  // Sealed class switch exhaustiveness check
  if (parsed.sealedMap.size > 0) {
    for (const [sealedName, subclasses] of parsed.sealedMap.entries()) {
      if (subclasses.length < 2) continue;
      lines.forEach((rawLine, idx) => {
        const sw = stripLineComments(rawLine).match(/\bswitch\s*\(\s*(\w+)\s*\)\s*\{/);
        if (!sw) return;
        const switchVar = sw[1];
        // Check if switch variable's declared parameter/type mentions sealedName
        const isTargetSwitch =
          new RegExp(`\\b${sealedName}\\s+${switchVar}\\b`).test(source) ||
          subclasses.some((sub) => {
            const endSwitch = findMatchingBraceLine(lines, idx);
            return lines.slice(idx, endSwitch).join('\n').includes(sub);
          });
        if (!isTargetSwitch) return;

        const endSwitch = findMatchingBraceLine(lines, idx);
        const switchBody = lines.slice(idx + 1, endSwitch).join('\n');
        const hasDefault = /\bdefault\s*:|\bcase\s+_[\s:]|\b_\s*=>/.test(switchBody);
        if (hasDefault) return;

        const missing = subclasses.filter((sub) => !new RegExp(`\\b${sub}\\b`).test(switchBody));
        if (missing.length > 0) {
          addFinding({
            ruleId: 'non_exhaustive_sealed_switch',
            kind: 'dart3_idiom',
            severity: 'error',
            line: idx + 1,
            column: Math.max(1, rawLine.indexOf('switch') + 1),
            endColumn: rawLine.length,
            title: `Non-exhaustive switch on sealed '${sealedName}' (missing: ${missing.join(', ')})`,
            explanation: `Dart 3 sealed class '${sealedName}' defines [${subclasses.join(', ')}], but this switch omits [${missing.join(', ')}].`,
            suggestion: `Add exhaustive \`case ${missing[0]}():\` branches or convert to a Dart 3 \`return switch (${switchVar}) { ... };\` expression.`,
            fixable: false,
          });
        }
      });
    }
  }

  // Merge core Flutter/Dart diagnostics (avoiding duplicates by ruleId+line)
  const coreDiags = analyzeDartCode(source);
  for (const diag of coreDiags) {
    const lineText = lines[diag.line - 1] ?? '';
    if (diag.ruleId === 'avoid_null_bang_operator') {
      if (!seenKey.has(`avoid_null_bang_operator:${diag.line}`)) {
        bangOperators++;
      }
    }
    addFinding({
      ruleId: diag.ruleId,
      kind: mapLegacyCategoryToKind(diag),
      severity: diag.severity,
      line: diag.line,
      column: 1,
      endColumn: Math.max(1, lineText.length),
      title: diag.title,
      explanation: diag.explanation,
      suggestion: diag.suggestion,
      fixable: diag.canAutoFix,
      quickFixLabel: diag.quickFixLabel,
    });
  }

  findings.sort((a, b) => {
    const sevWeight = { error: 0, warning: 1, info: 2 };
    if (a.line !== b.line) return a.line - b.line;
    return sevWeight[a.severity] - sevWeight[b.severity];
  });

  return {
    nodes: parsed.nodes,
    findings,
    metrics: {
      totalLines: lines.length,
      astNodeCount:
        parsed.nodes.length +
        parsed.nodes.reduce((sum, n) => sum + n.children.length, 0),
      nullableTypes: parsed.nullableTypes,
      lateDeclarations: parsed.lateDeclarations,
      sealedTypes: parsed.sealedMap.size,
      bangOperators,
      nullSafetyCount: findings.filter((f) => f.kind === 'null_safety').length,
      codeSmellCount: findings.filter((f) => f.kind === 'code_smell').length,
      dart3IdiomCount: findings.filter((f) => f.kind === 'dart3_idiom').length,
      errorCount: findings.filter((f) => f.severity === 'error').length,
      warningCount: findings.filter((f) => f.severity === 'warning').length,
      infoCount: findings.filter((f) => f.severity === 'info').length,
      maxNestingDepth: parsed.maxNestingDepth,
      cyclomaticComplexity: parsed.cyclomaticComplexity,
    },
  };
}

export function applyAstLintFixes(
  source: string,
  targetRuleId?: string
): { code: string; appliedCount: number } {
  let code = source;
  let appliedCount = 0;

  // Apply core flutter-analyzer quick fixes unless filtered to another specific rule
  const coreRules = new Set([
    'deprecated_with_opacity',
    'deprecated_material_state',
    'deprecated_will_pop_scope',
    'riverpod_watch_in_callback',
    'avoid_print_in_production',
  ]);

  if (!targetRuleId || coreRules.has(targetRuleId)) {
    const res = applyDartQuickFixes(code);
    code = res.code;
    appliedCount += res.appliedCount;
  }

  // Null-aware ternary fixes (`x != null ? x.foo() : null|fb` -> `x?.foo() [?? fb]`, `x == null ? fb : x` -> `x ?? fb`)
  if (!targetRuleId || targetRuleId === 'prefer_null_aware_operators') {
    code = code.replace(
      /(\w+)\s*!=\s*null\s*\?\s*\1\.([\w.()]+)\s*:\s*([^;\n]+)/g,
      (_m, name, member, fallback) => {
        appliedCount++;
        const fb = fallback.trim();
        return fb === 'null' ? `${name}?.${member}` : `${name}?.${member} ?? ${fb}`;
      }
    );
    code = code.replace(
      /(\w+)\s*==\s*null\s*\?\s*([^:\n;]+?)\s*:\s*\1\b/g,
      (_m, name, fallback) => {
        appliedCount++;
        return `${name} ?? ${fallback.trim()}`;
      }
    );
  }

  // Redundant `as Type` cast inside `if (x is Type)`
  if (!targetRuleId || targetRuleId === 'prefer_pattern_matching_over_cast') {
    const lines = code.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/if\s*\(\s*(\w+)\s+is\s+([A-Z]\w*)\s*\)/);
      if (!m) continue;
      const castRe = new RegExp(`\\b${m[1]}\\s+as\\s+${m[2]}\\b`, 'g');
      for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
        if (castRe.test(lines[j])) {
          lines[j] = lines[j].replace(castRe, () => {
            appliedCount++;
            return m[1];
          });
        }
      }
    }
    code = lines.join('\n');
  }

  // String concatenation `'literal' + expr` -> `'literal${expr}'`
  if (!targetRuleId || targetRuleId === 'prefer_string_interpolation') {
    code = code
      .split('\n')
      .map((line) => {
        if (line.trim().startsWith('import ') || line.trim().startsWith('//')) return line;
        const m = line.match(/'([^'\\]*)'\s*\+\s*([A-Za-z_][\w.]*)/);
        if (!m) return line;
        appliedCount++;
        const interp = m[2].includes('.') ? `\${${m[2]}}` : `$${m[2]}`;
        return line.replace(m[0], `'${m[1]}${interp}'`);
      })
      .join('\n');
  }

  return { code, appliedCount };
}
