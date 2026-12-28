// src/app/sitemap.ts
// @ts-nocheck
import { MetadataRoute } from 'next'
import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { createServerClient } from '@/lib/supabase-server'

// สร้างใหม่ทุก 1 ชม. (ไม่ใช่ค้างตั้งแต่ build)
export const revalidate = 3600

const BASE = 'https://www.wvrn.app'
const PAGE = 1000 // Supabase คืนสูงสุด 1,000 แถวต่อครั้ง

// ดึงทุกแถวที่มี slug แบบแบ่งหน้า และ log error แทนที่จะกลืนเงียบ
async function fetchAll(sb, table: string, columns: string, opts: { indexableOnly?: boolean } = {}) {
  const rows: any[] = []
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select(columns).not('slug', 'is', null).is('deleted_at', null)
    if (opts.indexableOnly) q = q.eq('is_indexable', true) // ต้องรัน SQL เพิ่มคอลัมน์ก่อน deploy
    const { data, error } = await q.order('slug').range(from, from + PAGE - 1)
    if (error) {
      console.error(`[sitemap] ${table} failed:`, error.message)
      break
    }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) break
  }
  console.log(`[sitemap] ${table}: ${rows.length} rows`)
  return rows
}

// บทความบล็อก: src/content/posts/*.mdx (ใช้ date ใน frontmatter เป็น lastModified)
function getPosts() {
  try {
    const dir = path.join(process.cwd(), 'src/content/posts')
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .filter(f => f.endsWith('.mdx'))
      .map(f => {
        const { data } = matter(fs.readFileSync(path.join(dir, f), 'utf-8'))
        const d = data.date ? new Date(data.date) : null
        return { slug: f.replace(/\.mdx$/, ''), date: d && !isNaN(d.getTime()) ? d : undefined }
      })
  } catch (e) {
    console.error('[sitemap] posts failed:', e)
    return []
  }
}

// บทความที่เขียนผ่าน /admin/blog (ตาราง posts เฉพาะที่ published) — ถ้าพังให้ใช้ไฟล์ .mdx ต่อ
async function getDbPosts(sb) {
  try {
    const { data, error } = await sb.from('posts').select('slug, date, updated_at').eq('published', true)
    if (error) throw error
    return (data ?? []).map(r => {
      const d = new Date(r.updated_at || r.date)
      return { slug: r.slug, date: !isNaN(d.getTime()) ? d : undefined }
    })
  } catch (e) {
    console.error('[sitemap] db posts failed:', e?.message ?? e)
    return []
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sb = createServerClient()
  const filePosts = getPosts()
  const dbPosts = await getDbPosts(sb)
  // slug ซ้ำกัน ให้ DB ชนะ (ตรงกับ lib/posts.ts)
  const postMap = new Map()
  for (const p of filePosts) postMap.set(p.slug, p)
  for (const p of dbPosts) postMap.set(p.slug, p)
  const posts = [...postMap.values()]
  console.log(`[sitemap] posts: ${filePosts.length} files + ${dbPosts.length} db = ${posts.length} unique`)

  const [events, artists, venues] = await Promise.all([
    fetchAll(sb, 'events', 'slug, updated_at', { indexableOnly: true }),
    // artists/venues: ดึงแค่ slug ก่อน (ถ้ามีคอลัมน์ updated_at ค่อยเพิ่ม)
    fetchAll(sb, 'artists', 'slug'),
    fetchAll(sb, 'venues', 'slug'),
  ])

  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE, lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    { url: `${BASE}/events`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE}/artists`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE}/venues`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/schedule/big-mountain-2026`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${BASE}/blog`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.7 },
  ]

  const u = (path: string, slug: string) => `${BASE}/${path}/${encodeURIComponent(slug)}`

  return [
    ...staticPages,
    ...posts.map(p => ({
      url: `${BASE}/blog/${encodeURIComponent(p.slug)}`,
      ...(p.date ? { lastModified: p.date } : {}),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    ...events.map(e => ({
      url: u('events', e.slug),
      lastModified: new Date(e.updated_at || Date.now()),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    ...artists.map(a => ({
      url: u('artists', a.slug),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    ...venues.map(v => ({
      url: u('venues', v.slug),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
  ]
}
