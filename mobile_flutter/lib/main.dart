import 'package:flutter/material.dart';

void main() {
  runApp(const FreakGymApp());
}

class FreakGymApp extends StatelessWidget {
  const FreakGymApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'The Freak Gym',
      debugShowCheckedModeBanner: false,
      themeMode: ThemeMode.dark,
      darkTheme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF020305),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF0A8CFF),
          surface: Color(0xFF07090D),
        ),
        useMaterial3: true,
      ),
      theme: ThemeData(
        brightness: Brightness.light,
        scaffoldBackgroundColor: const Color(0xFFEEF2F6),
        colorScheme: const ColorScheme.light(
          primary: Color(0xFF2C64EF),
          surface: Colors.white,
        ),
        useMaterial3: true,
      ),
      home: const MemberShell(),
    );
  }
}

class MemberShell extends StatefulWidget {
  const MemberShell({super.key});

  @override
  State<MemberShell> createState() => _MemberShellState();
}

class _MemberShellState extends State<MemberShell> {
  int _index = 0;

  static const _pages = [
    _HomeTab(),
    _PlaceholderTab(title: 'Diet Plan', subtitle: '2,200 kcal · Indian Katori Plan'),
    _PlaceholderTab(title: 'Workout', subtitle: 'Upper A — Chest + Back'),
    _PlaceholderTab(title: 'AI Coach', subtitle: 'Powered by Gemini 3.8 Flash'),
    _PlaceholderTab(title: 'Profile', subtitle: 'FRK-0001 · Sadar, Jabalpur'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF07090D),
        title: const Text(
          'THE FREAK GYM',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, letterSpacing: 1.2),
        ),
      ),
      body: _pages[_index],
      bottomNavigationBar: NavigationBar(
        backgroundColor: const Color(0xFF07090D),
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.restaurant_outlined), label: 'Diet'),
          NavigationDestination(icon: Icon(Icons.fitness_center_outlined), label: 'Workout'),
          NavigationDestination(icon: Icon(Icons.auto_awesome_outlined), label: 'AI Coach'),
          NavigationDestination(icon: Icon(Icons.person_outline), label: 'Profile'),
        ],
      ),
    );
  }
}

class _HomeTab extends StatelessWidget {
  const _HomeTab();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Hi, Rahul', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
        const SizedBox(height: 4),
        const Text('Plan valid until 20 Dec 2026 · 24 days left', style: TextStyle(fontSize: 12, color: Colors.white54)),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: const Color(0xFF07090D),
            borderRadius: BorderRadius.circular(16),
          ),
          child: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text("Today's Workout", style: TextStyle(color: Color(0xFF0A8CFF), fontSize: 12, fontWeight: FontWeight.w600)),
              SizedBox(height: 6),
              Text('Upper A — Chest + Back', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
              SizedBox(height: 4),
              Text('Bench Press · Lat Pulldown · Row', style: TextStyle(fontSize: 12, color: Colors.white54)),
            ],
          ),
        ),
      ],
    );
  }
}

class _PlaceholderTab extends StatelessWidget {
  final String title;
  final String subtitle;
  const _PlaceholderTab({required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          Text(subtitle, style: const TextStyle(fontSize: 13, color: Colors.white54)),
        ],
      ),
    );
  }
}
