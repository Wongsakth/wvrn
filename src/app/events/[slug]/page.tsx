import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase-server'
import EventDetailClient from './EventDetailClient'

// อัปเดตข้อมูลหน้างานทุก 10 นาที (ISR)
export const revalidate = 600

const SITE = 'https://www.wvrn.app'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SELECT =
  '*, venue:venues(*, category:venue_categories(id,name,name_th,color)), ' +
  'event_artists(sort_order, is_headliner, start_time, end_time, stage, artist:artists(*))'

function safeDecode(s: string) {
  try { return decodeURIComponent(s) } catch { return s }
}

// วันที่แบบไทยโดยล็อก timezone กรุงเทพ (กันวันเพี้ยน ±1 บน server UTC)
function thDate(d?: string | null) {
  if (!d) return ''
  return new Date(`${d}T12:00:00+07:00`).toLocaleDateString('th-TH', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok',
  })
}

function todayBkk() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }) // YYYY-MM-DD
}

function addDay(d: string) {
  return new Date(new Date(`${d}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)
}

// ดึงครั้งเดียวต่อ request ใช้ร่วมกันทั้ง generateMetadata และ page
const getEvent = cache(async (rawParam: string) => {
  const key = safeDecode(rawParam)
  if (!key || key === 'undefined') return null
  const sb = createServerClient()

  let data: any = null
  if (UUID_RE.test(key)) {
    const r = await sb.from('events').select(SELECT).eq('id', key).maybeSingle()
    data = r.data
  } else {
    const r1 = await sb.from('events').select(SELECT).eq('slug', key).maybeSingle()
    data = r1.data
    if (!data) {
      const esc = key.replace(/[\\%_]/g, c => '\\' + c)
      const r2 = await sb.from('events').select(SELECT).ilike('slug', esc).limit(1).maybeSingle()
      data = r2.data
    }
  }
  if (!data || data.deleted_at) return null

  const artists = [...(data.event_artists ?? [])]
    .sort((a: any, b: any) => (a.sort_order ?? 99) - (b.sort_order ?? 99))
    .filter((ea: any) => ea.artist)
    .map((ea: any) => ({
      ...ea.artist,
      artist_time: ea.start_time,
      artist_end_time: ea.end_time,
      artist_stage: ea.stage,
      is_headliner: ea.is_headliner,
    }))

  return { ...data, artists }
})

// งานถัดไปของศิลปิน (เฉพาะงานที่มีศิลปินคนเดียว) ดึงฝั่งเซิร์ฟเวอร์ให้ลิงก์อยู่ใน HTML ที่ Google เห็น
async function getArtistUpcoming(event: any) {
  if (event.artists?.length !== 1 || !event.artists[0]?.id) return []
  const sb = createServerClient()
  const { data } = await sb
    .from('events')
    .select('id,title,slug,start_date,end_date,province,venue:venues(name),event_artists!inner(artist_id)')
    .eq('event_artists.artist_id', event.artists[0].id)
    .gte('start_date', todayBkk())
    .is('deleted_at', null)
    .neq('id', event.id)
    .order('start_date', { ascending: true })
    .limit(3)
  return (data ?? []).map(({ event_artists, ...ev }: any) => ev)
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const event = await getEvent(params.slug)
  if (!event) return { title: 'ไม่พบงานนี้', robots: { index: false, follow: false } }

  const slug    = event.slug || event.id
  const path    = `/events/${encodeURIComponent(slug)}`
  const artists = event.artists.slice(0, 3).map((a: any) => a.name_en || a.name).filter(Boolean).join(', ')
  const date    = thDate(event.start_date)
  const venue   = event.venue?.name ?? ''
  const desc    = [
    `${event.title}${date ? ` วันที่ ${date}` : ''}${venue ? ` ที่ ${venue}` : ''}`,
    artists ? `ศิลปิน ${artists}` : '',
    'ตารางเวลา ราคาบัตร และรายละเอียดงาน',
  ].filter(Boolean).join(' · ').slice(0, 300)

  const ogImage = `/api/og?${new URLSearchParams({
    title: event.title,
    artists: artists.replace(/, /g, ' · '),
    date,
    venue,
    ...(event.poster_url ? { poster: event.poster_url } : {}),
  })}`

  return {
    title: { absolute: `${event.title} | WVRN` },
    description: desc,
    alternates: { canonical: path },
    // ถ้ามีคอลัมน์ is_indexable ใน events และเป็น false จะ noindex
    robots: event.is_indexable === false ? { index: false, follow: true } : undefined,
    openGraph: {
      title: event.title,
      description: desc,
      url: path,
      siteName: 'WVRN',
      locale: 'th_TH',
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: event.title }],
    },
    twitter: { card: 'summary_large_image', title: event.title, description: desc, images: [ogImage] },
  }
}

function buildJsonLd(event: any) {
  const slug     = event.slug || event.id
  const eventUrl = `${SITE}/events/${encodeURIComponent(slug)}`
  const lastDay  = event.end_date ?? event.start_date
  const isPast   = lastDay < todayBkk()

  const startDate = event.start_time ? `${event.start_date}T${event.start_time}+07:00` : event.start_date
  let endDate: string | undefined
  if (event.end_date) {
    endDate = event.end_time ? `${event.end_date}T${event.end_time}+07:00` : event.end_date
  } else if (event.start_time && event.end_time) {
    // เลิกหลังเที่ยงคืน → ข้ามไปวันถัดไป
    const endDay = event.end_time <= event.start_time ? addDay(event.start_date) : event.start_date
    endDate = `${endDay}T${event.end_time}+07:00`
  }

  const eventStatus =
    event.status === 'cancelled' ? 'https://schema.org/EventCancelled'
    : event.status === 'postponed' ? 'https://schema.org/EventPostponed'
    : 'https://schema.org/EventScheduled'

  // งานที่จบแล้วไม่ใส่ offers (กัน InStock ผิดความจริง)
  const hasOffer = !isPast && (event.is_free || event.ticket_url || event.ticket_price_min != null)
  const offers = hasOffer ? {
    '@type': 'Offer',
    price: event.is_free ? '0' : event.ticket_price_min != null ? String(event.ticket_price_min) : undefined,
    priceCurrency: 'THB',
    availability: 'https://schema.org/InStock',
    url: event.ticket_url ?? eventUrl,
  } : undefined

  const performer = event.artists.map((a: any) => {
    const kind = String(a.artist_type ?? a.type ?? '').toLowerCase()
    const t = ['solo', 'person', 'singer'].includes(kind) ? 'Person'
            : ['band', 'group', 'duo'].includes(kind) ? 'MusicGroup'
            : 'PerformingGroup'
    return {
      '@type': t,
      name: a.name_en || a.name,
      url: `${SITE}/artists/${encodeURIComponent(a.slug || a.id)}`,
      ...(a.image_url ? { image: a.image_url } : {}),
    }
  })

  const desc = (event.description ?? '').toString().replace(/\s+/g, ' ').trim()

  return {
    '@context': 'https://schema.org',
    '@type': 'MusicEvent',
    name: event.title,
    startDate,
    ...(endDate ? { endDate } : {}),
    eventStatus,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: event.venue?.name ?? event.province ?? 'ประเทศไทย',
      address: {
        '@type': 'PostalAddress',
        ...(event.venue?.address ? { streetAddress: event.venue.address } : {}),
        addressLocality: event.venue?.province ?? event.province ?? '',
        addressCountry: 'TH',
      },
      ...(event.venue?.maps_url ? { hasMap: event.venue.maps_url } : {}),
    },
    ...(offers ? { offers } : {}),
    ...(performer.length ? { performer } : {}),
    ...(event.poster_url ? { image: [event.poster_url] } : {}),
    description: desc || `${event.title} — คอนเสิร์ตและงานดนตรีสด`,
    url: eventUrl,
    ...(event.organizer_name ? { organizer: { '@type': 'Organization', name: event.organizer_name } } : {}),
    inLanguage: 'th',
  }
}

export default async function EventPage({ params }: { params: { slug: string } }) {
  const event = await getEvent(params.slug)
  if (!event) notFound()

  // uuid / ตัวพิมพ์ไม่ตรง → 308 ไป slug จริง (รวมสัญญาณให้ URL เดียว)
  if (event.slug && safeDecode(params.slug) !== event.slug) {
    permanentRedirect(`/events/${encodeURIComponent(event.slug)}`)
  }

  const jsonLd = JSON.stringify(buildJsonLd(event)).replace(/</g, '\\u003c')
  const artistUpcoming = await getArtistUpcoming(event)

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <EventDetailClient key={event.id} initialEvent={event} artistUpcoming={artistUpcoming} />
    </>
  )
}
