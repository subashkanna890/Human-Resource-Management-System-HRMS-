import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../api.dart';
import '../theme.dart';
import '../ui.dart';
import '../widgets.dart';
import 'employee_views.dart';
import 'payroll.dart';

Widget avatar(Json e, [double radius = 22]) {
  final url = '${e['avatar_url'] ?? ''}';
  ImageProvider? img;
  if (url.startsWith('data:')) {
    try {
      img = MemoryImage(base64Decode(url.substring(url.indexOf(',') + 1)));
    } catch (_) {}
  } else if (url.startsWith('http')) {
    img = NetworkImage(url);
  }
  final name = '${e['name'] ?? '?'}';
  if (img == null) return Initials(name, size: radius * 2);
  return CircleAvatar(radius: radius, backgroundImage: img);
}

/// Picks a photo and returns it as a data URL, the format the web app stores.
Future<String?> pickImageDataUrl({double maxSize = 512}) async {
  final f = await ImagePicker().pickImage(
    source: ImageSource.gallery,
    maxWidth: maxSize,
    maxHeight: maxSize,
    imageQuality: 85,
  );
  if (f == null) return null;
  final mime = f.path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  return 'data:$mime;base64,${base64Encode(await f.readAsBytes())}';
}

class EmployeesScreen extends StatelessWidget {
  const EmployeesScreen({super.key, this.page});
  final String? page; // picked in the side menu

  @override
  Widget build(BuildContext context) => pickPage(pages(context), page).body;

  List<TabPage> pages(BuildContext context) {
    final all = session.list('employees');
    final canCreate = session.can('employees', 'create');
    final active = all.where((e) => e['active'] != false).toList();
    return [
      TabPage('Directory', EmployeeDirectory(employees: active, onAdd: canCreate ? () => _newEmployee(context) : null)),
      if (canCreate) TabPage('Archived', EmployeeDirectory(employees: all.where((e) => e['active'] == false).toList())),
      TabPage(
        'Departments',
        CardList(
          items: session.list('departments'),
          onAdd: canCreate
              ? () => openForm(context, 'New Department', [
                  F('name', required: true),
                  F('manager_name'),
                  F('parent_department', initial: 'Corporate'),
                  _company(),
                ], (v) => session.post('/departments', v))
              : null,
          card: (d) => RecordCard(
            title: '${d['name']}',
            lines: [
              'Manager: ${show(d['manager_name'])}',
              'Parent: ${show(d['parent_department'])}',
              '${active.where((e) => e['department_name'] == d['name']).length} employee(s)',
            ],
          ),
        ),
      ),
      TabPage(
        'Job Positions',
        CardList(
          items: session.list('jobs'),
          onAdd: canCreate ? () => newJob(context) : null,
          card: (j) => RecordCard(
            title: '${j['name']}',
            lines: ['${j['location']}', 'Openings: ${j['no_of_recruitment']}', '${j['description'] ?? ''}'],
            status: j['is_published'] == true ? 'active' : 'draft',
            actions: [
              if (canCreate)
                Action_(
                  j['is_published'] == true ? 'Unpublish' : 'Publish',
                  () => act(context, () => session.patch('/jobs/${j['id']}/toggle'), done: 'Updated'),
                ),
            ],
          ),
        ),
      ),
      TabPage('Org Chart', OrgTree(employees: active)),
    ];
  }

  F _company() => F.pick(
    'company_id',
    {for (final c in session.list('companies')) c['id'] as int: '${c['name']}'},
    title: 'Company',
    required: true,
  );

  void _newEmployee(BuildContext context) => openForm(context, 'New Employee', employeeFields(null), (v) async {
    // The server's create call takes the basics; the remaining fields are saved straight after.
    const basics = {
      'name',
      'employee_code',
      'job_title',
      'work_email',
      'mobile_phone',
      'company_id',
      'department_name',
      'branch',
      'work_location_type',
      'nationality',
      'is_national',
      'identification_id',
      'wage',
      'allowances',
      'bank_iban',
    };
    final made = await session.post('/employees', {
      for (final e in v.entries)
        if (basics.contains(e.key)) e.key: e.value,
    }) as Json;
    final rest = _withManager({
      for (final e in v.entries)
        if (!basics.contains(e.key) && '${e.value}'.isNotEmpty) e.key: e.value,
    });
    if (rest.isNotEmpty) await session.patch('/employees/${made['id']}', rest);
  }, done: 'Employee created');
}

/// The server keeps both the manager's name and number.
Json _withManager(Json v) {
  if (!v.containsKey('manager_name')) return v;
  final boss = session.list('employees').where((e) => e['name'] == v['manager_name']).firstOrNull;
  return {...v, 'manager_id': boss?['id']};
}

/// Every field of an employee, in the order of the detail page. [only] limits what may be edited.
List<F> employeeFields(Json? e, {Set<String>? only}) {
  Object? now(String k, [Object? fallback]) => e == null ? fallback : e[k];
  F text(String k, {String? title, Object? initial, bool required = false, String? hint}) =>
      F(k, title: title, initial: now(k, initial) ?? '', required: required, hint: hint);
  F pick(String k, Iterable<String> options, {String? title, String? initial}) {
    final value = '${now(k, initial) ?? ''}';
    return F.pick(
      k,
      {
        for (final o in {...options, if (value.isNotEmpty) value}) o: readable(k, o),
      },
      title: title,
      initial: value.isEmpty ? null : value,
    );
  }

  final groups = <String, List<F>>{
    'Work': [
      F.image('avatar_url', title: 'Photo', initial: now('avatar_url')),
      text('name', required: true),
      if (e == null) text('employee_code', hint: 'Leave empty to generate'),
      F.pick(
        'company_id',
        {for (final c in session.list('companies')) c['id'] as int: '${c['name']}'},
        title: 'Company',
        initial: now('company_id'),
        required: true,
      ),
      text('job_title', initial: 'Software Engineer'),
      pick('department_name', [for (final d in session.list('departments')) '${d['name']}'], title: 'Department'),
      pick('manager_name', [
        for (final m in session.list('employees'))
          if (m['id'] != e?['id']) '${m['name']}',
      ], title: 'Manager'),
      text('branch', initial: 'Main Office'),
      pick('work_location_type', const ['office', 'remote', 'hybrid'], initial: 'office'),
      text('work_email'),
      text('work_phone'),
      text('mobile_phone'),
      text('biometric_id'),
    ],
    'Private': [
      text('private_address'),
      text('personal_email'),
      pick('gender', const ['Male', 'Female', 'Other', 'Not Specified']),
      pick('marital_status', const ['Single', 'Married', 'Divorced', 'Widowed']),
      F.day('birthday', initial: now('birthday')),
      text('nationality'),
      F.flag('is_national', title: 'National of work country', initial: now('is_national', true) == true),
      text('identification_id'),
      text('passport_id'),
      text('visa_no'),
      F.day('visa_expire', initial: now('visa_expire')),
      text('emergency_contact'),
      text('emergency_phone'),
    ],
    'HR settings': [
      pick('employee_type', const [
        'Full-Time Employee',
        'Part-Time Employee',
        'Contractor',
        'Intern',
      ], initial: 'Full-Time Employee'),
      F.day('contract_start', initial: now('contract_start')),
      F.day('contract_end', initial: now('contract_end')),
      text('working_hours', initial: '40 Hours/Week'),
      F.num_('wage', title: 'Basic wage', initial: now('wage', 50000)),
      F.num_('allowances', initial: now('allowances', 15000)),
      text('bank_iban', title: 'Bank IBAN'),
      text('work_permit_no'),
      text('pin_code', title: 'Kiosk PIN'),
    ],
  };
  return [
    for (final g in groups.entries)
      if (only == null || g.value.any((f) => only.contains(f.key))) ...[
        F.header(g.key),
        ...g.value.where((f) => only == null || only.contains(f.key)),
      ],
  ];
}

void newJob(BuildContext context) => openForm(context, 'New Job Position', [
  F('name', required: true),
  F('location', initial: 'Head Office'),
  F.num_('no_of_recruitment', title: 'Openings', initial: 1),
  F.area('description'),
  F.flag('is_published', title: 'Published', initial: true),
], (v) => session.post('/jobs', v));

const _job = ['employee_code', 'job_title', 'department_name', 'manager_name', 'branch', 'work_location_type'];
const _contact = ['work_email', 'work_phone', 'mobile_phone'];
const _system = ['biometric_id', 'attendance_state', 'country_code'];
const _personal = ['private_address', 'personal_email', 'gender', 'marital_status', 'birthday', 'nationality'];
const _identity = ['is_national', 'identification_id', 'passport_id', 'visa_no', 'visa_expire'];
const _emergency = ['emergency_contact', 'emergency_phone'];
const _contract = ['employee_type', 'contract_start', 'contract_end', 'working_hours', 'work_permit_no', 'pin_code'];
const _pay = ['wage', 'allowances', 'bank_iban'];

class EmployeePage extends StatelessWidget {
  const EmployeePage(this.id, {super.key});
  final int id;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: session,
    builder: (context, _) {
      final e = session.list('employees').where((x) => x['id'] == id).firstOrNull;
      if (e == null)
        return Scaffold(
          appBar: AppBar(),
          body: const Center(child: Text('Employee not available')),
        );
      final self = id == session.employeeId;
      final manages = session.role == 'hr_admin' || session.role == 'system_admin';
      final canEdit = session.can('employees', 'edit') && (manages || self);
      final admin = session.can('employees', 'delete');
      return Scaffold(
        appBar: AppBar(
          title: Text('${e['name']}'),
          actions: [
            if (canEdit) IconButton(tooltip: 'Edit', icon: const Icon(Icons.edit), onPressed: () => _edit(context, e)),
            IconButton(
              tooltip: 'Resume PDF',
              icon: const Icon(Icons.picture_as_pdf),
              onPressed: () => act(
                context,
                () => session.openFile('/employees/$id/resume-pdf', 'Resume_${e['employee_code']}.pdf'),
                refresh: false,
              ),
            ),
            if (admin)
              PopupMenuButton<String>(
                onSelected: (v) => _menu(context, e, v),
                itemBuilder: (_) => [
                  PopupMenuItem(value: 'archive', child: Text(e['active'] == false ? 'Unarchive' : 'Archive')),
                  const PopupMenuItem(value: 'duplicate', child: Text('Duplicate')),
                  const PopupMenuItem(value: 'delete', child: Text('Delete')),
                ],
              ),
          ],
        ),
        body: Column(
          children: [
            NavyBackdrop(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    GestureDetector(
                      onTap: canEdit ? () => _photo(context) : null,
                      child: Hero(tag: 'emp$id', child: avatar(e, 32)),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${e['job_title']}',
                            style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800),
                          ),
                          Text('${e['department_name']} • ${e['country_code']}', style: const TextStyle(color: muted)),
                          Text(
                            canEdit ? 'Tap photo to change it' : '${e['employee_code']}',
                            style: const TextStyle(color: gold, fontSize: 12, fontWeight: FontWeight.w700),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: Tabs([
                TabPage('Work', _info(context, e, {'Job': _job, 'Contact': _contact, 'System': _system}, canEdit)),
                TabPage(
                  'Private',
                  _info(context, e, {'Personal': _personal, 'Identity': _identity, 'Emergency': _emergency}, canEdit),
                ),
                TabPage('HR Settings', _info(context, e, {'Contract': _contract, 'Pay': _pay}, canEdit && manages)),
                TabPage('Resume & Skills', _resume(context, e, canEdit)),
                if (self || manages) TabPage('Salary', EmployeeSalaryView(id)),
                TabPage('Notes', Chatter('hr.employee', id)),
              ]),
            ),
          ],
        ),
      );
    },
  );

  Widget _info(BuildContext context, Json e, Map<String, List<String>> groups, bool canEdit) => ListView(
    padding: const EdgeInsets.all(12),
    children: [
      for (final (i, g) in groups.entries.indexed) DetailGroup(g.key, e, g.value, index: i),
      if (canEdit)
        FilledButton.icon(icon: const Icon(Icons.edit), label: const Text('Edit'), onPressed: () => _edit(context, e)),
    ],
  );

  void _edit(BuildContext context, Json e) {
    final manages = session.role == 'hr_admin' || session.role == 'system_admin';
    // Employees may update their own contact and personal details, not job or pay data.
    const own = {
      'avatar_url',
      'work_phone',
      'mobile_phone',
      'private_address',
      'personal_email',
      'gender',
      'marital_status',
      'birthday',
      'nationality',
      'identification_id',
      'passport_id',
      'visa_no',
      'visa_expire',
      'emergency_contact',
      'emergency_phone',
    };
    openForm(
      context,
      'Edit ${e['name']}',
      employeeFields(e, only: manages ? null : own),
      (v) => session.patch('/employees/$id', _withManager(v)),
    );
  }

  Widget _resume(BuildContext context, Json e, bool canEdit) {
    List<Json> parse(String k) {
      try {
        return rows(jsonDecode('${e[k] ?? '[]'}'));
      } catch (_) {
        return [];
      }
    }

    Widget block(String title, String key, List<F> Function() fields) {
      final items = parse(key);
      return Section(
        title,
        children: [
          if (items.isEmpty) const Text('Nothing added yet'),
          for (var i = 0; i < items.length; i++)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text('${items[i]['name'] ?? items[i]['title'] ?? items[i].values.first}'),
              subtitle: Text(
                items[i].entries.where((x) => x.key != 'name' && x.key != 'title').map((x) => '${x.value}').join(' • '),
              ),
              trailing: canEdit
                  ? IconButton(
                      icon: const Icon(Icons.delete_outline),
                      onPressed: () => act(
                        context,
                        () => session.patch('/employees/$id', {
                          key: jsonEncode([...items]..removeAt(i)),
                        }),
                      ),
                    )
                  : null,
            ),
          if (canEdit)
            TextButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Add'),
              onPressed: () => openForm(
                context,
                'Add to $title',
                fields(),
                (v) => session.patch('/employees/$id', {
                  key: jsonEncode([...items, v]),
                }),
              ),
            ),
        ],
      );
    }

    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        block(
          'Skills',
          'skills_json',
          () => [
            F('name', title: 'Skill', required: true),
            F('type', initial: 'Technical'),
            F('level', initial: 'Intermediate'),
          ],
        ),
        block(
          'Experience & Education',
          'resume_json',
          () => [F('title', required: true), F('type', initial: 'Experience'), F('period'), F.area('description')],
        ),
        block('Documents', 'documents_json', () => [F('name', required: true), F('number'), F('expiry')]),
      ],
    );
  }

  Future<void> _photo(BuildContext context) async {
    final url = await pickImageDataUrl();
    if (url != null && context.mounted) {
      await act(context, () => session.patch('/employees/$id', {'avatar_url': url}), done: 'Photo updated');
    }
  }

  Future<void> _menu(BuildContext context, Json e, String v) async {
    final nav = Navigator.of(context);
    if (v == 'archive') {
      await act(context, () => session.patch('/employees/$id', {'active': e['active'] == false}), done: 'Updated');
    } else if (v == 'duplicate') {
      await act(context, () => session.post('/employees/$id/duplicate'), done: 'Employee duplicated');
    } else if (await confirm(context, 'Delete ${e['name']}?', 'This permanently removes the employee record.')) {
      if (context.mounted && await act(context, () => session.delete('/employees/$id'), done: 'Employee deleted'))
        nav.pop();
    }
  }
}

class Chatter extends StatelessWidget {
  const Chatter(this.model, this.id, {super.key});
  final String model;
  final int id;
  @override
  Widget build(BuildContext context) => RemoteList(
    path: '/chatter/$model/$id',
    card: (context, m, _) =>
        RecordCard(title: '${m['author']}', lines: ['${m['body']}', '${m['created_at'] ?? m['date'] ?? ''}']),
    onAdd: (context, reload) async {
      await openForm(
        context,
        'Add Note',
        [F.area('body', title: 'Message')],
        (v) => session.post('/chatter', {...v, 'model_name': model, 'res_id': id, 'author': session.user['name']}),
        done: 'Posted',
        refresh: false,
      );
      await reload();
    },
  );
}
