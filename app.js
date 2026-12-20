```javascript
    } catch (error) {
      showMessage("auth-message", friendlyError(error));
    } finally {
      busy = false;

      setButtonBusy("auth-submit", false);

      setText(
        "auth-submit",
        authMode === "signup" ? "Create account" : "Login"
      );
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

        payload.ratio =
          $("video-ratio")?.value || "16:9";

        payload.resolution =
          $("video-resolution")?.value || "720p";
      }

      if (type === "audio") {
        payload.speaker =
          $("audio-speaker")?.value || "ritu";

        payload.language =
          $("audio-language")?.value || "hi-IN";
      }

      const data = await callAI(payload);

      renderMediaResult(resultId, data);

      showMessage(
        "app-message",
        data.message || "Request complete."
      );
    } catch (error) {
      showMessage(
        "app-message",
        "Generation error: " + friendlyError(error)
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

    const name = $("project-name")?.value.trim() || "";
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
