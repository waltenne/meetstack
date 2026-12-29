import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACCENT_COLOR_VALUES,
  THEME_FAMILY_VALUES,
  type AccentColor,
} from "@meetstack/contracts";
import {
  ACCENT_COLOR_LABELS,
  ACCENT_TOKENS,
  getAccentCssVariables,
  getResolvedAccentTokens,
  resolveAccentColorId,
} from "../src/lib/accent-tokens.js";
import {
  THEME_FAMILIES,
  THEME_FAMILY_IDS,
  getComposedThemeCssVariables,
  getThemeCssVariables,
  getThemeTokens,
  resolveAppearancePreferences,
  resolveThemeVariant,
  validateThemeContrast,
} from "../src/lib/theme-registry.js";

describe("Appearance 3.0 theme engine", () => {
  it("registers six visual families with localized metadata and both variants", () => {
    expect(THEME_FAMILY_IDS).toEqual([...THEME_FAMILY_VALUES]);
    expect(THEME_FAMILIES).toHaveLength(6);
    for (const family of THEME_FAMILIES) {
      expect(family.name["pt-BR"].length).toBeGreaterThan(2);
      expect(family.name.en.length).toBeGreaterThan(2);
      expect(family.description["pt-BR"].length).toBeGreaterThan(10);
      expect(family.description.en.length).toBeGreaterThan(10);
      for (const variant of ["light", "dark"] as const) {
        const tokens = getThemeTokens(family.id, variant);
        const variables = getThemeCssVariables(family.id, variant);
        expect(tokens.background).toBeTruthy();
        expect(tokens.foreground).toBeTruthy();
        expect(tokens.card).toBeTruthy();
        expect(tokens.sidebar).toBeTruthy();
        expect(tokens.destructive).toBeTruthy();
        expect(tokens.warning).toBeTruthy();
        expect(tokens.success).toBeTruthy();
        expect(tokens.info).toBeTruthy();
        expect(variables["--background"]).toBe(tokens.background);
        expect(variables["--sidebar-accent-foreground"]).toBe(
          tokens.sidebarAccentForeground,
        );
      }
      expect(family.tokens.light.background).not.toBe(
        family.tokens.dark.background,
      );
    }
  });

  it("composes family surfaces with independent accent tokens", () => {
    const composed = getComposedThemeCssVariables(
      "graphite",
      "dark",
      "#2563eb",
    );
    expect(composed["--background"]).toBe(
      getThemeTokens("graphite", "dark").background,
    );
    expect(composed["--foreground"]).toBe(
      getThemeTokens("graphite", "dark").foreground,
    );
    expect(composed["--primary"]).toBe(
      getAccentCssVariables("#2563eb", "dark")["--primary"],
    );
    expect(composed["--link"]).toBe(
      getAccentCssVariables("#2563eb", "dark")["--link"],
    );
  });

  it("keeps CSS fallback tokens aligned with the central registry", () => {
    const css = readFileSync(
      new URL("../src/styles/tokens.css", import.meta.url),
      {
        encoding: "utf8",
      },
    );
    for (const family of THEME_FAMILY_IDS) {
      expect(css).toContain(`[data-theme-family="${family}"]`);
      expect(css).toContain(
        `--background: ${getThemeTokens(family, "light").background};`,
      );
      expect(css).toContain(
        `--background: ${getThemeTokens(family, "dark").background};`,
      );
    }
  });

  it("resolves system mode against the operating system variant", () => {
    expect(resolveThemeVariant("system", "dark")).toBe("dark");
    expect(resolveThemeVariant("system", "light")).toBe("light");
    expect(resolveThemeVariant("dark", "light")).toBe("dark");
    expect(resolveThemeVariant("light", "dark")).toBe("light");
  });

  it("resolves personal > workspace > system precedence with inheritance", () => {
    const workspace = {
      defaultThemeFamily: "graphite" as const,
      defaultAppearanceMode: "system" as const,
      accentColor: "#2563eb" as const,
    };
    const inherited = resolveAppearancePreferences(
      {
        themeFamily: null,
        theme: null,
        accentColor: null,
        density: "compact",
        motion: "reduced",
        highContrast: true,
      },
      workspace,
    );
    expect(inherited).toMatchObject({
      themeFamily: "graphite",
      appearanceMode: "system",
      accentColor: "#2563eb",
      density: "compact",
      motion: "reduced",
      highContrast: true,
    });

    const explicit = resolveAppearancePreferences(
      {
        themeFamily: "studio",
        theme: "light",
        accentColor: "#dc2626",
        density: "spacious",
      },
      workspace,
    );
    expect(explicit).toMatchObject({
      themeFamily: "studio",
      appearanceMode: "light",
      accentColor: "#dc2626",
      density: "spacious",
    });

    const systemDefaults = resolveAppearancePreferences({});
    expect(systemDefaults).toMatchObject({
      themeFamily: "original",
      appearanceMode: "dark",
      accentColor: "#356c58",
      density: "comfortable",
    });
  });

  it("keeps accent colors independent from families and semantic tokens", () => {
    expect(ACCENT_COLOR_VALUES).toHaveLength(15);
    const requiredKeys = [
      "sage",
      "emerald",
      "cyan",
      "blue",
      "indigo",
      "violet",
      "pink",
      "red",
      "amber",
      "neutral",
    ];
    for (const key of requiredKeys) {
      expect(
        Object.values(ACCENT_COLOR_LABELS).some((entry) => entry.key === key),
      ).toBe(true);
    }
    for (const color of ACCENT_COLOR_VALUES) {
      for (const variant of ["light", "dark"] as const) {
        const resolved = getResolvedAccentTokens(color, variant);
        expect(resolved.primary).toBeTruthy();
        expect(resolved.accent).toBeTruthy();
        expect(resolved.selected).toBeTruthy();
        expect(resolved.ring).toBeTruthy();
        expect(resolved.link).toBeTruthy();
        expect(resolved.interactiveHover).toBeTruthy();
        expect(resolved.interactiveActive).toBeTruthy();
        const vars = getAccentCssVariables(color, variant);
        expect(vars["--destructive"]).toBeUndefined();
        expect(vars["--selected"]).toBe(resolved.selected);
        expect(vars["--link"]).toBe(resolved.link);
      }
    }
    expect(resolveAccentColorId("#f59e0b")).not.toBeNull();
    expect(resolveAccentColorId("not-a-color")).toBeNull();
  });

  it("passes the automated WCAG contrast matrix for all families, variants and accents", () => {
    let combinations = 0;
    const failures: string[] = [];
    for (const family of THEME_FAMILY_IDS) {
      for (const variant of ["light", "dark"] as const) {
        for (const accent of ACCENT_COLOR_VALUES as readonly AccentColor[]) {
          combinations += 1;
          const result = validateThemeContrast(
            family,
            variant,
            getAccentCssVariables(accent, variant),
          );
          if (!result.ok) failures.push(...result.failures);
        }
      }
    }
    expect(combinations).toBe(180);
    expect(failures).toEqual([]);
  });

  it("keeps every accent swatch label and token entry aligned", () => {
    for (const color of ACCENT_COLOR_VALUES) {
      expect(ACCENT_TOKENS[color]).toBeDefined();
      expect(ACCENT_COLOR_LABELS[color]).toMatchObject({
        key: expect.any(String),
        pt: expect.any(String),
        en: expect.any(String),
      });
    }
  });
});
