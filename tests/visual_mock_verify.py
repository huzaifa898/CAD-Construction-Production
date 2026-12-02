from pathlib import Path
from playwright.sync_api import sync_playwright
from html import escape
import json,re,base64
P=Path(__file__).resolve().parent.parent
public=P/'public'
preview=P/'previews';preview.mkdir(exist_ok=True)
html=(public/'index.html').read_text()
for name in ['base.css','cad.css','admin.css']:
 html=html.replace(f'<link rel="stylesheet" href="{name}">',f'<style>\n{(public/name).read_text()}\n</style>')
html=re.sub(r'<link href="https://fonts.googleapis.com/[^\n]+>', '',html)
html=re.sub(r'<link rel="preconnect"[^>]+>', '',html)
html=re.sub(r'<script src="(?:app|data|admin).js" defer></script>', '',html)
html=html.replace('<base href="/">','')
html=html.replace('assets/menu-garden-reference.webp','data:image/webp;base64,'+base64.b64encode((public/'assets/menu-garden-reference.webp').read_bytes()).decode())
content=json.loads((P/'data/site-content.json').read_text())
for k,item in content['images'].items():
 src=item.get('src')
 if src and src.startswith('assets/'):
  item['src']='data:image/webp;base64,'+base64.b64encode((public/src).read_bytes()).decode()
seed='window.CAD_DATA='+json.dumps(content,ensure_ascii=False).replace('</','<\\/')+';'
mock_fetch='''const nativeFetch=window.fetch.bind(window);
 window.fetch=async function(input,opts){
  const u=String(input);
  if(u==='/api/config')return new Response(JSON.stringify({emailNotificationsConnected:false,newsletterProviderConnected:false,analyticsId:'',siteLive:false}),{status:200,headers:{'Content-Type':'application/json'}});
  if(u==='/api/content')return new Response(JSON.stringify(window.CAD_DATA),{status:200,headers:{'Content-Type':'application/json'}});
  if(u==='/api/admin/me')return new Response(JSON.stringify({authenticated:false}),{status:200,headers:{'Content-Type':'application/json'}});
  return new Response(JSON.stringify({ok:false,error:'Mock service unavailable'}),{status:404,headers:{'Content-Type':'application/json'}});
 };'''
app=(public/'app.js').read_text()
app=app.replace("const u=new URL(location.href);","const u=location.protocol==='about:'?new URL('http://cad.test'+(location.hash.startsWith('#/')?location.hash.slice(1):'/')):new URL(location.href);")
app=app.replace("new URL(t.href,location.origin)","new URL(t.getAttribute('href'),'http://cad.test')")
app=app.replace("return new URLSearchParams(location.search);", "return new URLSearchParams(location.protocol==='about:'?(location.hash.split('?')[1]||'').split('#')[0]:location.search);")
app=app.replace("history.replaceState(null,'',`/projects${params.toString()?'?'+params.toString():''}`);", "location.hash=`#/projects${params.toString()?'?'+params.toString():''}`;")
app=app.replace("history.replaceState(null,'',`/projects${q.toString()?'?'+q.toString():''}`);", "location.hash=`#/projects${q.toString()?'?'+q.toString():''}`;")
app=app.replace("history.pushState(null,'',url.pathname+url.search+url.hash);await enterRoute();","location.hash='#'+url.pathname+url.search+url.hash;await enterRoute();")
app=app.replace("if (item.src && (/^(https:\\/\\/|assets\\/|\\/assets\\/|\\/media\\/)/i).test(item.src))", "if (item.src && (/^(data:image\\/|https:\\/\\/|assets\\/|\\/assets\\/|\\/media\\/)/i).test(item.src))")
html=html.replace('</body>', '<script>\n'+seed+'\n'+mock_fetch+'\n</script><script>\n'+(public/'admin.js').read_text()+'\n</script><script>\n'+app+'\n</script></body>')
# write mock HTML strictly to tests; not included in production deliverable
with sync_playwright() as playwright:
 b=playwright.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 for width,height in [(1440,900),(390,844)]:
  page=b.new_page(viewport={'width':width,'height':height},device_scale_factor=1,reduced_motion='reduce')
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(html,wait_until='domcontentloaded',timeout=30000)
  page.wait_for_timeout(800)
  print('viewport',width,'h1',page.locator('main h1').all_text_contents(),'footer',page.locator('.footer-nav').count(),'errors',errors[:3],flush=True)
  assert page.locator('h1').count()>0
  assert 'Building a Better Tomorrow' in page.locator('h1').first.inner_text()
  assert page.locator('#menu-toggle').count()==1
  print('overflow',page.evaluate('document.documentElement.scrollWidth - window.innerWidth'),flush=True)
  page.screenshot(path=str(preview/f'home-{width}.png'))
  page.locator('#cookie-banner [data-cookie="decline"]').click()
  page.locator('#menu-toggle').click();page.wait_for_timeout(250)
  assert page.locator('#menu-dialog').evaluate('(x)=>x.open')
  page.screenshot(path=str(preview/f'menu-{width}.png'))
  page.locator('#menu-dialog [data-close]').click()
  page.evaluate('window.scrollTo(0,document.body.scrollHeight)')
  page.wait_for_timeout(250)
  page.screenshot(path=str(preview/f'footer-{width}.png'))
  print('menu footer preview saved',width,flush=True)
  if width==1440:
   page.evaluate("location.hash='#/projects'; window.dispatchEvent(new PopStateEvent('popstate'));")
   page.wait_for_timeout(250)
   print('projects cards',page.locator('.cad-project-card').count())
   assert page.locator('.cad-project-card').count()==9
   page.locator('button[data-sector="Institutional"]').click()
   assert page.locator('.cad-project-card').count()==4
   page.evaluate("location.hash='#/contact';window.dispatchEvent(new PopStateEvent('popstate'));")
   page.wait_for_timeout(250)
   assert page.locator('#contact-form').count()==1
   page.locator('#contact-form [type=submit]').click()
   assert page.locator('.cad-error-summary').is_visible()
   page.evaluate("location.hash='#/careers';window.dispatchEvent(new PopStateEvent('popstate'));")
   page.wait_for_timeout(250)
   assert page.locator('#career-form').count()==1
   page.evaluate("location.hash='#/admin';window.dispatchEvent(new PopStateEvent('popstate'));")
   page.wait_for_timeout(350)
   assert page.locator('#admin-login-form').count()==1
   # In the isolated browser-only visual harness, emulate the authenticated API responses.
   page.evaluate('''() => {
     const original=window.fetch;
     const response=x=>new Response(JSON.stringify(x),{status:200,headers:{'Content-Type':'application/json'}});
     window.fetch=(u,o={}) => {
       if(u==='/api/admin/me')return Promise.resolve(response({authenticated:true,email:'owner@example.com',role:'administrator',csrf:'mock-csrf'}));
       if(u==='/api/admin/draft')return Promise.resolve(response(window.CAD_DATA));
       if(u==='/api/admin/overview')return Promise.resolve(response({counts:{enquiries:2,applications:1,subscribers:18,pageViews:63},enquiries:[],applications:[],subscribers:[]}));
       if(u==='/api/admin/preflight')return Promise.resolve(response({siteLive:false,legalApproved:false,issues:['Approve legal policies','Replace sample projects'],emailConnected:false,mailchimpConnected:false}));
       if(u==='/api/admin/users')return Promise.resolve(response({users:[{email:'owner@example.com',role:'administrator',created_at:'2026-12-01T00:00:00Z'}]}));
       return original(u,o);
     };
     window.dispatchEvent(new PopStateEvent('popstate'));
   }''')
   page.wait_for_timeout(500)
   print('authenticated admin',page.locator('.cad-admin-session').count(),'dashboard',page.locator('.cad-dashboard-stat').count(),flush=True)
   assert page.locator('.cad-admin-session').count()==1
   assert page.locator('.cad-dashboard-stat').count()==4
   page.screenshot(path=str(preview/'admin-1440.png'))
   print('UI checks passed: projects, filtering, contact validation, careers, admin dashboard',flush=True)
  page.close()
 b.close()
