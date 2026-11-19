import { ReactNode } from "react";

interface StageLayoutProps {
  children: ReactNode;
}

export function StageLayout({ children }: StageLayoutProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center relative overflow-hidden select-none">
      {children}
    </div>
  );
}
