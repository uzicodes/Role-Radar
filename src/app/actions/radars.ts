"use server";

import { revalidatePath } from "next/cache";
import { syncCurrentUser } from "@/lib/currentUser";
import { prisma } from "@/lib/prisma";

const MAX_RADAR_TITLE_LENGTH = 120;
const MAX_RADAR_TERMS = 20;
const MAX_RADAR_TERM_LENGTH = 80;

function normalizeTerms(value: unknown): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length > MAX_RADAR_TERMS ||
    value.some((term) => typeof term !== "string")
  ) {
    return null;
  }

  const terms = value
    .map((term: string) => term.trim())
    .filter(Boolean);

  if (terms.some((term) => term.length > MAX_RADAR_TERM_LENGTH)) {
    return null;
  }

  return [...new Map(terms.map((term) => [term.toLowerCase(), term])).values()];
}

export async function createRadar(
  rawTitle: unknown,
  rawKeywords: unknown,
  rawLocations: unknown,
  rawRemoteOnly: unknown,
): Promise<
  | { success: true }
  | { success: false; error: string }
> {
  if (
    typeof rawTitle !== "string" ||
    !rawTitle.trim() ||
    rawTitle.trim().length > MAX_RADAR_TITLE_LENGTH
  ) {
    return {
      success: false,
      error: `Enter a radar title of up to ${MAX_RADAR_TITLE_LENGTH} characters.`,
    };
  }

  const keywords = normalizeTerms(rawKeywords);
  const locations = normalizeTerms(rawLocations);
  if (!keywords || !locations) {
    return {
      success: false,
      error: "Use up to 20 keywords and locations, each up to 80 characters.",
    };
  }

  if (typeof rawRemoteOnly !== "boolean") {
    return { success: false, error: "Choose whether this radar is remote only." };
  }

  let user: Awaited<ReturnType<typeof syncCurrentUser>>;
  try {
    user = await syncCurrentUser();
  } catch {
    return { success: false, error: "Unable to load your account." };
  }

  if (!user) {
    return { success: false, error: "Sign in before creating a radar." };
  }

  try {
    await prisma.radar.create({
      data: {
        userId: user.id,
        title: rawTitle.trim(),
        keywords,
        locations,
        remoteOnly: rawRemoteOnly,
      },
    });
  } catch {
    return { success: false, error: "Unable to create this radar." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function toggleRadarActive(
  rawRadarId: unknown,
): Promise<
  | { success: true; isActive: boolean }
  | { success: false; error: string }
> {
  if (typeof rawRadarId !== "string" || !rawRadarId.trim()) {
    return { success: false, error: "Select a valid radar." };
  }

  let user: Awaited<ReturnType<typeof syncCurrentUser>>;
  try {
    user = await syncCurrentUser();
  } catch {
    return { success: false, error: "Unable to load your account." };
  }

  if (!user) {
    return { success: false, error: "Sign in before updating a radar." };
  }

  try {
    const radar = await prisma.radar.findFirst({
      where: { id: rawRadarId, userId: user.id },
      select: { isActive: true },
    });
    if (!radar) {
      return { success: false, error: "Radar not found." };
    }

    const isActive = !radar.isActive;
    const updated = await prisma.radar.updateMany({
      where: { id: rawRadarId, userId: user.id, isActive: radar.isActive },
      data: { isActive },
    });

    if (updated.count !== 1) {
      return {
        success: false,
        error: "This radar changed. Refresh and try again.",
      };
    }

    revalidatePath("/dashboard");
    return { success: true, isActive };
  } catch {
    return { success: false, error: "Unable to update this radar." };
  }
}

export async function deleteRadar(
  rawRadarId: unknown,
): Promise<{ success: true } | { success: false; error: string }> {
  if (typeof rawRadarId !== "string" || !rawRadarId.trim()) {
    return { success: false, error: "Select a valid radar." };
  }

  let user: Awaited<ReturnType<typeof syncCurrentUser>>;
  try {
    user = await syncCurrentUser();
  } catch {
    return { success: false, error: "Unable to load your account." };
  }

  if (!user) {
    return { success: false, error: "Sign in before deleting a radar." };
  }

  try {
    const deleted = await prisma.radar.deleteMany({
      where: { id: rawRadarId, userId: user.id },
    });
    if (deleted.count !== 1) {
      return { success: false, error: "Radar not found." };
    }
  } catch {
    return { success: false, error: "Unable to delete this radar." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}
