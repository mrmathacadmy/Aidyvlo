(() => {
  "use strict";

  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  let client = null;
  let user = null;
  let busy = false;
  let savingPlan = false;

  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = String(value);
    return node;
  };

  function addPanel() {
    const host = document.querySelector("#modules .schedule-card");
    if (!host || document.getElementById("automation-monitor")) return;

    const panel = el("section", "automation-monitor");
    panel.id = "automation-monitor";
    const head = el("div", "automation-head");
    head.append(
      el("div", "", "AIDYVLO CONTENT PIPELINE"),
      el("h3", "", "Content Planner & Agent Tasks"),
      el("p", "muted", "Save content ideas to your calendar and monitor production tasks.")
    );
    panel.appendChild(head);

    const status = el("p", "automation-status", "Background automation is OFF until a worker is deployed and tested.");
    status.id = "automation-status";
    panel.appendChild(status);

    const plan = el("form", "content-plan-form");
    plan.id = "content-plan-form";
    const planTitle = el("h4", "", "Add a content plan");
    plan.appendChild(planTitle);

    const topicLabel = el("label", "field", "Topic / video idea");
    const topic = el("input");
    topic.id = "content-topic";
    topic.required = true;
    topic.maxLength = 180;
    topic.placeholder = "Example: How solar panels generate electricity";
    topicLabel.appendChild(topic);
    plan.appendChild(topicLabel);

    const titleLabel = el("label", "field", "Video title (optional)");
    const title = el("input");
    title.id = "content-title";
    title.maxLength = 180;
    title.placeholder = "Use the topic as title if left blank";
    titleLabel.appendChild(title);
    plan.appendChild(titleLabel);

    const descLabel = el("label", "field", "Description / notes (optional)");
    const description = el("textarea");
    description.id = "content-description";
    description.rows = 3;
    description.maxLength = 3000;
    description.placeholder = "Key points, audience, language or research notes...";
    descLabel.appendChild(description);
    plan.appendChild(descLabel);

    const meta = el("div", "content-plan-meta");
    const languageLabel = el("label", "field", "Language");
    const language = el("select");
    language.id = "content-language";
    [["hi","Hindi"],["en","English"],["hinglish","Hinglish"]].forEach(([value,label]) => {
      const option = el("option", "", label);
      option.value = value;
      language.appendChild(option);
    });
    languageLabel.appendChild(language);
    const nicheLabel = el("label", "field", "Category / niche");
    const niche = el("input");
    niche.id = "content-niche";
    niche.maxLength = 80;
    niche.placeholder = "Education, technology...";
    nicheLabel.appendChild(niche);
    meta.append(languageLabel, nicheLabel);
    plan.appendChild(meta);

    const dateLabel = el("label", "field", "Planned date and time (optional)");
    const date = el("input");
    date.id = "content-scheduled-at";
    date.type = "datetime-local";
    dateLabel.appendChild(date);
    plan.appendChild(dateLabel);

    const save = el("button", "primary", "Save Content Plan");
    save.type = "submit";
    save.id = "content-plan-save";
    plan.appendChild(save);
    const planMessage = el("p", "muted", "");
    planMessage.id = "content-plan-message";
    planMessage.setAttribute("role", "status");
    plan.appendChild(planMessage);
    plan.addEventListener("submit", saveContentPlan);
    panel.appendChild(plan);

    const stats = el("div", "automation-stats");
    ["Queued", "Running", "Completed", "Failed"].forEach(label => {
      const card = el("div", "automation-stat");
      card.append(el("span", "", label), el("strong", "", "—"));
      card.querySelector("strong").id = "automation-count-" + label.toLowerCase();
      stats.appendChild(card);
    });
    panel.appendChild(stats);

    const actions = el("div", "automation-actions");
    const refresh = el("button", "primary", "Refresh Status");
    refresh.type = "button";
    refresh.id = "automation-refresh";
    refresh.addEventListener("click", loadStatus);
    actions.appendChild(refresh);
    panel.appendChild(actions);

    panel.appendChild(el("h4", "", "Recent Agent Tasks"));
    const tasks = el("div", "automation-list", "Login to view your task history.");
    tasks.id = "automation-task-list";
    panel.appendChild(tasks);

    panel.appendChild(el("h4", "", "Upcoming Content"));
    const calendar = el("div", "automation-list", "No content scheduled yet.");
    calendar.id = "automation-calendar-list";
    panel.appendChild(calendar);

    host.insertAdjacentElement("afterend", panel);
  }

  async function saveContentPlan(event) {
    event.preventDefault();
    if (savingPlan) return;
    const message = document.getElementById("content-plan-message");
    const button = document.getElementById("content-plan-save");
    if (!client || !user) {
      if (message) message.textContent = "Please login first.";
      return;
    }

    const topic = document.getElementById("content-topic")?.value.trim() || "";
    const title = document.getElementById("content-title")?.value.trim() || topic;
    const description = document.getElementById("content-description")?.value.trim() || "";
    const language = document.getElementById("content-language")?.value || "hi";
    const niche = document.getElementById("content-niche")?.value.trim() || "";
    const dateValue = document.getElementById("content-scheduled-at")?.value || "";
    if (!topic) {
      if (message) message.textContent = "Please enter a topic or video idea.";
      return;
    }

    savingPlan = true;
    if (button) { button.disabled = true; button.textContent = "Saving..."; }
    if (message) message.textContent = "Saving your content plan...";
    try {
      const topicResult = await client.from("aidyvlo_content_topics").insert({
        user_id: user.id,
        topic,
        language,
        niche,
        research_data: { source: "manual_content_planner", notes: description },
        status: "selected"
      }).select("id").single();
      if (topicResult.error) throw topicResult.error;

      const calendarResult = await client.from("aidyvlo_content_calendar").insert({
        user_id: user.id,
        topic_id: topicResult.data.id,
        title,
        description,
        scheduled_at: dateValue ? new Date(dateValue).toISOString() : null,
        status: "planned",
        metadata: { source: "manual_content_planner", language, niche }
      });
      if (calendarResult.error) throw calendarResult.error;

      document.getElementById("content-plan-form")?.reset();
      if (message) message.textContent = "Content plan saved to your calendar. No video was generated or published.";
      await loadStatus();
    } catch (error) {
      if (message) message.textContent = "Could not save plan: " + (error?.message || String(error));
    } finally {
      savingPlan = false;
      if (button) { button.disabled = false; button.textContent = "Save Content Plan"; }
    }
  }

  function setCount(status, count) {
    const node = document.getElementById("automation-count-" + status);
    if (node) node.textContent = String(count);
  }

  function renderRows(targetId, rows, kind) {
    const target = document.getElementById(targetId);
    if (!target) return;
    target.replaceChildren();
    if (!rows.length) {
      target.textContent = kind === "task" ? "No agent tasks found yet." : "No content calendar items found yet.";
      return;
    }
    rows.forEach(row => {
      const item = el("div", "automation-row");
      const heading = kind === "task"
        ? (row.task_type || "Agent task") + " · " + (row.status || "unknown")
        : (row.title || row.topic || "Untitled content") + " · " + (row.status || "planned");
      item.appendChild(el("strong", "", heading));
      const detail = kind === "task"
        ? "Retries: " + (row.retry_count ?? 0) + (row.error_message ? " · " + row.error_message : "")
        : (row.scheduled_at ? "Planned: " + new Date(row.scheduled_at).toLocaleString() : "Date not selected");
      item.appendChild(el("span", "", detail));
      target.appendChild(item);
    });
  }

  async function loadStatus() {
    if (busy) return;
    const statusNode = document.getElementById("automation-status");
    const taskNode = document.getElementById("automation-task-list");
    if (!client || !user) {
      if (statusNode) statusNode.textContent = "Please log in to view your automation data.";
      if (taskNode) taskNode.textContent = "Login required.";
      return;
    }

    busy = true;
    const button = document.getElementById("automation-refresh");
    if (button) { button.disabled = true; button.textContent = "Refreshing..."; }
    if (statusNode) statusNode.textContent = "Loading your automation data...";
    try {
      const [tasksResult, calendarResult] = await Promise.all([
        client.from("aidyvlo_agent_tasks")
          .select("id,task_type,status,retry_count,error_message,created_at,completed_at")
          .eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
        client.from("aidyvlo_content_calendar")
          .select("id,title,status,scheduled_at,metadata")
          .eq("user_id", user.id).order("scheduled_at", { ascending: true }).limit(8)
      ]);
      if (tasksResult.error) throw tasksResult.error;
      if (calendarResult.error) throw calendarResult.error;
      const tasks = tasksResult.data || [];
      const counts = { queued: 0, running: 0, completed: 0, failed: 0 };
      tasks.forEach(task => {
        const key = String(task.status || "").toLowerCase();
        if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key]++;
      });
      Object.entries(counts).forEach(([key, value]) => setCount(key, value));
      renderRows("automation-task-list", tasks, "task");
      renderRows("automation-calendar-list", calendarResult.data || [], "calendar");
      if (statusNode) statusNode.textContent = "Data refreshed. Task counts show the latest 10 tasks. Background automation remains OFF until its worker is deployed and tested.";
    } catch (error) {
      if (statusNode) statusNode.textContent = "Could not load automation data: " + (error?.message || String(error));
    } finally {
      busy = false;
      if (button) { button.disabled = false; button.textContent = "Refresh Status"; }
    }
  }

  async function init() {
    addPanel();
    if (!window.supabase?.createClient) {
      const s = document.getElementById("automation-status");
      if (s) s.textContent = "Supabase client library did not load.";
      return;
    }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data, error } = await client.auth.getSession();
    if (error) {
      const s = document.getElementById("automation-status");
      if (s) s.textContent = "Session error: " + error.message;
      return;
    }
    user = data?.session?.user || null;
    if (user) loadStatus();
    client.auth.onAuthStateChange((_event, session) => {
      user = session?.user || null;
      if (user) loadStatus();
      else {
        const s = document.getElementById("automation-status");
        if (s) s.textContent = "Please log in to view your automation data.";
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else init();
})();