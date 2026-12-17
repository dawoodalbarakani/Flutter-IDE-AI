import 'package:meta/meta.dart';

/// Supported Model Context Protocol version implemented by MOMKEN.
const String mcpProtocolVersion = '2024-11-05';

/// Immutable JSON-RPC 2.0 request envelope.
@immutable
final class JsonRpcRequest {
  const JsonRpcRequest({
    required this.jsonrpc,
    required this.method,
    this.id,
    this.params = const <String, Object?>{},
  });

  factory JsonRpcRequest.fromJson(Map<String, Object?> json) {
    final rawParams = json['params'];
    return JsonRpcRequest(
      jsonrpc: json['jsonrpc'] as String? ?? '',
      id: json['id'],
      method: json['method'] as String? ?? '',
      params: rawParams is Map<String, Object?>
          ? rawParams
          : rawParams is Map
              ? rawParams.map((k, v) => MapEntry(k.toString(), v))
              : const <String, Object?>{},
    );
  }

  final String jsonrpc;
  final Object? id;
  final String method;
  final Map<String, Object?> params;
}

/// Immutable JSON-RPC 2.0 response envelope.
@immutable
final class JsonRpcResponse {
  const JsonRpcResponse.success({
    required this.id,
    required Map<String, Object?> this.result,
  }) : error = null;

  const JsonRpcResponse.error({
    required this.id,
    required JsonRpcError this.error,
  }) : result = null;

  final Object? id;
  final Map<String, Object?>? result;
  final JsonRpcError? error;

  Map<String, Object?> toJson() => <String, Object?>{
        'jsonrpc': '2.0',
        'id': id,
        if (result != null) 'result': result,
        if (error != null) 'error': error!.toJson(),
      };
}

@immutable
final class JsonRpcError {
  const JsonRpcError({
    required this.code,
    required this.message,
    this.data,
  });

  final int code;
  final String message;
  final Object? data;

  Map<String, Object?> toJson() => <String, Object?>{
        'code': code,
        'message': message,
        if (data != null) 'data': data,
      };
}

@immutable
final class McpToolDefinition {
  const McpToolDefinition({
    required this.name,
    required this.description,
    required this.inputSchema,
  });

  final String name;
  final String description;
  final Map<String, Object?> inputSchema;

  Map<String, Object?> toJson() => <String, Object?>{
        'name': name,
        'description': description,
        'inputSchema': inputSchema,
      };
}

@immutable
final class McpDiagnostic {
  const McpDiagnostic({
    required this.ruleId,
    required this.severity,
    required this.category,
    required this.line,
    required this.title,
    required this.explanation,
    required this.suggestion,
    this.canAutoFix = false,
  });

  final String ruleId;
  final String severity; // 'error' | 'warning' | 'info'
  final String category;
  final int line;
  final String title;
  final String explanation;
  final String suggestion;
  final bool canAutoFix;

  Map<String, Object?> toJson() => <String, Object?>{
        'ruleId': ruleId,
        'severity': severity,
        'category': category,
        'line': line,
        'title': title,
        'explanation': explanation,
        'suggestion': suggestion,
        'canAutoFix': canAutoFix,
      };
}
