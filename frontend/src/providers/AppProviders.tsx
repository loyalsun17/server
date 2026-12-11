'use client';

import { AuthProvider } from './AuthProvider';
import { ThemeAppearanceProvider } from './ThemeAppearanceProvider';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ThemeAppearanceProvider>{children}</ThemeAppearanceProvider>
    </AuthProvider>
  );
}
