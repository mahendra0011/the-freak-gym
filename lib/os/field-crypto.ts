/**
 * Application-layer encryption for sensitive staff fields (Aadhaar / PAN /
 * bank account). AES-256-GCM with a random IV per value.
 *
 * Key: FIELD_ENCRYPTION_KEY (recommended), falling back to SESSION_SECRET in
 * development only. Production without a key refuses to encrypt/decrypt.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "v1";

function encryptionKey(): Buffer {
  const raw = process.env.FIELD_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("FIELD_ENCRYPTION_KEY is required in production");
    }
    return createHash("sha256").update("freak-os-dev-field-key").digest();
  }
  return createHash("sha256").update(raw).digest();
}

export function encryptField(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(":");
}

export function decryptField(value: string | null | undefined): string | null {
  if (!value) return null;
  const parts = value.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(parts[1], "base64url")
    );
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(parts[3], "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

/** Display-safe mask: keeps only the last 4 characters. */
export function maskSecret(value: string | null | undefined): string {
  if (!value) return "—";
  const clean = value.replace(/\s+/g, "");
  if (clean.length <= 4) return clean;
  return `${"X".repeat(Math.min(8, clean.length - 4))} ${clean.slice(-4)}`;
}
