
(() => {
  "use strict";

  // ===== SUPABASE CONFIGURATION =====
  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  const FUNCTION = "aidyvlo-ai";

  let db = null;
  let user = null;
  let mode = "login";
  let busy = false;

  // Chat history state
  let activeChatId = null;
  let chatMessages = [];

  const $ = id => document.getElementById(id);

  const say = (id, value) => {
    const el = $(id);
    if (el) el.textContent = String(value ?? "");
  };

  const show = id => $(id)?.classList.remove("hidden");
  const hide = id => $(id)?.classList.add("hidden");

  const newId = () => crypto.randomUUID
    ? crypto.randomUUID()
    : "req-" + Date.now() + Math.random().toString(36).slice(2);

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

  function setButton(id, disabled, text) {
    const button = $(id);
    if (!button) return;

    if (disabled) {
      button.dataset.oldText = button.textContent;
      button.disabled = true;
      if (text) button.textContent = text;
    } else {
      button.disabled = false;
      if (button.dataset.oldText) {
        button.textContent = button.dataset.oldText;
        delete button.dataset.oldText;
      }
    }
  }

  // ===== NAVIGATION =====
  function navigate(name) {
    document.querySelectorAll(".tool").forEach(el => {
      el.classList.toggle("active", el.id === name);
    });

    say("app-message", "");
  }

  // ===== AUTH MODE =====
  function setMode(next) {
    mode = next;

    $("login-tab")?.classList.toggle("active", mode === "login");
    $("signup-tab")?.classList.toggle("active", mode === "signup");

    $("name-field")?.classList.toggle("hidden", mode !== "signup");

    say("auth-submit",
      mode === "signup" ? "Create account" : "Login");

    if ($("auth-submit")) {
      $("auth-submit").textContent =
        mode === "signup" ? "Create account" : "Login";
    }

    say("auth-message", "");
  }

  // ===== INITIALIZATION =====
  document.addEventListener("DOMContentLoaded", () => {
    say("year", new Date().getFullYear());

    // Password visibility
    $("toggle-password")?.addEventListener("click", () => {
      const password = $("password");
      if (!password) return;

      password.type =
        password.type === "password" ? "text" : "password";

      say("toggle-password",
        password.type === "password" ? "Show" : "Hide");
    });

    $("login-tab")?.addEventListener("click", () => setMode("login"));
    $("signup-tab")?.addEventListener("click", () => setMode("signup"));

    // Main interface controls
    $("new-chat")?.addEventListener("click", startNewChat);

    $("menu-toggle")?.addEventListener("click", () => {
      $("sidebar")?.classList.toggle("open");
    });

    $("sidebar-close")?.addEventListener("click", () => {
      $("sidebar")?.classList.remove("open");
    });

    $("profile-menu")?.addEventListener("click", () => {
      $("sidebar")?.classList.toggle("open");
    });

    // Plus menu
    $("plus-button")?.addEventListener("click", () => {
      $("plus-menu")?.classList.toggle("hidden");
    });

    document.querySelectorAll("[data-tool]").forEach(button => {
      button.addEventListener("click", () => {
        $("plus-menu")?.classList.add("hidden");
        navigate(button.dataset.tool);
      });
    });

    document.querySelectorAll("[data-back-chat]").forEach(button => {
      button.addEventListener("click", () => navigate("chat"));
    });

    // Suggested prompts
    document.querySelectorAll("[data-suggestion]").forEach(button => {
      button.addEventListener("click", () => {
        if ($("chat-prompt")) {
          $("chat-prompt").value = button.dataset.suggestion;
          $("chat-prompt").focus();
        }
      });
    });

    // Chat send
    $("chat-btn")?.addEventListener("click", chat);

    $("chat-prompt")?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        chat();
      }
    });

    // Social platform controls
    $("add-platform-open")?.addEventListener("click", () => {
      navigate("social");
      $("sidebar")?.classList.remove("open");
    });

    $("save-platform")?.addEventListener("click", () => {
      savePlatformName($("platform-name")?.value);
    });

    $("platform-modal-save")?.addEventListener("click", () => {
      savePlatformName($("platform-modal-name")?.value);
    });

    $("platform-modal-close")?.addEventListener("click", () => {
      hide("platform-modal");
    });

    // Close plus menu on outside click
    document.addEventListener("click", event => {
      const menu = $("plus-menu");

      if (menu &&
          !menu.contains(event.target) &&
          event.target !== $("plus-button")) {
        menu.classList.add("hidden");
      }
    });

    // Supabase SDK check
    if (!window.supabase?.createClient) {
      say("auth-message",
        "Supabase library load nahi hui. Internet connection check karein.");
      return;
    }

    try {
      db = window.supabase.createClient(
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
    } catch (e) {
      say("auth-message", "Supabase setup error: " + errorMessage(e));
      return;
    }

    // Authentication
    $("auth-form")?.addEventListener("submit", authenticate);
    $("logout")?.addEventListener("click", logout);

    // Existing AI actions
    $("coding-btn")?.addEventListener("click", coding);
    $("research-btn")?.addEventListener("click", research);
    $("image-btn")?.addEventListener("click", image);
    $("video-btn")?.addEventListener("click", video);
    $("audio-btn")?.addEventListener("click", audio);
    $("save-project")?.addEventListener("click", saveProject);

    // Auth state
    db.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        dashboard(session.user);
      } else if (event === "SIGNED_OUT") {
        loggedOut();
      }
    });

    initialize();
  });

  async function initialize() {
    try {
      const { data, error } = await db.auth.getSession();
      if (error) throw error;

      if (data.session?.user) {
        dashboard(data.session.user);
      }
    } catch (e) {
      say("auth-message", "Session error: " + errorMessage(e));
    }
  }

  // ===== LOGIN / SIGNUP =====
  async function authenticate(event) {
    event.preventDefault();
    if (busy) return;

    const email = $("email")?.value.trim();
    const password = $("password")?.value;
    const name = $("name")?.value.trim();

    if (!email || password.length < 6) {
      say("auth-message",
        "Valid email aur kam se kam 6 character password dein.");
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
          options: {
            data: { display_name: name || "" }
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
        dashboard(result.data.user);
        say("auth-message", "Login successful.");
      } else if (mode === "signup") {
        say("auth-message",
          "Account created. Email confirmation required ho sakta hai. Inbox check karein.");
      } else {
        say("auth-message", "Session nahi mili. Dobara login karein.");
      }
    } catch (e) {
      say("auth-message", errorMessage(e));
    } finally {
      busy = false;
      setButton("auth-submit", false);

      if ($("auth-submit")) {
        $("auth-submit").textContent =
          mode === "signup" ? "Create account" : "Login";
      }
    }
  }

  function dashboard(u) {
    if (!u) return;

    user = u;

    hide("auth");
    show("dashboard");
    show("user-area");

    say("user-email", u.email || "");

    const displayName =
      u.user_metadata?.display_name ||
      u.email?.split("@")[0] ||
      "Creator";

    say("welcome", displayName);

    if ($("profile-button")) {
      $("profile-button").textContent =
        displayName.charAt(0).toUpperCase();
    }

    if ($("profile-menu")) {
      $("profile-menu").textContent =
        displayName.charAt(0).toUpperCase();
    }

    loadCredits();
    loadProjects();
    loadChatHistory();
    renderPlatforms();

    navigate("chat");
  }

  function loggedOut() {
    user = null;
    activeChatId = null;
    chatMessages = [];

    hide("dashboard");
    hide("user-area");
    show("auth");

    renderChatMessages();
    say("auth-message", "");
  }

  async function logout() {
    if (!db) return;

    try {
      const { error } = await db.auth.signOut();
      if (error) throw error;

      loggedOut();
      say("auth-message", "You are logged out.");
    } catch (e) {
      say("app-message", errorMessage(e));
    }
  }

  // ===== SUPABASE EDGE FUNCTION =====
  async function invoke(body) {
    if (!db || !user) {
      throw new Error("Please login first.");
    }

    const { data: session, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session.session?.access_token) {
      throw new Error(
        "Login session expire ho gayi. Dobara login karein."
      );
    }

    const { data, error } = await db.functions.invoke(FUNCTION, {
      body: {
        ...body,
        request_id: body.request_id || newId()
      }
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

    if (!data) {
      throw new Error("Server se empty response mila.");
    }

    if (data.success === false) {
      throw new Error(
        data.error || data.message || "Request failed."
      );
    }

    if (data.balance !== undefined) {
      say("credits", data.balance);
    } else {
      loadCredits();
    }

    return data;
  }

  // ===== CREDITS =====
  async function loadCredits() {
    if (!user || !db) return;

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

  // ===== CHAT HISTORY =====
  function renderChatMessages() {
    const thread = $("chat-thread");
    if (!thread) return;

    thread.replaceChildren();

    const welcome = $("chat-welcome");
    if (welcome) {
      welcome.classList.toggle("hidden", chatMessages.length > 0);
    }

    chatMessages.forEach(message => {
      const bubble = document.createElement("div");

      bubble.className =
        "chat-bubble " +
        (message.role === "user" ? "user" : "assistant");

      bubble.textContent = message.content || "";
      thread.appendChild(bubble);
    });

    thread.scrollTop = thread.scrollHeight;
  }

  async function saveCurrentChat() {
    if (!user || !db || !chatMessages.length) return;

    const firstMessage =
      chatMessages.find(m => m.role === "user");

    const title =
      (firstMessage?.content || "New Chat").slice(0, 45);

    if (activeChatId) {
      const { error } = await db
        .from("aidyvlo_chat_history")
        .update({
          title,
          messages: chatMessages,
          updated_at: new Date().toISOString()
        })
        .eq("id", activeChatId)
        .eq("user_id", user.id);

      if (error) throw error;
    } else {
      const { data, error } = await db
        .from("aidyvlo_chat_history")
        .insert({
          user_id: user.id,
          title,
          messages: chatMessages
        })
        .select("id")
        .single();

      if (error) throw error;

      activeChatId = data.id;
    }

    await loadChatHistory();
  }

  async function loadChatHistory() {
    if (!user || !db) return;

    const box = $("chat-history");
    if (!box) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_chat_history")
        .select("id,title,messages,updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(50);

      if (error) throw error;

      box.replaceChildren();

      if (!data?.length) {
        const empty = document.createElement("p");
        empty.className = "side-empty";
        empty.textContent =
          "Your conversations will appear here.";

        box.appendChild(empty);
        return;
      }

      data.forEach(item => {
        const button = document.createElement("button");

        button.type = "button";
        button.className =
          "history-item" +
          (item.id === activeChatId ? " active" : "");

        button.textContent = "▤  " + (item.title || "New Chat");
        button.title = item.title || "New Chat";

        button.addEventListener("click", () => {
          openSavedChat(item);
        });

        box.appendChild(button);
      });
    } catch (e) {
      say("app-message",
        "Chat history error: " + errorMessage(e));
    }
  }

  function openSavedChat(item) {
    activeChatId = item.id;

    chatMessages = Array.isArray(item.messages)
      ? item.messages
      : [];

    renderChatMessages();
    loadChatHistory();
    navigate("chat");

    $("sidebar")?.classList.remove("open");
  }

  function startNewChat() {
    activeChatId = null;
    chatMessages = [];

    renderChatMessages();
    loadChatHistory();
    navigate("chat");

    if ($("chat-prompt")) {
      $("chat-prompt").value = "";
      $("chat-prompt").focus();
    }

    $("sidebar")?.classList.remove("open");
  }

  // ===== MAIN AI CHAT =====
  async function chat() {
    const prompt = $("chat-prompt")?.value.trim();

    if (!prompt || busy) return;

    busy = true;

    $("chat-prompt").value = "";

    chatMessages.push({
      role: "user",
      content: prompt
    });

    renderChatMessages();

    setButton("chat-btn", true, "…");

    const thread = $("chat-thread");

    const loading = document.createElement("div");
    loading.className = "chat-bubble assistant";
    loading.textContent = "Aidyvlo is thinking...";
    loading.id = "chat-loading";

    thread?.appendChild(loading);

    try {
      // Same existing Edge Function action and prompt format.
      const data = await invoke({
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

      $("chat-loading")?.remove();

      chatMessages.push({
        role: "assistant",
        content: String(answer)
      });

      renderChatMessages();

      try {
        await saveCurrentChat();
        say("app-message", "Chat saved.");
      } catch (saveError) {
        say("app-message",
          "AI response mil gaya, lekin chat save nahi hui: " +
          errorMessage(saveError));
      }
    } catch (e) {
      $("chat-loading")?.remove();

      chatMessages.push({
        role: "assistant",
        content: "Error: " + errorMessage(e)
      });

      renderChatMessages();

      try {
        await saveCurrentChat();
      } catch (saveError) {
        console.warn("Chat save:", saveError);
      }

      say("app-message", errorMessage(e));
    } finally {
      busy = false;
      setButton("chat-btn", false);
    }
  }

  // ===== CODING AND RESEARCH =====
  async function runText(prompt, resultId, buttonId, instruction = "") {
    if (!prompt?.trim()) {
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
        data.result ??
        data.text ??
        data.output ??
        data.content ??
        data.choices?.[0]?.message?.content ??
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

  function coding() {
    runText(
      $("coding-prompt")?.value,
      "coding-result",
      "coding-btn",
      "Act as a careful software coding assistant. Explain code and provide complete code when requested.\n\n"
    );
  }

  function research() {
    runText(
      $("research-prompt")?.value,
      "research-result",
      "research-btn",
      "Act as a research assistant. Give structured explanations and clearly state uncertainty. Do not invent sources. No live browsing is available.\n\n"
    );
  }

  // ===== MEDIA RESPONSE HELPERS =====
  function findUrl(obj, type, depth = 0) {
    if (depth > 10 || obj == null) return null;

    if (typeof obj === "string") {
      if (type === "image" &&
          (/^https?:\/\//i.test(obj) ||
           /^data:image\//i.test(obj))) return obj;

      if (type === "video" &&
          (/^https?:\/\//i.test(obj) ||
           /^data:video\//i.test(obj))) return obj;

      if (type === "audio" &&
          (/^https?:\/\//i.test(obj) ||
           /^data:audio\//i.test(obj))) return obj;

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
        "url", "image_url", "video_url", "audio_url",
        "result_url", "result", "output", "data",
        "content", "images", "videos", "choices",
        "message", "parts", "candidates"
      ]) {
        if (obj[key] !== undefined) {
          const found = findUrl(obj[key], type, depth + 1);
          if (found) return found;
        }
      }
    }

    return null;
  }

  // ===== IMAGE GENERATION =====
  async function image() {
    const prompt = $("image-prompt")?.value.trim();

    if (!prompt) {
      say("app-message", "Image prompt likhein.");
      return;
    }

    setButton("image-btn", true, "Generating...");
    show("image-result");
    say("image-result", "Generating image...");

    try {
      const data = await invoke({
        action: "image",
        prompt
      });

      const url =
        data.image_url ||
        data.url ||
        findUrl(data, "image");

      const box = $("image-result");
      box.replaceChildren();

      if (!url) {
        box.textContent =
          "Image URL response mein nahi mila. Function logs check karein.";

        console.log("Image response", data);
        return;
      }

      const img = document.createElement("img");
      img.src = url;
      img.alt = "Generated image";
      box.appendChild(img);

      const link = document.createElemen
