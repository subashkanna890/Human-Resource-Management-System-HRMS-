import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/company.dart';

void main() {
  final data = <String, dynamic>{
    'companies': [
      {'id': 1, 'country_code': 'IN'},
      {'id': 2, 'country_code': 'SA'},
    ],
    'employees': [
      {'id': 10, 'company_id': 1, 'attendance_state': 'present'},
      {'id': 20, 'company_id': 2, 'attendance_state': 'present'},
    ],
    'leaves': [
      {'employee_id': 10, 'state': 'confirm'},
      {'employee_id': 20, 'state': 'confirm'},
    ],
    'payslips': [
      {'company_id': 2},
    ],
    'holidays': [
      {'country_code': 'IN'},
      {'country_code': 'SA'},
    ],
  };

  test('one company sees only its own records and counts', () {
    final one = scopeToCompany(data, 1);
    expect((one['employees'] as List).single['id'], 10);
    expect((one['leaves'] as List).single['employee_id'], 10);
    expect(one['payslips'], isEmpty);
    expect((one['holidays'] as List).single['country_code'], 'IN');
    expect(one['kpis']['total_employees'], 1);
    expect(one['kpis']['pending_leaves'], 1);
  });

  test('all companies leaves the data alone', () => expect(scopeToCompany(data, 0), same(data)));
}
