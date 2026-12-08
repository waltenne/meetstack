import { ReactNode } from "react";

interface StageLayoutProps {
  children: ReactNode;
}

export function StageLayout({ children }: StageLayoutProps) {
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#111513] text-[#F1F3EE] select-none">
      {children}
    </div>
  );
}

export default StageLayout;
