import { Slide } from "./slide.js";

export interface PresentationSessionState {
  currentSlideIndex: number;
  currentStepIndex: number;
  totalSlides: number;
  isTimerRunning: boolean;
  elapsedSeconds: number;
  laserPosition?: { x: number; y: number };
}

export class Presentation {
  constructor(
    public readonly id: string,
    public readonly title: string,
    public readonly author: string,
    public readonly slides: Slide[],
    public readonly targetDurationMinutes: number = 30,
  ) {
    if (slides.length === 0) {
      throw new Error("Presentation must have at least one slide");
    }
  }

  public get totalSlides(): number {
    return this.slides.length;
  }

  public getSlide(index: number): Slide | undefined {
    return this.slides[index];
  }
}
