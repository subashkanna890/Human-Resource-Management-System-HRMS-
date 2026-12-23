import 'dart:math';

import 'package:flutter/material.dart';

import 'theme.dart';
import 'ui.dart';
import 'widgets.dart';

const chartColors = [
  Color(0xFF2C5A82),
  gold,
  Color(0xFF2E9E6B),
  Color(0xFFD9534F),
  Color(0xFF8E6CC0),
  Color(0xFF4DB3C6),
  Color(0xFFE8833A),
  Color(0xFF93AECB),
];

typedef Series = Map<String, double>;

String _short(double v) {
  final a = v.abs();
  if (a >= 1000000) return '${(v / 1000000).toStringAsFixed(1)}M';
  if (a >= 10000) return '${(v / 1000).toStringAsFixed(1)}K';
  return v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(1);
}

Widget _animate(Widget Function(double t) builder) => TweenAnimationBuilder<double>(
  tween: Tween(begin: 0, end: 1),
  duration: const Duration(milliseconds: 850),
  curve: Curves.easeOutCubic,
  builder: (_, t, _) => builder(t),
);

/// Donut with the total in the middle and a legend. Positive values only.
class DonutChart extends StatelessWidget {
  const DonutChart(this.title, this.data, {super.key});
  final String title;
  final Series data;
  @override
  Widget build(BuildContext context) {
    final entries = data.entries.where((e) => e.value > 0).toList();
    final total = entries.fold(0.0, (s, e) => s + e.value);
    return Section(
      title,
      children: [
        if (total <= 0)
          const Notice('No data to chart', icon: Icons.donut_large)
        else
          Row(
            children: [
              SizedBox(
                width: 128,
                height: 128,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    _animate((t) => CustomPaint(size: const Size.square(128), painter: _Donut(entries, total, t))),
                    SizedBox(
                      width: 78,
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(_short(total), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  children: [
                    for (final (i, e) in entries.indexed)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 3),
                        child: Row(
                          children: [
                            Container(
                              width: 10,
                              height: 10,
                              decoration: BoxDecoration(
                                color: chartColors[i % chartColors.length],
                                borderRadius: BorderRadius.circular(3),
                              ),
                            ),
                            const SizedBox(width: 6),
                            Expanded(child: Text(e.key, style: const TextStyle(fontSize: 12))),
                            Text(_short(e.value), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
      ],
    );
  }
}

class _Donut extends CustomPainter {
  _Donut(this.entries, this.total, this.t);
  final List<MapEntry<String, double>> entries;
  final double total, t;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = (Offset.zero & size).deflate(11);
    var start = -pi / 2;
    for (final (i, e) in entries.indexed) {
      final sweep = e.value / total * 2 * pi * t;
      canvas.drawArc(
        rect,
        start,
        max(0, sweep - (entries.length > 1 ? .03 : 0)),
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 20
          ..color = chartColors[i % chartColors.length],
      );
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(_Donut old) => old.t != t || old.entries != entries;
}

/// Horizontal bars: labels stay readable on a narrow screen.
class BarsChart extends StatelessWidget {
  const BarsChart(this.title, this.data, {super.key, this.limit = 12});
  final String title;
  final Series data;
  final int limit;
  @override
  Widget build(BuildContext context) {
    final entries = data.entries.take(limit).toList();
    final peak = entries.fold(0.0, (m, e) => max(m, e.value.abs()));
    final track = Theme.of(context).colorScheme.surfaceContainerHighest;
    return Section(
      data.length > limit ? '$title (first $limit of ${data.length})' : title,
      children: [
        if (peak <= 0)
          const Notice('No data to chart', icon: Icons.bar_chart)
        else
          for (final (i, e) in entries.indexed)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(child: Text(e.key, style: const TextStyle(fontSize: 12))),
                      Text(_short(e.value), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
                    ],
                  ),
                  const SizedBox(height: 4),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(6),
                    child: ColoredBox(
                      color: track,
                      child: _animate(
                        (t) => FractionallySizedBox(
                          alignment: AlignmentDirectional.centerStart,
                          widthFactor: (e.value.abs() / peak * t).clamp(0.0, 1.0),
                          child: Container(height: 10, color: chartColors[i % chartColors.length]),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
      ],
    );
  }
}

/// Sortable, paged table that scrolls sideways.
class DataGrid extends StatefulWidget {
  const DataGrid(this.headers, this.rows, {super.key});
  final List<String> headers;
  final List<List<Object?>> rows;
  @override
  State<DataGrid> createState() => _DataGridState();
}

class _DataGridState extends State<DataGrid> {
  static const _size = 25;
  int? _sort;
  bool _asc = true;
  int _page = 0;

  @override
  Widget build(BuildContext context) {
    final rows = [...widget.rows];
    final s = _sort;
    if (s != null && s < widget.headers.length) {
      rows.sort((a, b) {
        final x = a[s], y = b[s];
        final c = x is num && y is num ? x.compareTo(y) : '${x ?? ''}'.compareTo('${y ?? ''}');
        return _asc ? c : -c;
      });
    }
    if (rows.isEmpty) return const Card(child: Notice('No records', icon: Icons.table_chart_outlined));
    final theme = Theme.of(context);
    final pages = (rows.length / _size).ceil();
    final page = _page.clamp(0, pages - 1);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: DataTable(
              sortColumnIndex: s != null && s < widget.headers.length ? s : null,
              sortAscending: _asc,
              headingRowColor: const WidgetStatePropertyAll(navy),
              headingTextStyle: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 12),
              dataTextStyle: theme.textTheme.bodySmall,
              columnSpacing: 22,
              horizontalMargin: 14,
              columns: [
                for (final (i, h) in widget.headers.indexed)
                  DataColumn(
                    numeric: rows.first[i] is num,
                    label: Text(h),
                    onSort: (c, asc) => setState(() {
                      _sort = c;
                      _asc = asc;
                      _page = 0;
                    }),
                  ),
              ],
              rows: [
                for (final (n, r) in rows.skip(page * _size).take(_size).indexed)
                  DataRow(
                    color: n.isOdd
                        ? WidgetStatePropertyAll(theme.colorScheme.surfaceContainerHighest.withValues(alpha: .35))
                        : null,
                    cells: [for (final v in r) DataCell(Text(show(v)))],
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: [
                Text('${rows.length} record(s)', style: theme.textTheme.bodySmall),
                const Spacer(),
                IconButton(
                  onPressed: page > 0 ? () => setState(() => _page = page - 1) : null,
                  icon: const Icon(Icons.chevron_left),
                ),
                Text('${page + 1} / $pages', style: theme.textTheme.bodySmall),
                IconButton(
                  onPressed: page < pages - 1 ? () => setState(() => _page = page + 1) : null,
                  icon: const Icon(Icons.chevron_right),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
