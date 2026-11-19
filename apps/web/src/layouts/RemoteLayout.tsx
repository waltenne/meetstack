import { ReactNode } from "react";

interface RemoteLayoutProps {
  children: ReactNode;
}

export function RemoteLayout({ children }: RemoteLayoutProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-cyan-500/20 selection:text-cyan-400">
      {children}
    </div>
  );
}
