// app/venues/[slug]/page.tsx
// Server Component — fetch data ฝั่ง server เพื่อ SEO

import { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { createClient } from '@supabase/supabase-js'
import VenueDetailClient from './VenueDetailClient'

// ดึงข้อมูลสดทุกครั้ง: ผล fetch ของ Supabase เคยถูกแคชค้างใน Next (Data Cache) ทำให้งานใหม่ไม่ขึ้นในหน้าสนาม
export const dynamic = 'force-dynamic'

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

const getVenue = cache(async (slug: string) => {
  const sb = getSupabase()
  const decoded = decodeURIComponent(slug)
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded)
  const { data } = isUuid
    ? await sb.from('venues').select('*').eq('id', decoded).single()
    : await sb.from('venues').select('*').eq('slug', decoded).single()
  if (!data || data.deleted_at) return null
  return data
})

const getUpcomingEvents = cache(async (venueId: string) => {
  const sb = getSupabase()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
  const { data } = await sb
    .from('events')
    .select('id,title,slug,start_date,end_date,start_time,is_free,ticket_price_min,ticket_price_max,ticket_url,poster_url,status,event_artists(artist:artists(id,name,slug,image_url))')
    .eq('venue_id', venueId)
    .is('deleted_at', null)
    // รวมงานหลายวันที่กำลังจัดอยู่ (เริ่มไปแล้วแต่ end_date ยังไม่ถึง)
    .or(`start_date.gte.${today},end_date.gte.${today}`)
    .order('start_date', { ascending: true })
  return (data || []).map((ev: any) => ({
    ...ev,
    artists: ev.event_artists?.map((ea: any) => ea.artist).filter(Boolean) ?? [],
  }))
})

const encSlug = (x: any) => encodeURIComponent(x.slug || x.id)

// ─── generateMetadata ─────────────────────────────────────
export async function generateMetadata(
  { params }: { params: { slug: string } }
): Promise<Metadata> {
  const venue = await getVenue(params.slug)
  if (!venue) return { title: 'ไม่พบสถานที่', robots: { index: false, follow: false } }

  const events = await getUpcomingEvents(venue.id)
  const upcomingCount = events.length

  const title = `${venue.name} คอนเสิร์ต ${new Date().getFullYear() + 543}` // root layout เติม " | WVRN" ให้เอง
  const description = upcomingCount > 0
    ? `${venue.name} มีคอนเสิร์ตและงานดนตรีที่กำลังจะมาถึง ${upcomingCount} งาน ดูรายละเอียดและซื้อบัตรได้ที่ WVRN`
    : `ดูคอนเสิร์ตและงานดนตรีทั้งหมดที่ ${venue.name}${venue.province ? ' ' + venue.province : ''} ที่ WVRN`

  const canonical = `/venues/${encSlug(venue)}` // relative → metadataBase, ใช้ slug จริงเสมอ
  const ogImage = venue.image_url || '/logo.png'

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title, description, url: canonical,
      images: [{ url: ogImage, width: 1200, height: 630, alt: venue.name }],
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title, description, images: [ogImage] },
  }
}

// ─── JSON-LD ──────────────────────────────────────────────
function VenueJsonLd({ venue, events }: { venue: any; events: any[] }) {
  const jsonLd: any = {
    '@context': 'https://schema.org',
    '@type': 'MusicVenue',
    name: venue.name,
    url: `https://www.wvrn.app/venues/${encSlug(venue)}`,
    ...(venue.address && {
      address: {
        '@type': 'PostalAddress',
        streetAddress: venue.address,
        addressLocality: venue.province || 'กรุงเทพมหานคร',
        addressCountry: 'TH',
      },
    }),
    ...(venue.maps_url && { hasMap: venue.maps_url }),
    ...(venue.image_url && { image: venue.image_url }),
    ...(venue.capacity && { maximumAttendeeCapacity: venue.capacity }),
  }

  if (events.length > 0) {
    jsonLd.event = events.slice(0, 10).map((ev: any) => {
      const eventUrl = `https://www.wvrn.app/events/${encodeURIComponent(ev.slug || ev.id)}`
      const ticketUrl = ev.ticket_url || eventUrl

      const entry: any = {
        '@type': 'MusicEvent',
        name: ev.title,
        startDate: ev.start_time ? `${ev.start_date}T${ev.start_time}+07:00` : ev.start_date,
        endDate: ev.end_date || ev.start_date,
        eventStatus: 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        url: eventUrl,
        description: ev.artists?.length > 0
          ? `${ev.artists.map((a: any) => a.name).join(', ')}${ev.is_free ? ' งานฟรี' : ''} ที่ ${venue.name}`
          : `${ev.title} ที่ ${venue.name}`,
        location: {
          '@type': 'Place',
          name: venue.name,
          address: {
            '@type': 'PostalAddress',
            addressLocality: venue.province || 'กรุงเทพมหานคร',
            addressCountry: 'TH',
          },
        },
        offers: {
          '@type': 'Offer',
          url: ticketUrl,
          availability: 'https://schema.org/InStock',
          priceCurrency: 'THB',
          ...(ev.is_free ? { price: 0 } : ev.ticket_price_min != null ? { price: ev.ticket_price_min } : {}),
        },
      }

      if (ev.artists?.length > 0) {
        entry.performer = ev.artists.map((a: any) => ({
          '@type': 'MusicGroup',
          name: a.name,
          url: `https://www.wvrn.app/artists/${encodeURIComponent(a.slug || a.id)}`,
        }))
      }

      if (ev.poster_url) entry.image = ev.poster_url

      return entry
    })
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
    />
  )
}

// ─── Page ─────────────────────────────────────────────────
export default async function VenueDetailPage(
  { params }: { params: { slug: string } }
) {
  const venue = await getVenue(params.slug)
  if (!venue) notFound()
  if (venue.slug && decodeURIComponent(params.slug) !== venue.slug) {
    permanentRedirect(`/venues/${encodeURIComponent(venue.slug)}`) // uuid/ตัวพิมพ์ไม่ตรง → slug จริง
  }

  const events = await getUpcomingEvents(venue.id)

  return (
    <>
      <VenueJsonLd venue={venue} events={events} />
      <VenueDetailClient venue={venue} initialEvents={events} slug={params.slug} />
    </>
  )
}
