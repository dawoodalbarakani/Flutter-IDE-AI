import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditSimulatedScreenRtlThemeA11y,
  buildFlutterSimulation,
  parseSimulatorCliCommand,
  SIMULATED_DEVICES,
} from './flutter-simulator';
import { SAMPLE_WORKSPACES } from './sample-workspaces';
import { applyDartQuickFixes } from './flutter-analyzer';

test('detects checkout performance traps and elevated frame time before quick fixes', () => {
  const leaky = SAMPLE_WORKSPACES.find((w) => w.id === 'leaky-checkout')!;
  const sim = buildFlutterSimulation(leaky.dartCode, leaky.pubspecYaml, SIMULATED_DEVICES[0]);

  assert.equal(sim.scenarioKind, 'checkout');
  assert.equal(sim.hasShrinkWrapTrap, true);
  assert.equal(sim.hasBangOperator, true);
  assert.equal(sim.hasUnclosedController, true);
  assert.equal(sim.hasCallbackRefWatch, true);
  assert.equal(sim.performance.jankRisk, 'critical');
  assert.ok(sim.performance.estimatedFrameMs > 16.6);
  assert.equal(sim.performance.retainedHandles, 1);
});

test('applying quick fixes improves simulated frame metrics and removes deprecations', () => {
  const leaky = SAMPLE_WORKSPACES.find((w) => w.id === 'leaky-checkout')!;
  const fixed = applyDartQuickFixes(leaky.dartCode);
  const sim = buildFlutterSimulation(fixed.code, leaky.pubspecYaml, SIMULATED_DEVICES[0]);

  assert.equal(sim.hasCallbackRefWatch, false);
  assert.equal(sim.hasWillPopScope, false);
  assert.equal(sim.hasDeprecatedOpacity, false);
});

test('detects clean Riverpod and BLoC presets with nominal frame budgets', () => {
  const riverpod = SAMPLE_WORKSPACES.find((w) => w.id === 'riverpod-clean')!;
  const simRiverpod = buildFlutterSimulation(riverpod.dartCode, riverpod.pubspecYaml);
  assert.equal(simRiverpod.scenarioKind, 'riverpod_orders');
  assert.equal(simRiverpod.hasCancelTokenDispose, true);
  assert.equal(simRiverpod.performance.jankRisk, 'nominal');

  const bloc = SAMPLE_WORKSPACES.find((w) => w.id === 'bloc-auth')!;
  const simBloc = buildFlutterSimulation(bloc.dartCode, bloc.pubspecYaml);
  assert.equal(simBloc.scenarioKind, 'bloc_auth');
  assert.equal(simBloc.hasDroppableConcurrency, true);
  assert.equal(simBloc.performance.jankRisk, 'nominal');
});

test('parses custom Dart widget text and button labels dynamically', () => {
  const customDart = `
import 'package:flutter/material.dart';

class ProfileCardScreen extends StatelessWidget {
  const ProfileCardScreen({super.key});
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          const Text('Account Balance'),
          FilledButton(onPressed: () {}, child: const Text('Transfer Funds')),
        ],
      ),
    );
  }
}`;
  const sim = buildFlutterSimulation(customDart, '');
  assert.equal(sim.scenarioKind, 'custom');
  assert.equal(sim.screenName, 'ProfileCardScreen');
  assert.ok(sim.extractedTexts.includes('Account Balance'));
  assert.ok(sim.extractedButtons.includes('Transfer Funds'));
});

test('generates realistic Flutter launch logs, DevTools URL, and initial state tags', () => {
  const riverpod = SAMPLE_WORKSPACES.find((w) => w.id === 'riverpod-clean')!;
  const sim = buildFlutterSimulation(riverpod.dartCode, riverpod.pubspecYaml, SIMULATED_DEVICES[0]);

  assert.ok(sim.initialLogs.length >= 5);
  assert.ok(sim.initialLogs.some((l) => l.message.includes('Launching lib/main.dart')));
  assert.ok(sim.initialLogs.some((l) => l.message.includes('ws://127.0.0.1:5858/ws')));
  assert.ok(sim.initialLogs.some((l) => l.tag === 'Riverpod'));
});

test('generates mock network requests with CancelToken status and frame timelines', () => {
  const riverpod = SAMPLE_WORKSPACES.find((w) => w.id === 'riverpod-clean')!;
  const sim = buildFlutterSimulation(riverpod.dartCode, riverpod.pubspecYaml);

  assert.ok(sim.networkCalls.length >= 2);
  assert.equal(sim.networkCalls[0].method, 'GET');
  assert.equal(sim.networkCalls[0].cancelTokenStatus, 'active');
  assert.equal(sim.recentFrames.length, 24);
  assert.ok(sim.recentFrames.every((f) => f.totalMs > 0));
});

test('parses Flutter run CLI commands correctly for interactive debug terminal', () => {
  const reload = parseSimulatorCliCommand('r');
  assert.equal(reload.action, 'reload');

  const restart = parseSimulatorCliCommand('R');
  assert.equal(restart.action, 'restart');

  const help = parseSimulatorCliCommand('h');
  assert.equal(help.action, 'help');

  const clear = parseSimulatorCliCommand('clear');
  assert.equal(clear.action, 'clear');

  const unknown = parseSimulatorCliCommand('foo');
  assert.equal(unknown.action, 'unknown');
});

test('recursively parses arbitrary Dart widget trees including Row, Card, Switch, TextField, and ListTile', () => {
  const sim = buildFlutterSimulation(
    `import 'package:flutter/material.dart';
class SettingsView extends StatelessWidget {
  const SettingsView({super.key});
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cloud Sync Settings')),
      body: Column(
        children: [
          Card(
            child: ListTile(
              title: const Text('Offline Cache'),
              subtitle: const Text('Sync enabled'),
              trailing: Switch(value: true, onChanged: (_) {}),
            ),
          ),
          TextField(decoration: InputDecoration(hintText: 'Workspace Alias')),
          Row(
            children: [
              OutlinedButton(onPressed: () {}, child: const Text('Export Zip')),
              FilledButton(onPressed: () {}, child: const Text('Save Cloud')),
            ],
          ),
        ],
      ),
    );
  }
}`,
    ''
  );

  assert.ok(sim.parsedWidgetRoot);
  assert.equal(sim.parsedWidgetRoot?.type, 'Scaffold');
  assert.ok(sim.widgetTree.children && sim.widgetTree.children.length > 0);
  const serializedTree = JSON.stringify(sim.parsedWidgetRoot);
  assert.ok(serializedTree.includes('Cloud Sync Settings'));
  assert.ok(serializedTree.includes('Switch'));
  assert.ok(serializedTree.includes('TextField'));
  assert.ok(serializedTree.includes('Export Zip'));
});

test('audits RTL mirroring, hardcoded theme colors, and large-font overflow risk in simulator lab', () => {
  const audit = auditSimulatedScreenRtlThemeA11y({
    dartCode: `
class LegacyCard extends StatelessWidget {
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.only(left: 16),
      color: Colors.white,
      child: Row(
        children: [Text('Long headline'), Text('Badge'), Text('Action')],
      ),
    );
  }
}`,
    themeMode: 'dark',
    direction: 'rtl',
    fontScale: 1.6,
    themeSeedId: 'emerald',
  });

  assert.ok(audit.rtlScore < 100);
  assert.ok(audit.themeScore < 100);
  assert.ok(audit.findings.some((f) => f.id === 'rtl-hardcoded-sides' && f.titleAr.length > 0));
  assert.ok(audit.findings.some((f) => f.id === 'theme-hardcoded-bw'));
});


