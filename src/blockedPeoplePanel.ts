import { friendlyError } from "./accounts.ts";
import type { BlockList } from "./blockList.ts";

/** "Blocked people" in the profile: everyone the person blocked, each with Unblock. Hidden when there's no one. */
export function setUpBlockedPeople(section: HTMLElement, blockList: BlockList): void {
  const list = section.querySelector("ul")!;
  const status = section.querySelector<HTMLElement>('[role="status"]')!;

  function render(): void {
    const people = blockList.people();
    section.hidden = people.length === 0;
    status.textContent = "";
    list.replaceChildren(
      ...people.map((person) => {
        const name = document.createElement("span");
        name.className = "blocked-people__name";
        name.textContent = person.username;
        const unblock = document.createElement("button");
        unblock.type = "button";
        unblock.className = "secondary-button";
        unblock.textContent = "Unblock";
        unblock.setAttribute("aria-label", `Unblock ${person.username}`);
        unblock.addEventListener("click", async () => {
          unblock.disabled = true;
          try {
            await blockList.unblock(person.uid);
          } catch (error) {
            unblock.disabled = false;
            status.textContent = `That didn't work: ${friendlyError(error)}`;
          }
        });
        const item = document.createElement("li");
        item.append(name, unblock);
        return item;
      }),
    );
  }

  blockList.onChange(render);
  render();
}
