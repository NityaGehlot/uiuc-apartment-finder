import type { Unsubscribe } from "firebase/firestore";
import { type BuildingWithDetails, buildingLink } from "./apartmentBuilding.ts";
import { friendlyError, listLoadError } from "./accounts.ts";
import { currentUserId, watchAccount } from "./accountService.ts";
import type { CampusClass } from "./myClasses.ts";
import { type SavedBuilding, savedBuildingViews, type SavedBuildingView, type SavedSort, sortSavedViews } from "./savedBuildings.ts";
import { clearCosts, restoreSavedBuilding, saveBuilding, saveCosts, unsaveBuilding, watchSavedBuildings } from "./savedBuildingsService.ts";
import { showUndoToast } from "./undoToast.ts";
import { buildCostForm, buildResetCosts } from "./costForm.ts";
import { coveredUtilities, landlordUtilities } from "./landlordUtilities.ts";
import { buildTrueCost, type CostAdjustments, NO_ADJUSTMENTS, trueCostOfPlans } from "./trueCost.ts";
import { linkOut } from "./icons.ts";

export interface SavedBuildingsPanel {
  /** Tells the panel which buildings are on the map, for links and "Show on map". */
  setBuildings(buildings: BuildingWithDetails[]): void;
  isSaved(buildingId: string): boolean;
  /** Called whenever the saved list changes, so the Compare table can update. */
  onChange(listener: (buildings: BuildingWithDetails[]) => void): void;
  /** Saves or un-saves a building; asks the person to sign in first when they aren't. */
  toggleSave(building: BuildingWithDetails): Promise<boolean>;
  /** The person's own costs for a saved building, or the estimates. */
  costsFor(buildingId: string): CostAdjustments;
}

interface PanelOptions {
  showOnMap: (buildingId: string) => void;
  askToSignIn: (message: string) => void;
  /** The person's classes, for sorting by walking time. */
  classes: () => CampusClass[];
}

/** The "Saved apartments" section: a live list of the signed-in person's saved buildings. */
export function setUpSavedBuildingsPanel({ showOnMap, askToSignIn, classes }: PanelOptions): SavedBuildingsPanel {
  const section = document.querySelector<HTMLElement>("#saved-section")!;
  const status = document.querySelector<HTMLElement>("#saved-status")!;
  const signInButton = document.querySelector<HTMLButtonElement>("#saved-sign-in")!;
  const list = document.querySelector<HTMLUListElement>("#saved-list")!;
  const sortControl = document.querySelector<HTMLElement>("#saved-sort-control")!;
  const sortSelect = document.querySelector<HTMLSelectElement>("#saved-sort")!;

  let buildingsById = new Map<string, BuildingWithDetails>();
  let saved: SavedBuilding[] = [];
  let stopWatching: Unsubscribe | null = null;
  let signedIn = false;
  /** False until the first saved list arrives after signing in, so "none saved yet" isn't shown too early. */
  let loaded = false;
  const listeners: ((buildings: BuildingWithDetails[]) => void)[] = [];
  /** Saved buildings whose "Adjust costs" form is open, kept open when the list redraws after a save. */
  const openCostForms = new Set<string>();

  signInButton.addEventListener("click", () => askToSignIn("Sign in to save apartments and see them here."));
  sortSelect.addEventListener("change", render);

  watchAccount((state) => {
    stopWatching?.();
    stopWatching = null;
    saved = [];
    loaded = false;
    signedIn = state.status === "signed-in";
    if (!signedIn) {
      render();
      return;
    }
    // Signed in now: hide the signed-out prompt right away, even before the saved list arrives.
    list.replaceChildren();
    signInButton.hidden = true;
    setStatus("Loading your saved apartments…", "info");
    stopWatching = watchSavedBuildings(
      currentUserId()!,
      (latest) => {
        saved = latest;
        loaded = true;
        render();
      },
      (error) => {
        // The code (not any personal data) helps tell a rules problem from a connection problem.
        console.error("Saved apartments couldn't load:", error.code);
        setStatus(listLoadError(error.code, "saved apartments"), "error");
      },
    );
  });

  function render(): void {
    const savedOnMap = savedBuildingViews(saved, buildingsById).flatMap((entry) => (entry.building ? [entry.building] : []));
    for (const listener of listeners) {
      listener(savedOnMap);
    }
    list.replaceChildren();
    signInButton.hidden = signedIn;
    sortControl.hidden = !signedIn || saved.length < 2;
    if (!signedIn) {
      setStatus("Sign in to save places.", "info");
      return;
    }
    if (!loaded) {
      return; // Still waiting for the saved list; keep showing "Loading…" (or an error, if one happened).
    }
    if (saved.length === 0) {
      setStatus("No saved apartments yet. Open one on the map and press Save.", "info");
      return;
    }
    setStatus(`${saved.length} saved apartment${saved.length === 1 ? "" : "s"}.`, "info");
    const views = savedBuildingViews(saved, buildingsById);
    list.append(...sortSavedViews(views, sortSelect.value as SavedSort, classes()).map(buildCard));
  }

  function buildCard(entry: SavedBuildingView): HTMLLIElement {
    const card = document.createElement("li");
    card.className = "saved-card";

    const title = document.createElement("strong");
    title.textContent = entry.name;
    const details = document.createElement("span");
    details.className = "saved-card__details";
    details.textContent = [entry.address, entry.building?.landlord].filter(Boolean).join(" · ") || "Address not known";
    card.append(title, details);
    // Rent plus a share of typical utilities (or the person's own costs), the same as in the apartment's panel and Compare.
    const costs = entry.costs ?? NO_ADJUSTMENTS;
    const cost = entry.building ? trueCostOfPlans(entry.building.listing?.floorPlans ?? [], costs, landlordUtilities(entry.building)) : null;
    if (cost) {
      const actions = document.createElement("div");
      actions.className = "saved-card__cost-actions";
      actions.append(buildAdjustCosts(entry, costs, cost.bedrooms));
      const reset = buildResetCosts(costs, () => clearCosts(currentUserId()!, entry.buildingId));
      if (reset) {
        actions.append(reset);
      }
      card.append(buildTrueCost(cost, "From about"), actions);
    }

    const buttons = document.createElement("div");
    buttons.className = "saved-card__buttons";
    if (entry.building) {
      const mapButton = document.createElement("button");
      mapButton.type = "button";
      mapButton.className = "secondary-button";
      mapButton.textContent = "Show on map";
      mapButton.addEventListener("click", () => {
        showOnMap(entry.buildingId);
      });
      const link = buildingLink(entry.building);
      const website = document.createElement("a");
      website.className = "secondary-button";
      website.href = link.url;
      website.target = "_blank";
      website.rel = "noopener";
      linkOut(website, link.label);
      buttons.append(mapButton, website);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => void removeSaved(entry, remove));
    buttons.append(remove);
    card.append(buttons);
    return card;
  }

  /** "Adjust costs", which opens the form for this apartment's own costs; it stays open while the list redraws. */
  function buildAdjustCosts(entry: SavedBuildingView, costs: CostAdjustments, bedrooms: number): HTMLElement {
    const box = document.createElement("details");
    box.className = "saved-card__costs";
    box.open = openCostForms.has(entry.buildingId);
    box.addEventListener("toggle", () => (box.open ? openCostForms.add(entry.buildingId) : openCostForms.delete(entry.buildingId)));
    const summary = document.createElement("summary");
    summary.textContent = "Adjust costs";
    const uid = currentUserId()!;
    box.append(
      summary,
      buildCostForm(costs, bedrooms, {
        onSave: (adjusted) => saveCosts(uid, entry.buildingId, adjusted),
        onReset: () => clearCosts(uid, entry.buildingId),
      }, entry.building ? coveredUtilities(landlordUtilities(entry.building)) : []),
    );
    return box;
  }

  /** Removes a saved building, offering Undo in case it was an accident. */
  async function removeAndOfferUndo(uid: string, entry: SavedBuilding): Promise<void> {
    await unsaveBuilding(uid, entry.buildingId);
    showUndoToast(`Removed ${entry.name}.`, () => restoreSavedBuilding(uid, entry));
  }

  async function removeSaved(entry: SavedBuilding, button: HTMLButtonElement): Promise<void> {
    button.disabled = true;
    try {
      await removeAndOfferUndo(currentUserId()!, entry);
    } catch (error) {
      button.disabled = false;
      setStatus(`Couldn't remove it: ${friendlyError(error)}`, "error");
    }
  }

  function setStatus(message: string, kind: "info" | "error"): void {
    status.textContent = message;
    status.dataset.kind = kind;
  }

  return {
    setBuildings(buildings) {
      buildingsById = new Map(buildings.map((building) => [building.id, building]));
      render();
    },
    onChange(listener) {
      listeners.push(listener);
    },
    isSaved: (buildingId) => saved.some((entry) => entry.buildingId === buildingId),
    costsFor: (buildingId) => saved.find((entry) => entry.buildingId === buildingId)?.costs ?? NO_ADJUSTMENTS,
    async toggleSave(building) {
      const uid = currentUserId();
      const savedEntry = saved.find((entry) => entry.buildingId === building.id);
      const wasSaved = savedEntry !== undefined;
      if (!uid || !signedIn) {
        askToSignIn("Sign in to save apartments. They'll be here whenever you sign in.");
        return false;
      }
      try {
        await (savedEntry ? removeAndOfferUndo(uid, savedEntry) : saveBuilding(uid, building));
        section.classList.add("saved-section--updated");
        setTimeout(() => section.classList.remove("saved-section--updated"), 1200);
        return !wasSaved;
      } catch (error) {
        setStatus(`Couldn't ${wasSaved ? "remove" : "save"} it: ${friendlyError(error)}`, "error");
        return wasSaved;
      }
    },
  };
}
