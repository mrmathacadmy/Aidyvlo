(() => {
  "use strict";

  // ==========================================
  // AIDYVLO AI SUPER STUDIO
  // ==========================================

  const CONFIG = {
    SUPABASE_URL: "https://ffmkdvmoyaostffoqkop.supabase.co",
    SUPABASE_KEY: "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ",
    FUNCTION: "aidyvlo-ai"
  };

  const $ = id => document.getElementById(id);

  let client = null;
  let currentUser = null;
  let authMode = "login";
  let busy = false;
  let currentTool = "home";

  // ==========================================
  // INITIALIZATION
  // ==========================================

  async function initialize() {
    if (!window.supabase) {
      authMessage("Supabase library load nahi hui.");
      return;
    }

    client = window.supabase.createClient(
      CONFIG.SUPABASE_URL,
      CONFIG.SUPABASE_KEY
    );

    bindEvents();

    $("year").textContent = new Date().getFullYear();

    const { data, error } = await client.auth.getSession();

    if (error) {
      authMessage(error.message);
      return;
    }

    if (data.session?.user) {
      showDashboard(data.session.user);
    } else {
      showAuth();
    }

    client.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        currentUser = session.user;
        showDashboard(session.user);
      } else {
        showAuth();
      }
    });
  }

  // ==========================================
  // BASIC UI HELPERS
  // ==========================================

  function message(id, text, success = false) {
    const el = $(id);
    if (!el) return;

    el.textContent = text;
    el.style.color = success ? "#50dfaa" : "#ff7777";
  }

  function authMessage(text, success = false) {
    message("auth-message", text, success);
  }

  function appMessage(text, success = false) {
    message("app-message", text, success);
  }

  function showAuth() {
    currentUser = null;

    $("auth-view")?.classList.remove("hidden");
    $("app-view")?.classList.add("hidden");
    $("top-user")?.classList.add("hidden");
  }

  function showDashboard(user) {
    currentUser = user;

    $("auth-view")?.classList.add("hidden");
    $("app-view")?.classList.remove("hidden");
    $("top-user")?.classList.remove("hidden");

    if ($("top-email")) {
      $("top-email").textContent = user.email || "";
    }

    if ($("welcome-name")) {
      $("welcome-name").textContent =
        user.user_metadata?.display_name ||
        user.user_metadata?.full_name ||
        user.email?.split("@")[0] ||
        "Creator";
    }

    showTool("home");
    loadCredits();
  }

  // ==========================================
  // PASSWORD SHOW / HIDE
  // ==========================================

  function togglePassword() {
    const field = $("password");
    const button = $("password-toggle");

    if (!field || !button) return;

    const visible = field.type === "password";

    field.type = visible ? "text" : "password";
    button.textContent = visible ? "Hide" : "Show";
    button.setAttribute("aria-pressed", String(visible));
  }

  // ==========================================
  // LOGIN / SIGNUP
  // ==========================================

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

    $("name-wrap")?.classList.toggle(
      "hidden",
      mode !== "signup"
    );

    $("auth-submit").textContent =
      mode === "signup" ? "Create account" : "Log in";

    authMessage("");
  }

  async function authenticate(event) {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;
    const name = $("display-name")?.value.trim() || "";

    if (!email || !password) {
      authMessage("Email aur password bharein.");
      return;
    }

    if (password.length < 6) {
      authMessage("Password minimum 6 characters hona chahiye.");
      return;
    }

    const button = $("auth-submit");
    button.disabled = true;
    button.textContent = "Please wait...";

    try {
      let result;

      if (authMode === "signup") {
        result = await client.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: name }
          }
        });
      } else {
        result = await client.auth.signInWithPassword({
          email,
          password
        });
      }

      if (result.error) throw result.error;

      if (result.data.session) {
        showDashboard(result.data.user);
        authMessage("Login successful!", true);
      } else {
        authMessage(
          "Account created. Email verification check karein.",
          true
        );
      }

    } catch (error) {
      console.error(error);
      authMessage(error.message);

    } finally {
      button.disabled = false;
      button.textContent =
        authMode === "signup" ? "Create account" : "Log in";
    }
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function logout() {
    try {
      const { error } = await client.auth.signOut();

      if (error) throw error;

      showAuth();
      authMessage("Logged out successfully.", true);

    } catch (error) {
      appMessage(error.message);
    }
  }

  // ==========================================
  // DASHBOARD NAVIGATION
  // ==========================================

  function showTool(tool) {
    currentTool = tool;

    const names = [
      "home",
      "chat",
      "image",
      "video",
      "audio",
      "coding",
      "research",
      "social",
      "projects"
    ];

    names.forEach(name => {
      const panel = $(name + "-tool");

      if (panel) {
        panel.classList.toggle("hidden", name !== tool);
      }
    });

    document.querySelectorAll(".super-nav [data-tool]")
      .forEach(button => {
        button.classList.toggle(
          "active",
          button.dataset.tool === tool
        );
      });

    appMessage("");

    if (tool === "projects") {
      loadProjects();
    }
  }

  // ==========================================
  // CREDIT SYSTEM
  // ==========================================

  async function loadCredits() {
    if (!currentUser) return;

    try {
      const { data, error } = await client
        .from("aidyvlo_credit_wallets")
        .select("balance")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) throw error;

      $("credit-balance").textContent =
        data ? String(data.balance) : "0";

    } catch (error) {
      console.error("Credit loading error:", error);
      appMessage("Credits load nahi hue: " + error.message);
    }
  }

  // ==========================================
  // AI BACKEND REQUEST
  // ==========================================

  async function requestAI(action, prompt, extra = {}) {
    if (!currentUser) {
      throw new Error("Please login first.");
    }

    const {
      data: sessionData,
      error: sessionError
    } = await client.auth.getSession();

    if (sessionError) throw sessionError;

    const token = sessionData.session?.access_token;

    if (!token) {
      throw new Error("Session expired. Please login again.");
    }

    const { data, error } =
      await client.functions.invoke(CONFIG.FUNCTION, {
        body: {
          action,
          prompt,
          ...extra
        },
        headers: {
          Authorization: "Bearer " + token
        }
      });

    if (error) {
      let detail = error.message;

      try {
        const response = await error.context?.json();
        detail = response?.error ||
          response?.message ||
          detail;
      } catch (_) {}

      throw new Error(detail);
    }

    if (!data || data.success === false) {
      throw new Error(
        data?.error ||
        data?.message ||
        "AI request failed."
      );
    }

    if (data.balance !== undefined) {
      $("credit-balance").textContent =
        String(data.balance);
    } else {
      await loadCredits();
    }

    return data;
  }

  // ==========================================
  // OUTPUT HELPERS
  // ==========================================

  function showText(id, content) {
    const box = $(id);
    if (!box) return;

    box.classList.remove("hidden");
    box.replaceChildren();

    const pre = document.createElement("pre");

    pre.style.whiteSpace = "pre-wrap";
    pre.style.overflowWrap = "anywhere";
    pre.style.fontFamily = "inherit";

    pre.textContent =
      typeof content === "string"
        ? content
        : JSON.stringify(content, null, 2);

    box.appendChild(pre);
  }

  function extractImage(data) {
    const seen = new WeakSet();

    function search(value, mime = "image/png", depth = 0) {
      if (depth > 15 || value == null) return null;

      if (typeof value === "string") {
        if (/^https?:\/\//i.test(value)) return value;

        if (/^data:image\//i.test(value)) return value;

        if (
          value.length > 1000 &&
          /^[A-Za-z0-9+/]+={0,2}$/.test(value)
        ) {
          return "data:" + mime + ";base64," + value;
        }

        return null;
      }

      if (typeof value !== "object") return null;

      if (seen.has(value)) return null;
      seen.add(value);

      if (Array.isArray(value)) {
        for (const item of value) {
          const found = search(item, mime, depth + 1);
          if (found) return found;
        }
        return null;
      }

      const nextMime =
        value.mime_type ||
        value.mimeType ||
        mime;

      const keys = [
        "image_url",
        "imageUrl",
        "url",
        "b64_json",
        "base64",
        "inline_data",
        "inlineData",
        "data",
        "result",
        "output",
        "content",
        "parts",
        "candidates",
        "images"
      ];

      for (const key of keys) {
        if (key in value) {
          const found = search(
            value[key],
            nextMime,
            depth + 1
          );

          if (found) return found;
        }
      }

      return null;
    }

    return search(data);
  }

  function showImage(data) {
    const box = $("image-result");
    box.classList.remove("hidden");
    box.replaceChildren();

    const source = extractImage(data);

    if (!source) {
      showText(
        "image-result",
        "Image response mila, lekin image data nahi mila. Edge Function response check karein."
      );
      console.error("Image response:", data);
      return;
    }

    const img = document.createElement("img");

    img.src = source;
    img.alt = "Aidyvlo generated image";
    img.style.width = "100%";
    img.style.height = "auto";
    img.style.borderRadius = "12px";

    const download = document.createElement("a");

    download.textContent = "⬇ Download Image";
    download.className = "studio-action image-download";
    download.style.display = "inline-flex";
    download.style.marginTop = "15px";
    download.style.textDecoration = "none";

    download.href = source;
    download.download = "aidyvlo-image.png";

    box.append(img, download);

    img.onerror = () => {
      showText(
        "image-result",
        "Image load nahi hui. Image API ka returned format check karein."
      );
    };
  }

  // ==========================================
  // GENERATION ENGINE
  // ==========================================

  async function runGeneration({
    inputId,
    outputId,
    buttonId,
    action,
    transform,
    extra = {},
    image = false
  }) {
    if (busy) return;

    const prompt = $(inputId)?.value.trim();

    if (!prompt) {
      appMessage("Please enter your prompt.");
      return;
    }

    busy = true;

    const button = $(buttonId);

    const oldText = button.textContent;

    button.disabled = true;
    button.textContent = "Generating...";

    const output = $(outputId);

    output.classList.remove("hidden");
    output.textContent = "Please wait...";

    appMessage("");

    try {
      const finalPrompt = transform
        ? transform(prompt)
        : prompt;

      const data = await requestAI(
        action,
        finalPrompt,
        extra
      );

      if (image) {
        showImage(data);
      } else {
        const answer =
          data.result ??
          data.text ??
          data.output ??
          data.content ??
          data.choices?.[0]?.message?.content ??
          data;

        showText(outputId, answer);
      }

      appMessage("Request completed successfully.", true);

    } catch (error) {
      console.error(error);

      showText(
        outputId,
        "Error: " + error.message
      );

      appMessage(error.message);

      await loadCredits();

    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = oldText;
    }
  }

  // ==========================================
  // CHAT
  // ==========================================

  function generateChat() {
    runGeneration({
      inputId: "chat-prompt",
      outputId: "chat-result",
      buttonId: "chat-generate",
      action: "chat"
    });
  }

  // ==========================================
  // IMAGE GENERATION
  // ==========================================

  function generateImage() {
    runGeneration({
      inputId: "image-prompt",
      outputId: "image-result",
      buttonId: "image-generate",
      action: "image",
      image: true
    });
  }

  // ==========================================
  // CODING STUDIO
  // ==========================================

  function generateCode() {
    const language = $("coding-language").value;

    runGeneration({
      inputId: "coding-prompt",
      outputId: "coding-result",
      buttonId: "coding-generate",
      action: "chat",
      transform: prompt =>
        "Act as an expert software developer. " +
        "Help build and debug the following project. " +
        "Preferred language: " + language + ". " +
        "Give complete working code with explanations. " +
        prompt
    });
  }

  // ==========================================
  // RESEARCH STUDIO
  // ==========================================

  function generateResearch() {
    runGeneration({
      inputId: "research-prompt",
      outputId: "research-result",
      buttonId: "research-generate",
      action: "chat",
      transform: prompt =>
        "Act as a research assistant. " +
        "Analyze this topic carefully. " +
        "Give structured findings, limitations and sources " +
        "where available. Do not invent citations. Topic: " +
        prompt
    });
  }

  // ==========================================
  // SOCIAL MEDIA CONTENT STUDIO
  // ==========================================

  function generateSocialContent() {
    const platform = $("social-platform").value;

    runGeneration({
      inputId: "social-prompt",
      outputId: "social-result",
      buttonId: "social-generate",
      action: "chat",
      transform: prompt =>
        "Act as a social media content creator. " +
        "Create platform-appropriate content for " +
        platform + ". Include a title, caption, " +
        "hashtags and creative suggestions. " +
        "Do not claim that content has been published. " +
        "User request: " + prompt
    });
  }

  // ==========================================
  // VIDEO STUDIO
  // ==========================================

  function generateVideo() {
    const type = $("video-type").value;
    const duration = $("video-duration").value;

    appMessage(
      "Video Studio UI ready hai. Actual video generation ke liye Mesh API ke verified video model aur task-status integration ko Edge Function mein add karna baaki hai."
    );

    showText(
      "video-result",
      "Video generation abhi backend se connected nahi hai.\n\n" +
      "Selected mode: " + type +
      "\nDuration: " + duration + " seconds" +
      "\n\nAgle backend update mein model submission, task polling aur video download add honge."
    );
  }

  // ==========================================
  // AUDIO STUDIO
  // ==========================================

  function generateAudio() {
    appMessage(
      "Audio Studio UI ready hai. Actual voice generation ke liye verified audio model aur audio response handling add karni hogi."
    );

    showText(
      "audio-result",
      "Audio generation backend abhi connected nahi hai.\n\n" +
      "Agle backend update mein text-to-speech, audio playback aur download integration add hoga."
    );
  }

  // ==========================================
  // SOCIAL ACCOUNT CONNECTIONS
  // ==========================================

  function connectSocial(platform) {
    appMessage(
      platform +
      " connection ke liye official OAuth App ID, redirect URL, permissions aur secure backend callback configure karna baaki hai. Abhi account login ya password enter na karein."
    );
  }

  // ==========================================
  // MY PROJECTS
  // ==========================================

  async function loadProjects() {
    const box = $("projects-list");

    if (!box || !currentUser) return;

    box.textContent = "Loading projects...";

    try {
      const { data, error } = await client
        .from("aidyvlo_projects")
        .select("id,project_name,project_type,created_at")
        .eq("user_id", currentUser.id)
        .order("updated_at", { ascending: false });

      if (error) throw error;

      box.replaceChildren();

      if (!data?.length) {
        box.textContent = "No saved projects yet.";
        return;
      }

      data.forEach(project => {
        const item = document.createElement("div");

        item.style.padding = "12px";
        item.style.borderBottom = "1px solid #353b55";

        const title = document.createElement("strong");
        title.textContent = project.project_name;

        const detail = document.createElement("p");
        detail.textContent =
          project.project_type + " • " +
          new Date(project.created_at).toLocaleString();

        item.append(title, detail);
        box.appendChild(item);
      });

    } catch (error) {
      box.textContent = "Projects error: " + error.message;
    }
  }

  // ==========================================
  // EVENTS
  // ==========================================

  function bindEvents() {

    $("login-tab")?.addEventListener(
      "click",
      () => setAuthMode("login")
    );

    $("signup-tab")?.addEventListener(
      "click",
      () => setAuthMode("signup")
    );

    $("password-toggle")?.addEventListener(
      "click",
      togglePassword
    );

    $("auth-form")?.addEventListener(
      "submit",
      authenticate
    );

    $("logout-btn")?.addEventListener(
      "click",
      logout
    );

    document.querySelectorAll(
      ".super-nav [data-tool]"
    ).forEach(button => {
      button.addEventListener("click", () => {
        showTool(button.dataset.tool);
      });
    });

    document.querySelectorAll(
      "[data-open-tool]"
    ).forEach(button => {
      button.addEventListener("click", () => {
        showTool(button.dataset.openTool);
      });
    });

    $("chat-generate")?.addEventListener(
      "click",
      generateChat
    );

    $("image-generate")?.addEventListener(
      "click",
      generateImage
    );

    $("coding-generate")?.addEventListener(
      "click",
      generateCode
    );

    $("research-generate")?.addEventListener(
      "click",
      generateResearch
    );

    $("social-generate")?.addEventListener(
      "click",
      generateSocialContent
    );

    $("video-generate")?.addEventListener(
      "click",
      generateVideo
    );

    $("audio-generate")?.addEventListener(
      "click",
 
