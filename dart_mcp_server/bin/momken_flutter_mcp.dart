import 'dart:io';

import 'package:momken_flutter_mcp/momken_flutter_mcp.dart';
import 'package:path/path.dart' as p;

Future<void> main(List<String> args) async {
  var workspaceRoot = Directory.current.path;
  final wsFlagIndex = args.indexOf('--workspace');
  if (wsFlagIndex != -1 && wsFlagIndex + 1 < args.length) {
    workspaceRoot = p.normalize(p.absolute(args[wsFlagIndex + 1]));
  }

  final server = MomkenFlutterMcpServer(workspaceRoot: workspaceRoot);
  await server.serveStdio();
}
