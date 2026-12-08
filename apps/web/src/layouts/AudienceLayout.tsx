import { ReactNode } from "react";

interface AudienceLayoutProps {
  children: ReactNode;
}

export function AudienceLayout({ children }: AudienceLayoutProps) {
  return (
    <div className="min-h-screen bg-[#111513] text-[#F1F3EE] flex flex-col justify-start items-center p-0 sm:py-6 sm:px-4">
      <div className="w-full max-w-md mx-auto sm:border sm:border-[#334139] sm:rounded-3xl sm:shadow-2xl sm:bg-[#1D2420] flex flex-col min-h-screen sm:min-h-[88vh] overflow-hidden relative">
        {children}
      </div>
    </div>
  );
}

export default AudienceLayout;
