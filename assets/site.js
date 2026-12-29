const toggle=document.querySelector('.menu-toggle');
const nav=document.querySelector('.nav');
if(toggle&&nav){toggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));});}
const currentPath=location.pathname.endsWith('/')?location.pathname+'index.html':location.pathname;
document.querySelectorAll('.nav a').forEach(link=>{const target=new URL(link.href,location.href).pathname;if(target===currentPath)link.classList.add('active');});
if('IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target);}}),{threshold:.12});document.querySelectorAll('.reveal').forEach(item=>observer.observe(item));}
else{document.querySelectorAll('.reveal').forEach(item=>item.classList.add('visible'));}
document.querySelectorAll('[data-year]').forEach(item=>item.textContent=new Date().getFullYear());

/* Convert feature and content card groups into accessible horizontal rails. */
document.querySelectorAll('.feature-grid,.cards').forEach((rail,index)=>{
  if(rail.children.length<2)return;
  rail.classList.add('card-rail');
  rail.tabIndex=0;
  rail.setAttribute('role','region');
  rail.setAttribute('aria-label','کارت‌های افقی HELIOS');
  const shell=document.createElement('div');
  shell.className='rail-shell';
  rail.parentNode.insertBefore(shell,rail);
  shell.appendChild(rail);

  const controls=document.createElement('div');
  controls.className='rail-controls';
  controls.setAttribute('aria-label','پیمایش کارت‌ها');

  const previous=document.createElement('button');
  previous.type='button';
  previous.className='rail-arrow';
  previous.textContent='›';
  previous.setAttribute('aria-label','کارت‌های قبلی');

  const next=document.createElement('button');
  next.type='button';
  next.className='rail-arrow';
  next.textContent='‹';
  next.setAttribute('aria-label','کارت‌های بعدی');

  const step=()=>Math.max(260,Math.round(rail.clientWidth*.78));
  previous.addEventListener('click',()=>rail.scrollBy({left:step(),behavior:'smooth'}));
  next.addEventListener('click',()=>rail.scrollBy({left:-step(),behavior:'smooth'}));
  controls.append(previous,next);
  shell.insertBefore(controls,rail);

  const updateControls=()=>{controls.hidden=rail.scrollWidth<=rail.clientWidth+4;};
  requestAnimationFrame(updateControls);
  window.addEventListener('resize',updateControls,{passive:true});
  rail.addEventListener('keydown',event=>{
    if(event.key==='ArrowLeft'){event.preventDefault();rail.scrollBy({left:-step(),behavior:'smooth'});}
    if(event.key==='ArrowRight'){event.preventDefault();rail.scrollBy({left:step(),behavior:'smooth'});}
  });
});
