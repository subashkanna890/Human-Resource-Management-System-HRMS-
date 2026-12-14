/// The server returns every company's records (country=ALL); these are narrowed to one company.
Map<String, dynamic> scopeToCompany(Map<String, dynamic> data, int companyId) {
  if (companyId == 0) return data;
  List<Map<String, dynamic>> all(String key) => [
    for (final r in (data[key] as List? ?? const [])) Map<String, dynamic>.from(r as Map),
  ];
  final company = all('companies').where((c) => c['id'] == companyId).firstOrNull;
  if (company == null) return data;

  List<Map<String, dynamic>> own(String key) => all(key).where((r) => r['company_id'] == companyId).toList();
  final employees = own('employees');
  final ids = {for (final e in employees) e['id']};
  List<Map<String, dynamic>> byEmployee(String key) => all(key).where((r) => ids.contains(r['employee_id'])).toList();
  List<Map<String, dynamic>> byCountry(String key) => all(key).where((r) {
    final c = r['country_code'];
    return c == null || c == '' || c == 'ALL' || c == company['country_code'];
  }).toList();

  final leaves = byEmployee('leaves');
  final payslips = own('payslips');
  final applicants = own('applicants');
  final active = employees.where((e) => e['active'] != false);

  return {
    ...data,
    'employees': employees,
    for (final k in ['departments', 'jobs', 'devices', 'fleet']) k: own(k),
    'applicants': applicants,
    'payslips': payslips,
    'leaves': leaves,
    for (final k in [
      'attendances',
      'attendance_corrections',
      'leave_allocations',
      'work_entries',
      'expenses',
      'timesheets',
      'separations',
    ])
      k: byEmployee(k),
    'holidays': byCountry('holidays'),
    'leave_types': byCountry('leave_types'),
    'kpis': {
      'total_employees': active.length,
      'present_today': active.where((e) => e['attendance_state'] == 'present').length,
      'pending_leaves': leaves.where((l) => l['state'] == 'confirm' || l['state'] == 'validate1').length,
      'total_payslips': payslips.length,
      'open_applicants': applicants.length,
    },
  };
}
