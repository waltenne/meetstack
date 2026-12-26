import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import {
  Input,
  Textarea,
  Select,
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
  Toast,
  ToastContainer,
  EmptyState,
  ErrorState,
  Skeleton,
  LoadingState,
} from "../src/index.js";

const r = renderToStaticMarkup;

describe("Input", () => {
  it("renders standard input with accessible attributes", () => {
    const html = r(
      React.createElement(Input, {
        id: "email",
        type: "email",
        placeholder: "user@example.com",
        required: true,
      }),
    );
    expect(html).toContain('id="email"');
    expect(html).toContain('type="email"');
    expect(html).toContain('placeholder="user@example.com"');
    expect(html).toContain("required");
    expect(html).not.toContain('aria-invalid="true"');
  });

  it("sets aria-invalid and destructive border when error is true", () => {
    const html = r(React.createElement(Input, { error: true }));
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("border-destructive");
  });

  it("renders disabled state", () => {
    const html = r(React.createElement(Input, { disabled: true }));
    expect(html).toContain("disabled");
  });
});

describe("Textarea", () => {
  it("renders standard textarea", () => {
    const html = r(
      React.createElement(Textarea, {
        id: "bio",
        rows: 4,
        placeholder: "Enter bio",
      }),
    );
    expect(html).toContain('id="bio"');
    expect(html).toContain('rows="4"');
    expect(html).toContain('placeholder="Enter bio"');
  });

  it("sets aria-invalid and destructive border when error is true", () => {
    const html = r(React.createElement(Textarea, { error: true }));
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("border-destructive");
  });
});

describe("Select", () => {
  it("renders options and decorative chevron", () => {
    const html = r(
      React.createElement(
        Select,
        { id: "role", defaultValue: "admin" },
        React.createElement("option", { value: "admin" }, "Admin"),
        React.createElement("option", { value: "user" }, "User"),
      ),
    );
    expect(html).toContain('id="role"');
    expect(html).toContain("Admin");
    expect(html).toContain("User");
    expect(html).toContain('aria-hidden="true"');
  });

  it("sets aria-invalid when error is true", () => {
    const html = r(React.createElement(Select, { error: true }));
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("border-destructive");
  });
});

describe("Table", () => {
  it("renders semantic table structure inside horizontal scroll container", () => {
    const html = r(
      React.createElement(
        Table,
        null,
        React.createElement(TableCaption, null, "Users list"),
        React.createElement(
          TableHeader,
          null,
          React.createElement(
            TableRow,
            null,
            React.createElement(TableHead, null, "Name"),
          ),
        ),
        React.createElement(
          TableBody,
          null,
          React.createElement(
            TableRow,
            null,
            React.createElement(TableCell, null, "Ada"),
          ),
        ),
        React.createElement(
          TableFooter,
          null,
          React.createElement(
            TableRow,
            null,
            React.createElement(TableCell, null, "Total: 1"),
          ),
        ),
      ),
    );
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("<caption");
    expect(html).toContain("<thead");
    expect(html).toContain("<tbody");
    expect(html).toContain("<tfoot");
    expect(html).toContain("Users list");
    expect(html).toContain("Ada");
    expect(html).toContain("Total: 1");
  });
});

describe("Toast", () => {
  it("uses role=status and aria-live=polite for info/success/default", () => {
    for (const variant of ["default", "info", "success"] as const) {
      const html = r(
        React.createElement(Toast, {
          variant,
          title: "Saved",
          description: "Changes stored",
        }),
      );
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-live="polite"');
      expect(html).toContain("Saved");
      expect(html).toContain("Changes stored");
    }
  });

  it("uses role=alert and aria-live=assertive for error variant", () => {
    const html = r(
      React.createElement(Toast, {
        variant: "error",
        title: "Failed",
        description: "Network error",
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');
    expect(html).toContain("Failed");
  });

  it("renders accessible dismiss button when onDismiss is provided", () => {
    const html = r(
      React.createElement(Toast, {
        title: "Notice",
        onDismiss: () => {},
        dismissLabel: "Close alert",
      }),
    );
    expect(html).toContain('aria-label="Close alert"');
  });

  it("renders ToastContainer fixed wrapper", () => {
    const html = r(React.createElement(ToastContainer, null));
    expect(html).toContain("fixed");
    expect(html).toContain("z-50");
  });
});

describe("EmptyState", () => {
  it("renders title, description, and action slot", () => {
    const html = r(
      React.createElement(EmptyState, {
        title: "No records",
        description: "Create one to get started",
        action: React.createElement("button", { type: "button" }, "Create"),
      }),
    );
    expect(html).toContain("No records");
    expect(html).toContain("Create one to get started");
    expect(html).toContain("Create");
  });
});

describe("ErrorState", () => {
  it("renders role=alert with title, description, and retry action", () => {
    const html = r(
      React.createElement(ErrorState, {
        title: "Load failed",
        description: "Unable to fetch data",
        action: React.createElement("button", { type: "button" }, "Retry"),
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("Load failed");
    expect(html).toContain("Unable to fetch data");
    expect(html).toContain("Retry");
  });
});

describe("Skeleton and LoadingState", () => {
  it("renders decorative skeleton with motion-reduce guard", () => {
    const html = r(React.createElement(Skeleton, { className: "h-6 w-32" }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("motion-reduce:animate-none");
    expect(html).toContain("h-6 w-32");
  });

  it("renders accessible LoadingState with role=status and aria-busy=true", () => {
    const html = r(
      React.createElement(LoadingState, { label: "Loading users", rows: 4 }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading users");
  });
});
