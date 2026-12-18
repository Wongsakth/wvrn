// server component: ดึงตารางเวทีฝั่ง server → HTML แรกมีรายชื่อศิลปินจริง (Google เห็น)
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createServerClient } from '@/lib/supabase-server'
import ScheduleClient from './ScheduleClient'

export const revalidate = 300

// ชื่อเทศกาลที่ใช้แสดง (ถ้าไม่มีในนี้ จะใช้ชื่อ event แรกแทน) → เพิ่มบรรทัดเมื่อมีเทศกาลใหม่
const NAMES: Record<string, string> = {
  'big-mountain-2026': 'Big Mountain 2026',
  'faad-nark-2027': 'เทศกาลดนตรีแฝดนรก 2027',
}

async function getSchedule(slug: string) {
  const sb = createServerClient()
  const { data: events } = await sb
    .from('events')
    .select('id,title,slug,start_date,end_date')
    .eq('schedule_slug', slug)
    .is('deleted_at', null)
    .order('start_date', { ascending: true })
  if (!events?.length) return null

  const { data } = await sb
    .from('event_artists')
    .select('event_id,sort_order,start_time,end_time,stage,is_headliner,artist:artists(id,name,slug,image_url)')
    .in('event_id', events.map((e: any) => e.id))
    .not('start_time', 'is', null)
    .order('start_time')

  const byId = new Map(events.map((e: any) => [e.id, e]))
  const slots = (data || [])
    .filter((r: any) => r.artist && byId.has(r.event_id))
    .map((r: any) => ({
      event_id: r.event_id,
      event_title: byId.get(r.event_id).title,
      event_date: byId.get(r.event_id).start_date,
      artist_id: r.artist.id,
      artist_name: r.artist.name,
      artist_slug: r.artist.slug ?? null,
      artist_image: r.artist.image_url ?? null,
      stage: r.stage ?? 'ไม่ระบุเวที',
      start_time: r.start_time?.slice(0, 5) ?? '',
      end_time: r.end_time?.slice(0, 5) ?? '',
      is_headliner: !!r.is_headliner,
      sort_order: r.sort_order ?? 99,
    }))

  const eventLinks = events.map((e: any) => ({ id: e.id, date: e.start_date, slug: e.slug || e.id, title: e.title }))
  return { name: NAMES[slug] ?? events[0].title, slots, eventLinks }
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const s = await getSchedule(params.slug)
  if (!s) return { title: 'ไม่พบตารางเวที' }
  const stages = new Set(s.slots.map((x: any) => x.stage)).size
  return {
    title: `${s.name} ตารางเวที Timeline เวลาขึ้นแสดงทุกศิลปิน`,
    description: `ตารางเวทีและเวลาขึ้นแสดงของ ${s.name} ครบ ${s.slots.length} คิว ${stages} เวที ดูเป็น Timeline เลือกศิลปินที่อยากดูแล้วรับแจ้งเตือนก่อนขึ้นเวที`,
    alternates: { canonical: `/schedule/${params.slug}` },
  }
}

export default async function Page({ params }: { params: { slug: string } }) {
  const s = await getSchedule(params.slug)
  if (!s) notFound()
  return <ScheduleClient title={s.name} scheduleSlug={params.slug} slots={s.slots} eventLinks={s.eventLinks} />
}
