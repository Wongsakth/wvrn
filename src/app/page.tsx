// server component: ดึงงาน + ตัวเลข + บทความฝั่ง server แล้วส่งเข้า HomeClient
// → HTML แรกมีการ์ดงานจริงพร้อมลิงก์ ไม่ใช่แค่ skeleton
import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import BlogFeedSection from '@/components/blog/BlogFeedSection'
import { createServerClient } from '@/lib/supabase-server'

export const revalidate = 300 // สร้างหน้าใหม่ทุก 5 นาที

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

const INITIAL_LIMIT = 40 // งานแรกที่ใส่ใน HTML (ที่เหลือ client โหลดตามหลัง) ลดขนาดหน้า
// ไม่ดึง submitted_by/approved_*/created_at/updated_at/deleted_at (หน้าแรกไม่ใช้)
const SELECT = `
  id,title,description,event_type,status,start_date,end_date,start_time,end_time,
  venue_id,genres,ticket_price_min,ticket_price_max,ticket_url,poster_url,is_free,
  province,ticket_sale_start,ticket_sale_end,ticket_announce_date,category_id,
  parent_event_id,is_multi_day,lineup_count,attendance_count,featured_type,slug,country,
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

    const [upcoming, featured, artistRows, venues] = await Promise.all([
      base().limit(INITIAL_LIMIT),
      base().not('featured_type', 'is', null), // partner/picks ทั้งหมด กัน slider กระโดดตอนโหลดเต็ม
      // ศิลปินที่มีงานกำลังจะมา (นับ distinct ใน JS)
      sb.from('events')
        .select('event_artists(artist_id)')
        .is('deleted_at', null).eq('status', 'confirmed').gte('start_date', todayStr)
        .limit(1000),
      // สถานที่ที่มีงาน
      sb.from('venues').select('id', { count: 'exact', head: true }).is('deleted_at', null).gt('event_count', 0),
    ])
    if (upcoming.error) throw upcoming.error

    const byId = new Map<string, any>()
    for (const ev of [...(upcoming.data || []), ...(featured.data || [])]) byId.set(ev.id, ev)
    const events = Array.from(byId.values())
      .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))
      .map((ev: any) => ({
        ...ev,
        description: typeof ev.description === 'string' ? ev.description.slice(0, 200) : ev.description,
        artists: ev.event_artists?.map((ea: any) => ea.artist).filter(Boolean) || [],
      }))

    const total = upcoming.count ?? events.length
    const artistIds = new Set<string>()
    for (const r of (artistRows.data || []) as any[])
      for (const ea of r.event_artists || []) if (ea.artist_id) artistIds.add(ea.artist_id)
    return {
      events,
      total,
      stats: { events: total, artists: artistIds.size, venues: venues.count ?? 0 },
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
