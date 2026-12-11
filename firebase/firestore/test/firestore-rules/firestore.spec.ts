/**
 * Main file for testing firestore-rules.
 *
 * Reference taken from https://github.com/firebase/quickstart-testing/tree/master/unit-test-security-rules.
 */

import * as path from "path";
import { firestore } from "firebase-admin/lib/firestore";
import { CommunityRulesHelper, Membership } from "./firestore-rules-helper";
import "mocha";

const firebase = require("@firebase/rules-unit-testing");
const fs = require("fs");
const http = require("http");

/**
 * The emulator will accept any project ID for testing.
 */
const PROJECT_ID = "firestore-emulator-example";

/**
 * The FIRESTORE_EMULATOR_HOST environment variable is set automatically
 * by "firebase emulators:exec"
 */

// Hard-coding path for now since we are running `npm run test`
// More about test report - https://firebase.google.com/docs/rules/emulator-reports
process.env.FIRESTORE_EMULATOR_HOST = "localhost:8080";
const COVERAGE_URL = `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}:ruleCoverage.html`;

// Fields
const fieldCreatorId = "creatorId";
const fieldMembershipStatusSnapshot = "membershipStatusSnapshot";

// Data
const originalDataMap = { someField: "someValue" };
const updateDataMap = { someField: "someUpdatedValue" };

// Create a reference for DB Admin
let dbAdmin: firestore.Firestore;

/**
 * Creates a new client FirebaseApp with authentication and returns the Firestore instance.
 */
function getAuthedFirestore(userId?: string) {
  return firebase
    .initializeTestApp({
      projectId: PROJECT_ID,
      auth: userId ? { uid: userId } : null,
    })
    .firestore();
}

afterEach(async () => {
  // Clear the database between tests
  await firebase.clearFirestoreData({
    projectId: PROJECT_ID,
  });
});

before(async () => {
  // Load the rules file before the tests begin
  const rules = fs.readFileSync(
    path.join(__dirname, "../", "../", "../", "firestore", "firestore.rules"),
    "utf8"
  );
  await firebase.loadFirestoreRules({
    projectId: PROJECT_ID,
    rules,
  });
});

after(async () => {
  // Delete all the FirebaseApp instances created during testing
  // Note: this does not affect or clear any data
  await Promise.all(firebase.apps().map((app) => app.delete()));
  // Write the coverage report to a file
  const coverageFile = "firestore-coverage.html";
  const fstream = fs.createWriteStream(coverageFile);
  await new Promise((resolve, reject) => {
    http.get(COVERAGE_URL, (res) => {
      res.pipe(fstream, { end: true });

      res.on("end", resolve);
      res.on("error", reject);
    });
  });

  console.log(
    `View firestore rule coverage information at ${COVERAGE_URL} or ${coverageFile}\n`
  );
});

describe("Firestore security rules", async () => {
  // For some reason `before` executes semi-after describe, leaving `dbAdmin` not initialised.
  dbAdmin = await firebase
    .initializeAdminApp({ projectId: PROJECT_ID })
    .firestore();

  // Stored moderator status is 'moderator'
  describe("moderator status", () => {
    const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
      { collection: "community", document: "communityId" },
      { collection: "templates", document: "templateId" },
      { collection: "events", document: "eventId" },
      { collection: "chats", document: "messageId" },
    ]);

    it("counts as mod", async () => {
      await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
      await communityRulesHelper.createMembership("alice", "moderator");
      const userDocRef = communityRulesHelper.getDocumentRef(
        getAuthedFirestore("alice")
      );

      await firebase.assertSucceeds(userDocRef.get());
      await firebase.assertSucceeds(userDocRef.update(updateDataMap));
      await firebase.assertFails(userDocRef.delete());
    });

    it("counts as member", async () => {
      await communityRulesHelper.createMembership("alice", "moderator");
      const chatRef = getAuthedFirestore("alice").doc(
        "community/communityId/chats/newChat"
      );

      await firebase.assertSucceeds(
        chatRef.set({
          [fieldCreatorId]: "alice",
          [fieldMembershipStatusSnapshot]: "moderator",
        })
      );
    });
  });

  describe("/publicUser/{userId}", () => {
    const collection = "publicUser";
    const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
      { collection: collection, document: "alice" },
    ]);

    it("not authorized", async () => {
      await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
      const user = getAuthedFirestore(undefined);
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertFails(userDocRef.get());
      await firebase.assertFails(userDocRef.set(originalDataMap));
      await firebase.assertFails(userDocRef.update(updateDataMap));
      await firebase.assertFails(userDocRef.delete());
    });

    it("authorized, same id", async () => {
      await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
      const user = getAuthedFirestore("alice");
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertSucceeds(userDocRef.get());
      await firebase.assertSucceeds(userDocRef.set(originalDataMap));
      await firebase.assertSucceeds(userDocRef.update(originalDataMap));
      await firebase.assertSucceeds(userDocRef.delete());
    });

    it("authorized, different id", async () => {
      await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
      const user = getAuthedFirestore("bob");
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertSucceeds(userDocRef.get());
      await firebase.assertFails(userDocRef.set(originalDataMap));
      await firebase.assertFails(userDocRef.update(originalDataMap));
      await firebase.assertFails(userDocRef.delete());
    });

    it("authorized, updating with same appRole", async () => {
      const adminRoleDataMap = { appRole: "owner", otherField: "otherValue" };
      await communityRulesHelper.getDocumentRef(dbAdmin).set(adminRoleDataMap);

      const user = getAuthedFirestore("alice");
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertSucceeds(userDocRef.get());
      await firebase.assertSucceeds(userDocRef.update(adminRoleDataMap));
      await firebase.assertSucceeds(userDocRef.delete());
    });

    it("authorized, updating with different appRole", async () => {
      const adminRoleDataMap = { appRole: "user", otherField: "otherValue" };
      await communityRulesHelper.getDocumentRef(dbAdmin).set(adminRoleDataMap);

      const user = getAuthedFirestore("alice");
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertSucceeds(userDocRef.get());
      await firebase.assertFails(
        userDocRef.update({ appRole: "owner", otherField: "otherValue" })
      );
      await firebase.assertSucceeds(userDocRef.delete());
    });
  });

  describe("/privateUserData/{userId}", () => {
    const colPrivateUserData = "privateUserData";
    const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
      { collection: colPrivateUserData, document: "alice" },
    ]);

    beforeEach(async () => {
      await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
    });

    it("not authorized", async () => {
      const user = getAuthedFirestore(undefined);
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertFails(userDocRef.get());
      await firebase.assertFails(userDocRef.set(originalDataMap));
      await firebase.assertFails(userDocRef.update(updateDataMap));
      await firebase.assertFails(userDocRef.delete());
    });

    it("authorized, same id", async () => {
      const user = getAuthedFirestore("alice");
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertSucceeds(userDocRef.get());
      await firebase.assertSucceeds(userDocRef.set(originalDataMap));
      await firebase.assertSucceeds(userDocRef.update(updateDataMap));
      await firebase.assertSucceeds(userDocRef.delete());
    });

    it("authorized, different id", async () => {
      const user = getAuthedFirestore("bob");
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertFails(userDocRef.get());
      await firebase.assertFails(userDocRef.set(originalDataMap));
      await firebase.assertFails(userDocRef.update(updateDataMap));
      await firebase.assertFails(userDocRef.delete());
    });

    describe("/communityUserSettings/{communityId}", () => {
      const colCommunityUserSettings = "communityUserSettings";
      const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
        {
          collection: colPrivateUserData,
          document: "alice",
        },
        {
          collection: colCommunityUserSettings,
          document: "alice2",
        },
      ]);

      beforeEach(async () => {
        await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
      });

      it("not authorized", async () => {
        const user = getAuthedFirestore(undefined);
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        await firebase.assertFails(userColRef.add(originalDataMap));
        await firebase.assertFails(userDocRef.get());
        await firebase.assertFails(userDocRef.set(originalDataMap));
        await firebase.assertFails(userDocRef.update(updateDataMap));
        await firebase.assertFails(userDocRef.delete());
      });

      it("authorized, same id", async () => {
        const user = getAuthedFirestore("alice");
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        await firebase.assertSucceeds(userColRef.add(originalDataMap));
        await firebase.assertSucceeds(userDocRef.get());
        await firebase.assertSucceeds(userDocRef.set(originalDataMap));
        await firebase.assertSucceeds(userDocRef.update(updateDataMap));
        await firebase.assertSucceeds(userDocRef.delete());
      });

      it("authorized, different id", async () => {
        const user = getAuthedFirestore("bob");
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        await firebase.assertFails(userColRef.add(originalDataMap));
        await firebase.assertFails(userDocRef.get());
        await firebase.assertFails(userDocRef.set(originalDataMap));
        await firebase.assertFails(userDocRef.update(updateDataMap));
        await firebase.assertFails(userDocRef.delete());
      });
    });
  });

  describe("/community/{communityId}", () => {
    const collectionCommunity = "community";
    const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
      { collection: collectionCommunity, document: "communityId" },
    ]);

    beforeEach(async () => {
      await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
    });

    it("not authorized", async () => {
      const user = getAuthedFirestore(undefined);
      const userColRef = communityRulesHelper.getCollectionRef(user);
      const userDocRef = communityRulesHelper.getDocumentRef(user);

      await firebase.assertFails(userColRef.add(originalDataMap));
      await firebase.assertFails(userDocRef.get());
      await firebase.assertFails(userDocRef.set(originalDataMap));
      await firebase.assertFails(userDocRef.update(updateDataMap));
      await firebase.assertFails(userDocRef.delete());
    });

    describe("authorized reader", async () => {
      const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
        { collection: collectionCommunity, document: "communityId" },
      ]);

      it("create", async () => {
        const user = getAuthedFirestore("alice");
        const userColRef = communityRulesHelper.getCollectionRef(user);

        // Trying to add a document without `creatorId` being the owner
        await firebase.assertFails(userColRef.add(originalDataMap));

        // Trying to add a document with `creatorId` being the owner
        await firebase.assertFails(
          userColRef.add({ [fieldCreatorId]: "alice" })
        );
      });

      it("get", async () => {
        const user = getAuthedFirestore("alice");
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        await firebase.assertSucceeds(userDocRef.get());
      });

      it("update", async () => {
        const user = getAuthedFirestore("alice");
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        await communityRulesHelper
          .getDocumentRef(dbAdmin)
          .set({ someKey: "value" });

        for (const membership of Object.keys(Membership)) {
          await communityRulesHelper.createMembership("alice", membership);
          switch (membership) {
            case Membership.owner:
            case Membership.admin:
            case Membership.mod:
            case Membership.facilitator:
            case Membership.member:
            case Membership.nonmember:
            case Membership.attendee:
              await firebase.assertFails(userDocRef.update(updateDataMap));
              break;
          }
        }
      });

      it("delete", async () => {
        const user = getAuthedFirestore("alice");
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        await communityRulesHelper
          .getDocumentRef(dbAdmin)
          .set({ someKey: "value" });

        await firebase.assertFails(userDocRef.delete());
      });
    });

    describe("/chats/{messageId=**}", () => {
      const collectionChats = "chats";
      const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
        { collection: collectionCommunity, document: "communityId" },
        { collection: collectionChats, document: "messageId" },
      ]);

      describe("authorized", () => {
        const user = getAuthedFirestore("alice");
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        beforeEach(async () => {
          await communityRulesHelper
            .getDocumentRef(dbAdmin)
            .set(originalDataMap);
        });

        it("isDocCreator", async () => {
          await communityRulesHelper.makeDocCreator("alice");

          async function testDifferentMembership(membership: string) {
            await communityRulesHelper.createMembership("alice", membership);

            // Currently there is no influence based on membership rule. But in the future there might be
            // so leaving this switch for now more convenience.
            switch (membership) {
              case Membership.owner:
              case Membership.admin:
              case Membership.mod:
              case Membership.facilitator:
              case Membership.member:
              case Membership.nonmember:
              case Membership.attendee:
                await firebase.assertSucceeds(
                  userDocRef.set({
                    [fieldCreatorId]: "alice",
                    someKey: "someValue",
                  })
                );
                // Merging to keep `creatorId` set.
                await firebase.assertSucceeds(
                  userDocRef.set(originalDataMap, { merge: true })
                );
                await firebase.assertSucceeds(userDocRef.update(updateDataMap));
                await firebase.assertFails(userDocRef.delete());
                break;
            }
          }

          for (const membership of Object.keys(Membership)) {
            await testDifferentMembership(membership);
          }
        });

        it("not docCreator but mod", async () => {
          await communityRulesHelper.makeDocCreator("bob");

          async function testDifferentMembership(membership: string) {
            await communityRulesHelper.createMembership("alice", membership);

            switch (membership) {
              case Membership.owner:
              case Membership.admin:
              case Membership.mod:
                await firebase.assertSucceeds(
                  userDocRef.set({
                    [fieldCreatorId]: "bob",
                    someKey: "someValue",
                  })
                );
                // Merging to keep `creatorId` set.
                await firebase.assertSucceeds(
                  userDocRef.set(originalDataMap, { merge: true })
                );
                await firebase.assertSucceeds(userDocRef.update(updateDataMap));
                await firebase.assertFails(userDocRef.delete());
                break;
              case Membership.facilitator:
              case Membership.member:
              case Membership.nonmember:
              case Membership.attendee:
                await firebase.assertFails(
                  userDocRef.set({
                    [fieldCreatorId]: "bob",
                    someKey: "someValue",
                  })
                );
                // Merging to keep `creatorId` set.
                await firebase.assertFails(
                  userDocRef.set(originalDataMap, { merge: true })
                );
                await firebase.assertFails(userDocRef.update(updateDataMap));
                await firebase.assertFails(userDocRef.delete());
                break;
            }
          }

          for (const membership of Object.keys(Membership)) {
            await testDifferentMembership(membership);
          }
        });
      });

      it("not authorized", async () => {
        const user = getAuthedFirestore("bob");
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);
        await communityRulesHelper.makeDocCreator("alice");

        async function testDifferentMembership(membership: string) {
          await communityRulesHelper.createMembership("alice", membership);

          // Currently there is no influence based on membership rule. But in the future there might be
          // so leaving this switch for now more convenience.
          switch (membership) {
            case Membership.owner:
            case Membership.admin:
            case Membership.mod:
            case Membership.facilitator:
            case Membership.member:
            case Membership.nonmember:
            case Membership.attendee:
              await firebase.assertFails(
                userDocRef.set({
                  [fieldCreatorId]: "alice",
                  someKey: "someValue",
                })
              );
              // Merging to keep `creatorId` set.
              await firebase.assertFails(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
              break;
          }
        }

        for (const membership of Object.keys(Membership)) {
          await testDifferentMembership(membership);
        }
      });
    });

    describe("/featured/{featuredId=**}", () => {
      const collectionFeatured = "featured";
      const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
        { collection: collectionCommunity, document: "communityId" },
        { collection: collectionFeatured, document: "featuredId" },
      ]);

      describe("authorized", () => {
        beforeEach(async () => {
          await communityRulesHelper
            .getDocumentRef(dbAdmin)
            .set(originalDataMap);
        });

        it("isCommunityAdmin", async () => {
          const user = getAuthedFirestore("alice");
          const userColRef = communityRulesHelper.getCollectionRef(user);
          const userDocRef = communityRulesHelper.getDocumentRef(user);

          async function testDifferentMembership(membership: string) {
            await communityRulesHelper.createMembership("alice", membership);

            switch (membership) {
              case Membership.owner:
              case Membership.admin:
                await firebase.assertSucceeds(userColRef.add(originalDataMap));
                await firebase.assertSucceeds(userDocRef.get());
                await firebase.assertSucceeds(userDocRef.set(originalDataMap));
                await firebase.assertSucceeds(userDocRef.update(updateDataMap));
                await firebase.assertSucceeds(userDocRef.delete());
                break;
              case Membership.mod:
              case Membership.facilitator:
              case Membership.member:
              case Membership.nonmember:
              case Membership.attendee:
                await firebase.assertFails(userColRef.add(originalDataMap));
                await firebase.assertSucceeds(userDocRef.get());
                await firebase.assertFails(userDocRef.set(originalDataMap));
                await firebase.assertFails(userDocRef.update(updateDataMap));
                await firebase.assertFails(userDocRef.delete());
                break;
            }
          }

          for (const membership of Object.keys(Membership)) {
            await testDifferentMembership(membership);
          }
        });
      });

      it("not authorized", async () => {
        await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);

        const user = getAuthedFirestore("bob");
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        async function testDifferentMembership(membership: string) {
          await communityRulesHelper.createMembership("alice", membership);

          // Currently there is no influence based on membership rule. But in the future there might be
          // so leaving this switch for now more convenience.
          switch (membership) {
            case Membership.owner:
            case Membership.admin:
            case Membership.mod:
            case Membership.facilitator:
            case Membership.member:
            case Membership.nonmember:
            case Membership.attendee:
              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertFails(userDocRef.set(originalDataMap));
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
              break;
          }
        }

        for (const membership of Object.keys(Membership)) {
          await testDifferentMembership(membership);
        }
      });
    });

    describe("/announcements/{announcementId}", () => {
      const collectionAnnouncements = "announcements";
      const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
        { collection: collectionCommunity, document: "communityId" },
        { collection: collectionAnnouncements, document: "announcementId" },
      ]);

      describe("authorized", () => {
        beforeEach(async () => {
          await communityRulesHelper
            .getDocumentRef(dbAdmin)
            .set(originalDataMap);
        });

        it("isCommunityAdmin", async () => {
          const user = getAuthedFirestore("alice");
          const userColRef = communityRulesHelper.getCollectionRef(user);
          const userDocRef = communityRulesHelper.getDocumentRef(user);

          async function testDifferentMembership(membership: string) {
            await communityRulesHelper.createMembership("alice", membership);

            switch (membership) {
              case Membership.owner:
              case Membership.admin:
                await firebase.assertFails(userColRef.add(originalDataMap));
                await firebase.assertSucceeds(
                  userColRef.add({
                    [fieldCreatorId]: "alice",
                    someKey: "someValue",
                  })
                );
                await firebase.assertSucceeds(userDocRef.get());
                await firebase.assertSucceeds(userDocRef.set(originalDataMap));
                await firebase.assertSucceeds(userDocRef.update(updateDataMap));
                await firebase.assertFails(userDocRef.delete());
                break;
              case Membership.mod:
              case Membership.facilitator:
              case Membership.member:
              case Membership.nonmember:
              case Membership.attendee:
                await firebase.assertFails(userColRef.add(originalDataMap));
                await firebase.assertFails(
                  userColRef.add({
                    [fieldCreatorId]: "alice",
                    someKey: "someValue",
                  })
                );
                await firebase.assertSucceeds(userDocRef.get());
                await firebase.assertFails(userDocRef.set(originalDataMap));
                await firebase.assertFails(userDocRef.update(updateDataMap));
                await firebase.assertFails(userDocRef.delete());
                break;
            }
          }

          for (const membership of Object.keys(Membership)) {
            await testDifferentMembership(membership);
          }
        });
      });

      it("not authorized", async () => {
        await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);

        const user = getAuthedFirestore(undefined);
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        async function testDifferentMembership(membership: string) {
          // Currently there is no influence based on membership rule. But in the future there might be
          // so leaving this switch for now more convenience.
          switch (membership) {
            case Membership.owner:
            case Membership.admin:
            case Membership.mod:
            case Membership.facilitator:
            case Membership.member:
            case Membership.nonmember:
            case Membership.attendee:
              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(
                userColRef.add({
                  [fieldCreatorId]: null,
                  someKey: "someValue",
                })
              );
              await firebase.assertFails(userDocRef.get());
              await firebase.assertFails(userDocRef.set(originalDataMap));
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
              break;
          }
        }

        for (const membership of Object.keys(Membership)) {
          await testDifferentMembership(membership);
        }
      });
    });

    describe("/discussion-threads/{discussionThreadId}", () => {
      const FieldValue = firebase.firestore.FieldValue;
      const threadHelper = new CommunityRulesHelper(dbAdmin, [
        { collection: collectionCommunity, document: "communityId" },
        { collection: "discussion-threads", document: "threadId" },
      ]);
      const commentHelper = new CommunityRulesHelper(dbAdmin, [
        { collection: collectionCommunity, document: "communityId" },
        { collection: "discussion-threads", document: "threadId" },
        { collection: "discussion-thread-comments", document: "commentId" },
      ]);
      const thread = {
        id: "threadId",
        creatorId: "author",
        content: "original",
        likedByIds: ["victim"],
        dislikedByIds: [],
        emotions: [{ creatorId: "victim", emotionType: "heart" }],
        isDeleted: false,
      };
      const comment = {
        id: "commentId",
        creatorId: "author",
        comment: "original",
        emotions: [{ creatorId: "victim", emotionType: "heart" }],
        isDeleted: false,
      };

      function threadRef(userId?: string) {
        return threadHelper.getDocumentRef(getAuthedFirestore(userId));
      }
      function commentRef(userId?: string) {
        return commentHelper.getDocumentRef(getAuthedFirestore(userId));
      }

      beforeEach(async () => {
        await threadHelper.getDocumentRef(dbAdmin).set(thread);
        await commentHelper.getDocumentRef(dbAdmin).set(comment);
      });

      describe("threads", () => {
        it("signed-in user creates a thread as themselves", async () => {
          const col = threadHelper.getCollectionRef(getAuthedFirestore("bob"));
          await firebase.assertSucceeds(
            col.doc("new").set({ ...thread, id: "new", creatorId: "bob" })
          );
          await firebase.assertFails(
            col.doc("new2").set({ ...thread, id: "new2", creatorId: "author" })
          );
        });
        it("signed-out user can't read or create", async () => {
          const col = threadHelper.getCollectionRef(getAuthedFirestore());
          await firebase.assertFails(threadRef().get());
          await firebase.assertFails(col.doc("new").set(thread));
        });
        it("author edits and soft-deletes", async () => {
          await firebase.assertSucceeds(
            threadRef("author").update({ ...thread, content: "edited" })
          );
          await firebase.assertSucceeds(
            threadRef("author").update({ isDeleted: true })
          );
          await firebase.assertSucceeds(threadRef("author").delete());
        });
        it("author can't change creatorId", async () => {
          await firebase.assertFails(
            threadRef("author").update({ creatorId: "bob" })
          );
        });
        it("non-author can't edit or delete", async () => {
          await firebase.assertFails(
            threadRef("bob").update({ content: "hacked" })
          );
          await firebase.assertFails(
            threadRef("bob").update({ isDeleted: true })
          );
          await firebase.assertFails(threadRef("bob").delete());
        });
        it("mod soft-deletes and deletes", async () => {
          await threadHelper.createMembership("mod1", "mod");
          await firebase.assertSucceeds(
            threadRef("mod1").update({ isDeleted: true })
          );
          await firebase.assertSucceeds(threadRef("mod1").delete());
        });
        it("non-author likes and dislikes", async () => {
          await firebase.assertSucceeds(
            threadRef("bob").update({
              likedByIds: FieldValue.arrayUnion("bob"),
              dislikedByIds: FieldValue.arrayRemove("bob"),
            })
          );
          await firebase.assertSucceeds(
            threadRef("bob").update({
              likedByIds: FieldValue.arrayRemove("bob"),
              dislikedByIds: FieldValue.arrayUnion("bob"),
            })
          );
        });
        it("non-author can't change other users' likes", async () => {
          await firebase.assertFails(
            threadRef("bob").update({
              likedByIds: FieldValue.arrayUnion("carol"),
            })
          );
          await firebase.assertFails(
            threadRef("bob").update({
              likedByIds: FieldValue.arrayRemove("victim"),
            })
          );
        });
        it("non-author can't mix a like with an edit", async () => {
          await firebase.assertFails(
            threadRef("bob").update({
              likedByIds: FieldValue.arrayUnion("bob"),
              content: "hacked",
            })
          );
        });
        it("non-author adds and swaps own emotion", async () => {
          const thumbs = { creatorId: "bob", emotionType: "thumbsUp" };
          const heart = { creatorId: "bob", emotionType: "heart" };
          await firebase.assertSucceeds(
            threadRef("bob").update({ emotions: FieldValue.arrayUnion(thumbs) })
          );
          const db = getAuthedFirestore("bob");
          const ref = threadHelper.getDocumentRef(db);
          const batch = db.batch();
          batch.update(ref, { emotions: FieldValue.arrayUnion(heart) });
          batch.update(ref, { emotions: FieldValue.arrayRemove(thumbs) });
          await firebase.assertSucceeds(batch.commit());
        });
        it("non-author can't change other users' emotions", async () => {
          await firebase.assertFails(
            threadRef("bob").update({
              emotions: FieldValue.arrayUnion({
                creatorId: "carol",
                emotionType: "heart",
              }),
            })
          );
          await firebase.assertFails(
            threadRef("bob").update({
              emotions: FieldValue.arrayRemove(thread.emotions[0]),
            })
          );
        });
      });

      describe("comments", () => {
        it("signed-in user comments as themselves", async () => {
          const col = commentHelper.getCollectionRef(getAuthedFirestore("bob"));
          await firebase.assertSucceeds(
            col.doc("new").set({ ...comment, id: "new", creatorId: "bob" })
          );
          await firebase.assertFails(
            col.doc("new2").set({ ...comment, id: "new2", creatorId: "author" })
          );
        });
        it("author soft-deletes", async () => {
          await firebase.assertSucceeds(
            commentRef("author").update({ isDeleted: true })
          );
        });
        it("non-author can't edit or delete", async () => {
          await firebase.assertFails(
            commentRef("bob").update({ comment: "hacked" })
          );
          await firebase.assertFails(
            commentRef("bob").update({ isDeleted: true })
          );
          await firebase.assertFails(commentRef("bob").delete());
        });
        it("mod soft-deletes", async () => {
          await commentHelper.createMembership("mod1", "mod");
          await firebase.assertSucceeds(
            commentRef("mod1").update({ isDeleted: true })
          );
        });
        it("non-author reacts with own emotion only", async () => {
          await firebase.assertSucceeds(
            commentRef("bob").update({
              emotions: FieldValue.arrayUnion({
                creatorId: "bob",
                emotionType: "hundred",
              }),
            })
          );
          await firebase.assertFails(
            commentRef("bob").update({
              emotions: FieldValue.arrayRemove(comment.emotions[0]),
            })
          );
          await firebase.assertFails(
            commentRef("bob").update({
              likedByIds: FieldValue.arrayUnion("bob"),
            })
          );
        });
      });
    });

    describe("/templates/{templateId}", () => {
      const collectionTemplates = "templates";
      const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
        { collection: collectionCommunity, document: "communityId" },
        { collection: collectionTemplates, document: "templateId" },
      ]);
      it("authorized", async () => {
        await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);

        const user = getAuthedFirestore("alice");
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        async function testDifferentMembership(membership: string) {
          await communityRulesHelper.createMembership("alice", membership);

          switch (membership) {
            case Membership.owner:
            case Membership.admin:
            case Membership.mod:
              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertSucceeds(
                userColRef.add({
                  [fieldCreatorId]: "alice",
                  someKey: "someValue",
                })
              );
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertSucceeds(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertSucceeds(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
              break;
            case Membership.facilitator:
            case Membership.member:
              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertSucceeds(
                userColRef.add({
                  [fieldCreatorId]: "alice",
                  someKey: "someValue",
                })
              );
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertFails(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
              break;
            case Membership.nonmember:
            case Membership.attendee:
              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(
                userColRef.add({
                  [fieldCreatorId]: "alice",
                  someKey: "someValue",
                })
              );
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertFails(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
              break;
          }
        }

        for (const membership of Object.keys(Membership)) {
          await testDifferentMembership(membership);
        }
      });

      it("not authorized", async () => {
        await communityRulesHelper.getDocumentRef(dbAdmin).set(originalDataMap);

        const user = getAuthedFirestore(undefined);
        const userColRef = communityRulesHelper.getCollectionRef(user);
        const userDocRef = communityRulesHelper.getDocumentRef(user);

        async function testDifferentMembership(membership: string) {
          switch (membership) {
            case Membership.owner:
            case Membership.admin:
            case Membership.mod:
            case Membership.facilitator:
            case Membership.member:
            case Membership.nonmember:
            case Membership.attendee:
              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(
                userColRef.add({
                  [fieldCreatorId]: null,
                  someKey: "someValue",
                })
              );
              await firebase.assertFails(userDocRef.get());
              await firebase.assertFails(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
              break;
          }
        }

        for (const membership of Object.keys(Membership)) {
          await testDifferentMembership(membership);
        }
      });

      describe("/events/{eventId}", () => {
        const collectionEvents = "events";
        const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
          { collection: collectionCommunity, document: "communityId" },
          { collection: collectionTemplates, document: "templateId" },
          { collection: collectionEvents, document: "eventId" },
        ]);

        beforeEach(async () => {
          await communityRulesHelper
            .getDocumentRef(dbAdmin)
            .set(originalDataMap);
        });

        describe("authorized", () => {
          it("isDocCreator", async () => {
            await communityRulesHelper.getDocumentRef(dbAdmin).set({
              [fieldCreatorId]: "alice",
              someKey: "someValue",
            });

            const user = getAuthedFirestore("alice");
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            async function testDifferentMembership(membership: string) {
              await communityRulesHelper.createMembership("alice", membership);

              switch (membership) {
                case Membership.owner:
                case Membership.admin:
                case Membership.mod:
                case Membership.facilitator:
                case Membership.member:
                case Membership.nonmember:
                case Membership.attendee:
                  await firebase.assertFails(userColRef.add(originalDataMap));
                  await firebase.assertSucceeds(
                    userColRef.add({
                      [fieldCreatorId]: "alice",
                      someKey: "someValue",
                    })
                  );
                  await firebase.assertSucceeds(userDocRef.get());
                  await firebase.assertSucceeds(
                    userDocRef.set(originalDataMap, { merge: true })
                  );
                  await firebase.assertSucceeds(
                    userDocRef.update(updateDataMap)
                  );
                  await firebase.assertFails(userDocRef.delete());
                  break;
              }
            }

            for (const membership of Object.keys(Membership)) {
              await testDifferentMembership(membership);
            }
          });
          it("!isDocCreator", async () => {
            await communityRulesHelper.getDocumentRef(dbAdmin).set({
              [fieldCreatorId]: "alice",
              someKey: "someValue",
            });

            const user = getAuthedFirestore("bob");
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            async function testDifferentMembership(membership: string) {
              await communityRulesHelper.createMembership("bob", membership);

              switch (membership) {
                case Membership.owner:
                case Membership.admin:
                case Membership.mod:
                  await firebase.assertFails(userColRef.add(originalDataMap));
                  await firebase.assertSucceeds(
                    userColRef.add({
                      [fieldCreatorId]: "bob",
                      someKey: "someValue",
                    })
                  );
                  await firebase.assertSucceeds(userDocRef.get());
                  await firebase.assertSucceeds(
                    userDocRef.update(updateDataMap)
                  );
                  await firebase.assertSucceeds(
                    userDocRef.set(originalDataMap, { merge: true })
                  );
                  await firebase.assertFails(userDocRef.delete());
                  break;
                case Membership.facilitator:
                case Membership.member:
                case Membership.nonmember:
                case Membership.attendee:
                  await firebase.assertFails(userColRef.add(originalDataMap));
                  await firebase.assertSucceeds(
                    userColRef.add({
                      [fieldCreatorId]: "bob",
                      someKey: "someValue",
                    })
                  );
                  await firebase.assertSucceeds(userDocRef.get());
                  await firebase.assertFails(
                    userDocRef.set(originalDataMap, { merge: true })
                  );
                  await firebase.assertFails(userDocRef.update(updateDataMap));
                  await firebase.assertFails(userDocRef.delete());
                  break;
              }
            }

            for (const membership of Object.keys(Membership)) {
              await testDifferentMembership(membership);
            }
          });
          describe("update", async () => {
            it("isDocCreator", async () => {
              const user = getAuthedFirestore("alice");
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await communityRulesHelper.getDocumentRef(dbAdmin).set({
                [fieldCreatorId]: "alice",
                someKey: "someValue",
              });

              async function testDifferentMembership(membership: string) {
                await communityRulesHelper.createMembership(
                  "alice",
                  membership
                );

                switch (membership) {
                  case Membership.owner:
                  case Membership.admin:
                  case Membership.mod:
                  case Membership.facilitator:
                  case Membership.member:
                  case Membership.nonmember:
                  case Membership.attendee:
                    await firebase.assertSucceeds(
                      userDocRef.set(originalDataMap, { merge: true })
                    );
                    await firebase.assertSucceeds(
                      userDocRef.update(updateDataMap)
                    );
                    break;
                }
              }

              for (const membership of Object.keys(Membership)) {
                await testDifferentMembership(membership);
              }
            });

            it("isCommunityMod", async () => {
              await communityRulesHelper
                .getDocumentRef(dbAdmin)
                .set(originalDataMap);
              const user = getAuthedFirestore("alice");
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              async function testDifferentMembership(membership: string) {
                await communityRulesHelper.createMembership(
                  "alice",
                  membership
                );

                switch (membership) {
                  case Membership.owner:
                  case Membership.admin:
                  case Membership.mod:
                    await firebase.assertSucceeds(
                      userDocRef.set(originalDataMap, { merge: true })
                    );
                    await firebase.assertSucceeds(
                      userDocRef.update(updateDataMap)
                    );
                    break;
                  case Membership.facilitator:
                  case Membership.member:
                  case Membership.nonmember:
                  case Membership.attendee:
                    await firebase.assertFails(
                      userDocRef.set(originalDataMap, { merge: true })
                    );
                    await firebase.assertFails(
                      userDocRef.update(updateDataMap)
                    );
                    break;
                }
              }

              for (const membership of Object.keys(Membership)) {
                await testDifferentMembership(membership);
              }
            });
          });
        });

        it("is not authorized", async () => {
          await communityRulesHelper.getDocumentRef(dbAdmin).set({
            [fieldCreatorId]: null,
            someKey: "someValue",
          });

          const user = getAuthedFirestore(undefined);
          const userColRef = communityRulesHelper.getCollectionRef(user);
          const userDocRef = communityRulesHelper.getDocumentRef(user);

          async function testDifferentMembership(membership: string) {
            switch (membership) {
              case Membership.owner:
              case Membership.admin:
              case Membership.mod:
              case Membership.facilitator:
              case Membership.member:
              case Membership.nonmember:
              case Membership.attendee:
                await firebase.assertFails(userColRef.add(originalDataMap));
                await firebase.assertFails(
                  userColRef.add({
                    [fieldCreatorId]: "alice",
                    someKey: "someValue",
                  })
                );
                await firebase.assertFails(userDocRef.get());
                await firebase.assertFails(
                  userDocRef.set(originalDataMap, { merge: true })
                );
                await firebase.assertFails(userDocRef.update(updateDataMap));
                await firebase.assertFails(userDocRef.delete());
                break;
            }
          }

          for (const membership of Object.keys(Membership)) {
            await testDifferentMembership(membership);
          }
        });

        describe("/event-participants/{participantId}", () => {
          const collectionEventsParticipants = "event-participants";
          const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
            { collection: collectionCommunity, document: "communityId" },
            { collection: collectionTemplates, document: "templateId" },
            { collection: collectionEvents, document: "eventId" },
            {
              collection: collectionEventsParticipants,
              document: "eventParticipantId",
            },
          ]);

          beforeEach(async () => {
            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set(originalDataMap);
          });

          it("different membership", async () => {
            const user = getAuthedFirestore("alice");
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            async function testDifferentMembership(membership: string) {
              await communityRulesHelper.createMembership("alice", membership);

              switch (membership) {
                case Membership.owner:
                case Membership.admin:
                case Membership.mod:
                  await firebase.assertSucceeds(
                    userColRef.add(originalDataMap)
                  );
                  await firebase.assertSucceeds(userDocRef.get());
                  await firebase.assertSucceeds(
                    userDocRef.set(originalDataMap)
                  );
                  await firebase.assertSucceeds(
                    userDocRef.update(updateDataMap)
                  );
                  await firebase.assertSucceeds(userDocRef.delete());
                  break;
                case Membership.facilitator:
                case Membership.member:
                case Membership.nonmember:
                case Membership.attendee:
                  await firebase.assertFails(userColRef.add(originalDataMap));
                  await firebase.assertSucceeds(userDocRef.get());
                  await firebase.assertFails(userDocRef.set(updateDataMap));
                  await firebase.assertFails(
                    userDocRef.update({ someField: "adiffvalue" })
                  );
                  await firebase.assertFails(userDocRef.delete());
                  break;
              }
            }

            for (const membership of Object.keys(Membership)) {
              await testDifferentMembership(membership);
            }
          });
          it("isDocCreator", async () => {
            // When we are in event-participants collection, we check ownership of previous
            // collection (event). Very important not to mix it.
            const eventsHelper = new CommunityRulesHelper(dbAdmin, [
              { collection: collectionCommunity, document: "communityId" },
              { collection: collectionTemplates, document: "templateId" },
              { collection: collectionEvents, document: "eventId" },
            ]);
            await eventsHelper.makeDocCreator("alice");

            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set({ someKey: "someValue" });
            await communityRulesHelper.createMembership("alice", "nonmember");

            const user = getAuthedFirestore("alice");
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            await firebase.assertSucceeds(userColRef.add(originalDataMap));
            await firebase.assertSucceeds(userDocRef.get());
            await firebase.assertSucceeds(userDocRef.set(originalDataMap));
            await firebase.assertSucceeds(userDocRef.update(updateDataMap));
            await firebase.assertSucceeds(userDocRef.delete());
          });

          describe("request by uid", () => {
            it("request by same user", async () => {
              const user = getAuthedFirestore("eventParticipantId");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertSucceeds(userDocRef.set(originalDataMap));
              await firebase.assertSucceeds(userDocRef.update(updateDataMap));
              await firebase.assertSucceeds(userDocRef.delete());
            });
            it("request by different user", async () => {
              const user = getAuthedFirestore("bob");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertFails(userDocRef.set(originalDataMap));
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });
          });

          it("facilitator updating status to banned", async () => {
            const statusDataMap = { status: "banned" };
            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set(statusDataMap);

            const user = getAuthedFirestore("alice");
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            await communityRulesHelper.createMembership("alice", "facilitator");

            await firebase.assertFails(userColRef.add(originalDataMap));
            await firebase.assertSucceeds(userDocRef.get());
            await firebase.assertSucceeds(userDocRef.set(statusDataMap));
            await firebase.assertFails(userDocRef.delete());
          });
          it("facilitator updating lastUpdatedTime and status to banned ", async () => {
            const statusDataMap = { status: "banned", lastUpdatedTime: "123" };
            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set(statusDataMap);

            const user = getAuthedFirestore("alice");
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            await communityRulesHelper.createMembership("alice", "facilitator");

            await firebase.assertFails(userColRef.add(originalDataMap));
            await firebase.assertSucceeds(userDocRef.get());
            await firebase.assertSucceeds(userDocRef.update(statusDataMap));
            await firebase.assertFails(userDocRef.delete());
          });

          it("!isLiveStream", async () => {
            // Only applicable to `get` but testing through more cases just in case.
            // `liveStreamInfo` must be null (in `events` collection) in order `get` to succeed.
            const eventsHelper = new CommunityRulesHelper(dbAdmin, [
              { collection: collectionCommunity, document: "communityId" },
              { collection: collectionTemplates, document: "templateId" },
              { collection: collectionEvents, document: "eventId" },
            ]);
            await eventsHelper.updateDocumentsField({ liveStreamInfo: null });

            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set({ someKey: "someValue" });

            const user = getAuthedFirestore("alice");
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            await firebase.assertFails(userColRef.add(originalDataMap));
            await firebase.assertSucceeds(userDocRef.get());
            await firebase.assertFails(userDocRef.set(originalDataMap));
            await firebase.assertFails(userDocRef.update(updateDataMap));
            await firebase.assertFails(userDocRef.delete());
          });
        });

        describe("/chats/{messageId=**}", () => {
          const collectionChats = "chats";
          const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
            { collection: collectionCommunity, document: "communityId" },
            { collection: collectionTemplates, document: "templateId" },
            { collection: collectionEvents, document: "eventId" },
            { collection: collectionChats, document: "messageId" },
          ]);

          beforeEach(async () => {
            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set(originalDataMap);
          });

          describe("authorized", () => {
            it("only authorized", async () => {
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(
                userColRef.add({ creatorId: "alice" })
              );
              await firebase.assertFails(userColRef.add({ creatorId: "bob" }));
              await firebase.assertFails(userDocRef.get());
              await firebase.assertFails(userDocRef.set(originalDataMap));
              await firebase.assertFails(
                userDocRef.set({ creatorId: "alice" })
              );
              await firebase.assertFails(userDocRef.set({ creatorId: "bob" }));
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("isParticipant", async () => {
              await communityRulesHelper.makeParticipant(
                "communityId",
                "templateId",
                "eventId",
                "alice"
              );
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertSucceeds(
                userColRef.add({ creatorId: "alice" })
              );
              await firebase.assertFails(userColRef.add({ creatorId: "bob" }));
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertFails(
                userDocRef.set({ creatorId: "alice" }, { merge: true })
              );
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("isDocCreator", async () => {
              await communityRulesHelper.makeDocCreator("alice");
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(userDocRef.get());
              await firebase.assertSucceeds(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertSucceeds(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("different membership", async () => {
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              async function testDifferentMembership(membership: string) {
                await communityRulesHelper.createMembership(
                  "alice",
                  membership
                );

                switch (membership) {
                  case Membership.owner:
                  case Membership.admin:
                  case Membership.mod:
                    await firebase.assertFails(
                      userColRef.add(originalDataMap)
                    );
                    await firebase.assertSucceeds(
                      userColRef.add({ creatorId: "alice" })
                    );
                    await firebase.assertFails(
                      userColRef.add({ creatorId: "bob" })
                    );
                    await firebase.assertSucceeds(userDocRef.get());
                    await firebase.assertSucceeds(
                      userDocRef.set(originalDataMap)
                    );
                    await firebase.assertSucceeds(
                      userDocRef.update(updateDataMap)
                    );
                    await firebase.assertFails(userDocRef.delete());
                    break;
                  case Membership.facilitator:
                  case Membership.member:
                  case Membership.nonmember:
                  case Membership.attendee:
                    await firebase.assertFails(userColRef.add(originalDataMap));
                    await firebase.assertFails(
                      userColRef.add({ creatorId: "alice" })
                    );
                    await firebase.assertFails(
                      userColRef.add({ creatorId: "bob" })
                    );
                    await firebase.assertFails(userDocRef.get());
                    await firebase.assertFails(userDocRef.set(originalDataMap));
                    await firebase.assertFails(
                      userDocRef.set({ creatorId: "alice" })
                    );
                    await firebase.assertFails(
                      userDocRef.set({ creatorId: "bob" })
                    );
                    await firebase.assertFails(
                      userDocRef.update(updateDataMap)
                    );
                    await firebase.assertFails(userDocRef.delete());
                    break;
                }
              }

              for (const membership of Object.keys(Membership)) {
                await testDifferentMembership(membership);
              }
            });
          });

          it("not authorized", async () => {
            const user = getAuthedFirestore(undefined);
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            await firebase.assertFails(userColRef.add(originalDataMap));
            await firebase.assertFails(userDocRef.get());
            await firebase.assertFails(userDocRef.set(originalDataMap));
            await firebase.assertFails(userDocRef.update(updateDataMap));
            await firebase.assertFails(userDocRef.delete());
          });
        });

        describe("/event-messages/{eventMessageId}", () => {
          const collectionMessages = "event-messages";
          const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
            { collection: collectionCommunity, document: "communityId" },
            { collection: collectionTemplates, document: "templateId" },
            { collection: collectionEvents, document: "eventId" },
            { collection: collectionMessages, document: "eventMessageId" },
          ]);

          beforeEach(async () => {
            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set(originalDataMap);
          });

          describe("authorized", () => {
            it("only authorized", async () => {
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(
                userColRef.add({ creatorId: "alice" })
              );
              await firebase.assertFails(userColRef.add({ creatorId: "bob" }));
              await firebase.assertFails(userDocRef.get());
              await firebase.assertFails(userDocRef.set(originalDataMap));
              await firebase.assertFails(
                userDocRef.set({ creatorId: "alice" })
              );
              await firebase.assertFails(userDocRef.set({ creatorId: "bob" }));
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("isParticipant", async () => {
              await communityRulesHelper.makeParticipant(
                "communityId",
                "templateId",
                "eventId",
                "alice"
              );
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertFails(
                userDocRef.set({ creatorId: "alice" }, { merge: true })
              );
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("isDocCreator", async () => {
              await communityRulesHelper.makeDocCreator("alice");
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(userDocRef.get());
              await firebase.assertFails(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertFails(userDocRef.update(updateDataMap));
              await firebase.assertSucceeds(userDocRef.delete());
            });
          });

          it("not authorized", async () => {
            const user = getAuthedFirestore(undefined);
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            await firebase.assertFails(userColRef.add(originalDataMap));
            await firebase.assertFails(userDocRef.get());
            await firebase.assertFails(userDocRef.set(originalDataMap));
            await firebase.assertFails(userDocRef.update(updateDataMap));
            await firebase.assertFails(userDocRef.delete());
          });
        });

        describe("/user-suggestions/{suggestionId=**}", () => {
          const collectionUserSuggestions = "user-suggestions";
          const communityRulesHelper = new CommunityRulesHelper(dbAdmin, [
            { collection: collectionCommunity, document: "communityId" },
            { collection: collectionTemplates, document: "templateId" },
            { collection: collectionEvents, document: "eventId" },
            { collection: collectionUserSuggestions, document: "suggestionId" },
          ]);

          beforeEach(async () => {
            await communityRulesHelper
              .getDocumentRef(dbAdmin)
              .set(originalDataMap);
          });

          describe("authorized", () => {
            it("only authorized", async () => {
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(
                userColRef.add({ creatorId: "alice" })
              );
              await firebase.assertFails(userDocRef.get());
              await firebase.assertSucceeds(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertSucceeds(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("isDocCreator", async () => {
              await communityRulesHelper.makeDocCreator("alice");
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(userColRef.add(originalDataMap));
              await firebase.assertFails(userDocRef.get());
              await firebase.assertSucceeds(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertSucceeds(userDocRef.update(updateDataMap));
              await firebase.assertSucceeds(userDocRef.delete());
            });

            it("isParticipant", async () => {
              await communityRulesHelper.makeParticipant(
                "communityId",
                "templateId",
                "eventId",
                "alice"
              );
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertSucceeds(
                userColRef.add({ creatorId: "alice" })
              );
              await firebase.assertSucceeds(userDocRef.get());
              await firebase.assertSucceeds(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertSucceeds(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("!isParticipant", async () => {
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              await firebase.assertFails(
                userColRef.add({ creatorId: "alice" })
              );
              await firebase.assertFails(userDocRef.get());
              await firebase.assertSucceeds(
                userDocRef.set(originalDataMap, { merge: true })
              );
              await firebase.assertSucceeds(userDocRef.update(updateDataMap));
              await firebase.assertFails(userDocRef.delete());
            });

            it("different membership", async () => {
              const user = getAuthedFirestore("alice");
              const userColRef = communityRulesHelper.getCollectionRef(user);
              const userDocRef = communityRulesHelper.getDocumentRef(user);

              async function testDifferentMembership(membership: string) {
                await communityRulesHelper.createMembership(
                  "alice",
                  membership
                );

                switch (membership) {
                  case Membership.owner:
                  case Membership.admin:
                  case Membership.mod:
                    await firebase.assertSucceeds(
                      userColRef.add({ creatorId: "alice" })
                    );
                    await firebase.assertFails(
                      userColRef.add({ creatorId: "bob" })
                    );
                    await firebase.assertSucceeds(userDocRef.get());
                    await firebase.assertSucceeds(
                      userDocRef.set({ creatorId: "alice" }, { merge: true })
                    );
                    await firebase.assertSucceeds(
                      userDocRef.set({ creatorId: "bob" }, { merge: true })
                    );
                    await firebase.assertSucceeds(
                      userDocRef.update(updateDataMap)
                    );
                    await firebase.assertSucceeds(userDocRef.delete());
                    break;
                  case Membership.facilitator:
                  case Membership.member:
                  case Membership.nonmember:
                  case Membership.attendee:
                    await firebase.assertFails(
                      userColRef.add({ creatorId: "alice" })
                    );
                    await firebase.assertFails(
                      userColRef.add({ creatorId: "bob" })
                    );
                    await firebase.assertFails(userColRef.add(originalDataMap));
                    await firebase.assertFails(userDocRef.get());
                    await firebase.assertSucceeds(
                      userDocRef.set({ creatorId: "alice" }, { merge: true })
                    );
                    await firebase.assertSucceeds(
                      userDocRef.set({ creatorId: "bob" }, { merge: true })
                    );
                    await firebase.assertSucceeds(
                      userDocRef.set({ creatorId: null }, { merge: true })
                    );
                    await firebase.assertSucceeds(
                      userDocRef.update(updateDataMap)
                    );
                    await firebase.assertFails(userDocRef.delete());
                    break;
                }
              }

              for (const membership of Object.keys(Membership)) {
                await testDifferentMembership(membership);
              }
            });
          });

          it("not authorized", async () => {
            const user = getAuthedFirestore(undefined);
            const userColRef = communityRulesHelper.getCollectionRef(user);
            const userDocRef = communityRulesHelper.getDocumentRef(user);

            await firebase.assertFails(userColRef.add(originalDataMap));
            await firebase.assertFails(userDocRef.get());
            await firebase.assertFails(userDocRef.set(originalDataMap));
            await firebase.assertFails(userDocRef.update(updateDataMap));
            await firebase.assertFails(userDocRef.delete());
          });
        });
      });
    });
  });
  describe("/memberships/{userId}/community-membership/{communityId}", () => {
    const membershipPath = (userId: string) =>
      `memberships/${userId}/community-membership/communityId`;

    it("member can read own membership", async () => {
      await dbAdmin.doc(membershipPath("alice")).set({ status: "member" });
      const alice = getAuthedFirestore("alice");
      await firebase.assertSucceeds(alice.doc(membershipPath("alice")).get());
    });

    it("banned user cannot set own status", async () => {
      await dbAdmin.doc(membershipPath("alice")).set({ status: "banned" });
      const alice = getAuthedFirestore("alice");
      const ref = alice.doc(membershipPath("alice"));
      await firebase.assertFails(ref.update({ status: "member" }));
      await firebase.assertFails(ref.delete());
    });

    it("user cannot create own membership", async () => {
      const alice = getAuthedFirestore("alice");
      await firebase.assertFails(
        alice.doc(membershipPath("alice")).set({ status: "member" })
      );
    });

    it("admin and owner cannot write directly", async () => {
      await dbAdmin.doc(membershipPath("bob")).set({ status: "member" });
      for (const status of ["admin", "owner"]) {
        await dbAdmin.doc(membershipPath("alice")).set({ status });
        const alice = getAuthedFirestore("alice");
        await firebase.assertFails(
          alice.doc(membershipPath("bob")).update({ status: "banned" })
        );
      }
    });
  });
});
