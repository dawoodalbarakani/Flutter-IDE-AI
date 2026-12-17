export interface FlutterSampleWorkspace {
  id: string;
  label: string;
  filePath: string;
  description: string;
  dartCode: string;
  pubspecYaml: string;
}

export const SAMPLE_WORKSPACES: FlutterSampleWorkspace[] = [
  {
    id: 'leaky-checkout',
    label: 'Leaky Checkout Widget',
    filePath: 'lib/features/checkout/presentation/checkout_page.dart',
    description:
      'Contains common production traps: unclosed TextEditingController, shrinkWrap: true O(N) list, WillPopScope, .withOpacity(), and unsafe BuildContext across await.',
    dartCode: `import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class CheckoutPage extends ConsumerStatefulWidget {
  const CheckoutPage({super.key, this.couponCode});
  final String? couponCode;

  @override
  ConsumerState<CheckoutPage> createState() => _CheckoutPageState();
}

class _CheckoutPageState extends ConsumerState<CheckoutPage> {
  final _notesController = TextEditingController();

  Future<void> _submitOrder() async {
    await ref.read(checkoutRepoProvider).placeOrder(_notesController.text);
    Navigator.of(context).pushReplacementNamed('/order-success');
  }

  @override
  Widget build(BuildContext context) {
    final items = ref.watch(cartItemsProvider);
    return WillPopScope(
      onWillPop: () async => true,
      child: Scaffold(
        body: Column(
          children: [
            Container(
              color: Colors.skyBlue.withOpacity(0.15),
              child: Text(widget.couponCode!),
            ),
            ListView.builder(
              shrinkWrap: true,
              itemCount: items.length,
              itemBuilder: (_, i) => ListTile(title: Text(items[i].title)),
            ),
            ElevatedButton(
              onPressed: () => ref.watch(checkoutRepoProvider).trackTap(),
              child: const Text('Confirm Purchase'),
            ),
          ],
        ),
      ),
    );
  }
}`,
    pubspecYaml: `name: momken_commerce
description: Flutter commerce client
version: 2.1.0+14

environment:
  sdk: ">=3.4.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.6.1
  dio: any
  go_router: ^14.8.1

dev_dependencies:
  flutter_test:
    sdk: flutter`,
  },
  {
    id: 'riverpod-clean',
    label: 'Riverpod AsyncNotifier',
    filePath: 'lib/features/orders/presentation/order_controller.dart',
    description:
      'Production-grade @riverpod controller with CancelToken lifecycle disposal and clean AsyncValue.guard state updates.',
    dartCode: `import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'order_controller.g.dart';

@riverpod
class OrderController extends _$OrderController {
  @override
  Future<List<OrderEntity>> build() async {
    final cancelToken = CancelToken();
    ref.onDispose(cancelToken.cancel);
    return ref.watch(orderRepositoryProvider).fetchOrders(cancelToken: cancelToken);
  }

  Future<void> archiveOrder(String orderId) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      await ref.read(orderRepositoryProvider).archive(orderId);
      return ref.read(orderRepositoryProvider).fetchOrders();
    });
  }
}

class OrdersHeader extends ConsumerWidget {
  const OrdersHeader({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return FilledButton(
      onPressed: () => ref.read(orderControllerProvider.notifier).archiveOrder('ord_99'),
      child: const Text('Archive Latest'),
    );
  }
}`,
    pubspecYaml: `name: momken_orders
version: 1.0.0+1

environment:
  sdk: ">=3.5.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.6.1
  riverpod_annotation: ^2.6.1
  dio: ^5.8.0+1
  go_router: ^14.8.1

dev_dependencies:
  very_good_analysis: ^7.0.0
  riverpod_generator: ^2.6.3
  build_runner: ^2.4.14`,
  },
  {
    id: 'bloc-auth',
    label: 'BLoC + Freezed Auth',
    filePath: 'lib/features/auth/bloc/auth_bloc.dart',
    description:
      'Event-driven BLoC authentication pipeline using bloc_concurrency droppable() to block duplicate sign-in taps.',
    dartCode: `import 'package:bloc_concurrency/bloc_concurrency.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

sealed class AuthEvent {
  const AuthEvent();
}

final class AuthLoginSubmitted extends AuthEvent {
  const AuthLoginSubmitted(this.email, this.password);
  final String email;
  final String password;
}

sealed class AuthState {
  const AuthState();
}

final class AuthIdle extends AuthState {
  const AuthIdle();
}

final class AuthLoading extends AuthState {
  const AuthLoading();
}

final class AuthAuthenticated extends AuthState {
  const AuthAuthenticated(this.userId);
  final String userId;
}

class AuthBloc extends Bloc<AuthEvent, AuthState> {
  AuthBloc(this._repo) : super(const AuthIdle()) {
    on<AuthLoginSubmitted>(_onLogin, transformer: droppable());
  }

  final AuthRepository _repo;

  Future<void> _onLogin(AuthLoginSubmitted event, Emitter<AuthState> emit) async {
    emit(const AuthLoading());
    final userId = await _repo.signIn(event.email, event.password);
    emit(AuthAuthenticated(userId));
  }
}`,
    pubspecYaml: `name: momken_enterprise
version: 3.0.0+1

environment:
  sdk: ">=3.5.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
  flutter_bloc: ^9.1.0
  bloc_concurrency: ^0.3.0
  freezed_annotation: ^3.0.0
  flutter_secure_storage: ^9.2.4

dev_dependencies:
  very_good_analysis: ^7.0.0
  bloc_test: ^10.0.0
  mocktail: ^1.0.4`,
  },
  {
    id: 'gorouter-drift',
    label: 'GoRouter + Drift Shell',
    filePath: 'lib/core/router/app_router.dart',
    description:
      'StatefulShellRoute declarative navigation with Riverpod auth redirect listener and Drift local reactive stream.',
    dartCode: `import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authStateProvider);
  return GoRouter(
    initialLocation: '/orders',
    redirect: (context, state) {
      final loggedIn = authState.valueOrNull != null;
      final loggingIn = state.matchedLocation == '/login';
      if (!loggedIn && !loggingIn) return '/login';
      if (loggedIn && loggingIn) return '/orders';
      return null;
    },
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => Scaffold(body: shell),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/orders',
                builder: (context, state) => const Text('Offline-First Orders'),
              ),
            ],
          ),
        ],
      ),
    ],
  );
});`,
    pubspecYaml: `name: momken_offline_shell
version: 1.4.0+8

environment:
  sdk: ">=3.5.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.6.1
  go_router: ^14.8.1
  drift: ^2.26.0
  flutter_secure_storage: ^9.2.4

dev_dependencies:
  very_good_analysis: ^7.0.0
  riverpod_generator: ^2.6.3`,
  },
];
