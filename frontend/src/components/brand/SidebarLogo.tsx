import Link from 'next/link';
import { BrandBanner } from '@/components/brand/BrandBanner';

export function SidebarLogo() {
  return (
    <Link href="/" style={{ display: 'block', textDecoration: 'none' }}>
      <BrandBanner
        priority
        className="h-auto w-full max-w-[14.375rem] object-contain object-left"
      />
    </Link>
  );
}
