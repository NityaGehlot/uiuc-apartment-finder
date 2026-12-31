import type { Person } from "./person.ts";

/** Apartments whose names only appear once in the search list. */
const FIRST_APARTMENT = "Seven07";
const SECOND_APARTMENT = "Illini Tower";
const GROUP = "Fall 2027 apartment";

export interface Journey {
  name: string;
  run(people: { alex: Person; sam: Person; openFreshBrowser: (person: Person) => Promise<Person> }): Promise<void>;
}

/** Fails the journey with this message unless it's true. */
function check(isTrue: boolean, otherwise: string): void {
  if (!isTrue) {
    throw new Error(otherwise);
  }
}

/** What Alex and Sam do, in order; each journey carries on from where the last one left them. */
export const JOURNEYS: Journey[] = [
  {
    name: "Accounts: both sign up, and Alex can't take Sam's username",
    async run({ alex, sam }) {
      await sam.signUp();
      // Capital letters don't make it a different username.
      await alex.tryToSignUp(sam.username.toUpperCase());
      await alex.sees(alex.page.locator("#sign-up-form .form-status"), "That username is taken");
      await alex.signUp();
    },
  },
  {
    name: "Needs and saved apartments: Alex's come back in a fresh browser, and Sam doesn't get them",
    async run({ alex, sam, openFreshBrowser }) {
      const panel = await alex.openApartment(FIRST_APARTMENT);
      await panel.locator(".building-details__save").click();
      await alex.sees(panel.locator('.building-details__save[aria-pressed="true"]'), "Saved");
      await alex.page.locator('#needs-form [name="rentRange"]').selectOption("900-1000");
      await alex.sees(alex.page.locator("#needs-saved"), /Saved to your account/);

      const fresh = await openFreshBrowser(alex);
      await fresh.signIn();
      await fresh.goTo("apartments");
      await fresh.page.waitForFunction(() => document.querySelector<HTMLSelectElement>('#needs-form [name="rentRange"]')!.value === "900-1000");
      await fresh.page.locator("#sidebar-tab-saved").click();
      await fresh.sees(fresh.page.locator("#saved-list .saved-card"), FIRST_APARTMENT);
      check((await fresh.page.locator("#saved-list .saved-card").count()) === 1, "Alex saved one apartment but sees a different number.");

      await sam.goTo("apartments");
      check((await sam.page.locator('#needs-form [name="rentRange"]').inputValue()) === "", "Sam sees Alex's rent range.");
      await sam.page.locator("#sidebar-tab-saved").click();
      // Wait for Sam's own list to load, so an empty list isn't only a slow one.
      await sam.page.waitForFunction(() => !/Checking|Loading/.test(document.querySelector("#saved-status")!.textContent!));
      check((await sam.page.locator("#saved-list .saved-card").count()) === 0, "Sam sees Alex's saved apartment.");
    },
  },
  {
    name: "Groups: Alex invites Sam, Sam accepts, and both see each other",
    async run({ alex, sam }) {
      await alex.goTo("roommates");
      await alex.page.locator('.roommates__create [name="groupName"]').fill(GROUP);
      await alex.page.locator(".roommates__create button").click();
      await alex.sees(alex.page.locator(".roommates__name"), GROUP);
      await alex.page.locator('.roommates__invite [name="username"]').fill(sam.username);
      await alex.page.locator('.roommates__invite button[type="submit"]').click();
      await alex.sees(alex.page.locator(".roommates__pending"), sam.username);

      await sam.sees(sam.tabBadge("roommates"), "1");
      await sam.goTo("roommates");
      await sam.sees(sam.page.locator(".roommates__invite-text"), `${alex.username} invited you to “${GROUP}”`);
      await sam.page.locator(".roommates__accept").click();
      for (const person of [alex, sam]) {
        await person.sees(person.page.locator(".roommates__members li"), `${alex.username}${person === alex ? " (you)" : ""} · owner`);
        await person.sees(person.page.locator(".roommates__members li"), sam.username);
      }
      await sam.doesNotSee(sam.tabBadge("roommates"));
    },
  },
  {
    name: "Shortlist and votes: Sam votes on Alex's apartment, and Alex sees it without reloading",
    async run({ alex, sam }) {
      const panel = await alex.openApartment(FIRST_APARTMENT);
      await panel.locator(".building-details__shortlist").click();
      await alex.sees(panel.locator(".building-details__shortlist"), "On the group shortlist");
      await alex.goTo("roommates");
      await alex.sees(alex.page.locator(".shortlist__item .shortlist__score"), /^0$/);

      const samsRow = sam.page.locator(".shortlist__item").filter({ hasText: FIRST_APARTMENT });
      await sam.sees(samsRow, `Added by ${alex.username}`);
      await samsRow.locator(".shortlist__up").click();
      await sam.sees(samsRow.locator('.shortlist__up[aria-pressed="true"]'));

      const alexsRow = alex.page.locator(".shortlist__item").filter({ hasText: FIRST_APARTMENT });
      await alex.sees(alexsRow.locator(".shortlist__score"), "+1");
      await alex.sees(alexsRow.locator(".shortlist__voters"), sam.username);
      // Clicking the same vote again takes it back.
      await samsRow.locator(".shortlist__up").click();
      await alex.sees(alexsRow.locator(".shortlist__score"), /^0$/);
    },
  },
  {
    name: "Chat: messages and a shared apartment arrive live, with unread counts",
    async run({ alex, sam }) {
      // Sam is on Roommates, so Alex's messages wait as unread.
      await alex.goTo("chat");
      await alex.sendMessage("Hi Sam!");
      await alex.sendMessage("Seen this one?");
      await sam.sees(sam.tabBadge("chat"), "2");
      await sam.goTo("chat");
      await sam.sees(sam.page.locator(".chat__text"), "Hi Sam!");
      await sam.doesNotSee(sam.tabBadge("chat"));
      await sam.sendMessage("Yes, love it");
      await alex.sees(alex.page.locator(".chat__text"), "Yes, love it");

      const panel = await alex.openApartment(SECOND_APARTMENT);
      await panel.locator(".building-details__share").click();
      await sam.sees(sam.page.locator(".chat__card"), SECOND_APARTMENT);

      // One-on-one, with the group chat open on Sam's side.
      await alex.goTo("chat");
      await alex.page.locator("#chat-new-username").fill(sam.username);
      await alex.page.locator('.chat__new button[type="submit"]').click();
      await alex.sees(alex.page.locator("#chat-title"), sam.username);
      await alex.sendMessage("Just between us");
      const direct = sam.chatNamed(alex.username);
      await sam.sees(direct.locator(".chat__item-unread"), "1");
      check((await sam.page.locator(".chat__text").filter({ hasText: "Just between us" }).count()) === 0, "A one-on-one message showed up in the group chat.");
      await direct.click();
      await sam.sees(sam.page.locator(".chat__text"), "Just between us");
      await sam.sendMessage("Got it");
      await alex.sees(alex.page.locator(".chat__text"), "Got it");
    },
  },
  {
    name: "Leaving: Sam loses the group's shortlist and chat, even when asking the database directly",
    async run({ alex, sam }) {
      await alex.goTo("roommates");
      const inviteAddress = await alex.page.locator(".roommates__link input").inputValue();
      const groupId = inviteAddress.match(/join\/([A-Za-z0-9]+)/)?.[1] ?? "";
      const groupOnly = [`groups/${groupId}/shortlist`, `groups/${groupId}/messages`];
      for (const path of groupOnly) {
        check((await sam.asksDatabaseFor(path)) === 200, `Sam is in the group but the database refused ${path}, so the check after leaving would prove nothing.`);
      }
      await sam.goTo("roommates");
      await sam.page.locator(".roommates__leave").click();
      await sam.sees(sam.page.locator(".roommates__create"));
      await sam.doesNotSee(sam.page.locator(".shortlist__item"));
      await alex.page.waitForFunction(() => document.querySelectorAll(".roommates__members li").length === 1);
      await sam.goTo("chat");
      await sam.doesNotSee(sam.chatNamed(GROUP));
      await sam.sees(sam.chatNamed(alex.username));
      for (const path of groupOnly) {
        check((await sam.asksDatabaseFor(path)) === 403, `Sam left the group but can still read ${path}.`);
      }
    },
  },
  {
    name: "Removing: Sam comes back with the link, Alex removes them, and that link stops working for everyone",
    async run({ alex, sam }) {
      const linkNow = () => alex.page.locator(".roommates__link input").inputValue();
      const oldLink = await linkNow();
      const openLink = () => sam.page.evaluate((address) => { location.hash = new URL(address).hash; }, oldLink);
      await openLink();
      await sam.page.locator(".roommates__join-button").click();
      const samsRow = alex.page.locator(".roommates__members li").filter({ hasText: sam.username });
      await samsRow.locator(".remove-button").click();
      await sam.sees(sam.page.locator(".roommates__create"));
      await openLink();
      await sam.sees(sam.page.locator(".roommates__join-text"), "This invite link doesn't work anymore");
      const groupId = oldLink.match(/join\/([A-Za-z0-9]+)/)?.[1] ?? "";
      check((await sam.asksDatabaseFor(`groups/${groupId}`)) === 403, "Sam was removed but can still see who's in the group.");
      check((await linkNow()) !== oldLink, "Removing Sam didn't change the invite link.");
      await alex.page.locator('.roommates__invite [name="username"]').fill(sam.username);
      await alex.page.locator('.roommates__invite button[type="submit"]').click();
      await sam.page.locator(".roommates__accept").click();
      await alex.sees(samsRow);
    },
  },
  {
    name: "Blocking in a chat: Alex's messages stop reaching Sam until Sam unblocks them",
    async run({ alex, sam }) {
      await sam.goTo("chat");
      await sam.chatNamed(alex.username).click();
      await sam.page.locator(".chat__block").click();
      await sam.doesNotSee(sam.chatNamed(alex.username));
      await sam.sees(sam.page.locator(".chat__status"), `Blocked ${alex.username}`);
      await sam.sees(sam.chatNamed(GROUP));

      await alex.goTo("chat");
      await alex.chatNamed(sam.username).click();
      await alex.sendMessage("Are you there?");
      await alex.sees(alex.page.locator(".chat__status"), "Your message couldn't be sent.");
      check((await alex.page.locator("#chat-message").inputValue()) === "Are you there?", "Alex lost the message they typed.");
      check((await alex.asksDatabaseFor(`users/${await sam.accountId()}/blocked`)) === 403, "Alex can read Sam's blocked list.");

      await sam.unblockInSettings(alex.username);
      await sam.chatNamed(alex.username).click();
      await sam.sees(sam.page.locator(".chat__text"), "Just between us");
      check((await sam.page.locator(".chat__text").filter({ hasText: "Are you there?" }).count()) === 0, "A blocked message arrived.");
      await alex.sendMessage("Hello again");
      await sam.sees(sam.page.locator(".chat__text"), "Hello again");
    },
  },
  {
    name: "Blocking from an invite: it disappears, and Alex can't send another",
    async run({ alex, sam }) {
      await sam.goTo("roommates");
      await sam.page.locator(".roommates__leave").click();
      await sam.sees(sam.page.locator(".roommates__create"));
      await alex.goTo("roommates");
      const invite = async () => {
        await alex.page.locator('.roommates__invite [name="username"]').fill(sam.username);
        await alex.page.locator('.roommates__invite button[type="submit"]').click();
      };
      await invite();
      await sam.page.getByRole("button", { name: `Block ${alex.username}` }).click();
      await sam.doesNotSee(sam.page.locator(".roommates__invite-card"));
      await sam.doesNotSee(sam.tabBadge("roommates"));
      await alex.page.locator(".roommates__pending button").click();
      await alex.sees(alex.page.locator(".roommates__status"), "Canceled");
      await invite();
      await alex.sees(alex.page.locator(".roommates__status"), `Couldn't invite ${sam.username}.`);
      await sam.unblockInSettings(alex.username);
      await invite();
      await sam.sees(sam.page.locator(".roommates__invite-card"));
    },
  },
  {
    name: "Settings: Alex's name follows the account, and the sky and animations stay on this device",
    async run({ alex, sam, openFreshBrowser }) {
      const name = `Alex at ${alex.username}`;
      const nameNow = (person: Person) => person.page.locator("#settings-name").inputValue();
      await alex.goTo("roommates");
      await alex.openSetting("profile");
      await alex.page.locator("#settings-name").fill(name);
      await alex.page.locator('#settings-profile button[type="submit"]').click();
      await alex.sees(alex.page.locator("#settings-profile-status"), "Name saved.");
      await alex.openSetting("sky");
      await alex.page.locator('#settings-sky input[value="night"]').check();
      await alex.openSetting("motion");
      await alex.page.locator('#settings-motion input[value="off"]').check();
      await alex.page.reload();
      await alex.page.waitForFunction(() => document.body.dataset.sky === "night" && document.documentElement.dataset.motion === "off");
      await alex.sees(alex.page.locator("#settings-motion"));
      await alex.openSetting("profile");
      check((await nameNow(alex)) === name, "Alex's new name was gone after a reload.");
      await alex.leaveSettings();
      await alex.sees(alex.page.locator("#roommates-section"));

      const fresh = await openFreshBrowser(alex);
      await fresh.signIn();
      await fresh.openSetting("profile");
      check((await nameNow(fresh)) === name, "Alex's new name didn't follow the account.");
      await fresh.openSetting("sky");
      check(await fresh.page.locator('#settings-sky input[value="auto"]').isChecked(), "Alex's sky followed them to another device.");
      await sam.openSetting("profile");
      check((await nameNow(sam)) === sam.username, "Sam's name changed too.");
      await sam.leaveSettings();
    },
  },
];
