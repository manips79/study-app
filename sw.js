/* Keeps the app itself (not the cards, which the page stores) available with no internet.
   The page is fetched fresh when there is a connection, so an update shows on the next open;
   after 3 seconds, or with no connection, the saved copy is used. */
'use strict';
var CACHE='practice-shell-1';
var SHELL=['./index.html','./manifest.webmanifest','./icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png',
  './fonts/fredoka-latin-500-normal.woff2','./fonts/fredoka-latin-600-normal.woff2',
  './fonts/lexend-latin-400-normal.woff2','./fonts/lexend-latin-600-normal.woff2'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL.map(function(u){return new Request(u,{cache:'reload'})}))})
    .then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){
    return k.indexOf('practice-shell-')===0&&k!==CACHE?caches.delete(k):null}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
  var r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==self.location.origin||u.href.indexOf(self.registration.scope)!==0)return;
  if(r.mode==='navigate'){
    var fresh=fetch('./index.html',{cache:'no-cache'}).then(function(res){
      if(!res.ok||res.redirected)throw new Error('bad page');
      var copy=res.clone();
      return caches.open(CACHE).then(function(c){return c.put('./index.html',copy)}).then(function(){return res})});
    var slow=new Promise(function(ok,no){setTimeout(no,3000,new Error('slow'))});
    e.waitUntil(fresh.catch(function(){}));
    e.respondWith(Promise.race([fresh,slow]).catch(function(){
      return caches.match('./index.html').then(function(hit){return hit||fresh})}));
    return}
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(function(hit){return hit||fetch(r)}))});
