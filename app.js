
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
  let chatMode = "chat";
  let appLanguage = "en";
  let replyLanguage = "auto";
  let inputLanguage = "auto";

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

    if (lower.includes("invalid login credentials"))
      return "Email ya password galat hai.";

    if (lower.includes("email not confirmed"))
      return "Email confirm karein, phir login karein.";

    if (lower.includes("user already registered"))
      return "Account pehle se registered hai. Login karein.";

    if (lower.includes("failed to fetch"))
      return "Internet connection ya Supabase server check karein.";

    return message;
  }

  function setButtonBusy(id, state, busyLabel = "Please wait...") {
    const button = $(id);
    if (!button) return;

    if (state) {
      if (!button.dataset.oldLabel)
        button.dataset.oldLabel = button.textContent;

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

    setText(
      "auth-submit",
      mode === "signup" ? "Create account" : "Login"
    );

    const password = $("password");

    if (password) {
      password.autocomplete =
        mode === "signup" ? "new-password" : "current-password";
    }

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

    const displayName =
      user.user_metadata?.display_name ||
      user.email?.split("@")[0] ||
      "Creator";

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
    $("settings-open")?.addEventListener("click", openSettings);
    $("settings-close")?.addEventListener("click", closeSettings);
    $("settings-modal")?.addEventListener("click", event => {
      if (event.target === $("settings-modal")) closeSettings();
    });
    $("theme-dark")?.addEventListener("click", () => setTheme("dark"));
    $("theme-light")?.addEventListener("click", () => setTheme("light"));
    $("recharge-credits")?.addEventListener("click", () => {
      showMessage("settings-message", "Credit recharge checkout abhi setup nahi hai. Paid recharge ko guardian/authorized account ke through enable karna hoga.");
    });
    $("settings-logout")?.addEventListener("click", handleLogout);
    applySavedTheme();
    applySavedLanguage();
    $("app-language")?.addEventListener("change", event => setAppLanguage(event.target.value));
    $("reply-language-select")?.addEventListener("change", event => { replyLanguage=event.target.value||"auto"; try{localStorage.setItem("aidyvlo_reply_language",replyLanguage);}catch(_){} });
    $("input-language-select")?.addEventListener("change", event => { inputLanguage=event.target.value||"auto"; try{localStorage.setItem("aidyvlo_input_language",inputLanguage);}catch(_){} });
    $("new-chat")?.addEventListener("click", newChat);

    $("menu-toggle")?.addEventListener("click", () =>
      $("sidebar")?.classList.toggle("open")
    );

    $("sidebar-close")?.addEventListener("click", () =>
      $("sidebar")?.classList.remove("open")
    );

    $("profile-menu")?.addEventListener("click", () =>
      $("sidebar")?.classList.toggle("open")
    );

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

        if (input) {
          input.value = button.dataset.suggestion || "";
          input.focus();
        }
      });
    });

    $("chat-btn")?.addEventListener("click", sendChat);
    updateComposerActions();
    $("voice-input-button")?.addEventListener("click", toggleVoiceInput);

    document.querySelectorAll("[data-chat-mode]").forEach(button => button.addEventListener("click", () => {
      chatMode = button.dataset.chatMode || "chat";
      document.querySelectorAll("[data-chat-mode]").forEach(item => item.classList.toggle("active", item === button));
      setText("chat-mode-label", chatMode === "chat" ? "Chat mode" : (chatMode === "image" ? "Image generation mode" : "Video generation mode"));
      $("chat-prompt")?.focus();
    }));
    $("connectors-open")?.addEventListener("click", openConnectors);
    $("connectors-close")?.addEventListener("click", () => hide("connectors-modal"));
    $("connectors-modal")?.addEventListener("click", event => { if(event.target === $("connectors-modal")) hide("connectors-modal"); });

    $("chat-prompt")?.addEventListener("input", updateComposerActions);
    $("chat-prompt")?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendChat();
      }
    });

    $("image-btn")?.addEventListener("click", () =>
      generateMedia("image")
    );

    $("video-btn")?.addEventListener("click", () =>
      generateMedia("video")
    );

    $("audio-btn")?.addEventListener("click", () =>
      generateMedia("audio")
    );

    $("coding-btn")?.addEventListener("click", generateCode);
    $("research-btn")?.addEventListener("click", research);

    $("save-platform")?.addEventListener("click", () =>
      savePlatform($("platform-name")?.value || "")
    );

    $("platform-name")?.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        savePlatform($("platform-name").value);
      }
    });

    $("add-platform-open")?.addEventListener("click", () =>
      navigate("social")
    );

    $("save-project")?.addEventListener("click", saveProject);

    document.addEventListener("click", event => {
      const menu = $("plus-menu");

      if (
        menu &&
        !menu.contains(event.target) &&
        event.target !== $("plus-button")
      ) {
        hide("plus-menu");
      }
    });

    if (!window.supabase?.createClient) {
      showMessage(
        "auth-message",
        "Supabase SDK load nahi hui. Internet/CDN block ho sakta hai. Page refresh karke dobara try karein."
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
      showMessage("auth-message", friendlyError(error));
      return;
    }

    db.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        openDashboard(session.user);
      } else if (event === "SIGNED_OUT") {
        closeDashboard();
      }
    });

    try {
      const { data, error } = await db.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        openDashboard(data.session.user);
      } else {
        closeDashboard();
      }
    } catch (error) {
      showMessage("auth-message", friendlyError(error));
    }
  }

  async function handleAuth(event) {
    event.preventDefault();

    if (!db || busy) {
      if (!db) {
        showMessage("auth-message", "Supabase load nahi hua. Page refresh karein.");
      }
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
      showMessage(
        "auth-message",
        "Password kam se kam 6 characters ka hona chahiye."
      );
      return;
    }

    if (authMode === "signup" && !name) {
      showMessage(
        "auth-message",
        "Account banane ke liye apna naam likhein."
      );
      return;
    }

    busy = true;

    setButtonBusy(
      "auth-submit",
      true,
      authMode === "signup" ? "Creating..." : "Logging in..."
    );

    showMessage(
      "auth-message",
      authMode === "signup"
        ? "Account create ho raha hai..."
        : "Login ho raha hai..."
    );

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

      if (result.data?.session?.user) {
        openDashboard(result.data.session.user);
        showMessage("app-message", "Login successful.");
      } else if (authMode === "signup") {
        showMessage(
          "auth-message",
          "Account create ho gaya. Email confirmation maange to inbox check karein."
        );
      } else {
        showMessage(
          "auth-message",
          "Login session nahi mili. Dobara try karein."
        );
      }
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
      throw new Error(
        "Secure UUID support nahi mila. HTTPS par website kholein."
      );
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
      throw new Error(
        data.error || data.message || "AI request failed."
      );
    }

    if (data.balance !== undefined) {
      setText("credits", data.balance);
      setText("settings-credits", data.balance);
    } else {
      loadCredits();
    }

    return data;
  }


  const UI_TEXT = {
    en: {
      "login-tab":"Login","signup-tab":"Create account","settings-title":"Settings",
      "settings-desc":"Manage your Aidyvlo preferences.","theme":"Theme",
      "theme-desc":"Choose your workspace appearance","app-language":"App language",
      "app-language-desc":"Choose the interface language","input-language":"Input language","input-language-desc":"Choose the language you type or speak","reply-language":"Reply language",
      "reply-language-desc":"Automatically match the language you use in each message",
      "connectors-title":"Connectors","connectors-desc":"Browse and search the connector directory.",
      "chat-placeholder":"Message Aidyvlo...","welcome-title":"What can I help you create?",
      "welcome-desc":"Ask a question, explore an idea or start creating."
    },
    hi: {
      "login-tab":"लॉगिन","signup-tab":"खाता बनाएँ","settings-title":"सेटिंग्स",
      "settings-desc":"Aidyvlo की प्राथमिकताएँ बदलें।","theme":"थीम",
      "theme-desc":"वर्कस्पेस का रूप चुनें","app-language":"ऐप की भाषा",
      "app-language-desc":"इंटरफ़ेस की भाषा चुनें","input-language":"इनपुट भाषा","input-language-desc":"जिस भाषा में आप लिखते या बोलते हैं उसे चुनें","reply-language":"जवाब की भाषा",
      "reply-language-desc":"हर संदेश में इस्तेमाल की गई भाषा में अपने-आप जवाब पाएँ",
      "connectors-title":"कनेक्टर्स","connectors-desc":"कनेक्टर सूची खोजें और देखें।",
      "chat-placeholder":"Aidyvlo को संदेश लिखें...","welcome-title":"मैं आपके लिए क्या बना सकता हूँ?",
      "welcome-desc":"सवाल पूछें, विचार जानें या कुछ बनाना शुरू करें।"
    }
  };
  const SUPPORTED_REPLY_LANGUAGES = "af am ar az be bg bn bs ca ceb co cs cy da de el en eo es et eu fa fi fil fr fy ga gd gl gu ha haw he hi hmn hr ht hu hy id ig is it ja jv ka kk km kn ko ku ky la lb lo lt lv mg mi mk ml mn mr ms mt my ne nl no ny pa pl ps pt ro ru rw si sk sl sn sd so sq sr st su sv sw ta te tg th tr uk ur uz vi xh yi yo zu ab ace ach ada ady agq ain ak ale alt an ang arc arn arp as ast av avk awa ay ba bal ban bar bas bax bbc bci bcl bem bew bez bfd bfq bfy bgc bho bik bin bjn bkm bla br brx bss bua bug byn cad car cch cgg ch chk chm cho chp chr chy ckb cop cr crh csb cu cv dak dar dav del den dgr dje doi dsb dua dyo dyu dzg ebu efi egy eka elx enm esu eve ewo fan fat ff fj fon fur gaa gag gan gez gil glk gn gom gor got grb grc gsw guc guz gv gwi hak haw hil hit hni ho hsb hsn hte hui iba ibb ido ik ilo inh io iu izh jam jbo jmc jpr jrb kaa kab kac kaj kam kaw kbd kcg kck kfo kg kgp kha kho ki kiu kj kk kkj kl kln kmb koi kok kos kpe krc kri krj krl kru ksb ksf ksh ku kum kv kw kx ky la lad lag lah lam lb lez lfn lg li lij liv lkt lmo lol loz lrc lt lu lua lui lun luo lus luy lzh mad maf mag mai mak man mas mde mdf men mer mfe mgh mgo mic min mk ml mn moh mos mr mtr mua mus mwl mwr mym myv mzn na nah nap naq nb nd nds ne new ng nia niu njo nl nmg nnh no nog non nov nqo nr nso nus nv nw ny nyn nyo nzi oc oj om or os osa ota pa pag pal pam pap pau pcd pdc pdt peo pfl phn pi pih pl pms pnt pon prg pro prs ps pt qu quc raj rap rar rgn rif rm rn ro roa rom root rtg ru rue rug rw rwk sa sah sam saq sas sat saz sbp sc scn sco sd se see seh sel ses sg sga sgs shi shn shu sid sigh si sjn sk skr sl sm sma smj smn sms sn so sog sr srn srr ss ssy st su suk sus sv sw syr szl ta tay te tem teo ter tet tg th ti tig tiv tk tkl tkr tl tlh tli tly tn to tog tpi tr trv ts tt tum tvl tw tyv udm ug uga uk umb und ur uz vai ve vec vep vi vls vmf vo vot vro vun wa wae wal war was wbp wo wuu xal xh xmf xog yao yap ybb yi yka yo yue za zap zbl zea zgh zh zu".split(/\s+/);
  const LANGUAGE_VARIANTS = ["en-US","en-GB","en-IN","es-ES","es-MX","fr-FR","fr-CA","pt-BR","pt-PT","zh-CN","zh-TW","zh-HK","ar-EG","ar-SA","sw-KE","sw-TZ","de-DE","it-IT","nl-NL","ru-RU","ja-JP","ko-KR","hi-IN","bn-IN","ta-IN","te-IN","ur-PK","pa-IN","gu-IN","mr-IN","kn-IN","ml-IN","or-IN","as-IN","ne-NP","id-ID","ms-MY","fil-PH","vi-VN","th-TH","tr-TR","fa-IR","he-IL","uk-UA","pl-PL","ro-RO","el-GR","sv-SE","da-DK","fi-FI","no-NO","cs-CZ","hu-HU","sr-RS","hr-HR","bg-BG","af-ZA"];
  function fillLanguageSelect(select, selectedValue) {
    if(!select)return;
    const display=new Intl.DisplayNames([appLanguage==="hi"?"hi":"en"],{type:"language"});
    const codes=[...new Set([...SUPPORTED_REPLY_LANGUAGES,...LANGUAGE_VARIANTS])].sort();
    select.replaceChildren();
    const auto=document.createElement("option");auto.value="auto";auto.textContent=appLanguage==="hi"?"अपने-आप पहचानें":"Auto-detect";select.appendChild(auto);
    codes.forEach(code=>{try{const option=document.createElement("option");option.value=code;option.textContent=(display.of(code)||code)+" ("+code+")";select.appendChild(option);}catch(_){}});
    select.value=selectedValue;
    if(select.value!==selectedValue)select.value="auto";
  }
  function populateReplyLanguages() {
    fillLanguageSelect($("reply-language-select"),replyLanguage);
    fillLanguageSelect($("input-language-select"),inputLanguage);
    const countLabel=$("reply-language-count");if(countLabel)countLabel.textContent=new Set([...SUPPORTED_REPLY_LANGUAGES,...LANGUAGE_VARIANTS]).size+" language codes listed";
  }
  function setAppLanguage(language) {
    appLanguage = language === "hi" ? "hi" : "en";
    populateReplyLanguages();
    try { localStorage.setItem("aidyvlo_language", appLanguage); } catch (_) {}
    document.documentElement.lang = appLanguage;
    const t = UI_TEXT[appLanguage];
    setText("login-tab", t["login-tab"]);
    setText("signup-tab", t["signup-tab"]);
    setText("settings-title", t["settings-title"]);
    const settingsDesc = document.querySelector("#settings-title + p");
    if (settingsDesc) settingsDesc.textContent = t["settings-desc"];
    const settingsRows = document.querySelectorAll("#settings-modal .settings-row");
    if (settingsRows[0]) { settingsRows[0].querySelector("strong").textContent=t["app-language"]; settingsRows[0].querySelector("small").textContent=t["app-language-desc"]; }
    if (settingsRows[1]) { settingsRows[1].querySelector("strong").textContent=t["input-language"]; settingsRows[1].querySelector("small").textContent=t["input-language-desc"]; }
    if (settingsRows[2]) { settingsRows[2].querySelector("strong").textContent=t["reply-language"]; settingsRows[2].querySelector("small").textContent=t["reply-language-desc"]; }
    if (settingsRows[3]) { settingsRows[3].querySelector("strong").textContent=t["theme"]; settingsRows[3].querySelector("small").textContent=t["theme-desc"]; }
    setText("connectors-title", t["connectors-title"]);
    const connectorDesc = document.querySelector("#connectors-title + p");
    if (connectorDesc) connectorDesc.textContent = t["connectors-desc"];
    if ($("chat-prompt")) $("chat-prompt").placeholder = t["chat-placeholder"];
    const welcomeTitle = document.querySelector("#chat-welcome h1");
    const welcomeDesc = document.querySelector("#chat-welcome > p");
    if (welcomeTitle) welcomeTitle.textContent = t["welcome-title"];
    if (welcomeDesc) welcomeDesc.textContent = t["welcome-desc"];
    if ($("app-language")) $("app-language").value = appLanguage;
    setAuthMode(authMode);
  }
  function applySavedLanguage() {
    let saved = "en";
    try { saved = localStorage.getItem("aidyvlo_language") || "en"; } catch (_) {}
    setAppLanguage(saved);
    try { replyLanguage=localStorage.getItem("aidyvlo_reply_language")||"auto"; } catch (_) {}
    populateReplyLanguages();
  }

  function openSettings() {
    if (!currentUser) return;
    if ($("app-language")) $("app-language").value = appLanguage;
    setText("settings-email", currentUser.email || "");
    setText("settings-credits", $("credits")?.textContent || "—");
    show("settings-modal");
  }

  function closeSettings() {
    hide("settings-modal");
    showMessage("settings-message", "");
  }

  function setTheme(theme) {
    const selected = theme === "dark" ? "dark" : "light";
    document.body.dataset.theme = selected;
    try { localStorage.setItem("aidyvlo_theme", selected); } catch (_) {}
    $("theme-dark")?.classList.toggle("active", selected === "dark");
    $("theme-light")?.classList.toggle("active", selected === "light");
  }

  function applySavedTheme() {
    let saved = "light";
    try { saved = localStorage.getItem("aidyvlo_theme") || "light"; } catch (_) {}
    setTheme(saved);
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
      setText("settings-credits", data?.balance ?? 0);
    } catch (error) {
      console.error("Credits load error:", error);
    }
  }
  
  function resolveChatRoute(prompt, selectedMode) {
    const routes = window.AIDYVLO_CHAT_ROUTER || [];
    const find = id => routes.find(item => item.id === id);
    const fallback = find("chat") || {
      id: "chat",
      name: "AI Chat",
      action: "chat",
      standard: "Answer helpfully and clearly."
    };

    if (selectedMode === "image" || selectedMode === "video") {
      return find(selectedMode) || {
        id: selectedMode,
        name: selectedMode,
        action: selectedMode,
        standard: "Create the requested media and return a usable media asset."
      };
    }

    const text = String(prompt || "").toLowerCase().normalize("NFKC");
    const rules = [
      ["thumbnail", /\b(thumbnail|video title|title ideas|थंबनेल|शीर्षक)\b/, ["थंबनेल", "वीडियो का टाइटल", "टाइटल आइडिया"]],
      ["presentation", /\b(presentation|slides|powerpoint|ppt)\b/, ["प्रेजेंटेशन", "स्लाइड"]],
      ["creative-projects", /\b(short film|film project|creative project|music video|storyboard)\b/, ["शॉर्ट फिल्म", "कहानी प्रोजेक्ट", "क्रिएटिव प्रोजेक्ट"]],
      ["producer", /\b(daily content|content pack|content production|creator pack)\b/, ["कंटेंट पैक", "डेली कंटेंट", "वीडियो पैकेज"]],
      ["video", /\b(video|reel|shorts|clip|animation|film|movie)\b/, ["वीडियो", "रील", "शॉर्ट्स", "एनिमेशन", "फिल्म"]],
      ["image", /\b(image|picture|photo|poster|logo|illustration|draw)\b/, ["इमेज", "तस्वीर", "फोटो", "पोस्टर", "लोगो", "चित्र"]],
      ["audio", /\b(audio|voice|speech|narration|voiceover)\b/, ["ऑडियो", "आवाज", "वॉइस", "बोलकर सुनाओ"]],
      ["code", /\b(code|coding|website|web app|app|game|html|css|javascript|python|bug|debug|build|develop)\b/, ["कोड", "कोडिंग", "वेबसाइट", "ऐप", "गेम", "बग ठीक"]],
      ["documents", /\b(document|pdf|summari[sz]e|extract|compare file|report)\b/, ["दस्तावेज", "पीडीएफ", "सारांश", "रिपोर्ट"]],
      ["data", /\b(data|dataset|csv|spreadsheet|excel|analytics|chart|graph)\b/, ["डेटा", "एक्सेल", "चार्ट", "ग्राफ", "विश्लेषण"]],
      ["learning", /\b(teach|learn|lesson|syllabus|chapter|homework|explain topic|study)\b/, ["पढ़ाओ", "पढ़ना", "समझाओ", "अध्याय", "पाठ्यक्रम", "होमवर्क", "सीखना"]],
      ["research", /\b(research|fact check|sources|evidence|investigate)\b/, ["रिसर्च", "तथ्य जांच", "स्रोत", "सबूत"]],
      ["business", /\b(business plan|business|startup|operations)\b/, ["बिजनेस प्लान", "व्यापार", "बिजनेस", "स्टार्टअप"]],
      ["commerce", /\b(product listing|ecommerce|e-commerce|shopify|catalog|product description)\b/, ["प्रोडक्ट लिस्टिंग", "ई-कॉमर्स", "कैटलॉग", "उत्पाद विवरण"]],
      ["social", /\b(social media|youtube channel|instagram|facebook|tiktok|publish|posting|schedule post)\b/, ["सोशल मीडिया", "यूट्यूब चैनल", "इंस्टाग्राम", "फेसबुक", "पोस्ट प्रकाशित"]],
      ["calendar", /\b(content calendar|content schedule|posting calendar)\b/, ["कंटेंट कैलेंडर", "पोस्टिंग कैलेंडर"]],
      ["brand", /\b(brand|branding|brand voice|style guide)\b/, ["ब्रांड", "ब्रांडिंग"]],
      ["ads", /\b(advertisement|advertising|ad campaign|marketing ad)\b/, ["विज्ञापन", "ऐड कैंपेन", "मार्केटिंग ऐड"]],
      ["portfolio", /\b(portfolio|resume|cv)\b/, ["पोर्टफोलियो", "रिज्यूमे", "बायोडाटा"]],
      ["meeting", /\b(meeting notes|meeting summary|transcript|minutes of meeting)\b/, ["मीटिंग नोट्स", "बैठक का सार"]],
      ["workflow", /\b(workflow|automation|automate|process steps)\b/, ["वर्कफ़्लो", "ऑटोमेशन", "अपने आप प्रक्रिया"]],
      ["tester", /\b(test website|test app|qa|test cases|quality assurance|website tester|testing)\b/, ["वेबसाइट टेस्ट", "ऐप टेस्ट", "टेस्ट केस", "जांच"]],
      ["accessibility", /\b(accessibility|accessible|alt text|captions|screen reader)\b/, ["एक्सेसिबिलिटी", "कैप्शन", "ऑल्ट टेक्स्ट"]],
      ["language", /\b(translate|translation|locali[sz]e|language conversion)\b/, ["अनुवाद", "ट्रांसलेट", "भाषा बदलो"]],
      ["support", /\b(customer support|customer care|faq|support reply|complaint reply)\b/, ["ग्राहक सहायता", "कस्टमर सपोर्ट", "शिकायत का जवाब"]],
      ["database", /\b(database|sql|schema|migration|rls|supabase table)\b/, ["डेटाबेस", "टेबल बनाओ", "एसक्यूएल", "माइग्रेशन"]],
      ["growth", /\b(growth strategy|growth metrics|funnel|kpi|conversion rate)\b/, ["ग्रोथ", "कन्वर्जन", "केपीआई"]],
      ["community", /\b(community|moderation|comments|community reply)\b/, ["कम्युनिटी", "कमेंट मॉडरेशन", "टिप्पणियां"]],
      ["podcast", /\b(podcast episode|podcast script|podcast)\b/, ["पॉडकास्ट एपिसोड", "पॉडकास्ट स्क्रिप्ट"]],
      ["doctor", /\b(review my reel|analyze my video|video feedback|content audit)\b/, ["रील की समीक्षा", "वीडियो का विश्लेषण", "कंटेंट ऑडिट"]],
      ["local", /\b(local business|google business profile|local marketing|nearby business)\b/, ["लोकल बिजनेस", "स्थानीय व्यापार"]]
    ];

    for (const [id, englishPattern, hindiTerms] of rules) {
      if (englishPattern.test(text) || hindiTerms.some(term => text.includes(term))) {
        return find(id) || fallback;
      }
    }

    return fallback;
  }


  // Browser-based speech bridge. Actual language availability depends on the
  // device/browser speech engine; this does not create a telephony voice call.
  let activeRecognition = null;
  let voiceInputActive = false;
  let voiceSessionActive = false;
  let voiceSessionPendingReply = false;
  let lastVoiceReply = "";

  function selectedSpeechLocale(kind) {
    const chosen = kind === "input" ? inputLanguage : replyLanguage;
    if (chosen && chosen !== "auto") return chosen;
    return appLanguage === "hi" ? "hi-IN" : "en-IN";
  }

  function updateComposerActions() {
    const input = $("chat-prompt");
    const voice = $("voice-input-button");
    const send = $("chat-btn");
    if (!input || !voice || !send) return;
    const hasText = Boolean(input.value.trim());
    voice.classList.toggle("hidden", hasText);
    send.classList.toggle("hidden", !hasText);
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
  }

  function toggleVoiceSession() {
    voiceSessionActive = !voiceSessionActive;
    const button = $("voice-session-button");
    if (button) {
      button.textContent = voiceSessionActive ? "■" : "☎";
      button.title = voiceSessionActive ? "Stop hands-free voice conversation" : "Start hands-free voice conversation";
    }
    if (voiceSessionActive) {
      showMessage("app-message", "Hands-free voice mode on. Bolna shuru karein; AI jawab sunane ke baad phir sunega. Browser microphone permission zaroori hai.");
      if (!voiceInputActive) toggleVoiceInput();
    } else {
      if (activeRecognition) activeRecognition.stop();
      window.speechSynthesis?.cancel();
      showMessage("app-message", "Hands-free voice mode stopped.");
    }
  }

  function toggleVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showMessage("app-message", "Is browser mein voice input supported nahi hai. Chrome ke updated version mein try karein.");
      return;
    }
    if (voiceInputActive && activeRecognition) {
      activeRecognition.stop();
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      activeRecognition = recognition;
      recognition.lang = selectedSpeechLocale("input");
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      let finalText = "";
      voiceInputActive = true;
      const button = $("voice-input-button");
      if (button) { button.textContent = "■"; button.title = "Stop voice input"; }
      showMessage("app-message", "Sun raha hai… ab boliye.");
      recognition.onresult = event => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalText += transcript;
          else interim += transcript;
        }
        const input = $("chat-prompt");
        if (input) {
          input.value = [finalText, interim].filter(Boolean).join(" ").trim();
          updateComposerActions();
        }
      };
      recognition.onerror = event => {
        showMessage("app-message", "Voice input error: " + (event.error || "unknown"));
      };
      recognition.onend = () => {
        voiceInputActive = false;
        activeRecognition = null;
        if (button) { button.textContent = "🎙"; button.title = "Speak your message"; }
        if (finalText.trim()) {
          const input = $("chat-prompt");
          if (input) input.value = finalText.trim();
          updateComposerActions();
          if (voiceSessionActive) voiceSessionPendingReply = true;
          sendChat();
        } else if (voiceSessionActive) {
          if (!busy) toggleVoiceInput();
        } else {
          showMessage("app-message", "Voice input complete. Agar text nahi aaya, microphone permission aur selected language check karein.");
        }
      };
      recognition.start();
    } catch (error) {
      voiceInputActive = false;
      activeRecognition = null;
      showMessage("app-message", "Voice input start nahi hua: " + friendlyError(error));
    }
  }

  function speakText(value, onDone) {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      showMessage("app-message", "Is browser mein spoken output supported nahi hai.");
      return;
    }
    const textValue = String(value || "").trim();
    if (!textValue) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textValue);
    utterance.lang = selectedSpeechLocale("output");
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onend = () => { if (typeof onDone === "function") onDone(); };
    utterance.onerror = event => {
      showMessage("app-message", "Speech playback error: " + (event.error || "unknown"));
      if (typeof onDone === "function") onDone();
    };
    window.speechSynthesis.speak(utterance);
  }

  async function searchWebForChat(query) {
    if (!db || !currentUser || !query) return { results: [], warning: "Sign in to use live web search." };
    try {
      const { data, error } = await db.functions.invoke("web-search", {
        body: { query: String(query).slice(0, 600), country: "IN", search_lang: /[अ-ॿ]/.test(query) ? "hi" : "en" }
      });
      if (error) throw error;
      if (!data?.success || !Array.isArray(data.results)) {
        return { results: [], warning: String(data?.error || "Live web search is temporarily unavailable.").slice(0, 180) };
      }
      const results = data.results.slice(0, 6).filter(item =>
        item && typeof item.title === "string" &&
        typeof item.url === "string" && (() => { try { return new URL(item.url).protocol === "https:"; } catch (_) { return false; } })()
      ).map(item => ({
        title: item.title.slice(0, 180),
        url: item.url,
        description: String(item.description || "").slice(0, 320),
        domain: String(item.domain || "").slice(0, 100)
      }));
      return { results, warning: results.length ? "" : "No live web sources were found for this question." };
    } catch (error) {
      console.warn("Web search unavailable:", String(error?.message || error).slice(0, 160));
      return { results: [], warning: "Live web search is unavailable right now. The AI will answer without live sources." };
    }
  }

  async function sendChat() {
    const input = $("chat-prompt");
    const prompt = input?.value.trim();

    if (!prompt || busy) return;

    if (!currentUser) {
      return showMessage("app-message", "Please login first.");
    }

    busy = true;
    input.value = "";
    updateComposerActions();

    chatMessages.push({
      role: "user",
      content: prompt
    });

    renderMessages();
    setButtonBusy("chat-btn", true, "Sending...");

    const thread = $("chat-thread");
    const loading = document.createElement("div");

    loading.className = "chat-bubble assistant";
    loading.textContent = "Aidyvlo is thinking...";
    loading.id = "chat-loading";

    thread?.appendChild(loading);

    try {
      const mcpReply = await maybeRunMcpCommandFromChat(prompt);
      if (mcpReply) {
        $("chat-loading")?.remove();
        chatMessages.push({ role: "assistant", content: mcpReply });
        renderMessages();
        await saveChat();
        return;
      }
      const connectorReply = await maybeRunGoogleConnectorFromChat(prompt);
      if (connectorReply) {
        $("chat-loading")?.remove();
        chatMessages.push({ role: "assistant", content: connectorReply });
        renderMessages();
        await saveChat();
        return;
      }
      const route = resolveChatRoute(prompt, chatMode);
      const webSearch = ["chat"].includes(route.action || "chat")
        ? await searchWebForChat(prompt)
        : { results: [], warning: "" };
      const webSources = webSearch.results;
      const webContext = webSources.length
        ? "LIVE WEB SEARCH SOURCES (use these to ground the answer; do not invent facts beyond them):\\n" +
          webSources.map((source, index) => (index + 1) + ". " + source.title + " — " + source.url + "\\n" + source.description).join("\\n\\n")
        : "";
      const requestAction = route.action || "chat";
      const previousContext = chatMessages
        .slice(0, -1)
        .slice(-8)
        .map(item => ({
          role: item.role === "assistant" ? "Assistant" : "User",
          content: String(item.content || "").slice(0, 1800)
        }))
        .filter(item => item.content)
        .map(item => item.role + ": " + item.content)
        .join("\n\n");

      const lowerPrompt = prompt.toLowerCase();
      const managerSignals = [
        /\b(and then|also create|along with|end.to.end|complete project|full workflow|multiple tasks|coordinate|orchestrate)\b/,
        /(aur|saath mein|iske baad|poora project|ek saath|sabhi kaam|milakar|पूरा प्रोजेक्ट|साथ में|इसके बाद|एक साथ)/
      ];
      const managerMode = managerSignals.some(pattern => pattern.test(lowerPrompt));
      const routedPrompt = [
        "INPUT LANGUAGE: "+(inputLanguage==="auto"?"Auto-detect the language of incoming text/audio.":("The user selected BCP-47 input language "+inputLanguage+". Use it to interpret incoming text/audio."))+" OUTPUT LANGUAGE: "+(replyLanguage==="auto"?"Match the current user message language, including mixed-language/Hinglish.":("Generate user-facing text, narration and subtitles in BCP-47 language "+replyLanguage+" where the selected provider supports it."))+" Do not translate the request unless asked.",
        activeConnectorForChat ? "CONNECTOR CONTEXT: The user selected "+activeConnectorForChat+". It is only added in the interface and is NOT authenticated. Do not claim to access, read, send, modify or publish anything through it. Ask the user to complete official authorization or provide non-sensitive exported content if needed." : "",
        "AIDYVLO UNIVERSAL ASSISTANT",
        "Primary capability selected: " + route.name + " (" + route.id + ").",
        "Task-specific professional standard: " + route.standard,
        route.scopeRule || "",
        route.prefix || "",
        managerMode
          ? "AI MANAGER MODE: This request contains multiple related tasks. Break it into clear stages, complete all parts that this current AI response can genuinely complete, keep outputs consistent, and identify any stage that requires a separate tool, provider, user approval, or later action. Do not claim that other modules or external services were actually executed."
          : "",
        previousContext
          ? "RECENT CONVERSATION CONTEXT (use only when relevant):\n" + previousContext
          : "",
        webContext,
        "CURRENT USER REQUEST:\n" + prompt,
        "Return the useful result directly in this chat. Do not claim external actions were performed unless confirmed."
      ].filter(Boolean).join("\n\n");
      const data = await callAI({
        action: requestAction,
        prompt: routedPrompt,
        input_language: inputLanguage,
        output_language: replyLanguage,
        ...(requestAction === "video" ? {
          ratio: $("video-ratio")?.value || "16:9",
          resolution: $("video-resolution")?.value || "720p",
          output_language: replyLanguage
        } : {}),
        ...(requestAction === "audio" ? {
          speaker: $("audio-speaker")?.value || "ritu",
          language_code: $("audio-language")?.value || "hi-IN",
          output_language: replyLanguage
        } : {})
      });

      const answer =
        requestAction === "video" ? "Video generation started." :
        requestAction === "image" ? "Image generated." :
        requestAction === "audio" ? "Audio generated." :
        data.result ??
        data.reply ??
        data.text ??
        data.output ??
        data.content ??
        data.choices?.[0]?.message?.content ??
        "Koi response nahi mila.";

      $("chat-loading")?.remove();

      chatMessages.push({
        role: "assistant",
        content: String(answer),
        mediaType: ["image", "video", "audio"].includes(requestAction) ? requestAction : null,
        media: ["image", "video", "audio"].includes(requestAction) ? data : null,
        sources: webSources,
        searchWarning: webSearch.warning
      });

      renderMessages();
      lastVoiceReply = String(answer);
      await saveChat();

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
      updateComposerActions();
      if (voiceSessionPendingReply) {
        voiceSessionPendingReply = false;
        if (voiceSessionActive && lastVoiceReply) {
          speakText(lastVoiceReply, () => {
            if (voiceSessionActive && !busy && !voiceInputActive) toggleVoiceInput();
          });
        }
      }
    }
  }

  const CONNECTOR_STORAGE_KEY = "aidyvlo_added_connectors";
  let activeConnectorForChat = "";

  // Per-provider capability map. Adding a connector never means it is authenticated.
  const CONNECTOR_CAPABILITIES = {
    "YouTube":["Upload and schedule videos","Manage titles, descriptions and playlists","Read channel analytics"],
    "Instagram":["Prepare eligible posts and Reels","Manage permitted comments","Read account insights"],
    "Facebook Pages":["Publish Page posts","Manage permitted comments and messages","Read Page insights"],
    "TikTok":["Prepare eligible short videos","Manage captions and publishing status","Read creator analytics where permitted"],
    "LinkedIn":["Publish professional posts","Manage authorized organization content","Read post analytics"],
    "X":["Create posts and threads","Manage permitted replies","Read post metrics"],
    "Pinterest":["Create Pins and boards","Update Pin descriptions","Read account analytics"],
    "Reddit":["Create authorized community posts","Read and moderate permitted content"],
    "WhatsApp Business":["Send approved templates and replies","Receive and route customer messages"],
    "Telegram":["Send bot messages","Manage bot commands and updates"],
    "Discord":["Send bot messages","Manage permitted server channels and roles"],
    "Slack":["Send messages and notifications","Search permitted workspace content"],
    "Google Drive":["Search, upload, download and organize files","Manage permitted sharing"],
    "Gmail":["Search and read permitted email","Create drafts and send after confirmation"],
    "Google Calendar":["Read, create and update events","Find scheduling conflicts"],
    "Google Docs":["Create, read and edit documents"],
    "Google Sheets":["Read and update ranges","Create sheets and reports"],
    "Google Slides":["Create and edit presentations"],
    "Google Analytics":["Read traffic and conversion reports"],
    "Google Search Console":["Read search performance","Inspect URLs and indexing reports"],
    "Google Ads":["Read campaign reports","Prepare changes for review; no automatic spend changes"],
    "Microsoft OneDrive":["Search, upload, download and organize files"],
    "Outlook":["Search email","Create drafts and send after confirmation","Manage calendar events"],
    "Microsoft Teams":["Send team messages","Find permitted chats and channels"],
    "Excel":["Read and update workbook data","Create formulas and reports"],
    "Word":["Create, read and edit documents"],
    "GitLab":["Browse repositories and issues","Prepare commits and merge requests","Read pipeline status"],
    "Bitbucket":["Browse repositories and pull requests","Prepare branches and commits"],
    "Firebase":["Inspect configured project resources","Manage approved app data"],
    "PostgreSQL":["Run approved parameterized queries","Inspect schemas and prepare migrations"],
    "MySQL":["Run approved parameterized queries","Inspect schemas and prepare migrations"],
    "MongoDB":["Query authorized collections","Update approved documents"],
    "Vercel":["Inspect projects and deployments","Trigger approved deployments","Read build logs"],
    "Netlify":["Inspect sites and deploys","Trigger approved deployments","Read build logs"],
    "Cloudflare":["Inspect zones and services","Prepare DNS and edge changes for review"],
    "WordPress":["Create and edit posts and pages","Manage media","Publish after confirmation"],
    "Webflow":["Manage authorized CMS items","Prepare site content changes"],
    "OpenAI":["Call configured AI models and tools","Generate supported text and media"],
    "Anthropic Claude":["Call configured Claude models","Analyze and generate text"],
    "Hugging Face":["Use configured inference endpoints","Manage permitted models and datasets"],
    "ElevenLabs":["Generate speech with configured voices","Manage permitted audio workflows"],
    "Sarvam AI":["Use supported Indian-language speech and translation APIs"],
    "Canva":["Create and edit designs using authorized APIs","Export permitted assets"],
    "Figma":["Read design files and metadata","Create comments on permitted files"],
    "AI Customer Care":["Classify support requests","Draft FAQ-based replies","Prepare ticket escalation"],
    "AI Voice Calls":["Prepare IVR and call scripts","Route through configured telephony provider"],
    "Twilio":["Manage configured messaging and voice workflows","Read call and message status"],
    "Exotel":["Manage configured business call flows","Route calls and inspect call status"],
    "Shopify":["Read products, orders and inventory","Prepare store updates"],
    "WooCommerce":["Read products, orders and inventory","Prepare product updates"],
    "Stripe":["Read payment reports","Prepare payment actions for review"],
    "PayPal":["Read permitted transaction reports","Prepare payment actions for review"],
    "Google Merchant Center":["Read product feed diagnostics","Prepare listing updates"],
    "Meta Ads":["Read campaign performance","Prepare ad changes for review"],
    "HubSpot":["Manage authorized CRM records","Create notes, tasks and deal updates"],
    "Salesforce":["Read and update authorized CRM records","Create tasks and reports"],
    "Zoho":["Manage configured CRM records","Create tasks and reports"],
    "Notion":["Search and read pages","Create and edit pages and databases"],
    "Trello":["Create and update boards, lists and cards"],
    "Asana":["Create and update tasks and projects"],
    "Jira":["Create and update issues","Read sprint and issue status"],
    "Linear":["Create and update issues and projects"],
    "Zapier":["Inspect configured automations","Trigger approved zaps where supported"],
    "Make":["Inspect configured scenarios","Run approved scenarios where supported"],
    "n8n":["Inspect configured workflows","Trigger approved workflows where supported"],
    "Zoom":["Create and manage authorized meetings","Read meeting reports"],
    "Google Meet":["Create meetings through connected Google Calendar"]
  };
  function connectorCapability(name) {
    return CONNECTOR_CAPABILITIES[name] || ["Use documented provider API after secure authorization"];
  }
  function connectorSetupStatus(name) {
    return getAddedConnectors().some(item => item.name === name && item.status === "connected") ? "connected" : "not_connected";
  }

  const GOOGLE_WORKSPACE_SCOPES = {
    "Google Drive": "https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/drive.file",
    "Gmail": "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose",
    "Google Calendar": "https://www.googleapis.com/auth/calendar.events",
    "Google Docs": "https://www.googleapis.com/auth/documents",
    "Google Sheets": "https://www.googleapis.com/auth/spreadsheets",
    "Google Slides": "https://www.googleapis.com/auth/presentations",
    "Google Meet": "https://www.googleapis.com/auth/calendar.events"
  };


  async function testGoogleConnector(name) {
    if (!db || !currentUser) { showMessage("app-message", "Pehle Aidyvlo mein login karein."); return; }
    try {
      const { data: sessionData, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      const providerToken = sessionData.session?.provider_token;
      if (!providerToken) {
        showMessage("app-message", "Google session token nahi mila. Authorize Google par dobara click karke consent complete karein.");
        return;
      }
      showMessage("app-message", name + " account check ho raha hai...");
      const { data, error } = await db.functions.invoke("connector-gateway", {
        body: { connector: name, action: "list_recent" , provider_token: providerToken }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Connector request failed.");
      const items = Array.isArray(data.items) ? data.items : [];
      const count = items.length;
      const preview = items.slice(0, 8).map((item, index) => {
        const label = item.name || item.subject || item.summary || item.id || ("Item " + (index + 1));
        const detail = item.from || item.start || item.modifiedTime || item.snippet || "";
        return (index + 1) + ". " + label + (detail ? " — " + detail : "");
      }).join("\\n");
      showMessage("app-message", name + " read-only test successful. " + count + " item(s):\\n" + (preview || "No recent items found."));
      const saved=getAddedConnectors().map(item=>item.name===name?{...item,status:"connected",lastCheckedAt:new Date().toISOString()}:item);
      saveAddedConnectors(saved);
    } catch (error) {
      showMessage("app-message", name + " check failed: " + friendlyError(error));
    }
  }

  const CONNECTOR_WRITE_ACTIONS = new Set([
    "microsoft_create_draft", "microsoft_upload_file", "create_draft",
    "create_event", "upload_text_file", "create_document",
    "create_spreadsheet", "create_presentation"
  ]);

  async function runGoogleAction(connector, action, payload) {
    if (!db || !currentUser) throw new Error("Pehle Aidyvlo mein login karein.");
    const confirmed = CONNECTOR_WRITE_ACTIONS.has(action)
      ? window.confirm("Aidyvlo ko " + connector + " mein ye change karne ki permission dein? Ye action aapke account mein data create ya upload karega.")
      : false;
    if (CONNECTOR_WRITE_ACTIONS.has(action) && !confirmed) throw new Error("Action cancel kar diya gaya.");
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const providerToken = sessionData.session?.provider_token;
    if (!providerToken) throw new Error("Google session token nahi mila. Connector ko dobara authorize karein.");
    const { data, error } = await db.functions.invoke("connector-gateway", {
      body: { ...payload, connector, action, provider_token: providerToken, ...(confirmed ? { confirmed: true } : {}) }
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "Google action failed.");
    return data;
  }

  const MICROSOFT_GRAPH_SCOPES = "email User.Read Files.ReadWrite Mail.ReadWrite";
  async function authorizeMicrosoftConnector(name) {
    if (!db || !currentUser) { showMessage("app-message", "Microsoft account link karne se pehle Aidyvlo mein login karein."); return; }
    if (typeof db.auth.linkIdentity !== "function") { showMessage("app-message", "Supabase SDK identity linking support nahi kar rahi."); return; }
    try {
      showMessage("app-message", "Microsoft authorization khul raha hai. Permissions review karein.");
      const { error } = await db.auth.linkIdentity({
        provider: "azure",
        options: { scopes: MICROSOFT_GRAPH_SCOPES, redirectTo: window.location.origin + window.location.pathname }
      });
      if (error) throw error;
    } catch (error) {
      showMessage("app-message", "Microsoft authorization start nahi hua: " + friendlyError(error) + ". Supabase Auth mein Azure provider configure hona zaroori hai.");
    }
  }

  async function runMicrosoftAction(connector, action, payload) {
    if (!db || !currentUser) throw new Error("Pehle Aidyvlo mein login karein.");
    const confirmed = CONNECTOR_WRITE_ACTIONS.has(action)
      ? window.confirm("Aidyvlo ko " + connector + " mein ye change karne ki permission dein? Ye action aapke account mein data create ya upload karega.")
      : false;
    if (CONNECTOR_WRITE_ACTIONS.has(action) && !confirmed) throw new Error("Action cancel kar diya gaya.");
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const providerToken = sessionData.session?.provider_token;
    if (!providerToken) throw new Error("Microsoft session token nahi mila. Authorize Microsoft par dobara click karein.");
    const { data, error } = await db.functions.invoke("connector-gateway", {
      body: { ...payload, connector, action, provider_token: providerToken, ...(confirmed ? { confirmed: true } : {}) }
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "Microsoft action failed.");
    return data;
  }

  async function testMicrosoftConnector(name) {
    try {
      showMessage("app-message", name + " account check ho raha hai...");
      const result = await runMicrosoftAction(name, "list_recent", {});
      const items = Array.isArray(result.items) ? result.items : [];
      const preview = items.slice(0, 8).map((item, i) => (i + 1) + ". " +
        (item.name || item.subject || item.id || "Item") + (item.from ? " — " + item.from : "")).join("\n");
      showMessage("app-message", name + " test successful. " + items.length + " item(s):\n" + (preview || "No recent items found."));
      const saved = getAddedConnectors().map(item => item.name === name
        ? { ...item, status: "connected", lastCheckedAt: new Date().toISOString() } : item);
      saveAddedConnectors(saved);
    } catch (error) { showMessage("app-message", name + " check failed: " + friendlyError(error)); }
  }

  async function callMcpGateway(payload) {
    if (!db || !currentUser) throw new Error("Pehle Aidyvlo mein login karein.");
    const { data, error } = await db.functions.invoke("mcp-gateway", { body: payload });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "MCP gateway request failed.");
    return data;
  }

  async function maybeRunMcpCommandFromChat(prompt) {
    const text = String(prompt || "").trim();
    let match = text.match(/(?:list|show|discover)\s+(?:available\s+)?tools\s+(?:from|on)\s+(?:mcp\s+)?server\s+([a-z0-9_-]+)/i);
    if (match) {
      try {
        const data = await callMcpGateway({ server_id: match[1], action: "list_tools" });
        if (!data.tools?.length) return "MCP server connected, lekin is server ke liye koi approved tool allow nahi hai.";
        return "MCP server " + match[1] + " ke approved tools:\n" + data.tools.map((tool, i) =>
          (i + 1) + ". " + tool.name + (tool.requires_confirmation ? " (confirmation required)" : "") +
          (tool.description ? " — " + tool.description : "")
        ).join("\n");
      } catch (error) { return "MCP tool discovery failed: " + friendlyError(error); }
    }

    match = text.match(/(?:run|call|execute)\s+(?:mcp\s+)?tool\s+([a-z0-9_.-]+)\s+(?:on|from)\s+(?:mcp\s+)?server\s+([a-z0-9_-]+)\s+with\s+arguments\s*:\s*([\s\S]+)/i);
    if (!match) return null;
    const toolName = match[1], serverId = match[2];
    let args;
    try { args = JSON.parse(match[3]); }
    catch (_) { return "Tool arguments valid JSON mein dein. Example: call MCP tool search_documents on server demo with arguments: {\"query\":\"hello\"}"; }
    if (!args || typeof args !== "object" || Array.isArray(args)) return "MCP tool arguments JSON object hone chahiye.";
    try {
      const discovered = await callMcpGateway({ server_id: serverId, action: "list_tools" });
      const tool = (discovered.tools || []).find(item => item.name === toolName);
      if (!tool) return "Ye tool server ke approved tools mein nahi mila. Pehle 'list tools from MCP server " + serverId + "' chalayein.";
      if (tool.requires_confirmation && !window.confirm("MCP tool '" + toolName + "' write action hai. Kya aap ise chalane ki permission dete hain?")) {
        return "Action cancel kar diya gaya. Koi MCP write action execute nahi hua.";
      }
      const result = await callMcpGateway({
        server_id: serverId, action: "call_tool", tool_name: toolName,
        arguments: args, confirmed: tool.requires_confirmation === true
      });
      const output = result.result?.content;
      const summary = Array.isArray(output) ? output.map(item => item.text || item.type || "").filter(Boolean).join("\n") : JSON.stringify(result.result);
      return "MCP tool '" + toolName + "' successful:\n" + String(summary || "Tool executed; no text result returned.").slice(0, 7000);
    } catch (error) { return "MCP tool execution failed: " + friendlyError(error); }
  }

  async function maybeRunGoogleConnectorFromChat(prompt) {
    const text = String(prompt || "").trim();
    const lower = text.toLowerCase();
    const googleNames = ["Google Drive", "Gmail", "Google Calendar", "Google Docs", "Google Sheets", "Google Slides", "Google Meet"];
    const microsoftNames = ["Microsoft OneDrive", "Outlook", "Excel", "Word"];
    let connector = "";
    if (/\b(outlook|microsoft mail|outlook mail|outlook email)\b/i.test(lower)) connector = "Outlook";
    else if (/\b(onedrive|one drive)\b/i.test(lower)) connector = "Microsoft OneDrive";
    else if (/\b(excel|xlsx|csv spreadsheet)\b/i.test(lower)) connector = "Excel";
    else if (/\b(word document|microsoft word|word file)\b/i.test(lower)) connector = "Word";
    else if (/\b(gmail|email|emails|mail|mails|inbox)\b/i.test(lower)) connector = "Gmail";
    else if (/\b(calendar|event|events|schedule|meeting|meetings)\b/i.test(lower)) connector = "Google Calendar";
    else if (/\b(google drive|drive|file|files|folder|folders)\b/i.test(lower)) connector = "Google Drive";
    else if (/\b(google docs|docs|document|documents)\b/i.test(lower)) connector = "Google Docs";
    else if (/\b(google sheets|sheets|spreadsheet|spreadsheets)\b/i.test(lower)) connector = "Google Sheets";
    else if (/\b(google slides|slides|presentation|presentations)\b/i.test(lower)) connector = "Google Slides";
    else if (/\bgoogle meet\b/i.test(lower)) connector = "Google Meet";
    else if ([...googleNames, ...microsoftNames].includes(activeConnectorForChat)) connector = activeConnectorForChat;
    if (!connector) return null;

    const isMicrosoft = microsoftNames.includes(connector);
    const isWrite = /\b(create|make|draft|write|upload|add|save)\b|banao|bana do|likho|taiyar karo|तैयार करो|बनाओ|बना दो/i.test(lower);
    if (isWrite) {
      const typeMatch = text.match(/(outlook\s+draft|email\s+draft|gmail\s+draft|onedrive\s+(?:text\s+)?file|excel\s+(?:sheet|file|csv|spreadsheet)|word\s+(?:document|file)|google\s+doc(?:ument)?|document|docs|google\s+slides?|presentation|google\s+sheets?|spreadsheet|sheet|drive\s+text\s+file|text\s+file)/i);
      const titleMatch = text.match(/(?:titled|named|called|title|naam|नाम)\s*[:=-]?\s*["“]?([^"”\n]+?)["”]?(?=\s+(?:with\s+)?(?:content|text|body|message|first\s+slide|rows)\s*[:=-]|$)/i);
      const contentMatch = text.match(/(?:content|text|body|message|first\s+slide|rows)\s*[:=-]\s*([\s\S]+)/i);
      if (!typeMatch || !titleMatch || !contentMatch || !titleMatch[1].trim() || !contentMatch[1].trim()) {
        return "Create action ke liye type, title aur content chahiye. Example: Create Outlook draft titled Meeting with content: Hello...";
      }
      const kind = typeMatch[1].toLowerCase();
      const title = titleMatch[1].trim().slice(0, 180);
      const content = contentMatch[1].trim().slice(0, 50000);
      let action = "", payload = {}, label = "", targetConnector = connector;
      if (/outlook\s+draft/.test(kind)) {
        targetConnector = "Outlook"; action = "microsoft_create_draft"; label = "Outlook draft";
        payload = { subject: title, message: content };
      } else if (/onedrive/.test(kind)) {
        targetConnector = "Microsoft OneDrive"; action = "microsoft_upload_file"; label = "OneDrive text file";
        payload = { name: /\.txt$/i.test(title) ? title : title + ".txt", content, content_type: "text/plain" };
      } else if (/excel/.test(kind)) {
        targetConnector = "Excel"; action = "microsoft_upload_file"; label = "Excel-compatible CSV file";
        const csv = content.split(/\r?\n/).map(line => line.split("\t").map(cell => '"' + cell.replace(/"/g, '""') + '"').join(",")).join("\r\n");
        payload = { name: /\.csv$/i.test(title) ? title : title + ".csv", content: csv, content_type: "text/csv" };
      } else if (/word/.test(kind)) {
        targetConnector = "Word"; action = "microsoft_upload_file"; label = "Word-compatible HTML document";
        const escaped = content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        payload = { name: /\.html?$/i.test(title) ? title : title + ".html", content: "<!doctype html><html><head><meta charset=\"utf-8\"><title>" + title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "</title></head><body><pre>" + escaped + "</pre></body></html>", content_type: "text/html" };
      } else if (/gmail|email/.test(kind)) {
        targetConnector = "Gmail"; action = "create_draft"; label = "Gmail draft";
        payload = { to: "", subject: title, message: content };
      } else if (/slides|presentation/.test(kind)) {
        targetConnector = "Google Slides"; action = "create_presentation"; label = "Google Slides presentation";
        payload = { title, content: content.slice(0, 20000) };
      } else if (/sheets|spreadsheet|sheet/.test(kind)) {
        targetConnector = "Google Sheets"; action = "create_spreadsheet"; label = "Google Sheets spreadsheet";
        payload = { title, values: content.split(/\r?\n/).filter(Boolean).slice(0, 500).map(line => line.split("\t").slice(0, 30)) };
      } else if (/drive|text\s+file/.test(kind)) {
        targetConnector = "Google Drive"; action = "upload_text_file"; label = "Google Drive text file";
        payload = { name: /\.txt$/i.test(title) ? title : title + ".txt", content: content.slice(0, 500000) };
      } else {
        targetConnector = "Google Docs"; action = "create_document"; label = "Google Doc";
        payload = { title, content };
      }

      const accountLabel = isMicrosoft || microsoftNames.includes(targetConnector) ? "Microsoft account" : "Google account";
      if (!window.confirm("Aidyvlo aapke " + accountLabel + " mein " + label + " create karega. Kya aap confirm karte hain?")) {
        return "Action cancel kar diya gaya. Account mein koi change nahi kiya.";
      }
      try {
        const result = microsoftNames.includes(targetConnector)
          ? await runMicrosoftAction(targetConnector, action, payload)
          : await runGoogleAction(targetConnector, action, payload);
        const url = result.document?.documentId ? " · ID: " + result.document.documentId :
          result.presentation?.presentationUrl ? " · " + result.presentation.presentationUrl :
          result.file?.webUrl ? " · " + result.file.webUrl :
          result.draftId ? " · Draft ID: " + result.draftId :
          result.draft?.id ? " · Draft ID: " + result.draft.id : "";
        return label + " successfully create ho gaya." + url +
          (action === "create_draft" || action === "microsoft_create_draft" ? " Email sirf Drafts mein save hua hai; send nahi hua." : "");
      } catch (error) {
        return targetConnector + " action failed: " + friendlyError(error) +
          ". Connector authorize karein aur Supabase Edge Function deploy status check karein.";
      }
    }

    const readIntent = /\b(show|list|read|check|find|search|open|fetch|summari[sz]e|recent|latest|upcoming)\b|dikhao|batao|padho|dekhna|check karo|dikhana|nikalo|lao|kaun se|kya hai/i.test(lower);
    if (!readIntent) return null;
    try {
      const result = isMicrosoft
        ? await runMicrosoftAction(connector, "list_recent", {})
        : await runGoogleAction(connector, "list_recent", {});
      const items = Array.isArray(result.items) ? result.items : [];
      if (!items.length) return connector + ": account se koi recent item nahi mila.";
      const lines = items.slice(0, 8).map((item, index) => {
        const title = item.subject || item.name || item.summary || item.id || ("Item " + (index + 1));
        const detail = item.from || item.start || item.modifiedTime || item.date || item.snippet || "";
        return (index + 1) + ". " + title + (detail ? " — " + detail : "");
      });
      return connector + " se " + items.length + " recent item(s) mile:\n" + lines.join("\n");
    } catch (error) {
      return connector + " automatic action nahi chala: " + friendlyError(error) +
        ". Connector ko authorize karein aur phir request dobara bhejein.";
    }
  }
  async function createGmailDraft() {
    const to = window.prompt("Draft recipient email (optional):") || "";
    const subject = window.prompt("Email subject:") || "";
    if (!subject.trim()) { showMessage("app-message", "Draft subject required hai."); return; }
    const body = window.prompt("Email message:") || "";
    if (!body.trim()) { showMessage("app-message", "Email message required hai."); return; }
    try {
      showMessage("app-message", "Gmail draft create ho raha hai...");
      const result = await runGoogleAction("Gmail", "create_draft", { to: to.trim(), subject: subject.trim(), message: body });
      showMessage("app-message", "Gmail draft saved. Email send nahi hua. Draft ID: " + result.draftId);
    } catch (error) { showMessage("app-message", "Gmail draft error: " + friendlyError(error)); }
  }

  async function createGoogleCalendarEvent() {
    const summary = window.prompt("Event title:") || "";
    if (!summary.trim()) { showMessage("app-message", "Event title required hai."); return; }
    const start = window.prompt("Start date/time (ISO format, e.g. 2027-01-05T10:00:00+05:30):") || "";
    const end = window.prompt("End date/time (ISO format):") || "";
    if (!start || !end || !Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) || Date.parse(end) <= Date.parse(start)) {
      showMessage("app-message", "Valid start aur end date/time dein. End time start se baad hona chahiye."); return;
    }
    const description = window.prompt("Description (optional):") || "";
    try {
      showMessage("app-message", "Calendar event create ho raha hai...");
      const result = await runGoogleAction("Google Calendar", "create_event", { summary: summary.trim(), start, end, description });
      showMessage("app-message", "Calendar event create ho gaya: " + (result.event?.summary || summary));
    } catch (error) { showMessage("app-message", "Calendar event error: " + friendlyError(error)); }
  }

  async function createGoogleDoc() {
    const title = window.prompt("Google Doc title:") || "";
    if (!title.trim()) { showMessage("app-message", "Document title required hai."); return; }
    const content = window.prompt("Document content:") || "";
    if (!content.trim()) { showMessage("app-message", "Document content required hai."); return; }
    try {
      showMessage("app-message", "Google Doc create ho raha hai...");
      const result = await runGoogleAction("Google Docs", "create_document", { title: title.trim(), content });
      showMessage("app-message", "Google Doc create ho gaya: " + (result.document?.title || title) + (result.document?.documentId ? " · ID: " + result.document.documentId : ""));
    } catch (error) { showMessage("app-message", "Google Docs error: " + friendlyError(error)); }
  }

  async function createGoogleSheet() {
    const title = window.prompt("Google Sheet title:") || "";
    if (!title.trim()) { showMessage("app-message", "Sheet title required hai."); return; }
    const raw = window.prompt("Table data dein: har row nayi line par, columns TAB se alag. Example: Name\tScore\nAsha\t90") || "";
    if (!raw.trim()) { showMessage("app-message", "Sheet data required hai."); return; }
    const values = raw.split(/\r?\n/).filter(Boolean).map(line => line.split("\t"));
    try {
      showMessage("app-message", "Google Sheet create ho rahi hai...");
      const result = await runGoogleAction("Google Sheets", "create_spreadsheet", { title: title.trim(), values });
      showMessage("app-message", "Google Sheet create ho gayi: " + (result.spreadsheet?.title || title) + (result.spreadsheet?.spreadsheetUrl ? " · " + result.spreadsheet.spreadsheetUrl : ""));
    } catch (error) { showMessage("app-message", "Google Sheets error: " + friendlyError(error)); }
  }

  async function createGoogleSlides() {
    const title = window.prompt("Presentation title:") || "";
    if (!title.trim()) { showMessage("app-message", "Presentation title required hai."); return; }
    const content = window.prompt("First slide text:") || "";
    if (!content.trim()) { showMessage("app-message", "Slide text required hai."); return; }
    try {
      showMessage("app-message", "Google Slides presentation create ho rahi hai...");
      const result = await runGoogleAction("Google Slides", "create_presentation", { title: title.trim(), content });
      showMessage("app-message", "Google Slides create ho gayi: " + (result.presentation?.title || title) + (result.presentation?.presentationUrl ? " · " + result.presentation.presentationUrl : ""));
    } catch (error) { showMessage("app-message", "Google Slides error: " + friendlyError(error)); }
  }

  async function uploadGoogleDriveTextFile() {
    const name = window.prompt("New text file name (e.g. notes.txt):") || "";
    if (!name.trim()) { showMessage("app-message", "File name required hai."); return; }
    const content = window.prompt("File content:") || "";
    if (!content.trim()) { showMessage("app-message", "File content required hai."); return; }
    try {
      showMessage("app-message", "Drive file upload ho rahi hai...");
      const result = await runGoogleAction("Google Drive", "upload_text_file", { name: name.trim(), content });
      showMessage("app-message", "Google Drive file upload successful: " + (result.file?.name || name));
    } catch (error) { showMessage("app-message", "Drive upload error: " + friendlyError(error)); }
  }

  async function authorizeGoogleConnector(name) {
    if (!db || !currentUser) {
      showMessage("app-message", "Google account link karne se pehle Aidyvlo mein login karein.");
      return;
    }
    const scope = GOOGLE_WORKSPACE_SCOPES[name];
    if (!scope) {
      showMessage("app-message", name + " ke liye alag provider authorization setup chahiye.");
      return;
    }
    if (typeof db.auth.linkIdentity !== "function") {
      showMessage("app-message", "Supabase SDK identity linking support nahi kar rahi. SDK configuration check karein.");
      return;
    }
    try {
      showMessage("app-message", name + ": Google authorization khul raha hai. Consent screen par permissions review karein.");
      const { error } = await db.auth.linkIdentity({
        provider: "google",
        options: {
          scopes: scope,
          redirectTo: window.location.origin + window.location.pathname
        }
      });
      if (error) throw error;
    } catch (error) {
      showMessage("app-message", "Google authorization start nahi hua: " + friendlyError(error) + ". Supabase Auth mein Google provider aur redirect URL configure hona zaroori hai.");
    }
  }

  function getAddedConnectors() {
    try { const value=JSON.parse(localStorage.getItem(CONNECTOR_STORAGE_KEY)||"[]"); return Array.isArray(value)?value:[]; }
    catch (_) { return []; }
  }
  function saveAddedConnectors(items) {
    try { localStorage.setItem(CONNECTOR_STORAGE_KEY,JSON.stringify(items)); } catch (_) {}
  }
  function useConnectorInChat(name) {
    activeConnectorForChat=name;
    hide("connectors-modal");
    navigate("chat");
    const input=$("chat-prompt");
    if(input){input.value="Connector: "+name+"\nRequested task: ";input.focus();}
    showMessage("app-message",name+" capabilities: "+connectorCapability(name).join("; ")+". Status: "+(connectorSetupStatus(name)==="connected"?"Connected":"Not connected — external account actions are unavailable until secure authorization is implemented."));
  }
  function openConnectors() {
    const host = $("connector-list");
    if (!host) return;
    host.replaceChildren();
    const groups = [
      {title:"Social & messaging",items:[["YouTube","Channels, videos and analytics"],["Instagram","Posts and Reels"],["Facebook Pages","Pages and community"],["TikTok","Short-form video"],["LinkedIn","Professional posts"],["X","Posts and updates"],["Pinterest","Pins and boards"],["Reddit","Communities and posts"],["WhatsApp Business","Customer messaging"],["Telegram","Bots and channels"],["Discord","Servers and community"],["Slack","Team messaging"]]},
      {title:"Google & Microsoft",items:[["Google Drive","Files and folders"],["Gmail","Email"],["Google Calendar","Events and schedules"],["Google Docs","Documents"],["Google Sheets","Spreadsheets"],["Google Slides","Presentations"],["Google Analytics","Website analytics"],["Google Search Console","Search performance"],["Google Ads","Ad campaign reporting"],["Microsoft OneDrive","Cloud files"],["Outlook","Email and calendar"],["Microsoft Teams","Team collaboration"],["Excel","Spreadsheets"],["Word","Documents"]]},
      {title:"Development & databases",items:[["GitLab","Repositories and CI"],["Bitbucket","Repositories"],["Firebase","App backend"],["PostgreSQL","Relational database"],["MySQL","Relational database"],["MongoDB","Document database"],["Vercel","Web deployment"],["Netlify","Web deployment"],["Cloudflare","DNS and edge services"],["WordPress","Website content"],["Webflow","Website builder"]]},
      {title:"AI, media & customer care",items:[["OpenAI","AI models and tools"],["Anthropic Claude","AI assistant and API"],["Hugging Face","Models and datasets"],["ElevenLabs","Voice generation"],["Sarvam AI","Indian language AI and speech"],["Canva","Design and creative assets"],["Figma","Interface design"],["AI Customer Care","Customer support assistant, FAQs, ticket triage and escalation drafts"],["AI Voice Calls","Consent-based inbound and outbound voice-call workflows; telephony setup required"],["Twilio","Telephony, call routing and programmable voice; account and backend setup required"],["Exotel","Business telephony and customer-call workflows; account and backend setup required"]]},
      {title:"Business, commerce & payments",items:[["Shopify","Online store"],["WooCommerce","Online store"],["Stripe","Payments"],["PayPal","Payments"],["Google Merchant Center","Product listings"],["Meta Ads","Ad campaign reporting"],["HubSpot","CRM and marketing"],["Salesforce","CRM"],["Zoho","Business apps"]]},
      {title:"Productivity & automation",items:[["Notion","Notes and knowledge base"],["Trello","Boards and tasks"],["Asana","Project management"],["Jira","Issue tracking"],["Linear","Product development"],["Zapier","Workflow automation"],["Make","Workflow automation"],["n8n","Workflow automation"],["Zoom","Meetings"],["Google Meet","Meetings"]]}
    ];
    const added=getAddedConnectors();
    const addedSection=document.createElement("section");addedSection.className="connector-group";
    const addedHeading=document.createElement("h3");addedHeading.textContent="Added connectors ("+added.length+")";addedSection.appendChild(addedHeading);
    if(!added.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="Your added connectors will appear here.";addedSection.appendChild(empty);}
    added.forEach(item=>{
      const row=document.createElement("div");row.className="connector-option connector-added";
      const info=document.createElement("div");const title=document.createElement("strong");title.textContent=item.name;
      const status=document.createElement("small");status.className="connector-state";status.textContent=connectorSetupStatus(item.name)==="connected"?"Connected":"Added · Not connected";
      info.append(title,status);
      const actions=document.createElement("div");actions.className="connector-actions";
      const use=document.createElement("button");use.type="button";use.className="connector-use";use.textContent="Use in chat";use.addEventListener("click",()=>useConnectorInChat(item.name));
      const remove=document.createElement("button");remove.type="button";remove.className="connector-remove";remove.textContent="Remove";remove.addEventListener("click",()=>{saveAddedConnectors(getAddedConnectors().filter(x=>x.name!==item.name));openConnectors();});
      if (["Microsoft OneDrive", "Outlook", "Excel", "Word"].includes(item.name)) {
        const connect = document.createElement("button"); connect.type = "button"; connect.className = "connector-use";
        connect.textContent = "Authorize Microsoft"; connect.addEventListener("click", () => authorizeMicrosoftConnector(item.name));
        const test = document.createElement("button"); test.type = "button"; test.className = "connector-use";
        test.textContent = "Test account"; test.addEventListener("click", () => testMicrosoftConnector(item.name));
        actions.append(connect, test);
      }
      if (GOOGLE_WORKSPACE_SCOPES[item.name]) {
        const connect=document.createElement("button"); connect.type="button"; connect.className="connector-use"; connect.textContent="Authorize Google"; connect.addEventListener("click",()=>authorizeGoogleConnector(item.name));
        const test=document.createElement("button"); test.type="button"; test.className="connector-use"; test.textContent="Test account"; test.addEventListener("click",()=>testGoogleConnector(item.name));
        actions.append(connect,test);
        if(item.name==="Gmail"){const draft=document.createElement("button");draft.type="button";draft.className="connector-use";draft.textContent="Create draft";draft.addEventListener("click",createGmailDraft);actions.append(draft);}
        if(item.name==="Google Calendar"){const event=document.createElement("button");event.type="button";event.className="connector-use";event.textContent="Create event";event.addEventListener("click",createGoogleCalendarEvent);actions.append(event);}
        if(item.name==="Google Drive"){const upload=document.createElement("button");upload.type="button";upload.className="connector-use";upload.textContent="Upload text file";upload.addEventListener("click",uploadGoogleDriveTextFile);actions.append(upload);}
        if(item.name==="Google Docs"){const create=document.createElement("button");create.type="button";create.className="connector-use";create.textContent="Create document";create.addEventListener("click",createGoogleDoc);actions.append(create);}
        if(item.name==="Google Sheets"){const create=document.createElement("button");create.type="button";create.className="connector-use";create.textContent="Create spreadsheet";create.addEventListener("click",createGoogleSheet);actions.append(create);}
        if(item.name==="Google Slides"){const create=document.createElement("button");create.type="button";create.className="connector-use";create.textContent="Create presentation";create.addEventListener("click",createGoogleSlides);actions.append(create);}
      }
      actions.append(use,remove);row.append(info,actions);addedSection.appendChild(row);
    });
    host.appendChild(addedSection);
    const search=document.createElement("input");search.type="search";search.id="connector-search";search.placeholder="Search connectors...";search.setAttribute("aria-label","Search connectors");search.className="connector-search";host.appendChild(search);
    const catalog=document.createElement("div");catalog.className="connector-catalog";host.appendChild(catalog);
    const render=()=>{
      catalog.replaceChildren();const query=search.value.trim().toLowerCase();let shown=0;
      groups.forEach(group=>{
        const items=group.items.filter(([name,desc])=>(name+" "+desc).toLowerCase().includes(query));
        if(!items.length)return;
        const section=document.createElement("section");section.className="connector-group";
        const heading=document.createElement("h3");heading.textContent=group.title;section.appendChild(heading);
        const grid=document.createElement("div");grid.className="connector-grid";
        items.forEach(([name,description])=>{
          shown++;const card=document.createElement("article");card.className="connector-option";
          const title=document.createElement("strong");title.textContent=name;
          const detail=document.createElement("small");detail.textContent=description;
          const status=document.createElement("small");status.className="connector-state";
          const isAdded=added.some(x=>x.name===name);
          status.textContent=isAdded?(connectorSetupStatus(name)==="connected"?"Connected":"Added · Not connected"):"Not added";
          const canGoogleAuthorize = Boolean(GOOGLE_WORKSPACE_SCOPES[name]);
          const canMicrosoftAuthorize = ["Microsoft OneDrive", "Outlook", "Excel", "Word"].includes(name);
          const canAuthorize = canGoogleAuthorize || canMicrosoftAuthorize;
          const add=document.createElement("button");add.type="button";add.className="connector-add";
          add.textContent=isAdded?"✓ Added":(canAuthorize?"Connect account":"＋ Add");
          add.disabled=isAdded;
          add.addEventListener("click",async()=>{
            const current=getAddedConnectors();
            if(!current.some(x=>x.name===name)){
              current.push({name,addedAt:new Date().toISOString(),status:"not_connected"});
              saveAddedConnectors(current);
            }
            openConnectors();
            if(canGoogleAuthorize) await authorizeGoogleConnector(name);
            else if(canMicrosoftAuthorize) await authorizeMicrosoftConnector(name);
            else showMessage("app-message",name+" catalog mein add ho gaya. Is provider ka official OAuth/API adapter abhi configure nahi hai, isliye account connected nahi hua.");
          });
          card.append(title,detail,status,add);grid.appendChild(card);
        });
        section.appendChild(grid);catalog.appendChild(section);
      });
      if(!shown){const empty=document.createElement("p");empty.className="muted";empty.textContent="No matching connector. Try another name.";catalog.appendChild(empty);}
    };
    search.addEventListener("input",render);render();show("connectors-modal");search.focus();
  }


  function copyCodeText(code, button) {
    const text = code || "";
    const copied = () => {
      button.textContent = "Copied";
      button.classList.add("copied");
      window.setTimeout(() => {
        button.textContent = "Copy";
        button.classList.remove("copied");
      }, 1600);
    };

    const fallback = () => {
      const field = document.createElement("textarea");
      field.value = text;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        if (document.execCommand("copy")) copied();
        else button.textContent = "Select code";
      } catch (_) {
        button.textContent = "Select code";
      }
      field.remove();
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(copied).catch(fallback);
    } else {
      fallback();
    }
  }

  function renderAssistantContent(container, content) {
    const source = String(content || "");
    const codePattern = /```([a-zA-Z0-9_+.#-]*)\s*\n([\s\S]*?)```/g;
    let cursor = 0;
    let match;

    while ((match = codePattern.exec(source)) !== null) {
      const before = source.slice(cursor, match.index);
      if (before.trim()) {
        const paragraph = document.createElement("div");
        paragraph.className = "assistant-prose";
        paragraph.textContent = before.trim();
        container.appendChild(paragraph);
      }

      const card = document.createElement("section");
      card.className = "assistant-code-card";
      const toolbar = document.createElement("div");
      toolbar.className = "assistant-code-toolbar";
      const language = document.createElement("span");
      language.className = "assistant-code-language";
      language.textContent = match[1] || "Code";

      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "assistant-code-copy";
      copy.textContent = "Copy";
      copy.setAttribute("aria-label", "Copy generated code");
      const codeText = match[2].replace(/\n$/, "");
      copy.addEventListener("click", () => copyCodeText(codeText, copy));

      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = codeText;
      pre.appendChild(code);
      toolbar.append(language, copy);
      card.append(toolbar, pre);
      container.appendChild(card);
      cursor = codePattern.lastIndex;
    }

    const remaining = source.slice(cursor);
    if (remaining.trim()) {
      const paragraph = document.createElement("div");
      paragraph.className = "assistant-prose";
      paragraph.textContent = remaining.trim();
      container.appendChild(paragraph);
    }
    if (!source.trim()) container.textContent = "";
  }

  function renderMessages() {
    const thread = $("chat-thread");
    if (!thread) return;

    thread.replaceChildren();

    $("chat-welcome")?.classList.toggle(
      "hidden",
      chatMessages.length > 0
    );

    chatMessages.forEach((item, index) => {
      const bubble = document.createElement("div");

      bubble.className =
        "chat-bubble " +
        (item.role === "user" ? "user" : "assistant");

      if (item.role === "assistant") {
        renderAssistantContent(bubble, item.content || "");
      } else {
        bubble.textContent = item.content || "";
      }

      thread.appendChild(bubble);

      // Message actions appear after a long press (touch) or right-click (desktop).
      const actions = document.createElement("div");
      actions.className = "message-actions";
      const copyMessage = document.createElement("button");
      copyMessage.type = "button";
      copyMessage.textContent = "Copy";
      copyMessage.addEventListener("click", async () => {
        const text = String(item.content || "");
        try {
          await navigator.clipboard.writeText(text);
          copyMessage.textContent = "Copied";
        } catch (_) {
          const field = document.createElement("textarea");
          field.value = text;
          field.style.position = "fixed";
          field.style.opacity = "0";
          document.body.appendChild(field);
          field.select();
          const copied = document.execCommand("copy");
          field.remove();
          copyMessage.textContent = copied ? "Copied" : "Select text";
        }
        window.setTimeout(() => { copyMessage.textContent = "Copy"; }, 1400);
      });
      actions.appendChild(copyMessage);

      if (item.role === "user") {
        const editMessage = document.createElement("button");
        editMessage.type = "button";
        editMessage.textContent = "Edit";
        editMessage.addEventListener("click", () => {
          const panel = document.createElement("div");
          panel.className = "message-edit-panel";
          const editor = document.createElement("textarea");
          editor.value = String(item.content || "");
          editor.rows = 3;
          const controls = document.createElement("div");
          controls.className = "message-edit-controls";
          const cancel = document.createElement("button");
          cancel.type = "button";
          cancel.textContent = "Cancel";
          cancel.addEventListener("click", () => panel.remove());
          const submit = document.createElement("button");
          submit.type = "button";
          submit.className = "message-edit-submit";
          submit.textContent = "Save & send";
          submit.addEventListener("click", () => {
            const revised = editor.value.trim();
            if (!revised || busy) return;
            chatMessages = chatMessages.slice(0, index);
            panel.remove();
            const promptInput = $("chat-prompt");
            if (promptInput) promptInput.value = revised;
            updateComposerActions();
            sendChat();
          });
          controls.append(cancel, submit);
          panel.append(editor, controls);
          bubble.insertAdjacentElement("afterend", panel);
          editor.focus();
          editor.setSelectionRange(editor.value.length, editor.value.length);
        });
        actions.appendChild(editMessage);
      }

      bubble.appendChild(actions);
      let pressTimer = null;
      const revealActions = () => bubble.classList.add("show-message-actions");
      bubble.addEventListener("pointerdown", () => {
        pressTimer = window.setTimeout(revealActions, 520);
      });
      ["pointerup", "pointerleave", "pointercancel"].forEach(name =>
        bubble.addEventListener(name, () => {
          if (pressTimer) window.clearTimeout(pressTimer);
          pressTimer = null;
        })
      );
      bubble.addEventListener("contextmenu", event => {
        event.preventDefault();
        revealActions();
      });

      if (item.role === "assistant" && Array.isArray(item.sources) && item.sources.length) {
        const resourceWrap = document.createElement("div");
        resourceWrap.className = "chat-resources";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "chat-resources-toggle";
        toggle.textContent = "🌐 Sources (" + item.sources.length + ")";
        toggle.setAttribute("aria-expanded", "false");
        const list = document.createElement("div");
        list.className = "chat-resources-list";
        list.hidden = true;
        item.sources.forEach((source, index) => {
          const link = document.createElement("a");
          link.className = "chat-resource-link";
          link.href = source.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = (index + 1) + ". " + source.title + (source.domain ? " · " + source.domain : "");
          link.title = source.description || source.title;
          list.appendChild(link);
        });
        toggle.addEventListener("click", () => {
          list.hidden = !list.hidden;
          toggle.setAttribute("aria-expanded", String(!list.hidden));
        });
        resourceWrap.append(toggle, list);
        bubble.appendChild(resourceWrap);
      }
      if (item.role === "assistant" && item.searchWarning) {
        const searchStatus = document.createElement("div");
        searchStatus.className = "muted chat-search-status";
        searchStatus.textContent = "Live search: " + item.searchWarning;
        bubble.appendChild(searchStatus);
      }
      if (item.role === "assistant" && item.content) {
        const speak = document.createElement("button");
        speak.type = "button";
        speak.className = "chat-speak-button";
        speak.textContent = "🔊 Listen";
        speak.setAttribute("aria-label", "Read this AI response aloud");
        speak.addEventListener("click", () => speakText(item.content));
        bubble.appendChild(speak);
      }
      if (item.mediaType && item.media) {
        const mediaBox = document.createElement("div");
        mediaBox.className = "result";
        mediaBox.id = "chat-media-" + Math.random().toString(36).slice(2);
        bubble.appendChild(mediaBox);
        renderMediaResult(mediaBox.id, item.media, item.mediaType);
      }
    });

    thread.scrollTop = thread.scrollHeight;
  }

  async function saveChat() {
    if (!db || !currentUser || !chatMessages.length) return;

    try {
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

    } catch (error) {
      showMessage(
        "app-message",
        "Chat save error: " + friendlyError(error)
      );
    }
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

  const activeVideoPolls = new Set();

  function renderMediaResult(targetId, data, mediaType) {
    const output = $(targetId);
    if (!output) return;

    output.replaceChildren();
    output.classList.remove("hidden");

    const type = mediaType || data?.action || data?.type || "image";

    if (type === "video") {
      const videoUrl = data.video_url || data.url || data.result?.video_url || data.result?.url;
      if (videoUrl && typeof videoUrl === "string") {
        const player = document.createElement("video");
        player.controls = true;
        player.playsInline = true;
        player.preload = "metadata";
        player.src = videoUrl;
        player.style.maxWidth = "100%";
        player.style.width = "100%";
        output.appendChild(player);
        const link = document.createElement("a");
        link.href = videoUrl;
        link.download = "aidyvlo-video.mp4";
        link.textContent = "⬇ Download Video";
        link.className = "audio-download";
        output.appendChild(link);
        return;
      }

      const taskId = data.task_id || data.result?.id || data.result?.task_id;
      const status = document.createElement("p");
      status.className = "muted";
      status.textContent = taskId
        ? "Video task created. Waiting for the video to finish..."
        : "Video response received, but no task ID or video URL was returned.";
      output.appendChild(status);

      if (taskId) {
        const key = String(taskId);
        if (!activeVideoPolls.has(key)) {
          activeVideoPolls.add(key);
          pollVideoUntilReady(key, output).finally(() => activeVideoPolls.delete(key));
        }
      }
      return;
    }

    if (type === "audio" || data?.audio_base64 || data?.audio_url) {
      let audioUrl = data.audio_url || data.url || "";
      const encoded = data.audio_base64 ||
        (typeof data.result === "string" ? data.result : "");
      const mime = data.audio_mime || "audio/mpeg";

      if (encoded.startsWith("data:audio/")) {
        audioUrl = encoded;
      } else if (encoded && /^[A-Za-z0-9+/=\s]+$/.test(encoded)) {
        try {
          const binary = atob(encoded.replace(/\s/g, ""));
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          audioUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
        } catch (error) {
          console.error("Could not decode generated audio:", error);
        }
      }

      if (audioUrl) {
        const player = document.createElement("audio");
        player.controls = true;
        player.preload = "metadata";
        player.src = audioUrl;
        player.className = "generated-audio-player";
        player.style.width = "100%";
        output.appendChild(player);

        const download = document.createElement("a");
        download.href = audioUrl;
        download.download = "aidyvlo-audio." + (mime.includes("wav") ? "wav" : "mp3");
        download.textContent = "⬇ Download Audio";
        download.className = "audio-download";
        output.appendChild(download);
      } else {
        const message = document.createElement("p");
        message.textContent = "Audio response received, but no playable audio data was found.";
        output.appendChild(message);
      }
      return;
    }

    const imageUrl = data.image_url || data.url || data.result;
    if (typeof imageUrl === "string" &&
        (imageUrl.startsWith("https://") ||
         imageUrl.startsWith("http://") ||
         imageUrl.startsWith("data:image/"))) {
      const image = document.createElement("img");
      image.alt = "Generated image";
      image.src = imageUrl;
      image.style.maxWidth = "100%";
      image.style.height = "auto";
      output.appendChild(image);
      return;
    }

    const pre = document.createElement("pre");
    pre.textContent = "Media response received, but its output format was not recognized.";
    output.appendChild(pre);
  }

  async function pollVideoUntilReady(taskId, output) {
    const statusNode = output.querySelector("p");
    for (let attempt = 0; attempt < 36; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 5000));
      try {
        const data = await callAI({
          action: "video_status",
          task_id: taskId
        });

        const status = String(data.status || "processing").toLowerCase();
        const url = data.video_url || data.result_url;

        if (url) {
          output.replaceChildren();
          const player = document.createElement("video");
          player.controls = true;
          player.playsInline = true;
          player.preload = "metadata";
          player.src = url;
          player.style.width = "100%";
          player.style.maxWidth = "100%";
          output.appendChild(player);

          const download = document.createElement("a");
          download.href = url;
          download.download = "aidyvlo-video.mp4";
          download.textContent = "⬇ Download Video";
          download.className = "audio-download";
          output.appendChild(download);
          return;
        }

        if (["failed", "error", "cancelled", "canceled"].includes(status)) {
          if (statusNode) statusNode.textContent = "Video generation failed: " + status;
          return;
        }

        if (statusNode) statusNode.textContent =
          "Video is " + status + ". Checking again (" + (attempt + 1) + "/36)...";
      } catch (error) {
        if (statusNode) statusNode.textContent =
          "Video is still processing. Status check will retry (" + (attempt + 1) + "/36).";
      }
    }

    if (statusNode) statusNode.textContent =
      "Video is taking longer than expected. Reopen this chat or retry status later.";
  }

  async function generateMedia(type) {
    const promptId = type + "-prompt";
    const resultId = type + "-result";
    const buttonId = type + "-btn";
    const prompt = $(promptId)?.value.trim();

    if (!prompt) {
      return showMessage("app-message", "Pehle " + type + " prompt likhein.");
    }
    if (busy) return;

    busy = true;
    setButtonBusy(buttonId, true, "Working...");
    showMessage("app-message", type + " request bheji ja rahi hai...");

    try {
      const payload = { action: type, prompt };
      if (type === "video") {
        payload.ratio = $("video-ratio")?.value || "16:9";
        payload.resolution = $("video-resolution")?.value || "720p";
      }
      if (type === "audio") {
        payload.speaker = $("audio-speaker")?.value || "ritu";
        payload.language_code = $("audio-language")?.value || "hi-IN";
      }

      const data = await callAI(payload);
      renderMediaResult(resultId, data, type);
      showMessage(
        "app-message",
        type === "video"
          ? "Video task started. Aidyvlo is checking its progress."
          : type + " request complete."
      );
    } catch (error) {
      showMessage("app-message", type + " error: " + friendlyError(error));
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

  // Start application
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
