import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../ui.dart';
import '../widgets.dart';
import 'mail.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final configure = session.can('settings', 'configure');
    final settings = Map<String, dynamic>.from(session.data['settings'] ?? {});
    return Tabs([
      TabPage(
        'Attendance',
        ListView(
          children: [
            for (final e in settings.entries)
              if (e.value is bool)
                SwitchListTile(
                  title: Text(label(e.key)),
                  value: e.value as bool,
                  onChanged: configure
                      ? (v) => act(context, () => session.put('/settings', {e.key: v}), done: 'Saved')
                      : null,
                ),
          ],
        ),
      ),
      TabPage(
        'Users',
        CardList(
          items: session.list('users'),
          onAdd: configure
              ? () => openForm(context, 'New User', [
                  F('name', required: true),
                  F('username', hint: 'Optional, another way to sign in'),
                  F('email', required: true),
                  _role('User'),
                  _companyName(null),
                  F.flag('self_attendance_edit', initial: true),
                  F.flag('portal_access', initial: true),
                ], (v) => session.post('/users', v))
              : null,
          card: (u) => RecordCard(
            title: '${u['name']}',
            lines: [
              '${u['email']}',
              if ('${u['username'] ?? ''}'.isNotEmpty) 'Username: ${u['username']}',
              '${u['role']} • ${u['company_name']}',
              'Portal: ${show(u['portal_access'])} • Self edit: ${show(u['self_attendance_edit'])}',
            ],
            status: u['active'] == false ? 'archived' : 'active',
            actions: [
              if (configure)
                Action_(
                  'Edit',
                  () => openForm(context, 'Edit ${u['name']}', [
                    F('name', initial: u['name'], required: true),
                    F('username', initial: u['username'], hint: 'Optional, another way to sign in'),
                    F('email', initial: u['email'], required: true),
                    _role(u['role']),
                    _companyName(u['company_name']),
                    F.flag('self_attendance_edit', initial: u['self_attendance_edit'] == true),
                    F.flag('portal_access', initial: u['portal_access'] == true),
                    F.flag('active', initial: u['active'] != false),
                  ], (v) => session.patch('/users/${u['id']}', v)),
                  icon: Icons.edit,
                ),
              if (session.role == 'system_admin' || session.role == 'hr_admin')
                Action_(
                  'Set password',
                  () => openForm(context, 'Password for ${u['name']}', [
                    F('password', type: FieldType.password, required: true, hint: 'At least 8 characters'),
                  ], (v) => session.post('/auth/set-password', {'email': u['email'], 'password': v['password']})),
                  icon: Icons.key,
                ),
            ],
          ),
        ),
      ),
      TabPage('Access Rights', RbacEditor(editable: configure)),
      TabPage('Workflows', WorkflowEditor(editable: configure)),
      if (session.role == 'system_admin') TabPage('Email Servers', const MailServers()),
      if (session.role == 'system_admin' || session.role == 'hr_admin')
        TabPage(
          'Audit Logs',
          RemoteList(
            path: '/audit-logs',
            card: (context, l, _) => RecordCard(
              title: '${l['action']}',
              lines: [
                '${l['user_name']} • ${l['module']} #${l['record_id']}',
                '${show(l['prev_value'])} → ${show(l['new_value'])}',
                '${l['timestamp']}',
              ],
              onTap: () => push(context, DetailPage('Audit Entry', l)),
            ),
          ),
        ),
    ]);
  }

  F _role(Object? initial) => F.pick(
    'role',
    {
      for (final r in {'User', 'Manager', 'Administrator', 'System Administrator', if (initial != null) '$initial'})
        r: r,
    },
    initial: initial,
    required: true,
  );

  F _companyName(Object? initial) => F.pick(
    'company_name',
    {for (final c in session.list('companies')) '${c['name']}': '${c['name']}'},
    title: 'Company',
    initial: initial,
    required: true,
  );
}

const _moduleIcons = {
  'employees': Icons.people_outline,
  'attendance': Icons.schedule,
  'timeoff': Icons.event_available,
  'timesheets_fleet': Icons.local_shipping_outlined,
  'expenses': Icons.receipt_long_outlined,
  'payroll': Icons.account_balance_wallet_outlined,
  'recruitment': Icons.work_outline,
  'separation': Icons.person_off_outlined,
  'companies': Icons.apartment,
  'settings': Icons.settings_outlined,
  'break_settings': Icons.free_breakfast_outlined,
};

const _moduleNames = {'timeoff': 'Time Off', 'timesheets_fleet': 'Timesheets & Fleet'};

/// Role → module → permission switches, saved as the whole matrix like the web.
class RbacEditor extends StatelessWidget {
  const RbacEditor({super.key, required this.editable});
  final bool editable;

  @override
  Widget build(BuildContext context) => Loader<Json>(
    load: () async => await session.get('/rbac/config') as Json,
    builder: (context, cfg, reload) => _RbacView(cfg, editable, reload),
  );
}

class _RbacView extends StatefulWidget {
  const _RbacView(this.cfg, this.editable, this.reload);
  final Json cfg;
  final bool editable;
  final Future<void> Function() reload;
  @override
  State<_RbacView> createState() => _RbacViewState();
}

class _RbacViewState extends State<_RbacView> {
  late String role = widget.cfg.keys.first;

  /// Shows the change at once, saves it, and puts the server's version back if saving fails.
  Future<void> _set(Map permissions, Iterable<String> keys, bool value) async {
    setState(() {
      for (final k in keys) {
        permissions[k] = value;
      }
    });
    final saved = await act(context, () => session.put('/rbac/config', widget.cfg), done: 'Access rights saved');
    if (!saved) await widget.reload();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final config = widget.cfg[role] as Map;
    final modules = config['modules'] as Map;
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final r in widget.cfg.keys)
                Padding(
                  padding: const EdgeInsetsDirectional.only(end: 8),
                  child: ChoiceChip(
                    label: Text(label(r)),
                    selected: r == role,
                    onSelected: (_) => setState(() => role = r),
                  ),
                ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 8, 4, 8),
          child: Text(
            'Sees: ${readable('scope', config['scope'])} records'
            '${widget.editable ? '' : ' • You can view but not change these'}',
            style: theme.textTheme.bodySmall,
          ),
        ),
        for (final (i, module) in modules.entries.indexed)
          FadeIn(
            key: ValueKey('$role${module.key}'),
            index: i,
            child: _card(theme, '${module.key}', module.value as Map),
          ),
      ],
    );
  }

  Widget _card(ThemeData theme, String module, Map permissions) {
    final keys = [
      for (final p in permissions.entries)
        if (p.value is bool) '${p.key}',
    ];
    final on = keys.where((k) => permissions[k] == true).length;
    final accent = theme.colorScheme.primary;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsetsDirectional.fromSTEB(14, 12, 8, 8),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: accent.withValues(alpha: on == 0 ? .06 : .16),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(_moduleIcons[module] ?? Icons.lock_outline, size: 20, color: on == 0 ? muted : accent),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _moduleNames[module] ?? label(module),
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                      ),
                      Text(
                        on == 0 ? 'No access' : (on == keys.length ? 'Full access' : '$on of ${keys.length} allowed'),
                        style: theme.textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
                Switch(
                  key: ValueKey('all:$module'),
                  value: on == keys.length && keys.isNotEmpty,
                  onChanged: widget.editable ? (v) => _set(permissions, keys, v) : null,
                ),
              ],
            ),
          ),
          Divider(height: 1, color: theme.dividerColor),
          // Two equal columns, so every module lines up with the next.
          Padding(
            padding: const EdgeInsets.all(10),
            child: LayoutBuilder(
              builder: (context, box) => Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final k in keys)
                    SizedBox(width: (box.maxWidth - 8) / 2, child: _permission(theme, module, permissions, k)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _permission(ThemeData theme, String module, Map permissions, String key) {
    final on = permissions[key] == true;
    final accent = theme.colorScheme.primary;
    return Material(
      color: on ? accent.withValues(alpha: .14) : Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: BorderSide(color: on ? accent : theme.dividerColor),
      ),
      child: InkWell(
        key: ValueKey('$module:$key'),
        borderRadius: BorderRadius.circular(10),
        onTap: widget.editable ? () => _set(permissions, [key], !on) : null,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 11),
          child: Row(
            children: [
              Icon(on ? Icons.check_circle : Icons.circle_outlined, size: 18, color: on ? accent : muted),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  label(key),
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 13, fontWeight: on ? FontWeight.w800 : FontWeight.w500),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class WorkflowEditor extends StatelessWidget {
  const WorkflowEditor({super.key, required this.editable});
  final bool editable;

  @override
  Widget build(BuildContext context) => Loader<Json>(
    load: () async => await session.get('/workflows/config') as Json,
    builder: (context, cfg, reload) => ListView(
      padding: const EdgeInsets.all(8),
      children: [
        for (final w in cfg.entries)
          Section(
            '${(w.value as Map)['name']}',
            children: [
              Text(((w.value as Map)['steps'] as List).join(' → ')),
              for (final k in ['require_manager', 'require_hr'])
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(label(k)),
                  value: (w.value as Map)[k] == true,
                  onChanged: editable
                      ? (v) async {
                          (w.value as Map)[k] = v;
                          await act(
                            context,
                            () => session.put('/workflows/config', cfg),
                            done: 'Workflow saved',
                            refresh: false,
                          );
                          await reload();
                        }
                      : null,
                ),
            ],
          ),
      ],
    ),
  );
}
