import { createCipheriv, randomBytes } from "node:crypto";

const ENCRYPTION_ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET;

  if (!secret || !/^[\da-f]{64}$/i.test(secret)) {
    throw new Error("ENCRYPTION_SECRET must be a 64-character hexadecimal string.");
  }

  return Buffer.from(secret, "hex");
}

export function encryptApiKey(apiKey: string) {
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
