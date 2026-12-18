import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

export type PostMeta = {
  slug: string
  title: string
  description: string
  date: string
  tags: string[]
  cover: string
}

// อ่านบทความทั้งหมดจาก src/content/posts (ฝั่ง server เท่านั้น) เรียงใหม่ → เก่า
export function getAllPosts(): PostMeta[] {
  try {
    const dir = path.join(process.cwd(), 'src/content/posts')
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .filter(f => f.endsWith('.mdx'))
      .map(f => {
        const { data } = matter(fs.readFileSync(path.join(dir, f), 'utf-8'))
        return {
          slug: f.replace(/\.mdx$/, ''),
          title: String(data.title ?? 'ไม่มีชื่อ'),
          description: String(data.description ?? ''),
          date: data.date ? String(data.date) : '',
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          cover: String(data.cover ?? ''),
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  } catch (e) {
    console.error('[posts] read failed:', e)
    return []
  }
}
