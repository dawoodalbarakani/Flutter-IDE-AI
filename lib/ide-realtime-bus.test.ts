import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acknowledgeIdeEvent,
  clearIdeChannel,
  getIdeChannelHistory,
  publishIdeEvent,
  sanitizeChannelId,
  subscribeIdeChannel,
} from './ide-realtime-bus';

test('sanitizeChannelId restricts unsafe paths and defaults cleanly', () => {
  assert.equal(sanitizeChannelId('vscode-main_1'), 'vscode-main_1');
  assert.equal(sanitizeChannelId('../etc/passwd'), 'default');
  assert.equal(sanitizeChannelId('   '), 'default');
});

test('publishes real-time IDE events to active subscribers with monotonic seq and replay', () => {
  const channel = 'test-ide-channel';
  clearIdeChannel(channel);

  const received: string[] = [];
  const unsubscribe = subscribeIdeChannel(channel, (evt) => {
    received.push(`${evt.seq}:${evt.type}`);
  });

  const e1 = publishIdeEvent(channel, 'code_suggestion', {
    filePath: 'lib/features/checkout/checkout_page.dart',
    startLine: 44,
    endLine: 46,
    title: 'Replace deprecated .withOpacity()',
    rationale: 'Preserve wide-gamut color precision on Flutter 3.27+',
    replacementCode: 'color: Colors.skyBlue.withValues(alpha: 0.15),',
  });

  const e2 = publishIdeEvent(channel, 'null_safety_highlight', {
    filePath: 'lib/features/checkout/checkout_page.dart',
    issues: [
      {
        line: 46,
        ruleId: 'avoid_null_bang_operator',
        severity: 'warning',
        title: 'Unsafe null assertion (!)',
        explanation: 'Throws TypeError if couponCode is null.',
        fixHint: 'Use `widget.couponCode ?? ""`',
      },
    ],
  });

  unsubscribe();

  assert.equal(received.length, 2);
  assert.equal(e2.seq > e1.seq, true);

  const replayed = getIdeChannelHistory(channel, e1.seq);
  assert.equal(replayed.length, 1);
  assert.equal(replayed[0].eventId, e2.eventId);
});

test('acknowledges suggestion and enforces idempotent event IDs', () => {
  const channel = 'test-ack-channel';
  clearIdeChannel(channel);

  const first = publishIdeEvent(
    channel,
    'performance_tip',
    {
      filePath: 'lib/main.dart',
      tipIndex: 1,
      totalTips: 1,
      category: 'Performance',
      impact: 'High',
      title: 'Remove shrinkWrap: true',
      recommendation: 'Use CustomScrollView + SliverList',
    },
    'fixed-id-1'
  );

  const duplicate = publishIdeEvent(
    channel,
    'performance_tip',
    {
      filePath: 'lib/main.dart',
      tipIndex: 1,
      totalTips: 1,
      category: 'Performance',
      impact: 'High',
      title: 'Duplicate ignored',
      recommendation: 'Ignored',
    },
    'fixed-id-1'
  );

  assert.equal(duplicate.seq, first.seq);
  assert.equal(getIdeChannelHistory(channel).length, 1);

  const ack = acknowledgeIdeEvent(channel, first.eventId, 'applied', 'lib/main.dart');
  assert.ok(ack);
  assert.equal(ack.type, 'ide_ack');
  const history = getIdeChannelHistory(channel);
  assert.equal(history[0].status, 'applied');
});
