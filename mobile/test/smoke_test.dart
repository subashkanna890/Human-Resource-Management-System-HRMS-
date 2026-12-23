// Opens every module and tab for each role against a running backend.
//   flutter test --dart-define=API_URL=http://127.0.0.1:8001
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/api.dart';
import 'package:nexus_hrms/export.dart';
import 'package:nexus_hrms/main.dart';
import 'package:nexus_hrms/screens/attendance.dart';
import 'package:nexus_hrms/screens/employees.dart';
import 'package:nexus_hrms/screens/payroll.dart';
import 'package:nexus_hrms/screens/timeoff.dart';
import 'package:nexus_hrms/screens/reports.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  const url = String.fromEnvironment('API_URL');

  for (final login in ['employee01', 'manager01', 'hradmin01', 'admin01']) {
    testWidgets('every screen opens for $login', (tester) async {
      HttpOverrides.global = null;
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.6;
      SharedPreferences.setMockInitialValues({});

      final problems = <String>[];
      final old = FlutterError.onError;
      var where = 'start';
      FlutterError.onError = (d) {
        problems.add('$where: ${d.exceptionAsString().split('\n').first}');
        debugPrint(
          'PROBLEM ${problems.last}\n${d.stack.toString().split('\n').where((l) => l.contains('smoke_test') || l.contains('nexus_hrms')).take(6).join('\n')}',
        );
      };

      Future<void> settle() async {
        for (var i = 0; i < 8; i++) {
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

      for (final module in appModules()) {
        where = module;
        if (module != 'home') {
          tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
          await settle();
          final item = find.descendant(of: find.byType(Drawer), matching: find.text(moduleTitle(module)));
          expect(item, findsOneWidget, reason: 'drawer entry $module');
          await tester.ensureVisible(item);
          await tester.tap(item);
          await settle();
        }
        // Payroll and Reports drop their pages down inside the menu.
        if (const ['employees', 'attendance', 'timeoff', 'payroll'].contains(module)) {
          final context = tester.element(find.byType(Scaffold).first);
          final pages = switch (module) {
            'employees' => const EmployeesScreen().pages(context),
            'attendance' => const AttendanceScreen().pages(context),
            'timeoff' => const TimeOffScreen().pages(context),
            _ => payrollMenu().values.expand((p) => p).toList(),
          };
          for (final title in pages.map((p) => p.title).toList()) {
            where = '$module / $title';
            if (find.byType(Drawer).evaluate().isEmpty) {
              tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
              await settle();
            }
            final entry = find.byKey(ValueKey('sub:$module:$title'));
            await tester.ensureVisible(entry);
            await tester.pump();
            await tester.tap(entry);
            await settle();
            expect(find.descendant(of: find.byType(AppBar), matching: find.text(title)), findsOneWidget);
            if (find.text('Retry').evaluate().isNotEmpty) problems.add('$where: load failed');
          }
        }
        if (module == 'reports') {
          for (final report in visibleReports()) {
            expect(find.byKey(ValueKey('sub:reports:${report.title}')), findsOneWidget);
          }
          tester.state<ScaffoldState>(find.byType(Scaffold).first).closeDrawer();
          await settle();
        }
        var count = 0;
        final groups = find
            .byType(ChoiceChip)
            .evaluate()
            .map((e) => ((e.widget as ChoiceChip).label as Text).data!)
            .toList();
        for (final group in groups.isEmpty ? <String?>[null] : groups) {
          if (group != null) {
            final chip = find.widgetWithText(ChoiceChip, group);
            await tester.ensureVisible(chip);
            await tester.pump();
            await tester.tap(chip);
            await settle();
          }
          final tabs = find.byType(Tab).evaluate().map((e) => (e.widget as Tab).text!).toList();
          for (final t in tabs) {
            where = '$module / $t';
            final tab = find.widgetWithText(Tab, t);
            await tester.ensureVisible(tab);
            await tester.pump();
            await tester.tap(tab);
            await settle();
            // A failed request shows a Retry button.
            if (find.text('Retry').evaluate().isNotEmpty) {
              final texts = find.byType(Text).evaluate().map((e) => (e.widget as Text).data).whereType<String>();
              problems.add('$where: load failed — ${texts.where((x) => x.length > 25).join(' | ')}');
            }
          }
          count += tabs.length;
        }
        debugPrint('$login: $module ok ($count tabs)');
      }

      final bar = find.byType(NavigationBar);
      if (session.role == 'employee' || session.role == 'manager') {
        tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
        await settle();
        final home = find.descendant(of: find.byType(Drawer), matching: find.text(moduleTitle('home')));
        await tester.ensureVisible(home);
        await tester.tap(home);
        await settle();
        final labels = tester.widget<NavigationBar>(bar).destinations.map((d) => (d as NavigationDestination).label);
        for (final l in labels.toList()) {
          where = 'bar $l';
          await tester.tap(find.descendant(of: bar, matching: find.text(l)));
          await settle();
          if (l == 'Profile') {
            await tester.pageBack();
            await settle();
          }
          if (l == 'More') {
            expect(find.byType(Drawer), findsOneWidget);
            tester.state<ScaffoldState>(find.byType(Scaffold).first).closeDrawer();
            await settle();
          }
          debugPrint('$login: $where ok');
        }
      } else {
        expect(bar, findsNothing);
      }

      for (final report in visibleReports()) {
        where = 'report ${report.title}';
        await tester.pumpWidget(MaterialApp(key: UniqueKey(), home: ReportPage(report)));
        await settle();
        final data = report.rows(const ReportFilter('2000-01-01', '2100-12-31'));
        expect(data.every((r) => r.length == report.headers.length), isTrue, reason: where);
        await tester.runAsync(() => toPdf(report.title, report.headers, data));
        toXls(report.headers, data);
        toCsv(report.headers, data);
        debugPrint('$login: $where ${data.length} rows');
      }

      await tester.pumpWidget(const SizedBox());
      FlutterError.onError = old;
      tester.view.reset();
      expect(problems, isEmpty, reason: problems.join('\n'));
    }, skip: url.isEmpty);
  }
}
