// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { buildCostForm, buildResetCosts } from "../src/costForm.ts";
import { NO_ADJUSTMENTS } from "../src/trueCost.ts";

function setUp(initial = NO_ADJUSTMENTS) {
  const onSave = vi.fn(async () => {});
  const onReset = vi.fn(async () => {});
  const form = buildCostForm(initial, 4, { onSave, onReset });
  document.body.replaceChildren(form);
  const field = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  return { form, onSave, onReset, field };
}

describe("adjusting an apartment's costs", () => {
  it("starts from the estimates for its share of the bills", () => {
    const { form, field } = setUp();
    expect(field("internet-amount").value).toBe("9");
    expect(field("water-amount").value).toBe("20");
    expect(field("internet-included").checked).toBe(false);
    expect(field("leaseMonths").value).toBe("12");
    expect(form.querySelector("h4")!.textContent).toBe("Your costs, per person");
  });

  it("starts with the landlord's included utilities ticked, and nothing to reset yet", () => {
    const form = buildCostForm(NO_ADJUSTMENTS, 4, { onSave: async () => {}, onReset: async () => {} }, ["water"]);
    expect(form.querySelector<HTMLInputElement>('[name="water-included"]')!.checked).toBe(true);
    expect(form.querySelector<HTMLInputElement>('[name="electric-included"]')!.checked).toBe(false);
    expect(form.querySelector<HTMLButtonElement>(".cost-form__reset")!.hidden).toBe(true);
  });

  it("saves what you change: a utility included in rent and parking", async () => {
    const { form, onSave, field } = setUp();
    field("internet-included").checked = true;
    field("parking").value = "60";
    form.requestSubmit();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({ included: ["internet"], amounts: {}, parking: 60, monthlyFees: 0, oneTimeFees: 0, leaseMonths: 12 });
    await vi.waitFor(() => expect(form.querySelector(".cost-form__status")!.textContent).toBe("Saved."));
  });

  it("keeps a utility amount only when you change it from the estimate", async () => {
    const { form, onSave, field } = setUp();
    field("electric-amount").value = "40";
    form.requestSubmit();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amounts: { electric: 40 } }));
  });

  it("explains a number that doesn't make sense instead of saving it", () => {
    const { form, onSave, field } = setUp();
    field("parking").value = "-5";
    form.requestSubmit();
    expect(onSave).not.toHaveBeenCalled();
    expect(form.querySelector(".cost-form__status")!.textContent).toBe("Parking should be a number from 0 to 5,000.");
    field("parking").value = "60";
    field("leaseMonths").value = "0";
    form.requestSubmit();
    expect(form.querySelector(".cost-form__status")!.textContent).toBe("Lease length should be 1 to 24 months.");
  });

  it("offers Reset costs once you've changed them, which goes back to the estimates", async () => {
    const { form, onReset } = setUp({ ...NO_ADJUSTMENTS, parking: 60 });
    const reset = form.querySelector<HTMLButtonElement>(".cost-form__reset")!;
    expect(reset.textContent).toBe("Reset costs");
    expect(reset.hidden).toBe(false);
    reset.click();
    await vi.waitFor(() => expect(onReset).toHaveBeenCalled());
  });

  it("has nothing to reset while the costs are still the estimates", () => {
    expect(setUp().form.querySelector<HTMLButtonElement>(".cost-form__reset")!.hidden).toBe(true);
  });

  it("says when saving didn't work", async () => {
    const form = buildCostForm(NO_ADJUSTMENTS, 4, {
      onSave: async () => {
        throw new Error("offline");
      },
      onReset: async () => {},
    });
    form.requestSubmit();
    await vi.waitFor(() => expect(form.querySelector(".cost-form__status")!.textContent).toBe("Couldn't save. Check your connection and try again."));
  });
});

describe("Reset costs on a saved apartment's card", () => {
  it("is only there when the costs were changed", () => {
    expect(buildResetCosts(NO_ADJUSTMENTS, async () => {})).toBeNull();
    expect(buildResetCosts({ ...NO_ADJUSTMENTS, included: ["internet"] }, async () => {})!.textContent).toBe("Reset costs");
  });

  it("goes back to the estimates, and says if that didn't work", async () => {
    const onReset = vi.fn(async () => {});
    const button = buildResetCosts({ ...NO_ADJUSTMENTS, parking: 60 }, onReset)!;
    button.click();
    await vi.waitFor(() => expect(onReset).toHaveBeenCalled());
    const failing = buildResetCosts({ ...NO_ADJUSTMENTS, parking: 60 }, async () => {
      throw new Error("offline");
    })!;
    failing.click();
    await vi.waitFor(() => expect(failing.textContent).toBe("Couldn't reset. Try again"));
  });
});
