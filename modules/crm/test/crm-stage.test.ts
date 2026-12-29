import { afterEach, expect, it, vi } from "vitest";
import { changeStage } from "../src/presentation/changeStage.js";
import { crmApi } from "../src/presentation/client.js";

const sp = { id: "s1", proposedAmount: 250 };
function setup(selectedEventId = "") {
  const update = vi
    .spyOn(crmApi, "updateSponsorshipStage")
    .mockResolvedValue({ ...sp } as Awaited<
      ReturnType<typeof crmApi.updateSponsorshipStage>
    >);
  const model = { selectedEventId, setLostPrompt: vi.fn(), loadAll: vi.fn() };
  return { model, update };
}
afterEach(() => {
  vi.restoreAllMocks();
});
it("defers closing a sponsorship until the loss dialog is confirmed", async () => {
  const { model, update } = setup();
  await changeStage(sp, "closed_lost", model);
  expect(model.setLostPrompt).toHaveBeenCalledWith({ spId: sp.id, reason: "" });
  expect(update).not.toHaveBeenCalled();
  expect(model.loadAll).not.toHaveBeenCalled();
});
it("confirms the proposed amount and refreshes the selected edition", async () => {
  const { model, update } = setup("e1");
  await changeStage(sp, "confirmed", model);
  expect(update).toHaveBeenCalledWith(sp.id, {
    stage: "confirmed",
    actor: "Equipe",
    confirmedAmount: 250,
  });
  expect(model.loadAll).toHaveBeenCalledWith("e1");
});
it("moves open opportunities without confirming an amount", async () => {
  const { model, update } = setup();
  await changeStage(sp, "negotiation", model);
  expect(update).toHaveBeenCalledWith(sp.id, {
    stage: "negotiation",
    actor: "Equipe",
    confirmedAmount: undefined,
  });
  expect(model.loadAll).toHaveBeenCalledWith(undefined);
});
