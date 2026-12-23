import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nexus_hrms/screens/birthdays.dart';

void main() {
  final people = [
    {'name': 'Asha', 'birthday': '1990-12-12'},
    {'name': 'Ravi', 'birthday': '1985-12-12'},
    {'name': 'Omar', 'birthday': '1991-12-13'},
    {'name': 'Gone', 'birthday': '1991-12-12', 'active': false},
    {'name': 'Blank', 'birthday': ''},
  ];

  test('only that day, any year, active employees', () {
    final today = birthdaysOn(DateTime(2026, 12, 12), people);
    expect(today.map((e) => e['name']), ['Asha', 'Ravi']);
  });

  testWidgets('slides through each person and hides when there is none', (tester) async {
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: BirthdayCard(people.sublist(0, 2)))));
    await tester.pumpAndSettle();
    expect(find.text('Asha'), findsOneWidget);
    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
    expect(find.text('Ravi'), findsOneWidget);

    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: BirthdayCard([]))));
    expect(find.textContaining('Birthday'), findsNothing);
  });
}
