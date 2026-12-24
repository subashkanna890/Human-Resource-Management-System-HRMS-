// New HR desk screens against a running backend.
//   flutter test --dart-define=API_URL=http://127.0.0.1:8001 test/hrdesk_test.dart
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/api.dart';
import 'package:nexus_hrms/main.dart';
import 'package:nexus_hrms/screens/hrdesk.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  for (final login in ['employee01', 'manager01', 'hradmin01']) {
    testWidgets('HR desk tabs for $login', (tester) async {
      HttpOverrides.global = null;
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.6;
      SharedPreferences.setMockInitialValues({});
      final problems = <String>[];
      var where = 'start';
      final old = FlutterError.onError;
      FlutterError.onError = (d) => problems.add('$where: ${d.exceptionAsString().split('\n').first}');

      Future<void> settle() async {
        for (var i = 0; i < 10; i++) {
          await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 120)));
          await tester.pump(const Duration(milliseconds: 120));
        }
      }

      await tester.runAsync(() async {
        await session.init();
        await session.login(login, 'test');
      });
      await tester.pumpWidget(const HrmsApp());
      await settle();

      for (final module in hrDeskModules()) {
        tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
        await settle();
        final item = find.descendant(of: find.byType(Drawer), matching: find.text(hrDeskTitles[module]!));
        await tester.ensureVisible(item);
        await tester.tap(item);
        await settle();
        final tabs = tester.widgetList<Tab>(find.byType(Tab)).map((t) => t.text!).toList();
        for (final tab in tabs) {
          where = '$module / $tab';
          final finder = find.widgetWithText(Tab, tab);
          await tester.ensureVisible(finder);
          await tester.tap(finder);
          await settle();
          if (find.text('Retry').evaluate().isNotEmpty) problems.add('$where: load failed');
        }
      }

      if (login == 'employee01') {
        where = 'send a request';
        tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
        await settle();
        final item = find.descendant(of: find.byType(Drawer), matching: find.text('Requests & Loans'));
        await tester.ensureVisible(item);
        await tester.tap(item);
        await settle();
        await tester.tap(find.text('New request'));
        await settle();
        await tester.tap(find.text('General request'));
        await settle();
        await tester.enterText(find.byType(TextFormField).first, 'Salary certificate');
        await tester.tap(find.text('Send request'));
        await settle();
        expect(find.textContaining('Salary certificate'), findsWidgets);
        expect(find.text('Cancel'), findsWidgets);
      }

      FlutterError.onError = old;
      expect(problems, isEmpty);
      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(seconds: 5));
    });
  }
}
