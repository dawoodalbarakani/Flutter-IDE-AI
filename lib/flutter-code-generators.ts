export type FlutterStatePattern = 'riverpod' | 'bloc';

export interface ArchitectureDesign {
  feature: string;
  stateManagement: FlutterStatePattern;
  offlineFirst: boolean;
  recommendedPackages: string[];
  folderStructure: string;
  invariants: string[];
  starterCode: string;
}

export function normalizeFeatureName(raw: string): { snake: string; pascal: string; camel: string } {
  const trimmed = raw.trim();
  const words = trimmed
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) throw new Error('featureName must contain at least one letter or number');

  const snake = words.map((word) => word.toLowerCase()).join('_');
  const pascal = words.map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase()).join('');
  if (!/^[a-z][a-z0-9_]*$/.test(snake)) throw new Error('featureName must produce a valid Dart identifier');
  return { snake, pascal, camel: pascal[0].toLowerCase() + pascal.slice(1) };
}

function normalizeEntityName(raw: string): { pascal: string; snake: string; camel: string } {
  const normalized = normalizeFeatureName(raw);
  return normalized;
}

export function buildArchitectureDesign(
  featureName: string,
  stateManagement: string,
  offlineFirst: boolean,
): ArchitectureDesign {
  if (stateManagement !== 'riverpod' && stateManagement !== 'bloc') {
    throw new Error('stateManagement must be either riverpod or bloc');
  }
  const { snake, pascal, camel } = normalizeFeatureName(featureName);
  const isRiverpod = stateManagement === 'riverpod';
  const folders = [
    'lib/',
    '├── core/',
    '│   ├── errors/app_failure.dart',
    '│   ├── network/dio_client.dart',
    '│   └── router/app_router.dart',
    '└── features/',
    `    └── ${snake}/`,
    `        ├── data/`,
    `        │   ├── ${snake}_dto.dart`,
    `        │   ├── ${snake}_repository_impl.dart`,
    ...(offlineFirst ? [`        │   └── ${snake}_local_data_source.dart  # Drift cache`] : []),
    `        ├── domain/`,
    `        │   ├── ${snake}_entity.dart`,
    `        │   └── ${snake}_repository.dart`,
    isRiverpod ? `        └── presentation/` : `        └── bloc/`,
    isRiverpod
      ? `            ├── ${snake}_controller.dart  # @riverpod AsyncNotifier`
      : `            ├── ${snake}_bloc.dart        # Event -> Bloc -> State`,
    isRiverpod
      ? `            └── ${snake}_screen.dart      # ConsumerWidget`
      : `            ├── ${snake}_event.dart`,
    ...(!isRiverpod ? [`            └── ${snake}_state.dart`, `        └── view/`, `            └── ${snake}_page.dart`] : []),

  ].join('\n');

  const starterCode = isRiverpod
    ? [
        `import 'package:dio/dio.dart';`,
        `import 'package:riverpod_annotation/riverpod_annotation.dart';`,
        '',
        `import '../domain/${snake}_entity.dart';`,
        `import '../domain/${snake}_repository.dart';`,
        '',
        `part '${snake}_controller.g.dart';`,
        '',
        `@riverpod`,
        `${pascal}Repository ${camel}Repository(Ref ref) {`,
        `  throw UnimplementedError('Override ${camel}RepositoryProvider at the composition root');`,
        `}`,
        '',
        `@riverpod`,
        `class ${pascal}Controller extends _\$${pascal}Controller {`,
        `  CancelToken? _activeCancelToken;`,
        '',
        `  @override`,
        `  Future<List<${pascal}Entity>> build() {`,
        `    _activeCancelToken?.cancel('Superseded by rebuild');`,
        `    ref.onDispose(() => _activeCancelToken?.cancel());`,
        `    return _fetch(ref.watch(${camel}RepositoryProvider));`,
        `  }`,
        '',
        `  Future<List<${pascal}Entity>> _fetch(${pascal}Repository repository) {`,
        `    final token = CancelToken();`,
        `    _activeCancelToken = token;`,
        `    return repository.fetchAll(cancelToken: token);`,
        `  }`,
        '',
        `  Future<void> refresh() async {`,
        `    _activeCancelToken?.cancel('Superseded by refresh');`,
        `    state = const AsyncLoading();`,
        `    state = await AsyncValue.guard(() => _fetch(ref.read(${camel}RepositoryProvider)));`,
        `  }`,
        `}`,
      ].join('\n')
    : [
        `import 'package:bloc_concurrency/bloc_concurrency.dart';`,
        `import 'package:flutter_bloc/flutter_bloc.dart';`,
        '',
        `import '../domain/${snake}_entity.dart';`,
        `import '../domain/${snake}_repository.dart';`,
        '',
        `sealed class ${pascal}Event { const ${pascal}Event(); }`,
        `final class ${pascal}Started extends ${pascal}Event { const ${pascal}Started(); }`,
        `final class ${pascal}Refreshed extends ${pascal}Event { const ${pascal}Refreshed(); }`,
        '',
        `sealed class ${pascal}State { const ${pascal}State(); }`,
        `final class ${pascal}Initial extends ${pascal}State { const ${pascal}Initial(); }`,
        `final class ${pascal}Loading extends ${pascal}State { const ${pascal}Loading(); }`,
        `final class ${pascal}Loaded extends ${pascal}State { const ${pascal}Loaded(this.items); final List<${pascal}Entity> items; }`,
        `final class ${pascal}Failure extends ${pascal}State { const ${pascal}Failure(this.message); final String message; }`,
        '',
        `final class ${pascal}Bloc extends Bloc<${pascal}Event, ${pascal}State> {`,
        `  ${pascal}Bloc(this._repository) : super(const ${pascal}Initial()) {`,
        `    on<${pascal}Started>(_onLoad, transformer: droppable());`,
        `    on<${pascal}Refreshed>(_onLoad, transformer: restartable());`,
        `  }`,
        `  final ${pascal}Repository _repository;`,
        `  Future<void> _onLoad(${pascal}Event event, Emitter<${pascal}State> emit) async {`,
        `    emit(const ${pascal}Loading());`,
        `    try { emit(${pascal}Loaded(await _repository.fetchAll())); }`,
        `    catch (error) { emit(${pascal}Failure(error.toString())); }`,
        `  }`,
        `}`,
      ].join('\n');

  return {
    feature: snake,
    stateManagement,
    offlineFirst,
    recommendedPackages: isRiverpod
      ? ['flutter_riverpod', 'riverpod_annotation', 'riverpod_generator', 'go_router', 'dio', ...(offlineFirst ? ['drift'] : [])]
      : ['flutter_bloc', 'bloc_concurrency', 'go_router', 'dio', ...(offlineFirst ? ['drift'] : [])],
    folderStructure: folders,
    invariants: isRiverpod
      ? [
          'Use ref.watch only while building provider dependencies and ref.read in event handlers.',
          'Cancel in-flight requests with a Dio CancelToken registered through ref.onDispose.',
          'Keep domain entities independent of Flutter UI and serialization concerns.',
          'Generate *.g.dart with build_runner; do not hand-author generated provider files.',
        ]
      : [
          'Keep BuildContext and Flutter widgets out of BLoC classes.',
          'Use droppable for duplicate submissions and restartable for replaceable requests.',
          'Keep events and states immutable and exhaustively handled.',
          'Keep repository interfaces in the domain layer and implementations in the data layer.',
        ],
    starterCode,
  };
}

export function generateStateManagementCode(pattern: string, entityName: string): string {
  if (pattern !== 'riverpod' && pattern !== 'bloc') {
    throw new Error('pattern must be either riverpod or bloc');
  }
  const { snake, pascal, camel } = normalizeEntityName(entityName);
  if (pattern === 'riverpod') {
    return [
      `import 'package:dio/dio.dart';`,
      `import 'package:riverpod_annotation/riverpod_annotation.dart';`,
      '',
      `part '${snake}_controller.g.dart';`,
      '',
      `final class ${pascal} {`,
      `  const ${pascal}({required this.id});`,
      `  final String id;`,
      `}`,
      '',
      `abstract interface class ${pascal}Repository {`,
      `  Future<List<${pascal}>> fetchAll({CancelToken? cancelToken});`,
      `}`,
      '',
      `@riverpod`,
      `${pascal}Repository ${camel}Repository(Ref ref) =>`,
      `    throw UnimplementedError('Override ${camel}RepositoryProvider at the app composition root');`,
      '',
      `@riverpod`,
      `class ${pascal}Controller extends _\$${pascal}Controller {`,
      `  CancelToken? _activeCancelToken;`,
      '',
      `  @override`,
      `  Future<List<${pascal}>> build() {`,
      `    _activeCancelToken?.cancel('Superseded by rebuild');`,
      `    ref.onDispose(() => _activeCancelToken?.cancel());`,
      `    return _load(ref.watch(${camel}RepositoryProvider));`,
      `  }`,
      '',
      `  Future<List<${pascal}>> _load(${pascal}Repository repository) {`,
      `    final token = CancelToken();`,
      `    _activeCancelToken = token;`,
      `    return repository.fetchAll(cancelToken: token);`,
      `  }`,
      '',
      `  Future<void> refresh() async {`,
      `    _activeCancelToken?.cancel('Superseded by refresh');`,
      `    state = const AsyncLoading();`,
      `    state = await AsyncValue.guard(() => _load(ref.read(${camel}RepositoryProvider)));`,
      `  }`,
      `}`,
    ].join('\n');
  }

  return [
    `import 'package:bloc_concurrency/bloc_concurrency.dart';`,
    `import 'package:flutter_bloc/flutter_bloc.dart';`,
    '',
    `final class ${pascal} { const ${pascal}({required this.id}); final String id; }`,
    `abstract interface class ${pascal}Repository { Future<List<${pascal}>> fetchAll(); }`,
    '',
    `sealed class ${pascal}Event { const ${pascal}Event(); }`,
    `final class ${pascal}Started extends ${pascal}Event { const ${pascal}Started(); }`,
    `final class ${pascal}Refreshed extends ${pascal}Event { const ${pascal}Refreshed(); }`,
    '',
    `sealed class ${pascal}State { const ${pascal}State(); }`,
    `final class ${pascal}Initial extends ${pascal}State { const ${pascal}Initial(); }`,
    `final class ${pascal}Loading extends ${pascal}State { const ${pascal}Loading(); }`,
    `final class ${pascal}Loaded extends ${pascal}State { const ${pascal}Loaded(this.items); final List<${pascal}> items; }`,
    `final class ${pascal}Failure extends ${pascal}State { const ${pascal}Failure(this.message); final String message; }`,
    '',
    `final class ${pascal}Bloc extends Bloc<${pascal}Event, ${pascal}State> {`,
    `  ${pascal}Bloc(this._repository) : super(const ${pascal}Initial()) {`,
    `    on<${pascal}Started>(_onLoad, transformer: droppable());`,
    `    on<${pascal}Refreshed>(_onLoad, transformer: restartable());`,
    `  }`,
    `  final ${pascal}Repository _repository;`,
    `  Future<void> _onLoad(${pascal}Event event, Emitter<${pascal}State> emit) async {`,
    `    emit(const ${pascal}Loading());`,
    `    try { emit(${pascal}Loaded(await _repository.fetchAll())); }`,
    `    catch (error) { emit(${pascal}Failure(error.toString())); }`,
    `  }`,
    `}`,
  ].join('\n');
}
