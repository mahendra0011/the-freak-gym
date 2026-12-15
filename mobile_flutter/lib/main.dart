import 'package:flutter/material.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:local_auth/local_auth.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';

final FlutterLocalNotificationsPlugin _notifications =
    FlutterLocalNotificationsPlugin();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
  const darwinInit = DarwinInitializationSettings();
  await _notifications.initialize(
    const InitializationSettings(android: androidInit, iOS: darwinInit),
  );
  await [Permission.camera, Permission.microphone, Permission.notification].request();
  runApp(const FreakGymWebViewApp());
}

class FreakGymWebViewApp extends StatelessWidget {
  const FreakGymWebViewApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'The Freak Gym',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF020305),
      ),
      home: const WebViewShell(),
    );
  }
}

class WebViewShell extends StatefulWidget {
  const WebViewShell({super.key});

  @override
  State<WebViewShell> createState() => _WebViewShellState();
}

class _WebViewShellState extends State<WebViewShell> {
  InAppWebViewController? _controller;
  double _progress = 0;
  final LocalAuthentication _auth = LocalAuthentication();

  static const String _appUrl = String.fromEnvironment(
    'FREAK_APP_URL',
    defaultValue: 'https://the-freak-gym.onrender.com/auth',
  );

  /// Native JS bridges (notify/biometric/share) and top-level navigations
  /// are only honoured on the app's own origin — a WebView that has wandered
  /// to a third-party site must not reach them.
  bool _isAppOrigin(String? url) {
    if (url == null) return false;
    final target = Uri.tryParse(_appUrl);
    final actual = Uri.tryParse(url);
    if (target == null || actual == null) return false;
    return actual.scheme == target.scheme &&
        actual.host == target.host &&
        actual.port == target.port;
  }

  void _registerNativeHandlers(InAppWebViewController controller) {
    controller.addJavaScriptHandler(
      handlerName: 'nativeNotify',
      callback: (args) async {
        final current = await controller.getUrl();
        if (!_isAppOrigin(current?.toString())) return false;
        final title = args.isNotEmpty ? '${args[0]}' : 'The Freak Gym';
        final body = args.length > 1 ? '${args[1]}' : '';
        await _notifications.show(
          DateTime.now().millisecondsSinceEpoch ~/ 1000,
          title,
          body,
          const NotificationDetails(
            android: AndroidNotificationDetails(
              'freak_gym_channel',
              'The Freak Gym',
              importance: Importance.high,
              priority: Priority.high,
            ),
            iOS: DarwinNotificationDetails(),
          ),
        );
        return true;
      },
    );

    controller.addJavaScriptHandler(
      handlerName: 'nativeBiometric',
      callback: (_) async {
        final current = await controller.getUrl();
        if (!_isAppOrigin(current?.toString())) return false;
        try {
          return await _auth.authenticate(
            localizedReason: 'Unlock The Freak Gym',
            options: const AuthenticationOptions(biometricOnly: false),
          );
        } catch (_) {
          return false;
        }
      },
    );

    controller.addJavaScriptHandler(
      handlerName: 'nativeShare',
      callback: (args) async {
        final current = await controller.getUrl();
        if (!_isAppOrigin(current?.toString())) return false;
        final text = args.isNotEmpty ? '${args[0]}' : 'The Freak Gym';
        await Share.share(text);
        return true;
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (_controller != null && await _controller!.canGoBack()) {
          await _controller!.goBack();
        }
      },
      child: Scaffold(
        body: SafeArea(
          child: Stack(
            children: [
              InAppWebView(
                initialUrlRequest: URLRequest(url: WebUri(_appUrl)),
                initialSettings: InAppWebViewSettings(
                  javaScriptEnabled: true,
                  domStorageEnabled: true,
                  mediaPlaybackRequiresUserGesture: false,
                  allowsInlineMediaPlayback: true,
                ),
                shouldOverrideUrlLoading: (_, navigationAction) async {
                  final target = navigationAction.request.url.toString();
                  return _isAppOrigin(target)
                      ? NavigationActionPolicy.ALLOW
                      : NavigationActionPolicy.CANCEL;
                },
                onPermissionRequest: (_, request) async {
                  final current = await _controller?.getUrl();
                  final granted = _isAppOrigin(current?.toString());
                  return PermissionResponse(
                    resources: request.resources,
                    action: granted
                        ? PermissionResponseAction.GRANT
                        : PermissionResponseAction.DENY,
                  );
                },
                onWebViewCreated: (controller) {
                  _controller = controller;
                  _registerNativeHandlers(controller);
                },
                onProgressChanged: (_, progress) =>
                    setState(() => _progress = progress / 100),
              ),
              if (_progress < 1.0)
                LinearProgressIndicator(
                  value: _progress,
                  minHeight: 2,
                  color: const Color(0xFF0A8CFF),
                  backgroundColor: Colors.transparent,
                ),
            ],
          ),
        ),
      ),
    );
  }
}
