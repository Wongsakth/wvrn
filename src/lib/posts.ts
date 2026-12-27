// อ่านบทความจาก 2 แหล่ง: ตาราง posts (เขียนผ่านหน้า admin) และไฟล์ .mdx ใน src/content/posts
// ถ้า slug ซ้ำกัน ใช้ของฐานข้อมูลก่อน
import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { cache } from 'react'
import { createServerClient } from '@/lib/supabase-server'

const POSTS_DIR = path.join(process.cwd(), 'src/content/posts')

export interface Post {
  slug: string
  title: string
  description: string
  date: string
  tags: string[]
  cover: string
  content: string
  source: 'db' | 'file'
}

function normDate(d: unknown): string {
  if (!d) return ''
  if (d instanceof Date) return d.toISOString().slice(0, 10)
  return String(d)
}

function readFilePost(slug: string): Post | null {
  const filePath = path.join(POSTS_DIR, `${slug}.mdx`)
  if (!fs.existsSync(filePath)) return null
  const { data, content } = matter(fs.readFileSync(filePath, 'utf-8'))
  return {
    slug,
    title: data.title ?? 'ไม่มีชื่อ',
    description: data.description ?? '',
    date: normDate(data.date),
    tags: data.tags ?? [],
    cover: data.cover ?? '',
    content,
    source: 'file',
  }
}

export function getFilePostSlugs(): string[] {
  if (!fs.existsSync(POSTS_DIR)) return []
  return fs.readdirSync(POSTS_DIR).filter(f => f.endsWith('.mdx')).map(f => f.replace(/\.mdx$/, ''))
}

function rowToPost(r: any): Post {
  return {
    slug: r.slug,
    title: r.title ?? 'ไม่มีชื่อ',
    description: r.description ?? '',
    date: normDate(r.date),
    tags: r.tags ?? [],
    cover: r.cover ?? '',
    content: r.content ?? '',
    source: 'db',
  }
}

export const getPost = cache(async (slug: string): Promise<Post | null> => {
  try {
    const sb = createServerClient()
    const { data } = await sb.from('posts').select('*').eq('slug', slug).eq('published', true).maybeSingle()
    if (data) return rowToPost(data)
  } catch { /* ตารางยังไม่ถูกสร้างหรือเชื่อมต่อไม่ได้ → ใช้ไฟล์ */ }
  return readFilePost(slug)
})

export const getAllPosts = cache(async (): Promise<Omit<Post, 'content'>[]> => {
  const map = new Map<string, Post>()
  for (const slug of getFilePostSlugs()) {
    const p = readFilePost(slug)
    if (p) map.set(slug, p)
  }
  try {
    const sb = createServerClient()
    const { data } = await sb.from('posts')
      .select('slug,title,description,date,tags,cover,content')
      .eq('published', true)
    for (const r of data ?? []) map.set(r.slug, rowToPost(r))
  } catch { /* ใช้เฉพาะไฟล์ */ }
  return Array.from(map.values())
    .map(({ content, ...rest }) => rest)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
})

// สำหรับ sitemap / indexnow
export async function getAllPostSlugs(): Promise<{ slug: string; date: string }[]> {
  return (await getAllPosts()).map(p => ({ slug: p.slug, date: p.date }))
}
