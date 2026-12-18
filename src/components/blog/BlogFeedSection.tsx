// server component: ใช้ในหน้าที่เป็น server component (ไม่มี 'use client')
import { getAllPosts } from '@/lib/posts'
import BlogFeed from './BlogFeed'

export default function BlogFeedSection() {
  return <BlogFeed posts={getAllPosts()} />
}
