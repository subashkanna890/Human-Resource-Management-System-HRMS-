import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../api.dart';
import '../company_info.dart';
import '../ui.dart';
import 'employees.dart';

class RecruitmentScreen extends StatelessWidget {
  const RecruitmentScreen({super.key});

  static const stages = [
    'Initial Qualification',
    'First Interview',
    'Second Interview',
    'Contract Proposal',
    'Contract Signed',
    'Refused',
  ];

  @override
  Widget build(BuildContext context) {
    final edit = session.can('recruitment', 'edit');
    final create = session.can('recruitment', 'create');
    final jobs = session.list('jobs');
    final applicants = session.list('applicants');
    return Tabs([
      TabPage(
        'Applicants',
        CardList(
          items: applicants,
          onAdd: create
              ? () => openForm(context, 'New Applicant', [
                  F('partner_name', title: 'Name', required: true),
                  F('email_from', title: 'Email'),
                  F('phone'),
                  F.pick(
                    'job_name',
                    {for (final j in jobs) '${j['name']}': '${j['name']}'},
                    title: 'Job',
                    required: true,
                  ),
                  F.pick(
                    'company_id',
                    {for (final c in session.list('companies')) c['id'] as int: '${c['name']}'},
                    title: 'Company',
                    required: true,
                  ),
                  F.num_('salary_expected'),
                  F('source', initial: 'Website Careers'),
                ], (v) => session.post('/recruitment/applicants', v))
              : null,
          card: (a) => RecordCard(
            title: '${a['partner_name']}',
            lines: [
              '${a['job_name']} • ${a['country_code']}',
              '${a['email_from']} ${a['phone']}',
              'Expected ${money(a['salary_expected'])} • ${a['source']}',
            ],
            status: '${a['stage']}',
            actions: [
              if (edit)
                Action_(
                  'Move stage',
                  () => openForm(
                    context,
                    'Move ${a['partner_name']}',
                    // Keep whatever stage the server already uses selectable.
                    [
                      F.pick(
                        'stage',
                        {
                          for (final s in {...stages, ...applicants.map((x) => '${x['stage']}')}) s: s,
                        },
                        initial: a['stage'],
                        required: true,
                      ),
                    ],
                    (v) => session.patch('/recruitment/applicants/${a['id']}/stage', null, {'stage': '${v['stage']}'}),
                  ),
                  icon: Icons.swap_horiz,
                ),
            ],
          ),
        ),
      ),
      TabPage(
        'Job Positions',
        CardList(
          items: jobs,
          onAdd: create ? () => newJob(context) : null,
          card: (j) => RecordCard(
            title: '${j['name']}',
            lines: ['${j['location']} • ${j['no_of_recruitment']} opening(s)'],
            status: j['is_published'] == true ? 'active' : 'draft',
            actions: [
              if (create)
                Action_(
                  j['is_published'] == true ? 'Unpublish' : 'Publish',
                  () => act(context, () => session.patch('/jobs/${j['id']}/toggle'), done: 'Updated'),
                ),
            ],
          ),
        ),
      ),
    ]);
  }
}

class ExpensesScreen extends StatelessWidget {
  const ExpensesScreen({super.key});

  @override
  Widget build(BuildContext context) => CardList(
    items: session.list('expenses'),
    addLabel: 'Claim',
    onAdd: session.can('expenses', 'create')
        ? () => openForm(
            context,
            'New Expense',
            [
              if (session.role != 'employee')
                F.pick(
                  'employee_id',
                  employeeChoices(),
                  title: 'Employee',
                  initial: session.employeeId,
                  required: true,
                ),
              F('name', title: 'Description', required: true),
              F.pick(
                'category',
                {
                  for (final c in [
                    'Travel & Accommodation',
                    'Meals',
                    'Office Supplies',
                    'Communication',
                    'Training',
                    'Other',
                  ])
                    c: c,
                },
                initial: 'Travel & Accommodation',
                required: true,
              ),
              F.num_('total_amount', title: 'Amount', required: true),
              F.date('date', required: true),
            ],
            (v) => session.post('/expenses', {'employee_id': session.employeeId, ...v}),
            done: 'Expense submitted',
          )
        : null,
    card: (x) => RecordCard(
      title: '${x['name']}',
      lines: ['${x['employee_name']} • ${x['category']}', '${x['date']}'],
      amount: money(x['total_amount'], '${x['currency']}'),
      status: '${x['state']}',
      actions: [
        if (session.can('expenses', 'approve') &&
            (session.role == 'hr_admin' || x['employee_id'] != session.employeeId)) ...[
          if (x['state'] == 'reported') ...[
            Action_('Approve', () => _state(context, x, 'approved'), icon: Icons.check),
            Action_('Refuse', () => _state(context, x, 'refused'), icon: Icons.close, danger: true),
          ],
          if (x['state'] == 'approved' && session.role == 'hr_admin')
            Action_('Mark paid', () => _state(context, x, 'done'), icon: Icons.payments),
        ],
      ],
    ),
  );

  Future<void> _state(BuildContext context, Json x, String state) =>
      act(context, () => session.patch('/expenses/${x['id']}/state', null, {'state': state}), done: 'Expense updated');
}

class TimesheetsScreen extends StatelessWidget {
  const TimesheetsScreen({super.key});

  @override
  Widget build(BuildContext context) => Tabs([
    TabPage(
      'Timesheets',
      CardList(
        items: session.list('timesheets'),
        onAdd: session.can('timesheets_fleet', 'create')
            ? () => openForm(context, 'Log Time', [
                if (session.role != 'employee')
                  F.pick(
                    'employee_id',
                    employeeChoices(),
                    title: 'Employee',
                    initial: session.employeeId,
                    required: true,
                  ),
                F('project_name', title: 'Project', required: true),
                F('task_name', title: 'Task', required: true),
                F.date('date', required: true),
                F.num_('unit_amount', title: 'Hours', required: true),
                F.area('description'),
              ], (v) => session.post('/timesheets', {'employee_id': session.employeeId, ...v}))
            : null,
        card: (t) => RecordCard(
          title: '${t['project_name']} • ${t['task_name']}',
          lines: [
            '${t['employee_name']} • ${t['date']}',
            '${show(t['unit_amount'])} hours',
            '${t['description'] ?? ''}',
          ],
        ),
      ),
    ),
    if (session.role != 'employee')
      TabPage(
        'Fleet',
        CardList(
          items: session.list('fleet'),
          card: (f) => RecordCard(
            title: '${f['model_name']}',
            lines: [
              '${f['license_plate']} • ${f['country_code']}',
              'Driver: ${f['driver_name']} • ${show(f['odometer'])} km',
            ],
            status: '${f['state']}',
          ),
        ),
      ),
  ]);
}

class SeparationScreen extends StatelessWidget {
  const SeparationScreen({super.key});

  @override
  Widget build(BuildContext context) => CardList(
    items: session.list('separations'),
    onAdd: session.can('separation', 'create')
        ? () => openForm(
            context,
            'New Separation',
            [
              F.pick('employee_id', employeeChoices(), title: 'Employee', required: true),
              F.date('resignation_date', required: true),
              F.date('last_working_day', required: true),
              F.num_('years_of_service', initial: 2),
              F.num_('leave_encashment', initial: 0),
              F.num_('loan_deduction', initial: 0),
            ],
            (v) => session.post('/separations', v),
            done: 'Separation case created',
          )
        : null,
    card: (s) {
      final cur = '${s['currency']}';
      return RecordCard(
        title: '${s['employee_name']}',
        lines: [
          'Resigned ${s['resignation_date']} • Last day ${s['last_working_day']}',
          '${show(s['years_of_service'])} years of service',
          'EOSB ${money(s['eosb_amount'], cur)} + leave ${money(s['leave_encashment'])} − loan ${money(s['loan_deduction'])}',
        ],
        amount: money(s['final_settlement'], cur),
        amountLabel: 'Final settlement',
        status: '${s['state']}',
        actions: [
          if (session.can('separation', 'approve') && s['state'] != 'approved' && s['state'] != 'paid')
            Action_('Approve', () => _state(context, s, 'approved'), icon: Icons.check),
          if (session.can('separation', 'approve') && s['state'] == 'approved')
            Action_('Mark paid', () => _state(context, s, 'paid'), icon: Icons.payments),
        ],
      );
    },
  );

  Future<void> _state(BuildContext context, Json s, String state) =>
      act(context, () => session.patch('/separations/${s['id']}/state', null, {'state': state}), done: 'Updated');
}

class CompaniesScreen extends StatelessWidget {
  const CompaniesScreen({super.key});

  Map<Object, String> _countries() => {
    for (final e in (session.data['country_templates'] as Map? ?? {}).entries)
      '${e.key}': '${(e.value as Map)['country_name']}',
  };

  @override
  Widget build(BuildContext context) {
    final create = session.can('companies', 'create');
    final edit = session.can('companies', 'edit');
    return CardList(
      items: session.list('companies'),
      onAdd: create
          ? () => openForm(
              context,
              'New Company',
              [
                F('name', required: true),
                F.pick('country_code', _countries(), title: 'Country', required: true),
                F('registration_no'),
                ..._detailFields(const {}),
              ],
              (v) => session.post('/companies', _withDetails(v, const {})),
              done: 'Company created as draft',
            )
          : null,
      card: (c) {
        final det = companyDetails(c);
        final logo = logoBytes(det['logo_data_url']);
        final address = companyAddress(det);
        return RecordCard(
          leading: logo == null ? null : _Logo(logo, 44),
          title: '${c['name']}',
          lines: [
            address.isEmpty ? 'No address added' : address,
            '${c['country_name']} • ${c['currency']} • ${c['timezone']}',
            'Reg: ${c['registration_no']}',
          ],
          status: '${c['config_status']}',
          onTap: () => push(context, _CompanyPage(c)),
          actions: [
            if (edit)
              Action_(
                'Edit',
                () => openForm(context, 'Edit Company', [
                  F('name', initial: c['name'], required: true),
                  F.pick('country_code', _countries(), title: 'Country', initial: c['country_code'], required: true),
                  F('currency', initial: c['currency']),
                  F.pick('timezone', _timezones(c['timezone']), initial: c['timezone']),
                  F('registration_no', initial: c['registration_no']),
                  ..._detailFields(det),
                ], (v) => session.patch('/companies/${c['id']}', _withDetails(v, det))),
                icon: Icons.edit,
              ),
            if (edit && c['config_status'] != 'active')
              Action_(
                'Activate',
                () => act(context, () => session.patch('/companies/${c['id']}/activate'), done: 'Activated'),
                icon: Icons.check,
              ),
          ],
        );
      },
    );
  }
}

const _detailKeys = {
  'logo_data_url': 'Company logo',
  'street': 'Street',
  'street2': 'Street 2',
  'city': 'City',
  'state': 'State',
  'zip': 'PIN / ZIP code',
  'phone': 'Phone',
  'email': 'Email',
  'website': 'Website',
};

List<F> _detailFields(Json det) => [
  for (final e in _detailKeys.entries)
    e.key == 'logo_data_url'
        ? F.image(e.key, title: e.value, initial: det[e.key])
        : F(e.key, title: e.value, initial: det[e.key]),
];

/// The server replaces all details at once, so the ones not on this form are carried over.
Json _withDetails(Json values, Json saved) => {
  for (final e in values.entries)
    if (!_detailKeys.containsKey(e.key)) e.key: e.value,
  'details': {...saved, for (final k in _detailKeys.keys) k: values[k] ?? ''},
};

class _Logo extends StatelessWidget {
  const _Logo(this.bytes, this.size);
  final Uint8List bytes;
  final double size;
  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    padding: const EdgeInsets.all(3),
    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(8)),
    child: Image.memory(bytes, fit: BoxFit.contain, errorBuilder: (_, _, _) => const Icon(Icons.apartment)),
  );
}

class _CompanyPage extends StatelessWidget {
  const _CompanyPage(this.company);
  final Json company;
  @override
  Widget build(BuildContext context) {
    final det = companyDetails(company);
    final logo = logoBytes(det['logo_data_url']);
    final address = companyAddress(det);
    Map config = {};
    try {
      config = Map.of(jsonDecode('${company['statutory_config_json'] ?? '{}'}') as Map)..remove('company_details');
    } catch (_) {}
    return Scaffold(
      appBar: AppBar(title: Text('${company['name']}')),
      body: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          if (logo != null) Center(child: _Logo(logo, 120)),
          Section(
            'Address & Contact',
            children: [
              Text(address.isEmpty ? 'No address added' : address),
              for (final k in ['phone', 'email', 'website'])
                if ('${det[k] ?? ''}'.isNotEmpty)
                  Padding(padding: const EdgeInsets.only(top: 6), child: Text('${_detailKeys[k]}: ${det[k]}')),
            ],
          ),
          Section(
            'Company',
            children: [
              KeyValues(
                company,
                keys: const ['country_name', 'currency', 'timezone', 'registration_no', 'config_status'],
              ),
            ],
          ),
          if (config.isNotEmpty) Section('Statutory Rules', children: [KeyValues(Json.from(config))]),
        ],
      ),
    );
  }
}

/// The dropdown must contain the saved value, even one outside the common list.
Map<Object, String> _timezones(dynamic current) => {
  for (final z in <String>{
    if ('${current ?? ''}'.isNotEmpty) '$current',
    'Asia/Kolkata',
    'Asia/Muscat',
    'Asia/Riyadh',
    'Asia/Dubai',
    'Asia/Qatar',
    'Asia/Kuwait',
    'Asia/Bahrain',
    'Asia/Karachi',
    'Asia/Dhaka',
    'Asia/Colombo',
    'Asia/Kathmandu',
    'Asia/Singapore',
    'Asia/Hong_Kong',
    'Europe/London',
    'Europe/Paris',
    'America/New_York',
    'America/Los_Angeles',
    'Australia/Sydney',
    'UTC',
  })
    z: z,
};
