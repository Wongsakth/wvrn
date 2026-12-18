// @ts-nocheck
'use client'
import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Clock, Bell, BellOff, Star, X, Calendar, Music, ChevronRight, Check } from 'lucide-react'
import toast from 'react-hot-toast'

// ─── Stage color map ───────────────────────────────────────────────────────────
const STAGE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  'หมู่ 1': { bg: 'rgba(29,158,117,.12)', text: '#1D9E75', border: 'rgba(29,158,117,.3)' },
  'หมู่ 2': { bg: 'rgba(59,130,246,.12)', text: '#3B82F6', border: 'rgba(59,130,246,.3)' },
  'หมู่ 3': { bg: 'rgba(245,158,11,.12)', text: '#D97706', border: 'rgba(245,158,11,.3)' },
  'หมู่ 4': { bg: 'rgba(239,68,68,.12)',  text: '#DC2626', border: 'rgba(239,68,68,.3)' },
  'หมู่ 5': { bg: 'rgba(124,58,237,.12)', text: '#7C3AED', border: 'rgba(124,58,237,.3)' },
  'เวที 1': { bg: 'rgba(168,85,247,.12)', text: '#9333EA', border: 'rgba(168,85,247,.3)' },
  'เวที 2': { bg: 'rgba(16,185,129,.12)', text: '#059669', border: 'rgba(16,185,129,.3)' },
  'Silence Disco': { bg: 'rgba(236,72,153,.12)', text: '#DB2777', border: 'rgba(236,72,153,.3)' },
}

function stageColor(stage: string) {
  return STAGE_COLORS[stage] ?? { bg: 'var(--surface-2)', text: 'var(--text-secondary)', border: 'var(--border)' }
}

// ─── Notify lead time options ─────────────────────────────────────────────────
const LEAD_OPTIONS = [
  { value: 5,  label: '5 นาที' },
  { value: 10, label: '10 นาที' },
  { value: 15, label: '15 นาที' },
  { value: 30, label: '30 นาที' },
]

// ─── Local storage key ────────────────────────────────────────────────────────
// my schedule แยกตามเทศกาล (key เดิมของ Big Mountain คงไว้ให้ข้อมูลเดิมของผู้ใช้ไม่หาย)
const myKey = (slug: string) => slug === 'big-mountain-2026' ? 'bm2026_my_schedule' : `schedule_${slug}_my`
const LS_LEAD_TIME = 'bm2026_lead_time'

export type Slot = {
  event_id: string
  event_title: string
  event_date: string
  artist_id: string
  artist_name: string
  artist_slug: string | null
  artist_image: string | null
  stage: string
  start_time: string
  end_time: string
  is_headliner: boolean
  sort_order: number
}

export type EventLink = { id: string; date: string; slug: string; title: string }

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function ScheduleClient({ title, scheduleSlug, slots, eventLinks }: {
  title: string; scheduleSlug: string; slots: Slot[]; eventLinks: EventLink[]
}) {
  const LS_MY_SCHEDULE = myKey(scheduleSlug)
  const [isOver,       setIsOver]      = useState(false)
  const [view,        setView]        = useState<'stage' | 'timeline' | 'mine'>('stage')
  const [activeDay,   setActiveDay]   = useState(0)        // 0 = day1, 1 = day2
  const [activeStage, setActiveStage] = useState<string>('') // '' = all
  const [mySet,       setMySet]       = useState<Set<string>>(new Set())
  const [leadTime,    setLeadTime]    = useState(10)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [showSettings,setShowSettings]= useState(false)

  // ─── Load from localStorage ────────────────────────────────────────────────
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LS_MY_SCHEDULE)
      if (saved) setMySet(new Set(JSON.parse(saved)))
      const lt = localStorage.getItem(LS_LEAD_TIME)
      if (lt) setLeadTime(parseInt(lt))
    } catch {}
  }, [])

  // ─── Persist my schedule ───────────────────────────────────────────────────
  useEffect(() => {
    try { localStorage.setItem(LS_MY_SCHEDULE, JSON.stringify([...mySet])) } catch {}
  }, [mySet])

  // งานจบแล้ว? (เทียบวันสุดท้ายของตารางกับวันนี้ เวลาไทย) ทำฝั่ง client กัน hydration ไม่ตรง
  useEffect(() => {
    const last = slots.map(x => x.event_date).sort().pop()
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
    setIsOver(!!last && last < today)
  }, [slots])

  // ─── Computed ─────────────────────────────────────────────────────────────
  const days = useMemo(() => {
    const unique = [...new Set(slots.map(s => s.event_date))].sort()
    return unique
  }, [slots])

  const stages = useMemo(() => {
    const daySlots = slots.filter(s => s.event_date === days[activeDay])
    return [...new Set(daySlots.map(s => s.stage))].sort()
  }, [slots, days, activeDay])

  const daySlots = useMemo(() => {
    let list = slots.filter(s => s.event_date === days[activeDay])
    if (activeStage) list = list.filter(s => s.stage === activeStage)
    return list.sort((a, b) => {
      if (a.stage !== b.stage) return a.stage.localeCompare(b.stage)
      return a.start_time.localeCompare(b.start_time)
    })
  }, [slots, days, activeDay, activeStage])

  // ช่วงเวลาของแกน Timeline คำนวณจากข้อมูลจริงของวันนั้น (รองรับงานที่ข้ามเที่ยงคืน)
  const [tlStart, tlEnd] = useMemo(() => {
    const ds = slots.filter(x => x.event_date === days[activeDay] && x.start_time)
    if (!ds.length) return [12 * 60, 23 * 60]
    let lo = Infinity, hi = 0
    ds.forEach(x => {
      const a = toMin(x.start_time)
      let b = x.end_time ? toMin(x.end_time) : a + 45
      if (b <= a) b += 1440
      lo = Math.min(lo, a); hi = Math.max(hi, b)
    })
    return [Math.floor(lo / 60) * 60, Math.ceil(hi / 60) * 60]
  }, [slots, days, activeDay])

  const mySlots = useMemo(() => {
    return slots
      .filter(s => mySet.has(`${s.event_id}|${s.artist_id}`))
      .sort((a, b) => {
        if (a.event_date !== b.event_date) return a.event_date.localeCompare(b.event_date)
        return a.start_time.localeCompare(b.start_time)
      })
  }, [slots, mySet])

  // ─── Conflict detection in My Schedule ────────────────────────────────────
  function hasConflict(slot: Slot): boolean {
    return mySlots.some(s =>
      s !== slot &&
      s.event_date === slot.event_date &&
      s.artist_id !== slot.artist_id &&
      s.start_time < (slot.end_time || slot.start_time) &&
      (s.end_time || s.start_time) > slot.start_time
    )
  }

  // ─── Toggle My Schedule ────────────────────────────────────────────────────
  function toggleMy(slot: Slot) {
    const key = `${slot.event_id}|${slot.artist_id}`
    setMySet(prev => {
      const next = new Set(prev)
      if (next.has(key)) { next.delete(key); toast(`ลบ ${slot.artist_name} ออกแล้ว`) }
      else { next.add(key); toast.success(`เพิ่ม ${slot.artist_name} ✓`) }
      return next
    })
  }

  function isMy(slot: Slot) { return mySet.has(`${slot.event_id}|${slot.artist_id}`) }

  // ─── Web Push ─────────────────────────────────────────────────────────────
  async function requestPush() {
    if (!('Notification' in window)) { toast.error('Browser ไม่รองรับ Notification'); return }
    if (!('serviceWorker' in navigator)) { toast.error('Browser ไม่รองรับ Service Worker'); return }
    const perm = await Notification.requestPermission()
    if (perm === 'granted') {
      setPushEnabled(true)
      scheduleNotifications()
      toast.success('เปิด Push Notification แล้ว 🔔')
    } else {
      toast.error('ไม่ได้รับอนุญาต Push Notification')
    }
  }

  function scheduleNotifications() {
    const now = Date.now()
    mySlots.forEach(slot => {
      if (!slot.start_time) return
      const [h, m] = slot.start_time.split(':').map(Number)
      const slotDate = new Date(slot.event_date)
      slotDate.setHours(h, m - leadTime, 0, 0)
      const delay = slotDate.getTime() - now
      if (delay <= 0) return
      setTimeout(() => {
        if (Notification.permission === 'granted') {
          new Notification(`🎵 ${slot.artist_name}`, {
            body: `${slot.stage} · ${slot.start_time} น. — อีก ${leadTime} นาที!`,
            icon: slot.artist_image ?? '/icon-192.png',
            vibrate: [200, 100, 200],
            tag: `${scheduleSlug}-${slot.event_id}-${slot.artist_id}`,
          } as any)
        }
      }, delay)
    })
  }

  // ─── Grouped by stage for stage view ─────────────────────────────────────
  const slotsByStage = useMemo(() => {
    const map: Record<string, Slot[]> = {}
    daySlots.forEach(s => {
      if (!map[s.stage]) map[s.stage] = []
      map[s.stage].push(s)
    })
    return map
  }, [daySlots])

  const dayLabel = (date: string) => {
    if (!date) return ''
    const d = new Date(date)
    return d.toLocaleDateString('th', { weekday: 'short', day: 'numeric', month: 'short' })
  }

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen pb-24" style={{ background: 'var(--surface-0)' }}>

      {/* ── Header ── */}
      <div className="sticky top-0 z-30" style={{ background: 'var(--surface-0)', borderBottom: '1px solid var(--border)', backdropFilter: 'blur(12px)' }}>
        <div className="max-w-2xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-[16px] font-medium text-primary leading-tight">🏔 {title}</h1>
              <p className="text-[11px] text-muted">Festival Schedule</p>
            </div>
            <div className="flex items-center gap-2">
              {/* Push toggle */}
              <button onClick={pushEnabled ? () => {} : requestPush}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium transition-all"
                style={{
                  background: pushEnabled ? 'rgba(29,158,117,.12)' : 'var(--surface-1)',
                  color: pushEnabled ? '#1D9E75' : 'var(--text-muted)',
                  border: `1px solid ${pushEnabled ? 'rgba(29,158,117,.3)' : 'var(--border)'}`,
                }}>
                {pushEnabled ? <Bell size={12} /> : <BellOff size={12} />}
                {pushEnabled ? 'เปิดแล้ว' : 'แจ้งเตือน'}
              </button>
              {/* Settings */}
              <button onClick={() => setShowSettings(true)}
                className="icon-btn w-8 h-8 text-muted">
                <Clock size={14} />
              </button>
            </div>
          </div>

          {/* View tabs */}
          <div className="flex gap-2 mb-2 overflow-x-auto pb-0.5">
            {[
              { id: 'stage',    label: '🎪 ตารางเวที' },
              { id: 'timeline', label: '⏱ Timeline' },
              { id: 'mine',     label: `⭐ ของฉัน (${mySet.size})` },
            ].map(t => (
              <button key={t.id} onClick={() => setView(t.id as any)}
                className="px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
                style={{
                  background: view === t.id ? 'var(--accent)' : 'var(--surface-1)',
                  color: view === t.id ? 'white' : 'var(--text-muted)',
                  border: `1px solid ${view === t.id ? 'transparent' : 'var(--border)'}`,
                }}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Day tabs (stage + timeline view) */}
          {(view === 'stage' || view === 'timeline') && days.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {days.map((d, i) => (
                <button key={d} onClick={() => { setActiveDay(i); setActiveStage('') }}
                  className="px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors"
                  style={{
                    background: activeDay === i ? 'var(--accent-muted)' : 'transparent',
                    color: activeDay === i ? 'var(--accent)' : 'var(--text-muted)',
                    border: `1px solid ${activeDay === i ? 'var(--accent)' : 'var(--border)'}`,
                  }}>
                  วันที่ {i + 1} · {dayLabel(d)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Stage filter chips (stage + timeline view) */}
        {(view === 'stage' || view === 'timeline') && stages.length > 0 && (
          <div className="max-w-2xl mx-auto px-4 py-2 flex gap-2 overflow-x-auto">
            <button onClick={() => setActiveStage('')}
              className="px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors shrink-0"
              style={{
                background: !activeStage ? 'var(--accent)' : 'var(--surface-1)',
                color: !activeStage ? 'white' : 'var(--text-muted)',
                border: `1px solid ${!activeStage ? 'transparent' : 'var(--border)'}`,
              }}>
              ทุกเวที
            </button>
            {stages.map(st => {
              const c = stageColor(st)
              const active = activeStage === st
              return (
                <button key={st} onClick={() => setActiveStage(active ? '' : st)}
                  className="px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors shrink-0"
                  style={{
                    background: active ? c.bg : 'var(--surface-1)',
                    color: active ? c.text : 'var(--text-muted)',
                    border: `1px solid ${active ? c.border : 'var(--border)'}`,
                  }}>
                  {st}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Content ── */}
      <div className="max-w-2xl mx-auto px-4 pt-4">

        {isOver && (
          <div className="mb-3 px-3 py-2 rounded-xl text-[12px]"
            style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
            งานนี้จบแล้ว ตารางด้านล่างเป็นข้อมูลย้อนหลัง
          </div>
        )}
        {eventLinks.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-[12px]">
            <span className="text-muted">ดูหน้างาน:</span>
            {eventLinks.map((l, i) => (
              <Link key={l.id} href={`/events/${l.slug}`}
                className="px-3 py-1 rounded-full"
                style={{ border: '1px solid var(--border)', background: 'var(--surface-1)', color: 'var(--accent)' }}>
                {eventLinks.length > 1 ? `วันที่ ${i + 1} · ${dayLabel(l.date)}` : l.title}
              </Link>
            ))}
          </div>
        )}

        {view === 'timeline' ? (

          /* ── Timeline View ── */
          <TimelineView
            tlStart={tlStart} tlEnd={tlEnd}
            slots={daySlots}
            stages={activeStage ? stages.filter(s => s === activeStage) : stages}
            mySet={mySet}
            onToggle={toggleMy}
          />

        ) : view === 'stage' ? (

          /* ── Stage View ── */
          activeStage ? (
            /* Single stage */
            <div className="flex flex-col gap-2">
              {(slotsByStage[activeStage] ?? []).map(slot => (
                <SlotCard key={`${slot.event_id}-${slot.artist_id}`} slot={slot}
                  isMy={isMy(slot)} onToggle={() => toggleMy(slot)} showConflict={false} />
              ))}
              {!slotsByStage[activeStage]?.length && <EmptyState />}
            </div>
          ) : (
            /* All stages grouped */
            <div className="flex flex-col gap-6">
              {Object.entries(slotsByStage).map(([stage, stageSlots]) => {
                const c = stageColor(stage)
                return (
                  <div key={stage}>
                    {/* Stage header */}
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-px flex-1" style={{ background: c.border }} />
                      <span className="text-[11px] font-medium px-3 py-1 rounded-full"
                        style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}>
                        🎪 {stage}
                      </span>
                      <div className="h-px flex-1" style={{ background: c.border }} />
                    </div>
                    <div className="flex flex-col gap-2">
                      {stageSlots.map(slot => (
                        <SlotCard key={`${slot.event_id}-${slot.artist_id}`} slot={slot}
                          isMy={isMy(slot)} onToggle={() => toggleMy(slot)} showConflict={false} />
                      ))}
                    </div>
                  </div>
                )
              })}
              {!Object.keys(slotsByStage).length && <EmptyState />}
            </div>
          )

        ) : (

          /* ── My Schedule View ── */
          mySlots.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Star size={32} className="text-muted" />
              <p className="text-[14px] font-medium text-primary">ยังไม่มี schedule ของคุณ</p>
              <p className="text-[12px] text-muted text-center">กด ⭐ ที่ศิลปินเพื่อเพิ่มเข้า My Schedule</p>
              <button onClick={() => setView('stage')}
                className="flex items-center gap-1.5 mt-2 px-4 py-2 rounded-full text-[13px] font-medium"
                style={{ background: 'var(--accent)', color: 'white' }}>
                ดู Lineup <ChevronRight size={14} />
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {/* Group by day */}
              {[...new Set(mySlots.map(s => s.event_date))].map(date => (
                <div key={date} className="mb-4">
                  <p className="text-[11px] font-medium text-muted uppercase tracking-widest mb-2 flex items-center gap-1.5">
                    <Calendar size={11} /> {dayLabel(date)}
                  </p>
                  <div className="flex flex-col gap-2">
                    {mySlots.filter(s => s.event_date === date).map(slot => (
                      <SlotCard key={`${slot.event_id}-${slot.artist_id}`} slot={slot}
                        isMy={true} onToggle={() => toggleMy(slot)}
                        showConflict={hasConflict(slot)} />
                    ))}
                  </div>
                </div>
              ))}

              {/* Push CTA if not enabled */}
              {!pushEnabled && (
                <div className="mt-4 p-4 rounded-xl flex items-center gap-3"
                  style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
                  <Bell size={18} style={{ color: 'var(--accent)' }} />
                  <div className="flex-1">
                    <p className="text-[13px] font-medium text-primary">เปิดการแจ้งเตือน</p>
                    <p className="text-[11px] text-muted">รับ Push ก่อนถึงเวลา {leadTime} นาที</p>
                  </div>
                  <button onClick={requestPush}
                    className="px-3 py-1.5 rounded-full text-[12px] font-medium"
                    style={{ background: 'var(--accent)', color: 'white' }}>
                    เปิด
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* ── Settings Modal ── */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-end justify-center"
          style={{ background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-sm rounded-t-2xl p-6 animate-slide-up"
            style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-medium text-primary flex items-center gap-2">
                <Clock size={16} style={{ color: 'var(--accent)' }} /> ตั้งเวลาแจ้งเตือน
              </h3>
              <button onClick={() => setShowSettings(false)} className="icon-btn w-8 h-8">
                <X size={15} />
              </button>
            </div>
            <p className="text-[12px] text-muted mb-3">แจ้งเตือนก่อนศิลปินขึ้นเวที</p>
            <div className="grid grid-cols-2 gap-2 mb-4">
              {LEAD_OPTIONS.map(opt => (
                <button key={opt.value} onClick={() => {
                  setLeadTime(opt.value)
                  try { localStorage.setItem(LS_LEAD_TIME, opt.value.toString()) } catch {}
                }}
                  className="py-2.5 rounded-xl text-[13px] font-medium transition-all"
                  style={{
                    background: leadTime === opt.value ? 'var(--accent)' : 'var(--surface-2)',
                    color: leadTime === opt.value ? 'white' : 'var(--text-secondary)',
                    border: `1px solid ${leadTime === opt.value ? 'transparent' : 'var(--border)'}`,
                  }}>
                  {leadTime === opt.value && <Check size={12} className="inline mr-1" />}
                  {opt.label}
                </button>
              ))}
            </div>
            {pushEnabled && (
              <button onClick={() => { scheduleNotifications(); toast.success('อัปเดตการแจ้งเตือนแล้ว'); setShowSettings(false) }}
                className="w-full py-2.5 rounded-xl text-[13px] font-medium"
                style={{ background: 'var(--accent)', color: 'white' }}>
                บันทึก
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Timeline View ────────────────────────────────────────────────────────────
const PX_PER_MIN = 1.6
const COL_W      = 120
const HDR_H      = 32
const AXIS_W     = 44

function toMin(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

// เวลาเป็นนาทีนับจากเที่ยงคืนวันงาน (หลังเที่ยงคืนจะ > 1440) [เริ่ม, จบ]
function slotSpan(slot: Slot, tlStart: number): [number, number] {
  let a = toMin(slot.start_time)
  if (a < tlStart) a += 1440
  let b = slot.end_time ? toMin(slot.end_time) : a + 45
  while (b <= a) b += 1440
  return [a, b]
}

function TimelineView({ slots, stages, mySet, onToggle, tlStart, tlEnd }: {
  slots: Slot[]
  stages: string[]
  mySet: Set<string>
  onToggle: (slot: Slot) => void
  tlStart: number
  tlEnd: number
}) {
  const totalH = (tlEnd - tlStart) * PX_PER_MIN + HDR_H + 20
  const hours = Array.from({ length: Math.floor((tlEnd - tlStart) / 60) + 1 }, (_, i) => tlStart / 60 + i)

  return (
    <div className="relative overflow-x-auto" style={{ marginLeft: -16, marginRight: -16 }}>
      <div style={{ display: 'flex', minWidth: AXIS_W + stages.length * (COL_W + 8) + 16 }}>

        {/* Time axis */}
        <div style={{ width: AXIS_W, flexShrink: 0, position: 'relative', height: totalH }}>
          {hours.map(h => {
            const y = HDR_H + (h * 60 - tlStart) * PX_PER_MIN
            return (
              <div key={h} style={{
                position: 'absolute', top: y, right: 0,
                display: 'flex', alignItems: 'center', paddingRight: 8,
                fontSize: 10, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums',
              }}>
                {h % 24}:00
                <div style={{
                  position: 'absolute', right: 0, top: 5,
                  width: 4, height: 1, background: 'var(--border)',
                }} />
              </div>
            )
          })}
        </div>

        {/* Stage columns */}
        <div style={{ display: 'flex', gap: 8, padding: '0 16px 8px 0' }}>
          {stages.map(stageName => {
            const c = stageColor(stageName)
            const stageSlots = slots.filter(s => s.stage === stageName)
              .sort((a, b) => slotSpan(a, tlStart)[0] - slotSpan(b, tlStart)[0])

            return (
              <div key={stageName} style={{ width: COL_W, flexShrink: 0, position: 'relative', height: totalH }}>
                {/* Stage header */}
                <div style={{
                  height: HDR_H, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: c.bg, color: c.text, borderRadius: '8px 8px 0 0',
                  fontSize: 10, fontWeight: 700, textAlign: 'center',
                  position: 'sticky', top: 0, zIndex: 10,
                  border: `1px solid ${c.border}`,
                }}>
                  {stageName}
                </div>

                {/* Hour grid lines */}
                {hours.map(h => {
                  const y = HDR_H + (h * 60 - tlStart) * PX_PER_MIN
                  return (
                    <div key={h} style={{
                      position: 'absolute', left: 0, right: 0, top: y,
                      height: 1, background: 'var(--border)', opacity: 0.4,
                    }} />
                  )
                })}

                {/* Slot cards */}
                {stageSlots.map(slot => {
                  const isMy = mySet.has(`${slot.event_id}|${slot.artist_id}`)
                  const [a, b] = slotSpan(slot, tlStart)
                  const y = HDR_H + (a - tlStart) * PX_PER_MIN
                  const rawH = slot.end_time ? Math.max((b - a) * PX_PER_MIN, 44) : 44
                  // clamp ไม่ให้ล้นขอบล่าง แต่ minimum 44px เสมอ
                  const bottomLimit = (tlEnd - tlStart) * PX_PER_MIN
                  const maxAvail = bottomLimit - (y - HDR_H)
                  const slotH = maxAvail < 44 ? 44 : Math.min(rawH, maxAvail)

                  // detect overlap with other slots in same stage
                  const overlaps = stageSlots.some(other => {
                    if (other.artist_id === slot.artist_id) return false
                    const [oa, ob] = slotSpan(other, tlStart)
                    return oa < b && ob > a
                  })

                  return (
                    <div
                      key={`${slot.event_id}-${slot.artist_id}`}
                      onClick={() => onToggle(slot)}
                      style={{
                        position: 'absolute',
                        top: y, left: 2, right: 2,
                        height: slotH,
                        background: c.bg,
                        color: c.text,
                        borderRadius: 8,
                        border: `1.5px solid ${isMy ? c.text : c.border}`,
                        padding: '4px 6px 4px 6px',
                        cursor: 'pointer',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-start',
                        gap: 2,
                        boxShadow: isMy ? `0 0 0 1px ${c.text}` : 'none',
                        zIndex: isMy ? 2 : 1,
                      }}
                    >
                      {/* overlap indicator */}
                      {overlaps && (
                        <div style={{
                          position: 'absolute', left: 0, top: 0, bottom: 0,
                          width: 3, background: 'var(--accent)',
                          borderRadius: '8px 0 0 8px',
                        }} />
                      )}

                      {/* name — always visible, never clipped by flex */}
                      <div style={{
                        fontSize: 10, fontWeight: 700, lineHeight: 1.25,
                        overflow: 'hidden',
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                        paddingLeft: overlaps ? 5 : 0,
                        flexShrink: 0,
                      }}>
                        {slot.is_headliner ? '★ ' : ''}{slot.artist_name}
                      </div>
                      {/* time */}
                      <div style={{
                        fontSize: 9, opacity: 0.75,
                        fontVariantNumeric: 'tabular-nums', flexShrink: 0,
                      }}>
                        {slot.start_time}{slot.end_time ? `–${slot.end_time}` : ''}
                      </div>
                      {/* star — only when enough room */}
                      {slotH >= 68 && (
                        <div style={{ fontSize: 11, flexShrink: 0 }}>
                          {isMy ? '⭐' : '☆'}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─── Slot Card ────────────────────────────────────────────────────────────────
function SlotCard({ slot, isMy, onToggle, showConflict }: {
  slot: Slot; isMy: boolean; onToggle: () => void; showConflict: boolean
}) {
  const c = stageColor(slot.stage)
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all"
      style={{
        background: 'var(--surface-1)',
        border: `1px solid ${showConflict ? '#E24B4A' : isMy ? 'var(--accent)' : 'var(--border)'}`,
      }}>

      {/* Avatar */}
      {slot.artist_image ? (
        <img src={slot.artist_image} alt={slot.artist_name}
          className="w-10 h-10 rounded-full object-cover shrink-0" />
      ) : (
        <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-[11px] font-medium"
          style={{ background: c.bg, color: c.text }}>
          {slot.artist_name.slice(0, 2)}
        </div>
      )}

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {slot.artist_slug ? (
            <Link href={`/artists/${slot.artist_slug}`} className="text-[13px] font-medium text-primary truncate">{slot.artist_name}</Link>
          ) : (
            <p className="text-[13px] font-medium text-primary truncate">{slot.artist_name}</p>
          )}
          {slot.is_headliner && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium shrink-0"
              style={{ background: 'var(--accent)', color: 'white' }}>HEAD</span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          {/* Stage chip */}
          <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
            style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}>
            🎪 {slot.stage}
          </span>
          {/* Time */}
          {slot.start_time && (
            <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--accent)' }}>
              <Clock size={10} />
              {slot.start_time}{slot.end_time && <span className="text-muted">–{slot.end_time}</span>}
            </span>
          )}
          {/* Conflict warning */}
          {showConflict && (
            <span className="text-[10px] font-medium" style={{ color: '#E24B4A' }}>⚠ เวลาซ้อน</span>
          )}
        </div>
      </div>

      {/* Add/Remove button */}
      <button onClick={onToggle}
        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all"
        style={{
          background: isMy ? 'var(--accent)' : 'var(--surface-2)',
          color: isMy ? 'white' : 'var(--text-muted)',
          border: `1px solid ${isMy ? 'transparent' : 'var(--border)'}`,
        }}>
        {isMy ? <Star size={14} style={{ fill: 'white' }} /> : <Star size={14} />}
      </button>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-2">
      <Music size={28} className="text-muted" />
      <p className="text-[13px] text-muted">ยังไม่มีข้อมูล lineup</p>
    </div>
  )
}
