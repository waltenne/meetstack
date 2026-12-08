import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  QuizLeaderboardEntryV2,
  QuizPodiumPhase,
  QuizPodiumSettings,
} from "@meetstack/contracts";
import { detectWebGLSupport } from "./quality-manager.js";
import { PodiumFallback2D } from "./PodiumFallback2D.js";

const LazyCinematicPodiumCanvas = lazy(
  () => import("./CinematicPodiumCanvas.js"),
);

class PodiumErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export interface CinematicPodiumProps {
  phase: QuizPodiumPhase;
  revealedRanks: readonly number[];
  availableRanks: readonly number[];
  podium: readonly QuizLeaderboardEntryV2[];
  totalParticipants: number;
  settings: QuizPodiumSettings;
  accentColor?: string;
  reducedMotion?: boolean;
  forceFallback2D?: boolean;
}

/**
 * Lazy-loaded Three.js Cinematic Podium 3D with automatic WebGL detection,
 * ErrorBoundary, context-loss recovery, and seamless 2D Fallback.
 */
export function CinematicPodium({
  phase,
  revealedRanks,
  availableRanks,
  podium,
  totalParticipants,
  settings,
  accentColor,
  reducedMotion = false,
  forceFallback2D = false,
}: CinematicPodiumProps) {
  const [fallbackReason, setFallbackReason] = useState<string | null>(() => {
    if (forceFallback2D) return "user_preference";
    if (!settings.enabled) return "podium_disabled";
    if (!detectWebGLSupport()) return "webgl_unavailable";
    return null;
  });

  const handleWebGLFailure = useCallback((reason: string) => {
    setFallbackReason(reason);
  }, []);

  const fallbackNode = useMemo(
    () => (
      <PodiumFallback2D
        phase={phase}
        style={settings.style}
        accentColor={accentColor}
        podium={podium}
        revealedRanks={revealedRanks}
        totalParticipants={totalParticipants}
        reducedMotion={reducedMotion}
        reason={fallbackReason ?? undefined}
      />
    ),
    [
      phase,
      settings.style,
      accentColor,
      podium,
      revealedRanks,
      totalParticipants,
      reducedMotion,
      fallbackReason,
    ],
  );

  if (fallbackReason || forceFallback2D || !settings.enabled) {
    return fallbackNode;
  }

  return (
    <PodiumErrorBoundary fallback={fallbackNode}>
      <Suspense fallback={fallbackNode}>
        <LazyCinematicPodiumCanvas
          phase={phase}
          revealedRanks={revealedRanks}
          availableRanks={availableRanks}
          podium={podium}
          totalParticipants={totalParticipants}
          settings={settings}
          accentColor={accentColor}
          reducedMotion={reducedMotion}
          onWebGLFailure={handleWebGLFailure}
        />
      </Suspense>
    </PodiumErrorBoundary>
  );
}
