import { friendlyError, listLoadError, wasRefused } from "./accounts.ts";
import type { AccountState } from "./accountService.ts";
import { type BlockList, blockedMessage, blockQuestion } from "./blockList.ts";
import {
  type GroupInvite,
  MAX_GROUP_SIZE,
  everyoneLikes,
  inviteLink,
  isInviteLink,
  inviteProblem,
  joinLinkFromHash,
  type Me,
  type RoommateGroup,
  type RoommatesServices,
  type ShortlistItem,
  shortlistScore,
  sortedMembers,
  sortShortlist,
  validateGroupName,
  voters,
} from "./roommates.ts";
import { scrollBehavior } from "./motion.ts";
import { buildSkyline } from "./skyline.ts";
import { icon, withIcon } from "./icons.ts";

/** How long the Copy link button shows "Copied ✓". */
const COPIED_MS = 1500;
/** How long Undo stays after removing an apartment from the shortlist. */
const UNDO_MS = 15_000;
/** The building never looks smaller than this, two windows to a floor. */
const FEWEST_WINDOWS = 4;
const CELEBRATED_KEY = "celebrated-apartments";
/** Used when the browser won't store them. */
let celebratedThisVisit: string[] = [];

export interface RoommatesPanelOptions {
  services: RoommatesServices;
  /** Who the person blocked: their invites are hidden. */
  blockList: BlockList;
  watchAccount: (onChange: (state: AccountState) => void) => void;
  currentUserId: () => string | null;
  askToSignIn: (reason: string) => void;
  /** The app's address without any #, for invite links. */
  pageAddress: () => string;
  /** Hears the shortlisted apartments' ids whenever the list changes (for the Roommates map). */
  onShortlistChange?: (buildingIds: string[]) => void;
  /** Shows a shortlisted apartment on the map. */
  onShowApartment?: (buildingId: string) => void;
  /** Whether the Roommates screen is open; a celebration waits until it is. */
  isShowing: () => boolean;
  onScreenChange: (listener: () => void) => void;
  /** Celebrates an apartment everyone in the group likes, from its row in the shortlist. */
  celebrate: (row: HTMLElement) => void;
}

/** What the rest of the app can ask about the person's group shortlist (the apartment panel's button). */
export interface ShortlistAccess {
  /** null when not in a group; otherwise whether this apartment can be added or already is. */
  state(buildingId: string): "can-add" | "added" | null;
  add(apartment: { id: string; name: string; address: string }): Promise<void>;
}

/**
 * The Roommates tab's group: make one, invite roommates by username or with a link, accept or decline
 * invites (counted on the tab), join from a link, and leave or (as its owner) remove someone.
 */
export function setUpRoommatesPanel(root: HTMLElement, options: RoommatesPanelOptions): ShortlistAccess {
  const { services, blockList } = options;
  root.innerHTML = `
    <div class="group-home" hidden>
      <div class="group-home__building">
        <h3 class="roommates__name"></h3>
        <p class="group-home__preview" aria-hidden="true"></p>
        <div class="group-home__windows">
          <ul class="roommates__members" aria-label="Members"></ul>
          <ul class="roommates__pending" aria-label="Invited, not joined yet"></ul>
          <div class="group-home__spare"></div>
        </div>
        <span class="group-home__door" aria-hidden="true"></span>
      </div>
    </div>
    <p class="roommates__status" role="status" aria-live="polite"></p>
    <button type="button" class="secondary-button roommates__sign-in" hidden>Sign in</button>
    <div class="roommates__join" hidden>
      <p class="roommates__join-text"></p>
      <div class="roommates__buttons">
        <button type="button" class="roommates__join-button">Join group</button>
        <button type="button" class="secondary-button roommates__not-now">Not now</button>
      </div>
    </div>
    <ul class="roommates__invites" aria-label="Invites to groups"></ul>
    <form class="roommates__create" novalidate hidden>
      <label>Group name <input name="groupName" autocomplete="off" placeholder="e.g. Fall 2027 apartment" /></label>
      <button type="submit">Make group</button>
      <p class="hint">Then invite roommates by username or link.</p>
    </form>
    <div class="roommates__group" hidden>
      <form class="roommates__invite" novalidate>
        <label>Invite a roommate by username <input name="username" maxlength="20" autocomplete="off" placeholder="e.g. alex_k" /></label>
        <button type="submit">Invite</button>
      </form>
      <div class="roommates__link">
        <label>Or send this invite link <input readonly /></label>
        <button type="button" class="secondary-button roommates__copy">Copy link</button>
      </div>
      <section class="shortlist" aria-labelledby="shortlist-heading">
        <h3 id="shortlist-heading" class="shortlist__heading">Shortlist</h3>
        <p class="shortlist__empty hint">No apartments yet. Open one on the map and click Add to group shortlist.</p>
        <ol class="shortlist__list"></ol>
        <div class="shortlist__undo" role="status" hidden>
          <span class="shortlist__undo-text"></span>
          <button type="button" class="secondary-button shortlist__undo-button">Undo</button>
        </div>
      </section>
      <button type="button" class="remove-button roommates__leave">Leave group</button>
    </div>`;

  const status = root.querySelector<HTMLElement>(".roommates__status")!;
  const signInButton = root.querySelector<HTMLButtonElement>(".roommates__sign-in")!;
  const joinBox = root.querySelector<HTMLElement>(".roommates__join")!;
  const joinText = root.querySelector<HTMLElement>(".roommates__join-text")!;
  const joinButton = root.querySelector<HTMLButtonElement>(".roommates__join-button")!;
  const invitesList = root.querySelector<HTMLUListElement>(".roommates__invites")!;
  const createForm = root.querySelector<HTMLFormElement>(".roommates__create")!;
  const groupBox = root.querySelector<HTMLElement>(".roommates__group")!;
  const home = root.querySelector<HTMLElement>(".group-home")!;
  home.prepend(buildSkyline());
  const namePreview = root.querySelector<HTMLElement>(".group-home__preview")!;
  const spareWindows = root.querySelector<HTMLElement>(".group-home__spare")!;
  const groupNameInput = createForm.querySelector<HTMLInputElement>("input")!;
  const groupName = root.querySelector<HTMLElement>(".roommates__name")!;
  const membersList = root.querySelector<HTMLUListElement>(".roommates__members")!;
  const inviteForm = root.querySelector<HTMLFormElement>(".roommates__invite")!;
  const pendingList = root.querySelector<HTMLUListElement>(".roommates__pending")!;
  const linkInput = root.querySelector<HTMLInputElement>(".roommates__link input")!;
  const badge = document.querySelector<HTMLElement>('[data-screen-tab="roommates"] .tab-badge');

  let me: Me | null = null;
  let group: RoommateGroup | null = null;
  /** False until the first answer about the person's group arrives, so "make a group" isn't shown too early. */
  let groupLoaded = false;
  let invites: GroupInvite[] = [];
  /** The group an invite link is for, and what's known about it: loading, gone (null), or the group. */
  let joinId: string | null = null;
  let joinGroup: RoommateGroup | null | "loading" = "loading";
  /** An invite link whose group id is cut off, so there's nothing to look up. */
  let brokenLink = false;
  /** The group being given its first link code, so it's only asked for once. */
  let renewingLinkOf: string | null = null;
  /** The people in the building's windows as last drawn, so only a change redraws them (and lights new ones up). */
  let drawnWindows: { groupId: string; memberUids: string[]; people: string } | null = null;
  let stopWatching: (() => void)[] = [];
  let shortlist: ShortlistItem[] = [];
  /** The group whose shortlist is being watched, and how to stop watching it. */
  let shortlistFor: { groupId: string; stop: () => void } | null = null;
  const shortlistBox = root.querySelector<HTMLElement>(".shortlist__list")!;
  const shortlistEmpty = root.querySelector<HTMLElement>(".shortlist__empty")!;
  const undoBar = root.querySelector<HTMLElement>(".shortlist__undo")!;
  /** The apartment just removed, hidden but kept until Undo runs out. */
  let pendingRemoval: { group: RoommateGroup; buildingId: string; removedAt: number; timer: ReturnType<typeof setTimeout> } | null = null;

  /** Forgets the open Undo (and hides it), returning what it was for. */
  function takePendingRemoval(): typeof pendingRemoval {
    const pending = pendingRemoval;
    if (pending) {
      clearTimeout(pending.timer);
      pendingRemoval = null;
      undoBar.hidden = true;
    }
    return pending;
  }

  /** Deletes the hidden apartment for good: Undo ran out, or something else ended it. */
  function finishPendingRemoval(): void {
    const pending = takePendingRemoval();
    if (pending) {
      void attempt(() => services.finishRemoving(pending.group, pending.buildingId, pending.removedAt));
    }
  }

  async function removeWithUndo(group: RoommateGroup, item: ShortlistItem, uid: string): Promise<void> {
    // One Undo at a time: removing another apartment makes the last removal final.
    finishPendingRemoval();
    const removedAt = await services.removeFromShortlist(group, item.buildingId, uid);
    pendingRemoval = { group, buildingId: item.buildingId, removedAt, timer: setTimeout(finishPendingRemoval, UNDO_MS) };
    undoBar.querySelector(".shortlist__undo-text")!.textContent = `Removed ${item.name}.`;
    undoBar.hidden = false;
  }

  undoBar.querySelector(".shortlist__undo-button")!.addEventListener("click", () => {
    const pending = takePendingRemoval();
    if (pending) {
      void attempt(() => services.undoRemove(pending.group, pending.buildingId));
    }
  });
  // Best effort when the page closes; if it doesn't get through, the apartment simply stays hidden.
  window.addEventListener("pagehide", finishPendingRemoval);

  const setStatus = (message: string, kind: "info" | "error" = "info") => {
    status.textContent = message;
    status.dataset.kind = kind;
  };

  /** Runs a database change, showing what went wrong if it fails; `refused` says so when the rules don't allow it. */
  async function attempt(action: () => Promise<void>, refused?: string): Promise<void> {
    try {
      await action();
    } catch (error) {
      setStatus(refused && wasRefused(error) ? refused : `That didn't work: ${friendlyError(error)}`, "error");
    }
  }

  function render(): void {
    signInButton.hidden = me !== null;
    renderJoin();
    renderInvites();
    createForm.hidden = !me || !groupLoaded || group !== null;
    groupBox.hidden = !me || !group;
    home.hidden = !me || !groupLoaded;
    groupName.hidden = !group;
    namePreview.hidden = group !== null;
    if (me && group) {
      renderGroup(me, group);
    } else {
      renderEmptyBuilding();
    }
    watchShortlistOf(me && group ? group.id : null);
    renderShortlist();
  }

  /** Watches the shortlist of the group the person is in (none when signed out or not in one). */
  function watchShortlistOf(groupId: string | null): void {
    if (shortlistFor?.groupId === groupId) {
      return;
    }
    finishPendingRemoval();
    shortlistFor?.stop();
    shortlistFor = null;
    shortlist = [];
    options.onShortlistChange?.([]);
    if (groupId) {
      const stop = services.watchShortlist(
        groupId,
        (items) => {
          shortlist = items;
          options.onShortlistChange?.(items.map((item) => item.buildingId));
          renderShortlist();
        },
        (error) => setStatus(listLoadError((error as { code?: string }).code, "shortlist"), "error"),
      );
      shortlistFor = { groupId, stop };
    }
  }

  function renderShortlist(): void {
    shortlistEmpty.hidden = shortlist.length > 0;
    if (!me || !group) {
      shortlistBox.replaceChildren();
      return;
    }
    const self = me;
    const current = group;
    shortlistBox.replaceChildren(
      ...sortShortlist(shortlist).map((item) => {
        const row = document.createElement("li");
        row.className = "shortlist__item";
        const name = document.createElement("strong");
        name.className = "shortlist__name";
        name.textContent = item.name;
        const added = document.createElement("span");
        added.className = "shortlist__added hint";
        added.textContent = `Added by ${item.addedByUsername}`;
        const score = shortlistScore(item);
        const scoreLabel = document.createElement("span");
        scoreLabel.className = "shortlist__score";
        scoreLabel.dataset.sign = score > 0 ? "up" : score < 0 ? "down" : "even";
        scoreLabel.textContent = score > 0 ? `+${score}` : score < 0 ? `−${-score}` : "0";
        const mine = item.votes[self.uid] ?? 0;
        const voteButton = (vote: 1 | -1) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = `secondary-button ${vote === 1 ? "shortlist__up" : "shortlist__down"}`;
          button.append(icon(vote === 1 ? "thumb-up" : "thumb-down", { filled: mine === vote }));
          button.setAttribute("aria-label", `${vote === 1 ? "Thumbs up" : "Thumbs down"} for ${item.name}`);
          button.setAttribute("aria-pressed", String(mine === vote));
          // Clicking your own vote again takes it back.
          button.addEventListener("click", () => attempt(() => services.vote(current, item.buildingId, self.uid, mine === vote ? 0 : vote)));
          return button;
        };
        const who = voters(item, current);
        const voterLine = document.createElement("span");
        voterLine.className = "shortlist__voters hint";
        voterLine.replaceChildren(
          ...[who.up.length ? [icon("thumb-up"), who.up.join(", ")] : [], who.down.length ? [icon("thumb-down"), who.down.join(", ")] : []]
            .filter((part) => part.length > 0)
            .flatMap((part, index) => (index > 0 ? [" · ", ...part] : part)),
        );
        const map = document.createElement("button");
        map.type = "button";
        map.className = "secondary-button shortlist__map";
        map.textContent = "Map";
        map.addEventListener("click", () => options.onShowApartment?.(item.buildingId));
        const buttons = document.createElement("div");
        buttons.className = "shortlist__buttons";
        buttons.append(voteButton(1), voteButton(-1), map);
        if (item.addedBy === self.uid || current.ownerUid === self.uid) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "remove-button shortlist__remove";
          remove.textContent = "Remove";
          remove.addEventListener("click", () => attempt(() => removeWithUndo(current, item, self.uid)));
          buttons.append(remove);
        }
        const heading = document.createElement("div");
        heading.className = "shortlist__heading-row";
        heading.append(scoreLabel, name);
        row.append(heading, added, voterLine, buttons);
        return row;
      }),
    );
    celebrateAgreement(current);
  }

  /** Celebrates apartments the whole group likes, once each in this browser, when the person can see it. */
  function celebrateAgreement(current: RoommateGroup): void {
    if (!options.isShowing()) {
      return;
    }
    const celebrated = loadCelebrated();
    const key = (item: ShortlistItem) => `${current.id}/${item.buildingId}`;
    const liked = sortShortlist(shortlist).filter((item) => everyoneLikes(item, current) && !celebrated.includes(key(item)));
    if (liked.length === 0) {
      return;
    }
    saveCelebrated([...celebrated, ...liked.map(key)]);
    setStatus(`Everyone likes ${listNames(liked.map((item) => item.name))}!`);
    options.celebrate([...shortlistBox.children][sortShortlist(shortlist).indexOf(liked[0])] as HTMLElement);
  }

  function renderJoin(): void {
    joinButton.hidden = true;
    if (me && brokenLink) {
      joinBox.hidden = false;
      joinText.textContent = "This invite link isn't complete. Ask your roommate to send it again.";
      return;
    }
    joinBox.hidden = !me || !joinId || joinGroup === "loading";
    if (joinBox.hidden || joinGroup === "loading") {
      return;
    }
    if (!joinGroup) {
      joinText.textContent = "This invite link doesn't work anymore. Ask someone in the group to invite you by username.";
    } else if (group && group.id !== joinGroup.id) {
      joinText.textContent = `You're in “${group.name}”. Leave it first to join “${joinGroup.name}”.`;
    } else {
      joinText.textContent = `Join “${joinGroup.name}”? ${listNames(sortedMembers(joinGroup).map((member) => member.username))} ${joinGroup.memberUids.length === 1 ? "is" : "are"} in it.`;
      joinButton.hidden = false;
    }
  }

  function renderInvites(): void {
    const shown = blockList.isReady() ? invites.filter((invite) => !blockList.isBlocked({ username: invite.fromUsername })) : [];
    if (badge) {
      badge.hidden = shown.length === 0;
      badge.textContent = String(shown.length);
    }
    invitesList.replaceChildren(
      ...(me ? shown : []).map((invite) => {
        const card = document.createElement("li");
        card.className = "roommates__invite-card";
        const message = document.createElement("p");
        message.className = "roommates__invite-text";
        message.textContent = `${invite.fromUsername} invited you to “${invite.groupName}”`;
        const accept = document.createElement("button");
        accept.type = "button";
        accept.className = "roommates__accept";
        accept.textContent = "Accept";
        accept.addEventListener("click", () => void acceptInvite(invite));
        const decline = document.createElement("button");
        decline.type = "button";
        decline.className = "secondary-button";
        decline.textContent = "Decline";
        decline.addEventListener("click", () =>
          attempt(async () => {
            await services.declineInvite(me!.uid, invite);
            setStatus(`Declined the invite to “${invite.groupName}”.`);
          }),
        );
        const buttons = document.createElement("div");
        buttons.className = "roommates__buttons";
        const block = document.createElement("button");
        block.type = "button";
        block.className = "secondary-button";
        block.textContent = `Block ${invite.fromUsername}`;
        block.addEventListener("click", () => {
          if (confirm(blockQuestion(invite.fromUsername))) {
            void attempt(async () => {
              await blockList.block({ username: invite.fromUsername });
              setStatus(blockedMessage(invite.fromUsername));
            });
          }
        });
        buttons.append(accept, decline, block);
        card.append(message, buttons);
        return card;
      }),
    );
  }

  function renderGroup(self: Me, current: RoommateGroup): void {
    groupName.textContent = current.name;
    renderWindows(self, current);
    linkInput.value = inviteLink(options.pageAddress(), current);
    if (current.removed?.length && !current.linkCode && renewingLinkOf !== current.id) {
      // From before links had codes: its old link stopped working, since whoever was removed has it.
      renewingLinkOf = current.id;
      void services.renewLink(current).catch(() => (renewingLinkOf = null));
    }
  }

  /** Before there's a group: every window dark, and the name being typed on the sign. */
  function renderEmptyBuilding(): void {
    drawnWindows = null;
    groupName.textContent = "";
    namePreview.textContent = groupNameInput.value.trim() || "Your group";
    membersList.replaceChildren();
    pendingList.replaceChildren();
    spareWindows.replaceChildren(...Array.from({ length: FEWEST_WINDOWS }, () => document.createElement("span")));
  }

  /** The group's building: a lit window for each roommate, a dark one for each invite, and spares to invite from. */
  function renderWindows(self: Me, current: RoommateGroup): void {
    const people = JSON.stringify([self.uid, current.ownerUid, sortedMembers(current), current.invited]);
    if (drawnWindows?.groupId === current.id && drawnWindows.people === people) {
      return;
    }
    const livedHere = drawnWindows?.groupId === current.id ? drawnWindows.memberUids : current.memberUids;
    drawnWindows = { groupId: current.id, memberUids: current.memberUids, people };
    const newcomers = sortedMembers(current).filter((member) => !livedHere.includes(member.uid));
    if (newcomers.length > 0) {
      setStatus(`${listNames(newcomers.map((member) => member.username))} joined your group.`);
    }
    const iAmOwner = current.ownerUid === self.uid;
    membersList.replaceChildren(
      ...sortedMembers(current).map((member) => {
        const item = document.createElement("li");
        item.classList.toggle("is-new", !livedHere.includes(member.uid));
        const label = document.createElement("span");
        label.className = "roommates__member";
        label.textContent = `${member.username}${member.uid === self.uid ? " (you)" : ""}${member.isOwner ? " · owner" : ""}`;
        item.append(label);
        if (iAmOwner && member.uid !== self.uid) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "remove-button";
          remove.textContent = "Remove";
          remove.addEventListener("click", () => {
            if (confirm(`Remove ${member.username} from “${current.name}”? They'll need a new invite to come back, and the group's invite link will change.`)) {
              void attempt(async () => {
                await services.removeMember(current, member.uid);
                setStatus(`Removed ${member.username} from the group. The old invite link doesn't work anymore.`);
              });
            }
          });
          item.append(remove);
        }
        return item;
      }),
    );
    pendingList.replaceChildren(
      ...Object.entries(current.invited).map(([uid, username]) => {
        const item = document.createElement("li");
        const label = document.createElement("span");
        label.className = "roommates__pending-name";
        label.textContent = username;
        const note = document.createElement("span");
        note.className = "hint";
        note.textContent = " invited";
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "secondary-button";
        cancel.textContent = "Cancel invite";
        cancel.addEventListener("click", () =>
          attempt(async () => {
            await services.cancelInvite(current, uid);
            setStatus(`Canceled ${username}'s invite.`);
          }),
        );
        item.append(label, note, cancel);
        return item;
      }),
    );
    spareWindows.replaceChildren(
      ...Array.from({ length: spareWindowCount(current) }, () => {
        const invite = document.createElement("button");
        invite.type = "button";
        invite.className = "group-home__invite";
        withIcon(invite, "plus", "Invite");
        invite.addEventListener("click", () => {
          const input = inviteForm.querySelector<HTMLInputElement>("input")!;
          input.focus({ preventScroll: true });
          input.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
        });
        return invite;
      }),
    );
  }

  async function acceptInvite(invite: GroupInvite): Promise<void> {
    if (group) {
      setStatus(`Leave “${group.name}” first. You can be in one group at a time.`, "error");
      return;
    }
    await attempt(async () => {
      const invited = await services.getGroup(invite.groupId);
      if (!invited) {
        await services.declineInvite(me!.uid, invite);
        setStatus(`“${invite.groupName}” doesn't exist anymore.`, "error");
        return;
      }
      await services.joinGroup(invited, me!);
      setStatus(`You joined “${invited.name}”.`);
    });
  }

  /** Reads an invite link from the address and looks up its group (once signed in). */
  async function readJoinLink(): Promise<void> {
    const link = joinLinkFromHash(location.hash);
    joinId = link?.groupId ?? null;
    joinGroup = "loading";
    brokenLink = !link && isInviteLink(location.hash);
    if (!link) {
      render();
      return;
    }
    if (!me) {
      setStatus("Sign in to join your roommates' group.");
      render();
      return;
    }
    const hash = location.hash;
    render(); // Nothing left over from a link opened before.
    try {
      const found = await services.openLink(link, me.uid);
      if (location.hash !== hash) {
        return; // Another link was opened meanwhile.
      }
      joinGroup = found;
      if (found && me && found.memberUids.includes(me.uid)) {
        closeJoin(); // Already in it.
        return;
      }
    } catch (error) {
      if (location.hash !== hash) {
        return;
      }
      if (!wasRefused(error)) {
        setStatus(`Couldn't open the invite link: ${friendlyError(error)}`, "error");
        return;
      }
      joinGroup = null;
    }
    render();
  }

  function closeJoin(): void {
    joinId = null;
    brokenLink = false;
    joinGroup = "loading";
    history.replaceState(null, "", "#roommates");
    render();
  }

  signInButton.addEventListener("click", () => options.askToSignIn("Sign in to plan with your roommates."));
  root.querySelector(".roommates__not-now")!.addEventListener("click", closeJoin);
  joinButton.addEventListener("click", () => {
    const target = joinGroup;
    if (!me || !target || target === "loading") {
      return;
    }
    void attempt(async () => {
      await services.joinGroup(target, me!);
      setStatus(`You joined “${target.name}”.`);
      closeJoin();
    });
  });

  groupNameInput.addEventListener("input", () => (namePreview.textContent = groupNameInput.value.trim() || "Your group"));

  createForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = createForm.querySelector<HTMLInputElement>("input")!;
    const problem = validateGroupName(input.value);
    if (problem) {
      setStatus(problem, "error");
      return;
    }
    const name = input.value.trim();
    void attempt(async () => {
      await services.createGroup(me!, name);
      input.value = "";
      setStatus(`Made “${name}”. Invite your roommates by username below.`);
    });
  });

  inviteForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = inviteForm.querySelector<HTMLInputElement>("input")!;
    if (!me || !group) {
      return;
    }
    const problem = inviteProblem(input.value, group, me.uid);
    if (problem) {
      setStatus(problem, "error");
      return;
    }
    const username = input.value.trim();
    const current = group;
    void attempt(async () => {
      const result = await services.sendInvite(current, me!, username);
      if (result === "no-such-user") {
        setStatus(`No one has the username “${username}”. Check the spelling.`, "error");
        return;
      }
      input.value = "";
      setStatus(`Invited ${username}. They'll see it on their Roommates tab.`);
    }, `Couldn't invite ${username}.`);
  });

  const copyButton = root.querySelector<HTMLButtonElement>(".roommates__copy")!;
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(linkInput.value);
      // The button itself says it worked: darker, "Copied" with a check, for a moment.
      clearTimeout(copiedTimer);
      copyButton.classList.add("is-copied");
      withIcon(copyButton, "check", "Copied");
      copiedTimer = setTimeout(() => {
        copyButton.classList.remove("is-copied");
        copyButton.textContent = "Copy link";
      }, COPIED_MS);
    } catch {
      linkInput.select();
      setStatus("Copy the selected link and send it to your roommates.");
    }
  });

  root.querySelector(".roommates__leave")!.addEventListener("click", () => {
    if (!me || !group) {
      return;
    }
    const current = group;
    const others = current.memberUids.filter((uid) => uid !== me!.uid);
    const handoff = current.ownerUid === me.uid && others.length > 0 ? " Someone else in it will become its owner." : "";
    if (!confirm(`Leave “${current.name}”?${handoff}`)) {
      return;
    }
    void attempt(async () => {
      await services.leaveGroup(current, me!.uid);
      setStatus(`You left “${current.name}”.`);
    });
  });

  window.addEventListener("hashchange", () => void readJoinLink());
  options.onScreenChange(renderShortlist);

  const access: ShortlistAccess = {
    state(buildingId) {
      if (!me || !group) {
        return null;
      }
      return shortlist.some((item) => item.buildingId === buildingId) ? "added" : "can-add";
    },
    async add(apartment) {
      if (me && group) {
        // Adding it back replaces the hidden one, so its Undo has nothing left to do.
        if (pendingRemoval?.buildingId === apartment.id) {
          takePendingRemoval();
        }
        await services.addToShortlist(group, me, apartment);
      }
    },
  };

  blockList.onChange(renderInvites);

  options.watchAccount((state) => {
    finishPendingRemoval();
    for (const stop of stopWatching) {
      stop();
    }
    stopWatching = [];
    group = null;
    groupLoaded = false;
    invites = [];
    const uid = options.currentUserId();
    me = state.status === "signed-in" && uid ? { uid, username: state.profile.username } : null;
    if (!me) {
      setStatus("Sign in to plan with your roommates.");
      void readJoinLink();
      return;
    }
    setStatus("");
    const onError = (error: unknown) => setStatus(listLoadError((error as { code?: string }).code, "roommate group"), "error");
    stopWatching = [
      services.watchMyGroup(
        me.uid,
        (latest) => {
          group = latest;
          groupLoaded = true;
          render();
        },
        onError,
      ),
      services.watchMyInvites(
        me.uid,
        (latest) => {
          invites = latest;
          render();
        },
        onError,
      ),
    ];
    void readJoinLink();
  });
  return access;
}

/** The apartments already celebrated in this browser, as "group id/building id"; none when storage is off or damaged. */
function loadCelebrated(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CELEBRATED_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : celebratedThisVisit;
  } catch {
    return celebratedThisVisit;
  }
}

function saveCelebrated(celebrated: string[]): void {
  celebratedThisVisit = celebrated;
  try {
    localStorage.setItem(CELEBRATED_KEY, JSON.stringify(celebrated));
  } catch {
    // Private browsing may block storage; it's still remembered until the page closes.
  }
}

/** Dark windows left to invite someone to: at least one until the group is full, filling out whole floors. */
function spareWindowCount(group: RoommateGroup): number {
  const taken = group.memberUids.length + Object.keys(group.invited).length;
  const windows = Math.max(FEWEST_WINDOWS, 2 * Math.ceil((taken + 1) / 2));
  return Math.max(0, Math.min(windows, MAX_GROUP_SIZE) - taken);
}

/** "Nitya", "Nitya and alex", "Nitya, alex, and sam". */
function listNames(names: string[]): string {
  if (names.length <= 2) {
    return names.join(" and ");
  }
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}
