// app/artists/[slug]/ArtistDetailClient.tsx
'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/layout/Navbar'
import { createClient } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import {
  Heart, Instagram, Facebook, Globe, Building2,
  MapPin, Clock, ChevronRight, Music, ExternalLink, Flame, Loader2,
} from 'lucide-react'
import { cn, genreTagClass, formatPrice } from '@/lib/utils'
import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { th } from 'date-fns/locale'
import toast from 'react-hot-toast'
import BackButton from '@/components/ui/BackButton'

// ป้ายนับถอยหลัง: วันนี้ / พรุ่งนี้ / อีก N วัน (อิงวันที่ตามเวลากรุงเทพ)
function dayBadge(startDate: string, today: string): { text: string; level: 0 | 1 | 2 } | null {
  const n = differenceInCalendarDays(parseISO(startDate), parseISO(today))
  if (n === 0) return { text: 'วันนี้', level: 0 }
  if (n === 1) return { text: 'พรุ่งนี้', level: 1 }
  if (n > 1)  return { text: `อีก ${n} วัน`, level: 2 }
  return null
}

function TikTokIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.75a8.27 8.27 0 004.83 1.55V6.86a4.85 4.85 0 01-1.06-.17z"/>
    </svg>
  )
}

interface Props {
  artist: any
  initialEvents: any[]
}

export default function ArtistDetailClient({ artist, initialEvents }: Props) {
  const router  = useRouter()
  const { user } = useAuth()
  const sb = createClient()

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }) // YYYY-MM-DD เวลาไทย
  // งานหลายวันที่กำลังจัดอยู่ (start < วันนี้ <= end) ถือเป็นงานที่กำลังจะมา/กำลังจัด ไม่ใช่งานที่ผ่านมา
  const lastDay  = (ev: any) => ev.end_date || ev.start_date
  const upcoming = initialEvents.filter(ev => lastDay(ev) >= today).sort((a, b) => a.start_date.localeCompare(b.start_date))
  const past     = initialEvents.filter(ev => lastDay(ev) <  today).sort((a, b) => b.start_date.localeCompare(a.start_date))
  const [showPast, setShowPast] = useState(false)
  const [followed, setFollowed] = useState(false)
  const [news,     setNews]     = useState<any[]>([])
  const [lightbox, setLightbox] = useState(false)

  const label    = artist.label
  const labelUrl = label?.website_url || label?.facebook_url || artist.label_url
  const labelName = label?.name || 'ค่ายเพลง'

  const socials = [
    { url: artist.instagram_url, icon: <Instagram size={16} />, label: 'Instagram', color: '#E1306C' },
    { url: artist.facebook_url,  icon: <Facebook  size={16} />, label: 'Facebook',  color: '#1877F2' },
    { url: artist.tiktok_url,    icon: <TikTokIcon size={16} />, label: 'TikTok',  color: '#010101' },
    { url: artist.website_url,   icon: <Globe      size={16} />, label: 'Website', color: 'var(--accent)' },
    { url: labelUrl,             icon: <Building2  size={16} />, label: labelName, color: 'var(--text-muted)' },
  ].filter(s => s.url)

  // Load news + follow status (lazy)
  useEffect(() => {
    if (!artist?.id) return

    // news
    sb.from('artist_news')
      .select('*')
      .eq('artist_id', artist.id)
      .order('published_at', { ascending: false })
      .limit(3)
      .then(({ data }) => setNews(data || []))
  }, [artist?.id])

  // Check follow
  useEffect(() => {
    if (!user || !artist?.id) { setFollowed(false); return }
    sb.from('follows').select('artist_id')
      .eq('user_id', user.id).eq('artist_id', artist.id).maybeSingle()
      .then(({ data }) => setFollowed(!!data))
  }, [user, artist?.id])

  async function toggleFollow() {
    if (!user) { toast.error('กรุณา Login ก่อนครับ'); window.location.href = '/login'; return }
    const prev = followed
    setFollowed(!prev)
    try {
      if (prev) {
        await sb.from('follows').delete().eq('user_id', user.id).eq('artist_id', artist.id)
        toast.success(`เลิกติดตาม ${artist.name}`)
      } else {
        await sb.from('follows').insert({ user_id: user.id, artist_id: artist.id })
        toast.success(`ติดตาม ${artist.name} แล้ว! 🎵`)
      }
    } catch {
      setFollowed(prev)
      toast.error('เกิดข้อผิดพลาด')
    }
  }

  const bioTh = artist.bio_final_th
  const bioEn = artist.bio_final_en

  return (
    <div className="min-h-screen pb-24 md:pb-8" style={{ background: 'var(--surface-0)' }}>
      <Navbar />
      <div className="max-w-screen-lg mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <BackButton />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ── Left: Artist info ── */}
          <div className="lg:col-span-1 flex flex-col gap-4">
            <div className="rounded-2xl overflow-hidden"
              style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>

              {/* รูปศิลปิน: ถ้ามีรูปแสดงเต็มความกว้างการ์ด (แนวตั้ง) ไม่เป็นวงกลม */}
              {artist.image_url ? (
                <div className="p-3 pb-0">
                  <div className="relative w-full cursor-pointer rounded-xl overflow-hidden"
                    style={{
                      aspectRatio: '4 / 5', background: 'var(--surface-2)',
                      border: '1px solid var(--border)', boxShadow: '0 4px 16px rgba(0,0,0,.10)',
                    }}
                    onClick={() => setLightbox(true)}>
                    <img src={artist.image_url} alt={artist.name}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: 'center 20%' }} />
                  </div>
                </div>
              ) : (
                <div className="h-24 flex items-end justify-center pb-0 relative"
                  style={{ background: 'linear-gradient(135deg, var(--accent-muted), var(--surface-2))' }}>
                  <div className="absolute bottom-0 translate-y-1/2 w-20 h-20 rounded-full overflow-hidden"
                    style={{ border: '3px solid var(--surface-1)', background: 'var(--surface-2)' }}>
                    <div className="w-full h-full flex items-center justify-center">
                      <Music size={28} style={{ color: 'var(--accent)', opacity: 0.4 }} />
                    </div>
                  </div>
                </div>
              )}

              {/* Lightbox */}
              {lightbox && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
                  style={{ background: 'rgba(0,0,0,0.85)' }}
                  onClick={() => setLightbox(false)}>
                  <div className="relative max-w-sm w-full">
                    <img src={artist.image_url} alt={artist.name}
                      referrerPolicy="no-referrer"
                      className="w-full rounded-2xl object-cover" />
                    <button onClick={() => setLightbox(false)}
                      className="absolute -top-3 -right-3 w-8 h-8 rounded-full flex items-center justify-center text-white text-[16px] font-medium"
                      style={{ background: 'rgba(255,255,255,0.2)', backdropFilter: 'blur(4px)' }}>
                      ✕
                    </button>
                  </div>
                </div>
              )}

              <div className={cn('pb-4 px-4 text-center', artist.image_url ? 'pt-4' : 'pt-12')}>
                <h1 className="text-[20px] font-medium text-primary mb-0.5">{artist.name}</h1>
                {artist.name_en && (
                  <p className="text-[13px] text-muted mb-3">{artist.name_en}</p>
                )}
                <div className="flex gap-2 justify-center flex-wrap mb-4">
                  {(artist.genres ?? []).map((g: string) => (
                    <span key={g} className={cn('tag', genreTagClass(g))}>{g}</span>
                  ))}
                </div>
                <button onClick={toggleFollow}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-[14px] font-medium transition-all"
                  style={{
                    background: followed ? 'var(--accent-muted)' : 'var(--accent)',
                    color:      followed ? 'var(--accent)' : 'var(--surface-0)',
                    border:     followed ? '1px solid var(--accent)' : 'none',
                  }}>
                  <Heart size={15} style={{ fill: followed ? 'var(--accent)' : 'white' }} />
                  {followed ? 'ติดตามอยู่' : 'ติดตาม'}
                </button>
              </div>
            </div>

            {/* Bio */}
            {(bioTh || artist.bio) && (
              <div className="rounded-xl p-4"
                style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
                <h3 className="text-[11px] font-medium text-muted uppercase tracking-wide mb-2">เกี่ยวกับ</h3>
                <p className="text-[13px] text-secondary leading-relaxed">{bioTh || artist.bio}</p>
              </div>
            )}

            {/* Social links */}
            {socials.length > 0 && (
              <div className="rounded-xl p-4"
                style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
                <h3 className="text-[11px] font-medium text-muted uppercase tracking-wide mb-3">Social Media</h3>
                <div className="flex flex-col gap-2">
                  {socials.map(s => (
                    <a key={s.label} href={s.url} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-3 py-2 px-3 rounded-lg transition-colors hover:bg-[var(--surface-2)]">
                      <span style={{ color: s.color }}>{s.icon}</span>
                      <span className="text-[13px] text-secondary flex-1">{s.label}</span>
                      <ExternalLink size={12} className="text-muted" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ── Right: Events + News ── */}
          <div className="lg:col-span-2 flex flex-col gap-6">

            {/* Upcoming Events */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Music size={16} style={{ color: 'var(--accent)' }} />
                <h2 className="text-[16px] font-medium text-primary">งานที่กำลังจะมา</h2>
                <span className="text-[12px] text-muted">{upcoming.length} งาน</span>
              </div>

              {upcoming.length === 0 ? (
                <div className="rounded-xl p-10 text-center"
                  style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
                  <Music size={32} className="mx-auto mb-3 text-muted" />
                  <p className="text-[14px] font-medium text-primary">ยังไม่มีงานที่กำลังจะมา</p>
                  <p className="text-[12px] text-muted mt-1">ติดตามเพื่อรับแจ้งเตือนเมื่อมีงานใหม่</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {upcoming.map(ev => (
                    <div key={ev.id}
                      onClick={() => { window.location.href = `/events/${ev.slug || ev.id}` }}
                      className="rounded-xl overflow-hidden cursor-pointer transition-all"
                      style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}
                      onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--border-md)')}
                      onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}>
                      <div className="flex">
                        <div className="flex flex-col items-center justify-center px-4 py-4 shrink-0"
                          style={{ background: 'var(--accent-muted)', borderRight: '1px solid var(--border)', minWidth: 60 }}>
                          <span className="text-[20px] font-medium leading-none" style={{ color: 'var(--accent)' }}>
                            {format(parseISO(ev.start_date), 'd')}
                          </span>
                          <span className="text-[9px] uppercase mt-0.5" style={{ color: 'var(--accent)', opacity: .7 }}>
                            {format(parseISO(ev.start_date), 'MMM', { locale: th })}
                          </span>
                          {parseISO(ev.start_date).getFullYear() !== new Date().getFullYear() && (
                            <span className="text-[9px] leading-none mt-0.5" style={{ color: 'var(--accent)', opacity: .7 }}>
                              {parseISO(ev.start_date).getFullYear() + 543}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 px-4 py-3 min-w-0">
                          <p className="text-[14px] font-medium text-primary mb-1 line-clamp-1">{ev.title}</p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            {(() => {
                              const b = ev.start_date < today ? { text: 'กำลังจัดอยู่', level: 0 as const } : dayBadge(ev.start_date, today)
                              if (!b) return null
                              return (
                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                                  style={b.level === 0
                                    ? { background: 'var(--accent)', color: 'var(--surface-0)' }
                                    : b.level === 1
                                      ? { background: 'var(--accent-muted)', color: 'var(--accent)', border: '1px solid var(--accent)' }
                                      : { background: 'var(--surface-2)', color: 'var(--accent)' }}>
                                  {b.text}
                                </span>
                              )
                            })()}
                            {ev.venue && (
                              <span className="flex items-center gap-1 text-[11px] text-muted">
                                <MapPin size={10} />{ev.venue.name}
                              </span>
                            )}
                            {ev.start_time && (
                              <span className="flex items-center gap-1 text-[11px] text-muted">
                                <Clock size={10} />{ev.start_time.slice(0, 5)} น.
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end justify-between px-4 py-3 shrink-0"
                          style={{ borderLeft: '1px solid var(--border)' }}>
                          <span className="text-[12px] font-medium"
                            style={{ color: ev.is_free ? '#5DCAA5' : 'var(--accent)' }}>
                            {formatPrice(ev)}
                          </span>
                          <ChevronRight size={14} className="text-muted" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Past Events */}
              {past.length > 0 && (
                <div className="mt-4">
                  <button onClick={() => setShowPast(v => !v)}
                    className="flex items-center gap-2 text-[13px] text-muted hover:text-primary transition-colors mb-3">
                    <span>{showPast ? '▾' : '▸'}</span>
                    งานที่ผ่านมา ({past.length})
                  </button>
                  {showPast && (
                    <div className="flex flex-col gap-3">
                      {past.map(ev => (
                        <div key={ev.id}
                          onClick={() => { window.location.href = `/events/${ev.slug || ev.id}` }}
                          className="rounded-xl overflow-hidden cursor-pointer transition-all"
                          style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', opacity: 0.6 }}
                          onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
                          onMouseLeave={e => (e.currentTarget.style.opacity = '0.6')}>
                          <div className="flex">
                            <div className="flex flex-col items-center justify-center px-4 py-4 shrink-0"
                              style={{ background: 'var(--surface-2)', borderRight: '1px solid var(--border)', minWidth: 60 }}>
                              <span className="text-[20px] font-medium leading-none text-muted">
                                {format(parseISO(ev.start_date), 'd')}
                              </span>
                              <span className="text-[9px] uppercase mt-0.5 text-muted opacity-70">
                                {format(parseISO(ev.start_date), 'MMM', { locale: th })}
                              </span>
                              <span className="text-[9px] leading-none mt-0.5 text-muted opacity-70">
                                {parseISO(ev.start_date).getFullYear() + 543}
                              </span>
                            </div>
                            <div className="flex-1 px-4 py-3 min-w-0">
                              <p className="text-[14px] font-medium text-primary mb-1 line-clamp-1">{ev.title}</p>
                              {ev.venue && (
                                <span className="flex items-center gap-1 text-[11px] text-muted">
                                  <MapPin size={10} />{ev.venue.name}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-col items-end justify-center px-4 py-3 shrink-0">
                              <ChevronRight size={14} className="text-muted" />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* News Feed */}
            {news.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Flame size={16} style={{ color: '#D85A30' }} />
                  <h2 className="text-[16px] font-medium text-primary">ฟีด {artist.name}</h2>
                </div>
                <div className="rounded-xl overflow-hidden"
                  style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
                  {news.map((item, i) => (
                    <a key={item.id} href={item.url} target="_blank" rel="noopener noreferrer"
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-2)]"
                      style={{ borderBottom: i < news.length - 1 ? '1px solid var(--border)' : 'none', textDecoration: 'none' }}>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-primary leading-snug mb-1 line-clamp-2">{item.title}</p>
                        <div className="flex items-center gap-2 text-[11px] text-muted">
                          {item.source && <span>{item.source}</span>}
                          {item.source && item.published_at && <span>·</span>}
                          {item.published_at && (
                            <span>{format(parseISO(item.published_at), 'd MMM yyyy', { locale: th })}</span>
                          )}
                        </div>
                      </div>
                      <ExternalLink size={13} className="text-muted shrink-0 mt-0.5" />
                    </a>
                  ))}
                  <div className="px-4 py-2 text-[10px] text-muted"
                    style={{ borderTop: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                    ข้อมูลจาก Google News
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
