/** One suggestion under a box: what goes in the box, what the list shows, and an optional note on the right. */
export interface Suggestion {
  value: string;
  label: string;
  detail?: string;
}

export interface SuggestionOptions {
  /** Shown when the person has typed something and nothing matches. */
  emptyMessage: string;
  /** Called after a suggestion fills the box. */
  onPick?: (suggestion: Suggestion) => void;
}

let listCount = 0;

/**
 * A Google Maps-style list that pops up under a text box as the person types: the typed part is in
 * bold, a click or Enter fills the box, the arrow keys move through it, and Esc closes it.
 */
export function attachSuggestions(input: HTMLInputElement, suggest: (typed: string) => Suggestion[], options: SuggestionOptions): void {
  const list = document.createElement("ul");
  list.className = "suggestions";
  list.id = `suggestions-${++listCount}`;
  list.setAttribute("role", "listbox");
  list.hidden = true;
  // The list sits right under the box, inside a wrapper the list is positioned against.
  const wrapper = document.createElement("span");
  wrapper.className = "suggestions-anchor";
  input.replaceWith(wrapper);
  wrapper.append(input, list);

  input.autocomplete = "off";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");

  let shown: Suggestion[] = [];
  let active = -1;

  const close = () => {
    shown = [];
    active = -1;
    list.replaceChildren();
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };

  const pick = (suggestion: Suggestion) => {
    input.value = suggestion.value;
    close();
    options.onPick?.(suggestion);
  };

  const highlight = (index: number) => {
    active = index;
    [...list.querySelectorAll('[role="option"]')].forEach((option, optionIndex) => option.setAttribute("aria-selected", String(optionIndex === index)));
    if (index >= 0) {
      input.setAttribute("aria-activedescendant", `${list.id}-${index}`);
    }
  };

  const open = () => {
    const typed = input.value.trim();
    if (!typed) {
      close();
      return;
    }
    shown = suggest(typed);
    active = -1;
    if (shown.length === 0) {
      const empty = document.createElement("li");
      empty.className = "suggestions__empty";
      empty.textContent = options.emptyMessage;
      list.replaceChildren(empty);
    } else {
      list.replaceChildren(...shown.map((suggestion, index) => buildOption(suggestion, typed, `${list.id}-${index}`, () => pick(suggestion))));
    }
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };

  input.addEventListener("input", open);
  input.addEventListener("focus", () => {
    if (input.value.trim() && input.getAttribute("aria-expanded") === "false") {
      open();
    }
  });
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (event) => {
    if (list.hidden) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (shown.length) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        highlight((active + step + shown.length) % shown.length);
      }
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault(); // Pick the suggestion instead of submitting the form.
      pick(shown[active]);
    } else if (event.key === "Escape") {
      close();
    }
  });
}

function buildOption(suggestion: Suggestion, typed: string, id: string, onPick: () => void): HTMLLIElement {
  const option = document.createElement("li");
  option.id = id;
  option.className = "suggestions__option";
  option.setAttribute("role", "option");
  option.setAttribute("aria-selected", "false");
  const label = document.createElement("span");
  label.className = "suggestions__label";
  label.append(...withTypedPartBold(suggestion.label, typed));
  option.append(label);
  if (suggestion.detail) {
    const detail = document.createElement("span");
    detail.className = "suggestions__detail";
    detail.textContent = suggestion.detail;
    option.append(detail);
  }
  // Mousedown, not click, so the box doesn't lose focus (and close the list) before the pick happens.
  option.addEventListener("mousedown", (event) => {
    event.preventDefault();
    onPick();
  });
  return option;
}

/** The label with the first place it contains the typed text in bold, like Google Maps. */
function withTypedPartBold(label: string, typed: string): (string | HTMLElement)[] {
  const start = label.toLowerCase().indexOf(typed.toLowerCase());
  if (start < 0) {
    return [label];
  }
  const bold = document.createElement("strong");
  bold.textContent = label.slice(start, start + typed.length);
  return [label.slice(0, start), bold, label.slice(start + typed.length)];
}
