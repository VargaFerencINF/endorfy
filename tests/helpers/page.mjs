// Közös alap a felületi próbákhoz: a kész oldal szimulált billentyűzettel, egérrel, Bluetooth-szal és asztali híddal.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = (await Promise.all([['tests/helpers/fake.js', 'Fake'], ['tests/helpers/fake-mouse.js', 'FakeM'], ['tests/helpers/fake-bt.js', 'FakeB'], ['desktop/bluetooth.cjs', 'BtLib']].map(async ([f, n]) => (await build({ entryPoints: [f], bundle: true, write: false, format: 'iife', globalName: n })).outputFiles[0].text))).join(';');
export const browser = await chromium.launch();
// before: a program indulása előtt futó kód; ready: megvárja-e a két eszközt
export async function open(width, height, { before = '', ready = true } = {}) {
  const page = await browser.newPage({ viewport: { width, height } }); page.errs = []; page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: [{ tag_name: 'v99.0.0', published_at: '2026-12-27T00:00:00Z', body: '- **Új**: próba\n- Más', assets: [{ name: 'x.exe' }] }] }));
  await page.addInitScript(`${src};window.dev=new Fake.FakeDevice({productId:0x76});dev.collections=[{usagePage:0xff1c}];window.rat=new FakeM.FakeMouse();const hid=new EventTarget();hid.getDevices=async()=>[dev,rat];Object.defineProperty(navigator,'hid',{value:hid});
   const n=async()=>{},on={};window.on=on;const base={prefs:async()=>({autostart:false,keepRunning:true,native:true,version:'3.0.0',panicKey:true}),displays:async()=>[{id:1,name:'1. képernyő',primary:true}],outputs:async()=>[],games:async()=>null,hotkeys:async()=>[],hubRunning:async()=>false,audio:async()=>true,watch(){},tray(){},resume(){},useDisplay(){},
    update:async()=>{window.tries=(window.tries??0)+1;for(let i=0;i<=10;i++){on.Update({done:i*1e7,total:1e8});await new Promise(r=>setTimeout(r,20));}if(tries===1)throw new Error("Error invoking remote method 'update': Error: A letöltött fájl sérült, ezért nem telepítem. Próbáld újra.");on.Update({done:1e8,total:1e8,stage:'install'});}};
   window.bt=new FakeB.FakeBt();bt.add('aabbccddeeff',{name:'WH-1000XM4 fejhallgató'});bt.add('0a0b0c0d0e0f',{name:'JBL Charge 5',cls:0x240414,services:1,battery:null});bt.add('112233445566',{name:'Nagyon hosszú nevű vadonatúj fülhallgató Pro Max',paired:false,pairable:true,services:0,battery:15});
   const btLib=new BtLib.Bluetooth(bt,{sleep:async(ms)=>{await bt.sleep(ms);await new Promise(r=>setTimeout(r,Math.min(60,ms/40)));},now:bt.now,onStage:(s)=>on.BtStage?.(s)});window.btLib=btLib;window.muted=0;
   base.bt=async(cmd,args)=>{if(cmd==='cancel'||cmd==='skip'){btLib[cmd]();return {value:true};}try{return {value:cmd==='log'?btLib.lines.join('\\n'):await btLib[cmd](...args)}}catch(e){return {error:e.message,code:e.code}}};base.mic=async(w)=>{if(w)muted=w===1?1:0;return muted;};window.why='';base.osdWhy=async()=>why;window.osds=[];base.osd=async(d)=>{osds.push(d);return true;};
   window.desktop=new Proxy(base,{get:(t,k)=>k in t?t[k]:String(k).startsWith('on')?(f)=>{on[k.slice(2)]=f;}:n});${before}`);
  await page.goto(pathToFileURL('dist/arclight.html').href); if (!ready) return page; await page.getByText('Thock csatlakoztatva').waitFor(); await page.getByText('G102', { exact: true }).waitFor({ timeout: 6000 }); return page;
}
export const click = (page, name) => page.getByRole('button', { name, exact: true }).first().click();
