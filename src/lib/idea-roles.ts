export interface ConsolidatableRole {
  id: string;
  title: string;
  description?: string | null;
  responsibilities?: string | null;
  skills?: string[] | unknown;
  quantityNeeded: number;
  acceptedCount?: number;
  compensationType?: string;
  compensationAmount?: number | null;
  compensationCurrency?: string;
  compensationRateType?: string;
  isOpen?: boolean;
  status?: "Open" | "Filled" | "Closed";
  roleIds?: string[];
  unfilledRoleIds?: string[];
}

/**
 * Consolidates duplicate IdeaRole records sharing the same normalized title.
 * Picks an open role ID as the primary `id` when available and tracks all
 * underlying `roleIds` and `unfilledRoleIds` for safe removal.
 */
export function consolidateIdeaRoles<T extends ConsolidatableRole>(
  roles: T[]
): Array<
  T & {
    skills: string[];
    acceptedCount: number;
    roleIds: string[];
    unfilledRoleIds: string[];
  }
> {
  if (!Array.isArray(roles) || roles.length === 0) return [];

  type Consolidated = T & {
    skills: string[];
    acceptedCount: number;
    roleIds: string[];
    unfilledRoleIds: string[];
  };

  const groups = new Map<string, Consolidated>();

  for (const role of roles) {
    const normalizedTitle = (role.title || "").trim().toLowerCase();
    const key = normalizedTitle || role.id;
    const roleSkills = Array.isArray(role.skills)
      ? role.skills.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      : [];
    const roleQty = Number(role.quantityNeeded) || 1;
    const roleAccepted = Number(role.acceptedCount) || 0;
    const isRoleOpen =
      role.isOpen !== undefined ? role.isOpen : roleAccepted < roleQty;

    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        ...role,
        title: (role.title || "").trim() || role.title,
        skills: Array.from(new Set(roleSkills)),
        quantityNeeded: roleQty,
        acceptedCount: roleAccepted,
        isOpen: isRoleOpen,
        roleIds: role.roleIds && role.roleIds.length > 0 ? [...role.roleIds] : [role.id],
        unfilledRoleIds:
          role.unfilledRoleIds !== undefined
            ? [...role.unfilledRoleIds]
            : roleAccepted === 0
            ? [role.id]
            : [],
      });
      continue;
    }

    // Merge into existing group
    const nextQty = (Number(existing.quantityNeeded) || 0) + roleQty;
    const nextAccepted = existing.acceptedCount + roleAccepted;
    const mergedSkills = Array.from(new Set([...existing.skills, ...roleSkills]));
    const nextRoleIds = Array.from(
      new Set([
        ...existing.roleIds,
        ...(role.roleIds && role.roleIds.length > 0 ? role.roleIds : [role.id]),
      ])
    );
    const nextUnfilledRoleIds = Array.from(
      new Set([
        ...existing.unfilledRoleIds,
        ...(role.unfilledRoleIds !== undefined
          ? role.unfilledRoleIds
          : roleAccepted === 0
          ? [role.id]
          : []),
      ])
    );

    // Prefer an open underlying role ID as primary so applications target an open row
    const existingWasOpen =
      existing.isOpen !== undefined
        ? existing.isOpen
        : existing.acceptedCount < (Number(existing.quantityNeeded) || 1);
    const preferredId = !existingWasOpen && isRoleOpen ? role.id : existing.id;

    groups.set(key, {
      ...existing,
      id: preferredId,
      description: existing.description || role.description,
      responsibilities: existing.responsibilities || role.responsibilities,
      skills: mergedSkills,
      quantityNeeded: nextQty,
      acceptedCount: nextAccepted,
      isOpen: nextAccepted < nextQty,
      roleIds: nextRoleIds,
      unfilledRoleIds: nextUnfilledRoleIds,
    });
  }

  return Array.from(groups.values());
}
