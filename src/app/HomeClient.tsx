'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  Calendar,
  List,
  LayoutGrid,
  Search,
  Loader2,
  MapPin,
  Clock,
  ChevronRight,
  Heart,
  Music,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  CalendarCheck,
  Ticket,
  Users,
X,
  CalendarPlus,
} from 'lucide-react'

import Navbar from '@/components/layout/Navbar'
import CalendarView from '@/components/calendar/CalendarView'
import FilterBar from '@/components/events/FilterBar'
import { track, trackSearch } from '@/lib/analytics'
import LiveTicker from '@/components/LiveTicker'

import {
  cn,
  formatPrice,
  statusLabel,
  genreTagClass,
  googleCalendarUrl,
} from '@/lib/utils'

import { createClient } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'

import {
  format,
  parseISO,
  differenceInDays,
  addDays,
} from 'date-fns'

import { th } from 'date-fns/locale'

import ConcertMap from '@/components/map/ConcertMap'

import type {
  EventFilters,
  ViewMode,
} from '@/types'

type TabMode = 'all' | 'artists' | 'venues' | 'following'
type AttendStatus = 'going' | 'attended' | null

const PAGE_SIZE   = 12 // งานในรายการหลักต่อหน้า (และต่อการกด โหลดเพิ่ม)
const PARTNER_MAX = 8  // จำนวนสูงสุดในแถว Event Partner
const PICKS_MAX   = 9  // จำนวนสูงสุดในแถว WVRN Picks


// ─── VibeBanner ──────────────────────────────────────────
export type HomeStats = { events: number; artists: number; venues: number }

const fmtNum = (n: number) => n.toLocaleString('en-US')

function buildSlides(stats?: HomeStats) {
  return [
  {
    icon: '🎵',
    text: 'เรดาร์คอนเสิร์ตไทย',
    sub: 'รวมทุกงานดนตรี ทุกสถานที่ ทั่วประเทศ',
  },
  {
    icon: '📍',
    text: stats ? `${fmtNum(stats.events)} งานที่กำลังจะมา · ${fmtNum(stats.artists)} ศิลปิน` : 'งานดนตรีทั่วไทย อัปเดตทุกวัน',
    sub: stats ? `${fmtNum(stats.venues)} สถานที่ อัปเดตทุกวัน` : 'ศิลปิน สถานที่ ครบในที่เดียว',
  },
  {
    icon: '🔔',
    text: 'ติดตามศิลปินที่ชอบ',
    sub: 'รับแจ้งเตือนผ่าน Line ก่อนใคร ไม่พลาดทุกโชว์',
  },
  {
    icon: '🆓',
    text: 'หาคอนเสิร์ตฟรี กิจกรรมสุดคูลที่นี่',
    sub: 'คอนเสิร์ตฟรีทั่วไทย เช็คได้เลยตอนนี้',
  },
  ]
}

function VibeBanner({ stats }: { stats?: HomeStats }) {
  const [cur, setCur] = useState(0)
  const VIBE_SLIDES = useMemo(() => buildSlides(stats), [stats])

  useEffect(() => {
    const t = setInterval(() => setCur(c => (c + 1) % VIBE_SLIDES.length), 3500)
    return () => clearInterval(t)
  }, [])

  const slide = VIBE_SLIDES[cur]

  return (
    <div className="flex items-center justify-center gap-3 py-2 px-4"
      style={{ background: 'var(--surface-1)', borderBottom: '1px solid var(--border)' }}>
      <span className="text-[14px]">{slide.icon}</span>
      <div className="flex items-center gap-1.5 text-[12px]">
        <span className="font-medium text-primary">{slide.text}</span>
        <span className="text-muted hidden sm:inline">—</span>
        <span className="text-muted hidden sm:inline">{slide.sub}</span>
      </div>
      <div className="flex gap-1 ml-2">
        {VIBE_SLIDES.map((_, i) => (
          <button key={i} onClick={() => setCur(i)}
            className="w-1.5 h-1.5 rounded-full transition-all"
            style={{ background: i === cur ? 'var(--accent)' : 'var(--border)' }} />
        ))}
      </div>
    </div>
  )
}


// ─── FeaturedCard ─────────────────────────────────────────
// งานหลายวัน: คืนข้อความ "ถึง 31" (หรือ "ถึง 2 ม.ค." ถ้าข้ามเดือน) ไม่ใช่งานหลายวันคืน null
function untilLabel(ev: any): string | null {
  if (!ev?.end_date || !ev?.start_date || ev.end_date <= ev.start_date) return null
  const s = parseISO(ev.start_date), e = parseISO(ev.end_date)
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
  return sameMonth ? `ถึง ${format(e, 'd')}` : `ถึง ${format(e, 'd MMM', { locale: th })}`
}

function FeaturedCard({ ev, accentColor, aspectRatio, fontSize, objectPosition = 'center' }: {
  ev: any; accentColor: string; aspectRatio: string; objectPosition?: string
  fontSize: { title: number; venue: number; price: number; day: number; mon: number; pad: string }
}) {
  const start = parseISO(ev.start_date)
  return (
    <Link href={`/events/${ev.slug || ev.id}`}
      className="rounded-2xl overflow-hidden cursor-pointer flex flex-col hover:scale-[1.01] transition-transform"
      style={{ border: `0.5px solid ${accentColor}80` }}>
      <div style={{ position: 'relative', aspectRatio, background: 'var(--surface-2)', overflow: 'hidden' }}>
        {ev.poster_url
          ? <img src={ev.poster_url} alt={ev.title} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition, display: 'block' }} />
          : <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg,#1a0a2e,#3d1a5e)' }} />
        }
        <div style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,.65)', borderRadius: 7, padding: '4px 7px', textAlign: 'center' }}>
          <div style={{ fontSize: fontSize.day, fontWeight: 700, lineHeight: 1, color: accentColor }}>{format(start, 'd')}</div>
          <div style={{ fontSize: fontSize.mon, textTransform: 'uppercase', opacity: .85, color: accentColor }}>{format(start, 'MMM', { locale: th })}</div>
          {untilLabel(ev) && <div style={{ fontSize: fontSize.mon, opacity: .85, color: accentColor, marginTop: 2, whiteSpace: 'nowrap' }}>{untilLabel(ev)}</div>}
        </div>
      </div>
      <div style={{ padding: fontSize.pad, flex: 1, background: 'var(--surface-1)', borderTop: `0.5px solid ${accentColor}40` }}>
        <p style={{ fontSize: fontSize.title, fontWeight: 500, lineHeight: 1.3, marginBottom: 4, color: 'var(--text-primary)',
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {typeof ev.title === 'string' ? ev.title : ''}
        </p>
        {typeof ev.venue?.name === 'string' && (
          <p style={{ fontSize: fontSize.venue, color: 'var(--text-muted)', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 3 }}>
            <MapPin size={fontSize.venue} /> {ev.venue.name}
          </p>
        )}
        <p style={{ fontSize: fontSize.price, fontWeight: 600, color: accentColor, margin: 0 }}>
          {ev.is_free ? 'ฟรี' : ev.ticket_price_min != null ? `฿${Number(ev.ticket_price_min).toLocaleString()}` : 'TBA'}
        </p>
      </div>
    </Link>
  )
}

function FeaturedRow({ label, color, events, cols, aspectRatio, fontSize, objectPosition }: {
  label: string; color: string; events: any[]; cols: number; aspectRatio: string; objectPosition?: string
  fontSize: { title: number; venue: number; price: number; day: number; mon: number; pad: string }
}) {
  const [cur, setCur]         = useState(0)
  const [animating, setAnimating] = useState(false)
  const [direction, setDirection] = useState<'left'|'right'>('left')

  function goTo(next: number, dir: 'left'|'right' = 'left') {
    if (animating) return
    setDirection(dir)
    setAnimating(true)
    setTimeout(() => {
      setCur(next)
      setAnimating(false)
    }, 300)
  }

  // auto rotate ทุก 4 วินาที
  useEffect(() => {
    if (events.length <= cols) return
    const t = setInterval(() => goTo((cur + 1) % events.length, 'left'), 4000)
    return () => clearInterval(t)
  }, [events.length, cols, cur])

  // ต้อง return หลัง hooks ทั้งหมดเสมอ (ถ้า return ก่อน useEffect แล้วผลค้นหาทำให้ events เหลือ 0
  // จำนวน hooks จะเปลี่ยนระหว่าง render และ React จะ crash "Application error")
  if (events.length === 0) return null

  const visible = Array.from({ length: cols }, (_, i) => events[(cur + i) % events.length])

  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2.5">
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color }}>{label}</span>
        {events.length > cols && (
          <div className="flex items-center gap-1.5">
            {events.map((_, i) => (
              <button key={i} onClick={() => goTo(i, i > cur ? 'left' : 'right')}
                className="w-1.5 h-1.5 rounded-full transition-all duration-300"
                style={{ background: i === cur ? color : 'var(--border)', transform: i === cur ? 'scale(1.4)' : 'scale(1)' }} />
            ))}
          </div>
        )}
      </div>
      <div
        className="grid gap-3"
        style={{
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          opacity: animating ? 0 : 1,
          transform: animating
            ? `translateX(${direction === 'left' ? '-12px' : '12px'})`
            : 'translateX(0)',
          transition: animating
            ? 'opacity 0.25s ease, transform 0.25s ease'
            : 'opacity 0.3s ease, transform 0.3s ease',
        }}>
        {visible.map((ev, i) => (
          <FeaturedCard key={ev.id + i} ev={ev} accentColor={color} aspectRatio={aspectRatio} fontSize={fontSize} objectPosition={objectPosition} />
        ))}
      </div>
    </div>
  )
}

// ─── FeaturedSlider ───────────────────────────────────────
function FeaturedSlider({ events }: { events: any[] }) {
  const partners = events.filter(e => e.featured_type === 'partner').slice(0, PARTNER_MAX)
  const picks    = events.filter(e => e.featured_type === 'wvrn_picks').slice(0, PICKS_MAX)
  if (partners.length === 0 && picks.length === 0) return null

  const partnerFont = { title: 14.3, venue: 12, price: 13.2, day: 16.5, mon: 8.8, pad: '11px 12px' }
  const picksFont   = { title: 13,   venue: 11, price: 12,   day: 15,   mon: 8,   pad: '10px 11px' }

  return (
    <div className="mb-2">
      <FeaturedRow label="⭐ Event Partner" color="#EF9F27" events={partners} cols={2} aspectRatio="16/9" fontSize={partnerFont} />
      <FeaturedRow label="⚡ WVRN Picks"   color="#7C3AED" events={picks}    cols={3} aspectRatio="4/5" objectPosition="top" fontSize={picksFont} />
    </div>
  )
}

export default function HomePage({ blogFeed, seo, initialEvents, initialTotal, stats }: {
  blogFeed?: ReactNode
  seo?: ReactNode
  initialEvents?: any[]
  initialTotal?: number
  stats?: HomeStats
}) {
  const sb = createClient()
  const { user, loading: authLoading, province } = useAuth()

  const isLoggedIn = !authLoading && !!user

  const [events, setEvents] = useState<any[]>(initialEvents ?? [])
  const [totalCount, setTotalCount] = useState(initialTotal ?? 0)
  const [loading, setLoading] = useState(!initialEvents?.length)
  const [displayCount, setDisplayCount] = useState(PAGE_SIZE)

  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set())
  const [followedVenueIds,  setFollowedVenueIds]  = useState<Set<string>>(new Set())
  const [followedVenueInfo, setFollowedVenueInfo] = useState<Map<string,any>>(new Map())
  const [userProvince, setUserProvince] = useState<string>(province || '')

  const [followedArtistInfo, setFollowedArtistInfo] =
    useState<Map<string, any>>(new Map())

  useEffect(() => {
    if (province) setUserProvince(province)
  }, [province])

  const [attendance, setAttendance] =
    useState<Map<string, AttendStatus>>(new Map())

  const [filters, setFilters] = useState<EventFilters>({})
  const [view, setView] = useState<ViewMode>('list')
  const [tab, setTab] = useState<TabMode>('all')
  const [search, setSearch] = useState('')

  const [likedIds, setLikedIds] =
    useState<Set<string>>(new Set())

  const [showPast, setShowPast] = useState(false)

  const [aiEvents, setAiEvents] = useState<any[]>([])
  const [aiLoading, setAiLoading] = useState(false)
const [showMap, setShowMap] = useState(false)

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  // =========================================================
  // HELPERS
  // =========================================================

  function isPastEvent(ev: any, t: Date) {
    return new Date(ev.end_date || ev.start_date) < t
  }

  function toggleLike(id: string) {
    if (!isLoggedIn) { window.location.href = '/login'; return }
    setLikedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // =========================================================
  // LOAD EVENTS
  // =========================================================

  useEffect(() => {
    async function loadEvents() {
      if (!initialEvents?.length) setLoading(true)
      try {
        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
        const { data, error, count } = await sb
          .from('events')
          .select(`
            *,
            venue:venues(id,name,province,address,maps_url),
            event_artists(artist:artists(id,name,name_en,genres,image_url))
          `, { count: 'exact' })
          .is('deleted_at', null)
          .eq('status', 'confirmed')
          // รวมงานหลายวันที่กำลังจัดอยู่ (เริ่มไปแล้วแต่ end_date ยังไม่ถึง)
          .or(`start_date.gte.${todayStr},end_date.gte.${todayStr}`)
          .order('start_date', { ascending: true })
          .limit(3000)

        if (error) throw error

        const normalized = (data || []).map((ev: any) => ({
          ...ev,
          artists: ev.event_artists?.map((ea: any) => ea.artist).filter(Boolean) || [],
        }))

        setEvents(normalized)
        setTotalCount(count ?? normalized.length)
      } catch (err) {
        console.error('loadEvents error', err)
      } finally {
        setLoading(false)
      }
    }
    loadEvents()
  }, [])

  // =========================================================
  // LOAD FOLLOWS
  // =========================================================

  useEffect(() => {
    async function loadFollows() {
      if (!user) {
        setFollowedIds(new Set())
        setFollowedVenueIds(new Set())
        setFollowedArtistInfo(new Map())
        return
      }

      try {
        // Load user province
        const { data: profileData } = await sb.from('profiles').select('province').eq('id', user.id).single()
        if (profileData?.province) setUserProvince(profileData.province)

        const { data, error } = await sb
          .from('follows')
          .select(`
            artist_id,
            artist:artists(
              id,
              name,
              name_en,
              slug,
              image_url,
              genres
            )
          `)
          .eq('user_id', user.id)

        if (error) throw error

        setFollowedIds(
          new Set(
            (data || []).map((f: any) => f.artist_id)
          )
        )

        setFollowedArtistInfo(
          new Map(
            (data || []).map((f: any) => [
              f.artist_id,
              f.artist,
            ])
          )
        )
      } catch (err) {
        console.error('load artist follows error', err)
      }

      try {
        const { data, error } = await sb
          .from('venue_follows')
          .select('venue_id, venue:venues(id,name,slug,province)')
          .eq('user_id', user.id)

        if (error) throw error

        setFollowedVenueIds(new Set((data || []).map((f: any) => f.venue_id)))

        const venueInfoMap = new Map<string,any>()
        ;(data || []).forEach((f: any) => {
          if (f.venue) venueInfoMap.set(f.venue_id, f.venue)
        })
        setFollowedVenueInfo(venueInfoMap)
      } catch (err) {
        console.error('load venue follows error', err)
      }
    }

    loadFollows()
  }, [user])

  // =========================================================
  // LOAD ATTENDANCE
  // =========================================================

  useEffect(() => {
    async function loadAttendance() {
      if (!user) {
        setAttendance(new Map())
        return
      }

      try {
        const { data, error } = await sb
          .from('event_attendance')
          .select('event_id, status')
          .eq('user_id', user.id)

        if (error) throw error

        const map = new Map(
          (data || []).map((a: any) => [
            a.event_id,
            a.status as AttendStatus,
          ])
        )

        setAttendance(map)
      } catch (err) {
        console.error('load attendance error', err)
      }
    }

    loadAttendance()
  }, [user])

  // =========================================================
  // TOGGLE ATTENDANCE
  // =========================================================

  async function toggleAttendance(
    eventId: string,
    currentStatus: AttendStatus
  ) {
    if (!user) {
      window.location.href = '/login'
      return
    }

    const next: AttendStatus =
      currentStatus === null
        ? 'going'
        : currentStatus === 'going'
        ? 'attended'
        : null

    // optimistic update
    setAttendance(prev => {
      const n = new Map(prev)

      if (next === null) {
        n.delete(eventId)
      } else {
        n.set(eventId, next)
      }

      return n
    })

    try {
      if (next === null) {
        const { error } = await sb
          .from('event_attendance')
          .delete()
          .eq('user_id', user.id)
          .eq('event_id', eventId)

        if (error) throw error
      } else if (currentStatus === null) {
        const { error } = await sb
          .from('event_attendance')
          .insert({
            user_id: user.id,
            event_id: eventId,
            status: next,
          })

        if (error) throw error
      } else {
        const { error } = await sb
          .from('event_attendance')
          .update({
            status: next,
          })
          .eq('user_id', user.id)
          .eq('event_id', eventId)

        if (error) throw error
      }
    } catch (err) {
      console.error('toggle attendance error', err)

      // revert
      setAttendance(prev => {
        const n = new Map(prev)

        if (currentStatus === null) {
          n.delete(eventId)
        } else {
          n.set(eventId, currentStatus)
        }

        return n
      })
    }
  }

  // =========================================================
  // AI RECOMMEND
  // =========================================================

  const generateAI = useCallback(() => {
    setAiLoading(true)

    setTimeout(() => {
      const followedGenres = new Set<string>()

      followedArtistInfo.forEach(artist => {
        ;(artist?.genres || []).forEach((g: string) => {
          followedGenres.add(g)
        })
      })

      const scored = events
        .filter(ev => !isPastEvent(ev, today))

        // FIXED BUG
        .filter(
          ev =>
            !ev.artists?.some((a: any) =>
              followedIds.has(a.id)
            )
        )

        .map(ev => {
          let score = Math.random() * 30

          const evGenres: string[] = ev.genres || []

          evGenres.forEach(g => {
            if (followedGenres.has(g)) {
              score += 25
            }
          })

          ev.artists?.forEach((a: any) => {
            events.forEach(e => {
              if (
                attendance.get(e.id) === 'attended' &&
                e.artists?.some(
                  (x: any) => x.id === a.id
                )
              ) {
                score += 15
              }
            })
          })

          return {
            ev,
            score,
          }
        })

        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .map(x => x.ev)

      setAiEvents(scored)
      setAiLoading(false)
    }, 500)
  }, [
    events,
    followedArtistInfo,
    followedIds,
    attendance,
    today,
  ])

  useEffect(() => {
    if (
      tab === 'venues' &&
      aiEvents.length === 0 &&
      !aiLoading
    ) {
      generateAI()
    }
  }, [tab])

  // =========================================================
  // FILTERED EVENTS
  // =========================================================

  const filtered = useMemo(() => {
    let base = events

    if (tab === 'following') {
      base = base.filter(ev => ev.artists?.some((a: any) => followedIds.has(a.id)))
    }

    return base.filter(ev => {
      if (filters.dateFrom && (ev.end_date || ev.start_date) < filters.dateFrom) return false
      if (filters.dateTo   && ev.start_date > filters.dateTo)   return false
      if (filters.genre && !ev.genres?.includes(filters.genre)) return false
      if (filters.categoryId && ev.category_id !== filters.categoryId) return false
      if (filters.country === 'international') {
        if (!ev.country || ev.country === 'TH') return false
      } else {
        if (filters.regionProvinces?.length && !filters.regionProvinces.includes(ev.province)) return false
        else if (!filters.regionProvinces && filters.province && ev.province !== filters.province) return false
      }
      if (filters.isFree && !ev.is_free) return false
      if (search) {
        const q = search.toLowerCase()
        const matched =
          ev.title?.toLowerCase().includes(q) ||
          ev.artists?.some((a: any) =>
            a.name?.toLowerCase().includes(q) ||
            a.name_en?.toLowerCase().includes(q)
          ) ||
          ev.venue?.name?.toLowerCase().includes(q)
        if (!matched) return false
      }
      return true
    }).sort((a, b) => {
      const score = (ev: any) =>
        ev.featured_type === 'partner' ? 2 : ev.featured_type === 'wvrn_picks' ? 1 : 0
      const diff = score(b) - score(a)
      if (diff !== 0) return diff
      return new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
    })
  }, [events, filters, search, tab, followedIds])

  const pastEvents = filtered.filter(ev =>
    isPastEvent(ev, today)
  )

  const upcomingEvents = filtered.filter(
    ev => !isPastEvent(ev, today)
  )

  // Guest: แสดงเฉพาะ featured + 30 วัน ส่วนที่เหลือ blur
  const today30 = new Date(today)
  today30.setDate(today30.getDate() + 30)
  const guestVisible = !isLoggedIn
    ? upcomingEvents.filter(ev =>
        ev.featured_type === 'partner' ||
        ev.featured_type === 'wvrn_picks' ||
        new Date(ev.start_date) <= today30
      )
    : upcomingEvents
  const guestHidden = !isLoggedIn
    ? upcomingEvents.filter(ev =>
        ev.featured_type !== 'partner' &&
        ev.featured_type !== 'wvrn_picks' &&
        new Date(ev.start_date) > today30
      )
    : []

  // งาน Partner/Picks ที่แสดงในแถวบนสุดแล้ว ไม่ต้องซ้ำในรายการหลัก (ส่วนที่เกินโควตาจะไหลลงรายการหลัก)
  const featuredShownIds = new Set([
    ...upcomingEvents.filter(e => e.featured_type === 'partner').slice(0, PARTNER_MAX),
    ...upcomingEvents.filter(e => e.featured_type === 'wvrn_picks').slice(0, PICKS_MAX),
  ].map(e => e.id))

  const listAll = (isLoggedIn ? upcomingEvents : guestVisible)
    .filter(ev => !featuredShownIds.has(ev.id))
  const eventsToShow = listAll.slice(0, displayCount)

  // จัดกลุ่มตามช่วงเวลา (listAll เรียงตามวันที่อยู่แล้ว กลุ่มจึงต่อเนื่องกัน)
  const weekKey  = format(addDays(today, 7),  'yyyy-MM-dd')
  const monthKey = format(addDays(today, 30), 'yyyy-MM-dd')
  const groups = [
    { label: '📅 สัปดาห์นี้',     evs: eventsToShow.filter(e => e.start_date <= weekKey) },
    { label: '📅 ภายใน 30 วัน',   evs: eventsToShow.filter(e => e.start_date > weekKey && e.start_date <= monthKey) },
    { label: '📅 เร็วๆ นี้',       evs: eventsToShow.filter(e => e.start_date > monthKey) },
  ].filter(g => g.evs.length > 0)

  return (
    <div className="min-h-screen text-primary" style={{ background: 'var(--surface-0)' }}>
      <Navbar />

      {/* ── Vibe Banner ── */}
      <VibeBanner stats={stats} />

      <main className="max-w-screen-xl mx-auto px-4 py-4">

        {/* ── บทความ (server component ส่งมาจาก page.tsx) อยู่เหนือ Picks ── */}
        {tab === 'all' && blogFeed && <div className="mb-5">{blogFeed}</div>}

        {/* ── Featured Slider (Partner + Picks) ── */}
        {tab === 'all' && !loading && (
          <FeaturedSlider events={upcomingEvents} />
        )}

        {/* TOOLBAR - Tabs + Search */}
        <div className="flex flex-col gap-2 mb-4">
          {/* Row 1: Tabs */}
          <div className="flex bg-[var(--surface-1)] border border-[var(--border)] rounded-xl p-1 self-start">
            {[
              { id: 'all',       label: 'Shows',     icon: Music       },
              { id: 'artists',   label: 'Artists',   icon: Heart       },
              { id: 'venues',    label: 'Venues',    icon: MapPin      },
              { id: 'following', label: 'Following', icon: CalendarCheck },
            ].map(item => {
              const Icon = item.icon
              const needLogin = (item.id === 'following') && !isLoggedIn
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (needLogin) { window.location.href = '/login'; return }
                    setTab(item.id as TabMode)
                  }}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all',
                    tab === item.id
                      ? 'font-medium'
                      : needLogin ? 'text-muted cursor-pointer' : 'text-muted hover:text-primary'
                  )}
                  style={tab === item.id ? { background: 'var(--accent)', color: 'var(--surface-0)' } : {}}
                >
                  <Icon size={14} />
                  {item.label}
                  {needLogin && <span className="text-[9px] opacity-60">🔒</span>}
                </button>
              )
            })}
          </div>

        </div>

        {/* 2-COLUMN LAYOUT */}
        <div className="flex gap-5 items-start">

        {/* ── LEFT: Main content ── */}
        <div className="flex-1 min-w-0">

        {/* ── ศิลปินที่ติดตาม - ย้ายไป sidebar แล้ว ── */}
        {false && isLoggedIn && followedArtistInfo.size > 0 && (
          <div className="mb-6 rounded-2xl overflow-hidden border border-[var(--border)]">
            <div className="flex items-center justify-between px-4 py-3 bg-[var(--surface-1)] border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <Heart size={14} className="fill-pink-500 text-pink-500" />
                <span className="text-[13px] font-medium">ศิลปินที่ติดตาม</span>
                <span className="text-[11px] text-muted bg-[var(--surface-2)] px-2 py-0.5 rounded-full">
                  {followedArtistInfo.size} คน
                </span>
              </div>
              <button onClick={() => window.location.href = '/artists'}
                className="text-[11px] text-pink-400 flex items-center gap-1">
                จัดการ <ChevronRight size={11} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--surface-2)]">
              {Array.from(followedArtistInfo.entries()).map(([artistId, artist]) => {
                const nextEvent = events
                  .filter(ev => !isPastEvent(ev, today) && ev.artists?.some((a: any) => a.id === artistId))
                  .sort((a,b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())[0]
                const daysLeft = nextEvent ? differenceInDays(parseISO(nextEvent.start_date), today) : null
                const isToday  = daysLeft === 0
                return (
                  <div key={artistId} className="bg-[var(--surface-1)] p-3">
                    <div className="flex items-center gap-3 mb-2 cursor-pointer"
                      onClick={() => { track({ event_type: 'artist_click', entity_id: artistId, entity_name: artist?.name || '' }); window.location.href = `/artists/${artistId}` }}>
                      {artist?.image_url
                        ? <img src={artist.image_url} alt={artist.name} className="w-9 h-9 rounded-full object-cover shrink-0" />
                        : <div className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-[11px] font-medium bg-[var(--surface-2)] text-pink-400">
                            {(artist?.name_en || artist?.name)?.slice(0,2)}
                          </div>
                      }
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium truncate">{artist?.name_en || artist?.name}</p>
                        {artist?.name_en && artist?.name !== artist?.name_en && (
                          <p className="text-[10px] text-muted truncate">{artist?.name}</p>
                        )}
                      </div>
                      <Heart size={10} className="fill-pink-500 text-pink-500 shrink-0" />
                    </div>
                    {nextEvent ? (
                      <div onClick={() => window.location.href = `/events/${nextEvent.slug || nextEvent.id}`}
                        className="p-2 rounded-lg cursor-pointer"
                        style={{ background: isToday ? 'rgba(236,72,153,.08)' : 'rgba(255,255,255,.04)' }}>
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-[10px] font-medium"
                            style={{ color: isToday ? '#EC4899' : daysLeft! <= 7 ? '#F59E0B' : '#A78BFA' }}>
                            {isToday ? 'วันนี้!' : daysLeft === 1 ? 'พรุ่งนี้' : `อีก ${daysLeft} วัน`}
                          </span>
                          {nextEvent.start_time && (
                            <span className="text-[9px] text-muted">{nextEvent.start_time.slice(0,5)}</span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium truncate text-primary">{nextEvent.title}</p>
                        <p className="text-[10px] text-muted truncate">{nextEvent.venue?.name}</p>
                      </div>
                    ) : (
                      <div className="px-2 py-1.5 rounded-lg text-center bg-[var(--surface-2)]">
                        <p className="text-[10px] text-muted">ยังไม่มีงานที่กำลังจะมา</p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── สถานที่ที่ติดตาม - ย้ายไป sidebar แล้ว ── */}
        {false && isLoggedIn && followedVenueIds.size > 0 && (
          <div className="mb-6 rounded-2xl overflow-hidden border border-[var(--border)]">
            <div className="flex items-center justify-between px-4 py-3 bg-[var(--surface-1)] border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <MapPin size={14} className="text-pink-400" />
                <span className="text-[13px] font-medium">สถานที่ที่ติดตาม</span>
                <span className="text-[11px] text-muted">— งานเร็วๆ นี้</span>
              </div>
              <button onClick={() => window.location.href = '/venues'}
                className="text-[11px] text-pink-400 flex items-center gap-1">
                ดูทั้งหมด <ChevronRight size={11} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3">
              {events
                .filter(ev => !isPastEvent(ev, today) && followedVenueIds.has(ev.venue_id))
                .sort((a,b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())
                .slice(0, 6)
                .map(ev => {
                  const start = parseISO(ev.start_date)
                  const todayMidnight = new Date(); todayMidnight.setHours(0,0,0,0)
                  const days  = differenceInDays(start, todayMidnight)
                  return (
                    <div key={ev.id}
                      onClick={() => window.location.href = `/events/${ev.slug || ev.id}`}
                      className="flex items-center gap-3 p-2.5 rounded-xl cursor-pointer bg-[var(--surface-1)] border border-[var(--border)]">
                      <div className="w-9 h-9 rounded-lg shrink-0 flex flex-col items-center justify-center bg-[var(--surface-2)]">
                        <span className="text-[13px] font-medium text-pink-400 leading-none">{format(start,'d')}</span>
                        <span className="text-[8px] text-pink-400 opacity-70 uppercase">{format(start,'MMM',{locale:th})}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-medium truncate">{ev.title}</p>
                        <div className="flex items-center gap-1">
                          <MapPin size={9} className="text-muted shrink-0" />
                          <p className="text-[10px] text-muted truncate">{ev.venue?.name}</p>
                        </div>
                      </div>
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full shrink-0 font-medium"
                        style={{
                          background: days === 0 ? 'rgba(239,68,68,.1)' : days <= 3 ? 'rgba(245,158,11,.1)' : 'rgba(167,139,250,.1)',
                          color:      days === 0 ? '#EF4444' : days <= 3 ? '#F59E0B' : '#A78BFA',
                        }}>
                        {days === 0 ? 'วันนี้!' : `${days}วัน`}
                      </span>
                    </div>
                  )
                })
              }
              {events.filter(ev => !isPastEvent(ev, today) && followedVenueIds.has(ev.venue_id)).length === 0 && (
                <div className="col-span-full py-4 text-center text-[12px] text-muted">
                  ยังไม่มีงานจากสถานที่ที่ติดตาม
                </div>
              )}
            </div>
          </div>
        )}



        {/* FILTER */}

        {tab !== 'venues' && (
          <>
            <LiveTicker
              followedArtistIds={Array.from(followedIds)}
              followedVenueIds={Array.from(followedVenueIds)}
              userProvince={userProvince}
            />
            {/* SEO tagline */}
            <h1 className="text-[11px] font-normal text-muted mb-2 px-0.5">
              🎵 <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>คอนเสิร์ตวันนี้ คอนเสิร์ตใกล้ฉัน</span>
              {' '}— {totalCount.toLocaleString('en-US')} งานทั่วไทย อัปเดตทุกวัน
            </h1>

            {/* Search box — อยู่เหนือ filter bar */}
            <div className="flex items-center gap-3 rounded-xl px-4 py-3 mb-3"
              style={{
                background: 'var(--surface-1)',
                border: '1.5px solid var(--border)',
                transition: 'border-color 0.15s',
              }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            >
              <Search size={16} className="text-muted shrink-0" />
              <input
                value={search}
                onChange={e => { setSearch(e.target.value); setDisplayCount(PAGE_SIZE); trackSearch(e.target.value, filtered.length) }}
                placeholder={tab === 'artists' ? 'ค้นหาศิลปิน...' : tab === 'venues' ? 'ค้นหาสถานที่...' : 'ค้นหางาน ศิลปิน หรือสถานที่...'}
                className="bg-transparent outline-none text-[14px] flex-1 text-primary placeholder:text-muted"
              />
              {search && (
                <button onClick={() => setSearch('')}
                  className="shrink-0 text-muted hover:text-primary transition-colors">
                  <X size={14} />
                </button>
              )}
            </div>

            <FilterBar
              filters={filters}
onChange={(f) => { setFilters(f); setDisplayCount(PAGE_SIZE); if (Object.keys(f).length > 0) track({ event_type: 'filter_used', value: JSON.stringify(f) }) }}

              totalCount={filtered.length}
  userProvince={province}  // ← เพิ่มบรรทัดนี้
            />
          </>
        )}

        {/* LOADING */}

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        )}

        {/* ARTISTS TAB */}
        {!loading && tab === 'artists' && (
          <ArtistsTab
            followedIds={followedIds}
            searchQuery={search}
            onFollowToggle={async (id, name) => {
              if (!isLoggedIn) { window.location.href = '/login'; return }
              const sb2 = createClient()
              if (followedIds.has(id)) {
                await sb2.from('follows').delete().eq('user_id', user!.id).eq('artist_id', id)
                setFollowedIds(prev => { const s = new Set(prev); s.delete(id); return s })
                setFollowedArtistInfo(prev => { const m = new Map(prev); m.delete(id); return m })
              } else {
                await sb2.from('follows').insert({ user_id: user!.id, artist_id: id })
                setFollowedIds(prev => new Set([...prev, id]))
                setFollowedArtistInfo(prev => new Map([...prev, [id, { id, name }]]))
              }
            }}
          />
        )}

        {/* FOLLOWING TAB */}
        {!loading && tab === 'following' && (
          <FollowingTab
            events={events}
            followedIds={followedIds}
            likedIds={likedIds}
            toggleLike={toggleLike}
            attendance={attendance}
            toggleAttendance={toggleAttendance}
            isLoggedIn={isLoggedIn}
          />
        )}

        {/* VENUES TAB */}
        {!loading && tab === 'venues' && (
          <VenuesTab
            followedVenueIds={followedVenueIds}
            searchQuery={search}
            onFollowToggle={async (id) => {
              if (!isLoggedIn) { window.location.href = '/login'; return }
              const sb2 = createClient()
              const isFollowed = followedVenueIds.has(id)
              if (isFollowed) {
                await sb2.from('venue_follows').delete().eq('user_id', user!.id).eq('venue_id', id)
                setFollowedVenueIds(s => { const n = new Set(s); n.delete(id); return n })
                setFollowedVenueInfo(prev => { const m = new Map(prev); m.delete(id); return m })
              } else {
                await sb2.from('venue_follows').insert({ user_id: user!.id, venue_id: id })
                setFollowedVenueIds(s => new Set([...s, id]))
              }
            }}
          />
        )}

        {/* AI */}

        {!loading && tab === 'venues' && (
          <div>

            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-semibold">
                  AI Recommended
                </h2>

                <p className="text-sm text-muted">
                  จากแนวเพลงและศิลปินที่คุณติดตาม
                </p>
              </div>

              <button
                onClick={generateAI}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface-1)] border border-[var(--border)]"
              >
                <RefreshCw
                  size={14}
                  className={
                    aiLoading
                      ? 'animate-spin'
                      : ''
                  }
                />
                สุ่มใหม่
              </button>
            </div>

            {aiLoading ? (
              <div className="py-20 flex justify-center">
                <Loader2 className="animate-spin" />
              </div>
            ) : (
              <div className="space-y-3">
                {aiEvents.map(ev => (
                  <EventRow
                    key={ev.id}
                    event={ev}
                    likedIds={likedIds}
                    toggleLike={toggleLike}
                    attendance={attendance}
                    toggleAttendance={
                      toggleAttendance
                    }
                    followedIds={followedIds}
                    isLoggedIn={isLoggedIn}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW TOGGLE */}
        {!loading && tab !== 'venues' && tab !== 'artists' && (
          <div className="flex items-center justify-end gap-1 mb-1">
            <button onClick={() => setView('list')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-all"
              style={{
                background: view === 'list' ? 'var(--accent-muted)' : 'transparent',
                color: view === 'list' ? 'var(--accent)' : 'var(--text-muted)',
                border: `1px solid ${view === 'list' ? 'var(--accent)' : 'var(--border)'}`,
              }}>
              <List size={13} /> รายการ
            </button>
            <button onClick={() => setView('calendar')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-all"
              style={{
                background: view === 'calendar' ? 'var(--accent-muted)' : 'transparent',
                color: view === 'calendar' ? 'var(--accent)' : 'var(--text-muted)',
                border: `1px solid ${view === 'calendar' ? 'var(--accent)' : 'var(--border)'}`,
              }}>
              <Calendar size={13} /> ปฏิทิน
            </button>
<button
  onClick={() => setShowMap(true)}
  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] border transition-all"
  style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
>
  <MapPin size={12} /> แผนที่
</button>

{showMap && (
  <ConcertMap
    events={events}
    followedIds={followedIds}
    onClose={() => setShowMap(false)}
  />
)}
          </div>
        )}

        {/* CALENDAR VIEW */}
        {!loading && tab !== 'venues' && tab !== 'artists' && view === 'calendar' && (
          <CalendarView
            events={filtered as any}
            likedIds={likedIds}
            onLike={id => toggleLike(id, '')}
          />
        )}

        {/* LIST */}

        {!loading &&
          tab !== 'venues' &&
          tab !== 'artists' &&
          view === 'list' && (
            <div className="flex flex-col gap-2">

              {groups.map(g => (
                <div key={g.label} className="flex flex-col gap-2">
                  <h2 className="text-[13px] font-medium text-muted mt-2 first:mt-0">{g.label}</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {g.evs.map(ev => (
                      <EventRow
                        key={ev.id}
                        event={ev}
                        likedIds={likedIds}
                        toggleLike={toggleLike}
                        attendance={attendance}
                        toggleAttendance={toggleAttendance}
                        followedIds={followedIds}
                        isLoggedIn={isLoggedIn}
                        compact
                      />
                    ))}
                  </div>
                </div>
              ))}

              {/* Load More button (ทุกคน, ครั้งละ PAGE_SIZE) */}
              {displayCount < listAll.length && (
                <button
                  onClick={() => setDisplayCount(n => n + PAGE_SIZE)}
                  className="w-full py-3 rounded-xl text-[13px] font-medium transition-all mt-1"
                  style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', color: 'var(--accent)' }}
                >
                  โหลดเพิ่มเติม ({listAll.length - displayCount} งาน)
                </button>
              )}

              {/* ลิงก์จริงไปหน้ารายการทั้งหมด (ให้ Googlebot ตามได้) */}
              <Link href="/events"
                className="w-full py-3 rounded-xl text-[13px] text-center transition-all"
                style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                ดูงานทั้งหมดที่หน้ารายการ →
              </Link>

              {/* Guest blur CTA */}
              {!isLoggedIn && guestHidden.length > 0 && displayCount >= listAll.length && (
                <div className="relative mt-2">
                  {/* Blur preview — 3 งานแรกที่ซ่อน */}
                  <div style={{ filter: 'blur(4px)', opacity: 0.4, pointerEvents: 'none' }}>
                    {guestHidden.slice(0, 3).map(ev => (
                      <EventRow
                        key={ev.id}
                        event={ev}
                        likedIds={new Set()}
                        toggleLike={() => {}}
                        attendance={new Map()}
                        toggleAttendance={() => {}}
                        followedIds={new Set()}
                        isLoggedIn={false}
                      />
                    ))}
                  </div>
                  {/* CTA overlay */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl"
                    style={{ background: 'linear-gradient(to top, var(--surface-0) 60%, transparent)' }}>
                    <p className="text-[15px] font-medium text-primary">
                      ยังมีอีก {guestHidden.length} งาน
                    </p>
                    <p className="text-[12px] text-muted">Login เพื่อดูงานทั้งหมด</p>
                    <div className="flex gap-2">
                      <a href="/login"
                        className="px-5 py-2.5 rounded-xl text-[13px] font-medium"
                        style={{ background: 'var(--accent)', color: 'white' }}>
                        Login
                      </a>
                      <a href="/login"
                        className="px-5 py-2.5 rounded-xl text-[13px] font-medium"
                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                        สมัครฟรี
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {pastEvents.length > 0 && (
                <>
                  <button
                    onClick={() =>
                      setShowPast(v => !v)
                    }
                    className="w-full py-3 rounded-xl bg-[var(--surface-1)] border border-[var(--border)] text-sm text-muted"
                  >
                    {showPast
                      ? 'ซ่อนงานที่ผ่านมา'
                      : `ดูงานที่ผ่านมา (${pastEvents.length})`}
                  </button>

                  {showPast && (
                    <div className="space-y-3">
                      {pastEvents.map(ev => (
                        <EventRow
                          key={ev.id}
                          event={ev}
                          likedIds={likedIds}
                          toggleLike={toggleLike}
                          attendance={attendance}
                          toggleAttendance={
                            toggleAttendance
                          }
                          followedIds={
                            followedIds
                          }
                          isLoggedIn={
                            isLoggedIn
                          }
                          isPast
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

        </div>
        {/* ── RIGHT: Sidebar ── */}
        <div className="w-64 shrink-0 hidden lg:flex flex-col gap-4 sticky top-16 max-h-[calc(100vh-5rem)] overflow-y-auto pb-4">

          {/* Countdown - Next show from followed artists */}
          {isLoggedIn && (() => {
            const todayStr = format(today, 'yyyy-MM-dd')
            const nextEv = events
              .filter(ev => {
                if (!ev.artists?.some((a: any) => followedIds.has(a.id))) return false
                const endStr = ev.end_date ?? ev.start_date
                return endStr >= todayStr
              })
              .sort((a,b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())[0]
            if (!nextEv) return null
            const isOngoing = nextEv.start_date <= todayStr && (nextEv.end_date ?? nextEv.start_date) >= todayStr
            const daysLeft  = isOngoing ? 0 : differenceInDays(parseISO(nextEv.start_date), today)
            const now       = new Date()
            const hrsLeft   = 23 - now.getHours()
            const minLeft   = 59 - now.getMinutes()
            return (
              <div className="rounded-xl p-4 cursor-pointer"
                onClick={() => window.location.href = `/events/${nextEv.slug || nextEv.id}`}
                style={{ background: 'var(--accent)', border: '1px solid var(--accent)' }}>
                <p className="text-[9px] font-medium tracking-widest mb-1" style={{ color: 'rgba(255,255,255,0.6)' }}>
                  {isOngoing ? 'HAPPENING NOW' : 'NEXT FOR YOU'}
                </p>
                <p className="text-[13px] font-medium text-white mb-2 line-clamp-2">{nextEv.title}</p>
                {isOngoing ? (
                  <p className="text-[12px] font-medium" style={{ color: 'rgba(255,255,255,0.85)' }}>
                    🎵 กำลังจัดอยู่
                    {nextEv.end_date && nextEv.end_date !== nextEv.start_date && (
                      <span style={{ color: 'rgba(255,255,255,0.6)' }}>
                        {' '}· ถึง {format(parseISO(nextEv.end_date), 'd MMM', { locale: th })}
                      </span>
                    )}
                  </p>
                ) : (
                  <div className="flex gap-3">
                    {[
                      { val: daysLeft, label: 'days' },
                      { val: hrsLeft,  label: 'hrs'  },
                      { val: minLeft,  label: 'min'  },
                    ].map(u => (
                      <div key={u.label} className="text-center">
                        <div className="text-[22px] font-medium text-white leading-none">{String(u.val).padStart(2,'0')}</div>
                        <div className="text-[9px]" style={{ color: 'rgba(255,255,255,0.5)' }}>{u.label}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })()}

          {/* Artists you follow */}
          {isLoggedIn && followedArtistInfo.size > 0 && (
            <div className="rounded-xl overflow-hidden"
              style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between px-3 py-2.5 border-b"
                style={{ borderColor: 'var(--border)' }}>
                <span className="text-[10px] font-medium tracking-widest text-muted uppercase">Artists you follow</span>
                <button onClick={() => window.location.href = '/artists'}
                  className="text-[10px]" style={{ color: 'var(--accent)' }}>
                  View all
                </button>
              </div>
              <div className="flex flex-col divide-y" style={{ borderColor: 'var(--border)' }}>
                {Array.from(followedArtistInfo.entries()).slice(0, 5).map(([artistId, artist]) => {
                  const nextEvent = events
                    .filter(ev => !isPastEvent(ev, today) && ev.artists?.some((a: any) => a.id === artistId))
                    .sort((a,b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())[0]
                  const daysLeft = nextEvent ? differenceInDays(parseISO(nextEvent.start_date), today) : null
                  return (
                    <div key={artistId}
                      onClick={() => { track({ event_type: 'artist_click', entity_id: artistId, entity_name: artist?.name || '' }); window.location.href = `/artists/${artist?.slug || artistId}` }}
                      className="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer hover:bg-[var(--surface-2)] transition-colors">
                      {artist?.image_url
                        ? <img src={artist.image_url} alt={artist.name} className="w-8 h-8 rounded-lg object-cover shrink-0" />
                        : <div className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-[10px] font-medium"
                            style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>
                            {(artist?.name_en || artist?.name)?.slice(0,2)}
                          </div>
                      }
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-medium truncate text-primary">{artist?.name_en || artist?.name}</p>
                        <p className="text-[10px] text-muted truncate">
                          {nextEvent ? (daysLeft === 0 ? 'Today!' : `in ${daysLeft} days`) : 'No upcoming shows'}
                        </p>
                      </div>
                      {daysLeft !== null && daysLeft <= 7 && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full shrink-0 font-medium"
                          style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>
                          Soon
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Venues you follow */}
          {isLoggedIn && followedVenueIds.size > 0 && (
            <div className="rounded-xl overflow-hidden"
              style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between px-3 py-2.5 border-b"
                style={{ borderColor: 'var(--border)' }}>
                <span className="text-[10px] font-medium tracking-widest text-muted uppercase">Venues you follow</span>
                <button onClick={() => window.location.href = '/venues'}
                  className="text-[10px]" style={{ color: 'var(--accent)' }}>
                  View all
                </button>
              </div>
              <div className="flex flex-col divide-y" style={{ borderColor: 'var(--border)' }}>
                {Array.from(followedVenueIds).slice(0, 4).map(venueId => {
                  const venueEvents = events.filter(ev => !isPastEvent(ev, today) && ev.venue_id === venueId)
                  const venueInfo = followedVenueInfo.get(venueId)
                  const venueName = venueInfo?.name ?? venueEvents[0]?.venue?.name ?? '—'
                  const venueSlug = venueInfo?.slug || venueId
                  return (
                    <div key={venueId}
                      onClick={() => { track({ event_type: 'venue_click', entity_id: venueId, entity_name: venueName }); window.location.href = `/venues/${venueSlug}` }}
                      className="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer hover:bg-[var(--surface-2)] transition-colors">
                      <div className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center"
                        style={{ background: 'var(--surface-2)' }}>
                        <MapPin size={13} className="text-muted" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-medium truncate text-primary">{venueName}</p>
                        <p className="text-[10px] text-muted">{venueEvents.length} upcoming shows</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

        </div>
        </div>

        {/* ── ข้อความ SEO + งานวันนี้ (server component ส่งมาจาก page.tsx) ── */}
        {tab === 'all' && seo}

      </main>
    </div>
  )
}


// =========================================================
// SKELETON LOADER
// =========================================================

function SkeletonCard() {
  return (
    <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
      <div className="flex" style={{ background: 'var(--surface-1)', minHeight: 90 }}>
        {/* Date placeholder */}
        <div className="shrink-0 flex flex-col items-center justify-center border-r border-[var(--border)] bg-[var(--surface-1)]" style={{ width: 64 }}>
          <div className="w-7 h-5 rounded mb-1" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
          <div className="w-5 h-3 rounded" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
        </div>
        {/* Body placeholder */}
        <div className="flex-1 p-3 min-w-0">
          <div className="flex gap-1.5 mb-2">
            <div className="w-10 h-4 rounded-full" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
            <div className="w-14 h-4 rounded-full" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
          </div>
          <div className="w-3/4 h-4 rounded mb-2" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
          <div className="w-1/2 h-3 rounded mb-2" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
          <div className="w-2/3 h-3 rounded" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
        </div>
        {/* Right placeholder */}
        <div className="shrink-0 border-l border-[var(--border)] p-2.5 flex flex-col items-end justify-between" style={{ width: 80 }}>
          <div className="w-10 h-4 rounded" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
          <div className="w-8 h-8 rounded-lg" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
        </div>
      </div>
    </div>
  )
}

// =========================================================
// EVENT ROW
// =========================================================

function EventRow({
  event,
  likedIds,
  toggleLike,
  attendance,
  toggleAttendance,
  followedIds,
  isLoggedIn,
  isPast,
  compact,
}: any) {

  const start = parseISO(event.start_date)
  const liked = likedIds.has(event.id)
  const attendStatus = attendance.get(event.id) || null
  const isFollowed = event.artists?.some((a: any) => followedIds.has(a.id))
  const featured = event.featured_type
  // งานไม่มีโปสเตอร์ + มีศิลปินคนเดียว (เช่น ร้าน/Pub/Bar) → ใช้รูปศิลปินเป็นปก
  const poster   = event.poster_url || (event.artists?.length === 1 ? event.artists[0]?.image_url : null) || null

  function goDetail() { // แค่ track (การนำทางทำโดย <Link> ด้านล่าง)
    track({
      event_type: 'event_click',
      entity_id: event.id,
      entity_name: event.title,
      page: '/',
    })
  }

  // Social proof counts + interaction state (Logic A: เลือกได้แค่อย่างเดียว)
  const [goingCount,      setGoingCount]      = useState<number>(0)
  const [interestedCount, setInterestedCount] = useState<number>(0)
  const [myType,          setMyType]          = useState<'interested'|'going'|null>(null)
  const sb2 = createClient()

  useEffect(() => {
    if (isPast) return
    sb2.from('event_interactions')
      .select('type, user_id')
      .eq('event_id', event.id)
      .then(({ data }) => {
        if (!data) return
        setGoingCount(data.filter((r: any) => r.type === 'going').length)
        setInterestedCount(data.filter((r: any) => r.type === 'interested').length)
        if (isLoggedIn) {
          const sb3 = createClient()
          sb3.auth.getUser().then(({ data: { user } }) => {
            if (!user) return
            const mine = data.find((r: any) => r.user_id === user.id)
            setMyType(mine?.type ?? null)
          })
        }
      })
  }, [event.id])

  async function toggleInteraction(type: 'interested' | 'going') {
    if (!isLoggedIn) { window.location.href = '/login'; return }
    const sb3 = createClient()
    const { data: { user } } = await sb3.auth.getUser()
    if (!user) return

    const prev = myType
    const isSame = prev === type

    // optimistic update
    if (prev === 'interested') setInterestedCount(n => Math.max(0, n-1))
    if (prev === 'going')      setGoingCount(n => Math.max(0, n-1))
    if (!isSame && type === 'interested') setInterestedCount(n => n+1)
    if (!isSame && type === 'going')      setGoingCount(n => n+1)
    setMyType(isSame ? null : type)

    try {
      if (isSame) {
        await sb3.from('event_interactions').delete()
          .eq('event_id', event.id).eq('user_id', user.id)
      } else {
        await sb3.from('event_interactions').upsert(
          { event_id: event.id, user_id: user.id, type },
          { onConflict: 'event_id,user_id' }
        )
      }
    } catch {
      // rollback
      setMyType(prev)
      if (prev === 'interested') setInterestedCount(n => n+1)
      if (prev === 'going')      setGoingCount(n => n+1)
      if (!isSame && type === 'interested') setInterestedCount(n => Math.max(0, n-1))
      if (!isSame && type === 'going')      setGoingCount(n => Math.max(0, n-1))
    }
  }

  return (
    <div
      className={cn('relative rounded-2xl overflow-hidden flex flex-col', isPast ? 'opacity-40' : 'cursor-pointer transition-all hover:scale-[1.01]')}
      style={{
        border: featured === 'partner'   ? '1.5px solid #EF9F27'
               : featured === 'wvrn_picks' ? '1.5px solid #7C3AED'
               : '1px solid var(--border)',
      }}>

      {/* ลิงก์จริงคลุมทั้งการ์ด (Google ตามได้) — ปุ่มด้านในใช้ relative z-10 ให้กดได้ตามปกติ */}
      {!isPast && (
        <Link href={`/events/${event.slug || event.id}`} onClick={goDetail}
          className="absolute inset-0 z-[1]">
          <span className="sr-only">{event.title}</span>
        </Link>
      )}

      {/* ── PARTNER: Style C — hero poster full width ── */}
      {featured === 'partner' && (
        <>
          {/* Banner */}
          <div style={{ background: '#EF9F27', padding: '4px 14px', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#412402', letterSpacing: '.06em' }}>⭐ EVENT PARTNER</span>
            <span style={{ fontSize: 10, color: '#633806', marginLeft: 'auto' }}>WVRN Partner</span>
          </div>

          {/* Hero poster */}
          <div style={{ position: 'relative', height: 130, background: 'var(--surface-2)', overflow: 'hidden' }}>
            {poster ? (
              <img src={poster} alt={event.title}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            ) : (
              <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #1a0a2e, #3d1a5e)' }} />
            )}
            {/* Gradient overlay */}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,.65) 0%, transparent 55%)' }} />
            {/* Title on image */}
            <div style={{ position: 'absolute', bottom: 10, left: 14, right: 14 }}>
              <p style={{ fontSize: 15, fontWeight: 600, color: '#fff', margin: 0, lineHeight: 1.3 }}>{event.title}</p>
              {event.artists?.length > 0 && (
                <p style={{ fontSize: 11, color: 'rgba(255,255,255,.75)', margin: '2px 0 0' }}>
                  {event.artists.slice(0, 3).map((a: any) => a.name_en || a.name).join(' · ')}
                </p>
              )}
            </div>
            {/* Date badge */}
            <div style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,.6)', borderRadius: 8, padding: '4px 8px', textAlign: 'center', backdropFilter: 'blur(4px)' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#EF9F27', lineHeight: 1 }}>{format(start, 'd')}</div>
              <div style={{ fontSize: 8, color: '#EF9F27', textTransform: 'uppercase', opacity: .8 }}>{format(start, 'MMM')}</div>
              {untilLabel(event) && <div style={{ fontSize: 8, color: '#EF9F27', opacity: .9, marginTop: 2, whiteSpace: 'nowrap' }}>{untilLabel(event)}</div>}
            </div>
          </div>

          {/* Footer */}
          <div style={{ background: 'var(--surface-1)', padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '0.5px solid var(--border)' }}>
            <div>
              {event.venue?.name && (
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={11} /> {event.venue.name}
                </span>
              )}
              <span style={{ fontSize: 12, fontWeight: 600, color: '#EF9F27' }}>
                {event.is_free ? 'ฟรี' : event.ticket_price_min ? `฿${Number(event.ticket_price_min).toLocaleString()}` : 'TBA'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, position: 'relative', zIndex: 10 }}>
              {event.ticket_url && (
                <a href={event.ticket_url} target="_blank" rel="noopener noreferrer"
                  onClick={e => { e.stopPropagation(); track({ event_type: 'ticket_click', entity_id: event.id, entity_name: event.title, value: event.ticket_url || '' }) }}
                  style={{ background: 'var(--accent)', color: '#fff', fontSize: 12, fontWeight: 500, padding: '6px 14px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Ticket size={13} /> ซื้อบัตร
                </a>
              )}
              <button onClick={e => { e.stopPropagation(); window.open(googleCalendarUrl(event), '_blank') }}
                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', padding: '6px 10px', borderRadius: 8, display: 'flex', alignItems: 'center' }}>
                <CalendarPlus size={13} className="text-muted" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── WVRN PICKS banner ── */}
      {featured === 'wvrn_picks' && (
        <div style={{ background: '#7C3AED', padding: '4px 14px', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: '#EEEDFE', letterSpacing: '.06em' }}>⚡ WVRN PICKS</span>
          <span style={{ fontSize: 10, color: '#CECBF6', marginLeft: 'auto' }}>แนะนำโดย WVRN</span>
        </div>
      )}

      {/* ── Normal card body (WVRN Picks + regular) ── */}
      {featured !== 'partner' && !compact && (
      <div className="flex" style={{ background: 'var(--surface-1)', minHeight: 90 }}>

        {/* POSTER / DATE */}
        {poster ? (
          <div className="relative shrink-0" style={{ width: 90 }}>
            <img src={poster} alt={event.title}
              className="w-full h-full object-cover"
              style={{ display: 'block', minHeight: 90 }} />
            {/* Date overlay */}
            <div style={{
              position: 'absolute', top: 6, left: 6,
              background: 'rgba(0,0,0,.7)', borderRadius: 8,
              padding: '3px 7px', textAlign: 'center', backdropFilter: 'blur(4px)',
            }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#f472b6', lineHeight: 1 }}>
                {format(start, 'd')}
              </div>
              <div style={{ fontSize: 8, color: '#a1a1aa', textTransform: 'uppercase' }}>
                {format(start, 'MMM')}
              </div>
              {untilLabel(event) && <div style={{ fontSize: 8, color: '#f472b6', marginTop: 2, whiteSpace: 'nowrap' }}>{untilLabel(event)}</div>}
            </div>
          </div>
        ) : (
          <div className="shrink-0 flex flex-col items-center justify-center border-r border-[var(--border)] bg-[var(--surface-1)]"
            style={{ width: 64 }}>
            <div className="text-2xl font-bold text-pink-500">{format(start, 'd')}</div>
            <div className="text-xs uppercase text-muted">{format(start, 'MMM')}</div>
            {untilLabel(event) && <div className="text-[10px] text-pink-400 mt-0.5 whitespace-nowrap">{untilLabel(event)}</div>}
          </div>
        )}

        {/* BODY */}
        <div className="flex-1 p-3 min-w-0">
          <div className="flex flex-wrap gap-1.5 mb-1.5">
            {isFollowed && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-400">ติดตาม</span>
            )}
            {event.genres?.slice(0, 2).map((g: string) => (
              <span key={g} className={cn('text-[10px] px-2 py-0.5 rounded-full', genreTagClass(g))}>{g}</span>
            ))}
          </div>

          <h3 className="font-semibold text-[14px] leading-tight truncate text-primary mb-0.5">
            {event.title}
          </h3>

          {event.artists?.length > 0 && (
            <div className="flex items-center gap-1.5 mt-1">
              <div className="flex items-center">
                {event.artists.slice(0, 4).map((a: any, i: number) => (
                  <div key={a.id} style={{ marginLeft: i === 0 ? 0 : -7, zIndex: 4 - i, position: 'relative', width: 22, height: 22, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, border: '1.5px solid var(--surface-1)', background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {a.image_url
                      ? <img src={a.image_url} alt={a.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', flexShrink: 0 }} />
                      : <span style={{ fontSize: 8, fontWeight: 500, color: 'var(--accent)', lineHeight: 1 }}>
                          {(a.name_en || a.name).slice(0, 2)}
                        </span>
                    }
                  </div>
                ))}
                {event.artists.length > 4 && (
                  <div style={{ marginLeft: -7, zIndex: 0, position: 'relative', width: 22, height: 22, borderRadius: '50%', border: '1.5px solid var(--surface-1)', background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 7, fontWeight: 500, color: 'var(--text-secondary)' }}>
                    +{event.artists.length - 4}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-muted truncate">
                {event.artists.slice(0, 2).map((a: any) => a.name_en || a.name).join(', ')}
                {event.artists.length > 2 && ` และอีก ${event.artists.length - 2}`}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-2 text-[11px] text-muted">
            {event.venue && (
              <span className="flex items-center gap-1"><MapPin size={11} />{event.venue.name}</span>
            )}
            {event.start_time && (
              <span className="flex items-center gap-1"><Clock size={11} />{event.start_time.slice(0,5)}</span>
            )}
          </div>

          {/* ปุ่ม สนใจ / จะไป */}
          {!isPast && (
            <div className="relative z-10 flex gap-1.5 mt-2" onClick={e => e.stopPropagation()}>
              <button
                onClick={e => { e.stopPropagation(); toggleInteraction('interested') }}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] transition-all"
                style={{
                  border: `0.5px solid ${myType === 'interested' ? '#EC4899' : 'var(--border)'}`,
                  background: myType === 'interested' ? 'rgba(236,72,153,.1)' : 'var(--surface-2)',
                  color: myType === 'interested' ? '#EC4899' : 'var(--text-secondary)',
                }}>
                <Heart size={11} fill={myType === 'interested' ? '#EC4899' : 'none'} />
                สนใจ{interestedCount > 0 && <span className="opacity-70 ml-0.5">· {interestedCount}</span>}
              </button>
              <button
                onClick={e => { e.stopPropagation(); toggleInteraction('going') }}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] transition-all"
                style={{
                  border: `0.5px solid ${myType === 'going' ? '#10B981' : 'var(--border)'}`,
                  background: myType === 'going' ? 'rgba(16,185,129,.1)' : 'var(--surface-2)',
                  color: myType === 'going' ? '#10B981' : 'var(--text-secondary)',
                }}>
                <Users size={11} />
                จะไป{goingCount > 0 && <span className="opacity-70 ml-0.5">· {goingCount}</span>}
              </button>
            </div>
          )}
        </div>

        {/* RIGHT */}
        <div className="shrink-0 border-l border-[var(--border)] flex flex-col" style={{ width: 72 }}>
          {/* ราคา */}
          <div className="px-2 pt-2.5 pb-1.5 text-[11px] font-semibold leading-tight text-center"
            style={{ color: featured === 'partner' ? '#EF9F27' : featured === 'wvrn_picks' ? '#A78BFA' : 'var(--accent)' }}>
            {formatPrice(event)}
          </div>

          {/* ซื้อบัตร */}
          {event.ticket_url && !isPast ? (
            <a href={event.ticket_url} target="_blank" rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="relative z-10 flex-1 flex flex-col items-center justify-center gap-0.5 transition-all border-t border-[var(--border)]"
              style={{ background: 'var(--accent)' }}
              title="ซื้อบัตร">
              <Ticket size={13} style={{ color: 'white' }} />
              <span className="text-[8px] font-medium" style={{ color: 'white' }}>ซื้อบัตร</span>
            </a>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-0.5 border-t border-[var(--border)] cursor-not-allowed"
              style={{ background: 'var(--surface-2)', opacity: 0.4 }}>
              <Ticket size={13} className="text-muted" />
              <span className="text-[8px] text-muted">ซื้อบัตร</span>
            </div>
          )}

          {/* ปฏิทิน */}
          {!isPast ? (
            <button
              onClick={e => { e.stopPropagation(); window.open(googleCalendarUrl(event), '_blank') }}
              className="relative z-10 flex-1 flex flex-col items-center justify-center gap-0.5 border-t border-[var(--border)] transition-all hover:bg-[var(--surface-2)]"
              title="เพิ่มในปฏิทิน">
              <CalendarPlus size={13} className="text-muted" />
              <span className="text-[8px] text-muted">ปฏิทิน</span>
            </button>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-0.5 border-t border-[var(--border)] cursor-not-allowed"
              style={{ opacity: 0.4 }}>
              <CalendarPlus size={13} className="text-muted" />
              <span className="text-[8px] text-muted">ปฏิทิน</span>
            </div>
          )}
        </div>

      </div>
      )}

      {/* ── Compact (grid 3 คอลัมน์): รูปเต็มการ์ด ตัวหนังสืออยู่บนรูป ── */}
      {featured !== 'partner' && compact && (
      <div className="relative flex-1" style={{ minHeight: 340, background: 'linear-gradient(135deg, #1a0a2e, #3d1a5e)' }}>
        {/* รูปเต็มการ์ด */}
        {poster
          ? <img src={poster} alt={event.title} className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: 'center 25%' }} />
          : <div className="absolute inset-0 flex items-start justify-center pt-16">
              <Music size={44} style={{ color: '#fff', opacity: .18 }} />
            </div>}
        {/* ไล่สีดำด้านล่าง ให้ตัวหนังสืออ่านออก */}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.92) 0%, rgba(0,0,0,.7) 38%, rgba(0,0,0,.15) 68%, transparent 100%)' }} />

        {/* ป้ายวันที่ */}
        <div style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,.7)', borderRadius: 8, padding: '4px 8px', textAlign: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#f472b6', lineHeight: 1 }}>{format(start, 'd')}</div>
          <div style={{ fontSize: 9, color: '#d4d4d8', textTransform: 'uppercase' }}>{format(start, 'MMM')}</div>
          {untilLabel(event) && <div style={{ fontSize: 9, color: '#f472b6', marginTop: 2, whiteSpace: 'nowrap' }}>{untilLabel(event)}</div>}
        </div>
        {(featured === 'wvrn_picks' || isFollowed) && (
          <div className="absolute top-2 right-2 flex gap-1">
            {isFollowed && <span style={{ background: 'rgba(236,72,153,.85)', color: '#fff', fontSize: 9, fontWeight: 600, borderRadius: 6, padding: '2px 6px' }}>ติดตาม</span>}
            {featured === 'wvrn_picks' && <span style={{ background: '#7C3AED', color: '#EEEDFE', fontSize: 9, fontWeight: 700, borderRadius: 6, padding: '2px 6px' }}>⚡ PICKS</span>}
          </div>
        )}

        {/* เนื้อหาบนรูป */}
        <div className="absolute left-0 right-0 bottom-0 p-3 min-w-0">
          <h3 className="font-semibold text-[15px] leading-snug mb-1"
            style={{ color: '#fff', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>
            {event.title}
          </h3>
          {event.artists?.length > 0 && (
            <p className="text-[12px] truncate" style={{ color: 'rgba(255,255,255,.8)' }}>
              {event.artists.slice(0, 2).map((a: any) => a.name_en || a.name).join(', ')}
              {event.artists.length > 2 && ` และอีก ${event.artists.length - 2}`}
            </p>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11px]" style={{ color: 'rgba(255,255,255,.7)' }}>
            {event.venue && <span className="flex items-center gap-1 min-w-0"><MapPin size={11} className="shrink-0" /><span className="truncate">{event.venue.name}</span></span>}
            {event.start_time && <span className="flex items-center gap-1"><Clock size={11} />{event.start_time.slice(0,5)}</span>}
          </div>

          {/* ปุ่ม + ราคา */}
          <div className="flex items-center justify-between gap-2 mt-2.5">
            <span className="text-[13px] font-semibold" style={{ color: featured === 'wvrn_picks' ? '#C4B5FD' : '#f9a8d4' }}>
              {formatPrice(event)}
            </span>
            {!isPast && (
              <div className="relative z-10 flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                <button
                  onClick={e => { e.stopPropagation(); toggleInteraction('interested') }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px]"
                  style={{
                    border: `0.5px solid ${myType === 'interested' ? '#EC4899' : 'rgba(255,255,255,.35)'}`,
                    background: myType === 'interested' ? 'rgba(236,72,153,.35)' : 'rgba(0,0,0,.45)',
                    color: myType === 'interested' ? '#f9a8d4' : '#fff', backdropFilter: 'blur(4px)',
                  }} title="สนใจ">
                  <Heart size={12} fill={myType === 'interested' ? '#EC4899' : 'none'} />
                  {interestedCount > 0 && <span>{interestedCount}</span>}
                </button>
                <button
                  onClick={e => { e.stopPropagation(); toggleInteraction('going') }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px]"
                  style={{
                    border: `0.5px solid ${myType === 'going' ? '#10B981' : 'rgba(255,255,255,.35)'}`,
                    background: myType === 'going' ? 'rgba(16,185,129,.35)' : 'rgba(0,0,0,.45)',
                    color: myType === 'going' ? '#6ee7b7' : '#fff', backdropFilter: 'blur(4px)',
                  }} title="จะไป">
                  <Users size={12} />
                  {goingCount > 0 && <span>{goingCount}</span>}
                </button>
                <button
                  onClick={e => { e.stopPropagation(); window.open(googleCalendarUrl(event), '_blank') }}
                  className="px-2 py-1 rounded-lg"
                  style={{ border: '0.5px solid rgba(255,255,255,.35)', background: 'rgba(0,0,0,.45)', color: '#fff', backdropFilter: 'blur(4px)' }}
                  title="เพิ่มในปฏิทิน">
                  <CalendarPlus size={12} />
                </button>
                {event.ticket_url && (
                  <a href={event.ticket_url} target="_blank" rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium"
                    style={{ background: 'var(--accent)', color: '#fff' }} title="ซื้อบัตร">
                    <Ticket size={12} />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  )
}

// ── FollowingTab ─────────────────────────────────────────────
function FollowingTab({ events, followedIds, likedIds, toggleLike, attendance, toggleAttendance, isLoggedIn }: {
  events: any[]
  followedIds: Set<string>
  likedIds: Set<string>
  toggleLike: (id: string, name: string) => void
  attendance: Record<string, string>
  toggleAttendance: (id: string) => void
  isLoggedIn: boolean
}) {
  const todayLocal = format(new Date(), 'yyyy-MM-dd')
  const weekEnd = new Date(); weekEnd.setHours(0,0,0,0); weekEnd.setDate(weekEnd.getDate() + 7)
  const monthEnd = new Date(); monthEnd.setHours(0,0,0,0); monthEnd.setDate(monthEnd.getDate() + 30)

  const followingEvents = events
    .filter(ev => ev.artists?.some((a: any) => followedIds.has(a.id)))
    .sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())

  if (followedIds.size === 0) {
    return (
      <div className="rounded-xl p-10 text-center" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
        <p className="text-[32px] mb-3">🎵</p>
        <p className="text-[15px] font-medium text-primary mb-1">ยังไม่ได้ติดตามศิลปินคนไหน</p>
        <p className="text-[13px] text-muted">ไปติดตามศิลปินที่ชอบ แล้วงานของพวกเขาจะมาแสดงที่นี่</p>
      </div>
    )
  }

  if (followingEvents.length === 0) {
    return (
      <div className="rounded-xl p-10 text-center" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
        <p className="text-[32px] mb-3">📅</p>
        <p className="text-[15px] font-medium text-primary mb-1">ยังไม่มีงานที่กำลังจะมา</p>
        <p className="text-[13px] text-muted">ศิลปินที่คุณติดตามยังไม่มีงานในระบบ</p>
      </div>
    )
  }

  // แบ่งกลุ่มตามช่วงเวลา
  const todayEvs    = followingEvents.filter(ev => ev.start_date === todayLocal)
  const weekEvs     = followingEvents.filter(ev => ev.start_date > todayLocal && ev.start_date <= format(weekEnd, 'yyyy-MM-dd'))
  const monthEvs    = followingEvents.filter(ev => ev.start_date > format(weekEnd, 'yyyy-MM-dd') && ev.start_date <= format(monthEnd, 'yyyy-MM-dd'))
  const laterEvs    = followingEvents.filter(ev => ev.start_date > format(monthEnd, 'yyyy-MM-dd'))

  const sections = [
    { label: '📅 วันนี้',      evs: todayEvs },
    { label: '📅 สัปดาห์นี้',  evs: weekEvs  },
    { label: '📅 เดือนนี้',    evs: monthEvs },
    { label: '📅 หลังจากนั้น', evs: laterEvs },
  ].filter(s => s.evs.length > 0)

  return (
    <div className="flex flex-col gap-6">
      {sections.map(section => (
        <div key={section.label}>
          <h3 className="text-[13px] font-medium text-muted mb-2">{section.label}</h3>
          <div className="flex flex-col gap-2">
            {section.evs.map(ev => (
              <EventRow
                key={ev.id}
                event={ev}
                likedIds={likedIds}
                toggleLike={toggleLike}
                attendance={attendance}
                toggleAttendance={toggleAttendance}
                followedIds={followedIds}
                isLoggedIn={isLoggedIn}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── ArtistsTab ──────────────────────────────────────────────
function ArtistsTab({ followedIds, onFollowToggle, searchQuery = '' }: { followedIds: Set<string>; onFollowToggle: (id: string, name: string) => void; searchQuery?: string }) {
  const [artists, setArtists] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const search = searchQuery
  const sb = createClient()

  useEffect(() => {
    sb.from('artists').select('id,name,name_en,slug,image_url,genres,follower_count')
      .order('follower_count', { ascending: false })
      .then(({ data }) => { setArtists(data || []); setLoading(false) })
  }, [])

  const filtered = artists.filter(a =>
    !search || a.name?.toLowerCase().includes(search.toLowerCase()) ||
    (a.name_en ?? '').toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div>
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-[var(--surface-1)] border border-[var(--border)]">
              <div className="w-10 h-10 rounded-full shrink-0" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <div className="w-3/4 h-3.5 rounded" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
                <div className="w-1/2 h-3 rounded" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
              </div>
              <div className="w-8 h-8 rounded-lg shrink-0" style={{ background: 'var(--surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }} />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {filtered.map(artist => {
            const followed = followedIds.has(artist.id)
            return (
              <div key={artist.id}
                className="flex items-center gap-3 p-3 rounded-xl bg-[var(--surface-1)] border border-[var(--border)]">
                {artist.image_url
                  ? <img src={artist.image_url} alt={artist.name} className="w-10 h-10 rounded-full object-cover shrink-0" />
                  : <div className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-[12px] font-medium bg-[var(--surface-2)] text-pink-400">
                      {(artist.name_en || artist.name).slice(0,2)}
                    </div>
                }
                <Link href={`/artists/${artist.slug || artist.id}`} className="flex-1 min-w-0 block" onClick={() => track({ event_type: 'artist_click', entity_id: artist.id, entity_name: artist.name })}>
                  <p className="text-[13px] font-medium text-primary truncate">{artist.name_en || artist.name}</p>
                  {artist.name_en && artist.name !== artist.name_en && (
                    <p className="text-[10px] text-muted truncate">{artist.name}</p>
                  )}
                  {artist.follower_count > 0 && (
                    <p className="text-[10px] text-muted">{artist.follower_count} followers</p>
                  )}
                </Link>
                <button
                  onClick={e => { e.stopPropagation(); onFollowToggle(artist.id, artist.name) }}
                  className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0 transition-all"
                  style={{ background: followed ? '#E8003A' : 'var(--surface-2)', border: followed ? 'none' : '1px solid var(--border)' }}>
                  <Heart size={16} style={{ color: followed ? 'white' : 'var(--accent)', fill: followed ? 'white' : 'none' }} />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── VenuesTab ──────────────────────────────────────────────
function VenuesTab({ followedVenueIds, onFollowToggle, searchQuery = '' }: { followedVenueIds: Set<string>; onFollowToggle: (id: string) => void; searchQuery?: string }) {
  const [venues,     setVenues]     = useState<any[]>([])
  const [venueCategories, setVenueCategories] = useState<any[]>([])
  const [activeCat,  setActiveCat]  = useState<string>('')
  const [loading,    setLoading]    = useState(true)
  const search = searchQuery
  const sb = createClient()

  useEffect(() => {
    Promise.all([
      sb.from('venues')
        .select('id,name,slug,province,image_url,follower_count,event_count,category_id')
        .is('deleted_at', null)
        .order('follower_count', { ascending: false }),
      sb.from('venue_categories')
        .select('id,name,name_th')
        .order('sort_order'),
    ]).then(([venueRes, catRes]) => {
      setVenues(venueRes.data || [])
      // เรียง categories ตามจำนวน venue เยอะสุดก่อน
      const venues = venueRes.data || []
      const sorted = (catRes.data || []).sort((a: any, b: any) => {
        const countA = venues.filter((v: any) => v.category_id === a.id).length
        const countB = venues.filter((v: any) => v.category_id === b.id).length
        return countB - countA
      })
      setVenueCategories(sorted)
      setLoading(false)
    })
  }, [])

  const followed = venues.filter(v => followedVenueIds.has(v.id))
  const others   = venues.filter(v => !followedVenueIds.has(v.id))
  const filtered = (arr: any[]) => arr.filter(v => {
    const matchSearch = !search ||
      v.name?.toLowerCase().includes(search.toLowerCase()) ||
      v.province?.toLowerCase().includes(search.toLowerCase())
    const matchCat = !activeCat || v.category_id === activeCat
    return matchSearch && matchCat
  })

  const VenueCard = ({ venue }: { venue: any }) => {
    const isFollowed = followedVenueIds.has(venue.id)
    return (
      <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--surface-1)] border border-[var(--border)]">
        {venue.image_url
          ? <img src={venue.image_url} alt={venue.name} className="w-10 h-10 rounded-lg object-cover shrink-0" />
          : <div className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center bg-[var(--surface-2)]">
              <MapPin size={16} style={{ color: 'var(--accent)' }} />
            </div>
        }
        <Link href={`/venues/${venue.slug || venue.id}`} className="flex-1 min-w-0 block" onClick={() => track({ event_type: 'venue_click', entity_id: venue.id, entity_name: venue.name })}>
          <p className="text-[13px] font-medium text-primary truncate">{venue.name}</p>
          {venue.province && <p className="text-[11px] text-muted truncate">{venue.province}</p>}
        </Link>
        <button onClick={e => { e.stopPropagation(); onFollowToggle(venue.id) }}
          className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0 transition-all"
          style={{ background: isFollowed ? '#E8003A' : 'var(--surface-2)', border: isFollowed ? 'none' : '1px solid var(--border)' }}>
          <Heart size={16} style={{ color: isFollowed ? 'white' : 'var(--accent)', fill: isFollowed ? 'white' : 'none' }} />
        </button>
      </div>
    )
  }

  return (
    <div>
      {/* Category filter badges — เฉพาะ VenuesTab */}
      {!loading && venueCategories.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto scrollbar-none mb-3 pb-1">
          <button onClick={() => setActiveCat('')}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] transition-all shrink-0 border"
            style={{
              background: !activeCat ? 'var(--accent-muted)' : 'var(--surface-1)',
              color: !activeCat ? 'var(--accent)' : 'var(--text-secondary)',
              borderColor: !activeCat ? 'var(--accent)' : 'var(--border)',
              fontWeight: !activeCat ? 500 : 400,
            }}>
            ทั้งหมด
          </button>
          {venueCategories.map(c => {
            const count = venues.filter(v => v.category_id === c.id).length
            if (count === 0) return null
            return (
              <button key={c.id}
                onClick={() => setActiveCat(activeCat === c.id ? '' : c.id)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] transition-all shrink-0 border"
                style={{
                  background: activeCat === c.id ? 'var(--accent-muted)' : 'var(--surface-1)',
                  color: activeCat === c.id ? 'var(--accent)' : 'var(--text-secondary)',
                  borderColor: activeCat === c.id ? 'var(--accent)' : 'var(--border)',
                  fontWeight: activeCat === c.id ? 500 : 400,
                }}>
                {c.name_th || c.name}
                <span className="text-[10px] opacity-60">({count})</span>
              </button>
            )
          })}
        </div>
      )}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-[var(--surface-1)] border border-[var(--border)]">
              <div className="w-10 h-10 rounded-lg shrink-0" style={{ background: 'var(--surface-2)' }} />
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <div className="w-3/4 h-3.5 rounded" style={{ background: 'var(--surface-2)' }} />
                <div className="w-1/2 h-3 rounded" style={{ background: 'var(--surface-2)' }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* ติดตามอยู่ */}
          {followed.length > 0 && filtered(followed).length > 0 && (
            <div>
              <p className="text-[10px] font-medium text-muted uppercase tracking-widest mb-2">ติดตามอยู่</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {filtered(followed).map(v => <VenueCard key={v.id} venue={v} />)}
              </div>
            </div>
          )}
          {/* สถานที่ทั้งหมด */}
          <div>
            {followed.length > 0 && <p className="text-[10px] font-medium text-muted uppercase tracking-widest mb-2">สถานที่ทั้งหมด</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filtered(others).map(v => <VenueCard key={v.id} venue={v} />)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
