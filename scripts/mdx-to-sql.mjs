// อ่าน src/content/posts/*.mdx -> เขียนไฟล์ mdx-to-posts.sql
// ไม่ต่อ DB ไม่แก้ ไม่ลบไฟล์ .mdx ใดๆ  (รันเท่าไหร่ก็ได้)
// ใช้: node scripts/mdx-to-sql.mjs
import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'

const dir = path.join(process.cwd(), 'src', 'content', 'posts')
const out = path.join(process.cwd(), 'mdx-to-posts.sql')
const files = fs.readdirSync(dir).filter(f => f.endsWith('.mdx')).sort()

const dq = (s, i) => { // dollar-quote ที่ไม่ชนกับเนื้อหา
  let tag = 'q' + i
  while (s.includes('$' + tag + '$')) tag += 'x'
  return `$${tag}$${s}$${tag}$`
}
const iso = v => {
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  const m = String(v ?? '').match(/^\d{4}-\d{2}-\d{2}/)
  return m ? m[0] : null
}

const rows = [], problems = []
files.forEach((f, i) => {
  const slug = f.replace(/\.mdx$/, '')
  const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'))
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) problems.push(`${f}: ชื่อไฟล์ไม่ตรงรูปแบบ slug (a-z 0-9 -) ข้าม`)
  else if (!data.title) problems.push(`${f}: ไม่มี title ข้าม`)
  else if (!iso(data.date)) problems.push(`${f}: date อ่านไม่ได้ ข้าม`)
  else {
    const tags = Array.isArray(data.tags) ? data.tags.map(String) : []
    rows.push(`-- ${f}
insert into public.posts (slug, title, description, content, tags, cover, date, published)
values (
  ${dq(slug, i * 10)},
  ${dq(String(data.title), i * 10 + 1)},
  ${dq(String(data.description ?? ''), i * 10 + 2)},
  ${dq(content.replace(/^\s+/, ''), i * 10 + 3)},
  ${tags.length ? 'array[' + tags.map((t, j) => dq(t, i * 10 + 4 + (j % 5))).join(',') + ']::text[]' : "'{}'::text[]"},
  ${dq(String(data.cover ?? ''), i * 10 + 9)},
  '${iso(data.date)}'::date,
  true
)
on conflict (slug) do nothing;`)
  }
})

const slugs = files.map(f => f.replace(/\.mdx$/, '')).filter(s => /^[a-z0-9][a-z0-9-]*$/.test(s))
const sql = `-- ย้ายบทความ .mdx -> ตาราง posts  (สร้างโดย scripts/mdx-to-sql.mjs)
-- ปลอดภัย: on conflict do nothing = ไม่ทับของที่มีอยู่ ไม่ลบอะไร
-- ก่อนรัน: เช็กว่า SQL Editor เปิดโปรเจกต์ lddjqxurpdxeytmywhng

begin;
${rows.join('\n\n')}
commit;

-- ตรวจผล (รันแยกหลังจากข้างบน)
-- select slug, title, date, published, length(content) as chars from public.posts order by date desc;

-- ถ้าต้องการย้อนกลับ (ลบเฉพาะที่นำเข้า ไฟล์ .mdx ยังอยู่ครบ)
-- delete from public.posts where slug in (${slugs.map(s => `'${s}'`).join(', ')});
`
fs.writeFileSync(out, sql)
console.log(`อ่าน ${files.length} ไฟล์ -> สร้าง SQL ${rows.length} บทความ => ${out}`)
problems.forEach(p => console.log('ข้าม:', p))
