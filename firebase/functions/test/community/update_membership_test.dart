import 'package:data_models/community/community.dart';
import 'package:data_models/community/membership.dart';
import 'package:firebase_admin_interop/firebase_admin_interop.dart';
import 'package:firebase_functions_interop/firebase_functions_interop.dart';
import 'package:functions/community/update_membership.dart';
import 'package:functions/utils/subscription_plan_util.dart';
import 'package:mocktail/mocktail.dart';
import 'package:test/test.dart';
import 'package:data_models/cloud_functions/requests.dart';
import 'package:functions/utils/infra/firestore_utils.dart';

import '../util/community_test_utils.dart';
import '../util/function_test_fixture.dart';
import '../util/subscription_test_utils.dart';

void main() {
  const adminId = 'adminUserId';
  const memberId = 'memberUserId';
  const member2Id = 'memberUser2Id';
  String communityId = '';
  final communityTestUtils = CommunityTestUtils();
  setupTestFixture();

  setUp(() async {
    communityId = await communityTestUtils.createTestCommunity();

    // Set up initial memberships
    await communityTestUtils.addCommunityMember(
      communityId: communityId,
      userId: adminId,
      status: MembershipStatus.admin,
    );
    await communityTestUtils.addCommunityMember(
      communityId: communityId,
      userId: memberId,
      status: MembershipStatus.member,
    );
    await communityTestUtils.addCommunityMember(
      communityId: communityId,
      userId: member2Id,
      status: MembershipStatus.member,
    );
  });

  test('Owner should be able to promote member to admin', () async {
    final membershipUpdater = UpdateMembership();
    final req = UpdateMembershipRequest(
      communityId: communityId,
      userId: memberId,
      status: MembershipStatus.admin,
    );

    await membershipUpdater.action(
      req,
      CallableContext(adminUserId, null, 'fakeInstanceId'),
    );

    final membershipSnapshot = await firestore
        .document('memberships/$memberId/community-membership/$communityId')
        .get();
    final updatedMembership = Membership.fromJson(
      firestoreUtils.fromFirestoreJson(membershipSnapshot.data.toMap()),
    );

    expect(updatedMembership.status, equals(MembershipStatus.admin));
  });

  test('Promotion works when an existing admin doc lacks invisible field',
      () async {
    // Legacy doc with no invisible field
    await firestore
        .document('memberships/legacyAdminId/community-membership/$communityId')
        .setData(
          DocumentData.fromMap({
            Membership.kFieldUserId: 'legacyAdminId',
            Membership.kFieldCommunityId: communityId,
            Membership.kFieldStatus: 'admin',
          }),
        );

    await UpdateMembership().action(
      UpdateMembershipRequest(
        communityId: communityId,
        userId: memberId,
        status: MembershipStatus.moderator,
      ),
      CallableContext(adminUserId, null, 'fakeInstanceId'),
    );

    final membershipSnapshot = await firestore
        .document('memberships/$memberId/community-membership/$communityId')
        .get();
    expect(
      membershipSnapshot.data.getString(Membership.kFieldStatus),
      equals('moderator'),
    );
  });

  test('Admin should be able to promote member to mod', () async {
    final membershipUpdater = UpdateMembership();
    final req = UpdateMembershipRequest(
      communityId: communityId,
      userId: memberId,
      status: MembershipStatus.moderator,
    );

    await membershipUpdater.action(
      req,
      CallableContext(adminId, null, 'fakeInstanceId'),
    );

    final membershipSnapshot = await firestore
        .document('memberships/$memberId/community-membership/$communityId')
        .get();
    final updatedMembership = Membership.fromJson(
      firestoreUtils.fromFirestoreJson(membershipSnapshot.data.toMap()),
    );

    expect(updatedMembership.status, equals(MembershipStatus.moderator));
  });

  test('Admin should not be able to modify owner status', () async {
    final membershipUpdater = UpdateMembership();
    final req = UpdateMembershipRequest(
      communityId: communityId,
      userId: adminUserId,
      status: MembershipStatus.admin,
    );

    expect(
      () async {
        await membershipUpdater.action(
          req,
          CallableContext(adminId, null, 'fakeInstanceId'),
        );
      },
      throwsA(
        predicate(
          (e) =>
              e is HttpsError &&
              e.code == HttpsError.failedPrecondition &&
              e.message == 'unauthorized',
        ),
      ),
    );
  });

  test('Regular member should not be able to promote others', () async {
    final membershipUpdater = UpdateMembership();
    const newMemberId = 'newMemberId';
    await communityTestUtils.addCommunityMember(
      communityId: communityId,
      userId: newMemberId,
      status: MembershipStatus.member,
    );

    final req = UpdateMembershipRequest(
      communityId: communityId,
      userId: newMemberId,
      status: MembershipStatus.admin,
    );

    expect(
      () async {
        await membershipUpdater.action(
          req,
          CallableContext(memberId, null, 'fakeInstanceId'),
        );
      },
      throwsA(
        predicate(
          (e) =>
              e is HttpsError &&
              e.code == HttpsError.failedPrecondition &&
              e.message == 'unauthorized',
        ),
      ),
    );
  });

  group('Quota tests', () {
    final mockSubscriptionPlanUtil = MockSubscriptionPlanUtil();
    setUpAll(() async {
      subscriptionPlanUtil = mockSubscriptionPlanUtil;
      when(
        () => mockSubscriptionPlanUtil.calculateCapabilities(any()),
      ).thenAnswer((_) async {
        return SubscriptionTestUtils.unrestrictedPlanWithQuotas;
      });
    });

    tearDownAll(() async {
      subscriptionPlanUtil = SubscriptionPlanUtil();
    });

    test('Should fail when exceeding admin quota', () async {
      // Already have owner and one admin, try to add another
      final membershipUpdater = UpdateMembership();
      final req = UpdateMembershipRequest(
        communityId: communityId,
        userId: memberId,
        status: MembershipStatus.admin,
      );

      expect(
        () async {
          await membershipUpdater.action(
            req,
            CallableContext(adminUserId, null, 'fakeInstanceId'),
          );
        },
        throwsA(
          predicate(
            (e) =>
                e is HttpsError &&
                e.code == HttpsError.resourceExhausted &&
                e.message == 'Insufficient admin count quota.',
          ),
        ),
      );
    });
    test('Should fail when exceeding faciliator quota', () async {
      // Make one member a facilitator
      final membershipUpdater = UpdateMembership();
      final req = UpdateMembershipRequest(
        communityId: communityId,
        userId: memberId,
        status: MembershipStatus.facilitator,
      );
      await membershipUpdater.action(
        req,
        CallableContext(adminUserId, null, 'fakeInstanceId'),
      );

      final req2 = UpdateMembershipRequest(
        communityId: communityId,
        userId: member2Id,
        status: MembershipStatus.facilitator,
      );

      expect(
        () async {
          await membershipUpdater.action(
            req2,
            CallableContext(adminUserId, null, 'fakeInstanceId'),
          );
        },
        throwsA(
          predicate(
            (e) =>
                e is HttpsError &&
                e.code == HttpsError.resourceExhausted &&
                e.message == 'Insufficient facilitator count quota.',
          ),
        ),
      );
    });
  });

  test('Member should be able to leave community', () async {
    final membershipUpdater = UpdateMembership();
    final req = UpdateMembershipRequest(
      communityId: communityId,
      userId: memberId,
      status: MembershipStatus.nonmember,
    );

    await membershipUpdater.action(
      req,
      CallableContext(memberId, null, 'fakeInstanceId'),
    );

    final membershipSnapshot = await firestore
        .document('memberships/$memberId/community-membership/$communityId')
        .get();
    final updatedMembership = Membership.fromJson(
      firestoreUtils.fromFirestoreJson(membershipSnapshot.data.toMap()),
    );

    expect(updatedMembership.status, equals(MembershipStatus.nonmember));
  });

  group('Banned user', () {
    const bannedId = 'bannedUserId';

    setUp(() async {
      await communityTestUtils.addCommunityMember(
        communityId: communityId,
        userId: bannedId,
        status: MembershipStatus.banned,
      );
    });

    // Cover each status a user may normally set for themselves.
    for (final status in [
      MembershipStatus.member,
      MembershipStatus.attendee,
      MembershipStatus.nonmember,
    ]) {
      test('cannot change own status to ${status.name}', () async {
        await expectLater(
          () => UpdateMembership().action(
            UpdateMembershipRequest(
              communityId: communityId,
              userId: bannedId,
              status: status,
            ),
            CallableContext(bannedId, null, 'fakeInstanceId'),
          ),
          throwsA(
            predicate(
              (e) =>
                  e is HttpsError &&
                  e.code == HttpsError.failedPrecondition &&
                  e.message == 'unauthorized',
            ),
          ),
        );

        final snapshot = await firestore
            .document('memberships/$bannedId/community-membership/$communityId')
            .get();
        final membership = Membership.fromJson(
          firestoreUtils.fromFirestoreJson(snapshot.data.toMap()),
        );
        expect(membership.status, equals(MembershipStatus.banned));
      });
    }

    test('can be unbanned by an admin', () async {
      await UpdateMembership().action(
        UpdateMembershipRequest(
          communityId: communityId,
          userId: bannedId,
          status: MembershipStatus.member,
        ),
        CallableContext(adminId, null, 'fakeInstanceId'),
      );

      final snapshot = await firestore
          .document('memberships/$bannedId/community-membership/$communityId')
          .get();
      final membership = Membership.fromJson(
        firestoreUtils.fromFirestoreJson(snapshot.data.toMap()),
      );
      expect(membership.status, equals(MembershipStatus.member));
    });
  });

  group('Community requires approval to join', () {
    const joinerId = 'joinerUserId';

    setUp(() async {
      await firestore.document('community/$communityId').updateData(
            UpdateData.fromMap({
              '${Community.kFieldCommunitySettings}.'
                  '${CommunitySettings.kFieldRequireApprovalToJoin}': true,
            }),
          );
    });

    Future<MembershipStatus?> joinerStatus() async {
      final snapshot = await firestore
          .document('memberships/$joinerId/community-membership/$communityId')
          .get();
      if (!snapshot.exists) return null;
      return Membership.fromJson(
        firestoreUtils.fromFirestoreJson(snapshot.data.toMap()),
      ).status;
    }

    test('user cannot make themselves a member', () async {
      await expectLater(
        () => UpdateMembership().action(
          UpdateMembershipRequest(
            communityId: communityId,
            userId: joinerId,
            status: MembershipStatus.member,
          ),
          CallableContext(joinerId, null, 'fakeInstanceId'),
        ),
        throwsA(
          predicate(
            (e) =>
                e is HttpsError &&
                e.code == HttpsError.failedPrecondition &&
                e.message == 'unauthorized',
          ),
        ),
      );

      expect(await joinerStatus(), isNull);
    });

    for (final status in [
      MembershipStatus.attendee,
      MembershipStatus.nonmember,
    ]) {
      test('user can make themselves ${status.name}', () async {
        await UpdateMembership().action(
          UpdateMembershipRequest(
            communityId: communityId,
            userId: joinerId,
            status: status,
          ),
          CallableContext(joinerId, null, 'fakeInstanceId'),
        );

        expect(await joinerStatus(), equals(status));
      });
    }
  });
}
