import 'dart:convert';

import 'package:file_selector/file_selector.dart';

import 'api.dart';

/// A PDF, Word file or photo chosen from the phone, as base64. Null if nothing was chosen.
Future<({String name, String content})?> pickDocument({bool images = true}) async {
  final file = await openFile(
    acceptedTypeGroups: [
      XTypeGroup(
        label: 'Documents',
        extensions: [
          'pdf',
          'doc',
          'docx',
          if (images) ...['png', 'jpg', 'jpeg'],
        ],
        mimeTypes: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          if (images) ...['image/png', 'image/jpeg'],
        ],
      ),
    ],
  );
  if (file == null) return null;
  final bytes = await file.readAsBytes();
  if (bytes.length > 5 * 1024 * 1024) throw ApiError('The file must be under 5 MB');
  return (name: file.name, content: base64Encode(bytes));
}
