import { ReactNode } from "react";

interface AudienceLayoutProps {
  children: ReactNode;
}

export function AudienceLayout({ children }: AudienceLayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-center p-4 sm:p-6 selection:bg-primary/20 selection:text-primary">
      <div className="w-full max-w-lg mx-auto">{children}</div>
    </div>
  );
}
