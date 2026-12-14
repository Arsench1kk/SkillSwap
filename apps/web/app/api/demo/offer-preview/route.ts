import { demoOfferPreviewInput } from "@/src/contracts/demo-match";
import { db } from "@/src/db/client";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { getExchangeOpenings } from "@/src/services/demo/exchanges";
import { getWallet } from "@/src/services/demo/wallet";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { getMatchSelection } from "@/src/services/demo/match-selection";
import { getDemoProfile, recordDemoEvent } from "@/src/services/demo/profiles";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const session = await requireAccountSession(request.headers);
    const query = new URL(request.url).searchParams;
    const input = demoOfferPreviewInput.safeParse({
      partner: query.get("partner"),
      skill: query.get("skill"),
      match: query.get("match"),
    });
    if (!input.success) return demoJson({ error: "unavailable" }, 404);
    const selection = await getMatchSelection(
      session.authUserId,
      input.data.partner,
      input.data.skill,
      input.data.match,
    );
    if (!selection) {
      const owner = await getDemoProfile(session.authUserId);
      return owner
        ? demoJson({ error: "unavailable" }, 404)
        : demoJson({ error: "profile_required" }, 409);
    }
    const { candidate, profile, partnerOwner } = selection;
    if (!profile.visible)
      return demoJson({ error: "initiator_profile_hidden" }, 409);
    const [openings, wallet, partner] = await Promise.all([
      partnerOwner
        ? getExchangeOpenings(session.authUserId, partnerOwner)
        : null,
      getWallet(session.authUserId),
      partnerOwner ? getDemoProfile(partnerOwner) : null,
    ]);

    await recordDemoEvent(
      db,
      "match_selected",
      profile.id,
      {
        matchRequestId: input.data.match,
        engineMode: "local",
        offerKind: candidate.kind,
      },
      `match-selected:${input.data.match}:${candidate.id}`,
    );
    return demoJson({
      candidate,
      suggestedSlots: [],
      ...openings,
      specialization: partner?.teachSkills[0]?.name,
      viewer: {
        name: profile.displayName,
        synthetic: profile.synthetic,
        available: wallet.available,
        specialization: profile.teachSkills[0]?.name,
      },
    });
  } catch (error) {
    return demoApiError(error);
  }
}
