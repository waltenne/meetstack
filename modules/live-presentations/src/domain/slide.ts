export interface SlideStep {
  id: string;
  order: number;
  content: string;
}

export interface Slide {
  id: string;
  order: number;
  title: string;
  content?: string;
  notes?: string;
  durationSeconds?: number;
  steps?: SlideStep[];
}
