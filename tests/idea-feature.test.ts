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
import { prisma } from "../src/lib/prisma";
import * as authModule from "../src/lib/auth";
import {
  IdeaStatus,
  IdeaCompensationType,
  IdeaCompensationRateType,
  IdeaApplicationStatus,
  IdeaInvitationStatus,
  IdeaParticipantStatus,
} from "@prisma/client";

// Import API routes
import { GET as listIdeas, POST as createIdea } from "../src/app/api/ideas/route";
import { GET as getIdea, PATCH as updateIdea } from "../src/app/api/ideas/[id]/route";
import { PATCH as updateStatus } from "../src/app/api/ideas/[id]/status/route";
import {
  GET as listApplications,
  POST as submitApplication,
} from "../src/app/api/ideas/[id]/applications/route";
import { POST as decideApplication } from "../src/app/api/ideas/[id]/applications/[applicationId]/decision/route";
import { POST as withdrawApplication } from "../src/app/api/ideas/[id]/applications/[applicationId]/withdraw/route";
import {
  GET as listInvitations,
  POST as sendInvitation,
} from "../src/app/api/ideas/[id]/invitations/route";
import { POST as respondInvitation } from "../src/app/api/ideas/[id]/invitations/[invitationId]/respond/route";
import { POST as withdrawInvitation } from "../src/app/api/ideas/[id]/invitations/[invitationId]/withdraw/route";
import {
  GET as getMessages,
  POST as sendMessage,
} from "../src/app/api/ideas/[id]/messages/route";
import {
  GET as getNegotiation,
  POST as negotiateCompensation,
} from "../src/app/api/ideas/[id]/applications/[applicationId]/negotiate/route";
import {
  GET as getAppMessages,
  POST as sendAppMessage,
} from "../src/app/api/ideas/[id]/applications/[applicationId]/messages/route";

interface TestCaseResult {
  id: number;
  scenario: string;
  passed: boolean;
  message: string;
}

const results: TestCaseResult[] = [];

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

let currentUser: any = null;
(authModule as any).getCurrentUser = async () => currentUser;

async function runTests() {
  console.log("=== RUNNING CREATIVESPACE IDEA FEATURE TESTS ===\n");

  const runId = randomUUID().slice(0, 8);

  // Setup test users
  const ownerUser = await prisma.user.create({
    data: {
      email: `idea_owner_${runId}@creativespace.test`,
      username: `owner_${runId}`,
      displayName: `Idea Owner ${runId}`,
    },
  });

  const applicantUser = await prisma.user.create({
    data: {
      email: `idea_applicant_${runId}@creativespace.test`,
      username: `applicant_${runId}`,
      displayName: `Applicant User ${runId}`,
    },
  });

  const inviteeUser = await prisma.user.create({
    data: {
      email: `idea_invitee_${runId}@creativespace.test`,
      username: `invitee_${runId}`,
      displayName: `Invitee User ${runId}`,
    },
  });

  const bystanderUser = await prisma.user.create({
    data: {
      email: `idea_bystander_${runId}@creativespace.test`,
      username: `bystander_${runId}`,
      displayName: `Bystander User ${runId}`,
    },
  });

  let createdIdeaId = "";
  let role1Id = "";
  let role2Id = "";
  let applicationId = "";
  let invitationId = "";

  // -------------------------------------------------------------
  // Test 1: Create Idea as Draft
  // -------------------------------------------------------------
  try {
    currentUser = ownerUser;
    const req = new NextRequest("http://localhost:3000/api/ideas", {
      method: "POST",
      body: JSON.stringify({
        title: "Cyberpunk Narrative Audio Play",
        category: "Music & Audio",
        description: "A rich multi-voice audio drama exploring high-tech low-life in futuristic Kathmandu.",
        objectives: "Produce 3 pilot episodes with full Foley design and voice acting.",
        status: "Draft",
        roles: [
          {
            title: "Lead Sound Designer",
            description: "Handle synth design, ambient mixing, and spatial audio.",
            responsibilities: "Deliver 3 polished 20-minute mixes.",
            skills: ["Spatial Audio", "Reaper", "Foley"],
            quantityNeeded: 1,
            compensationType: "Fixed",
            compensationAmount: 35000,
            compensationCurrency: "NPR",
            compensationRateType: "PerPerson",
          },
          {
            title: "Voice Actor",
            description: "Perform principal characters.",
            responsibilities: "Voice 2 recurring characters across episodes.",
            skills: ["Voice Acting", "Dialogue"],
            quantityNeeded: 2,
            compensationType: "Negotiable",
            compensationAmount: 15000,
            compensationCurrency: "NPR",
            compensationRateType: "PerPerson",
          },
        ],
      }),
    });

    const res = await createIdea(req);
    const body = await res.json();

    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.status === "Draft", `Expected Draft, got ${body.data.status}`);
    assert(body.data.roles.length === 2, `Expected 2 roles, got ${body.data.roles.length}`);

    createdIdeaId = body.data.id;
    role1Id = body.data.roles[0].id;
    role2Id = body.data.roles[1].id;

    results.push({
      id: 1,
      scenario: "Create Idea in Draft status with defined roles and compensation",
      passed: true,
      message: `Created Idea ${createdIdeaId} with 2 roles`,
    });
  } catch (err: any) {
    results.push({
      id: 1,
      scenario: "Create Idea in Draft status",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 2: Draft privacy - Bystander cannot view Draft Idea
  // -------------------------------------------------------------
  try {
    currentUser = bystanderUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}`);
    const res = await getIdea(req, { params: Promise.resolve({ id: createdIdeaId }) });

    assert(res.status === 403, `Expected 403 Forbidden for Draft idea, got ${res.status}`);

    results.push({
      id: 2,
      scenario: "Draft Idea Privacy: non-owners cannot view Draft ideas",
      passed: true,
      message: "Successfully blocked bystander from viewing draft idea",
    });
  } catch (err: any) {
    results.push({
      id: 2,
      scenario: "Draft Idea Privacy",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 3: Public Discovery excludes Drafts
  // -------------------------------------------------------------
  try {
    currentUser = null; // Unauthenticated public discovery
    const req = new NextRequest("http://localhost:3000/api/ideas");
    const res = await listIdeas(req);
    const body = await res.json();

    const containsDraft = body.data.ideas.some((i: any) => i.id === createdIdeaId);
    assert(!containsDraft, "Public discovery must never return Draft ideas");

    results.push({
      id: 3,
      scenario: "Public Discovery Excludes Draft Ideas",
      passed: true,
      message: "Verified Draft ideas do not appear in public exploration",
    });
  } catch (err: any) {
    results.push({
      id: 3,
      scenario: "Public Discovery Excludes Draft Ideas",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 4: Publish Idea from Draft to Recruiting (IDEA-005)
  // -------------------------------------------------------------
  try {
    currentUser = ownerUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "Recruiting" }),
    });
    const res = await updateStatus(req, { params: Promise.resolve({ id: createdIdeaId }) });
    const body = await res.json();

    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.status === "Recruiting", `Expected Recruiting, got ${body.data.status}`);

    results.push({
      id: 4,
      scenario: "Publish Idea: Draft -> Recruiting status transition",
      passed: true,
      message: "Successfully published idea to Recruiting",
    });
  } catch (err: any) {
    results.push({
      id: 4,
      scenario: "Publish Idea to Recruiting",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 5: Published Idea appears in Public Discovery with Role & Compensation info
  // -------------------------------------------------------------
  try {
    currentUser = null;
    const req = new NextRequest("http://localhost:3000/api/ideas?status=Recruiting");
    const res = await listIdeas(req);
    const body = await res.json();

    const found = body.data.ideas.find((i: any) => i.id === createdIdeaId);
    assert(found, "Published idea must be discoverable in Recruiting feed");
    assert(found.roles.length === 2, "Roles must be present");
    assert(found.roles[0].compensationType === "Fixed", "Compensation info must be preserved");

    results.push({
      id: 5,
      scenario: "Discover Recruiting Ideas with Role & Compensation Metadata",
      passed: true,
      message: `Found idea ${createdIdeaId} in public feed`,
    });
  } catch (err: any) {
    results.push({
      id: 5,
      scenario: "Discover Recruiting Ideas",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 6: Creator submits Application with Alternative Compensation Proposal (IDEA-002, FIN-004)
  // -------------------------------------------------------------
  try {
    currentUser = applicantUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/applications`, {
      method: "POST",
      body: JSON.stringify({
        roleId: role1Id,
        message: "Hello! I have 4 years of audio drama mixing experience with spatial binaural setups.",
        proposedAmount: 40000,
        proposedExplanation: "Covers custom synthesis of futuristic synth soundscape libraries.",
      }),
    });

    const res = await submitApplication(req, { params: Promise.resolve({ id: createdIdeaId }) });
    const body = await res.json();

    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.status === "Pending", `Expected Pending status, got ${body.data.status}`);
    assert(body.data.proposedAmount === 40000, "Proposed amount must be recorded");

    applicationId = body.data.id;

    // Verify applicant is NOT yet a collaborator
    const participant = await prisma.ideaParticipant.findUnique({
      where: {
        ideaId_userId: {
          ideaId: createdIdeaId,
          userId: applicantUser.id,
        },
      },
    });
    assert(!participant, "Pending applicant must not be added to participants (IDEA-002)");

    results.push({
      id: 6,
      scenario: "Creator Application with Alternative Compensation Proposal (IDEA-002)",
      passed: true,
      message: "Application submitted as Pending with alternative price proposal",
    });
  } catch (err: any) {
    results.push({
      id: 6,
      scenario: "Creator Application Workflow",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 17: Private 1-on-1 Application Conversation Channel
  // -------------------------------------------------------------
  try {
    // 1. Applicant sends private message to owner
    currentUser = applicantUser;
    const msgReq = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/applications/${applicationId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content: "Hello! Looking forward to discussing the role details with you.",
        }),
      }
    );
    const msgRes = await sendAppMessage(msgReq, {
      params: Promise.resolve({ id: createdIdeaId, applicationId }),
    });
    assert(msgRes.status === 201, `Expected 201, got ${msgRes.status}`);

    // 2. Owner reads messages and replies
    currentUser = ownerUser;
    const getOwnerReq = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/applications/${applicationId}/messages`
    );
    const getOwnerRes = await getAppMessages(getOwnerReq, {
      params: Promise.resolve({ id: createdIdeaId, applicationId }),
    });
    const ownerBody = await getOwnerRes.json();
    assert(getOwnerRes.status === 200, `Expected 200, got ${getOwnerRes.status}`);
    assert(ownerBody.data.messages.length === 1, "Expected 1 message");

    // 3. Bystander is blocked (403)
    currentUser = bystanderUser;
    const byReq = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/applications/${applicationId}/messages`
    );
    const byRes = await getAppMessages(byReq, {
      params: Promise.resolve({ id: createdIdeaId, applicationId }),
    });
    assert(byRes.status === 403, `Expected 403 for bystander, got ${byRes.status}`);

    results.push({
      id: 17,
      scenario: "Private 1-on-1 Application Conversation Channel",
      passed: true,
      message: "Isolated messaging channel between owner and applicant verified",
    });
  } catch (err: any) {
    results.push({
      id: 17,
      scenario: "Private 1-on-1 Application Conversation Channel",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 18: Structured Compensation Negotiation (Situations A, B, C)
  // -------------------------------------------------------------
  try {
    // Situation C: Owner sends a counter-offer
    currentUser = ownerUser;
    const counterReq = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/applications/${applicationId}/negotiate`,
      {
        method: "POST",
        body: JSON.stringify({
          action: "counter",
          counterAmount: 35000,
          counterExplanation: "Can we agree on 35,000 NPR for this project scope?",
        }),
      }
    );
    const counterRes = await negotiateCompensation(counterReq, {
      params: Promise.resolve({ id: createdIdeaId, applicationId }),
    });
    const counterBody = await counterRes.json();
    assert(counterRes.status === 200, `Expected 200, got ${counterRes.status}`);
    assert(counterBody.data.application.negotiationStatus === "CounterOffered", "Expected CounterOffered status");

    // Applicant reviews proposal history
    currentUser = applicantUser;
    const negHistoryReq = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/applications/${applicationId}/negotiate`
    );
    const negHistoryRes = await getNegotiation(negHistoryReq, {
      params: Promise.resolve({ id: createdIdeaId, applicationId }),
    });
    const historyBody = await negHistoryRes.json();
    assert(historyBody.data.proposals.length === 2, "Expected 2 proposals in history (Situation B + C)");

    // Applicant accepts owner's counter-offer
    const acceptReq = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/applications/${applicationId}/negotiate`,
      {
        method: "POST",
        body: JSON.stringify({ action: "accept" }),
      }
    );
    const acceptRes = await negotiateCompensation(acceptReq, {
      params: Promise.resolve({ id: createdIdeaId, applicationId }),
    });
    const acceptBody = await acceptRes.json();
    assert(acceptRes.status === 200, `Expected 200, got ${acceptRes.status}`);
    assert(acceptBody.data.negotiationStatus === "Agreed", "Expected Agreed status");
    assert(acceptBody.data.agreedAmount === 35000, "Agreed amount must be 35000");

    results.push({
      id: 18,
      scenario: "Structured Compensation Negotiation (Situations A, B, C)",
      passed: true,
      message: "Complete counteroffer and agreement workflow with full history preserved",
    });
  } catch (err: any) {
    results.push({
      id: 18,
      scenario: "Structured Compensation Negotiation",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 7: Messaging Gating (IDEA-004) - Pending applicant blocked from Idea Group Chat
  // -------------------------------------------------------------
  try {
    currentUser = applicantUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/messages`);
    const res = await getMessages(req, { params: Promise.resolve({ id: createdIdeaId }) });

    assert(res.status === 403, `Expected 403 Forbidden for pending applicant, got ${res.status}`);

    results.push({
      id: 7,
      scenario: "Messaging Security (IDEA-004): Pending applicant cannot access group chat",
      passed: true,
      message: "Blocked pending applicant from conversation access",
    });
  } catch (err: any) {
    results.push({
      id: 7,
      scenario: "Messaging Security (IDEA-004)",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 8: Idea Owner sends Direct Invitation concurrently (IDEA-001)
  // -------------------------------------------------------------
  try {
    currentUser = ownerUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/invitations`, {
      method: "POST",
      body: JSON.stringify({
        roleId: role2Id,
        inviteeId: inviteeUser.id,
        message: "Hi! We love your vocal range and would love you to voice our protagonist.",
      }),
    });

    const res = await sendInvitation(req, { params: Promise.resolve({ id: createdIdeaId }) });
    const body = await res.json();

    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.status === "Pending", `Expected Pending, got ${body.data.status}`);

    invitationId = body.data.id;

    // Verify invitee is NOT yet a collaborator (IDEA-003)
    const participant = await prisma.ideaParticipant.findUnique({
      where: {
        ideaId_userId: {
          ideaId: createdIdeaId,
          userId: inviteeUser.id,
        },
      },
    });
    assert(!participant, "Pending invitee must not be added to participants (IDEA-003)");

    results.push({
      id: 8,
      scenario: "Owner Direct Invitation Workflow (IDEA-001, IDEA-003)",
      passed: true,
      message: "Direct invitation sent concurrently without applicant dependency",
    });
  } catch (err: any) {
    results.push({
      id: 8,
      scenario: "Owner Direct Invitation Workflow",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 9: Owner Accepts Application -> Creator becomes Participant (IDEA-002)
  // -------------------------------------------------------------
  try {
    currentUser = ownerUser;
    const req = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/applications/${applicationId}/decision`,
      {
        method: "POST",
        body: JSON.stringify({ action: "accept" }),
      }
    );

    const res = await decideApplication(req, {
      params: Promise.resolve({ id: createdIdeaId, applicationId }),
    });
    const body = await res.json();

    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.application.status === "Accepted", "Application status must be Accepted");
    assert(body.data.participant.status === "Active", "Participant must be Active");

    results.push({
      id: 9,
      scenario: "Owner Accepts Application (IDEA-002) -> User joins as Participant",
      passed: true,
      message: "Application accepted and participant roster updated",
    });
  } catch (err: any) {
    results.push({
      id: 9,
      scenario: "Owner Accepts Application",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 10: Invitee Accepts Invitation -> Creator becomes Participant (IDEA-003)
  // -------------------------------------------------------------
  try {
    currentUser = inviteeUser;
    const req = new NextRequest(
      `http://localhost:3000/api/ideas/${createdIdeaId}/invitations/${invitationId}/respond`,
      {
        method: "POST",
        body: JSON.stringify({ action: "accept" }),
      }
    );

    const res = await respondInvitation(req, {
      params: Promise.resolve({ id: createdIdeaId, invitationId }),
    });
    const body = await res.json();

    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.invitation.status === "Accepted", "Invitation must be Accepted");
    assert(body.data.participant.status === "Active", "Participant must be Active");

    results.push({
      id: 10,
      scenario: "Invitee Accepts Invitation (IDEA-003) -> Joins as Participant",
      passed: true,
      message: "Invitation accepted and participant created",
    });
  } catch (err: any) {
    results.push({
      id: 10,
      scenario: "Invitee Accepts Invitation",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 11: Group Chat Access Granted to Accepted Collaborators (IDEA-004)
  // -------------------------------------------------------------
  try {
    currentUser = applicantUser; // Now an accepted collaborator
    const sendReq = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/messages`, {
      method: "POST",
      body: JSON.stringify({
        content: "Excited to join the team! Setting up my microphone and spatial sound session.",
      }),
    });

    const sendRes = await sendMessage(sendReq, {
      params: Promise.resolve({ id: createdIdeaId }),
    });
    const sendBody = await sendRes.json();

    assert(sendRes.status === 201, `Expected 201, got ${sendRes.status}`);
    assert(sendBody.data.content.includes("Excited to join"), "Message content saved");

    // Bystander still blocked
    currentUser = bystanderUser;
    const getReq = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/messages`);
    const getRes = await getMessages(getReq, {
      params: Promise.resolve({ id: createdIdeaId }),
    });
    assert(getRes.status === 403, "Bystander must still be blocked");

    results.push({
      id: 11,
      scenario: "Group Chat Access (IDEA-004): Accepted Collaborators can post; Bystanders blocked",
      passed: true,
      message: "Verified messaging permissions for accepted collaborators",
    });
  } catch (err: any) {
    results.push({
      id: 11,
      scenario: "Group Chat Access",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 12: Lifecycle - Transition to InProgress, then Completed (IDEA-005)
  // -------------------------------------------------------------
  try {
    currentUser = ownerUser;
    // Recruiting -> InProgress
    let req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "InProgress" }),
    });
    let res = await updateStatus(req, { params: Promise.resolve({ id: createdIdeaId }) });
    let body = await res.json();
    assert(body.data.status === "InProgress", "Status must be InProgress");

    // InProgress -> Completed
    req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "Completed" }),
    });
    res = await updateStatus(req, { params: Promise.resolve({ id: createdIdeaId }) });
    body = await res.json();
    assert(body.data.status === "Completed", "Status must be Completed");

    results.push({
      id: 12,
      scenario: "Idea Lifecycle Transition: Recruiting -> InProgress -> Completed (IDEA-005)",
      passed: true,
      message: "Lifecycle updated successfully",
    });
  } catch (err: any) {
    results.push({
      id: 12,
      scenario: "Lifecycle Transition",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 13: Read-Only Messaging in Terminal Status (IDEA-004)
  // -------------------------------------------------------------
  try {
    currentUser = applicantUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content: "Can we still send messages?" }),
    });

    const res = await sendMessage(req, { params: Promise.resolve({ id: createdIdeaId }) });
    assert(res.status === 403, `Expected 403 Read-Only, got ${res.status}`);

    results.push({
      id: 13,
      scenario: "Read-Only Messaging: Completed Ideas block new messages",
      passed: true,
      message: "Messaging successfully made read-only when Completed",
    });
  } catch (err: any) {
    results.push({
      id: 13,
      scenario: "Read-Only Messaging",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 14: Reopen Completed Idea to InProgress (IDEA-006)
  // -------------------------------------------------------------
  try {
    currentUser = ownerUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "InProgress" }),
    });

    const res = await updateStatus(req, { params: Promise.resolve({ id: createdIdeaId }) });
    const body = await res.json();

    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.status === "InProgress", "Status must be InProgress after reopening");

    // Verify collaborators still retained (IDEA-006)
    const participants = await prisma.ideaParticipant.findMany({
      where: { ideaId: createdIdeaId, status: "Active" },
    });
    assert(participants.length === 2, `Expected 2 retained participants, got ${participants.length}`);

    // Verify messaging is active again (IDEA-006)
    currentUser = applicantUser;
    const msgReq = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content: "We are back in progress!" }),
    });
    const msgRes = await sendMessage(msgReq, { params: Promise.resolve({ id: createdIdeaId }) });
    assert(msgRes.status === 201, `Expected 201 after reopening, got ${msgRes.status}`);

    results.push({
      id: 14,
      scenario: "Reopening Completed Idea (IDEA-006): Becomes InProgress, restores messaging and membership",
      passed: true,
      message: "Reopened idea, preserved all collaborators and conversation",
    });
  } catch (err: any) {
    results.push({
      id: 14,
      scenario: "Reopening Completed Idea",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 15: Move InProgress back to Recruiting (IDEA-007)
  // -------------------------------------------------------------
  try {
    currentUser = ownerUser;
    const req = new NextRequest(`http://localhost:3000/api/ideas/${createdIdeaId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "Recruiting" }),
    });

    const res = await updateStatus(req, { params: Promise.resolve({ id: createdIdeaId }) });
    const body = await res.json();

    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.status === "Recruiting", "Status must be Recruiting");

    // Existing collaborators retain membership
    const participants = await prisma.ideaParticipant.findMany({
      where: { ideaId: createdIdeaId, status: "Active" },
    });
    assert(participants.length === 2, "Collaborators retained");

    results.push({
      id: 15,
      scenario: "Reopen Recruitment from InProgress (IDEA-007): Preserves collaborators and unlocks recruitment",
      passed: true,
      message: "Moved InProgress to Recruiting with existing membership intact",
    });
  } catch (err: any) {
    results.push({
      id: 15,
      scenario: "Reopen Recruitment (IDEA-007)",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Test 16: Independence between Ideas and Projects (IDEA-008)
  // -------------------------------------------------------------
  try {
    // Check that no Project was created for this Idea
    const projects = await prisma.project.findMany({
      where: { title: "Cyberpunk Narrative Audio Play" },
    });
    assert(projects.length === 0, "No Project must be automatically generated for an Idea (IDEA-008)");

    results.push({
      id: 16,
      scenario: "Idea & Project Independence (IDEA-008): Zero automatic project creation or data copying",
      passed: true,
      message: "Confirmed zero automatic project creation",
    });
  } catch (err: any) {
    results.push({
      id: 16,
      scenario: "Idea & Project Independence",
      passed: false,
      message: err.message,
    });
  }

  // -------------------------------------------------------------
  // Cleanup test data
  // -------------------------------------------------------------
  try {
    if (createdIdeaId) {
      await prisma.idea.delete({ where: { id: createdIdeaId } });
    }
    await prisma.user.deleteMany({
      where: {
        id: { in: [ownerUser.id, applicantUser.id, inviteeUser.id, bystanderUser.id] },
      },
    });
  } catch (cleanupErr) {
    console.error("Cleanup error:", cleanupErr);
  }

  // Print results table
  console.log("\n==================== TEST RESULTS ====================");
  let passedCount = 0;
  for (const r of results) {
    const symbol = r.passed ? "✔ PASS" : "✖ FAIL";
    console.log(`${symbol} [Test ${r.id}] ${r.scenario}: ${r.message}`);
    if (r.passed) passedCount++;
  }
  console.log(`\nTotal: ${passedCount}/${results.length} tests passed.`);

  if (passedCount !== results.length) {
    await prisma.$disconnect();
    process.exit(1);
  }
  await prisma.$disconnect();
  process.exit(0);
}

runTests().catch((e) => {
  console.error("Fatal test runner error:", e);
  process.exit(1);
});
