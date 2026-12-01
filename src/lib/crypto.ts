import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ENCRYPTION_ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

export interface EncryptedKeyPayload {
  encryptedApiKey: string;
  iv: string;
  authTag: string;
}

function getEncryptionKey(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET;

  if (!secret || !/^[\da-f]{64}$/i.test(secret)) {
    throw new Error("ENCRYPTION_SECRET must be a 64-character hexadecimal string.");
  }

  return Buffer.from(secret, "hex");
}

export function encryptApiKey(apiKey: string): EncryptedKeyPayload {
  if (!apiKey) {
    throw new Error("An API key is required for encryption.");
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ENCRYPTION_ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(apiKey, "utf8"),
    cipher.final(),
  ]);

  return {
    encryptedApiKey: encrypted.toString("base64"),
    iv: iv.toString("hex"),
    authTag: cipher.getAuthTag().toString("hex"),
  };
}

/**
 * Decrypts a stored AES-256-GCM API key payload in memory.
 */
export function decryptApiKey({
  encryptedApiKey,
  iv,
  authTag,
}: EncryptedKeyPayload): string {
  if (!encryptedApiKey || !iv || !authTag) {
    throw new Error("Encrypted API key payload is incomplete.");
  }

  const decipher = createDecipheriv(
    ENCRYPTION_ALGORITHM,
    getEncryptionKey(),
    Buffer.from(iv, "hex"),
  );
  decipher.setAuthTag(Buffer.from(authTag, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedApiKey, "base64")),
    decipher.final(),
  ]);

  const apiKey = decrypted.toString("utf8").trim();
  if (!apiKey) {
    throw new Error("Decrypted API key is empty.");
  }

  return apiKey;
}
