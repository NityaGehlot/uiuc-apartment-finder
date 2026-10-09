import { type Apartment, MANUAL_SOURCE } from "./apartment.ts";
import { findAddress } from "./geocode.ts";

export interface ApartmentFormInput {
  name: string;
  address: string;
  monthlyRent: string;
  rentIsPerPerson: boolean;
  bedrooms: string;
  bathrooms: string;
  squareFeet: string;
  listingUrl: string;
}

/** Everything about a new apartment except its map location, which needs an address lookup. */
export type ApartmentDetails = Omit<Apartment, "id" | "latitude" | "longitude">;

export type ValidationResult = { ok: true; details: ApartmentDetails } | { ok: false; error: string };

/** Checks the form fields and converts them to numbers, explaining the first problem it finds. */
export function validateApartmentForm(input: ApartmentFormInput): ValidationResult {
  const name = input.name.trim();
  const address = input.address.trim();
  if (!name) {
    return { ok: false, error: "Give the apartment a name, like \"The Dean\" or \"Ramshaw 2BR on Green\"." };
  }
  if (!address) {
    return { ok: false, error: "Enter the street address so the apartment can go on the map." };
  }

  const monthlyRent = optionalNumber(input.monthlyRent, 1, 10_000);
  const bedrooms = optionalNumber(input.bedrooms, 0, 10);
  const bathrooms = optionalNumber(input.bathrooms, 0, 10);
  const squareFeet = optionalNumber(input.squareFeet, 50, 10_000);
  if (monthlyRent === undefined) {
    return { ok: false, error: "Rent should be a dollar amount between $1 and $10,000." };
  }
  if (bedrooms === undefined || bathrooms === undefined) {
    return { ok: false, error: "Bedrooms and bathrooms should be numbers from 0 to 10 (0 bedrooms means a studio)." };
  }
  if (squareFeet === undefined) {
    return { ok: false, error: "Square feet should be a number between 50 and 10,000." };
  }

  const listingUrl = input.listingUrl.trim();
  if (listingUrl && !isWebLink(listingUrl)) {
    return { ok: false, error: "The listing link should start with https://" };
  }

  return {
    ok: true,
    details: {
      source: MANUAL_SOURCE,
      title: name,
      address,
      monthlyRent,
      rentIsPerPerson: input.rentIsPerPerson,
      bedrooms,
      bathrooms,
      squareFeet,
      available: "",
      petPolicy: "",
      listingUrl: listingUrl || null,
      photoUrl: null,
    },
  };
}

/** Blank means "not given" (null); anything else must be a number in range, or it is invalid (undefined). */
function optionalNumber(text: string, min: number, max: number): number | null | undefined {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!cleaned) {
    return null;
  }
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= min && value <= max ? value : undefined;
}

function isWebLink(text: string): boolean {
  try {
    return new URL(text).protocol === "https:";
  } catch {
    return false;
  }
}

/** Wires up the "Add an apartment" form: validate, look up the address, then hand the apartment back. */
export function setUpAddApartmentForm(form: HTMLFormElement, onAdded: (apartment: Apartment) => void): void {
  const status = form.querySelector<HTMLElement>(".form-status")!;
  const submitButton = form.querySelector<HTMLButtonElement>("button[type=submit]")!;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = new FormData(form);
    const result = validateApartmentForm({
      name: String(fields.get("name") ?? ""),
      address: String(fields.get("address") ?? ""),
      monthlyRent: String(fields.get("monthlyRent") ?? ""),
      rentIsPerPerson: fields.get("rentType") === "perPerson",
      bedrooms: String(fields.get("bedrooms") ?? ""),
      bathrooms: String(fields.get("bathrooms") ?? ""),
      squareFeet: String(fields.get("squareFeet") ?? ""),
      listingUrl: String(fields.get("listingUrl") ?? ""),
    });
    if (!result.ok) {
      showStatus(status, result.error, "error");
      return;
    }

    submitButton.disabled = true;
    showStatus(status, "Finding the address on the map…", "info");
    try {
      const location = await findAddress(result.details.address);
      if (!location) {
        showStatus(status, "Couldn't find that address in Champaign-Urbana. Check the street number and name.", "error");
        return;
      }
      onAdded({ ...result.details, id: `manual-${Date.now()}`, ...location });
      form.reset();
      showStatus(status, `Added "${result.details.title}". It's the orange pin on the map.`, "success");
    } catch {
      showStatus(status, "Couldn't reach the address lookup service. Check your internet connection and try again.", "error");
    } finally {
      submitButton.disabled = false;
    }
  });
}

/** What "Add to my comparison" knows about a building, used to fill in the form. */
export interface ApartmentPrefill {
  name: string;
  address: string;
  rentPerPerson: number | null;
  listingUrl: string | null;
}

/**
 * Fills the form from a building on the map, then moves the user to it so they can check the rent
 * and bedrooms before pressing "Add apartment". Nothing is added until they confirm.
 */
export function prefillApartmentForm(form: HTMLFormElement, prefill: ApartmentPrefill): void {
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  form.reset();
  field("name").value = prefill.name;
  field("address").value = prefill.address;
  field("listingUrl").value = prefill.listingUrl ?? "";
  if (prefill.rentPerPerson !== null) {
    field("monthlyRent").value = String(prefill.rentPerPerson);
    form.querySelector<HTMLInputElement>('input[name="rentType"][value="perPerson"]')!.checked = true;
  }
  const status = form.querySelector<HTMLElement>(".form-status")!;
  showStatus(status, `Filled in from ${prefill.name}. Check the rent and bedrooms, then press "Add apartment".`, "info");
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  field(prefill.rentPerPerson === null ? "monthlyRent" : "bedrooms").focus({ preventScroll: true });
}

function showStatus(element: HTMLElement, message: string, kind: "info" | "error" | "success"): void {
  element.textContent = message;
  element.dataset.kind = kind;
}
