import { describe, expect, it } from "vitest";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import ptBrRaffle from "../../../../../apps/web/src/i18n/locales/pt-BR/raffle.json" with { type: "json" };
import enRaffle from "../../../../../apps/web/src/i18n/locales/en/raffle.json" with { type: "json" };
import esRaffle from "../../../../../apps/web/src/i18n/locales/es/raffle.json" with { type: "json" };

describe("RaffleShell table-mode delete aria-label i18n", () => {
  const cases = [
    {
      lng: "pt-BR",
      resources: ptBrRaffle,
      expected: "Excluir sorteio: Sorteio Principal do Evento",
    },
    {
      lng: "en",
      resources: enRaffle,
      expected: "Delete draw: Sorteio Principal do Evento",
    },
    {
      lng: "es",
      resources: esRaffle,
      expected: "Eliminar sorteo: Sorteio Principal do Evento",
    },
  ] as const;

  for (const { lng, resources, expected } of cases) {
    it(`formats contextual delete aria-label in ${lng}`, async () => {
      const i18n = createInstance();
      await i18n.use(initReactI18next).init({
        lng,
        resources: { [lng]: { raffle: resources } },
        interpolation: { escapeValue: false },
      });

      const title = "Sorteio Principal do Evento";
      const label = `${i18n.t("raffle:deleteDraw", "Excluir sorteio")}: ${title}`;
      expect(label).toBe(expected);
    });
  }
});
