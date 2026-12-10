/* Tells Bing, Yandex and the other IndexNow search engines about every page
   in the sitemap, so new and changed pages get crawled without waiting.
   (Google doesn't use IndexNow: submit the sitemap in Search Console.)

     node scripts/indexnow.mjs            every page in the live sitemap
     node scripts/indexnow.mjs /ranked    just these pages

   The key below is public on purpose: the engines check it by fetching
   https://www.zlegend2700.com/4454e142c5affaa40c8f339db2bb3eab.txt, which proves the site is ours. */
const HOST = "www.zlegend2700.com";
const KEY = "4454e142c5affaa40c8f339db2bb3eab";
const only = process.argv.slice(2);
const urls = only.length
  ? only.map((p) => `https://${HOST}${p.startsWith("/") ? p : "/" + p}`)
  : [...(await (await fetch(`https://${HOST}/sitemap.xml`)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls }),
});
console.log(`IndexNow: ${res.status} ${res.statusText} for ${urls.length} pages`);
if (res.status >= 400) console.log(await res.text());
