import 'dart:convert';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

/// Cells starting with these are run as formulas by spreadsheet apps.
String _cell(Object? v) {
  final s = v == null ? '' : '$v';
  return v is! num && s.startsWith(RegExp(r'[=+\-@\t\r]')) ? "'$s" : s;
}

List<int> toCsv(List<String> headers, List<List<Object?>> rows) {
  String line(List<Object?> r) => r.map((v) => '"${_cell(v).replaceAll('"', '""')}"').join(',');
  // The byte-order mark makes Excel read Arabic and other scripts correctly.
  return [
    0xEF,
    0xBB,
    0xBF,
    ...utf8.encode([line(headers), ...rows.map(line)].join('\r\n')),
  ];
}

/// An HTML table saved as .xls, which Excel and Sheets open.
List<int> toXls(List<String> headers, List<List<Object?>> rows) {
  const esc = HtmlEscape();
  String tr(List<Object?> r, String tag) => '<tr>${r.map((v) => '<$tag>${esc.convert(_cell(v))}</$tag>').join()}</tr>';
  return utf8.encode(
    '<html><head><meta charset="utf-8"></head><body><table border="1">'
    '${tr(headers, 'th')}${rows.map((r) => tr(r, 'td')).join()}</table></body></html>',
  );
}

Future<List<int>> toPdf(String title, List<String> headers, List<List<Object?>> rows) {
  // The built-in PDF font only covers Latin-1.
  String latin(Object? v) => '${v ?? ''}'
      .replaceAll('→', '-')
      .replaceAll('—', '-')
      .replaceAll('•', '-')
      .replaceAll(RegExp(r'[^\x00-\xFF]'), '?');
  final doc = pw.Document();
  doc.addPage(
    pw.MultiPage(
      pageFormat: PdfPageFormat.a4.landscape,
      maxPages: 200,
      build: (_) => [
        pw.Text('Aixobee', style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
        pw.Text(latin(title), style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold)),
        pw.SizedBox(height: 10),
        pw.TableHelper.fromTextArray(
          headers: headers.map(latin).toList(),
          data: [for (final r in rows) r.map(latin).toList()],
          headerStyle: pw.TextStyle(color: PdfColors.white, fontWeight: pw.FontWeight.bold, fontSize: 8),
          headerDecoration: const pw.BoxDecoration(color: PdfColor.fromInt(0xFF12283D)),
          cellStyle: const pw.TextStyle(fontSize: 8),
        ),
      ],
    ),
  );
  return doc.save();
}
