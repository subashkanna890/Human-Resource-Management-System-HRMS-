import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api.dart';
import '../theme.dart';
import '../ui.dart';
import '../widgets.dart';
import 'employees.dart';

const _green = Color(0xFF2E9E6B);
const _orange = Color(0xFFE8912D);
const _red = Color(0xFFE05252);

Color stateColor(Object? state) => switch ('$state') {
  'present' => _green,
  'on_break' => _orange,
  'archived' => muted,
  _ => _red,
};

String _state(Json e) => e['active'] == false ? 'archived' : '${e['attendance_state'] ?? 'absent'}';

/// Avatar with a dot showing whether the person is in today.
class PresenceAvatar extends StatelessWidget {
  const PresenceAvatar(this.employee, {super.key, this.radius = 22});
  final Json employee;
  final double radius;
  @override
  Widget build(BuildContext context) => Stack(
    clipBehavior: Clip.none,
    children: [
      avatar(employee, radius),
      PositionedDirectional(
        end: -2,
        bottom: -2,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 300),
          width: radius * .55,
          height: radius * .55,
          decoration: BoxDecoration(
            color: stateColor(_state(employee)),
            shape: BoxShape.circle,
            border: Border.all(color: Theme.of(context).colorScheme.surface, width: 2),
          ),
        ),
      ),
    ],
  );
}

/// The employee list: headline figures, search, department filters and a list or card grid.
class EmployeeDirectory extends StatefulWidget {
  const EmployeeDirectory({super.key, required this.employees, this.onAdd});
  final List<Json> employees;
  final VoidCallback? onAdd;
  @override
  State<EmployeeDirectory> createState() => _EmployeeDirectoryState();
}

class _EmployeeDirectoryState extends State<EmployeeDirectory> {
  String query = '';
  String department = '';
  bool grid = false;

  void _open(Json e) => push(context, EmployeePage(e['id'] as int));

  Widget _figure(String title, int value, Color color) => Expanded(
    child: Card(
      margin: const EdgeInsets.symmetric(horizontal: 3),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Column(
          children: [
            TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: value.toDouble()),
              duration: const Duration(milliseconds: 700),
              curve: Curves.easeOutCubic,
              builder: (_, v, _) => Text(
                '${v.round()}',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: color),
              ),
            ),
            Text(title, style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final all = widget.employees;
    final departments = {for (final e in all) '${e['department_name'] ?? ''}'}.where((d) => d.isNotEmpty).toList()
      ..sort();
    final q = query.toLowerCase();
    final shown = all.where((e) {
      if (department.isNotEmpty && e['department_name'] != department) return false;
      if (q.isEmpty) return true;
      return [
        'name',
        'employee_code',
        'job_title',
        'department_name',
        'work_email',
        'mobile_phone',
      ].any((k) => '${e[k] ?? ''}'.toLowerCase().contains(q));
    }).toList();

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: widget.onAdd == null
          ? null
          : FloatingActionButton.extended(
              heroTag: null,
              onPressed: widget.onAdd,
              icon: const Icon(Icons.person_add_alt_1),
              label: const Text('New'),
            ),
      body: RefreshIndicator(
        onRefresh: session.refresh,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
              sliver: SliverList.list(
                children: [
                  Row(
                    children: [
                      _figure('People', all.length, gold),
                      _figure('Present', all.where((e) => _state(e) == 'present').length, _green),
                      _figure('Away', all.where((e) => _state(e) != 'present').length, _red),
                      _figure('Teams', departments.length, muted),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          decoration: const InputDecoration(
                            hintText: 'Search name, code, role, phone…',
                            prefixIcon: Icon(Icons.search),
                          ),
                          onChanged: (v) => setState(() => query = v),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton.filledTonal(
                        tooltip: grid ? 'Show as list' : 'Show as cards',
                        onPressed: () => setState(() => grid = !grid),
                        icon: AnimatedSwitcher(
                          duration: const Duration(milliseconds: 250),
                          transitionBuilder: (child, a) => RotationTransition(turns: a, child: child),
                          child: Icon(grid ? Icons.view_agenda_outlined : Icons.grid_view_rounded, key: ValueKey(grid)),
                        ),
                      ),
                    ],
                  ),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final d in ['', ...departments])
                          Padding(
                            padding: const EdgeInsetsDirectional.only(end: 8, top: 8),
                            child: ChoiceChip(
                              label: Text(d.isEmpty ? 'All' : d),
                              selected: department == d,
                              onSelected: (_) => setState(() => department = d),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 4),
                ],
              ),
            ),
            if (shown.isEmpty)
              const SliverFillRemaining(hasScrollBody: false, child: Center(child: Text('No employees found')))
            else
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(12, 4, 12, 90),
                sliver: grid
                    ? SliverGrid.builder(
                        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                          maxCrossAxisExtent: 220,
                          mainAxisExtent: 190,
                          crossAxisSpacing: 8,
                          mainAxisSpacing: 8,
                        ),
                        itemCount: shown.length,
                        itemBuilder: (_, i) =>
                            FadeIn(key: ValueKey('g${shown[i]['id']}'), index: i, child: _tile(shown[i])),
                      )
                    : SliverList.builder(
                        itemCount: shown.length,
                        itemBuilder: (_, i) =>
                            FadeIn(key: ValueKey('l${shown[i]['id']}'), index: i, child: _row(shown[i])),
                      ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _row(Json e) {
    final theme = Theme.of(context);
    return Pressable(
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _open(e),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Hero(tag: 'emp${e['id']}', child: PresenceAvatar(e, radius: 26)),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${e['name']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                      Text('${e['job_title']}', style: theme.textTheme.bodySmall),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          _chip('${e['employee_code']}', gold),
                          _chip('${e['department_name']}', muted),
                          _chip(label(_state(e)), stateColor(_state(e))),
                        ],
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _tile(Json e) => Pressable(
    child: Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _open(e),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Hero(tag: 'emp${e['id']}', child: PresenceAvatar(e, radius: 32)),
              const SizedBox(height: 10),
              Text(
                '${e['name']}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
              Text(
                '${e['job_title']}',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 6),
              _chip('${e['employee_code']}', gold),
            ],
          ),
        ),
      ),
    ),
  );

  Widget _chip(String text, Color color) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
    decoration: BoxDecoration(color: color.withValues(alpha: .15), borderRadius: BorderRadius.circular(20)),
    child: Text(
      text,
      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: color),
    ),
  );
}

/// Who reports to whom, as a tree that opens and closes.
/// Org chart drawn level by level: open someone's team and it appears underneath them.
class OrgTree extends StatefulWidget {
  const OrgTree({super.key, required this.employees});
  final List<Json> employees;
  @override
  State<OrgTree> createState() => _OrgTreeState();
}

class _OrgTreeState extends State<OrgTree> {
  /// The people whose teams are open, from the top down.
  final path = <int>[];
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _toggle(int depth, int id) {
    setState(() {
      final closing = path.length > depth && path[depth] == id;
      path.length = path.length < depth ? path.length : depth;
      if (!closing) path.add(id);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients && path.length > depth) {
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 350),
          curve: Curves.easeOutCubic,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final people = widget.employees;
    final byId = {for (final e in people) e['id'] as int: e};
    final byName = {for (final e in people) '${e['name']}': e['id'] as int};
    final reports = <int, List<Json>>{};
    final roots = <Json>[];
    for (final e in people) {
      final boss = byId.containsKey(e['manager_id']) ? e['manager_id'] as int : byName['${e['manager_name'] ?? ''}'];
      if (boss == null || boss == e['id']) {
        roots.add(e);
      } else {
        reports.putIfAbsent(boss, () => []).add(e);
      }
    }
    // Anyone not reachable from the top is in a reporting loop; show them at the top level.
    final reached = <int>{};
    void reach(int id) {
      if (!reached.add(id)) return;
      for (final c in reports[id] ?? const <Json>[]) {
        reach(c['id'] as int);
      }
    }

    for (final r in [...roots]) {
      reach(r['id'] as int);
    }
    for (final e in people) {
      if (!reached.contains(e['id'])) {
        roots.add(e);
        reach(e['id'] as int);
      }
    }

    final levels = <Widget>[_level(0, roots, reports)];
    final above = <int>{};
    for (var depth = 0; depth < path.length; depth++) {
      final boss = byId[path[depth]];
      above.add(path[depth]);
      final team = [
        for (final c in reports[path[depth]] ?? const <Json>[])
          if (!above.contains(c['id'])) c,
      ];
      if (boss == null || team.isEmpty) break;
      levels.add(
        FadeIn(
          key: ValueKey('team${path[depth]}'),
          child: Column(
            children: [
              const SizedBox(height: 14),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  avatar(boss, 12),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text('${boss['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
              CustomPaint(size: const Size(double.infinity, 22), painter: _Bracket(Theme.of(context).dividerColor)),
              _level(depth + 1, team, reports),
            ],
          ),
        ),
      );
    }

    return ListView(
      controller: _scroll,
      padding: const EdgeInsets.all(12),
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                '${people.length} people • ${reports.length} managers',
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
            TextButton.icon(
              onPressed: path.isEmpty ? null : () => setState(path.clear),
              icon: const Icon(Icons.vertical_align_top, size: 18),
              label: const Text('Top level'),
            ),
          ],
        ),
        ...levels,
        const SizedBox(height: 24),
      ],
    );
  }

  Widget _level(int depth, List<Json> members, Map<int, List<Json>> reports) => LayoutBuilder(
    builder: (context, box) {
      final columns = (box.maxWidth / 180).floor().clamp(2, 6);
      final width = (box.maxWidth - 10 * (columns - 1)) / columns;
      final opened = path.length > depth ? path[depth] : null;
      return Wrap(
        alignment: WrapAlignment.center,
        spacing: 10,
        runSpacing: 10,
        children: [
          for (final e in members)
            SizedBox(
              width: width,
              child: AnimatedOpacity(
                duration: const Duration(milliseconds: 250),
                // With one team open, the rest of its row steps back.
                opacity: opened == null || opened == e['id'] ? 1 : .45,
                child: _card(e, depth, reports[e['id']]?.length ?? 0, opened == e['id']),
              ),
            ),
        ],
      );
    },
  );

  Widget _card(Json e, int depth, int team, bool open) {
    final theme = Theme.of(context);
    final id = e['id'] as int;
    return Stack(
      alignment: Alignment.topCenter,
      children: [
        Padding(
          padding: const EdgeInsets.only(top: 22),
          child: Material(
            color: theme.colorScheme.surface,
            clipBehavior: Clip.antiAlias,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(color: open ? gold : theme.dividerColor, width: open ? 1.5 : 1),
            ),
            child: Column(
              children: [
                InkWell(
                  onTap: () => push(context, EmployeePage(id)),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 30, 8, 8),
                    child: Column(
                      children: [
                        SizedBox(
                          height: 34,
                          child: Center(
                            child: Text(
                              '${e['name']}',
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13, height: 1.2),
                            ),
                          ),
                        ),
                        SizedBox(
                          height: 30,
                          child: Text(
                            '${e['job_title']}',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.center,
                            style: theme.textTheme.bodySmall?.copyWith(fontSize: 11),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (team > 0)
                  Material(
                    color: theme.colorScheme.primary.withValues(alpha: open ? 1 : .16),
                    child: InkWell(
                      key: ValueKey('team:$id'),
                      onTap: () => _toggle(depth, id),
                      child: SizedBox(
                        height: 36,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              open ? Icons.arrow_drop_down : Icons.arrow_right,
                              color: open ? theme.colorScheme.onPrimary : theme.colorScheme.primary,
                            ),
                            Text(
                              team == 1 ? '1 person' : '$team people',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                                color: open ? theme.colorScheme.onPrimary : theme.colorScheme.primary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  )
                else
                  const SizedBox(height: 36),
              ],
            ),
          ),
        ),
        PresenceAvatar(e, radius: 24),
      ],
    );
  }
}

/// The line joining a manager to the row of people below.
class _Bracket extends CustomPainter {
  _Bracket(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    final mid = size.width / 2;
    canvas.drawLine(Offset(mid, 2), Offset(mid, 11), paint);
    canvas.drawPath(
      Path()
        ..moveTo(8, size.height)
        ..quadraticBezierTo(8, 11, 19, 11)
        ..lineTo(size.width - 19, 11)
        ..quadraticBezierTo(size.width - 8, 11, size.width - 8, size.height),
      paint,
    );
  }

  @override
  bool shouldRepaint(_Bracket old) => old.color != color;
}

const _fieldIcons = {
  'employee_code': Icons.badge_outlined,
  'job_title': Icons.work_outline,
  'department_name': Icons.apartment,
  'manager_name': Icons.supervisor_account_outlined,
  'branch': Icons.location_on_outlined,
  'work_location_type': Icons.home_work_outlined,
  'work_email': Icons.email_outlined,
  'work_phone': Icons.phone_outlined,
  'mobile_phone': Icons.smartphone,
  'personal_email': Icons.alternate_email,
  'private_address': Icons.home_outlined,
  'birthday': Icons.cake_outlined,
  'gender': Icons.person_outline,
  'marital_status': Icons.favorite_border,
  'nationality': Icons.flag_outlined,
  'is_national': Icons.verified_outlined,
  'identification_id': Icons.fingerprint,
  'passport_id': Icons.menu_book_outlined,
  'visa_no': Icons.airplane_ticket_outlined,
  'visa_expire': Icons.event_busy,
  'emergency_contact': Icons.contact_emergency_outlined,
  'emergency_phone': Icons.phone_in_talk_outlined,
  'employee_type': Icons.category_outlined,
  'contract_start': Icons.event_available,
  'contract_end': Icons.event,
  'working_hours': Icons.schedule,
  'wage': Icons.payments_outlined,
  'allowances': Icons.add_card,
  'bank_iban': Icons.account_balance_outlined,
  'biometric_id': Icons.sensors,
  'attendance_state': Icons.how_to_reg_outlined,
  'country_code': Icons.public,
};

/// A titled group of a person's details; press and hold a value to copy it.
class DetailGroup extends StatelessWidget {
  const DetailGroup(this.title, this.employee, this.keys, {super.key, this.index = 0});
  final String title;
  final Json employee;
  final List<String> keys;
  final int index;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return FadeIn(
      index: index,
      child: Section(
        title,
        children: [
          for (final k in keys)
            InkWell(
              borderRadius: BorderRadius.circular(10),
              onLongPress: () {
                Clipboard.setData(ClipboardData(text: '${employee[k] ?? ''}'));
                toast(context, '${label(k)} copied');
              },
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(
                  children: [
                    Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                        color: theme.colorScheme.primary.withValues(alpha: .12),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Icon(_fieldIcons[k] ?? Icons.info_outline, size: 18, color: theme.colorScheme.primary),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(label(k), style: theme.textTheme.bodySmall),
                          Text(readable(k, employee[k]), style: const TextStyle(fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
