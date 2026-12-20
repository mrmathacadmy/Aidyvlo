(() => {
  "use strict";

  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  const FUNCTION_NAME = "aidyvlo-ai";

  let db = null;
  let currentUser = null;
  let authMode = "login";
  let busy = false;
  let activeChatId = null;
  let chatMessages = [];

  const $ = id => document.getElementById(id);
  const show = id => $(id)?.classList.remove("hidden");
  const hide = id => $(id)?.classList.add("hidden");
  const setText = (id, value) => {
    const el = $(id);
    if (el) el.textContent = String(value ?? "");
  };

  function showMessage(id, value) {
    setText(id, value);
  }

  function friendlyError(error) {
    const message = String(error?.message || error || "Unknown error");
    const lower = message.toLowerCase();
    if (lower.includes("invalid login credentials")) return "Email ya password galat hai.";
    if (lower.includes("email not confirmed")) return "Email confirm karein, phir login karein.";
    if (lower.includes("user already registered")) return "Account pehle se registered hai. Login karein.";
    if (lower.includes("failed to fetch")) return "Internet connection ya Supabase server check karein.";
    return message;
  }

  function setButtonBusy(id, state, busyLabel = "Please wait...") {
    const button = $(id);
    if (!button) return;
    if (state) {
      if (!button.dataset.oldLabel) button.dataset.oldLabel = button.textContent;
      button.disabled = true;
      button.textContent = busyLabel;
    } else {
      button.disabled = false;
      if (button.dataset.oldLabel) {
        button.textContent = button.dataset.oldLabel;
        delete button.dataset.oldLabel;
      }
    }
  }

  function setAuthMode(mode) {
    authMode = mode;
    $("login-tab")?.classList.toggle("active", mode === "login");
    $("signup-tab")?.classList.toggle("active", mode === "signup");
    $("name-field")?.classList.toggle("hidden", mode !== "signup");
    setText("auth-submit", mode === "signup" ? "Create account" : "Login");
    const password = $("password");
    if (password) password.autocomplete = mode === "signup" ? "new-password" : "current-password";
    showMessage("auth-message", "");
  }

  function closeDashboard() {
    currentUser = null;
    activeChatId = null;
    chatMessages = [];
    hide("dashboard");
    show("auth");
    renderMessages();
  }

  function openDashboard(user) {
    if (!user) return;
    currentUser = user;
    hide("auth");
    show("dashboard");
    const displayName = user.user_metadata?.display_name || user.email?.split("@")[0] || "Creator";
    setText("welcome", displayName);
    setText("user-email", user.email || "");
    navigate("chat");
    loadCredits();
    loadChatHistory();
    renderPlatforms();
    loadProjects();
  }

  async function initializeApp() {
    setText("year", new Date().getFullYear());

    $("login-tab")?.addEventListener("click", () => setAuthMode("login"));
    $("signup-tab")?.addEventListener("click", () => setAuthMode("signup"));

    $("toggle-password")?.addEventListener("click", () => {
      const input = $("password");
      if (!input) return;
      const reveal = input.type === "password";
      input.type = reveal ? "text" : "password";
      setText("toggle-password", reveal ? "Hide" : "Show");
    });

    $("auth-form")?.addEventListener("submit", handleAuth);
    $("logout")?.addEventListener("click", handleLogout);
    $("new-chat")?.addEventListener("click", newChat);

    $("menu-toggle")?.addEventListener("click", () => $("sidebar")?.classList.toggle("open"));
    $("sidebar-close")?.addEventListener("click", () => $("sidebar")?.classList.remove("open"));
    $("profile-menu")?.addEventListener("click", () => $("sidebar")?.classList.toggle("open"));

    $("plus-button")?.addEventListener("click", event => {
      event.stopPropagation();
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
    document.querySelectorAll("[data-suggestion]").forEach(button => {
      button.addEventListener("click", () => {
        const input = $("chat-prompt");
        if (input) { input.value = button.dataset.suggestion || ""; input.focus(); }
      });
    });

    $("chat-btn")?.addEventListener("click", sendChat);
    $("chat-prompt")?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendChat(); }
    });
    $("image-btn")?.addEventListener("click", () => generateMedia("image"));
    $("video-btn")?.addEventListener("click", () => generateMedia("video"));
    $("audio-btn")?.addEventListener("click", () => generateMedia("audio"));
    $("coding-btn")?.addEventListener("click", generateCode);
    $("research-btn")?.addEventListener("click", research);
    $("save-platform")?.addEventListener("click", () => savePlatform($("platform-name")?.value || ""));
    $("platform-name")?.addEventListener("keydown", event => {
      if (event.key === "Enter") { event.preventDefault(); savePlatform($("platform-name").value); }
    });
    $("add-platform-open")?.addEventListener("click", () => navigate("social"));
    $("save-project")?.addEventListener("click", saveProject);

    document.addEventListener("click", event => {
      const menu = $("plus-menu");
      if (menu && !menu.contains(event.target) && event.target !== $("plus-button")) hide("plus-menu");
    });

    // Attach form and UI listeners before checking the Supabase SDK.
    // This keeps Show/Hide and form feedback working even if the CDN is blocked.
    if (!window.supabase?.createClient) {
      showMessage(
        "auth-message",
        "Supabase SDK load nahi hui. Internet/CDN block ho sakta hai. Page refresh karke dobara try karein."
      );
      return;
    }

    try {
      db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    } catch (error) {
      showMessage("auth-message", friendlyError(error));
      return;
    }

    db.auth.onAuthStateChange((event, session) => {
      if (session?.user) openDashboard(session.user);
      else if (event === "SIGNED_OUT") closeDashboard();
    });

    try {
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      if (data.session?.user) openDashboard(data.session.user);
      else closeDashboard();
    } catch (error) {
      showMessage("auth-message", friendlyError(error));
    }
  }

  async function handleAuth(event) {
    event.preventDefault();
    if (!db || busy) {
      if (!db) showMessage("auth-message", "Supabase load nahi hua. Page refresh karein.");
      return;
    }

    const emailInput = $("email");
    const passwordInput = $("password");
    const email = emailInput?.value.trim() || "";
    const password = passwordInput?.value || "";
    const name = $("name")?.value.trim() || "";

    if (!email || !password) {
      showMessage("auth-message", "Email aur password dono bharein.");
      return;
    }
    if (password.length < 6) {
      showMessage("auth-message", "Password kam se kam 6 characters ka hona chahiye.");
      return;
    }
    if (authMode === "signup" && !name) {
      showMessage("auth-message", "Account banane ke liye apna naam likhein.");
      return;
    }

    busy = true;
    setButtonBusy("auth-submit", true, authMode === "signup" ? "Creating..." : "Logging in...");
    showMessage("auth-message", authMode === "signup" ? "Account create ho raha hai..." : "Login ho raha hai...");

    try {
      let result;
      if (authMode === "signup") {
        result = await db.auth.signUp({
          email,
          password,
          options: { data: { display_name: name } }
        });
      } else {
        result = await db.auth.signInWithPassword({ email, password });
      }
      if (result.error) throw result.error;

      if (result.data?.session?.user) {
        openDashboard(result.data.session.user);
        showMessage("app-message", "Login successful.");
      } else if (authMode === "signup") {
        showMessage("auth-message", "Account create ho gaya. Email confirmation maange to inbox check karein.");
      } else {
        showMessage("auth-message", "Login session nahi mili. Dobara try karein.");
      }
    } catch (error) {
      showMessage("auth-message", friendlyError(error));
      // Keep email/password values so the user can correct and retry.
    } finally {
      busy = false;
      setButtonBusy("auth-submit", false);
      setText("auth-submit", authMode === "signup" ? "Create account" : "Login");
    }
  }

  async function handleLogout() {
    if (!db) return;

    try {
      const { error } = await db.auth.signOut();

      if (error) throw error;

      closeDashboard();
      showMessage("auth-message", "Logged out.");
    } catch (error) {
      showMessage("app-message", friendlyError(error));
    }
  }

  function navigate(sectionId) {
    const target = $(sectionId);

    if (!target) {
      showMessage("app-message", "Section nahi mila: " + sectionId);
      return;
    }

    document.querySelectorAll(".tool").forEach(section => {
      section.classList.toggle("active", section.id === sectionId);
    });
  }

  async function callAI(payload) {
    if (!db || !currentUser) {
      throw new Error("Please login first.");
    }

    if (!payload || typeof payload !== "object") {
      throw new Error("Invalid AI request payload.");
    }

    if (!globalThis.crypto?.randomUUID) {
      throw new Error("Secure UUID support nahi mila. HTTPS par website kholein.");
    }

    const requestPayload = {
      ...payload,
      request_id: crypto.randomUUID()
    };

    const { data, error } = await db.functions.invoke(
      FUNCTION_NAME,
      { body: requestPayload }
    );

    if (error) {
      let detail = error.message || "AI request failed.";

      try {
        if (error.context) {
          const body = await error.context.json();
          detail = body.error || body.message || detail;
        }
      } catch (_) {}

      throw new Error(detail);
    }

    if (!data) {
      throw new Error("Server se response nahi mila.");
    }

    if (data.success === false) {
      throw new Error(data.error || data.message || "AI request failed.");
    }

    if (data.balance !== undefined) {
      setText("credits", data.balance);
    } else {
      loadCredits();
    }

    return data;
  }

  async function loadCredits() {
    if (!db || !currentUser) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_credit_wallets")
        .select("balance")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) throw error;
      setText("credits", data?.balance ?? 0);
    } catch (error) {
      console.error("Credits load error:", error);
    }
  }

  async function sendChat() {
    const input = $("chat-prompt");
    const prompt = input?.value.trim() || "";
    if (!prompt || busy) return;

    if (!currentUser) {
      showMessage("auth-message", "Chat use karne ke liye login karein.");
      return;
    }

    input.value = "";
    addMessage("user", prompt);
    busy = true;
    setButtonBusy("chat-btn", true, "Sending...");

    const pendingId = addMessage("assistant", "Soch raha hoon...");

    try {
      const data = await callAI({
        action: "chat",
        prompt,
        chat_id: activeChatId
      });

      const answer = data.reply || data.response || data.output || "Koi response nahi mila.";
      updateMessage(pendingId, answer);
      if (data.chat_id) activeChatId = data.chat_id;
      await saveChatMessage("user", prompt);
      await saveChatMessage("assistant", answer);
      loadChatHistory();
    } catch (error) {
      updateMessage(pendingId, "Error: " + friendlyError(error));
    } finally {
      busy = false;
      setButtonBusy("chat-btn", false);
    }
  }

  function addMessage(role, content) {
    const id = "msg-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    chatMessages.push({ id, role, content });
    renderMessages();
    return id;
  }

  function updateMessage(id, content) {
    const item = chatMessages.find(message => message.id === id);
    if (item) item.content = content;
    renderMessages();
  }

  function renderMessages() {
    const container = $("chat-messages");
    if (!container) return;

    container.innerHTML = "";

    if (!chatMessages.length) {
      const empty = document.createElement("div");
      empty.className = "empty-chat";
      empty.textContent = "Aidyvlo mein aapka swagat hai. Aaj kya banana ya poochhna chahte hain?";
      container.appendChild(empty);
      return;
    }

    chatMessages.forEach(message => {
      const row = document.createElement("div");
      row.className = "message " + message.role;
      const bubble = document.createElement("div");
      bubble.className = "message-bubble";
      bubble.textContent = message.content;
      row.appendChild(bubble);
      container.appendChild(row);
    });

    container.scrollTop = container.scrollHeight;
  }

  async function saveChatMessage(role, content) {
    if (!db || !currentUser) return;

    try {
      const { error } = await db.from("aidyvlo_chat_history").insert({
        user_id: currentUser.id,
        chat_id: activeChatId,
        role,
        content
      });
      if (error) throw error;
    } catch (error) {
      console.error("Chat save error:", error);
    }
  }
        loadCredits();
    }

    return data;
  }

  async function loadCredits() {
    if (!db || !currentUser) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_credit_wallets")
        .select("balance")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) throw error;
      setText("credits", data?.balance ?? "—");
    } catch (error) {
      console.warn("Credits:", error.message);
    }
  }

  function renderMessages() {
    const thread = $("chat-thread");
    if (!thread) return;

    thread.replaceChildren();

    $("chat-welcome")?.classList.toggle(
      "hidden",
      chatMessages.length > 0
    );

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

    const firstUser = chatMessages.find(
      item => item.role === "user"
    );

    const title = (
      firstUser?.content || "New Chat"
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
    if (!db || !currentUser || !$("chat-history")) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_chat_history")
        .select("id,title,messages,updated_at")
        .eq("user_id", currentUser.id)
        .order("updated_at", { ascending: false })
        .limit(50);

      if (error) throw error;

      const box = $("chat-history");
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

        button.textContent =
          "▤  " + (item.title || "New Chat");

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
      showMessage(
        "app-message",
        "History error: " + friendlyError(error)
      );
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

  async function sendChat() {
    const input = $("chat-prompt");
    const prompt = input?.value.trim();

    if (!prompt || busy) return;

    if (!currentUser) {
      return showMessage(
        "app-message",
        "Please login first."
      );
    }

    busy = true;
    input.value = "";

    chatMessages.push({
      role: "user",
      content: prompt
    });

    renderMessages();

    setButtonBusy("chat-btn", true, "…");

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

      await saveChat();

      showMessage("app-message", "Chat saved.");
    } catch (error) {
      $("chat-loading")?.remove();

      chatMessages.push({
        role: "assistant",
        content: "Error: " + friendlyError(error)
      });

      renderMessages();

      showMessage(
        "app-message",
        friendlyError(error)
      );
    } finally {
      busy = false;
      setButtonBusy("chat-btn", false);
    }
  }

  function renderMediaResult(targetId, data) {
    const output = $(targetId);
    if (!output) return;

    output.replaceChildren();

    const url =
      data.url ||
      data.image_url ||
      data.video_url ||
      data.audio_url ||
      data.data?.url;

    if (typeof url === "string" && url) {
      let element;

      if (/\.(mp4|webm)(\?|$)/i.test(url)) {
        element = document.createElement("video");
        element.controls = true;
      } else if (/\.(mp3|wav|ogg|m4a)(\?|$)/i.test(url)) {
        element = document.createElement("audio");
        element.controls = true;
      } else {
        element = document.createElement("img");
        element.alt = "Generated image";
      }

      element.src = url;
      element.style.maxWidth = "100%";

      output.appendChild(element);
    } else {
      const pre = document.createElement("pre");

      pre.textContent = JSON.stringify(data, null, 2);

      output.appendChild(pre);
    }

    show(targetId);
  }

  async function generateMedia(type) {
    const promptId = type + "-prompt";
    const resultId = type + "-result";
    const buttonId = type + "-btn";

    const prompt = $(promptId)?.value.trim();

    if (!prompt) {
      return showMessage(
        "app-message",
        "Pehle " + type + " prompt likhein."
      );
    }

    if (busy) return;

    busy = true;

    setButtonBusy(buttonId, true, "Working...");

    showMessage(
      "app-message",
      type + " request bheji ja rahi hai..."
    );

    try {
      const payload = {
        action: type,
        prompt
      };

      if (type === "video") {
        payload.duration =
          $("video-duration")?.value || "5";
      }

      const data = await callAI(payload);

      renderMediaResult(resultId, data);

      showMessage(
        "app-message",
        type + " request complete."
      );
    } catch (error) {
      showMessage(
        "app-message",
        type + " error: " + friendlyError(error)
      );
    } finally {
      busy = false;
      setButtonBusy(buttonId, false);
    }
  }
  async function runTextTool(
    prompt,
    resultId,
    buttonId,
    prefix
  ) {
    if (!prompt?.trim()) {
      return showMessage(
        "app-message",
        "Pehle prompt likhein."
      );
    }

    if (busy) return;

    busy = true;

    setButtonBusy(buttonId, true, "Working...");

    show(resultId);
    setText(resultId, "Aidyvlo is working...");

    try {
      const data = await callAI({
        action: "chat",
        prompt: prefix + prompt
      });

      const answer =
        data.result ??
        data.text ??
        data.output ??
        data.content ??
        JSON.stringify(data);

      setText(resultId, answer);
    } catch (error) {
      setText(
        resultId,
        "Error: " + friendlyError(error)
      );
    } finally {
      busy = false;
      setButtonBusy(buttonId, false);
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

  const SOCIAL_KEY = "aidyvlo_social_platforms";

  function getPlatforms() {
    try {
      return JSON.parse(
        localStorage.getItem(SOCIAL_KEY) || "[]"
      );
    } catch (_) {
      return [];
    }
  }

  function renderPlatforms() {
    const container = $("saved-platforms");
    if (!container) return;

    container.replaceChildren();

    getPlatforms().forEach(platform => {
      const row = document.createElement("div");
      row.className = "platform-item";

      const name = document.createElement("span");
      name.textContent = platform.name;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute(
        "aria-label",
        "Remove " + platform.name
      );

      remove.addEventListener("click", () => {
        localStorage.setItem(
          SOCIAL_KEY,
          JSON.stringify(
            getPlatforms().filter(
              item => item.id !== platform.id
            )
          )
        );

        renderPlatforms();
      });

      row.append(name, remove);
      container.appendChild(row);
    });
  }

  function savePlatform(value) {
    const name = String(value || "").trim();

    if (!name) {
      return showMessage(
        "social-result",
        "Platform ka naam enter karein."
      );
    }

    const list = getPlatforms();

    if (
      list.some(
        item =>
          item.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      return showMessage(
        "social-result",
        "Ye platform pehle se saved hai."
      );
    }

    list.push({
      id: Date.now(),
      name
    });

    localStorage.setItem(
      SOCIAL_KEY,
      JSON.stringify(list)
    );

    if ($("platform-name")) {
      $("platform-name").value = "";
    }

    showMessage(
      "social-result",
      name + " saved. Account abhi connected nahi hai."
    );

    renderPlatforms();
  }

  async function saveProject() {
    if (!db || !currentUser) {
      return showMessage(
        "app-message",
        "Please login first."
      );
    }

    const name =
      $("project-name")?.value.trim() || "";

    const content =
      $("project-content")?.value.trim() || "";

    if (!name || !content) {
      return showMessage(
        "app-message",
        "Project name aur notes dono bharein."
      );
    }

    setButtonBusy("save-project", true, "Saving...");

    try {
      const { error } = await db
        .from("aidyvlo_projects")
        .insert({
          user_id: currentUser.id,
          project_name: name,
          project_type: "note",
          content
        });

      if (error) throw error;

      $("project-name").value = "";
      $("project-content").value = "";

      showMessage("app-message", "Project saved.");

      await loadProjects();
    } catch (error) {
      showMessage(
        "app-message",
        "Project save error: " + friendlyError(error)
      );
    } finally {
      setButtonBusy("save-project", false);
    }
  }

  async function loadProjects() {
    if (!db || !currentUser) return;

    try {
      const { data, error } = await db
        .from("aidyvlo_projects")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(30);

      if (error) throw error;

      const list = $("project-list");
      if (!list) return;

      list.replaceChildren();

      if (!data?.length) {
        list.textContent =
          "Your saved projects will appear here.";
        return;
      }

      data.forEach(project => {
        const item = document.createElement("div");
        item.className = "project-item";

        const heading = document.createElement("strong");
        heading.textContent =
          project.project_name || "Untitled";

        const body = document.createElement("p");
        body.textContent = project.content || "";

        item.append(heading, body);
        list.appendChild(item);
      });
    } catch (error) {
      showMessage(
        "app-message",
        "Projects: " + friendlyError(error)
      );
    }
  }

  // Script initialization
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      initializeApp,
      { once: true }
    );
  } else {
    initializeApp();
  }

})();
