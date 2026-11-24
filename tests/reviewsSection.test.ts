// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Review } from "../src/reviews.ts";
import { buildReviewsSection, type ReviewsServices } from "../src/reviewsSection.ts";

const building = { id: "gregory place west|701", name: "Gregory Place West", address: "701 South Gregory Street, Urbana", addressOnly: false, landlord: "JSM Living" };
const theirs: Review = {
  buildingId: building.id,
  buildingKey: "k",
  uid: "someone",
  username: "illini_fan",
  rating: 5,
  text: "Great landlord and quick repairs.",
  createdAt: new Date(2026, 9, 1).getTime(),
  updatedAt: new Date(2026, 9, 1).getTime(),
};
const mine: Review = { ...theirs, uid: "me", username: "NityaG", rating: 4, text: "Quiet building, close to the Quad.", updatedAt: new Date(2026, 10, 5).getTime() };

/** A stand-in database: the test decides when reviews "arrive". */
function fakeServices(account: { uid: string; username: string } | null) {
  let deliver: (reviews: Review[]) => void = () => {};
  let fail: (message: string) => void = () => {};
  const stop = vi.fn();
  const services: ReviewsServices = {
    account: () => account,
    watch: vi.fn((_buildingId, onChange, onError) => {
      deliver = onChange;
      fail = onError;
      return stop;
    }),
    save: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    askToSignIn: vi.fn(),
  };
  return { services, stop, deliver: (reviews: Review[]) => deliver(reviews), fail: (message: string) => fail(message) };
}

let section: HTMLElement;
const text = (selector: string) => section.querySelector(selector)?.textContent ?? null;

beforeEach(() => {
  document.body.innerHTML = "";
});

function show(services: ReviewsServices): HTMLElement {
  section = buildReviewsSection(building, services);
  document.body.append(section);
  return section;
}

describe("reading reviews", () => {
  it("says it's loading, then shows the average and each review, newest first", () => {
    const fake = fakeServices(null);
    show(fake.services);
    expect(text(".reviews__status")).toBe("Loading reviews…");
    fake.deliver([theirs, mine]);
    expect(text(".reviews__summary")).toBe("4.5 · 2 reviews");
    const items = [...section.querySelectorAll(".review")];
    expect(items.map((item) => item.querySelector(".review__author")!.textContent)).toEqual(["NityaG", "illini_fan"]);
    // Five stars, filled as many as the rating.
    expect([...items[1].querySelectorAll(".review__stars svg")].map((star) => star.getAttribute("data-filled"))).toEqual(["true", "true", "true", "true", "true"]);
    expect(items[1].querySelector(".review__text")!.textContent).toBe("Great landlord and quick repairs.");
    expect(items[1].querySelector(".review__date")!.textContent).toBe("Oct 1, 2026");
  });

  it("says when there are no reviews yet", () => {
    const fake = fakeServices(null);
    show(fake.services);
    fake.deliver([]);
    expect(text(".reviews__status")).toBe("No reviews yet.");
    expect(section.querySelector<HTMLElement>(".reviews__summary")!.hidden).toBe(true);
  });

  it("explains when reviews can't load", () => {
    const fake = fakeServices(null);
    show(fake.services);
    fake.fail("Couldn't load reviews. Reload the page to try again.");
    expect(text(".reviews__status")).toBe("Couldn't load reviews. Reload the page to try again.");
  });

  it("links to the apartment's reviews on Google Maps and Reddit", () => {
    show(fakeServices(null).services);
    const links = [...section.querySelectorAll<HTMLAnchorElement>(".reviews__links a")];
    expect(links.map((link) => link.textContent)).toEqual(["Google reviews", "Reddit: Gregory Place West", "Reddit: JSM Living"]);
    expect(links[0].href).toContain("google.com/maps/search");
    expect(links[0].target).toBe("_blank");
  });

  it("stops listening for reviews once the panel shows something else", () => {
    const fake = fakeServices(null);
    show(fake.services);
    section.remove();
    fake.deliver([theirs]);
    expect(fake.stop).toHaveBeenCalled();
  });
});

describe("writing a review", () => {
  it("is only for people who are signed in", () => {
    const fake = fakeServices(null);
    show(fake.services);
    fake.deliver([theirs]);
    expect(section.querySelector(".reviews__form")).toBeNull();
    const signIn = section.querySelector<HTMLButtonElement>(".reviews__sign-in")!;
    expect(signIn.textContent).toBe("Sign in to write a review");
    signIn.click();
    expect(fake.services.askToSignIn).toHaveBeenCalledWith("Sign in to write a review. Your username is shown with it.");
  });

  it("checks the stars and text before posting, and says what's wrong", () => {
    const fake = fakeServices({ uid: "me", username: "NityaG" });
    show(fake.services);
    fake.deliver([theirs]);
    const form = section.querySelector<HTMLFormElement>(".reviews__form")!;
    form.querySelector<HTMLTextAreaElement>("textarea")!.value = "Quiet building, close to the Quad.";
    form.requestSubmit();
    expect(text(".reviews__form .form-status")).toBe("Pick a star rating from 1 to 5.");
    expect(fake.services.save).not.toHaveBeenCalled();
  });

  it("posts the stars and text, and says it's posted", async () => {
    const fake = fakeServices({ uid: "me", username: "NityaG" });
    show(fake.services);
    fake.deliver([theirs]);
    const form = section.querySelector<HTMLFormElement>(".reviews__form")!;
    form.querySelector<HTMLInputElement>('input[name="rating"][value="4"]')!.checked = true;
    form.querySelector<HTMLTextAreaElement>("textarea")!.value = "  Quiet building, close to the Quad.  ";
    form.requestSubmit();
    await vi.waitFor(() => expect(text(".reviews__status")).toBe("Posted. Thanks for sharing!"));
    expect(fake.services.save).toHaveBeenCalledWith(building.id, { rating: 4, text: "Quiet building, close to the Quad." });
  });

  it("shows your own review with Edit and Delete instead of a blank form", async () => {
    const fake = fakeServices({ uid: "me", username: "NityaG" });
    show(fake.services);
    fake.deliver([theirs, mine]);
    expect(section.querySelector(".reviews__form")).toBeNull();
    const own = section.querySelector(".review--mine")!;
    expect(own.querySelector(".review__author")!.textContent).toBe("NityaG (you)");

    own.querySelector<HTMLButtonElement>(".review__edit")!.click();
    const form = section.querySelector<HTMLFormElement>(".reviews__form")!;
    expect(form.querySelector<HTMLInputElement>('input[name="rating"]:checked')!.value).toBe("4");
    expect(form.querySelector("textarea")!.value).toBe("Quiet building, close to the Quad.");

    fake.deliver([theirs, mine]);
    section.querySelector<HTMLButtonElement>(".review__delete")!.click();
    await vi.waitFor(() => expect(fake.services.remove).toHaveBeenCalledWith(building.id));
  });
});

describe("after saving an edit", () => {
  it("closes the form and shows your updated review with Edit, even though the database reports the change before the save finishes", async () => {
    const fake = fakeServices({ uid: "me", username: "NityaG" });
    const edited = { ...mine, rating: 5, updatedAt: mine.updatedAt + 1000 };
    // Like Firebase: the updated review arrives in the list first, then the save finishes.
    fake.services.save = vi.fn(async () => fake.deliver([theirs, edited]));
    show(fake.services);
    fake.deliver([theirs, mine]);
    section.querySelector<HTMLButtonElement>(".review__edit")!.click();
    const form = section.querySelector<HTMLFormElement>(".reviews__form")!;
    form.querySelector<HTMLInputElement>('input[name="rating"][value="5"]')!.checked = true;
    form.requestSubmit();

    await vi.waitFor(() => expect(section.querySelector(".reviews__form")).toBeNull());
    expect(section.querySelectorAll('.review--mine .review__stars svg[data-filled="true"]')).toHaveLength(5);
    expect(section.querySelector(".review--mine .review__edit")).not.toBeNull();
    expect(text(".reviews__status")).toBe("Your review is saved.");

    section.querySelector<HTMLButtonElement>(".review__edit")!.click();
    expect(section.querySelector(".reviews__form")).not.toBeNull();
  });
});
