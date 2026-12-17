import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlutterSimulation, SIMULATED_DEVICES } from './flutter-simulator';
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
