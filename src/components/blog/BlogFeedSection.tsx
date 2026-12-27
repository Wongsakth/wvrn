// server component: ใช้ในหน้าที่เป็น server component (ไม่มี 'use client')
import { getAllPosts } from '@/lib/posts'
import BlogFeed from './BlogFeed'

export default async function BlogFeedSection() {
  const posts = await getAllPosts()
  return <BlogFeed posts={posts} />
}
