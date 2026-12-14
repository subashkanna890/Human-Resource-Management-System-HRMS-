import 'dart:async';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';

import '../api.dart';
import '../charts.dart';
import '../theme.dart';
import '../ui.dart';
import '../widgets.dart';
import 'approvals.dart';
import 'birthdays.dart';
import 'reports.dart';

class DashboardScreen extends StatelessWidget {
  const DashboardScreen({super.key, required this.go});
  final void Function(String) go;

  @override
  Widget build(BuildContext context) {
    final k = Map<String, dynamic>.from(session.data['kpis'] ?? {});
    final employees = session.list('employees').where((e) => e['active'] != false).toList();
    final names = {for (final c in session.companies) c['id']: '${c['name']}'};
    final role = session.role;
    return RefreshIndicator(
      onRefresh: () => act(context, session.refresh, refresh: false),
      child: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          FadeIn(
            child: NavyBackdrop(
              radius: 14,
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      _greeting(DateTime.now().hour),
                      style: const TextStyle(color: gold, fontSize: 13, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      // The server adds the login ID in brackets, which nobody needs to see.
                      '${session.user['name']}'.replaceFirst(RegExp(r'\s*\(.*\)\s*$'), ''),
                      style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          BirthdayCard(birthdaysOn(DateTime.now(), session.list('employees'))),
          const FadeIn(index: 2, child: AttendanceCard()),
          const SizedBox(height: 8),
          if (role != 'system_admin')
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (role != 'employee') ...[
                  Stat('Total Employees', '${k['total_employees']}', Icons.people, onTap: () => go('employees')),
                  Stat('Present Today', '${k['present_today']}', Icons.how_to_reg, onTap: () => go('attendance')),
                ],
                Stat('Pending Leaves', '${k['pending_leaves']}', Icons.event_busy, onTap: () => go('timeoff')),
                Stat('Payslips', '${k['total_payslips']}', Icons.receipt, onTap: () => go('payroll')),
                if (session.modules.contains('recruitment'))
                  Stat('Applicants', '${k['open_applicants']}', Icons.work, onTap: () => go('recruitment')),
              ],
            )
          else
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                Stat('Companies', '${session.list('companies').length}', Icons.apartment, onTap: () => go('companies')),
                Stat('Users', '${session.list('users').length}', Icons.manage_accounts, onTap: () => go('settings')),
                Stat('Devices', '${session.list('devices').length}', Icons.fingerprint),
                Stat(
                  'Audit Events',
                  '${session.list('audit_logs').length}',
                  Icons.history,
                  onTap: () => go('settings'),
                ),
              ],
            ),
          if (role != 'system_admin') const ApprovalInbox(),
          if (role != 'employee' && role != 'system_admin' && employees.isNotEmpty) ...[
            DonutChart(
              'Workforce by company',
              countBy([
                for (final e in employees) [names[e['company_id']] ?? 'Not set'],
              ], 0),
            ),
            BarsChart(
              'Workforce by department',
              countBy([
                for (final e in employees) [e['department_name']],
              ], 0),
            ),
            DonutChart(
              'Attendance today',
              countBy([
                for (final e in employees) [_attendanceLabel(e)],
              ], 0),
            ),
          ],
          if (role == 'employee' && leaveBalances().isNotEmpty)
            BarsChart('My leave balance (days)', sumBy(leaveBalances(), 1, 5)),
          if (session.list('current_attendances').isNotEmpty)
            Section(
              'My Recent Attendance',
              children: _divided([for (final a in session.list('current_attendances').take(5)) _attendanceRow(a)]),
            ),
          if (session.list('holidays').isNotEmpty) Section('Public Holidays', children: _holidayRows()),
        ],
      ),
    );
  }
}

/// Check in / check out / break, like the web systray.
class AttendanceCard extends StatefulWidget {
  const AttendanceCard({super.key});
  @override
  State<AttendanceCard> createState() => _AttendanceCardState();
}

class _AttendanceCardState extends State<AttendanceCard> {
  Timer? _timer;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<String> _location() async {
    final settings = session.data['settings'];
    if (settings is Map && settings['device_location_tracking'] == false) return '';
    try {
      var p = await Geolocator.checkPermission();
      if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
      if (p != LocationPermission.always && p != LocationPermission.whileInUse) return '';
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 8)),
      );
      return '${pos.latitude.toStringAsFixed(6)}, ${pos.longitude.toStringAsFixed(6)}';
    } catch (_) {
      return '';
    }
  }

  Future<void> _punch([Json extra = const {}]) async {
    setState(() => _busy = true);
    final gps = await _location();
    if (!mounted) return;
    await act(
      context,
      () => session.post('/attendance/punch', {
        'employee_id': session.employeeId,
        'user_email': session.user['email'],
        'user_name': session.user['name'],
        'mode': 'mobile_app',
        'location_name': 'Mobile App',
        'gps_coords': gps,
        'browser_info': 'Flutter Android',
        ...extra,
      }),
      done: 'Attendance recorded',
    );
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _break() async {
    final cfg = session.data['break_settings'] as Map? ?? {};
    final options = rows(cfg['break_types']).where((b) => b['is_active'] != false).toList();
    final overrides = (cfg['employee_overrides'] as Map?)?['${session.employeeId}'] as Map?;
    final picked = await showModalBottomSheet<Json>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            for (final b in options)
              ListTile(
                leading: const Icon(Icons.free_breakfast_outlined),
                title: Text('${b['name']}'),
                subtitle: Text('${overrides?[b['code']] ?? b['duration_minutes']} minutes'),
                onTap: () => Navigator.pop(c, b),
              ),
          ],
        ),
      ),
    );
    if (picked != null)
      await _punch({'punch_type': 'break', 'break_code': picked['code'], 'break_name': picked['name']});
  }

  @override
  Widget build(BuildContext context) {
    final me = Map<String, dynamic>.from(session.data['current_employee'] ?? {});
    final state = '${me['attendance_state'] ?? 'out_of_working_hour'}';
    final settings = session.data['settings'];
    final breaks = settings is! Map || settings['break_management'] != false;
    var detail = 'You are checked out';
    if (state == 'present') detail = 'You are checked in';
    if (state == 'on_break') {
      final end = DateTime.tryParse('${me['break_expected_end_at']}');
      final left = end?.difference(DateTime.now().toUtc()).inMinutes;
      detail =
          '${me['active_break_name']}'
          '${left == null
              ? ''
              : left >= 0
              ? ' • about $left min left'
              : ' • over by ${-left} min'}';
    }
    return Section(
      'Attendance',
      children: [
        Row(
          children: [
            Expanded(child: Text(detail)),
            Chip_(state),
          ],
        ),
        const SizedBox(height: 10),
        if (_busy)
          const LinearProgressIndicator()
        else
          Wrap(
            spacing: 8,
            children: [
              if (state != 'present')
                FilledButton.icon(
                  onPressed: _punch,
                  icon: const Icon(Icons.login),
                  label: Text(state == 'on_break' ? 'Resume work' : 'Check in'),
                ),
              if (state == 'present') ...[
                FilledButton.icon(onPressed: _punch, icon: const Icon(Icons.logout), label: const Text('Check out')),
                if (breaks)
                  OutlinedButton.icon(
                    onPressed: _break,
                    icon: const Icon(Icons.coffee),
                    label: const Text('Take break'),
                  ),
              ],
            ],
          ),
      ],
    );
  }
}

/// Unified approvals across leave, attendance corrections and expenses.
class ApprovalInbox extends StatelessWidget {
  const ApprovalInbox({super.key});

  @override
  Widget build(BuildContext context) => _InboxLoader(key: ValueKey(session.data.hashCode));
}

class _InboxLoader extends StatelessWidget {
  const _InboxLoader({super.key});

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
    load: () async => session.inCompany(rows(await session.get('/approvals/my-inbox'))),
    builder: (context, items, reload) {
      final pending = items.where((i) => i['status'] == 'pending').toList();
      if (pending.isEmpty) return const SizedBox.shrink();
      return Section(
        'Pending Requests (${pending.length})',
        children: [
          for (final i in pending.take(15))
            RecordCard(
              title: '${i['employee_name']}',
              lines: ['${i['request_type']}', '${i['details']}', '${i['previous_stage']}'],
              status: '${i['raw_state']}',
              actions: [
                if (canDecide(i)) ...[
                  Action_('Approve', () => decide(context, i, 'approve'), icon: Icons.check),
                  Action_('Reject', () => decide(context, i, 'reject'), icon: Icons.close, danger: true),
                ],
              ],
            ),
        ],
      );
    },
  );
}

class NotificationsPage extends StatelessWidget {
  const NotificationsPage({super.key});
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: session,
    builder: (context, _) => Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          TextButton(
            onPressed: () => act(context, () => session.post('/notifications/read-all')),
            child: const Text('Mark all read'),
          ),
        ],
      ),
      body: CardList(
        items: session.list('notifications'),
        empty: 'No notifications',
        card: (n) => RecordCard(
          title: '${n['title']}',
          lines: ['${n['message']}', '${n['timestamp']}'],
          status: n['read'] == true ? null : 'new',
        ),
      ),
    ),
  );
}

String _attendanceLabel(Json e) =>
    e['attendance_state'] == 'out_of_working_hour' ? 'Checked out' : label('${e['attendance_state']}');

List<Widget> _divided(List<Widget> rows) => [
  for (final (i, row) in rows.indexed) ...[if (i > 0) const Divider(height: 1), row],
];

/// "2026-12-11 08:44:59" becomes "08:44"; a missing time becomes a dash.
String _time(dynamic stamp) {
  final at = DateTime.tryParse('${stamp ?? ''}');
  if (at == null) return '—';
  return '${'${at.hour}'.padLeft(2, '0')}:${'${at.minute}'.padLeft(2, '0')}';
}

Widget _attendanceRow(Json a) {
  final open = '${a['check_out'] ?? ''}'.isEmpty;
  final hours = (a['worked_hours'] as num?)?.toDouble() ?? 0;
  return _DateRow(
    date: DateTime.tryParse('${a['check_in']}'),
    title: '${_time(a['check_in'])}  –  ${_time(a['check_out'])}',
    subtitle: open ? 'In progress' : 'Completed',
    tag: '${hours.toStringAsFixed(1)} h',
  );
}

/// Upcoming holidays first, then past ones, faded.
List<Widget> _holidayRows() {
  final now = today();
  final all = [...session.list('holidays')]..sort((a, b) => '${a['date']}'.compareTo('${b['date']}'));
  final upcoming = all.where((h) => '${h['date']}'.compareTo(now) >= 0);
  final past = all.where((h) => '${h['date']}'.compareTo(now) < 0);
  return _divided([
    for (final h in [...upcoming, ...past])
      Opacity(
        // Fading only helps when there is an upcoming holiday to stand out.
        opacity: upcoming.isNotEmpty && '${h['date']}'.compareTo(now) < 0 ? .55 : 1,
        child: _DateRow(
          date: DateTime.tryParse('${h['date']}'),
          title: '${h['name']}'.replaceAll('(Optional)', '').trim(),
          subtitle: h['is_optional'] == true || '${h['name']}'.contains('(Optional)') ? 'Optional' : 'Public holiday',
          tag: '${h['country_code']}',
        ),
      ),
  ]);
}

/// A calendar tile, two lines of text and a small tag.
class _DateRow extends StatelessWidget {
  const _DateRow({required this.date, required this.title, required this.subtitle, required this.tag});
  final DateTime? date;
  final String title, subtitle, tag;

  static const _months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final day = date;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        children: [
          Container(
            width: 46,
            padding: const EdgeInsets.symmetric(vertical: 6),
            decoration: BoxDecoration(color: navyButton, borderRadius: BorderRadius.circular(8)),
            child: Column(
              children: [
                Text(
                  day == null ? '—' : '${day.day}',
                  style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w900, height: 1.1),
                ),
                Text(
                  day == null ? '' : _months[day.month - 1],
                  style: const TextStyle(color: gold, fontSize: 10, fontWeight: FontWeight.w800),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                const SizedBox(height: 2),
                Text(subtitle, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainerHighest,
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(tag, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
          ),
        ],
      ),
    );
  }
}

String _greeting(int hour) => hour < 12
    ? 'Good morning'
    : hour < 17
    ? 'Good afternoon'
    : 'Good evening';
