import 'package:meta/meta.dart';

enum StatePattern { riverpod, bloc }

@immutable
final class GeneratedBoilerplate {
  const GeneratedBoilerplate({
    required this.featureSnake,
    required this.featurePascal,
    required this.statePattern,
    required this.files,
  });

  final String featureSnake;
  final String featurePascal;
  final StatePattern statePattern;
  final Map<String, String> files;

  Map<String, Object?> toJson() => <String, Object?>{
        'featureSnake': featureSnake,
        'featurePascal': featurePascal,
        'statePattern': statePattern.name,
        'fileCount': files.length,
        'files': files,
      };
}

/// Generates clean, feature-first Dart 3 boilerplate for BLoC or Riverpod.
final class ArchitectureGenerator {
  const ArchitectureGenerator();

  GeneratedBoilerplate generateFeature({
    required String featureName,
    required StatePattern statePattern,
    bool offlineFirst = false,
  }) {
    final snake = _toSnakeCase(featureName);
    final pascal = _toPascalCase(snake);
    final camel = pascal[0].toLowerCase() + pascal.substring(1);

    final files = <String, String>{
      'lib/features/$snake/domain/${snake}_entity.dart': _domainEntity(pascal),
      'lib/features/$snake/domain/${snake}_repository.dart':
          _domainRepository(snake, pascal, offlineFirst),
      'lib/features/$snake/data/${snake}_repository_impl.dart':
          _dataRepositoryImpl(snake, pascal),
    };

    if (statePattern == StatePattern.bloc) {
      files['lib/features/$snake/bloc/${snake}_event.dart'] = _blocEvent(pascal);
      files['lib/features/$snake/bloc/${snake}_state.dart'] = _blocState(pascal);
      files['lib/features/$snake/bloc/${snake}_bloc.dart'] =
          _blocClass(snake, pascal, camel);
      files['lib/features/$snake/view/${snake}_page.dart'] =
          _blocPage(snake, pascal);
    } else {
      files['lib/features/$snake/presentation/${snake}_controller.dart'] =
          _riverpodController(snake, pascal, camel);
      files['lib/features/$snake/presentation/${snake}_screen.dart'] =
          _riverpodScreen(snake, pascal, camel);
    }

    return GeneratedBoilerplate(
      featureSnake: snake,
      featurePascal: pascal,
      statePattern: statePattern,
      files: files,
    );
  }

  String _toSnakeCase(String raw) {
    final cleaned = raw.trim().replaceAll(RegExp(r'[^a-zA-Z0-9]+'), '_');
    final withUnderscores = cleaned.replaceAllMapped(
      RegExp(r'([a-z0-9])([A-Z])'),
      (m) => '${m.group(1)}_${m.group(2)}',
    );
    final normalized =
        withUnderscores.toLowerCase().replaceAll(RegExp(r'_+'), '_').replaceAll(RegExp(r'^_|_$'), '');
    return normalized.isEmpty ? 'feature_module' : normalized;
  }

  String _toPascalCase(String snake) {
    return snake
        .split('_')
        .where((s) => s.isNotEmpty)
        .map((s) => s[0].toUpperCase() + s.substring(1))
        .join();
  }

  String _domainEntity(String pascal) => '''
import 'package:meta/meta.dart';

@immutable
final class ${pascal}Entity {
  const ${pascal}Entity({
    required this.id,
    required this.title,
    required this.updatedAt,
  });

  final String id;
  final String title;
  final DateTime updatedAt;

  ${pascal}Entity copyWith({
    String? id,
    String? title,
    DateTime? updatedAt,
  }) {
    return ${pascal}Entity(
      id: id ?? this.id,
      title: title ?? this.title,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}
''';

  String _domainRepository(String snake, String pascal, bool offlineFirst) => '''
import 'package:dio/dio.dart';

import '${snake}_entity.dart';

abstract interface class ${pascal}Repository {
  Future<List<${pascal}Entity>> fetchAll({CancelToken? cancelToken});
  ${offlineFirst ? 'Stream<List<${pascal}Entity>> watchLocalCache();' : ''}
  Future<void> save(${pascal}Entity item);
}
''';

  String _dataRepositoryImpl(String snake, String pascal) => '''
import 'package:dio/dio.dart';

import '../domain/${snake}_entity.dart';
import '../domain/${snake}_repository.dart';

final class ${pascal}RepositoryImpl implements ${pascal}Repository {
  const ${pascal}RepositoryImpl(this._dio);

  final Dio _dio;

  @override
  Future<List<${pascal}Entity>> fetchAll({CancelToken? cancelToken}) async {
    final response = await _dio.get<List<Object?>>(
      '/$snake',
      cancelToken: cancelToken,
    );
    final rawList = response.data ?? const <Object?>[];
    return rawList
        .whereType<Map<String, Object?>>()
        .map(
          (json) => ${pascal}Entity(
            id: json['id']?.toString() ?? '',
            title: json['title']?.toString() ?? '',
            updatedAt: DateTime.tryParse(json['updatedAt']?.toString() ?? '') ??
                DateTime.now(),
          ),
        )
        .toList(growable: false);
  }

  @override
  Future<void> save(${pascal}Entity item) async {
    await _dio.post<void>(
      '/$snake',
      data: <String, Object?>{'id': item.id, 'title': item.title},
    );
  }
}
''';

  String _blocEvent(String pascal) => '''
sealed class ${pascal}Event {
  const ${pascal}Event();
}

final class ${pascal}Started extends ${pascal}Event {
  const ${pascal}Started();
}

final class ${pascal}Refreshed extends ${pascal}Event {
  const ${pascal}Refreshed();
}
''';

  String _blocState(String pascal) => '''
import '../domain/${_toSnakeCase(pascal)}_entity.dart';

sealed class ${pascal}State {
  const ${pascal}State();
}

final class ${pascal}Initial extends ${pascal}State {
  const ${pascal}Initial();
}

final class ${pascal}Loading extends ${pascal}State {
  const ${pascal}Loading();
}

final class ${pascal}Loaded extends ${pascal}State {
  const ${pascal}Loaded(this.items);
  final List<${pascal}Entity> items;
}

final class ${pascal}Failure extends ${pascal}State {
  const ${pascal}Failure(this.message);
  final String message;
}
''';

  String _blocClass(String snake, String pascal, String camel) => '''
import 'package:bloc_concurrency/bloc_concurrency.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../domain/${snake}_repository.dart';
import '${snake}_event.dart';
import '${snake}_state.dart';

final class ${pascal}Bloc extends Bloc<${pascal}Event, ${pascal}State> {
  ${pascal}Bloc(this._repository) : super(const ${pascal}Initial()) {
    on<${pascal}Started>(_onLoad, transformer: droppable());
    on<${pascal}Refreshed>(_onLoad, transformer: restartable());
  }

  final ${pascal}Repository _repository;

  Future<void> _onLoad(
    ${pascal}Event event,
    Emitter<${pascal}State> emit,
  ) async {
    emit(const ${pascal}Loading());
    try {
      final items = await _repository.fetchAll();
      emit(${pascal}Loaded(items));
    } catch (error) {
      emit(${pascal}Failure(error.toString()));
    }
  }
}
''';

  String _blocPage(String snake, String pascal) => '''
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../bloc/${snake}_bloc.dart';
import '../bloc/${snake}_event.dart';
import '../bloc/${snake}_state.dart';
import '../domain/${snake}_repository.dart';

class ${pascal}Page extends StatelessWidget {
  const ${pascal}Page({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<${pascal}Bloc>(
      create: (context) =>
          ${pascal}Bloc(context.read<${pascal}Repository>())
            ..add(const ${pascal}Started()),
      child: const _${pascal}View(),
    );
  }
}

class _${pascal}View extends StatelessWidget {
  const _${pascal}View();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('$pascal')),
      body: BlocBuilder<${pascal}Bloc, ${pascal}State>(
        builder: (context, state) => switch (state) {
          ${pascal}Initial() || ${pascal}Loading() =>
            const Center(child: CircularProgressIndicator.adaptive()),
          ${pascal}Failure(:final message) =>
            Center(child: Text(message)),
          ${pascal}Loaded(:final items) => ListView.builder(
              itemCount: items.length,
              itemBuilder: (context, index) => ListTile(
                title: Text(items[index].title),
              ),
            ),
        },
      ),
    );
  }
}
''';

  String _riverpodController(String snake, String pascal, String camel) => '''
import 'package:dio/dio.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import '../domain/${snake}_entity.dart';
import '../domain/${snake}_repository.dart';

part '${snake}_controller.g.dart';

@riverpod
${pascal}Repository ${camel}Repository(Ref ref) {
  throw UnimplementedError('Override ${camel}RepositoryProvider at root');
}

@riverpod
class ${pascal}Controller extends _\$${pascal}Controller {
  @override
  Future<List<${pascal}Entity>> build() async {
    final cancelToken = CancelToken();
    ref.onDispose(cancelToken.cancel);
    return ref.watch(${camel}RepositoryProvider).fetchAll(cancelToken: cancelToken);
  }

  Future<void> refreshList() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final cancelToken = CancelToken();
      ref.onDispose(cancelToken.cancel);
      return ref.read(${camel}RepositoryProvider).fetchAll(cancelToken: cancelToken);
    });
  }
}
''';

  String _riverpodScreen(String snake, String pascal, String camel) => '''
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '${snake}_controller.dart';

class ${pascal}Screen extends ConsumerWidget {
  const ${pascal}Screen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncItems = ref.watch(${camel}ControllerProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('$pascal')),
      body: asyncItems.when(
        loading: () => const Center(child: CircularProgressIndicator.adaptive()),
        error: (err, _) => Center(child: Text(err.toString())),
        data: (items) => ListView.builder(
          itemCount: items.length,
          itemBuilder: (context, index) => ListTile(
            title: Text(items[index].title),
          ),
        ),
      ),
    );
  }
}
''';
}
