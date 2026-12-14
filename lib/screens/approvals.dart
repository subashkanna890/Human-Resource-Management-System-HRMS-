import 'package:flutter/material.dart';

import '../api.dart';
import '../charts.dart';
import '../ui.dart';
import 'reports.dart';

const _moduleOf = {'leave': 'timeoff', 'attendance': 'attendance', 'expenses': 'expenses'};

bool canDecide(Json i) =>
    i['status'] == 'pending' &&
    session.can(_moduleOf[i['module']] ?? '', 'approve') &&
    (session.role == 'hr_admin' || i['employee_id'] != session.employeeId);

Future<void> decide(BuildContext context, Json i, String action) => openForm(
  context,
  '${label(action)}: ${i['employee_name']}',
  [
    F(
      'comments',
      title: action == 'reject' ? 'Reason for rejection' : 'Remarks',
      type: FieldType.multiline,
      required: action == 'reject',
    ),
  ],
  (v) => session.post('/approvals/${i['module']}/${i['record_id']}/action', {'action': action, ...v}),
  done: 'Request ${action == 'approve' ? 'approved' : 'rejected'}',
);

/// Every leave, attendance correction and expense request in one place, with history.
class ApprovalsScreen extends StatelessWidget {
  const ApprovalsScreen({super.key});

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
    key: ValueKey(session.data.hashCode),
    load: () async => session.inCompany(rows(await session.get('/approvals/my-inbox'))),
    builder: (context, items, reload) {
      Widget list(String status) => CardList(
        items: items.where((i) => status.isEmpty || i['status'] == status).toList(),
        onRefresh: reload,
        empty: 'Nothing here',
        card: (i) => RecordCard(
          title: '${i['employee_name']}',
          lines: ['${i['request_type']}', '${i['details']}', '${i['submission_date']} • ${i['previous_stage']}'],
          status: '${i['raw_state']}',
          onTap: () => push(context, RequestPage(i)),
          actions: [
            if (canDecide(i)) ...[
              Action_('Approve', () => decide(context, i, 'approve'), icon: Icons.check),
              Action_('Reject', () => decide(context, i, 'reject'), icon: Icons.close, danger: true),
            ],
          ],
        ),
      );
      final table = [
        for (final i in items)
          [
            i['employee_name'],
            i['request_type'],
            label('${i['module']}'),
            i['submission_date'],
            label('${i['status']}'),
          ],
      ];
      final pending = items.where((i) => i['status'] == 'pending').length;
      return Tabs([
        TabPage('Pending ($pending)', list('pending')),
        TabPage('Approved', list('approved')),
        TabPage('Rejected', list('rejected')),
        TabPage('All', list('')),
        TabPage(
          'Summary',
          ListView(
            padding: const EdgeInsets.all(12),
            children: [
              DonutChart('By status', countBy(table, 4)),
              BarsChart('By request type', countBy(table, 2)),
              DataGrid(const ['Employee', 'Request', 'Type', 'Submitted', 'Status'], table),
            ],
          ),
        ),
      ]);
    },
  );
}

/// One request with its workflow progress.
class RequestPage extends StatelessWidget {
  const RequestPage(this.item, {super.key});
  final Json item;

  @override
  Widget build(BuildContext context) {
    final flows = session.data['approval_workflows'] as Map? ?? {};
    final key = const {'leave': 'leave', 'attendance': 'attendance_correction', 'expenses': 'expense'}[item['module']];
    final steps = List<String>.from((flows[key] as Map?)?['steps'] ?? const ['Submitted', 'Decision']);
    final status = '${item['status']}';
    final halfway = item['raw_state'] == 'validate1' || item['raw_state'] == 'hr_pending';
    final done = status == 'approved' ? steps.length : (halfway ? 2 : 1);
    return Scaffold(
      appBar: AppBar(title: Text('${item['request_type']}')),
      body: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          Section(
            'Request',
            children: [
              KeyValues(item, keys: const ['employee_name', 'request_type', 'details', 'submission_date', 'status']),
            ],
          ),
          Section(
            'Workflow',
            children: [
              for (final (i, s) in steps.indexed)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  leading: Icon(
                    i < done
                        ? Icons.check_circle
                        : (status == 'rejected' && i == done ? Icons.cancel : Icons.radio_button_unchecked),
                    color: i < done ? Colors.green : (status == 'rejected' && i == done ? Colors.red : Colors.grey),
                  ),
                  title: Text(s),
                  subtitle: i == done && status == 'pending' ? const Text('Waiting here') : null,
                ),
            ],
          ),
        ],
      ),
    );
  }
}
