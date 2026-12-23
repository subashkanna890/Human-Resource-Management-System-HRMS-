import 'dart:convert';
import 'dart:typed_data';

/// Address, contact details and logo, which the server keeps inside statutory_config_json.
Map<String, dynamic> companyDetails(Map<String, dynamic> company) {
  try {
    final config = jsonDecode('${company['statutory_config_json'] ?? '{}'}') as Map;
    return Map<String, dynamic>.from(config['company_details'] as Map? ?? const {});
  } catch (_) {
    return {};
  }
}

String companyAddress(Map<String, dynamic> details) => [
  for (final k in ['street', 'street2', 'city', 'state', 'zip'])
    if ('${details[k] ?? ''}'.trim().isNotEmpty) '${details[k]}'.trim(),
].join(', ');

/// The picture inside a "data:image/...;base64," address. SVG logos cannot be drawn here.
Uint8List? logoBytes(dynamic url) {
  final s = '${url ?? ''}';
  if (!s.startsWith('data:image') || s.startsWith('data:image/svg')) return null;
  try {
    return base64Decode(s.substring(s.indexOf(',') + 1));
  } catch (_) {
    return null;
  }
}
