import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = (origin?: string) => ({
  ...(origin ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
});

const json = (body: unknown, status = 200, origin?: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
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

async function googleRequest(url: string, token: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers || {});
  headers.set("Authorization", "Bearer " + token);
  const response = await fetch(url, { ...init, headers, redirect: "error", signal: AbortSignal.timeout(15000) });
  const raw = await response.text();
  if (raw.length > 2_000_000) throw new Error("Google API response exceeded the 2 MB safety limit.");
  let body: any = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch (_) { throw new Error("Google API returned invalid JSON."); }
  if (!response.ok) throw new Error(body?.error?.message || "Google API request failed (" + response.status + ").");
  return body;
}

function base64UrlUtf8(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function safeHeader(value: string) {
  return value.replace(/[\r\n]/g, " ").trim();
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || undefined;
  const allowedOrigins = (Deno.env.get("AIDYVLO_ALLOWED_ORIGINS") || "").split(",").map(value => value.trim()).filter(Boolean);
  if (origin && (!allowedOrigins.length || !allowedOrigins.includes(origin))) return json({ success: false, error: "Website origin is not approved." }, 403);
  const respond = (body: unknown, status = 200) => json(body, status, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return respond({ success: false, error: "Method not allowed." }, 405);
  if (!(req.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return respond({ success: false, error: "Content-Type must be application/json." }, 415);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return respond({ success: false, error: "Authentication required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !anonKey) return respond({ success: false, error: "Supabase function environment is incomplete." }, 500);

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: "Bearer " + jwt } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser(jwt);
    if (userError || !userData.user) return respond({ success: false, error: "Invalid or expired Aidyvlo session." }, 401);
    
    const { data: rateAllowed, error: rateError } = await supabase.rpc("aidyvlo_consume_rate_limit", {
      p_scope: "connector-gateway",
      p_limit: 30,
      p_window_seconds: 60,
    });
    if (rateError) {
      console.error("Rate limiter unavailable:", rateError.message.slice(0, 200));
      return respond({ success: false, error: "Security rate limiter is unavailable. Please retry later." }, 503);
    }
    if (rateAllowed !== true) {
      return respond({ success: false, error: "Too many requests. Please wait one minute and try again." }, 429);
    }

    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).length > 600_000) return respond({ success: false, error: "Request body exceeds the 600 KB safety limit." }, 413);
    let body: any;
    try { body = JSON.parse(rawBody); } catch (_) { return respond({ success: false, error: "Request body must be valid JSON." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return respond({ success: false, error: "Invalid request body." }, 400);
    const connector = String(body?.connector || "");
    const action = String(body?.action || "");
    const writeActions = new Set([
      "microsoft_create_draft", "microsoft_upload_file", "create_draft",
      "create_event", "upload_text_file", "create_document",
      "create_spreadsheet", "create_presentation"
    ]);
    if (writeActions.has(action) && body?.confirmed !== true) {
      return respond({ success: false, error: "User confirmation is required for this write action." }, 403);
    }
    const providerToken = String(body?.provider_token || "");
    if (!providerToken || providerToken.length > 12000) {
      return respond({ success: false, error: "Provider authorization token missing. Re-authorize the connector." }, 400);
    }

    const isMicrosoftConnector = ["Microsoft OneDrive", "Outlook", "Excel", "Word"].includes(connector);
    if (isMicrosoftConnector) {
      const graph = async (url: string, init: RequestInit = {}) => {
        const headers = new Headers(init.headers || {});
        headers.set("Authorization", "Bearer " + providerToken);
        const response = await fetch(url, { ...init, headers, redirect: "error", signal: AbortSignal.timeout(15000) });
        const raw = await response.text();
        if (raw.length > 2_000_000) throw new Error("Microsoft Graph response exceeded the 2 MB safety limit.");
        let data: any = {};
        try { data = raw ? JSON.parse(raw) : {}; } catch (_) { throw new Error("Microsoft Graph returned invalid JSON."); }
        if (!response.ok) throw new Error(data?.error?.message || "Microsoft Graph request failed (" + response.status + ").");
        return data;
      };

      if (action === "list_recent") {
        if (connector === "Outlook") {
          const result = await graph("https://graph.microsoft.com/v1.0/me/messages?$top=8&$select=id,subject,from,receivedDateTime,bodyPreview&$orderby=receivedDateTime%20desc");
          const items = (result.value || []).map((mail: Record<string, any>) => ({
            id: mail.id, subject: mail.subject || "(No subject)",
            from: mail.from?.emailAddress?.address || "",
            date: mail.receivedDateTime || "", snippet: mail.bodyPreview || "",
          }));
          return respond({ success: true, connector, action, items, count: items.length });
        }
        const result = await graph("https://graph.microsoft.com/v1.0/me/drive/root/children?$top=12&$select=id,name,size,lastModifiedDateTime,webUrl,file,folder&$orderby=lastModifiedDateTime%20desc");
        const items = (result.value || []).map((file: Record<string, any>) => ({
          id: file.id, name: file.name, size: file.size,
          modifiedTime: file.lastModifiedDateTime, webUrl: file.webUrl,
          mimeType: file.file?.mimeType || (file.folder ? "folder" : ""),
        }));
        return respond({ success: true, connector, action, items, count: items.length });
      }

      if (action === "microsoft_create_draft" && connector === "Outlook") {
        const subject = safeHeader(String(body?.subject || ""));
        const messageText = String(body?.message || "");
        const to = safeHeader(String(body?.to || ""));
        if (!subject || subject.length > 180 || !messageText.trim() || messageText.length > 20000 ||
            (to && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(to))) {
          return respond({ success: false, error: "Valid draft subject, message and optional recipient are required." }, 400);
        }
        const draft = await graph("https://graph.microsoft.com/v1.0/me/messages", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject, body: { contentType: "Text", content: messageText },
            ...(to ? { toRecipients: [{ emailAddress: { address: to } }] } : {}),
          }),
        });
        return respond({ success: true, connector, action, draft: { id: draft.id, subject: draft.subject, isDraft: draft.isDraft } });
      }

      if (action === "microsoft_upload_file" && ["Microsoft OneDrive", "Excel", "Word"].includes(connector)) {
        const name = safeHeader(String(body?.name || ""));
        const content = String(body?.content || "");
        const contentType = String(body?.content_type || "text/plain");
        if (!name || name.length > 180 || name.includes("/") || name.includes("\\") ||
            !content.trim() || content.length > 500000 ||
            !["text/plain", "text/csv", "text/html"].includes(contentType)) {
          return respond({ success: false, error: "Valid file name and text content are required; maximum size is 500 KB." }, 400);
        }
        const url = "https://graph.microsoft.com/v1.0/me/drive/root:/" + encodeURIComponent(name) + ":/content";
        const uploaded = await graph(url, {
          method: "PUT", headers: { "Content-Type": contentType }, body: content,
        });
        return respond({ success: true, connector, action, file: {
          id: uploaded.id, name: uploaded.name, webUrl: uploaded.webUrl,
          size: uploaded.size,
        } });
      }
      return respond({ success: false, error: "Unsupported Microsoft connector action." }, 400);
    }

    if (action === "create_draft" && connector === "Gmail") {
      const to = safeHeader(String(body?.to || ""));
      const subject = safeHeader(String(body?.subject || ""));
      const messageText = String(body?.message || "");
      if (to && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return respond({ success: false, error: "Recipient email format invalid." }, 400);
      if (!subject || subject.length > 180 || !messageText.trim() || messageText.length > 20000) {
        return respond({ success: false, error: "Subject and message are required; keep them within the allowed length." }, 400);
      }
      const encodedSubject = "=?UTF-8?B?" + btoa(String.fromCharCode(...new TextEncoder().encode(subject))) + "?=";
      const rawEmail = (to ? "To: " + to + "\r\n" : "") +
        "Subject: " + encodedSubject + "\r\n" +
        "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n" +
        messageText.replace(/\r?\n/g, "\r\n");
      const result = await googleRequest("https://gmail.googleapis.com/gmail/v1/users/me/drafts", providerToken, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: { raw: base64UrlUtf8(rawEmail) } }),
      });
      return respond({ success: true, connector, action, draftId: result.id });
    }

    if (action === "create_event" && connector === "Google Calendar") {
      const summary = safeHeader(String(body?.summary || ""));
      const start = String(body?.start || "");
      const end = String(body?.end || "");
      const description = String(body?.description || "");
      if (!summary || summary.length > 200 || !Number.isFinite(Date.parse(start)) ||
          !Number.isFinite(Date.parse(end)) || Date.parse(end) <= Date.parse(start) || description.length > 4000) {
        return respond({ success: false, error: "Event title, valid start/end times and description are required." }, 400);
      }
      const event = await googleRequest("https://www.googleapis.com/calendar/v3/calendars/primary/events", providerToken, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary, description,
          start: { dateTime: start },
          end: { dateTime: end },
        }),
      });
      return respond({ success: true, connector, action, event: { id: event.id, summary: event.summary, htmlLink: event.htmlLink } });
    }

    if (action === "upload_text_file" && connector === "Google Drive") {
      const name = safeHeader(String(body?.name || ""));
      const fileContent = String(body?.content || "");
      if (!name || name.length > 180 || !fileContent.trim() || fileContent.length > 500000) {
        return respond({ success: false, error: "File name and content are required; maximum content size is 500 KB." }, 400);
      }
      const boundary = "aidyvlo_" + crypto.randomUUID().replace(/-/g, "");
      const metadata = JSON.stringify({ name, mimeType: "text/plain" });
      const multipart = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        metadata + "\r\n--" + boundary + "\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" +
        fileContent + "\r\n--" + boundary + "--";
      const file = await googleRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType", providerToken, {
        method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body: multipart,
      });
      return respond({ success: true, connector, action, file: { id: file.id, name: file.name, mimeType: file.mimeType } });
    }

    if (action === "create_document" && connector === "Google Docs") {
      const title = String(body?.title || "").trim();
      const content = String(body?.content || "");
      if (!title || title.length > 180 || !content.trim() || content.length > 50000) {
        return respond({ success: false, error: "Document title and content are required; maximum content size is 50 KB." }, 400);
      }
      const doc = await googleRequest("https://docs.googleapis.com/v1/documents", providerToken, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      await googleRequest("https://docs.googleapis.com/v1/documents/" + encodeURIComponent(doc.documentId) + ":batchUpdate", providerToken, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requests: [{ insertText: { location: { index: 1 }, text: content } }] }),
      });
      return respond({ success: true, connector, action, document: { documentId: doc.documentId, title: doc.title } });
    }

    if (action === "create_spreadsheet" && connector === "Google Sheets") {
      const title = String(body?.title || "").trim();
      const values = body?.values;
      if (!title || title.length > 180 || !Array.isArray(values) || !values.length || values.length > 500 ||
          values.some((row: unknown) => !Array.isArray(row) || row.length > 30 ||
            row.some((cell: unknown) => !["string", "number", "boolean"].includes(typeof cell)))) {
        return respond({ success: false, error: "Provide a title and a table of up to 500 rows and 30 columns." }, 400);
      }
      const spreadsheet = await googleRequest("https://sheets.googleapis.com/v4/spreadsheets", providerToken, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ properties: { title } }),
      });
      const sheetTitle = spreadsheet.sheets?.[0]?.properties?.title || "Sheet1";
      const range = "'" + String(sheetTitle).replace(/'/g, "''") + "'!A1";
      await googleRequest("https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(spreadsheet.spreadsheetId) +
        "/values/" + encodeURIComponent(range) + "?valueInputOption=USER_ENTERED", providerToken, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values }),
      });
      return respond({ success: true, connector, action, spreadsheet: {
        spreadsheetId: spreadsheet.spreadsheetId, title: spreadsheet.properties?.title || title,
        spreadsheetUrl: spreadsheet.spreadsheetUrl,
      } });
    }

    if (action === "create_presentation" && connector === "Google Slides") {
      const title = String(body?.title || "").trim();
      const content = String(body?.content || "");
      if (!title || title.length > 180 || !content.trim() || content.length > 20000) {
        return respond({ success: false, error: "Presentation title and first slide text are required; maximum text size is 20 KB." }, 400);
      }
      const presentation = await googleRequest("https://slides.googleapis.com/v1/presentations", providerToken, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const slideId = "aidyvlo_slide_" + crypto.randomUUID().replace(/-/g, "");
      const shapeId = "aidyvlo_text_" + crypto.randomUUID().replace(/-/g, "");
      await googleRequest("https://slides.googleapis.com/v1/presentations/" + encodeURIComponent(presentation.presentationId) + ":batchUpdate", providerToken, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requests: [
          { createSlide: { objectId: slideId, slideLayoutReference: { predefinedLayout: "BLANK" } } },
          { createShape: { objectId: shapeId, shapeType: "TEXT_BOX", elementProperties: {
            pageObjectId: slideId,
            size: { width: { magnitude: 600, unit: "PT" }, height: { magnitude: 300, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 45, translateY: 60, unit: "PT" },
          } } },
          { insertText: { objectId: shapeId, text: content } },
        ] }),
      });
      return respond({ success: true, connector, action, presentation: {
        presentationId: presentation.presentationId, title: presentation.title,
        presentationUrl: "https://docs.google.com/presentation/d/" + presentation.presentationId + "/edit",
      } });
    }

    if (action !== "list_recent" || !endpoints[connector]) {
      return respond({ success: false, error: "Unsupported connector action." }, 400);
    }

    let items: Record<string, unknown>[] = [];
    if (connector === "Gmail") {
      const list = await googleRequest(endpoints[connector], providerToken);
      const messages = Array.isArray(list.messages) ? list.messages.slice(0, 8) : [];
      items = await Promise.all(messages.map(async (message: { id?: string }) => {
        if (!message.id) return {};
        const detail = await googleRequest(
          "https://gmail.googleapis.com/gmail/v1/users/me/messages/" + encodeURIComponent(message.id) +
            "?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date",
          providerToken,
        );
        const headers = detail.payload?.headers || [];
        const header = (key: string) => headers.find((h: { name?: string }) => h.name?.toLowerCase() === key.toLowerCase())?.value || "";
        return { id: detail.id, subject: header("Subject") || "(No subject)", from: header("From"), date: header("Date"), snippet: detail.snippet || "" };
      }));
    } else {
      const result = await googleRequest(endpoints[connector], providerToken);
      if (connector === "Google Calendar" || connector === "Google Meet") {
        items = (result.items || []).map((event: Record<string, unknown>) => ({
          id: event.id, summary: event.summary || "(Untitled event)",
          start: (event.start as Record<string, unknown> | undefined)?.dateTime || (event.start as Record<string, unknown> | undefined)?.date || "",
          status: event.status || "",
        }));
      } else items = result.files || [];
    }

    return respond({ success: true, connector, action, items, count: items.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected connector error.";
    const status = /invalid|expired|unauthorized|token/i.test(message) ? 401 : 502;
    console.error("Connector gateway request failed:", message.slice(0, 300));
    return respond({ success: false, error: status === 401 ? "Provider authorization is invalid or expired. Reconnect the account." : "Connector request failed. Check function logs." }, status);
  }
});
