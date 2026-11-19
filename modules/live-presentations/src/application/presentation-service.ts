import {
  Presentation,
  PresentationSessionState,
} from "../domain/presentation.js";

export class PresentationService {
  /**
   * Calculates pacing deviation in seconds based on expected slide pace vs actual elapsed time.
   * Negative: ahead of schedule. Positive: behind schedule.
   */
  public calculatePacingDeviation(
    presentation: Presentation,
    state: PresentationSessionState,
  ): number {
    const totalTargetSeconds = presentation.targetDurationMinutes * 60;
    const expectedPerSlide = totalTargetSeconds / presentation.totalSlides;
    const expectedElapsed = state.currentSlideIndex * expectedPerSlide;

    return Math.round(state.elapsedSeconds - expectedElapsed);
  }

  /**
   * Validates next slide boundary.
   */
  public getNextSlideIndex(currentIndex: number, totalSlides: number): number {
    if (currentIndex + 1 < totalSlides) {
      return currentIndex + 1;
    }
    return currentIndex;
  }

  /**
   * Validates previous slide boundary.
   */
  public getPreviousSlideIndex(currentIndex: number): number {
    if (currentIndex > 0) {
      return currentIndex - 1;
    }
    return 0;
  }
}
