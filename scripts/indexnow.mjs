// ส่ง URL ทั้งหมดใน sitemap ให้ IndexNow (Bing, Yandex, Naver, Seznam)
// ใช้: node scripts/indexnow.mjs            → ส่งทุก URL ใน sitemap
//      node scripts/indexnow.mjs --dry      → แค่นับ ไม่ส่ง
//      node scripts/indexnow.mjs URL [URL]  → ส่งเฉพาะ URL ที่ระบุ (ใช้หลังแก้งานเดี่ยวๆ)
// Node 18+ (มี fetch ในตัว)

const HOST = 'www.wvrn.app'
const KEY  = '45fc2a4296eb4ac950d7074e40fdffae'
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`
const SITEMAP = `https://${HOST}/sitemap.xml`

const args = process.argv.slice(2)
const dry = args.includes('--dry')
let urls = args.filter(a => a.startsWith('http'))

if (urls.length === 0) {
  const xml = await (await fetch(SITEMAP)).text()
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
}
urls = [...new Set(urls)].filter(u => new URL(u).host === HOST)
console.log(`URL ที่จะส่ง: ${urls.length}`)
if (dry) process.exit(0)

for (let i = 0; i < urls.length; i += 10000) {
  const batch = urls.slice(i, i + 10000)
  const ENDPOINT = process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow'
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: batch }),
  })
  // 200 = รับแล้ว, 202 = รับแล้วรอตรวจ key, 400/422 = ข้อมูลผิด, 403 = key ไม่ตรง, 429 = ส่งถี่เกิน
  console.log(`batch ${i / 10000 + 1}: HTTP ${res.status} (${batch.length} URLs)`)
  const body = await res.text()
  if (body) console.log('ข้อความจากเซิร์ฟเวอร์:', body.slice(0, 500))
}
