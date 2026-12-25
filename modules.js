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
  let client = null, user = null, active = null, running = false;
  const $ = id => document.getElementById(id);
  const escapeText = value => String(value ?? "");
  function navigate(id) {
    document.querySelectorAll(".tool").forEach(el => el.classList.toggle("active", el.id === id));
    window.scrollTo({top:0,behavior:"smooth"});
  }
  function renderModules() {
    const grid=$("module-grid"); if(!grid) return;
    grid.replaceChildren();
    const groups=[...new Set(MODULES.map(m=>m.group))];
    groups.forEach(group=>{
      const heading=document.createElement("h3"); heading.className="module-group-title"; heading.textContent=group; grid.appendChild(heading);
      const row=document.createElement("div"); row.className="module-group-grid";
      MODULES.filter(m=>m.group===group).forEach(m=>{
        const card=document.createElement("button"); card.type="button"; card.className="module-card";
        const title=document.createElement("strong"); title.textContent=m.name;
        const desc=document.createElement("span"); desc.textContent=m.desc;
        card.append(title,desc); card.addEventListener("click",()=>openModule(m.id)); row.appendChild(card);
      });
      grid.appendChild(row);
    });
  }
  function openModule(id) {
    active=MODULES.find(m=>m.id===id); if(!active) return;
    $("module-title").textContent=active.name;
    $("module-description").textContent=active.desc;
    $("module-prompt").value="";
    $("module-output").replaceChildren(); $("module-output").classList.add("hidden");
    $("module-extra").replaceChildren();
    if(active.action==="video") {
      const label=document.createElement("label"); label.className="field"; label.textContent="Duration";
      const select=document.createElement("select"); select.id="module-duration";
      [5,10].forEach(n=>{const o=document.createElement("option");o.value=String(n);o.textContent=n+" seconds";select.appendChild(o);}); label.appendChild(select); $("module-extra").appendChild(label);
    }
    $("module-workspace").classList.remove("hidden");
    $("module-run").textContent=active.action==="chat"?"Run Module":"Generate "+active.name;
    $("module-prompt").focus();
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
    const prompt=$("module-prompt").value.trim();
    if(!prompt){$("module-prompt").focus();return;}
    running=true; const btn=$("module-run"); btn.disabled=true; btn.textContent="Working...";
    const out=$("module-output"); out.textContent="Aidyvlo is working..."; out.classList.remove("hidden");
    try {
      const payload={action:active.action,prompt,request_id:crypto.randomUUID()};
      if(active.prefix) payload.prompt=active.prefix+prompt;
      if(active.action==="video") payload.duration=$("module-duration")?.value||"5";
      const {data,error}=await client.functions.invoke("aidyvlo-ai",{body:payload});
      if(error) {let msg=error.message;try{const detail=await error.context?.json();msg=detail?.error||detail?.message||msg;}catch(_){} throw new Error(msg);}
      if(!data||data.success===false) throw new Error(data?.error||"No response from AI service.");
      renderOutput(data);
    } catch(e) {out.textContent="Error: "+(e?.message||String(e));}
    finally {running=false;btn.disabled=false;btn.textContent=active.action==="chat"?"Run Module":"Generate "+active.name;}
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
