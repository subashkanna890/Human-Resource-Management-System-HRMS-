import 'dart:convert';

import 'package:flutter/material.dart';

import '../api.dart';
import '../charts.dart';
import '../ui.dart';
import 'employees.dart';

const _p = '/payroll';

bool get _canEdit => session.can('payroll', 'create') || session.can('payroll', 'edit');
bool get _canConfigure => session.can('payroll', 'configure');

/// The payroll pages this role may open, grouped as they appear in the side menu.
Map<String, List<TabPage>> payrollMenu() {
  final role = session.role;
  final admin = role == 'hr_admin' || role == 'system_admin';
  final dashboard = TabPage('Payroll Dashboard', const _Dashboard());
  final payslips = TabPage('Payslips', const _Payslips());
  final workEntries = TabPage('Work Entries', const _WorkEntries());
  if (role == 'employee') {
    return {
      '': [payslips, TabPage('My Salary', EmployeeSalaryView(session.employeeId)), workEntries],
    };
  }
  if (!admin) {
    return {
      '': [dashboard, payslips, TabPage('Payroll Reports', const _Reports()), workEntries],
    };
  }
  return {
    'Run Payroll': [
      dashboard,
      TabPage('Payroll Runs', const _Runs()),
      payslips,
      TabPage('Employee Inputs', const _EmployeeInputs()),
      TabPage('Adjustments', const _Adjustments()),
      workEntries,
    ],
    'Salary Setup': [
      TabPage('Employee Salaries', const _Salaries()),
      TabPage('Structures', const _Structures()),
      TabPage('Components', _master('components', _componentFields, editable: _canEdit || _canConfigure, delete: true)),
      TabPage('Categories', _master('rule-categories', _categoryFields, editable: _canConfigure, delete: true)),
      TabPage('Input Types', _master('inputs', _inputFields, editable: _canConfigure, delete: true)),
      TabPage('Branding', const _Branding()),
    ],
    'Rules': [
      TabPage('Salary Rules', const _Rules()),
      TabPage('Parameters', _master('rule-parameters', _parameterFields, editable: _canConfigure, delete: true)),
      TabPage('Statutory', _master('statutory', _statutoryFields, editable: _canConfigure, delete: false)),
      if (role == 'hr_admin') TabPage('Rule Settings', const _RuleSettings()),
      TabPage('Simulator', const _Simulator()),
    ],
    'Reports': [TabPage('Payroll Reports', const _Reports()), TabPage('Audit', const _Audit())],
  };
}

/// The page picked in the side menu; the first one when none is picked.
TabPage payrollPage(String? title) {
  final pages = payrollMenu().values.expand((p) => p).toList();
  return pages.firstWhere((p) => p.title == title, orElse: () => pages.first);
}

class PayrollScreen extends StatelessWidget {
  const PayrollScreen({super.key, this.page});
  final String? page;
  @override
  Widget build(BuildContext context) => payrollPage(page).body;
}

// ---------------------------------------------------------------- dashboard

class _Dashboard extends StatelessWidget {
  const _Dashboard();
  @override
  Widget build(BuildContext context) => Loader<Json>(
    load: () async => await session.get('$_p/dashboard') as Json,
    builder: (context, d, reload) {
      final k = d['kpis'] as Json;
      return RefreshIndicator(
        onRefresh: reload,
        child: ListView(
          padding: const EdgeInsets.all(12),
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                Stat('Employees', show(k['total_employees']), Icons.people),
                Stat('Payslips', show(k['payslips_count']), Icons.receipt),
                Stat('Gross', money(k['total_gross']), Icons.trending_up),
                Stat('Deductions', money(k['total_deductions']), Icons.trending_down),
                Stat('Net Pay', money(k['total_net']), Icons.payments),
                Stat('Employer Cost', money(k['total_employer_contributions']), Icons.business),
                Stat('Pending Runs', show(k['pending_payroll_runs']), Icons.pending),
                Stat('Paid Runs', show(k['paid_payroll_runs']), Icons.done_all),
              ],
            ),
            for (final w in d['statutory_warnings'] as List)
              Card(
                color: Colors.orange.withValues(alpha: .15),
                child: ListTile(leading: const Icon(Icons.warning_amber), title: Text('$w')),
              ),
            DonutChart('Cost split', {
              'Net pay': (k['total_net'] as num).toDouble(),
              'Deductions': (k['total_deductions'] as num).toDouble(),
              'Employer contributions': (k['total_employer_contributions'] as num).toDouble(),
            }),
            BarsChart('Net pay by department', {
              for (final r in rows(d['department_breakdown'])) '${r['department']}': (r['net'] as num).toDouble(),
            }),
            BarsChart('Monthly net pay trend', {
              for (final t in rows(d['monthly_trend'])) '${t['name']}': (t['net'] as num).toDouble(),
            }),
            DataGrid(
              const ['Department', 'Payslips', 'Gross', 'Deductions', 'Employer', 'Net'],
              [
                for (final r in rows(d['department_breakdown']))
                  [r['department'], r['headcount'], r['gross'], r['deductions'], r['employer'], r['net']],
              ],
            ),
          ],
        ),
      );
    },
  );
}

// ---------------------------------------------------------------- runs

class _Runs extends StatelessWidget {
  const _Runs();

  Future<void> _newPeriod(BuildContext context) {
    final now = DateTime.now();
    final month = now.month.toString().padLeft(2, '0');
    final last = DateTime(now.year, now.month + 1, 0).day;
    return openForm(
      context,
      'New Payroll Period',
      [
        F('name', initial: 'Payroll ${now.year}-$month', required: true),
        F('period_code', initial: '${now.year}-$month', required: true),
        F.num_('year', initial: now.year, required: true),
        F.num_('month', initial: now.month, required: true),
        F.date('date_start', initial: '${now.year}-$month-01', required: true),
        F.date('date_end', initial: '${now.year}-$month-$last', required: true),
        F.num_('calendar_days', initial: last),
        F.num_('scheduled_working_days', initial: 22),
      ],
      (v) => session.post('$_p/periods', v),
      refresh: false,
    );
  }

  Future<void> _newRun(BuildContext context) async {
    final List<Json> periods;
    try {
      periods = rows(await session.get('$_p/periods'));
    } catch (e) {
      if (context.mounted) toast(context, '$e', error: true);
      return;
    }
    if (!context.mounted) return;
    await openForm(
      context,
      'New Payroll Run',
      [
        F.pick(
          'period_id',
          {for (final p in periods) p['id'] as int: '${p['name']} (${p['status']})'},
          title: 'Period',
          required: true,
        ),
        F.pick(
          'department_filter',
          {'ALL': 'All departments', for (final d in session.list('departments')) '${d['name']}': '${d['name']}'},
          title: 'Department',
          initial: 'ALL',
          required: true,
        ),
        F.area('notes'),
      ],
      (v) => session.post('$_p/runs', v),
      refresh: false,
    );
  }

  @override
  Widget build(BuildContext context) => RemoteList(
    path: '$_p/runs',
    onAdd: _canEdit
        ? (context, reload) async {
            await _newRun(context);
            await reload();
          }
        : null,
    header: [
      if (_canEdit)
        OutlinedButton.icon(
          onPressed: () => _newPeriod(context),
          icon: const Icon(Icons.date_range),
          label: const Text('New payroll period'),
        ),
    ],
    card: (context, r, reload) {
      final s = '${r['status']}';
      final approve = session.can('payroll', 'approve');
      Action_ step(String title, String path, IconData icon, {bool danger = false, String field = 'comments'}) =>
          Action_(
            title,
            () async {
              await openForm(
                context,
                '$title ${r['run_number']}',
                [if (field == 'payment_reference') F('payment_reference'), F.area('comments')],
                (v) => session.post('$_p/runs/${r['id']}/$path', v),
                done: '$title done',
                refresh: false,
              );
              await reload();
            },
            icon: icon,
            danger: danger,
          );
      return RecordCard(
        title: '${r['run_number']}',
        status: s,
        lines: [
          '${r['period_name'] ?? ''} • ${r['department_filter']}',
          '${r['employee_count'] ?? 0} employee(s) • Net ${money(r['total_net_payable'])}',
          if ('${r['rejected_reason'] ?? ''}'.isNotEmpty) 'Returned: ${r['rejected_reason']}',
          '${r['notes'] ?? ''}',
        ],
        onTap: () => push(context, _RunPayslips(r['id'] as int, '${r['run_number']}')),
        actions: [
          if (_canEdit && ['draft', 'calculated', 'under_review', 'submitted'].contains(s))
            Action_('Calculate', () async {
              await act(
                context,
                () => session.post('$_p/runs/${r['id']}/calculate'),
                done: 'Payroll calculated',
                refresh: false,
              );
              await reload();
            }, icon: Icons.calculate),
          if (s == 'calculated') step('Review', 'review', Icons.visibility),
          if (['calculated', 'under_review'].contains(s) &&
              (session.can('payroll', 'submit') || session.can('payroll', 'create')))
            step('Submit', 'submit', Icons.send),
          if (approve && ['calculated', 'under_review', 'submitted'].contains(s))
            step('Approve', 'approve', Icons.check),
          if (approve && ['under_review', 'submitted'].contains(s)) step('Reject', 'reject', Icons.close, danger: true),
          if (approve && s == 'approved') step('Lock', 'lock', Icons.lock),
          if (approve && s == 'locked') step('Pay', 'pay', Icons.payments, field: 'payment_reference'),
          if (_canEdit && ['draft', 'calculated', 'under_review', 'submitted'].contains(s))
            step('Cancel', 'cancel', Icons.block, danger: true),
        ],
      );
    },
  );
}

class _RunPayslips extends StatelessWidget {
  const _RunPayslips(this.id, this.title);
  final int id;
  final String title;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: Loader<List<Json>>(
      load: () async => rows((await session.get('$_p/runs/$id/preview') as Json)['payslips']),
      builder: (context, items, reload) => CardList(
        items: items,
        onRefresh: reload,
        empty: 'Calculate the run to see payslips',
        card: (s) => _payslipCard(context, s),
      ),
    ),
  );
}

// ---------------------------------------------------------------- payslips

Widget _payslipCard(BuildContext context, Json s) => RecordCard(
  title: '${s['employee_name']}',
  lines: [
    '${s['payslip_number']} • ${s['period_code'] ?? ''}',
    'Gross ${money(s['gross_earnings'])} − ${money(s['total_deductions'])}',
  ],
  amount: money(s['net_payable'], '${s['currency'] ?? ''}'),
  amountLabel: 'Net pay',
  status: '${s['status']}',
  onTap: () => push(context, DetailPage('${s['payslip_number']}', s)),
  actions: [
    Action_(
      'PDF',
      () => act(
        context,
        () => session.openFile('$_p/payslips/${s['id']}/pdf', '${s['payslip_number']}.pdf'),
        refresh: false,
      ),
      icon: Icons.picture_as_pdf,
    ),
  ],
);

class _Payslips extends StatelessWidget {
  const _Payslips();
  @override
  Widget build(BuildContext context) {
    final own = session.role == 'employee';
    final legacy = session.list('payslips');
    return Loader<List<Json>>(
      load: () async => rows(await session.get('$_p/payslips', {'period_code': 'ALL'})),
      builder: (context, items, reload) => CardList(
        items: [...items, ...legacy.where((l) => !items.any((s) => s['payslip_number'] == l['number']))],
        onRefresh: reload,
        card: (s) => s.containsKey('payslip_number')
            ? _payslipCard(context, s)
            // Older payslips from the country payroll run have no PDF on the server.
            : RecordCard(
                title: '${s['employee_name']}',
                lines: ['${s['number']} • ${s['period_label']}'],
                amount: money(s['net_salary'], '${s['currency']}'),
                amountLabel: 'Net pay',
                status: '${s['state']}',
                onTap: () => push(context, DetailPage('${s['number']}', s)),
                actions: [
                  if (!own && session.role == 'hr_admin' && s['state'] == 'verify')
                    Action_(
                      'Confirm',
                      () => act(
                        context,
                        () => session.patch('/payroll/${s['id']}/state', null, {'state': 'done'}),
                        done: 'Confirmed',
                      ),
                      icon: Icons.check,
                    ),
                ],
              ),
        onAdd: session.role == 'hr_admin'
            ? () => openForm(
                context,
                'Run Country Payroll',
                [
                  F.pick(
                    'country_code',
                    choices(['ALL', 'IN', 'OM', 'SA', 'AE']),
                    title: 'Country',
                    initial: 'ALL',
                    required: true,
                  ),
                  F('period_label', title: 'Period (YYYY-MM)', initial: today().substring(0, 7), required: true),
                ],
                (v) => session.post('/payroll/run', v),
                done: 'Payslips generated',
              )
            : null,
        addLabel: 'Quick run',
      ),
    );
  }
}

// ---------------------------------------------------------------- salaries

Future<List<Json>> _structures() async => rows(await session.get('$_p/structures'));

Future<void> _assignSalary(BuildContext context, {Json? current, int? employeeId}) async {
  final List<Json> structures;
  try {
    structures = await _structures();
  } catch (e) {
    if (context.mounted) toast(context, '$e', error: true);
    return;
  }
  if (!context.mounted) return;
  await openForm(
    context,
    'Assign Salary',
    [
      F.pick(
        'employee_id',
        employeeChoices(),
        title: 'Employee',
        initial: current?['employee_id'] ?? employeeId,
        required: true,
      ),
      F.pick(
        'structure_id',
        {for (final s in structures) s['id'] as int: '${s['name']}'},
        title: 'Salary structure',
        initial: current?['structure_id'],
        required: true,
      ),
      F.num_(
        'monthly_gross_target',
        title: 'Monthly gross',
        initial: current?['monthly_gross_target'] ?? 50000,
        required: true,
      ),
      F.num_('annual_ctc', title: 'Annual CTC (0 = gross × 12)', initial: current?['annual_ctc'] ?? 0),
      F.flag('pf_applicable', title: 'PF applicable', initial: current?['pf_applicable'] != false),
      F.flag('esi_applicable', title: 'ESI applicable', initial: current?['esi_applicable'] == true),
      F.flag('pt_applicable', title: 'PT applicable', initial: current?['pt_applicable'] != false),
      F.flag('tds_applicable', title: 'TDS applicable', initial: current?['tds_applicable'] != false),
      F.pick(
        'tax_regime',
        choices(['new_regime', 'old_regime']),
        initial: current?['tax_regime'] ?? 'new_regime',
        required: true,
      ),
      F('state_name', initial: current?['state_name'] ?? 'Karnataka'),
      F('uan_number', title: 'UAN', initial: current?['uan_number']),
      F('pan_number', title: 'PAN', initial: current?['pan_number']),
      F.date('effective_from', initial: today()),
    ],
    (v) => session.post('$_p/employee-salaries', v),
    refresh: false,
  );
}

Future<void> _revise(BuildContext context, Json c) => openForm(
  context,
  'Salary Revision',
  [
    F.num_('new_gross', title: 'New monthly gross', initial: c['monthly_gross_target'], required: true),
    F.date('effective_date', required: true),
    F('reason', initial: 'Annual Revision'),
  ],
  (v) => session.post('$_p/employee-salaries/${c['employee_id']}/revision', v),
  done: 'Salary revised',
  refresh: false,
);

class _Salaries extends StatelessWidget {
  const _Salaries();
  @override
  Widget build(BuildContext context) => RemoteList(
    path: '$_p/employee-salaries',
    onAdd: _canEdit
        ? (context, reload) async {
            await _assignSalary(context);
            await reload();
          }
        : null,
    card: (context, c, reload) => RecordCard(
      title: '${c['employee_name']}',
      lines: [
        '${c['structure_name']}',
        'Annual CTC ${money(c['annual_ctc'])}',
        'From ${c['effective_from']} (v${c['version']})',
      ],
      amount: money(c['monthly_gross_target']),
      amountLabel: 'Monthly gross',
      onTap: () => push(context, DetailPage('${c['employee_name']}', c)),
      actions: [
        if (_canEdit) ...[
          Action_('Revise', () async {
            await _revise(context, c);
            await reload();
          }, icon: Icons.trending_up),
          Action_('Change', () async {
            await _assignSalary(context, current: c);
            await reload();
          }, icon: Icons.edit),
        ],
      ],
    ),
  );
}

/// One employee's salary contract and history (also the employee's "My Salary").
class EmployeeSalaryView extends StatelessWidget {
  const EmployeeSalaryView(this.employeeId, {super.key});
  final int employeeId;
  @override
  Widget build(BuildContext context) => Loader<Json>(
    load: () async => await session.get('$_p/employee-salaries/$employeeId') as Json,
    builder: (context, d, reload) => RefreshIndicator(
      onRefresh: reload,
      child: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          for (final e in d.entries)
            if (e.value is Map)
              Section(label(e.key), children: [KeyValues(Map<String, dynamic>.from(e.value as Map))])
            else if (e.value is List && (e.value as List).isNotEmpty)
              Section(
                label(e.key),
                children: [
                  for (final r in rows(e.value)) ...[KeyValues(r), const Divider()],
                ],
              ),
          if (d.values.every((v) => v == null || (v is List && v.isEmpty)))
            const Padding(padding: EdgeInsets.all(24), child: Text('No salary assigned yet')),
          if (_canEdit)
            FilledButton(
              onPressed: () async {
                await _assignSalary(
                  context,
                  employeeId: employeeId,
                  current: d['active_contract'] is Map ? Map<String, dynamic>.from(d['active_contract'] as Map) : null,
                );
                await reload();
              },
              child: const Text('Assign / change salary'),
            ),
        ],
      ),
    ),
  );
}

// ---------------------------------------------------------------- structures

List<F> _structureFields(Json? s) => [
  F('name', initial: s?['name'], required: true),
  F('code', initial: s?['code'], required: true),
  F.pick(
    'country_code',
    choices(['IN', 'OM', 'SA', 'AE']),
    title: 'Country',
    initial: s?['country_code'] ?? 'IN',
    required: true,
  ),
  F('state_name', initial: s?['state_name'] ?? 'Karnataka'),
  F.pick(
    'pay_frequency',
    choices(['monthly', 'weekly', 'biweekly']),
    initial: s?['pay_frequency'] ?? 'monthly',
    required: true,
  ),
  F.date('effective_from', initial: s?['effective_from'] ?? today()),
  F.pick('status', choices(['active', 'draft', 'archived']), initial: s?['status'] ?? 'active', required: true),
  F.area('description', initial: s?['description']),
];

class _Structures extends StatelessWidget {
  const _Structures();
  @override
  Widget build(BuildContext context) => RemoteList(
    path: '$_p/structures',
    onAdd: _canConfigure
        ? (context, reload) async {
            await openForm(
              context,
              'New Structure',
              _structureFields(null),
              (v) => session.post('$_p/structures', v),
              refresh: false,
            );
            await reload();
          }
        : null,
    card: (context, s, reload) => RecordCard(
      title: '${s['name']}',
      lines: ['${s['code']} • ${s['country_code']} • ${s['pay_frequency']}', '${s['description'] ?? ''}'],
      status: '${s['status']}',
      onTap: () => push(context, _StructureRules(s)),
      actions: [
        Action_('Rules', () => push(context, _StructureRules(s)), icon: Icons.list),
        if (_canConfigure) ...[
          Action_('Edit', () async {
            await openForm(
              context,
              'Edit Structure',
              _structureFields(s),
              (v) => session.put('$_p/structures/${s['id']}', v),
              refresh: false,
            );
            await reload();
          }, icon: Icons.edit),
          Action_('Duplicate', () async {
            await act(
              context,
              () => session.post('$_p/structures/${s['id']}/duplicate'),
              done: 'Duplicated',
              refresh: false,
            );
            await reload();
          }, icon: Icons.copy),
        ],
      ],
    ),
  );
}

class _StructureRules extends StatelessWidget {
  const _StructureRules(this.structure);
  final Json structure;

  String get _path => '$_p/structures/${structure['id']}/rules';

  Future<void> _assign(BuildContext context) async {
    final List<Json> all;
    try {
      all = rows(await session.get('$_p/rules'));
    } catch (e) {
      if (context.mounted) toast(context, '$e', error: true);
      return;
    }
    if (!context.mounted) return;
    await openForm(
      context,
      'Add Rule',
      [
        F.pick(
          'rule_id',
          {for (final r in all) r['id'] as int: '${r['name']} (${r['code']})'},
          title: 'Rule',
          required: true,
        ),
        F.num_('sequence', initial: 10),
      ],
      (v) => session.post(_path, v),
      refresh: false,
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text('${structure['name']}')),
    body: Loader<List<Json>>(
      load: () async {
        final d = await session.get(_path);
        return rows(d is Map ? d['rules'] : d);
      },
      builder: (context, items, reload) => CardList(
        items: items,
        onRefresh: reload,
        addLabel: 'Add rule',
        onAdd: _canConfigure
            ? () async {
                await _assign(context);
                await reload();
              }
            : null,
        card: (r) {
          final ruleId = r['rule_id'] ?? r['id'];
          return RecordCard(
            title: '${r['name'] ?? r['rule_name']}',
            lines: ['Sequence ${r['sequence']} • ${r['code'] ?? r['rule_code'] ?? ''}'],
            actions: [
              if (_canConfigure) ...[
                Action_('Sequence', () async {
                  await openForm(
                    context,
                    'Change Sequence',
                    [F.num_('sequence', initial: r['sequence'], required: true)],
                    (v) => session.put('$_path/sequence', {
                      'items': [
                        {'rule_id': ruleId, 'sequence': v['sequence']},
                      ],
                    }),
                    refresh: false,
                  );
                  await reload();
                }, icon: Icons.swap_vert),
                Action_(
                  'Remove',
                  () async {
                    if (await confirm(context, 'Remove rule from structure?') && context.mounted) {
                      await act(context, () => session.delete('$_path/$ruleId'), done: 'Removed', refresh: false);
                      await reload();
                    }
                  },
                  icon: Icons.remove_circle_outline,
                  danger: true,
                ),
              ],
            ],
          );
        },
      ),
    ),
  );
}

// ---------------------------------------------------------------- rules

List<F> _ruleFields(Json? r, List<Json> categories, List<Json> structures) {
  Object? v(String k, [Object? d]) => r?[k] ?? d;
  return [
    F('name', initial: v('name'), required: true),
    F('code', initial: v('code'), required: true),
    F.pick(
      'category_id',
      {for (final c in categories) c['id'] as int: '${c['name']}'},
      title: 'Category',
      initial: v('category_id'),
    ),
    F.pick(
      'structure_id',
      {for (final s in structures) s['id'] as int: '${s['name']}'},
      title: 'Add to structure',
      initial: v('structure_id'),
    ),
    F.pick(
      'country_code',
      choices(['IN', 'OM', 'SA', 'AE', 'ALL']),
      title: 'Country',
      initial: v('country_code', 'IN'),
      required: true,
    ),
    F.num_('sequence', initial: v('sequence', 10), required: true),
    F.flag('is_active', title: 'Active', initial: v('is_active', true) == true),
    F.flag('appears_on_payslip', initial: v('appears_on_payslip', true) == true),
    F.pick(
      'condition_select',
      const {
        'none': 'Always true',
        'range': 'Range',
        'input': 'Other input',
        'python': 'Python expression',
        'salary_input': 'Salary input',
        'domain': 'Domain conditions',
      },
      title: 'Condition',
      initial: v('condition_select', 'none'),
      required: true,
    ),
    F('condition_range', initial: v('condition_range', 'contract.wage')),
    F.num_('condition_range_min', initial: v('condition_range_min', 0)),
    F.num_('condition_range_max', initial: v('condition_range_max', 0)),
    F('condition_other_input_code', initial: v('condition_other_input_code')),
    F.area('condition_python', initial: v('condition_python', 'result = True')),
    F.pick(
      'amount_select',
      const {
        'fix': 'Fixed amount',
        'percentage': 'Percentage',
        'input': 'Other input',
        'code': 'Python code',
        'legacy': 'Classic / statutory',
      },
      title: 'Amount type',
      initial: v('amount_select', 'fix'),
      required: true,
    ),
    F('quantity_expr', title: 'Quantity', initial: v('quantity_expr', '1.0')),
    F.num_('amount_fix', title: 'Fixed amount', initial: v('amount_fix', 0)),
    F('amount_percentage_base', title: 'Percentage base', initial: v('amount_percentage_base', 'contract.wage')),
    F.num_('amount_percentage', title: 'Percentage %', initial: v('amount_percentage', 100)),
    F('amount_other_input_code', title: 'Other input code', initial: v('amount_other_input_code')),
    F.area('amount_python_compute', title: 'Python code', initial: v('amount_python_compute', 'result = 0.0')),
    F.pick(
      'rounding_mode',
      const {'nearest_rupee': 'Nearest rupee', 'two_decimals': 'Two decimals'},
      initial: v('rounding_mode', 'nearest_rupee'),
      required: true,
    ),
    F.area('description', initial: v('description')),
  ];
}

/// PUT replaces the whole rule, so start from the stored one and apply the edits on top.
Json _ruleBody(Json? existing, Json edits) {
  final base = <String, dynamic>{...?existing}..removeWhere((k, v) => v == null);
  return {...base, ...edits};
}

class _Rules extends StatelessWidget {
  const _Rules();

  Future<void> _edit(BuildContext context, Json? r) async {
    final List<Json> categories, structures;
    try {
      categories = rows(await session.get('$_p/rule-categories'));
      structures = await _structures();
    } catch (e) {
      if (context.mounted) toast(context, '$e', error: true);
      return;
    }
    if (!context.mounted) return;
    await openForm(
      context,
      r == null ? 'New Salary Rule' : 'Edit ${r['code']}',
      _ruleFields(r, categories, structures),
      (v) => r == null ? session.post('$_p/rules', v) : session.put('$_p/rules/${r['id']}', _ruleBody(r, v)),
      refresh: false,
    );
  }

  Future<void> _test(BuildContext context, Json r) => openForm(
    context,
    'Test ${r['code']}',
    [F.pick('employee_id', employeeChoices(), title: 'Employee', required: true)],
    (v) async {
      final out = await session.post('$_p/rules/test', {'rule_id': r['id'], ...v});
      if (context.mounted) push(context, DetailPage('Test result', Map<String, dynamic>.from(out as Map)));
    },
    done: 'Test complete',
    button: 'Run test',
    refresh: false,
  );

  Future<void> _import(BuildContext context) => openForm(
    context,
    'Import Rules',
    [F.area('json', title: 'Paste exported rules JSON')],
    (v) async {
      final List<Json> list;
      try {
        list = rows(jsonDecode(v['json'] as String));
      } catch (_) {
        throw ApiError('That is not a valid rules export');
      }
      await session.post('$_p/rules/import', {
        'rules': [for (final r in list) _ruleBody(r, const {})],
      });
    },
    done: 'Rules imported',
    refresh: false,
  );

  @override
  Widget build(BuildContext context) => RemoteList(
    path: '$_p/rules',
    onAdd: _canConfigure
        ? (context, reload) async {
            await _edit(context, null);
            await reload();
          }
        : null,
    header: [
      Wrap(
        spacing: 8,
        children: [
          OutlinedButton.icon(
            icon: const Icon(Icons.download),
            label: const Text('Export'),
            onPressed: () => act(context, () async {
              final data = await session.get('$_p/rules/export');
              await session.saveAndOpen(utf8.encode(jsonEncode(data)), 'salary_rules.json');
            }, refresh: false),
          ),
          if (_canConfigure)
            OutlinedButton.icon(
              icon: const Icon(Icons.upload),
              label: const Text('Import'),
              onPressed: () => _import(context),
            ),
        ],
      ),
    ],
    card: (context, r, reload) => RecordCard(
      title: '${r['name']}',
      lines: [
        '${r['code']} • ${r['category_name'] ?? r['category']} • seq ${r['sequence']}',
        'Calculation: ${r['amount_select'] == 'legacy' ? 'Standard' : readable('amount_select', r['amount_select'])}',
        '${r['description'] ?? ''}',
      ],
      status: r['is_active'] == true ? 'active' : 'archived',
      onTap: () => push(context, DetailPage('${r['name']}', r)),
      actions: [
        Action_('Test', () => _test(context, r), icon: Icons.play_arrow),
        if (_canConfigure) ...[
          Action_('Edit', () async {
            await _edit(context, r);
            await reload();
          }, icon: Icons.edit),
          Action_('Duplicate', () async {
            await act(
              context,
              () => session.post('$_p/rules/${r['id']}/duplicate'),
              done: 'Duplicated',
              refresh: false,
            );
            await reload();
          }, icon: Icons.copy),
          Action_(r['is_active'] == true ? 'Archive' : 'Restore', () async {
            await act(
              context,
              () => session.post('$_p/rules/${r['id']}/archive', null, {'is_active': '${r['is_active'] != true}'}),
              done: 'Updated',
              refresh: false,
            );
            await reload();
          }, icon: Icons.archive_outlined),
          Action_(
            'Delete',
            () async {
              if (await confirm(context, 'Delete rule ${r['code']}?') && context.mounted) {
                await act(context, () => session.delete('$_p/rules/${r['id']}'), done: 'Deleted', refresh: false);
                await reload();
              }
            },
            icon: Icons.delete_outline,
            danger: true,
          ),
        ],
      ],
    ),
  );
}

// ---------------------------------------------------------------- simple master data

List<F> _componentFields(Json? c) => [
  F('name', initial: c?['name'], required: true),
  F('code', initial: c?['code'], required: true),
  F.pick(
    'category',
    choices(['earning', 'employee_deduction', 'employer_contribution']),
    initial: c?['category'] ?? 'earning',
    required: true,
  ),
  F.pick(
    'component_type',
    choices(['fixed', 'variable', 'statutory', 'reimbursement', 'employer_contribution']),
    initial: c?['component_type'] ?? 'fixed',
    required: true,
  ),
  F('calculation_method', initial: c?['calculation_method'] ?? 'fixed'),
  F('taxability', initial: c?['taxability'] ?? 'taxable'),
  F.flag('is_pf_wage', title: 'Counts as PF wage', initial: c?['is_pf_wage'] == true),
  F.flag('is_esi_wage', title: 'Counts as ESI wage', initial: c?['is_esi_wage'] != false),
  F.flag('is_active', title: 'Active', initial: c?['is_active'] != false),
  F.num_('sequence', initial: c?['sequence'] ?? 10),
  F.area('description', initial: c?['description']),
];

List<F> _categoryFields(Json? c) => [
  F('name', initial: c?['name'], required: true),
  F('code', initial: c?['code'], required: true),
  F.pick(
    'category_type',
    choices({
      'earning',
      'deduction',
      'employer_contribution',
      if (c?['category_type'] != null) '${c!['category_type']}',
    }),
    initial: c?['category_type'] ?? 'earning',
    required: true,
  ),
  F('country_code', initial: c?['country_code'] ?? 'IN'),
  F.num_('sequence', initial: c?['sequence'] ?? 10),
  F.flag('is_active', title: 'Active', initial: c?['is_active'] != false),
  F.area('description', initial: c?['description']),
];

List<F> _parameterFields(Json? c) => [
  F('name', initial: c?['name'], required: true),
  F('code', initial: c?['code'], required: true),
  F.num_('param_value', title: 'Value', initial: c?['param_value'] ?? 0, required: true),
  F.date('effective_from', initial: c?['effective_from'] ?? today()),
  F('effective_to', initial: c?['effective_to']),
];

List<F> _inputFields(Json? c) => [
  F('name', initial: c?['name'], required: true),
  F('code', initial: c?['code'], required: true),
  F.pick(
    'input_type',
    choices({'earning', 'deduction', if (c?['input_type'] != null) '${c!['input_type']}'}),
    initial: c?['input_type'] ?? 'earning',
    required: true,
  ),
  F.pick(
    'unit',
    choices(['monetary', 'quantity', 'percentage', 'checkbox']),
    initial: c?['unit'] ?? 'monetary',
    required: true,
  ),
  F.pick(
    'input_usage',
    choices(['employee', 'payslip', 'both']),
    initial: c?['input_usage'] ?? 'payslip',
    required: true,
  ),
  F.num_('default_amount', initial: c?['default_amount'] ?? 0),
  F.flag('is_recurring', title: 'Recurring', initial: c?['is_recurring'] == true),
  F.flag('is_active', title: 'Active', initial: c?['is_active'] != false),
  F.area('description', initial: c?['description']),
];

List<F> _statutoryFields(Json? c) => [
  F('statutory_type', initial: c?['statutory_type'], required: true, hint: 'PF_EMP, ESI_EMP, PT, TDS…'),
  F('country_code', initial: c?['country_code'] ?? 'IN'),
  F('state_name', initial: c?['state_name'] ?? 'ALL'),
  F('wage_basis', initial: c?['wage_basis'] ?? 'BASIC'),
  F.num_('percentage', initial: c?['percentage'] ?? 0),
  F.num_('wage_ceiling', initial: c?['wage_ceiling'] ?? 0),
  F.flag('enforce_ceiling', initial: c?['enforce_ceiling'] != false),
  F.num_('min_amount', initial: c?['min_amount'] ?? 0),
  F.num_('max_amount', initial: c?['max_amount'] ?? 0),
  F('financial_year', initial: c?['financial_year'] ?? '2026-27'),
  F('tax_regime', initial: c?['tax_regime'] ?? 'new_regime'),
  F.date('effective_from', initial: c?['effective_from'] ?? today()),
  F('effective_to', initial: c?['effective_to']),
  F.flag('is_active', title: 'Active', initial: c?['is_active'] != false),
];

/// List + create + edit (+ delete) screen shared by the payroll master tables.
Widget _master(String name, List<F> Function(Json?) fields, {required bool editable, required bool delete}) =>
    RemoteList(
      path: '$_p/$name',
      onAdd: editable
          ? (context, reload) async {
              await openForm(context, 'New', fields(null), (v) => session.post('$_p/$name', v), refresh: false);
              await reload();
            }
          : null,
      card: (context, m, reload) => RecordCard(
        title: '${m['name'] ?? m['statutory_type']}',
        lines: [
          if (m['code'] != null) '${m['code']}',
          if (m['param_value'] != null) 'Value: ${show(m['param_value'])}',
          if (m['percentage'] != null) '${m['state_name']} • ${show(m['percentage'])}% of ${m['wage_basis']}',
          '${m['description'] ?? ''}',
        ],
        status: m['is_active'] == null ? null : (m['is_active'] == true ? 'active' : 'archived'),
        onTap: () => push(context, DetailPage('${m['name'] ?? m['statutory_type']}', m)),
        actions: [
          if (editable) ...[
            Action_('Edit', () async {
              // PUT replaces the record; keep stored values that the form does not show.
              final base = {...m}..removeWhere((k, v) => v == null);
              await openForm(
                context,
                'Edit',
                fields(m),
                (v) => session.put('$_p/$name/${m['id']}', {...base, ...v}),
                refresh: false,
              );
              await reload();
            }, icon: Icons.edit),
            if (delete)
              Action_(
                'Delete',
                () async {
                  if (await confirm(context, 'Delete ${m['name']}?') && context.mounted) {
                    await act(context, () => session.delete('$_p/$name/${m['id']}'), done: 'Deleted', refresh: false);
                    await reload();
                  }
                },
                icon: Icons.delete_outline,
                danger: true,
              ),
          ],
        ],
      ),
    );

class _EmployeeInputs extends StatelessWidget {
  const _EmployeeInputs();

  Future<void> _add(BuildContext context) async {
    final List<Json> types;
    try {
      types = rows(await session.get('$_p/inputs'));
    } catch (e) {
      if (context.mounted) toast(context, '$e', error: true);
      return;
    }
    if (!context.mounted) return;
    await openForm(
      context,
      'New Employee Input',
      [
        F.pick('employee_id', employeeChoices(), title: 'Employee', required: true),
        F.pick('input_code', {for (final t in types) '${t['code']}': '${t['name']}'}, title: 'Input', required: true),
        F.num_('amount', initial: 0, required: true),
        F.flag('is_recurring', title: 'Recurring', initial: true),
        F.area('description'),
      ],
      (v) => session.post('$_p/employee-inputs', v),
      refresh: false,
    );
  }

  @override
  Widget build(BuildContext context) => RemoteList(
    path: '$_p/employee-inputs',
    onAdd: _canEdit || _canConfigure
        ? (context, reload) async {
            await _add(context);
            await reload();
          }
        : null,
    card: (context, m, reload) => RecordCard(
      title: '${m['employee_name'] ?? employeeChoices()[m['employee_id']] ?? m['employee_id']}',
      lines: ['${m['input_code']} • ${money(m['amount'])}', '${m['description'] ?? ''}'],
      actions: [
        if (_canEdit || _canConfigure)
          Action_(
            'Delete',
            () async {
              await act(
                context,
                () => session.delete('$_p/employee-inputs/${m['id']}'),
                done: 'Deleted',
                refresh: false,
              );
              await reload();
            },
            icon: Icons.delete_outline,
            danger: true,
          ),
      ],
    ),
  );
}

class _Adjustments extends StatelessWidget {
  const _Adjustments();

  Future<void> _add(BuildContext context) async {
    final List<Json> periods;
    try {
      periods = rows(await session.get('$_p/periods'));
    } catch (e) {
      if (context.mounted) toast(context, '$e', error: true);
      return;
    }
    if (!context.mounted) return;
    await openForm(
      context,
      'New Adjustment',
      [
        F.pick('employee_id', employeeChoices(), title: 'Employee', required: true),
        F.pick('period_id', {for (final p in periods) p['id'] as int: '${p['name']}'}, title: 'Period', required: true),
        F.pick(
          'adjustment_type',
          choices(['bonus', 'arrears', 'reimbursement', 'deduction', 'loan_recovery']),
          initial: 'bonus',
          required: true,
        ),
        F('component_code', initial: 'BONUS'),
        F.num_('amount', required: true),
        F('reason'),
      ],
      (v) => session.post('$_p/adjustments', v),
      refresh: false,
    );
  }

  @override
  Widget build(BuildContext context) => RemoteList(
    path: '$_p/adjustments',
    onAdd: _canEdit
        ? (context, reload) async {
            await _add(context);
            await reload();
          }
        : null,
    card: (context, a, _) => RecordCard(
      title: '${a['employee_name'] ?? employeeChoices()[a['employee_id']] ?? a['employee_id']}',
      lines: ['${label('${a['adjustment_type']}')} • ${money(a['amount'])}', '${a['reason'] ?? ''}'],
      status: '${a['status']}',
    ),
  );
}

// ---------------------------------------------------------------- reports, simulator, work entries

class _Reports extends StatelessWidget {
  const _Reports();

  static const reports = [
    'salary_register',
    'employee_salary',
    'payslip_history',
    'department_salary',
    'payroll_cost',
    'earnings',
    'deductions',
    'pf',
    'esi',
    'pt',
    'tds',
    'employer_contribution',
    'salary_revision',
  ];

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(12),
    children: [
      for (final r in reports)
        RecordCard(
          title: label(r),
          actions: [
            for (final f in ['pdf', 'csv', 'xls'])
              Action_(
                f.toUpperCase(),
                () => act(context, () => session.openFile('$_p/reports/$r', '$r.$f', {'export': f}), refresh: false),
                icon: Icons.download,
              ),
          ],
        ),
    ],
  );
}

class _Simulator extends StatefulWidget {
  const _Simulator();
  @override
  State<_Simulator> createState() => _SimulatorState();
}

class _SimulatorState extends State<_Simulator> {
  Json? result;

  Future<void> _run() => openForm(
    context,
    'Statutory Simulator',
    [
      F.pick('country_code', choices(['IN', 'OM', 'SA', 'AE']), title: 'Country', initial: 'IN', required: true),
      F.num_('basic_wage', initial: 50000, required: true),
      F.num_('allowances', initial: 15000),
      F.flag('is_national', title: 'National employee', initial: true),
      F.num_('overtime_pay', initial: 0),
      F.num_('bonus_arrears', initial: 0),
      F.num_('unpaid_deduction', initial: 0),
      F.num_('loan_recovery', initial: 0),
    ],
    (v) async {
      final r = await session.post('/payroll/simulate', v) as Json;
      if (mounted) setState(() => result = r);
    },
    done: 'Calculated',
    refresh: false,
  );

  @override
  Widget build(BuildContext context) {
    final r = result;
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        FilledButton.icon(onPressed: _run, icon: const Icon(Icons.calculate), label: const Text('Simulate a payslip')),
        if (r != null) Section('Result', children: [KeyValues(r)]),
      ],
    );
  }
}

class _WorkEntries extends StatelessWidget {
  const _WorkEntries();
  @override
  Widget build(BuildContext context) {
    final visible = {for (final e in session.list('employees')) e['id'], session.employeeId};
    return CardList(
      items: session
          .list('work_entries')
          .where((w) => session.role == 'system_admin' || visible.contains(w['employee_id']))
          .toList(),
      card: (w) => RecordCard(
        title: '${w['employee_name']}',
        lines: [
          '${w['name']} • ${w['work_entry_type']}',
          '${w['date_start']} → ${w['date_stop']}',
          '${show(w['duration_hours'])} h',
        ],
        status: '${w['state']}',
        actions: [
          if (session.role == 'hr_admin' && w['state'] != 'validated')
            Action_(
              'Validate',
              () => act(
                context,
                () => session.patch('/work-entries/${w['id']}/state', null, {'state': 'validated'}),
                done: 'Validated',
              ),
              icon: Icons.check,
            ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------- settings & audit

class _Branding extends StatelessWidget {
  const _Branding();

  @override
  Widget build(BuildContext context) => Loader<Json>(
    load: () async => await session.get('$_p/branding-settings') as Json,
    builder: (context, b, reload) {
      Future<void> save(Json changes) async {
        await act(
          context,
          () => session.put('$_p/branding-settings', {...b, ...changes}),
          done: 'Saved',
          refresh: false,
        );
        await reload();
      }

      Widget image(String title, String key) {
        final url = '${b[key] ?? ''}';
        return Section(
          title,
          children: [
            if (url.startsWith('data:image') && !url.startsWith('data:image/svg'))
              Image.memory(
                base64Decode(url.substring(url.indexOf(',') + 1)),
                height: 90,
                errorBuilder: (_, _, _) => const Text('Preview unavailable'),
              ),
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  onPressed: () async {
                    final picked = await pickImageDataUrl(maxSize: 1000);
                    if (picked != null) await save({key: picked});
                  },
                  child: const Text('Upload'),
                ),
                if (url.isNotEmpty) TextButton(onPressed: () => save({key: ''}), child: const Text('Remove')),
              ],
            ),
          ],
        );
      }

      const keys = [
        'company_display_name',
        'company_address',
        'hr_email',
        'company_website',
        'default_payment_mode',
        'signatory_title',
        'signatory_subtitle',
      ];
      return ListView(
        padding: const EdgeInsets.all(12),
        children: [
          image('Company Logo', 'company_logo_data_url'),
          image('Signature', 'signature_data_url'),
          Section(
            'Payslip Details',
            children: [
              KeyValues(b, keys: keys),
              Text('Notes:\n${(b['slip_notes'] as List? ?? []).join('\n')}'),
              const SizedBox(height: 8),
              FilledButton(
                onPressed: () async {
                  await openForm(
                    context,
                    'Payslip Branding',
                    [
                      for (final k in keys) F(k, initial: b[k]),
                      F.area(
                        'notes',
                        title: 'Payslip notes (one per line)',
                        initial: (b['slip_notes'] as List? ?? []).join('\n'),
                      ),
                      F.flag(
                        'sync_company_master',
                        title: 'Sync to company master',
                        initial: b['sync_company_master'] != false,
                      ),
                    ],
                    (v) {
                      final notes = (v.remove('notes') as String)
                          .split('\n')
                          .where((l) => l.trim().isNotEmpty)
                          .toList();
                      return session.put('$_p/branding-settings', {...b, ...v, 'slip_notes': notes});
                    },
                    refresh: false,
                  );
                  await reload();
                },
                child: const Text('Edit'),
              ),
            ],
          ),
        ],
      );
    },
  );
}

class _RuleSettings extends StatelessWidget {
  const _RuleSettings();
  @override
  Widget build(BuildContext context) => Loader<Json>(
    load: () async => await session.get('$_p/rules-settings') as Json,
    builder: (context, s, reload) => ListView(
      padding: const EdgeInsets.all(12),
      children: [
        for (final e in s.entries.where((e) => e.value is bool))
          SwitchListTile(
            title: Text(label(e.key)),
            value: e.value as bool,
            onChanged: (v) async {
              await act(
                context,
                () => session.put('$_p/rules-settings', {...s, e.key: v}),
                done: 'Saved',
                refresh: false,
              );
              await reload();
            },
          ),
        ListTile(
          title: const Text('Default rounding mode'),
          trailing: DropdownButton<String>(
            value: s['default_rounding_mode'] == 'two_decimals' ? 'two_decimals' : 'nearest_rupee',
            items: const [
              DropdownMenuItem(value: 'nearest_rupee', child: Text('Nearest rupee')),
              DropdownMenuItem(value: 'two_decimals', child: Text('Two decimals')),
            ],
            onChanged: (v) async {
              await act(
                context,
                () => session.put('$_p/rules-settings', {...s, 'default_rounding_mode': v}),
                done: 'Saved',
                refresh: false,
              );
              await reload();
            },
          ),
        ),
      ],
    ),
  );
}

class _Audit extends StatelessWidget {
  const _Audit();
  @override
  Widget build(BuildContext context) => RemoteList(
    path: '$_p/audit-logs',
    card: (context, l, _) => RecordCard(
      title: '${l['action']} • ${label('${l['entity_type']}')}',
      lines: ['${l['actor_name']} (${l['actor_role']})', '${l['created_at'] ?? l['timestamp'] ?? ''}'],
      onTap: () => push(context, DetailPage('Audit Entry', l)),
    ),
  );
}
