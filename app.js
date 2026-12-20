
(() => {
  "use strict";

  // AIDYVLO MAIN APP.JS

  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  const FUNCTION_NAME = "aidyvlo-ai";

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
    $("auth-message").textContent =
      "Supabase library load nahi hui.";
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

  function showDashboard(user) {
    currentUser = user;

    $("auth-view").classList.add("hidden");
    $("app-view").classList.remove("hidden");

    const topUser = $("top-user");

    if (topUser) {
      topUser.classList.remove("hidden");
      topUser.style.display = "flex";
    }

    const email = user.email || "";
    const metadata = user.user_metadata || {};

    const name =
      metadata.display_name ||
      metadata.full_name ||
      email.split("@")[0] ||
      "User";

    if ($("top-email")) {
      $("top-email").textContent = email;
    }

    if ($("welcome-name")) {
      $("welcome-name").textContent = name;
    }

    if (topUser && !$("logout-btn")) {
      const emailSpan = document.createElement("span");
      emailSpan.id = "top-email";
      emailSpan.textContent = email;

      const logout = document.createElement("button");
      logout.id = "logout-btn";
      logout.className = "button button-ghost button-small";
      logout.type = "button";
      logout.textContent = "Log out";
      logout.addEventListener("click", handleLogout);

      topUser.replaceChildren(emailSpan, logout);
    }

    loadCredits();
  }

  function showAuth() {
    currentUser = null;

    $("auth-view").classList.remove("hidden");
    $("app-view").classList.add("hidden");

    $("top-user")?.classList.add("hidden");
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

    $("name-wrap")?.classList.toggle(
      "hidden",
      mode !== "signup"
    );

    if ($("auth-submit")) {
      $("auth-submit").textContent =
        mode === "signup" ? "Create Account" : "Log in";
    }

    clearMessages();
  }

  $("login-tab")?.addEventListener(
    "click",
    () => setAuthMode("login")
  );

  $("signup-tab")?.addEventListener(
    "click",
    () => setAuthMode("signup")
  );

  // PASSWORD SHOW / HIDE

  $("password-toggle")?.addEventListener("click", () => {
    const field = $("password");
    const toggle = $("password-toggle");

    if (!field || !toggle) return;

    const showing = field.type === "password";

    field.type = showing ? "text" : "password";
    toggle.textContent = showing ? "Hide" : "Show";

    toggle.setAttribute(
      "aria-label",
      showing ? "Hide password" : "Show password"
    );

    toggle.setAttribute(
      "aria-pressed",
      String(showing)
    );
  });

  function getFriendlyError(error) {
    const message = String(
      error?.message || error || "Unknown error"
    );

    const lower = message.toLowerCase();

    if (
      lower.includes("invalid api key") ||
      lower.includes("apikey")
    ) {
      return "Supabase API key invalid hai.";
    }

    if (lower.includes("invalid login credentials")) {
      return "Email ya password galat hai.";
    }

    if (lower.includes("email not confirmed")) {
      return "Email verification pending hai.";
    }

    if (lower.includes("user already registered")) {
      return "Is email se account pehle se bana hua hai.";
    }

    return message;
  }

  // LOGIN AND SIGNUP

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
      showAuthMessage(
        "Password kam se kam 6 characters ka hona chahiye."
      );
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
      } else {
        result = await client.auth.signInWithPassword({
          email,
          password
        });
      }

      if (result.error) throw result.error;

      if (result.data.session && result.data.user) {
        showAuthMessage(
          authMode === "signup"
            ? "Account created successfully!"
            : "Login successful!",
          "success"
        );

        showDashboard(result.data.user);

      } else if (authMode === "signup") {
        showAuthMessage(
          "Account created. Email inbox check karein.",
          "success"
        );

      } else {
        showAuthMessage("Login session nahi mili.");
      }

    } catch (error) {
      console.error("Authentication error:", error);
      showAuthMessage(getFriendlyError(error));

    } finally {
      submit.disabled = false;

      submit.textContent =
        authMode === "signup"
          ? "Create Account"
          : "Log in";
    }
  });

  // CREDIT BALANCE

  async function loadCredits() {
    if (!currentUser) return;

    try {
      const { data, error } = await client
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
      console.error("Credit error:", error);

      showAppMessage(
        "Credit balance load nahi hua: " + error.message
      );
    }
  }

  // LOGOUT

  async function handleLogout() {
    const button = $("logout-btn");

    if (button) button.disabled = true;

    try {
      const { error } = await client.auth.signOut();

      if (error) throw error;

      showAuth();

      showAuthMessage(
        "Successfully logged out.",
        "success"
      );

    } catch (error) {
      showAppMessage("Logout error: " + error.message);

    } finally {
      if (button) button.disabled = false;
    }
  }

  $("logout-btn")?.addEventListener(
    "click",
    handleLogout
  );

  // CHAT AND IMAGE TABS

  document.querySelectorAll(".tool-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const tool = tab.dataset.tool;

      document.querySelectorAll(".tool-tab").forEach((item) => {
        item.classList.toggle("active", item === tab);
      });

      $("chat-tool")?.classList.toggle(
        "hidden",
        tool !== "chat"
      );

      $("image-tool")?.classList.toggle(
        "hidden",
        tool !== "image"
      );

      showAppMessage("");
    });
  });

  function newRequestId() {
    if (crypto.randomUUID) {
      return crypto.randomUUID();
    }

    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
      /[xy]/g,
      (c) => {
        const r = Math.random() * 16 | 0;

        return (
          c === "x" ? r : (r & 0x3 | 0x8)
        ).toString(16);
      }
    );
  }

  // IMAGE EXTRACTION

  function extractImageSource(data) {
    const visited = new WeakSet();

    function asImage(value, mime = "image/png") {
      if (typeof value !== "string") return null;

      const trimmed = value.trim();

      if (
        /^(https?:\/\/|data:image\/)/i.test(trimmed)
      ) {
        return trimmed;
      }

      if (
        trimmed.length > 1000 &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)
      ) {
        return `data:${mime};base64,${trimmed}`;
      }

      return null;
    }

    function walk(value, depth = 0, mime = "image/png") {
      if (value == null || depth > 14) return null;

      const direct = asImage(value, mime);

      if (direct) return direct;

      if (
        typeof value !== "object" ||
        visited.has(value)
      ) {
        return null;
      }

      visited.add(value);

      if (Array.isArray(value)) {
        for (const item of value) {
          const found = walk(item, depth + 1, mime);

          if (found) return found;
        }

        return null;
      }

      const mimeType =
        value.mime_type ||
        value.mimeType ||
        mime;

      const keys = [
        "image_url",
        "imageUrl",
        "url",
        "b64_json",
        "base64",
        "data",
        "inline_data",
        "inlineData",
        "images",
        "content",
        "parts",
        "message",
        "choices",
        "result",
        "output",
        "candidates"
      ];

      for (const key of keys) {
        if (key in value) {
          const found = walk(
            value[key],
            depth + 1,
            mimeType
          );

          if (found) return found;
        }
      }

      return null;
    }

    return walk(data);
  }

  // GENERATE CHAT OR IMAGE

  async function generate(action) {
    if (!currentUser) {
      showAppMessage("Please login first.");
      return;
    }

    if (isGenerating) return;

    const isChat = action === "chat";

    const promptInput = $(
      isChat ? "chat-prompt" : "image-prompt"
    );

    const resultBox = $(
      isChat ? "chat-result" : "image-result"
    );

    const button = $(
      isChat ? "chat-generate" : "image-generate"
    );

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
      resultBox.classList.remove("hidden");
      resultBox.textContent = "Please wait...";
    }

    showAppMessage("");

    try {
      const {
        data: sessionData,
        error: sessionError
      } = await client.auth.getSession();

      if (sessionError) throw sessionError;

      const token =
        sessionData.session?.access_token;

      if (!token) {
        throw new Error(
          "Login session expired. Please login again."
        );
      }

      const { data, error } =
        await client.functions.invoke(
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
        let details =
          error.message ||
          "Edge Function request failed";

        if (error.context) {
          try {
            const response =
              await error.context.json();

            details =
              response.message ||
              response.error ||
              details;

            if (response.code) {
              details += " (code: " +
                response.code + ")";
            }

          } catch (_) {}
        }

        throw new Error(details);
      }

      if (!data || data.success === false) {
        throw new Error(
          data?.message ||
          data?.error ||
          "Generation failed."
        );
      }

      if (
        data.balance !== undefined &&
        $("credit-balance")
      ) {
        $("credit-balance").textContent =
          String(data.balance);
      } else {
        await loadCredits();
      }

      // CHAT RESULT

      if (isChat) {
        const answer =
          data.result ??
          data.text ??
          data.output ??
          data.content ??
          data.choices?.[0]?.message?.content;

        resultBox.textContent =
          answer == null
            ? JSON.stringify(data, null, 2)
            : typeof answer === "string"
              ? answer
              : JSON.stringify(answer, null, 2);

      } else {

        // IMAGE PREVIEW AND DOWNLOAD

        const imageUrl = extractImageSource(data);

        resultBox.replaceChildren();

        if (
          imageUrl &&
          /^(https?:\/\/|data:image\/)/i.test(imageUrl)
        ) {
          const image = document.createElement("img");

          image.alt = "Aidyvlo generated image";
          image.loading = "eager";
          image.decoding = "async";

          image.style.display = "block";
          image.style.width = "100%";
          image.style.maxWidth = "100%";
          image.style.height = "auto";
          image.style.borderRadius = "12px";
          image.style.objectFit = "contain";

          image.addEventListener(
            "error",
            () => {
              const errorText =
                document.createElement("p");

              errorText.className = "message";

              errorText.textContent =
                "Image data mila, lekin browser image display nahi kar saka. Dobara generate karein.";

              resultBox.replaceChildren(errorText);
            },
            { once: true }
          );

          image.src = imageUrl;

          resultBox.appendChild(image);

          // DOWNLOAD BUTTON

          const download =
            document.createElement("a");

          download.href = imageUrl;

          download.download =
            "aidyvlo-generated-image.png";

          download.textContent =
            "Download image ↓";

          download.className =
            "button button-primary image-download";

          download.style.display = "inline-flex";
          download.style.marginTop = "14px";
          download.style.textDecoration = "none";
          download.style.cursor = "pointer";

          download.addEventListener(
            "click",
            async (event) => {
              if (!imageUrl.startsWith("http")) {
                return;
              }

              event.preventDefault();

              try {
                const response =
                  await fetch(imageUrl);

                if (!response.ok) {
                  throw new Error(
                    "Download request failed"
                  );
                }

                const blob =
                  await response.blob();

                const objectUrl =
                  URL.createObjectURL(blob);

                const temp =
                  document.createElement("a");

                temp.href = objectUrl;

                temp.download =
                  "aidyvlo-generated-image.png";

                document.body.appendChild(temp);

                temp.click();
                temp.remove();

                setTimeout(() => {
                  URL.revokeObjectURL(objectUrl);
                }, 1000);

              } catch (downloadError) {
                window.open(
                  imageUrl,
                  "_blank",
                  "noopener"
                );
              }
            }
          );

          resultBox.appendChild(download);

        } else {
          const errorText =
            document.createElement("p");

          errorText.className = "message";

          errorText.textContent =
            "Generation successful response mila, lekin image URL nahi mila. Runtime Logs check karein.";

          resultBox.appendChild(errorText);

          console.error(
            "No image source in response:",
            data
          );
        }
      }

      showAppMessage(
        "Generation successful!",
        "success"
      );

    } catch (error) {
      console.error("Generation error:", error);

      if (resultBox) {
        resultBox.classList.remove("hidden");

        resultBox.textContent =
          "Generation error: " + error.message;
      }

      showAppMessage(error.message);

      await loadCredits();

    } finally {
      isGenerating = false;

      if (button) {
        button.disabled = false;

        button.textContent = isChat
          ? "Generate response →"
          : "Generate image →";
      }
    }
  }

  $("chat-generate")?.addEventListener(
    "click",
    () => generate("chat")
  );

  $("image-generate")?.addEventListener(
    "click",
    () => generate("image")
  );

  $("chat-prompt")?.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Enter" &&
        !event.shiftKey
      ) {
        event.preventDefault();
        generate("chat");
      }
    }
  );

  // RESTORE SESSION

  client.auth.onAuthStateChange(
    (event, session) => {
      if (session?.user) {
        currentUser = session.user;
        showDashboard(session.user);
      } else {
        showAuth();
      }
    }
  );

  async function initialize() {
    try {
      const {
        data,
        error
      } = await client.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        showDashboard(data.session.user);
      } else {
        showAuth();
      }

      if ($("year")) {
        $("year").textContent =
          new Date().getFullYear();
      }

    } catch (error) {
      console.error("Initialization error:", error);

      showAuth();

      showAuthMessage(
        getFriendlyError(error)
      );
    }
  }

  initialize();

})();
submit.disabled
