import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  FormField,
  Input,
  ParticipantCounter,
  PresentationTimer,
  formatElapsedTime,
  StatusBadge,
  Toast,
  ToastContainer,
} from "../src/index.js";

describe("@meetstack/ui Wave 2D hardening", () => {
  it("renders Toast warning with consistent polite status semantics", () => {
    const html = renderToStaticMarkup(
      React.createElement(Toast, {
        variant: "warning",
        title: "Atenção",
        description: "Conexão instável.",
      }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).not.toContain('role="alert"');
  });

  it("renders Toast error with assertive alert semantics", () => {
    const html = renderToStaticMarkup(
      React.createElement(Toast, {
        variant: "error",
        title: "Erro",
        description: "Falha ao salvar.",
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');
  });

  it("guards ToastContainer width for 390px viewports", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ToastContainer,
        null,
        React.createElement(Toast, { title: "OK" }),
      ),
    );
    expect(html).toContain("w-[calc(100vw-2rem)]");
    expect(html).toContain("max-w-sm");
  });

  it("applies motion-reduce guard on StatusBadge ping indicator", () => {
    const html = renderToStaticMarkup(
      React.createElement(StatusBadge, { status: "online" }),
    );
    expect(html).toContain("motion-reduce:animate-none");
  });

  it("renders FormField label, required marker, and error alert", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        FormField,
        {
          label: "Email",
          htmlFor: "email-input",
          required: true,
          error: "Campo obrigatório",
        },
        React.createElement(Input, { id: "email-input", error: true }),
      ),
    );
    expect(html).toContain('for="email-input"');
    expect(html).toContain("Campo obrigatório");
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-invalid="true"');
  });

  it("exports ParticipantCounter and PresentationTimer from @meetstack/ui barrel", () => {
    const counterHtml = renderToStaticMarkup(
      React.createElement(ParticipantCounter, { count: 42 }),
    );
    expect(counterHtml).toContain("42");

    const timerHtml = renderToStaticMarkup(
      React.createElement(PresentationTimer, { elapsedSeconds: 125 }),
    );
    expect(timerHtml).toContain('role="timer"');
    expect(formatElapsedTime(125)).toBe("02:05");
  });
});
