import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/api.dart';
import 'package:nexus_hrms/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUpAll(() async {
    const fonts = 'C:/src/flutter/bin/cache/artifacts/material_fonts';
    for (final (family, files) in [
      ('Roboto', ['roboto-regular.ttf', 'roboto-medium.ttf', 'roboto-bold.ttf', 'roboto-black.ttf']),
      ('MaterialIcons', ['materialicons-regular.otf']),
    ]) {
      final loader = FontLoader(family);
      for (final f in files) {
        loader.addFont(Future.value(ByteData.sublistView(File('$fonts/$f').readAsBytesSync())));
      }
      await loader.load();
    }
  });

  testWidgets('employees: access, create, edit and views', (tester) async {
    HttpOverrides.global = null;
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.75;
    SharedPreferences.setMockInitialValues({});
    final name = 'Zara ${DateTime.now().millisecondsSinceEpoch % 100000}';
    Future<void> settle([int n = 8]) async {
      for (var i = 0; i < n; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 90)));
        await tester.pump(const Duration(milliseconds: 200));
      }
    }

    Future<void> shot(String name) async {
      final layer = tester.binding.renderViews.first.debugLayer! as OffsetLayer;
      await tester.runAsync(() async {
        final image = await layer.toImage(Offset.zero & tester.view.physicalSize, pixelRatio: 0.4);
        final data = await image.toByteData(format: ui.ImageByteFormat.png);
        File('${const String.fromEnvironment('OUT')}/emp-$name.png').writeAsBytesSync(data!.buffer.asUint8List());
      });
    }

    Future<void> tap(Finder f) async {
      await tester.ensureVisible(f);
      await tester.pump();
      await tester.tap(f);
      await settle();
    }

    Future<void> menu(String title) async {
      tester.state<ScaffoldState>(find.byType(Scaffold).first).openDrawer();
      await settle();
      final item = find.descendant(of: find.byType(Drawer), matching: find.text('Employees'));
      if (find.byKey(ValueKey('sub:employees:$title')).evaluate().isEmpty) await tap(item);
      await tap(find.byKey(ValueKey('sub:employees:$title')));
    }

    Future<void> fill(String label, String value) async {
      final field = find.widgetWithText(TextFormField, label);
      await tester.ensureVisible(field.first);
      await tester.enterText(field.first, value);
      await tester.pump();
    }

    // System admin: no Employees menu until access is switched on.
    Future<void> access(bool on) => tester.runAsync(() async {
      final cfg = await session.get('/rbac/config') as Map;
      final admin = cfg['system_admin'] as Map;
      final emp = (admin['modules'] as Map)['employees'] as Map;
      for (final k in ['view', 'create', 'edit', 'delete']) {
        emp[k] = on;
      }
      await session.put('/rbac/config', cfg);
      await session.refresh();
    });
    await tester.runAsync(() async {
      await session.init();
      await session.login('admin01', 'test');
    });
    await access(false);
    await tester.pumpWidget(const HrmsApp());
    await settle();
    expect(session.modules.contains('employees'), isFalse);
    await access(true);
    await settle();
    expect(session.modules.contains('employees'), isTrue);

    await menu('Directory');
    await shot('1-directory');
    await tap(find.byTooltip('Show as cards'));
    await shot('2-grid');
    await tap(find.byTooltip('Show as list'));

    await tap(find.text('New'));
    await shot('3-new');
    await fill('Name *', name);
    await fill('Work Phone', '+91 80000 11111');
    await fill('Personal Email', 'zara@example.com');
    await fill('Passport ID', 'P1234567');
    await fill('Kiosk PIN', '4321');
    await tap(find.widgetWithText(FilledButton, 'Save'));
    await settle();
    final made = session.list('employees').firstWhere((e) => e['name'] == name);
    expect(made['work_phone'], '+91 80000 11111');
    expect(made['personal_email'], 'zara@example.com');
    expect(made['passport_id'], 'P1234567');
    expect(made['pin_code'], '4321');

    await tester.enterText(find.byType(TextField).first, 'Zara');
    await settle();
    await tap(find.text(name));
    await shot('4-detail');
    await tap(find.byTooltip('Edit'));
    await fill('Emergency Contact', 'Sam Test');
    final manager = find.widgetWithText(DropdownButtonFormField<Object>, 'Manager');
    await tap(manager);
    await tap(find.text('Arjun Mehta').last);
    await tap(find.widgetWithText(FilledButton, 'Save'));
    await settle();
    final edited = session.list('employees').firstWhere((e) => e['name'] == name);
    expect(edited['emergency_contact'], 'Sam Test');
    expect(edited['manager_name'], 'Arjun Mehta');
    expect(edited['manager_id'], isNotNull);
    expect(edited['passport_id'], 'P1234567');
    await tester.pageBack();
    await settle();

    await menu('Org Chart');
    await shot('5-tree');
    final all = session.list('employees');
    final boss = all.firstWhere((e) => e['name'] == 'Arjun Mehta')['id'];
    // A team is hidden until its manager is opened.
    expect(find.text(name), findsNothing);
    await tap(find.byKey(ValueKey('team:$boss')));
    await shot('6-tree-open');
    expect(find.text(name), findsOneWidget);
    await tap(find.text('Top level'));
    expect(find.text(name), findsNothing);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });
}
