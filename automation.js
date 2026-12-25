(() => {
  "use strict";

  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  let client = null;
  let user = null;
  let busy = false;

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
    panel.appendChild(el("div", "automation-head"));
    panel.querySelector(".automation-head").append(
      el("div", "", "AUTOMATION CONTROL CENTER"),
      el("h3", "", "Agent Tasks & Content Pipeline"),
      el("p", "muted", "Monitor scheduled content, background tasks and production status.")
    );

    const status = el("p", "automation-status", "Automation is safely OFF until a background worker is deployed.");
    status.id = "automation-status";
    panel.appendChild(status);

    const stats = el("div", "automation-stats");
    ["Queued", "Running", "Completed", "Failed"].forEach((label, i) => {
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

    const taskTitle = el("h4", "", "Recent Agent Tasks");
    panel.appendChild(taskTitle);
    const tasks = el("div", "automation-list", "Login to view your task history.");
    tasks.id = "automation-task-list";
    panel.appendChild(tasks);

    const calendarTitle = el("h4", "", "Upcoming Content");
    panel.appendChild(calendarTitle);
    const calendar = el("div", "automation-list", "No content scheduled yet.");
    calendar.id = "automation-calendar-list";
    panel.appendChild(calendar);

    host.insertAdjacentElement("afterend", panel);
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
        : (row.scheduled_at ? "Scheduled: " + new Date(row.scheduled_at).toLocaleString() : "Not scheduled");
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
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(10),
        client.from("aidyvlo_content_calendar")
          .select("id,title,status,scheduled_at,metadata")
          .eq("user_id", user.id)
          .order("scheduled_at", { ascending: true })
          .limit(8)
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

      if (statusNode) {
        statusNode.textContent = "Data refreshed. Task counts show the latest 10 tasks. Background automation remains OFF until its worker is deployed and tested.";
      }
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
