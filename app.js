
(() => {
  "use strict";

  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";

  sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ
  // Service Role Key या Mesh API Key यहाँ कभी न डालें।
  const SUPABASE_PUBLISHABLE_KEY =
    "PASTE_YOUR_SUPABASE_PUBLISHABLE_KEY_HERE";

  const $ = (id) => document.getElementById(id);

  const authView = $("auth-view");
  const appView = $("app-view");
  const authMessage = $("auth-message");
  const appMessage = $("app-message");
  const authSubmit = $("auth-submit");
  const loginTab = $("login-tab");
  const signupTab = $("signup-tab");

  let mode = "login";
  let currentUser = null;
  let busy = false;

  $("year").textContent = new Date().getFullYear();

  if (!window.supabase?.createClient) {
    authMessage.textContent =
      "Supabase library could not load. Check your internet connection.";
    return;
  }

  if (SUPABASE_PUBLISHABLE_KEY.includes("PASTE_")) {
    authMessage.textContent =
      "Add your Supabase Publishable key in app.js before testing.";
    authMessage.classList.add("error");
  }

  const client = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  function showAuthMessage(text, error = false) {
    authMessage.textContent = text || "";
    authMessage.classList.toggle("error", error);
  }

  function showAppMessage(text, error = false) {
    appMessage.textContent = text || "";
    appMessage.classList.toggle("error", error);
  }

  function setMode(next) {
    mode = next;

    loginTab.classList.toggle("active", mode === "login");
    signupTab.classList.toggle("active", mode === "signup");

    $("name-wrap").classList.toggle(
      "hidden",
      mode !== "signup"
    );

    $("auth-submit").textContent =
      mode === "login" ? "Log in" : "Create account";

    $("password").autocomplete =
      mode === "login" ? "current-password" : "new-password";

    showAuthMessage("");
  }

  function showDashboard(user) {
    currentUser = user;

    authView.classList.add("hidden");
    appView.classList.remove("hidden");

    $("top-user").classList.remove("hidden");
    $("top-email").textContent = user.email || "";

    const displayName =
      user.user_metadata?.display_name ||
      (user.email ? user.email.split("@")[0] : "creator");

    $("welcome-name").textContent = displayName;

    loadWallet();
  }

  function showLoggedOut() {
    currentUser = null;

    appView.classList.add("hidden");
    authView.classList.remove("hidden");

    $("top-user").classList.add("hidden");
    $("credit-balance").textContent = "—";
  }

  async function loadWallet() {
    if (!currentUser) return;

    $("credit-balance").textContent = "…";

    const { data, error } = await client
      .from("aidyvlo_credit_wallets")
      .select("balance")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) {
      $("credit-balance").textContent = "!";

      showAppMessage(
        "Could not load credits: " + error.message,
        true
      );

      return;
    }

    $("credit-balance").textContent =
      data ? String(data.balance) : "0";
  }

  async function handleAuth(event) {
    event.preventDefault();

    if (busy) return;

    busy = true;
    authSubmit.disabled = true;

    showAuthMessage(
      mode === "login" ? "Logging in…" : "Creating account…"
    );

    const email = $("email").value.trim();
    const password = $("password").value;

    try {
      if (mode === "signup") {
        const displayName = $("display-name").value.trim();

        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: displayName
            }
          }
        });

        if (error) throw error;

        if (data.session && data.user) {
          showDashboard(data.user);
          showAuthMessage("");
        } else {
          showAuthMessage(
            "Account created. Check your email for the verification link, then log in."
          );
        }

      } else {
        const { data, error } =
          await client.auth.signInWithPassword({
            email,
            password
          });

        if (error) throw error;

        showDashboard(data.user);
        showAuthMessage("");
      }

    } catch (error) {
      showAuthMessage(
        error.message || "Authentication failed.",
        true
      );

    } finally {
      busy = false;
      authSubmit.disabled = false;
    }
  }

  async function logout() {
    const { error } = await client.auth.signOut();

    if (error) {
      showAppMessage(error.message, true);
    } else {
      showLoggedOut();
    }
  }

  function newRequestId() {
    if (crypto.randomUUID) {
      return crypto.randomUUID();
    }

    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
      /[xy]/g,
      (c) => {
        const r = Math.random() * 16 | 0;

        return (
          c === "x" ? r : (r & 3 | 8)
        ).toString(16);
      }
    );
  }

  async function generate(action) {
    if (!currentUser || busy) return;

    const prompt = $(
      action === "chat" ? "chat-prompt" : "image-prompt"
    ).value.trim();

    const resultBox = $(
      action === "chat" ? "chat-result" : "image-result"
    );

    const button = $(
      action === "chat" ? "chat-generate" : "image-generate"
    );

    if (!prompt) {
      showAppMessage("Enter a prompt first.", true);
      return;
    }

    busy = true;
    button.disabled = true;
    button.textContent = "Generating…";

    resultBox.classList.remove("hidden");
    resultBox.textContent =
      "Working on your request. Please wait…";

    showAppMessage("");

    try {
      const {
        data: sessionData,
        error: sessionError
      } = await client.auth.getSession();

      if (sessionError || !sessionData.session) {
        throw new Error(
          "Your session expired. Please log in again."
        );
      }

      const { data, error } =
        await client.functions.invoke("aidyvlo-ai", {
          body: {
            action,
            prompt,
            request_id: newRequestId()
          }
        });

      if (error) {
        let detail = error.message || "Function request failed";

        try {
          const context = error.context;

          if (context && typeof context.json === "function") {
            const payload = await context.json();

            detail =
              payload.message ||
              payload.error ||
              detail;
          }
        } catch (_) {}

        throw new Error(detail);
      }

      if (!data?.success) {
        throw new Error(
          data?.message ||
          data?.error ||
          "Generation failed."
        );
      }

      resultBox.replaceChildren();

      if (action === "chat") {
        const text =
          data.result?.choices?.[0]?.message?.content;

        resultBox.textContent =
          typeof text === "string"
            ? text
            : JSON.stringify(data.result, null, 2);

      } else {
        const imageUrl =
          data.result?.data?.[0]?.url ||
          data.result?.choices?.[0]?.message
            ?.images?.[0]?.image_url?.url;

        if (
          imageUrl &&
          /^https:\/\//i.test(imageUrl)
        ) {
          const img = document.createElement("img");

          img.src = imageUrl;
          img.alt = "AI generated image";
          img.loading = "lazy";

          resultBox.appendChild(img);

          const link = document.createElement("a");

          link.href = imageUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "Open generated image";

          resultBox.appendChild(link);

        } else {
          resultBox.textContent =
            JSON.stringify(data.result, null, 2);
        }
      }

      showAppMessage(
        `Done. ${data.credits_used} credits used; ${data.credits_remaining ?? "?"} remaining.`
      );

      await loadWallet();

    } catch (error) {
      resultBox.textContent =
        error.message || "Something went wrong.";

      showAppMessage(
        error.message || "Generation failed.",
        true
      );

      await loadWallet();

    } finally {
      busy = false;
      button.disabled = false;

      button.innerHTML =
        action === "chat"
          ? 'Generate response <span>→</span>'
          : 'Generate image <span>→</span>';
    }
  }

  loginTab.addEventListener("click", () => {
    setMode("login");
  });

  signupTab.addEventListener("click", () => {
    setMode("signup");
  });

  $("auth-form").addEventListener(
    "submit",
    handleAuth
  );

  $("logout-btn").addEventListener(
    "click",
    logout
  );

  $("chat-generate").addEventListener(
    "click",
    () => generate("chat")
  );

  $("image-generate").addEventListener(
    "click",
    () => generate("image")
  );

  document.querySelectorAll(".tool-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tool-tab").forEach((item) => {
        item.classList.toggle("active", item === tab);
      });

      $("chat-tool").classList.toggle(
        "hidden",
        tab.dataset.tool !== "chat"
      );

      $("image-tool").classList.toggle(
        "hidden",
        tab.dataset.tool !== "image"
      );

      showAppMessage("");
    });
  });

  client.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      showLoggedOut();
    } else if (session?.user) {
      showDashboard(session.user);
    }
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error) {
      showAuthMessage(error.message, true);
    }

    if (data.session?.user) {
      showDashboard(data.session.user);
    } else {
      showLoggedOut();
    }
  });

})();
    
