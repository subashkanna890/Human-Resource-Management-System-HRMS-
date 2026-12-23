// Sends the same requests the forms send, and opens detail pages.
// Writes data: run only against a throwaway backend.
//   flutter test test/flows_test.dart --dart-define=API_URL=http://127.0.0.1:8001
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/api.dart';
import 'package:nexus_hrms/screens/employees.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  const url = String.fromEnvironment('API_URL');

  test('write flows', () async {
    HttpOverrides.global = null;
    SharedPreferences.setMockInitialValues({});
    await session.init();
    final failed = <String>[];
    Future<dynamic> step(String name, Future<dynamic> Function() f) async {
      try {
        return await f();
      } catch (e) {
        failed.add('$name: $e');
        return null;
      }
    }

    await session.login('employee01', 'test');
    await session.refresh();
    await step('punch in/out', () => session.post('/attendance/punch', {'employee_id': 5, 'mode': 'mobile_app'}));
    await step('break', () => session.post('/attendance/punch', {'employee_id': 5, 'mode': 'mobile_app'}));
    final leave = await step(
      'leave',
      () => session.post('/leaves', {
        'employee_id': 5,
        'leave_type_name': session.list('leave_types').first['name'],
        'date_from': '2026-12-20',
        'date_to': '2026-12-21',
        'number_of_days': 2,
        'half_day': false,
        'reason': 'x',
      }),
    );
    await step(
      'expense',
      () => session.post('/expenses', {
        'employee_id': 5,
        'name': 'Taxi',
        'category': 'Meals',
        'total_amount': 10,
        'date': '2026-12-12',
      }),
    );
    await step(
      'timesheet',
      () => session.post('/timesheets', {
        'employee_id': 5,
        'project_name': 'P',
        'task_name': 'T',
        'date': '2026-12-12',
        'unit_amount': 2,
        'description': '',
      }),
    );
    await step(
      'correction',
      () => session.post('/attendance-corrections', {
        'employee_id': 5,
        'date': '2026-12-11',
        'requested_check_in': '09:00',
        'requested_check_out': '18:00',
        'reason': 'x',
      }),
    );
    final own = await step('my salary', () => session.get('/payroll/employee-salaries/5'));
    debugPrint('salary view keys: ${(own as Map?)?.keys}');

    await session.login('hradmin01', 'test');
    await session.refresh();
    await step(
      'approve leave',
      () => session.patch('/leaves/${leave['id']}/action', {'action': 'validate', 'remark': ''}),
    );
    await step('resume pdf', () async => expect((await session.get('/chatter/hr.employee/5')), isA<List>()));
    final structures = await step('structures', () => session.get('/payroll/structures'));
    final sid = structures[0]['id'];
    final sr = await step('structure rules', () => session.get('/payroll/structures/$sid/rules'));
    debugPrint('structure rules: ${sr is Map ? sr.keys : (sr as List).first.keys}');
    final per = await step(
      'period',
      () => session.post('/payroll/periods', {
        'name': 'Test',
        'period_code': '2027-01',
        'year': 2027,
        'month': 1,
        'date_start': '2027-01-01',
        'date_end': '2027-01-31',
        'calendar_days': 31,
        'scheduled_working_days': 22,
      }),
    );
    final run = await step(
      'run',
      () => session.post('/payroll/runs', {'period_id': per['id'], 'department_filter': 'ALL', 'notes': ''}),
    );
    await step('calculate', () => session.post('/payroll/runs/${run['id']}/calculate'));
    await step('submit', () => session.post('/payroll/runs/${run['id']}/submit', {'comments': ''}));
    final prev = await step('preview', () => session.get('/payroll/runs/${run['id']}/preview'));
    final slips = prev['payslips'] as List;
    debugPrint('payslips: ${slips.length}');
    await step(
      'adjustment',
      () => session.post('/payroll/adjustments', {
        'employee_id': 5,
        'period_id': per['id'],
        'adjustment_type': 'bonus',
        'component_code': 'BONUS',
        'amount': 100,
        'reason': '',
      }),
    );
    final rule = (await step('rules', () => session.get('/payroll/rules')) as List).first as Map;
    await step(
      'rule edit',
      () => session.put('/payroll/rules/${rule['id']}', {...rule}..removeWhere((k, v) => v == null)),
    );
    await step('rule test', () => session.post('/payroll/rules/test', {'rule_id': rule['id'], 'employee_id': 5}));
    for (final m in ['components', 'rule-categories', 'rule-parameters', 'inputs', 'statutory']) {
      final r = (await session.get('/payroll/$m') as List).first as Map;
      await step('edit $m', () => session.put('/payroll/$m/${r['id']}', {...r}..removeWhere((k, v) => v == null)));
    }
    final b = await session.get('/payroll/branding-settings') as Map;
    await step('branding', () => session.put('/payroll/branding-settings', {...b}));
    await step('report', () async => session.saveAndOpen);

    await session.login('admin01', 'test');
    await step('approve run', () => session.post('/payroll/runs/${run['id']}/approve', {'comments': ''}));
    await step('lock run', () => session.post('/payroll/runs/${run['id']}/lock', {'comments': ''}));
    await step(
      'pay run',
      () => session.post('/payroll/runs/${run['id']}/pay', {'payment_reference': '', 'comments': ''}),
    );
    expect(failed, isEmpty, reason: failed.join('\n'));
  }, skip: url.isEmpty);

  testWidgets('employee detail tabs', (tester) async {
    HttpOverrides.global = null;
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.6;
    SharedPreferences.setMockInitialValues({});
    Future<void> settle() async {
      for (var i = 0; i < 8; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 120)));
        await tester.pump(const Duration(milliseconds: 120));
      }
    }

    await tester.runAsync(() async {
      await session.init();
      await session.login('hradmin01', 'test');
      await session.refresh();
    });
    await tester.pumpWidget(const MaterialApp(home: EmployeePage(5)));
    await settle();
    for (final t in ['Work', 'Private', 'HR Settings', 'Resume & Skills', 'Salary', 'Notes']) {
      final tab = find.widgetWithText(Tab, t);
      await tester.ensureVisible(tab);
      await tester.pump();
      await tester.tap(tab);
      await settle();
      expect(find.text('Retry'), findsNothing, reason: t);
    }
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    tester.view.reset();
  }, skip: url.isEmpty);
}
