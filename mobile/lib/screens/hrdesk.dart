import 'dart:convert';

import 'package:flutter/material.dart';

import '../api.dart';
import '../files.dart';
import '../ui.dart';

/// Requests and loans, onboarding and documents, training, interviews and company set-up.
const hrDeskTitles = {
  'hr_requests': 'Requests & Loans',
  'hr_onboarding': 'Onboarding & Documents',
  'hr_training': 'Training',
  'hr_hiring': 'Interviews',
  'hr_setup': 'Company Set-up',
  'hr_settlement': 'Final Settlement',
};

const hrDeskIcons = {
  'hr_requests': Icons.request_page_outlined,
  'hr_onboarding': Icons.checklist_outlined,
  'hr_training': Icons.school_outlined,
  'hr_hiring': Icons.record_voice_over_outlined,
  'hr_setup': Icons.tune,
  'hr_settlement': Icons.handshake_outlined,
};

bool get _isHr => session.role == 'hr_admin' || session.role == 'system_admin';

/// The pages this role may open.
List<String> hrDeskModules() => [
  'hr_requests',
  'hr_onboarding',
  'hr_training',
  if (_isHr || session.role == 'manager') 'hr_hiring',
  if (_isHr) 'hr_settlement',
  if (_isHr) 'hr_setup',
];

Widget hrDeskScreen(String id) => switch (id) {
  'hr_onboarding' => const OnboardingScreen(),
  'hr_training' => const TrainingScreen(),
  'hr_hiring' => const InterviewScreen(),
  'hr_setup' => const SetupScreen(),
  'hr_settlement' => const SettlementScreen(),
  _ => const RequestsScreen(),
};

/// Set-up belongs to one company: the selected one, or the first.
int get _company =>
    session.company != 0 ? session.company : (session.companies.firstOrNull?['id'] as num?)?.toInt() ?? 0;

Map<Object, String> _people() => {
  for (final e in session.list('employees'))
    if (e['active'] != false) e['id'] as int: '${e['name']}',
};

Future<List<List<Json>>> _fetch(List<String> paths) async => [
  for (final r in await Future.wait([for (final p in paths) session.get(p, _query(p))])) rows(r),
];

Map<String, String>? _query(String path) =>
    const ['/branches', '/work-schedules', '/leave-policies', '/approval-flows'].contains(path)
    ? {'company_id': '$_company'}
    : null;

Future<void> _do(
  BuildContext context,
  Future<dynamic> Function() action,
  String done,
  Future<void> Function() reload,
) async {
  if (await act(context, action, done: done, refresh: false)) await reload();
}

// ---------------------------------------------------------------- requests and loans

class RequestsScreen extends StatelessWidget {
  const RequestsScreen({super.key});

  Future<void> _new(BuildContext context, Future<void> Function() reload) async {
    final kind = await push<String>(context, const _KindPage());
    if (kind == null || !context.mounted) return;
    final money = kind == 'loan' || kind == 'advance';
    await openForm(
      context,
      _KindPage.kinds[kind]!,
      [
        if (_isHr) F.pick('employee_id', _people(), title: 'Employee', required: true),
        if (kind == 'general') F('subject', required: true),
        if (money) F.num_('amount', required: true),
        if (money) F.num_('months', title: 'Repay over (months)', initial: 1, required: true),
        if (kind == 'compoff') F.date('work_date', title: 'Date you worked', required: true),
        if (kind == 'compoff') F.pick('amount', {1: 'One day', 0.5: 'Half day'}, title: 'Days', required: true),
        F.area('details'),
      ],
      (v) => session.post('/requests', {...v, 'kind': kind}),
      done: 'Request sent',
      refresh: false,
      button: 'Send request',
    );
    await reload();
  }

  @override
  Widget build(BuildContext context) => Loader<List<List<Json>>>(
    load: () async =>
        _fetch(['/requests', '/loans', if (session.employeeId != 0) '/leave-balances/${session.employeeId}']),
    builder: (context, data, reload) => Tabs([
      TabPage(
        'Requests',
        CardList(
          items: data[0],
          onRefresh: reload,
          addLabel: 'New request',
          onAdd: () => _new(context, reload),
          card: (r) {
            Future<void> decide(String action, String done) =>
                _do(context, () => session.post('/requests/${r['id']}/action', {'action': action}), done, reload);
            return RecordCard(
              title: '${r['employee_name']}',
              lines: [
                '${r['subject']}',
                if (r['kind'] == 'loan' || r['kind'] == 'advance')
                  '${money(r['amount'])} over ${show(r['months'])} month(s)',
                if (r['kind'] == 'compoff') '${show(r['amount'])} day for ${r['work_date']}',
                '${r['details'] ?? ''}',
                if ('${r['waiting_for']}'.isNotEmpty && r['waiting_for'] != null)
                  'Waiting for ${r['waiting_for'] == 'hr' ? 'HR' : 'manager'}',
              ],
              status: '${r['state']}',
              actions: [
                if (r['can_decide'] == true) ...[
                  Action_('Approve', () => decide('approve', 'Approved'), icon: Icons.check),
                  Action_('Refuse', () => decide('refuse', 'Refused'), icon: Icons.close, danger: true),
                ],
                if (r['can_cancel'] == true)
                  Action_('Cancel', () => decide('cancel', 'Cancelled'), icon: Icons.undo, danger: true),
              ],
            );
          },
        ),
      ),
      TabPage(
        'Loans',
        CardList(
          items: data[1],
          onRefresh: reload,
          empty: 'No loans or advances',
          card: (l) => RecordCard(
            title: '${l['employee_name']}',
            lines: [
              '${label('${l['kind']}')} of ${money(l['principal'])}',
              '${money(l['monthly'])} a month from salary',
              'Recovered ${money(l['recovered'])}',
            ],
            status: '${l['status']}',
            amount: money(l['outstanding']),
            amountLabel: 'Outstanding',
            actions: [
              if (_isHr && l['status'] != 'closed')
                Action_(
                  l['status'] == 'paused' ? 'Resume' : 'Pause',
                  () => _do(
                    context,
                    () => session.patch('/loans/${l['id']}', {'status': l['status'] == 'paused' ? 'active' : 'paused'}),
                    'Saved',
                    reload,
                  ),
                ),
            ],
          ),
        ),
      ),
      if (session.employeeId != 0)
        TabPage(
          'Leave balance',
          CardList(
            items: data[2],
            onRefresh: reload,
            card: (b) => RecordCard(
              title: '${b['leave_type']}',
              lines: ['Used ${show(b['used'])} of ${show(b['entitled'])} day(s)'],
              amount: show(b['left']),
              amountLabel: 'Days left',
            ),
          ),
        ),
    ]),
  );
}

class _KindPage extends StatelessWidget {
  const _KindPage();
  static const kinds = {
    'general': 'General request',
    'advance': 'Salary advance',
    'loan': 'Loan',
    'compoff': 'Comp-off for extra work',
  };
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('What do you need?')),
    body: ListView(
      padding: const EdgeInsets.all(12),
      children: [for (final e in kinds.entries) RecordCard(title: e.value, onTap: () => Navigator.pop(context, e.key))],
    ),
  );
}

// ---------------------------------------------------------------- onboarding and documents

class OnboardingScreen extends StatelessWidget {
  const OnboardingScreen({super.key});

  Future<void> _upload(BuildContext context, Future<void> Function() reload) async {
    ({String name, String content})? file;
    if (!await act(context, () async => file = await pickDocument(), refresh: false)) return;
    if (file == null || !context.mounted) return;
    await openForm(
      context,
      'Upload ${file!.name}',
      [
        if (_isHr) F.pick('employee_id', _people(), title: 'Employee', required: true),
        F('title', required: true, hint: 'Passport, visa, certificate…'),
        F.day('expiry', title: 'Expires on'),
      ],
      (v) => session.post('/documents', {
        'employee_id': v['employee_id'] ?? session.employeeId,
        'title': v['title'],
        'expiry': v['expiry'] ?? '',
        'filename': file!.name,
        'content': file!.content,
      }),
      done: 'Uploaded',
      refresh: false,
      button: 'Upload',
    );
    await reload();
  }

  @override
  Widget build(BuildContext context) => Loader<List<List<Json>>>(
    load: () => _fetch(['/onboarding', '/documents', '/expiring']),
    builder: (context, data, reload) => Tabs([
      TabPage(
        'Checklist',
        CardList(
          items: data[0],
          onRefresh: reload,
          empty: 'No onboarding tasks',
          card: (t) {
            final mine = t['owner'] == 'employee' && t['employee_id'] == session.employeeId;
            return Card(
              child: CheckboxListTile(
                title: Text('${t['title']}'),
                subtitle: Text('${t['employee_name']} • by ${t['owner'] == 'hr' ? 'HR' : 'employee'}'),
                value: t['done'] == true,
                onChanged: _isHr || mine
                    ? (_) => _do(context, () => session.patch('/onboarding/${t['id']}/toggle'), 'Saved', reload)
                    : null,
              ),
            );
          },
        ),
      ),
      TabPage(
        'Expiring',
        CardList(
          items: data[2],
          onRefresh: reload,
          empty: 'Nothing expires in the next 60 days',
          card: (d) => RecordCard(
            title: '${d['title']}',
            lines: ['${d['employee_name']}', 'Expiry ${d['expiry']}'],
            status: (d['days_left'] as num) < 0 ? 'expired' : '${d['days_left']} days left',
          ),
        ),
      ),
      TabPage(
        'Documents',
        CardList(
          items: data[1],
          onRefresh: reload,
          empty: 'No documents',
          addLabel: 'Upload',
          onAdd: () => _upload(context, reload),
          card: (d) => RecordCard(
            title: '${d['title']}',
            lines: [
              '${_people()[d['employee_id']] ?? ''}',
              '${d['filename']}',
              if ('${d['expiry'] ?? ''}'.isNotEmpty) 'Expires ${d['expiry']}',
            ],
            actions: [
              Action_(
                'Open',
                () => act(context, () async {
                  final full = await session.get('/documents/${d['id']}') as Json;
                  await session.saveAndOpen(base64Decode('${full['content']}'), '${full['filename']}');
                }, refresh: false),
                icon: Icons.visibility_outlined,
              ),
              if (_isHr)
                Action_(
                  'Delete',
                  () async {
                    if (await confirm(context, 'Delete this document?') && context.mounted) {
                      await _do(context, () => session.delete('/documents/${d['id']}'), 'Deleted', reload);
                    }
                  },
                  icon: Icons.delete_outline,
                  danger: true,
                ),
            ],
          ),
        ),
      ),
    ]),
  );
}

// ---------------------------------------------------------------- training

class TrainingScreen extends StatelessWidget {
  const TrainingScreen({super.key});

  @override
  Widget build(BuildContext context) => Loader<List<List<Json>>>(
    load: () => _fetch(['/enrolments', '/training-sessions', '/courses']),
    builder: (context, data, reload) => Tabs([
      TabPage(
        'My training',
        CardList(
          items: data[0],
          onRefresh: reload,
          empty: 'No training assigned',
          card: (r) {
            final course = data[2].where((c) => c['id'] == r['course_id']).firstOrNull;
            return RecordCard(
              title: '${r['course_title']}',
              lines: [
                '${r['employee_name']}',
                if (r['status'] != 'assigned') 'Score ${show(r['score'])}% on ${r['taken_on']}',
              ],
              status: '${r['status']}',
              actions: [
                if (r['can_take'] == true && course != null)
                  Action_('Take test', () async {
                    await push(context, TestPage(course, r['id'] as int));
                    await reload();
                  }, icon: Icons.quiz_outlined),
                if (_isHr && r['status'] != 'assigned')
                  Action_(
                    'Allow retake',
                    () => _do(context, () => session.post('/enrolments/${r['id']}/reset'), 'Saved', reload),
                    icon: Icons.replay,
                  ),
              ],
            );
          },
        ),
      ),
      TabPage(
        'Sessions',
        CardList(
          items: data[1],
          onRefresh: reload,
          empty: 'No sessions planned',
          addLabel: 'Plan session',
          onAdd: !_isHr
              ? null
              : () async {
                  await openForm(
                    context,
                    'Plan a session',
                    [
                      F.pick(
                        'course_id',
                        {for (final c in data[2]) c['id'] as int: '${c['title']}'},
                        title: 'Course',
                        required: true,
                      ),
                      F.date('date', required: true),
                      F('time', initial: '10:00', required: true, hint: 'HH:MM'),
                      F('trainer'),
                      F('location'),
                    ],
                    (v) => session.post('/training-sessions', {...v, 'starts_at': '${v['date']}T${v['time']}'}),
                    refresh: false,
                  );
                  await reload();
                },
          card: (s) => RecordCard(
            title: '${s['course_title']}',
            lines: ['${s['starts_at']}'.replaceFirst('T', ' '), '${s['trainer']}', '${s['location']}'],
          ),
        ),
      ),
      if (_isHr)
        TabPage(
          'Courses',
          CardList(
            items: data[2],
            onRefresh: reload,
            empty: 'No courses yet',
            addLabel: 'New course',
            onAdd: () async {
              await push(context, const CoursePage());
              await reload();
            },
            card: (c) => RecordCard(
              title: '${c['title']}',
              lines: ['${(c['questions'] as List).length} question(s), pass mark ${c['pass_mark']}%'],
              actions: [
                Action_('Assign', () async {
                  await openForm(
                    context,
                    'Assign ${c['title']}',
                    [F.pick('employee_id', _people(), title: 'Employee', required: true)],
                    (v) => session.post('/enrolments', {
                      'course_id': c['id'],
                      'employee_ids': [v['employee_id']],
                    }),
                    done: 'Course assigned',
                    refresh: false,
                    button: 'Assign',
                  );
                  await reload();
                }, icon: Icons.person_add_alt),
              ],
            ),
          ),
        ),
    ]),
  );
}

class TestPage extends StatefulWidget {
  const TestPage(this.course, this.enrolment, {super.key});
  final Json course;
  final int enrolment;
  @override
  State<TestPage> createState() => _TestPageState();
}

class _TestPageState extends State<TestPage> {
  late final questions = rows(widget.course['questions']);
  late final answers = List<int?>.filled(questions.length, null);
  bool _busy = false;

  Future<void> _submit() async {
    setState(() => _busy = true);
    final ok = await act(
      context,
      () => session.post('/enrolments/${widget.enrolment}/submit', {'answers': answers}),
      done: 'Test submitted',
      refresh: false,
    );
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text('${widget.course['title']}')),
    body: ListView(
      padding: const EdgeInsets.all(12),
      children: [
        for (final (i, q) in questions.indexed)
          Section(
            '${i + 1}. ${q['q']}',
            children: [
              RadioGroup<int>(
                groupValue: answers[i],
                onChanged: (v) => setState(() => answers[i] = v),
                child: Column(
                  children: [
                    for (final (j, o) in (q['options'] as List).indexed)
                      RadioListTile<int>(contentPadding: EdgeInsets.zero, title: Text('$o'), value: j),
                  ],
                ),
              ),
            ],
          ),
        FilledButton(onPressed: _busy || answers.contains(null) ? null : _submit, child: const Text('Submit answers')),
      ],
    ),
  );
}

// ---------------------------------------------------------------- interviews

class InterviewScreen extends StatelessWidget {
  const InterviewScreen({super.key});

  Future<void> _edit(BuildContext context, Future<void> Function() reload, [Json? row]) async {
    final starts = '${row?['starts_at'] ?? ''}';
    await openForm(
      context,
      row == null ? 'Schedule interview' : 'Update interview',
      [
        F.pick(
          'applicant_id',
          {for (final a in session.list('applicants')) a['id'] as int: '${a['partner_name']} - ${a['job_name']}'},
          title: 'Applicant',
          initial: row?['applicant_id'],
          required: true,
        ),
        F.date('date', initial: starts.length >= 10 ? starts.substring(0, 10) : null, required: true),
        F('time', initial: starts.length >= 16 ? starts.substring(11, 16) : '10:00', required: true, hint: 'HH:MM'),
        F('interviewer', initial: row?['interviewer']),
        F.pick(
          'mode',
          {'in_person': 'In person', 'video': 'Video call', 'phone': 'Phone'},
          initial: row?['mode'] ?? 'in_person',
          required: true,
        ),
        F('location', title: 'Room or meeting link', initial: row?['location']),
        if (row != null) ...[
          F.pick(
            'status',
            {'scheduled': 'Scheduled', 'done': 'Done', 'cancelled': 'Cancelled', 'no_show': 'Did not attend'},
            initial: row['status'],
            required: true,
          ),
          F.num_('rating', title: 'Rating (0 to 5)', initial: row['rating']),
          F.area('feedback', initial: row['feedback']),
        ],
      ],
      (v) {
        final body = {...v, 'starts_at': '${v['date']}T${v['time']}'};
        return row == null ? session.post('/interviews', body) : session.put('/interviews/${row['id']}', body);
      },
      refresh: false,
    );
    await reload();
  }

  @override
  Widget build(BuildContext context) => Loader<List<List<Json>>>(
    load: () => _fetch(['/interviews']),
    builder: (context, data, reload) => CardList(
      items: data[0],
      onRefresh: reload,
      empty: 'No interviews scheduled',
      addLabel: 'Schedule',
      onAdd: () => _edit(context, reload),
      card: (r) => RecordCard(
        title: '${r['applicant_name']}',
        lines: [
          '${r['starts_at']}'.replaceFirst('T', ' '),
          '${r['interviewer']}',
          '${r['location']}',
          '${r['feedback']}',
        ],
        status: '${r['status']}',
        actions: [Action_('Update', () => _edit(context, reload, r), icon: Icons.edit_outlined)],
      ),
    ),
  );
}

// ---------------------------------------------------------------- company set-up

class SetupScreen extends StatelessWidget {
  const SetupScreen({super.key});

  static const _chains = {'manager,hr': 'Manager, then HR', 'manager': 'Manager only', 'hr': 'HR only'};
  static const _kinds = {
    'leave': 'Leave',
    'general': 'General requests',
    'advance': 'Salary advance',
    'loan': 'Loan',
    'compoff': 'Comp-off',
  };

  Future<void> _add(
    BuildContext context,
    Future<void> Function() reload,
    String title,
    List<F> fields,
    String path,
  ) async {
    await openForm(context, title, fields, (v) => session.post(path, {...v, 'company_id': _company}), refresh: false);
    await reload();
  }

  Action_ _delete(BuildContext context, String path, Future<void> Function() reload) => Action_(
    'Delete',
    () async {
      if (await confirm(context, 'Delete this?') && context.mounted) {
        await _do(context, () => session.delete(path), 'Deleted', reload);
      }
    },
    icon: Icons.delete_outline,
    danger: true,
  );

  @override
  Widget build(BuildContext context) => Loader<List<List<Json>>>(
    load: () => _fetch(['/approval-flows', '/leave-policies', '/branches', '/work-schedules']),
    builder: (context, data, reload) => Tabs([
      TabPage(
        'Approvals',
        CardList(
          items: data[0],
          onRefresh: reload,
          card: (f) {
            final chain = (f['steps'] as List).join(',');
            return RecordCard(
              title: _kinds[f['kind']] ?? '${f['kind']}',
              lines: [_chains[chain] ?? chain],
              onTap: () async {
                await openForm(
                  context,
                  'Who approves ${_kinds[f['kind']]}',
                  [F.pick('chain', _chains, title: 'Approval chain', initial: chain, required: true)],
                  (v) => session.put('/approval-flows', {
                    'company_id': _company,
                    'kind': f['kind'],
                    'steps': '${v['chain']}'.split(','),
                  }),
                  refresh: false,
                );
                await reload();
              },
            );
          },
        ),
      ),
      TabPage(
        'Leave policy',
        CardList(
          items: data[1],
          onRefresh: reload,
          addLabel: 'Add policy',
          onAdd: () => _add(context, reload, 'Add leave policy', [
            F.pick(
              'leave_type_name',
              {for (final p in data[1]) '${p['leave_type_name']}': '${p['leave_type_name']}'},
              title: 'Leave type',
              required: true,
            ),
            F.pick(
              'scope',
              {'group': 'A department', 'employee': 'One employee', 'company': 'Everyone'},
              title: 'For',
              initial: 'group',
              required: true,
            ),
            F('group_name', title: 'Department (when for a department)'),
            F.pick('employee_id', _people(), title: 'Employee (when for one employee)'),
            F.num_('days', title: 'Days a year', required: true),
          ], '/leave-policies'),
          card: (p) => RecordCard(
            title: '${p['leave_type_name']}',
            lines: [
              p['scope'] == 'company'
                  ? 'Everyone'
                  : p['scope'] == 'group'
                  ? '${p['group_name']} department'
                  : '${_people()[p['employee_id']] ?? 'One employee'}',
              '${show(p['days'])} day(s) a year',
            ],
            status: p['enabled'] == true ? 'active' : 'off',
            actions: [
              Action_('Edit', () async {
                await openForm(
                  context,
                  '${p['leave_type_name']}',
                  [
                    F.num_('days', title: 'Days a year', initial: p['days'], required: true),
                    F.flag('enabled', title: 'In use', initial: p['enabled'] == true),
                  ],
                  (v) => session.put('/leave-policies/${p['id']}', {...p, ...v}),
                  refresh: false,
                );
                await reload();
              }, icon: Icons.edit_outlined),
              if (p['scope'] != 'company') _delete(context, '/leave-policies/${p['id']}', reload),
            ],
          ),
        ),
      ),
      TabPage(
        'Branches',
        CardList(
          items: data[2],
          onRefresh: reload,
          addLabel: 'Add branch',
          onAdd: () =>
              _add(context, reload, 'Add branch', [F('name', required: true), F('city'), F('address')], '/branches'),
          card: (b) => RecordCard(
            title: '${b['name']}',
            lines: ['${b['city']}', '${b['address']}'],
            actions: [_delete(context, '/branches/${b['id']}', reload)],
          ),
        ),
      ),
      TabPage(
        'Work week',
        CardList(
          items: data[3],
          onRefresh: reload,
          addLabel: 'Add schedule',
          onAdd: () => _add(context, reload, 'Add work schedule', [
            F('name', required: true),
            F('work_days', title: 'Working days (1 = Monday, 7 = Sunday)', initial: '1,2,3,4,5', required: true),
            F('start_time', title: 'Starts', initial: '09:00', required: true),
            F('end_time', title: 'Ends', initial: '18:00', required: true),
            F.num_('break_minutes', title: 'Break (minutes)', initial: 60),
            F.flag('is_default', title: 'Use as default'),
          ], '/work-schedules'),
          card: (s) => RecordCard(
            title: '${s['name']}',
            lines: [
              '${s['work_days']}'
                  .split(',')
                  .map((d) => const ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][int.parse(d) - 1])
                  .join(', '),
              '${s['start_time']} to ${s['end_time']}',
            ],
            status: s['is_default'] == true ? 'active' : null,
            actions: [_delete(context, '/work-schedules/${s['id']}', reload)],
          ),
        ),
      ),
    ]),
  );
}

// ---------------------------------------------------------------- new course

class CoursePage extends StatefulWidget {
  const CoursePage({super.key});
  @override
  State<CoursePage> createState() => _CoursePageState();
}

class _CoursePageState extends State<CoursePage> {
  final _title = TextEditingController();
  final _pass = TextEditingController(text: '60');
  final _questions = <Json>[];

  @override
  void dispose() {
    _title.dispose();
    _pass.dispose();
    super.dispose();
  }

  Future<void> _addQuestion() async {
    await openForm(
      context,
      'Add question',
      [
        F('q', title: 'Question', required: true),
        F('a', title: 'Answer 1', required: true),
        F('b', title: 'Answer 2', required: true),
        F('c', title: 'Answer 3'),
        F('d', title: 'Answer 4'),
        F.pick(
          'answer',
          {0: 'Answer 1', 1: 'Answer 2', 2: 'Answer 3', 3: 'Answer 4'},
          title: 'Right answer',
          required: true,
        ),
      ],
      (v) async {
        final options = [
          for (final k in ['a', 'b', 'c', 'd'])
            if ('${v[k]}'.isNotEmpty) '${v[k]}',
        ];
        if ((v['answer'] as int) >= options.length) throw ApiError('The right answer is empty');
        setState(() => _questions.add({'q': v['q'], 'options': options, 'answer': v['answer']}));
      },
      done: 'Question added',
      refresh: false,
      button: 'Add',
    );
  }

  Future<void> _save() async {
    if (_title.text.trim().isEmpty) return toast(context, 'Enter the course title', error: true);
    final nav = Navigator.of(context);
    final ok = await act(
      context,
      () => session.post('/courses', {
        'company_id': _company,
        'title': _title.text.trim(),
        'pass_mark': int.tryParse(_pass.text) ?? 60,
        'questions': _questions,
      }),
      done: 'Course created',
      refresh: false,
    );
    if (ok) nav.pop();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('New course')),
    body: ListView(
      padding: const EdgeInsets.all(12),
      children: [
        TextField(
          controller: _title,
          decoration: const InputDecoration(labelText: 'Course title *'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _pass,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Pass mark (%)'),
        ),
        const SizedBox(height: 10),
        for (final (i, q) in _questions.indexed)
          RecordCard(
            title: '${i + 1}. ${q['q']}',
            actions: [Action_('Remove', () => setState(() => _questions.removeAt(i)), icon: Icons.close, danger: true)],
          ),
        OutlinedButton.icon(onPressed: _addQuestion, icon: const Icon(Icons.add), label: const Text('Add question')),
        const SizedBox(height: 10),
        FilledButton(onPressed: _save, child: const Text('Create course')),
      ],
    ),
  );
}

// ---------------------------------------------------------------- final settlement

class SettlementScreen extends StatefulWidget {
  const SettlementScreen({super.key});
  @override
  State<SettlementScreen> createState() => _SettlementScreenState();
}

class _SettlementScreenState extends State<SettlementScreen> {
  Json? _figures;

  Future<void> _workOut() => openForm(
    context,
    'Final settlement',
    [
      F.pick('employee_id', _people(), title: 'Employee', required: true),
      F.date('resignation_date', title: 'Resigned on', required: true),
      F.date('last_working_day', title: 'Last working day', required: true),
    ],
    (v) async {
      final r = await session.get('/separations/preview', {
        'employee_id': '${v['employee_id']}',
        'last_working_day': '${v['last_working_day']}',
      }) as Json;
      if (mounted) setState(() => _figures = {...v, ...r, 'name': _people()[v['employee_id']]});
    },
    done: 'Worked out',
    refresh: false,
    button: 'Work out',
  );

  Future<void> _create() async {
    final f = _figures!;
    final ok = await act(
      context,
      () => session.post('/separations', {
        for (final k in [
          'employee_id',
          'resignation_date',
          'last_working_day',
          'years_of_service',
          'leave_encashment',
          'loan_deduction',
        ])
          k: f[k],
      }),
      done: 'Settlement case created',
    );
    if (ok && mounted) setState(() => _figures = null);
  }

  @override
  Widget build(BuildContext context) {
    final f = _figures;
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        FilledButton.icon(
          onPressed: _workOut,
          icon: const Icon(Icons.calculate_outlined),
          label: const Text('Work out a settlement'),
        ),
        if (f != null) ...[
          RecordCard(
            title: '${f['name']}',
            lines: [
              '${show(f['years_of_service'])} years of service',
              'Gratuity ${money(f['gratuity'])}',
              'Unused leave (${show(f['unused_leave_days'])} days) ${money(f['leave_encashment'])}',
              'Less loans ${money(f['loan_deduction'])}',
              'Have the figures checked before paying.',
            ],
            amount: money(f['final_settlement']),
            amountLabel: 'Final settlement',
          ),
          FilledButton(onPressed: _create, child: const Text('Create settlement case')),
        ],
      ],
    );
  }
}
