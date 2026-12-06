const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('../../node_modules/jsdom');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'dist');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(root, 'account.js'), 'utf8').replace("import { config } from './config.js';", "const config = {supabaseUrl:'https://test.supabase.co',publishableKey:'test-public-key'};");
const tick = () => new Promise(resolve => setImmediate(resolve));
async function mount(hash, failure) {
 const dom = new JSDOM(html,{url:'https://example.com/'+hash,runScripts:'outside-only'});
 const calls=[];
 dom.window.fetch=async(url,options)=>{
   calls.push({url,options});
   return {ok:!failure,json:async()=>failure?{message:failure}:{id:'user'}};
 };
 dom.window.eval(source);
 await tick();
 return {dom,calls,$:id=>dom.window.document.getElementById(id)};
}
test('recovery link shows password form and removes credentials from history',async()=>{
 const {dom,$}=await mount('#type=recovery&access_token=test-token');
 assert.equal($('reset').hidden,false);
 assert.equal(dom.window.location.hash,'');
 assert.equal(dom.window.localStorage.length,0);
 dom.window.close();
});
test('missing or expired links never show password form',async()=>{
 for(const hash of ['', '#error=access_denied&error_description=expired']){
  const {dom,$,calls}=await mount(hash);
  assert.equal($('reset').hidden,true);
  assert.equal(calls.length,0);
  dom.window.close();
 }
});
test('unverified session cannot reach password form',async()=>{
 const {dom,$}=await mount('#type=recovery&access_token=invalid','Expired');
 assert.equal($('reset').hidden,true);
 dom.window.close();
});
test('verified signup shows confirmation and app link',async()=>{
 const {dom,$}=await mount('#type=signup&access_token=test-token');
 assert.equal($('title').textContent,'Email verified.');
 assert.equal($('reset').hidden,true);
 assert.equal($('open-app').hidden,false);
 dom.window.close();
});
test('password mismatch stops submission; matching password saves and clears form',async()=>{
 const {dom,$,calls}=await mount('#type=recovery&access_token=test-token');
 $('password').value='a fresh password';
 $('confirmation').value='different password';
 $('reset').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
 await tick();
 assert.equal(calls.length,1);
 assert.match($('message').textContent,/same password/);
 $('confirmation').value='a fresh password';
 $('reset').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
 await tick();
 const put=calls.find(c=>c.options.method==='PUT');
 assert.deepEqual(JSON.parse(put.options.body),{password:'a fresh password'});
 assert.equal(put.options.headers.Authorization,'Bearer test-token');
 assert.equal($('reset').hidden,true);
 assert.equal($('password').value,'');
 assert.match($('message').textContent,/password is updated/);
 assert.equal(calls.some(c=>c.url.endsWith('logout?scope=local')),true);
 dom.window.close();
});
test('password save errors leave retry available',async()=>{
 const {dom,$}=await mount('#type=recovery&access_token=test-token');
 dom.window.fetch=async()=>({ok:false,json:async()=>({message:'Password was used before'})});
 $('password').value=$('confirmation').value='a fresh password';
 $('reset').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
 await tick();
 assert.equal($('reset').hidden,false);
 assert.equal($('submit').disabled,false);
 assert.match($('message').textContent,/used before/);
 dom.window.close();
});
