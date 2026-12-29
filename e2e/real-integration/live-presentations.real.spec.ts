import { expect, test } from "@playwright/test";
import {
  assertRealInfrastructureReady,
  attachRealtimeProbe,
  authedBrowserContext,
  createCleanupRegistry,
  createRoleSession,
  ensureAdminSession,
  publicBrowserContext,
  uniqueSuffix,
} from "../helpers/real-integration";

function createMinimalPdfBuffer(title: string): Buffer {
  const s1 = `BT /F1 18 Tf 72 720 Td (${title} Slide 1) Tj ET`;
  const s2 = `BT /F1 18 Tf 72 720 Td (${title} Slide 2) Tj ET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 6 0 R >> >> >> endobj\n",
    "4 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 6 0 R >> >> >> endobj\n",
    `5 0 obj << /Length ${Buffer.byteLength(s1)} >> stream\n${s1}\nendstream endobj\n`,
    "6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    `7 0 obj << /Length ${Buffer.byteLength(s2)} >> stream\n${s2}\nendstream endobj\n`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

test.describe(
  "Live Presentations real integration",
  { tag: "@real-integration" },
  () => {
    test.beforeAll(async () => assertRealInfrastructureReady());

    test("uploads synthetic PDF to real storage, launches session, and syncs stage via Socket.IO", async ({
      browser,
      playwright,
    }) => {
      const cleanup = createCleanupRegistry();
      const admin = await ensureAdminSession(playwright);
      cleanup.add(() => admin.api.dispose());
      const organizer = await createRoleSession(
        playwright,
        admin,
        "organizer",
        cleanup,
      );
      cleanup.add(() => organizer.api.dispose());

      const remoteContext = await authedBrowserContext(
        browser,
        organizer.storageState,
      );
      cleanup.add(() => remoteContext.close());
      const stageContext = await publicBrowserContext(browser);
      cleanup.add(() => stageContext.close());

      try {
        const suffix = uniqueSuffix();
        const title = `Real Presentation ${suffix}`;
        const pdfBuffer = createMinimalPdfBuffer(title);

        const importRes = await organizer.api.post(
          `/api/presentations/import?title=${encodeURIComponent(title)}`,
          {
            headers: {
              ...organizer.mutatingHeaders(),
              "Content-Type": "application/pdf",
            },
            data: pdfBuffer,
          },
        );
        expect(importRes.status()).toBe(201);
        const importedRaw = (await importRes.json()) as {
          id?: string;
          hostToken?: string;
          slides?: Array<{ id: string; order: number }>;
          deck?: {
            id: string;
            hostToken: string;
            slides: Array<{ id: string; order: number }>;
          };
        };
        const imported =
          importedRaw.deck ??
          (importedRaw as {
            id: string;
            hostToken: string;
            slides: Array<{ id: string; order: number }>;
          });
        const hostToken = importedRaw.hostToken ?? imported.hostToken;
        expect(imported.id).toBeTruthy();
        expect(hostToken).toBeTruthy();
        expect(imported.slides.length).toBeGreaterThanOrEqual(2);

        const sessionRes = await organizer.api.post(
          "/api/presentations/sessions",
          {
            headers: {
              ...organizer.mutatingHeaders(),
              Authorization: `Bearer ${hostToken}`,
            },
            data: { deckId: imported.id },
          },
        );
        expect(sessionRes.status()).toBe(201);
        const session = (await sessionRes.json()) as {
          code: string;
          hostToken: string;
        };
        cleanup.add(async () => {
          await organizer.api.post(`/api/presentations/${session.code}/end`, {
            headers: {
              ...organizer.mutatingHeaders(),
              Authorization: `Bearer ${session.hostToken}`,
            },
            data: {},
          });
        });

        const stagePage = await stageContext.newPage();
        const stageProbe = attachRealtimeProbe(stagePage);
        await stagePage.goto(`/stage/${session.code}`);
        await expect(stagePage.locator("body")).toContainText(title, {
          timeout: 15000,
        });

        const remotePage = await remoteContext.newPage();
        await remotePage.addInitScript(
          ({ code, token }: { code: string; token: string }) => {
            window.sessionStorage.setItem(
              `meetstack_host_token_${code}`,
              token,
            );
          },
          { code: session.code, token: session.hostToken },
        );
        await remotePage.goto(`/remote/${session.code}`);
        await expect(
          remotePage.getByRole("button", { name: /Avançar|Next/i }),
        ).toBeVisible({
          timeout: 15000,
        });

        await remotePage.getByRole("button", { name: /Avançar|Next/i }).click();
        await expect(stagePage.locator("body")).toContainText(session.code, {
          timeout: 15000,
        });

        await remotePage.getByRole("button", { name: /Voltar|Prev/i }).click();

        const transport = stageProbe.getTransportSummary();
        expect(
          transport.socketUrls.length +
            transport.polling.length +
            transport.domainHttpRequests.length,
        ).toBeGreaterThan(0);
      } finally {
        await cleanup.run();
      }
    });
  },
);
