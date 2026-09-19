import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { OAuth2 } from "./sdk";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/calendar.events",
] as const;

function encryptionKey(): Buffer {
  const hex = process.env.DAYPILOT_ENCRYPTION_KEY;
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) throw new AppError("GOOGLE_NOT_CONFIGURED", "Google is not configured", { details: "DAYPILOT_ENCRYPTION_KEY must be 64 hex characters" });
  return Buffer.from(hex, "hex");
}

export function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
}

export function decryptToken(value: string): string {
  const [ivPart, tagPart, dataPart] = value.split(".");
  if (!ivPart || !tagPart || !dataPart) throw new Error("Invalid encrypted token");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
}

export function oauthClient() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const redirect = process.env.GOOGLE_REDIRECT_URI ?? "http://127.0.0.1:3000/api/google/callback";
  if (!id || !secret) throw new AppError("GOOGLE_NOT_CONFIGURED", "Google is not configured", { details: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing" });
  return new OAuth2(id, secret, redirect);
}

export async function authorizedGoogleClient(userId: string) {
  const connection = await db.googleConnection.findUnique({ where: { userId } });
  if (!connection) throw new AppError("GOOGLE_DISCONNECTED", "Google is not connected", { details: "No stored Google connection. Connect Google in Settings." });
  const auth = oauthClient();
  auth.setCredentials({ refresh_token: decryptToken(connection.encryptedRefreshToken) });
  return auth;
}
