import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const endpoints: Record<string, string> = {
  "Google Drive": "https://www.googleapis.com/drive/v3/files?pageSize=10&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime)",
  "Google Docs": "https://www.googleapis.com/drive/v3/files?q=mimeType%3D'application%2Fvnd.google-apps.document'&pageSize=10&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)",
  "Google Sheets": "https://www.googleapis.com/drive/v3/files?q=mimeType%3D'application%2Fvnd.google-apps.spreadsheet'&pageSize=10&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)",
  "Google Slides": "https://www.googleapis.com/drive/v3/files?q=mimeType%3D'application%2Fvnd.google-apps.presentation'&pageSize=10&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)",
  "Gmail": "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8",
  "Google Calendar": "https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=10&orderBy=startTime&singleEvents=true",
  "Google Meet": "https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=10&orderBy=startTime&singleEvents=true",
};

async function googleGet(url: string, token: string) {
  const response = await fetch(url, { headers: { Authorization: "Bearer " + token } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body?.error?.message || "Google API request failed (" + response.status + ").");
  }
  return body;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\\s+/i, "");
    if (!jwt) return json({ success: false, error: "Authentication required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !anonKey) return json({ success: false, error: "Supabase function environment is incomplete." }, 500);

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: "Bearer " + jwt } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser(jwt);
    if (userError || !userData.user) return json({ success: false, error: "Invalid or expired Aidyvlo session." }, 401);

    const body = await req.json();
    const connector = String(body?.connector || "");
    const action = String(body?.action || "");
    const providerToken = String(body?.provider_token || "");
    if (action !== "list_recent" || !endpoints[connector]) {
      return json({ success: false, error: "Unsupported connector action." }, 400);
    }
    if (!providerToken || providerToken.length > 12000) {
      return json({ success: false, error: "Google authorization token missing. Re-authorize the connector." }, 400);
    }

    let items: Record<string, unknown>[] = [];
    if (connector === "Gmail") {
      const list = await googleGet(endpoints[connector], providerToken);
      const messages = Array.isArray(list.messages) ? list.messages.slice(0, 8) : [];
      items = await Promise.all(messages.map(async (message: { id?: string }) => {
        if (!message.id) return {};
        const detail = await googleGet(
          "https://gmail.googleapis.com/gmail/v1/users/me/messages/" +
            encodeURIComponent(message.id) +
            "?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date",
          providerToken,
        );
        const headers = detail.payload?.headers || [];
        const header = (key: string) => headers.find((h: { name?: string }) => h.name?.toLowerCase() === key.toLowerCase())?.value || "";
        return { id: detail.id, subject: header("Subject") || "(No subject)", from: header("From"), date: header("Date"), snippet: detail.snippet || "" };
      }));
    } else {
      const result = await googleGet(endpoints[connector], providerToken);
      if (connector === "Google Calendar" || connector === "Google Meet") {
        items = (result.items || []).map((event: Record<string, unknown>) => ({
          id: event.id,
          summary: event.summary || "(Untitled event)",
          start: (event.start as Record<string, unknown> | undefined)?.dateTime || (event.start as Record<string, unknown> | undefined)?.date || "",
          status: event.status || "",
        }));
      } else {
        items = result.files || [];
      }
    }

    return json({ success: true, connector, action, items, count: items.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected connector error.";
    const status = /invalid|expired|unauthorized|token/i.test(message) ? 401 : 502;
    return json({ success: false, error: message }, status);
  }
});
