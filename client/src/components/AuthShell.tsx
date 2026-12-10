import type { ReactNode } from 'react';

export default function AuthShell({ title, footer, children }: { title: string; footer: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh justify-center overflow-y-auto px-5 py-16 sm:items-center">
      <div className="w-full max-w-sm">
        <div className="mb-10 text-sm font-semibold tracking-tight">ConfNet</div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-8">{children}</div>
        <div className="mt-8 text-sm text-muted">{footer}</div>
      </div>
    </div>
  );
}
