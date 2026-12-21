/* 오프라인 보조: 항상 인터넷에서 새 파일을 먼저 받고, 안 될 때만 저장해 둔 파일을 써요.
   (그래서 수정한 내용이 바로 반영돼요.) 서버(Supabase) 요청은 저장하지 않아요. */
const CACHE = "oreum-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co")) return;          // 로그인·기록은 저장하지 않음
  if (!/^https?:$/.test(url.protocol)) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req))
  );
});
