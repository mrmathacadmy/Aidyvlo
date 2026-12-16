
(() => {
  "use strict";

  // ==========================================
  // AIDYVLO - MAIN APP.JS
  // ==========================================

  const SUPABASE_URL =
    "https://ffmkdvmoyaostffoqkop.supabase.co";

  const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";

  const FUNCTION_NAME = "aidyvlo-ai";

  // ==========================================
  // INITIALIZATION
  // ==========================================

  const $ = (id) => document.getElementById(id);

  const requiredElements = [
    "auth-view",
    "app-view",
    "auth-form",
    "email",
    "password",
    "auth-submit"
  ];

  for (const id of requiredElements) {
    if (!$(id)) {
      console.error("Missing HTML element:", id);
      return;
    }
  }

  if (!window.supabase) {
    alert("Supabase library not loaded. Check index.html.");
    return;
  }

  const client = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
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
  let isGenerating = false;

  // ==========================================
  // MESSAGES
  // ==========================================

  function showAuthMessage(message, type = "error") {
    const el = $("auth-message");
    if (!el) return;

    el.textContent = message;
    el.style.color =
      type === "success" ? "#16a34a" : "#ef4444";
  }

  function showAppMessage(message, type = "error") {
    const el = $("app-message");
    if (!el) return;

    el.textContent = message;
    el.style.color =
      type === "success" ? "#16a34a" : "#ef4444";
  }

  function clearMessages() {
    showAuthMessage("");
    showAppMessage("");
  }

  // ==========================================
  // AUTH TABS
  // ==========================================

  function setAuthMode(mode) {
    authMode = mode;

    const loginTab = $("login-tab");
    const signupTab = $("signup-tab");
    const nameWrap = $("name-wrap");
    const submit = $("auth-submit");

    if (loginTab) {
      loginTab.classList.toggle("active", mode === "login");
    }

    if (signupTab) {
      signupTab.classList.toggle("active", mode === "signup");
    }

    if (nameWrap) {
      nameWrap.style.display =
        mode === "signup" ? "block" : "none";
    }

    if (submit) {
      submit.textContent =
        mode === "signup" ? "Create Account" : "Login";
    }

    clearMessages();
  }

  $("login-tab")?.addEventListener("click", () => {
    setAuthMode("login");
  });

  $("signup-tab")?.addEventListener("click", () => {
    setAuthMode("signup");
  });

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  $("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;
    const displayName =
      $("display-name")?.value.trim() || "";

    if (!email || !password) {
      showAuthMessage("Email aur password dono bharein.");
      return;
    }

    if (password.length < 6) {
      showAuthMessage("Password kam se kam 6 characters ka hona chahiye.");
      return;
    }

    const submit = $("auth-submit");
    submit.disabled = true;
    submit.textContent = "Please wait...";

    clearMessages();

    try {
      let result;

      if (authMode === "signup") {
        result = await client.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: displayName
            }
          }
        });

        if (result.error) throw result.error;

        if (result.data.session) {
          showAuthMessage("Account created successfully!", "success");
        } else {
          showAuthMessage(
            "Account created. Email verification required ho sakti hai. Email check karein.",
            "success"
          );
        }
      } else {
        result = await client.auth.signInWithPassword({
          email,
          password
        });

        if (result.error) throw result.error;

        showAuthMessage("Login successful!", "success");
      }

      if (result.data.session) {
        currentUser = result.data.user;
        await showDashboard(currentUser);
      }

    } catch (error) {
      console.error("Authentication error:", error);

      showAuthMessage(
        getFriendlyError(error)
      );

    } finally {
      submit.disabled = false;
      submit.textContent =
        authMode === "signup" ? "Create Account" : "Login";
    }
  });

  // ==========================================
  // FRIENDLY ERROR MESSAGES
  // ==========================================

  function getFriendlyError(error) {
    const message = String(
      error?.message || error || "Unknown error"
    );

    const lower = message.toLowerCase();

    if (
      lower.includes("invalid api key") ||
      lower.includes("apikey")
    ) {
      return "Supabase API key invalid hai. Project URL aur Publishable Key check karein.";
    }

    if (
      lower.includes("invalid login credentials")
    ) {
      return "Email ya password galat hai.";
    }

    if (lower.includes("email not confirmed")) {
      return "Pehle apna email verify karein.";
    }

    if (lower.includes("user already registered")) {
      return "Is email se account pehle se bana hua hai. Login karein.";
    }

    if (lower.includes("password")) {
      return message;
    }

    return message;
  }

  // ==========================================
  // DASHBOARD
  // ==========================================

  async function showDashboard(user) {
    currentUser = user;

    $("auth-view").style.display = "none";
    $("app-view").style.display = "block";

    const email = user.email || "";
    const metadata = user.user_metadata || {};

    const name =
      metadata.display_name ||
      metadata.full_name ||
      email.split("@")[0] ||
      "User";

    if ($("top-user")) {
      $("top-user").textContent = name;
    }

    if ($("top-email")) {
      $("top-email").textContent = email;
    }

    if ($("welcome-name")) {
      $("welcome-name").textContent = name;
    }

    await loadCredits();
  }

  function showAuth() {
    currentUser = null;

    $("auth-view").style.display = "block";
    $("app-view").style.display = "none";
  }

  // ==========================================
  // CREDIT BALANCE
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

      if (!data) {
        if ($("credit-balance")) {
          $("credit-balance").textContent = "0";
        }
        return;
      }

      if ($("credit-balance")) {
        $("credit-balance").textContent = data.balance;
      }

    } catch (error) {
      console.error("Wallet error:", error);
      showAppMessage("Credit balance load nahi hua: " + error.message);
    }
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  $("logout-btn")?.addEventListener("click", async () => {
    const button = $("logout-btn");

    if (button) button.disabled = true;

    try {
      const { error } = await client.auth.signOut();

      if (error) throw error;

      showAuth();
      showAuthMessage("Successfully logged out.", "success");

    } catch (error) {
      showAppMessage("Logout error: " + error.message);

    } finally {
      if (button) button.disabled = false;
    }
  });

  // ==========================================
  // TOOL TABS
  // ==========================================

  document.querySelectorAll(".tool-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const tool = tab.dataset.tool;

      document.querySelectorAll(".tool-tab").forEach((item) => {
        item.classList.remove("active");
      });

      tab.classList.add("active");

      if ($("chat-tool")) {
        $("chat-tool").style.display =
          tool === "chat" ? "block" : "none";
      }

      if ($("image-tool")) {
        $("image-tool").style.display =
          tool === "image" ? "block" : "none";
      }

      showAppMessage("");
    });
  });

  // ==========================================
  // REQUEST ID
  // ==========================================

  function newRequestId() {
    if (crypto.randomUUID) {
      return crypto.randomUUID();
    }

    return (
      Date.now().toString(36) +
      Math.random().toString(36).slice(2)
    );
  }

  // ==========================================
  // AI GENERATION
  // ==========================================

  async function generate(action) {
    if (!currentUser) {
      showAppMessage("Please login first.");
      return;
    }

    if (isGenerating) return;

    const isChat = action === "chat";

    const promptInput = isChat
      ? $("chat-prompt")
      : $("image-prompt");

    const resultBox = isChat
      ? $("chat-result")
      : $("image-result");

    const button = isChat
      ? $("chat-generate")
      : $("image-generate");

    const prompt = promptInput?.value.trim();

    if (!prompt) {
      showAppMessage("Please enter your prompt.");
      return;
    }

    isGenerating = true;

    if (button) {
      button.disabled = true;
      button.textContent = "Generating...";
    }

    if (resultBox) {
      resultBox.textContent = "Please wait...";
    }

    showAppMessage("");

    try {
      const { data: sessionData, error: sessionError } =
        await client.auth.getSession();

      if (sessionError) throw sessionError;

      const token = sessionData.session?.access_token;

      if (!token) {
        throw new Error("Login session expired. Please login again.");
      }

      const { data, error } = await client.functions.invoke(
        FUNCTION_NAME,
        {
          body: {
            action,
            prompt,
            request_id: newRequestId()
          },
          headers: {
            Authorization: "Bearer " + token
          }
        }
      );

      if (error) {
        let details = error.message;

        if (error.context) {
          try {
            const response = await error.context.json();
            details =
              response.error ||
              response.message ||
              details;
          } catch (_) {}
        }

        throw new Error(details);
      }

      if (!data || data.success === false) {
        throw new Error(
          data?.error ||
          data?.message ||
          "Generation failed."
        );
      }

      if (data.balance !== undefined && $("credit-balance")) {
        $("credit-balance").textContent = data.balance;
      } else {
        await loadCredits();
      }

      if (isChat) {
        const answer =
          data.result ||
          data.text ||
          data.output ||
          data.content ||
          data.choices?.[0]?.message?.content;

        if (!answer) {
          resultBox.textContent = JSON.stringify(data, null, 2);
        } else {
          resultBox.textContent =
            typeof answer === "string"
              ? answer
              : JSON.stringify(answer, null, 2);
        }

      } else {
        const imageUrl =
          data.image_url ||
          data.url ||
          data.data?.[0]?.url ||
          data.images?.[0]?.url;

        if (imageUrl && /^https:\/\//i.test(imageUrl)) {
          resultBox.innerHTML = "";

          const image = document.createElement("img");
          image.src = imageUrl;
          image.alt = "Aidyvlo generated image";
          image.style.maxWidth = "100%";
          image.style.borderRadius = "12px";

          resultBox.appendChild(image);
        } else {
          resultBox.textContent =
            JSON.stringify(data, null, 2);
        }
      }

      showAppMessage("Generation successful!", "success");

    } catch (error) {
      console.error("Generation error:", error);

      if (resultBox) {
        resultBox.textContent =
          "Generation error: " + error.message;
      }

      showAppMessage(error.message);

      await loadCredits();

    } finally {
      isGenerating = false;

      if (button) {
        button.disabled = false;
        button.textContent =
          isChat ? "Generate" : "Generate Image";
      }
    }
  }

  // ==========================================
  // GENERATE BUTTONS
  // ==========================================

  $("chat-generate")?.addEventListener("click", () => {
    generate("chat");
  });

  $("image-generate")?.addEventListener("click", () => {
    generate("image");
  });

  // ==========================================
  // ENTER KEY SUPPORT
  // ==========================================

  $("chat-prompt")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      generate("chat");
    }
  });

  // ==========================================
  // AUTH STATE LISTENER
  // ==========================================

  client.auth.onAuthStateChange((event, session) => {
    if (session?.user) {
      currentUser = session.user;

      if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        showDashboard(session.user);
      }
    } else {
      showAuth();
    }
  });

  // ==========================================
  // INITIAL SESSION CHECK
  // ==========================================

  async function initialize() {
    try {
      const { data, error } = await client.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        await showDashboard(data.session.user);
      } else {
        showAuth();
      }

      if ($("year")) {
        $("year").textContent = new Date().getFullYear();
      }

    } catch (error) {
      console.error("Initialization error:", error);
      showAuth();
      showAuthMessage(getFriendlyError(error));
    }
  }

  initialize();

})();
    
