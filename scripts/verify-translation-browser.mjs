// Real React forms in Chrome; only network, navigation, image and audio boundaries are mocked.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { once } from "node:events";
import WebSocket from "ws";

const require = createRequire(import.meta.url);
const root = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "card-translation-browser-"));
const write = (name, value) => { const file = path.join(temp, name); fs.writeFileSync(file, value); return file; };
const aliases = {
  "@": root,
  "next/navigation$": write("navigation.js", `export const useRouter = () => ({ prefetch() {}, push() {}, replace() {}, back() {}, refresh() {} });`),
  "@/components/language-provider$": write("language.js", `export const useLanguage = () => ({ language: 'tr', nativeLanguage: 'tr', targetLanguage: 'en' });`),
  "@/components/save-toast$": write("toast.js", `export const useSaveToast = () => ({ flash() {} });`),
  "@/components/use-card-image$": write("image.js", `export const useCardImage = () => null;`),
  "@/lib/speech$": write("speech.js", `export const prefetchSpeechQueue = async () => {}; export const prefetchSpeech = async () => {}; export const speakText = () => {}; export const stopSpeech = () => {};`),
  "@/lib/home-warm$": write("warm.js", `export const warmHomeFromApi = async () => false;`),
  "@/lib/supabase/browser$": write("db.js", `export const createClient = async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'test', email: null } } }) }, from: () => ({select(){return this},eq(){return this},is(){return this},limit(){return this},maybeSingle:async()=>({data:null})}) });`),
};
// Exact boundary aliases must precede the @/ directory alias.
delete aliases["@"];
aliases["@"] = root;
const loader = write("loader.cjs", `const ts=require(${JSON.stringify(require.resolve("typescript"))}); module.exports=function(source){return ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText};`);
const entry = write("entry.tsx", `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { NewCardForm } from '@/components/new-card-form';
import { EditCardForm } from '@/components/edit-card-form';
window.requests = [];
window.fetch = async (url, options = {}) => {
  if (url === '/api/translate' || url === '/api/ai/card-enrich') {
    return new Promise(resolve => window.requests.push({url, body:JSON.parse(options.body), signal:options.signal,
      reply: (body, status=200) => resolve(new Response(JSON.stringify(body), {status,headers:{'Content-Type':'application/json'}}))}));
  }
  return new Response('{}', {headers:{'Content-Type':'application/json'}});
};
let mount;
window.mountForm = (edit) => {
  mount?.unmount(); window.requests=[];
  mount = createRoot(document.getElementById('app'));
  const card={id:'test-card',target:'Saved sentence',translation:'Kaydedilmiş çeviri',definition:null,example:null,example_translation:null,part_of_speech:null,usage_note:null,synonyms:null,image_url:null,study_language:'en'};
  mount.render(<React.StrictMode>{edit ? <EditCardForm card={card}/> : <NewCardForm/>}</React.StrictMode>);
};
window.mountForm(false);
`);
const webpackModule = require("next/dist/compiled/webpack/webpack");
webpackModule.init();
const { webpack } = webpackModule;
await new Promise((resolve, reject) => webpack({
  mode: "development", devtool: false, context: root, entry, target: "web",
  output: { path: temp, filename: "bundle.js" },
  resolve: { alias: aliases, extensions: [".tsx", ".ts", ".js"], modules: [path.join(root, "node_modules"), "node_modules"] },
  module: { rules: [{ test: /\.tsx?$/, use: loader }] },
}, (error, stats) => error ? reject(error) : stats.hasErrors() ? reject(new Error(stats.toString({ all: false, errors: true }))) : resolve()));
const bundle = fs.readFileSync(path.join(temp, "bundle.js"));
console.log('Browser test bundle ready.');
const server = http.createServer((req, res) => {
  if (req.url === '/bundle.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(bundle); }
  else { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><meta charset="utf-8"><style>textarea{width:280px;box-sizing:border-box}form{max-width:390px}</style><div id="app"></div><script src="/bundle.js"></script>'); }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const chrome = spawn(chromePath, ['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check',`--user-data-dir=${path.join(temp, 'profile')}`,'--remote-debugging-port=0','about:blank'], { windowsHide: true, stdio: ['ignore','ignore','pipe'] });
let ws;
try {
  const endpoint = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome startup timed out')), 20000);
    let logs = '';
    chrome.on('error', reject);
    chrome.stderr.on('data', (data) => { logs += data.toString(); const match = logs.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (match) { clearTimeout(timer); resolve(match[1]); } });
  });
  const tabs = await fetch(`http://${new URL(endpoint).host}/json/list`, { signal: AbortSignal.timeout(10000) }).then(r => r.json());
  ws = new WebSocket(tabs[0].webSocketDebuggerUrl, { handshakeTimeout: 10000 });
  await once(ws, 'open');
  let seq = 0;
  const pending = new Map();
  const exceptions = [];
  ws.on('message', (message) => { const data=JSON.parse(message.toString()); if(data.id) { const p=pending.get(data.id); pending.delete(data.id); data.error ? p.reject(new Error(JSON.stringify(data.error))) : p.resolve(data.result); } else if(data.method === 'Runtime.exceptionThrown') exceptions.push(data.params.exceptionDetails); });
  const cdp = (method, params = {}) => new Promise((resolve,reject) => {
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`Chrome command timed out: ${method}`));},15000);
    pending.set(id,{resolve:(value)=>{clearTimeout(timer);resolve(value)},reject:(error)=>{clearTimeout(timer);reject(error)}});
    ws.send(JSON.stringify({id,method,params}));
  });
  const evaluate = async (expression) => { const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true}); if(r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
  const until = async (expression) => { const end=Date.now()+10000; while(Date.now()<end) { if(await evaluate(expression)) return; await new Promise(r=>setTimeout(r,50)); } throw new Error(`Timed out: ${expression}`); };
  const setField = (index, value) => evaluate(`(() => {const el=document.querySelectorAll('textarea')[${index}];Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const values = () => evaluate(`Array.from(document.querySelectorAll('textarea')).map(el=>el.value)`);
  await cdp('Runtime.enable');
  await cdp('Page.navigate', {url:`http://127.0.0.1:${server.address().port}`});
  await until(`document.querySelectorAll('textarea').length===3`);
  const sentence = 'When I arrived at the station yesterday, I realized that I had forgotten the book my friend had asked me to bring.';
  const translation = 'Dün istasyona vardığımda, arkadaşımın getirmemi istediği kitabı unuttuğumu fark ettim.';
  const replyTranslation = (i, value, source=sentence) => evaluate(`requests[${i}].reply(${JSON.stringify({target:source,translation:value,inputLanguage:'en',alternativeAvailable:true})})`);
  for (const edit of [false, true]) {
    await evaluate(`mountForm(${edit})`);
    await until(`document.querySelectorAll('textarea').length===3`);
    if(edit) assert.equal((await values())[1], 'Kaydedilmiş çeviri');
    await setField(0, sentence);
    await until(`requests.filter(r=>r.url==='/api/translate').length===1`);
    await replyTranslation(0, translation);
    await until(`document.querySelectorAll('textarea')[1].value===${JSON.stringify(translation)}`);
    await until(`requests.some(r=>r.url==='/api/ai/card-enrich')`);
    await evaluate(`requests.find(r=>r.url==='/api/ai/card-enrich').reply({target:${JSON.stringify(sentence)},translation:'kitap',examples:[{english:'A sample sentence.',turkish:'Bir örnek cümle.'}],definition:'A definition',definitionTurkish:'Tanım'})`);
    await new Promise(r=>setTimeout(r,100));
    assert.equal((await values())[1], translation, 'Late dictionary gloss must never replace full sentence');
    const layout = await evaluate(`Array.from(document.querySelectorAll('textarea')).slice(0,2).map(el=>({height:el.clientHeight,scroll:el.scrollHeight}))`);
    assert.ok(layout.every(el=>el.height>=el.scroll-2), 'Long source and translation must be fully visible');
    await evaluate(`document.querySelector('button[aria-label="Alternatif çeviri"]').click()`);
    await until(`requests.filter(r=>r.url==='/api/translate').length===2`);
    const alternativeIndex=await evaluate(`requests.findLastIndex(r=>r.url==='/api/translate')`);
    assert.equal(await evaluate(`requests[${alternativeIndex}].body.alternative`), true);
    const other = 'Dün istasyona ulaştığımda, arkadaşımın getirmemi rica ettiği kitabı unuttuğumu fark ettim.';
    await replyTranslation(alternativeIndex,other);
    await until(`document.querySelectorAll('textarea')[1].value===${JSON.stringify(other)}`);
    await setField(0,sentence.slice(0,-1));
    await setField(0,sentence);
    await until(`requests.filter(r=>r.url==='/api/translate').length===3`);
    const fresh=await evaluate(`requests.findLastIndex(r=>r.url==='/api/translate')`);
    assert.equal(await evaluate(`requests[${fresh}].body.alternative`),false,'Retyping restarts the basic translation');
    await setField(1,'Benim çevirim');
    await replyTranslation(fresh,'Do not overwrite manual text');
    await new Promise(r=>setTimeout(r,100));
    assert.equal((await values())[1],'Benim çevirim');
    await setField(0,'I');
    await until(`requests.filter(r=>r.url==='/api/translate').length===4`);
    const short=await evaluate(`requests.findLastIndex(r=>r.url==='/api/translate')`);
    await setField(0,'');
    await replyTranslation(short,'Ben','I');
    await new Promise(r=>setTimeout(r,100));
    assert.deepEqual((await values()).slice(0,2),['',''],'A stale response cannot restore deleted input');
    console.log(`${edit ? 'Edit' : 'New'} card: full translation survives enrichment; alternatives, retyping, manual edits, deletion and text wrapping passed.`);
  }
  assert.deepEqual(exceptions, []);
} finally {
  ws?.close();
  chrome.kill();
  server.close();
}
