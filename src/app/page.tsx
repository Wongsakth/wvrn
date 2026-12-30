// server component: ดึงงาน + ตัวเลข + บทความฝั่ง server แล้วส่งเข้า HomeClient
// → HTML แรกมีการ์ดงานจริงพร้อมลิงก์ ไม่ใช่แค่ skeleton
import type { Metadata } from 'next'
import Link from 'next/link'
import HomeClient from './HomeClient'
import BlogFeedSection from '@/components/blog/BlogFeedSection'
import { createServerClient } from '@/lib/supabase-server'

export const revalidate = 300 // สร้างหน้าใหม่ทุก 5 นาที

export const metadata: Metadata = {
  title: { absolute: 'WVRN — คอนเสิร์ตวันนี้ คอนเสิร์ตใกล้ฉัน Never Miss a Show' },
  description: 'ดูคอนเสิร์ตวันนี้และคอนเสิร์ตใกล้ฉันทั่วไทย รวมตารางคอนเสิร์ต ราคาบัตร วันเปิดขาย ศิลปิน และสถานที่ อัปเดตทุกวัน พร้อมแจ้งเตือนผ่าน LINE',
  alternates: { canonical: '/' },
}

const FAQ = [
  { q: 'วันนี้มีคอนเสิร์ตอะไรบ้าง', a: 'WVRN รวมงานดนตรีที่จัดวันนี้ไว้ในหน้าแรก ดูรายการงานที่เริ่มวันนี้ได้ที่หัวข้อ คอนเสิร์ตวันนี้ และกดเข้าไปดูเวลา สถานที่ และราคาบัตรของแต่ละงาน' },
  { q: 'หาคอนเสิร์ตใกล้ฉันได้อย่างไร', a: 'ใช้ตัวกรองจังหวัดบนหน้าแรกเพื่อดูคอนเสิร์ตใกล้ฉัน หรือเปิดแผนที่คอนเสิร์ตเพื่อดูงานรอบตัว ถ้าล็อกอินและตั้งจังหวัดไว้ในโปรไฟล์ ระบบจะแจ้งงานในจังหวัดของคุณ' },
  { q: 'จะรู้ได้อย่างไรว่าศิลปินที่ชอบมีคอนเสิร์ตใหม่', a: 'กดติดตามศิลปินที่ชอบใน WVRN แล้วรับแจ้งเตือนผ่าน LINE เมื่อมีงานใหม่หรือก่อนบัตรเปิดขาย' },
  { q: 'WVRN มีคอนเสิร์ตฟรีไหม', a: 'มี เลือกตัวกรอง ฟรี บนหน้าแรกเพื่อดูคอนเสิร์ตและงานดนตรีที่เข้าชมฟรีทั่วไทย' },
]

function thDate(d: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(`${d}T00:00:00+07:00`).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', ...opts })
}

// ช่วงวันที่ของงาน: วันเดียว "21 ธ.ค." / หลายวันเดือนเดียวกัน "21–31 ธ.ค." / ข้ามเดือน "28 ธ.ค. – 2 ม.ค."
function dateRangeTh(start: string, end?: string | null) {
  if (!end || end <= start) return thDate(start, { day: 'numeric', month: 'short' })
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${thDate(start, { day: 'numeric' })}–${thDate(end, { day: 'numeric', month: 'short' })}`
  }
  return `${thDate(start, { day: 'numeric', month: 'short' })} – ${thDate(end, { day: 'numeric', month: 'short' })}`
}

function HomeSeo({ todayStr, events, total }: { todayStr: string; events: any[]; total: number }) {
  // งานที่จัดวันนี้ = เริ่มวันนี้ หรือเป็นงานหลายวันที่กำลังจัดอยู่ (start <= วันนี้ <= end)
  const todayEvents = events.filter(e => e.start_date <= todayStr && (e.end_date || e.start_date) >= todayStr).slice(0, 12)
  const list = todayEvents.length > 0 ? todayEvents : events.slice(0, 6)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
  return (
    <section className="mt-8 mb-4 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
      <h2 className="text-[15px] font-medium mb-2 text-primary">
        {todayEvents.length > 0
          ? `คอนเสิร์ตวันนี้ (${thDate(todayStr, { day: 'numeric', month: 'long', year: 'numeric' })})`
          : 'คอนเสิร์ตที่กำลังจะมาถึง'}
      </h2>
      {todayEvents.length === 0 && (
        <p className="mb-2">วันนี้ยังไม่มีงานที่จัดในระบบ นี่คืองานที่ใกล้ถึงที่สุด</p>
      )}
      <ul className="mb-5 flex flex-col gap-1">
        {list.map(e => (
          <li key={e.id}>
            <Link href={`/events/${e.slug || e.id}`} className="hover:underline">
              {dateRangeTh(e.start_date, e.end_date)} · {e.title}
              {e.venue?.name ? ` · ${e.venue.name}` : ''}
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="text-[15px] font-medium mb-2 text-primary">คอนเสิร์ตใกล้ฉัน</h2>
      <p className="mb-5">
        WVRN รวมคอนเสิร์ตและงานดนตรีสดกว่า {total.toLocaleString('en-US')} งานทั่วประเทศ เลือกจังหวัดจากตัวกรองด้านบนเพื่อดูคอนเสิร์ตใกล้ฉัน หรือเปิดแผนที่เพื่อดูงานรอบตัว
        ดูรายการทั้งหมดได้ที่ <Link href="/events" className="underline">หน้างานทั้งหมด</Link>
      </p>

      <h2 className="text-[15px] font-medium mb-2 text-primary">คำถามที่พบบ่อย</h2>
      <dl className="flex flex-col gap-3">
        {FAQ.map(f => (
          <div key={f.q}>
            <dt className="font-medium text-primary">{f.q}</dt>
            <dd>{f.a}</dd>
          </div>
        ))}
      </dl>

      <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
    </section>
  )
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
        // รวมงานหลายวันที่กำลังจัดอยู่ (เริ่มไปแล้วแต่ end_date ยังไม่ถึง)
        .or(`start_date.gte.${todayStr},end_date.gte.${todayStr}`)
        .order('start_date', { ascending: true })

    const [upcoming, featured, artistRows, venues] = await Promise.all([
      base().limit(INITIAL_LIMIT),
      base().not('featured_type', 'is', null), // partner/picks ทั้งหมด กัน slider กระโดดตอนโหลดเต็ม
      // ศิลปินที่มีงานกำลังจะมา (นับ distinct ใน JS)
      sb.from('events')
        .select('event_artists(artist_id)')
        .is('deleted_at', null).eq('status', 'confirmed')
        .or(`start_date.gte.${todayStr},end_date.gte.${todayStr}`)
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
      todayStr,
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
      seo={data ? <HomeSeo todayStr={data.todayStr} events={data.events} total={data.total} /> : undefined}
      initialEvents={data?.events}
      initialTotal={data?.total}
      stats={data?.stats}
    />
  )
}
