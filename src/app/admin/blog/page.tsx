'use client'
// หน้า admin เขียนบทความ: Markdown + แถบเครื่องมือ + แทรกรูป + ดูตัวอย่างข้างๆ
// สิทธิ์เขียนถูกบังคับที่ฐานข้อมูล (RLS: is_wvrn_admin) ถ้าไม่ใช่แอดมิน บันทึกไม่ได้
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'

type Row = { id: string; slug: string; title: string; date: string; published: boolean; updated_at: string }
type Draft = {
  id: string | null
  slug: string
  title: string
  description: string
  date: string
  tags: string
  cover: string
  content: string
  published: boolean
}

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
const EMPTY: Draft = { id: null, slug: '', title: '', description: '', date: today(), tags: '', cover: '', content: '', published: false }

// ลดขนาดรูปก่อนอัปโหลด (ด้านยาวสุด 1600px, JPEG)
async function resizeImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const MAX = 1600
      let w = img.width, h = img.height
      if (w > MAX) { h = Math.round(h * MAX / w); w = MAX }
      else if (h > MAX) { w = Math.round(w * MAX / h); h = MAX }
      const c = document.createElement('canvas')
      c.width = w; c.height = h
      c.getContext('2d')!.drawImage(img, 0, 0, w, h)
      c.toBlob(b => b ? res(b) : rej(new Error('resize failed')), 'image/jpeg', 0.85)
    }
    img.onerror = rej
    img.src = URL.createObjectURL(file)
  })
}

// MDX อ่าน { } < > เป็นโค้ด ถ้าหลุดในข้อความธรรมดาหน้าบทความจะพัง ตรวจก่อนบันทึก
function mdxProblem(md: string): string | null {
  const plain = md.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')
  const m = plain.match(/[{}<]/)
  return m ? `พบตัวอักษร "${m[0]}" ในเนื้อหา ซึ่งทำให้หน้าบทความแสดงผลไม่ได้ ให้ลบออก หรือครอบด้วยเครื่องหมาย \`` : null
}

export default function AdminBlogPage() {
  const { user } = useAuth()
  const sb = createClient()
  const [rows, setRows] = useState<Row[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showPreview, setShowPreview] = useState(true)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const imgInput = useRef<HTMLInputElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)

  async function loadList() {
    const { data, error } = await sb.from('posts')
      .select('id,slug,title,date,published,updated_at')
      .order('date', { ascending: false })
    if (error) { toast.error('โหลดรายการไม่ได้: ' + error.message); return }
    setRows((data as Row[]) ?? [])
  }
  useEffect(() => { if (user) loadList() }, [user?.id])

  async function openPost(id: string) {
    const { data, error } = await sb.from('posts').select('*').eq('id', id).maybeSingle()
    if (error || !data) { toast.error('เปิดบทความไม่ได้'); return }
    setDraft({
      id: data.id, slug: data.slug, title: data.title, description: data.description ?? '',
      date: data.date, tags: (data.tags ?? []).join(', '), cover: data.cover ?? '',
      content: data.content ?? '', published: !!data.published,
    })
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft(d => d ? { ...d, [k]: v } : d)

  // ── แถบเครื่องมือ ──
  function edit(fn: (sel: string) => { text: string; selStart?: number; selEnd?: number }) {
    const ta = taRef.current
    if (!ta || !draft) return
    const { selectionStart: a, selectionEnd: b, value } = ta
    const r = fn(value.slice(a, b))
    const next = value.slice(0, a) + r.text + value.slice(b)
    set('content', next)
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(a + (r.selStart ?? r.text.length), a + (r.selEnd ?? r.text.length))
    })
  }
  const wrap = (l: string, r: string, ph: string) => edit(sel => {
    const inner = sel || ph
    return { text: l + inner + r, selStart: l.length, selEnd: l.length + inner.length }
  })
  const linePrefix = (p: string, ph: string) => edit(sel => {
    const inner = sel || ph
    const text = inner.split('\n').map(x => p + x).join('\n')
    return { text: '\n' + text + '\n', selStart: 1 + p.length, selEnd: 1 + text.length }
  })

  function insertLink() {
    const url = window.prompt('ลิงก์ (เช่น https://www.wvrn.app/events/...)')
    if (!url) return
    edit(sel => {
      const label = sel || 'ข้อความลิงก์'
      return { text: `[${label}](${url})`, selStart: 1, selEnd: 1 + label.length }
    })
  }

  async function uploadToBlog(file: File): Promise<string | null> {
    if (!user) { toast.error('กรุณาล็อกอิน'); return null }
    if (!file.type.startsWith('image/')) { toast.error('เลือกไฟล์รูปภาพเท่านั้น'); return null }
    if (file.size > 10 * 1024 * 1024) { toast.error('ไฟล์ใหญ่เกิน 10MB'); return null }
    setUploading(true)
    try {
      const blob = await resizeImage(file)
      const ext = blob.type === 'image/gif' ? 'gif' : blob.type === 'image/svg+xml' ? 'svg' : 'jpg'
      const path = `${new Date().getFullYear()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error } = await sb.storage.from('blog').upload(path, blob, { contentType: blob.type, upsert: false })
      if (error) throw error
      return sb.storage.from('blog').getPublicUrl(path).data.publicUrl
    } catch (e: any) {
      toast.error('อัปโหลดไม่ได้: ' + (e?.message ?? e))
      return null
    } finally { setUploading(false) }
  }

  async function onPickInlineImage(files: FileList | null) {
    if (!files?.length) return
    const alt = window.prompt('คำอธิบายรูป (alt) เพื่อ SEO และผู้ใช้ที่มองไม่เห็นรูป', '') ?? ''
    for (const f of Array.from(files)) {
      const url = await uploadToBlog(f)
      if (url) edit(() => ({ text: `\n\n![${alt.replace(/[\[\]]/g, '')}](${url})\n\n` }))
    }
    if (imgInput.current) imgInput.current.value = ''
  }

  async function onPickCover(files: FileList | null) {
    const f = files?.[0]
    if (!f) return
    const url = await uploadToBlog(f)
    if (url) set('cover', url)
    if (coverInput.current) coverInput.current.value = ''
  }

  // วางรูปจากคลิปบอร์ดลงช่องเขียน
  async function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const f = Array.from(e.clipboardData.files).find(x => x.type.startsWith('image/'))
    if (!f) return
    e.preventDefault()
    const url = await uploadToBlog(f)
    if (url) edit(() => ({ text: `\n\n![](${url})\n\n` }))
  }

  async function save(publish?: boolean) {
    if (!draft) return
    const d = { ...draft }
    if (publish !== undefined) d.published = publish
    if (!d.title.trim()) { toast.error('ใส่ชื่อบทความ'); return }
    if (!/^[a-z0-9][a-z0-9-]*$/.test(d.slug)) { toast.error('slug ใช้ได้เฉพาะ a-z 0-9 และ - (ภาษาอังกฤษพิมพ์เล็ก)'); return }
    const prob = mdxProblem(d.content)
    if (prob) { toast.error(prob, { duration: 7000 }); return }
    setSaving(true)
    const payload = {
      slug: d.slug.trim(),
      title: d.title.trim(),
      description: d.description.trim(),
      content: d.content,
      tags: d.tags.split(',').map(t => t.trim()).filter(Boolean),
      cover: d.cover.trim(),
      date: d.date,
      published: d.published,
      updated_at: new Date().toISOString(),
    }
    const q = d.id
      ? sb.from('posts').update(payload).eq('id', d.id).select('id').maybeSingle()
      : sb.from('posts').insert(payload).select('id').maybeSingle()
    const { data, error } = await q
    setSaving(false)
    if (error) {
      toast.error(error.code === '23505' ? 'slug นี้ถูกใช้แล้ว' :
        error.code === '42501' ? 'ไม่มีสิทธิ์บันทึก (ต้องเป็นอีเมลแอดมินที่ตั้งไว้ในฐานข้อมูล)' : 'บันทึกไม่ได้: ' + error.message, { duration: 6000 })
      return
    }
    if (!data) { toast.error('ไม่มีสิทธิ์บันทึก หรือไม่พบบทความ'); return }
    toast.success(d.published ? 'บันทึกและเผยแพร่แล้ว (หน้าเว็บอัปเดตภายใน 5 นาที)' : 'บันทึกฉบับร่างแล้ว')
    setDraft({ ...d, id: data.id })
    loadList()
  }

  async function remove() {
    if (!draft?.id) return
    if (!window.confirm(`ลบบทความ "${draft.title}" ถาวร?`)) return
    const { error } = await sb.from('posts').delete().eq('id', draft.id)
    if (error) { toast.error('ลบไม่ได้: ' + error.message); return }
    toast.success('ลบแล้ว')
    setDraft(null)
    loadList()
  }

  const box = { background: 'var(--surface-1)', border: '1px solid var(--border)' } as const
  const input = 'w-full rounded-lg px-3 py-2 text-[13px] text-primary outline-none'
  const inputStyle = { background: 'var(--surface-2)', border: '1px solid var(--border)' } as const
  const tbtn = 'px-2.5 py-1.5 rounded-lg text-[12px] font-medium'
  const tbtnStyle = { background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-secondary)' } as const

  if (!user) {
    return (
      <div className="max-w-screen-md mx-auto px-4 py-12 text-center text-muted text-[14px]">
        กรุณาล็อกอินด้วยบัญชีแอดมิน <Link href="/login" style={{ color: 'var(--accent)' }}>เข้าสู่ระบบ</Link>
      </div>
    )
  }

  // ── หน้ารายการ ──
  if (!draft) {
    return (
      <div className="max-w-screen-md mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-[22px] font-medium text-primary">บทความ (Admin)</h1>
          <button onClick={() => setDraft({ ...EMPTY, date: today() })}
            className="px-4 py-2 rounded-xl text-[13px] font-medium" style={{ background: 'var(--accent)', color: 'white' }}>
            + เขียนบทความใหม่
          </button>
        </div>
        <p className="text-[12px] text-muted mb-4">
          แสดงเฉพาะบทความที่เขียนผ่านหน้านี้ ส่วนบทความไฟล์ .mdx เดิมยังแสดงบนเว็บตามปกติ
        </p>
        <div className="rounded-xl overflow-hidden" style={box}>
          {rows.length === 0 && <p className="p-6 text-center text-muted text-[13px]">ยังไม่มีบทความ</p>}
          {rows.map((r, i) => (
            <button key={r.id} onClick={() => openPost(r.id)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left"
              style={{ borderTop: i ? '1px solid var(--border)' : 'none', background: 'transparent' }}>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0"
                style={{ background: r.published ? 'rgba(93,202,165,.15)' : 'var(--surface-2)', color: r.published ? '#5DCAA5' : 'var(--text-muted)' }}>
                {r.published ? 'เผยแพร่' : 'ร่าง'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] text-primary truncate">{r.title}</span>
                <span className="block text-[11px] text-muted truncate">/blog/{r.slug} · {r.date}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // ── หน้าเขียน ──
  return (
    <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex items-center gap-2 flex-wrap mb-4">
        <button onClick={() => setDraft(null)} className={tbtn} style={tbtnStyle}>← รายการ</button>
        <h1 className="text-[18px] font-medium text-primary mr-auto">{draft.id ? 'แก้ไขบทความ' : 'บทความใหม่'}</h1>
        {draft.id && draft.published && (
          <a href={`/blog/${draft.slug}`} target="_blank" rel="noopener noreferrer" className={tbtn} style={tbtnStyle}>ดูหน้าจริง ↗</a>
        )}
        {draft.id && <button onClick={remove} className={tbtn} style={{ ...tbtnStyle, color: '#E24B4A' }}>ลบ</button>}
        <button onClick={() => save(false)} disabled={saving} className={tbtn} style={tbtnStyle}>
          {saving ? 'กำลังบันทึก…' : 'บันทึกร่าง'}
        </button>
        <button onClick={() => save(true)} disabled={saving}
          className="px-4 py-1.5 rounded-lg text-[12px] font-medium" style={{ background: 'var(--accent)', color: 'white' }}>
          {draft.published ? 'บันทึก (เผยแพร่อยู่)' : 'เผยแพร่'}
        </button>
      </div>

      <div className="rounded-xl p-4 mb-4 grid grid-cols-1 md:grid-cols-2 gap-3" style={box}>
        <label className="md:col-span-2 text-[11px] text-muted">ชื่อบทความ
          <input id="post-title" className={input + ' mt-1'} style={inputStyle} value={draft.title} onChange={e => set('title', e.target.value)} />
        </label>
        <label className="text-[11px] text-muted">slug (URL: /blog/…, a-z 0-9 และ -)
          <input id="post-slug" className={input + ' mt-1'} style={inputStyle} value={draft.slug} placeholder="wvrn-concert-march-2027"
            onChange={e => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} />
        </label>
        <label className="text-[11px] text-muted">วันที่
          <input id="post-date" type="date" className={input + ' mt-1'} style={inputStyle} value={draft.date} onChange={e => set('date', e.target.value)} />
        </label>
        <label className="md:col-span-2 text-[11px] text-muted">คำอธิบายสั้น (แสดงในรายการและ Google)
          <input id="post-desc" className={input + ' mt-1'} style={inputStyle} value={draft.description} onChange={e => set('description', e.target.value)} />
        </label>
        <label className="text-[11px] text-muted">แท็ก (คั่นด้วยจุลภาค)
          <input id="post-tags" className={input + ' mt-1'} style={inputStyle} value={draft.tags} placeholder="คอนเสิร์ต, ศิลปินไทย" onChange={e => set('tags', e.target.value)} />
        </label>
        <div className="text-[11px] text-muted">รูปปก
          <div className="flex gap-2 mt-1">
            <input id="post-cover" className={input} style={inputStyle} value={draft.cover} placeholder="https://… หรือกดอัปโหลด" onChange={e => set('cover', e.target.value)} />
            <button type="button" onClick={() => coverInput.current?.click()} disabled={uploading} className={tbtn + ' shrink-0'} style={tbtnStyle}>อัปโหลด</button>
            <input ref={coverInput} type="file" accept="image/*" className="hidden" onChange={e => onPickCover(e.target.files)} />
          </div>
          {draft.cover && <img src={draft.cover} alt="" className="mt-2 h-20 rounded-lg object-cover" />}
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap mb-2">
        <button type="button" className={tbtn} style={tbtnStyle} onClick={() => linePrefix('## ', 'หัวข้อใหญ่')}>H2</button>
        <button type="button" className={tbtn} style={tbtnStyle} onClick={() => linePrefix('### ', 'หัวข้อย่อย')}>H3</button>
        <button type="button" className={tbtn} style={{ ...tbtnStyle, fontWeight: 700 }} onClick={() => wrap('**', '**', 'ตัวหนา')}>B</button>
        <button type="button" className={tbtn} style={{ ...tbtnStyle, fontStyle: 'italic' }} onClick={() => wrap('*', '*', 'ตัวเอียง')}>I</button>
        <button type="button" className={tbtn} style={tbtnStyle} onClick={insertLink}>🔗 ลิงก์</button>
        <button type="button" className={tbtn} style={tbtnStyle} onClick={() => linePrefix('- ', 'รายการ')}>• รายการ</button>
        <button type="button" className={tbtn} style={tbtnStyle} onClick={() => linePrefix('> ', 'ข้อความอ้างอิง')}>❝ อ้างอิง</button>
        <button type="button" className={tbtn} style={tbtnStyle} onClick={() => edit(() => ({ text: '\n\n---\n\n' }))}>— เส้นคั่น</button>
        <button type="button" className={tbtn} style={{ ...tbtnStyle, color: 'var(--accent)' }} disabled={uploading} onClick={() => imgInput.current?.click()}>
          {uploading ? 'กำลังอัปโหลด…' : '🖼 แทรกรูป'}
        </button>
        <input ref={imgInput} type="file" accept="image/*" multiple className="hidden" onChange={e => onPickInlineImage(e.target.files)} />
        <button type="button" className={tbtn + ' ml-auto lg:hidden'} style={tbtnStyle} onClick={() => setShowPreview(v => !v)}>
          {showPreview ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่าง'}
        </button>
      </div>
      <p className="text-[11px] text-muted mb-2">วางรูปจากคลิปบอร์ด (Ctrl+V) ลงในช่องเขียนได้เลย · ห้ามพิมพ์ {'{ } <'} ในข้อความธรรมดา · ตารางแบบ | ยังไม่รองรับบนเว็บ</p>

      <div className={'grid gap-4 ' + (showPreview ? 'lg:grid-cols-2' : 'grid-cols-1')}>
        <textarea id="post-content" ref={taRef} value={draft.content} onChange={e => set('content', e.target.value)} onPaste={onPaste}
          spellCheck={false}
          className="w-full rounded-xl p-4 text-[14px] text-primary outline-none font-mono leading-relaxed"
          style={{ ...inputStyle, minHeight: 560, resize: 'vertical' }}
          placeholder="เขียนบทความด้วย Markdown…" />
        {showPreview && (
          <div className="rounded-xl p-4 overflow-auto" style={{ ...box, minHeight: 560, maxHeight: 900 }}>
            <p className="text-[10px] uppercase tracking-wide text-muted mb-3">ตัวอย่าง</p>
            <article className="prose prose-sm max-w-none" style={{ color: 'var(--text-primary)', lineHeight: 1.8 }}>
              <ReactMarkdown>{draft.content || '*ยังไม่มีเนื้อหา*'}</ReactMarkdown>
            </article>
          </div>
        )}
      </div>
    </div>
  )
}
