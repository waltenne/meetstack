import { describe, it, expect, beforeAll } from "vitest";
import i18n, {
  i18nReady,
  loadedLocaleBundles,
  setLanguage,
  SHELL_NAMESPACES,
} from "./index.js";

describe("i18n Local-First lazy loading", () => {
  beforeAll(async () => {
    await i18nReady;
  });

  it("loads only active language shell namespaces on initial bootstrap", () => {
    for (const ns of SHELL_NAMESPACES) {
      expect(loadedLocaleBundles.has(`pt-BR:${ns}`)).toBe(true);
    }
    expect(loadedLocaleBundles.has("en:settings")).toBe(false);
    expect(loadedLocaleBundles.has("es:settings")).toBe(false);
    expect(loadedLocaleBundles.has("pt-BR:mascotRacer")).toBe(false);
  });

  it("loads module namespace on demand", async () => {
    expect(i18n.hasResourceBundle("pt-BR", "raffle")).toBe(false);
    await i18n.loadNamespaces("raffle");
    expect(i18n.hasResourceBundle("pt-BR", "raffle")).toBe(true);
    expect(loadedLocaleBundles.has("pt-BR:raffle")).toBe(true);
  });

  it("switches language dynamically and loads target language bundles", async () => {
    await setLanguage("en");
    expect(i18n.language).toBe("en");
    expect(loadedLocaleBundles.has("en:common")).toBe(true);
    expect(loadedLocaleBundles.has("en:navigation")).toBe(true);
    await setLanguage("pt-BR");
    expect(i18n.language).toBe("pt-BR");
  });

  it("falls back to pt-BR when a translation key is missing in active language", async () => {
    const testKey = "__wave4_fallback_only_key__";
    i18n.addResource("pt-BR", "common", testKey, "ValorFallbackPT");
    await setLanguage("es");
    expect(i18n.t(testKey, { ns: "common" })).toBe("ValorFallbackPT");
    await setLanguage("pt-BR");
  });
});
