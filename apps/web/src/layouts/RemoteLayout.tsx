import { ReactNode } from "react";

interface RemoteLayoutProps {
  children: ReactNode;
}

export function RemoteLayout({ children }: RemoteLayoutProps) {
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#111513] text-[#F1F3EE] flex justify-center items-center sm:p-4">
      <div className="w-full max-w-md h-full sm:h-[94vh] flex flex-col justify-between sm:border sm:border-[#334139] sm:rounded-3xl sm:shadow-2xl bg-[#111513] overflow-hidden relative">
        {children}
      </div>
    </div>
  );
}

export default RemoteLayout;
