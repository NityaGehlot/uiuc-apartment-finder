// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

const house = { key: "group_house", name: "Test house", kind: "group" as const };
const sam = { key: "direct_u1_u3", name: "sam", kind: "direct" as const };
const popUp = () => document.querySelector<HTMLDialogElement>("dialog.share-dialog");
const rows = () => [...document.querySelectorAll<HTMLButtonElement>(".share-dialog__option")];
const rowText = (row: Element, part: string) => row.querySelector(`.share-dialog__${part}`)!.textContent;

beforeEach(() => {
  document.body.replaceChildren();
});

describe("Share in chat, in an apartment's panel", () => {
  it("isn't there for someone with no chat to share into", () => {
    expect(shareButton(buildBuildingDetails(seven07, { ...actions, shareInChat: { targets: () => [], share: async () => {} } }))).toBeNull();
  });

  it("shares straight into your only chat, with no pop-up", async () => {
    const share = vi.fn(async () => {});
    const button = shareButton(buildBuildingDetails(seven07, { ...actions, shareInChat: { targets: () => [house], share } }))!;
    expect(button.textContent).toBe("Share in chat");
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe("Shared in chat"));
    expect(share).toHaveBeenCalledWith(seven07, "group_house");
    expect(popUp()).toBeNull();
  });

  it("opens a pop-up naming the apartment, with each chat and what kind it is", () => {
    const share = vi.fn(async () => {});
    shareButton(buildBuildingDetails(seven07, { ...actions, shareInChat: { targets: () => [house, sam], share } }))!.click();
    expect(popUp()!.open).toBe(true);
    expect(popUp()!.querySelector("h2")!.textContent).toBe("Share Seven07");
    expect(popUp()!.querySelector(".share-dialog__address")!.textContent).toBe("707 S 4th St");
    expect(rows().map((row) => [rowText(row, "name"), rowText(row, "kind")])).toEqual([
      ["Test house", "Group chat"],
      ["sam", "Direct message"],
    ]);
    // A one-on-one chat's badge is the person's first letter; a group's is a people icon.
    expect(rows()[1].querySelector(".share-dialog__badge")!.textContent).toBe("S");
    expect(rows()[0].querySelector(".share-dialog__badge svg")).not.toBeNull();
    expect(share).not.toHaveBeenCalled();
  });

  it("shares into the chat you pick and closes", async () => {
    const share = vi.fn(async () => {});
    const button = shareButton(buildBuildingDetails(seven07, { ...actions, shareInChat: { targets: () => [house, sam], share } }))!;
    button.click();
    rows()[1].click();
    await vi.waitFor(() => expect(button.textContent).toBe("Shared in chat"));
    expect(share).toHaveBeenCalledWith(seven07, "direct_u1_u3");
    expect(popUp()).toBeNull();
  });

  it("closes with its close button without sharing anything", () => {
    const share = vi.fn(async () => {});
    shareButton(buildBuildingDetails(seven07, { ...actions, shareInChat: { targets: () => [house, sam], share } }))!.click();
    popUp()!.querySelector<HTMLButtonElement>(".share-dialog__close")!.click();
    expect(popUp()).toBeNull();
    expect(share).not.toHaveBeenCalled();
  });

  it("says when sharing didn't work, so it can be tried again", async () => {
    const button = shareButton(
      buildBuildingDetails(seven07, {
        ...actions,
        shareInChat: {
          targets: () => [house],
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

it("draws the group icon in white, so it shows on its navy circle", () => {
  const css = readFileSync("src/style.css", "utf8");
  const groupBadge = css.match(/\.share-dialog__option\[data-kind="group"\] \.share-dialog__badge\s*\{([^}]*)\}/)![1];
  expect(groupBadge).toContain("background: var(--illini-blue)");
  expect(groupBadge).toMatch(/[^-]color: #ffffff;/);
});
