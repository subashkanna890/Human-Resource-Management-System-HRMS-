import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/company_info.dart';

void main() {
  test('reads address and logo from the company record', () {
    final det = companyDetails({
      'statutory_config_json': '{"company_details": {"street": "1 MG Road", "city": "Bengaluru", "zip": ""}}',
    });
    expect(companyAddress(det), '1 MG Road, Bengaluru');
    expect(logoBytes('data:image/png;base64,AAAA'), isNotNull);
    expect(logoBytes('data:image/svg+xml;base64,AAAA'), isNull);
    expect(companyDetails({'statutory_config_json': 'broken'}), isEmpty);
  });
}
