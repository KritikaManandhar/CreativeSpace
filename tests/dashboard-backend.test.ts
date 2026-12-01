/**
 * Verification Suite for Dashboard Backend APIs, Messaging Integration,
 * Mappers, and End-to-End Dashboard Workflow Contracts.
 */

import assert from "node:assert";
import Module from "node:module";
import path from "node:path";

const originalResolveFilename = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (request: string, parent: any, isMain: boolean, options: any) {
  if (request.startsWith("@/")) {
    const resolved = path.join(process.cwd(), "src", request.slice(2));
    return originalResolveFilename.call(this, resolved, parent, isMain, options);
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

async function runTests() {
  console.log("=== Starting Dashboard Backend & Integration Test Suite ===\n");

  const mockStore: Record<string, any> = {};
  const resetStore = () => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    mockStore.user = {
      id: "11111111-1111-4111-8111-111111111111",
      email: "aria@creativespace.test",
      username: "aria_studio",
      displayName: "Aria Sol",
      avatarUrl: null,
      bio: "Digital Illustrator & Editorial Printmaker\nAvailable for Q4 commissions",
      disciplines: ["Illustration", "Ceramics & Print"],
      socialLinks: { location: "Kyoto, JP" },
      timezone: "Asia/Tokyo",
    };
    mockStore.otherUser = {
      id: "22222222-2222-4222-8222-222222222222",
      email: "milo@creativespace.test",
      username: "milo_v",
      displayName: "Milo Vance",
      avatarUrl: null,
      bio: "Art Director",
      disciplines: ["Photography"],
      socialLinks: null,
      timezone: "UTC",
    };
    mockStore.projects = [
      {
        id: "33333333-3333-4333-8333-333333333333",
        creatorId: mockStore.user.id,
        title: "Nocturne Botanical Monograph",
        description: "Editorial print series exploring nocturnal botanicals.",
        category: "Illustration",
        status: "InProgress",
        visibility: "Public",
        metadata: {
          versionTag: "v1.2",
          coverUrl: "/images/landing/artwork-illustration.jpg",
          tools: ["Procreate", "Archival Ink"],
          skills: ["Botanical Study"],
          contributors: [{ name: "Milo Vance", role: "Art Direction" }],
        },
        createdAt: new Date(Date.now() - 3600_000),
        updatedAt: new Date(),
        creator: mockStore.user,
        collaborators: [],
        projectTags: [{ tag: { name: "botanical" } }],
        _count: { assets: 2, versions: 1, comments: 3, likes: 12 },
      },
    ];
    mockStore.services = [
      {
        id: "44444444-4444-4444-8444-444444444444",
        creatorId: mockStore.user.id,
        creator: mockStore.user,
        title: "Editorial Key Art & Print Plates",
        category: "Illustration",
        shortDescription: "Bespoke botanical illustration plates.",
        description: "Full production package with layered source files.",
        coverUrl: "/images/landing/artwork-illustration.jpg",
        coverAlt: "Editorial Key Art",
        pricingModel: "Fixed price",
        priceInMinorUnits: BigInt(45000),
        currency: "USD",
        durationMinutes: 90,
        estimatedDuration: "1-2 weeks",
        bufferMinutes: 0,
        minNoticeHours: 24,
        maxAdvanceDays: 90,
        availabilityStatus: "Available",
        availabilityDetail: "Accepting bookings",
        sessionFormat: "Async milestone reviews + kickoff call",
        revisionsIncluded: "2 rounds",
        deliverables: ["Layered PSD", "Print Plates"],
        availabilitySlots: [],
        isActive: true,
        createdAt: new Date(Date.now() - 7200_000),
        updatedAt: new Date(),
      },
    ];
    mockStore.bookings = [
      {
        id: "55555555-5555-4555-8555-555555555555",
        serviceId: mockStore.services[0].id,
        service: mockStore.services[0],
        creatorId: mockStore.user.id,
        creator: mockStore.user,
        clientId: mockStore.otherUser.id,
        client: mockStore.otherUser,
        status: "Selected",
        proposalStatus: "None",
        proposalActor: null,
        agreedPriceInMinorUnits: BigInt(45000),
        currency: "USD",
        durationMinutes: 90,
        bufferMinutes: 0,
        requestedStartsAt: new Date("2026-12-10T10:00:00.000Z"),
        requestedEndsAt: new Date("2026-12-10T11:30:00.000Z"),
        confirmedStartsAt: null,
        confirmedEndsAt: null,
        alternativeStartsAt: null,
        alternativeEndsAt: null,
        alternativeProposalExpiresAt: null,
        proposalCounter: 0,
        scheduledDateLabel: "2026-12-10",
        timeSlotLabel: "10:00 AM - 11:30 AM",
        originalDateLabel: "2026-12-10",
        originalSlotLabel: "10:00 AM - 11:30 AM",
        alternativeDateLabel: null,
        alternativeSlotLabel: null,
        clientTimezone: "UTC",
        creatorTimezone: "UTC",
        projectTitle: "Winter Issue Plates",
        projectBrief: "Three editorial spots for our winter print issue.",
        clientNotes: "Three editorial spots.",
        requestedDeliverables: ["Print Plates"],
        customDeliverableNotes: null,
        referenceUrl: null,
        targetDeadline: null,
        clientName: "Milo Vance",
        clientEmail: "milo@creativespace.test",
        clientOrganization: "Vance Press",
        selectedAt: new Date(),
        confirmedAt: null,
        completedAt: null,
        cancelledAt: null,
        cancellationReason: null,
        version: 1,
        createdAt: new Date(Date.now() - 1800_000),
        updatedAt: new Date(),
        negotiationEntries: [],
        messages: [
          {
            id: "66666666-6666-4666-8666-666666666666",
            bookingId: "55555555-5555-4555-8555-555555555555",
            senderId: mockStore.user.id,
            senderRole: "Creator",
            content: "Sharing settlement QR and print specs.",
            attachmentUrl: null,
            attachmentType: null,
            attachmentCaption: null,
            createdAt: new Date(),
            sender: mockStore.user,
          },
        ],
      },
    ];
    mockStore.notifications = [
      {
        id: "77777777-7777-4777-8777-777777777777",
        userId: mockStore.user.id,
        type: "BookingSelected",
        isRead: false,
        createdAt: new Date(),
        relatedUser: mockStore.otherUser,
        relatedProject: null,
        relatedBooking: {
          id: "55555555-5555-4555-8555-555555555555",
          service: { title: "Editorial Key Art & Print Plates" },
        },
        relatedIdea: null,
        relatedPost: null,
      },
    ];
    mockStore.markReadCalled = false;
    mockStore.bookingMessagesCreated = [] as any[];
  };

  resetStore();

  let activeUser: any = {
    id: mockStore.user.id,
    email: mockStore.user.email,
    username: mockStore.user.username,
    displayName: mockStore.user.displayName,
    role: "USER",
    isAdmin: false,
    avatarUrl: null,
    disciplines: ["Illustration"],
  };

  const authPath = require.resolve("../src/lib/auth");
  require.cache[authPath] = {
    id: authPath,
    filename: authPath,
    loaded: true,
    exports: {
      getCurrentUser: async () => activeUser,
      isAuthoritativeAdmin: () => false,
    },
  } as any;

  const postServicePath = require.resolve("../src/lib/post-service");
  require.cache[postServicePath] = {
    id: postServicePath,
    filename: postServicePath,
    loaded: true,
    exports: {
      fetchFullPostDetails: async (id: string) => ({
        id,
        title: "Studio Ink Study",
        description: "Testing archival black pigments.",
        type: "WorkInProgress",
        kind: "Process Log",
        status: "Draft",
        visibility: "Public",
        createdAt: new Date().toISOString(),
        tags: ["ink"],
        likeCount: 0,
        comments: [],
      }),
    },
  } as any;

  const prismaPath = require.resolve("../src/lib/prisma");
  const mockPrisma: any = {
    user: {
      findUnique: async ({ where }: any) =>
        where.id === mockStore.user.id ? mockStore.user : mockStore.otherUser,
    },
    project: {
      findMany: async () => mockStore.projects,
    },
    creatorService: {
      findMany: async () => mockStore.services,
    },
    booking: {
      findMany: async () => mockStore.bookings,
      findUnique: async ({ where }: any) =>
        mockStore.bookings.find((b: any) => b.id === where.id) || null,
      update: async ({ where, data }: any) => {
        const b = mockStore.bookings.find((x: any) => x.id === where.id);
        Object.assign(b, data);
        return b;
      },
    },
    post: {
      findMany: async () => [
        {
          id: "88888888-8888-4888-8888-888888888888",
          title: "Studio Ink Study",
          status: "Draft",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    },
    idea: {
      count: async () => 2,
      findMany: async () => [],
    },
    ideaApplication: {
      findMany: async () => [],
    },
    ideaParticipant: {
      count: async () => 1,
    },
    notification: {
      findMany: async () => mockStore.notifications,
      count: async () => mockStore.notifications.filter((n: any) => !n.isRead).length,
      updateMany: async () => {
        mockStore.markReadCalled = true;
        return { count: 1 };
      },
    },
    activity: {
      findMany: async () => [],
    },
    bookingMessage: {
      create: async ({ data }: any) => {
        const created = {
          id: `msg-${Date.now()}`,
          ...data,
          createdAt: new Date(),
          sender: mockStore.user,
        };
        mockStore.bookingMessagesCreated.push(created);
        return created;
      },
    },
    $transaction: async (cb: any) => cb(mockPrisma),
  };

  require.cache[prismaPath] = {
    id: prismaPath,
    filename: prismaPath,
    loaded: true,
    exports: { prisma: mockPrisma, default: mockPrisma },
  } as any;

  const { NextRequest } = require("next/server");
  const dashboardRoute = require("../src/app/api/dashboard/route");
  const conversationsRoute = require("../src/app/api/messages/conversations/route");
  const conversationDetailRoute = require("../src/app/api/messages/conversations/[id]/route");
  const mappers = require("../src/lib/dashboard-mappers");

  // 1. Unauthenticated /api/dashboard returns 401
  activeUser = null;
  const unauthRes = await dashboardRoute.GET(new NextRequest("http://localhost/api/dashboard"));
  assert.strictEqual(unauthRes.status, 401);
  console.log("[PASS] 1. Unauthenticated GET /api/dashboard returns 401");

  // Restore authenticated user
  activeUser = {
    id: mockStore.user.id,
    email: mockStore.user.email,
    username: mockStore.user.username,
    displayName: mockStore.user.displayName,
    role: "USER",
    isAdmin: false,
    avatarUrl: null,
    disciplines: ["Illustration"],
  };

  // 2. Authenticated /api/dashboard aggregates user, projects, services, bookings (with direction), posts, ideasCount, activity
  const dashRes = await dashboardRoute.GET(new NextRequest("http://localhost/api/dashboard"));
  assert.strictEqual(dashRes.status, 200);
  const dashJson = await dashRes.json();
  const data = dashJson.data;
  assert.strictEqual(data.user.location, "Kyoto, JP");
  assert.strictEqual(data.projects.length, 1);
  assert.strictEqual(data.projects[0].discipline, "Illustration");
  assert.strictEqual(data.projects[0].isPublished, true);
  assert.strictEqual(data.services.length, 1);
  assert.strictEqual(data.services[0].priceAmount, 450);
  assert.strictEqual(data.bookings.length, 1);
  assert.strictEqual(data.bookings[0].direction, "incoming");
  assert.strictEqual(data.bookings[0].status, "Selected");
  assert.strictEqual(data.bookings[0].messagingUnlocked, true);
  assert.strictEqual(data.posts.length, 1);
  assert.strictEqual(data.stats.ideasCount, 3);
  assert.strictEqual(data.unreadNotificationsCount, 1);
  assert.ok(data.activity.length >= 3);
  console.log("[PASS] 2. GET /api/dashboard aggregates projects, services, bookings, posts, ideasCount, and activity timeline");

  // 3. PATCH /api/dashboard marks activity notifications read
  const markRes = await dashboardRoute.PATCH(
    new NextRequest("http://localhost/api/dashboard", {
      method: "PATCH",
      body: JSON.stringify({ action: "mark_activity_read" }),
    })
  );
  assert.strictEqual(markRes.status, 200);
  assert.strictEqual(mockStore.markReadCalled, true);
  console.log("[PASS] 3. PATCH /api/dashboard marks unread studio activity as read");

  // 4. GET /api/messages/conversations includes Selected bookings with real latestMessage
  const convRes = await conversationsRoute.GET(
    new NextRequest("http://localhost/api/messages/conversations")
  );
  assert.strictEqual(convRes.status, 200);
  const convJson = await convRes.json();
  const bkgConv = convJson.data.conversations.find((c: any) => c.sourceType === "booking");
  assert.ok(bkgConv, "Selected booking must appear in unified conversations");
  assert.strictEqual(bkgConv.statusBadge.variant, "selected");
  assert.strictEqual(bkgConv.latestMessage.content, "Sharing settlement QR and print specs.");
  console.log("[PASS] 4. GET /api/messages/conversations includes Selected bookings and latest BookingMessage");

  // 5. GET & POST /api/messages/conversations/[id] enforce PendingReview lock and persist Selected BookingMessage
  const detailGetRes = await conversationDetailRoute.GET(
    new NextRequest(`http://localhost/api/messages/conversations/conv-booking-${mockStore.bookings[0].id}`),
    { params: Promise.resolve({ id: `conv-booking-${mockStore.bookings[0].id}` }) }
  );
  assert.strictEqual(detailGetRes.status, 200);
  const detailGetJson = await detailGetRes.json();
  assert.strictEqual(detailGetJson.data.messages.length, 1);

  const detailPostRes = await conversationDetailRoute.POST(
    new NextRequest(`http://localhost/api/messages/conversations/conv-booking-${mockStore.bookings[0].id}`, {
      method: "POST",
      body: JSON.stringify({
        content: "Payment sent externally, please confirm!",
        attachment: {
          url: "https://example.com/receipt.png",
          type: "image",
          caption: "Reference",
        },
      }),
    }),
    { params: Promise.resolve({ id: `conv-booking-${mockStore.bookings[0].id}` }) }
  );
  assert.strictEqual(detailPostRes.status, 201);
  assert.strictEqual(mockStore.bookingMessagesCreated.length, 1);

  mockStore.bookings[0].status = "PendingReview";
  const pendingPostRes = await conversationDetailRoute.POST(
    new NextRequest(`http://localhost/api/messages/conversations/conv-booking-${mockStore.bookings[0].id}`, {
      method: "POST",
      body: JSON.stringify({ content: "Should fail" }),
    }),
    { params: Promise.resolve({ id: `conv-booking-${mockStore.bookings[0].id}` }) }
  );
  assert.strictEqual(pendingPostRes.status, 403);
  console.log("[PASS] 5. /api/messages/conversations/[id] persists Selected booking messages and blocks PendingReview (403)");

  // 6. Dashboard Mappers roundtrip check
  const mappedProj = mappers.mapDbProjectToProfileProject(mockStore.projects[0]);
  const apiPayload = mappers.mapProfileProjectToApiPayload(mappedProj);
  assert.strictEqual(apiPayload.visibility, "Public");
  assert.strictEqual(apiPayload.metadata.versionTag, "v1.2");
  assert.strictEqual(mappers.mapPostKindToPostType("Critique Request"), "CreativeDiscussion");
  assert.strictEqual(mappers.mapPostKindToPostType("Process Log"), "WorkInProgress");
  console.log("[PASS] 6. Dashboard mappers preserve project metadata, visibility, and post kind conversions");

  console.log("\n=== ALL 6 DASHBOARD BACKEND & INTEGRATION TESTS PASSED ===");
}

runTests().catch((err) => {
  console.error("\n[TEST FAILURE]:", err);
  process.exit(1);
});
