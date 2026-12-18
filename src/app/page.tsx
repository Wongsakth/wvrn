// server component: ดึงงาน + ตัวเลข + บทความฝั่ง server แล้วส่งเข้า HomeClient
// → HTML แรกมีการ์ดงานจริงพร้อมลิงก์ ไม่ใช่แค่ skeleton
import HomeClient from './HomeClient'
import BlogFeedSection from '@/components/blog/BlogFeedSection'
import { createServerClient } from '@/lib/supabase-server'

export const revalidate = 300 // สร้างหน้าใหม่ทุก 5 นาที

const INITIAL_LIMIT = 100 // เท่ากับ displayCount เริ่มต้นในหน้า
const SELECT = `
  *,
  venue:venues(id,name,province,address,maps_url),
  event_artists(artist:artists(id,name,name_en,genres,image_url))
`

async function getHomeData() {
  try {
    const sb = createServerClient()
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })

    const base = () =>
      sb.from('events')
        .select(SELECT, { count: 'exact' })
        .is('deleted_at', null)
        .eq('status', 'confirmed')
        .gte('start_date', todayStr)
        .order('start_date', { ascending: true })

    const [upcoming, featured, artists, venues] = await Promise.all([
      base().limit(INITIAL_LIMIT),
      base().not('featured_type', 'is', null), // partner/picks ทั้งหมด กัน slider กระโดดตอนโหลดเต็ม
      sb.from('artists').select('id', { count: 'exact', head: true }),
      sb.from('venues').select('id', { count: 'exact', head: true }).is('deleted_at', null),
    ])
    if (upcoming.error) throw upcoming.error

    const byId = new Map<string, any>()
    for (const ev of [...(upcoming.data || []), ...(featured.data || [])]) byId.set(ev.id, ev)
    const events = Array.from(byId.values())
      .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))
      .map((ev: any) => ({
        ...ev,
        artists: ev.event_artists?.map((ea: any) => ea.artist).filter(Boolean) || [],
      }))

    const total = upcoming.count ?? events.length
    return {
      events,
      total,
      stats: { events: total, artists: artists.count ?? 0, venues: venues.count ?? 0 },
    }
  } catch (err) {
    console.error('[home] server fetch failed, client will load instead', err)
    return null // ถ้าพัง หน้ายังทำงานเหมือนเดิม (client โหลดเอง)
  }
}

export default async function Page() {
  const data = await getHomeData()
  return (
    <HomeClient
      blogFeed={<BlogFeedSection />}
      initialEvents={data?.events}
      initialTotal={data?.total}
      stats={data?.stats}
    />
  )
}
