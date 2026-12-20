
(() => {
"use strict";

const URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
const KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
const FUNCTION = "aidyvlo-ai";

let db = null;
let user = null;
let mode = "login";
let busy = false;

const $ = id => document.getElementById(id);
const say = (id, text) => {
  const el = $(id);
  if (el) el.textContent = String(text ?? "");
};
const show = id => $(id)?.classList.remove("hidden");
const hide = id => $(id)?.classList.add("hidden");
const newId = () => crypto.randomUUID
  ? crypto.randomUUID()
  : "req-" + Date.now() + Math.random().toString(36).slice(2);

function setButton(id, disabled, text) {
  const b = $(id);
  if (!b) return;
  if (disabled) {
    b.dataset.oldText = b.textContent;
    b.disabled = true;
    if (text) b.textContent = text;
  } else {
    b.disabled = false;
    if (b.dataset.oldText) b.textContent = b.dataset.oldText;
  }
}

function errorMessage(e) {
  const m = e?.message || String(e);
  if (m.toLowerCase().includes("invalid login credentials"))
    return "Email ya password galat hai.";
  if (m.toLowerCase().includes("email not confirmed"))
    return "Email confirmation pending hai. Inbox check karein.";
  if (m.toLowerCase().includes("user already registered"))
    return "Account pehle se bana hai. Login karein.";
  return m;
}

// Static interface controls work even if Supabase is unavailable.
function navigate(name) {
  document.querySelectorAll(".tool").forEach(el => {
    el.classList.toggle("active", el.id === name);
  });
  document.querySelectorAll("[data-tab]").forEach(el => {
    el.classList.toggle("active", el.dataset.tab === name);
  });
  say("app-message", "");
}

document.addEventListener("DOMContentLoaded", () => {
  $("year").textContent = new Date().getFullYear();

  $("toggle-password").addEventListener("click", () => {
    const p = $("password");
    p.type = p.type === "password" ? "text" : "password";
    $("toggle-password").textContent =
      p.type === "password" ? "Show" : "Hide";
  });

  $("login-tab").addEventListener("click", () => setMode("login"));
  $("signup-tab").addEventListener("click", () => setMode("signup"));

  document.querySelectorAll("[data-tab]").forEach(b =>
    b.addEventListener("click", () => navigate(b.dataset.tab))
  );

  document.querySelectorAll("[data-go]").forEach(b =>
    b.addEventListener("click", () => navigate(b.dataset.go))
  );

  document.querySelectorAll(".social-btn").forEach(b =>
    b.addEventListener("click", () => {
      say("social-result",
        b.dataset.platform +
        " connection abhi configured nahi hai. Official OAuth app aur secure backend setup required hai. Password yahan enter na karein.");
    })
  );

  // If SDK did not load, the static controls still work.
  if (!window.supabase?.createClient) {
    say("auth-message",
      "Supabase library load nahi hui. Internet/CDN connection check karein. Show/Hide aur navigation phir bhi kaam karne chahiye.");
    return;
  }

  try {
    db = window.supabase.createClient(URL, KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  } catch (e) {
    say("auth-message", "Supabase setup error: " + errorMessage(e));
    return;
  }

  $("auth-form").addEventListener("submit", authenticate);
  $("logout").addEventListener("click", logout);

  $("chat-btn").addEventListener("click", chat);
  $("coding-btn").addEventListener("click", coding);
  $("research-btn").addEventListener("click", research);
  $("image-btn").addEventListener("click", image);
  $("video-btn").addEventListener("click", video);
  $("audio-btn").addEventListener("click", audio);
  $("save-project").addEventListener("click", saveProject);

  db.auth.onAuthStateChange((event, session) => {
    if (session?.user) dashboard(session.user);
    else if (event === "SIGNED_OUT") loggedOut();
  });

  initialize();
});

function setMode(next) {
  mode = next;
  $("login-tab").classList.toggle("active", mode === "login");
  $("signup-tab").classList.toggle("active", mode === "signup");
  $("name-field").classList.toggle("hidden", mode !== "signup");
  $("auth-submit").textContent =
    mode === "signup" ? "Create account" : "Login";
  say("auth-message", "");
}

async function initialize() {
  try {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    if (data.session?.user) dashboard(data.session.user);
  } catch (e) {
    say("auth-message", "Session error: " + errorMessage(e));
  }
}

async function authenticate(event) {
  event.preventDefault();
  if (busy) return;

  const email = $("email").value.trim();
  const password = $("password").value;
  const name = $("name").value.trim();

  if (!email || password.length < 6) {
    say("auth-message", "Valid email aur kam se kam 6 character password dein.");
    return;
  }

  busy = true;
  setButton("auth-submit", true, "Please wait...");

  try {
    let result;

    if (mode === "signup") {
      result = await db.auth.signUp({
        email,
        password,
        options: { data: { display_name: name } }
      });
    } else {
      result = await db.auth.signInWithPassword({ email, password });
    }

    if (result.error) throw result.error;

    if (result.data.session && result.data.user) {
      dashboard(result.data.user);
      say("auth-message", "Login successful.");
    } else if (mode === "signup") {
      say("auth-message",
        "Account created. Email confirmation required ho sakta hai. Inbox check karein, phir login karein.");
    } else {
      say("auth-message", "Session nahi mili. Dobara login karein.");
    }
  } catch (e) {
    say("auth-message", errorMessage(e));
  } finally {
    busy = false;
    setButton("auth-submit", false);
    $("auth-submit").textContent =
      mode === "signup" ? "Create account" : "Login";
  }
}

function dashboard(u) {
  user = u;
  hide("auth");
  show("dashboard");
  show("user-area");
  say("user-email", u.email || "");
  say("welcome",
    u.user_metadata?.display_name ||
    u.email?.split("@")[0] || "Creator");
  loadCredits();
  loadProjects();
}

function loggedOut() {
  user = null;
  hide("dashboard");
  hide("user-area");
  show("auth");
}

async function logout() {
  try {
    const { error } = await db.auth.signOut();
    if (error) throw error;
    loggedOut();
    say("auth-message", "You are logged out.");
  } catch (e) {
    say("app-message", errorMessage(e));
  }
}

async function invoke(body) {
  if (!db || !user) throw new Error("Please login first.");

  const { data: session, error: sessionError } =
    await db.auth.getSession();
  if (sessionError) throw sessionError;

  if (!session.session?.access_token)
    throw new Error("Login session expire ho gayi. Dobara login karein.");

  const { data, error } = await db.functions.invoke(FUNCTION, {
    body: { ...body, request_id: body.request_id || newId() }
  });

  if (error) {
    let detail = error.message || "Function request failed";
    try {
      if (error.context) {
        const response = await error.context.json();
        detail = response.error || response.message || detail;
      }
    } catch (_) {}
    throw new Error(detail);
  }

  if (!data) throw new Error("Server se empty response mila.");
  if (data.success === false)
    throw new Error(data.error || data.message || "Request failed.");

  if (data.balance !== undefined) say("credits", data.balance);
  else loadCredits();

  return data;
}

async function loadCredits() {
  if (!user) return;
  try {
    const { data, error } = await db
      .from("aidyvlo_credit_wallets")
      .select("balance")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw error;
    say("credits", data ? data.balance : "—");
  } catch (e) {
    console.warn("Credits:", e.message);
  }
}

async function runText(prompt, resultId, buttonId, instruction = "") {
  if (!prompt.trim()) {
    say("app-message", "Pehle prompt likhein.");
    return;
  }

  setButton(buttonId, true, "Working...");
  show(resultId);
  say(resultId, "Aidyvlo is working...");

  try {
    const data = await invoke({
      action: "chat",
      prompt: instruction + prompt
    });

    const answer =
      data.result ?? data.text ?? data.output ??
      data.content ?? data.choices?.[0]?.message?.content ??
      JSON.stringify(data, null, 2);

    say(resultId, answer);
    say("app-message", "Completed successfully.");
  } catch (e) {
    say(resultId, "Error: " + errorMessage(e));
    say("app-message", errorMessage(e));
  } finally {
    setButton(buttonId, false);
  }
}

function chat() {
  runText($("chat-prompt").value, "chat-result", "chat-btn");
}
function coding() {
  runText($("coding-prompt").value, "coding-result", "coding-btn",
    "Act as a careful software coding assistant. Explain code and provide complete code when requested.\n\n");
}
function research() {
  runText($("research-prompt").value, "research-result", "research-btn",
    "Act as a research assistant. Give structured explanations and clearly state uncertainty. Do not invent sources. No live browsing is available.\n\n");
}

function findUrl(obj, type, depth = 0) {
  if (depth > 10 || obj == null) return null;

  if (typeof obj === "string") {
    if (type === "image" &&
      (/^https?:\/\//i.test(obj) || /^data:image\//i.test(obj))) return obj;
    if (type === "video" &&
      (/^https?:\/\//i.test(obj) || /^data:video\//i.test(obj))) return obj;
    if (type === "audio" &&
      (/^https?:\/\//i.test(obj) || /^data:audio\//i.test(obj))) return obj;
    return null;
  }

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findUrl(item, type, depth + 1);
      if (found) return found;
    }
    return null;
  }

  if (typeof obj === "object") {
    for (const key of [
      "url", "image_url", "video_url", "audio_url", "result_url",
      "result", "output", "data", "content", "images", "videos",
      "choices", "message", "parts", "candidates"
    ]) {
      if (obj[key] !== undefined) {
        const found = findUrl(obj[key], type, depth + 1);
        if (found) return found;
      }
    }
  }
  return null;
}

async function image() {
  const prompt = $("image-prompt").value.trim();
  if (!prompt) return say("app-message", "Image prompt likhein.");

  setButton("image-btn", true, "Generating...");
  show("image-result");
  say("image-result", "Generating image...");

  try {
    const data = await invoke({ action: "image", prompt });
    const url = data.image_url || data.url || findUrl(data, "image");
    const box = $("image-result");
    box.replaceChildren();

    if (!url) {
      box.textContent = "Image URL response mein nahi mila. Function logs check karein.";
      console.log("Image response", data);
      return;
    }

    const img = document.createElement("img");
    img.src = url;
    img.alt = "Generated image";
    box.appendChild(img);

    const link = document.createElement("a");
    link.href = url;
    link.download = "aidyvlo-image.png";
    link.textContent = "Download image";
    box.appendChild(link);
    say("app-message", "Image generated.");
  } catch (e) {
    say("image-result", "Image error: " + errorMessage(e));
  } finally {
    setButton("image-btn", false);
  }
}

function taskId(data) {
  return data.task_id || data.taskId || data.id ||
    data.task?.id || data.data?.id || data.data?.task_id || null;
}

async function video() {
  const prompt = $("video-prompt").value.trim();
  if (!prompt) return say("app-message", "Video prompt likhein.");

  setButton("video-btn", true, "Starting...");
  show("video-result");
  say("video-result", "Submitting video request...");

  try {
    const data = await invoke({
      action: "video",
      prompt,
      duration: Number($("video-duration").value),
      ratio: $("video-ratio").value,
      resolution: $("video-resolution").value
    });

    const box = $("video-result");
    const url = data.video_url || data.result_url || findUrl(data, "video");

    if (url) {
      renderVideo(box, url);
      return;
    }

    const id = taskId(data);
    if (!id) {
      box.textContent = "Task ID response mein nahi mila. Function response check karein.";
      console.log("Video response", data);
      return;
    }

    box.textContent = "Video processing started. Please wait...";

    for (let i = 0; i < 90; i++) {
      await new Promise(resolve => setTimeout(resolve, 5000));

      const statusData = await invoke({
        action: "video_status",
        task_id: id
      });

      const videoUrl = statusData.video_url ||
        statusData.result_url || findUrl(statusData, "video");

      const status = String(statusData.status ||
        statusData.data?.status || "").toLowerCase();

      if (videoUrl) {
        renderVideo(box, videoUrl);
        say("app-message", "Video ready.");
        return;
      }

      if (["failed", "error", "cancelled"].includes(status)) {
        throw new Error(statusData.error || "Video generation failed.");
      }

      box.textContent = "Video processing: " + (status || "working") +
        " — " + (i + 1) + "/90";
    }

    box.textContent = "Video abhi ready nahi hua. Baad mein dobara status check karein.";
  } catch (e) {
    say("video-result", "Video error: " + errorMessage(e));
  } finally {
    setButton("video-btn", false);
  }
}

function renderVideo(box, url) {
  box.replaceChildren();
  const v = document.createElement("video");
  v.src = url;
  v.controls = true;
  v.playsInline = true;
  box.appendChild(v);

  const a = document.createElement("a");
  a.href = url;
  a.download = "aidyvlo-video.mp4";
  a.textContent = "Download video";
  box.appendChild(a);
}

function extractAudioBase64(data) {
  for (const key of ["audio_base64", "audio_data", "base64", "audioContent"]) {
    if (typeof data?.[key] === "string" && data[key].length > 100)
      return data[key];
  }
  if (data?.result && typeof data.result === "object")
    return extractAudioBase64(data.result);
  if (data?.data && typeof data.data === "object")
    return extractAudioBase64(data.data);
  return null;
}

async function audio() {
  const prompt = $("audio-prompt").value.trim();
  if (!prompt) return say("app-message", "Audio text likhein.");

  setButton("audio-btn", true, "Generating...");
  show("audio-result");
  say("audio-result", "Creating audio...");

  try {
    const data = await invoke({
      action: "audio",
      prompt,
      speaker: $("audio-speaker").value,
      target_language_code: $("audio-language").value
    });

    const url = data.audio_url || findUrl(data, "audio");
    const base64 = extractAudioBase64(data);
    let source = url;

    if (!source && base64) {
      const clean = base64.replace(/^data:audio\/[^;]+;base64,/, "");
      const binary = atob(clean);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++)
        bytes[i] = binary.charCodeAt(i);
      source = URL.createObjectURL(
        new Blob([bytes], { type: data.mime_type || "audio/mpeg" })
      );
    }

    const box = $("audio-result");
    box.replaceChildren();

    if (!source) {
      box.textContent = "Audio data response mein nahi mila.";
      console.log("Audio response", data);
      return;
    }

    const player = document.createElement("audio");
    player.controls = true;
    player.src = source;
    box.appendChild(player);

    const link = document.createElement("a");
    link.href = source;
    link.download = "aidyvlo-audio.mp3";
    link.textContent = "Download audio";
    box.appendChild(link);

  } catch (e) {
    say("audio-result", "Audio error: " + errorMessage(e));
  } finally {
    setButton("audio-btn", false);
  }
}

async function saveProject() {
  if (!user) return say("app-message", "Login first.");

  const name = $("project-name").value.trim();
  const content = $("project-content").value.trim();

  if (!name || !content)
    return say("app-message", "Project name aur content bharein.");

  setButton("save-project", true, "Saving...");

  try {
    const { error } = await db.from("aidyvlo_projects").insert({
      user_id: user.id,
      project_name: name,
      project_type: "general",
      content: { text: content }
    });
    if (error) throw error;

    say("app-message", "Project saved.");
    $("project-name").value = "";
    $("project-content").value = "";
    await loadProjects();
  } catch (e) {
    say("app-message", "Project save error: " + errorMessage(e));
  } finally {
    setButton("save-project", false);
  }
}

async function loadProjects() {
  if (!user || !db) return;

  try {
    const { data, error } = await db
      .from("aidyvlo_projects")
      .select("id,project_name,project_type,content,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    const box = $("project-list");
    box.replaceChildren();

    if (!data?.length) {
      box.textContent = "Abhi koi saved project nahi hai.";
      return;
    }

    data.forEach(p => {
      const item = document.createElement("div");
      item.className = "card";

      const title = document.createElement("strong");
      title.textContent = p.project_name || "Untitled";

      const open = document.createElement("button");
      open.textContent = "Open";
      open.type = "button";
      open.addEventListener("click", () => {
        $("project-name").value = p.project_name || "";
        $("project-content").value =
          typeof p.content === "string" ? p.content :
          (p.content?.text || JSON.stringify(p.content || {}, null, 2));
      });

      item.append(title, open);
      box.appendChild(item);
    });
  } catch (e) {
    say("project-list", "Projects load error: " + errorMessage(e));
  }
}

})();
