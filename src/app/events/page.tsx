import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase-server'
import EventsClient from './EventsClient'

// หน้ารายการงาน: render ฝั่ง server ให้ Google เห็นรายการงานจริง (ISR 5 นาที)
export const revalidate = 300

const SITE = 'https://www.wvrn.app'
const SERVER_LIMIT = 60

export const metadata: Metadata = {
  title: { absolute: 'ปฏิทินงานดนตรี คอนเสิร์ต เทศกาล ทั่วไทย | WVRN' },
  description:
    'รวมคอนเสิร์ต เทศกาลดนตรี และงานดนตรีสดทั่วไทย ตารางงาน ศิลปิน สถานที่ ราคาบัตร และงานเข้าฟรี อัปเดตทุกวัน',
  alternates: { canonical: '/events' },
  openGraph: {
    title: 'ปฏิทินงานดนตรี คอนเสิร์ต เทศกาล ทั่วไทย | WVRN',
    description: 'รวมคอนเสิร์ตและงานดนตรีสดทั่วไทย ตารางงาน ศิลปิน สถานที่ ราคาบัตร',
    url: '/events',
    siteName: 'WVRN',
    locale: 'th_TH',
    type: 'website',
  },
}

function todayBkk() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }) // YYYY-MM-DD
}

export default async function EventsPage() {
  const sb = createServerClient()
  const today = todayBkk()
  const { data } = await sb
    .from('events')
    .select(`
      id, title, slug, start_date, end_date, start_time,
      event_type, is_free, ticket_price_min, ticket_price_max,
      ticket_url, poster_url, province, status, featured_type,
      venue:venues(id, name, province, address),
      event_artists(artist:artists(id, name, name_en, image_url))
    `)
    .is('deleted_at', null)
    // งานหลายวันที่ยังจัดอยู่ (เริ่มไปแล้วแต่ end_date ยังไม่ถึง) ต้องอยู่ในรายการด้วย
    .or(`start_date.gte.${today},end_date.gte.${today}`)
    .order('start_date', { ascending: true })
    .limit(SERVER_LIMIT)

  const initialEvents = (data ?? []).map((ev: any) => ({
    ...ev,
    artists: ev.event_artists?.map((ea: any) => ea.artist).filter(Boolean) ?? [],
  }))

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'ปฏิทินงานดนตรี WVRN',
    itemListElement: initialEvents.slice(0, 20).map((ev: any, i: number) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: ev.title,
      url: `${SITE}/events/${encodeURIComponent(ev.slug || ev.id)}`,
    })),
  }).replace(/</g, '\\u003c')

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <EventsClient initialEvents={initialEvents} />
    </>
  )
}
