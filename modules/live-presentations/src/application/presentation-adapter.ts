import type {
  PresentationCapabilities,
  PresentationPlaybackState,
  PresentationSource,
} from "@meetstack/contracts";
import { getPresentationCapabilities } from "@meetstack/contracts";

export interface PresentationAdapter {
  readonly source: PresentationSource;
  load(): Promise<void>;
  getState(): Promise<PresentationPlaybackState>;
  nextStep(): Promise<void>;
  previousStep(): Promise<void>;
  nextSlide(): Promise<void>;
  previousSlide(): Promise<void>;
  goToSlide(index: number): Promise<void>;
  goToStep(slideIndex: number, stepIndex: number): Promise<void>;
  getCapabilities(): PresentationCapabilities;
  destroy(): Promise<void>;
}

export function createInitialPlaybackState(params: {
  presentationId: string;
  presentationVersionId: string;
  sessionId: string;
  totalSlides: number;
}): PresentationPlaybackState {
  return {
    presentationId: params.presentationId,
    presentationVersionId: params.presentationVersionId,
    sessionId: params.sessionId,
    currentSlide: 1,
    totalSlides: Math.max(1, params.totalSlides),
    currentStep: 0,
    totalSteps: null,
    initialStep: 0,
    colorMode: "auto",
    revision: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function getAdapterCapabilities(
  source: PresentationSource,
): PresentationCapabilities {
  return getPresentationCapabilities(source);
}
