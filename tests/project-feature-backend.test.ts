// Register path alias for '@/...' imports in ts-node
import Module from "module";
import path from "path";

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
  CollaboratorRole,
  ConnectionStatus,
  ProjectStatus,
  UserRole,
  VersionStatus,
  Visibility,
} from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import * as authModule from "../src/lib/auth";
import { storageService } from "../src/lib/storage";
import { POST as createProject, GET as listProjects } from "../src/app/api/projects/route";
import {
  GET as getProject,
  PATCH as patchProject,
  DELETE as deleteProject,
} from "../src/app/api/projects/[id]/route";
import { GET as getPublicPortfolio } from "../src/app/api/portfolio/[username]/route";

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

function makeReq(method: string, url = "http://localhost:3000/api/projects", body?: any): NextRequest {
  const init: any = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }
  return new NextRequest(url, init);
}

const CREATOR_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const COVER_ASSET_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const GALLERY_IMAGE_ASSET_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const GALLERY_DOC_ASSET_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DRAFT_WORKSPACE_ASSET_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const OTHER_PROJECT_ASSET_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

async function runSuite() {
  console.log("=========================================================================");
  console.log("CreativeSpace Project Feature Backend Test Suite (Mocked DB & Storage)");
  console.log("=========================================================================\n");

  const projectsStore = new Map<string, any>();
  const assetsStore = new Map<string, any>();
  const versionsStore = new Map<string, any>();
  const deletedStoragePaths: string[] = [];
  let seq = 1;
  let activeAuthUser: any = {
    id: CREATOR_ID,
    username: "creator_studio",
    displayName: "Creator Studio",
    role: UserRole.USER,
    isAdmin: false,
    emailVerified: new Date(),
    suspendedAt: null,
  };

  // Seed Storage mock
  (storageService as any).tryGetSignedDownloadUrl = async (storagePath: string) =>
    `https://signed.supabase.local/${encodeURIComponent(storagePath)}?token=test`;
  (storageService as any).deleteObject = async (p: string) => {
    deletedStoragePaths.push(p);
  };

  // Auth mock
  (authModule as any).getCurrentUser = async () => activeAuthUser;

  const creatorUser = {
    id: CREATOR_ID,
    username: "creator_studio",
    displayName: "Creator Studio",
    avatarUrl: null,
    bio: "Multidisciplinary creator",
    disciplines: ["Video", "Design", "Music & Audio"],
    socialLinks: {},
    socialPrivacy: {},
    role: UserRole.USER,
    isAdmin: false,
    emailVerified: new Date(),
    suspendedAt: null,
    createdAt: new Date("2025-01-01T00:00:00Z"),
  };

  const makeMockTx = () => ({
    $executeRaw: async () => 1,
    project: {
      create: async ({ data }: any) => {
        const id = `99999999-9999-4999-8999-${String(seq++).padStart(12, "0")}`;
        const row = {
          id,
          creatorId: data.creatorId,
          title: data.title,
          description: data.description ?? null,
          category: data.category,
          status: data.status,
          visibility: data.visibility,
          metadata: data.metadata ?? {},
          createdAt: new Date(),
          updatedAt: new Date(),
          creator: {
            id: creatorUser.id,
            username: creatorUser.username,
            displayName: creatorUser.displayName,
            avatarUrl: creatorUser.avatarUrl,
          },
          collaborators: (data.collaborators?.create ? [data.collaborators.create] : []).map((c: any) => ({
            id: `collab-${seq++}`,
            userId: c.userId,
            role: c.role,
            acceptedAt: c.acceptedAt ?? new Date(),
            status: c.status ?? "Accepted",
            user: creatorUser,
          })),
          projectTags: [],
          _count: { assets: 0, versions: 0, comments: 0, likes: 0 },
        };
        projectsStore.set(id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = projectsStore.get(where.id);
        if (!existing) throw new Error("Project missing");
        const cleanData: Record<string, any> = {};
        for (const [k, v] of Object.entries(data || {})) {
          if (v !== undefined) cleanData[k] = v;
        }
        const updated = {
          ...existing,
          ...cleanData,
          updatedAt: new Date(),
        };
        projectsStore.set(where.id, updated);
        return updated;
      },
      findUnique: async ({ where }: any) => projectsStore.get(where.id) ?? null,
      delete: async ({ where }: any) => {
        const p = projectsStore.get(where.id);
        projectsStore.delete(where.id);
        return p;
      },
    },
    comment: {
      deleteMany: async () => ({ count: 0 }),
    },
    projectCollaborator: {
      create: async ({ data }: any) => {
        const existing = projectsStore.get(data.projectId);
        const collab = {
          id: `collab-${seq++}`,
          ...data,
          user: creatorUser,
        };
        if (existing) {
          existing.collaborators = [...(existing.collaborators || []), collab];
        }
        return collab;
      },
    },
    projectTag: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async () => ({ count: 0 }),
    },
    tag: {
      upsert: async ({ create }: any) => ({ id: `tag-${create.slug}`, ...create }),
    },
    asset: {
      findMany: async ({ where }: any) => {
        const ids: string[] | undefined = where?.id?.in;
        const projId = where?.projectId;
        return Array.from(assetsStore.values()).filter((a) => {
          if (ids && !ids.includes(a.id)) return false;
          if (projId && a.projectId !== projId) return false;
          return true;
        });
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, a] of Array.from(assetsStore.entries())) {
          if (where?.id?.in && !where.id.in.includes(id)) continue;
          if (where?.projectId && a.projectId !== where.projectId) continue;
          if (where?.versionId === null && a.versionId !== null) continue;
          assetsStore.set(id, { ...a, ...data });
          count++;
        }
        return { count };
      },
    },
    version: {
      findFirst: async ({ where }: any) => {
        const matches = Array.from(versionsStore.values())
          .filter((v) => v.projectId === where.projectId)
          .sort((a, b) => b.versionNumber - a.versionNumber);
        return matches[0] || null;
      },
      create: async ({ data }: any) => {
        const v = {
          id: `ver-${seq++}`,
          ...data,
          createdAt: new Date(),
        };
        versionsStore.set(v.id, v);
        return v;
      },
    },
    activity: {
      create: async ({ data }: any) => data,
    },
  });

  (prisma as any).$transaction = async (cb: any) => cb(makeMockTx());
  (prisma.user as any).findUnique = async ({ where }: any) => {
    if (where.id === CREATOR_ID || where.username === "creator_studio") return creatorUser;
    return null;
  };
  (prisma.portfolio as any).findUnique = async () => null;
  (prisma.connection as any).findUnique = async () => null;
  (prisma.project as any).findUnique = async ({ where }: any) => {
    const p = projectsStore.get(where.id);
    if (!p) return null;
    const pAssets = Array.from(assetsStore.values())
      .filter((a) => a.projectId === p.id)
      .map((a) => ({
        ...a,
        version: a.versionId ? versionsStore.get(a.versionId) || null : null,
      }));
    const pVersions = Array.from(versionsStore.values()).filter((v) => v.projectId === p.id);
    return { ...p, assets: pAssets, versions: pVersions };
  };
  (prisma.project as any).findMany = async ({ where }: any) => {
    return Array.from(projectsStore.values())
      .filter((p) => {
        if (where?.creatorId && p.creatorId !== where.creatorId) return false;
        if (where?.visibility && p.visibility !== where.visibility) return false;
        return true;
      })
      .map((p) => {
        const pAssets = Array.from(assetsStore.values())
          .filter((a) => a.projectId === p.id)
          .map((a) => ({
            ...a,
            version: a.versionId ? versionsStore.get(a.versionId) || null : null,
          }));
        const pVersions = Array.from(versionsStore.values()).filter(
          (v) => v.projectId === p.id && (!where?.visibility || v.status === VersionStatus.Approved || v.status === VersionStatus.Final)
        );
        return {
          ...p,
          assets: pAssets,
          versions: pVersions,
          projectTags: p.projectTags || [],
          collaborators: p.collaborators || [],
          portfolioProjects: [],
          likes: [],
          _count: { assets: pAssets.length, versions: pVersions.length, comments: 0, likes: 0 },
        };
      });
  };
  (prisma.project as any).count = async () => projectsStore.size;
  (prisma.project as any).delete = async ({ where }: any) => {
    const p = projectsStore.get(where.id);
    projectsStore.delete(where.id);
    return p;
  };
  (prisma.asset as any).findMany = async ({ where }: any) => {
    return Array.from(assetsStore.values()).filter((a) => {
      if (where?.projectId && a.projectId !== where.projectId) return false;
      return true;
    });
  };
  (prisma.projectCollaborator as any).findUnique = async ({ where }: any) => {
    const projId = where?.projectId_userId?.projectId;
    const uid = where?.projectId_userId?.userId;
    const p = projectsStore.get(projId);
    if (!p) return null;
    if (p.creatorId === uid) {
      return { projectId: projId, userId: uid, role: CollaboratorRole.Owner, acceptedAt: new Date() };
    }
    return null;
  };
  (prisma.post as any).findMany = async () => [];
  (prisma.projectCollaborator as any).findMany = async () => [];
  (prisma.projectCollaborator as any).count = async () => 0;

  // Test 1: Draft vs Published separation from Progress status
  const inProgressPublishedRes = await createProject(
    makeReq("POST", "http://localhost:3000/api/projects", {
      title: "WIP Public Showcase",
      category: "Video",
      status: ProjectStatus.InProgress,
      isPublished: true,
      youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
      skills: ["Direction", "Cinematography"],
      tools: ["Premiere Pro", "DaVinci Resolve"],
      externalUrl: "https://preview.example.vercel.app",
      externalUrlLabel: "Visit Live Project",
      contributors: [
        { name: "Mira Sol", role: "Sound Designer", url: "https://mira.example.com", urlLabel: "Portfolio" },
      ],
    })
  );
  assert(inProgressPublishedRes.status === 201, `Expected 201, got ${inProgressPublishedRes.status}`);
  const pubJson = await inProgressPublishedRes.json();
  assert(pubJson.data.status === "InProgress", "Progress status must stay InProgress when published");
  assert(pubJson.data.visibility === "Public", "Published project must have Public visibility");
  assert(pubJson.data.metadata.isPublished === true, "isPublished metadata must be true");
  assert(pubJson.data.metadata.youtubeVideoId === "dQw4w9WgXcQ", "YouTube video ID must be extracted");
  assert(
    pubJson.data.metadata.coverUrl === "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    "YouTube thumbnail fallback should become coverUrl when no custom cover uploaded"
  );
  console.log("✅ [Test 1] Published InProgress project + YouTube ID/thumbnail fallback + structured details");

  // Test 2: Completed Draft must stay Private & excluded from Public Portfolio
  const completedDraftRes = await createProject(
    makeReq("POST", "http://localhost:3000/api/projects", {
      title: "Completed Private Draft",
      category: "Music & Audio",
      status: ProjectStatus.Completed,
      isPublished: false,
      publicationStatus: "Draft",
      soundCloudUrl: "https://soundcloud.com/creator/midnight-echo",
    })
  );
  assert(completedDraftRes.status === 201, `Expected 201, got ${completedDraftRes.status}`);
  const draftJson = await completedDraftRes.json();
  const draftId = draftJson.data.id;
  assert(draftJson.data.status === "Completed", "Draft progress status must stay Completed");
  assert(draftJson.data.visibility === "Private", "Draft must enforce Private visibility");
  assert(draftJson.data.metadata.publicationStatus === "Draft", "Draft publicationStatus must be Draft");
  console.log("✅ [Test 2] Completed Draft project keeps Progress=Completed while remaining Private");

  // Test 3: Validation rejects inline base64 data URIs & unsafe URLs & invalid SoundCloud
  const badDataUriRes = await createProject(
    makeReq("POST", "http://localhost:3000/api/projects", {
      title: "Base64 Abuse",
      category: "Design",
      coverUrl: "data:image/png;base64,iVBORw0KGgo=",
    })
  );
  assert(badDataUriRes.status === 422, `Expected 422 for data URI cover, got ${badDataUriRes.status}`);

  const badScRes = await createProject(
    makeReq("POST", "http://localhost:3000/api/projects", {
      title: "Bad SoundCloud",
      category: "Music",
      soundCloudUrl: "https://evil.example.com/not-soundcloud",
    })
  );
  assert(badScRes.status === 422, `Expected 422 for invalid SoundCloud URL, got ${badScRes.status}`);

  const badExtUrlRes = await createProject(
    makeReq("POST", "http://localhost:3000/api/projects", {
      title: "Unsafe Link",
      category: "Web",
      externalUrl: "javascript:alert(1)",
    })
  );
  assert(badExtUrlRes.status === 422, `Expected 422 for javascript: externalUrl, got ${badExtUrlRes.status}`);
  console.log("✅ [Test 3] Inline base64 data URIs, non-SoundCloud URLs, and javascript: links rejected (422)");

  // Test 4: Supabase Storage assets linked on Publish -> promoted to Approved, custom cover takes priority over YouTube thumb,Draft/Rejected isolated, storagePath never leaked
  assetsStore.set(COVER_ASSET_ID, {
    id: COVER_ASSET_ID,
    projectId: pubJson.data.id,
    uploaderId: CREATOR_ID,
    fileName: "custom-cover.webp",
    fileSize: 204800,
    mimeType: "image/webp",
    storagePath: `projects/${pubJson.data.id}/custom-cover.webp`,
    thumbnailPath: null,
    versionId: null,
    createdAt: new Date(),
  });
  assetsStore.set(GALLERY_IMAGE_ASSET_ID, {
    id: GALLERY_IMAGE_ASSET_ID,
    projectId: pubJson.data.id,
    uploaderId: CREATOR_ID,
    fileName: "frame-01.png",
    fileSize: 512000,
    mimeType: "image/png",
    storagePath: `projects/${pubJson.data.id}/frame-01.png`,
    thumbnailPath: null,
    versionId: null,
    createdAt: new Date(),
  });
  assetsStore.set(GALLERY_DOC_ASSET_ID, {
    id: GALLERY_DOC_ASSET_ID,
    projectId: pubJson.data.id,
    uploaderId: CREATOR_ID,
    fileName: "director-notes.docx",
    fileSize: 40960,
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    storagePath: `projects/${pubJson.data.id}/director-notes.docx`,
    thumbnailPath: null,
    versionId: null,
    createdAt: new Date(),
  });
  assetsStore.set(DRAFT_WORKSPACE_ASSET_ID, {
    id: DRAFT_WORKSPACE_ASSET_ID,
    projectId: pubJson.data.id,
    uploaderId: CREATOR_ID,
    fileName: "internal-secret-sketch.png",
    fileSize: 102400,
    mimeType: "image/png",
    storagePath: `projects/${pubJson.data.id}/internal-secret-sketch.png`,
    thumbnailPath: null,
    versionId: null, // unversioned and NOT in showcase metadata
    createdAt: new Date(),
  });
  assetsStore.set(OTHER_PROJECT_ASSET_ID, {
    id: OTHER_PROJECT_ASSET_ID,
    projectId: draftId,
    uploaderId: CREATOR_ID,
    fileName: "other.png",
    fileSize: 1000,
    mimeType: "image/png",
    storagePath: `projects/${draftId}/other.png`,
    thumbnailPath: null,
    versionId: null,
    createdAt: new Date(),
  });

  // Cross-project assetId injection must fail with 403
  const crossProjectPatch = await patchProject(
    makeReq("PATCH", `http://localhost:3000/api/projects/${pubJson.data.id}`, {
      coverAssetId: OTHER_PROJECT_ASSET_ID,
    }),
    { params: { id: pubJson.data.id } }
  );
  assert(crossProjectPatch.status === 403, `Expected 403 for cross-project assetId, got ${crossProjectPatch.status}`);

  // Valid update: custom coverAssetId + reordered gallery (docx first, png second, youtube third)
  const validPatch = await patchProject(
    makeReq("PATCH", `http://localhost:3000/api/projects/${pubJson.data.id}`, {
      coverAssetId: COVER_ASSET_ID,
      galleryAssets: [
        {
          id: GALLERY_DOC_ASSET_ID,
          assetId: GALLERY_DOC_ASSET_ID,
          mediaType: "document",
          fileName: "director-notes.docx",
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        {
          id: GALLERY_IMAGE_ASSET_ID,
          assetId: GALLERY_IMAGE_ASSET_ID,
          mediaType: "image",
          fileName: "frame-01.png",
          mimeType: "image/png",
        },
        {
          id: "yt-1",
          mediaType: "video",
          fileName: "Demo",
          mediaUrl: "https://youtu.be/dQw4w9WgXcQ",
          youtubeId: "dQw4w9WgXcQ",
        },
      ],
    }),
    { params: { id: pubJson.data.id } }
  );
  assert(validPatch.status === 200, `Expected 200, got ${validPatch.status}`);
  const patchedJson = await validPatch.json();
  assert(
    patchedJson.data.metadata.coverUrl.includes("custom-cover.webp"),
    "Custom uploaded coverAssetId must override YouTube thumbnail and resolve signed URL"
  );
  assert(
    patchedJson.data.metadata.galleryAssets[0].fileName === "director-notes.docx" &&
      patchedJson.data.metadata.galleryAssets[0].downloadUrl.includes("director-notes.docx"),
    "Gallery order & signed DOCX download URL must persist"
  );
  assert(!JSON.stringify(patchedJson.data).includes("storagePath"), "storagePath must never leak");
  console.log("✅ [Test 4] Custom cover priority, cross-project asset guard, gallery order & signed URLs");

  // Test 5: Public Visitor Portfolio returns ONLY published projects & approved showcase assets (no Draft projects, no unreferenced unversioned assets, no storagePath)
  activeAuthUser = null; // Public anonymous visitor!
  const portfolioRes = await getPublicPortfolio(
    makeReq("GET", "http://localhost:3000/api/portfolio/creator_studio"),
    { params: { username: "creator_studio" } }
  );
  assert(portfolioRes.status === 200, `Expected 200 on public portfolio, got ${portfolioRes.status}`);
  const portfolioJson = await portfolioRes.json();
  const serializedPortfolio = JSON.stringify(portfolioJson.data);
  assert(portfolioJson.data.allProjects.length === 1, `Expected 1 published project, got ${portfolioJson.data.allProjects.length}`);
  assert(portfolioJson.data.allProjects[0].title === "WIP Public Showcase", "Published WIP project should appear on public profile");
  assert(
    portfolioJson.data.allProjects[0].coverUrl.includes("custom-cover.webp"),
    "Public portfolio should hydrate signed custom cover URL"
  );
  assert(
    portfolioJson.data.allProjects[0].contributors.length === 1 &&
      portfolioJson.data.allProjects[0].externalUrlLabel === "Visit Live Project",
    "Public portfolio should expose contributors & custom externalUrlLabel"
  );
  assert(!serializedPortfolio.includes("Completed Private Draft"), "Draft projects must stay hidden from visitors");
  assert(!serializedPortfolio.includes("internal-secret-sketch"), "Unapproved workspace assets must stay hidden from visitors");
  assert(!serializedPortfolio.includes("storagePath"), "Public portfolio must never leak storagePath");
  console.log("✅ [Test 5] Public portfolio hides Drafts/unapproved workspace assets & hydrates showcase fields");

  // Test 6: Outsider RBAC blocked + Owner DELETE cleans up Supabase Storage objects
  activeAuthUser = {
    id: OTHER_USER_ID,
    username: "outsider",
    displayName: "Outsider",
    role: UserRole.USER,
    isAdmin: false,
    emailVerified: new Date(),
    suspendedAt: null,
  };
  const outsiderDel = await deleteProject(
    makeReq("DELETE", `http://localhost:3000/api/projects/${pubJson.data.id}`),
    { params: { id: pubJson.data.id } }
  );
  assert(outsiderDel.status === 403, `Expected 403 for outsider DELETE, got ${outsiderDel.status}`);

  activeAuthUser = creatorUser;
  const ownerDel = await deleteProject(
    makeReq("DELETE", `http://localhost:3000/api/projects/${pubJson.data.id}`),
    { params: { id: pubJson.data.id } }
  );
  assert(ownerDel.status === 200, `Expected 200 for owner DELETE, got ${ownerDel.status}`);
  assert(deletedStoragePaths.length === 4, `Expected 4 Supabase Storage paths deleted on project DELETE, got ${deletedStoragePaths.length}`);
  console.log("✅ [Test 6] RBAC delete protection & Supabase Storage object cleanup verified");

  console.log("\nProject Feature Backend Summary: 6/6 PASSED");
}

runSuite().catch((err) => {
  console.error("❌ Project Feature Backend Test Failed:", err);
  process.exit(1);
});
