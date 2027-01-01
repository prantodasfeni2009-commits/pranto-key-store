import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const encryptionKey = Deno.env.get("CREDENTIAL_ENCRYPTION_KEY");
  if (!token || !url || !anonKey || !encryptionKey) return respond({ error: "Vault is not configured" }, 503);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser(token);
  if (authError || !user) return respond({ error: "Authentication required" }, 401);
  const { data: profile, error: profileError } = await userClient
    .from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError || profile?.role !== "owner") return respond({ error: "Owner access required" }, 403);

  let payload: { action?: string; value?: string; ciphertext?: string; iv?: string };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Invalid request body" }, 400);
  }
  if (!payload || !["encrypt", "decrypt"].includes(payload.action ?? "")) {
    return respond({ error: "Invalid vault action" }, 400);
  }

  try {
    const rawKey = fromBase64(encryptionKey);
    if (rawKey.byteLength !== 32) throw new Error("CREDENTIAL_ENCRYPTION_KEY must decode to 32 bytes");
    const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt", "decrypt"]);
    if (payload.action === "encrypt") {
      if (typeof payload.value !== "string" || payload.value.length > 4096) {
        return respond({ error: "Credential value is invalid" }, 400);
      }
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv }, key, new TextEncoder().encode(payload.value),
      );
      return respond({ ciphertext: toBase64(new Uint8Array(encrypted)), iv: toBase64(iv) });
    }
    if (typeof payload.ciphertext !== "string" || typeof payload.iv !== "string") {
      return respond({ error: "Encrypted credential is invalid" }, 400);
    }
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(payload.iv) }, key, fromBase64(payload.ciphertext),
    );
    return respond({ value: new TextDecoder().decode(decrypted) });
  } catch (error) {
    console.error("Credential vault operation failed", error);
    return respond({ error: "Could not process credential" }, 400);
  }
});
