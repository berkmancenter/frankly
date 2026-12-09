import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:collection/collection.dart';
import 'package:firebase_admin_interop/firebase_admin_interop.dart'
    hide EventType;
import 'package:firebase_functions_interop/firebase_functions_interop.dart';
import 'package:get_it/get_it.dart';
import 'package:frankly_match/frankly_match.dart' as frankly_match;
import 'package:node_http/node_http.dart' as http;
import '../../../utils/infra/firestore_utils.dart';
import '../../../utils/utils.dart';
import '../agora_api.dart';
import '../agora_stt_api.dart';
import 'package:data_models/events/event.dart';
import 'package:data_models/recording/recording_session.dart';
import 'package:data_models/events/live_meetings/live_meeting.dart';
import 'package:data_models/events/live_meetings/meeting_guide.dart';
import 'package:data_models/community/membership.dart';
import 'package:data_models/utils/utils.dart';
import 'package:meta/meta.dart';
import 'package:uuid/uuid.dart';
import 'package:quiver/collection.dart';
import 'package:quiver/iterables.dart';

const kShouldUseHostedMatchApiFunctions = false;

/// A utility class for handling assignments to breakouts.
class AssignToBreakouts {
  @visibleForTesting
  static math.Random random = math.Random();

  AssignToBreakouts();

  Stopwatch? _stopWatch;

  void profile(String log) {
    _stopWatch ??= Stopwatch()..start();

    print('${_stopWatch!.elapsed}: $log');
  }

  Future<List<BreakoutRoom>> _assignBreakoutsBasedOnTargetSize({
    required int targetParticipantsPerRoom,
    required List<Participant> presentParticipants,
    required String creatorId,
    required CollectionReference breakoutRoomsCollection,
    required bool alwaysRecord,
  }) async {
    print('starting breakout assignment');
    final presentParticipantIds = presentParticipants.map((p) => p.id).toList();

    print('getting membership lookup');
    // Order by Membership Status
    // Generate a lookup of present participants memberships
    final participantMembershipLookup = <String, MembershipStatus>{
      for (Participant p in presentParticipants)
        if (p.membershipStatus != null) p.id: p.membershipStatus!,
    };

    print('bucketize members');
    // Put all members into buckets based off of membership status.
    final memberBuckets = SetMultimap<MembershipStatus, String>();
    for (final id in presentParticipantIds) {
      memberBuckets.add(
        participantMembershipLookup[id] ?? MembershipStatus.nonmember,
        id,
      );
    }

    print('Get all grouped ids in order');
    // Print out all values from the multimap in order of the MembershipStatus Enum
    final groupedIds = [
      for (final status in MembershipStatus.values) memberBuckets[status],
    ].expand((list) => list).toList();

    print('calculate num rooms');
    final int numRooms;
    if (targetParticipantsPerRoom == 0) {
      numRooms = 1;
    } else {
      numRooms = math.max(
        1,
        (presentParticipantIds.length.toDouble() / targetParticipantsPerRoom)
            .round(),
      );
    }

    print('generate list of room participants');
    final roomParticipants = List.generate(numRooms, (i) => <String>[]);
    for (int i = 0; i < groupedIds.length; i++) {
      roomParticipants[i % numRooms].add(groupedIds[i]);
    }

    print('create rooms');
    final rooms = <BreakoutRoom>[];
    for (var i = 0; i < roomParticipants.length; i++) {
      rooms.add(
        BreakoutRoom(
          roomId: breakoutRoomsCollection.document().documentID,
          creatorId: creatorId,
          roomName: (i + 1).toString(),
          orderingPriority: i,
          participantIds: roomParticipants[i],
          originalParticipantIdsAssignment: roomParticipants[i],
          record: alwaysRecord,
        ),
      );
    }

    print('return rooms');
    return rooms;
  }

  String? _getJoinParametersOrNull(
    Participant participant,
    Event event,
  ) {
    String? surveyAnswers;
    final multipleChoiceQuestions = participant.breakoutRoomSurveyQuestions
        .where((q) => q.type == BreakoutQuestionType.multipleChoice)
        .toList();
    final allQuestionsAnswered =
        multipleChoiceQuestions.every((q) => q.answerOptionId.isNotEmpty);
    if (allQuestionsAnswered) {
      final surveyResponses = multipleChoiceQuestions.map((q) {
        final answerId = q.answerOptionId;
        final answerIndex = q.answers.indexWhere(
          (answer) => answer.options.any((option) => option.id == answerId),
        );
        return answerIndex == 0 ? 0 : 1;
      }).join();
      surveyAnswers = surveyResponses;
    }

    final joinParameters = participant.joinParameters ?? {};
    if ((surveyAnswers == null || surveyAnswers.isEmpty) &&
        joinParameters['eventId'] == event.id) {
      surveyAnswers = joinParameters['am'];
    }

    if (surveyAnswers != null &&
        surveyAnswers.isNotEmpty &&
        surveyAnswers.split('').every((c) => ['0', '1'].contains(c))) {
      return surveyAnswers;
    }
    return null;
  }

  void _normalizeParticipantSurveyResponses(
    Map<String, String> participantSurveyResponsesLookup,
    Event event,
  ) {
    int numberOfQuestions = event.breakoutRoomDefinition?.breakoutQuestions
            .where((q) => q.type == BreakoutQuestionType.multipleChoice)
            .length ??
        0;

    final hasQuestions = numberOfQuestions > 0;
    if (!hasQuestions && participantSurveyResponsesLookup.values.isNotEmpty) {
      // If breakouts didnt specify a number of questions, get the max answer mask length.
      numberOfQuestions = participantSurveyResponsesLookup.values
          .map((s) => s.length)
          .reduce(math.max);
    }

    final int nonNullNumberOfQuestions = math.min(9, numberOfQuestions);

    // Update all values to be numberOfQuestions in length.
    participantSurveyResponsesLookup.updateAll((key, value) {
      if (value.length > nonNullNumberOfQuestions) {
        return value.substring(0, nonNullNumberOfQuestions);
      } else if (value.length < nonNullNumberOfQuestions) {
        final paddingLength = nonNullNumberOfQuestions - value.length;

        final padding = [
          for (int i = 0; i < paddingLength; i++) random.nextBool() ? 0 : 1,
        ].join();

        return '$value$padding';
      }

      return value;
    });
  }

  Future<List<BreakoutRoom>> _assignBreakoutsForSmartMatch({
    required int targetParticipantsPerRoom,
    required List<Participant> presentParticipants,
    required String creatorId,
    required Event event,
    required CollectionReference breakoutRoomsCollection,
    required bool useHostedApi,
  }) async {
    profile('starting smart match with authUid: $creatorId');

    final unmatchedParticipants = presentParticipants.toList();

    // Match all participants who have an assigned match_id
    profile('prematching: ${unmatchedParticipants.length}');

    final prematches = <String, List<Participant>>{};
    for (final participant in unmatchedParticipants) {
      final joinParameters = participant.joinParameters ?? {};
      final matchId = joinParameters['match_id'];
      if (matchId != null &&
          matchId.isNotEmpty &&
          joinParameters['eventId'] == event.id) {
        print('adding match for $matchId');
        final prematchList = prematches[matchId] ?? <Participant>[];
        prematchList.add(participant);
        prematches[matchId] = prematchList;
      }
    }

    // Remove all prematches where one partner is present from the rest of matching.
    prematches.removeWhere((_, partners) => partners.length < 2);
    final prematchedIds =
        prematches.values.expand((p) => p).map((p) => p.id).toSet();
    unmatchedParticipants.removeWhere((p) => prematchedIds.contains(p.id));
    print('prematches: ${prematches.length}');
    print('unmatched: ${unmatchedParticipants.length}');

    // Build survey responses lookup for unmatched users with a valid answer mask
    print('unmatched: ${unmatchedParticipants.length}');
    final participantSurveyResponsesLookup = <String, String>{};
    for (final participant in unmatchedParticipants) {
      final joinParameters = _getJoinParametersOrNull(participant, event);
      if (joinParameters != null) {
        participantSurveyResponsesLookup[participant.id] = joinParameters;
      }
    }
    _normalizeParticipantSurveyResponses(
      participantSurveyResponsesLookup,
      event,
    );

    // Build free-text responses lookup for unmatched users who answered the
    // event's free-text registration question (at most one such question is
    // allowed per event). This is only ever sent to the hosted match API
    // below -- the local frankly_match package only understands binary
    // answer masks, so it has no way to factor free-text responses into
    // local bucketMatch/groupMatch matching.
    final participantFreeTextResponsesLookup = <String, String>{
      for (final participant in unmatchedParticipants)
        for (final question in participant.breakoutRoomSurveyQuestions)
          if (question.type == BreakoutQuestionType.freeText &&
              question.freeTextAnswer != null &&
              question.freeTextAnswer!.isNotEmpty)
            participant.id: question.freeTextAnswer!,
    };

    // Attach the participant's email alongside their free-text response, if available.
    final participantEmailLookup = <String, String>{
      for (final participant in unmatchedParticipants)
        for (final question in participant.breakoutRoomSurveyQuestions)
          if (question.type == BreakoutQuestionType.freeText &&
              question.freeTextAnswer != null &&
              question.freeTextAnswer!.isNotEmpty &&
              participant.email != null &&
              participant.email!.isNotEmpty)
            participant.id: participant.email!,
    };

    // Attach the participant's name alongside their free-text response, if available.
    final participantNameLookup = <String, String>{
      for (final participant in unmatchedParticipants)
        for (final question in participant.breakoutRoomSurveyQuestions)
          if (question.type == BreakoutQuestionType.freeText &&
              question.freeTextAnswer != null &&
              question.freeTextAnswer!.isNotEmpty &&
              participant.name != null &&
              participant.name!.isNotEmpty)
            participant.id: participant.name!,
    };

    final nonNullSurveyResponsesLength = participantSurveyResponsesLookup
        .entries
        .where((e) => e.value.isNotEmpty)
        .length;
    print(
      'Starting smart matching with non null participant survey count: $nonNullSurveyResponsesLength',
    );

    print('target participants: $targetParticipantsPerRoom');

    // Smart match users who had valid survey responses
    profile('smart matching');
    List<frankly_match.MatchGroup>? smartMatches;
    var diffusionStatementsByGroupId = <String, String>{};
    if (useHostedApi &&
        (participantSurveyResponsesLookup.isNotEmpty ||
            participantFreeTextResponsesLookup.isNotEmpty)) {
      print('Calling hosted Frankly Match API for smart matching');
      try {
        final smartMatchApiResult = await createFranklyMatchApiGroups(
          participantSurveyResponsesLookup: participantSurveyResponsesLookup,
          participantFreeTextResponsesLookup:
              participantFreeTextResponsesLookup,
          participantEmailLookup: participantEmailLookup,
          participantNameLookup: participantNameLookup,
          targetParticipantsPerRoom: targetParticipantsPerRoom,
        );
        smartMatches = smartMatchApiResult.groups;
        diffusionStatementsByGroupId =
            smartMatchApiResult.diffusionStatementsByGroupId;
      } catch (e) {
        // smartMatches will remain null if an exception is thrown.
        print('Error creating smart matches: $e');
      }
    }
    if (smartMatches == null) {
      if (targetParticipantsPerRoom <= 2 ||
          participantSurveyResponsesLookup.length <= 2) {
        smartMatches = frankly_match.bucketMatch(
          samples: participantSurveyResponsesLookup,
        );
      } else {
        final adjustedTargetParticipants = calculateAdjustedTargetParticipants(
          participantSurveyResponsesLookup.length,
          targetParticipantsPerRoom,
        );
        smartMatches = frankly_match.groupMatch(
          participantResponses: participantSurveyResponsesLookup,
          targetGroupSize: adjustedTargetParticipants,
        );
      }
    }

    print('Total smart match groups before filtering: ${smartMatches.length}');
    if (smartMatches.isNotEmpty &&
        smartMatches.last.participantIds.length < targetParticipantsPerRoom) {
      smartMatches.removeLast();
    }
    final smartMatchedIds =
        smartMatches.expand((p) => p.participantIds).toSet();
    unmatchedParticipants.removeWhere((p) => smartMatchedIds.contains(p.id));
    print('smartMatches: ${smartMatches.length}');

    // Match any leftover unmatched participants
    profile('leftover matching');
    print('unmatched: ${unmatchedParticipants.length}');
    final leftoverMatches = partition(
      unmatchedParticipants.map((e) => e.id),
      targetParticipantsPerRoom,
    )
        .mapIndexed(
          (index, ids) => frankly_match.MatchGroup(
            index.toString(),
            ids.toList(),
          ),
        )
        .toList();
    print('leftovermatches: ${leftoverMatches.length}');

    final List<frankly_match.MatchGroup> allMatches = [
      ...smartMatches,
      ...leftoverMatches,
    ];

    if (allMatches.length > 1 && allMatches.last.participantIds.length == 1) {
      final loneUser = allMatches.removeLast().participantIds.single;
      allMatches.last.participantIds.add(loneUser);
    }
    profile('total matches: ${prematches.length + allMatches.length}');

    final breakoutMatchIdsToRecord = event.breakoutMatchIdsToRecord.toSet();
    final prematchEntries = prematches.entries.toList();

    int i = 0;
    return [
      for (i = 0; i < prematchEntries.length; i++)
        BreakoutRoom(
          roomId: breakoutRoomsCollection.document().documentID,
          creatorId: creatorId,
          roomName: (i + 1).toString(),
          orderingPriority: i,
          participantIds: prematchEntries[i].value.map((p) => p.id).toList(),
          originalParticipantIdsAssignment:
              prematchEntries[i].value.map((p) => p.id).toList(),
          record: (event.eventSettings?.alwaysRecord ?? false) ||
              breakoutMatchIdsToRecord.contains(prematchEntries[i].key),
        ),
      for (var j = 0; j < allMatches.length; j++)
        BreakoutRoom(
          roomId: breakoutRoomsCollection.document().documentID,
          creatorId: creatorId,
          roomName: (j + i + 1).toString(),
          orderingPriority: j + i,
          participantIds: allMatches[j].participantIds,
          originalParticipantIdsAssignment: allMatches[j].participantIds,
          record: event.eventSettings?.alwaysRecord ?? false,
          diffusionStatement: diffusionStatementsByGroupId[allMatches[j].id],
        ),
    ];
  }

  /// Check if we would get a better distribution of users per room by adjusting the target.
  ///
  /// This can add an extra room if that will make the average number of users per room closer to
  /// the target.
  ///
  /// An example is with 18 participants and a target of 10, the default smart matching is 1 room of
  /// 18. This will lower the target to 9 in order to make 2 rooms of 9.
  static int calculateAdjustedTargetParticipants(
    int numParticipants,
    int targetParticipantsPerRoom,
  ) {
    if (targetParticipantsPerRoom < 4) {
      return targetParticipantsPerRoom;
    }
    final numRoomsDouble =
        numParticipants / targetParticipantsPerRoom.toDouble();

    final higherTarget = numParticipants / numRoomsDouble.floor();
    final lowerTarget = numParticipants / numRoomsDouble.ceil();

    final higherTargetDiff = (higherTarget - targetParticipantsPerRoom).abs();
    final lowerTargetDiff = (lowerTarget - targetParticipantsPerRoom).abs();

    final int adjustedTargetParticipantsPerRoom;
    if (higherTargetDiff < lowerTargetDiff) {
      adjustedTargetParticipantsPerRoom = higherTarget.floor();
    } else {
      adjustedTargetParticipantsPerRoom = lowerTarget.floor();
    }

    if (adjustedTargetParticipantsPerRoom != targetParticipantsPerRoom) {
      print(
        'Adjusting target participants to $adjustedTargetParticipantsPerRoom to create better room distribution',
      );
    }

    return adjustedTargetParticipantsPerRoom;
  }

  /// Spreads support members (facilitators, moderators, admins and owners)
  /// as evenly as possible across [rooms].
  ///
  /// Only the surplus is moved: a support member leaves a room only when that
  /// room has at least two more support members than another room, so matched
  /// groups stay intact wherever possible. Afterwards no room has a second
  /// support member while another room has none. When there are fewer support
  /// members than rooms, some rooms end up without one.
  @visibleForTesting
  static List<BreakoutRoom> distributeSupportMembersEvenly({
    required List<BreakoutRoom> rooms,
    required Set<String> supportMemberIds,
  }) {
    if (rooms.length < 2 || supportMemberIds.isEmpty) {
      return rooms;
    }

    final roomParticipants = [
      for (final room in rooms) room.participantIds.toList(),
    ];
    List<String> supportIn(int roomIndex) =>
        roomParticipants[roomIndex].where(supportMemberIds.contains).toList();

    print('Initial room participants: $roomParticipants');

    while (true) {
      var maxIndex = 0;
      var minIndex = 0;
      for (var i = 1; i < roomParticipants.length; i++) {
        final support = supportIn(i).length;
        final size = roomParticipants[i].length;

        // Take from the room with the most support members, preferring the
        // larger room so room sizes stay balanced too.
        final maxSupport = supportIn(maxIndex).length;
        if (support > maxSupport ||
            (support == maxSupport &&
                size > roomParticipants[maxIndex].length)) {
          maxIndex = i;
          print('New maxIndex: $maxIndex');
        }

        // Give to the room with the fewest support members, preferring the
        // smaller room.
        final minSupport = supportIn(minIndex).length;
        if (support < minSupport ||
            (support == minSupport &&
                size < roomParticipants[minIndex].length)) {
          minIndex = i;
          print('New minIndex: $minIndex');
        }
      }

      if (supportIn(maxIndex).length - supportIn(minIndex).length <= 1) {
        print(
          'Support members are balanced: maxIndex $maxIndex, minIndex $minIndex',
        );
        break;
      }

      final moved = supportIn(maxIndex).last;
      roomParticipants[maxIndex].remove(moved);
      roomParticipants[minIndex].add(moved);
      print('Moved $moved from room $maxIndex to room $minIndex');
    }

    print('Final room participants: $roomParticipants');
    return [
      for (var i = 0; i < rooms.length; i++)
        rooms[i].copyWith(
          participantIds: roomParticipants[i],
          originalParticipantIdsAssignment: roomParticipants[i],
        ),
    ];
  }

  @visibleForTesting
  Future<void> writeDocumentsToCollection({
    required CollectionReference breakoutSessionCollection,
    required List<BreakoutRoom> rooms,
    required List<AgendaItem> agendaItems,
    String? parentMirroredAgendaItemId,
  }) {
    return Future.wait(
      partition(rooms, 249).map((sublist) {
        final batch = firestore.batch();
        for (final room in sublist) {
          final roomDocumentRef =
              breakoutSessionCollection.document(room.roomId);
          batch.setData(
            roomDocumentRef,
            DocumentData.fromMap(
              firestoreUtils.toFirestoreJson(room.toJson()),
            ),
          );
          // Hosted breakouts mirror the parent meeting's current item;
          // otherwise each room starts on its own resolved first item (which
          // may substitute or skip a {diffusionStatement} token depending on
          // this room's diffusionStatement).
          final roomAgendaItemId = parentMirroredAgendaItemId ??
              resolveAgendaItemsForDiffusionStatement(
                agendaItems,
                room.diffusionStatement,
                showUnresolvedAsError: !isProductionEnvironment,
              ).firstOrNull?.id;
          if (roomAgendaItemId != null) {
            final liveMeetingDoc = roomDocumentRef
                .collection('live-meetings')
                .document(room.roomId);
            batch.setData(
              liveMeetingDoc,
              DocumentData.fromMap(
                jsonSubset(
                  [LiveMeeting.kFieldEvents],
                  firestoreUtils.toFirestoreJson(
                    LiveMeeting(
                      events: [
                        LiveMeetingEvent(
                          event: LiveMeetingEventType.agendaItemStarted,
                          agendaItem: roomAgendaItemId,
                          hostless: true,
                          timestamp: DateTime.now().toUtc(),
                        ),
                      ],
                    ).toJson(),
                  ),
                ),
              ),
            );
          }
        }
        return batch.commit();
      }).toList(),
    );
  }

  @visibleForTesting
  Future<Iterable<DocumentSnapshot>> getParticipantSnapshots({
    required String participantsPath,
  }) async {
    final characterFilters = '247ADHLPTXaekmptw'.split('');

    final queries = <Future<QuerySnapshot>>[];
    for (int i = 0; i <= characterFilters.length; i++) {
      final previous = i - 1 >= 0 ? characterFilters[i - 1] : null;
      final next = i < characterFilters.length ? characterFilters[i] : null;

      print('query: $previous <= search < $next');

      DocumentQuery query = firestore.collection(participantsPath);
      if (previous != null) {
        query =
            query.where(Participant.kFieldId, isGreaterThanOrEqualTo: previous);
      }
      if (next != null) {
        query = query.where(Participant.kFieldId, isLessThan: next);
      }

      Future<QuerySnapshot> executeQuery() async {
        profile('$i starting snapshots');
        final docSnapshots = await query.select([
          Participant.kFieldId,
          Participant.kFieldStatus,
          Participant.kFieldIsPresent,
          Participant.kAvailableForBreakoutSessionId,
          Participant.kFieldMembershipStatus,
          Participant.kFieldBreakoutRoomSurveyQuestions,
          Participant.kFieldEmail,
          Participant.kFieldName,
          'joinParameters.participant_id',
          'joinParameters.match_id',
          'joinParameters.eventId',
          'joinParameters.am',
        ]).get();

        profile('$i finished snapshots');
        return docSnapshots;
      }

      queries.add(executeQuery());
    }

    final allSnapshots = await Future.wait(queries);
    profile('docs per query:');
    print(
      Map.fromEntries([
        for (int i = 0; i < allSnapshots.length; i++)
          MapEntry(i, allSnapshots[i].documents.length),
      ]),
    );
    final allDocs = allSnapshots.expand((q) => q.documents).toList();

    profile('filtering down to one doc per ID');
    final allDocIds = allDocs.map((d) => d.documentID).toSet();
    profile('all doc length: ${allDocIds.length}');
    final filteredDocs = allDocs.where((d) {
      final idIsFound = allDocIds.contains(d.documentID);
      allDocIds.remove(d.documentID);
      return idIsFound;
    }).toList();
    profile('filtering down to one doc per ID Done');
    print('all doc length: ${filteredDocs.length}');

    return filteredDocs;
  }

  /// Update the live meeting to reflect that we are currently processing assignments.
  ///
  /// If assignments has already started or finished processing we do nothing. If the meeting has
  /// been in processing assignments for some timeout duration, we go ahead and start processing
  /// again. The goal of this is to prevent race conditions so that only one caller is processing
  /// assignments at once.
  Future<bool> _markProcessingAssignmentsIfAvailable({
    required String liveMeetingPath,
    required String breakoutSessionId,
    required BreakoutAssignmentMethod assignmentMethod,
    required int targetParticipantsPerRoom,
    bool includeWaitingRoom = false,
    required String processingId,
  }) async {
    const processingTimeout = Duration(seconds: 45);
    return await firestore.runTransaction((transaction) async {
      final liveMeetingDoc = firestore.document(liveMeetingPath);
      final document = await transaction.get(liveMeetingDoc);
      final liveMeeting = LiveMeeting.fromJson(
        firestoreUtils.fromFirestoreJson(document.data.toMap()),
      );
      final currentBreakoutSession = liveMeeting.currentBreakoutSession;

      final isNewSession =
          currentBreakoutSession?.breakoutRoomSessionId != breakoutSessionId;

      final isPendingOrInactive = [
        BreakoutRoomStatus.pending,
        BreakoutRoomStatus.inactive,
      ].contains(currentBreakoutSession?.breakoutRoomStatus);

      final statusUpdateTime =
          currentBreakoutSession?.statusUpdatedTime ?? DateTime.now();
      final isProcessingCanceled = currentBreakoutSession?.breakoutRoomStatus ==
              BreakoutRoomStatus.processingAssignments &&
          (currentBreakoutSession?.processingId == null ||
              statusUpdateTime.difference(DateTime.now()) > processingTimeout);

      if (isNewSession || isPendingOrInactive || isProcessingCanceled) {
        transaction.update(
          liveMeetingDoc,
          UpdateData.fromMap(
            jsonSubset(
              [LiveMeeting.kFieldCurrentBreakoutSession],
              firestoreUtils.toFirestoreJson(
                LiveMeeting(
                  currentBreakoutSession: BreakoutRoomSession(
                    processingId: processingId,
                    breakoutRoomStatus:
                        BreakoutRoomStatus.processingAssignments,
                    assignmentMethod: assignmentMethod,
                    hasWaitingRoom: includeWaitingRoom,
                    breakoutRoomSessionId: breakoutSessionId,
                    targetParticipantsPerRoom: targetParticipantsPerRoom,
                    useHostedApi: kShouldUseHostedMatchApiFunctions,
                  ),
                ).toJson(),
              ),
            ),
          ),
        );
        return true;
      }

      return false;
    });
  }

  Future<void> _processAssignments({
    required String liveMeetingPath,
    required Event event,
    required String breakoutSessionId,
    required String creatorId,
    required BreakoutAssignmentMethod assignmentMethod,
    required int targetParticipantsPerRoom,
    required String processingId,
    required bool useHostedApi,
    bool includeWaitingRoom = false,
  }) async {
    profile('getting participants');
    final participantSnapshots = (await getParticipantSnapshots(
      participantsPath: '${event.fullPath}/event-participants',
    ))
        .toList();

    profile('participants snapshot gotten');
    var presentParticipants = participantSnapshots
        .map(
          (doc) => Participant.fromJson(
            firestoreUtils.fromFirestoreJson(doc.data.toMap()),
          ),
        )
        .toList();
    profile('constructed objects from json');
    presentParticipants = presentParticipants.where((participant) {
      final assignAllPresent = event.eventType == EventType.hosted;
      // If the breakout room already has a session ID, then make sure users
      // marked themselves ready for this session ID. Otherwise, just include
      // everyone who is present.
      final userIsAvailable = (!assignAllPresent &&
              participant.availableForBreakoutSessionId == breakoutSessionId) ||
          (assignAllPresent && participant.isPresent);
      return participant.status == ParticipantStatus.active && userIsAvailable;
    }).toList();

    profile('present available for breakouts ${presentParticipants.length}');

    final breakoutRoomsSessionDoc = firestore
        .document('$liveMeetingPath/breakout-room-sessions/$breakoutSessionId');
    final breakoutRoomsCollection =
        breakoutRoomsSessionDoc.collection('breakout-rooms');

    List<BreakoutRoom> breakoutRooms;
    final alwaysRecord = event.eventSettings?.alwaysRecord ?? false;

    if (assignmentMethod == BreakoutAssignmentMethod.targetPerRoom) {
      breakoutRooms = await _assignBreakoutsBasedOnTargetSize(
        targetParticipantsPerRoom: targetParticipantsPerRoom,
        presentParticipants: presentParticipants,
        creatorId: creatorId,
        breakoutRoomsCollection: breakoutRoomsCollection,
        alwaysRecord: alwaysRecord,
      );
    } else if (assignmentMethod == BreakoutAssignmentMethod.smartMatch) {
      breakoutRooms = await _assignBreakoutsForSmartMatch(
        targetParticipantsPerRoom: targetParticipantsPerRoom,
        presentParticipants: presentParticipants,
        creatorId: creatorId,
        event: event,
        breakoutRoomsCollection: breakoutRoomsCollection,
        useHostedApi: useHostedApi,
      );
    } else {
      throw Exception(
        'Unknown breakout rooms request assignment method: $assignmentMethod',
      );
    }

    final distributeFacilitatorsEvenly =
        event.eventSettings?.distributeFacilitatorsEvenly ?? true;
    if (distributeFacilitatorsEvenly) {
      final supportMemberIds = {
        for (final participant in presentParticipants)
          if (participant.membershipStatus?.isFacilitator ?? false)
            participant.id,
      };
      profile(
        'distributing ${supportMemberIds.length} support members evenly across ${breakoutRooms.length} rooms',
      );
      breakoutRooms = distributeSupportMembersEvenly(
        rooms: breakoutRooms,
        supportMemberIds: supportMemberIds,
      );
    }

    breakoutRooms = breakoutRooms.map((b) => b.copyWith()).toList();

    var maxBreakoutRoomNumber = breakoutRooms.length;

    if (includeWaitingRoom) {
      breakoutRooms.insert(
        0,
        BreakoutRoom(
          roomId: breakoutsWaitingRoomId,
          roomName: 'Waiting Room',
          orderingPriority: -1,
          creatorId: creatorId,
          participantIds: [],
          record: alwaysRecord,
        ),
      );
    }

    if (breakoutRooms.isEmpty) {
      maxBreakoutRoomNumber = 1;
      breakoutRooms.add(
        BreakoutRoom(
          roomId: breakoutRoomsCollection.document().documentID,
          roomName: '1',
          orderingPriority: 0,
          creatorId: creatorId,
          participantIds: [],
          record: alwaysRecord,
        ),
      );
    }

    profile('Verifying that our processing ID still matches');
    final currentLiveMeeting = await firestoreUtils.getFirestoreObject(
      path: liveMeetingPath,
      constructor: (map) {
        print(map);
        return LiveMeeting.fromJson(map);
      },
    );
    if (currentLiveMeeting.currentBreakoutSession?.breakoutRoomStatus !=
            BreakoutRoomStatus.processingAssignments ||
        currentLiveMeeting.currentBreakoutSession?.processingId !=
            processingId) {
      profile(
        'No longer processing or processingId doesnt match. Returning without writing rooms',
      );
      profile(
        'status: ${currentLiveMeeting.currentBreakoutSession?.breakoutRoomStatus}',
      );
      profile(
        'processingId: ${currentLiveMeeting.currentBreakoutSession?.processingId}',
      );
      return;
    }

    profile('writing rooms ${breakoutRooms.length}');

    String? parentMirroredAgendaItemId;
    if (event.eventType == EventType.hosted) {
      parentMirroredAgendaItemId = currentLiveMeeting.events
          .where((e) => LiveMeetingEventType.agendaItemStarted == e.event)
          .lastOrNull
          ?.agendaItem;
    }

    await writeDocumentsToCollection(
      breakoutSessionCollection: breakoutRoomsCollection,
      rooms: breakoutRooms,
      agendaItems: event.agendaItems,
      parentMirroredAgendaItemId: parentMirroredAgendaItemId,
    );

    // Start recordings immediately after room assignment so there is exactly
    // one writer and no risk of concurrent joins racing on the same room.
    // Check both eventSettings.alwaysRecord and liveMeeting.record -- the
    // latter is set when the event is created via the ?record=true URL param.
    final sttTasks = <MapEntry<String, String>>[];
    if (alwaysRecord || currentLiveMeeting.record) {
      final agoraUtils = AgoraUtils();
      final recordingRoomIds = breakoutRooms
          .where((r) => r.roomId != breakoutsWaitingRoomId)
          .map((r) => r.roomId)
          .toList();
      print(
        'breakout_recording_start: eventId=${event.id} breakoutSessionId=$breakoutSessionId roomIds=$recordingRoomIds',
      );
      for (final room in breakoutRooms) {
        if (room.roomId == breakoutsWaitingRoomId) continue;
        final newSessionId = firestore
            .collection(RecordingSession.kCollection)
            .document()
            .documentID;
        final roomPath = '${breakoutRoomsCollection.path}/${room.roomId}';
        await firestore.document(roomPath).updateData(
              UpdateData.fromMap(
                {BreakoutRoom.kFieldRecordingSessionId: newSessionId},
              ),
            );
        try {
          await agoraUtils.recordRoom(
            roomId: room.roomId,
            sessionId: newSessionId,
            eventId: event.id,
            communityId: event.communityId,
            roomType: RecordingRoomType.breakout,
            breakoutSessionId: breakoutSessionId,
            chatPath: '$roomPath/chats/community_chat/messages',
            participantIds: room.participantIds,
          );
        } catch (e) {
          print(
            'Error starting recording for breakout room ${room.roomId}: $e',
          );
        }
        // Defer STT start until after the session doc is written so that slow
        // Agora API responses cannot block users from joining breakout rooms.
        sttTasks.add(MapEntry(room.roomId, newSessionId));
      }
    }

    profile('writing session doc');

    final breakoutRoomSession = BreakoutRoomSession(
      breakoutRoomSessionId: breakoutSessionId,
      breakoutRoomStatus: BreakoutRoomStatus.active,
      hasWaitingRoom: includeWaitingRoom,
      targetParticipantsPerRoom: targetParticipantsPerRoom,
      maxRoomNumber: maxBreakoutRoomNumber,
      assignmentMethod: assignmentMethod,
      useHostedApi: useHostedApi,
    );
    await breakoutRoomsSessionDoc.setData(
      DocumentData.fromMap(
        firestoreUtils.toFirestoreJson(breakoutRoomSession.toJson()),
      ),
    );

    await firestore.document(liveMeetingPath).setData(
          DocumentData.fromMap(
            firestoreUtils.toFirestoreJson({
              LiveMeeting.kFieldCurrentBreakoutSession:
                  breakoutRoomSession.toJson(),
            }),
          ),
          SetOptions(merge: true),
        );

    // Start STT after the session doc is written. Users can join now; STT may
    // miss a few seconds of early audio but won't block room assignment.
    for (final task in sttTasks) {
      try {
        final sttApi = AgoraSttApi();
        final agentId = await sttApi.startTranscription(
          channelName: task.key,
          language: 'en-US',
          fileNamePrefix: [event.id, breakoutSessionId, task.key, task.value],
        );
        await firestore
            .collection(RecordingSession.kCollection)
            .document(task.value)
            .updateData(
              UpdateData.fromMap({
                'agoraRttAgentId': agentId,
                'rttLanguage': 'en-US',
              }),
            );
      } catch (e) {
        print('Error starting STT for breakout room ${task.key}: $e');
        try {
          await firestore
              .collection(RecordingSession.kCollection)
              .document(task.value)
              .updateData(UpdateData.fromMap({'rttError': e.toString()}));
        } catch (_) {}
      }
    }

    profile('done writing');
  }

  Future<void> assignToBreakouts({
    required Event event,
    required String breakoutSessionId,
    required String creatorId,
    required BreakoutAssignmentMethod assignmentMethod,
    required int targetParticipantsPerRoom,
    required bool useHostedApi,
    bool includeWaitingRoom = false,
  }) async {
    final liveMeetingPath = '${event.fullPath}/live-meetings/${event.id}';

    final processingId = GetIt.instance.get<Uuid>().v4();
    profile(
      'updating breakout room to assigning with processingID: $processingId',
    );
    final markedProcessing = await _markProcessingAssignmentsIfAvailable(
      liveMeetingPath: liveMeetingPath,
      targetParticipantsPerRoom: targetParticipantsPerRoom,
      breakoutSessionId: breakoutSessionId,
      assignmentMethod: assignmentMethod,
      includeWaitingRoom: includeWaitingRoom,
      processingId: processingId,
    );

    if (!markedProcessing) {
      profile('Breakout session already processing. Returning.');
      return;
    }

    try {
      await _processAssignments(
        liveMeetingPath: liveMeetingPath,
        event: event,
        targetParticipantsPerRoom: targetParticipantsPerRoom,
        breakoutSessionId: breakoutSessionId,
        assignmentMethod: assignmentMethod,
        includeWaitingRoom: includeWaitingRoom,
        creatorId: creatorId,
        processingId: processingId,
        useHostedApi: useHostedApi,
      );
    } catch (e) {
      /// If there was a failure, update the processingID to null so that future callers know
      /// processing is not happening.
      await firestore.runTransaction((transaction) async {
        final liveMeetingDoc = firestore.document(liveMeetingPath);
        final document = await transaction.get(liveMeetingDoc);
        final liveMeeting = LiveMeeting.fromJson(
          firestoreUtils.fromFirestoreJson(document.data.toMap()),
        );
        final currentBreakoutSession = liveMeeting.currentBreakoutSession;

        if (currentBreakoutSession?.breakoutRoomStatus ==
                BreakoutRoomStatus.processingAssignments &&
            currentBreakoutSession?.processingId == processingId) {
          print('Updating live meeting doc processingID to null');
          transaction.update(
            liveMeetingDoc,
            UpdateData.fromMap({
              '${LiveMeeting.kFieldCurrentBreakoutSession}.${BreakoutRoomSession.kFieldProcessingId}':
                  null,
            }),
          );
        }
      });

      rethrow;
    }
  }
}

/// The result of calling the hosted Frankly Match API: the matched groups
/// (used to drive the matching pipeline) alongside any per-group diffusion
/// statement returned for that group.
class SmartMatchApiResult {
  final List<frankly_match.MatchGroup> groups;
  final Map<String, String> diffusionStatementsByGroupId;

  SmartMatchApiResult(this.groups, this.diffusionStatementsByGroupId);
}

/// Builds the request payload for the hosted Frankly Match API.
///
/// If at least three participants have a non-empty free-text response, the request uses
/// the `textGroupMatch` algorithm and omits all `binaryAnswerMask` fields. Otherwise,
/// it uses `binaryGroupMatch` and includes `binaryAnswerMask` (and `freeTextResponse` when available).
@visibleForTesting
Map<String, dynamic> buildFranklyMatchApiPayload({
  required Map<String, String> participantSurveyResponsesLookup,
  required Map<String, String> participantFreeTextResponsesLookup,
  required Map<String, String> participantEmailLookup,
  required Map<String, String> participantNameLookup,
  required int targetParticipantsPerRoom,
}) {
  // Sanity check: also ensure no empty free-text responses when using text group match
  final useTextGroupMatch = participantFreeTextResponsesLookup.length >= 3 &&
      participantFreeTextResponsesLookup.values
          .every((response) => response.isNotEmpty);
  final participantIds = {
    ...participantSurveyResponsesLookup.keys,
    ...participantFreeTextResponsesLookup.keys,
  };
  String? algorithm;

  if (useTextGroupMatch) {
    algorithm = 'textGroupMatch';
  } else if (participantSurveyResponsesLookup.isNotEmpty) {
    algorithm = 'binaryGroupMatch';
  } else {
    throw Exception(
      'No suitable algorithm found for the given participant responses.',
    );
  }

  return {
    'algorithm': algorithm,
    'targetGroupSize': targetParticipantsPerRoom,
    'participants': {
      for (final id in participantIds)
        id: {
          if (!useTextGroupMatch &&
              participantSurveyResponsesLookup.containsKey(id))
            'binaryAnswerMask': participantSurveyResponsesLookup[id],
          if (participantFreeTextResponsesLookup.containsKey(id))
            'freeTextResponse': participantFreeTextResponsesLookup[id],
          if (participantEmailLookup.containsKey(id))
            'email': participantEmailLookup[id],
          if (participantNameLookup.containsKey(id))
            'name': participantNameLookup[id],
        },
    },
  };
}

/// Call the hosted Frankly Match API to return matched groups.
Future<SmartMatchApiResult> createFranklyMatchApiGroups({
  required Map<String, String> participantSurveyResponsesLookup,
  required Map<String, String> participantFreeTextResponsesLookup,
  required Map<String, String> participantEmailLookup,
  required Map<String, String> participantNameLookup,
  required int targetParticipantsPerRoom,
}) async {
  final apiKey = functions.config.get('frankly_match.api_key') as String;
  final uri = Uri.parse(
    functions.config.get('frankly_match.api_url') as String,
  );
  final payload = buildFranklyMatchApiPayload(
    participantSurveyResponsesLookup: participantSurveyResponsesLookup,
    participantFreeTextResponsesLookup: participantFreeTextResponsesLookup,
    participantEmailLookup: participantEmailLookup,
    participantNameLookup: participantNameLookup,
    targetParticipantsPerRoom: targetParticipantsPerRoom,
  );
  print(
    'Calling Frankly Match API with '
    '${participantSurveyResponsesLookup.length} binary responses and '
    '${participantFreeTextResponsesLookup.length} free-text responses; '
    'targetGroupSize=$targetParticipantsPerRoom',
  );

  final response = await http.post(
    uri,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: jsonEncode(payload),
  );
  print('Frankly Match API response: ${response.statusCode} ${response.body}');

  if (response.statusCode != 200) {
    throw Exception(
      'Frankly Match API error ${response.statusCode}: ${response.body}',
    );
  }

  final body = jsonDecode(response.body) as Map<String, dynamic>;
  final results =
      (body['results'] as List<dynamic>).cast<Map<String, dynamic>>();
  final groups = results
      .map(
        (g) => frankly_match.MatchGroup(
          g['groupId'] as String,
          (g['participantIds'] as List<dynamic>).cast<String>(),
        ),
      )
      .toList();
  final diffusionStatementsByGroupId = <String, String>{
    for (final g in results)
      if ((g['diffusionStatement'] as String?)?.isNotEmpty ?? false)
        g['groupId'] as String: g['diffusionStatement'] as String,
  };
  return SmartMatchApiResult(groups, diffusionStatementsByGroupId);
}
