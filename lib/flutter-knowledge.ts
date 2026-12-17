export interface PubPackageInsight {
  name: string;
  latestVersion: string;
  category: 'State Management' | 'Networking' | 'Routing' | 'Code Gen & Models' | 'Local Storage' | 'Testing' | 'UI & Performance' | 'Observability';
  summary: string;
  nullSafety: boolean;
  platforms: string[];
  pubPoints: number;
  likes: number;
  popularityPercent: number;
  architectureRole: string;
  recommendedWhen: string;
  avoidWhen: string;
  snippet: string;
}

export const CURATED_PUB_PACKAGES: PubPackageInsight[] = [
  {
    name: 'flutter_riverpod',
    latestVersion: '2.6.1',
    category: 'State Management',
    summary: 'Compile-safe reactive caching and dependency injection framework with zero BuildContext coupling.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 3450,
    popularityPercent: 99,
    architectureRole: 'Presentation & Domain DI / AsyncNotifier state',
    recommendedWhen: 'New medium-to-large apps needing compile-time provider safety, easy testing overrides, and clean async caching.',
    avoidWhen: 'Teams strictly standardized on event-driven finite state machines with strict event replay logs.',
    snippet: `@riverpod
class OrderController extends _$OrderController {
  @override
  FutureOr<List<Order>> build() => ref.watch(orderRepoProvider).fetchAll();
}`,
  },
  {
    name: 'riverpod_annotation',
    latestVersion: '2.6.1',
    category: 'Code Gen & Models',
    summary: 'Code-generation annotations (@riverpod) for type-safe Riverpod providers and AsyncNotifier classes.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 1120,
    popularityPercent: 96,
    architectureRole: 'Boilerplate elimination for Riverpod family & autoDispose providers',
    recommendedWhen: 'Used alongside flutter_riverpod + riverpod_generator for strict type-safe provider signatures.',
    avoidWhen: 'Build runner latency cannot be tolerated in tiny prototypes.',
    snippet: `@riverpod
Future<UserProfile> userProfile(Ref ref, String userId) async {
  return ref.watch(apiClientProvider).getUser(userId);
}`,
  },
  {
    name: 'flutter_bloc',
    latestVersion: '9.1.0',
    category: 'State Management',
    summary: 'Predictable event-to-state management library enforcing strict separation between business logic and Flutter widgets.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 7200,
    popularityPercent: 99,
    architectureRole: 'Enterprise feature-first BLoC/Cubit state orchestration',
    recommendedWhen: 'Large multi-squad codebases requiring strict event traceability, BlocObserver analytics, and deterministic state transitions.',
    avoidWhen: 'Simple ephemeral widget toggles where a lightweight ValueNotifier or Cubit suffices.',
    snippet: `class AuthBloc extends Bloc<AuthEvent, AuthState> {
  AuthBloc(this._repo) : super(const AuthState.initial()) {
    on<AuthSignInRequested>(_onSignIn, transformer: droppable());
  }
}`,
  },
  {
    name: 'bloc_concurrency',
    latestVersion: '0.3.0',
    category: 'State Management',
    summary: 'Custom event transformers (concurrent, sequential, droppable, restartable) for flutter_bloc.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 150,
    likes: 640,
    popularityPercent: 92,
    architectureRole: 'Debouncing search events and preventing duplicate form submissions in BLoC',
    recommendedWhen: 'Handling search-as-you-type (restartable) or payment/submit buttons (droppable) inside Bloc.',
    avoidWhen: 'Using Cubit-only state without Event streams.',
    snippet: `on<SearchQueryChanged>(_onQuery, transformer: restartable());`,
  },
  {
    name: 'go_router',
    latestVersion: '14.8.1',
    category: 'Routing',
    summary: 'Declarative URL-based Router API v2 supporting deep linking, StatefulShellRoute tabs, and auth redirects.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 4180,
    popularityPercent: 99,
    architectureRole: 'Type-safe navigation graph, auth guards, and web URL synchronization',
    recommendedWhen: 'Every production Flutter app needing deep links, nested bottom navigation shells, or Flutter Web.',
    avoidWhen: 'Single-screen utilities with no deep-linking requirements.',
    snippet: `StatefulShellRoute.indexedStack(
  builder: (context, state, shell) => AppScaffold(shell: shell),
  branches: [...],
)`,
  },
  {
    name: 'freezed_annotation',
    latestVersion: '3.0.0',
    category: 'Code Gen & Models',
    summary: 'Immutable unions, sealed state hierarchies, copyWith, and JSON equality for Dart 3.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 3890,
    popularityPercent: 98,
    architectureRole: 'Immutable Domain Entities, BLoC States/Events, and Failure unions',
    recommendedWhen: 'Modeling complex states and DTOs with exhaustive Dart 3 switch pattern matching.',
    avoidWhen: 'Simple 2-field classes where native Dart 3 sealed classes + Equatable are enough.',
    snippet: `@freezed
sealed class CheckoutState with _$CheckoutState {
  const factory CheckoutState.idle() = _Idle;
  const factory CheckoutState.loading() = _Loading;
  const factory CheckoutState.failure(AppFailure error) = _Failure;
}`,
  },
  {
    name: 'dio',
    latestVersion: '5.8.0+1',
    category: 'Networking',
    summary: 'Powerful HTTP client for Dart with interceptors, CancelToken, FormData, and retry/refresh pipelines.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 6950,
    popularityPercent: 99,
    architectureRole: 'Data-layer HTTP transport with Auth token refresh & request cancellation',
    recommendedWhen: 'Production REST APIs requiring JWT refresh queues, upload progress, and timeout governance.',
    avoidWhen: 'Trivial single GET calls where package:http is sufficient.',
    snippet: `dio.interceptors.add(QueuedInterceptorsWrapper(
  onError: (err, handler) async { /* atomic token refresh */ },
));`,
  },
  {
    name: 'drift',
    latestVersion: '2.26.0',
    category: 'Local Storage',
    summary: 'Reactive persistence library for Flutter and Dart built on SQLite with compile-time type-safe SQL queries.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 2340,
    popularityPercent: 96,
    architectureRole: 'Offline-first relational SQLite cache with reactive Stream watches',
    recommendedWhen: 'Apps requiring offline sync queues, relational queries, migrations, and encrypted SQLCipher support.',
    avoidWhen: 'Storing only 3-4 lightweight user preferences (use shared_preferences or flutter_secure_storage).',
    snippet: `Stream<List<Task>> watchPendingTasks() =>
  (select(tasks)..where((t) => t.completed.equals(false))).watch();`,
  },
  {
    name: 'flutter_secure_storage',
    latestVersion: '9.2.4',
    category: 'Local Storage',
    summary: 'Encrypted key-value storage backed by iOS Keychain and Android EncryptedSharedPreferences/Keystore.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 150,
    likes: 2890,
    popularityPercent: 98,
    architectureRole: 'Storing OAuth refresh tokens, biometric keys, and sensitive user secrets',
    recommendedWhen: 'Always for auth tokens and PII—never store tokens in plain SharedPreferences.',
    avoidWhen: 'Large binary blobs or non-sensitive UI theme toggles.',
    snippet: `const storage = FlutterSecureStorage(
  aOptions: AndroidOptions(encryptedSharedPreferences: true),
);`,
  },
  {
    name: 'patrol',
    latestVersion: '3.14.0',
    category: 'Testing',
    summary: 'Flutter-first UI integration testing framework capable of interacting with native OS permission dialogs and WebViews.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'macOS'],
    pubPoints: 150,
    likes: 1280,
    popularityPercent: 91,
    architectureRole: 'End-to-end native + Flutter integration testing in CI/CD',
    recommendedWhen: 'Testing real onboarding flows, push notification permissions, camera prompts, and OAuth WebViews.',
    avoidWhen: 'Pure domain unit tests (use dart test + mocktail + bloc_test).',
    snippet: `patrolTest('grants notification permission and completes checkout', ($) async {
  await $.pumpWidgetAndSettle(const App());
  await $.native.grantPermissionWhenInUse();
});`,
  },
  {
    name: 'bloc_test',
    latestVersion: '10.0.0',
    category: 'Testing',
    summary: 'Testing library built to verify BLoC and Cubit state transitions cleanly with expect/seed/verify hooks.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 1840,
    popularityPercent: 95,
    architectureRole: 'Deterministic state-machine unit tests for every BLoC/Cubit',
    recommendedWhen: 'Every codebase using flutter_bloc to guarantee zero regression on state transitions.',
    avoidWhen: 'Riverpod-only projects (use ProviderContainer.test / riverpod test utilities).',
    snippet: `blocTest<AuthBloc, AuthState>(
  'emits [loading, authenticated] when signIn succeeds',
  build: () => AuthBloc(mockRepo),
  act: (bloc) => bloc.add(const AuthSignInRequested('a@b.com')),
  expect: () => [const AuthState.loading(), AuthState.authenticated(user)],
);`,
  },
  {
    name: 'very_good_analysis',
    latestVersion: '7.0.0',
    category: 'Observability',
    summary: 'Strict Dart & Flutter lint ruleset enforcing null-safety, const constructors, public docs, and unawaited futures.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 1410,
    popularityPercent: 94,
    architectureRole: 'Static analysis baseline in analysis_options.yaml for enterprise teams',
    recommendedWhen: 'Production apps aiming for zero unawaited_futures, strict type inference, and clean PR gates.',
    avoidWhen: 'Throwaway hackathon prototypes.',
    snippet: `include: package:very_good_analysis/analysis_options.yaml
analyzer:
  errors:
    invalid_annotation_target: ignore`,
  },
  {
    name: 'cached_network_image',
    latestVersion: '3.4.1',
    category: 'UI & Performance',
    summary: 'Disk/memory cached network image widget with shimmer placeholders, memCacheWidth sizing, and error fallbacks.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 150,
    likes: 5120,
    popularityPercent: 98,
    architectureRole: '120Hz smooth scrolling image lists without decoded bitmap jank',
    recommendedWhen: 'Rendering product grids, avatars, and feeds where decoded image dimensions should match display constraints.',
    avoidWhen: 'Bundled static assets (use precacheImage + Image.asset).',
    snippet: `CachedNetworkImage(
  imageUrl: product.thumbnailUrl,
  memCacheWidth: 480,
  fadeInDuration: const Duration(milliseconds: 140),
  errorWidget: (_, __, ___) => const Icon(Icons.broken_image_outlined),
)`,
  },
  {
    name: 'flutter_animate',
    latestVersion: '4.5.2',
    category: 'UI & Performance',
    summary: 'Declarative, composable GPU-friendly micro-animations with zero boilerplate AnimationController disposal bugs.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 3290,
    popularityPercent: 95,
    architectureRole: 'High-polish staggered UI transitions and micro-interactions',
    recommendedWhen: 'Staggered list entrances, shimmer skeletons, and tactile feedback without controller leaks.',
    avoidWhen: 'Complex physics simulations or Rive vector state machines.',
    snippet: `Card(child: content)
  .animate()
  .fadeIn(duration: 180.ms, curve: Curves.easeOutCubic)
  .slideY(begin: 0.04, end: 0);`,
  },
  {
    name: 'talker_flutter',
    latestVersion: '4.6.14',
    category: 'Observability',
    summary: 'Structured error tracking, Dio HTTP inspector, and BLoC/Riverpod observer logs with release-safe filtering.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 150,
    likes: 890,
    popularityPercent: 89,
    architectureRole: 'Unified BLoC/Riverpod transition tracing and HTTP debugging',
    recommendedWhen: 'QA builds and production crash-breadcrumb pipelines integrated with Sentry or Crashlytics.',
    avoidWhen: 'Production builds logging raw PII or Authorization headers (always redact sensitive fields).',
    snippet: `Bloc.observer = TalkerBlocObserver(
  talker: talker,
  settings: const TalkerBlocLoggerSettings(printTransitions: true),
);`,
  },
  {
    name: 'mocktail',
    latestVersion: '1.0.4',
    category: 'Testing',
    summary: 'Null-safe Dart mocking library requiring zero build_runner codegen for fast unit and BLoC/Riverpod tests.',
    nullSafety: true,
    platforms: ['Android', 'iOS', 'Web', 'macOS', 'Windows', 'Linux'],
    pubPoints: 160,
    likes: 1970,
    popularityPercent: 97,
    architectureRole: 'Mocking repositories and data sources in dart test & bloc_test',
    recommendedWhen: 'Every repository/service unit test suite where fast test iteration matters.',
    avoidWhen: 'Real database integration tests (prefer in-memory Drift SQLite).',
    snippet: `class MockOrderRepo extends Mock implements OrderRepository {}
when(() => repo.fetchOrders()).thenAnswer((_) async => [sampleOrder]);`,
  },
];

export interface ArchitecturalBlueprint {
  id: string;
  uri: string;
  title: string;
  subtitle: string;
  pattern: 'Riverpod Clean Arch' | 'BLoC Feature-First' | 'Dart 3 Null Safety' | 'Production Release';
  folderTree: string;
  principles: string[];
  codeExample: string;
}

export const ARCHITECTURAL_BLUEPRINTS: ArchitecturalBlueprint[] = [
  {
    id: 'riverpod-clean-arch',
    uri: 'flutter://patterns/riverpod-clean-arch',
    title: 'Riverpod 2.6+ Feature-First Clean Architecture',
    subtitle: 'Compile-safe providers, AsyncNotifier controllers, repository interfaces, and isolate-safe DTO mapping.',
    pattern: 'Riverpod Clean Arch',
    folderTree: `lib/
├── core/
│   ├── errors/app_failure.dart          # Dart 3 sealed Failure hierarchy
│   ├── network/dio_client.dart          # Interceptors + CancelToken support
│   └── router/app_router.dart           # GoRouter + Riverpod redirect listener
└── features/
    └── orders/
        ├── data/
        │   ├── order_dto.dart           # JSON serialization + toDomain()
        │   └── order_repository_impl.dart
        ├── domain/
        │   ├── order.dart               # Pure immutable Dart entity
        │   └── order_repository.dart    # Abstract interface
        └── presentation/
            ├── order_controller.dart    # @riverpod AsyncNotifier
            └── orders_screen.dart       # ConsumerWidget with ref.watch`,
    principles: [
      'Never call ref.watch() inside button onPressed callbacks; use ref.read() inside event handlers.',
      'Use AsyncValue.guard() to catch errors cleanly into AsyncError without manual try/catch boilerplate.',
      'Keep domain entities free of Flutter Material imports and JSON annotations.',
      'Dispose CancelToken via ref.onDispose(cancelToken.cancel) so popped screens abort in-flight HTTP requests.',
    ],
    codeExample: `@riverpod
Future<List<Order>> ordersList(Ref ref) async {
  final cancelToken = CancelToken();
  ref.onDispose(cancelToken.cancel);

  final repo = ref.watch(orderRepositoryProvider);
  return repo.fetchOrders(cancelToken: cancelToken);
}`,
  },
  {
    id: 'bloc-feature-first',
    uri: 'flutter://patterns/bloc-feature-first',
    title: 'BLoC Feature-First Enterprise Architecture',
    subtitle: 'Strict unidirectional Event -> Bloc -> Immutable State flow with bloc_concurrency transformers.',
    pattern: 'BLoC Feature-First',
    folderTree: `lib/
├── app/
│   ├── app_bloc_observer.dart           # Global transition & error telemetry
│   └── view/app.dart                    # MultiRepositoryProvider root
└── features/
    └── checkout/
        ├── bloc/
        │   ├── checkout_bloc.dart       # Event transformers (droppable/restartable)
        │   ├── checkout_event.dart      # Sealed event hierarchy
        │   └── checkout_state.dart      # Equatable/Freezed immutable state
        ├── data/
        │   └── checkout_repository.dart
        └── view/
            ├── checkout_page.dart       # BlocProvider boundary
            └── checkout_view.dart       # BlocConsumer (listener for snackbars, builder for UI)`,
    principles: [
      'Separate Page (provides BlocProvider) from View (consumes BlocBuilder/BlocListener) for effortless widget testing.',
      'Use BlocSelector for granular widget rebuilds instead of rebuilding entire screens on unrelated state fields.',
      'Never pass BuildContext into a BLoC or Cubit; emit navigation/toast side effects via BlocListener.',
      'Apply bloc_concurrency transformers (droppable for payments, restartable for search) on every async event handler.',
    ],
    codeExample: `BlocSelector<CheckoutBloc, CheckoutState, bool>(
  selector: (state) => state.isSubmitting,
  builder: (context, isSubmitting) {
    return FilledButton(
      onPressed: isSubmitting ? null : () => context.read<CheckoutBloc>().add(const CheckoutSubmitted()),
      child: isSubmitting ? const CircularProgressIndicator.adaptive() : const Text('Confirm Order'),
    );
  },
)`,
  },
  {
    id: 'dart3-null-safety',
    uri: 'flutter://patterns/dart3-null-safety',
    title: 'Dart 3 Sound Null Safety & Pattern Matching',
    subtitle: 'Eliminating runtime null-check crashes (!), dynamic leaks, and non-exhaustive switches.',
    pattern: 'Dart 3 Null Safety',
    folderTree: `lib/core/result/
├── result.dart                          # sealed class Result<S, E>
└── failure.dart                         # Exhaustive network/cache/validation union`,
    principles: [
      'Replace bang operators (!) with local variable promotion (`final value = nullable; if (value != null) { ... }`).',
      'Model finite domain states with Dart 3 `sealed class` so the analyzer enforces exhaustive `switch` expressions.',
      'Prefer `late final` only when synchronous initialization in `initState` is guaranteed; otherwise use nullable fields.',
      'Use records `(T data, int total)` instead of untyped `Map<String, dynamic>` bags for multi-value returns.',
    ],
    codeExample: `sealed class ApiResult<T> {
  const ApiResult();
}
final class ApiSuccess<T> extends ApiResult<T> {
  const ApiSuccess(this.data);
  final T data;
}
final class ApiFailure<T> extends ApiResult<T> {
  const ApiFailure(this.message, {this.statusCode});
  final String message;
  final int? statusCode;
}`,
  },
  {
    id: 'production-release',
    uri: 'flutter://patterns/production-release',
    title: 'Production Readiness & 120Hz Performance Hardening',
    subtitle: 'Obfuscation, Impeller rendering, isolate JSON parsing, tree-shaken icons, and CI/CD release gates.',
    pattern: 'Production Release',
    folderTree: `.github/workflows/
└── flutter_release.yml                  # analyze -> test --coverage -> patrol -> build ipa/aab
android/app/
└── proguard-rules.pro                   # Keep R8 rules for native plugins
ios/Runner/
└── PrivacyInfo.xcprivacy                # Required Apple privacy manifest`,
    principles: [
      'Compile release artifacts with `--obfuscate --split-debug-info=build/symbols` and upload dSYM/symbols to Crashlytics/Sentry.',
      'Offload JSON decoding (>50KB) or image hashing to background isolates via `Isolate.run(() => jsonDecode(raw))` to prevent 16ms frame drops.',
      'Use `const` constructors on static subtrees and `RepaintBoundary` around custom painters or high-frequency animations.',
      'Avoid `Opacity` widget animations (causes offscreen saveLayer pass); prefer `FadeTransition` or `AnimatedOpacity`.',
    ],
    codeExample: `flutter build appbundle \\
  --release \\
  --flavor prod \\
  --obfuscate \\
  --split-debug-info=build/app/outputs/symbols \\
  --dart-define-from-file=env/prod.json`,
  },
];

export interface ProductionChecklistItem {
  id: string;
  category: 'Performance' | 'Security' | 'Architecture' | 'Store & CI/CD';
  title: string;
  commandOrRule: string;
  impact: 'Critical' | 'High' | 'Recommended';
}

export const PRODUCTION_CHECKLIST: ProductionChecklistItem[] = [
  {
    id: 'obfuscate',
    category: 'Security',
    title: 'Dart symbol obfuscation & split debug info',
    commandOrRule: 'flutter build ipa/appbundle --obfuscate --split-debug-info=build/symbols',
    impact: 'Critical',
  },
  {
    id: 'secure-storage',
    category: 'Security',
    title: 'Keychain / Keystore token isolation (zero plain SharedPreferences for secrets)',
    commandOrRule: 'FlutterSecureStorage with encryptedSharedPreferences: true',
    impact: 'Critical',
  },
  {
    id: 'isolate-parse',
    category: 'Performance',
    title: 'Background Isolate offloading for payloads > 50KB',
    commandOrRule: 'await Isolate.run(() => parsePayload(response.data))',
    impact: 'High',
  },
  {
    id: 'const-widgets',
    category: 'Performance',
    title: 'Const leaf widgets & ListView.builder virtualization (no shrinkWrap: true in scrollables)',
    commandOrRule: 'CustomScrollView + SliverList.builder instead of Column + shrinkWrap ListView',
    impact: 'High',
  },
  {
    id: 'mounted-guard',
    category: 'Architecture',
    title: 'Async BuildContext mounted guards across all await boundaries',
    commandOrRule: 'if (!context.mounted) return; before Navigator/ScaffoldMessenger',
    impact: 'Critical',
  },
  {
    id: 'strict-lints',
    category: 'Architecture',
    title: 'Strict analysis_options.yaml with unawaited_futures & strict-casts enabled',
    commandOrRule: 'include: package:very_good_analysis/analysis_options.yaml',
    impact: 'High',
  },
  {
    id: 'privacy-manifest',
    category: 'Store & CI/CD',
    title: 'iOS PrivacyInfo.xcprivacy & Android 15 edge-to-edge / targetSdk 35 validation',
    commandOrRule: 'SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge)',
    impact: 'Critical',
  },
  {
    id: 'patrol-ci',
    category: 'Store & CI/CD',
    title: 'Automated Golden + Bloc/Riverpod unit + Patrol native E2E test gate',
    commandOrRule: 'flutter test --coverage && patrol test --target integration_test',
    impact: 'Recommended',
  },
];
