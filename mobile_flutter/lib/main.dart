import 'package:flutter/material.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:local_auth/local_auth.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';

final FlutterLocalNotificationsPlugin _notifications =
    FlutterLocalNotificationsPlugin();

void main() {
  WidgetsFlutterBinding.ensureInitialized();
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
        scaffoldBackgroundColor: const Color(0xFF05070A),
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
  bool _isLoading = true;
  String? _loadError;
  final LocalAuthentication _auth = LocalAuthentication();

  static const String _appUrl = String.fromEnvironment(
    'FREAK_APP_URL',
    defaultValue: 'https://the-freak-gym.onrender.com/auth',
  );

  @override
  void initState() {
    super.initState();
    _initNativeServices();
  }

  Future<void> _initNativeServices() async {
    try {
      const androidInit = AndroidInitializationSettings('@mipmap/launcher_icon');
      const darwinInit = DarwinInitializationSettings();
      await _notifications.initialize(
        const InitializationSettings(android: androidInit, iOS: darwinInit),
      );
    } catch (_) {
      // Fallback gracefully if icon resource isn't present
    }
    try {
      await [
        Permission.camera,
        Permission.microphone,
        Permission.notification,
      ].request();
    } catch (_) {
      // Ignore permission prompt errors on older OS versions
    }
  }

  bool _isAppOrigin(String? url) {
    if (url == null) return false;
    final target = Uri.tryParse(_appUrl);
    final actual = Uri.tryParse(url);
    if (target == null || actual == null) return false;
    return actual.scheme == target.scheme &&
        actual.host == target.host &&
        actual.port == target.port;
  }

  bool _isAllowedWebViewHost(String? url) {
    if (url == null) return false;
    if (_isAppOrigin(url)) return true;
    final uri = Uri.tryParse(url);
    if (uri == null) return false;
    final host = uri.host.toLowerCase();
    return host == 'accounts.google.com' ||
        host.endsWith('.google.com') ||
        host.endsWith('.googleusercontent.com') ||
        host.endsWith('.gstatic.com') ||
        host.endsWith('razorpay.com');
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
        backgroundColor: const Color(0xFF05070A),
        body: SafeArea(
          child: Stack(
            children: [
              InAppWebView(
                initialUrlRequest: URLRequest(url: WebUri(_appUrl)),
                initialSettings: InAppWebViewSettings(
                  javaScriptEnabled: true,
                  domStorageEnabled: true,
                  databaseEnabled: true,
                  thirdPartyCookiesEnabled: true,
                  useHybridComposition: true,
                  mediaPlaybackRequiresUserGesture: false,
                  allowsInlineMediaPlayback: true,
                  mixedContentMode:
                      MixedContentMode.MIXED_CONTENT_COMPATIBILITY_MODE,
                ),
                shouldOverrideUrlLoading: (_, navigationAction) async {
                  final target = navigationAction.request.url.toString();
                  return _isAllowedWebViewHost(target)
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
                onLoadStart: (_, __) {
                  if (mounted) {
                    setState(() {
                      _isLoading = true;
                      _loadError = null;
                    });
                  }
                },
                onLoadStop: (_, __) {
                  if (mounted) {
                    setState(() => _isLoading = false);
                  }
                },
                onReceivedError: (_, request, error) {
                  if (request.isForMainFrame == true && mounted) {
                    setState(() {
                      _isLoading = false;
                      _loadError = error.description;
                    });
                  }
                },
                onProgressChanged: (_, progress) {
                  if (mounted) {
                    setState(() => _progress = progress / 100);
                  }
                },
              ),
              if (_isLoading && _loadError == null)
                Container(
                  color: const Color(0xFF05070A),
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Image.asset(
                          'assets/icon/app_icon.png',
                          width: 72,
                          height: 72,
                          errorBuilder: (_, __, ___) => const Icon(
                            Icons.fitness_center,
                            color: Color(0xFF0A8CFF),
                            size: 48,
                          ),
                        ),
                        const SizedBox(height: 16),
                        const Text(
                          'THE FREAK GYM',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 2.2,
                          ),
                        ),
                        const SizedBox(height: 14),
                        const SizedBox(
                          width: 28,
                          height: 28,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.5,
                            color: Color(0xFF0A8CFF),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              if (_loadError != null)
                Container(
                  color: const Color(0xFF05070A),
                  padding: const EdgeInsets.all(24),
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.wifi_off_rounded,
                          color: Color(0xFF0A8CFF),
                          size: 48,
                        ),
                        const SizedBox(height: 14),
                        const Text(
                          'Could not load The Freak Gym',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 17,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          _loadError!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: Colors.white54,
                            fontSize: 12,
                          ),
                        ),
                        const SizedBox(height: 20),
                        ElevatedButton(
                          onPressed: () {
                            setState(() {
                              _loadError = null;
                              _isLoading = true;
                            });
                            _controller?.loadUrl(
                              urlRequest: URLRequest(url: WebUri(_appUrl)),
                            );
                          },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF0A8CFF),
                            foregroundColor: Colors.white,
                          ),
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),
                ),
              if (_progress < 1.0 && _loadError == null)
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
