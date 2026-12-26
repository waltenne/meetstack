import type { CrmSponsorship, SponsorshipStage } from "../domain/crm-models.js";
import { crmApi } from "./client.js";
import type { CrmModel } from "./useCrm.js";

export async function changeStage(
  sp: Pick<CrmSponsorship, "id" | "proposedAmount">,
  stage: SponsorshipStage,
  {
    setLostPrompt,
    loadAll,
    selectedEventId,
  }: Pick<CrmModel, "setLostPrompt" | "loadAll" | "selectedEventId">,
) {
  if (stage === "closed_lost") {
    setLostPrompt({ spId: sp.id, reason: "" });
    return;
  }
  await crmApi.updateSponsorshipStage(sp.id, {
    stage,
    actor: "Equipe",
    confirmedAmount: stage === "confirmed" ? sp.proposedAmount : undefined,
  });
  await loadAll(selectedEventId || undefined);
}
