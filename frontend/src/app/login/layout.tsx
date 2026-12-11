import { LoginLayoutShell } from '@/components/layout/LoginLayoutShell';

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <LoginLayoutShell>{children}</LoginLayoutShell>;
}
