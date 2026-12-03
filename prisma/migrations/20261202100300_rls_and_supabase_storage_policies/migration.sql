-- Migration: 20261202100300_rls_and_supabase_storage_policies
-- Purpose:
--   1. Enable PostgreSQL Row-Level Security (RLS) on all 57 public domain tables without
--      FORCE ROW LEVEL SECURITY so server-side Prisma (postgres) and supabaseAdmin (service_role)
--      continue functioning via BYPASSRLS while direct PostgREST (anon / authenticated) access
--      is locked down with strict ownership, participant, visibility, and moderation policies.
--   2. Provide portable fn_current_auth_uid() reading Supabase JWT claims cleanly on both live
--      Supabase DB and fresh vanilla PostgreSQL databases.
--   3. Configure private Supabase Storage bucket (creativespace-assets) and guarded storage.objects
--      policies cleanly with privilege/fresh-DB guards.

SET search_path TO public, extensions;

-- ---------------------------------------------------------------------------
-- 1. Portable current-user claim extractor (works with or without Supabase auth schema)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_current_auth_uid()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')
  );
$$;

CREATE OR REPLACE FUNCTION public.fn_is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "users" u
    WHERE u.id = public.fn_current_auth_uid()
      AND u.role = 'ADMIN'::"UserRole"
      AND u."isSuspended" = false
      AND u."deletedAt" IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.fn_is_user_active(p_uid TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM "users" u
    WHERE u.id = p_uid
      AND u."isSuspended" = false
      AND u."deletedAt" IS NULL
  );
$$;

-- Helper for idempotent policy replacement
CREATE OR REPLACE FUNCTION pg_temp.ensure_policy(
  p_table TEXT,
  p_policy TEXT,
  p_sql TEXT
) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('DROP POLICY IF EXISTS %I ON "public".%I', p_policy, p_table);
  EXECUTE p_sql;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Enable RLS on all 57 public tables (preserving server postgres/service_role BYPASSRLS)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'users', 'verification_tokens',
    'projects', 'project_collaborators', 'assets', 'upload_intents', 'versions',
    'project_deletion_records', 'project_contribution_records',
    'comments', 'comment_likes', 'portfolios', 'portfolio_projects',
    'follows', 'activities', 'likes', 'tags', 'project_tags', 'categories',
    'notifications', 'reports', 'audit_logs',
    'creator_services', 'creator_availability_templates', 'creator_date_overrides', 'creator_date_override_windows',
    'bookings', 'booking_slot_reservations', 'booking_history', 'booking_negotiation_entries',
    'booking_messages', 'booking_outbox',
    'ideas', 'idea_media', 'idea_roles', 'idea_applications', 'idea_invitations',
    'idea_participants', 'idea_conversations', 'idea_messages', 'idea_activity_logs',
    'posts', 'post_versions', 'post_media', 'post_polls', 'post_poll_options',
    'post_poll_votes', 'post_comments', 'post_comment_likes', 'post_likes', 'post_bookmarks', 'post_tags',
    'marketplace_products', 'marketplace_inquiries',
    'promotion_packages', 'promotions', 'khalti_payments'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables
  LOOP
    EXECUTE format('ALTER TABLE "public".%I ENABLE ROW LEVEL SECURITY', v_table);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Default-deny private/server-only tables (zero PostgREST policies needed = deny all)
--    - verification_tokens
--    - audit_logs
--    - booking_outbox
--    - project_deletion_records (CL-003 non-public archive; pending policy governance)
--    - project_contribution_records (CL-003 non-public archive; pending policy governance)
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 4. User & Account Policies (PostgREST reads only non-sensitive active profiles or own record;
--    column-level GRANT/REVOKE below physically blocks passwordHash, email, moderation/token fields)
-- ---------------------------------------------------------------------------
SELECT pg_temp.ensure_policy('users', 'users_select_public_or_self', '
  CREATE POLICY "users_select_public_or_self" ON "public"."users"
  FOR SELECT USING (
    id = public.fn_current_auth_uid()
    OR public.fn_is_user_active(id)
    OR public.fn_is_active_admin()
  )
');

-- ---------------------------------------------------------------------------
-- 5. Projects, Collaborators, Versions, Assets, UploadIntents, Comments
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_can_view_project(p_project_id TEXT, p_uid TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "projects" p
    WHERE p.id = p_project_id
      AND (
        p."creatorId" = p_uid
        OR (
          p."deletedAt" IS NULL
          AND p."isModeratedHidden" = false
          AND public.fn_is_user_active(p."creatorId")
          AND (
            p.visibility = 'Public'::"Visibility"
            OR (
              p_uid IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM "project_collaborators" pc
                WHERE pc."projectId" = p.id
                  AND pc."userId" = p_uid
                  AND pc.status = 'Accepted'::"InvitationStatus"
              )
            )
          )
        )
      )
  );
$$;

SELECT pg_temp.ensure_policy('projects', 'projects_select_policy', '
  CREATE POLICY "projects_select_policy" ON "public"."projects"
  FOR SELECT USING (
    public.fn_can_view_project(id, public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('project_collaborators', 'project_collaborators_select_policy', '
  CREATE POLICY "project_collaborators_select_policy" ON "public"."project_collaborators"
  FOR SELECT USING (
    "userId" = public.fn_current_auth_uid()
    OR "invitedById" = public.fn_current_auth_uid()
    OR EXISTS (SELECT 1 FROM "projects" p WHERE p.id = "projectId" AND p."creatorId" = public.fn_current_auth_uid())
    OR (status = ''Accepted''::"InvitationStatus" AND public.fn_can_view_project("projectId", public.fn_current_auth_uid()))
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('versions', 'versions_select_policy', '
  CREATE POLICY "versions_select_policy" ON "public"."versions"
  FOR SELECT USING (
    ("removedFromActiveAt" IS NULL AND "isModeratedHidden" = false AND public.fn_can_view_project("projectId", public.fn_current_auth_uid()))
    OR EXISTS (SELECT 1 FROM "projects" p WHERE p.id = "projectId" AND p."creatorId" = public.fn_current_auth_uid())
    OR "createdById" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('assets', 'assets_select_policy', '
  CREATE POLICY "assets_select_policy" ON "public"."assets"
  FOR SELECT USING (
    ("removedFromActiveAt" IS NULL AND "isModeratedHidden" = false AND public.fn_can_view_project("projectId", public.fn_current_auth_uid()))
    OR EXISTS (SELECT 1 FROM "projects" p WHERE p.id = "projectId" AND p."creatorId" = public.fn_current_auth_uid())
    OR "uploaderId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('upload_intents', 'upload_intents_select_own', '
  CREATE POLICY "upload_intents_select_own" ON "public"."upload_intents"
  FOR SELECT USING (
    "uploaderId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('comments', 'comments_select_policy', '
  CREATE POLICY "comments_select_policy" ON "public"."comments"
  FOR SELECT USING (
    ("isModeratedHidden" = false AND public.fn_can_view_project("projectId", public.fn_current_auth_uid()))
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('comment_likes', 'comment_likes_select_policy', '
  CREATE POLICY "comment_likes_select_policy" ON "public"."comment_likes"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "comments" c
      WHERE c.id = "commentId"
        AND c."isModeratedHidden" = false
        AND public.fn_can_view_project(c."projectId", public.fn_current_auth_uid())
    )
  )
');

-- ---------------------------------------------------------------------------
-- 6. Portfolios, Follows, Activities, Likes, Tags, Categories
-- ---------------------------------------------------------------------------
SELECT pg_temp.ensure_policy('portfolios', 'portfolios_select_policy', '
  CREATE POLICY "portfolios_select_policy" ON "public"."portfolios"
  FOR SELECT USING (
    public.fn_is_user_active("userId")
    OR "userId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('portfolio_projects', 'portfolio_projects_select_policy', '
  CREATE POLICY "portfolio_projects_select_policy" ON "public"."portfolio_projects"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "portfolios" pf
      WHERE pf.id = "portfolioId"
        AND (
          public.fn_is_user_active(pf."userId")
          OR pf."userId" = public.fn_current_auth_uid()
          OR public.fn_is_active_admin()
        )
    )
    AND public.fn_can_view_project("projectId", public.fn_current_auth_uid())
  )
');

SELECT pg_temp.ensure_policy('follows', 'follows_select_public', '
  CREATE POLICY "follows_select_public" ON "public"."follows"
  FOR SELECT USING (
    "followerId" = public.fn_current_auth_uid()
    OR "followingId" = public.fn_current_auth_uid()
    OR (public.fn_is_user_active("followerId") AND public.fn_is_user_active("followingId"))
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('activities', 'activities_select_policy', '
  CREATE POLICY "activities_select_policy" ON "public"."activities"
  FOR SELECT USING (
    "actorId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
    OR (
      "projectId" IS NOT NULL
      AND public.fn_can_view_project("projectId", public.fn_current_auth_uid())
    )
    OR (
      "projectId" IS NULL
      AND type = ''PortfolioPublished''::"ActivityType"
      AND public.fn_is_user_active("actorId")
      AND EXISTS (
        SELECT 1 FROM "portfolios" pf
        WHERE pf."userId" = "activities"."actorId"
      )
    )
  )
');

SELECT pg_temp.ensure_policy('likes', 'likes_select_policy', '
  CREATE POLICY "likes_select_policy" ON "public"."likes"
  FOR SELECT USING (public.fn_can_view_project("projectId", public.fn_current_auth_uid()))
');

SELECT pg_temp.ensure_policy('tags', 'tags_select_public', '
  CREATE POLICY "tags_select_public" ON "public"."tags" FOR SELECT USING (true)
');

SELECT pg_temp.ensure_policy('project_tags', 'project_tags_select_policy', '
  CREATE POLICY "project_tags_select_policy" ON "public"."project_tags"
  FOR SELECT USING (public.fn_can_view_project("projectId", public.fn_current_auth_uid()))
');

SELECT pg_temp.ensure_policy('categories', 'categories_select_public', '
  CREATE POLICY "categories_select_public" ON "public"."categories" FOR SELECT USING (true)
');

-- ---------------------------------------------------------------------------
-- 7. Notifications & Reports (User-Scoped Private)
-- ---------------------------------------------------------------------------
SELECT pg_temp.ensure_policy('notifications', 'notifications_select_own', '
  CREATE POLICY "notifications_select_own" ON "public"."notifications"
  FOR SELECT USING ("userId" = public.fn_current_auth_uid())
');

SELECT pg_temp.ensure_policy('reports', 'reports_select_reporter_or_admin', '
  CREATE POLICY "reports_select_reporter_or_admin" ON "public"."reports"
  FOR SELECT USING (
    "reporterId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

-- ---------------------------------------------------------------------------
-- 8. Creator Services, Availability & Bookings (Participant-Private)
-- ---------------------------------------------------------------------------
SELECT pg_temp.ensure_policy('creator_services', 'creator_services_select_policy', '
  CREATE POLICY "creator_services_select_policy" ON "public"."creator_services"
  FOR SELECT USING (
    "creatorId" = public.fn_current_auth_uid()
    OR ("isActive" = true AND "isModeratedHidden" = false AND public.fn_is_user_active("creatorId"))
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('creator_availability_templates', 'creator_availability_select_public', '
  CREATE POLICY "creator_availability_select_public" ON "public"."creator_availability_templates"
  FOR SELECT USING (
    "creatorId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
    OR (
      public.fn_is_user_active("creatorId")
      AND (
        (
          "serviceId" IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM "creator_services" cs
            WHERE cs.id = "serviceId" AND cs."isActive" = true AND cs."isModeratedHidden" = false
          )
        )
        OR (
          "serviceId" IS NULL
          AND EXISTS (
            SELECT 1 FROM "creator_services" cs
            WHERE cs."creatorId" = "creator_availability_templates"."creatorId"
              AND cs."isActive" = true AND cs."isModeratedHidden" = false
          )
        )
      )
    )
  )
');

SELECT pg_temp.ensure_policy('creator_date_overrides', 'creator_date_overrides_select_public', '
  CREATE POLICY "creator_date_overrides_select_public" ON "public"."creator_date_overrides"
  FOR SELECT USING (
    "creatorId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
    OR (
      public.fn_is_user_active("creatorId")
      AND EXISTS (
        SELECT 1 FROM "creator_services" cs
        WHERE cs."creatorId" = "creator_date_overrides"."creatorId"
          AND cs."isActive" = true AND cs."isModeratedHidden" = false
      )
    )
  )
');

SELECT pg_temp.ensure_policy('creator_date_override_windows', 'creator_date_override_windows_select_public', '
  CREATE POLICY "creator_date_override_windows_select_public" ON "public"."creator_date_override_windows"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "creator_date_overrides" cdo
      WHERE cdo.id = "overrideId"
        AND (
          cdo."creatorId" = public.fn_current_auth_uid()
          OR public.fn_is_active_admin()
          OR (
            public.fn_is_user_active(cdo."creatorId")
            AND EXISTS (
              SELECT 1 FROM "creator_services" cs
              WHERE cs."creatorId" = cdo."creatorId"
                AND cs."isActive" = true AND cs."isModeratedHidden" = false
            )
          )
        )
    )
  )
');

SELECT pg_temp.ensure_policy('bookings', 'bookings_select_participants', '
  CREATE POLICY "bookings_select_participants" ON "public"."bookings"
  FOR SELECT USING (
    "clientId" = public.fn_current_auth_uid()
    OR "creatorId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

-- Active slot reservations must NOT leak private booking metadata; availability API projects slot intervals on server
SELECT pg_temp.ensure_policy('booking_slot_reservations', 'booking_slot_reservations_select_participants', '
  CREATE POLICY "booking_slot_reservations_select_participants" ON "public"."booking_slot_reservations"
  FOR SELECT USING (
    "creatorId" = public.fn_current_auth_uid()
    OR EXISTS (
      SELECT 1 FROM "bookings" b
      WHERE b.id = "bookingId" AND (b."clientId" = public.fn_current_auth_uid() OR b."creatorId" = public.fn_current_auth_uid())
    )
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('booking_history', 'booking_history_select_participants', '
  CREATE POLICY "booking_history_select_participants" ON "public"."booking_history"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "bookings" b
      WHERE b.id = "bookingId" AND (b."clientId" = public.fn_current_auth_uid() OR b."creatorId" = public.fn_current_auth_uid())
    )
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('booking_negotiation_entries', 'booking_negotiation_entries_select_participants', '
  CREATE POLICY "booking_negotiation_entries_select_participants" ON "public"."booking_negotiation_entries"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "bookings" b
      WHERE b.id = "bookingId" AND (b."clientId" = public.fn_current_auth_uid() OR b."creatorId" = public.fn_current_auth_uid())
    )
    OR public.fn_is_active_admin()
  )
');

-- Admin moderation inspection of private messages runs server-side via Prisma/service_role with mandatory AuditLog justification (BR-MOD-003 / DEC-013)
SELECT pg_temp.ensure_policy('booking_messages', 'booking_messages_select_participants', '
  CREATE POLICY "booking_messages_select_participants" ON "public"."booking_messages"
  FOR SELECT USING (
    "isModeratedHidden" = false
    AND EXISTS (
      SELECT 1 FROM "bookings" b
      WHERE b.id = "bookingId" AND (b."clientId" = public.fn_current_auth_uid() OR b."creatorId" = public.fn_current_auth_uid())
    )
  )
');

-- ---------------------------------------------------------------------------
-- 9. Ideas, IdeaMedia (DEC-018 restriction), Collaboration & Idea Conversations
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_is_idea_member(p_idea_id TEXT, p_uid TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_uid IS NOT NULL AND (
    EXISTS (SELECT 1 FROM "ideas" i WHERE i.id = p_idea_id AND i."ownerId" = p_uid)
    OR EXISTS (
      SELECT 1 FROM "idea_participants" ip
      WHERE ip."ideaId" = p_idea_id AND ip."userId" = p_uid AND ip.status = 'Active'::"IdeaParticipantStatus"
    )
  );
$$;

SELECT pg_temp.ensure_policy('ideas', 'ideas_select_policy', '
  CREATE POLICY "ideas_select_policy" ON "public"."ideas"
  FOR SELECT USING (
    public.fn_is_idea_member(id, public.fn_current_auth_uid())
    OR (
      status IN (''Recruiting''::"IdeaStatus", ''InProgress''::"IdeaStatus", ''Completed''::"IdeaStatus")
      AND "deletedAt" IS NULL
      AND "isModeratedHidden" = false
      AND public.fn_is_user_active("ownerId")
    )
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('idea_roles', 'idea_roles_select_policy', '
  CREATE POLICY "idea_roles_select_policy" ON "public"."idea_roles"
  FOR SELECT USING (
    public.fn_is_active_admin()
    OR EXISTS (
      SELECT 1 FROM "ideas" i
      WHERE i.id = "ideaId"
        AND (
          public.fn_is_idea_member(i.id, public.fn_current_auth_uid())
          OR (
            i.status IN (''Recruiting''::"IdeaStatus", ''InProgress''::"IdeaStatus", ''Completed''::"IdeaStatus")
            AND i."deletedAt" IS NULL
            AND i."isModeratedHidden" = false
            AND public.fn_is_user_active(i."ownerId")
          )
        )
    )
  )
');

SELECT pg_temp.ensure_policy('idea_media', 'idea_media_select_policy', '
  CREATE POLICY "idea_media_select_policy" ON "public"."idea_media"
  FOR SELECT USING (
    public.fn_is_idea_member("ideaId", public.fn_current_auth_uid())
    OR (
      "isRestricted" = false
      AND EXISTS (
        SELECT 1 FROM "ideas" i
        WHERE i.id = "ideaId"
          AND i.status IN (''Recruiting''::"IdeaStatus", ''InProgress''::"IdeaStatus", ''Completed''::"IdeaStatus")
          AND i."deletedAt" IS NULL
          AND i."isModeratedHidden" = false
          AND public.fn_is_user_active(i."ownerId")
      )
    )
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('idea_applications', 'idea_applications_select_private', '
  CREATE POLICY "idea_applications_select_private" ON "public"."idea_applications"
  FOR SELECT USING (
    "applicantId" = public.fn_current_auth_uid()
    OR EXISTS (SELECT 1 FROM "ideas" i WHERE i.id = "ideaId" AND i."ownerId" = public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('idea_invitations', 'idea_invitations_select_private', '
  CREATE POLICY "idea_invitations_select_private" ON "public"."idea_invitations"
  FOR SELECT USING (
    "inviteeId" = public.fn_current_auth_uid()
    OR "inviterId" = public.fn_current_auth_uid()
    OR EXISTS (SELECT 1 FROM "ideas" i WHERE i.id = "ideaId" AND i."ownerId" = public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('idea_participants', 'idea_participants_select_policy', '
  CREATE POLICY "idea_participants_select_policy" ON "public"."idea_participants"
  FOR SELECT USING (
    "userId" = public.fn_current_auth_uid()
    OR public.fn_is_idea_member("ideaId", public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
    OR (
      status = ''Active''::"IdeaParticipantStatus"
      AND EXISTS (
        SELECT 1 FROM "ideas" i
        WHERE i.id = "ideaId"
          AND i.status IN (''Recruiting''::"IdeaStatus", ''InProgress''::"IdeaStatus", ''Completed''::"IdeaStatus")
          AND i."deletedAt" IS NULL
          AND i."isModeratedHidden" = false
          AND public.fn_is_user_active(i."ownerId")
      )
    )
  )
');

SELECT pg_temp.ensure_policy('idea_conversations', 'idea_conversations_select_members', '
  CREATE POLICY "idea_conversations_select_members" ON "public"."idea_conversations"
  FOR SELECT USING (public.fn_is_idea_member("ideaId", public.fn_current_auth_uid()))
');

SELECT pg_temp.ensure_policy('idea_messages', 'idea_messages_select_members', '
  CREATE POLICY "idea_messages_select_members" ON "public"."idea_messages"
  FOR SELECT USING (
    "isModeratedHidden" = false
    AND EXISTS (
      SELECT 1 FROM "idea_conversations" ic
      WHERE ic.id = "conversationId"
        AND public.fn_is_idea_member(ic."ideaId", public.fn_current_auth_uid())
    )
  )
');

SELECT pg_temp.ensure_policy('idea_activity_logs', 'idea_activity_logs_select_members', '
  CREATE POLICY "idea_activity_logs_select_members" ON "public"."idea_activity_logs"
  FOR SELECT USING (public.fn_is_idea_member("ideaId", public.fn_current_auth_uid()))
');

-- ---------------------------------------------------------------------------
-- 10. Creative Feed Posts & Interactions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_can_view_post(p_post_id TEXT, p_uid TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "posts" po
    WHERE po.id = p_post_id
      AND (
        po."creatorId" = p_uid
        OR (
          po.status = 'Published'::"PostStatus"
          AND po."deletedAt" IS NULL
          AND po."isModeratedHidden" = false
          AND public.fn_is_user_active(po."creatorId")
          AND (
            po.visibility = 'Public'::"PostVisibility"
            OR (
              po.visibility = 'FollowersOnly'::"PostVisibility"
              AND p_uid IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM "follows" f
                WHERE f."followerId" = p_uid AND f."followingId" = po."creatorId"
              )
            )
          )
        )
      )
  );
$$;

SELECT pg_temp.ensure_policy('posts', 'posts_select_policy', '
  CREATE POLICY "posts_select_policy" ON "public"."posts"
  FOR SELECT USING (
    public.fn_can_view_post(id, public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('post_versions', 'post_versions_select_policy', '
  CREATE POLICY "post_versions_select_policy" ON "public"."post_versions"
  FOR SELECT USING (
    public.fn_can_view_post("postId", public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('post_media', 'post_media_select_policy', '
  CREATE POLICY "post_media_select_policy" ON "public"."post_media"
  FOR SELECT USING (
    public.fn_can_view_post("postId", public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('post_polls', 'post_polls_select_policy', '
  CREATE POLICY "post_polls_select_policy" ON "public"."post_polls"
  FOR SELECT USING (
    public.fn_can_view_post("postId", public.fn_current_auth_uid())
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('post_poll_options', 'post_poll_options_select_policy', '
  CREATE POLICY "post_poll_options_select_policy" ON "public"."post_poll_options"
  FOR SELECT USING (
    public.fn_is_active_admin()
    OR EXISTS (SELECT 1 FROM "post_polls" pp WHERE pp.id = "pollId" AND public.fn_can_view_post(pp."postId", public.fn_current_auth_uid()))
  )
');

-- Individual poll votes are private to the voter (or active admin); public UI only receives aggregated option counts
SELECT pg_temp.ensure_policy('post_poll_votes', 'post_poll_votes_select_policy', '
  CREATE POLICY "post_poll_votes_select_policy" ON "public"."post_poll_votes"
  FOR SELECT USING (
    "userId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('post_comments', 'post_comments_select_policy', '
  CREATE POLICY "post_comments_select_policy" ON "public"."post_comments"
  FOR SELECT USING (
    ("isModeratedHidden" = false AND public.fn_can_view_post("postId", public.fn_current_auth_uid()))
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('post_comment_likes', 'post_comment_likes_select_policy', '
  CREATE POLICY "post_comment_likes_select_policy" ON "public"."post_comment_likes"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "post_comments" pc
      WHERE pc.id = "commentId" AND pc."isModeratedHidden" = false AND public.fn_can_view_post(pc."postId", public.fn_current_auth_uid())
    )
  )
');

SELECT pg_temp.ensure_policy('post_likes', 'post_likes_select_policy', '
  CREATE POLICY "post_likes_select_policy" ON "public"."post_likes"
  FOR SELECT USING (public.fn_can_view_post("postId", public.fn_current_auth_uid()))
');

SELECT pg_temp.ensure_policy('post_bookmarks', 'post_bookmarks_select_own', '
  CREATE POLICY "post_bookmarks_select_own" ON "public"."post_bookmarks"
  FOR SELECT USING ("userId" = public.fn_current_auth_uid())
');

SELECT pg_temp.ensure_policy('post_tags', 'post_tags_select_policy', '
  CREATE POLICY "post_tags_select_policy" ON "public"."post_tags"
  FOR SELECT USING (public.fn_can_view_post("postId", public.fn_current_auth_uid()))
');

-- ---------------------------------------------------------------------------
-- 11. Marketplace, Promotions & Khalti Payments
-- ---------------------------------------------------------------------------
SELECT pg_temp.ensure_policy('marketplace_products', 'marketplace_products_select_policy', '
  CREATE POLICY "marketplace_products_select_policy" ON "public"."marketplace_products"
  FOR SELECT USING (
    "sellerId" = public.fn_current_auth_uid()
    OR ("isActive" = true AND "isModeratedHidden" = false AND public.fn_is_user_active("sellerId"))
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('marketplace_inquiries', 'marketplace_inquiries_select_private', '
  CREATE POLICY "marketplace_inquiries_select_private" ON "public"."marketplace_inquiries"
  FOR SELECT USING (
    (
      "isModeratedHidden" = false
      AND ("buyerId" = public.fn_current_auth_uid() OR "sellerId" = public.fn_current_auth_uid())
    )
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('promotion_packages', 'promotion_packages_select_policy', '
  CREATE POLICY "promotion_packages_select_policy" ON "public"."promotion_packages"
  FOR SELECT USING (
    "isActive" = true
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('promotions', 'promotions_select_policy', '
  CREATE POLICY "promotions_select_policy" ON "public"."promotions"
  FOR SELECT USING (
    "creatorId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

SELECT pg_temp.ensure_policy('khalti_payments', 'khalti_payments_select_payer_or_admin', '
  CREATE POLICY "khalti_payments_select_payer_or_admin" ON "public"."khalti_payments"
  FOR SELECT USING (
    "payerId" = public.fn_current_auth_uid()
    OR public.fn_is_active_admin()
  )
');

-- ---------------------------------------------------------------------------
-- 12. Role & Column-Level Privilege Hardening (blocks PostgREST users PII & anonymous private tables)
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;

DO $$
DECLARE
  v_public_select_tables TEXT[] := ARRAY[
    'projects', 'project_collaborators', 'assets', 'versions',
    'comments', 'comment_likes', 'portfolios', 'portfolio_projects',
    'follows', 'activities', 'likes', 'tags', 'project_tags', 'categories',
    'creator_services', 'creator_availability_templates', 'creator_date_overrides', 'creator_date_override_windows',
    'ideas', 'idea_media', 'idea_roles', 'idea_participants',
    'posts', 'post_versions', 'post_media', 'post_polls', 'post_poll_options',
    'post_comments', 'post_comment_likes', 'post_likes', 'post_tags',
    'marketplace_products', 'promotion_packages'
  ];
  v_auth_private_tables TEXT[] := ARRAY[
    'upload_intents', 'notifications', 'reports',
    'bookings', 'booking_slot_reservations', 'booking_history', 'booking_negotiation_entries', 'booking_messages',
    'idea_applications', 'idea_invitations', 'idea_conversations', 'idea_messages', 'idea_activity_logs',
    'post_poll_votes', 'post_bookmarks',
    'marketplace_inquiries', 'promotions', 'khalti_payments'
  ];
  v_t TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
    FOREACH v_t IN ARRAY v_public_select_tables
    LOOP
      EXECUTE format('GRANT SELECT ON TABLE "public".%I TO anon', v_t);
    END LOOP;
    EXECUTE 'GRANT SELECT ("id", "username", "displayName", "bio", "avatarUrl", "bannerUrl", "disciplines", "socialLinks", "timezone", "createdAt", "updatedAt") ON TABLE "public"."users" TO anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
    FOREACH v_t IN ARRAY v_public_select_tables || v_auth_private_tables
    LOOP
      EXECUTE format('GRANT SELECT ON TABLE "public".%I TO authenticated', v_t);
    END LOOP;
    EXECUTE 'GRANT SELECT ("id", "username", "displayName", "bio", "avatarUrl", "bannerUrl", "disciplines", "socialLinks", "timezone", "createdAt", "updatedAt") ON TABLE "public"."users" TO authenticated';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role';
    EXECUTE 'GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role';
    EXECUTE 'GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role';
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.fn_expire_stale_booking_negotiations(TIMESTAMPTZ, TEXT, TEXT) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.fn_expire_stale_booking_negotiations(TIMESTAMPTZ, TEXT, TEXT) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.fn_expire_stale_booking_negotiations(TIMESTAMPTZ, TEXT, TEXT) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.fn_expire_stale_booking_negotiations(TIMESTAMPTZ, TEXT, TEXT) TO service_role';
  END IF;
END $$;

-- Lock down _migration_archive schema & legacy_idea_role_compensation archive table (default-deny to anon/authenticated)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = '_migration_archive') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA "_migration_archive" FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON SCHEMA "_migration_archive" FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE 'REVOKE ALL ON SCHEMA "_migration_archive" FROM authenticated';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE 'GRANT USAGE ON SCHEMA "_migration_archive" TO service_role';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = '_migration_archive' AND table_name = 'legacy_idea_role_compensation'
  ) THEN
    EXECUTE 'ALTER TABLE "_migration_archive"."legacy_idea_role_compensation" ENABLE ROW LEVEL SECURITY';
    EXECUTE 'REVOKE ALL ON TABLE "_migration_archive"."legacy_idea_role_compensation" FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON TABLE "_migration_archive"."legacy_idea_role_compensation" FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE 'REVOKE ALL ON TABLE "_migration_archive"."legacy_idea_role_compensation" FROM authenticated';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE 'GRANT SELECT ON TABLE "_migration_archive"."legacy_idea_role_compensation" TO service_role';
    END IF;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 13. Supabase Storage Bucket & Guarded Object Policy Setup
-- ---------------------------------------------------------------------------
-- Bucket creativespace-assets stays strictly private (public = false). All uploads and downloads
-- occur through server-issued signed URLs using SUPABASE_SERVICE_ROLE_KEY (service_role).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'creativespace-assets',
      'creativespace-assets',
      false,
      52428800,
      ARRAY[
        'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'image/tiff',
        'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/aac', 'audio/flac', 'audio/mp4',
        'video/mp4', 'video/webm', 'video/quicktime',
        'application/pdf', 'text/plain', 'text/markdown', 'application/zip', 'application/x-zip-compressed', 'application/json'
      ]::text[]
    )
    ON CONFLICT (id) DO UPDATE SET
      public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping storage.buckets update due to insufficient_privilege; verify bucket settings in Supabase Dashboard.';
END $$;

-- Guarded storage.objects policy: on hosted Supabase, storage.objects is owned by supabase_storage_admin.
-- Default-deny RLS (relrowsecurity = true with 0 permissive policies) blocks direct anon/authenticated access.
-- If the migration runner lacks ownership on storage.objects, this step emits a NOTICE and is NOT applied;
-- run as supabase_storage_admin / Supabase Dashboard SQL Editor if an explicit restrictive policy is also desired.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "creativespace_deny_direct_storage_objects" ON storage.objects;
    CREATE POLICY "creativespace_deny_direct_storage_objects" ON storage.objects
      AS RESTRICTIVE
      FOR ALL
      USING (bucket_id <> 'creativespace-assets')
      WITH CHECK (bucket_id <> 'creativespace-assets');
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping storage.objects policy DDL (owned by supabase_storage_admin); policy was NOT installed. Verify default-deny RLS (0 policies) or install via Dashboard SQL Editor.';
END $$;
