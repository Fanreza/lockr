import crypto from "node:crypto";

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed. Use POST." });
  }
  try {
    const body = await readBody(req);
    const urlStr = String(body.url || "").trim();
    const secret = String(body.secret || "").trim();
    const event = String(body.event || "wallet.created").trim();
    const appId = String(body.appId || "").trim();

    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch {
      return json(res, 400, { error: "Invalid webhook URL. Must start with https:// or http://localhost." });
    }
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp = parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (!isHttps && !isLocalHttp) {
      return json(res, 400, { error: "Webhook URL must use HTTPS (or http://localhost for local testing)." });
    }
    if (!secret) {
      return json(res, 400, { error: "Missing webhook signing secret." });
    }

    const payload = JSON.stringify({
      id: `evt_${crypto.randomBytes(8).toString("hex")}`,
      event,
      appId,
      createdAt: new Date().toISOString(),
      data: {
        test: true,
        source: "lockr.console",
      },
    });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${payload}`)
      .digest("hex");

    const t0 = Date.now();
    const upstream = await fetch(parsed.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Lockr-Webhooks/1.0",
        "X-Lockr-Timestamp": String(timestamp),
        "X-Lockr-Signature": `sha256=${signature}`,
      },
      body: payload,
      signal: AbortSignal.timeout(6000),
    });
    const latencyMs = Date.now() - t0;

    return json(res, 200, {
      ok: upstream.ok,
      status: upstream.status,
      latencyMs,
      signaturePrefix: `sha256=${signature.slice(0, 16)}...`,
      error: upstream.ok ? undefined : `Destination returned HTTP ${upstream.status}`,
    });
  } catch (err) {
    return json(res, 502, {
      ok: false,
      error: err instanceof Error ? err.message : "Webhook delivery failed.",
    });
  }
}
