// layout ชั้นนี้ไม่ต้องมี <html>/<body> (มีอยู่ใน src/app/layout.tsx แล้ว)
export default function EventsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
