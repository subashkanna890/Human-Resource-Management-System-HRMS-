import 'package:flutter/material.dart';

/// Palette taken from the Nexus HRMS website.
const navy = Color(0xFF12283D);
const navyButton = Color(0xFF1B3A57);
const navyLine = Color(0xFF2F4B69);
const navyGlow = Color(0xFF2C5A82);
const gold = Color(0xFFFFCA01);
const muted = Color(0xFF93AECB);

ThemeData appTheme(Brightness b) {
  final dark = b == Brightness.dark;
  final surface = dark ? const Color(0xFF13263A) : Colors.white;
  final background = dark ? const Color(0xFF0D1B2A) : const Color(0xFFF8FAFC);
  final line = dark ? navyLine : const Color(0xFFE2E8F0);
  final ink = dark ? Colors.white : const Color(0xFF0F172A);
  final primary = dark ? gold : navyButton;
  final onPrimary = dark ? navy : Colors.white;
  final selected = dark ? navyButton : const Color(0xFFE3ECF5);

  final scheme = ColorScheme.fromSeed(seedColor: navyButton, brightness: b).copyWith(
    primary: primary,
    onPrimary: onPrimary,
    secondaryContainer: selected,
    onSecondaryContainer: ink,
    surface: surface,
    onSurface: ink,
    surfaceContainerLow: surface,
    surfaceContainer: surface,
    surfaceContainerHigh: surface,
    surfaceContainerHighest: selected,
    outline: dark ? muted : const Color(0xFFBFCDDC),
    outlineVariant: line,
  );

  final square = RoundedRectangleBorder(borderRadius: BorderRadius.circular(8));
  const buttonText = TextStyle(fontFamily: 'Roboto', fontWeight: FontWeight.w700, fontSize: 14);
  OutlineInputBorder input(Color c, [double w = 1]) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(10),
    borderSide: BorderSide(color: c, width: w),
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: background,
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {TargetPlatform.android: FadeForwardsPageTransitionsBuilder()},
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
    ),
    dialogTheme: DialogThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: primary,
      linearTrackColor: selected,
      linearMinHeight: 8,
      borderRadius: BorderRadius.circular(8),
    ),
    dividerTheme: DividerThemeData(color: line),
    appBarTheme: AppBarTheme(
      backgroundColor: surface,
      foregroundColor: ink,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      shape: Border(bottom: BorderSide(color: line)),
      titleTextStyle: TextStyle(color: ink, fontSize: 18, fontWeight: FontWeight.w800),
    ),
    cardTheme: CardThemeData(
      margin: const EdgeInsets.symmetric(vertical: 6),
      color: surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: line),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(shape: square, minimumSize: const Size(64, 46), textStyle: buttonText),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        shape: square,
        foregroundColor: ink,
        side: BorderSide(color: scheme.outline),
        textStyle: buttonText,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(shape: square, textStyle: buttonText),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: primary,
      foregroundColor: onPrimary,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: surface,
      border: input(line),
      enabledBorder: input(line),
      focusedBorder: input(primary, 1.6),
    ),
    tabBarTheme: TabBarThemeData(
      indicator: BoxDecoration(color: selected, borderRadius: BorderRadius.circular(8)),
      indicatorSize: TabBarIndicatorSize.tab,
      dividerColor: line,
      labelColor: ink,
      unselectedLabelColor: dark ? muted : const Color(0xFF475569),
      labelStyle: const TextStyle(fontWeight: FontWeight.w700),
      unselectedLabelStyle: const TextStyle(fontWeight: FontWeight.w600),
      splashBorderRadius: BorderRadius.circular(8),
    ),
  );
}

/// The website's navy hero: faint grid over a soft blue glow.
class NavyBackdrop extends StatelessWidget {
  const NavyBackdrop({super.key, required this.child, this.radius = 0});
  final Widget child;
  final double radius;
  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(radius),
    child: DecoratedBox(
      decoration: const BoxDecoration(
        gradient: RadialGradient(center: Alignment(.6, -.6), radius: 1.3, colors: [Color(0xFF23456A), navy]),
      ),
      child: CustomPaint(painter: _Grid(), child: child),
    ),
  );
}

class _Grid extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = Colors.white.withValues(alpha: .05)
      ..strokeWidth = 1;
    for (var x = 0.0; x < size.width; x += 36) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), p);
    }
    for (var y = 0.0; y < size.height; y += 36) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), p);
    }
  }

  @override
  bool shouldRepaint(_Grid old) => false;
}

/// The Aixobee bee on a white tile, followed by the name.
class Wordmark extends StatelessWidget {
  const Wordmark({super.key, this.color = Colors.white, this.size = 22});
  final Color color;
  final double size;
  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      ClipRRect(
        borderRadius: BorderRadius.circular(size * .45),
        child: Image.asset('assets/logo.png', width: size * 1.9, height: size * 1.9, semanticLabel: 'Aixobee logo'),
      ),
      SizedBox(width: size * .5),
      Text.rich(
        const TextSpan(
          children: [
            TextSpan(text: 'Aixo'),
            TextSpan(
              text: 'bee',
              style: TextStyle(color: gold),
            ),
          ],
        ),
        style: TextStyle(color: color, fontSize: size * 1.15, fontWeight: FontWeight.w900, letterSpacing: -.5),
      ),
    ],
  );
}
