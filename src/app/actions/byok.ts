"use server";

import { AiProvider } from "@prisma/client";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { encryptApiKey } from "@/lib/crypto";
import {
  isAiProvider,
  ProviderKeyValidationError,
  validateProviderKey,
} from "@/lib/ai-provider";
import { syncCurrentUser } from "@/lib/currentUser";
import { prisma } from "@/lib/prisma";

type SaveApiKeyResult =
  | { success: true; provider: AiProvider; keyLastFour: string }
  | { success: false; error: string };

type RemoveApiKeyResult =
  | { success: true }
  | { success: false; error: string };

export async function saveUserApiKey(
  provider: AiProvider,
  rawKey: string,
): Promise<SaveApiKeyResult> {
  const { userId } = await auth();
  if (!userId) {
    return { success: false, error: "Sign in before saving an API key." };
  }

  if (!isAiProvider(provider)) {
    return { success: false, error: "Select a supported AI provider." };
  }

  const apiKey = typeof rawKey === "string" ? rawKey.trim() : "";
  if (!apiKey) {
    return { success: false, error: "Enter an API key." };
  }

  try {
    await validateProviderKey(provider, apiKey);
  } catch (error) {
    if (error instanceof ProviderKeyValidationError) {
      return { success: false, error: error.message };
    }

    return {
      success: false,
      error: "Unable to validate this API key. Please try again.",
    };
  }

  let encrypted: ReturnType<typeof encryptApiKey>;
  try {
    encrypted = encryptApiKey(apiKey);
  } catch {
    return {
      success: false,
      error: "The server encryption key is missing or invalid.",
    };
  }

  let user: Awaited<ReturnType<typeof syncCurrentUser>>;
  try {
    user = await syncCurrentUser();
  } catch {
    return {
      success: false,
      error: "Unable to load your account. Please try again.",
    };
  }

  if (!user || user.clerkUserId !== userId) {
    return {
      success: false,
      error: "Your account could not be found. Please refresh and try again.",
    };
  }

  const keyLastFour = apiKey.slice(-4);
  try {
    await prisma.user.update({
      where: { clerkUserId: userId },
      data: {
        aiProvider: provider,
        encryptedApiKey: encrypted.encryptedApiKey,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        keyLastFour,
      },
    });
  } catch {
    return {
      success: false,
      error: "Unable to save your API key. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  return { success: true, provider, keyLastFour };
}

export async function removeUserApiKey(): Promise<RemoveApiKeyResult> {
  const { userId } = await auth();
  if (!userId) {
    return { success: false, error: "Sign in before removing an API key." };
  }

  let user: Awaited<ReturnType<typeof syncCurrentUser>>;
  try {
    user = await syncCurrentUser();
  } catch {
    return {
      success: false,
      error: "Unable to load your account. Please try again.",
    };
  }

  if (!user || user.clerkUserId !== userId) {
    return {
      success: false,
      error: "Your account could not be found. Please refresh and try again.",
    };
  }

  try {
    await prisma.user.update({
      where: { clerkUserId: userId },
      data: {
        aiProvider: null,
        encryptedApiKey: null,
        iv: null,
        authTag: null,
        keyLastFour: null,
      },
    });
  } catch {
    return {
      success: false,
      error: "Unable to remove your API key. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  return { success: true };
}
