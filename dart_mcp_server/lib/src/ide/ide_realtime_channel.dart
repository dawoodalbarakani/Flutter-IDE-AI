import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:meta/meta.dart';

/// Real-time MCP JSON-RPC 2.0 notification emitted to the connected IDE editor.
@immutable
final class IdeRealtimeNotification {
  const IdeRealtimeNotification({
    required this.seq,
    required this.method,
    required this.params,
    required this.timestamp,
  });

  final int seq;
  final String method;
  final Map<String, Object?> params;
  final String timestamp;

  Map<String, Object?> toJsonRpcNotification() => <String, Object?>{
        'jsonrpc': '2.0',
        'method': method,
        'params': <String, Object?>{
          'seq': seq,
          'timestamp': timestamp,
          ...params,
        },
      };
}

/// Broadcast channel allowing MOMKEN MCP handlers and connected LLMs to stream
/// live code suggestions, null-safety highlights, and performance tips into the IDE.
final class IdeRealtimeChannel {
  IdeRealtimeChannel();

  final StreamController<IdeRealtimeNotification> _controller =
      StreamController<IdeRealtimeNotification>.broadcast();
  final List<IdeRealtimeNotification> _history = <IdeRealtimeNotification>[];
  int _nextSeq = 1;

  Stream<IdeRealtimeNotification> get stream => _controller.stream;

  List<IdeRealtimeNotification> get history =>
      List<IdeRealtimeNotification>.unmodifiable(_history);

  IdeRealtimeNotification pushCodeSuggestion({
    required String filePath,
    required int startLine,
    required int endLine,
    required String title,
    required String rationale,
    required String replacementCode,
    String statePattern = 'general',
  }) {
    return _emit(
      'notifications/momken/codeSuggestion',
      <String, Object?>{
        'filePath': filePath,
        'startLine': startLine,
        'endLine': endLine,
        'title': title,
        'rationale': rationale,
        'replacementCode': replacementCode,
        'statePattern': statePattern,
      },
    );
  }

  IdeRealtimeNotification highlightNullSafetyIssues({
    required String filePath,
    required List<Map<String, Object?>> issues,
  }) {
    return _emit(
      'notifications/momken/nullSafetyHighlight',
      <String, Object?>{
        'filePath': filePath,
        'issueCount': issues.length,
        'issues': issues,
      },
    );
  }

  IdeRealtimeNotification streamPerformanceTip({
    required String filePath,
    required int tipIndex,
    required int totalTips,
    required String category,
    required String impact,
    required String title,
    required String recommendation,
    int? line,
  }) {
    return _emit(
      'notifications/momken/performanceTip',
      <String, Object?>{
        'filePath': filePath,
        'tipIndex': tipIndex,
        'totalTips': totalTips,
        'category': category,
        'impact': impact,
        'title': title,
        'recommendation': recommendation,
        if (line != null) 'line': line,
      },
    );
  }

  /// Forwards broadcast notifications directly over stdout in stdio MCP transport.
  StreamSubscription<IdeRealtimeNotification> attachStdout({IOSink? sink}) {
    final target = sink ?? stdout;
    return stream.listen((notification) {
      target.writeln(jsonEncode(notification.toJsonRpcNotification()));
    });
  }

  IdeRealtimeNotification _emit(String method, Map<String, Object?> params) {
    final notification = IdeRealtimeNotification(
      seq: _nextSeq++,
      method: method,
      params: params,
      timestamp: DateTime.now().toUtc().toIso8601String(),
    );
    _history.add(notification);
    if (_history.length > 100) {
      _history.removeAt(0);
    }
    if (!_controller.isClosed) {
      _controller.add(notification);
    }
    return notification;
  }

  Future<void> dispose() => _controller.close();
}
