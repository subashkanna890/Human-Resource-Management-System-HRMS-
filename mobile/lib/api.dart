import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'company.dart';

typedef Json = Map<String, dynamic>;

List<Json> rows(dynamic v) => v is List ? v.map((e) => Map<String, dynamic>.from(e as Map)).toList() : <Json>[];

class ApiError implements Exception {
  ApiError(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Single app-wide session: server address, login, and the `/bootstrap` cache.
/// Public hosts get https: a server redirecting http to https breaks POST requests.
/// Plain http is kept only for LAN, USB and emulator addresses.
String normalizeServer(String url) {
  var v = url.trim().replaceAll(RegExp(r'[#?].*$'), '').replaceAll(RegExp(r'/+$'), '');
  v = v.replaceFirst(RegExp(r'^https?://', caseSensitive: false), '');
  final host = v.split('/').first.split(':').first;
  final local =
      host == 'localhost' ||
      RegExp(r'^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d').hasMatch(host) &&
          RegExp(r'^[\d.]+$').hasMatch(host);
  return '${local ? 'http' : 'https'}://$v';
}

class Session extends ChangeNotifier {
  String server = const String.fromEnvironment('API_URL', defaultValue: 'https://16-179-192-124.sslip.io');
  String? token;
  Json user = {};
  Json data = {};

  /// 0 means all companies.
  int company = 0;
  List<Json> companies = [];
  final ThemeMode themeMode = ThemeMode.dark;
  String lang = 'en';
  late SharedPreferences _prefs;

  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    server = normalizeServer(_prefs.getString('server') ?? server);
    token = _prefs.getString('token');
    lang = _prefs.getString('lang') ?? 'en';
    final u = _prefs.getString('user');
    if (u != null) user = jsonDecode(u) as Json;
    company = _prefs.getInt('company') ?? 0;
  }

  bool get loggedIn => token != null;
  String get role => (user['role_key'] ?? 'employee').toString();
  int get employeeId => (user['employee_id'] as num?)?.toInt() ?? 0;
  List<String> get modules {
    final allowed = List<String>.from(user['allowed_modules'] ?? const ['home']);
    // Turning on "view employees" under Access Rights adds the menu entry.
    if (!allowed.contains('employees') && can('employees', 'view')) allowed.insert(1, 'employees');
    return allowed;
  }

  bool can(String module, String action) {
    final perms = user['permissions'];
    if (perms is! Map) return false;
    final m = perms[module];
    return m is Map && m[action] == true;
  }

  List<Json> list(String key) => rows(data[key]);

  Uri _uri(String path, [Map<String, String>? query]) {
    final base = server.trim().replaceAll(RegExp(r'/+$'), '');
    final u = Uri.parse('$base/api/v1$path');
    if (query == null || query.isEmpty) return u;
    return u.replace(queryParameters: {...u.queryParameters, ...query});
  }

  Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (token != null) 'Authorization': 'Bearer $token',
  };

  Future<http.Response> _send(String method, String path, Object? body, Map<String, String>? query) async {
    if (company != 0 && path.startsWith('/payroll')) {
      query = {...?query, 'company_id': '$company'};
      if (body is Map) body = {...body, 'company_id': company};
    }
    final req = http.Request(method, _uri(path, query))..headers.addAll(_headers);
    if (body != null) req.body = jsonEncode(body);
    late http.Response res;
    try {
      res = await http.Response.fromStream(await req.send().timeout(const Duration(seconds: 30)));
    } catch (_) {
      throw ApiError('Cannot reach server at $server. Check the server address and your network.');
    }
    // The session ended (expired, or the password changed): back to the sign-in screen.
    if (res.statusCode == 401 && token != null && path != '/auth/login') await logout();
    if (res.statusCode >= 400) {
      var msg = 'HTTP ${res.statusCode}';
      try {
        final d = (jsonDecode(utf8.decode(res.bodyBytes)) as Map)['detail'];
        if (d is String) {
          msg = d;
        } else if (d is List) {
          msg = d.map((e) => e is Map ? '${(e['loc'] as List?)?.last}: ${e['msg']}' : '$e').join('\n');
        } else if (d != null) {
          msg = d is Map ? '${d['message'] ?? d.values.join(', ')}' : '$d';
        }
      } catch (_) {}
      throw ApiError(msg);
    }
    return res;
  }

  Future<dynamic> call(String method, String path, {Object? body, Map<String, String>? query}) async {
    final res = await _send(method, path, body, query);
    return jsonDecode(utf8.decode(res.bodyBytes));
  }

  Future<dynamic> get(String path, [Map<String, String>? query]) => call('GET', path, query: query);
  Future<dynamic> post(String path, [Object? body, Map<String, String>? query]) =>
      call('POST', path, body: body, query: query);
  Future<dynamic> put(String path, Object body) => call('PUT', path, body: body);
  Future<dynamic> patch(String path, [Object? body, Map<String, String>? query]) =>
      call('PATCH', path, body: body, query: query);
  Future<dynamic> delete(String path) => call('DELETE', path);

  /// Downloads a server file (PDF / CSV / XLS) and opens it with the phone's viewer.
  Future<void> openFile(String path, String filename, [Map<String, String>? query]) async {
    final res = await _send('GET', path, null, query);
    await saveAndOpen(res.bodyBytes, filename);
  }

  Future<void> saveAndOpen(List<int> bytes, String filename) async {
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/${filename.replaceAll(RegExp(r'[^A-Za-z0-9._-]+'), '_')}');
    await file.writeAsBytes(bytes);
    final r = await OpenFilex.open(file.path);
    if (r.type != ResultType.done) {
      throw ApiError('File downloaded, but no app on this phone can open it (${r.message}).');
    }
  }

  Future<void> setServer(String url) async {
    final v = normalizeServer(url);
    server = v;
    await _prefs.setString('server', v);
    notifyListeners();
  }

  Future<void> login(String email, String password) async {
    final res = await post('/auth/login', {'email': email.trim(), 'password': password}) as Json;
    token = res['access_token'] as String;
    user = res['user'] as Json;
    company = 0;
    await _prefs.setString('token', token!);
    await _prefs.setString('user', jsonEncode(user));
    await _prefs.remove('company');
    data = {};
    notifyListeners();
  }

  Future<void> changePassword(String current, String next) async {
    final res = await post('/auth/change-password', {'current_password': current, 'new_password': next}) as Json;
    token = res['access_token'] as String;
    await _prefs.setString('token', token!);
  }

  Future<void> logout() async {
    token = null;
    user = {};
    data = {};
    await _prefs.remove('token');
    await _prefs.remove('user');
    await _prefs.remove('company');
    notifyListeners();
  }

  /// Picks up access rights changed since signing in.
  Future<void> _reloadAccess() async {
    final me = await get('/auth/me') as Json;
    user = {...user, 'permissions': me['permissions'], 'allowed_modules': me['allowed_modules']};
    await _prefs.setString('user', jsonEncode(user));
  }

  Future<void> refresh() async {
    await _reloadAccess();
    final all = await get('/bootstrap', {'country': 'ALL'}) as Json;
    // Kept unfiltered for the company selector and the Companies page.
    companies = [for (final c in (all['companies'] as List? ?? const [])) Map<String, dynamic>.from(c as Map)];
    data = scopeToCompany(all, company);
    notifyListeners();
  }

  Future<void> setCompany(int id) async {
    company = id;
    await _prefs.setInt('company', id);
    await refresh();
  }

  /// Narrows a list fetched outside bootstrap to the selected company's employees.
  List<Json> inCompany(List<Json> items) {
    if (company == 0) return items;
    final ids = {for (final e in (data['employees'] as List? ?? const [])) (e as Map)['id']};
    return items.where((i) => ids.contains(i['employee_id'])).toList();
  }

  String get companyName =>
      '${companies.where((c) => c['id'] == company).map((c) => c['name']).firstOrNull ?? 'All companies'}';

  Future<void> setLang(String l) async {
    lang = l;
    await _prefs.setString('lang', l);
    notifyListeners();
  }
}

final session = Session();
