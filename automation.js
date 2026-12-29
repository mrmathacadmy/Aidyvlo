(() => {
  "use strict";

  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  let client = null;
  let user = null;
  let busy = false;
  let savingPlan = false;
  let healthBusy = false;

  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = String(value);
    return node;
  };

  function addPanel() {
    const host = document.querySelector("#modules");
    if (!host || document.getElementById("automation-monitor")) return;

    const panel = el("section", "automation-monitor");
    panel.id = "automation-monitor";
    panel.style.display = "block";
    panel.style.visibility = "visible";
    panel.style.width = "100%";
    panel.style.margin = "16px 0";
    const head = el("div", "automation-head");
    head.append(
      el("div", "", "AIDYVLO CONTENT PIPELINE"),
      el("h3", "", "Content Planner & Agent Tasks"),
      el("p", "muted", "Save content ideas to your calendar and monitor production tasks.")
    );
    panel.appendChild(head);

    const health = el("section", "content-calendar-card");
    health.id = "aidyvlo-health-center";
    health.appendChild(el("h3", "", "Dashboard & System Health Center"));
    health.appendChild(el("p", "muted", "Account, database and module availability checks. Diagnostics are read-only and do not call paid AI services."));
    const healthGrid = el("div", "automation-stats");
    ["Account session", "Agent Tasks DB", "Content Calendar DB", "History DB", "Modules loaded"].forEach((label, index) => {
      const card = el("div", "automation-stat");
      card.append(el("span", "", label), el("strong", "", "Not checked"));
      card.querySelector("strong").id = "aidyvlo-health-" + ["account","tasks","calendar","history","modules"][index];
      healthGrid.appendChild(card);
    });
    health.appendChild(healthGrid);
    const healthActions = el("div", "automation-actions");
    const healthRefresh = el("button", "secondary-btn", "Run Diagnostics");
    healthRefresh.type = "button";
    healthRefresh.id = "aidyvlo-health-refresh";
    healthRefresh.addEventListener("click", runHealthDiagnostics);
    healthActions.appendChild(healthRefresh);
    health.appendChild(healthActions);
    const healthMessage = el("p", "automation-status", "Diagnostics have not run yet.");
    healthMessage.id = "aidyvlo-health-message";
    healthMessage.setAttribute("role", "status");
    health.appendChild(healthMessage);
    const registry = el("section", "content-calendar-card");
    registry.id = "aidyvlo-module-registry";
    registry.appendChild(el("h3", "", "AI Module Status Dashboard"));
    registry.appendChild(el("p", "muted", "Shows modules registered in the website interface. UI presence does not prove that the AI provider, billing, external integrations or media generation are working."));
    const registrySummary = el("p", "automation-status", "Module registry not scanned yet.");
    registrySummary.id = "aidyvlo-module-registry-summary";
    registry.appendChild(registrySummary);
    const registryList = el("div", "automation-list");
    registryList.id = "aidyvlo-module-registry-list";
    registry.appendChild(registryList);
    const registryActions = el("div", "automation-actions");
    const registryRefresh = el("button", "secondary-btn", "Scan Module Registry");
    registryRefresh.type = "button";
    registryRefresh.id = "aidyvlo-module-registry-refresh";
    registryRefresh.addEventListener("click", renderModuleRegistry);
    registryActions.appendChild(registryRefresh);
    registry.appendChild(registryActions);
    panel.appendChild(registry);

    const runner = el("section", "content-calendar-card");
    runner.id = "ai-task-orchestrator";
    runner.appendChild(el("h3", "", "AI Task Orchestrator"));
    runner.appendChild(el("p", "muted", "Run a guided multi-step content workflow. Each stage uses the AI service and saves its result to History. This is user-started, not a background worker."));
    const goalLabel=el("label","field","Topic / project goal");
    const goal=el("textarea");goal.id="orchestrator-goal";goal.rows=3;goal.maxLength=2500;goal.required=true;goal.placeholder="Example: Create a Hindi educational short about how rain forms.";
    goalLabel.appendChild(goal);runner.appendChild(goalLabel);
    const options=el("div","content-plan-meta");
    const audienceLabel=el("label","field","Audience");
    const audience=el("input");audience.id="orchestrator-audience";audience.maxLength=120;audience.placeholder="School students, beginners...";
    audienceLabel.appendChild(audience);
    const orchestratorLanguageLabel=el("label","field","Language");
    const orchestratorLanguage=el("select");orchestratorLanguage.id="orchestrator-language";
    [["Hindi","Hindi"],["English","English"],["Hinglish","Hinglish"]].forEach(([v,l])=>{const o=el("option","",l);o.value=v;orchestratorLanguage.appendChild(o);});
    orchestratorLanguageLabel.appendChild(orchestratorLanguage);options.append(audienceLabel,orchestratorLanguageLabel);runner.appendChild(options);
    const consentLabel=el("label","field");
    const consent=el("input");consent.type="checkbox";consent.id="orchestrator-consent";consent.required=true;
    consentLabel.append(consent,document.createTextNode(" I understand this runs 3 AI requests and may use account credits. I will get a parent/guardian's approval before any paid usage."));
    runner.appendChild(consentLabel);
    const run=el("button","primary","Run 3-step workflow");run.type="button";run.id="orchestrator-run";
    const retry=el("button","secondary-btn","Retry failed stage");retry.type="button";retry.id="orchestrator-retry";retry.disabled=true;
    const controls=el("div","automation-actions");controls.append(run,retry);runner.appendChild(controls);
    const progress=el("p","automation-status","Ready. Nothing runs until you press the button.");progress.id="orchestrator-progress";progress.setAttribute("role","status");
    runner.appendChild(progress);
    const results=el("div","automation-list");results.id="orchestrator-results";runner.appendChild(results);
    panel.appendChild(runner);
    run.addEventListener("click",()=>runOrchestrator(false));
    retry.addEventListener("click",()=>runOrchestrator(true));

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

    const anchor = document.getElementById("module-grid");
    if (anchor && anchor.parentElement === host) host.insertBefore(panel, anchor);
    else host.prepend(panel);
  }


  const orchestratorStages = [
    {module:"producer",name:"Script & Storyboard",instruction:"OUTPUT ONLY the requested content. No greeting, introduction, explanation, conclusion, advice, disclaimers, repeated topic, or filler. Write in short, clear lines, one item per line. Use exactly this format: TITLE: ...\nHOOK: ...\nVOICEOVER: ...\nSCENE 1: Visual: ... | Narration: ... | On-screen text: ...\nSCENE 2: Visual: ... | Narration: ... | On-screen text: ...\nSCENE 3: Visual: ... | Narration: ... | On-screen text: ...\nENDING: ... . Keep each line concise, factual, original, and suitable for the audience. Do not add extra sections. Do not claim to render a video."},
    {module:"thumbnail",name:"Title & Thumbnail Brief",instruction:"OUTPUT ONLY these lines, with no intro, outro, explanation, filler, or repeated script: TITLE 1: ...\nTITLE 2: ...\nTITLE 3: ...\nTITLE 4: ...\nTITLE 5: ...\nTHUMBNAIL TEXT: ...\nTHUMBNAIL VISUAL: ...\nDESCRIPTION: ...\nHASHTAGS: ... . One item per line. Keep every line short and relevant. Titles must be accurate, not misleading."},
    {module:"accessibility",name:"Final Quality & Accessibility Review",instruction:"OUTPUT ONLY short checklist lines. No greeting, intro, outro, essay, generic advice, or repeated content. Use exactly: FACT CHECK: ...\nCLARITY: ...\nAGE SUITABILITY: ...\nCOPYRIGHT: ...\nACCESSIBILITY: ...\nCORRECTIONS: ...\nFINAL STATUS: Human review required. Mention only real issues found; write NONE if no issue is found. Do not approve publishing."}
  ];
  let orchestratorState = {goal:"",audience:"",language:"Hindi",outputs:[],failedIndex:-1,busy:false};

  async function runOrchestrator(retryOnly) {
    if(orchestratorState.busy)return;
    if(!client||!user){setOrchestratorStatus("Please login first.");return;}
    const goal=document.getElementById("orchestrator-goal")?.value.trim()||"";
    const audience=document.getElementById("orchestrator-audience")?.value.trim()||"";
    const language=document.getElementById("orchestrator-language")?.value||"Hindi";
    const consent=document.getElementById("orchestrator-consent")?.checked;
    if(!retryOnly && !goal){setOrchestratorStatus("Enter a topic or project goal.");return;}
    if(!retryOnly && !consent){setOrchestratorStatus("Please confirm the 3-request credit notice first.");return;}
    if(!retryOnly)orchestratorState={goal,audience,language,outputs:[],failedIndex:-1,busy:false};
    if(retryOnly && orchestratorState.failedIndex<0){setOrchestratorStatus("There is no failed stage to retry.");return;}
    orchestratorState.busy=true;
    const runButton=document.getElementById("orchestrator-run");
    const retryButton=document.getElementById("orchestrator-retry");
    if(runButton)runButton.disabled=true;if(retryButton)retryButton.disabled=true;
    const start=retryOnly?orchestratorState.failedIndex:0;
    let currentIndex=start;
    try{
      for(let i=start;i<orchestratorStages.length;i++){
        currentIndex=i;
        const stage=orchestratorStages[i];
        setOrchestratorStatus("Step "+(i+1)+"/3: "+stage.name+"...");
        const previous=orchestratorState.outputs.map((x,index)=>x?"STAGE "+(index+1)+" — "+orchestratorStages[index].name+"\n"+x:"").filter(Boolean).join("\n\n");
        const prompt="STRICT OUTPUT RULES: Follow the exact output format in the task. One short item per line with NO EMPTY LINES between items. No greetings, prefaces, explanations, conclusions, generic tips, filler, markdown tables, or repeated information. Do not write anything outside the requested labels. Use plain text labels and line breaks. If information is unavailable, write NOT PROVIDED; never invent it.\n"+stage.instruction+"\nPROJECT GOAL: "+orchestratorState.goal+"\nAUDIENCE: "+(orchestratorState.audience||"General beginner audience")+"\nLANGUAGE: "+orchestratorState.language+"\nPREVIOUS DRAFTS (use only relevant facts; do not repeat them):\n"+previous+"\nDo not claim external browsing, media rendering, account access, publishing or execution.";
        const requestId=crypto.randomUUID();
        const {data,error}=await client.functions.invoke("aidyvlo-ai",{body:{action:"chat",prompt,request_id:requestId}});
        if(error)throw new Error(error.message||"AI request failed");
        if(!data||data.success===false)throw new Error(data?.error||"No AI response");
        const output=String(data.result??data.reply??data.text??data.output??"").trim();
        if(!output)throw new Error("The AI service returned an empty result.");
        orchestratorState.outputs[i]=output;
        orchestratorState.failedIndex=-1;
        const saved=await client.from("aidyvlo_module_history").insert({
          user_id:user.id,module_id:"orchestrator",module_name:"AI Task Orchestrator",
          action:stage.name,prompt:orchestratorState.goal,
          result:{text:output.slice(0,10000),stage_index:i+1,stage_count:3,request_id:requestId,language:orchestratorState.language,audience:orchestratorState.audience},
          status:"completed"
        });
        if(saved.error)throw saved.error;
        renderOrchestratorResults();
      }
      setOrchestratorStatus("All 3 AI stages completed. Review every result before using it; nothing was rendered or published.");
    }catch(error){
      const failed=currentIndex;
      orchestratorState.failedIndex=failed;
      setOrchestratorStatus("Workflow paused at step "+(failed+1)+": "+(error?.message||String(error))+". Previous completed steps are saved in History.");
      try{
        await client.from("aidyvlo_module_history").insert({
          user_id:user.id,module_id:"orchestrator",module_name:"AI Task Orchestrator",
          action:"Failed · "+orchestratorStages[failed].name,prompt:orchestratorState.goal,
          result:{error:String(error?.message||error).slice(0,1000),stage_index:failed+1},
          status:"failed"
        });
      }catch(_){}
    }finally{
      orchestratorState.busy=false;
      if(runButton)runButton.disabled=false;
      if(retryButton)retryButton.disabled=orchestratorState.failedIndex<0;
    }
  }

  function setOrchestratorStatus(message){
    const node=document.getElementById("orchestrator-progress");if(node)node.textContent=message;
  }

  function renderOrchestratorResults(){
    const target=document.getElementById("orchestrator-results");if(!target)return;
    target.replaceChildren();
    orchestratorState.outputs.forEach((value,index)=>{
      if(!value)return;
      const card=el("article","automation-row");
      card.style.padding="10px 12px";
      card.style.margin="6px 0";
      card.append(el("strong","", "Step "+(index+1)+" · "+orchestratorStages[index].name));
      const body=el("div","");
      body.style.whiteSpace="normal";
      body.style.lineHeight="1.3";
      body.style.marginTop="5px";
      String(value).split(/\\r?\\n/).map(line=>line.trim()).filter(Boolean).forEach(line=>{
        const row=el("div","",line);
        row.style.margin="0";
        row.style.padding="0";
        body.appendChild(row);
      });
      card.appendChild(body);target.appendChild(card);
    });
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

  function renderModuleRegistry() {
    const list = document.getElementById("aidyvlo-module-registry-list");
    const summary = document.getElementById("aidyvlo-module-registry-summary");
    if (!list) return;
    list.replaceChildren();
    const grid = document.getElementById("module-grid");
    const entries = grid ? Array.from(grid.querySelectorAll(".module-nav-item[data-module-id]")) : [];
    const manifest = Array.isArray(window.AIDYVLO_MODULE_MANIFEST) ? window.AIDYVLO_MODULE_MANIFEST : [];
    if (!entries.length || !manifest.length) {
      if (summary) summary.textContent = "Module registry/manifest unavailable. Reload the Modules page and scan again.";
      list.textContent = "Module configuration could not be inspected.";
      return;
    }
    const byId = new Map(manifest.map(item => [item.id, item]));
    let menuReady = 0, mapped = 0, profiles = 0, missing = 0;
    const groups = new Map();
    entries.forEach(entry => {
      const id = entry.dataset.moduleId;
      const meta = byId.get(id);
      const groupNode = entry.previousElementSibling;
      const group = groupNode && groupNode.classList.contains("module-group-title") ? groupNode.textContent : "Other";
      if (!groups.has(group)) groups.set(group, []);
      const name = entry.querySelector(".module-nav-name")?.textContent?.trim() || id;
      const hasOpen = !!entry.querySelector("button.module-nav-name");
      const hasExpand = !!entry.querySelector("button.module-expand");
      const actionCount = entry.querySelectorAll("button.module-subfeature").length;
      const menuOK = hasOpen && hasExpand && actionCount === 7;
      const mappedOK = !!meta && ["chat","image","video","audio"].includes(meta.action);
      if (menuOK) menuReady++;
      if (mappedOK) mapped++;
      if (meta?.hasInputProfile) profiles++;
      if (!meta) missing++;
      groups.get(group).push({
        name,
        action: meta?.action || "No manifest entry",
        profile: meta ? (meta.inputMode || (meta.hasInputProfile ? "Guided task form" : "Prompt only")) : "Unknown",
        status: menuOK && mappedOK ? "UI + action mapped" : "Needs review"
      });
    });
    groups.forEach((items, group) => {
      const section = el("section", "automation-row");
      section.appendChild(el("strong", "", group + " · " + items.length));
      items.forEach(item => {
        const row = el("div", "automation-row");
        row.style.display = "grid";
        row.style.gridTemplateColumns = "minmax(0,1fr) auto";
        row.style.gap = "4px 12px";
        row.append(el("span", "", item.name), el("span", "muted", item.status));
        const detail = el("small", "muted", "Action: " + item.action + " · Input: " + item.profile);
        detail.style.gridColumn = "1 / -1";
        row.appendChild(detail);
        section.appendChild(row);
      });
      list.appendChild(section);
    });
    const workspaceReady = ["module-workspace","module-title","module-description","module-prompt","module-extra","module-run","module-output"].every(id => !!document.getElementById(id));
    const unlisted = manifest.filter(item => !entries.some(entry => entry.dataset.moduleId === item.id)).length;
    if (summary) summary.textContent =
      entries.length + " UI modules · " + menuReady + " menus with all 7 controls · " +
      mapped + " action mappings recognized · " + profiles + " guided task forms (standard + specialized) · " +
      (workspaceReady ? "shared workspace present" : "shared workspace incomplete") +
      ". Missing manifest entries: " + missing + "; manifest modules not rendered: " + unlisted +
      ". This is a local configuration audit only—not an AI, billing, database or media-generation test.";
    const moduleStatus = document.getElementById("aidyvlo-health-modules");
    if (moduleStatus) moduleStatus.textContent = mapped + "/" + entries.length + " mapped";
  }
  function setHealthStatus(key, value) {
    const node = document.getElementById("aidyvlo-health-" + key);
    if (node) node.textContent = value;
  }

  async function runHealthDiagnostics() {
    const message = document.getElementById("aidyvlo-health-message");
    const button = document.getElementById("aidyvlo-health-refresh");
    if (healthBusy) return;
    if (!client || !user) {
      setHealthStatus("account", "Login required");
      if (message) message.textContent = "Please log in to run account diagnostics.";
      return;
    }
    healthBusy = true;
    if (button) { button.disabled = true; button.textContent = "Checking..."; }
    if (message) message.textContent = "Checking database access. No AI requests or paid services will be called.";
    setHealthStatus("account", "Connected");
    const moduleGrid = document.getElementById("module-grid");
    setHealthStatus("modules", moduleGrid ? String(moduleGrid.children.length) + " visible" : "Not found");
    const checks = [
      ["tasks", "aidyvlo_agent_tasks"],
      ["calendar", "aidyvlo_content_calendar"],
      ["history", "aidyvlo_module_history"]
    ];
    const results = await Promise.all(checks.map(async ([key, table]) => {
      try {
        const { error } = await client.from(table).select("id").eq("user_id", user.id).limit(1);
        if (error) throw error;
        setHealthStatus(key, "OK");
        return { key, ok: true };
      } catch (error) {
        const short = String(error?.message || error).slice(0, 100);
        setHealthStatus(key, "Error");
        return { key, ok: false, message: short };
      }
    }));
    const failed = results.filter(x => !x.ok);
    if (message) {
      message.textContent = failed.length
        ? "Diagnostics finished. " + failed.length + " database check(s) need attention: " + failed.map(x => x.key + " — " + x.message).join(" | ")
        : "Diagnostics passed for the account session and 3 database tables. This does not test AI provider billing, media generation, or background workers.";
    }
    healthBusy = false;
    if (button) { button.disabled = false; button.textContent = "Run Diagnostics"; }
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
    if (user) { loadStatus(); runHealthDiagnostics(); renderModuleRegistry(); }
    client.auth.onAuthStateChange((_event, session) => {
      user = session?.user || null;
      if (user) { loadStatus(); runHealthDiagnostics(); renderModuleRegistry(); }
      else {
        const s = document.getElementById("automation-status");
        if (s) s.textContent = "Please log in to view your automation data.";
      }
    });
  }

  function safeInit() {
    try { init(); }
    catch (error) { console.error("Aidyvlo automation init failed:", error); }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", safeInit, { once: true });
  } else safeInit();
})();