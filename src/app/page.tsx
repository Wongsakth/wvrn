// server component: เตรียมบทความฝั่ง server แล้วส่งเข้า HomeClient (หน้าแรกเดิม)
import HomeClient from './HomeClient'
import BlogFeedSection from '@/components/blog/BlogFeedSection'

export default function Page() {
  return <HomeClient blogFeed={<BlogFeedSection />} />
}
