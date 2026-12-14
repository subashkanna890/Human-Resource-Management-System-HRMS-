import 'package:flutter/material.dart';

import '../api.dart';
import '../charts.dart';
import '../export.dart';
import '../ui.dart';
import '../widgets.dart';

class Report {
  const Report(this.title, this.icon, this.group, this.headers, this.rows, this.charts, {this.hrOnly = false});
  final String title;
  final IconData icon;
  final String group;
  final List<String> headers;
  final List<List<Object?>> Function(ReportFilter) rows;
  final List<Widget> Function(List<List<Object?>>) charts;
  final bool hrOnly;
}

class ReportFilter {
  const ReportFilter(this.from, this.to);
  final String from, to;
  bool has(dynamic date) {
    final d = '${date ?? ''}';
    if (d.length < 10) return false;
    final day = d.substring(0, 10);
    return day.compareTo(from) >= 0 && day.compareTo(to) <= 0;
  }
}

Series countBy(List<List<Object?>> rows, int column) {
  final out = <String, double>{};
  for (final r in rows) {
    final k = '${r[column] ?? ''}'.isEmpty ? 'Not set' : '${r[column]}';
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

Series sumBy(List<List<Object?>> rows, int key, int value) {
  final out = <String, double>{};
  for (final r in rows) {
    final k = '${r[key] ?? ''}';
    out[k] = (out[k] ?? 0) + ((r[value] as num?)?.toDouble() ?? 0);
  }
  return out;
}

List<Json> get _active => session.list('employees').where((e) => e['active'] != false).toList();

/// Records limited to the employees this user is allowed to see.
List<Json> _mine(String key) {
  final ids = {for (final e in session.list('employees')) e['id'], session.employeeId};
  return session.list(key).where((r) => ids.contains(r['employee_id'])).toList();
}

String _company(Json e) =>
    '${session.list('companies').where((c) => c['id'] == e['company_id']).map((c) => c['name']).firstOrNull ?? ''}';

int? _daysLeft(dynamic date) {
  final d = DateTime.tryParse('${date ?? ''}');
  if (d == null) return null;
  final now = DateTime.now();
  return d.difference(DateTime(now.year, now.month, now.day)).inDays;
}

String _bucket(int days) => days < 0
    ? 'Expired'
    : days <= 30
    ? 'Within 30 days'
    : days <= 90
    ? 'Within 90 days'
    : 'Later';

double _n(dynamic v) => (v as num?)?.toDouble() ?? 0;
double _round(double v) => double.parse(v.toStringAsFixed(2));

String leaveState(String s) =>
    const {
      'confirm': 'To Approve',
      'validate1': 'Second Approval',
      'validate': 'Approved',
      'refuse': 'Refused',
      'cancel': 'Cancelled',
    }[s] ??
    label(s);

/// One chart per currency, so different currencies are never added together.
List<Widget> _perCurrency(List<List<Object?>> rows, int currency, String title, int key, int value) => [
  for (final c in {for (final r in rows) '${r[currency]}'})
    BarsChart('$title ($c)', sumBy(rows.where((r) => r[currency] == c).toList(), key, value)),
];

/// Allocation minus approved leave, per employee and leave type.
List<List<Object?>> leaveBalances() {
  final table = <(String, String), List<double>>{};
  List<double> at(Json r) => table.putIfAbsent(('${r['employee_name']}', '${r['leave_type_name']}'), () => [0, 0, 0]);
  for (final a in _mine('leave_allocations')) {
    at(a)[0] += _n(a['number_of_days']);
  }
  for (final l in _mine('leaves')) {
    final state = '${l['state']}';
    if (state == 'validate') at(l)[1] += _n(l['number_of_days']);
    if (state == 'confirm' || state == 'validate1') at(l)[2] += _n(l['number_of_days']);
  }
  return [
    for (final e in table.entries) [e.key.$1, e.key.$2, e.value[0], e.value[1], e.value[2], e.value[0] - e.value[1]],
  ];
}

List<List<Object?>> _expiry(String dateKey, List<Object?> Function(Json) head) {
  final out = <List<Object?>>[
    for (final e in _active)
      if (_daysLeft(e[dateKey]) case final d?) [...head(e), e[dateKey], d, _bucket(d)],
  ];
  return out..sort((a, b) => (a[a.length - 2] as int).compareTo(b[b.length - 2] as int));
}

final List<Report> reports = [
  Report(
    'Employee Directory',
    Icons.groups,
    'People',
    const ['Code', 'Name', 'Country', 'Company', 'Department', 'Job title', 'Nationality', 'Joined'],
    (f) => [
      for (final e in _active)
        [
          e['employee_code'],
          e['name'],
          e['country_code'],
          _company(e),
          e['department_name'],
          e['job_title'],
          e['nationality'],
          e['contract_start'],
        ],
    ],
    (r) => [DonutChart('By company', countBy(r, 3)), BarsChart('By department', countBy(r, 4))],
  ),
  Report(
    'National vs Expatriate',
    Icons.public,
    'People',
    const ['Name', 'Country', 'Nationality', 'Classification'],
    (f) => [
      for (final e in _active)
        [e['name'], e['country_code'], e['nationality'], e['is_national'] == true ? 'National' : 'Expatriate'],
    ],
    (r) => [DonutChart('National vs expatriate', countBy(r, 3)), BarsChart('Nationalities', countBy(r, 2))],
  ),
  Report(
    'Turnover & Exits',
    Icons.trending_down,
    'People',
    const ['Employee', 'Company', 'Resigned', 'Last working day', 'Years of service', 'State'],
    (f) => [
      for (final s in _mine('separations'))
        if (f.has(s['resignation_date']))
          [
            s['employee_name'],
            _company(session.list('employees').where((e) => e['id'] == s['employee_id']).firstOrNull ?? const {}),
            s['resignation_date'],
            s['last_working_day'],
            s['years_of_service'],
            s['state'],
          ],
    ],
    (r) => [
      DonutChart('Headcount and exits', {'Active': _active.length.toDouble(), 'Exits in period': r.length.toDouble()}),
      BarsChart('Exits by company', countBy(r, 1)),
    ],
    hrOnly: true,
  ),
  Report(
    'Contract Expiry',
    Icons.assignment_late,
    'Compliance',
    const ['Name', 'Country', 'Department', 'Contract end', 'Days left', 'Status'],
    (f) => _expiry('contract_end', (e) => [e['name'], e['country_code'], e['department_name']]),
    (r) => [DonutChart('Contracts by expiry', countBy(r, 5))],
  ),
  Report(
    'Visa & Permit Expiry',
    Icons.badge,
    'Compliance',
    const ['Name', 'Country', 'Visa / Iqama / Permit', 'Expires', 'Days left', 'Status'],
    (f) => _expiry('visa_expire', (e) => [e['name'], e['country_code'], e['visa_no']]),
    (r) => [DonutChart('Documents by expiry', countBy(r, 5))],
  ),
  Report(
    'Daily Attendance',
    Icons.today,
    'Attendance',
    const ['Date', 'Employee', 'Check in', 'Check out', 'Worked h', 'Break min', 'Mode'],
    (f) => [
      for (final a in _mine('attendances'))
        if (f.has(a['check_in']))
          [
            '${a['check_in']}'.substring(0, 10),
            a['employee_name'],
            '${a['check_in']}'.substring(10).trim(),
            a['check_out'],
            _n(a['worked_hours']),
            a['break_minutes'] ?? 0,
            a['in_mode'],
          ],
    ],
    (r) => [BarsChart('Worked hours by employee', sumBy(r, 1, 4)), DonutChart('Punch source', countBy(r, 6))],
  ),
  Report(
    'Monthly Attendance',
    Icons.calendar_month,
    'Attendance',
    const ['Month', 'Employee', 'Days present', 'Worked h', 'Overtime h', 'Break min'],
    (f) {
      final days = <(String, String), Set<String>>{};
      final totals = <(String, String), List<double>>{};
      for (final a in _mine('attendances')) {
        if (!f.has(a['check_in'])) continue;
        final at = '${a['check_in']}';
        final key = (at.substring(0, 7), '${a['employee_name']}');
        days.putIfAbsent(key, () => {}).add(at.substring(0, 10));
        final t = totals.putIfAbsent(key, () => [0, 0, 0]);
        t[0] += _n(a['worked_hours']);
        t[1] += _n(a['overtime_hours']);
        t[2] += _n(a['break_minutes']);
      }
      return [
        for (final e in totals.entries)
          [e.key.$1, e.key.$2, days[e.key]!.length, _round(e.value[0]), _round(e.value[1]), e.value[2].round()],
      ];
    },
    (r) => [BarsChart('Hours worked', sumBy(r, 1, 3)), BarsChart('Days present', sumBy(r, 1, 2))],
  ),
  Report(
    'Device Sync',
    Icons.fingerprint,
    'Attendance',
    const ['Device', 'IP address', 'Protocol', 'Branch', 'Status', 'Last sync', 'Punches'],
    (f) => [
      for (final d in session.list('devices'))
        [d['name'], d['ip_address'], d['protocol'], d['branch'], d['status'], d['last_sync'], d['total_punches'] ?? 0],
    ],
    (r) => [DonutChart('Device status', countBy(r, 4)), BarsChart('Punches by device', sumBy(r, 0, 6))],
    hrOnly: true,
  ),
  Report(
    'Leave Report',
    Icons.event_note,
    'Leave',
    const ['Employee', 'Country', 'Leave type', 'From', 'To', 'Days', 'State'],
    (f) => [
      for (final l in _mine('leaves'))
        if (f.has(l['date_from']))
          [
            l['employee_name'],
            l['country_code'],
            l['leave_type_name'],
            l['date_from'],
            l['date_to'],
            _n(l['number_of_days']),
            leaveState('${l['state']}'),
          ],
    ],
    (r) => [DonutChart('Requests by status', countBy(r, 6)), BarsChart('Days by leave type', sumBy(r, 2, 5))],
  ),
  Report(
    'Leave Balance',
    Icons.account_balance,
    'Leave',
    const ['Employee', 'Leave type', 'Allocated', 'Taken', 'Pending', 'Balance'],
    (f) => leaveBalances(),
    (r) => [BarsChart('Balance by employee', sumBy(r, 0, 5)), BarsChart('Days taken by type', sumBy(r, 1, 3))],
  ),
  Report(
    'Payslip Register',
    Icons.receipt_long,
    'Payroll',
    const ['Period', 'Employee', 'Country', 'Currency', 'Basic', 'Allowances', 'Statutory', 'Tax', 'Net'],
    (f) => [
      for (final p in _mine('payslips'))
        [
          p['period_label'],
          p['employee_name'],
          p['country_code'],
          p['currency'],
          _n(p['basic_wage']),
          _n(p['allowances']),
          _n(p['employee_statutory']),
          _n(p['tax_tds']),
          _n(p['net_salary']),
        ],
    ],
    (r) => _perCurrency(r, 3, 'Net pay', 1, 8),
  ),
  Report(
    'Employer Contributions',
    Icons.business_center,
    'Payroll',
    const ['Period', 'Employee', 'Country', 'Currency', 'Employer statutory'],
    (f) => [
      for (final p in _mine('payslips'))
        [p['period_label'], p['employee_name'], p['country_code'], p['currency'], _n(p['employer_statutory'])],
    ],
    (r) => _perCurrency(r, 3, 'Employer contribution', 1, 4),
  ),
  Report(
    'Expense Report',
    Icons.payments,
    'Expenses',
    const ['Date', 'Employee', 'Category', 'Description', 'Currency', 'Amount', 'State'],
    (f) => [
      for (final x in _mine('expenses'))
        if (f.has(x['date']))
          [
            x['date'],
            x['employee_name'],
            x['category'],
            x['name'],
            x['currency'],
            _n(x['total_amount']),
            label('${x['state']}'),
          ],
    ],
    (r) => [DonutChart('Claims by status', countBy(r, 6)), ..._perCurrency(r, 4, 'Amount by category', 2, 5)],
  ),
];

/// The server sends managers and admins no payslips, so those reports are hidden from them.
List<Report> visibleReports() {
  final role = session.role;
  return reports.where((r) {
    if (role == 'system_admin') return r.title == 'Device Sync';
    if (r.hrOnly) return role == 'hr_admin';
    if (role == 'employee' && r.title == 'Employer Contributions') return false;
    if (role == 'employee') return const ['Attendance', 'Leave', 'Payroll', 'Expenses'].contains(r.group);
    if (role == 'manager') return r.group != 'Payroll';
    return true;
  }).toList();
}

class ReportsScreen extends StatelessWidget {
  const ReportsScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final list = visibleReports();
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        for (final g in {for (final r in list) r.group}) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 12, 4, 4),
            child: Text(
              g.toUpperCase(),
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.4),
            ),
          ),
          for (final (i, r) in list.where((r) => r.group == g).indexed)
            FadeIn(
              index: i,
              child: Card(
                child: ListTile(
                  leading: CircleAvatar(child: Icon(r.icon, size: 20)),
                  title: Text(r.title, style: const TextStyle(fontWeight: FontWeight.w800)),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => push(context, ReportPage(r)),
                ),
              ),
            ),
        ],
      ],
    );
  }
}

class ReportPage extends StatefulWidget {
  const ReportPage(this.report, {super.key});
  final Report report;
  @override
  State<ReportPage> createState() => _ReportPageState();
}

class _ReportPageState extends State<ReportPage> {
  DateTimeRange range = DateTimeRange(
    start: DateTime(DateTime.now().year - 1),
    end: DateTime(DateTime.now().year + 1, 12, 31),
  );
  String q = '';

  String _day(DateTime d) => d.toIso8601String().substring(0, 10);

  Future<void> _export(String kind, List<List<Object?>> data) {
    final r = widget.report;
    return act(context, () async {
      final bytes = switch (kind) {
        'pdf' => await toPdf(r.title, r.headers, data),
        'xls' => toXls(r.headers, data),
        _ => toCsv(r.headers, data),
      };
      await session.saveAndOpen(bytes, '${r.title}_${today()}.$kind');
    }, refresh: false);
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.report;
    final all = r.rows(ReportFilter(_day(range.start), _day(range.end)));
    final data = q.isEmpty ? all : all.where((row) => row.any((v) => '$v'.toLowerCase().contains(q))).toList();
    return Scaffold(
      appBar: AppBar(
        title: Text(r.title),
        actions: [
          IconButton(
            tooltip: 'Date range',
            icon: const Icon(Icons.date_range),
            onPressed: () async {
              final picked = await showDateRangePicker(
                context: context,
                firstDate: DateTime(2000),
                lastDate: DateTime(2100),
                initialDateRange: range,
              );
              if (picked != null) setState(() => range = picked);
            },
          ),
          PopupMenuButton<String>(
            tooltip: 'Export',
            icon: const Icon(Icons.download),
            onSelected: (k) => _export(k, data),
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'pdf', child: Text('Export PDF')),
              PopupMenuItem(value: 'xls', child: Text('Export Excel')),
              PopupMenuItem(value: 'csv', child: Text('Export CSV')),
            ],
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          Text(
            '${_day(range.start)}  →  ${_day(range.end)}  •  '
            '${session.companyName}',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 8),
          TextField(
            decoration: const InputDecoration(hintText: 'Filter rows…', prefixIcon: Icon(Icons.search), isDense: true),
            onChanged: (v) => setState(() => q = v.toLowerCase()),
          ),
          const SizedBox(height: 6),
          if (data.isNotEmpty) ...r.charts(data),
          DataGrid(r.headers, data),
        ],
      ),
    );
  }
}
