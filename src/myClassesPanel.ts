import type { Unsubscribe } from "firebase/firestore";
import { friendlyError, listLoadError } from "./accounts.ts";
import { currentUserId, watchAccount } from "./accountService.ts";
import { setUpClassFinder } from "./classFinder.ts";
import type { CourseCatalog } from "./courseCatalog.ts";
import {
  type CampusBuilding,
  type CampusClass,
  classBuildings,
  classesStatus,
  classMeeting,
  findBuilding,
  MAX_CLASS_NAME_LENGTH,
  suggestBuildings,
  validateClass,
} from "./myClasses.ts";
import { addClass, addClassDates, addPickedClasses, removeClass, updateClass, watchClasses } from "./myClassesService.ts";
import { attachSuggestions } from "./suggestionList.ts";

export interface MyClassesPanel {
  /** Gives the panel the campus buildings to choose from. */
  setBuildings(buildings: CampusBuilding[]): void;
  /** The signed-in person's classes right now (empty when signed out). */
  classes(): CampusClass[];
  /** Called whenever the classes change, so walking times elsewhere can update. */
  onChange(listener: (classes: CampusClass[]) => void): void;
}

/**
 * The "My classes" section: add a class and the building it meets in, then edit or remove it.
 * Classes are saved in the person's account, so they need to be signed in.
 */
export function setUpMyClassesPanel({
  askToSignIn,
  onViewOnMap,
  catalog,
}: {
  askToSignIn: (message: string) => void;
  /** Shows a class's building on the map. */
  onViewOnMap: (classId: string) => void;
  /** UIUC's courses and sections, for finding a class by course or CRN. */
  catalog: CourseCatalog;
}): MyClassesPanel {
  const status = document.querySelector<HTMLElement>("#classes-status")!;
  const signInButton = document.querySelector<HTMLButtonElement>("#classes-sign-in")!;
  const form = document.querySelector<HTMLFormElement>("#add-class-form")!;
  const formStatus = form.querySelector<HTMLElement>(".form-status")!;
  const list = document.querySelector<HTMLUListElement>("#classes-list")!;
  const finder = document.querySelector<HTMLElement>("#class-finder")!;
  setUpClassFinder(finder, {
    catalog,
    classes: () => classes,
    addClasses: (picked) => addPickedClasses(currentUserId()!, picked),
    addDates: (updates) => addClassDates(currentUserId()!, updates),
  });

  let buildings: CampusBuilding[] = [];
  let classes: CampusClass[] = [];
  let signedIn = false;
  /** False until the first class list arrives after signing in, so "no classes yet" isn't shown too early. */
  let loaded = false;
  let stopWatching: Unsubscribe | null = null;
  /** The class being edited, if any, so a live update doesn't wipe out what the person is typing. */
  let editingId: string | null = null;
  const listeners: ((classes: CampusClass[]) => void)[] = [];

  /** Building suggestions under a box, from the campus buildings, with abbreviations like CIF. */
  const suggestBuildingsFor = (input: HTMLInputElement) =>
    attachSuggestions(
      input,
      (typed) =>
        suggestBuildings(typed, buildings).map(({ building, abbreviation }) => ({ value: building.name, label: building.name, detail: abbreviation })),
      { emptyMessage: "No matching building. Check the spelling or try its full name." },
    );
  suggestBuildingsFor(form.elements.namedItem("building") as HTMLInputElement);

  signInButton.addEventListener("click", () => askToSignIn("Sign in to add your classes. They're saved in your account."));

  watchAccount((state) => {
    stopWatching?.();
    stopWatching = null;
    setClasses([]);
    loaded = false;
    editingId = null;
    signedIn = state.status === "signed-in";
    if (!signedIn) {
      render();
      return;
    }
    signInButton.hidden = true;
    form.hidden = false;
    finder.hidden = false;
    list.replaceChildren();
    setStatus("Loading your classes…", "info");
    stopWatching = watchClasses(
      currentUserId()!,
      (latest) => {
        loaded = true;
        setClasses(latest);
        render();
      },
      (error) => {
        // The code (not any personal data) helps tell a rules problem from a connection problem.
        console.error("Classes couldn't load:", error.code);
        setStatus(listLoadError(error.code, "classes"), "error");
      },
    );
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = form.elements.namedItem("name") as HTMLInputElement;
    const buildingInput = form.elements.namedItem("building") as HTMLInputElement;
    const building = findBuilding(buildingInput.value, buildings);
    const problem = validateClass(name.value, building);
    if (problem) {
      showFormStatus(problem, "error");
      return;
    }
    const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
    submit.disabled = true;
    try {
      const className = name.value.trim();
      await addClass(currentUserId()!, className, building!);
      form.reset();
      showFormStatus(`Added ${className}. Walking times on the map now include it.`, "success");
      name.focus();
    } catch (error) {
      showFormStatus(`Couldn't add it: ${friendlyError(error)}`, "error");
    } finally {
      submit.disabled = false;
    }
  });

  function setClasses(latest: CampusClass[]): void {
    classes = [...latest].sort((a, b) => a.addedAt - b.addedAt);
    for (const listener of listeners) {
      listener(classes);
    }
  }

  function render(): void {
    signInButton.hidden = signedIn;
    form.hidden = !signedIn;
    finder.hidden = !signedIn;
    if (!signedIn) {
      list.replaceChildren();
      setStatus("Sign in to add your classes and see how far each apartment is from them.", "info");
      return;
    }
    if (!loaded || editingId) {
      return; // Still loading, or the person is mid-edit; the list catches up when they finish.
    }
    setStatus(classesStatus(classes.length), "info");
    list.replaceChildren(...classes.map(buildCard));
  }

  function buildCard(campusClass: CampusClass): HTMLLIElement {
    const card = document.createElement("li");
    card.className = "saved-card";
    // "MATH 231 · Calculus II" on the first line, the section, times, and room under it.
    const title = document.createElement("strong");
    title.textContent = campusClass.name;
    if (campusClass.schedule) {
      const course = document.createElement("span");
      course.className = "saved-card__course";
      course.textContent = ` · ${campusClass.schedule.title}`;
      title.append(course);
    }
    const details = document.createElement("span");
    details.className = "saved-card__details";
    details.textContent = classMeeting(campusClass);

    const buttons = document.createElement("div");
    buttons.className = "saved-card__buttons";
    const view = document.createElement("button");
    view.type = "button";
    view.className = "secondary-button";
    // Short, so the card's buttons share a line with the class name.
    view.textContent = "Map";
    view.title = "View on the map";
    view.setAttribute("aria-label", `View ${campusClass.name} on the map`);
    view.addEventListener("click", () => onViewOnMap(campusClass.id));
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "secondary-button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => {
      editingId = campusClass.id;
      card.replaceWith(buildEditForm(campusClass));
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-button";
    remove.textContent = "Remove";
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      try {
        await removeClass(currentUserId()!, campusClass.id);
      } catch (error) {
        remove.disabled = false;
        setStatus(`Couldn't remove it: ${friendlyError(error)}`, "error");
      }
    });
    buttons.append(view, edit, remove);
    card.append(title, details, buttons);
    return card;
  }

  function buildEditForm(campusClass: CampusClass): HTMLLIElement {
    const card = document.createElement("li");
    card.className = "saved-card";
    const editForm = document.createElement("form");
    editForm.className = "class-form class-form--edit";
    editForm.noValidate = true;
    const name = labeledInput("Class", "name", campusClass.name);
    name.input.maxLength = MAX_CLASS_NAME_LENGTH;
    const building = labeledInput("Building", "building", campusClass.buildingName);

    const buttons = document.createElement("div");
    buttons.className = "saved-card__buttons";
    const save = document.createElement("button");
    save.type = "submit";
    save.textContent = "Save changes";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "secondary-button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", finishEditing);
    buttons.append(save, cancel);
    const editStatus = document.createElement("p");
    editStatus.className = "form-status";
    editStatus.setAttribute("role", "status");
    editForm.append(name.label, building.label, buttons, editStatus);
    suggestBuildingsFor(building.input);

    editForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const picked = findBuilding(building.input.value, buildings);
      const problem = validateClass(name.input.value, picked);
      if (problem) {
        editStatus.textContent = problem;
        editStatus.dataset.kind = "error";
        return;
      }
      save.disabled = true;
      try {
        await updateClass(currentUserId()!, campusClass.id, name.input.value, picked!);
        finishEditing();
      } catch (error) {
        save.disabled = false;
        editStatus.textContent = `Couldn't save it: ${friendlyError(error)}`;
        editStatus.dataset.kind = "error";
      }
    });
    card.append(editForm);
    queueMicrotask(() => name.input.focus());
    return card;
  }

  function finishEditing(): void {
    editingId = null;
    render();
  }

  function setStatus(message: string, kind: "info" | "error"): void {
    status.textContent = message;
    status.dataset.kind = kind;
  }

  function showFormStatus(message: string, kind: "error" | "success"): void {
    formStatus.textContent = message;
    formStatus.dataset.kind = kind;
  }

  return {
    setBuildings(campusBuildings) {
      buildings = classBuildings(campusBuildings);
    },
    classes: () => classes,
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

function labeledInput(labelText: string, name: string, value: string): { label: HTMLLabelElement; input: HTMLInputElement } {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.name = name;
  input.value = value;
  input.required = true;
  label.append(labelText, input);
  return { label, input };
}
