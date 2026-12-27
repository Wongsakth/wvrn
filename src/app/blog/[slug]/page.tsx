import { MDXRemote } from 'next-mdx-remote/rsc'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import ShareButtons from '@/components/blog/ShareButtons'
import { getPost, getFilePostSlugs } from '@/lib/posts'

// บทความจากหน้า admin ใช้ ISR: slug ใหม่เรนเดอร์ตอนมีคนเปิดครั้งแรก แล้วรีเฟรชทุก 5 นาที
export const revalidate = 300
export const dynamicParams = true

interface Props { params: { slug: string } }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost(params.slug)
  if (!post) return { title: 'ไม่พบบทความ', robots: { index: false } }
  const url = `https://www.wvrn.app/blog/${params.slug}`
  return {
    title:       post.title, // layout หลักเติม " | WVRN" ให้เอง
    description: post.description ?? '',
    alternates: {
      canonical: url,
    },
    openGraph: {
      title:       post.title,
      description: post.description ?? '',
      type:        'article',
      url,
      publishedTime: post.date,
      siteName: 'WVRN',
      images: post.cover
        ? [{ url: post.cover, width: 1200, height: 630 }]
        : [{ url: 'https://www.wvrn.app/logo.png', width: 1200, height: 630 }],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.description ?? '',
      images: post.cover ? [post.cover] : ['https://www.wvrn.app/logo.png'],
    },
  }
}

export async function generateStaticParams() {
  return getFilePostSlugs().map(slug => ({ slug }))
}

export default async function BlogPost({ params }: Props) {
  const post = await getPost(params.slug)

  if (!post) notFound()

  const url = `https://www.wvrn.app/blog/${params.slug}`
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description ?? '',
    inLanguage: 'th',
    ...(post.date ? { datePublished: String(post.date), dateModified: String(post.date) } : {}),
    image: post.cover || 'https://www.wvrn.app/logo.png',
    mainEntityOfPage: url,
    author: { '@type': 'Organization', name: 'WVRN' },
    publisher: { '@type': 'Organization', name: 'WVRN', url: 'https://www.wvrn.app' },
  }

  return (
    <div className="min-h-screen pb-24 md:pb-8" style={{ background: 'var(--surface-0)' }}>
      <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <div className="max-w-screen-md mx-auto px-4 sm:px-6 py-8">

        <Link href="/blog"
          className="inline-flex items-center gap-1.5 text-[13px] text-muted mb-6 hover:text-primary transition-colors">
          <ChevronLeft size={14} /> กลับไปบทความ
        </Link>

        {post.cover && (
          <img src={post.cover} alt={post.title}
            className="w-full h-64 object-cover rounded-2xl mb-6" />
        )}

        <div className="flex gap-2 flex-wrap mb-3">
          {(post.tags ?? []).map((tag: string) => (
            <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full font-medium"
              style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>
              {tag}
            </span>
          ))}
        </div>

        <h1 className="text-[26px] font-medium text-primary mb-2 leading-tight">{post.title}</h1>

        {post.date && (
          <p className="text-[12px] text-muted mb-4">
            {new Date(post.date).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        )}

        <div className="mb-8">
          <ShareButtons title={post.title} slug={params.slug} />
        </div>

        {/* MDX Content */}
        <article className="prose prose-sm max-w-none"
          style={{
            color: 'var(--text-primary)',
            lineHeight: 1.8,
          }}>
          <MDXRemote source={post.content} />
        </article>

        {/* Footer */}
        <div className="mt-12 pt-6" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="mb-5">
            <ShareButtons title={post.title} slug={params.slug} />
          </div>
          <p className="text-[13px] text-muted mb-3">อ่านบทความเพิ่มเติม</p>
          <Link href="/blog" className="btn-accent text-[13px] py-2 px-5">ดูบทความทั้งหมด</Link>
        </div>

      </div>
    </div>
  )
}
