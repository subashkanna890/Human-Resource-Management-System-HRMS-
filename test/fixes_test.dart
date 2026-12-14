// Guards three faults found on the phone. Local disposable backend only.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/api.dart';
import 'package:nexus_hrms/main.dart';
import 'package:nexus_hrms/ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('objects from the server are never shown as code', () {
    for (final v in [
      {'EPF Employee (12%)': 1800.0},
      '{"a": [{"b": 1}]}',
      [1, 2],
      '[]',
    ]) {
      expect(show(v), isNot(matches(RegExp(r'[{}\[\]"]'))));
    }
  });

  const url = String.fromEnvironment('API_URL');

  testWidgets('lists redraw after a save, rule test shows its result, new employee survives a delete', (tester) async {
    expect(url.contains('127.0.0.1'), isTrue, reason: 'local backend only');
    HttpOverrides.global = null;
    tester.view.physicalSize = const Size(1200, 4000);
    tester.view.devicePixelRatio = 2.6;
    SharedPreferences.setMockInitialValues({});
    Future<void> settle() async {
      for (var i = 0; i < 10; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 150));
      }
    }

    await tester.runAsync(() async {
      await session.init();
      await session.login('admin01', 'test');
    });
    await tester.pumpWidget(const HrmsApp());
    await settle();

    Future<void> open(String module) async {
      tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
      await settle();
      await tester.tap(find.descendant(of: find.byType(Drawer), matching: find.text(moduleTitle(module))));
      await settle();
    }

    // A saved change must show on the screen without leaving it.
    await open('companies');
    await tester.tap(find.text('Edit').first);
    await settle();
    await tester.enterText(find.widgetWithText(TextFormField, 'Street'), '77 Redraw Road');
    await tester.ensureVisible(find.text('Save'));
    await tester.pump();
    await tester.tap(find.text('Save'));
    await settle();
    await settle();
    expect(find.widgetWithText(TextFormField, 'Street'), findsNothing);
    expect(find.textContaining('77 Redraw Road'), findsOneWidget);

    await open('payroll');
    final entry = find.byKey(const ValueKey('sub:payroll:Salary Rules'));
    await tester.ensureVisible(entry);
    await tester.pump();
    await tester.tap(entry);
    await settle();
    await settle();
    await tester.tap(find.text('Test').first);
    await settle();
    await tester.tap(find.text('Run test'));
    await settle();
    expect(find.text('Test result'), findsOneWidget);

    await tester.runAsync(() async {
      await session.login('hradmin01', 'test');
      final first = await session.post('/employees', {'name': 'First Temp'}) as Json;
      await session.post('/employees', {'name': 'Second Temp'});
      await session.delete('/employees/${first['id']}');
      final third = await session.post('/employees', {'name': 'Third Temp'}) as Json;
      expect(third['employee_code'], isNotEmpty);
    });
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  }, skip: url.isEmpty);
}
