import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'files.dart';
import 'screens/approvals.dart';
import 'screens/attendance.dart';
import 'screens/dashboard.dart';
import 'screens/employees.dart';
import 'screens/hrdesk.dart';
import 'screens/operations.dart';
import 'screens/payroll.dart';
import 'screens/reports.dart';
import 'screens/mail.dart';
import 'screens/settings.dart';
import 'screens/timeoff.dart';
import 'theme.dart';
import 'ui.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await session.init();
  runApp(const HrmsApp());
}

class HrmsApp extends StatelessWidget {
  const HrmsApp({super.key});
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: session,
    builder: (context, _) => MaterialApp(
      // A new key per login state drops any pages left open by the previous user.
      key: ValueKey(session.token),
      title: 'Aixobee',
      debugShowCheckedModeBanner: false,
      theme: appTheme(Brightness.light),
      darkTheme: appTheme(Brightness.dark),
      themeMode: session.themeMode,
      builder: (context, child) => ColoredBox(
        color: Theme.of(context).scaffoldBackgroundColor,
        child: SafeArea(top: false, left: false, right: false, child: child!),
      ),
      home: session.loggedIn ? const Shell() : const LoginPage(),
    ),
  );
}

// ---------------------------------------------------------------- login

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;

  Future<void> _login() async {
    if (_email.text.trim().isEmpty || _password.text.isEmpty) {
      toast(context, 'Enter your login and password', error: true);
      return;
    }
    setState(() => _busy = true);
    try {
      await session.login(_email.text, _password.text);
    } catch (e) {
      if (mounted) toast(context, '$e', error: true);
    }
    if (mounted) setState(() => _busy = false);
  }

  void _serverDialog() => openForm(
    context,
    'Server Address',
    [
      F(
        'url',
        title: 'HRMS server URL',
        initial: session.server,
        required: true,
        hint: 'e.g. https://hr.yourcompany.com or http://192.168.1.10:8001',
      ),
    ],
    (v) async {
      await session.setServer(v['url'] as String);
      await session.get('/health');
    },
    done: 'Connected',
    refresh: false,
  );

  Future<void> _careers() async => push(context, const CareersPage());

  bool _hide = true;

  Widget _hero() => Padding(
    padding: const EdgeInsets.fromLTRB(24, 20, 24, 56),
    child: SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Align(alignment: AlignmentDirectional.centerStart, child: Wordmark()),
              ),
              IconButton(
                tooltip: 'Server',
                onPressed: _serverDialog,
                icon: const Icon(Icons.dns_outlined, color: muted, size: 20),
              ),
            ],
          ),
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          NavyBackdrop(child: _hero()),
          Transform.translate(
            offset: const Offset(0, -30),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: AutofillGroup(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          'Sign in',
                          style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 18),
                        TextField(
                          controller: _email,
                          autofillHints: const [AutofillHints.username],
                          keyboardType: TextInputType.emailAddress,
                          textInputAction: TextInputAction.next,
                          decoration: const InputDecoration(
                            labelText: 'Email or login ID',
                            prefixIcon: Icon(Icons.person_outline),
                          ),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _password,
                          obscureText: _hide,
                          autofillHints: const [AutofillHints.password],
                          decoration: InputDecoration(
                            labelText: 'Password',
                            prefixIcon: const Icon(Icons.lock_outline),
                            suffixIcon: IconButton(
                              icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                              onPressed: () => setState(() => _hide = !_hide),
                            ),
                          ),
                          onSubmitted: (_) => _login(),
                        ),
                        const SizedBox(height: 18),
                        FilledButton.icon(
                          onPressed: _busy ? null : _login,
                          icon: const Icon(Icons.arrow_forward, size: 18),
                          iconAlignment: IconAlignment.end,
                          label: Text(_busy ? 'Signing in…' : 'Sign in'),
                        ),
                        const SizedBox(height: 10),
                        TextButton(
                          onPressed: () => forgotPassword(context, _email.text),
                          child: const Text('Forgot password?'),
                        ),
                        TextButton(onPressed: _careers, child: const Text('Careers')),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Public job board, same as the web portal before sign-in.
class CareersPage extends StatelessWidget {
  const CareersPage({super.key});

  Future<void> _apply(BuildContext context, Json j) async {
    ({String name, String content})? resume;
    if (await confirm(context, 'Attach your resume?', 'A PDF or Word file, up to 5 MB.') && context.mounted) {
      if (!await act(context, () async => resume = await pickDocument(images: false), refresh: false)) return;
    }
    if (!context.mounted) return;
    await openForm(
      context,
      'Apply: ${j['name']}',
      [
        F('partner_name', title: 'Full name', required: true),
        F('email_from', title: 'Email', required: true),
        F('phone'),
        F.num_('salary_expected', title: 'Expected salary'),
      ],
      (v) => session.post('/recruitment/applicants', {
        ...v,
        'job_name': j['name'],
        'company_id': j['company_id'],
        if (resume != null) 'resume_name': resume!.name,
        if (resume != null) 'resume': resume!.content,
      }),
      done: 'Application submitted',
      refresh: false,
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Open Positions')),
    body: Loader<List<Json>>(
      load: () async => rows((await session.get('/public/jobs') as Json)['jobs']),
      builder: (context, jobs, reload) {
        final open = jobs.where((j) => j['is_published'] == true).toList();
        return CardList(
          items: open,
          onRefresh: reload,
          empty: 'No open positions',
          card: (j) => RecordCard(
            title: '${j['name']}',
            lines: ['${j['location']}', '${j['description'] ?? ''}'],
            actions: [Action_('Apply', () => _apply(context, j), icon: Icons.send)],
          ),
        );
      },
    ),
  );
}

// ---------------------------------------------------------------- shell

const _translations = {
  'en': [
    'Dashboard',
    'Employees',
    'Attendances',
    'Time Off',
    'Payroll',
    'Recruitment',
    'Expenses',
    'Timesheets & Fleet',
    'Separation & EOSB',
    'Companies',
    'Settings',
    'Sign out',
  ],
  'ar': [
    'لوحة التحكم',
    'الموظفون',
    'الحضور والانصراف',
    'الإجازات',
    'الرواتب',
    'التوظيف',
    'المصروفات',
    'الجداول الزمنية والأسطول',
    'نهاية الخدمة والتسوية',
    'إعداد الدول المتعددة',
    'الإعدادات',
    'تسجيل الخروج',
  ],
  'hi': [
    'डैशबोर्ड',
    'कर्मचारी',
    'उपस्थिति',
    'अवकाश',
    'वेतन',
    'भर्ती',
    'खर्च',
    'टाइमशीट और वाहन',
    'सेवा समाप्ति',
    'कंपनियाँ',
    'सेटिंग्स',
    'साइन आउट',
  ],
  'es': [
    'Panel',
    'Empleados',
    'Asistencias',
    'Ausencias',
    'Nómina',
    'Reclutamiento',
    'Gastos',
    'Horas y flota',
    'Bajas y finiquito',
    'Empresas',
    'Ajustes',
    'Cerrar sesión',
  ],
  'fr': [
    'Tableau de bord',
    'Employés',
    'Présences',
    'Congés',
    'Paie',
    'Recrutement',
    'Dépenses',
    'Feuilles de temps et flotte',
    'Départs',
    'Sociétés',
    'Paramètres',
    'Déconnexion',
  ],
  'de': [
    'Übersicht',
    'Mitarbeiter',
    'Anwesenheit',
    'Abwesenheit',
    'Lohnabrechnung',
    'Recruiting',
    'Spesen',
    'Zeiterfassung & Fuhrpark',
    'Austritte',
    'Unternehmen',
    'Einstellungen',
    'Abmelden',
  ],
  'zh': ['仪表板', '员工', '考勤', '休假', '薪资', '招聘', '报销', '工时与车队', '离职结算', '公司', '设置', '退出'],
  'ja': ['ダッシュボード', '従業員', '勤怠', '休暇', '給与', '採用', '経費', '工数と車両', '退職精算', '会社', '設定', 'ログアウト'],
  'pt': [
    'Painel',
    'Funcionários',
    'Presenças',
    'Folgas',
    'Folha de pagamento',
    'Recrutamento',
    'Despesas',
    'Horas e frota',
    'Rescisões',
    'Empresas',
    'Configurações',
    'Sair',
  ],
  'ru': [
    'Панель',
    'Сотрудники',
    'Посещаемость',
    'Отпуска',
    'Зарплата',
    'Подбор',
    'Расходы',
    'Табели и автопарк',
    'Увольнения',
    'Компании',
    'Настройки',
    'Выйти',
  ],
};

const _languageNames = {
  'en': 'English',
  'ar': 'العربية',
  'hi': 'हिन्दी',
  'es': 'Español',
  'fr': 'Français',
  'de': 'Deutsch',
  'zh': '中文',
  'ja': '日本語',
  'pt': 'Português',
  'ru': 'Русский',
};

const _serverModules = [
  'home',
  'employees',
  'attendance',
  'timeoff',
  'payroll',
  'recruitment',
  'expenses',
  'timesheets_fleet',
  'separation',
  'companies',
  'settings',
];

const _moduleOrder = [
  'home',
  'approvals',
  'employees',
  'attendance',
  'timeoff',
  'payroll',
  'recruitment',
  'expenses',
  'timesheets_fleet',
  'separation',
  ...['hr_requests', 'hr_onboarding', 'hr_training', 'hr_hiring', 'hr_settlement', 'hr_setup'],
  'reports',
  'companies',
  'settings',
];

const _icons = {
  'home': Icons.dashboard_outlined,
  'approvals': Icons.fact_check_outlined,
  'employees': Icons.people_outline,
  'attendance': Icons.schedule,
  'timeoff': Icons.event_available,
  'payroll': Icons.account_balance_wallet_outlined,
  'recruitment': Icons.work_outline,
  'expenses': Icons.receipt_long_outlined,
  'timesheets_fleet': Icons.local_shipping_outlined,
  'separation': Icons.person_off_outlined,
  'reports': Icons.bar_chart,
  'companies': Icons.apartment,
  'settings': Icons.settings_outlined,
  ...hrDeskIcons,
};

/// Approvals and Reports are app pages added to the modules the server allows.
List<String> appModules() => [
  ...session.modules.where((m) => m != 'employees' || session.role != 'employee'),
  'reports',
  if (session.role != 'system_admin') 'approvals',
  ...hrDeskModules(),
];

String moduleTitle(String id) {
  if (hrDeskTitles.containsKey(id)) return hrDeskTitles[id]!;
  if (id == 'approvals') return session.lang == 'ar' ? 'الموافقات' : 'Approvals';
  if (id == 'reports') return session.lang == 'ar' ? 'التقارير' : 'Reports';
  return (_translations[session.lang] ?? _translations['en']!)[_serverModules.indexOf(id)];
}

class Shell extends StatefulWidget {
  const Shell({super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  String active = 'home';
  String? page; // picked from a dropdown in the side menu
  final _open = <String>{}; // side menu entries whose dropdown is showing
  final _scaffold = GlobalKey<ScaffoldState>();
  Object? error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => error = null);
    try {
      await session.refresh();
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  void go(String id) {
    if (!appModules().contains(id)) return;
    setState(() {
      active = id;
      page = null;
    });
  }

  // Deliberately not const: a const screen is not redrawn when the data changes.
  Widget _body() => switch (active) {
    'employees' => EmployeesScreen(page: page),
    'attendance' => AttendanceScreen(page: page),
    'timeoff' => TimeOffScreen(page: page),
    'payroll' => PayrollScreen(page: page),
    'recruitment' => RecruitmentScreen(),
    'expenses' => ExpensesScreen(),
    'timesheets_fleet' => TimesheetsScreen(),
    'separation' => SeparationScreen(),
    'companies' => CompaniesScreen(),
    'settings' => SettingsScreen(),
    'approvals' => ApprovalsScreen(),
    'reports' => ReportsScreen(),
    _ => hrDeskTitles.containsKey(active) ? hrDeskScreen(active) : DashboardScreen(go: go),
  };

  /// Navy side menu; the current page is marked in gold and entries slide in.
  Widget _drawer() {
    final allowed = _moduleOrder.where(appModules().contains).toList();
    final name = '${session.user['name']}'.replaceFirst(RegExp(r'\s*\(.*\)\s*$'), '');
    final role = '${session.user['role']}';
    return AnnotatedRegion<SystemUiOverlayStyle>(
      // White clock and battery icons over the navy menu.
      value: SystemUiOverlayStyle.light,
      child: Drawer(
        backgroundColor: navy,
        child: NavyBackdrop(
          child: SafeArea(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Wordmark(size: 20),
                      const SizedBox(height: 18),
                      Row(
                        children: [
                          CircleAvatar(
                            radius: 22,
                            backgroundColor: gold,
                            foregroundColor: navy,
                            child: Text(
                              name.trim().isEmpty ? '?' : name.trim()[0].toUpperCase(),
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  name,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w800,
                                    fontSize: 15,
                                  ),
                                ),
                                if (role != name) Text(role, style: const TextStyle(color: muted, fontSize: 12)),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                Divider(height: 1, color: Colors.white.withValues(alpha: .12)),
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(10),
                    child: Column(
                      children: [
                        for (final (i, id) in allowed.indexed)
                          FadeIn(
                            index: i,
                            child: Column(children: [_entry(id), if (_open.contains(id)) ..._subEntries(id)]),
                          ),
                      ],
                    ),
                  ),
                ),
                Divider(height: 1, color: Colors.white.withValues(alpha: .12)),
                Padding(
                  padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      DropdownButtonHideUnderline(
                        child: DropdownButton<String>(
                          value: session.lang,
                          isExpanded: true,
                          dropdownColor: navyButton,
                          iconEnabledColor: muted,
                          style: const TextStyle(color: Colors.white, fontSize: 14),
                          items: [
                            for (final e in _languageNames.entries)
                              DropdownMenuItem(
                                value: e.key,
                                child: Row(
                                  children: [
                                    const Icon(Icons.language, color: muted, size: 20),
                                    const SizedBox(width: 12),
                                    Text(e.value),
                                  ],
                                ),
                              ),
                          ],
                          onChanged: (v) => session.setLang(v!),
                        ),
                      ),
                      const SizedBox(height: 8),
                      TextButton.icon(
                        style: TextButton.styleFrom(foregroundColor: Colors.white),
                        onPressed: () => openForm(context, 'Change password', [
                          F('current_password', type: FieldType.password, required: true),
                          F('new_password', type: FieldType.password, required: true, hint: 'At least 8 characters'),
                        ], (v) => session.changePassword('${v['current_password']}', '${v['new_password']}')),
                        icon: const Icon(Icons.key, size: 18),
                        label: const Text('Change password'),
                      ),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          side: BorderSide(color: Colors.white.withValues(alpha: .3)),
                        ),
                        onPressed: session.logout,
                        icon: const Icon(Icons.logout, size: 18),
                        label: Text((_translations[session.lang] ?? _translations['en']!).last),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _entry(String id) {
    final selected = id == active;
    final color = selected ? navy : Colors.white;
    return Builder(
      builder: (context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Material(
          color: selected ? gold : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
          child: ListTile(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            leading: Icon(_icons[id], color: selected ? navy : muted),
            title: Text(
              moduleTitle(id),
              style: TextStyle(color: color, fontWeight: selected ? FontWeight.w800 : FontWeight.w600, fontSize: 14),
            ),
            trailing: _dropdowns.contains(id)
                ? Icon(_open.contains(id) ? Icons.expand_less : Icons.expand_more, color: selected ? navy : muted)
                : null,
            onTap: () {
              if (_dropdowns.contains(id)) {
                setState(() => _open.contains(id) ? _open.remove(id) : _open.add(id));
              } else {
                Navigator.pop(context);
                go(id);
              }
            },
          ),
        ),
      ),
    );
  }

  static const _dropdowns = {'employees', 'attendance', 'timeoff', 'payroll', 'reports'};

  List<TabPage> _pages(String id) => switch (id) {
    'employees' => EmployeesScreen().pages(context),
    'attendance' => AttendanceScreen().pages(context),
    _ => TimeOffScreen().pages(context),
  };

  /// The pages under each dropdown, listed in the menu itself.
  List<Widget> _subEntries(String id) {
    (String, VoidCallback) entry(String title) => (
      title,
      () => setState(() {
        active = id;
        page = title;
      }),
    );
    String? current;
    final Map<String, List<(String, VoidCallback)>> groups;
    if (id == 'reports') {
      groups = {
        for (final g in {for (final r in visibleReports()) r.group})
          g: [
            for (final r in visibleReports().where((r) => r.group == g)) (r.title, () => push(context, ReportPage(r))),
          ],
      };
    } else if (id == 'payroll') {
      if (active == id) current = payrollPage(page).title;
      groups = {
        for (final g in payrollMenu().entries) g.key: [for (final p in g.value) entry(p.title)],
      };
    } else {
      final pages = _pages(id);
      if (active == id) current = pickPage(pages, page).title;
      groups = {
        '': [for (final p in pages) entry(p.title)],
      };
    }
    return [
      for (final g in groups.entries) ...[
        if (g.key.isNotEmpty)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: Padding(
              padding: const EdgeInsetsDirectional.only(start: 56, top: 10, bottom: 4),
              child: Text(
                g.key.toUpperCase(),
                style: const TextStyle(color: muted, fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1.4),
              ),
            ),
          ),
        for (final (title, open) in g.value)
          Builder(
            builder: (context) => Material(
              color: title == current ? Colors.white.withValues(alpha: .1) : Colors.transparent,
              borderRadius: BorderRadius.circular(8),
              child: ListTile(
                key: ValueKey('sub:$id:$title'),
                dense: true,
                visualDensity: VisualDensity.compact,
                contentPadding: const EdgeInsetsDirectional.only(start: 56, end: 12),
                title: Text(
                  title,
                  style: TextStyle(
                    color: title == current ? gold : Colors.white,
                    fontSize: 13,
                    fontWeight: title == current ? FontWeight.w800 : FontWeight.w500,
                  ),
                ),
                onTap: () {
                  Navigator.pop(context);
                  open();
                },
              ),
            ),
          ),
      ],
    ];
  }

  /// Bottom bar for the two roles that use the app on the move.
  Widget? _bottomBar() {
    final ar = session.lang == 'ar';
    final items = switch (session.role) {
      'employee' => [
        ('home', moduleTitle('home'), Icons.home_outlined),
        ('attendance', moduleTitle('attendance'), Icons.schedule),
        ('timeoff', moduleTitle('timeoff'), Icons.event_available),
        ('payroll', ar ? moduleTitle('payroll') : 'Payslips', Icons.receipt_long_outlined),
        ('profile', ar ? 'ملفي' : 'Profile', Icons.person_outline),
      ],
      'manager' => [
        ('home', moduleTitle('home'), Icons.home_outlined),
        ('approvals', moduleTitle('approvals'), Icons.fact_check_outlined),
        ('employees', ar ? 'الفريق' : 'Team', Icons.people_outline),
        ('attendance', moduleTitle('attendance'), Icons.schedule),
        ('more', ar ? 'المزيد' : 'More', Icons.menu),
      ],
      _ => const <(String, String, IconData)>[],
    };
    if (items.isEmpty) return null;
    var selected = items.indexWhere((i) => i.$1 == active);
    if (selected < 0) {
      // Employee pages outside the bar are opened from the menu, so the bar steps aside.
      selected = items.indexWhere((i) => i.$1 == 'more');
      if (selected < 0) return null;
    }
    return NavigationBar(
      selectedIndex: selected,
      onDestinationSelected: (i) {
        switch (items[i].$1) {
          case 'profile':
            push(context, EmployeePage(session.employeeId));
          case 'more':
            _scaffold.currentState?.openDrawer();
          case final id:
            go(id);
        }
      },
      destinations: [for (final i in items) NavigationDestination(icon: Icon(i.$3), label: i.$2)],
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: session,
    builder: (context, _) => PopScope(
      canPop: active == 'home',
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) go('home');
      },
      child: Directionality(
        textDirection: session.lang == 'ar' ? TextDirection.rtl : TextDirection.ltr,
        child: Scaffold(
          key: _scaffold,
          bottomNavigationBar: session.data.isEmpty ? null : _bottomBar(),
          appBar: AppBar(
            title: Text(active == 'payroll' ? payrollPage(page).title : page ?? moduleTitle(active)),
            actions: [
              PopupMenuButton<int>(
                tooltip: 'Company',
                initialValue: session.company,
                onSelected: (c) => act(context, () => session.setCompany(c), refresh: false),
                itemBuilder: (_) => [
                  const PopupMenuItem(value: 0, child: Text('All companies')),
                  for (final c in session.companies) PopupMenuItem(value: c['id'] as int, child: Text('${c['name']}')),
                ],
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.apartment, size: 18),
                      const SizedBox(width: 4),
                      ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 110),
                        child: Text(
                          session.company == 0 ? 'All' : session.companyName,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              IconButton(
                icon: Badge(
                  isLabelVisible: session.list('notifications').any((n) => n['read'] != true),
                  child: const Icon(Icons.notifications_outlined),
                ),
                onPressed: () => push(context, const NotificationsPage()),
              ),
            ],
          ),
          drawer: _drawer(),
          body: session.data.isEmpty
              ? Center(
                  child: error == null
                      ? const CircularProgressIndicator()
                      : Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text('$error', textAlign: TextAlign.center),
                              const SizedBox(height: 12),
                              FilledButton(onPressed: _load, child: const Text('Retry')),
                              TextButton(onPressed: session.logout, child: const Text('Sign out')),
                            ],
                          ),
                        ),
                )
              : AnimatedSwitcher(
                  duration: const Duration(milliseconds: 250),
                  child: KeyedSubtree(key: ValueKey('$active$page${session.company}'), child: _body()),
                ),
        ),
      ),
    ),
  );
}
