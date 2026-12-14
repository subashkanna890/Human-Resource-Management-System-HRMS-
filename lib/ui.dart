import 'dart:convert';

import 'package:flutter/material.dart';

import 'api.dart';
import 'screens/employees.dart' show pickImageDataUrl;
import 'company_info.dart';
import 'theme.dart';
import 'widgets.dart';

// ---------------------------------------------------------------- formatting

const _acronyms = {
  'ctc',
  'epf',
  'esi',
  'gps',
  'hr',
  'ip',
  'id',
  'lwf',
  'pan',
  'pf',
  'pt',
  'tds',
  'uan',
  'iban',
  'ot',
  'wps',
};

String label(String key) => key
    .replaceAll('_', ' ')
    .split(' ')
    .where((w) => w.isNotEmpty && w.toLowerCase() != 'json')
    .map((w) => _acronyms.contains(w.toLowerCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.substring(1))
    .join(' ');

/// A value as a person would write it: "new_regime" is "New regime", 1680000 is "1,680,000".
String readable(String key, dynamic v) {
  if (v is String && RegExp(r'^[a-z]+(_[a-z0-9]+)*$').hasMatch(v)) {
    return '${v[0].toUpperCase()}${v.substring(1).replaceAll('_', ' ')}';
  }
  if (v is num && v.abs() >= 1000 && !RegExp('year|code|number|_id|pin').hasMatch(key)) {
    final text = money(v);
    return text.endsWith('.00') ? text.substring(0, text.length - 3) : text;
  }
  return show(v);
}

/// Objects and lists, also when the server sends them as JSON text.
dynamic unpack(dynamic v) {
  if (v is String && (v.startsWith('{') || v.startsWith('['))) {
    try {
      return jsonDecode(v);
    } on FormatException {
      return v;
    }
  }
  return v;
}

/// Never prints code: an object becomes "Name: value" lines.
String show(dynamic value) {
  final v = unpack(value);
  if (v == null || v == '' || (v is Map && v.isEmpty) || (v is List && v.isEmpty)) return '—';
  if (v is Map) return v.entries.map((e) => '${label('${e.key}')}: ${show(e.value)}').join('\n');
  if (v is List) return v.map(show).join(v.any((e) => e is Map) ? '\n\n' : ', ');
  if (v is bool) return v ? 'Yes' : 'No';
  if (v is double) {
    if (v == v.roundToDouble()) return v.toInt().toString();
    // Rates such as 0.0075 must not be rounded to 0.01.
    return v.abs() < 1 ? v.toStringAsFixed(4).replaceFirst(RegExp(r'0+$'), '') : v.toStringAsFixed(2);
  }
  return v.toString();
}

String money(dynamic v, [String currency = '']) {
  final n = (v as num?)?.toDouble() ?? 0;
  final parts = n.abs().toStringAsFixed(2).split('.');
  final whole = parts[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
  return '${currency.isEmpty ? '' : '$currency '}${n < 0 ? '-' : ''}$whole.${parts[1]}';
}

String today() => DateTime.now().toIso8601String().substring(0, 10);

// ---------------------------------------------------------------- feedback

void toast(BuildContext context, String msg, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: error ? Colors.red.shade700 : null,
        behavior: SnackBarBehavior.floating,
      ),
    );
}

/// Runs a server action, reports the outcome, then reloads shared data.
Future<bool> act(BuildContext context, Future<dynamic> Function() action, {String? done, bool refresh = true}) async {
  final messenger = ScaffoldMessenger.of(context);
  void say(String m, [Color? c]) => messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(m), backgroundColor: c, behavior: SnackBarBehavior.floating));
  try {
    await action();
    if (done != null) say(done);
  } catch (e) {
    say('$e', Colors.red.shade700);
    return false;
  }
  if (refresh) {
    try {
      await session.refresh();
    } catch (e) {
      say('$e', Colors.red.shade700);
    }
  }
  return true;
}

Future<bool> confirm(BuildContext context, String title, [String? body]) async =>
    await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(title),
        content: body == null ? null : Text(body),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Confirm')),
        ],
      ),
    ) ??
    false;

Future<T?> push<T>(BuildContext context, Widget page) =>
    Navigator.push<T>(context, MaterialPageRoute(builder: (_) => page));

// ---------------------------------------------------------------- forms

enum FieldType { text, password, number, multiline, date, toggle, select, image, header }

class F {
  F(this.key, {String? title, this.type = FieldType.text, this.options, this.initial, this.required = false, this.hint})
    : title = title ?? label(key);
  final String key;
  final String title;
  final FieldType type;
  final Map<Object, String>? options;
  final Object? initial;
  final bool required;
  final String? hint;

  static F num_(String key, {String? title, Object? initial, bool required = false}) =>
      F(key, title: title, type: FieldType.number, initial: initial, required: required);
  static F date(String key, {String? title, Object? initial, bool required = false}) =>
      F(key, title: title, type: FieldType.date, initial: initial ?? today(), required: required);
  static F day(String key, {String? title, Object? initial}) =>
      F(key, title: title, type: FieldType.date, initial: initial);
  static F flag(String key, {String? title, bool initial = false}) =>
      F(key, title: title, type: FieldType.toggle, initial: initial);
  static F pick(String key, Map<Object, String> options, {String? title, Object? initial, bool required = false}) =>
      F(key, title: title, type: FieldType.select, options: options, initial: initial, required: required);
  static F image(String key, {String? title, Object? initial}) =>
      F(key, title: title, type: FieldType.image, initial: initial);

  /// A heading that splits a long form into parts.
  static F header(String title) => F('_$title', title: title, type: FieldType.header);
  static F area(String key, {String? title, Object? initial, String? hint}) =>
      F(key, title: title, type: FieldType.multiline, initial: initial, hint: hint);
}

Map<Object, String> choices(Iterable<String> values) => {for (final v in values) v: label(v)};

/// Full-screen form. [submit] returns a success message; errors keep the form open.
Future<bool> openForm(
  BuildContext context,
  String title,
  List<F> fields,
  Future<dynamic> Function(Json values) submit, {
  String done = 'Saved',
  bool refresh = true,
  String button = 'Save',
}) async => await push<bool>(context, _FormPage(title, fields, submit, done, refresh, button)) ?? false;

class _FormPage extends StatefulWidget {
  const _FormPage(this.title, this.fields, this.submit, this.done, this.refresh, this.button);
  final String button;
  final String title;
  final List<F> fields;
  final Future<dynamic> Function(Json) submit;
  final String done;
  final bool refresh;
  @override
  State<_FormPage> createState() => _FormPageState();
}

class _FormPageState extends State<_FormPage> {
  final _form = GlobalKey<FormState>();
  final _text = <String, TextEditingController>{};
  final _values = <String, Object?>{};
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    for (final f in widget.fields) {
      if (f.type == FieldType.header) continue;
      if (f.type == FieldType.toggle) {
        _values[f.key] = f.initial == true || f.initial == 1;
      } else if (f.type == FieldType.select) {
        _values[f.key] = f.options!.containsKey(f.initial)
            ? f.initial
            : (f.required && f.options!.isNotEmpty ? f.options!.keys.first : null);
      } else {
        _text[f.key] = TextEditingController(text: f.initial == null ? '' : '${f.initial}');
      }
    }
  }

  @override
  void dispose() {
    for (final c in _text.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final out = <String, dynamic>{};
    for (final f in widget.fields) {
      if (f.type == FieldType.header) continue;
      if (f.type == FieldType.toggle || f.type == FieldType.select) {
        if (_values[f.key] != null) out[f.key] = _values[f.key];
      } else {
        final t = _text[f.key]!.text.trim();
        if (f.type == FieldType.number) {
          if (t.isNotEmpty) out[f.key] = num.parse(t);
        } else {
          out[f.key] = t;
        }
      }
    }
    setState(() => _busy = true);
    final nav = Navigator.of(context);
    final route = ModalRoute.of(context)!;
    final ok = await act(context, () => widget.submit(out), done: widget.done, refresh: widget.refresh);
    if (!mounted) return;
    setState(() => _busy = false);
    // A submit that opened a result page leaves the form underneath it.
    if (ok) route.isCurrent ? nav.pop(true) : nav.removeRoute(route, true);
  }

  Widget _field(F f) {
    final deco = InputDecoration(labelText: f.required ? '${f.title} *' : f.title, helperText: f.hint);
    String? need(Object? v) => f.required && (v == null || '$v'.trim().isEmpty) ? 'Required' : null;
    switch (f.type) {
      case FieldType.header:
        return Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text(
            f.title.toUpperCase(),
            style: TextStyle(
              color: Theme.of(context).colorScheme.primary,
              fontWeight: FontWeight.w900,
              letterSpacing: 1.2,
              fontSize: 12,
            ),
          ),
        );
      case FieldType.toggle:
        return SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(f.title),
          value: _values[f.key] as bool,
          onChanged: (v) => setState(() => _values[f.key] = v),
        );
      case FieldType.select:
        return DropdownButtonFormField<Object>(
          initialValue: _values[f.key],
          isExpanded: true,
          decoration: deco,
          validator: need,
          items: [
            for (final e in f.options!.entries)
              DropdownMenuItem(
                value: e.key,
                child: Text(e.value, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (v) => _values[f.key] = v,
        );
      case FieldType.image:
        final current = _text[f.key]!.text;
        final bytes = logoBytes(current);
        return InputDecorator(
          decoration: deco,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (bytes != null)
                Container(
                  color: Colors.white,
                  padding: const EdgeInsets.all(6),
                  margin: const EdgeInsets.only(bottom: 8),
                  child: Image.memory(bytes, height: 80, errorBuilder: (_, _, _) => const Text('Preview unavailable')),
                )
              else if (current.isNotEmpty)
                const Text('A file is saved that cannot be previewed here'),
              Wrap(
                spacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: () async {
                      final picked = await pickImageDataUrl(maxSize: 1000);
                      if (picked != null && mounted) setState(() => _text[f.key]!.text = picked);
                    },
                    icon: const Icon(Icons.upload, size: 18),
                    label: Text(current.isEmpty ? 'Upload' : 'Change'),
                  ),
                  if (current.isNotEmpty)
                    TextButton(onPressed: () => setState(() => _text[f.key]!.text = ''), child: const Text('Remove')),
                ],
              ),
            ],
          ),
        );
      case FieldType.date:
        return TextFormField(
          controller: _text[f.key],
          readOnly: true,
          decoration: deco.copyWith(suffixIcon: const Icon(Icons.calendar_today, size: 18)),
          validator: need,
          onTap: () async {
            final d = await showDatePicker(
              context: context,
              initialDate: DateTime.tryParse(_text[f.key]!.text) ?? DateTime.now(),
              firstDate: DateTime(1940),
              lastDate: DateTime(2100),
            );
            if (d != null) _text[f.key]!.text = d.toIso8601String().substring(0, 10);
          },
        );
      default:
        return TextFormField(
          controller: _text[f.key],
          decoration: deco,
          obscureText: f.type == FieldType.password,
          maxLines: f.type == FieldType.multiline ? 4 : 1,
          keyboardType: f.type == FieldType.number
              ? const TextInputType.numberWithOptions(decimal: true, signed: true)
              : (f.type == FieldType.multiline ? TextInputType.multiline : TextInputType.text),
          validator: (v) {
            if (f.type == FieldType.number && v!.trim().isNotEmpty && num.tryParse(v.trim()) == null) {
              return 'Enter a number';
            }
            if (f.type == FieldType.password && f.hint != null && v!.length < 8) return 'Use at least 8 characters';
            return need(v);
          },
        );
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(widget.title)),
    body: Form(
      key: _form,
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final f in widget.fields) Padding(padding: const EdgeInsets.only(bottom: 12), child: _field(f)),
            FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Please wait…' : widget.button)),
          ],
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- lists

class Action_ {
  Action_(this.title, this.run, {this.icon, this.danger = false});
  final String title;
  final VoidCallback run;
  final IconData? icon;
  final bool danger;
}

Color statusColor(String s) {
  s = s.toLowerCase();
  if (['approved', 'validate', 'paid', 'present', 'done', 'online', 'active', 'locked', 'hired'].contains(s)) {
    return Colors.green;
  }
  if (['refuse', 'refused', 'rejected', 'cancel', 'cancelled', 'offline', 'archived', 'superseded'].contains(s)) {
    return Colors.red;
  }
  return Colors.orange;
}

const _stateNames = {
  'confirm': 'To Approve',
  'validate1': 'Second Approval',
  'validate': 'Approved',
  'out_of_working_hour': 'Checked Out',
};

class Chip_ extends StatelessWidget {
  const Chip_(this.status, {super.key});
  final String status;
  @override
  Widget build(BuildContext context) {
    final c = statusColor(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(color: c.withValues(alpha: .13), borderRadius: BorderRadius.circular(20)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: c, shape: BoxShape.circle),
          ),
          const SizedBox(width: 5),
          Text(
            _stateNames[status] ?? label(status),
            style: TextStyle(color: c, fontSize: 11, fontWeight: FontWeight.w800),
          ),
        ],
      ),
    );
  }
}

class RecordCard extends StatelessWidget {
  const RecordCard({
    super.key,
    required this.title,
    this.lines = const [],
    this.status,
    this.actions = const [],
    this.onTap,
    this.leading,
    this.amount,
    this.amountLabel,
  });
  final String title;
  final List<String> lines;
  final String? status;
  final List<Action_> actions;
  final VoidCallback? onTap;
  final Widget? leading;

  /// Highlighted money figure shown in its own band.
  final String? amount;
  final String? amountLabel;

  static const _primary = ['Approve', 'Apply', 'Submit', 'Calculate', 'Activate', 'Pay', 'Lock', 'Publish', 'Validate'];

  Widget _button(Action_ a) {
    final icon = Icon(a.icon ?? Icons.chevron_right, size: 16);
    const compact = ButtonStyle(
      visualDensity: VisualDensity.compact,
      padding: WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 14)),
    );
    if (_primary.contains(a.title)) {
      return FilledButton.icon(onPressed: a.run, icon: icon, label: Text(a.title), style: compact);
    }
    return OutlinedButton.icon(
      onPressed: a.run,
      icon: icon,
      label: Text(a.title),
      style: a.danger
          ? compact.copyWith(
              foregroundColor: const WidgetStatePropertyAll(Colors.red),
              side: WidgetStatePropertyAll(BorderSide(color: Colors.red.withValues(alpha: .4))),
            )
          : compact,
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final text = lines.where((l) => l.trim().isNotEmpty).toList();
    final card = Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            border: BorderDirectional(start: BorderSide(color: status == null ? gold : statusColor(status!), width: 4)),
          ),
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  leading ?? Initials(title),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                        if (text.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(text.first, style: theme.textTheme.bodySmall),
                          ),
                      ],
                    ),
                  ),
                  if (status != null) ...[const SizedBox(width: 8), Chip_(status!)],
                  if (status == null && onTap != null) Icon(Icons.chevron_right, color: theme.colorScheme.outline),
                ],
              ),
              for (final l in text.skip(1))
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(l, style: theme.textTheme.bodySmall?.copyWith(height: 1.35)),
                ),
              if (amount != null)
                Container(
                  margin: const EdgeInsets.only(top: 10),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: theme.colorScheme.surfaceContainerHighest.withValues(alpha: .55),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    children: [
                      Text(amountLabel ?? 'Amount', style: theme.textTheme.bodySmall),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          amount!,
                          textAlign: TextAlign.end,
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
                        ),
                      ),
                    ],
                  ),
                ),
              if (actions.isNotEmpty) ...[
                const Padding(padding: EdgeInsets.only(top: 10, bottom: 6), child: Divider(height: 1)),
                Wrap(
                  alignment: WrapAlignment.end,
                  spacing: 8,
                  runSpacing: 4,
                  children: [for (final a in actions) _button(a)],
                ),
              ],
            ],
          ),
        ),
      ),
    );
    return onTap == null ? card : Pressable(child: card);
  }
}

/// Searchable, pull-to-refresh list of cards with an optional "new" button.
class CardList extends StatefulWidget {
  const CardList({
    super.key,
    required this.items,
    required this.card,
    this.onAdd,
    this.addLabel = 'New',
    this.header = const [],
    this.onRefresh,
    this.empty = 'No records yet',
  });
  final List<Json> items;
  final Widget Function(Json) card;
  final VoidCallback? onAdd;
  final String addLabel;
  final List<Widget> header;
  final Future<void> Function()? onRefresh;
  final String empty;
  @override
  State<CardList> createState() => _CardListState();
}

class _CardListState extends State<CardList> {
  String q = '';

  @override
  Widget build(BuildContext context) {
    final items = q.isEmpty
        ? widget.items
        : widget.items.where((m) => m.values.any((v) => '$v'.toLowerCase().contains(q))).toList();
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: widget.onAdd == null
          ? null
          : FloatingActionButton.extended(
              heroTag: null,
              onPressed: widget.onAdd,
              icon: const Icon(Icons.add),
              label: Text(widget.addLabel),
            ),
      body: RefreshIndicator(
        onRefresh: () async {
          try {
            await (widget.onRefresh ?? session.refresh)();
          } catch (e) {
            if (context.mounted) toast(context, '$e', error: true);
          }
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 90),
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            ...widget.header,
            if (widget.items.length > 4)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: TextField(
                  decoration: const InputDecoration(hintText: 'Search…', prefixIcon: Icon(Icons.search), isDense: true),
                  onChanged: (v) => setState(() => q = v.toLowerCase()),
                ),
              ),
            if (items.isEmpty) Notice(q.isEmpty ? widget.empty : 'Nothing matches your search'),
            for (final (i, m) in items.indexed) FadeIn(index: i, child: widget.card(m)),
          ],
        ),
      ),
    );
  }
}

/// Loads something from the server and rebuilds with [builder]; `reload` fetches again.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder});
  final Future<T> Function() load;
  final Widget Function(BuildContext, T, Future<void> Function() reload) builder;
  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  T? _data;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    try {
      final d = await widget.load();
      if (mounted) {
        setState(() {
          _data = d;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(
        child: Notice(
          '$_error',
          icon: Icons.cloud_off_outlined,
          action: FilledButton(onPressed: _reload, child: const Text('Retry')),
        ),
      );
    }
    final d = _data;
    if (d == null) return const Skeleton();
    return widget.builder(context, d, _reload);
  }
}

/// Server list endpoint rendered as cards. `reload` is passed to the card builder.
class RemoteList extends StatelessWidget {
  const RemoteList({super.key, required this.path, required this.card, this.query, this.onAdd, this.header = const []});
  final String path;
  final Map<String, String>? query;
  final Widget Function(BuildContext, Json, Future<void> Function()) card;
  final Future<void> Function(BuildContext, Future<void> Function())? onAdd;
  final List<Widget> header;

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
    load: () async => rows(await session.get(path, query)),
    builder: (context, items, reload) => CardList(
      items: items,
      onRefresh: reload,
      header: header,
      card: (m) => card(context, m, reload),
      onAdd: onAdd == null ? null : () => onAdd!(context, reload),
    ),
  );
}

class TabPage {
  TabPage(this.title, this.body);
  final String title;
  final Widget body;
}

/// The page with this title, or the first one.
TabPage pickPage(List<TabPage> pages, String? title) =>
    pages.firstWhere((p) => p.title == title, orElse: () => pages.first);

class Tabs extends StatelessWidget {
  const Tabs(this.tabs, {super.key});
  final List<TabPage> tabs;
  @override
  Widget build(BuildContext context) => DefaultTabController(
    key: ValueKey(tabs.map((t) => t.title).join()),
    length: tabs.length,
    child: Column(
      children: [
        Material(
          color: Theme.of(context).colorScheme.surface,
          child: TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            tabs: [for (final t in tabs) Tab(text: t.title)],
          ),
        ),
        Expanded(child: TabBarView(children: [for (final t in tabs) t.body])),
      ],
    ),
  );
}

class KeyValues extends StatelessWidget {
  const KeyValues(this.map, {super.key, this.keys});
  final Json map;
  final List<String>? keys;

  static String _name(String key) => key == key.toUpperCase() ? label(key.toLowerCase()) : label(key);

  Widget _scalar(ThemeData theme, String key, dynamic v) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Expanded(flex: 2, child: Text(_name(key), style: theme.textTheme.bodySmall)),
      const SizedBox(width: 10),
      Expanded(
        flex: 3,
        child: SelectableText(
          readable(key, v),
          textAlign: TextAlign.end,
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
    ],
  );

  Widget _entry(ThemeData theme, String key, dynamic raw) {
    var v = unpack(raw);
    if ((v is Map && v.isEmpty) || (v is List && v.isEmpty)) v = null;
    if (v is List && v.every((e) => e is! Map && e is! List)) v = v.map(show).join(', ');
    if (v is! Map && v is! List) return _scalar(theme, key, v);
    final blocks = v is Map ? [v] : v as List;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(_name(key), style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
        for (final block in blocks)
          Container(
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(
              border: Border.all(color: theme.dividerColor),
              borderRadius: BorderRadius.circular(12),
            ),
            child: block is Map ? KeyValues(Json.from(block)) : Text(show(block)),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    // Database row numbers mean nothing to the person reading the page.
    const kept = {'identification_id', 'biometric_id'};
    final list = keys ?? map.keys.where((k) => kept.contains(k) || (k != 'id' && !k.endsWith('_id'))).toList();
    return Column(
      children: [
        for (final (i, k) in list.indexed)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 10),
            decoration: BoxDecoration(
              border: i == list.length - 1 ? null : Border(bottom: BorderSide(color: theme.dividerColor)),
            ),
            child: _entry(theme, k, map[k]),
          ),
      ],
    );
  }
}

class DetailPage extends StatelessWidget {
  const DetailPage(this.title, this.map, {super.key});
  final String title;
  final Json map;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: ListView(
      padding: const EdgeInsets.all(12),
      children: [
        FadeIn(
          child: Card(
            child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4), child: KeyValues(map)),
          ),
        ),
      ],
    ),
  );
}

class Section extends StatelessWidget {
  const Section(this.title, {super.key, required this.children});
  final String title;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(width: 4, height: 18, color: gold),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  title,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ...children,
        ],
      ),
    ),
  );
}

class Stat extends StatelessWidget {
  const Stat(this.title, this.value, this.icon, {super.key, this.onTap});
  final String title;
  final String value;
  final IconData icon;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const style = TextStyle(fontSize: 26, fontWeight: FontWeight.w900);
    final number = int.tryParse(value);
    return SizedBox(
      width: (MediaQuery.sizeOf(context).width - 34) / 2,
      child: FadeIn(
        child: Pressable(
          child: Card(
            margin: EdgeInsets.zero,
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onTap,
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(color: navy, borderRadius: BorderRadius.circular(10)),
                          child: Icon(icon, size: 20, color: gold),
                        ),
                        if (onTap != null) Icon(Icons.north_east, size: 16, color: theme.colorScheme.outline),
                      ],
                    ),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 34,
                      child: FittedBox(
                        child: number == null
                            ? Text(value, style: style)
                            : TweenAnimationBuilder<double>(
                                tween: Tween(begin: 0, end: number.toDouble()),
                                duration: const Duration(milliseconds: 700),
                                curve: Curves.easeOutCubic,
                                builder: (_, v, _) => Text('${v.round()}', style: style),
                              ),
                      ),
                    ),
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Employee dropdown options, limited to what the server lets this user see.
Map<Object, String> employeeChoices() => {
  for (final e in session.list('employees'))
    if (e['active'] != false) e['id'] as int: '${e['name']} (${e['employee_code']})',
};
