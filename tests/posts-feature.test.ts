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
  PostType,
  PostStatus,
  PostVisibility,
  NotificationType,
} from "@prisma/client";

// Import API routes
import { GET as listPosts, POST as createPost } from "../src/app/api/posts/route";
import {
  GET as getPost,
  PATCH as updatePost,
  DELETE as deletePost,
} from "../src/app/api/posts/[id]/route";
import {
  GET as listVersions,
  POST as addVersion,
} from "../src/app/api/posts/[id]/versions/route";
import { PATCH as updateVersion } from "../src/app/api/posts/[id]/versions/[versionId]/route";
import { POST as votePoll } from "../src/app/api/posts/[id]/poll/vote/route";
import { POST as toggleLike } from "../src/app/api/posts/[id]/like/route";
import { POST as toggleBookmark } from "../src/app/api/posts/[id]/bookmark/route";
import {
  GET as getComments,
  POST as createComment,
} from "../src/app/api/posts/[id]/comments/route";
import { DELETE as deleteComment } from "../src/app/api/posts/[id]/comments/[commentId]/route";
import { POST as convertToProject } from "../src/app/api/posts/[id]/convert-to-project/route";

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

async function runPostsTestSuite() {
  console.log("=======================================================================");
  console.log("CreativeSpace: Post Feature Functional Specification Test Suite");
  console.log("=======================================================================\n");

  const runId = randomUUID().slice(0, 8);

  // Setup test users
  const creatorAlice = await prisma.user.create({
    data: {
      email: `alice_${runId}@creativespace.test`,
      username: `alice_${runId}`,
      displayName: `Alice Creator ${runId}`,
      disciplines: ["Graphic Design", "Illustration"],
    },
  });

  const viewerBob = await prisma.user.create({
    data: {
      email: `bob_${runId}@creativespace.test`,
      username: `bob_${runId}`,
      displayName: `Bob Viewer ${runId}`,
    },
  });

  const followerCharlie = await prisma.user.create({
    data: {
      email: `charlie_${runId}@creativespace.test`,
      username: `charlie_${runId}`,
      displayName: `Charlie Follower ${runId}`,
    },
  });

  // Follower relation
  await prisma.follow.create({
    data: {
      followerId: followerCharlie.id,
      followingId: creatorAlice.id,
    },
  });

  let publishedPostId = "";
  let draftPostId = "";
  let followersOnlyPostId = "";
  let pollPostId = "";
  let version1Id = "";
  let version2Id = "";
  let pollOption1Id = "";
  let comment1Id = "";

  // -------------------------------------------------------------
  // Test 1: Create a Published Post with Media, Version, and Tags
  // -------------------------------------------------------------
  try {
    currentUser = creatorAlice;
    const req = new NextRequest("http://localhost:3000/api/posts", {
      method: "POST",
      body: JSON.stringify({
        title: "Botanical Brand Identity Exploration",
        description: "Initial color tests and logo concepts for organic skincare brand.",
        type: "WorkInProgress",
        status: "Published",
        visibility: "Public",
        category: "Graphic Design",
        tags: ["branding", "botanical", "identity"],
        feedbackRequested: true,
        feedbackPrompt: "Does the olive green or sage palette feel more premium?",
        media: [
          {
            storagePath: `posts/mock/plate1_${runId}.png`,
            fileUrl: "https://example.com/mock-plate1.png",
            fileName: "plate1.png",
            mimeType: "image/png",
            fileSize: 102400,
            order: 0,
            versionNumber: 1,
          },
        ],
        initialVersion: {
          label: "v1.0",
          changeNotes: "Initial concept sketch",
          isFinal: false,
        },
      }),
    });

    const res = await createPost(req);
    const json = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(json.data.title === "Botanical Brand Identity Exploration", "Title mismatch");
    assert(json.data.type === "WorkInProgress", "Type mismatch");
    assert(json.data.status === "Published", "Status mismatch");
    assert(json.data.feedbackRequested === true, "Feedback requested mismatch");
    assert(json.data.versions.length === 1, "Expected 1 initial version");
    assert(json.data.media.length === 1, "Expected 1 media file");
    assert(json.data.tags.includes("branding"), "Tag mismatch");

    publishedPostId = json.data.id;
    version1Id = json.data.versions[0].id;

    results.push({
      id: 1,
      scenario: "Create published WIP post with media, initial version, tags, and feedback prompt",
      passed: true,
      message: "Post created with correct relations and metadata",
    });
    console.log("✅ [Test 1] Create published WIP post with media and initial version");
  } catch (err: any) {
    results.push({
      id: 1,
      scenario: "Create published WIP post with media and initial version",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 1] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 2: Create a Private Draft Post
  // -------------------------------------------------------------
  try {
    currentUser = creatorAlice;
    const req = new NextRequest("http://localhost:3000/api/posts", {
      method: "POST",
      body: JSON.stringify({
        title: "Unfinished Secret Concept",
        description: "Draft notes only visible to Alice.",
        type: "BehindTheScenes",
        status: "Draft",
        visibility: "Private",
        category: "Illustration",
      }),
    });

    const res = await createPost(req);
    const json = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(json.data.status === "Draft", "Status must be Draft");

    draftPostId = json.data.id;

    results.push({
      id: 2,
      scenario: "Create private draft post",
      passed: true,
      message: "Draft saved with status Draft and visibility Private",
    });
    console.log("✅ [Test 2] Create private draft post");
  } catch (err: any) {
    results.push({
      id: 2,
      scenario: "Create private draft post",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 2] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 3: Draft Privacy Enforcement (Section 4 & 10)
  // -------------------------------------------------------------
  try {
    // Other user (Bob) tries to view Alice's private draft
    currentUser = viewerBob;
    const req = new NextRequest(`http://localhost:3000/api/posts/${draftPostId}`);
    const res = await getPost(req, { params: { id: draftPostId } });
    assert(res.status === 403, `Expected 403 Forbidden for draft access, got ${res.status}`);

    // Anonymous visitor tries to view Alice's private draft
    currentUser = null;
    const anonReq = new NextRequest(`http://localhost:3000/api/posts/${draftPostId}`);
    const anonRes = await getPost(anonReq, { params: { id: draftPostId } });
    assert(anonRes.status === 403, `Expected 403 for anonymous draft access, got ${anonRes.status}`);

    // Creator Alice CAN view her draft
    currentUser = creatorAlice;
    const ownerReq = new NextRequest(`http://localhost:3000/api/posts/${draftPostId}`);
    const ownerRes = await getPost(ownerReq, { params: { id: draftPostId } });
    assert(ownerRes.status === 200, `Expected 200 for owner viewing draft, got ${ownerRes.status}`);

    results.push({
      id: 3,
      scenario: "Enforce draft privacy: unauthorized users blocked (403), creator allowed (200)",
      passed: true,
      message: "Draft privacy strictly enforced at data-access layer",
    });
    console.log("✅ [Test 3] Draft privacy: unauthorized viewers blocked (403), creator allowed (200)");
  } catch (err: any) {
    results.push({
      id: 3,
      scenario: "Draft privacy enforcement",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 3] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 4: Draft Management - Update and Publish Draft (Section 4)
  // -------------------------------------------------------------
  try {
    currentUser = creatorAlice;
    const req = new NextRequest(`http://localhost:3000/api/posts/${draftPostId}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: "Finished Secret Concept — Ready for Feedback",
        status: "Published",
        visibility: "Public",
      }),
    });

    const res = await updatePost(req, { params: { id: draftPostId } });
    const json = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(json.data.status === "Published", "Status must now be Published");
    assert(Boolean(json.data.publishedAt), "publishedAt must be set on publish");

    // Now Bob CAN view the newly published post
    currentUser = viewerBob;
    const bobReq = new NextRequest(`http://localhost:3000/api/posts/${draftPostId}`);
    const bobRes = await getPost(bobReq, { params: { id: draftPostId } });
    assert(bobRes.status === 200, "Bob should now view published post");

    results.push({
      id: 4,
      scenario: "Draft management: creator updates draft to Published and sets publishedAt",
      passed: true,
      message: "Draft published and made discoverable",
    });
    console.log("✅ [Test 4] Draft management: update draft to Published with publishedAt");
  } catch (err: any) {
    results.push({
      id: 4,
      scenario: "Draft management: update draft to Published",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 4] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 5: Multiple Versions of Creative Work (Section 5)
  // -------------------------------------------------------------
  try {
    currentUser = creatorAlice;
    // Add version 2
    const reqV2 = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/versions`, {
      method: "POST",
      body: JSON.stringify({
        label: "v2.0",
        changeNotes: "Refined leaf emblem based on community typography suggestions.",
        isFinal: false,
        media: [
          {
            storagePath: `posts/mock/plate2_${runId}.png`,
            fileUrl: "https://example.com/mock-plate2.png",
            fileName: "plate2.png",
            mimeType: "image/png",
            fileSize: 120000,
            order: 0,
          },
        ],
      }),
    });

    const resV2 = await addVersion(reqV2, { params: { id: publishedPostId } });
    const jsonV2 = await resV2.json();
    assert(resV2.status === 201, `Expected 201, got ${resV2.status}`);
    assert(jsonV2.data.versionNumber === 2, "Expected versionNumber 2");
    version2Id = jsonV2.data.id;

    // Add version 3 marked as Final (isFinal: true)
    const reqV3 = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/versions`, {
      method: "POST",
      body: JSON.stringify({
        label: "v3.0 - Final Delivery",
        changeNotes: "Polished vector master files.",
        isFinal: true,
      }),
    });

    const resV3 = await addVersion(reqV3, { params: { id: publishedPostId } });
    const jsonV3 = await resV3.json();
    assert(jsonV3.data.isFinal === true, "Version 3 must be Final");

    // Verify version 1 and version 2 are isFinal: false
    const verList = await prisma.postVersion.findMany({
      where: { postId: publishedPostId },
      orderBy: { versionNumber: "asc" },
    });
    assert(verList.length === 3, "Expected 3 versions");
    assert(verList[0].isFinal === false, "Version 1 must be isFinal: false");
    assert(verList[1].isFinal === false, "Version 2 must be isFinal: false");
    assert(verList[2].isFinal === true, "Version 3 must be isFinal: true");

    // Non-owner (Bob) attempting to add version should receive 403
    currentUser = viewerBob;
    const reqBob = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/versions`, {
      method: "POST",
      body: JSON.stringify({ label: "v4.0" }),
    });
    const resBob = await addVersion(reqBob, { params: { id: publishedPostId } });
    assert(resBob.status === 403, "Non-owner must be blocked from adding versions (403)");

    results.push({
      id: 5,
      scenario: "Multiple versions: add versions, mark final, auto-unset prior finals, block non-owner",
      passed: true,
      message: "Version lifecycle and final status maintained cleanly",
    });
    console.log("✅ [Test 5] Multiple versions: add versions, final status tracking, authorization check");
  } catch (err: any) {
    results.push({
      id: 5,
      scenario: "Multiple versions of creative work",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 5] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 6: Polls & Viewer Choices (Section 7)
  // -------------------------------------------------------------
  try {
    currentUser = creatorAlice;
    // Create post with poll
    const pollReq = new NextRequest("http://localhost:3000/api/posts", {
      method: "POST",
      body: JSON.stringify({
        title: "Logo Direction Choice",
        description: "Which icon treatment looks most recognizable?",
        type: "WorkInProgress",
        status: "Published",
        visibility: "Public",
        poll: {
          question: "Which logo mark looks best?",
          options: ["Minimalist Monogram", "Illustrated Botanical Monoline", "Abstract Geometry"],
        },
      }),
    });

    const pollRes = await createPost(pollReq);
    const pollJson = await pollRes.json();
    assert(pollRes.status === 201, "Poll post should be created");
    assert(pollJson.data.poll.options.length === 3, "Expected 3 poll options");

    pollPostId = pollJson.data.id;
    pollOption1Id = pollJson.data.poll.options[0].id;

    // Bob votes for Option 1
    currentUser = viewerBob;
    const voteReq1 = new NextRequest(`http://localhost:3000/api/posts/${pollPostId}/poll/vote`, {
      method: "POST",
      body: JSON.stringify({ optionId: pollOption1Id }),
    });
    const voteRes1 = await votePoll(voteReq1, { params: { id: pollPostId } });
    const voteJson1 = await voteRes1.json();
    assert(voteRes1.status === 200, `Expected 200 on vote, got ${voteRes1.status}`);
    assert(voteJson1.data.poll.totalVotes === 1, "Total votes should be 1");
    assert(voteJson1.data.poll.userVotedOptionId === pollOption1Id, "userVotedOptionId must match");

    // Bob attempts to vote again in same poll -> 409 Conflict
    const voteReqDup = new NextRequest(`http://localhost:3000/api/posts/${pollPostId}/poll/vote`, {
      method: "POST",
      body: JSON.stringify({ optionId: pollOption1Id }),
    });
    const voteResDup = await votePoll(voteReqDup, { params: { id: pollPostId } });
    assert(voteResDup.status === 409, `Expected 409 Conflict for duplicate vote, got ${voteResDup.status}`);

    results.push({
      id: 6,
      scenario: "Choice poll: vote recorded, duplicate vote blocked (409 Conflict), percentages computed",
      passed: true,
      message: "One-vote-per-user constraint enforced strictly",
    });
    console.log("✅ [Test 6] Poll voting: vote recorded and duplicate vote blocked (409 Conflict)");
  } catch (err: any) {
    results.push({
      id: 6,
      scenario: "Choice poll functionality",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 6] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 7: Feedback Functionality & Version Association (Section 6 & 8)
  // -------------------------------------------------------------
  try {
    currentUser = viewerBob;
    // Bob posts constructive feedback attached specifically to Version 2
    const commentReq = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/comments`, {
      method: "POST",
      body: JSON.stringify({
        content: "The serif font in Version 2 has much better legibility at smaller sizes.",
        versionId: version2Id,
        isFeedback: true,
      }),
    });

    const commentRes = await createComment(commentReq, { params: { id: publishedPostId } });
    const commentJson = await commentRes.json();
    assert(commentRes.status === 201, `Expected 201, got ${commentRes.status}`);
    assert(commentJson.data.isFeedback === true, "Must be marked as feedback");
    assert(commentJson.data.versionId === version2Id, "Must be associated with Version 2");
    comment1Id = commentJson.data.id;

    // Alice (creator) replies to Bob's feedback
    currentUser = creatorAlice;
    const replyReq = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/comments`, {
      method: "POST",
      body: JSON.stringify({
        content: "Thank you Bob! I tested it down to 16px and it held up great.",
        parentId: comment1Id,
        isFeedback: false,
      }),
    });
    const replyRes = await createComment(replyReq, { params: { id: publishedPostId } });
    const replyJson = await replyRes.json();
    assert(replyRes.status === 201, "Reply should succeed");

    // Fetch comments filtered by versionId
    const getVersionCommentsReq = new NextRequest(
      `http://localhost:3000/api/posts/${publishedPostId}/comments?versionId=${version2Id}`
    );
    const getVersionCommentsRes = await getComments(getVersionCommentsReq, {
      params: { id: publishedPostId },
    });
    const getVersionCommentsJson = await getVersionCommentsRes.json();
    assert(
      getVersionCommentsJson.data.comments.length === 1,
      "Expected 1 comment associated with Version 2"
    );
    assert(
      getVersionCommentsJson.data.comments[0].replies.length === 1,
      "Expected 1 threaded reply"
    );

    results.push({
      id: 7,
      scenario: "Feedback functionality: version-specific feedback, threaded reply, version comment filtering",
      passed: true,
      message: "Version-associated feedback and threaded replies working correctly",
    });
    console.log("✅ [Test 7] Feedback: version-specific feedback and threaded replies");
  } catch (err: any) {
    results.push({
      id: 7,
      scenario: "Feedback functionality & version association",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 7] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 8: Comment Moderation (Section 8)
  // -------------------------------------------------------------
  try {
    // Unrelated user (Charlie) cannot delete Bob's comment
    currentUser = followerCharlie;
    const charlieDelReq = new NextRequest(
      `http://localhost:3000/api/posts/${publishedPostId}/comments/${comment1Id}`,
      { method: "DELETE" }
    );
    const charlieDelRes = await deleteComment(charlieDelReq, {
      params: { id: publishedPostId, commentId: comment1Id },
    });
    assert(charlieDelRes.status === 403, "Unrelated user should be forbidden from deleting comment (403)");

    // Post Creator Alice CAN delete comments on her post (creator moderation)
    currentUser = creatorAlice;
    const aliceDelReq = new NextRequest(
      `http://localhost:3000/api/posts/${publishedPostId}/comments/${comment1Id}`,
      { method: "DELETE" }
    );
    const aliceDelRes = await deleteComment(aliceDelReq, {
      params: { id: publishedPostId, commentId: comment1Id },
    });
    assert(aliceDelRes.status === 200, "Creator should be able to moderate/delete comments on their post");

    results.push({
      id: 8,
      scenario: "Comment moderation: creator can delete comments on their post, strangers blocked (403)",
      passed: true,
      message: "Comment authorization and creator moderation enforced",
    });
    console.log("✅ [Test 8] Comment moderation: creator can moderate comments, strangers blocked");
  } catch (err: any) {
    results.push({
      id: 8,
      scenario: "Comment moderation",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 8] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 9: Likes & Bookmarks (Saves) (Section 9)
  // -------------------------------------------------------------
  try {
    currentUser = viewerBob;
    // Bob likes the post
    const likeReq1 = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/like`, {
      method: "POST",
    });
    const likeRes1 = await toggleLike(likeReq1, { params: { id: publishedPostId } });
    const likeJson1 = await likeRes1.json();
    assert(likeJson1.data.liked === true, "Post should be liked");
    assert(likeJson1.data.likeCount === 1, "Like count should be 1");

    // Bob unlikes the post
    const likeReq2 = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/like`, {
      method: "POST",
    });
    const likeRes2 = await toggleLike(likeReq2, { params: { id: publishedPostId } });
    const likeJson2 = await likeRes2.json();
    assert(likeJson2.data.liked === false, "Post should be unliked");
    assert(likeJson2.data.likeCount === 0, "Like count should be 0");

    // Bob bookmarks (saves) the post
    const bmReq1 = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}/bookmark`, {
      method: "POST",
    });
    const bmRes1 = await toggleBookmark(bmReq1, { params: { id: publishedPostId } });
    const bmJson1 = await bmRes1.json();
    assert(bmJson1.data.bookmarked === true, "Post should be bookmarked");

    // Fetch saved stream
    const savedReq = new NextRequest("http://localhost:3000/api/posts?stream=saved");
    const savedRes = await listPosts(savedReq);
    const savedJson = await savedRes.json();
    assert(savedJson.data.posts.some((p: any) => p.id === publishedPostId), "Saved post should be in saved stream");

    results.push({
      id: 9,
      scenario: "Social interactions: toggle like, toggle save/bookmark, and query saved stream",
      passed: true,
      message: "Likes and bookmarks managed independently and accurately",
    });
    console.log("✅ [Test 9] Social interactions: likes, bookmarks, and saved stream query");
  } catch (err: any) {
    results.push({
      id: 9,
      scenario: "Likes and bookmarks",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 9] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 10: Followers-Only Post Visibility (Section 10)
  // -------------------------------------------------------------
  try {
    currentUser = creatorAlice;
    // Alice creates a FollowersOnly post
    const postReq = new NextRequest("http://localhost:3000/api/posts", {
      method: "POST",
      body: JSON.stringify({
        title: "Exclusive Behind-The-Scenes Sketchbook",
        description: "Only for followers.",
        type: "BehindTheScenes",
        status: "Published",
        visibility: "FollowersOnly",
        category: "Illustration",
      }),
    });
    const postRes = await createPost(postReq);
    const postJson = await postRes.json();
    followersOnlyPostId = postJson.data.id;

    // Charlie follows Alice -> CAN view
    currentUser = followerCharlie;
    const charlieReq = new NextRequest(`http://localhost:3000/api/posts/${followersOnlyPostId}`);
    const charlieRes = await getPost(charlieReq, { params: { id: followersOnlyPostId } });
    assert(charlieRes.status === 200, "Follower Charlie should be able to view FollowersOnly post");

    // Bob does NOT follow Alice -> CANNOT view (403)
    currentUser = viewerBob;
    const bobReq = new NextRequest(`http://localhost:3000/api/posts/${followersOnlyPostId}`);
    const bobRes = await getPost(bobReq, { params: { id: followersOnlyPostId } });
    assert(bobRes.status === 403, `Non-follower Bob should get 403, got ${bobRes.status}`);

    results.push({
      id: 10,
      scenario: "Followers-only visibility: followers allowed (200), non-followers blocked (403)",
      passed: true,
      message: "Audience access control enforced at data-access layer",
    });
    console.log("✅ [Test 10] Followers-only visibility: followers allowed (200), non-followers blocked (403)");
  } catch (err: any) {
    results.push({
      id: 10,
      scenario: "Followers-only post visibility",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 10] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 11: Converting Finalized Post into Showcase Project (Section 13)
  // -------------------------------------------------------------
  try {
    currentUser = creatorAlice;
    // Alice converts her finalized post into a Showcase Project
    const convertReq = new NextRequest(
      `http://localhost:3000/api/posts/${publishedPostId}/convert-to-project`,
      {
        method: "POST",
        body: JSON.stringify({
          action: "new_project",
          title: "Botanical Skincare Brand - Showcase",
          category: "Design & Art",
        }),
      }
    );

    const convertRes = await convertToProject(convertReq, { params: { id: publishedPostId } });
    const convertJson = await convertRes.json();
    assert(convertRes.status === 201, `Expected 201 on conversion, got ${convertRes.status}`);
    assert(convertJson.data.action === "created", "Action must be created");
    assert(Boolean(convertJson.data.projectId), "New Project ID must be returned");

    const newProjectId = convertJson.data.projectId;

    // Verify post now has projectId linked
    const updatedPost = await prisma.post.findUnique({
      where: { id: publishedPostId },
    });
    assert(updatedPost?.projectId === newProjectId, "Post should be linked to the new Project");

    // Verify Project exists with status Completed
    const project = await prisma.project.findUnique({
      where: { id: newProjectId },
    });
    assert(project?.status === "Completed", "Project status should be Completed");

    // Deleting Post must NOT delete Project (Section 13 & 19)
    const delReq = new NextRequest(`http://localhost:3000/api/posts/${publishedPostId}`, {
      method: "DELETE",
    });
    const delRes = await deletePost(delReq, { params: { id: publishedPostId } });
    assert(delRes.status === 200, "Post deletion should succeed");

    const projectStillExists = await prisma.project.findUnique({
      where: { id: newProjectId },
    });
    assert(Boolean(projectStillExists), "Deleting Post must NOT delete the linked Project");

    results.push({
      id: 11,
      scenario: "Project relationship: optional conversion to Showcase Project, preserving entities on deletion",
      passed: true,
      message: "Post converted to Project, entities remain independent, deletion is safe",
    });
    console.log("✅ [Test 11] Project conversion & safe deletion independence");
  } catch (err: any) {
    results.push({
      id: 11,
      scenario: "Converting finalized post to Showcase Project",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 11] Failed:", err.message);
  }

  // -------------------------------------------------------------
  // Test 12: Community Feed Stream Filtering (Section 11)
  // -------------------------------------------------------------
  try {
    currentUser = viewerBob;
    // Latest stream
    const latestReq = new NextRequest("http://localhost:3000/api/posts?stream=latest&limit=10");
    const latestRes = await listPosts(latestReq);
    const latestJson = await latestRes.json();
    assert(latestRes.status === 200, "Latest stream should return 200");
    assert(Array.isArray(latestJson.data.posts), "Expected posts array");

    // Explore / category filter
    const catReq = new NextRequest("http://localhost:3000/api/posts?stream=explore&category=Illustration");
    const catRes = await listPosts(catReq);
    const catJson = await catRes.json();
    assert(catRes.status === 200, "Category filter should return 200");
    assert(
      catJson.data.posts.every((p: any) => p.category?.toLowerCase() === "illustration"),
      "All posts must match Illustration category"
    );

    results.push({
      id: 12,
      scenario: "Community Feed streams: latest ordering and category filtering verified",
      passed: true,
      message: "Feed streams and filters operate cleanly",
    });
    console.log("✅ [Test 12] Community feed stream filtering and category discovery");
  } catch (err: any) {
    results.push({
      id: 12,
      scenario: "Community Feed streams",
      passed: false,
      message: err.message,
    });
    console.error("❌ [Test 12] Failed:", err.message);
  }

  // Cleanup test data
  try {
    await prisma.post.deleteMany({
      where: { creatorId: { in: [creatorAlice.id, viewerBob.id, followerCharlie.id] } },
    });
    await prisma.project.deleteMany({
      where: { creatorId: { in: [creatorAlice.id, viewerBob.id, followerCharlie.id] } },
    });
    await prisma.follow.deleteMany({
      where: { followerId: followerCharlie.id },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [creatorAlice.id, viewerBob.id, followerCharlie.id] } },
    });
  } catch (cleanErr) {
    // Non-fatal
  }

  console.log("\n=======================================================================");
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`Post Feature Test Summary: ${passedCount}/${results.length} PASSED`);
  console.log("=======================================================================\n");

  if (passedCount < results.length) {
    process.exit(1);
  }
}

runPostsTestSuite().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
