import { describe, it, expect } from "vitest";
import i18n, {
  LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGES,
} from "../src/i18n/index.js";

describe("Web App - i18n language registration", () => {
  it("registers a selector option and loads every namespace on demand for each supported language", async () => {
    const namespaces = i18n.options.ns as string[];
    for (const language of SUPPORTED_LANGUAGES) {
      expect(LANGUAGE_OPTIONS.map((option) => option.code)).toContain(language);
      await i18n.changeLanguage(language);
      for (const namespace of namespaces) {
        await i18n.loadNamespaces(namespace);
        expect(i18n.hasResourceBundle(language, namespace)).toBe(true);
      }
    }
  });
});
