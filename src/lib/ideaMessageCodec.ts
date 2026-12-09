export type AttachmentType = "image" | "qr_code" | "file";

export interface MessageAttachmentPayload {
  url: string;
  type: AttachmentType;
  caption?: string;
}

export type IdeaChannelScope =
  | { kind: "group" }
  | { kind: "collab_direct"; participantUserId: string }
  | { kind: "invitation"; invitationId: string };

const CHANNEL_PREFIX_RE = /^\[\[CS_CH:(DM|INV):([^\]]+)\]\]/;
const ATTACHMENT_SUFFIX_RE = /\n?\[\[CS_ATT:(\{[\s\S]*\})\]\]$/;

/**
 * Encodes an Idea message with optional private channel scope and attachment metadata
 * so it can be persisted safely in existing text columns without schema drift.
 */
export function encodeIdeaMessage(
  scope: IdeaChannelScope,
  text: string,
  attachment?: MessageAttachmentPayload | null
): string {
  const cleanText = text.trim();
  const attPart =
    attachment && attachment.url
      ? `[[CS_ATT:${JSON.stringify({
          url: attachment.url,
          type: attachment.type || "file",
          ...(attachment.caption ? { caption: attachment.caption } : {}),
        })}]]`
      : "";

  const body =
    cleanText && attPart
      ? `${cleanText}\n${attPart}`
      : attPart || cleanText;

  if (scope.kind === "collab_direct") {
    return `[[CS_CH:DM:${scope.participantUserId}]]${body}`;
  }
  if (scope.kind === "invitation") {
    return `[[CS_CH:INV:${scope.invitationId}]]${body}`;
  }
  return body;
}

/**
 * Decodes stored Idea message content into its channel scope, clean text, and optional attachment.
 */
export function decodeIdeaMessage(raw: string): {
  scope: IdeaChannelScope;
  content: string;
  attachmentUrl?: string;
  attachmentType?: AttachmentType;
  attachmentCaption?: string;
} {
  let working = raw || "";
  let scope: IdeaChannelScope = { kind: "group" };

  const chMatch = working.match(CHANNEL_PREFIX_RE);
  if (chMatch) {
    const kindCode = chMatch[1];
    const targetId = chMatch[2];
    working = working.slice(chMatch[0].length);
    if (kindCode === "DM" && targetId) {
      scope = { kind: "collab_direct", participantUserId: targetId };
    } else if (kindCode === "INV" && targetId) {
      scope = { kind: "invitation", invitationId: targetId };
    }
  }

  let attachmentUrl: string | undefined;
  let attachmentType: AttachmentType | undefined;
  let attachmentCaption: string | undefined;

  const attMatch = working.match(ATTACHMENT_SUFFIX_RE);
  if (attMatch) {
    try {
      const parsed = JSON.parse(attMatch[1]);
      if (parsed && typeof parsed.url === "string" && parsed.url) {
        attachmentUrl = parsed.url;
        attachmentType =
          parsed.type === "image" || parsed.type === "qr_code" || parsed.type === "file"
            ? parsed.type
            : "file";
        if (typeof parsed.caption === "string" && parsed.caption) {
          attachmentCaption = parsed.caption;
        }
        working = working.slice(0, working.length - attMatch[0].length);
      }
    } catch {
      // Leave raw text untouched if marker JSON is malformed
    }
  }

  const trimmed = working.trim();
  const displayContent =
    trimmed ||
    (attachmentUrl
      ? attachmentCaption
        ? `[Attachment: ${attachmentCaption}]`
        : "[Attachment]"
      : "");

  return {
    scope,
    content: displayContent,
    ...(attachmentUrl
      ? { attachmentUrl, attachmentType, attachmentCaption }
      : {}),
  };
}

/**
 * Parses `conv-collab-direct-<ideaId>-<participantUserId>` safely for UUID and slug IDs.
 */
export function parseCollabDirectId(
  conversationId: string
): { ideaId: string; participantUserId: string } | null {
  if (!conversationId.startsWith("conv-collab-direct-")) return null;
  const rest = conversationId.slice("conv-collab-direct-".length);
  if (!rest) return null;

  const uuidPrefixMatch = rest.match(
    /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-(.+)$/i
  );
  if (uuidPrefixMatch) {
    return {
      ideaId: uuidPrefixMatch[1],
      participantUserId: uuidPrefixMatch[2],
    };
  }

  const lastDash = rest.lastIndexOf("-");
  if (lastDash <= 0 || lastDash >= rest.length - 1) return null;
  return {
    ideaId: rest.slice(0, lastDash),
    participantUserId: rest.slice(lastDash + 1),
  };
}
