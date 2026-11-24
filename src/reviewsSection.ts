import {
  averageRating,
  formatReviewDate,
  googleReviewsUrl,
  MAX_REVIEW_LENGTH,
  redditSearches,
  type Review,
  sortReviews,
  validateReview,
} from "./reviews.ts";
import { icon, linkOut } from "./icons.ts";

/** What the Reviews section needs from the rest of the app, so tests can stand in for the database. */
export interface ReviewsServices {
  /** The signed-in person, or null when signed out (then they can read but not write). */
  account(): { uid: string; username: string } | null;
  /** Keeps the list live; returns a function that stops listening. */
  watch(buildingId: string, onChange: (reviews: Review[]) => void, onError: (message: string) => void): () => void;
  save(buildingId: string, review: { rating: number; text: string }): Promise<void>;
  remove(buildingId: string): Promise<void>;
  askToSignIn(reason: string): void;
}

/**
 * An apartment's reviews in its side panel: the average and every review with its writer's username,
 * a form to write one (signed in only, one per apartment, editable), and links to Google and Reddit.
 */
export function buildReviewsSection(
  building: { id: string; name: string; address: string; addressOnly: boolean; landlord: string | null },
  services: ReviewsServices,
): HTMLElement {
  const section = document.createElement("section");
  section.className = "reviews";
  const heading = document.createElement("h4");
  heading.textContent = "Reviews";
  const summary = document.createElement("p");
  summary.className = "reviews__summary";
  const status = document.createElement("p");
  status.className = "reviews__status";
  const list = document.createElement("ul");
  list.className = "reviews__list";
  const writeArea = document.createElement("div");
  section.append(heading, summary, status, list, writeArea, buildOutsideLinks(building));

  let reviews: Review[] | null = null;
  let editing = false;
  /** A confirmation after posting or saving, kept as the list updates until the person does something else. */
  let notice = "";

  const setStatus = (message: string) => {
    status.textContent = message;
    status.hidden = message === "";
  };

  const render = () => {
    if (reviews === null) {
      return;
    }
    const account = services.account();
    const mine = account ? reviews.find((review) => review.uid === account.uid) : undefined;
    const rating = averageRating(reviews);
    summary.hidden = rating === null;
    summary.replaceChildren(...(rating ? [icon("star", { filled: true }), `${rating.average} · ${rating.count} review${rating.count === 1 ? "" : "s"}`] : []));
    setStatus(reviews.length === 0 ? "No reviews yet." : notice);
    list.replaceChildren(
      ...sortReviews(reviews).map((review) =>
        buildReview(review, review === mine, {
          onEdit: () => {
            editing = true;
            notice = "";
            render();
          },
          onDelete: () => void deleteMine(),
        }),
      ),
    );
    if (!account) {
      writeArea.replaceChildren(buildSignInButton(services));
    } else if (!mine || editing) {
      writeArea.replaceChildren(buildForm(mine));
    } else {
      writeArea.replaceChildren();
    }
  };

  async function deleteMine(): Promise<void> {
    try {
      await services.remove(building.id);
    } catch {
      setStatus("Couldn't delete your review. Check your connection and try again.");
    }
  }

  function buildForm(mine: Review | undefined): HTMLFormElement {
    const form = document.createElement("form");
    form.className = "reviews__form";
    form.noValidate = true;
    const stars = document.createElement("fieldset");
    stars.className = "reviews__stars";
    const legend = document.createElement("legend");
    legend.textContent = mine ? "Edit your review" : "Write a review";
    stars.append(legend);
    for (let value = 1; value <= 5; value++) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "rating";
      input.value = String(value);
      input.checked = mine?.rating === value;
      label.title = `${value} star${value === 1 ? "" : "s"}`;
      label.append(input, icon("star", { filled: true }), String(value));
      stars.append(label);
    }
    const textArea = document.createElement("textarea");
    textArea.name = "text";
    textArea.rows = 3;
    textArea.maxLength = MAX_REVIEW_LENGTH;
    textArea.placeholder = "What's it like to live there? Landlord, noise, repairs, neighbors…";
    textArea.value = mine?.text ?? "";
    const buttons = document.createElement("div");
    buttons.className = "reviews__buttons";
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.textContent = mine ? "Save changes" : "Post review";
    buttons.append(submit);
    if (mine) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "secondary-button";
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", () => {
        editing = false;
        render();
      });
      buttons.append(cancel);
    }
    const formStatus = document.createElement("p");
    formStatus.className = "form-status";
    formStatus.setAttribute("role", "status");
    form.append(stars, textArea, buttons, formStatus);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const picked = form.querySelector<HTMLInputElement>('input[name="rating"]:checked');
      const rating = picked ? Number(picked.value) : 0;
      const problem = validateReview(rating, textArea.value);
      if (problem) {
        formStatus.textContent = problem;
        formStatus.dataset.kind = "error";
        return;
      }
      submit.disabled = true;
      try {
        await services.save(building.id, { rating, text: textArea.value.trim() });
        // The database may report the new review before the save finishes, so redraw now that it has.
        editing = false;
        notice = mine ? "Your review is saved." : "Posted. Thanks for sharing!";
        render();
      } catch {
        formStatus.textContent = "Couldn't post your review. Check your connection and try again.";
        formStatus.dataset.kind = "error";
      } finally {
        submit.disabled = false;
      }
    });
    return form;
  }

  setStatus("Loading reviews…");
  summary.hidden = true;
  const stop = services.watch(
    building.id,
    (latest) => {
      if (!section.isConnected) {
        stop(); // The panel moved on to something else.
        return;
      }
      reviews = latest;
      render();
    },
    (message) => setStatus(message),
  );
  return section;
}

function buildReview(review: Review, isMine: boolean, actions: { onEdit: () => void; onDelete: () => void }): HTMLLIElement {
  const item = document.createElement("li");
  item.className = isMine ? "review review--mine" : "review";
  const top = document.createElement("div");
  top.className = "review__top";
  const author = document.createElement("span");
  author.className = "review__author";
  author.textContent = isMine ? `${review.username} (you)` : review.username;
  const stars = document.createElement("span");
  stars.className = "review__stars";
  stars.replaceChildren(...Array.from({ length: 5 }, (_unused, index) => icon("star", { filled: index < review.rating })));
  stars.setAttribute("aria-label", `${review.rating} out of 5 stars`);
  const date = document.createElement("span");
  date.className = "review__date";
  date.textContent = formatReviewDate(review.updatedAt);
  top.append(author, stars, date);
  const text = document.createElement("p");
  text.className = "review__text";
  text.textContent = review.text;
  item.append(top, text);
  if (isMine) {
    const buttons = document.createElement("div");
    buttons.className = "reviews__buttons";
    for (const [label, className, action] of [
      ["Edit", "review__edit", actions.onEdit],
      ["Delete", "review__delete remove-button", actions.onDelete],
    ] as const) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = className;
      button.textContent = label;
      button.addEventListener("click", action);
      buttons.append(button);
    }
    item.append(buttons);
  }
  return item;
}

function buildSignInButton(services: ReviewsServices): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary-button reviews__sign-in";
  button.textContent = "Sign in to write a review";
  button.addEventListener("click", () => services.askToSignIn("Sign in to write a review. Your username is shown with it."));
  return button;
}

function buildOutsideLinks(building: { name: string; address: string; addressOnly: boolean; landlord: string | null }): HTMLElement {
  const links = document.createElement("p");
  links.className = "reviews__links";
  for (const { label, url } of [{ label: "Google reviews", url: googleReviewsUrl(building) }, ...redditSearches(building)]) {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    linkOut(link, label);
    links.append(link);
  }
  return links;
}
