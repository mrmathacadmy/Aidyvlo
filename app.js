
(() => {
  "use strict";

  // ==========================================
  // AIDYVLO FRONTEND
  // ==========================================

  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  const FUNCTION_NAME = "aidyvlo-ai";

  const $ = id => document.getElementById(id);

  if (!window.supabase) {
    alert("Supabase library load nahi hui. Internet connection check karein.");
    return;
  }

  const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  let currentUser = null;
  let authMode = "login";
  let busy = false;
  let activeVideoTask = null;
  let audioObjectUrl = null;
  let imageObjectUrl = null;

  // ==========================================
  // HELPERS
  // ==========================================

  function message(id, text, good = false) {
    const el = $(id);
    if (!el) return;

    el.textContent = text || "";
    el.style.color = good ? "#16c784" : "#ff7777";
  }

  function newId() {
    return crypto.randomUUID
      ? crypto.randomUUID()
      : "req-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  }

  function safeText(value) {
    return String(value ?? "");
  }

  function showResult(id, text) {
    const el = $(id);
    if (!el) return;

    el.classList.remove("hidden");
    el.textContent = text;
  }

  function setBusy(buttonId, value, text) {
    const button = $(buttonId);
    if (!button) return;

    button.disabled = value;

    if (text) {
      if (value) {
        button.dataset.oldText = button.textContent;
        button.textContent = text;
      } else {
        button.textContent = button.dataset.oldText || button.textContent;
      }
    }
  }

  function errorText(error) {
    const text = error?.message || String(error || "Unknown error");
    const lower = text.toLowerCase();

    if (lower.includes("invalid login credentials")) {
      return "Email ya password galat hai.";
    }

    if (lower.includes("email not confirmed")) {
      return "Email confirmation pending hai. Apna inbox check karein.";
    }

    if (lower.includes("user already registered")) {
      return "Is email se account pehle se bana hua hai. Login karein.";
    }

    return text;
  }

  function getNestedValue(obj, keys) {
    for (const key of keys) {
      const value = obj?.[key];
      if (value !== undefined && value !== null && value !== "") {
        return value;
      }
    }
    return null;
  }

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  function showAuth() {
    currentUser = null;
    $("auth-view")?.classList.remove("hidden");
    $("app-view")?.classList.add("hidden");
    $("top-user")?.classList.add("hidden");
  }

  function showDashboard(user) {
    if (!user) return;

    currentUser = user;

    $("auth-view")?.classList.add("hidden");
    $("app-view")?.classList.remove("hidden");
    $("top-user")?.classList.remove("hidden");

    const email = user.email || "";
    const meta = user.user_metadata || {};

    if ($("top-email")) $("top-email").textContent = email;

    if ($("welcome-name")) {
      $("welcome-name").textContent =
        meta.display_name ||
        meta.full_name ||
        email.split("@")[0] ||
        "Creator";
    }

    loadCredits();
    loadProjects();
  }

  function changeAuthMode(mode) {
    authMode = mode;

    $("login-tab")?.classList.toggle("active", mode === "login");
    $("signup-tab")?.classList.toggle("active", mode === "signup");

    $("name-wrap")?.classList.toggle("hidden", mode !== "signup");

    if ($("auth-submit")) {
      $("auth-submit").textContent =
        mode === "signup" ? "Create account" : "Log in";
    }

    message("auth-message", "");
  }

  $("login-tab")?.addEventListener("click", () => changeAuthMode("login"));
  $("signup-tab")?.addEventListener("click", () => changeAuthMode("signup"));

  $("password-toggle")?.addEventListener("click", () => {
    const input = $("password");
    const button = $("password-toggle");

    if (!input || !button) return;

    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    button.textContent = visible ? "Hide" : "Show";
    button.setAttribute("aria-pressed", String(visible));
  });

  $("auth-form")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (busy) return;

    const email = $("email").value.trim();
    const password = $("password").value;
    const name = $("display-name")?.value.trim() || "";

    if (!email || !password) {
      message("auth-message", "Email aur password bharein.");
      return;
    }

    if (password.length < 6) {
      message("auth-message", "Password kam se kam 6 characters ka hona chahiye.");
      return;
    }

    busy = true;
    setBusy("auth-submit", true, "Please wait...");
    message("auth-message", "");

    try {
      let result;

      if (authMode === "signup") {
        result = await db.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: name }
          }
        });
      } else {
        result = await db.auth.signInWithPassword({
          email,
          password
        });
      }

      if (result.error) throw result.error;

      if (result.data.session && result.data.user) {
        showDashboard(result.data.user);
        message(
          "auth-message",
          authMode === "signup" ? "Account created!" : "Login successful!",
          true
        );
      } else if (authMode === "signup") {
        message(
          "auth-message",
          "Account created. Email confirmation required ho sakta hai.",
          true
        );
      } else {
        message("auth-message", "Login session nahi mili. Dobara try karein.");
      }

    } catch (error) {
      console.error(error);
      message("auth-message", errorText(error));

    } finally {
      busy = false;
      setBusy("auth-submit", false);

      if ($("auth-submit")) {
        $("auth-submit").textContent =
          authMode === "signup" ? "Create account" : "Log in";
      }
    }
  });

  $("logout-btn")?.addEventListener("click", async () => {
    try {
      const { error } = await db.auth.signOut();
      if (error) throw error;
      showAuth();
      message("auth-message", "Logged out successfully.", true);
    } catch (error) {
      message("app-message", "Logout error: " + error.message);
    }
  });

  db.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION") {
      if (session?.user) showDashboard(session.user);
      else showAuth();
    } else if (event === "SIGNED_IN" && session?.user) {
      showDashboard(session.user);
    } else if (event === "SIGNED_OUT") {
      showAuth();
    }
  });

  async function initialize() {
    try {
      const { data, error } = await db.auth.getSession();
      if (error) throw error;

      if (data.session?.user) showDashboard(data.session.user);
      else showAuth();

    } catch (error) {
      console.error("Initialization:", error);
      showAuth();
      message("auth-message", errorText(error));
    }

    if ($("year")) {
      $("year").textContent = new Date().getFullYear();
    }
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

  function openTool(name) {
    document.querySelectorAll(".studio-panel").forEach(panel => {
      panel.classList.toggle("active", panel.id === name + "-tool");
    });

    document.querySelectorAll(".tool-tab").forEach(tab => {
      tab.classList.toggle("active", tab.dataset.tool === name);
    });

    message("app-message", "");

    if (name === "projects") loadProjects();
  }

  document.querySelectorAll(".tool-tab").forEach(tab => {
    tab.addEventListener("click", () => openTool(tab.dataset.tool));
  });

  document.querySelectorAll("[data-open-tool]").forEach(button => {
    button.addEventListener("click", () => {
      openTool(button.dataset.openTool);
    });
  });

  // ==========================================
  // SUPABASE EDGE FUNCTION
  // ==========================================

  async function callAI(body) {
    if (!currentUser) {
      throw new Error("Please login first.");
    }

    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    const token = sessionData.session?.access_token;

    if (!token) {
      throw new Error("Login session expire ho gayi. Dobara login karein.");
    }

    const { data, error } = await db.functions.invoke(
      FUNCTION_NAME,
      {
        body: {
          ...body,
          request_id: body.request_id || newId()
        },
        headers: {
          Authorization: "Bearer " + token
        }
      }
    );

    if (error) {
      let details = error.message || "Edge Function request failed";

      if (error.context) {
        try {
          const response = await error.context.json();
          details = response.error || response.message || details;
        } catch (_) {}
      }

      throw new Error(details);
    }

    if (!data) throw new Error("Server se empty response mila.");

    if (data.success === false) {
      throw new Error(data.error || data.message || "Generation failed.");
    }

    if (data.balance !== undefined && $("credit-balance")) {
      $("credit-balance").textContent = String(data.balance);
    } else {
      loadCredits();
    }

    return data;
  }

  // ==========================================
  // CREDITS
  // ==========================================

  async function loadCredits() {
    if (!currentUser) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_credit_wallets")
        .select("balance")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) throw error;

      if ($("credit-balance")) {
        $("credit-balance").textContent =
          data ? String(data.balance) : "0";
      }
    } catch (error) {
      console.error("Credit load:", error);
    }
  }

  // ==========================================
  // CHAT
  // ==========================================

  async function runTextTool(action, prompt, resultId, buttonId) {
    if (!prompt.trim()) {
      message("app-message", "Pehle prompt likhein.");
      return;
    }

    setBusy(buttonId, true, "Working...");
    showResult(resultId, "Aidyvlo is working...");

    try {
      const data = await callAI({
        action: "chat",
        prompt
      });

      const answer =
        data.result ??
        data.text ??
        data.output ??
        data.content ??
        data.choices?.[0]?.message?.content ??
        JSON.stringify(data, null, 2);

      showResult(resultId, safeText(answer));
      message("app-message", "Completed successfully.", true);

    } catch (error) {
      console.error(error);
      showResult(resultId, "Error: " + error.message);
      message("app-message", error.message);

    } finally {
      setBusy(buttonId, false);
    }
  }

  $("chat-generate")?.addEventListener("click", () => {
    runTextTool(
      "chat",
      $("chat-prompt").value,
      "chat-result",
      "chat-generate"
    );
  });

  $("coding-generate")?.addEventListener("click", () => {
    const prompt = $("coding-prompt").value;

    runTextTool(
      "coding",
      "You are a careful software development assistant. Help with code, debugging, architecture and implementation. Provide complete code when requested.\n\nUser request:\n" + prompt,
      "coding-result",
      "coding-generate"
    );
  });

  $("research-generate")?.addEventListener("click", () => {
    const prompt = $("research-prompt").value;

    runTextTool(
      "research",
      "Act as a research assistant. Give a structured explanation, distinguish verified facts from uncertainty, and do not invent sources. You do not have live web browsing in this request.\n\nResearch request:\n" + prompt,
      "research-result",
      "research-generate"
    );
  });

  // ==========================================
  // IMAGE GENERATION
  // ==========================================

  function findMediaUrl(value, type, depth = 0) {
    if (depth > 12 || value == null) return null;

    if (typeof value === "string") {
      const s = value.trim();

      if (type === "image" &&
          (/^https?:\/\//i.test(s) || /^data:image\//i.test(s))) {
        return s;
      }

      if (type === "video" &&
          (/^https?:\/\//i.test(s) || /^data:video\//i.test(s))) {
        return s;
      }

      if (type === "audio" &&
          (/^https?:\/\//i.test(s) || /^data:audio\//i.test(s))) {
        return s;
      }

      return null;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        const found = findMediaUrl(item, type, depth + 1);
        if (found) return found;
      }
      return null;
    }

    if (typeof value === "object") {
      const keys = [
        "url", "image_url", "video_url", "audio_url",
        "result_url", "result", "output", "data",
        "content", "images", "videos", "audio",
        "choices", "message", "parts", "candidates"
      ];

      for (const key of keys) {
        if (value[key] !== undefined) {
          const found = findMediaUrl(value[key], type, depth + 1);
          if (found) return found;
        }
      }
    }

    return null;
  }

  $("image-generate")?.addEventListener("click", async () => {
    const prompt = $("image-prompt").value.trim();

    if (!prompt) {
      message("app-message", "Image prompt likhein.");
      return;
    }

    setBusy("image-generate", true, "Generating image...");
    showResult("image-result", "Creating your image...");

    try {
      const data = await callAI({
        action: "image",
        prompt
      });

      const url =
        data.image_url ||
        data.url ||
        findMediaUrl(data, "image");

      const box = $("image-result");
      box.replaceChildren();
      box.classList.remove("hidden");

      if (!url) {
        box.textContent = "Image URL response mein nahi mila. Supabase Function Logs check karein.";
        console.log("Image response:", data);
        return;
      }

      const img = document.createElement("img");
      img.src = url;
      img.alt = "Aidyvlo generated image";
      box.appendChild(img);

      const link = document.createElement("a");
      link.href = url;
      link.download = "aidyvlo-image.png";
      link.textContent = "Download image";
      link.className = "studio-button";
      link.style.display = "inline-block";
      link.style.marginTop = "12px";
      box.appendChild(link);

      message("app-message", "Image generated.", true);

    } catch (error) {
      showResult("image-result", "Image error: " + error.message);
      message("app-message", error.message);

    } finally {
      setBusy("image-generate", false);
    }
  });

  // ==========================================
  // VIDEO GENERATION + POLLING
  // ==========================================

  function getTaskId(data) {
    return (
      data.task_id ||
      data.taskId ||
      data.id ||
      data.task?.id ||
      data.data?.id ||
      data.data?.task_id ||
      null
    );
  }

  function getVideoUrl(data) {
    return (
      data.video_url ||
      data.result_url ||
      data.url ||
      findMediaUrl(data, "video")
    );
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async function pollVideo(taskId, resultBox) {
    activeVideoTask = taskId;

    for (let attempt = 0; attempt < 90; attempt++) {
      await sleep(5000);

      if (activeVideoTask !== taskId) return;

      const data = await callAI({
        action: "video_status",
        task_id: taskId
      });

      const url = getVideoUrl(data);
      const status = String(
        data.status ||
        data.data?.status ||
        data.task?.status ||
        ""
      ).toLowerCase();

      if (url) {
        resultBox.replaceChildren();

        const video = document.createElement("video");
        video.src = url;
        video.controls = true;
        video.playsInline = true;
        resultBox.appendChild(video);

        const link = document.createElement("a");
        link.href = url;
        link.download = "aidyvlo-video.mp4";
        link.textContent = "Download video";
        link.className = "studio-button";
        link.style.display = "inline-block";
        link.style.marginTop = "12px";
        resultBox.appendChild(link);

        message("app-message", "Video generation completed.", true);
        activeVideoTask = null;
        return;
      }

      if (
        status === "failed" ||
        status === "error" ||
        status === "cancelled"
      ) {
        throw new Error(
          data.error || data.message || "Video generation failed."
        );
      }

      resultBox.textContent =
        "Video is processing... Status: " +
        (status || "working") +
        " (" + (attempt + 1) + "/90)";
    }

    throw new Error(
      "Video abhi complete nahi hua. My Projects ya dobara status check karna hoga."
    );
  }

  $("video-generate")?.addEventListener("click", async () => {
    const prompt = $("video-prompt").value.trim();

    if (!prompt) {
      message("app-message", "Video prompt likhein.");
      return;
    }

    setBusy("video-generate", true, "Starting video...");
    showResult("video-result", "Submitting video generation request...");

    try {
      const data = await callAI({
        action: "video",
        prompt,
        duration: Number($("video-duration").value),
        ratio: $("video-ratio").value,
        resolution: $("video-resolution").value
      });

      const taskId = getTaskId(data);
      const videoUrl = getVideoUrl(data);

      const box = $("video-result");
      box.classList.remove("hidden");

      if (videoUrl) {
        box.replaceChildren();

        const video = document.createElement("video");
        video.src = videoUrl;
        video.controls = true;
        video.playsInline = true;
        box.appendChild(video);

      } else if (taskId) {
        box.textContent = "Video task created. Waiting for the video...";

        // Polling uses the task ID returned by the Edge Function.
        await pollVideo(taskId, box);

      } else {
        box.textContent =
          "Video request accepted, lekin task ID response mein nahi mila. Function response check karein.";

        console.log("Video create response:", data);
      }

    } catch (error) {
      console.error("Video generation:", error);
      showResult("video-result", "Video error: " + error.message);
      message("app-message", error.message);

    } finally {
      setBusy("video-generate", false);
    }
  });

  // ==========================================
  // AUDIO GENERATION
  // ==========================================

  function decodeBase64Audio(base64, mime = "audio/mpeg") {
    const clean = String(base64).replace(/^data:audio\/[^;]+;base64,/, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    return new Blob([bytes], { type: mime });
  }

  function findBase64Audio(data) {
    const keys = [
      "audio_base64",
      "audio_data",
      "audio",
      "base64",
      "audioContent",
      "audio_content"
    ];

    for (const key of keys) {
      if (typeof data?.[key] === "string" && data[key].length > 100) {
        return data[key];
      }
    }

    if (data?.result && typeof data.result === "object") {
      return findBase64Audi
