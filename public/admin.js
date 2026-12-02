/* CAD Construction admin dashboard: authenticated with session + CSRF, not browser-local editing. */
(() => {
  'use strict';
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nice=x=>String(x||'').replace(/_/g,' ');
  let api=null,session=null;
  const url='/api/admin/';
  const date=x=>x?new Date(x).toLocaleString():'—';
  const statusSelect=(type,r)=>`<label class="cad-status-control"><span class="sr-only">Status for ${esc(r.name)}</span><select data-status-select="${esc(type)}" data-entry-id="${esc(r.id)}">${['new','in_progress','closed'].map(x=>`<option value="${x}" ${r.status===x?'selected':''}>${nice(x)}</option>`).join('')}</select></label>`;
  const fileLinks=r=>(r.attachments||[]).length?`<div class="cad-file-links">${r.attachments.map(a=>`<a href="/api/admin/attachments/${esc(a.id)}" download>${esc(a.original_name)} (${Math.ceil(a.size/1024)} KB)</a>`).join('')}</div>`:'<small>No files attached</small>';
  const entries=(records,type)=>records.length?records.map(r=>`<details class="cad-admin-entry"><summary><span><strong>${esc(r.name)}</strong><small>${esc(r.email)} · ${date(r.created_at)}</small></span><span class="cad-admin-entry-state">${nice(r.status)}</span></summary><div class="cad-admin-entry-body"><dl>${Object.entries(r).filter(([k])=>!['attachments','status','notification_status','id','created_at'].includes(k)).map(([k,v])=>`<div><dt>${nice(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${fileLinks(r)}<p class="cad-notify-line">Notification: ${esc(r.notification_status||'pending')} ${r.notification_status!=='sent'?`<button type="button" class="cad-retry-email" data-retry-email="${type}" data-id="${esc(r.id)}">Retry email</button>`:''}</p>${statusSelect(type,r)}<button type="button" class="cad-btn" data-save-status="${type}" data-id="${esc(r.id)}">Update status</button></div></details>`).join(''):'<p class="cad-dashboard-empty">No submissions yet.</p>';
  async function loadDashboard(apiFn,adminSession){
    api=apiFn;session=adminSession;
    const target=document.getElementById('cad-admin-dashboard');if(!target)return;
    try{
      const [summary,check,...rest]=await Promise.all([api(url+'overview'),api(url+'preflight'),...(session.role==='administrator'?[api(url+'users')]:[])]);
      if(!target.isConnected)return;
      const users=rest[0]?.users||[];
      target.innerHTML=`<div class="cad-dashboard-head"><div><span class="cad-eyebrow">ADMIN OVERVIEW</span><h2>Website activity</h2><p>Private records are accessible only to signed-in CAD administrators and content editors.</p></div><div class="cad-dashboard-exports"><a href="${url}enquiries.csv" download>Enquiries CSV</a><a href="${url}applications.csv" download>Applications CSV</a><a href="${url}subscribers.csv" download>Subscribers CSV</a></div></div>
        <div class="cad-dashboard-metrics">${[['Enquiries',summary.counts.enquiries],['Applications',summary.counts.applications],['Newsletter',summary.counts.subscribers],['Consented page views',summary.counts.pageViews]].map(([name,n])=>`<div class="cad-dashboard-stat"><strong>${Number(n).toLocaleString()}</strong><span>${name}</span></div>`).join('')}</div>
        <div class="cad-launch-check"><h3>Launch readiness</h3><p>${check.siteLive?'Public launch requested':'Staging mode: excluded from search indexing'} · Email notifications: ${check.emailConnected?'connected':'not configured'} · Newsletter sync: ${check.mailchimpConnected?'connected':'stored locally'}</p>${check.issues.length?`<ul>${check.issues.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p>Content readiness checks passed. Final manual QA and client sign-off are still needed.</p>'}</div>
        <div class="cad-dashboard-sections"><section><h3>Recent project enquiries</h3>${entries(summary.enquiries,'enquiries')}</section><section><h3>Recent career applications</h3>${entries(summary.applications,'applications')}</section></div>
        <div class="cad-admin-end"><section><h3>Newsletter subscribers</h3>${summary.subscribers.length?`<table class="cad-table"><thead><tr><th>Email</th><th>Date</th><th>Status</th></tr></thead><tbody>${summary.subscribers.map(s=>`<tr><td>${esc(s.email)}</td><td>${date(s.created_at)}</td><td>${esc(s.status)}</td></tr>`).join('')}</tbody></table>`:'<p>None yet. Visitors can subscribe using the public footer.</p>'}</section>
        <section><h3>Change your password</h3><form id="cad-change-password" class="cad-dashboard-form"><label>Current password<input type="password" name="current" autocomplete="current-password" required></label><label>New password (12+ characters)<input type="password" name="next" autocomplete="new-password" minlength="12" required></label><button type="submit" class="cad-btn">Update Password ↗</button><p role="status" class="cad-inline-result"></p></form></section></div>
        ${session.role==='administrator'?`<section class="cad-team-accounts"><h3>CMS accounts</h3><div class="cad-account-tags">${users.map(u=>`<span>${esc(u.email)} · ${esc(u.role)}</span>`).join('')}</div><form id="cad-create-user" class="cad-dashboard-form cad-create-user"><label>New team member email<input name="email" type="email" required></label><label>Temporary password (12+ characters)<input name="password" type="password" minlength="12" required></label><label>Permission level<select name="role"><option value="editor">Content editor</option><option value="administrator">Administrator</option></select></label><button type="submit" class="cad-btn">Create Account ↗</button><p class="cad-inline-result" role="status"></p></form></section>`:''}`;
    }catch(e){target.textContent='Could not load the private dashboard: '+e.message;}
  }
  document.addEventListener('click',async event=>{
    const retry=event.target.closest('[data-retry-email]');
    if(retry&&api&&session){retry.disabled=true;retry.textContent='Sending…';try{const r=await api(`${url}${retry.dataset.retryEmail}/${retry.dataset.id}/notify`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});retry.textContent=r.ok?'Sent':'Pending';await loadDashboard(api,session);}catch(e){retry.textContent=e.message;}return;}
    const button=event.target.closest('[data-save-status]');if(!button||!api||!session)return;
    const selector=document.querySelector(`[data-status-select="${button.dataset.saveStatus}"][data-entry-id="${button.dataset.id}"]`);
    if(!selector)return;
    const old=button.textContent;button.disabled=true;button.textContent='Saving…';
    try{await api(`${url}${button.dataset.saveStatus}/${button.dataset.id}/status`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:selector.value})});await loadDashboard(api,session);}catch(e){button.textContent=e.message;setTimeout(()=>{button.textContent=old;button.disabled=false;},4000);}
  });
  document.addEventListener('submit',async event=>{
    const id=event.target.id;if(!['cad-change-password','cad-create-user'].includes(id))return;
    event.preventDefault();const form=event.target,fd=new FormData(form),result=form.querySelector('.cad-inline-result');
    const endpoint=id==='cad-create-user'?'users':'password';
    try{await api(url+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fd))});result.textContent=id==='cad-create-user'?'Account created successfully.':'Password updated.';form.reset();if(id==='cad-create-user')await loadDashboard(api,session);}catch(e){result.textContent=e.message;}
  });
  let gaInstalled=false;
  function enableAnalytics(config){
    const id=config?.analyticsId;if(gaInstalled||!/^G-[A-Z0-9]+$/.test(id||''))return;
    gaInstalled=true;window.dataLayer=window.dataLayer||[];
    const gtag=function(){window.dataLayer.push(arguments);};window.gtag=gtag;
    gtag('js',new Date());gtag('config',id,{anonymize_ip:true});
    const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);document.head.appendChild(s);
  }
  window.CAD_ADMIN={loadDashboard,enableAnalytics};
})();
