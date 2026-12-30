// Seeds the Firebase emulators (Firestore + Auth) with a realistic community:
// users across every membership role, a few templates, and a spread of past
// and upcoming events with registrations. If the emulator export has no
// community yet (or SEED_COMMUNITY_ID names one that doesn't exist), a seed
// community and owner are created; otherwise the existing community is
// reused and its real owner is left untouched. Run through
// ../../seed-emulator.sh, which starts the emulators from the existing
// export and exports the result back into firebase/functions/data.
//
// Every seeded document id starts with "seed-", so rerunning the script
// overwrites the same documents instead of piling up duplicates.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  getFirestore,
  Timestamp,
  type DocumentReference,
  type Firestore,
  type WriteBatch,
} from 'firebase-admin/firestore';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../../../..');

function readProjectIdFromClientEnv(): string | undefined {
  try {
    const env = readFileSync(resolve(repoRoot, 'client/.env'), 'utf8');
    const line = env.split('\n').find((l) => l.startsWith('FIREBASE_PROJECT_ID='));
    return line?.split('=')[1]?.replace(/['"]/g, '').trim() || undefined;
  } catch {
    return undefined;
  }
}

const projectId =
  process.env.GCLOUD_PROJECT ?? readProjectIdFromClientEnv();
if (!projectId) {
  console.error('Set GCLOUD_PROJECT or FIREBASE_PROJECT_ID in client/.env');
  process.exit(1);
}
process.env.FIRESTORE_EMULATOR_HOST ??= 'localhost:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= 'localhost:9099';

const TIME_ZONE = 'America/New_York';

initializeApp({ projectId });
const db = getFirestore();
const auth = getAuth();

// ---------------------------------------------------------------------------
// Deterministic randomness so reruns produce the same data
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261204);
const randInt = (min: number, max: number) =>
  min + Math.floor(rand() * (max - min + 1));
const pick = <T,>(items: readonly T[]): T => items[randInt(0, items.length - 1)];
function sample<T>(items: readonly T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

// Mirrors uidToInt in data_models/lib/utils/utils.dart.
function uidToInt(uid: string): number {
  const base = 257;
  const modValue = 1 << 30;
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * base + uid.charCodeAt(i)) % modValue;
  }
  return hash;
}

// ---------------------------------------------------------------------------
// Batched writes
// ---------------------------------------------------------------------------

class Writer {
  private batch: WriteBatch;
  private pending = 0;
  private readonly flushes: Promise<unknown>[] = [];
  constructor(private readonly firestore: Firestore) {
    this.batch = firestore.batch();
  }
  set(ref: DocumentReference, data: Record<string, unknown>) {
    this.batch.set(ref, data);
    if (++this.pending >= 400) this.flush();
  }
  private flush() {
    this.flushes.push(this.batch.commit());
    this.batch = this.firestore.batch();
    this.pending = 0;
  }
  async done() {
    if (this.pending > 0) this.flush();
    await Promise.all(this.flushes);
  }
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

type Role =
  | 'owner'
  | 'admin'
  | 'moderator'
  | 'facilitator'
  | 'member'
  | 'attendee';

interface SeedUser {
  id: string;
  role: Role;
  displayName: string;
  email: string;
  about: string;
}

const FIRST_NAMES = [
  'Amara', 'Ben', 'Carmen', 'Dev', 'Elena', 'Farid', 'Grace', 'Hiro',
  'Imani', 'Jonah', 'Keiko', 'Luis', 'Maya', 'Nadia', 'Oscar', 'Priya',
  'Quinn', 'Rosa', 'Samir', 'Tessa', 'Umar', 'Vera', 'Wes', 'Ximena',
  'Yusuf', 'Zoe', 'Aiden', 'Bianca', 'Caleb', 'Dalia',
];
const ABOUTS = [
  'Community organizer who loves a good roundtable.',
  'Teacher by day, lifelong learner by night.',
  'Here to listen more than I talk.',
  'Policy nerd with strong opinions about public transit.',
  'Recovering engineer, current gardener.',
  'Always up for a thoughtful disagreement.',
  'Librarian and board game enthusiast.',
  'Nurse, parent, and occasional poet.',
  'Small business owner trying to make the block better.',
  'Grad student studying civic participation.',
  '',
];

const ROLE_COUNTS: Record<Exclude<Role, 'owner'>, number> = {
  admin: 2,
  moderator: 3,
  facilitator: 6,
  member: 14,
  attendee: 3,
};

function buildUsers(): SeedUser[] {
  const users: SeedUser[] = [];
  let index = 0;
  for (const [role, count] of Object.entries(ROLE_COUNTS) as [
    Exclude<Role, 'owner'>,
    number,
  ][]) {
    for (let i = 1; i <= count; i++) {
      const first = FIRST_NAMES[index % FIRST_NAMES.length];
      // The last name is the role, so it is obvious who you are signed in as.
      const last = role.charAt(0).toUpperCase() + role.slice(1);
      index++;
      users.push({
        id: `seed-${role}-${i}`,
        role,
        displayName: `${first} ${last}`,
        email: `${first}.${role}${i}@example.com`.toLowerCase(),
        about: pick(ABOUTS),
      });
    }
  }
  return users;
}

// Seeded accounts are Google sign-in users, like the real accounts in the
// export. The Auth emulator's Google sign-in screen lets you pick any existing
// account by email, so no password is needed. Existing seeded accounts are
// deleted first so that an earlier password provider does not linger.
async function importAuthUsers(users: SeedUser[]) {
  const existing = await auth.getUsers(users.map((u) => ({ uid: u.id })));
  const existingUids = existing.users.map((u) => u.uid);
  if (existingUids.length > 0) {
    const result = await auth.deleteUsers(existingUids);
    if (result.failureCount > 0) {
      throw new Error(`Failed to delete ${result.failureCount} existing seeded auth users`);
    }
  }

  const result = await auth.importUsers(
    users.map((user) => {
      const photoURL = `https://picsum.photos/seed/${user.id}/160`;
      return {
        uid: user.id,
        email: user.email,
        emailVerified: true,
        displayName: user.displayName,
        photoURL,
        providerData: [
          {
            providerId: 'google.com',
            // A stable fake Google subject id derived from the seed id.
            uid: String(uidToInt(user.id)).padStart(21, '1'),
            email: user.email,
            displayName: user.displayName,
            photoURL,
          },
        ],
      };
    }),
  );
  if (result.failureCount > 0) {
    for (const err of result.errors) console.error(err.index, err.error.message);
    throw new Error(`Failed to import ${result.failureCount} auth users`);
  }
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

interface AgendaItem {
  id: string;
  priority: number;
  creatorId: string;
  title: string;
  content: string;
  videoType: 'url';
  type: 'text' | 'video' | 'image' | 'poll' | 'wordCloud';
  timeInSeconds: number;
  videoUrl?: string;
  imageUrl?: string;
  pollAnswers?: string[];
}

interface SeedTemplate {
  id: string;
  title: string;
  description: string;
  category: string;
  image: string;
  agendaItems: AgendaItem[];
}

function agenda(
  templateId: string,
  creatorId: string,
  items: Array<Partial<AgendaItem> & Pick<AgendaItem, 'title' | 'type'>>,
): AgendaItem[] {
  return items.map((item, i) => ({
    id: `${templateId}-agenda-${i + 1}`,
    priority: i,
    creatorId,
    content: '',
    videoType: 'url',
    timeInSeconds: 300,
    ...item,
  }));
}

function buildTemplates(creatorId: string): SeedTemplate[] {
  const make = (
    id: string,
    title: string,
    description: string,
    category: string,
    items: Parameters<typeof agenda>[2],
  ): SeedTemplate => ({
    id,
    title,
    description,
    category,
    image: `https://picsum.photos/seed/${id}/800/450`,
    agendaItems: agenda(id, creatorId, items),
  });

  return [
    make(
      'seed-template-neighborhood',
      'Neighborhood Check-In',
      'A relaxed monthly conversation about what is happening on our streets, what is working, and what needs attention.',
      'Community',
      [
        { title: 'Welcome', type: 'text', content: 'Say hello and share one word for how your week went.', timeInSeconds: 180 },
        { title: 'What has changed since last time?', type: 'text', content: 'Go around the group. What is new on your block?', timeInSeconds: 600 },
        { title: 'Biggest concern right now', type: 'poll', pollAnswers: ['Traffic and safety', 'Housing costs', 'Public spaces', 'Noise'], timeInSeconds: 240 },
        { title: 'One thing to try next month', type: 'wordCloud', content: 'Share an idea in a few words.', timeInSeconds: 240 },
        { title: 'Closing', type: 'text', content: 'Thank the group and confirm the next date.', timeInSeconds: 120 },
      ],
    ),
    make(
      'seed-template-civic-dialogue',
      'Civic Dialogue: Disagreeing Well',
      'Structured small-group discussion on a contested public question. Participants are matched into breakouts with people who see things differently.',
      'Civic',
      [
        { title: 'Ground rules', type: 'text', content: 'Listen to understand. Speak from your own experience. Share the air.', timeInSeconds: 240 },
        { title: 'Framing video', type: 'video', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', timeInSeconds: 300 },
        { title: 'Where do you land?', type: 'poll', pollAnswers: ['Strongly agree', 'Somewhat agree', 'Somewhat disagree', 'Strongly disagree'], timeInSeconds: 180 },
        { title: 'Small group discussion', type: 'text', content: 'What experience shaped your view? What would change your mind?', timeInSeconds: 1200 },
        { title: 'Report back', type: 'text', content: 'Each group shares one surprising thing they heard.', timeInSeconds: 420 },
      ],
    ),
    make(
      'seed-template-book-club',
      'Book Club',
      'Discussion of this month\'s book. Come even if you did not finish it.',
      'Culture',
      [
        { title: 'First impressions', type: 'text', content: 'In one sentence, how did the book land for you?', timeInSeconds: 300 },
        { title: 'Cover art', type: 'image', imageUrl: 'https://picsum.photos/seed/book-cover/600/800', timeInSeconds: 120 },
        { title: 'Favorite passage', type: 'text', content: 'Read a short passage aloud and say why you chose it.', timeInSeconds: 900 },
        { title: 'Rate it', type: 'poll', pollAnswers: ['Loved it', 'Liked it', 'Mixed', 'Not for me'], timeInSeconds: 120 },
        { title: 'Next pick', type: 'wordCloud', content: 'Suggest a title for next month.', timeInSeconds: 240 },
      ],
    ),
    make(
      'seed-template-town-hall',
      'Town Hall Livestream',
      'A livestreamed update from community leadership followed by moderated breakout conversations.',
      'Announcements',
      [
        { title: 'Leadership update', type: 'text', content: 'Updates on budget, upcoming projects, and open volunteer roles.', timeInSeconds: 900 },
        { title: 'Audience questions', type: 'text', content: 'Moderators relay questions from chat.', timeInSeconds: 600 },
        { title: 'Which project matters most to you?', type: 'poll', pollAnswers: ['Park renovation', 'After-school program', 'Bike lanes', 'Community kitchen'], timeInSeconds: 180 },
        { title: 'Breakout conversations', type: 'text', content: 'Discuss the project you voted for with others who chose it.', timeInSeconds: 1200 },
      ],
    ),
  ];
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

type EventType = 'hosted' | 'hostless' | 'livestream';

interface SeedEvent {
  id: string;
  template: SeedTemplate;
  creator: SeedUser;
  type: EventType;
  title: string;
  description: string;
  scheduledTime: Date;
  durationInMinutes: number;
  status: 'active' | 'canceled';
  isPublic: boolean;
  maxParticipants?: number;
  smartMatch: boolean;
}

const EVENT_TITLE_SUFFIXES = [
  '', '', '', ' (open to all)', ' - newcomers welcome', ' - part 2',
  ': follow-up', ' with special guest',
];

const DESCRIPTIONS = [
  'Bring a drink and an open mind. We will start on time and end on time.',
  'This session builds on last month\'s conversation but no prior attendance is needed.',
  'We will split into small groups after a short introduction. Cameras encouraged but not required.',
  'Facilitators will be spread across breakout rooms so every group has support.',
  'Recording is on for this session so people who cannot attend can catch up later.',
  'Keep it short, keep it kind, keep it real.',
];

function buildEvents(
  templates: SeedTemplate[],
  hosts: SeedUser[],
  now: Date,
): SeedEvent[] {
  const events: SeedEvent[] = [];
  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;

  // Past events: spread over the last 120 days, mostly completed.
  const pastOffsetsDays = [2, 5, 7, 9, 13, 16, 21, 27, 33, 40, 48, 55, 63, 72, 84, 97, 110];
  // Upcoming events: the next 60 days, denser near today.
  const futureOffsetsDays = [0.2, 1, 2, 3, 5, 7, 8, 10, 14, 17, 21, 28, 35, 45, 60];

  const schedule = (offsetDays: number, past: boolean, index: number) => {
    const base = new Date(now.getTime() + (past ? -1 : 1) * offsetDays * dayMs);
    // Snap to a plausible evening or lunchtime slot in local time.
    const hour = pick([12, 17, 18, 18, 19, 19, 20]);
    base.setHours(hour, pick([0, 0, 30]), 0, 0);
    const template = templates[index % templates.length];
    const type: EventType =
      template.id === 'seed-template-town-hall'
        ? 'livestream'
        : rand() < 0.3
          ? 'hostless'
          : 'hosted';
    const creator = pick(hosts);
    const canceled = past ? rand() < 0.12 : rand() < 0.08;
    events.push({
      id: `seed-event-${past ? 'past' : 'upcoming'}-${index + 1}`,
      template,
      creator,
      type,
      title: `${template.title}${pick(EVENT_TITLE_SUFFIXES)}`,
      description: pick(DESCRIPTIONS),
      scheduledTime: base,
      durationInMinutes: pick([45, 60, 60, 75, 90]),
      status: canceled ? 'canceled' : 'active',
      isPublic: rand() < 0.85,
      maxParticipants: rand() < 0.3 ? pick([12, 20, 30]) : undefined,
      smartMatch: template.id === 'seed-template-civic-dialogue' || rand() < 0.2,
    });
  };

  pastOffsetsDays.forEach((d, i) => schedule(d, true, i));
  futureOffsetsDays.forEach((d, i) => schedule(d, false, i));
  return events;
}

function breakoutRoomDefinition(event: SeedEvent) {
  const base = {
    creatorId: event.creator.id,
    targetParticipants: pick([4, 5, 6, 8]),
    questions: [],
    categories: [],
  };
  if (!event.smartMatch) {
    return { ...base, assignmentMethod: 'targetPerRoom', breakoutQuestions: [] };
  }
  const question = (id: string, title: string, yes: string, no: string) => ({
    id,
    title,
    type: 'multipleChoice',
    answerOptionId: '',
    answers: [
      { id: `${id}-a`, options: [{ id: `${id}-a-1`, title: yes }] },
      { id: `${id}-b`, options: [{ id: `${id}-b-1`, title: no }] },
    ],
  });
  return {
    ...base,
    assignmentMethod: 'smartMatch',
    breakoutQuestions: [
      question(`${event.id}-q1`, 'Do you think the city should prioritize bike lanes over parking?', 'Yes', 'No'),
      question(`${event.id}-q2`, 'Have you lived in the neighborhood for more than five years?', 'Yes', 'No'),
      question(`${event.id}-q3`, 'Would you support a small tax increase for the park renovation?', 'Yes', 'No'),
    ],
  };
}

const eventSettings = {
  reminderEmails: true,
  chat: true,
  showChatMessagesInRealTime: true,
  talkingTimer: true,
  defaultStageView: false,
  enableBreakoutsByCategory: false,
  allowMultiplePeopleOnStage: false,
  showSmartMatchingForBreakouts: true,
  alwaysRecord: false,
  alwaysTranscribe: false,
  enablePrerequisites: false,
  agendaPreview: true,
  autoEndMeeting: false,
  autoEndGracePeriodMinutes: 0,
  distributeFacilitatorsEvenly: true,
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const DEFAULT_COMMUNITY_ID = 'seed-community';

// If an existing community is found (e.g. the previous export already had
// one, or SEED_COMMUNITY_ID points at one), it is reused as-is and its real
// owner is left untouched. Otherwise a fresh seed community is created along
// with a seed owner user, so the script works from an empty export too.
async function findOrCreateCommunity(
  now: Date,
): Promise<{ id: string; ownerId: string; owner?: SeedUser }> {
  const argCommunity = process.env.SEED_COMMUNITY_ID;
  const snapshot = argCommunity
    ? [await db.collection('community').doc(argCommunity).get()]
    : (await db.collection('community').limit(1).get()).docs;
  const doc = snapshot[0];
  if (doc?.exists) {
    const ownerId = doc.get('creatorId') as string | undefined;
    if (!ownerId) throw new Error(`Community ${doc.id} has no creatorId`);
    return { id: doc.id, ownerId };
  }

  const communityId = argCommunity ?? DEFAULT_COMMUNITY_ID;
  const owner: SeedUser = {
    id: 'seed-owner-1',
    role: 'owner',
    displayName: 'Amara Owner',
    email: 'amara.owner1@example.com',
    about: 'Founder of this community.',
  };

  await db
    .collection('community')
    .doc(communityId)
    .set({
      id: communityId,
      displayIds: [communityId],
      name: 'Seed Community',
      tagLine: 'A community seeded for local development.',
      description: 'Seeded test community used for local development and testing.',
      contactEmail: owner.email,
      creatorId: owner.id,
      profileImageUrl: `https://picsum.photos/seed/${communityId}-profile/400`,
      bannerImageUrl: `https://picsum.photos/seed/${communityId}-banner/1200/300`,
      createdDate: Timestamp.fromDate(new Date(now.getTime() - 200 * 24 * 60 * 60 * 1000)),
      isPublic: true,
      enabledFeatureFlags: [],
      internalFlags: [],
      communitySettings: {
        allowDonations: true,
        allowUnofficialTemplates: true,
        disableEmailDigests: false,
        dontAllowMembersToCreateMeetings: false,
        enableDiscussionThreads: true,
        enableHostless: true,
        multiplePeopleOnStage: false,
        multipleVideoTypes: true,
        requireApprovalToJoin: false,
        enableUpdatedLiveMeetingMobile: false,
        enableAVCheck: true,
      },
      eventSettings,
      onboardingSteps: [
        'brandSpace',
        'createTemplate',
        'hostEvent',
        'inviteSomeone',
        'createStripeAccount',
      ],
      isOnboardingOverviewEnabled: false,
    });
  console.log(`Created community ${communityId} (owner ${owner.id})`);

  return { id: communityId, ownerId: owner.id, owner };
}

async function main() {
  const now = new Date();
  const { id: communityId, ownerId, owner: newOwner } = await findOrCreateCommunity(now);
  console.log(`Seeding community ${communityId} (owner ${ownerId})`);

  const users = buildUsers();
  let owner: SeedUser;
  if (newOwner) {
    owner = newOwner;
    users.unshift(owner);
  } else {
    const ownerDoc = await db.collection('publicUser').doc(ownerId).get();
    owner = {
      id: ownerId,
      role: 'owner',
      displayName: (ownerDoc.get('displayName') as string | undefined) ?? 'Owner',
      email: '',
      about: '',
    };
  }

  await importAuthUsers(users);
  console.log(`Imported ${users.length} auth users (Google sign-in)`);

  const writer = new Writer(db);

  for (const user of users) {
    writer.set(db.collection('publicUser').doc(user.id), {
      id: user.id,
      agoraId: uidToInt(user.id),
      displayName: user.displayName,
      imageUrl: `https://picsum.photos/seed/${user.id}/160`,
      about: user.about,
      socialMediaItems: [],
      appRole: 'user',
    });
    writer.set(
      db
        .collection('memberships')
        .doc(user.id)
        .collection('community-membership')
        .doc(communityId),
      {
        userId: user.id,
        communityId,
        status: user.role,
        invisible: false,
        firstJoined: Timestamp.fromDate(
          new Date(now.getTime() - randInt(10, 400) * 24 * 60 * 60 * 1000),
        ),
      },
    );
  }

  const templates = buildTemplates(ownerId);
  const templatesCollection = db.collection('community').doc(communityId).collection('templates');
  templates.forEach((template, i) => {
    writer.set(templatesCollection.doc(template.id), {
      id: template.id,
      collectionPath: templatesCollection.path,
      orderingPriority: i,
      creatorId: ownerId,
      createdDate: Timestamp.fromDate(new Date(now.getTime() - 200 * 24 * 60 * 60 * 1000)),
      title: template.title,
      description: template.description,
      category: template.category,
      image: template.image,
      isOfficial: true,
      status: 'active',
      agendaItems: template.agendaItems,
    });
  });

  const nonOwnerUsers = users.filter((u) => u.id !== owner.id);
  const hosts = [owner, ...nonOwnerUsers.filter((u) => ['admin', 'moderator', 'facilitator'].includes(u.role))];
  const everyone = [owner, ...nonOwnerUsers];
  const roleByUser = new Map(everyone.map((u) => [u.id, u.role]));
  const events = buildEvents(templates, hosts, now);

  let registrations = 0;
  for (const event of events) {
    const eventsCollection = templatesCollection.doc(event.template.id).collection('events');
    const eventRef = eventsCollection.doc(event.id);
    const isPast = event.scheduledTime < now;
    const endedAt = isPast && event.status === 'active'
      ? new Date(event.scheduledTime.getTime() + event.durationInMinutes * 60 * 1000)
      : undefined;

    // Registrations: the creator plus a random slice of the community. A few
    // registrations are canceled so the count logic has something to skip.
    const others = sample(everyone.filter((u) => u.id !== event.creator.id), randInt(4, 18));
    const participants = [event.creator, ...others];
    let activeCount = 0;
    for (const participant of participants) {
      const canceled = participant.id !== event.creator.id && rand() < 0.1;
      const attended = isPast && !canceled && event.status === 'active' && rand() < 0.8;
      if (!canceled) activeCount++;
      const registeredAt = new Date(
        event.scheduledTime.getTime() - randInt(1, 14) * 24 * 60 * 60 * 1000,
      );
      const joinedAt = new Date(event.scheduledTime.getTime() + randInt(-5, 10) * 60 * 1000);
      writer.set(eventRef.collection('event-participants').doc(participant.id), {
        id: participant.id,
        communityId,
        templateId: event.template.id,
        status: canceled ? 'canceled' : 'active',
        isPresent: false,
        muteOverride: false,
        membershipStatus: roleByUser.get(participant.id),
        scheduledTime: Timestamp.fromDate(event.scheduledTime),
        createdDate: Timestamp.fromDate(registeredAt),
        lastUpdatedTime: Timestamp.fromDate(attended ? joinedAt : registeredAt),
        breakoutRoomSurveyQuestions: [],
        ...(attended
          ? {
              firstPresentTime: Timestamp.fromDate(joinedAt),
              mostRecentPresentTime: Timestamp.fromDate(
                new Date(joinedAt.getTime() + randInt(20, event.durationInMinutes) * 60 * 1000),
              ),
            }
          : {}),
      });
      registrations++;
    }

    writer.set(eventRef, {
      id: event.id,
      status: event.status,
      eventType: event.type,
      collectionPath: eventsCollection.path,
      communityId,
      templateId: event.template.id,
      creatorId: event.creator.id,
      creatorDisplayName: event.creator.displayName,
      createdDate: Timestamp.fromDate(
        new Date(event.scheduledTime.getTime() - randInt(15, 40) * 24 * 60 * 60 * 1000),
      ),
      scheduledTime: Timestamp.fromDate(event.scheduledTime),
      scheduledTimeZone: TIME_ZONE,
      title: event.title,
      description: event.description,
      image: event.template.image,
      isPublic: event.isPublic,
      ...(event.maxParticipants ? { maxParticipants: event.maxParticipants } : {}),
      agendaItems: event.template.agendaItems,
      breakoutRoomDefinition: breakoutRoomDefinition(event),
      isLocked: false,
      ...(event.type === 'livestream'
        ? {
            liveStreamInfo: {
              muxId: `seed-mux-${event.id}`,
              muxPlaybackId: `seed-playback-${event.id}`,
              muxStatus: isPast ? 'idle' : 'active',
              liveStreamWaitingTextOverride: 'The stream will begin shortly.',
            },
          }
        : {}),
      eventSettings,
      durationInMinutes: event.durationInMinutes,
      ...(endedAt ? { endedAt: Timestamp.fromDate(endedAt) } : {}),
      registrationCount: activeCount,
      breakoutMatchIdsToRecord: [],
    });
  }

  await writer.done();

  const past = events.filter((e) => e.scheduledTime < now).length;
  console.log(`Wrote ${users.length} users, ${templates.length} templates, ${events.length} events (${past} past, ${events.length - past} upcoming), ${registrations} registrations.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
