// app/artists/[slug]/page.tsx
// Server Component — fetch ครั้งเดียว ส่งให้ client

import { createClient } from '@supabase/supabase-js'
import ArtistDetailClient from './ArtistDetailClient'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'

// ดึงข้อมูลสดทุกครั้ง: เดิมผลจาก Supabase ถูกแคชค้างใน Next (Data Cache) ทำให้งานใหม่ไม่ขึ้นในหน้าศิลปิน
export const dynamic = 'force-dynamic'

interface Props { params: { slug: string } }

const todayBkk = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
const clip = (t: string, n = 155) => { const x = t.replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x }
const encSlug = (a: any) => encodeURIComponent(a.slug || a.id)

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

const getArtist = cache(async (slug: string) => {
  const sb = getSupabase()
  const decoded = decodeURIComponent(slug)
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded)
  const { data } = isUuid
    ? await sb.from('artists').select('*, label:labels(id,name,website_url,facebook_url)').eq('id', decoded).single()
    : await sb.from('artists').select('*, label:labels(id,name,website_url,facebook_url)').eq('slug', decoded).single()
  if (!data || data.deleted_at) return null
  return data
})

async function getArtistEvents(artistId: string) {
  const sb = getSupabase()
  const today = todayBkk()
  const SEL = 'id,title,slug,start_date,end_date,start_time,is_free,ticket_price_min,ticket_price_max,ticket_url,poster_url,status,venue:venues(id,name,province),event_artists!inner(artist_id)'
  const base = () => sb
    .from('events')
    .select(SEL)
    .eq('event_artists.artist_id', artistId)
    .is('deleted_at', null)
    .neq('status', 'cancelled')

  // งานที่กำลังจะมา "ทั้งหมด" (ไม่ถูกตัดด้วยงานเก่า) + งานที่ผ่านมาล่าสุด 200 งาน
  const [up, past] = await Promise.all([
    // รวมงานหลายวันที่กำลังจัดอยู่ (เริ่มไปแล้วแต่ end_date ยังไม่ถึง)
    base().or(`start_date.gte.${today},end_date.gte.${today}`).order('start_date', { ascending: true }).limit(100),
    base().lt('start_date', today).or(`end_date.is.null,end_date.lt.${today}`).order('start_date', { ascending: false }).limit(200),
  ])
  // คงลำดับ "ใหม่ → เก่า" เหมือนเดิม (JSON-LD กลับด้านเองให้ใกล้สุดก่อน)
  const rows = [...(up.data || []).reverse(), ...(past.data || [])]
  return rows
    .filter((ev: any) => !ev.deleted_at)
    .map((ev: any) => {
      const { event_artists, ...rest } = ev
      return rest
    })
}

// ─── generateMetadata ─────────────────────────────────────
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const artist = await getArtist(params.slug)
  if (!artist) return { title: 'ไม่พบศิลปิน', robots: { index: false, follow: false } }

  const name = artist.name_en || artist.name
  const year = new Date().getFullYear() + 543
  // ใส่ทั้งชื่อไทยและอังกฤษ เพื่อให้ตรงกับคำค้นทั้งสองภาษา (ถ้ามีชื่อเดียวหรือสองชื่อเหมือนกันใช้ชื่อเดียว)
  const both = artist.name && artist.name_en && artist.name.trim().toLowerCase() !== artist.name_en.trim().toLowerCase()
  const titleName = both ? `${artist.name} (${artist.name_en})` : name
  const title = `${titleName} คอนเสิร์ต ${year}` // root layout เติม " | WVRN" ให้เอง
  const rawDesc = artist.bio_final_th ?? artist.bio ?? ''
  const description = rawDesc
    ? clip(rawDesc)
    : `ติดตาม ${name} และรับแจ้งเตือนคอนเสิร์ตก่อนใครที่ WVRN`
  const canonical = `/artists/${encSlug(artist)}` // relative → metadataBase
  const ogImage = artist.image_url || '/logo.png'

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title, description, url: canonical,
      images: [{ url: ogImage, width: 1200, height: 630, alt: name }],
      type: 'profile',
    },
    twitter: { card: 'summary_large_image', title, description, images: [ogImage] },
  }
}

// ─── JSON-LD ──────────────────────────────────────────────
function ArtistJsonLd({ artist, events }: { artist: any; events: any[] }) {
  const name = artist.name_en || artist.name
  const artistUrl = `https://www.wvrn.app/artists/${encSlug(artist)}`
  const today = todayBkk()
  events = events.filter((ev: any) => (ev.end_date || ev.start_date) >= today).reverse() // เฉพาะงานที่ยังไม่มาถึง เรียงใกล้สุดก่อน

  const jsonLd: any = {
    '@context': 'https://schema.org',
    '@type': 'MusicGroup',
    name,
    url: artistUrl,
    ...(artist.name && artist.name !== artist.name_en ? { alternateName: artist.name } : {}),
    ...(artist.image_url ? { image: artist.image_url } : {}),
    ...(artist.bio_final_th || artist.bio ? { description: clip(artist.bio_final_th || artist.bio, 300) } : {}),
    ...(artist.genres?.length ? { genre: artist.genres } : {}),
    ...([artist.instagram_url, artist.facebook_url, artist.website_url].filter(Boolean).length > 0
      ? { sameAs: [artist.instagram_url, artist.facebook_url, artist.website_url].filter(Boolean) }
      : {}),
  }

  // เพิ่ม upcoming events
  if (events.length > 0) {
    jsonLd.event = events.slice(0, 10).map((ev: any) => {
      const eventUrl = `https://www.wvrn.app/events/${encodeURIComponent(ev.slug || ev.id)}`
      return {
        '@type': 'MusicEvent',
        name: ev.title,
        startDate: ev.start_time ? `${ev.start_date}T${ev.start_time}+07:00` : ev.start_date,
        eventStatus: 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        url: eventUrl,
        performer: { '@type': 'MusicGroup', name, url: artistUrl },
        ...(ev.venue ? {
          location: {
            '@type': 'Place',
            name: ev.venue.name,
            address: {
              '@type': 'PostalAddress',
              addressLocality: ev.venue.province || 'กรุงเทพมหานคร',
              addressCountry: 'TH',
            },
          },
        } : {}),
        offers: {
          '@type': 'Offer',
          url: ev.ticket_url || eventUrl,
          availability: 'https://schema.org/InStock',
          priceCurrency: 'THB',
          ...(ev.is_free ? { price: 0 } : ev.ticket_price_min != null ? { price: ev.ticket_price_min } : {}),
        },
        ...(ev.poster_url ? { image: ev.poster_url } : {}),
      }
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
export default async function ArtistPage({ params }: Props) {
  const artist = await getArtist(params.slug)
  if (!artist) notFound()
  if (artist.slug && decodeURIComponent(params.slug) !== artist.slug) {
    permanentRedirect(`/artists/${encodeURIComponent(artist.slug)}`) // uuid/ตัวพิมพ์ไม่ตรง → slug จริง
  }

  const events = await getArtistEvents(artist.id)

  return (
    <>
      <ArtistJsonLd artist={artist} events={events} />
      <ArtistDetailClient
        artist={artist}
        initialEvents={events}
      />
    </>
  )
}
