/**
 * Translates raw WebAuthn, RPC, HTTP, and Gno VM errors into concise,
 * human-readable messages for end-users and developers.
 */
export function formatReadableError(err: unknown, fallback = "Action failed. Please try again."): string {
  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
        ? err.message
        : fallback;

  const msg = (raw || fallback).trim();
  const lower = msg.toLowerCase();

  // WebAuthn / Passkey browser errors
  if (lower.includes("notallowederror") || lower.includes("canceled") || lower.includes("cancelled") || lower.includes("timed out")) {
    return "Passkey confirmation was canceled or timed out. Click again and approve with TouchID, FaceID, or Windows Hello.";
  }
  if (lower.includes("securityerror") || lower.includes("invalid domain") || lower.includes("relying party")) {
    return "Passkeys require http://localhost or HTTPS. Open the app on http://localhost:5173 instead of an IP address.";
  }
  if (lower.includes("not supported") || lower.includes("publickeycredential")) {
    return "This browser or device does not support hardware Passkeys.";
  }

  // Network / API errors
  if (lower.includes("enotfound") || lower.includes("fetch failed") || lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return "Unable to reach the server right now. Check your connection or verify the local server and database configuration.";
  }
  if (lower.includes("429") || lower.includes("rate limit")) {
    return "Too many requests in a short time. Wait a few seconds and try again.";
  }
  if (lower.includes("503") || lower.includes("relayer wallet unavailable")) {
    return "Gasless relayer is not configured on this server. Check your relayer environment settings.";
  }

  // On-chain Gno VM / Vault errors
  if (lower.includes("account already exists")) {
    return "That smart account handle is already taken on-chain. Pick a different handle.";
  }
  if (lower.includes("account not found")) {
    return "Smart account was not found on-chain. Create the Passkey wallet first.";
  }
  if (lower.includes("insufficient")) {
    return "Insufficient balance to complete this transfer. Lower the amount or fund the account first.";
  }
  if (lower.includes("session key not found") || lower.includes("revoked")) {
    return "This session key does not exist or has already been revoked.";
  }
  if (lower.includes("exceeds max") || lower.includes("allowance")) {
    return "Transfer amount exceeds the session key spending cap or remaining allowance.";
  }
  if (lower.includes("expired")) {
    return "This session key has expired. Authorize a new session key to continue.";
  }
  if (lower.includes("invalid signature") || lower.includes("verification failed")) {
    return "Cryptographic signature verification failed. Retry signing with the same Passkey.";
  }

  // Clean up verbose Gno VM panic stack traces if present
  const panicMatch = msg.match(/panic:\s*([^\n]+)/i);
  if (panicMatch?.[1]) {
    return `On-chain rejection: ${panicMatch[1].trim()}`;
  }
  const traceMatch = msg.match(/0\s+\S+\s+-\s+([^\n]+)/);
  if (traceMatch?.[1]) {
    return traceMatch[1].trim();
  }

  // Avoid dumping giant multi-line stack traces into UI banners
  const firstLine = msg.split("\n")[0].trim();
  return firstLine.length > 180 ? `${firstLine.slice(0, 177)}...` : firstLine || fallback;
}
