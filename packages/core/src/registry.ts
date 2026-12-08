import {
  ToolCategory,
  ToolManifest,
  ToolManifestSchema,
  ToolStatus,
} from "@meetstack/contracts";
import {
  DuplicateModuleError,
  InvalidManifestError,
  ModuleNotFoundError,
} from "./errors.js";

export class ModuleRegistry {
  private readonly modules = new Map<string, ToolManifest>();

  /**
   * Registers a tool module manifest in the registry.
   * Validates the manifest schema and guarantees identifier uniqueness.
   *
   * @param manifest - The tool module manifest to register
   * @throws DuplicateModuleError if a module with the same ID already exists
   * @throws InvalidManifestError if the manifest does not satisfy ToolManifestSchema
   */
  public register(manifest: ToolManifest): void {
    const parseResult = ToolManifestSchema.safeParse(manifest);
    if (!parseResult.success) {
      throw new InvalidManifestError(
        manifest?.id || "unknown",
        parseResult.error.format(),
      );
    }

    const validated = parseResult.data;

    if (this.modules.has(validated.id)) {
      throw new DuplicateModuleError(validated.id);
    }

    this.modules.set(validated.id, Object.freeze({ ...validated }));
  }

  /**
   * Retrieves a module manifest by its identifier.
   */
  public get(id: string): ToolManifest | undefined {
    return this.modules.get(id);
  }

  /**
   * Retrieves a module manifest by its identifier or throws ModuleNotFoundError.
   */
  public getOrThrow(id: string): ToolManifest {
    const manifest = this.get(id);
    if (!manifest) {
      throw new ModuleNotFoundError(id);
    }
    return manifest;
  }

  /**
   * Checks if a module is registered.
   */
  public has(id: string): boolean {
    return this.modules.has(id);
  }

  /**
   * Returns all registered module manifests.
   */
  public list(): ToolManifest[] {
    return Array.from(this.modules.values());
  }

  /**
   * Returns all registered modules matching a specific category.
   */
  public findByCategory(category: ToolCategory): ToolManifest[] {
    return this.list().filter((m) => m.category === category);
  }

  /**
   * Returns all registered modules matching a specific status.
   */
  public findByStatus(status: ToolStatus): ToolManifest[] {
    return this.list().filter((m) => m.status === status);
  }

  /**
   * Total count of registered modules.
   */
  public get size(): number {
    return this.modules.size;
  }

  /**
   * Clears all registered modules. Useful for test isolation.
   */
  public clear(): void {
    this.modules.clear();
  }
}

/**
 * Global default instance of the module registry.
 */
export const defaultModuleRegistry = new ModuleRegistry();
