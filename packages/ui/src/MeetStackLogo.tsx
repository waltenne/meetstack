import { cn } from "./cn.js";

export type MeetStackLogoVariant =
  "icon" | "full" | "compact" | "horizontal" | "centered";

export interface MeetStackLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  variant?: MeetStackLogoVariant;
  showWordmark?: boolean;
  className?: string;
  decorative?: boolean;
  accessibleLabel?: string;
  subtitle?: string;
}

const SIZE_PX: Record<NonNullable<MeetStackLogoProps["size"]>, number> = {
  sm: 24,
  md: 32,
  lg: 48,
  xl: 64,
};

export function MeetStackLogo({
  size = "md",
  variant = "horizontal",
  showWordmark,
  className,
  decorative = false,
  accessibleLabel = "MeetStack",
  subtitle,
}: MeetStackLogoProps) {
  const px = SIZE_PX[size];
  const src = px >= 48 ? "/branding/logo-128.png" : "/branding/logo-64.png";
  const shouldShowWordmark =
    showWordmark ?? (variant !== "icon" && variant !== "compact");

  const isCentered = variant === "centered";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2.5 select-none",
        isCentered && "flex-col text-center gap-3",
        className,
      )}
      aria-label={decorative ? undefined : accessibleLabel}
    >
      <img
        src={src}
        alt={decorative || shouldShowWordmark ? "" : accessibleLabel}
        aria-hidden={decorative || shouldShowWordmark ? true : undefined}
        width={px}
        height={px}
        className="shrink-0 object-contain rounded-lg"
      />
      {shouldShowWordmark && (
        <div
          className={cn("min-w-0", isCentered ? "text-center" : "text-left")}
        >
          <span className="block font-semibold tracking-tight text-foreground leading-none">
            MeetStack
          </span>
          {subtitle && (
            <span className="block text-[10px] font-mono tracking-wider text-muted-foreground mt-1 uppercase">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
