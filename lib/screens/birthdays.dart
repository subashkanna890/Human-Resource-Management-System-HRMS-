import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';

/// Employees whose birthday is [day], whatever the year of birth.
List<Json> birthdaysOn(DateTime day, List<Json> employees) => [
  for (final e in employees)
    if (DateTime.tryParse('${e['birthday'] ?? ''}') case final born?
        when born.month == day.month && born.day == day.day && e['active'] != false)
      e,
];

/// One birthday at a time, sliding to the next by itself. Takes no space when nobody has one.
class BirthdayCard extends StatefulWidget {
  const BirthdayCard(this.people, {super.key});
  final List<Json> people;
  @override
  State<BirthdayCard> createState() => _BirthdayCardState();
}

class _BirthdayCardState extends State<BirthdayCard> {
  final _pages = PageController();
  Timer? _timer;
  int _page = 0;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (widget.people.length < 2 || !_pages.hasClients) return;
      _pages.animateToPage(
        (_page + 1) % widget.people.length,
        duration: const Duration(milliseconds: 600),
        curve: Curves.easeInOutCubic,
      );
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pages.dispose();
    super.dispose();
  }

  Widget _slide(Json e) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
    child: Row(
      children: [
        TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: 1),
          duration: const Duration(milliseconds: 900),
          curve: Curves.elasticOut,
          builder: (_, t, child) => Transform.scale(scale: t, child: child),
          child: const CircleAvatar(
            radius: 30,
            backgroundColor: gold,
            child: Text('🎂', style: TextStyle(fontSize: 30)),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Happy Birthday',
                style: TextStyle(color: gold, fontSize: 12, fontWeight: FontWeight.w800),
              ),
              Text(
                '${e['name']}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w900),
              ),
              Text(
                '${e['job_title'] ?? ''}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: muted, fontSize: 12),
              ),
            ],
          ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final people = widget.people;
    if (people.isEmpty) return const SizedBox.shrink();
    return FadeIn(
      index: 1,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: NavyBackdrop(
          radius: 14,
          child: Column(
            children: [
              SizedBox(
                // Grows with the phone's text size so three lines always fit.
                height: MediaQuery.textScalerOf(context).scale(62) + 30,
                child: PageView(
                  controller: _pages,
                  onPageChanged: (i) => setState(() => _page = i),
                  children: [for (final e in people) _slide(e)],
                ),
              ),
              if (people.length > 1)
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (var i = 0; i < people.length; i++)
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 300),
                        margin: const EdgeInsets.symmetric(horizontal: 3),
                        width: i == _page ? 18 : 6,
                        height: 6,
                        decoration: BoxDecoration(
                          color: i == _page ? gold : muted,
                          borderRadius: BorderRadius.circular(3),
                        ),
                      ),
                  ],
                ),
              const SizedBox(height: 10),
            ],
          ),
        ),
      ),
    );
  }
}
