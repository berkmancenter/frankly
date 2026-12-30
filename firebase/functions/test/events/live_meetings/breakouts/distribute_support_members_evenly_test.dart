import 'package:functions/events/live_meetings/breakouts/assign_to_breakouts.dart';
import 'package:data_models/events/live_meetings/live_meeting.dart';
import 'package:test/test.dart';

void main() {
  BreakoutRoom room(String id, List<String> participantIds) {
    return BreakoutRoom(
      roomId: id,
      roomName: id,
      orderingPriority: 0,
      creatorId: 'creator',
      participantIds: participantIds,
      originalParticipantIdsAssignment: participantIds,
    );
  }

  int supportCount(BreakoutRoom room, Set<String> supportIds) =>
      room.participantIds.where(supportIds.contains).length;

  group('distributeSupportMembersEvenly', () {
    test('moves surplus support members into rooms that have none', () {
      final support = {'f1', 'f2', 'f3'};
      final rooms = [
        room('1', ['f1', 'f2', 'f3', 'a']),
        room('2', ['b', 'c']),
        room('3', ['d', 'e']),
      ];

      final result = AssignToBreakouts.distributeSupportMembersEvenly(
        rooms: rooms,
        supportMemberIds: support,
      );

      expect(result.map((r) => supportCount(r, support)), [1, 1, 1]);
      // Non-support participants never move.
      expect(result[0].participantIds, contains('a'));
      expect(result[1].participantIds, containsAll(['b', 'c']));
      expect(result[2].participantIds, containsAll(['d', 'e']));
      // Everyone is still assigned exactly once.
      final all = result.expand((r) => r.participantIds).toList();
      expect(all.toSet().length, all.length);
      expect(all.toSet(), {'f1', 'f2', 'f3', 'a', 'b', 'c', 'd', 'e'});
    });

    test('gives one support member to each room when there are too few', () {
      final support = {'f1', 'f2'};
      final rooms = [
        room('1', ['f1', 'f2', 'a']),
        room('2', ['b']),
        room('3', ['c']),
        room('4', ['d']),
      ];

      final result = AssignToBreakouts.distributeSupportMembersEvenly(
        rooms: rooms,
        supportMemberIds: support,
      );

      final counts = result.map((r) => supportCount(r, support)).toList();
      expect(counts.where((c) => c == 1).length, 2);
      expect(counts.where((c) => c == 0).length, 2);
      expect(counts.every((c) => c <= 1), isTrue);
    });

    test('spreads extra support members so counts differ by at most one', () {
      final support = {'f1', 'f2', 'f3', 'f4', 'f5'};
      final rooms = [
        room('1', ['f1', 'f2', 'f3', 'f4', 'f5']),
        room('2', ['a', 'b']),
        room('3', ['c', 'd']),
      ];

      final result = AssignToBreakouts.distributeSupportMembersEvenly(
        rooms: rooms,
        supportMemberIds: support,
      );

      final counts = result.map((r) => supportCount(r, support)).toList();
      expect(counts.reduce((a, b) => a + b), 5);
      expect(counts.reduce((a, b) => a > b ? a : b), 2);
      expect(counts.reduce((a, b) => a < b ? a : b), 1);
    });

    test('leaves already balanced rooms untouched so matches stay intact', () {
      final support = {'f1', 'f2'};
      final rooms = [
        room('1', ['f1', 'a']),
        room('2', ['f2', 'b']),
        room('3', ['c', 'd']),
      ];

      final result = AssignToBreakouts.distributeSupportMembersEvenly(
        rooms: rooms,
        supportMemberIds: support,
      );

      expect(
        result.map((r) => r.participantIds).toList(),
        rooms.map((r) => r.participantIds).toList(),
      );
    });

    test('does nothing with a single room or no support members', () {
      final single = [
        room('1', ['f1', 'f2', 'a']),
      ];
      expect(
        AssignToBreakouts.distributeSupportMembersEvenly(
          rooms: single,
          supportMemberIds: {'f1', 'f2'},
        ),
        same(single),
      );

      final rooms = [
        room('1', ['a', 'b']),
        room('2', ['c']),
      ];
      expect(
        AssignToBreakouts.distributeSupportMembersEvenly(
          rooms: rooms,
          supportMemberIds: {},
        ),
        same(rooms),
      );
    });

    test('prefers giving to the smallest room among those without support', () {
      final support = {'f1', 'f2'};
      final rooms = [
        room('1', ['f1', 'f2', 'a']),
        room('2', ['b', 'c', 'd']),
        room('3', ['e']),
      ];

      final result = AssignToBreakouts.distributeSupportMembersEvenly(
        rooms: rooms,
        supportMemberIds: support,
      );

      expect(supportCount(result[2], support), 1);
      expect(supportCount(result[1], support), 0);
    });

    test('keeps originalParticipantIdsAssignment in sync with participantIds',
        () {
      final support = {'f1', 'f2'};
      final rooms = [
        room('1', ['f1', 'f2']),
        room('2', ['a']),
      ];

      final result = AssignToBreakouts.distributeSupportMembersEvenly(
        rooms: rooms,
        supportMemberIds: support,
      );

      for (final r in result) {
        expect(r.originalParticipantIdsAssignment, r.participantIds);
      }
    });
  });
}
