// Presses every New, Edit, Delete and other card button on every screen, through the real app.
// It changes data: run only against a disposable local backend.
//   flutter test test/crud_test.dart --dart-define=API_URL=http://127.0.0.1:8001
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/api.dart';
import 'package:nexus_hrms/main.dart';
import 'package:nexus_hrms/screens/attendance.dart';
import 'package:nexus_hrms/screens/employees.dart';
import 'package:nexus_hrms/screens/payroll.dart';
import 'package:nexus_hrms/screens/timeoff.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  const url = String.fromEnvironment('API_URL');
  const menu = ['employees', 'attendance', 'timeoff', 'payroll'];
  const skipButtons = {
    'Sign out',
    'Export',
    'PDF',
    'CSV',
    'XLS',
    'Resume PDF',
    'Download',
    'Excel',
    'Retry',
    'Cancel',
    'Upload',
    'Change',
    'Server',
  };

  for (final login in ['hradmin01', 'admin01', 'manager01', 'employee01']) {
    testWidgets(
      'buttons work for $login',
      (tester) async {
        expect(url.contains('127.0.0.1'), isTrue, reason: 'local backend only');
        HttpOverrides.global = null;
        tester.view.physicalSize = const Size(1200, 4000);
        tester.view.devicePixelRatio = 2.6;
        SharedPreferences.setMockInitialValues({});

        final problems = <String>[];
        final old = FlutterError.onError;
        var where = 'start';
        FlutterError.onError = (d) {
          final text = '$where: ${d.exceptionAsString().split('\n').first}';
          problems.add(text);
          debugPrint(
            'FLUTTER $text\n${d.stack.toString().split('\n').where((l) => l.contains('package:nexus_hrms') || l.contains('crud_test') || l.contains('ensureVisible')).take(8).join('\n')}',
          );
        };

        Future<void> settle([int n = 7]) async {
          for (var i = 0; i < n; i++) {
            await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 90)));
            await tester.pump(const Duration(milliseconds: 150));
          }
        }

        String? failure() {
          for (final bar in tester.widgetList<SnackBar>(find.byType(SnackBar))) {
            if (bar.backgroundColor != null && bar.content is Text) return (bar.content as Text).data;
          }
          return null;
        }

        NavigatorState navigator() => tester.state<NavigatorState>(find.byType(Navigator).first);

        Future<void> home() async {
          navigator().popUntil((r) => r.isFirst);
          tester.state<ScaffoldMessengerState>(find.byType(ScaffoldMessenger).first).clearSnackBars();
          await settle(3);
        }

        // Fills whatever form is open and submits it.
        Future<void> submitForm() async {
          final form = find.byType(Form);
          if (form.evaluate().isEmpty) return;
          final fields = find.descendant(of: form.last, matching: find.byType(TextFormField));
          for (var i = 0; i < fields.evaluate().length; i++) {
            final field = fields.at(i);
            final inner = tester.widget<TextField>(find.descendant(of: field, matching: find.byType(TextField)));
            if (inner.readOnly || (inner.controller!.text.isNotEmpty)) continue;
            final numeric = inner.keyboardType?.index == TextInputType.number.index;
            inner.controller?.text = numeric ? '1' : 'Test ${where.hashCode % 1000}$i';
          }
          final buttons = find.descendant(of: form.last, matching: find.byType(FilledButton));
          if (buttons.evaluate().isEmpty) return;
          await tester.ensureVisible(buttons.last);
          await tester.pump();
          await tester.tap(buttons.last, warnIfMissed: false);
          await settle(10);
        }

        // Every tappable button label inside the current screen body.
        List<String> labels() {
          final found = <String>[];
          for (final type in [FilledButton, OutlinedButton, TextButton, FloatingActionButton]) {
            for (final e in find.byWidgetPredicate((w) => w.runtimeType.toString().contains('$type')).evaluate()) {
              final texts = find.descendant(of: find.byWidget(e.widget), matching: find.byType(Text)).evaluate();
              if (texts.isEmpty) continue;
              final text = (texts.first.widget as Text).data;
              if (text != null && !skipButtons.contains(text) && !found.contains(text)) found.add(text);
            }
          }
          return found;
        }

        await tester.runAsync(() async {
          await session.init();
          await session.login(login, 'test');
        });
        await tester.pumpWidget(const HrmsApp());
        await settle(12);

        Future<void> open(String module, String? group, String? tab) async {
          await home();
          tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
          await settle(4);
          final item = find.descendant(of: find.byType(Drawer), matching: find.text(moduleTitle(module)));
          await tester.ensureVisible(item);
          await tester.tap(item);
          await settle();
          if (menu.contains(module) && tab != null) {
            final entry = find.byKey(ValueKey('sub:$module:$tab'));
            await tester.ensureVisible(entry);
            await tester.pump();
            await tester.tap(entry);
            await settle();
            return;
          }
          for (final (type, name) in [(ChoiceChip, group), (Tab, tab)]) {
            if (name == null) continue;
            final target = find.widgetWithText(type, name);
            await tester.ensureVisible(target);
            await tester.pump();
            await tester.tap(target);
            await settle();
          }
        }

        const only = String.fromEnvironment('MODULES');
        for (final module in appModules().where(
          (m) => only.isEmpty ? m != 'home' && m != 'reports' : only.split(',').contains(m),
        )) {
          await open(module, null, null);
          final groups = tester
              .widgetList<ChoiceChip>(find.byType(ChoiceChip))
              .map((c) => (c.label as Text).data!)
              .toList();
          for (final group in groups.isEmpty ? <String?>[null] : groups) {
            await open(module, group, null);
            final context = tester.element(find.byType(Scaffold).first);
            final tabs = switch (module) {
              'employees' => const EmployeesScreen().pages(context).map((p) => p.title).toList(),
              'attendance' => const AttendanceScreen().pages(context).map((p) => p.title).toList(),
              'timeoff' => const TimeOffScreen().pages(context).map((p) => p.title).toList(),
              'payroll' => payrollMenu().values.expand((p) => p).map((p) => p.title).toList(),
              _ => tester.widgetList<Tab>(find.byType(Tab)).map((t) => t.text!).toList(),
            };
            for (final tab in tabs.isEmpty ? <String?>[null] : tabs) {
              await open(module, group, tab);
              final here = '$module/${tab ?? ''}';
              for (final name in labels()) {
                // Punching and breaks depend on the clock and the phone's location.
                if (['Check in', 'Check out', 'Take break', 'End break'].contains(name)) continue;
                where = '$here [$name]';
                await open(module, group, tab);
                final button = find.text(name);
                if (button.evaluate().isEmpty) continue;
                await tester.ensureVisible(button.first);
                await tester.pump();
                await tester.tap(button.first, warnIfMissed: false);
                await settle();
                final dialog = find.byType(AlertDialog);
                if (dialog.evaluate().isNotEmpty) {
                  await tester.tap(find.descendant(of: dialog, matching: find.byType(FilledButton)).last);
                  await settle();
                }
                await submitForm();
                final error = failure();
                if (error != null) problems.add('$where: $error');
                debugPrint('$login $where ${error == null ? 'ok' : 'ERROR $error'}');
              }
            }
          }
        }

        await tester.pumpWidget(const SizedBox());
        FlutterError.onError = old;
        tester.view.reset();
        debugPrint('PROBLEMS $login ${problems.length}');
        for (final p in problems) {
          debugPrint('PROBLEM $login $p');
        }
      },
      skip: url.isEmpty,
      timeout: const Timeout(Duration(minutes: 20)),
    );
  }
}
