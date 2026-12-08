import { describe, it, expect } from "vitest";
import { Presentation, PresentationService, Slide } from "../src/server.js";

describe("Live Presentations Module - Domain & Application", () => {
  const service = new PresentationService();

  const slides: Slide[] = [
    { id: "s1", order: 0, title: "Introdução" },
    { id: "s2", order: 1, title: "Conceito" },
    { id: "s3", order: 2, title: "Arquitetura" },
    { id: "s4", order: 3, title: "Conclusão" },
  ];

  it("should create a Presentation entity and enforce slide count", () => {
    const pres = new Presentation(
      "p1",
      "Palestra MeetStack",
      "Danilo",
      slides,
      20,
    );
    expect(pres.totalSlides).toBe(4);
    expect(pres.getSlide(0)?.title).toBe("Introdução");
    expect(pres.getSlide(99)).toBeUndefined();
  });

  it("should calculate correct slide boundaries", () => {
    expect(service.getNextSlideIndex(0, 4)).toBe(1);
    expect(service.getNextSlideIndex(3, 4)).toBe(3); // does not exceed totalSlides
    expect(service.getPreviousSlideIndex(2)).toBe(1);
    expect(service.getPreviousSlideIndex(0)).toBe(0); // does not go below 0
  });

  it("should calculate pacing deviation accurately", () => {
    // 20 minutes = 1200 seconds total, 4 slides = 300 seconds per slide
    const pres = new Presentation("p1", "Palestra Teste", "Danilo", slides, 20);

    // At slide index 1 (order 1, expected 300s):
    // If 300s elapsed -> pacing deviation 0
    const onTimeState = {
      currentSlideIndex: 1,
      currentStepIndex: 0,
      totalSlides: 4,
      isTimerRunning: true,
      elapsedSeconds: 300,
    };
    expect(service.calculatePacingDeviation(pres, onTimeState)).toBe(0);

    // If 400s elapsed -> behind schedule by +100s
    const slowState = { ...onTimeState, elapsedSeconds: 400 };
    expect(service.calculatePacingDeviation(pres, slowState)).toBe(100);

    // If 200s elapsed -> ahead of schedule by -100s
    const fastState = { ...onTimeState, elapsedSeconds: 200 };
    expect(service.calculatePacingDeviation(pres, fastState)).toBe(-100);
  });
});
