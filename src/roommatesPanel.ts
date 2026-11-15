import { friendlyError, listLoadError } from "./accounts.ts";
import type { AccountState } from "./accountService.ts";
import {
  type GroupInvite,
  groupIdFromHash,
  inviteLink,
  isInviteLink,
  inviteProblem,
  type Me,
  type RoommateGroup,
  type RoommatesServices,
  sortedMembers,
  validateGroupName,
} from "./roommates.ts";

export interface RoommatesPanelOptions {
  services: RoommatesServices;
  watchAccount: (onChange: (state: AccountState) => void) => void;
  currentUserId: () => string | null;
  askToSignIn: (reason: string) => void;
  /** The app's address without any #, for invite links. */
  pageAddress: () => string;
}

/**
 * The Roommates tab's group: make one, invite roommates by username or with a link, accept or decline
 * invites (counted on the tab), join from a link, and leave or (as its owner) remove someone.
 */
export function setUpRoommatesPanel(root: HTMLElement, options: RoommatesPanelOptions): void {
  const { services } = options;
  root.innerHTML = `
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
      <label>Group name <input name="groupName" maxlength="40" autocomplete="off" placeholder="e.g. Fall 2027 apartment" /></label>
      <button type="submit">Make group</button>
      <p class="hint">Make a group, then invite your roommates by username or with a link.</p>
    </form>
    <div class="roommates__group" hidden>
      <h3 class="roommates__name"></h3>
      <ul class="roommates__members" aria-label="Members"></ul>
      <form class="roommates__invite" novalidate>
        <label>Invite a roommate by username <input name="username" maxlength="20" autocomplete="off" placeholder="e.g. alex_k" /></label>
        <button type="submit">Invite</button>
      </form>
      <ul class="roommates__pending" aria-label="Invited, not joined yet"></ul>
      <div class="roommates__link">
        <label>Or send this invite link <input readonly /></label>
        <button type="button" class="secondary-button roommates__copy">Copy link</button>
      </div>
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
  let stopWatching: (() => void)[] = [];

  const setStatus = (message: string, kind: "info" | "error" = "info") => {
    status.textContent = message;
    status.dataset.kind = kind;
  };

  /** Runs a database change, showing what went wrong if it fails. */
  async function attempt(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      setStatus(`That didn't work: ${friendlyError(error)}`, "error");
    }
  }

  function render(): void {
    signInButton.hidden = me !== null;
    renderJoin();
    renderInvites();
    createForm.hidden = !me || !groupLoaded || group !== null;
    groupBox.hidden = !me || !group;
    if (me && group) {
      renderGroup(me, group);
    }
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
      joinText.textContent = "This invite link doesn't work anymore. The group may have been deleted.";
    } else if (group && group.id !== joinGroup.id) {
      joinText.textContent = `You're in “${group.name}”. Leave it first to join “${joinGroup.name}”.`;
    } else {
      joinText.textContent = `Join “${joinGroup.name}”? ${listNames(sortedMembers(joinGroup).map((member) => member.username))} ${joinGroup.memberUids.length === 1 ? "is" : "are"} in it.`;
      joinButton.hidden = false;
    }
  }

  function renderInvites(): void {
    if (badge) {
      badge.hidden = invites.length === 0;
      badge.textContent = String(invites.length);
    }
    invitesList.replaceChildren(
      ...(me ? invites : []).map((invite) => {
        const card = document.createElement("li");
        card.className = "roommates__invite-card";
        const message = document.createElement("p");
        message.className = "roommates__invite-text";
        message.textContent = `${invite.fromUsername} invited you to “${invite.groupName}”`;
        const accept = document.createElement("button");
        accept.type = "button";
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
        buttons.append(accept, decline);
        card.append(message, buttons);
        return card;
      }),
    );
  }

  function renderGroup(self: Me, current: RoommateGroup): void {
    groupName.textContent = current.name;
    const iAmOwner = current.ownerUid === self.uid;
    membersList.replaceChildren(
      ...sortedMembers(current).map((member) => {
        const item = document.createElement("li");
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
            if (confirm(`Remove ${member.username} from “${current.name}”?`)) {
              void attempt(async () => {
                await services.leaveGroup(current, member.uid);
                setStatus(`Removed ${member.username} from the group.`);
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
    linkInput.value = inviteLink(options.pageAddress(), current.id);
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
    joinId = groupIdFromHash(location.hash);
    joinGroup = "loading";
    brokenLink = !joinId && isInviteLink(location.hash);
    if (!joinId) {
      render();
      return;
    }
    if (!me) {
      setStatus("Sign in to join your roommates' group.");
      render();
      return;
    }
    const id = joinId;
    try {
      const found = await services.getGroup(id);
      if (joinId !== id) {
        return; // Another link was opened meanwhile.
      }
      joinGroup = found;
      if (found && me && found.memberUids.includes(me.uid)) {
        closeJoin(); // Already in it.
        return;
      }
    } catch {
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

  signInButton.addEventListener("click", () => options.askToSignIn("Sign in to make a roommate group and vote on apartments together."));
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
    });
  });

  root.querySelector(".roommates__copy")!.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(linkInput.value);
      setStatus("Copied the invite link. Send it to your roommates.");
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

  options.watchAccount((state) => {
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
      setStatus("Sign in to make a group with your roommates and vote on apartments together.");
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
}

/** "Nitya", "Nitya and alex", "Nitya, alex, and sam". */
function listNames(names: string[]): string {
  if (names.length <= 2) {
    return names.join(" and ");
  }
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}
