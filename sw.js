// Scope the offline cache to this installation. Never intercept live quote APIs.
const prefix = 'stablepass:' + self.registration.scope
const shell = prefix + 'shell'
const files = ['./','./index.html','./styles.css','./app.js','./calculator.js','./payments.js',
  './plans.js','./plan-decisions.js','./plan-decisions.css','./holdings.js','./reconciliation.js','./reconciliation.css','./market.js','./manifest.webmanifest','./favicon.svg','./icons/icon-192.png',
  './icons/icon-512.png','./icons/icon-512-maskable.png','./icons/apple-touch-icon.png',
  './data/benchmarks.json','./data/cards.json','./data/history.json']
const paths = new Set(files.map(path => new URL(path,self.registration.scope).pathname))

self.addEventListener('install', event => event.waitUntil((async()=>{
  const cache=await caches.open(shell)
  await cache.addAll(files.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const req=event.request, url=new URL(req.url)
  if (req.method!=='GET' || url.origin!==self.location.origin || !paths.has(url.pathname)) return
  event.respondWith((async()=>{
    const cache=await caches.open(shell)
    const key=new URL(url.pathname,url.origin).href
    const ctrl=new AbortController()
    const timer=setTimeout(()=>ctrl.abort(),5000)
    try {
      const res=await fetch(req,{signal:ctrl.signal,cache:'no-cache'})
      if (!res.ok) throw new Error('HTTP '+res.status)
      if (url.pathname.endsWith('.json')) await res.clone().json()
      try {await cache.put(key,res.clone())} catch {}
      return res
    } catch {
      return (await cache.match(key)) || Response.error()
    } finally { clearTimeout(timer) }
  })())
})
