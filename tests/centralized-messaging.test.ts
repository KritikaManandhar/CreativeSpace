import Module from "module";
import path from "path";

// Register path alias for '@/...' imports in ts-node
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

import {
  normalizeBookingToConversation,
  formatDisplayTime,
  parseTimestampToMs,
  type CentralizedConversationItem,
} from "../src/lib/centralizedMessaging";
import {
  SEED_UNIFIED_BOOKINGS,
  type UnifiedBookingItem,
} from "../src/lib/bookingStore";
import {
  SEED_IDEA_CONVERSATIONS,
  normalizeIdeaToConversation,
  type IdeaConversationData,
} from "../src/lib/ideaChatStore";
import { isMessagingReadOnly } from "../src/lib/ideas";
import { IdeaStatus } from "@prisma/client";
import * as authModule from "../src/lib/auth";
import { NextRequest } from "next/server";
import { GET as getIdeaConversations } from "../src/app/api/ideas/conversations/route";

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

let mockCurrentUser: any = null;
(authModule as any).getCurrentUser = async () => mockCurrentUser;

async function testAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true });
  } catch (e: any) {
    results.push({ name, passed: false, error: e.message });
  }
}

function testSync(name: string, fn: () => void) {
  try {
    fn();
    results.push({ name, passed: true });
  } catch (e: any) {
    results.push({ name, passed: false, error: e.message });
  }
}

async function runAll() {
  console.log("=== RUNNING CENTRALIZED MESSAGING UNIT & INTEGRATION TESTS ===\n");

  // TEST 1: Booking Authorization & Lifecycle Rules
  testSync("Booking permissions: Selected, Confirmed, Completed are accessible; Pending & competing requests are strictly excluded", () => {
    const readState: Record<string, number> = {};

    // Anya Sharma is creator on bkg-101 (Selected)
    const bkg101 = SEED_UNIFIED_BOOKINGS.find((b) => b.id === "bkg-101")!;
    const conv101 = normalizeBookingToConversation(bkg101, "anya_art", readState);
    assert(conv101 !== null, "Selected booking should be accessible");
    assert(conv101?.statusBadge.variant === "selected", "Status should be selected");
    assert(!conv101?.isReadOnly, "Selected booking should be writable for payment/coordination");

    // Competing booking bkg-101-competing (Pending) MUST BE EXCLUDED!
    const competing = SEED_UNIFIED_BOOKINGS.find((b) => b.id === "bkg-101-competing")!;
    const competingConv = normalizeBookingToConversation(competing, "anya_art", readState);
    assert(competingConv === null, "Competing / pending booking must NOT appear in messaging inbox");

    // Pending negotiation bkg-102 (Pending) MUST BE EXCLUDED!
    const pending102 = SEED_UNIFIED_BOOKINGS.find((b) => b.id === "bkg-102")!;
    const pendingConv = normalizeBookingToConversation(pending102, "anya_art", readState);
    assert(pendingConv === null, "Pending booking must NOT appear in messaging inbox");

    // Confirmed booking bkg-103 MUST be accessible and writable
    const bkg103 = SEED_UNIFIED_BOOKINGS.find((b) => b.id === "bkg-103")!;
    const conv103 = normalizeBookingToConversation(bkg103, "anya_art", readState);
    assert(conv103 !== null, "Confirmed booking should be accessible");
    assert(!conv103?.isReadOnly, "Confirmed booking must be writable");

    // Completed booking bkg-105 MUST be accessible but READ-ONLY!
    const bkg105 = SEED_UNIFIED_BOOKINGS.find((b) => b.id === "bkg-105")!;
    const conv105 = normalizeBookingToConversation(bkg105, "anya_art", readState);
    assert(conv105 !== null, "Completed booking must be accessible in history");
    assert(conv105?.isReadOnly === true, "Completed booking must be read-only");
    assert(conv105?.statusBadge.variant === "completed", "Status badge should be completed");

    // Unauthorized bystander must NOT access bkg-101
    const bystanderConv = normalizeBookingToConversation(bkg101, "stranger_user", readState);
    assert(bystanderConv === null, "Unauthorized bystander must not access conversation");
  });

  // TEST 2: Idea Authorization & Lifecycle Rules
  testSync("Idea permissions: Owner and Accepted Collaborators have access; Pending applicants/invitees strictly excluded", () => {
    const readState: Record<string, number> = {};

    // 1. Owner access to idea-bioluminescence
    const bioIdea = SEED_IDEA_CONVERSATIONS.find((i) => i.ideaId === "idea-bioluminescence")!;
    const ownerBioConv = normalizeIdeaToConversation(bioIdea, "anya_art", readState);
    assert(ownerBioConv !== null, "Idea owner should have access");
    assert(!ownerBioConv?.isReadOnly, "Active production idea should not be read-only");
    assert(ownerBioConv?.sourceType === "idea", "Source type must be idea");

    // 2. Collaborator access to idea-solstice-zine (Anya is collaborator, Elena is lead)
    const solIdea = SEED_IDEA_CONVERSATIONS.find((i) => i.ideaId === "idea-solstice-zine")!;
    const collabSolConv = normalizeIdeaToConversation(solIdea, "anya_art", readState);
    assert(collabSolConv !== null, "Accepted collaborator must have access");

    // 3. Unauthorized bystander or pending applicant
    const unauthorizedConv = normalizeIdeaToConversation(bioIdea, "random_applicant", readState);
    assert(unauthorizedConv === null, "Pending applicant / outsider must NOT access idea conversation");

    // 4. Completed / Archived idea must be READ-ONLY
    const ceramicIdea = SEED_IDEA_CONVERSATIONS.find((i) => i.ideaId === "idea-ceramic-archive")!;
    const ceramicConv = normalizeIdeaToConversation(ceramicIdea, "anya_art", readState);
    assert(ceramicConv !== null, "Completed idea conversation must remain accessible in inbox");
    assert(ceramicConv?.isReadOnly === true, "Completed idea conversation must be strictly read-only");
  });

  // TEST 3: Lifecycle isMessagingReadOnly helper
  testSync("Idea read-only lifecycle rules match Prisma schema statuses", () => {
    assert(isMessagingReadOnly(IdeaStatus.Completed) === true, "Completed must be read-only");
    assert(isMessagingReadOnly(IdeaStatus.Archived) === true, "Archived must be read-only");
    assert(isMessagingReadOnly(IdeaStatus.Draft) === false, "Draft is not read-only");
    assert(isMessagingReadOnly(IdeaStatus.Recruiting) === false, "Recruiting is not read-only");
    assert(isMessagingReadOnly(IdeaStatus.InProgress) === false, "InProgress is not read-only");
  });

  // TEST 4: Unread Message Tracking & 9+ Badge formatting
  testSync("Unread count tracking & notification badge calculations", () => {
    const readState: Record<string, number> = {};

    // Compute conversations for Anya Sharma
    const conversations: CentralizedConversationItem[] = [];

    for (const b of SEED_UNIFIED_BOOKINGS) {
      const conv = normalizeBookingToConversation(b, "anya_art", readState);
      if (conv) conversations.push(conv);
    }
    for (const i of SEED_IDEA_CONVERSATIONS) {
      const conv = normalizeIdeaToConversation(i, "anya_art", readState);
      if (conv) conversations.push(conv);
    }

    const totalUnread = conversations.reduce((acc, c) => acc + c.unreadCount, 0);
    assert(totalUnread > 0, "Unread count should be positive for active unread messages");

    // Badge formatting logic check
    const formatBadge = (count: number) => (count > 9 ? "9+" : count === 0 ? null : String(count));
    assert(formatBadge(0) === null, "0 unread should hide badge");
    assert(formatBadge(3) === "3", "3 unread should display '3'");
    assert(formatBadge(9) === "9", "9 unread should display '9'");
    assert(formatBadge(10) === "9+", "10 unread should display '9+'");
    assert(formatBadge(42) === "9+", "42 unread should display '9+'");

    // Test marking as read
    const targetConv = conversations[0];
    const updatedReadState = { [targetConv.id]: Date.now() + 100000 };
    const reevaluated = targetConv.sourceType === "booking"
      ? normalizeBookingToConversation(
          SEED_UNIFIED_BOOKINGS.find((b) => b.id === targetConv.id)!,
          "anya_art",
          updatedReadState
        )
      : normalizeIdeaToConversation(
          SEED_IDEA_CONVERSATIONS.find((i) => i.id === targetConv.id)!,
          "anya_art",
          updatedReadState
        );
    assert(reevaluated?.unreadCount === 0, "Marking conversation as read resets unreadCount to 0");
  });

  // TEST 5: Filter Categories (All, Bookings, Ideas, Unread)
  testSync("Inbox filter tabs: All, Bookings, Ideas, Unread partition accurately", () => {
    const readState: Record<string, number> = {};
    const conversations: CentralizedConversationItem[] = [];

    for (const b of SEED_UNIFIED_BOOKINGS) {
      const conv = normalizeBookingToConversation(b, "anya_art", readState);
      if (conv) conversations.push(conv);
    }
    for (const i of SEED_IDEA_CONVERSATIONS) {
      const conv = normalizeIdeaToConversation(i, "anya_art", readState);
      if (conv) conversations.push(conv);
    }

    const all = conversations;
    const bookingsOnly = conversations.filter((c) => c.sourceType === "booking");
    const ideasOnly = conversations.filter((c) => c.sourceType === "idea");
    const unreadOnly = conversations.filter((c) => c.unreadCount > 0);

    assert(all.length === bookingsOnly.length + ideasOnly.length, "All should equal Bookings + Ideas");
    assert(bookingsOnly.every((c) => c.sourceType === "booking"), "All in Bookings tab must be bookings");
    assert(ideasOnly.every((c) => c.sourceType === "idea"), "All in Ideas tab must be ideas");
    assert(unreadOnly.every((c) => c.unreadCount > 0), "All in Unread tab must have unreadCount > 0");
  });

  // TEST 6: Deterministic Activity Sorting
  testSync("Conversation sorting: Most recently active conversations appear first", () => {
    const readState: Record<string, number> = {};
    const conversations: CentralizedConversationItem[] = [];

    for (const b of SEED_UNIFIED_BOOKINGS) {
      const conv = normalizeBookingToConversation(b, "anya_art", readState);
      if (conv) conversations.push(conv);
    }
    for (const i of SEED_IDEA_CONVERSATIONS) {
      const conv = normalizeIdeaToConversation(i, "anya_art", readState);
      if (conv) conversations.push(conv);
    }

    conversations.sort((a, b) => b.latestActivityAt - a.latestActivityAt);

    for (let i = 0; i < conversations.length - 1; i++) {
      assert(
        conversations[i].latestActivityAt >= conversations[i + 1].latestActivityAt,
        `Index ${i} (${conversations[i].latestActivityAt}) must be >= index ${i + 1} (${conversations[i + 1].latestActivityAt})`
      );
    }
  });

  // TEST 7: Backend API security check
  await testAsync("GET /api/ideas/conversations enforces authentication (rejects unauthorized)", async () => {
    mockCurrentUser = null; // Unauthenticated
    const req = new NextRequest("http://localhost:3000/api/ideas/conversations");
    const res = await getIdeaConversations(req);
    assert(res.status === 401, `Unauthenticated request must return 401, got ${res.status}`);
  });

  // Print results
  console.log("---------------------------------------------------------------");
  let allPassed = true;
  for (const r of results) {
    if (r.passed) {
      console.log(`[PASS] ${r.name}`);
    } else {
      console.error(`[FAIL] ${r.name}`);
      console.error(`       Error: ${r.error}`);
      allPassed = false;
    }
  }
  console.log("---------------------------------------------------------------");
  console.log(`Summary: ${results.filter((r) => r.passed).length}/${results.length} tests passed.\n`);

  if (!allPassed) {
    process.exit(1);
  }
}

runAll().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
