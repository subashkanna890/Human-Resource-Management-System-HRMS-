import 'package:flutter/material.dart';

import '../api.dart';
import '../ui.dart';

/// Outgoing and incoming email servers, per company or shared (system administrator).
class MailServers extends StatelessWidget {
  const MailServers({super.key});

  static const _ports = {
    'smtp': {'none': 25, 'starttls': 587, 'ssl': 465},
    'imap': {'none': 143, 'starttls': 143, 'ssl': 993},
    'pop': {'none': 110, 'starttls': 110, 'ssl': 995},
  };

  List<F> _fields(Json? s) => [
    F('name', initial: s?['name'], required: true),
    F.pick(
      'company_id',
      {0: 'All companies', for (final c in session.companies) c['id'] as int: '${c['name']}'},
      title: 'Company',
      initial: s?['company_id'] ?? 0,
      required: true,
    ),
    F.pick(
      'protocol',
      {'smtp': 'Outgoing (SMTP)', 'imap': 'Incoming (IMAP)', 'pop': 'Incoming (POP)'},
      title: 'Type',
      initial: s?['protocol'] ?? 'smtp',
      required: true,
    ),
    F('host', title: 'Server host', initial: s?['host'], required: true),
    F.pick(
      'encryption',
      {'starttls': 'TLS (STARTTLS)', 'ssl': 'SSL/TLS', 'none': 'None'},
      title: 'Security',
      initial: s?['encryption'] ?? 'starttls',
      required: true,
    ),
    F.num_('port', initial: s?['port']),
    F('username', title: 'User name', initial: s?['username']),
    F('password', type: FieldType.password, hint: s?['has_password'] == true ? 'Empty keeps the saved one' : null),
    F('from_email', title: 'From address (outgoing)', initial: s?['from_email']),
    F.num_('priority', initial: s?['priority'] ?? 10),
    F.flag('active', initial: s?['active'] != false),
    F.flag('create_applicants', title: 'Incoming: create job applicants', initial: s?['create_applicants'] == true),
  ];

  Json _body(Json v) {
    final protocol = '${v['protocol']}';
    final company = int.tryParse('${v['company_id']}') ?? 0;
    return {
      ...v,
      'direction': protocol == 'smtp' ? 'outgoing' : 'incoming',
      'company_id': company == 0 ? null : company,
      'password': '${v['password'] ?? ''}',
      // An empty port means the usual one for this type and security.
      'port': (num.tryParse('${v['port'] ?? ''}') ?? _ports[protocol]!['${v['encryption']}']!).toInt(),
      'priority': (num.tryParse('${v['priority'] ?? ''}') ?? 10).toInt(),
    };
  }

  @override
  Widget build(BuildContext context) => RemoteList(
    path: '/mail/servers',
    header: [
      Row(
        children: [
          Expanded(
            child: OutlinedButton.icon(
              onPressed: () => push(context, const _Notifications()),
              icon: const Icon(Icons.notifications_active_outlined, size: 18),
              label: const Text('Notifications'),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: OutlinedButton.icon(
              onPressed: () => push(context, const _SentEmails()),
              icon: const Icon(Icons.outbox_outlined, size: 18),
              label: const Text('Sent emails'),
            ),
          ),
        ],
      ),
    ],
    onAdd: (context, reload) async {
      if (await openForm(
        context,
        'New email server',
        _fields(null),
        (v) => session.post('/mail/servers', _body(v)),
        refresh: false,
      )) {
        await reload();
      }
    },
    card: (context, s, reload) => RecordCard(
      title: '${s['name']}',
      lines: [
        '${s['direction'] == 'outgoing' ? 'Outgoing SMTP' : 'Incoming ${'${s['protocol']}'.toUpperCase()}'} • ${s['host']}:${s['port']}',
        session.companies.where((c) => c['id'] == s['company_id']).map((c) => '${c['name']}').firstOrNull ??
            'All companies',
      ],
      status: s['active'] == false ? 'archived' : 'active',
      actions: [
        Action_('Test', () async {
          if (s['direction'] == 'outgoing') {
            await openForm(
              context,
              'Test ${s['name']}',
              [F('to', title: 'Send a test email to', hint: null)],
              (v) => session.post('/mail/servers/${s['id']}/test', null, {'to': '${v['to'] ?? ''}'}),
              done: 'Connection works',
              refresh: false,
              button: 'Test',
            );
          } else {
            await act(
              context,
              () => session.post('/mail/servers/${s['id']}/test'),
              done: 'Connection works',
              refresh: false,
            );
          }
        }, icon: Icons.wifi_tethering),
        if (s['direction'] == 'incoming')
          Action_('Fetch now', () async {
            await act(
              context,
              () => session.post('/mail/servers/${s['id']}/fetch'),
              done: 'Mail fetched',
              refresh: false,
            );
            await reload();
          }, icon: Icons.download),
        Action_('Edit', () async {
          if (await openForm(
            context,
            'Edit ${s['name']}',
            _fields(s),
            (v) => session.put('/mail/servers/${s['id']}', _body(v)),
            refresh: false,
          )) {
            await reload();
          }
        }, icon: Icons.edit),
        Action_('Delete', () async {
          if (!await confirm(context, 'Delete ${s['name']}?') || !context.mounted) return;
          await act(context, () => session.delete('/mail/servers/${s['id']}'), done: 'Deleted', refresh: false);
          await reload();
        }, icon: Icons.delete_outline),
      ],
    ),
  );
}

/// Which events send an email.
class _Notifications extends StatelessWidget {
  const _Notifications();

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Email notifications')),
    body: Loader<List<Json>>(
      load: () async => rows(await session.get('/mail/notifications')),
      builder: (context, events, reload) => ListView(
        children: [
          for (final n in events)
            SwitchListTile(
              title: Text('${n['title']}'),
              value: n['enabled'] == true,
              onChanged: (v) async {
                await act(
                  context,
                  () => session.put('/mail/notifications', {'key': n['key'], 'enabled': v}),
                  done: 'Saved',
                  refresh: false,
                );
                await reload();
              },
            ),
        ],
      ),
    ),
  );
}

class _SentEmails extends StatelessWidget {
  const _SentEmails();

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Sent emails')),
    body: RemoteList(
      path: '/mail/log',
      card: (context, m, _) => RecordCard(
        title: '${m['subject']}',
        lines: ['${m['recipient']}', '${m['created']} UTC', if ('${m['error'] ?? ''}'.isNotEmpty) '${m['error']}'],
        status: '${m['status']}',
      ),
    ),
  );
}

/// Two steps: ask for a code by email, then use it to set a new password.
Future<void> forgotPassword(BuildContext context, String login) async {
  var email = login.trim();
  final sent = await openForm(
    context,
    'Forgot password',
    [F('login', title: 'Your email or username', initial: email, required: true)],
    (v) {
      email = '${v['login']}'.trim();
      return session.post('/auth/forgot-password', {'login': email});
    },
    done: 'If that account has an email, a code is on its way',
    refresh: false,
    button: 'Send code',
  );
  if (!sent || !context.mounted) return;
  await openForm(
    context,
    'Reset password',
    [
      F('code', title: '6-digit code from the email', required: true),
      F('new_password', type: FieldType.password, required: true, hint: 'At least 8 characters'),
    ],
    (v) => session.post('/auth/reset-password', {
      'login': email,
      'code': '${v['code']}',
      'new_password': v['new_password'],
    }),
    done: 'Password changed. Sign in with it now.',
    refresh: false,
    button: 'Change password',
  );
}
