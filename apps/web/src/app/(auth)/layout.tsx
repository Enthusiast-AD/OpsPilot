import type { ReactNode } from 'react';
import { BrandMark } from '@/components/brand-mark';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="mb-8">
        <BrandMark subtitle="Supervisor Command Console" />
      </div>
      <div className="w-full max-w-md">{children}</div>
      <p className="mt-8 text-xs tracking-wider text-muted-foreground uppercase">
        Secure · Tenant Isolated · Field Ready
      </p>
    </div>
  );
}
