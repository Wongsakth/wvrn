// src/lib/supabase-server.ts
// Client ฝั่ง server สำหรับอ่านข้อมูลสาธารณะ (ไม่ใช้ cookie)
// ใช้กับ sitemap.ts, generateMetadata และ server component ของหน้า event/artist/venue
import { createClient } from '@supabase/supabase-js'

export function createServerClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}
