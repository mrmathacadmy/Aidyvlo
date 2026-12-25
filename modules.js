(() => {
  "use strict";
  const SUPABASE_URL = "https://ffmkdvmoyaostffoqkop.supabase.co";
  const SUPABASE_KEY = "sb_publishable_3zzeqP3SPsQBtgQrTYzbnQ_1fnLAGIZ";
  const MODULES = [
    {id:"chat",name:"AI Chat",group:"Core AI",desc:"Ask questions, plan work and solve problems.",action:"chat"},
    {id:"image",name:"Image Studio",group:"Creative Studio",desc:"Create images from text prompts.",action:"image"},
    {id:"video",name:"Video Studio",group:"Creative Studio",desc:"Create short AI video clips.",action:"video"},
    {id:"audio",name:"Audio Studio",group:"Creative Studio",desc:"Generate speech and audio from text.",action:"audio"},
    {id:"code",name:"AI Code Studio",group:"Build & Test",desc:"Generate and explain website, app and game code.",action:"chat",prefix:"Act as Aidyvlo Code Studio. Produce secure, runnable code and explain setup steps.\n\n"},
    {id:"research",name:"Research & Fact Checker",group:"Knowledge",desc:"Research a topic and separate verified facts from uncertainty.",action:"chat",prefix:"Act as a careful research and fact-checking assistant. Do not invent citations or claim live browsing. Mark facts, assumptions and unknowns separately.\n\n"},
    {id:"documents",name:"Document Intelligence",group:"Knowledge",desc:"Summarize, compare or extract text pasted into the prompt.",action:"chat",prefix:"Analyze the document text supplied by the user. Summarize, extract key points and identify uncertainty.\n\n"},
    {id:"data",name:"Data Analyst",group:"Knowledge",desc:"Analyze pasted tables, data and metrics.",action:"chat",prefix:"Act as a data analyst. Explain assumptions, calculations and limitations.\n\n"},
    {id:"learning",name:"Personal Learning Teacher",group:"Knowledge",desc:"Learn a subject through clear lessons and practice questions.",action:"chat",prefix:"Act as a patient tutor. Teach step by step and include a short practice exercise.\n\n"},
    {id:"business",name:"AI Business Manager",group:"Business",desc:"Plan operations, workflows and business documents.",action:"chat",prefix:"Act as a business planning assistant. Give practical, ethical, age-appropriate planning help.\n\n"},
    {id:"local",name:"Local Business Growth",group:"Business",desc:"Draft local business marketing plans and content.",action:"chat",prefix:"Create a local business growth plan. Do not claim to contact or publish to businesses.\n\n"},
    {id:"commerce",name:"E-commerce Product Studio",group:"Business",desc:"Draft product descriptions, listings and catalog copy.",action:"chat",prefix:"Create accurate e-commerce product content. Never invent product specifications.\n\n"},
    {id:"accessibility",name:"Accessibility Assistant",group:"Productivity",desc:"Improve readability, captions and accessible content.",action:"chat",prefix:"Review the supplied content for accessibility and suggest inclusive improvements.\n\n"},
    {id:"meeting",name:"Meeting & Voice Intelligence",group:"Productivity",desc:"Turn pasted meeting notes or transcript into actions.",action:"chat",prefix:"Summarize these meeting notes into decisions, action items and open questions.\n\n"},
    {id:"workflow",name:"Workflow Builder",group:"Productivity",desc:"Design repeatable workflows and task sequences.",action:"chat",prefix:"Design a reliable workflow with triggers, steps, permissions, retries and logs.\n\n"},
    {id:"tester",name:"Website & App Tester",group:"Build & Test",desc:"Create test plans and debug reports from supplied details.",action:"chat",prefix:"Act as a software QA engineer. Create test cases and identify risks without claiming to run tests.\n\n"},
    {id:"brand",name:"Brand Manager",group:"Creator Tools",desc:"Create brand voice, style guides and content plans.",action:"chat",prefix:"Create a consistent brand guide and content direction.\n\n"},
    {id:"calendar",name:"AI Content Calendar",group:"Creator Tools",desc:"Plan a content calendar and publishing checklist.",action:"chat",prefix:"Create a content calendar with topic, format, draft date and review checklist. Do not publish anything.\n\n"},
    {id:"thumbnail",name:"Thumbnail & Title Lab",group:"Creator Tools",desc:"Draft thumbnail concepts, titles and descriptions.",action:"chat",prefix:"Create truthful thumbnail concepts, titles and descriptions. Avoid misleading clickbait.\n\n"},
    {id:"community",name:"Community Manager",group:"Creator Tools",desc:"Draft respectful replies and moderation guidelines.",action:"chat",prefix:"Draft respectful community responses and moderation rules. Do not send messages.\n\n"},
    {id:"podcast",name:"Podcast Studio",group:"Creator Tools",desc:"Create podcast outlines, scripts and show notes.",action:"chat",prefix:"Create a podcast outline, host script and show notes.\n\n"},
    {id:"ads",name:"Advertisement Studio",group:"Creator Tools",desc:"Draft ad concepts and campaign copy for review.",action:"chat",prefix:"Draft truthful ad concepts and campaign copy. Do not create accounts, spend money or publish ads.\n\n"},
    {id:"presentation",name:"Presentation Maker",group:"Productivity",desc:"Create slide-by-slide presentation content.",action:"chat",prefix:"Create a presentation outline with slide titles, bullets and speaker notes.\n\n"},
    {id:"portfolio",name:"Resume & Portfolio Studio",group:"Productivity",desc:"Draft resumes, portfolios and project descriptions.",action:"chat",prefix:"Help draft an honest resume or portfolio using only details supplied by the user.\n\n"},
    {id:"support",name:"Customer Support Assistant",group:"Business",desc:"Draft help-center answers and support workflows.",action:"chat",prefix:"Draft clear customer support replies and escalation steps. Do not send them.\n\n"},
    {id:"database",name:"Database Assistant",group:"Build & Test",desc:"Plan schemas, SQL migrations and safe database checks.",action:"chat",prefix:"Act as a database engineer. Prefer additive migrations, RLS and backups. Do not claim SQL was executed.\n\n"},
    {id:"language",name:"Global Language Studio",group:"Productivity",desc:"Translate and localize content across languages.",action:"chat",prefix:"Translate and localize naturally while preserving meaning.\n\n"},
    {id:"growth",name:"Growth Analytics",group:"Business",desc:"Interpret metrics and suggest measurable experiments.",action:"chat",prefix:"Analyze the supplied metrics, distinguish correlation from causation and propose measurable experiments.\n\n"},
    {id:"doctor",name:"AIDoctor Report Assistant",group:"Build & Test",desc:"Explain app error logs and diagnostic reports.",action:"chat",prefix:"Analyze the supplied software logs or report. Give possible causes, confidence and safe debugging steps.\n\n"},
    {id:"social",name:"Social Media Studio",group:"Creator Tools",desc:"Prepare platform-specific drafts and publishing checklists. Real account publishing is not connected yet.",action:"chat",prefix:"Create platform-specific social content drafts and a publishing checklist. Do not claim to connect accounts or publish.\n\n"}
  ];
  let client = null, user = null, active = null, activeOperation = "use", running = false;
  const moduleHistory = [];
  const modulePreferences = {};
  const $ = id => document.getElementById(id);
  const escapeText = value => String(value ?? "");
  function navigate(id) {
    document.querySelectorAll(".tool").forEach(el => el.classList.toggle("active", el.id === id));
    window.scrollTo({top:0,behavior:"smooth"});
  }
  const MODULE_OPERATIONS = [
    {id:"use",label:"Open / Use",icon:"↗",hint:"Use this AI module for a new task."},
    {id:"add",label:"Add / Create",icon:"＋",hint:"Create or add something related to this module."},
    {id:"view",label:"View / Manage",icon:"◉",hint:"Review or organize existing information."},
    {id:"edit",label:"Edit / Change",icon:"✎",hint:"Describe exactly what should be changed."},
    {id:"delete",label:"Delete / Remove",icon:"−",hint:"Describe what should be removed. No data is deleted automatically."},
    {id:"settings",label:"Settings",icon:"⚙",hint:"Plan settings and configuration changes."},
    {id:"history",label:"History",icon:"◷",hint:"Ask for a summary or review of previous work you provide."}
  ];

  function renderModules() {
    const grid=$("module-grid"); if(!grid) return;
    grid.replaceChildren();
    grid.className = "module-sidebar-list";
    const groups=[...new Set(MODULES.map(m=>m.group))];
    groups.forEach(group=>{
      const heading=document.createElement("h3");
      heading.className="module-group-title";
      heading.textContent=group;
      grid.appendChild(heading);
      MODULES.filter(m=>m.group===group).forEach(m=>{
        const item=document.createElement("div");
        item.className="module-nav-item";
        item.dataset.moduleId=m.id;

        const row=document.createElement("div");
        row.className="module-nav-row";
        const name=document.createElement("button");
        name.type="button";
        name.className="module-nav-name";
        name.textContent=m.name;
        name.addEventListener("click",()=>openModule(m.id,"use"));
        const toggle=document.createElement("button");
        toggle.type="button";
        toggle.className="module-expand";
        toggle.textContent="+";
        toggle.setAttribute("aria-label","Show "+m.name+" features");
        toggle.setAttribute("aria-expanded","false");
        const sub=document.createElement("div");
        sub.className="module-subfeatures hidden";
        const description=document.createElement("p");
        description.className="module-sub-description";
        description.textContent=m.desc;
        sub.appendChild(description);
        MODULE_OPERATIONS.forEach(op=>{
          const action=document.createElement("button");
          action.type="button";
          action.className="module-subfeature";
          action.innerHTML = "";
          const symbol=document.createElement("span");
          symbol.className="module-subfeature-icon";
          symbol.textContent=op.icon;
          const label=document.createElement("span");
          label.textContent=op.label;
          action.append(symbol,label);
          action.addEventListener("click",()=>openModule(m.id,op.id));
          sub.appendChild(action);
        });
        toggle.addEventListener("click",()=>{
          const willOpen=sub.classList.contains("hidden");
          sub.classList.toggle("hidden",!willOpen);
          toggle.textContent=willOpen?"−":"+";
          toggle.setAttribute("aria-expanded",String(willOpen));
          toggle.setAttribute("aria-label",(willOpen?"Hide ":"Show ")+m.name+" features");
        });
        row.append(name,toggle);
        item.append(row,sub);
        grid.appendChild(item);
      });
    });
  }

  function openModule(id, operation="use") {
    active=MODULES.find(m=>m.id===id); if(!active) return;
    const selected=MODULE_OPERATIONS.find(op=>op.id===operation)||MODULE_OPERATIONS[0];
    activeOperation=selected.id;
    const workspace=$("module-workspace");
    const extra=$("module-extra");
    const prompt=$("module-prompt");
    const run=$("module-run");
    $("module-title").textContent=active.name+" · "+selected.label;
    $("module-description").textContent=active.desc;
    prompt.value="";
    prompt.placeholder="Describe what you want to "+selected.label.toLowerCase()+" in "+active.name+"...";
    $("module-output").replaceChildren(); $("module-output").classList.add("hidden");
    extra.replaceChildren();
    prompt.classList.remove("hidden");
    run.classList.remove("hidden");
    const heading=document.createElement("h4");
    heading.className="module-operation-heading";
    heading.textContent=selected.label;
    extra.appendChild(heading);
    const intro=document.createElement("p");
    intro.className="module-operation-intro";
    intro.textContent=selected.hint;
    extra.appendChild(intro);

    if(selected.id==="settings") {
      prompt.classList.add("hidden");
      run.classList.add("hidden");
      const prefs=modulePreferences[active.id]||{language:"Hindi",detail:"Detailed",tone:"Clear and simple"};
      const makeSelect=(labelText,key,options)=>{
        const label=document.createElement("label"); label.className="field module-setting-field"; label.textContent=labelText;
        const select=document.createElement("select");
        options.forEach(value=>{const option=document.createElement("option");option.value=value;option.textContent=value;select.appendChild(option);});
        select.value=prefs[key]; select.dataset.preference=key; label.appendChild(select); extra.appendChild(label);
      };
      makeSelect("Response language","language",["Hindi","English","Hinglish"]);
      makeSelect("Response detail","detail",["Short","Detailed","Step by step"]);
      makeSelect("Response style","tone",["Clear and simple","Professional","Creative"]);
      const save=document.createElement("button"); save.type="button"; save.className="primary-btn module-settings-save"; save.textContent="Save module settings";
      const status=document.createElement("p"); status.className="module-action-note"; status.setAttribute("aria-live","polite");
      save.addEventListener("click",()=>{
        const next={}; extra.querySelectorAll("select[data-preference]").forEach(el=>next[el.dataset.preference]=el.value);
        modulePreferences[active.id]=next;
        try { localStorage.setItem("aidyvlo_module_settings_"+active.id,JSON.stringify(next)); status.textContent="Settings saved on this device for this browser."; }
        catch(_) { status.textContent="Settings applied for this page session."; }
      });
      try { const stored=JSON.parse(localStorage.getItem("aidyvlo_module_settings_"+active.id)||"null"); if(stored) {modulePreferences[active.id]=stored; extra.querySelectorAll("select[data-preference]").forEach(el=>{if(stored[el.dataset.preference])el.value=stored[el.dataset.preference];});} } catch(_) {}
      extra.append(save,status);
    } else if(selected.id==="history") {
      prompt.classList.add("hidden");
      run.classList.add("hidden");
      const entries=moduleHistory.filter(item=>item.moduleId===active.id);
      const list=document.createElement("div"); list.className="module-history-list";
      if(!entries.length) {
        const empty=document.createElement("p"); empty.className="module-action-note"; empty.textContent="No completed requests for this module in this page session yet."; list.appendChild(empty);
      } else {
        entries.slice().reverse().forEach(item=>{
          const card=document.createElement("article"); card.className="module-history-item";
          const title=document.createElement("strong"); title.textContent=item.action+" · "+item.time;
          const detail=document.createElement("p"); detail.textContent=item.prompt;
          card.append(title,detail); list.appendChild(card);
        });
      }
      extra.appendChild(list);
    } else {
      const label=document.createElement("label"); label.className="field module-task-label";
      label.textContent=selected.id==="use"?"Your question or task":selected.id==="add"?"What should be created or added?":selected.id==="view"?"What should be viewed or managed?":selected.id==="edit"?"What should be changed?":"What exactly should be removed?";
      extra.insertBefore(label, prompt);
      label.appendChild(prompt);
      const note=document.createElement("p");
      note.className="module-action-note";
      note.textContent=selected.id==="delete"
        ? "Safety: this prepares removal guidance only. It does not delete account data, files or posts."
        : "This is an AI-assisted request. Actual changes to stored records, files or connected accounts require a separately authorized integration and confirmation.";
      extra.appendChild(note);
      if(active.action==="video") {
        const durationLabel=document.createElement("label"); durationLabel.className="field"; durationLabel.textContent="Video duration";
        const select=document.createElement("select"); select.id="module-duration";
        [5,10].forEach(n=>{const o=document.createElement("option");o.value=String(n);o.textContent=n+" seconds";select.appendChild(o);});
        durationLabel.appendChild(select); extra.appendChild(durationLabel);
      }
      run.textContent=selected.id==="use"?"Start "+active.name:selected.label+" · "+active.name;
    }
    workspace.classList.remove("hidden");
    if(selected.id==="use"||selected.id==="add"||selected.id==="view"||selected.id==="edit"||selected.id==="delete") prompt.focus();
    if(window.matchMedia("(max-width: 700px)").matches) workspace.scrollIntoView({behavior:"smooth",block:"start"});
  }
  function renderOutput(data) {
    const out=$("module-output"); out.replaceChildren();
    const url=data?.url||data?.image_url||data?.video_url||data?.audio_url||data?.data?.url;
    if(typeof url==="string" && url) {
      let el;
      if(active.action==="video"){el=document.createElement("video");el.controls=true;}
      else if(active.action==="audio"){el=document.createElement("audio");el.controls=true;}
      else {el=document.createElement("img");el.alt="Generated image";}
      el.src=url; el.style.maxWidth="100%"; out.appendChild(el);
    } else {
      const pre=document.createElement("pre"); pre.textContent=escapeText(data?.result??data?.reply??data?.text??data?.output??JSON.stringify(data,null,2)); out.appendChild(pre);
    }
    out.classList.remove("hidden");
  }
  async function runModule() {
    if(running||!active) return;
    if(!user||!client){$("module-output").textContent="Please log in first.";$("module-output").classList.remove("hidden");return;}
    if(activeOperation==="settings"||activeOperation==="history") return;
    const prompt=$("module-prompt").value.trim();
    if(!prompt){$("module-prompt").focus();return;}
    running=true; const btn=$("module-run"); btn.disabled=true; btn.textContent="Working...";
    const out=$("module-output"); out.textContent="Aidyvlo is working..."; out.classList.remove("hidden");
    try {
      const operationLabel=(MODULE_OPERATIONS.find(op=>op.id===activeOperation)||MODULE_OPERATIONS[0]).label;
      const operationContext="Selected module: "+active.name+"\\nSelected action: "+operationLabel+"\\nUser task: ";
      const payload={action:active.action,prompt:operationContext+prompt,request_id:crypto.randomUUID()};
      if(active.prefix) payload.prompt=active.prefix+operationContext+prompt;
      if(active.action==="video") payload.duration=$("module-duration")?.value||"5";
      const {data,error}=await client.functions.invoke("aidyvlo-ai",{body:payload});
      if(error) {let msg=error.message;try{const detail=await error.context?.json();msg=detail?.error||detail?.message||msg;}catch(_){} throw new Error(msg);}
      if(!data||data.success===false) throw new Error(data?.error||"No response from AI service.");
      renderOutput(data);
      moduleHistory.push({moduleId:active.id,action:(MODULE_OPERATIONS.find(op=>op.id===activeOperation)||MODULE_OPERATIONS[0]).label,prompt,time:new Date().toLocaleString()});
    } catch(e) {out.textContent="Error: "+(e?.message||String(e));}
    finally {running=false;btn.disabled=false;btn.textContent=activeOperation==="use"?"Start "+active.name:(MODULE_OPERATIONS.find(op=>op.id===activeOperation)?.label||"Run")+" · "+active.name;}
  }
  async function saveSchedule() {
    const status=$("schedule-message");
    if(!client||!user){status.textContent="Please log in first.";return;}
    const platforms=[...document.querySelectorAll(".schedule-platforms input:checked")].map(x=>x.value);
    const payload={user_id:user.id,enabled:false,timezone:$("daily-timezone").value||"UTC",daily_time:$("daily-time").value||"08:00",videos_per_day:Number($("daily-videos").value||1),platforms,publishing_mode:"authorized",topic_mode:"ai_auto"};
    const btn=$("save-daily-schedule");btn.disabled=true;status.textContent="Saving preferences...";
    try {
      const {error}=await client.from("aidyvlo_daily_schedules").upsert(payload,{onConflict:"user_id"});
      if(error) throw error;
      status.textContent="Preferences saved. Automation remains OFF until the background worker and guardian-approved platform authorization are configured.";
    } catch(e) {status.textContent="Save error: "+(e?.message||String(e));}
    finally {btn.disabled=false;}
  }
  async function init() {
    renderModules();
    const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"; if($("daily-timezone")) $("daily-timezone").value=tz;
    $("all-modules-open")?.addEventListener("click",()=>{navigate("modules");$("sidebar")?.classList.remove("open");});
    $("module-close")?.addEventListener("click",()=>$("module-workspace").classList.add("hidden"));
    $("module-run")?.addEventListener("click",runModule);
    $("save-daily-schedule")?.addEventListener("click",saveSchedule);
    document.querySelectorAll("[data-back-chat]").forEach(b=>b.addEventListener("click",()=>navigate("chat")));
    if(!window.supabase?.createClient) return;
    client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const {data}=await client.auth.getSession(); user=data?.session?.user||null;
    client.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;});
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init,{once:true}); else init();
})();
