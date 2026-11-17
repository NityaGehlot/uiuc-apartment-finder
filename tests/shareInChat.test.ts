// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";

const seven07: BuildingWithDetails = {
  id: "seven07",
  name: "Seven07",
  addressOnly: false,
  address: "707 S 4th St",
  latitude: 40.11,
  longitude: -88.23,
  website: null,
  landlord: null,
  floors: null,
  details: {},
};
const actions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {} };
const shareButton = (panel: HTMLElement) => panel.querySelector<HTMLButtonElement>(".building-details__share");

describe("Share in chat, in an apartment's panel", () => {
  it("isn't there for someone without a group chat", () => {
    expect(shareButton(buildBuildingDetails(seven07, { ...actions, shareInChat: { canShare: () => false, share: async () => {} } }))).toBeNull();
  });

  it("shares the apartment in the group chat", async () => {
    const share = vi.fn(async () => {});
    const button = shareButton(buildBuildingDetails(seven07, { ...actions, shareInChat: { canShare: () => true, share } }))!;
    expect(button.textContent).toBe("Share in chat");
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe("✓ Shared in chat"));
    expect(share).toHaveBeenCalledWith(seven07);
  });

  it("says when sharing didn't work, so it can be tried again", async () => {
    const button = shareButton(
      buildBuildingDetails(seven07, {
        ...actions,
        shareInChat: {
          canShare: () => true,
          share: async () => {
            throw new Error("offline");
          },
        },
      }),
    )!;
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe("Couldn't share it. Try again"));
    expect(button.disabled).toBe(false);
  });
});
