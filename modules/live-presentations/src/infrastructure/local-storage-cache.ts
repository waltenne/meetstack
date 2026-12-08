import { Presentation } from "../domain/presentation.js";

export interface ProjectorCache {
  save(presentation: Presentation): Promise<void>;
  load(id: string): Promise<Presentation | undefined>;
  has(id: string): Promise<boolean>;
}

export class LocalStorageProjectorCache implements ProjectorCache {
  private readonly prefix = "meetstack:presentation:cache:";

  public async save(presentation: Presentation): Promise<void> {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        `${this.prefix}${presentation.id}`,
        JSON.stringify(presentation),
      );
    } catch {
      // Storage quota or unavailable in environment
    }
  }

  public async load(id: string): Promise<Presentation | undefined> {
    if (typeof localStorage === "undefined") return undefined;
    try {
      const data = localStorage.getItem(`${this.prefix}${id}`);
      if (!data) return undefined;
      const parsed = JSON.parse(data);
      return new Presentation(
        parsed.id,
        parsed.title,
        parsed.author,
        parsed.slides,
        parsed.targetDurationMinutes,
      );
    } catch {
      return undefined;
    }
  }

  public async has(id: string): Promise<boolean> {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(`${this.prefix}${id}`) !== null;
  }
}
