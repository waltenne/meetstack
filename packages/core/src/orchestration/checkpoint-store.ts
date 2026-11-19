import fs from "node:fs";
import path from "node:path";
import type { TaskCheckpoint } from "./types.js";

export class CheckpointStore {
  private checkpoints: Map<string, TaskCheckpoint> = new Map();
  private readonly filePath: string;

  constructor(storagePath?: string) {
    this.filePath =
      storagePath ||
      path.resolve(process.cwd(), ".orchestration", "checkpoints.json");
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf-8");
        const list: TaskCheckpoint[] = JSON.parse(raw);
        for (const cp of list) {
          this.checkpoints.set(cp.taskId, cp);
        }
      }
    } catch (err) {
      console.warn("Aviso ao carregar checkpoints do disco:", err);
    }
  }

  private syncToDisk(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const list = Array.from(this.checkpoints.values());
      const tempPath = `${this.filePath}.tmp.${Date.now()}`;
      fs.writeFileSync(tempPath, JSON.stringify(list, null, 2), "utf-8");
      fs.renameSync(tempPath, this.filePath);
    } catch (err) {
      console.error("Falha ao persistir checkpoints no disco:", err);
    }
  }

  public saveCheckpoint(checkpoint: TaskCheckpoint): TaskCheckpoint {
    const updated: TaskCheckpoint = {
      ...checkpoint,
      updatedAt: new Date().toISOString(),
    };
    this.checkpoints.set(checkpoint.taskId, updated);
    this.syncToDisk();
    return updated;
  }

  public getCheckpoint(taskId: string): TaskCheckpoint | undefined {
    return this.checkpoints.get(taskId);
  }

  public getAllCheckpoints(): TaskCheckpoint[] {
    return Array.from(this.checkpoints.values());
  }

  public deleteCheckpoint(taskId: string): boolean {
    const deleted = this.checkpoints.delete(taskId);
    if (deleted) {
      this.syncToDisk();
    }
    return deleted;
  }

  public clear(): void {
    this.checkpoints.clear();
    this.syncToDisk();
  }
}
