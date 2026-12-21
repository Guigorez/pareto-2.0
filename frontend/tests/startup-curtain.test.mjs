/**
 * Browser regression against the real UserProvider, MainLayoutWrapper,
 * StartupCurtain and useHomeLayout. Only transport, auth and unrelated shell
 * controls are mocked. Run: node --test tests/startup-curtain.test.mjs
 */
import test from 'node:test';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const mocks = {
  'next/image': `import React from 'react'; export default function Image({priority,...props}) { return React.createElement('img',props) }`,
  'next/navigation': `export const usePathname = () => '/home';`,
  '@clerk/nextjs': `const user = {id:'test-user',firstName:'Teste',fullName:'Teste',primaryEmailAddress:{emailAddress:'test@animoshop.com.br'},unsafeMetadata:{},imageUrl:''}; const signOut=async()=>{}; const getToken=async()=>null; export const useUser=()=>({user,isLoaded:true}); export const useClerk=()=>({signOut}); export const useAuth=()=>({getToken});`,
  'sonner': `export const toast = {error(){},warning(){},success(){}};`,
  '@/services/api': `
    const scenario = new URLSearchParams(location.search).get('scenario');
    window.startupRequests=[]; window.pendingStartup=new Map();
    const response = path => path==='/auth/me/companies' ? [{slug:'novoon',name:'Test Company'}] : path==='/members/me' ? {id:'member',is_superuser:false} : path==='/home/preferences' ? {widgets:[{id:'sales_mtd',visible:true,order:0,size:'half'}],preset:'remote',version:1} : {value:42};
    const held = path => scenario==='bootstrap' ? ['/auth/me/companies','/members/me','/access'].includes(path) : ['/home/preferences','/widget','/late-widget','/extra-widget'].includes(path);
    const api = {get(path){window.startupRequests.push(path); return held(path) ? new Promise((resolve,reject)=>window.pendingStartup.set(path,{resolve:()=>resolve({data:response(path)}),reject:()=>reject(new Error('Fixture failure'))})) : Promise.resolve({data:response(path)});},put:async()=>({data:{}})}; 
    window.releaseStartup = path => { window.pendingStartup.get(path)?.resolve(); window.pendingStartup.delete(path); };
    window.rejectStartup = path => { window.pendingStartup.get(path)?.reject(); window.pendingStartup.delete(path); };
    export default api; export const setApiAuthProviders=()=>{};
  `,
  '@/components/layout/Sidebar': `import React from 'react'; import {useUserContext} from '@/context/UserContext'; export function Sidebar(){const {activeCompany}=useUserContext();return React.createElement('aside',{style:{position:'fixed',width:256,height:'100vh',background:'var(--sidebar)'}},activeCompany?.name||'Sem empresa')}`,
  '@/components/layout/Header': `import React from 'react'; export const Header=()=>React.createElement('header',null,'Pareto');`,
  '@/components/layout/MobileSidebar': `export const MobileSidebar=()=>null;`,
  '@/components/CommandPalette': `export const CommandPalette=()=>null;`,
  '@/providers/SandboxProvider': `export const useSandbox=()=>({isSandbox:false});`,
  '@/features/work-management/global-focus-bar': `export const GlobalFocusBar=()=>null;`,
  '@/features/work-management/my-day-api': `export const localDateKey=()=> '2026-11-12';`,
  '@/features/work-management/use-my-day': `export const useMyDay=()=>({data:undefined});`,
  '@/hooks/useRBAC': `import {useQuery} from '@tanstack/react-query'; import {useUserContext} from '@/context/UserContext';import api from '@/services/api';export function useRBAC(){const {currentUser,activeCompanySlug}=useUserContext();const q=useQuery({queryKey:['access',activeCompanySlug],enabled:Boolean(currentUser&&activeCompanySlug),queryFn:()=>api.get('/access')});return {hasPermission:()=>false,isLoading:q.isLoading}}`,
  '@/components/ui/button': `import React from 'react'; export const BareButton = props => React.createElement('button',props);`,
};
const entry = `
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query';
  import {UserProvider} from '@/context/UserContext';
  import {SidebarProvider} from '@/providers/SidebarProvider';
  import MainLayoutWrapper from '@/components/layout/MainLayoutWrapper';
  import {useHomeLayout} from '@/components/modules/home/useHomeLayout';
  import api from '@/services/api';
  function LateWidget({extra=false}){const q=useQuery({queryKey:[extra?'extra-widget':'late-widget'],queryFn:()=>api.get(extra?'/extra-widget':'/late-widget')});return React.createElement('div',{'data-late-pending':q.isPending},q.isPending?'Carregando outro widget':'Outro widget pronto');}
  function Page(){const prefs=useHomeLayout();const widget=useQuery({queryKey:['test-widget'],queryFn:()=>api.get('/widget')});const [extra,setExtra]=React.useState(false);window.startupExtra=()=>setExtra(true);return React.createElement('section',{'data-page-pending':widget.isPending},widget.isPending?'Carregando widget':widget.isError?'Falha ao carregar widget':'Conteúdo pronto',prefs.preset==='remote'?React.createElement(LateWidget):null,extra?React.createElement(LateWidget,{extra:true}):null);}
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});window.startupClient=client;
  createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client},React.createElement(UserProvider,null,React.createElement(SidebarProvider,null,React.createElement(MainLayoutWrapper,null,React.createElement(Page))))));
`;
const server = await createServer({
  configFile:false, root, publicDir:path.join(root,'public'),
  resolve:{alias:[...Object.keys(mocks).map(id=>({find:id,replacement:'\0curtain-mock:'+id})),{find:/^@\//,replacement:path.join(root,'src')+'/'}]},
  server:{host:'127.0.0.1',port:0,fs:{allow:[root]}},
  plugins:[{
    name:'curtain-readiness-harness',enforce:'pre',
    resolveId(id){if(id.startsWith('\0curtain-mock:'))return id;if(id in mocks)return '\0curtain-mock:'+id;if(id==='/curtain-entry.js')return '\0curtain-entry';},
    load(id){if(id.startsWith('\0curtain-mock:'))return mocks[id.slice('\0curtain-mock:'.length)];if(id==='\0curtain-entry')return entry;},
    configureServer(server){server.middlewares.use((req,res,next)=>{if(req.url?.startsWith('/?')||req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<html><head><style>:root{--sidebar:#f8f8f8;--foreground:#18181b;--muted-foreground:#71717a}body{margin:0}section{padding:100px 300px}</style></head><body><div id="root"></div><script type="module" src="/curtain-entry.js"></script></body></html>')}else next()})}
  }],
});
await server.listen();
const address = server.httpServer.address();
const browser = await chromium.launch({headless:true});

async function openPage(t, scenario, options = {}) {
  const context = await browser.newContext(options);
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(`http://127.0.0.1:${address.port}/?scenario=${scenario}`);
  await page.waitForFunction(() => window.startupRequests?.includes('/auth/me/companies'));
  return page;
}

async function pending(page, request) {
  await page.waitForFunction(request => window.pendingStartup.has(request), request);
}

async function release(page, request) {
  await page.evaluate(request => window.releaseStartup(request), request);
}

async function assertWaiting(page) {
  assert.equal(await page.locator('[data-entrance]').getAttribute('data-entrance'), 'waiting');
  assert.equal(await page.locator('[data-entrance] > div').first().getAttribute('inert'), '');
}

async function assertComplete(page) {
  await page.locator('[data-entrance="complete"]').waitFor();
  assert.equal(await page.locator('[data-ready]').count(), 0);
  assert.equal(await page.locator('[data-entrance] > div').first().getAttribute('inert'), null);
}

try {
  await test('waits for company, profile and permissions before revealing the shell', async t => {
    const page = await openPage(t, 'bootstrap');
    await pending(page, '/auth/me/companies');
    await page.waitForTimeout(1_250); // Longer than the animation.
    await assertWaiting(page);
    assert.equal(await page.locator('aside').count(), 0);

    // An animation end event cannot reveal the shell while initialization is pending.
    await page.locator('[data-ready]').dispatchEvent('animationend');
    await assertWaiting(page);

    await release(page, '/auth/me/companies');
    await pending(page, '/members/me');
    await pending(page, '/access');
    await assertWaiting(page);
    await release(page, '/access');
    await assertWaiting(page); // Profile is still unresolved even with permissions available.
    await release(page, '/members/me');
    await assertComplete(page);
    assert.equal(await page.locator('aside').innerText(), 'Test Company');
    assert.equal(await page.locator('[data-page-pending]').getAttribute('data-page-pending'), 'false');
  });

  await test('reveals the shell once bootstrap is ready even while page data is pending', async t => {
    const page = await openPage(t, 'data');
    await pending(page, '/widget');
    await pending(page, '/home/preferences');
    await assertComplete(page);
    assert.equal(await page.locator('[data-page-pending]').getAttribute('data-page-pending'), 'true');

    // Releasing pending page data mounts another dependent query; the shell stays visible.
    await release(page, '/widget');
    await release(page, '/home/preferences');
    await pending(page, '/late-widget');
    await assertComplete(page);
    assert.equal(await page.locator('[data-page-pending]').getAttribute('data-page-pending'), 'false');
    await release(page, '/late-widget');
    await page.waitForFunction(() => !document.querySelector('[data-late-pending="true"]'));

    // A query mounted after completion neither reopens nor blocks the shell.
    await page.evaluate(() => window.startupExtra());
    await pending(page, '/extra-widget');
    await assertComplete(page);
    await release(page, '/extra-widget');
    await page.waitForFunction(() => !document.querySelector('[data-late-pending="true"]'));

    // Cached data remains usable while a later background refresh is pending.
    await page.evaluate(() => { void window.startupClient.invalidateQueries({ queryKey: ['test-widget'] }); });
    await pending(page, '/widget');
    await assertComplete(page);
    await release(page, '/widget');
    assert.equal(await page.locator('[data-page-pending]').getAttribute('data-page-pending'), 'false');
  });

  await test('failed initial requests release the curtain and expose the error state', async t => {
    const page = await openPage(t, 'data');
    await pending(page, '/widget');
    await pending(page, '/home/preferences');
    await page.evaluate(() => {
      window.rejectStartup('/widget');
      window.rejectStartup('/home/preferences');
    });
    await assertComplete(page);
    assert.match(await page.locator('[data-page-pending]').innerText(), /Falha ao carregar widget/);
  });

  await test('failed company initialization settles rather than blocking forever', async t => {
    const page = await openPage(t, 'bootstrap');
    await pending(page, '/auth/me/companies');
    await page.evaluate(() => window.rejectStartup('/auth/me/companies'));
    await assertComplete(page);
  });

  await test('reduced motion still waits for bootstrap before revealing the application', async t => {
    const page = await openPage(t, 'bootstrap', { reducedMotion: 'reduce' });
    await pending(page, '/auth/me/companies');
    await assertWaiting(page);
    await release(page, '/auth/me/companies');
    await pending(page, '/access');
    await pending(page, '/members/me');
    await release(page, '/access');
    await release(page, '/members/me');
    await assertComplete(page);
  });
} finally {
  await browser.close();
  await server.close();
}
