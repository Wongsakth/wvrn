'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { PostMeta } from '@/lib/posts'

const MAX = 3

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function fmt(date: string) {
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' })
}

/**
 * posts มาจาก server (BlogFeedSection) → HTML แรกมีลิงก์บทความล่าสุด 3 ชิ้นให้ Google เห็น
 * หลังโหลดเสร็จจึงสุ่มใหม่ในเบราว์เซอร์ (ไม่สุ่มตอน render ฝั่ง server เพื่อกัน hydration ไม่ตรงกัน)
 */
export default function BlogFeed({ posts }: { posts: PostMeta[] }) {
  const [shown, setShown] = useState<PostMeta[]>(posts.slice(0, MAX))

  useEffect(() => {
    if (posts.length > 0) setShown(shuffle(posts).slice(0, MAX))
  }, [posts])

  if (shown.length === 0) return null

  return (
    <section aria-labelledby="blog-feed-title" className="mt-8 mb-6">
      <div className="flex items-baseline justify-between mb-3">
        <h2 id="blog-feed-title" className="text-[17px] font-medium text-primary">บทความน่าอ่าน</h2>
        <Link href="/blog" className="text-[13px] text-muted hover:text-primary transition-colors">ดูทั้งหมด →</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(p => (
          <Link key={p.slug} href={`/blog/${p.slug}`}
            className="block rounded-2xl overflow-hidden transition-all hover:scale-[1.01]"
            style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
            {p.cover && (
              <img src={p.cover} alt={p.title} width={600} height={300} loading="lazy"
                className="w-full h-32 object-cover" />
            )}
            <div className="p-4">
              {p.tags.length > 0 && (
                <div className="flex gap-1.5 flex-wrap mb-2">
                  {p.tags.slice(0, 2).map(tag => (
                    <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                      style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>{tag}</span>
                  ))}
                </div>
              )}
              <h3 className="text-[14px] font-medium text-primary leading-snug line-clamp-2">{p.title}</h3>
              {p.description && <p className="text-[12px] text-muted mt-1 line-clamp-2">{p.description}</p>}
              {p.date && <p className="text-[11px] text-muted mt-2">{fmt(p.date)}</p>}
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
