// Register path alias for '@/...' imports in ts-node
import Module from "module";
import path from "path";
import { randomUUID } from "crypto";

const originalResolveFilename = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (
  request: string,
  parent: any,
  isMain: boolean,
  options: any
) {
  if (request.startsWith("@/")) {
    const resolvedPath = path.join(__dirname, "../src", request.slice(2));
    return originalResolveFilename.call(this, resolvedPath, parent, isMain, options);
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

import { NextRequest } from "next/server";
import {
  BookingActor,
  BookingProposalStatus,
  BookingStatus,
  SlotReservationStatus,
  UserRole,
} from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import * as authModule from "../src/lib/auth";
import { CreateServiceSchema } from "../src/lib/validations/service";
import {
  CreateBookingMessageSchema,
  CreateBookingSchema,
  NegotiationActionSchema,
} from "../src/lib/validations/booking";
import {
  canAccessMessaging,
  mapDbProposalStatusToFrontend,
  mapDbStatusToFrontendStatus,
  parseDurationFromLabel,
  resolveSlotWindow,
  windowsOverlap,
} from "../src/lib/booking-backend";

import { GET as listServices, POST as createService } from "../src/app/api/services/route";
import {
  GET as getService,
  PATCH as updateService,
  DELETE as deleteService,
} from "../src/app/api/services/[id]/route";
import { GET as listBookings, POST as createBooking } from "../src/app/api/bookings/route";
import { POST as selectBooking } from "../src/app/api/bookings/[id]/select/route";
import { POST as releaseBooking } from "../src/app/api/bookings/[id]/release/route";
import { POST as confirmBooking } from "../src/app/api/bookings/[id]/confirm/route";
import { POST as completeBooking } from "../src/app/api/bookings/[id]/complete/route";
import { POST as negotiateBooking } from "../src/app/api/bookings/[id]/negotiation/route";
import {
  GET as getMessages,
  POST as sendMessage,
} from "../src/app/api/bookings/[id]/messages/route";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function makeJsonRequest(url: string, method: string, body?: any) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

function futureDateStr(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function runTests() {
  let passed = 0;
  const check = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed += 1;
    console.log(`PASS [${passed}]: ${name}`);
  };

  // --- Unit tests for validations & pure domain helpers ---
  await check("Validation schemas & helpers behave strictly", () => {
    const svc = CreateServiceSchema.parse({
      title: "Brand Visual Direction",
      category: "Brand Design",
      description: "Full creative direction session covering visual identity and moodboards.",
      priceAmount: 250,
      estimatedDuration: "2 hours",
      deliverables: ["Moodboard PDF", "Color Palette"],
    });
    assert(svc.title === "Brand Visual Direction", "service title parsed");
    assert(parseDurationFromLabel(svc.estimatedDuration) === 120, "2 hours => 120 mins");

    const invalidSelfMsg = CreateBookingMessageSchema.safeParse({ content: "   " });
    assert(!invalidSelfMsg.success, "empty message without attachment fails validation");

    const qrMsg = CreateBookingMessageSchema.safeParse({
      content: "Scan this QR code for external transfer",
      attachmentUrl: "https://example.com/qr.png",
      attachmentType: "qr_code",
    });
    assert(qrMsg.success, "ordinary QR attachment passes message validation");

    const invalidProp = NegotiationActionSchema.safeParse({ action: "propose" });
    assert(!invalidProp.success, "propose requires proposedDate and proposedSlot");

    const d = futureDateStr(7);
    const win = resolveSlotWindow({
      dateStr: d,
      slotLabel: "10:00 AM – 12:00 PM",
      durationMinutes: 120,
    });
    assert(win.startsAt < win.endsAt, "slot window start < end");
    assert(
      Math.round((win.endsAt.getTime() - win.startsAt.getTime()) / 60000) === 120,
      "slot duration matches 120 mins"
    );
    assert(
      windowsOverlap(
        win.startsAt,
        win.endsAt,
        new Date(win.endsAt.getTime() + 10 * 60000),
        new Date(win.endsAt.getTime() + 70 * 60000),
        15
      ),
      "bidirectional buffer catches adjacent slot within 15m buffer"
    );

    assert(mapDbStatusToFrontendStatus(BookingStatus.PendingReview) === "Pending", "PendingReview->Pending");
    assert(mapDbStatusToFrontendStatus(BookingStatus.Selected) === "Selected", "Selected->Selected");
    assert(
      mapDbProposalStatusToFrontend(BookingProposalStatus.ProposedByCreator) === "ProposedByCreator",
      "ProposedByCreator maps cleanly"
    );
    assert(!canAccessMessaging({ status: BookingStatus.PendingReview }).allowed, "PendingReview locks messaging");
    assert(canAccessMessaging({ status: BookingStatus.Selected }).allowed, "Selected unlocks messaging");
    assert(
      canAccessMessaging({ status: BookingStatus.Completed }).readOnly,
      "Completed is read-only"
    );

    const bkgPayload = CreateBookingSchema.safeParse({
      serviceId: randomUUID(),
      preferredDate: d,
      timeSlot: "10:00 AM – 12:00 PM",
      projectTitle: "Spring Campaign Shoot",
      projectBrief: "Need full art direction and studio lighting concepts for 10 looks.",
    });
    assert(bkgPayload.success, "CreateBookingSchema accepts valid brief without payment fields");
  });

  // --- In-memory DB harness for API route handlers ---
  const users = new Map<string, any>([
    [
      "user-creator",
      {
        id: "user-creator",
        email: "creator@example.com",
        username: "studio_maya",
        displayName: "Maya Lin",
        role: UserRole.USER,
        isAdmin: false,
        avatarUrl: null,
        bio: "Creative Director",
        timezone: "UTC",
        disciplines: ["Photography"],
      },
    ],
    [
      "user-client-a",
      {
        id: "user-client-a",
        email: "clienta@example.com",
        username: "alex_chen",
        displayName: "Alex Chen",
        role: UserRole.USER,
        isAdmin: false,
        avatarUrl: null,
        bio: "Founder",
        timezone: "UTC",
        disciplines: ["Product"],
      },
    ],
    [
      "user-client-b",
      {
        id: "user-client-b",
        email: "clientb@example.com",
        username: "sam_rivera",
        displayName: "Sam Rivera",
        role: UserRole.USER,
        isAdmin: false,
        avatarUrl: null,
        bio: "Art Buyer",
        timezone: "UTC",
        disciplines: ["Fashion"],
      },
    ],
  ]);

  const services: any[] = [];
  const bookings: any[] = [];
  const reservations: any[] = [];
  const negotiationEntries: any[] = [];
  const messages: any[] = [];
  const history: any[] = [];
  const notifications: any[] = [];

  let activeUser = users.get("user-creator");
  (authModule as any).getCurrentUser = async () => activeUser;

  const hydrateBooking = (b: any) => ({
    ...b,
    service: services.find((s) => s.id === b.serviceId),
    creator: users.get(b.creatorId),
    client: users.get(b.clientId),
    negotiationEntries: negotiationEntries
      .filter((e) => e.bookingId === b.id)
      .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime()),
    messages: messages
      .filter((m) => m.bookingId === b.id)
      .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime())
      .map((m) => ({ ...m, sender: users.get(m.senderId) })),
  });

  const matchWhere = (row: any, where: any): boolean => {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === "OR" && Array.isArray(v)) {
        if (!v.some((clause) => matchWhere(row, clause))) return false;
        continue;
      }
      if (k === "creator" && v && typeof v === "object" && (v as any).username) {
        const u = users.get(row.creatorId);
        const eq = (v as any).username.equals?.toLowerCase?.();
        if (!u || u.username.toLowerCase() !== eq) return false;
        continue;
      }
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("in" in v && !(v as any).in.includes(row[k])) return false;
        if ("not" in v && row[k] === (v as any).not) return false;
        if ("lte" in v && !(row[k] instanceof Date && row[k] <= (v as any).lte)) return false;
        if ("gt" in v && !(row[k] instanceof Date && row[k] > (v as any).gt)) return false;
        if ("equals" in v && String(row[k]).toLowerCase() !== String((v as any).equals).toLowerCase()) return false;
      } else if (row[k] !== v) {
        return false;
      }
    }
    return true;
  };

  const applyData = (target: any, data: any) => {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "increment" in v) {
        target[k] = (target[k] || 0) + (v as any).increment;
      } else {
        target[k] = v;
      }
    }
    target.updatedAt = new Date();
    return target;
  };

  (prisma as any).$transaction = async (cb: any) => cb(prisma);
  (prisma as any).creatorService = {
    count: async ({ where }: any = {}) => services.filter((s) => matchWhere(s, where)).length,
    findMany: async ({ where, skip = 0, take = 50 }: any = {}) =>
      services
        .filter((s) => matchWhere(s, where))
        .slice(skip, skip + take)
        .map((s) => ({ ...s, creator: users.get(s.creatorId) })),
    findUnique: async ({ where }: any) => {
      const found = services.find((s) => s.id === where.id);
      return found ? { ...found, creator: users.get(found.creatorId) } : null;
    },
    create: async ({ data }: any) => {
      const now = new Date();
      const created = {
        id: randomUUID(),
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      services.push(created);
      return { ...created, creator: users.get(created.creatorId) };
    },
    update: async ({ where, data }: any) => {
      const found = services.find((s) => s.id === where.id);
      if (!found) return null;
      applyData(found, data);
      return { ...found, creator: users.get(found.creatorId) };
    },
    delete: async ({ where }: any) => {
      const idx = services.findIndex((s) => s.id === where.id);
      if (idx >= 0) services.splice(idx, 1);
      return { id: where.id };
    },
  };

  (prisma as any).booking = {
    count: async ({ where }: any = {}) => bookings.filter((b) => matchWhere(b, where)).length,
    findMany: async ({ where }: any = {}) =>
      bookings.filter((b) => matchWhere(b, where)).map(hydrateBooking),
    findUnique: async ({ where }: any) => {
      const found = bookings.find((b) => b.id === where.id);
      return found ? hydrateBooking(found) : null;
    },
    create: async ({ data }: any) => {
      const now = new Date();
      const created = {
        id: randomUUID(),
        version: 1,
        proposalCounter: 0,
        confirmedStartsAt: null,
        confirmedEndsAt: null,
        alternativeStartsAt: null,
        alternativeEndsAt: null,
        alternativeDateLabel: null,
        alternativeSlotLabel: null,
        alternativeProposalExpiresAt: null,
        proposalActor: null,
        selectedAt: null,
        confirmedAt: null,
        completedAt: null,
        cancelledAt: null,
        cancelledByActor: null,
        cancellationReason: null,
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      bookings.push(created);
      return hydrateBooking(created);
    },
    update: async ({ where, data }: any) => {
      const found = bookings.find((b) => b.id === where.id);
      if (!found) return null;
      applyData(found, data);
      return hydrateBooking(found);
    },
  };

  (prisma as any).bookingSlotReservation = {
    findMany: async ({ where }: any = {}) => reservations.filter((r) => matchWhere(r, where)),
    findFirst: async ({ where }: any = {}) => reservations.find((r) => matchWhere(r, where)) || null,
    create: async ({ data }: any) => {
      const row = { id: randomUUID(), createdAt: new Date(), updatedAt: new Date(), ...data };
      reservations.push(row);
      return row;
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const r of reservations) {
        if (matchWhere(r, where)) {
          applyData(r, data);
          count += 1;
        }
      }
      return { count };
    },
  };

  (prisma as any).bookingNegotiationEntry = {
    create: async ({ data }: any) => {
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      negotiationEntries.push(row);
      return row;
    },
  };

  (prisma as any).bookingMessage = {
    create: async ({ data }: any) => {
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      messages.push(row);
      return { ...row, sender: users.get(row.senderId) };
    },
  };

  (prisma as any).bookingHistory = {
    create: async ({ data }: any) => {
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      history.push(row);
      return row;
    },
  };

  (prisma as any).notification = {
    create: async ({ data }: any) => {
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      notifications.push(row);
      return row;
    },
  };

  let serviceId = "";
  let unusedServiceId = "";
  let bookingAId = "";
  let bookingBId = "";
  const slot1Date = futureDateStr(10);
  const slot2Date = futureDateStr(12);
  const slot3Date = futureDateStr(14);

  await check("Create, list, get, and update Services (unified user account)", async () => {
    activeUser = users.get("user-creator");
    const createRes = await createService(
      makeJsonRequest("http://localhost/api/services", "POST", {
        title: "Editorial Portrait Session",
        category: "Photography",
        description: "Studio editorial photography session with lighting and retouching.",
        priceAmount: 350,
        currency: "USD",
        durationMinutes: 120,
        minNoticeHours: 24,
        deliverables: ["12 Retouched Photos", "Color Graded Selects"],
      })
    );
    assert(createRes.status === 201, "service created 201");
    const createJson = await createRes.json();
    serviceId = createJson.data.service.id;

    // Create a second unused service for DELETE test
    const createRes2 = await createService(
      makeJsonRequest("http://localhost/api/services", "POST", {
        title: "Temporary Draft Service",
        category: "Consulting",
        description: "Quick 30 minute portfolio critique session.",
        priceAmount: 60,
        durationMinutes: 30,
        isPublished: false,
      })
    );
    const json2 = await createRes2.json();
    unusedServiceId = json2.data.service.id;

    // Anonymous / other user list should only see published services
    activeUser = users.get("user-client-a");
    const listRes = await listServices(new NextRequest("http://localhost/api/services"));
    const listJson = await listRes.json();
    assert(listJson.data.services.length === 1, "only published service visible publicly");

    // Non-owner cannot PATCH creator's service
    const forbiddenPatch = await updateService(
      makeJsonRequest(`http://localhost/api/services/${serviceId}`, "PATCH", { title: "Hacked" }),
      { params: { id: serviceId } }
    );
    assert(forbiddenPatch.status === 403, "non-owner PATCH rejected 403");

    // Owner updates price
    activeUser = users.get("user-creator");
    const ownerPatch = await updateService(
      makeJsonRequest(`http://localhost/api/services/${serviceId}`, "PATCH", { priceAmount: 400 }),
      { params: { id: serviceId } }
    );
    const ownerPatchJson = await ownerPatch.json();
    assert(ownerPatchJson.data.service.priceAmount === 400, "owner updated price");
  });

  await check("Self-booking rejected & multiple clients can request same unconfirmed slot", async () => {
    activeUser = users.get("user-creator");
    const selfBook = await createBooking(
      makeJsonRequest("http://localhost/api/bookings", "POST", {
        serviceId,
        preferredDate: slot1Date,
        timeSlot: "10:00 AM – 12:00 PM",
        projectTitle: "Self Booking Attempt",
        projectBrief: "Trying to book my own published service should fail.",
      })
    );
    assert(selfBook.status === 400, "self-booking rejected 400");

    // Client A requests S1
    activeUser = users.get("user-client-a");
    const reqA = await createBooking(
      makeJsonRequest("http://localhost/api/bookings", "POST", {
        serviceId,
        preferredDate: slot1Date,
        timeSlot: "10:00 AM – 12:00 PM",
        projectTitle: "Lookbook Campaign",
        projectBrief: "Autumn lookbook editorial portraits for 6 garments.",
        requestedDeliverables: ["12 Retouched Photos"],
      })
    );
    assert(reqA.status === 201, "Client A booking created 201");
    bookingAId = (await reqA.json()).data.booking.id;

    // Client B ALSO requests exact same S1 -> MUST succeed because pending requests do not reserve slots
    activeUser = users.get("user-client-b");
    const reqB = await createBooking(
      makeJsonRequest("http://localhost/api/bookings", "POST", {
        serviceId,
        preferredDate: slot1Date,
        timeSlot: "10:00 AM – 12:00 PM",
        projectTitle: "Album Cover Shoot",
        projectBrief: "Press and vinyl sleeve editorial portraits for upcoming release.",
      })
    );
    assert(reqB.status === 201, "Client B competing booking for same slot succeeds 201");
    bookingBId = (await reqB.json()).data.booking.id;
    assert(reservations.filter((r) => r.status === SlotReservationStatus.Active).length === 0, "no active reservations on Pending");
  });

  await check("Messaging locked in Pending; unlocks at Selected for creator & selected client only", async () => {
    activeUser = users.get("user-client-a");
    const lockedGet = await getMessages(
      new NextRequest(`http://localhost/api/bookings/${bookingAId}/messages`),
      { params: { id: bookingAId } }
    );
    assert(lockedGet.status === 403, "messaging locked while Pending");

    // Creator selects Booking A -> Selected; Booking B stays Pending
    activeUser = users.get("user-creator");
    const selRes = await selectBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/select`, "POST"),
      { params: { id: bookingAId } }
    );
    assert(selRes.status === 200, "select booking succeeds");
    const bB = bookings.find((b) => b.id === bookingBId);
    assert(bB.status === BookingStatus.PendingReview, "competing Client B remains PendingReview");

    // Creator sends QR payment instruction attachment in Booking A chat
    const qrRes = await sendMessage(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/messages`, "POST", {
        content: "Here is my payment QR code for external transfer.",
        attachmentUrl: "https://example.com/creator-qr.png",
        attachmentType: "qr_code",
      }),
      { params: { id: bookingAId } }
    );
    assert(qrRes.status === 201, "creator sends QR message in Selected state");

    // Selected Client A can read and reply
    activeUser = users.get("user-client-a");
    const clientRead = await getMessages(
      new NextRequest(`http://localhost/api/bookings/${bookingAId}/messages`),
      { params: { id: bookingAId } }
    );
    assert(clientRead.status === 200, "selected Client A reads messages");
    const clientReply = await sendMessage(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/messages`, "POST", {
        content: "Transfer sent externally, please verify on your end!",
      }),
      { params: { id: bookingAId } }
    );
    assert(clientReply.status === 201, "selected Client A replies");

    // Competing Client B cannot read Booking A messages AND cannot read their own Pending Booking B messages
    activeUser = users.get("user-client-b");
    const crossRead = await getMessages(
      new NextRequest(`http://localhost/api/bookings/${bookingAId}/messages`),
      { params: { id: bookingAId } }
    );
    assert(crossRead.status === 403, "competing client cannot access selected client's messages");
    const ownLocked = await getMessages(
      new NextRequest(`http://localhost/api/bookings/${bookingBId}/messages`),
      { params: { id: bookingBId } }
    );
    assert(ownLocked.status === 403, "competing pending client still locked out of own pending booking");

    // Test release back to Pending and re-select
    activeUser = users.get("user-creator");
    const relRes = await releaseBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/release`, "POST"),
      { params: { id: bookingAId } }
    );
    assert(relRes.status === 200, "release to Pending succeeds");
    const reSel = await selectBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/select`, "POST"),
      { params: { id: bookingAId } }
    );
    assert(reSel.status === 200, "re-select booking A succeeds");
  });

  await check("Alternative-time negotiation S1/S2 protection, counterproposal, decline & accept", async () => {
    // Creator proposes S2 on Booking A (status Selected stays Selected)
    activeUser = users.get("user-creator");
    const prop1 = await negotiateBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/negotiation`, "POST", {
        action: "propose",
        proposedDate: slot2Date,
        proposedSlot: "02:00 PM – 04:00 PM",
        note: "Studio daylight is best in afternoon.",
      }),
      { params: { id: bookingAId } }
    );
    assert(prop1.status === 200, "propose S2 succeeds");
    assert(
      reservations.filter((r) => r.bookingId === bookingAId && r.status === SlotReservationStatus.Active).length === 2,
      "S1 PrimaryRequest and S2 TentativeAlternative both active during negotiation"
    );

    // Client counters with S3 -> S2 released, S3 protected
    activeUser = users.get("user-client-a");
    const prop2 = await negotiateBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/negotiation`, "POST", {
        action: "propose",
        proposedDate: slot3Date,
        proposedSlot: "11:00 AM – 01:00 PM",
      }),
      { params: { id: bookingAId } }
    );
    assert(prop2.status === 200, "counterproposal S3 succeeds");
    assert(
      reservations.filter((r) => r.bookingId === bookingAId && r.status === SlotReservationStatus.Active).length === 2,
      "superseded S2 released so only S1 + S3 remain Active"
    );

    // Creator declines S3 -> restores S1, preserves Selected status
    activeUser = users.get("user-creator");
    const decRes = await negotiateBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/negotiation`, "POST", {
        action: "decline",
      }),
      { params: { id: bookingAId } }
    );
    const decJson = await decRes.json();
    assert(decJson.data.booking.status === "Selected", "decline preserves Selected status");
    assert(decJson.data.booking.scheduledDate === slot1Date, "decline restores original S1");
    assert(
      reservations.filter((r) => r.bookingId === bookingAId && r.status === SlotReservationStatus.Active).length === 0,
      "decline releases active negotiation holds"
    );

    // Propose S2 again, then Client accepts -> slot updates to S2, releases S1, still Selected!
    await negotiateBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/negotiation`, "POST", {
        action: "propose",
        proposedDate: slot2Date,
        proposedSlot: "02:00 PM – 04:00 PM",
      }),
      { params: { id: bookingAId } }
    );
    activeUser = users.get("user-client-a");
    const accRes = await negotiateBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/negotiation`, "POST", {
        action: "accept",
      }),
      { params: { id: bookingAId } }
    );
    const accJson = await accRes.json();
    assert(accJson.data.booking.scheduledDate === slot2Date, "accepted proposal updates slot to S2");
    assert(accJson.data.booking.status === "Selected", "accepted proposal stays Selected until manual Confirm");

    // Re-propose S1 so Booking A & competing Booking B share S1 when confirming
    activeUser = users.get("user-creator");
    await negotiateBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/negotiation`, "POST", {
        action: "propose",
        proposedDate: slot1Date,
        proposedSlot: "10:00 AM – 12:00 PM",
      }),
      { params: { id: bookingAId } }
    );
    activeUser = users.get("user-client-a");
    await negotiateBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/negotiation`, "POST", {
        action: "accept",
      }),
      { params: { id: bookingAId } }
    );
  });

  await check("Confirm Booking reserves slot, closes competing request, and Complete makes chat read-only", async () => {
    activeUser = users.get("user-creator");
    const confRes = await confirmBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/confirm`, "POST"),
      { params: { id: bookingAId } }
    );
    assert(confRes.status === 200, "manual Confirm Booking succeeds");
    const confJson = await confRes.json();
    assert(confJson.data.booking.status === "Confirmed", "booking is Confirmed");
    assert(
      confJson.data.closedCompetingBookingIds.includes(bookingBId),
      "competing request on occupied slot was closed"
    );

    // GET /api/services/[id] exposes protected ConfirmedSlot window
    const svcRes = await getService(
      new NextRequest(`http://localhost/api/services/${serviceId}`),
      { params: { id: serviceId } }
    );
    const svcJson = await svcRes.json();
    assert(svcJson.data.protectedSlots.length === 1, "service reports active ConfirmedSlot reservation");

    // Complete booking -> Completed + chat becomes read-only
    const compRes = await completeBooking(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/complete`, "POST"),
      { params: { id: bookingAId } }
    );
    assert(compRes.status === 200, "complete booking succeeds");

    const roGet = await getMessages(
      new NextRequest(`http://localhost/api/bookings/${bookingAId}/messages`),
      { params: { id: bookingAId } }
    );
    const roJson = await roGet.json();
    assert(roGet.status === 200 && roJson.data.isReadOnly === true, "completed booking messages readable & readOnly");

    const roPost = await sendMessage(
      makeJsonRequest(`http://localhost/api/bookings/${bookingAId}/messages`, "POST", {
        content: "Should fail in terminal state",
      }),
      { params: { id: bookingAId } }
    );
    assert(roPost.status === 403, "completed booking blocks new messages with 403 READ_ONLY");

    // Dashboard unified endpoint splits incoming vs outgoing
    const dashRes = await listBookings(new NextRequest("http://localhost/api/bookings"));
    const dashJson = await dashRes.json();
    assert(dashJson.data.incoming.length === 2 && dashJson.data.outgoing.length === 0, "creator incoming/outgoing counts accurate");
  });

  await check("Delete service archives when bookings exist and deletes cleanly otherwise", async () => {
    activeUser = users.get("user-creator");
    const archiveRes = await deleteService(
      new NextRequest(`http://localhost/api/services/${serviceId}`, { method: "DELETE" }),
      { params: { id: serviceId } }
    );
    const archiveJson = await archiveRes.json();
    assert(archiveJson.data.archived === true && archiveJson.data.deleted === false, "booked service archived");

    const delRes = await deleteService(
      new NextRequest(`http://localhost/api/services/${unusedServiceId}`, { method: "DELETE" }),
      { params: { id: unusedServiceId } }
    );
    const delJson = await delRes.json();
    assert(delJson.data.deleted === true, "unused service deleted");
  });

  console.log(`\nALL ${passed} BACKEND SERVICES & BOOKINGS TESTS PASSED`);
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test suite failed:", err);
    process.exit(1);
  });
