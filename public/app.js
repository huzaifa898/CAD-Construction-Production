/* CAD Construction production frontend. Requires the included Node/SQLite server. */
(() => {
  'use strict';
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const DEFAULTS = clone(window.CAD_DATA);
  let D = clone(DEFAULTS);
  let adminSession = null, isAdminLoading = false, siteConfig = {};
  const consented = () => { try { return localStorage.getItem('cad-cookie-choice') === 'accept'; } catch (_) { return false; } };
  async function api(url, opts={}) {
    const headers={...(opts.headers||{})};
    if(adminSession?.csrf && opts.method && opts.method !== 'GET') headers['X-CSRF-Token']=adminSession.csrf;
    const r=await fetch(url,{credentials:'same-origin',...opts,headers});
    const result=await r.json().catch(()=>({error:'The server returned an unexpected response.'}));
    if(!r.ok)throw new Error(result.error||`Request failed (${r.status}).`);
    return result;
  }
  async function fetchPublished(){D=await api('/api/content');}
  async function loadAdmin(){
    isAdminLoading=true;
    try {
      const me=await api('/api/admin/me');
      adminSession=me.authenticated?me:null;
      if(adminSession){D=await api('/api/admin/draft');}
    }catch(e){adminSession=null;toast(`Admin connection problem: ${e.message}`);}
    isAdminLoading=false;
  }
  async function enterRoute(){
    if(route().path==='/admin')await loadAdmin();
    else await fetchPublished().catch(e=>toast('Could not refresh published content: '+e.message));
    renderRoute();
    if(route().path==='/admin'&&adminSession)window.CAD_ADMIN?.loadDashboard?.(api,adminSession);
  }
  async function track(name){
    if(!consented())return;
    try{await api('/api/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,path:location.pathname})});}catch(_){}
  }
  const main = document.getElementById('main');
  const footer = document.getElementById('footer');
  const header = document.getElementById('site-header');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ICON = {
    left:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    right:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    up:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>',
    down:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16m-7-7 7 7 7-7"/></svg>',
    instagram:'<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="4" width="12" height="12" rx="3"/><circle cx="10" cy="10" r="3"/><circle cx="14" cy="6" r=".7" fill="currentColor" stroke="none"/></svg>',
    youtube:'<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="5" width="16" height="10" rx="3" fill="currentColor" stroke="none"/><path d="m8 8 5 2-5 3Z" fill="#303030" stroke="none"/></svg>',
    check:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg>',
    share:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 11 6-4M9 14l6 4"/></svg>'
  };
  let heroIndex = 0, heroTimer = 0, heroPaused = reducedMotion.matches;
  let galleryImages = [], galleryIndex = 0, galleryTitle = '';
  let lastProjectTab = 'All', toastTimer = 0, lastDialogButton = null;
  let searchDebounce = 0, selectedRole = 'General application';
  const SECTORS = ['All','Residential','Commercial','Institutional'];
  const empty = (x) => x === null || x === undefined || String(x).trim() === '';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const save = () => true; // Site content is stored server-side through the authenticated CMS.

  function imageURL(key,width=1200) {
    const item = D.images?.[key];
    if (!item) return 'assets/architecture-placeholder.svg';
    if (item.src && (/^(https:\/\/|assets\/|\/assets\/|\/media\/)/i).test(item.src)) return item.src;
    return `https://images.unsplash.com/${encodeURIComponent(item.id || 'photo-1487958449943-2429e8be8625')}?auto=format&fit=crop&w=${Math.min(2600,Math.max(300,width))}&q=82`;
  }
  function image(key,{width=1200,eager=false,alt='',className=''}={}) {
    const entry = D.images?.[key] || {};
    return `<img ${className ? `class="${esc(className)}"` : ''} src="${esc(imageURL(key,width))}" data-cad-image="true" data-fallback="assets/architecture-placeholder.svg" loading="${eager?'eager':'lazy'}" decoding="async" alt="${esc(alt || entry.alt || 'Illustrative architectural photography')}" style="object-position:${esc(/^[a-z0-9% ]{1,40}$/i.test(entry.position||'center')?entry.position:'center')}" ${eager?'fetchpriority="high"':''}>`;
  }
  function projectPhoto(p,width=1200) {
    if (p.imageUrl && /^(https:\/\/|\/media\/)/i.test(p.imageUrl)) return `<img src="${esc(p.imageUrl)}" data-cad-image="true" data-fallback="assets/architecture-placeholder.svg" loading="lazy" decoding="async" alt="${esc(p.verified===true?'Photo of '+p.name:'Illustrative image for '+p.name)}">`;
    return image(p.image,{width});
  }
  function sampleTag(p) { return p?.verified===true?'':'<span class="sample-tag">Illustrative concept · Not a CAD project</span>'; }
  function brand() { return '<span class="cad-inline-brand"><span class="cad-emblem" aria-hidden="true"><i></i><i></i><i></i></span><span>CAD<small>CONSTRUCTION</small></span></span>'; }
  function eyebrow(label) { return `<span class="cad-eyebrow">${esc(label)}</span>`; }
  const safeHref=href=>{const value=String(href||'');return /^\/[a-zA-Z0-9/?#&=%._~-]*$/.test(value)?value:'/';};
  function cta(label,href,secondary=false) { return `<a class="cad-btn${secondary?' cad-btn-ghost':''}" href="${esc(safeHref(href))}">${esc(label)}<span aria-hidden="true">↗</span></a>`; }
  function textLink(label,href) { return `<a class="cad-text-link" href="${esc(safeHref(href))}">${esc(label)} <span aria-hidden="true">↗</span></a>`; }
  function tile(label,key,href,wide=false,meta='') { return `<a href="${esc(safeHref(href))}" class="tile ${wide?'wide':''}">${image(key)}<span class="tile-label"><span>${esc(label)}${meta ? `<small>${esc(meta)}</small>` : ''}</span><span class="tile-arrow" aria-hidden="true">↗</span></span></a>`; }
  function projectTile(p) { return `<a href="/projects/${esc(p.id)}" class="tile">${projectPhoto(p,900)}<span class="tile-label"><span>${esc(p.name)}<small>${esc(p.verified===true?p.location:'Illustrative concept')}</small></span><span class="tile-arrow" aria-hidden="true">↗</span></span></a>`; }
  function quote(text,credit='CAD Construction') { return `<div class="quote-panel"><blockquote>“${esc(text)}”</blockquote><div class="quote-credit">${esc(credit)}</div></div>`; }
  function pageTop(title,intro='',parent='') {
    const bread = `<nav class="cad-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span>${parent ? `<a href="/${esc(parent)}">${esc(parent[0].toUpperCase()+parent.slice(1))}</a><span aria-hidden="true">/</span>` : ''}<span aria-current="page">${esc(title)}</span></nav>`;
    return `<section class="cad-page-top"><div class="container">${bread}${eyebrow(D.tagline)}<h1>${esc(title)}</h1>${intro?`<p>${esc(intro)}</p>`:''}</div></section>`;
  }
  function fullHero(title,key,subtitle='',parent='') { return `<section class="cad-full-hero">${image(key,{eager:true,width:2200})}<div class="cad-full-hero-shade"></div><div class="cad-full-hero-content container"><nav class="cad-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span>${parent?`<a href="/${esc(parent)}">${esc(parent[0].toUpperCase()+parent.slice(1))}</a><span>/</span>`:''}<span>${esc(title)}</span></nav>${eyebrow(D.tagline)}<h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div></section>`; }
  function projectCard(p) {
    return `<a href="/projects/${encodeURIComponent(p.id)}" class="project-card cad-project-card"> <span class="card-image">${projectPhoto(p,850)}</span><span class="project-sector">${esc(p.sector)} · ${esc(p.status || 'Concept')}</span><h3>${esc(p.name)}</h3><span class="project-location">${esc(p.location || 'Location pending')}</span>${sampleTag(p)}</a>`;
  }
  function serviceIcon(icon) {
    const paths = {
      cube:'<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10 9-5m-9 5L3 7m9 5v10"/>',
      hardhat:'<path d="M3 18h18M5 18v-4a7 7 0 0 1 14 0v4M12 7v7M7 18v2h10v-2"/>',
      clipboard:'<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4h6M9 10h6M9 14h6M9 18h4"/>',
      building:'<path d="M3 21V9l9-6 9 6v12H3Zm5 0v-8h8v8M3 11h18M8 8h.1M16 8h.1"/>'
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[icon] || paths.building}</svg>`;
  }
  function stats() { return `<div class="cad-stats">${(D.stats||[]).map(s=>`<div class="cad-stat"><span class="cad-stat-number">${esc(s.number || '—')}</span><strong>${esc(s.label)}</strong><small>${esc(s.note || '')}</small></div>`).join('')}</div>`; }
  function ctaBand(title="Have a project in mind? Let's talk.") { return `<section class="cad-cta-band"><div class="container"><div>${eyebrow('START A CONVERSATION')}<h2>${esc(title)}</h2></div>${cta('Get in Touch','/contact')}</div></section>`; }
  function sectionHeader(label,title,intro='',linkLabel='',linkHref='') { return `<div class="cad-section-title">${eyebrow(label)}<h2>${esc(title)}</h2>${intro?`<p>${esc(intro)}</p>`:''}${linkLabel ? textLink(linkLabel,linkHref) : ''}</div>`; }

  function renderFooter() {
    const links = [['Home','/'],['About','/about'],['Services','/services'],['Projects','/projects'],['Careers','/careers'],['Contact','/contact']];
    footer.innerHTML = `<div class="cad-footer-newsletter" id="footer-newsletter"><div class="footer-newsletter-copy">${eyebrow('STAY CONNECTED')}<h2>Let's build a better tomorrow together.</h2><p>Updates, ideas and highlights from CAD Construction.</p></div><form id="newsletter-form" class="cad-footer-form" novalidate><label for="newsletter-email">Your email address</label><div class="cad-footer-input-row"><input type="email" id="newsletter-email" name="email" placeholder="Email address" autocomplete="email" required><button type="submit" aria-label="Subscribe to newsletter">↗</button></div><label class="cad-newsletter-consent"><input type="checkbox" name="consent" required> I agree to receive CAD Construction updates.</label><p class="cad-form-feedback" id="newsletter-message" role="status"></p></form></div>
      <div class="footer-inner"><div class="footer-top"><a class="wordmark footer-brand cad-wordmark" href="/" aria-label="CAD Construction home">${brand()}</a><div class="footer-socials" aria-label="Social channels">${[['Instagram',ICON.instagram],['LinkedIn','<span class="footer-social-glyph footer-linkedin" aria-hidden="true">in</span>'],['YouTube',ICON.youtube]].map(([name,icon]) => `<button type="button" class="social-link" data-social="${name}" aria-label="${name}: ${D.socials?.[name.toLowerCase()]?'Visit profile':'profile not configured'}">${icon}</button>`).join('')}</div><button type="button" class="back-top" data-back-top>Back To Top ${ICON.up}</button></div>
        <div class="footer-bottom"><nav class="footer-nav" aria-label="Footer navigation">${links.map(([name,href])=>`<a href="${href}">${name}</a>`).join('')}</nav><div class="footer-legal"><a href="/privacy-policy">Privacy Policy</a><span>·</span><a href="/terms-and-conditions">Terms &amp; Conditions</a><span>© ${new Date().getFullYear()} CAD Construction. All Rights Reserved.</span></div></div><div class="cad-footer-services"><span>Our Services</span>${D.services.map(s=>`<a href="/services#${esc(s.id)}">${esc(s.name)}</a>`).join('')}<a class="cad-editor-link" href="/admin" title="Secure content management">Manage website</a></div>${D.projects.some(p=>p.verified!==true)?'<p class="cad-disclaimer">Some portfolio imagery and concepts are illustrative placeholders and are not claims of completed CAD Construction projects.</p>':''}</div>`;
  }

  function renderHome() {
    heroIndex = 0;
    const slides = D.heroSlides || [];
    return `<section class="hero cad-hero" id="hero" aria-label="Featured CAD Construction stories" aria-roledescription="carousel" tabindex="0"><div class="hero-slides">${slides.map((s,i)=>`<div class="hero-slide${i===0?' is-active':''}" data-slide="${i}" aria-hidden="${i!==0}">${image(s.image,{width:2300,eager:i===0})}</div>`).join('')}</div><div class="cad-hero-shade"></div><div class="cad-hero-content container" id="hero-caption">${eyebrow(slides[0]?.eyebrow || D.tagline)}<h1>${esc(slides[0]?.title || D.heroTitle)}</h1><p>${esc(D.heroIntro)}</p><div class="cad-hero-actions">${cta('Explore Our Projects','/projects')}${textLink('About Us','/about')}</div></div><div class="hero-controls" aria-label="Carousel slides">${slides.map((s,i)=>`<button type="button" class="hero-dot${i===0?' is-active':''}" data-slide-to="${i}" aria-label="Show slide ${i+1}: ${esc(s.title)}" aria-pressed="${i===0}"></button>`).join('')}<button id="hero-pause" class="hero-pause" aria-label="${heroPaused?'Play':'Pause'} slideshow">${heroPaused?'▶':'Ⅱ'}</button></div><div class="hero-step"><button class="icon-button" type="button" data-slide-step="-1" aria-label="Previous slide">${ICON.left}</button><button class="icon-button" type="button" data-slide-step="1" aria-label="Next slide">${ICON.right}</button></div><button type="button" class="scroll-cue" data-scroll-target="services-home" aria-label="Scroll to our services">${ICON.down}</button><span class="sr-only" aria-live="polite" id="hero-announcement"></span></section>
    <div class="container home-content cad-home-content">
      <section id="services-home" class="home-section cad-home-section">${sectionHeader('OUR SERVICES','Comprehensive Construction Solutions',D.servicesIntro,'Explore Services','/services')}<div class="cad-services-grid">${D.services.map(s=>`<a class="cad-service-card" href="/services#${esc(s.id)}">${serviceIcon(s.icon)}<h3>${esc(s.name)}</h3><p>${esc(s.oneLine)}</p><span class="service-card-arrow" aria-hidden="true">↗</span></a>`).join('')}</div></section>
      <section class="home-section cad-home-section">${sectionHeader('OUR PROJECTS','Iconic Spaces. Lasting Impact.',D.projectsIntro,'View All Projects','/projects')}<div class="cad-projects-carousel" id="featured-carousel" tabindex="0"><div class="cad-carousel-track">${D.projects.filter(p=>p.featured!==false).slice(0,6).map(p=>`<div class="cad-carousel-item">${projectTile(p)}</div>`).join('')}</div></div><div class="cad-carousel-actions"><span>${D.projects.some(p=>p.verified!==true)?'Illustrative concepts and project examples':'Featured projects'}</span><div><button class="cad-round-arrow" type="button" data-carousel-step="-1" aria-label="Previous projects">${ICON.left}</button><button class="cad-round-arrow" type="button" data-carousel-step="1" aria-label="Next projects">${ICON.right}</button></div></div></section>
      <section class="home-section cad-home-section">${sectionHeader('ABOUT CAD CONSTRUCTION',D.aboutHeading)}<div class="tile-grid">${tile('Our Story','crane','/about',true)}<div class="quote-panel cad-about-panel"><p>${esc(D.aboutIntro)}</p>${stats()}${textLink('Learn More','/about')}</div></div></section>
      <section class="home-section cad-home-section">${sectionHeader('OUR CAPABILITIES','From vision to reality.','A collaborative approach across engineering, construction and design.')}<div class="tile-grid">${tile('Design & Build','garden','/services#design-build',true)}${tile('General Construction','crane','/services#general-construction')}${tile('Project Management','glass','/services#project-management')}${tile('Architecture & Urban Design','museum','/services#architecture-urban-design',true)}${quote('Every project begins with a conversation. Our ambition is to shape buildings and spaces that serve their communities.','CAD Construction vision')}</div></section>
      <section class="home-section cad-home-section"><div class="cad-vision-tile"><div>${eyebrow('OUR VISION')}<h2>${esc(D.vision)}</h2>${textLink('Our Vision','/about#vision')}</div>${image('greenery',{width:1400})}</div></section>
      <section class="home-section cad-home-section">${sectionHeader('JOIN US','People. Possibility. Progress.','Explore a future with CAD Construction, where quality, innovation and integrity matter.')}<div class="tile-grid">${tile('Careers at CAD','office','/careers',true)}${tile('Get in Touch','skyline','/contact')}</div></section>
    </div>`;
  }

  function renderAbout() {
    return `${fullHero('About CAD Construction','crane',D.aboutHeading)}<section class="container cad-article-section cad-story"><div>${eyebrow('OUR STORY')}<h2>${esc(D.aboutHeading)}</h2><p>${esc(D.aboutIntro)}</p><p>We work across residential, commercial and institutional sectors. Our listed capabilities span Design &amp; Build, General Construction, Project Management and Architecture &amp; Urban Design.</p><p>Our focus is thoughtful collaboration, responsible construction and enduring value in the spaces we help shape.</p>${textLink('Explore Our Services','/services')}</div><div class="cad-story-image">${image('crane')}</div></section>
    <section class="cad-value-section container" id="vision">${sectionHeader('WHAT DRIVES US','Our Vision')}<div class="cad-vision-panel"><p>“${esc(D.vision)}”</p><small>CAD Construction</small></div><div class="cad-value-grid"><article>${eyebrow('01')}<h3>Quality</h3><p>An emphasis on thoughtful details, quality-first delivery and lasting performance.</p></article><article>${eyebrow('02')}<h3>Innovation</h3><p>An open approach to new ideas, better processes and design-led solutions.</p></article><article>${eyebrow('03')}<h3>Integrity</h3><p>Clear communication, collaboration and accountability throughout the project journey.</p></article></div></section>
    <section class="container cad-article-section">${sectionHeader('CAD IN NUMBERS','Building trust, with evidence.','Verified company figures will be added after client approval.')}${stats()}</section>${ctaBand()}`;
  }

  function renderServices() {
    return `${pageTop('Services',D.servicesIntro)}<section class="container cad-article-section"><div class="cad-service-intro">${eyebrow('OUR EXPERTISE')}<h2>Comprehensive Construction Solutions</h2><p>${esc(D.servicesIntro)}</p></div>${D.services.map((s,i)=>`<article class="cad-service-row" id="${esc(s.id)}"><div class="cad-service-photo">${image(s.image,{width:1500})}</div><div class="cad-service-copy">${eyebrow(`0${i+1} / ${s.name}`)}<h2>${esc(s.name)}</h2><p>${esc(s.description)}</p><h3>What's included</h3><ul>${(s.includes||[]).map(b=>`<li>${esc(b)}</li>`).join('')}</ul>${textLink('View related projects',`/projects?service=${encodeURIComponent(s.id)}`)}</div></article>`).join('')}</section><section class="container cad-article-section">${sectionHeader('OUR APPROACH','How we work','A proposed five-step process to be confirmed with the CAD team.')}<div class="cad-steps">${['Brief','Design','Plan','Build','Handover'].map((s,i)=>`<div><span>0${i+1}</span><h3>${s}</h3></div>`).join('')}</div></section>${ctaBand()}`;
  }

  function getFilters() {
    return new URLSearchParams(location.search);
  }
  function renderProjects() {
    return `${pageTop('Projects',D.projectsIntro)}<section class="container cad-listing-section">${D.projects.some(p=>p.verified!==true)?'<div class="cad-sample-banner"><strong>Illustrative projects</strong><span>Some entries remain examples and are labelled accordingly. Approved project records can be published through the CMS.</span></div>':''}<div class="cad-filter-row" role="group" aria-label="Filter projects by sector">${SECTORS.map(s=>`<button type="button" class="cad-sector-filter" data-sector="${s}" aria-pressed="false">${s}</button>`).join('')}</div><div class="cad-project-toolbar"><span id="project-count" aria-live="polite"></span><label class="cad-search-inline"><span class="sr-only">Search project name or location</span><input id="project-search" type="search" placeholder="Search projects" aria-label="Search projects"></label></div><div class="cad-project-grid" id="project-grid" tabindex="-1" aria-label="Projects grid"></div><nav id="project-pagination" class="cad-pagination" aria-label="Project pages"></nav></section>${ctaBand()}`;
  }
  function updateProjects({writeUrl=false,focus=false}={}) {
    const grid = document.getElementById('project-grid'); if (!grid) return;
    const params = getFilters();
    const sector = SECTORS.find(x=>x.toLowerCase() === (params.get('sector')||'all').toLowerCase()) || 'All';
    const service = params.get('service') || '';
    const search = document.getElementById('project-search')?.value.trim().toLowerCase() || '';
    const filtered = D.projects.filter(p => (sector === 'All' || p.sector === sector) && (!service || (p.serviceIds||[]).includes(service)) && (!search || `${p.name} ${p.location} ${p.summary}`.toLowerCase().includes(search)));
    const pages = Math.max(1,Math.ceil(filtered.length/9));
    const page = Math.min(pages,Math.max(1,Number.parseInt(params.get('page')||'1',10)||1));
    const current = filtered.slice((page-1)*9,page*9);
    document.querySelectorAll('[data-sector]').forEach(el=>{ const active=el.dataset.sector===sector; el.classList.toggle('is-active',active); el.setAttribute('aria-pressed',String(active)); });
    document.getElementById('project-count').textContent = `${filtered.length} ${filtered.length === 1?'project':'projects'}${service?' · filtered by service':''}`;
    grid.innerHTML = current.length ? current.map(projectCard).join('') : `<div class="cad-empty-state"><h2>No projects in this category yet</h2><p>Try another sector or clear your search.</p><button class="cad-btn" id="show-all-projects" type="button">Show All Projects ↗</button></div>`;
    const pageEl = document.getElementById('project-pagination');
    pageEl.innerHTML = pages===1?'':`${[...Array(pages)].map((_,i)=>`<button type="button" data-project-page="${i+1}" class="${page===i+1?'is-active':''}" aria-label="Page ${i+1}" ${page===i+1?'aria-current="page"':''}>${i+1}</button>`).join('')}`;
    if (writeUrl) history.replaceState(null,'',`/projects${params.toString()?'?'+params.toString():''}`);
    if (focus) grid.focus({preventScroll:true});
  }
  function changeProjectFilter({sector,page,clear=false}={}) {
    const q = clear?new URLSearchParams():getFilters();
    if (sector!==undefined) {if(sector==='All') q.delete('sector');else q.set('sector',sector.toLowerCase());q.delete('page');}
    if (page!==undefined) {if(page===1)q.delete('page');else q.set('page',String(page));}
    history.replaceState(null,'',`/projects${q.toString()?'?'+q.toString():''}`);
    updateProjects({focus:page!==undefined});
  }
  function renderProject(id) {
    const p = D.projects.find(x=>x.id===id);
    if (!p) return render404();
    const related = D.projects.filter(x=>x.id!==p.id&&x.sector===p.sector).slice(0,3);
    return `<section class="cad-project-hero">${projectPhoto(p,2200)}<div class="cad-full-hero-shade"></div><div class="cad-project-hero-content container"><nav class="cad-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/projects">Projects</a><span>/</span><span>${esc(p.name)}</span></nav>${eyebrow(p.sector)}<h1>${esc(p.name)}</h1><p>${esc(p.location)}</p>${sampleTag(p)}</div></section>
      <section class="container cad-facts-strip">${[['Location',p.location],['Sector',p.sector],['Status',p.status],['Year',p.year],['Size',p.size],['Services',(p.serviceIds||[]).map(id=>D.services.find(s=>s.id===id)?.name).filter(Boolean).join(', ')]].filter(([l,v])=>!empty(v)).map(([l,v])=>`<div><small>${esc(l)}</small><strong>${esc(v)}</strong></div>`).join('')}</section>
      <section class="container cad-project-overview"><div>${eyebrow('OVERVIEW')}<h2>${esc(p.summary)}</h2><p>${esc(p.description)}</p>${textLink('All Projects','/projects')}</div><aside><h3>Project at a glance</h3><dl><div><dt>Category</dt><dd>${esc(p.sector)}</dd></div><div><dt>Location</dt><dd>${esc(p.location)}</dd></div><div><dt>Status</dt><dd>${esc(p.status)}</dd></div>${p.verified===true?'':'<div><dt>Project information</dt><dd>Illustrative website content</dd></div>'}</dl></aside></section>
      <section class="container cad-gallery-section">${sectionHeader('PROJECT GALLERY','Explore the details')}<div class="cad-gallery-tabs" role="group" aria-label="Gallery category">${['All','Exterior','Interior','Site progress'].map(t=>`<button class="cad-gallery-filter ${t==='All'?'is-active':''}" type="button" data-gallery-tab="${esc(t)}" data-project="${esc(p.id)}" aria-pressed="${t==='All'}">${esc(t)}</button>`).join('')}</div><div class="cad-gallery-grid" id="project-gallery-grid">${galleryMarkup(p,'All')}</div><div class="cad-project-services">${eyebrow(p.verified===true?'SCOPE DELIVERED':'SERVICES SHOWN · ILLUSTRATIVE')}<div>${(p.serviceIds||[]).map(id=>{ const s=D.services.find(x=>x.id===id);return s?`<a href="/services#${esc(id)}">${esc(s.name)}</a>`:'';}).join('')}</div></div></section>
      ${ctaBand('Planning a similar project?')}
      <section class="container cad-related">${sectionHeader('MORE PROJECTS','Related concepts','','View all Projects','/projects')}<div class="cad-project-grid">${related.map(projectCard).join('')}</div></section>`;
  }
  function galleryMarkup(p,tab) {const pics=(p.gallery||[]).filter(g=>tab==='All'||g.tab===tab); return pics.length ? pics.map(g=>`<button class="cad-gallery-thumb" type="button" data-gallery="${esc(p.id)}" data-image-index="${p.gallery.indexOf(g)}" aria-label="Open image: ${esc(g.caption)}">${image(g.image,{width:1100})}<span>${esc(g.caption)}</span></button>`).join('') : '<p class="cad-empty-gallery">No sample images in this category.</p>'; }

  function renderImpact() {return `${pageTop('Our Impact','Building with care for communities, quality and the future.')}<section class="container cad-article-section"><div class="cad-sample-banner"><strong>Content awaiting approval</strong><span>The requirements document specifies this page as a template. No company impact figures, awards or certifications were supplied, so none are claimed here.</span></div>${sectionHeader('OUR VISION','Responsibility in everything we build.',D.vision)}<div class="tile-grid">${tile('Sustainability','greenery','/about#vision',true)}${tile('Community','library','/about#vision')}${tile('Quality & Safety','crane','/services',true)}${quote('Our ambition is a built environment that enhances lives and helps communities thrive.','Our Vision')}</div><div class="cad-impact-stats">${stats()}</div></section>${ctaBand()}`;}

  function renderCareers() {
    const roles = D.careers || [];
    return `${fullHero('Careers','office','Build your future with CAD Construction.')}<section class="container cad-article-section">${sectionHeader('OUR PEOPLE','Grow with purpose.','We value quality, innovation and integrity. Explore the opportunities to collaborate, learn and contribute.')}
      <div class="cad-value-grid"><article>${eyebrow('01')}<h3>Meaningful work</h3><p>Work on challenges across construction, engineering and design.</p></article><article>${eyebrow('02')}<h3>Collaboration</h3><p>Bring your perspective to a multidisciplinary environment.</p></article><article>${eyebrow('03')}<h3>Professional growth</h3><p>Keep learning, sharing and improving how we work.</p></article></div></section>
      <section class="container cad-article-section" id="open-roles">${sectionHeader('JOIN THE TEAM','Open Roles')}${roles.length?`<div class="cad-jobs">${roles.map((r,i)=>`<details><summary><span><strong>${esc(r.title)}</strong><small>${esc(r.department||'Team')} · ${esc(r.location||'Location to be confirmed')} · ${esc(r.type||'')}</small></span><span aria-hidden="true">+</span></summary><p>${esc(r.description||'Role description to be confirmed.')}</p><button type="button" class="cad-btn" data-apply-role="${esc(r.title)}">Apply ↗</button></details>`).join('')}</div>`:`<div class="cad-empty-jobs"><h3>Current vacancies have not been provided.</h3><p>No current openings are published. You can still send us a general application below.</p></div>`}</section>
      <section class="container cad-form-section" id="application"><div>${eyebrow('CAREERS')}<h2>General Application</h2><p>Share your background and upload your CV securely. Your application will be available to the recruitment team.</p></div><div id="career-form-holder">${careerForm()}</div></section>${ctaBand()}`;
  }
  function careerForm() { return `<form id="career-form" class="cad-form" novalidate><div class="cad-form-row"><label>Full name <span>*</span><input type="text" name="name" autocomplete="name" required maxlength="120" placeholder="Your full name"></label><label>Email address <span>*</span><input type="email" name="email" autocomplete="email" required placeholder="you@example.com"></label></div><div class="cad-form-row"><label>Phone number <span>*</span><input type="tel" name="phone" autocomplete="tel" required placeholder="+92 ..."></label><label>Role of interest <span>*</span><select name="role" id="career-role" required><option value="General application">General application</option>${(D.careers||[]).map(r=>`<option>${esc(r.title)}</option>`).join('')}</select></label></div><label>CV / résumé <span>*</span><input type="file" name="cv" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required><small>PDF, DOC, or DOCX — maximum 5 MB.</small></label><label>LinkedIn profile <small>(optional)</small><input type="url" name="linkedin" placeholder="https://linkedin.com/in/..." ></label><label>Cover note <small>(optional)</small><textarea name="note" maxlength="1500" rows="5" placeholder="Tell us about your interest"></textarea></label><label class="cad-checkbox-label"><input type="checkbox" name="consent" required> <span>I agree to the processing of my application information as described in the <a href="/privacy-policy">Privacy Policy</a>. <b>*</b></span></label><p class="cad-error-summary" role="alert" hidden></p><input type="text" name="website" class="cad-honeypot" tabindex="-1" autocomplete="off" aria-hidden="true"><button type="submit" class="cad-btn">Send Application ↗</button><p class="cad-form-hint">Your information is transferred securely to the CAD Construction team.</p></form>`; }

  function renderContact() {
    const c=D.contact||{};
    const hasOffice = !!(c.address||c.phone||c.email||c.hours);
    return `${pageTop('Contact',"Let's build a better tomorrow together.")}<section class="container cad-contact-shell"><div><div>${eyebrow('START A CONVERSATION')}<h2>Tell us about your project.</h2><p>Whether you are planning a residential, commercial or institutional project, we would like to understand your brief.</p></div><div id="contact-form-holder">${contactForm()}</div></div><aside class="cad-contact-aside">${eyebrow('GET IN TOUCH')}<h2>Our Office</h2>${hasOffice?`<div class="cad-office-facts">${c.address?`<p><strong>Address</strong>${esc(c.address)}</p>`:''}${c.phone?`<p><strong>Phone</strong><a href="tel:${esc(c.phone.replace(/[^+\d]/g,''))}">${esc(c.phone)}</a></p>`:''}${c.email?`<p><strong>Email</strong><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p>`:''}${c.hours?`<p><strong>Hours</strong>${esc(c.hours)}</p>`:''}${c.address?`<a class="cad-text-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}" rel="noopener noreferrer" target="_blank">Directions ↗</a>`:''}</div>`:`<p>Verified address, phone number, email and office hours have not yet been supplied. Add these through the content editor before publishing.</p>`}<div class="cad-next-steps">${eyebrow('WHAT HAPPENS NEXT')}${['We reply','We discuss your brief','You receive a proposal'].map((s,i)=>`<div><span>0${i+1}</span><strong>${s}</strong></div>`).join('')}<small>Proposed process — response timelines are subject to confirmation.</small></div></aside></section>`;
  }
  function contactForm() { return `<form id="contact-form" class="cad-form" novalidate><div class="cad-form-row"><label>Full name <span>*</span><input type="text" name="name" required maxlength="120" autocomplete="name" placeholder="Your full name"></label><label>Email address <span>*</span><input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label></div><div class="cad-form-row"><label>Phone number <small>(optional)</small><input type="tel" name="phone" autocomplete="tel" placeholder="+92 ..."></label><label>Company / organisation <small>(optional)</small><input type="text" name="company" maxlength="180" autocomplete="organization"></label></div><fieldset class="cad-choice-field"><legend>Project type <span>*</span></legend><div class="cad-choices">${['Residential','Commercial','Institutional','Other'].map((s,i)=>`<label><input type="radio" name="projectType" value="${s}" ${i===0?'required':''}><span>${s}</span></label>`).join('')}</div></fieldset><div class="cad-form-row"><label>Requirement <span>*</span><select name="requirement" required><option value="">Select a service</option>${D.services.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join('')}<option value="Not sure yet">Not sure yet</option></select></label><label>Project location <small>(optional)</small><input type="text" name="location" maxlength="180" placeholder="City, area"></label></div><label>Tell us about your project <span>*</span><textarea name="message" id="enquiry-message" required maxlength="1500" rows="6" placeholder="Your project requirements..."></textarea><small><span id="message-count">0</span> / 1500 characters</small></label><label>Attachments <small>(optional)</small><input type="file" id="contact-attachments" name="attachments" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple><small>PDF, JPG, or PNG. Up to 3 files, maximum 10 MB each.</small></label><label class="cad-checkbox-label"><input type="checkbox" name="consent" required><span>I agree to the processing of my enquiry as described in the <a href="/privacy-policy">Privacy Policy</a>. <b>*</b></span></label><p class="cad-error-summary" role="alert" hidden></p><input type="text" name="website" class="cad-honeypot" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="cad-btn" type="submit">Send Enquiry ↗</button><p class="cad-form-hint">Your enquiry is stored securely and can be reviewed by the CAD Construction team.</p></form>`; }

  function renderLegal(type){
    const privacy=type==='privacy-policy',title=privacy?'Privacy Policy':'Terms & Conditions';
    const body=privacy?D.privacyPolicyText:D.termsConditionsText;
    if(body && body.trim())return `${pageTop(title,'CAD Construction legal information')}<section class="container cad-legal-page"><article class="cad-legal-body">${body.split(/\n\s*\n/).map(p=>`<p>${esc(p)}</p>`).join('')}</article></section>`;
    return `${pageTop(title,'Legal information is being finalized.')}<section class="container cad-legal-page"><h2>Legal text pending approval</h2><p>The company must supply and approve the final ${esc(title)}. This website is in pre-launch mode.</p>${textLink('Contact','/contact')}</section>`;
  }
  function render404() { return `<section class="cad-error-page"><div>${eyebrow('404')}<h1>Page not found.</h1><p>The page you're looking for doesn't exist in this preview.</p>${cta('Back to Home','/')}${textLink('Explore Projects','/projects')}${textLink('Contact Us','/contact')}</div></section>`; }

  function renderAdmin() {
    if(isAdminLoading)return `${pageTop('Website Management','Checking access...')}`;
    if(!adminSession)return `${pageTop('Secure Admin Login','Sign in to manage content, enquiries and job applications.')}<section class="container cad-admin-login"><form id="admin-login-form" class="cad-form"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><p class="cad-error-summary" role="alert" hidden></p><button type="submit" class="cad-btn">Sign In ↗</button></form><p>Access is restricted to authorized CAD Construction team members.</p></section>`;
    return `${pageTop('Website Management','Secure content dashboard, enquiries, applications and draft publishing.')}<section class="container cad-admin-section"><div class="cad-admin-session"><strong>Signed in as ${esc(adminSession.email)} (${esc(adminSession.role)})</strong><button type="button" class="cad-btn cad-btn-ghost" data-admin-logout>Sign out</button></div><div id="cad-admin-dashboard" class="cad-admin-dashboard">Loading submissions and launch checklist…</div><div class="cad-sample-banner"><strong>Draft content editor</strong><span>Save to the server, then click Publish to make your changes visible to every visitor. Company information and photography must be verified before public launch.</span></div>
      <div class="cad-admin-actions"><button class="cad-btn" type="button" data-save-content>Save Changes</button><button class="cad-btn cad-btn-ghost" type="button" data-export-content>Export JSON</button><button class="cad-btn" type="button" data-publish-content>Publish Changes ↗</button><label class="cad-import-btn">Import JSON <input type="file" id="import-content" accept=".json,application/json" hidden></label><button type="button" class="cad-btn cad-btn-ghost" data-discard-draft>Reload Saved Draft</button></div>
      <form id="content-editor" class="cad-admin-form"><section>${eyebrow('BRAND & HOMEPAGE')}<h2>Page copy</h2>${[['tagline','Tagline'],['heroTitle','Hero heading'],['heroIntro','Hero introduction'],['servicesIntro','Services introduction'],['projectsIntro','Projects introduction'],['aboutHeading','About heading'],['aboutIntro','About introduction'],['vision','Vision statement']].map(([key,label])=>`<label>${label}<textarea name="${key}" rows="2">${esc(D[key])}</textarea></label>`).join('')}</section>
        <section>${eyebrow('SEO & META')}<h2>Search titles and descriptions</h2><p>Optional overrides keyed by a public URL path. Leave empty to use automatic titles.</p><label>SEO fields (JSON)<textarea name="seo_json" rows="8">${esc(JSON.stringify(D.seo||{},null,2))}</textarea></label></section>
        <section>${eyebrow('COMPANY FACTS')}<h2>Verified statistics</h2>${D.stats.map((s,i)=>`<div class="cad-admin-grid"><label>Stat ${i+1} number <input name="stat_${i}_number" value="${esc(s.number)}" placeholder="Leave blank until verified"></label><label>Stat ${i+1} label <input name="stat_${i}_label" value="${esc(s.label)}"></label><label>Note <input name="stat_${i}_note" value="${esc(s.note)}"></label></div>`).join('')}</section>
        <section>${eyebrow('CONTACT & SOCIAL')}<h2>Public contact details</h2>${[['address','Office address'],['phone','Phone'],['email','Contact email'],['hours','Opening hours']].map(([key,label])=>`<label>${label}<input name="contact_${key}" value="${esc(D.contact?.[key])}" placeholder="Pending verification"></label>`).join('')}${['linkedin','instagram','youtube'].map(key=>`<label>${key[0].toUpperCase()+key.slice(1)} profile URL<input name="social_${key}" type="url" value="${esc(D.socials?.[key])}" placeholder="https://..."></label>`).join('')}</section>
        <section>${eyebrow('SERVICES')}<h2>Service descriptions</h2>${D.services.map((s,i)=>`<details class="cad-admin-details"><summary>${esc(s.name)}</summary><label>Title<input name="service_${i}_name" value="${esc(s.name)}"></label><label>Short sentence<textarea name="service_${i}_oneLine" rows="2">${esc(s.oneLine)}</textarea></label><label>Description<textarea name="service_${i}_description" rows="3">${esc(s.description)}</textarea></label><label>Included services (JSON array)<textarea name="service_${i}_includes" rows="6">${esc(JSON.stringify(s.includes||[],null,2))}</textarea></label></details>`).join('')}</section>
        <section>${eyebrow('PROJECT PORTFOLIO')}<h2>Projects</h2><p>Only mark a project verified when its facts and photography have been approved for publication.</p>${D.projects.map((p,i)=>`<details class="cad-admin-details"><summary>${esc(p.name)}</summary><label>Name<input name="project_${i}_name" value="${esc(p.name)}"></label><label>Location<input name="project_${i}_location" value="${esc(p.location)}"></label><label>Sector<select name="project_${i}_sector">${SECTORS.slice(1).map(s=>`<option ${p.sector===s?'selected':''}>${s}</option>`).join('')}</select></label><label>Status<input name="project_${i}_status" value="${esc(p.status)}"></label><label class="cad-admin-check"><input type="checkbox" name="project_${i}_verified" ${p.verified===true?'checked':''}> Verified CAD Construction project, approved to show publicly</label><label>Year <input name="project_${i}_year" value="${esc(p.year||'')}"></label><label>Size <input name="project_${i}_size" value="${esc(p.size||'')}"></label><label class="cad-admin-check"><input type="checkbox" name="project_${i}_featured" ${p.featured!==false?'checked':''}> Featured on the homepage</label><label>Service IDs (comma-separated)<input name="project_${i}_serviceIds" value="${esc((p.serviceIds||[]).join(', '))}"></label><label>Gallery entries (JSON)<textarea name="project_${i}_gallery" rows="8">${esc(JSON.stringify(p.gallery||[],null,2))}</textarea></label><label>Summary<textarea name="project_${i}_summary" rows="2">${esc(p.summary)}</textarea></label><label>Description<textarea name="project_${i}_description" rows="4">${esc(p.description)}</textarea></label><label>Project photo URL (optional override)<input name="project_${i}_imageUrl" value="${esc(p.imageUrl || '')}" placeholder="https://... or /media/..." id="project-image-${i}"></label><label>Upload approved project photo<input type="file" accept=".jpg,.jpeg,.png,.webp" data-upload-project="${i}"></label><button class="cad-btn cad-btn-ghost" type="button" data-delete-project="${i}">Delete this project</button></details>`).join('')}</section>
        <section>${eyebrow('VISUALS')}<h2>Hero slides</h2>${D.heroSlides.map((slide,i)=>`<details class="cad-admin-details"><summary>Slide ${i+1} — ${esc(slide.title)}</summary><label>Eyebrow<input name="slide_${i}_eyebrow" value="${esc(slide.eyebrow)}"></label><label>Heading<input name="slide_${i}_title" value="${esc(slide.title)}"></label><label>Subtitle<textarea name="slide_${i}_subtitle" rows="2">${esc(slide.subtitle||'')}</textarea></label><label>Photo key<input name="slide_${i}_image" value="${esc(slide.image)}"></label></details>`).join('')}</section>
        <section>${eyebrow('PHOTO LIBRARY')}<h2>Image sources and alt text</h2><p>Use local sample paths or your own HTTPS photo URLs. Replace every illustrative photo before public launch.</p>${Object.entries(D.images).map(([key,item])=>`<details class="cad-admin-details"><summary>${esc(key)}</summary><label>Image URL or local path<input name="image_${key}_src" value="${esc(item.src||'')}" placeholder="assets/example.webp or https://..." id="image-src-${key}"></label><label>Upload approved photo<input type="file" accept=".jpg,.jpeg,.png,.webp" data-upload-img="${key}"></label><label>Accessible image description<textarea name="image_${key}_alt" rows="2">${esc(item.alt||'')}</textarea></label></details>`).join('')}</section>
        <section>${eyebrow('CAREER OPENINGS')}<h2>Roles as JSON</h2><p>Enter an array of objects with title, department, location, type and description. Leave an empty array if vacancies are not verified.</p><label>Current roles<textarea name="career_roles_json" rows="9">${esc(JSON.stringify(D.careers||[],null,2))}</textarea></label></section>
        <section>${eyebrow('LEGAL CONTENT')}<h2>Approved legal pages</h2><p>Do not publish generic legal wording as final. Obtain professional approval before live launch.</p><label>Privacy Policy<textarea name="privacyPolicyText" rows="10">${esc(D.privacyPolicyText||'')}</textarea></label><label>Terms & Conditions<textarea name="termsConditionsText" rows="10">${esc(D.termsConditionsText||'')}</textarea></label></section>
        <section>${eyebrow('PORTFOLIO MANAGEMENT')}<h2>Project records</h2><p>You may add a new sample entry. Each new project remains illustrative until approved and replaced.</p><button type="button" class="cad-btn cad-btn-ghost" data-add-project>Add sample project +</button></section>
        <p class="cad-form-feedback" id="editor-status" role="status"></p></form><div class="cad-admin-actions"><button class="cad-btn" type="button" data-save-content>Save Changes</button><button class="cad-btn cad-btn-ghost" type="button" data-export-content>Export JSON</button><button class="cad-btn" type="button" data-publish-content>Publish Changes ↗</button></div></section>`;
  }
  async function saveEditor() {
    const form=document.getElementById('content-editor'); if(!form) return false;
    const vals=new FormData(form);
    for(const k of ['tagline','heroTitle','heroIntro','servicesIntro','projectsIntro','aboutHeading','aboutIntro','vision']) D[k]=String(vals.get(k)||'');
    D.stats.forEach((s,i)=>{s.number=String(vals.get(`stat_${i}_number`)||'');s.label=String(vals.get(`stat_${i}_label`)||'');s.note=String(vals.get(`stat_${i}_note`)||'');});
    for(const key of ['address','phone','email','hours'])D.contact[key]=String(vals.get('contact_'+key)||'');
    for(const key of ['linkedin','instagram','youtube'])D.socials[key]=String(vals.get('social_'+key)||'');
    try {
      D.seo=JSON.parse(String(vals.get('seo_json')||'{}'));
      if(!D.seo||Array.isArray(D.seo)||typeof D.seo!=='object')throw new Error('SEO fields must be a JSON object.');
    }catch(e){toast('Invalid SEO JSON.');return false;}
    try{D.services.forEach((s,i)=>{for(const k of ['name','oneLine','description'])s[k]=String(vals.get(`service_${i}_${k}`)||'');
      const arr=JSON.parse(String(vals.get(`service_${i}_includes`)||'[]'));if(!Array.isArray(arr))throw Error();s.includes=arr;
    });}catch(_){toast('Included-services JSON must be an array of text items.');return false;}
    try {
      D.projects.forEach((p,i)=>{
        for(const k of ['name','location','sector','status','summary','description','year','size'])p[k]=String(vals.get(`project_${i}_${k}`)||'');
        p.imageUrl=String(vals.get(`project_${i}_imageUrl`)||'');p.verified=vals.get(`project_${i}_verified`)==='on';p.featured=vals.get(`project_${i}_featured`)==='on';
        p.serviceIds=String(vals.get(`project_${i}_serviceIds`)||'').split(',').map(x=>x.trim()).filter(Boolean);
        p.gallery=JSON.parse(String(vals.get(`project_${i}_gallery`)||'[]'));
        if(!Array.isArray(p.gallery))throw new Error('Gallery entries must be an array');
      });
    }catch(e){toast('Gallery JSON is invalid: '+e.message);return false;}
    D.heroSlides.forEach((slide,i)=>{for(const k of ['eyebrow','title','subtitle','image'])slide[k]=String(vals.get(`slide_${i}_${k}`)||'');});
    for(const [key,item] of Object.entries(D.images)){item.src=String(vals.get(`image_${key}_src`)||'');item.alt=String(vals.get(`image_${key}_alt`)||'');}
    try {const jobs=JSON.parse(String(vals.get('career_roles_json')||'[]'));if(!Array.isArray(jobs))throw new Error('array required');D.careers=jobs;} catch(_){const status=document.getElementById('editor-status');status.textContent='Career roles JSON is invalid. Check its syntax and try saving again.';status.scrollIntoView({block:'center'});return false;}
    D.privacyPolicyText=String(vals.get('privacyPolicyText')||'');D.termsConditionsText=String(vals.get('termsConditionsText')||'');
    if(D.heroSlides[0]) {D.heroSlides[0].title=D.heroTitle;D.heroSlides[0].eyebrow=D.tagline;}
    try{
      const result=await api('/api/admin/draft',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(D)});
      const status=document.getElementById('editor-status');if(status)status.textContent=result.message;
      toast('Draft saved securely. Publish to update the public website.');return true;
    }catch(e){toast('Save failed: '+e.message);return false;}
  }
  function download(name,text,mime='application/json') {const blob=new Blob([text],{type:mime+';charset=utf-8'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);}

  function route(){
    const u=new URL(location.href);
    return {path:u.pathname.replace(/\/$/,'')||'/',query:u.searchParams,anchor:decodeURIComponent(u.hash.slice(1))};
  }
  function renderRoute() {
    stopHeroTimer(); closeAllDialogs();
    const {path,anchor}=route();
    let page='Home';
    if(path==='/')main.innerHTML=renderHome();
    else if(path==='/about'){page='About';main.innerHTML=renderAbout();}
    else if(path==='/services'){page='Services';main.innerHTML=renderServices();}
    else if(path==='/projects'){page='Projects';main.innerHTML=renderProjects();}
    else if(path.startsWith('/projects/')){page='Project';main.innerHTML=renderProject(decodeURIComponent(path.slice('/projects/'.length)));}
    else if(path==='/our-impact'){page='Our Impact';main.innerHTML=renderImpact();}
    else if(path==='/careers'){page='Careers';main.innerHTML=renderCareers();}
    else if(path==='/contact'){page='Contact';main.innerHTML=renderContact();}
    else if(path==='/privacy-policy'||path==='/terms-and-conditions'){page=path==='/privacy-policy'?'Privacy Policy':'Terms & Conditions';main.innerHTML=renderLegal(path.slice(1));}
    else if(path==='/admin'){page='Website Management';main.innerHTML=renderAdmin();}
    else {page='Page not found';main.innerHTML=render404();}
    renderFooter();
    document.title=`${page} | CAD Construction`;
    updateHeader();
    for(const a of document.querySelectorAll('.reference-menu-links a,.footer-nav a')){const href=a.getAttribute('href')?.split('#')[0];if(href===path)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
    if(path==='/projects')updateProjects();
    if(path==='/')startHeroTimer();
    if(path!=='/admin')track('page_view');
    setTimeout(()=>{if(anchor){const el=document.getElementById(anchor);if(el)el.scrollIntoView({behavior:'instant',block:'start'});}else window.scrollTo({top:0,behavior:'instant'});},0);
    const desc=(path==='/')?D.heroIntro:(path==='/services'?D.servicesIntro:path==='/projects'?D.projectsIntro:`CAD Construction — ${page}`);
    document.querySelector('meta[name="description"]')?.setAttribute('content',desc);
  }
  function updateHeader() {const isHero=['/','/about','/careers'].includes(route().path)||route().path.startsWith('/projects/'); header.classList.toggle('at-top',isHero && scrollY<42);header.classList.toggle('is-scrolled',scrollY>=42);}
  function stopHeroTimer(){if(heroTimer)clearInterval(heroTimer);heroTimer=0;}
  function startHeroTimer(){stopHeroTimer();if(!heroPaused&&!document.hidden&&route().path==='/'&&D.heroSlides?.length>1)heroTimer=setInterval(()=>goToSlide(heroIndex+1,false),7000);}
  function goToSlide(n,manual=true){const slides=D.heroSlides||[];if(!slides.length)return;heroIndex=(n+slides.length)%slides.length;document.querySelectorAll('.hero-slide').forEach((el,i)=>{el.classList.toggle('is-active',i===heroIndex);el.setAttribute('aria-hidden',String(i!==heroIndex));});document.querySelectorAll('.hero-dot').forEach((el,i)=>{el.classList.toggle('is-active',i===heroIndex);el.setAttribute('aria-pressed',String(i===heroIndex));});const s=slides[heroIndex];const caption=document.getElementById('hero-caption');if(caption)caption.innerHTML=`${eyebrow(s.eyebrow)}<h1>${esc(s.title)}</h1><p>${esc(s.subtitle||D.heroIntro)}</p><div class="cad-hero-actions">${cta('Explore Our Projects',s.href||'/projects')}${textLink('About Us','/about')}</div>`;const announce=document.getElementById('hero-announcement');if(announce)announce.textContent=`Slide ${heroIndex+1} of ${slides.length}: ${s.title}`;if(manual)startHeroTimer();}

  function openDialog(id){const el=document.getElementById(id);if(!el)return;closeAllDialogs();lastDialogButton=document.activeElement;el.showModal();document.body.classList.add('dialog-open');if(id==='search-dialog'){document.getElementById('site-search').value='';renderSearch('');setTimeout(()=>document.getElementById('site-search')?.focus(),20);}if(id==='menu-dialog')setTimeout(()=>el.querySelector('[data-close]')?.focus(),20);header.querySelectorAll('[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded',String((id==='menu-dialog'&&b.id==='menu-toggle')||(id==='search-dialog'&&b.id==='search-toggle'))));}
  function closeAllDialogs(){document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.body.classList.remove('dialog-open');header.querySelectorAll('[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded','false'));}
  document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('close',()=>{document.body.classList.remove('dialog-open');header.querySelectorAll('[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded','false'));if(lastDialogButton?.isConnected)lastDialogButton.focus({preventScroll:true});});});
  function renderSearch(term){const content=[{title:'About CAD Construction',type:'Page',href:'/about',image:'crane',text:D.aboutIntro},{title:'Services',type:'Page',href:'/services',image:'glass',text:D.servicesIntro},{title:'Careers',type:'Page',href:'/careers',image:'office',text:'Careers join application'},{title:'Contact',type:'Page',href:'/contact',image:'hero',text:'Contact enquiries construction'} ,...D.services.map(s=>({title:s.name,type:'Service',href:`/services#${s.id}`,image:s.image,text:s.description})),...D.projects.map(p=>({title:p.name,type:'Illustrative project',href:`/projects/${p.id}`,image:p.image,text:`${p.location} ${p.sector} ${p.summary}`}))];const q=term.toLowerCase().trim();const matches=q?content.filter(c=>`${c.title} ${c.type} ${c.text}`.toLowerCase().includes(q)).slice(0,20):content.slice(0,6);const el=document.getElementById('search-results');const summary=document.getElementById('search-summary');summary.textContent=q?`${matches.length} displayed matches for “${term.trim()}”`:'Popular pages and services';el.innerHTML=matches.length?matches.map(r=>`<a class="search-result" href="${r.href}">${image(r.image,{width:450})}<div><small>${esc(r.type)}</small><h3>${esc(r.title)}</h3></div></a>`).join(''):'<div class="cad-empty-state">No matching pages or projects.</div>';}
  function openGallery(id,i){const p=D.projects.find(p=>p.id===id);if(!p)return;galleryImages=p.gallery||[];galleryIndex=i;galleryTitle=p.name;drawGallery();openDialog('gallery-dialog');}
  function drawGallery(){if(!galleryImages.length)return;galleryIndex=(galleryIndex+galleryImages.length)%galleryImages.length;const g=galleryImages[galleryIndex];document.getElementById('lightbox-figure').innerHTML=image(g.image,{eager:true,width:2200})+`<figcaption>${esc(g.caption)}</figcaption>`;document.getElementById('gallery-title').textContent=`${galleryTitle} photo gallery`;document.getElementById('gallery-counter').textContent=`${galleryIndex+1} of ${galleryImages.length}`;}
  function toast(msg){clearTimeout(toastTimer);const el=document.getElementById('toast');el.textContent=msg;el.classList.add('visible');toastTimer=setTimeout(()=>el.classList.remove('visible'),4300);}
  function updateCookieNotice(){const el=document.getElementById('cookie-banner');try{if(localStorage.getItem('cad-cookie-choice')!==null){el.hidden=true;return;}}catch(_){}el.innerHTML=`<p>We use essential cookies for admin security and optional analytics only with your permission. <a href="/privacy-policy">Privacy notice</a></p><div><button type="button" data-cookie="decline">Decline</button><button type="button" data-cookie="accept">Accept</button></div>`;el.hidden=false;}
  function checkFields(form){const errors=[];for(const field of [...form.elements]){if(field instanceof HTMLElement && field.willValidate && !field.checkValidity()){field.setAttribute('aria-invalid','true');const label=field.closest('label')?.textContent?.split('*')[0].trim()||field.name||'Required field';errors.push({el:field,msg:`${label}: ${field.validity.valueMissing?'required':field.validationMessage}`});}else if(field instanceof HTMLElement && field.removeAttribute)field.removeAttribute('aria-invalid');}const error= form.querySelector('.cad-error-summary');if(errors.length){error.hidden=false;error.textContent=`Please check ${errors.length} highlighted field${errors.length===1?'':'s'} before continuing.`;errors[0].el.focus();return false;}error.hidden=true;return true;}
  function validateUploads(form,type){const input=form.querySelector('input[type=file]');if(!input)return true;const files=[...input.files];if(type==='career'){
      if(!files.length)return false;
      if(files[0].size>5*1024*1024||!/\.(pdf|doc|docx)$/i.test(files[0].name)){toast('CV must be PDF, DOC or DOCX and no larger than 5 MB.');input.focus();input.setAttribute('aria-invalid','true');return false;}
    } else if(files.length>3||files.some(f=>f.size>10*1024*1024||!/\.(pdf|png|jpe?g)$/i.test(f.name))){toast('Add up to 3 PDF, JPG or PNG files, no more than 10 MB each.');input.focus();input.setAttribute('aria-invalid','true');return false;}return true;}
  async function submitForm(form,type){
    if(!checkFields(form)||!validateUploads(form,type))return;
    const submit=form.querySelector('[type=submit]');
    submit.disabled=true;const label=submit.textContent;submit.textContent='Sending…';
    const payload=new FormData(form);payload.set('consent',form.elements.consent.checked?'yes':'no');
    try{
      const response=await api(type==='contact'?'/api/contact':'/api/careers',{method:'POST',body:payload});
      const holder=document.getElementById(type==='contact'?'contact-form-holder':'career-form-holder');
      holder.innerHTML=`<div class="cad-form-success" role="status" tabindex="-1">${ICON.check}<h2>${type==='contact'?'Enquiry received.':'Application received.'}</h2><p>${esc(response.message)}</p><p>Reference: <strong>${esc(response.id||'Submitted')}</strong>. Thank you for contacting CAD Construction.</p>${cta('Return Home','/')}</div>`;
      holder.querySelector('.cad-form-success')?.focus();track(type==='contact'?'contact_submit':'career_submit');
    }catch(e){
      const el=form.querySelector('.cad-error-summary');el.hidden=false;el.textContent=e.message;
      el.scrollIntoView({block:'center',behavior:'smooth'});submit.disabled=false;submit.textContent=label;
    }
  }
  async function subscribe(form){
    const email=form.querySelector('input[type=email]'),message=document.getElementById('newsletter-message');
    if(!email.checkValidity()||!form.elements.consent.checked){message.textContent='Please enter a valid email and confirm your consent.';email.focus();return;}
    const btn=form.querySelector('[type=submit]');btn.disabled=true;
    try{
      const r=await api('/api/newsletter',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.value,consent:true})});
      message.textContent=r.message;message.classList.add('cad-positive');form.reset();track('newsletter_submit');
    }catch(e){message.textContent=e.message;}finally{btn.disabled=false;}
  }
  async function publishEditor(){
    if(!await saveEditor())return;
    try{
      const result=await api('/api/admin/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      toast('Published to the website database.');
      if(result.launchIssues?.length)toast('Published as staging. Launch checklist still has open items.');
      window.CAD_ADMIN?.loadDashboard?.(api,adminSession);
    }catch(e){toast('Publish failed: '+e.message);}
  }

  document.addEventListener('click',async e=>{
    const t=e.target.closest('a,button');if(!t)return;
    if(t.classList.contains('skip-link')){e.preventDefault();main.focus();return;}
    if(t.id==='menu-toggle')openDialog('menu-dialog');
    if(t.id==='search-toggle'||t.hasAttribute('data-menu-search'))openDialog('search-dialog');
    if(t.dataset.close){document.getElementById(t.dataset.close)?.close();}
    if(t.hasAttribute('data-menu-subscribe')){closeAllDialogs();const el=document.getElementById('newsletter-email');if(el){el.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'center'});el.focus({preventScroll:true});}}
    if(t.hasAttribute('data-back-top'))window.scrollTo({top:0,behavior:reducedMotion.matches?'instant':'smooth'});
    if(t.hasAttribute('data-scroll-target'))document.getElementById(t.dataset.scrollTarget)?.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth'});
    if(t.hasAttribute('data-slide-to'))goToSlide(Number(t.dataset.slideTo));
    if(t.hasAttribute('data-slide-step'))goToSlide(heroIndex+Number(t.dataset.slideStep));
    if(t.id==='hero-pause'){heroPaused=!heroPaused;t.textContent=heroPaused?'▶':'Ⅱ';t.setAttribute('aria-label',`${heroPaused?'Play':'Pause'} slideshow`);startHeroTimer();}
    if(t.hasAttribute('data-carousel-step')){const viewport=document.getElementById('featured-carousel');if(viewport)viewport.scrollBy({left:Number(t.dataset.carouselStep)*(viewport.querySelector('.cad-carousel-item')?.clientWidth||350),behavior:reducedMotion.matches?'instant':'smooth'});}
    if(t.hasAttribute('data-sector'))changeProjectFilter({sector:t.dataset.sector});
    if(t.hasAttribute('data-project-page')){changeProjectFilter({page:Number(t.dataset.projectPage)});document.getElementById('project-grid')?.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'start'});}
    if(t.id==='show-all-projects'){document.getElementById('project-search').value='';changeProjectFilter({clear:true});}
    if(t.hasAttribute('data-gallery-tab')){const p=D.projects.find(p=>p.id===t.dataset.project);if(p){document.querySelectorAll('.cad-gallery-filter').forEach(b=>{const on=b===t;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',String(on));});document.getElementById('project-gallery-grid').innerHTML=galleryMarkup(p,t.dataset.galleryTab);}}
    if(t.hasAttribute('data-gallery'))openGallery(t.dataset.gallery,Number(t.dataset.imageIndex));
    if(t.hasAttribute('data-gallery-step')){galleryIndex+=Number(t.dataset.galleryStep);drawGallery();}
    if(t.hasAttribute('data-social')){const url=D.socials?.[t.dataset.social.toLowerCase()];if(url&&/^https:\/\//i.test(url))window.open(url,'_blank','noopener,noreferrer');else toast(`${t.dataset.social} profile URL has not been configured.`);}
    if(t.hasAttribute('data-apply-role')){selectedRole=t.dataset.applyRole;document.getElementById('career-role').value=selectedRole;document.getElementById('application')?.scrollIntoView({behavior:'smooth'});}
    if(t.hasAttribute('data-add-project')){
      await saveEditor();
      const id='new-sample-'+Date.now().toString(36);
      D.projects.push({id,name:'New Project Concept',location:'Pakistan — location pending',sector:'Residential',status:'Illustrative concept',image:'hero',gallery:[{image:'hero',tab:'Exterior',caption:'Sample photo — replace before launch'}],serviceIds:['design-build'],summary:'Add a verified project summary here.',description:'This is a sample entry, not a verified CAD Construction project.'});
      await api('/api/admin/draft',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(D)});renderRoute();window.CAD_ADMIN?.loadDashboard?.(api,adminSession);toast('Sample project added to the draft.');
    }
    if(t.hasAttribute('data-delete-project')){
      const i=Number(t.dataset.deleteProject);
      if(Number.isInteger(i)&&D.projects[i]&&confirm('Delete this project from the draft?')){
        if(!await saveEditor())return;
        D.projects.splice(i,1);
        try{await api('/api/admin/draft',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(D)});renderRoute();window.CAD_ADMIN?.loadDashboard?.(api,adminSession);toast('Project removed from draft. Publish to update visitors.');}
        catch(e){toast('Delete failed: '+e.message);}
      }
    }
    if(t.hasAttribute('data-save-content'))await saveEditor();
    if(t.hasAttribute('data-publish-content'))await publishEditor();
    if(t.hasAttribute('data-export-content'))download('cad-construction-content.json',JSON.stringify(D,null,2));
    if(t.hasAttribute('data-discard-draft')){if(confirm('Discard unsaved changes and reload your last server draft?')){D=await api('/api/admin/draft');renderRoute();window.CAD_ADMIN?.loadDashboard?.(api,adminSession);}}
    if(t.hasAttribute('data-cookie')){try{localStorage.setItem('cad-cookie-choice',t.dataset.cookie);}catch(_){}document.getElementById('cookie-banner').hidden=true;if(t.dataset.cookie==='accept')window.CAD_ADMIN?.enableAnalytics?.(siteConfig);}
    if(t.hasAttribute('data-admin-logout')){try{await api('/api/admin/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});}catch(e){toast(e.message);}adminSession=null;await fetchPublished();renderRoute();}
    if(t.classList.contains('cad-btn')||t.classList.contains('cad-text-link')||t.classList.contains('header-cta'))track('cta_click');
    if(t.tagName==='A'&&t.getAttribute('href')?.startsWith('/')&&!t.getAttribute('href').startsWith('/api/')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&t.target!=='_blank'){
      e.preventDefault();
      const url=new URL(t.href,location.origin);
      if(url.pathname===location.pathname&&url.search===location.search&&url.hash===location.hash){closeAllDialogs();window.scrollTo({top:0,behavior:'smooth'});}
      else{history.pushState(null,'',url.pathname+url.search+url.hash);await enterRoute();}
    }
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='site-search'){clearTimeout(searchDebounce);const q=e.target.value;searchDebounce=setTimeout(()=>renderSearch(q),90);}
    if(e.target.id==='project-search'){const q=getFilters();q.delete('page');history.replaceState(null,'',`/projects${q.toString()?'?'+q.toString():''}`);updateProjects();}
    if(e.target.id==='enquiry-message'){document.getElementById('message-count').textContent=String(e.target.value.length);}
    if(e.target.matches('[aria-invalid]'))e.target.removeAttribute('aria-invalid');
  });
  document.addEventListener('change',async e=>{
    if(e.target.hasAttribute('data-upload-img')||e.target.hasAttribute('data-upload-project')){
      if(!adminSession)return;
      const file=e.target.files?.[0];if(!file)return;
      if(file.size>6*1024*1024){toast('Image must be under 6MB.');return;}
      const form=new FormData();form.set('image',file);form.set('alt','Approved CAD Construction site photograph');
      try{const res=await api('/api/admin/media',{method:'POST',body:form});
        const key=e.target.dataset.uploadImg;
        const target=document.getElementById(key?'image-src-'+key:'project-image-'+e.target.dataset.uploadProject);
        if(target){target.value=res.url;target.dispatchEvent(new Event('input',{bubbles:true}));}
        toast('Image uploaded. Save Draft and Publish when ready.');
      }catch(err){toast('Upload failed: '+err.message);}
    }
    if(e.target.id==='import-content'&&adminSession){
      const file=e.target.files?.[0];if(!file)return;
      if(file.size>3*1024*1024){toast('Content JSON exceeds the 3 MB import limit.');return;}
      try{const candidate=JSON.parse(await file.text());if(!candidate||!Array.isArray(candidate.projects)||!Array.isArray(candidate.services)||!candidate.brand||!candidate.images)throw new Error('Missing required site data.');D=clone(candidate);await api('/api/admin/draft',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(D)});renderRoute();window.CAD_ADMIN?.loadDashboard?.(api,adminSession);toast('Imported content saved as a server draft.');}catch(_){toast('Could not import this JSON. Use a file exported by this editor.');}
    }
  });
  document.addEventListener('submit',async e=>{
    if(e.target.id==='newsletter-form'){e.preventDefault();await subscribe(e.target);}
    if(e.target.id==='contact-form'){e.preventDefault();await submitForm(e.target,'contact');}
    if(e.target.id==='career-form'){e.preventDefault();await submitForm(e.target,'career');}
    if(e.target.id==='content-editor'){e.preventDefault();await saveEditor();}
    if(e.target.id==='admin-login-form'){
      e.preventDefault();const form=e.target,el=form.querySelector('.cad-error-summary');
      const fd=new FormData(form);
      try{
        await api('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:fd.get('email'),password:fd.get('password')})});
        await enterRoute();toast('Signed in securely.');
      }catch(e){el.hidden=false;el.textContent=e.message;}
    }
  });
  document.addEventListener('keydown',e=>{
    if(document.getElementById('gallery-dialog').open && (e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();galleryIndex+=e.key==='ArrowRight'?1:-1;drawGallery();return;}
    if(e.target.id==='featured-carousel' && (e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();e.target.scrollBy({left:(e.key==='ArrowRight'?1:-1)*(e.target.querySelector('.cad-carousel-item')?.clientWidth||350),behavior:'smooth'});}
    if(e.target.id==='hero' && (e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();goToSlide(heroIndex+(e.key==='ArrowRight'?1:-1));}
  });
  window.addEventListener('popstate',()=>enterRoute());
  window.addEventListener('scroll',updateHeader,{passive:true});
  window.addEventListener('resize',updateHeader,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopHeroTimer();else startHeroTimer();});
  reducedMotion.addEventListener('change',e=>{if(e.matches){heroPaused=true;stopHeroTimer();}});
  document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.dataset.cadImage&&!e.target.dataset.fallbackShown){e.target.dataset.fallbackShown='1';e.target.src=e.target.dataset.fallback||'assets/architecture-placeholder.svg';}},true);
  (async()=>{
    try{
      if(location.hash.startsWith('#/'))history.replaceState(null,'',location.hash.slice(1));
      siteConfig=await api('/api/config');
      await enterRoute();
      updateCookieNotice();
      if(consented())window.CAD_ADMIN?.enableAnalytics?.(siteConfig);
    }catch(e){main.innerHTML=`<section class="container cad-article-section"><h1>Website temporarily unavailable</h1><p>${esc(e.message)}</p></section>`;}
  })();
})();
