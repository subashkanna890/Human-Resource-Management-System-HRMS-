import 'package:flutter/material.dart';

import '../api.dart';
import '../ui.dart';
import 'dashboard.dart';

class AttendanceScreen extends StatelessWidget {
  const AttendanceScreen({super.key, this.page});
  final String? page; // picked in the side menu

  @override
  Widget build(BuildContext context) => pickPage(pages(context), page).body;

  List<TabPage> pages(BuildContext context) {
    final approve = session.can('attendance', 'approve');
    final settings = Map<String, dynamic>.from(session.data['settings'] ?? {});
    final selfEdit = settings['self_attendance_edit'] != false;
    final hr = session.role == 'hr_admin';
    return [
      TabPage(
        'Records',
        CardList(
          items: session.list('attendances'),
          header: const [AttendanceCard()],
          card: (a) => RecordCard(
            title: '${a['employee_name']}',
            lines: [
              'In: ${a['check_in']}',
              'Out: ${show(a['check_out'])}',
              '${show(a['worked_hours'])} h worked • ${a['break_minutes'] ?? 0} min break • ${a['in_mode']}',
              '${a['location_name']} ${a['gps_coords'] ?? ''}',
              if ('${a['break_type_name'] ?? ''}'.isNotEmpty) '${a['break_type_name']}',
            ],
            status: a['validated'] == true ? 'validate' : null,
            onTap: () => push(context, DetailPage('Attendance', a)),
            actions: [
              if (a['validated'] != true && (hr || (selfEdit && a['employee_id'] == session.employeeId)))
                Action_(
                  'Edit',
                  () => openForm(context, 'Edit Attendance', [
                    F('check_in', initial: a['check_in'], hint: 'YYYY-MM-DD HH:MM:SS'),
                    F('check_out', initial: a['check_out'], hint: 'YYYY-MM-DD HH:MM:SS'),
                    F.num_('break_minutes', initial: a['break_minutes']),
                    F('location_name', initial: a['location_name']),
                  ], (v) => session.put('/attendance/${a['id']}', v)),
                  icon: Icons.edit,
                ),
            ],
          ),
        ),
      ),
      TabPage(
        'Corrections',
        CardList(
          items: session.list('attendance_corrections'),
          addLabel: 'Request',
          onAdd: session.can('attendance', 'create')
              ? () => openForm(
                  context,
                  'Attendance Correction',
                  [
                    if (session.role != 'employee')
                      F.pick(
                        'employee_id',
                        employeeChoices(),
                        title: 'Employee',
                        initial: session.employeeId,
                        required: true,
                      ),
                    F.date('date'),
                    F('requested_check_in', initial: '09:00'),
                    F('requested_check_out', initial: '18:00'),
                    F.area('reason'),
                  ],
                  (v) => session.post('/attendance-corrections', {'employee_id': session.employeeId, ...v}),
                  done: 'Request submitted',
                )
              : null,
          card: (c) => RecordCard(
            title: '${c['employee_name']}',
            lines: ['${c['date']}: ${c['requested_check_in']} – ${c['requested_check_out']}', '${c['reason']}'],
            status: '${c['state']}',
            actions: [
              if (approve && '${c['state']}'.endsWith('pending') && (hr || c['employee_id'] != session.employeeId)) ...[
                Action_('Approve', () => _correction(context, c, 'approve'), icon: Icons.check),
                Action_('Reject', () => _correction(context, c, 'reject'), icon: Icons.close, danger: true),
              ],
            ],
          ),
        ),
      ),
      if (session.role != 'employee')
        TabPage(
          'Biometric Devices',
          CardList(
            items: session.list('devices'),
            onAdd: hr
                ? () => openForm(context, 'New Device', [
                    F('name', required: true),
                    F('ip_address', title: 'IP address', required: true),
                    F.pick(
                      'protocol',
                      {
                        for (final p in ['ZKTeco TCP/IP', 'Suprema BioStar 2', 'Hikvision ISAPI', 'Matrix COSEC']) p: p,
                      },
                      initial: 'ZKTeco TCP/IP',
                      required: true,
                    ),
                    F('branch', initial: 'Head Office'),
                  ], (v) => session.post('/devices', v))
                : null,
            card: (d) => RecordCard(
              title: '${d['name']}',
              lines: [
                '${d['ip_address']} • ${d['protocol']}',
                '${d['branch']}',
                'Last sync: ${show(d['last_sync'])} • ${d['total_punches']} punches',
              ],
              status: '${d['status']}',
              actions: [
                if (hr)
                  Action_(
                    'Sync',
                    () => act(context, () => session.post('/devices/${d['id']}/sync'), done: 'Device synced'),
                    icon: Icons.sync,
                  ),
              ],
            ),
          ),
        ),
      if (session.role != 'employee' && session.can('break_settings', 'view'))
        TabPage('Break Settings', const BreakSettings()),
    ];
  }

  Future<void> _correction(BuildContext context, Json c, String action) => act(
    context,
    () => session.patch('/attendance-corrections/${c['id']}/action', {'action': action}),
    done: 'Updated',
  );
}

/// Break options and per-employee minute overrides. Only managers can change them.
class BreakSettings extends StatelessWidget {
  const BreakSettings({super.key});

  List<F> _fields(Json? b) => [
    F('name', initial: b?['name'], required: true),
    if (b == null) F('code', hint: 'Leave empty to generate'),
    F.num_('duration_minutes', initial: b?['duration_minutes'] ?? 15, required: true),
    F('description', initial: b?['description']),
    F.pick(
      'color',
      choices(['amber', 'blue', 'slate', 'green', 'red']),
      initial: b?['color'] ?? 'amber',
      required: true,
    ),
    F.flag('is_active', title: 'Active', initial: b?['is_active'] != false),
  ];

  @override
  Widget build(BuildContext context) {
    final cfg = session.data['break_settings'] as Map? ?? {};
    final manager = session.role == 'manager';
    final breaks = rows(cfg['break_types']);
    final overrides = cfg['employee_overrides'] as Map? ?? {};
    return CardList(
      items: breaks,
      onAdd: manager
          ? () => openForm(
              context,
              'New Break Option',
              _fields(null),
              (v) => session.post('/employee-break-settings/breaks', v),
            )
          : null,
      header: [
        if (!manager)
          const Padding(padding: EdgeInsets.all(8), child: Text('Only managers can create or edit break settings.')),
        if (manager)
          OutlinedButton.icon(
            icon: const Icon(Icons.person_add_alt),
            label: const Text('Employee-specific break minutes'),
            onPressed: () async {
              int? emp;
              await openForm(
                context,
                'Choose Employee',
                [F.pick('employee_id', employeeChoices(), title: 'Employee', required: true)],
                (v) async => emp = v['employee_id'] as int,
                done: 'Selected',
                refresh: false,
              );
              if (emp == null || !context.mounted) return;
              final cur = overrides['$emp'] as Map? ?? {};
              await openForm(context, 'Override Minutes', [
                for (final b in breaks)
                  F.num_(
                    '${b['code']}',
                    title: '${b['name']} (default ${b['duration_minutes']})',
                    initial: cur[b['code']],
                  ),
              ], (v) => session.put('/employee-break-settings/employee-overrides/$emp', {'overrides': v}));
            },
          ),
      ],
      card: (b) => RecordCard(
        title: '${b['name']}',
        lines: ['${b['duration_minutes']} minutes • ${b['code']}', '${b['description'] ?? ''}'],
        status: b['is_active'] == false ? 'archived' : 'active',
        actions: [
          if (manager) ...[
            Action_(
              'Edit',
              () => openForm(
                context,
                'Edit Break',
                _fields(b),
                (v) => session.put('/employee-break-settings/breaks/${b['id']}', v),
              ),
              icon: Icons.edit,
            ),
            Action_(
              'Delete',
              () async {
                if (await confirm(context, 'Delete ${b['name']}?') && context.mounted) {
                  await act(
                    context,
                    () => session.delete('/employee-break-settings/breaks/${b['id']}'),
                    done: 'Deleted',
                  );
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
}
