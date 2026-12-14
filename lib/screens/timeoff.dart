import 'package:flutter/material.dart';

import '../api.dart';
import '../charts.dart';
import '../ui.dart';
import 'reports.dart';

class TimeOffScreen extends StatelessWidget {
  const TimeOffScreen({super.key, this.page});
  final String? page; // picked in the side menu

  @override
  Widget build(BuildContext context) => pickPage(pages(context), page).body;

  Map<Object, String> _types() => {
    for (final t in session.list('leave_types')) '${t['name']}': '${t['name']} (${t['country_code']})',
  };

  List<TabPage> pages(BuildContext context) {
    final role = session.role;
    final hr = role == 'hr_admin';
    final visible = {for (final e in session.list('employees')) e['id']};
    final allocations = session.list('leave_allocations').where((a) => visible.contains(a['employee_id'])).toList();
    return [
      TabPage(
        'Requests',
        CardList(
          items: session.list('leaves'),
          addLabel: 'Apply leave',
          onAdd: session.can('timeoff', 'create') ? () => _apply(context) : null,
          card: (l) {
            final open = l['state'] == 'confirm' || l['state'] == 'validate1';
            final own = l['employee_id'] == session.employeeId;
            return RecordCard(
              title: '${l['employee_name']}',
              lines: [
                '${l['leave_type_name']} • ${show(l['number_of_days'])} day(s)',
                '${l['date_from']} → ${l['date_to']}',
                '${l['reason'] ?? ''}',
                '${l['manager_remark'] ?? ''}',
              ],
              status: '${l['state']}',
              actions: [
                if (open && session.can('timeoff', 'approve') && (hr || !own)) ...[
                  Action_(
                    'Approve',
                    () => _action(context, l, role == 'manager' ? 'validate1' : 'validate'),
                    icon: Icons.check,
                  ),
                  Action_('Refuse', () => _action(context, l, 'refuse'), icon: Icons.close, danger: true),
                ],
                if (open && own) Action_('Cancel', () => _action(context, l, 'cancel'), icon: Icons.undo, danger: true),
              ],
            );
          },
        ),
      ),
      TabPage(
        'Balance',
        ListView(
          padding: const EdgeInsets.all(12),
          children: [
            BarsChart('Balance by leave type (days)', sumBy(leaveBalances(), 1, 5)),
            DataGrid(const ['Employee', 'Leave type', 'Allocated', 'Taken', 'Pending', 'Balance'], leaveBalances()),
          ],
        ),
      ),
      if (session.role != 'employee')
        TabPage(
          'Allocations',
          CardList(
            items: allocations,
            onAdd: hr
                ? () => openForm(context, 'New Allocation', [
                    F.pick('employee_id', employeeChoices(), title: 'Employee', required: true),
                    F.pick('leave_type_name', _types(), title: 'Leave type', required: true),
                    F.num_('number_of_days', initial: 10, required: true),
                  ], (v) => session.post('/leave-allocations', v))
                : null,
            card: (a) => RecordCard(
              title: '${a['employee_name']}',
              lines: ['${a['leave_type_name']}', '${show(a['number_of_days'])} days'],
              status: '${a['state']}',
            ),
          ),
        ),
      TabPage(
        'Holidays',
        CardList(
          items: session.list('holidays'),
          onAdd: hr
              ? () => openForm(context, 'New Holiday', [
                  F('name', required: true),
                  F.date('date', required: true),
                  F.pick(
                    'country_code',
                    choices(['IN', 'OM', 'SA', 'AE']),
                    title: 'Country',
                    initial: 'IN',
                    required: true,
                  ),
                  F.flag('is_optional', title: 'Optional holiday'),
                ], (v) => session.post('/holidays', v))
              : null,
          card: (h) => RecordCard(
            title: '${h['name']}',
            lines: ['${h['date']} • ${h['country_code']}', if (h['is_optional'] == true) 'Optional'],
          ),
        ),
      ),
      if (session.role != 'employee')
        TabPage(
          'Leave Types',
          CardList(
            items: session.list('leave_types'),
            card: (t) => RecordCard(
              title: '${t['name']}',
              lines: [
                '${t['country_code']} • max ${show(t['max_leaves'])}',
                'Carry forward: ${show(t['carry_forward'])} • Encashable: ${show(t['encashable'])} • Unpaid: ${show(t['is_unpaid'])}',
              ],
            ),
          ),
        ),
    ];
  }

  void _apply(BuildContext context) => openForm(
    context,
    'Apply for Leave',
    [
      if (session.role != 'employee')
        F.pick('employee_id', employeeChoices(), title: 'Employee', initial: session.employeeId, required: true),
      F.pick('leave_type_name', _types(), title: 'Leave type', required: true),
      F.date('date_from', title: 'From', required: true),
      F.date('date_to', title: 'To', required: true),
      F.flag('half_day'),
      F.area('reason'),
    ],
    (v) {
      final days = DateTime.parse(v['date_to']).difference(DateTime.parse(v['date_from'])).inDays + 1;
      if (days < 1) throw ApiError('"To" date is before "From" date');
      return session.post('/leaves', {'employee_id': session.employeeId, ...v, 'number_of_days': days});
    },
    done: 'Leave request submitted',
  );

  Future<void> _action(BuildContext context, Json l, String action) async {
    await openForm(
      context,
      '${l['employee_name']}: ${l['leave_type_name']}',
      [F.area('remark')],
      (v) => session.patch('/leaves/${l['id']}/action', {'action': action, ...v}),
      done: 'Leave updated',
    );
  }
}
