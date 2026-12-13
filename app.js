
const navItems = document.querySelectorAll("[data-view]");

const breadcrumb = document.getElementById("breadcrumbCurrent");
const promptTitle = document.getElementById("promptTitle");
const toolSelect = document.getElementById("toolSelect");
const promptInput = document.getElementById("promptInput");
const resultBox = document.getElementById("resultBox");
const notice = document.getElementById("notice");
const toast = document.getElementById("toast");

const viewNames = {
  home: "Overview",
  image: "Image Studio",
  video: "Video Studio",
  audio: "Audio Studio",
  coding: "Coding",
  research: "Deep Research",
  automation: "Automations",
  plans: "Plans",
  settings: "Settings"
};

const promptNames = {
  image: "Describe the image you imagine.",
  video: "Describe the video you want to create.",
  audio: "Describe the sound or audio you need.",
  coding: "What would you like to build or fix?",
  research: "What topic should we investigate?"
};

// Toast notification
let toastTimer;

function showToast(message) {
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2600);
}

// Change dashboard section
function selectView(view) {
  const name = viewNames[view] || "Overview";

  if (breadcrumb) {
    breadcrumb.textContent = name;
  }

  document.querySelectorAll(".nav-item[data-view]")
    .forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.view === view
      );
    });

  if (promptNames[view]) {
    if (toolSelect) {
      toolSelect.value = view;
    }

    if (promptTitle) {
      promptTitle.textContent = promptNames[view];
    }

    document.getElementById("promptPanel")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
  }

  if (view === "plans") {
    showToast(
      "Subscription plans will be enabled after backend setup."
    );
  }

  if (view === "settings") {
    showToast(
      "Account settings will be added with Supabase."
    );
  }

  if (view === "automation") {
    showToast(
      "Email and social integrations are coming next."
    );
  }

  document.getElementById("sidebar")
    ?.classList.remove("open");
}

// Navigation buttons
navItems.forEach(button => {
  button.addEventListener("click", () => {
    selectView(button.dataset.view);
  });
});

// Tool selection
if (toolSelect) {
  toolSelect.addEventListener("change", () => {
    const selectedTool = toolSelect.value;

    if (promptTitle) {
      promptTitle.textContent =
        promptNames[selectedTool] || "What’s on your mind?";
    }

    if (resultBox) {
      resultBox.hidden = true;
    }
  });
}

// Mobile menu
const menuToggle = document.getElementById("menuToggle");

if (menuToggle) {
  menuToggle.addEventListener("click", () => {
    document.getElementById("sidebar")
      ?.classList.toggle("open");
  });
}

// Generate button
const generateBtn = document.getElementById("generateBtn");

if (generateBtn) {
  generateBtn.addEventListener("click", () => {

    const prompt = promptInput?.value.trim();

    if (!prompt) {
      showToast("Please enter a prompt first.");

      promptInput?.focus();
      return;
    }

    if (!resultBox) return;

    const selectedText =
      toolSelect?.options[
        toolSelect.selectedIndex
      ]?.text || "AI Tool";

    resultBox.hidden = false;

    resultBox.textContent =
      "Your prompt is ready for the secure AI service:\n\n" +
      "Tool: " + selectedText + "\n\n" +
      "Prompt: " + prompt + "\n\n" +
      "Backend connection is not configured yet.\n" +
      "Next step: Connect Supabase and AI Fiesta (Mesh) API securely.";

    if (notice) {
      notice.textContent =
        "Preview mode: No AI generation request was sent.";
    }

    resultBox.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  });
}

// Footer year
const yearElement = document.getElementById("year");

if (yearElement) {
  yearElement.textContent = new Date().getFullYear();
}

console.log("Aidyvlo application initialized successfully.");
