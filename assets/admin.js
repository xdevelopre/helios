(()=>{"use strict";
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const cfg=window.HELIOS_CONFIG||{},REPO=String(cfg.githubOwner||"xdevelopre")+"/"+String(cfg.githubRepository||"helios");
let db=null,adminUser=null,githubReleases=[],galleryRows=[],toastTimer=null;
const panelNames={overview:"نمای کلی",settings:"تنظیمات سایت",gallery:"تصاویر محیط",iso:"انتخاب ISO",analytics:"آمار بازدید و دانلود",reports:"گزارش‌ها"};
const safe=(v)=>String(v??"");
function toast(message){const box=$("#toast");if(!box)return;box.textContent=message;box.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove("show"),3300)}
function message(id,text,isError=false){const e=$("#"+id);if(!e)return;e.textContent=text||"";e.style.color=isError?"#f0b5b5":"#bbb"}
function show(id,on=true){const el=$("#"+id);if(el)el.classList.toggle("hidden",!on)}
function dateText(value){if(!value)return "—";const d=new Date(value);return Number.isNaN(d.getTime())?"—":new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeStyle:"short"}).format(d)}
function humanBytes(bytes){const n=Number(bytes);if(!Number.isFinite(n)||n<=0)return "—";const units=["B","KB","MB","GB"];let v=n,i=0;while(v>=1024&&i<units.length-1){v/=1024;i++}return v.toFixed(i?2:0)+" "+units[i]}
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function safeExternal(url){try{const u=new URL(url);return u.protocol==="https:"?u.href:null}catch{return null}}
function goPanel(name){$$(".side-link").forEach(b=>b.classList.toggle("active",b.dataset.panel===name));$$(".panel").forEach(p=>p.classList.toggle("active",p.id==="panel-"+name));$("#workspace-title").textContent=panelNames[name]||"HELIOS";if(name==="analytics")loadAnalytics();if(name==="reports")loadReports();if(name==="gallery")loadGallery();if(name==="iso")fetchReleases()}
function logActivity(action,summary){if(!db||!adminUser)return;db.from("helios_admin_activity").insert({actor_id:adminUser.id,action,summary:String(summary||"").slice(0,240)}).then(({error})=>{if(error)console.warn("Activity log:",error.message)})}
function markUpdated(){const e=$("#last-updated");if(e)e.textContent="به‌روزرسانی: "+dateText(new Date().toISOString())}
function adminMessage(msg,error=false){message("login-message",msg,error)}
function showLogin(){show("connection-setup",false);show("login-view",true);show("dashboard",false)}
function hideAll(){show("connection-setup",false);show("login-view",false);show("dashboard",false)}
async function verifyAdmin(user){
  if(!db||!user)return false;
  const {data,error}=await db.from("helios_admins").select("user_id").eq("user_id",user.id).maybeSingle();
  if(error){adminMessage("بررسی دسترسی مدیر ناموفق بود: "+error.message,true);return false}
  return !!data;
}
async function activateSession(session){
  if(!session?.user){adminUser=null;showLogin();return}
  const ok=await verifyAdmin(session.user);
  if(!ok){await db.auth.signOut();adminUser=null;showLogin();adminMessage("این حساب در فهرست مدیران HELIOS ثبت نشده است.",true);return}
  adminUser=session.user;hideAll();show("dashboard",true);$("#admin-email-label").textContent=session.user.email||"مدیر";goPanel("overview");await Promise.all([loadSettings(),loadGallery(),loadActiveIso(),loadReports(true),loadRecentActivity()]);markUpdated();
}
async function init(){
  if(!cfg.supabaseUrl||!cfg.supabasePublishableKey){show("connection-setup",true);show("login-view",false);show("dashboard",false);return}
  try{
    const {createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm");
    db=createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    show("connection-setup",false);show("login-view",true);
    $("#login-form").addEventListener("submit",async e=>{e.preventDefault();adminMessage("در حال بررسی اطلاعات ورود…");const email=$("#admin-email").value.trim(),password=$("#admin-password").value;const {data,error}=await db.auth.signInWithPassword({email,password});if(error){adminMessage("ورود انجام نشد: "+error.message,true);return}await activateSession(data.session)});
    $("#logout-button").addEventListener("click",async()=>{await db.auth.signOut();adminUser=null;showLogin();toast("از حساب خارج شدید.")});
    db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"){adminUser=null;showLogin()}else if(event==="SIGNED_IN"&&session?.user){setTimeout(()=>activateSession(session),0)}});
    const {data:{session}}=await db.auth.getSession();if(session)await activateSession(session);else showLogin();
  }catch(error){show("connection-setup",true);$("#connection-setup p").textContent="اتصال Supabase انجام نشد. URL و کلید Publishable یا دسترسی شبکه را بررسی کنید. "+error.message}
}
$$(".side-link").forEach(b=>b.addEventListener("click",()=>goPanel(b.dataset.panel)));
$$("[data-go]").forEach(b=>b.addEventListener("click",()=>goPanel(b.dataset.go)));
async function loadSettings(){
  const {data,error}=await db.from("helios_site_settings").select("*").eq("id",1).maybeSingle();
  if(error){toast("خواندن تنظیمات ناموفق بود: "+error.message);return}
  if(!data)return;
  for(const [key,id] of [["site_name","setting-site-name"],["tagline","setting-tagline"],["hero_title","setting-hero-title"],["hero_description","setting-hero-description"],["announcement","setting-announcement"]])$("#"+id).value=data[key]||"";
}
$("#settings-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!db||!adminUser)return;
  const values={site_name:$("#setting-site-name").value.trim(),tagline:$("#setting-tagline").value.trim(),hero_title:$("#setting-hero-title").value.trim(),hero_description:$("#setting-hero-description").value.trim(),announcement:$("#setting-announcement").value.trim(),updated_at:new Date().toISOString()};
  const {error}=await db.from("helios_site_settings").update(values).eq("id",1);
  if(error){message("settings-message","ذخیره ناموفق بود: "+error.message,true);return}
  logActivity("site_settings_updated","تنظیمات عمومی وب‌سایت ویرایش شد.");message("settings-message","تنظیمات با موفقیت ذخیره شد.");markUpdated();toast("تنظیمات سایت ذخیره شد.")
});
async function loadRepoImageFiles(){
  message("upload-message","در حال دریافت فهرست مخزن…");
  const target=$("#repo-image-picker");target.replaceChildren();
  try{
    const response=await fetch("https://api.github.com/repos/"+REPO+"/git/trees/main?recursive=1",{headers:{Accept:"application/vnd.github+json"}});
    if(!response.ok)throw new Error("GitHub API "+response.status);
    const tree=await response.json();const images=(tree.tree||[]).filter(f=>f.type==="blob"&&/^assets\/.+\.(png|jpe?g|webp)$/i.test(f.path)).slice(0,80);
    if(!images.length){target.append(node("p","muted","تصویر قابل انتخابی در پوشهٔ assets پیدا نشد."));message("upload-message","");return}
    for(const f of images){
      const url="https://raw.githubusercontent.com/"+REPO+"/main/"+f.path;
      const card=node("div","repo-image-option"),img=node("img");img.src=url;img.loading="lazy";img.alt=f.path;const pick=node("button","",f.path.split("/").pop());pick.type="button";pick.addEventListener("click",()=>addRepoImage(f.path,url));card.append(img,pick);target.append(card);
    }
    message("upload-message",images.length+" تصویر از مخزن پیدا شد.");
  }catch(error){message("upload-message","خواندن مخزن ناموفق بود: "+error.message,true)}
}
$("#load-repo-images").addEventListener("click",loadRepoImageFiles);
async function addRepoImage(path,url){
  const publicUrl=safeExternal(url);if(!publicUrl){toast("نشانی تصویر معتبر نیست.");return}
  const {error}=await db.from("helios_desktop_screenshots").insert({source_type:"repo",image_url:publicUrl,object_path:null,alt_text:path.split("/").pop(),caption:path.split("/").pop(),sort_order:galleryRows.length,is_published:true});
  if(error){toast("افزودن تصویر ناموفق بود: "+error.message);return}
  logActivity("repository_image_added","تصویر مخزن اضافه شد: "+path);toast("تصویر مخزن به سایت اضافه شد.");await loadGallery();
}
$("#image-upload").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)){message("upload-message","فقط PNG، JPG و WebP پشتیبانی می‌شوند.",true);e.target.value="";return}
  if(file.size>8*1024*1024){message("upload-message","حجم تصویر نباید بیشتر از ۸ مگابایت باشد.",true);e.target.value="";return}
  message("upload-message","در حال بارگذاری تصویر…");
  const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];const uid=crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2);const path="desktop/"+uid+"."+ext;
  const {error:uploadError}=await db.storage.from("helios-media").upload(path,file,{contentType:file.type,upsert:false});
  if(uploadError){message("upload-message","بارگذاری ناموفق بود: "+uploadError.message,true);e.target.value="";return}
  const {error}=await db.from("helios_desktop_screenshots").insert({source_type:"storage",object_path:path,image_url:null,alt_text:file.name,caption:file.name,sort_order:galleryRows.length,is_published:true});
  if(error){await db.storage.from("helios-media").remove([path]);message("upload-message","ثبت تصویر ناموفق بود: "+error.message,true);e.target.value="";return}
  logActivity("desktop_image_uploaded","تصویر جدید بارگذاری شد: "+file.name);message("upload-message","تصویر با موفقیت بارگذاری شد.");e.target.value="";await loadGallery();toast("تصویر به گالری اضافه شد.")
});
function imageUrl(item){if(item.source_type==="repo")return item.image_url||"";return db.storage.from("helios-media").getPublicUrl(item.object_path).data.publicUrl}
async function loadGallery(){
  if(!db)return;const target=$("#gallery-admin-list");if(!target)return;
  const {data,error}=await db.from("helios_desktop_screenshots").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:false}).limit(100);
  if(error){target.replaceChildren(node("p","muted","خطا در خواندن تصاویر: "+error.message));return}
  galleryRows=data||[];target.replaceChildren();$("#gallery-count").textContent=galleryRows.length+" IMAGES";
  if(!galleryRows.length){target.append(node("p","muted","هنوز تصویری برای نمایش ثبت نشده است."));}
  for(const item of galleryRows){
    const card=node("article","gallery-admin-card"),img=node("img");img.src=imageUrl(item);img.alt=item.alt_text||"HELIOS";img.loading="lazy";const caption=node("div","media-caption");caption.append(node("p","",item.caption||item.alt_text||item.object_path||"Image"));
    const remove=node("button","", "حذف از سایت");remove.type="button";remove.addEventListener("click",()=>deleteImage(item));caption.append(remove);card.append(img,caption);target.append(card);
  }
  loadCoverOptions();
}
async function deleteImage(item){
  if(!confirm("این تصویر از گالری وب‌سایت حذف شود؟"))return;
  const {error}=await db.from("helios_desktop_screenshots").delete().eq("id",item.id);
  if(error){toast("حذف تصویر ناموفق بود: "+error.message);return}
  if(item.source_type==="storage"&&item.object_path)await db.storage.from("helios-media").remove([item.object_path]);
  logActivity("desktop_image_removed","تصویر از گالری حذف شد.");toast("تصویر حذف شد.");await loadGallery();
}
function loadCoverOptions(){
  const select=$("#iso-cover");if(!select)return;const selected=select.value;select.replaceChildren(new Option("استفاده از تصویر پیش‌فرض HELIOS",""));
  for(const item of galleryRows){const url=imageUrl(item);if(!url)continue;const option=new Option(item.caption||item.alt_text||"تصویر محیط",url);select.add(option)}
  select.value=selected;
}
async function fetchReleases(){
  const picker=$("#release-picker"),asset=$("#asset-picker");picker.replaceChildren(new Option("در حال دریافت…",""));asset.replaceChildren(new Option("ابتدا انتشار را انتخاب کنید",""));asset.disabled=true;message("release-fetch-message","");
  try{
    const res=await fetch("https://api.github.com/repos/"+REPO+"/releases?per_page=100",{headers:{Accept:"application/vnd.github+json"}});
    if(!res.ok)throw new Error("GitHub API "+res.status);
    githubReleases=await res.json();picker.replaceChildren();
    if(!githubReleases.length){picker.append(new Option("هیچ انتشار عمومی ثبت نشده است",""));message("release-fetch-message","هنوز Release عمومی در مخزن HELIOS وجود ندارد. ابتدا یک Release در GitHub ایجاد کنید.");return}
    picker.append(new Option("یک انتشار انتخاب کنید",""));
    githubReleases.forEach(r=>picker.add(new Option((r.name||r.tag_name)+" · "+r.tag_name,r.id)));
    message("release-fetch-message",githubReleases.length+" انتشار دریافت شد.");
  }catch(error){picker.replaceChildren(new Option("دریافت Release ناموفق بود",""));message("release-fetch-message","خطا: "+error.message,true)}
}
$("#refresh-releases").addEventListener("click",fetchReleases);
$("#release-picker").addEventListener("change",()=>{
  const release=githubReleases.find(r=>String(r.id)===$("#release-picker").value);const asset=$("#asset-picker");asset.replaceChildren();asset.disabled=!release;
  if(!release){asset.append(new Option("ابتدا انتشار را انتخاب کنید",""));return}
  const isos=(release.assets||[]).filter(a=>/\.iso$/i.test(a.name));
  if(!isos.length){asset.append(new Option("این انتشار فایل ISO ندارد",""));return}
  asset.append(new Option("فایل ISO را انتخاب کنید",""));isos.forEach(a=>asset.add(new Option(a.name+" · "+humanBytes(a.size),a.id)));
});
$("#asset-picker").addEventListener("change",()=>{
  const release=githubReleases.find(r=>String(r.id)===$("#release-picker").value);if(!release)return;
  const asset=(release.assets||[]).find(a=>String(a.id)===$("#asset-picker").value);if(!asset)return;
  $("#iso-version").value=release.tag_name||"";$("#iso-release-name").value=release.name||release.tag_name||"";$("#iso-filename").value=asset.name;$("#iso-size").value=asset.size||0;$("#iso-architecture").value=/aarch64|arm64/i.test(asset.name)?"aarch64":"x86_64";$("#iso-sha").value="";$("#iso-notes").value=release.body||"";$("#iso-published").checked=!release.draft;
});
$$("input[name='iso-mode']").forEach(el=>el.addEventListener("change",()=>{const direct=el.value==="direct"&&el.checked;show("github-iso-mode",!direct);show("direct-iso-mode",direct)}));
async function loadActiveIso(){
  const {data,error}=await db.from("helios_active_iso").select("*").eq("id",1).maybeSingle();
  if(error){message("iso-message","خواندن نسخهٔ فعلی ناموفق بود: "+error.message,true);return}
  if(!data)return;
  $("#iso-version").value=data.release_tag||"";$("#iso-release-name").value=data.release_name||"";$("#iso-filename").value=data.asset_name||"";$("#iso-size").value=data.size_bytes||0;$("#iso-architecture").value=data.architecture||"x86_64";$("#iso-sha").value=data.sha256||"";$("#iso-notes").value=data.release_notes||"";$("#iso-published").checked=!!data.is_published;$("#direct-download-url").value=data.download_url||"";$("#direct-release-url").value=data.release_url||"";
  const radio=$("input[name='iso-mode'][value='direct']");if(data.release_id===null&&radio){radio.checked=true;show("github-iso-mode",false);show("direct-iso-mode",true)}
  if(data.cover_image_url)$("#iso-cover").value=data.cover_image_url;
}
$("#iso-form").addEventListener("submit",async e=>{
  e.preventDefault();message("iso-message","در حال ذخیره…");
  const direct=$("input[name='iso-mode']:checked")?.value==="direct";let releaseId=null,downloadUrl="",releaseUrl="",publishedAt=null;
  if(direct){downloadUrl=safeExternal($("#direct-download-url").value.trim());releaseUrl=safeExternal($("#direct-release-url").value.trim()||"https://github.com/"+REPO+"/releases");if(!downloadUrl){message("iso-message","لینک مستقیم باید معتبر و با HTTPS باشد.",true);return}const path=new URL(downloadUrl).pathname;if(!/\.iso$/i.test(path)){message("iso-message","لینک باید مستقیماً به فایلی با پسوند .iso برسد.",true);return}}
  else{
    const release=githubReleases.find(r=>String(r.id)===$("#release-picker").value);const asset=release?.assets?.find(a=>String(a.id)===$("#asset-picker").value);
    if(!release||!asset){message("iso-message","ابتدا یک انتشار و فایل ISO معتبر انتخاب کنید.",true);return}
    releaseId=Number(release.id);publishedAt=release.published_at||release.created_at||null;downloadUrl=safeExternal(asset.browser_download_url);releaseUrl=safeExternal(release.html_url);
    if(!downloadUrl||!releaseUrl){message("iso-message","لینک دریافت Release معتبر نیست.",true);return}
  }
  const sha=$("#iso-sha").value.trim().toLowerCase();if(sha&&!/^[a-f0-9]{64}$/.test(sha)){message("iso-message","SHA256 باید دقیقاً ۶۴ رقم هگزادسیمال باشد.",true);return}
  const record={id:1,release_id:releaseId,release_tag:$("#iso-version").value.trim(),release_name:$("#iso-release-name").value.trim(),asset_name:$("#iso-filename").value.trim(),download_url:downloadUrl,release_url:releaseUrl,size_bytes:Number($("#iso-size").value)||0,architecture:$("#iso-architecture").value,sha256:sha,cover_image_url:$("#iso-cover").value||null,release_notes:$("#iso-notes").value.trim(),published_at:publishedAt||new Date().toISOString(),is_published:$("#iso-published").checked,updated_at:new Date().toISOString()};
  if(!record.release_tag||!record.release_name||!record.asset_name){message("iso-message","نسخه، نام انتشار و نام فایل الزامی هستند.",true);return}
  const {error}=await db.from("helios_active_iso").upsert(record,{onConflict:"id"});
  if(error){message("iso-message","ذخیره نسخه ناموفق بود: "+error.message,true);return}
  logActivity("active_iso_updated",(record.is_published?"نسخه فعال منتشر شد: ":"پیکربندی ISO ذخیره شد: ")+record.release_tag+" / "+record.asset_name);
  message("iso-message","مشخصات نسخه با موفقیت ذخیره شد.");markUpdated();toast("اطلاعات ISO ذخیره شد.")
});
function addTable(parent,headers,rows){const wrap=node("div","data-table"),table=node("table"),thead=node("thead"),tr=node("tr");headers.forEach(h=>tr.append(node("th","",h)));thead.append(tr);const tbody=node("tbody");rows.forEach(row=>{const tr=node("tr");row.forEach(v=>tr.append(node("td","",safe(v))));tbody.append(tr)});table.append(thead,tbody);wrap.append(table);parent.replaceChildren(wrap)}
async function loadAnalytics(){
  if(!db)return;
  const days=Number($("#analytics-range").value||30),since=new Date(Date.now()-days*86400000).toISOString();
  const [events,views,downloads,totalReports,newReports]=await Promise.all([
    db.from("helios_analytics_events").select("event_type,page_path,created_at").gte("created_at",since).order("created_at",{ascending:true}).limit(20000),
    db.from("helios_analytics_events").select("id",{count:"exact",head:true}).eq("event_type","page_view").gte("created_at",since),
    db.from("helios_analytics_events").select("id",{count:"exact",head:true}).eq("event_type","download_click").gte("created_at",since),
    db.from("helios_reports").select("id",{count:"exact",head:true}),
    db.from("helios_reports").select("id",{count:"exact",head:true}).eq("status","new")
  ]);
  if(events.error||views.error||downloads.error||totalReports.error||newReports.error){toast("خواندن آمار کامل نشد: "+[events,views,downloads,totalReports,newReports].map(x=>x.error?.message).filter(Boolean).join(" | "));return}
  const list=events.data||[];
  $("#stat-views").textContent=Number(views.count||0).toLocaleString("fa-IR");
  $("#stat-downloads").textContent=Number(downloads.count||0).toLocaleString("fa-IR");
  $("#stat-reports").textContent=Number(totalReports.count||0).toLocaleString("fa-IR");
  $("#stat-new-reports").textContent=Number(newReports.count||0).toLocaleString("fa-IR");
  const daysData=[];
  const now=new Date();
  for(let i=days-1;i>=0;i--){
    const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-i));
    const key=d.toISOString().slice(0,10);
    daysData.push({key,views:0,downloads:0});
  }
  const map=new Map(daysData.map(d=>[d.key,d]));
  list.forEach(e=>{const d=map.get(String(e.created_at).slice(0,10));if(d){if(e.event_type==="page_view")d.views++;if(e.event_type==="download_click")d.downloads++}});
  const max=Math.max(1,...daysData.flatMap(d=>[d.views,d.downloads]));
  const chart=$("#analytics-chart");chart.replaceChildren();
  daysData.forEach(d=>{
    const col=node("div","chart-day"),bars=node("div","chart-bars");
    const v=node("div","chart-bar");v.style.height=Math.max(2,Math.round(d.views/max*100))+"%";v.title="بازدید: "+d.views;
    const dl=node("div","chart-bar download");dl.style.height=Math.max(2,Math.round(d.downloads/max*100))+"%";dl.title="دانلود: "+d.downloads;
    bars.append(v,dl);col.append(bars,node("label","",new Intl.DateTimeFormat("fa-IR",{day:"numeric",month:"numeric"}).format(new Date(d.key+"T12:00:00"))));chart.append(col);
  });
  const pages=new Map();
  list.filter(e=>e.event_type==="page_view").forEach(e=>pages.set(e.page_path||"/",(pages.get(e.page_path||"/")||0)+1));
  const top=Array.from(pages.entries()).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([p,n])=>[p,n.toLocaleString("fa-IR")]);
  const topEl=$("#top-pages");
  if(top.length)addTable(topEl,["مسیر صفحه","بازدید"],top);else topEl.replaceChildren(node("p","muted","در این بازه بازدیدی ثبت نشده است."));
  markUpdated();
}
$("#analytics-range").addEventListener("change",loadAnalytics);$("#refresh-analytics").addEventListener("click",loadAnalytics);
const statusNames={new:"جدید",seen:"دیده‌شده",in_progress:"در حال بررسی",resolved:"حل‌شده",closed:"بسته‌شده"},categoryNames={bug:"گزارش خطا",feedback:"پیشنهاد",question:"پرسش",other:"سایر"};
async function loadReports(quiet=false){
 if(!db)return;const filter=$("#reports-filter")?.value||"all";let query=db.from("helios_reports").select("*").order("created_at",{ascending:false}).limit(150);if(filter!=="all")query=query.eq("status",filter);
 const [result,count]=await Promise.all([query,db.from("helios_reports").select("id,status")]);
 if(result.error){if(!quiet)toast("خواندن گزارش‌ها ناموفق بود: "+result.error.message);return}
 const items=result.data||[],target=$("#reports-list");target.replaceChildren();
 const fresh=(count.data||[]).filter(x=>x.status==="new").length;$("#new-report-count").textContent=fresh.toLocaleString("fa-IR");show("new-report-count",fresh>0);
 if(!items.length){target.append(node("p","muted","گزارشی برای این فیلتر وجود ندارد."));return}
 for(const item of items){
   const card=node("article","report-card"),head=node("div","report-head"),info=node("div",""),title=node("h3","report-title",item.subject);info.append(title);
   const meta=node("div","report-meta");meta.append(node("span","",categoryNames[item.category]||item.category||"—"),node("span","",dateText(item.created_at)));info.append(meta);head.append(info,node("span","status-label",statusNames[item.status]||item.status));card.append(head,node("p","report-message",item.message||""));
   if(item.contact_email)card.append(node("div","report-contact","راه ارتباطی: "+item.contact_email));
   const controls=node("div","report-controls"),statusField=node("div","field"),noteField=node("div","field");
   statusField.append(node("label","","وضعیت پیگیری"));const select=node("select");Object.entries(statusNames).forEach(([v,l])=>select.add(new Option(l,v)));select.value=item.status;statusField.append(select);
   noteField.append(node("label","","یادداشت داخلی مدیر"));const note=node("input");note.value=item.admin_note||"";note.placeholder="یادداشت داخلی…";noteField.append(note);
   const save=node("button","secondary-button","ذخیره وضعیت");save.type="button";save.addEventListener("click",async()=>{save.disabled=true;const {error}=await db.from("helios_reports").update({status:select.value,admin_note:note.value.trim(),updated_at:new Date().toISOString()}).eq("id",item.id);save.disabled=false;if(error){toast("ذخیره گزارش ناموفق بود: "+error.message);return}logActivity("report_updated","گزارش پیگیری شد: "+item.subject);toast("وضعیت گزارش ذخیره شد.");await loadReports(true)});
   controls.append(statusField,noteField,save);card.append(controls);target.append(card);
 }
}
$("#reports-filter").addEventListener("change",()=>loadReports());$("#refresh-reports").addEventListener("click",()=>loadReports());
async function loadRecentActivity(){
 const target=$("#recent-activity");const {data,error}=await db.from("helios_admin_activity").select("action,summary,created_at").order("created_at",{ascending:false}).limit(6);
 target.replaceChildren();if(error||!data?.length){target.append(node("p","muted","هنوز فعالیتی ثبت نشده است."));return}
 data.forEach(item=>{const row=node("div","activity-row");row.append(node("span","",item.summary||item.action),node("time","",dateText(item.created_at)));target.append(row)})
}
init();
})();