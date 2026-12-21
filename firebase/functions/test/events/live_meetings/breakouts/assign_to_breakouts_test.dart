import 'package:data_models/community/membership.dart';
import 'package:functions/events/live_meetings/breakouts/assign_to_breakouts.dart';
import 'package:functions/utils/infra/firestore_utils.dart';
import 'package:data_models/events/event.dart';
import 'package:data_models/events/live_meetings/live_meeting.dart';
import 'package:data_models/events/live_meetings/meeting_guide.dart';
import 'package:get_it/get_it.dart';
import 'package:test/test.dart';
import 'package:uuid/uuid.dart';

import '../../../util/community_test_utils.dart';
import '../../../util/event_test_utils.dart';
import '../../../util/function_test_fixture.dart';
import '../../../util/live_meeting_test_utils.dart';

void main() {
  final assigner = AssignToBreakouts();
  const uuid = Uuid();
  GetIt.instance.registerSingleton(uuid);
  final communityTestUtils = CommunityTestUtils();
  final eventTestUtils = EventTestUtils();
  final liveMeetingTestUtils = LiveMeetingTestUtils();
  setupTestFixture();

  BreakoutRoom buildRoom(String roomId, {String? diffusionStatement}) {
    return BreakoutRoom(
      roomId: roomId,
      roomName: roomId,
      orderingPriority: 0,
      creatorId: 'creator',
      diffusionStatement: diffusionStatement,
    );
  }

  Future<String?> startedAgendaItemFor(
    String roomId, {
    required List<AgendaItem> agendaItems,
    String? diffusionStatement,
    String? parentMirroredAgendaItemId,
  }) async {
    final breakoutSessionCollection =
        firestore.collection('test-breakout-rooms-$roomId');

    await assigner.writeDocumentsToCollection(
      breakoutSessionCollection: breakoutSessionCollection,
      rooms: [buildRoom(roomId, diffusionStatement: diffusionStatement)],
      agendaItems: agendaItems,
      parentMirroredAgendaItemId: parentMirroredAgendaItemId,
    );

    final liveMeetingDoc = await breakoutSessionCollection
        .document(roomId)
        .collection('live-meetings')
        .document(roomId)
        .get();

    if (!liveMeetingDoc.exists) {
      return null;
    }

    final liveMeeting = LiveMeeting.fromJson(
      firestoreUtils.fromFirestoreJson(liveMeetingDoc.data.toMap()),
    );
    return liveMeeting.events.single.agendaItem;
  }

  test(
      'uses parentMirroredAgendaItemId when set, ignoring the resolved agenda items',
      () async {
    final agendaItemId = await startedAgendaItemFor(
      'hosted-room',
      agendaItems: [AgendaItem(id: 'first', content: 'Welcome')],
      parentMirroredAgendaItemId: 'parent-current-item',
    );

    expect(agendaItemId, 'parent-current-item');
  });

  test(
      'falls back to the room\'s first resolved agenda item when there is no parentMirroredAgendaItemId',
      () async {
    final agendaItemId = await startedAgendaItemFor(
      'room-1',
      agendaItems: [AgendaItem(id: 'first', content: 'Welcome')],
    );

    expect(agendaItemId, 'first');
  });

  test(
      'resolves the {diffusionStatement} token using the room\'s diffusionStatement',
      () async {
    final agendaItemId = await startedAgendaItemFor(
      'room-2',
      agendaItems: [
        AgendaItem(id: 'first', content: 'Discuss: $diffusionStatementToken'),
      ],
      diffusionStatement: 'Should we ban plastic bags?',
    );

    expect(agendaItemId, 'first');
  });

  test(
      'still resolves to the item needing a diffusionStatement when the room has none (shown as an error placeholder outside production)',
      () async {
    final agendaItemId = await startedAgendaItemFor(
      'room-3',
      agendaItems: [
        AgendaItem(id: 'first', content: 'Discuss: $diffusionStatementToken'),
      ],
    );

    expect(agendaItemId, 'first');
  });
  group('buildFranklyMatchApiPayload', () {
    test('includes binaryAnswerMask for participants with survey answers', () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {'p1': '010', 'p2': '101'},
        participantFreeTextResponsesLookup: {},
        participantEmailLookup: {},
        participantNameLookup: {},
        targetParticipantsPerRoom: 2,
      );

      expect(payload['algorithm'], 'binaryGroupMatch');
      expect(payload['targetGroupSize'], 2);
      expect(
        payload['participants'],
        {
          'p1': {'binaryAnswerMask': '010'},
          'p2': {'binaryAnswerMask': '101'},
        },
      );
    });

    test(
        'uses binaryGroupMatch when there is no free-text data at all but binary answers exist',
        () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {'p1': '010'},
        participantFreeTextResponsesLookup: {},
        participantEmailLookup: {},
        participantNameLookup: {},
        targetParticipantsPerRoom: 2,
      );

      expect(payload['algorithm'], 'binaryGroupMatch');
      expect(payload['targetGroupSize'], 2);
      expect(payload['participants'], {
        'p1': {'binaryAnswerMask': '010'},
      });
    });

    test(
        'uses textGroupMatch and includes freeTextResponse if at least three participants have free-text responses',
        () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {},
        participantFreeTextResponsesLookup: {
          'p1': 'I like hiking',
          'p2': 'I enjoy reading',
          'p3': 'I love cooking'
        },
        participantEmailLookup: {},
        participantNameLookup: {},
        targetParticipantsPerRoom: 2,
      );

      expect(payload['algorithm'], 'textGroupMatch');
      expect(
        payload['participants'],
        {
          'p1': {'freeTextResponse': 'I like hiking'},
          'p2': {'freeTextResponse': 'I enjoy reading'},
          'p3': {'freeTextResponse': 'I love cooking'},
        },
      );
    });

    test(
        'omits binaryAnswerMask and uses textGroupMatch when a participant '
        'has both a survey answer and a free-text answer, given at least '
        'three participants have free-text responses', () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {'p1': '010'},
        participantFreeTextResponsesLookup: {
          'p1': 'I like hiking',
          'p2': 'I enjoy reading',
          'p3': 'I love cooking',
        },
        participantEmailLookup: {},
        participantNameLookup: {},
        targetParticipantsPerRoom: 2,
      );

      expect(payload['algorithm'], 'textGroupMatch');
      expect(
        payload['participants'],
        {
          'p1': {'freeTextResponse': 'I like hiking'},
          'p2': {'freeTextResponse': 'I enjoy reading'},
          'p3': {'freeTextResponse': 'I love cooking'},
        },
      );
    });

    test(
        'throws an error if there are fewer than three participants with free-text responses and no binary answers',
        () {
      expect(
        () => buildFranklyMatchApiPayload(
          participantSurveyResponsesLookup: {},
          participantFreeTextResponsesLookup: {
            'p1': 'I like hiking',
            'p2': 'I enjoy reading'
          },
          participantEmailLookup: {},
          participantNameLookup: {},
          targetParticipantsPerRoom: 2,
        ),
        throwsA(isA<Exception>()),
      );
    });

    test(
        'throws an error when there are no survey responses and no free-text responses at all',
        () {
      expect(
        () => buildFranklyMatchApiPayload(
          participantSurveyResponsesLookup: {},
          participantFreeTextResponsesLookup: {},
          participantEmailLookup: {},
          participantNameLookup: {},
          targetParticipantsPerRoom: 2,
        ),
        throwsA(isA<Exception>()),
      );
    });

    test(
        'falls back to binaryGroupMatch when there are fewer than three free-text responses but binary answers exist, still including the free-text-only participant without a binaryAnswerMask',
        () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {'p1': '010', 'p2': '101'},
        participantFreeTextResponsesLookup: {'p3': 'I like hiking'},
        participantEmailLookup: {},
        participantNameLookup: {},
        targetParticipantsPerRoom: 2,
      );

      expect(payload['algorithm'], 'binaryGroupMatch');
      expect(payload['participants'], {
        'p1': {'binaryAnswerMask': '010'},
        'p2': {'binaryAnswerMask': '101'},
        'p3': {'freeTextResponse': 'I like hiking'},
      });
    });

    test(
        'falls back to binaryGroupMatch when at least three participants have free-text responses but one is empty, given binary answers exist',
        () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {'p1': '010'},
        participantFreeTextResponsesLookup: {
          'p1': 'I like hiking',
          'p2': 'I enjoy reading',
          'p3': '',
        },
        participantEmailLookup: {},
        participantNameLookup: {},
        targetParticipantsPerRoom: 2,
      );

      expect(payload['algorithm'], 'binaryGroupMatch');
      expect(payload['participants'], {
        'p1': {'binaryAnswerMask': '010', 'freeTextResponse': 'I like hiking'},
        'p2': {'freeTextResponse': 'I enjoy reading'},
        'p3': {'freeTextResponse': ''},
      });
    });

    test(
        'throws an error when at least three free-text responses exist but one is empty and there are no binary answers',
        () {
      expect(
        () => buildFranklyMatchApiPayload(
          participantSurveyResponsesLookup: {},
          participantFreeTextResponsesLookup: {
            'p1': 'I like hiking',
            'p2': 'I enjoy reading',
            'p3': '',
          },
          participantEmailLookup: {},
          participantNameLookup: {},
          targetParticipantsPerRoom: 2,
        ),
        throwsA(isA<Exception>()),
      );
    });

    test('includes email alongside freeTextResponse when present', () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {},
        participantFreeTextResponsesLookup: {
          'p1': 'I like hiking',
          'p2': 'I enjoy reading',
          'p3': 'I am a dinosaur',
        },
        participantEmailLookup: {
          'p1': 'p1@example.com',
          'p2': 'p2@example.com',
          'p3': 'p3@example.com',
        },
        participantNameLookup: {},
        targetParticipantsPerRoom: 2,
      );

      expect(
        payload['participants'],
        {
          'p1': {
            'freeTextResponse': 'I like hiking',
            'email': 'p1@example.com',
          },
          'p2': {
            'freeTextResponse': 'I enjoy reading',
            'email': 'p2@example.com',
          },
          'p3': {
            'freeTextResponse': 'I am a dinosaur',
            'email': 'p3@example.com',
          },
        },
      );
    });

    test('includes name alongside freeTextResponse when present', () {
      final payload = buildFranklyMatchApiPayload(
        participantSurveyResponsesLookup: {},
        participantFreeTextResponsesLookup: {
          'p1': 'I like hiking',
          'p2': 'I enjoy reading',
          'p3': 'I am a dinosaur',
        },
        participantEmailLookup: {},
        participantNameLookup: {
          'p1': 'Pat Smith',
          'p2': 'Alex Johnson',
          'p3': 'Charlie Brown',
        },
        targetParticipantsPerRoom: 2,
      );

      expect(
        payload['participants'],
        {
          'p1': {
            'freeTextResponse': 'I like hiking',
            'name': 'Pat Smith',
          },
          'p2': {
            'freeTextResponse': 'I enjoy reading',
            'name': 'Alex Johnson',
          },
          'p3': {
            'freeTextResponse': 'I am a dinosaur',
            'name': 'Charlie Brown',
          },
        },
      );
    });
  });

  group('distributeFacilitatorsEvenly', () {
    const templateId = 'template-1';
    late String communityId;

    setUp(() async {
      communityId = await communityTestUtils.createTestCommunity();
    });

    /// Creates a hosted event, joins [participants] (id -> membership status)
    /// as present, runs breakout assignment with two per room, and returns the
    /// resulting rooms.
    Future<List<BreakoutRoom>> assignWithParticipants({
      required Map<String, MembershipStatus> participants,
      bool? distributeFacilitatorsEvenly,
    }) async {
      final breakoutSessionId = uuid.v4();
      var event = Event(
        id: uuid.v4(),
        status: EventStatus.active,
        communityId: communityId,
        templateId: templateId,
        creatorId: adminUserId,
        nullableEventType: EventType.hosted,
        collectionPath: '',
        eventSettings: distributeFacilitatorsEvenly == null
            ? null
            : EventSettings(
                distributeFacilitatorsEvenly: distributeFacilitatorsEvenly,
              ),
        agendaItems: [AgendaItem(id: 'first', content: 'Welcome')],
      );
      event = await eventTestUtils.createEvent(
        event: event,
        userId: adminUserId,
      );

      for (final entry in participants.entries) {
        await eventTestUtils.joinEvent(
          communityId: communityId,
          templateId: templateId,
          eventId: event.id,
          uid: entry.key,
          breakoutSessionId: breakoutSessionId,
          participantMembershipStatus: entry.value,
        );
      }

      await liveMeetingTestUtils.addMeetingEvent(
        liveMeetingPath: liveMeetingTestUtils.getLiveMeetingPath(event),
        meetingEvent: LiveMeetingEvent(
          agendaItem: event.agendaItems.first.id,
          event: LiveMeetingEventType.agendaItemStarted,
        ),
      );

      await liveMeetingTestUtils.initiateBreakoutSession(
        event: event,
        breakoutSessionId: breakoutSessionId,
        userId: adminUserId,
      );

      final roomDocs = await firestore
          .collection(
            liveMeetingTestUtils.getBreakoutRoomsCollection(
              event: event,
              breakoutSessionId: breakoutSessionId,
            ),
          )
          .get();
      return roomDocs.documents
          .map(
            (doc) => BreakoutRoom.fromJson(
              firestoreUtils.fromFirestoreJson(doc.data.toMap()),
            ),
          )
          .toList();
    }

    int supportCount(BreakoutRoom room, Set<String> supportIds) =>
        room.participantIds.where(supportIds.contains).length;

    test(
        'spreads facilitators, moderators and admins so every room gets one when there are enough',
        () async {
      const supportIds = {'admin-a', 'mod-b', 'fac-c', 'fac-d'};
      final rooms = await assignWithParticipants(
        participants: {
          'admin-a': MembershipStatus.admin,
          'mod-b': MembershipStatus.moderator,
          'fac-c': MembershipStatus.facilitator,
          'fac-d': MembershipStatus.facilitator,
          'member-e': MembershipStatus.member,
          'attendee-f': MembershipStatus.attendee,
          'attendee-g': MembershipStatus.attendee,
          'attendee-h': MembershipStatus.attendee,
        },
      );

      expect(rooms, hasLength(4));
      for (final room in rooms) {
        expect(room.participantIds, hasLength(2));
        expect(supportCount(room, supportIds), 1, reason: room.roomName);
        expect(room.originalParticipantIdsAssignment, room.participantIds);
      }
      expect(
        rooms.expand((room) => room.participantIds).toSet(),
        hasLength(8),
      );
    });

    test(
        'never puts a second facilitator in a room while another has none when there are too few',
        () async {
      const supportIds = {'fac-a', 'fac-b'};
      final rooms = await assignWithParticipants(
        participants: {
          'fac-a': MembershipStatus.facilitator,
          'fac-b': MembershipStatus.facilitator,
          'attendee-c': MembershipStatus.attendee,
          'attendee-d': MembershipStatus.attendee,
          'attendee-e': MembershipStatus.attendee,
          'attendee-f': MembershipStatus.attendee,
          'attendee-g': MembershipStatus.attendee,
          'attendee-h': MembershipStatus.attendee,
        },
      );

      expect(rooms, hasLength(4));
      final counts = rooms.map((room) => supportCount(room, supportIds));
      expect(counts.where((count) => count == 1), hasLength(2));
      expect(counts.where((count) => count > 1), isEmpty);
      for (final room in rooms) {
        expect(room.participantIds, hasLength(2));
      }
    });
  });
}
