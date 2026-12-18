import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Server-issued voter ids for the anonymous audience poll.
 *
 * The audience is anonymous, so no server can tell two devices from one
 * device that cleared its storage. What this prevents is minting voters for
 * free: a vote only counts when its id was issued by the rate-limited HTTP
 * route, so ballot stuffing (for example over many reconnecting sockets) is
 * bounded by the per-IP issuance quota instead of being unbounded.
 *
 * The HMAC key is the session's stored host token hash, as for the Slidev
 * runtime capability: a 256-bit secret that never leaves the backend.
 * Format: `<nonce>.<signature>`, both base64url.
 */
const voterIdPattern = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

const sign = (hostTokenHash: string, sessionId: string, nonce: string) =>
  createHmac("sha256", Buffer.from(hostTokenHash, "hex"))
    .update(`poll-voter:v1:${sessionId}:${nonce}`)
    .digest("base64url");

export function issuePollVoterId(hostTokenHash: string, sessionId: string) {
  const nonce = randomBytes(16).toString("base64url");
  return `${nonce}.${sign(hostTokenHash, sessionId, nonce)}`;
}

export function verifyPollVoterId(
  hostTokenHash: string,
  sessionId: string,
  voterId: string | undefined,
): voterId is string {
  const match = voterId ? voterIdPattern.exec(voterId) : null;
  if (!match) return false;
  const expected = Buffer.from(sign(hostTokenHash, sessionId, match[1]!));
  const received = Buffer.from(match[2]!);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}
