// app/welcome/page.tsx
'use client'
import { useRouter } from 'next/navigation'

export default function WelcomePage() {
  const router = useRouter()

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', background: 'var(--surface-0)' }}>
      <div style={{ width: '100%', maxWidth: 420, borderRadius: 16, overflow: 'hidden', border: '0.5px solid var(--border)' }}>

        {/* Header สีเขียว LINE */}
        <div style={{ background: '#06C755', padding: '20px 24px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="#06C755">
              <path d="M19.365 9.863c.349 0 .63.285.63.63 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.627-.63.349 0 .631.285.631.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/>
            </svg>
          </div>
          <div>
            <div style={{ color: 'white', fontSize: 17, fontWeight: 500 }}>ยินดีต้อนรับสู่ WVRN!</div>
            <div style={{ color: 'rgba(255,255,255,.82)', fontSize: 12, marginTop: 2 }}>เชื่อม LINE เพื่อรับแจ้งเตือนคอนเสิร์ต</div>
          </div>
        </div>

        {/* Body */}
        <div style={{ background: 'var(--surface-1)', padding: '20px 24px' }}>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            ไม่อยากพลาดงานที่ชอบ? เชื่อม LINE ได้เลย — ฟรี ไม่มีค่าใช้จ่าย
          </p>

          {/* 3 Steps */}
          <div style={{ display: 'flex', gap: 0, marginBottom: 20 }}>
            {[
              { n: 1, t: 'เพิ่มเพื่อน', s: '@WVRN' },
              { n: 2, t: 'พิมพ์ id', s: 'รับ User ID' },
              { n: 3, t: 'วาง ID', s: 'ในแอป' },
            ].map((step, i) => (
              <div key={i} style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
                {i < 2 && (
                  <div style={{ position: 'absolute', top: 14, right: 0, width: '50%', height: 1.5, background: 'var(--border)', transform: 'translateX(50%)' }} />
                )}
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#06C755', color: 'white', fontSize: 12, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 6px' }}>
                  {step.n}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  {step.t}<br />{step.s}
                </div>
              </div>
            ))}
          </div>

          {/* CTA */}
          <a href="/profile?section=notifications"
            style={{ display: 'block', width: '100%', padding: '11px', borderRadius: 10, background: '#06C755', color: 'white', fontSize: 14, fontWeight: 500, textAlign: 'center', textDecoration: 'none', marginBottom: 10 }}>
            เชื่อม LINE เลย
          </a>
          <button
            onClick={() => router.push('/')}
            style={{ display: 'block', width: '100%', padding: '10px', borderRadius: 10, background: 'transparent', border: '0.5px solid var(--border)', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}>
            ข้ามก่อน ทำทีหลังได้ที่การตั้งค่า
          </button>
        </div>
      </div>
    </div>
  )
}
