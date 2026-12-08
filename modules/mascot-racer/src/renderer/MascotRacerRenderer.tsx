import { Component, useState, type ReactNode } from "react";
import type {
  CustomMascot,
  GraphicsQualityProfile,
  RaceAnimationIntensity,
  RaceSessionStatus,
  RaceThemeId,
  RacerEntry,
  TrackId,
} from "@meetstack/contracts";
import { isWebGLAvailable } from "../engine/quality-manager.js";
import { RaceCanvas } from "../presentation/RaceCanvas.js";
import { MascotRacerThreeCanvas } from "./three/MascotRacerThreeCanvas.js";

interface ErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  { onError: () => void; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export interface MascotRacerRendererProps {
  themeId: RaceThemeId;
  trackId?: TrackId;
  customMascot: CustomMascot | null;
  status: RaceSessionStatus;
  racers: RacerEntry[];
  durationSeconds: number;
  raceStartedAt: string | null;
  countdownEndsAt: string | null;
  showNames: boolean;
  animationIntensity: RaceAnimationIntensity;
  qualityProfile?: GraphicsQualityProfile;
  heightClassName?: string;
  forceFallback2D?: boolean;
}

export function MascotRacerRenderer({
  themeId,
  trackId = "countryside",
  customMascot,
  status,
  racers,
  durationSeconds,
  raceStartedAt,
  countdownEndsAt,
  showNames,
  animationIntensity,
  qualityProfile = "balanced",
  heightClassName,
  forceFallback2D = false,
}: MascotRacerRendererProps) {
  const [fallbackActive, setFallbackActive] = useState(
    () => forceFallback2D || !isWebGLAvailable(),
  );

  if (fallbackActive) {
    return (
      <div className="space-y-1.5" data-testid="mascot-racer-fallback-2d">
        <div className="text-[11px] text-muted-foreground">
          Modo gráfico simplificado 2D ativo (WebGL indisponível ou desativado)
        </div>
        <RaceCanvas
          themeId={themeId}
          customMascot={customMascot}
          status={status}
          racers={racers}
          durationSeconds={durationSeconds}
          raceStartedAt={raceStartedAt}
          countdownEndsAt={countdownEndsAt}
          showNames={showNames}
          animationIntensity={animationIntensity}
        />
      </div>
    );
  }

  return (
    <WebGLErrorBoundary onError={() => setFallbackActive(true)}>
      <div data-testid="mascot-racer-canvas">
        <MascotRacerThreeCanvas
          trackId={trackId}
          customMascot={customMascot}
          status={status}
          racers={racers}
          durationSeconds={durationSeconds}
          raceStartedAt={raceStartedAt}
          countdownEndsAt={countdownEndsAt}
          showNames={showNames}
          animationIntensity={animationIntensity}
          qualityProfile={qualityProfile}
          heightClassName={heightClassName}
          onWebGLContextLost={() => setFallbackActive(true)}
        />
      </div>
    </WebGLErrorBoundary>
  );
}
