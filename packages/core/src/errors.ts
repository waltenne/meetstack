export class MeetStackError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class DuplicateModuleError extends MeetStackError {
  constructor(moduleId: string) {
    super(
      `Module with id "${moduleId}" is already registered. Module identifiers must be globally unique.`,
      "DUPLICATE_MODULE",
      409,
    );
  }
}

export class InvalidManifestError extends MeetStackError {
  constructor(
    moduleId: string,
    public readonly validationErrors: unknown,
  ) {
    super(
      `Manifest validation failed for module "${moduleId}".`,
      "INVALID_MANIFEST",
      422,
    );
  }
}

export class ModuleNotFoundError extends MeetStackError {
  constructor(moduleId: string) {
    super(
      `Module with id "${moduleId}" was not found in the registry.`,
      "MODULE_NOT_FOUND",
      404,
    );
  }
}

export class SessionNotFoundError extends MeetStackError {
  constructor(identifier: string) {
    super(`Session "${identifier}" was not found.`, "SESSION_NOT_FOUND", 404);
  }
}

export class SessionExpiredError extends MeetStackError {
  constructor(sessionId: string) {
    super(`Session "${sessionId}" has expired.`, "SESSION_EXPIRED", 410);
  }
}

export class SessionCodeConflictError extends MeetStackError {
  constructor(code: string) {
    super(
      `Session code "${code}" is already in use.`,
      "SESSION_CODE_CONFLICT",
      409,
    );
  }
}
