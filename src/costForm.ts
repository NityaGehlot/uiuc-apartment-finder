import { type CostAdjustments, isAdjusted, MAX_COST, MAX_LEASE_MONTHS, MAX_ONE_TIME_FEES, startingCosts, UTILITIES, type UtilityKey, utilityEstimate } from "./trueCost.ts";

export interface CostFormActions {
  onSave(adjustments: CostAdjustments): Promise<void>;
  /** Goes back to the estimates. */
  onReset(): Promise<void>;
}

const FIELDS: { name: "parking" | "monthlyFees" | "oneTimeFees" | "leaseMonths"; label: string; problem: string; most: number }[] = [
  { name: "parking", label: "Parking / month", problem: "Parking should be a number from 0 to 5,000.", most: MAX_COST },
  { name: "monthlyFees", label: "Other fees / month", problem: "Other fees should be a number from 0 to 5,000.", most: MAX_COST },
  { name: "oneTimeFees", label: "One-time fees (total)", problem: "One-time fees should be a number from 0 to 10,000.", most: MAX_ONE_TIME_FEES },
  { name: "leaseMonths", label: "Lease length (months)", problem: "Lease length should be 1 to 24 months.", most: MAX_LEASE_MONTHS },
];

/**
 * A saved apartment's "Adjust costs" form: each utility (its amount per person, starting at the
 * estimate, or included in rent), parking, other monthly fees, one-time fees, and the lease length
 * they're spread over. Saving checks every number first; "Reset costs" goes back to the estimates.
 */
export function buildCostForm(own: CostAdjustments, bedrooms: number, actions: CostFormActions, includedInRent: UtilityKey[] = []): HTMLFormElement {
  const initial = startingCosts(own, includedInRent);
  const form = document.createElement("form");
  form.className = "cost-form";
  form.noValidate = true;
  const heading = document.createElement("h4");
  heading.textContent = "Your costs, per person";
  form.append(heading);

  const utilities = document.createElement("div");
  utilities.className = "cost-form__utilities";
  for (const { key, label } of UTILITIES) {
    const row = document.createElement("div");
    row.className = "cost-form__utility";
    const amountLabel = document.createElement("label");
    amountLabel.append(label, " $");
    const amount = document.createElement("input");
    amount.name = `${key}-amount`;
    amount.setAttribute("aria-label", `${label}, dollars a month`);
    amount.inputMode = "decimal";
    amount.value = String(initial.amounts[key] ?? utilityEstimate(key, bedrooms));
    amountLabel.append(amount);
    const includedLabel = document.createElement("label");
    includedLabel.className = "inline";
    const included = document.createElement("input");
    included.type = "checkbox";
    included.name = `${key}-included`;
    included.checked = initial.included.includes(key);
    // An included utility costs nothing extra, so its amount is set aside.
    const follow = () => (amount.disabled = included.checked);
    included.addEventListener("change", follow);
    follow();
    included.setAttribute("aria-label", `${label} included in rent`);
    includedLabel.title = "Included in rent";
    includedLabel.append(included, " Included");
    row.append(amountLabel, includedLabel);
    utilities.append(row);
  }
  form.append(utilities);

  const extras = document.createElement("div");
  extras.className = "cost-form__extras";
  for (const field of FIELDS) {
    const label = document.createElement("label");
    label.append(field.label);
    const input = document.createElement("input");
    input.name = field.name;
    input.inputMode = "numeric";
    input.value = String(initial[field.name]);
    label.append(input);
    extras.append(label);
  }
  form.append(extras);

  const buttons = document.createElement("div");
  buttons.className = "cost-form__buttons";
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Save costs";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "secondary-button cost-form__reset";
  reset.textContent = "Reset costs";
  // Only when there's something to reset.
  reset.hidden = !isAdjusted(own);
  buttons.append(save, reset);
  const status = document.createElement("p");
  status.className = "cost-form__status";
  status.setAttribute("role", "status");
  form.append(buttons, status);

  const field = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  /** A typed number from 0 to `most` (blank is `blank`), or null when it isn't one. */
  const read = (name: string, most: number, blank: number) => {
    const text = field(name).value.trim();
    if (!text) {
      return blank;
    }
    const value = Number(text.replace(/[$,]/g, ""));
    return Number.isFinite(value) && value >= 0 && value <= most ? Math.round(value) : null;
  };

  async function run(action: () => Promise<void>, done: string): Promise<void> {
    save.disabled = reset.disabled = true;
    try {
      await action();
      status.textContent = done;
      status.dataset.kind = "success";
    } catch {
      status.textContent = "Couldn't save. Check your connection and try again.";
      status.dataset.kind = "error";
    }
    save.disabled = reset.disabled = false;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const problem = (message: string) => {
      status.textContent = message;
      status.dataset.kind = "error";
    };
    const included: UtilityKey[] = [];
    const amounts: Partial<Record<UtilityKey, number>> = {};
    for (const { key, label } of UTILITIES) {
      if (field(`${key}-included`).checked) {
        included.push(key);
        continue;
      }
      const estimate = utilityEstimate(key, bedrooms);
      const value = read(`${key}-amount`, MAX_COST, estimate);
      if (value === null) {
        return problem(`${label} should be a number from 0 to 5,000.`);
      }
      // Only an amount changed from the estimate is the person's own.
      if (value !== estimate) {
        amounts[key] = value;
      }
    }
    const values: Partial<Record<(typeof FIELDS)[number]["name"], number>> = {};
    for (const { name, problem: message, most } of FIELDS) {
      const value = read(name, most, name === "leaseMonths" ? 12 : 0);
      if (value === null || (name === "leaseMonths" && value < 1)) {
        return problem(message);
      }
      values[name] = value;
    }
    const adjustments: CostAdjustments = {
      included,
      amounts,
      parking: values.parking!,
      monthlyFees: values.monthlyFees!,
      oneTimeFees: values.oneTimeFees!,
      leaseMonths: values.leaseMonths!,
    };
    void run(() => actions.onSave(adjustments), "Saved.");
  });

  reset.addEventListener("click", () => void run(() => actions.onReset(), "Back to the estimates."));
  return form;
}

/** "Reset costs" on a saved apartment's card, beside Adjust costs, only when the costs were changed. */
export function buildResetCosts(costs: CostAdjustments, onReset: () => Promise<void>): HTMLButtonElement | null {
  if (!isAdjusted(costs)) {
    return null;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "link-button saved-card__reset-costs";
  button.textContent = "Reset costs";
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await onReset();
    } catch {
      button.textContent = "Couldn't reset. Try again";
      button.disabled = false;
    }
  });
  return button;
}
