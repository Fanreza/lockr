import {
  checkSameOrigin,
  clearSessionCookie,
  getAuthedUser,
  getServerConfig,
  readJsonBody,
  sendJson,
  setSessionCookie,
} from "./_lib.mjs";

export default async function handler(req, res) {
  const { url, key, configured } = getServerConfig();

  if (req.method === "GET") {
    if (!configured) return sendJson(res, 200, { configured: false, user: null });
    const user = await getAuthedUser(req);
    return sendJson(res, 200, {
      configured: true,
      user: user ? { id: user.id, email: user.email } : null,
    });
  }

  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  if (!checkSameOrigin(req)) return sendJson(res, 403, { error: "Forbidden origin" });
  if (!configured) return sendJson(res, 503, { error: "Cloud auth not configured" });

  let body;
  try {
    body = await readJsonBody(req);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }

  const action = String(body.action || "");

  if (action === "signout") {
    clearSessionCookie(res, req);
    return sendJson(res, 200, { ok: true });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!email || !email.includes("@") || password.length < 6) {
    return sendJson(res, 400, { error: "Valid email and password (min 6 chars) required." });
  }

  if (action === "signup") {
    const r = await fetch(`${url}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return sendJson(res, r.status, { error: data.msg || data.error_description || "Sign-up failed" });
    }
    const token = data.access_token || data.session?.access_token;
    const u = data.user || data.session?.user;
    if (token && u?.id) {
      setSessionCookie(res, token, req);
      return sendJson(res, 200, { user: { id: u.id, email: u.email || email } });
    }
    return sendJson(res, 200, {
      user: null,
      message: `Verification email sent to ${email}. Confirm your inbox, then sign in.`,
    });
  }

  if (action === "signin") {
    const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.access_token || !data.user?.id) {
      return sendJson(res, 401, { error: data.error_description || data.msg || "Invalid credentials" });
    }
    setSessionCookie(res, data.access_token, req);
    return sendJson(res, 200, { user: { id: data.user.id, email: data.user.email || email } });
  }

  return sendJson(res, 400, { error: "Unsupported action" });
}
