
(() => {
  "use strict";

  // =====================================
  // AIDYVLO CONFIG
  // =====================================

  const SUPABASE_URL =
    "https://ffmkdvmoyaostffoqkop.supabase.co";

  const SUPABASE_KEY =
    "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";

  const FUNCTION_NAME = "aidyvlo-ai";

  let db = null;
  let currentUser = null;
  let authMode = "login";
  let busy = false;
  let authReady = false;

  let activeChatId = null;
  let chatMessages = [];

  const $ = id => document.getElementById(id);

  const show = id => {
    const el = $(id);
    if (el) el.classList.remove("hidden");
  };

  const hide = id => {
    const el = $(id);
    if (el) el.classList.add("hidden");
  };

  const message = (id, value) => {
    const el = $(id);
    if (el) el.textContent = String(value ?? "");
  };

  function errorText(error) {
    const text = String(error?.message || error || "Unknown error");

    if (text.toLowerCase().includes("invalid login credentials"))
      return "Email ya password galat hai.";

    if (text.toLowerCase().includes("email not confirmed"))
      return "Email confirm karein, phir login karein.";

    if (text.toLowerCase().includes("user already registered"))
      return "Account pehle se registered hai.";

    return text;
  }

  function setBusyButton(id, busyState, label) {
    const button = $(id);
    if (!button) return;

    if (busyState) {
      if (!button.dataset.originalText) {
        button.dataset.originalText = button.textContent;
      }

      button.disabled = true;

      if (label) button.textContent = label;
    } else {
      button.disabled = false;

      if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
        delete button.dataset.originalText;
      }
    }
  }

  function setAuthMode(mode) {
    authMode = mode;

    $("login-tab")?.classList.toggle(
      "active",
      mode === "login"
    );

    $("signup-tab")?.classList.toggle(
      "active",
      mode === "signup"
    );

    $("name-field")?.classList.toggle(
      "hidden",
      mode !== "signup"
    );

    if ($("auth-submit")) {
      $("auth-submit").textContent =
        mode === "signup" ? "Create account" : "Login";
    }

    if ($("password")) {
      $("password").autocomplete =
        mode === "signup" ? "new-password" : "current-password";
    }

    message("auth-message", "");
  }

  // =====================================
  // INITIALIZATION
  // =====================================

  document.addEventListener("DOMContentLoaded", initializeApp);

  async function initializeApp() {
    message("year", new Date().getFullYear());

    // Password show / hide
    $("toggle-password")?.addEventListener("click", togglePassword);

    // Login / signup tabs
    $("login-tab")?.addEventListener("click", () => {
      setAuthMode("login");
    });

    $("signup-tab")?.addEventListener("click", () => {
      setAuthMode("signup");
    });

    // Auth form
    $("auth-form")?.addEventListener("submit", loginOrSignup);

    // Logout
    $("logout")?.addEventListener("click", logout);

    // Navigation
    $("new-chat")?.addEventListener("click", newChat);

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
        navigate(button.dataset.tool);
        hide("plus-menu");
      });
    });

    document.querySelectorAll("[data-back-chat]").forEach(button => {
      button.addEventListener("click", () => navigate("chat"));
    });

    // Suggestions
    document.querySelectorAll("[data-suggestion]").forEach(button => {
      button.addEventListener("click", () => {
        if ($("chat-prompt")) {
          $("chat-prompt").value = button.dataset.suggestion;
          $("chat-prompt").focus();
        }
      });
    });

    // Chat
    $("chat-btn")?.addEventListener("click", sendChat);

    $("chat-prompt")?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendChat();
      }
    });

    // Old layout navigation support
    document.querySelectorAll("[data-tab]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.tab);
      });
    });

    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.go);
      });
    });

    // Media and other tools
    $("image-btn")?.addEventListener("click", generateImage);
    $("video-btn")?.addEventListener("click", generateVideo);
    $("audio-btn")?.addEventListener("click", generateAudio);
    $("coding-btn")?.addEventListener("click", generateCode);
    $("research-btn")?.addEventListener("click", research);
    $("save-project")?.addEventListener("click", saveProject);

    // Social
    $("add-platform-open")?.addEventListener("click", () => {
      navigate("social");
      hide("sidebar");
    });

    $("save-platform")?.addEventListener("click", () => {
      savePlatform($("platform-name")?.value);
    });

    $("platform-modal-save")?.addEventListener("click", () => {
      savePlatform($("platform-modal-name")?.value);
    });

    $("platform-modal-close")?.addEventListener("click", () => {
      hide("platform-modal");
    });

    // Close plus menu on outside click
    document.addEventListener("click", event => {
      const menu = $("plus-menu");

      if (
        menu &&
        !menu.contains(event.target) &&
        event.target !== $("plus-button")
      ) {
        menu.classList.add("hidden");
      }
    });

    // Supabase SDK
    if (!window.supabase?.createClient) {
      message(
        "auth-message",
        "Supabase SDK load nahi hui. Internet connection check karein."
      );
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
    } catch (error) {
      message("auth-message", errorText(error));
      return;
    }

    // Auth session listener
    db.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        openDashboard(session.user);
      } else if (event === "SIGNED_OUT") {
        closeDashboard();
      }
    });

    // Restore existing session
    try {
      const { data, error } = await db.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        openDashboard(data.session.user);
      } else {
        closeDashboard();
      }

      authReady = true;
    } catch (error) {
      message("auth-message", errorText(error));
    }
  }

  // =====================================
  // PASSWORD VISIBILITY
  // =====================================

  function togglePassword() {
    const password = $("password");
    const button = $("toggle-password");

    if (!password || !button) return;

    const currentlyHidden = password.type === "password";

    password.type = currentlyHidden ? "text" : "password";
    button.textContent = currentlyHidden ? "Hide" : "Show";
    button.setAttribute(
      "aria-label",
      currentlyHidden ? "Hide password" : "Show password"
    );
  }

  // =====================================
  // LOGIN AND SIGNUP
  // =====================================

  async function loginOrSignup(event) {
    event.preventDefault();

    if (!db || busy) return;

    const email = $("email")?.value.trim();
    const password = $("password")?.value || "";
    const name = $("name")?.value.trim() || "";

    if (!email || !password) {
      message("auth-message", "Email aur password bharein.");
      return;
    }

    if (password.length < 6) {
      message("auth-message", "Password kam se kam 6 characters ka ho.");
      return;
    }

    if (authMode === "signup" && !name) {
      message("auth-message", "Apna naam enter karein.");
      return;
    }

    busy = true;
    setBusyButton("auth-submit", true, "Please wait...");

    try {
      let result;

      if (authMode === "signup") {
        result = await db.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: name
            }
          }
        });
      } else {
        result = await db.auth.signInWithPassword({
          email,
          password
        });
      }

      if (result.error) throw result.error;

      if (result.data?.session?.user) {
        openDashboard(result.data.user);
        message("app-message", "Login successful.");
      } else if (authMode === "signup") {
        message(
          "auth-message",
          "Account created. Email confirmation required ho sakta hai. Inbox check karein."
        );
      } else {
        message(
          "auth-message",
          "Login session nahi mili. Dobara try karein."
        );
      }
    } catch (error) {
      message("auth-message", errorText(error));
    } finally {
      busy = false;
      setBusyButton("auth-submit", false);

      if ($("auth-submit")) {
        $("auth-submit").textContent =
          authMode === "signup" ? "Create account" : "Login";
      }
    }
  }

  // =====================================
  // DASHBOARD
  // =====================================

  function openDashboard(account) {
    if (!account) return;

    currentUser = account;

    hide("auth");
    show("dashboard");

    const name =
      account.user_metadata?.display_name ||
      account.email?.split("@")[0] ||
      "Creator";

    message("welcome", name);
    message("user-email", account.email || "");

    if ($("profile-menu")) {
      $("profile-menu").textContent = name.charAt(0).toUpperCase();
    }

    if ($("profile-button")) {
      $("profile-button").textContent = name.charAt(0).toUpperCase();
    }

    navigate("chat");

    loadCredits();
    loadChatHistory();
    renderPlatforms();
    loadProjects();
  }

  async function closeDashboard() {
    currentUser = null;
    activeChatId = null;
    chatMessages = [];

    hide("dashboard");
    show("auth");

    renderMessages();

    if ($("password")) $("password").value = "";
  }

  async function logout() {
    if (!db) return;

    try {
      const { error } = await db.auth.signOut();
      if (error) throw error;

      closeDashboard();
      message("auth-message", "Logged out successfully.");
    } catch (error) {
      message("app-message", errorText(error));
    }
  }

  // =====================================
  // NAVIGATION
  // =====================================

  function navigate(name) {
    const target = $(name);

    if (!target) {
      message("app-message", "Section nahi mila: " + name);
      return;
    }

    document.querySelectorAll(".tool").forEach(section => {
      section.classList.toggle("active", section.id === name);
    });

    // Older HTML support
    document.querySelectorAll("[data-tab]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.tab === name
      );
    });

    message("app-message", "");
  }

  // =====================================
  // EDGE FUNCTION
  // =====================================

  async function callAI(payload) {
    if (!db || !currentUser) {
      throw new Error("Please login first.");
    }

    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      throw new Error("Session expire ho gayi. Dobara login karein.");
    }

    const { data, error } = await db.functions.invoke(
      FUNCTION_NAME,
      {
        body: payload
      }
    );

    if (error) {
      let details = error.message;

      try {
        if (error.context) {
          const response = await error.context.json();
          details = response.error || response.message || details;
        }
      } catch (_) {}

      throw new Error(details);
    }

    if (!data) {
      throw new Error("Server se response nahi mila.");
    }

    if (data.success === false) {
      throw new Error(data.error || data.message || "AI request failed.");
    }

    if (data.balance !== undefined) {
      message("credits", data.balance);
    } else {
      loadCredits();
    }

    return data;
  }

  // =====================================
  // CREDITS
  // =====================================

  async function loadCredits() {
    if (!db || !currentUser) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_credit_wallets")
        .select("balance")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) throw error;

      message("credits", data?.balance ?? "—");
    } catch (error) {
      console.warn("Credit load:", error.message);
    }
  }

  // =====================================
  // CHAT HISTORY
  // =====================================

  function renderMessages() {
    const thread = $("chat-thread");
    if (!thread) return;

    thread.replaceChildren();

    const welcome = $("chat-welcome");

    if (welcome) {
      welcome.classList.toggle(
        "hidden",
        chatMessages.length > 0
      );
    }

    chatMessages.forEach(item => {
      const bubble = document.createElement("div");

      bubble.className =
        "chat-bubble " +
        (item.role === "user" ? "user" : "assistant");

      bubble.textContent = item.content || "";

      thread.appendChild(bubble);
    });

    thread.scrollTop = thread.scrollHeight;
  }

  async function saveChat() {
    if (!db || !currentUser || !chatMessages.length) return;

    const first = chatMessages.find(
      item => item.role === "user"
    );

    const title = (
      first?.content || "New Chat"
    ).slice(0, 60);

    if (activeChatId) {
      const { error } = await db
        .from("aidyvlo_chat_history")
        .update({
          title,
          messages: chatMessages,
          updated_at: new Date().toISOString()
        })
        .eq("id", activeChatId)
        .eq("user_id", currentUser.id);

      if (error) throw error;
    } else {
      const { data, error } = await db
        .from("aidyvlo_chat_history")
        .insert({
          user_id: currentUser.id,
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
    if (!db || !currentUser) return;

    const box = $("chat-history");
    if (!box) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_chat_history")
        .select("id,title,messages,updated_at")
        .eq("user_id", currentUser.id)
        .order("updated_at", { ascending: false })
        .limit(50);

      if (error) throw error;

      box.replaceChildren();

      if (!data?.length) {
        const empty = document.createElement("p");
        empty.className = "side-empty";
        empty.textContent = "Your conversations will appear here.";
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

        button.addEventListener("click", () => {
          activeChatId = item.id;

          chatMessages = Array.isArray(item.messages)
            ? item.messages
            : [];

          renderMessages();
          navigate("chat");

          $("sidebar")?.classList.remove("open");
          loadChatHistory();
        });

        box.appendChild(button);
      });
    } catch (error) {
      message("app-message", "History error: " + errorText(error));
    }
  }

  function newChat() {
    activeChatId = null;
    chatMessages = [];

    renderMessages();
    navigate("chat");

    if ($("chat-prompt")) {
      $("chat-prompt").value = "";
      $("chat-prompt").focus();
    }

    $("sidebar")?.classList.remove("open");
    loadChatHistory();
  }

  // =====================================
  // CHAT
  // =====================================

  async function sendChat() {
    const input = $("chat-prompt");
    const prompt = input?.value.trim();

    if (!prompt || busy) return;

    if (!currentUser) {
      message("app-message", "Please login first.");
      return;
    }

    busy = true;

    input.value = "";

    chatMessages.push({
      role: "user",
      content: prompt
    });

    renderMessages();

    setBusyButton("chat-btn", true, "…");

    const thread = $("chat-thread");
    const loading = document.createElement("div");

    loading.className = "chat-bubble assistant";
    loading.textContent = "Aidyvlo is thinking...";
    loading.id = "chat-loading";

    thread?.appendChild(loading);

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
        JSON.stringify(data);

      $("chat-loading")?.remove();

      chatMessages.push({
        role: "assistant",
        content: String(answer)
      });

      renderMessages();

      try {
        await saveChat();
        message("app-message", "Chat saved.");
      } catch (saveError) {
        message(
          "app-message",
          "Response mil gaya, lekin chat save nahi hui: " +
          errorText(saveError)
        );
      }
    } catch (error) {
      $("chat-loading")?.remove();

      chatMessages.push({
        role: "assistant",
        content: "Error: " + errorText(error)
      });

      renderMessages();
      message("app-message", errorText(error));
    } finally {
      busy = false;
      setBusyButton("chat-btn", false);
    }
  }

  // =====================================
  // AI TEXT TOOLS
  // =====================================

  async function runTextTool(prompt, resultId, buttonId, prefix) {
    if (!prompt?.trim()) {
      message("app-message", "Pehle prompt likhein.");
      return;
    }

    setBusyButton(buttonId, true, "Working...");
    show(resultId);
    message(resultId, "Aidyvlo is working...");

    try {
      const data = await callAI({
        action: "chat",
        prompt: (prefix || "") + prompt
      });

      const result =
        data.result ??
        data.text ??
        data.output ??
        data.content ??
        JSON.stringify(data);

      message(resultId, result);
    } catch (error) {
      message(resultId, "Error: " + errorText(error));
    } finally {
      setBusyButton(buttonId, false);
    }
  }

  function generateCode() {
    runTextTool(
      $("coding-prompt")?.value,
      "coding-result",
      "coding-btn",
      "Act as a coding assistant. Give clear explanations and complete code.\n\n"
    );
  }

  function research() {
    runTextTool(
      $("research-prompt")?.value,
      "research-result",
      "research-btn",
      "Act as a research assistant. Explain clearly and do not invent sources.\n\n"
    );
  }

  // =====================================
  // MEDIA HELPERS
  // =====================================

  funct
