import type { Browser, BrowserContext, BrowserContextOptions, Locator, Page } from "playwright";

/** How long to wait for something to show up before calling it broken. */
const PATIENCE_MS = 10_000;

/** Hosts that would mean the app is talking to a real Firebase project instead of the practice copy. */
const REAL_FIREBASE = /(^|\.)(firestore|identitytoolkit|securetoken|firebaseinstallations|firebasestorage)\.googleapis\.com$|\.firebaseapp\.com$|\.firebaseio\.com$/;

/** One made-up person using the app in their own browser, by clicking and typing like anyone would. */
export class Person {
  /** Anything that went wrong on the page itself: errors in its code, or calls to the real Firebase. */
  readonly problems: string[] = [];

  private constructor(
    readonly username: string,
    private readonly password: string,
    readonly context: BrowserContext,
    readonly page: Page,
  ) {}

  static async open(browser: Browser, appAddress: string, username: string, password: string, device: BrowserContextOptions): Promise<Person> {
    const context = await browser.newContext(device);
    const page = await context.newPage();
    const person = new Person(username, password, context, page);
    page.setDefaultTimeout(PATIENCE_MS);
    page.on("pageerror", (error) => person.problems.push(`Error on ${username}'s page: ${error.message}`));
    page.on("dialog", (dialog) => void dialog.accept());
    // Nothing leaves this computer: maps and photos aren't what's being tested, and the real accounts are off limits.
    await context.route(
      (url) => url.hostname !== "127.0.0.1",
      (route) => {
        const { hostname, pathname } = new URL(route.request().url());
        if (REAL_FIREBASE.test(hostname)) {
          person.problems.push(`${username}'s page tried to reach the real Firebase (${hostname}). It was blocked.`);
        }
        return pathname.startsWith("/styles/") ? route.fulfill({ json: { version: 8, sources: {}, layers: [] } }) : route.abort();
      },
    );
    await page.goto(appAddress);
    return person;
  }

  /** Waits for the element to be on screen with this text in it. */
  async sees(what: Locator, text?: string | RegExp): Promise<void> {
    await (text === undefined ? what : what.filter({ hasText: text })).first().waitFor({ state: "visible" });
  }

  async doesNotSee(what: Locator): Promise<void> {
    await what.first().waitFor({ state: "hidden" });
  }

  async goTo(screen: "home" | "apartments" | "classes" | "roommates" | "chat"): Promise<void> {
    await this.page.locator(`.app-nav [data-screen-tab="${screen}"]`).click();
  }

  tabBadge(screen: "roommates" | "chat"): Locator {
    return this.page.locator(`.app-nav [data-screen-tab="${screen}"] .tab-badge`);
  }

  /** The chat with exactly this name in the Chat list (previews can mention other people's names). */
  chatNamed(name: string): Locator {
    return this.page.locator(".chat__item").filter({ has: this.page.locator(".chat__item-name").getByText(name, { exact: true }) });
  }

  /** Fills in Create account and sends it, with any username. */
  async tryToSignUp(username: string): Promise<void> {
    if (!(await this.page.locator("#account-dialog").isVisible())) {
      await this.page.locator("#account-button").click();
    }
    await this.page.locator("#sign-up-tab").click();
    const form = this.page.locator("#sign-up-form");
    await form.locator('[name="name"]').fill(this.username);
    await form.locator('[name="username"]').fill(username);
    await form.locator('[name="email"]').fill(this.email);
    await form.locator('[name="password"]').fill(this.password);
    await form.locator('button[type="submit"]').click();
  }

  async signUp(): Promise<void> {
    await this.tryToSignUp(this.username);
    await this.isSignedIn();
  }

  async signIn(): Promise<void> {
    await this.page.locator("#account-button").click();
    const form = this.page.locator("#sign-in-form");
    await form.locator('[name="email"]').fill(this.email);
    await form.locator('[name="password"]').fill(this.password);
    await form.locator('button[type="submit"]').click();
    await this.isSignedIn();
  }

  /** Finds an apartment by typing its name in the search box, and opens it. */
  async openApartment(name: string): Promise<Locator> {
    await this.goTo("apartments");
    await this.page.locator("#apartment-search-input").fill(name);
    await this.page.locator('[role="option"]').filter({ hasText: name }).first().click();
    const panel = this.page.locator("#details-content");
    await this.sees(panel.locator("h3"), name);
    return panel;
  }

  /**
   * Asks the practice database for something directly with this person's sign-in, as a sneaky person
   * would, and says what it answered: 200 for yes, 403 for no.
   */
  async asksDatabaseFor(path: string): Promise<number> {
    return this.page.evaluate(async (documentPath) => {
      const configAddress = "/src/firebaseConfig.ts";
      const { auth } = (await import(/* @vite-ignore */ configAddress)) as { auth: { currentUser: { getIdToken(): Promise<string> } } };
      const token = await auth.currentUser.getIdToken();
      const address = `http://127.0.0.1:8080/v1/projects/demo-apartment-finder/databases/(default)/documents/${documentPath}`;
      return (await fetch(address, { headers: { Authorization: `Bearer ${token}` } })).status;
    }, path);
  }

  /** This person's account id, as the database knows them. */
  async accountId(): Promise<string> {
    return this.page.evaluate(async () => {
      const configAddress = "/src/firebaseConfig.ts";
      const { auth } = (await import(/* @vite-ignore */ configAddress)) as { auth: { currentUser: { uid: string } } };
      return auth.currentUser.uid;
    });
  }

  async sendMessage(text: string): Promise<void> {
    await this.page.locator("#chat-message").fill(text);
    await this.page.locator("#chat-message").press("Enter");
  }

  /** Unblocks the only person on the blocked list, in Settings. */
  async unblockInSettings(username: string): Promise<void> {
    await this.openSetting("blocked");
    await this.page.getByRole("button", { name: `Unblock ${username}` }).click();
    await this.doesNotSee(this.page.locator("#blocked-people"));
    await this.leaveSettings();
  }

  /** Opens Settings, then one of its parts. */
  async openSetting(part: "profile" | "password" | "blocked" | "sky" | "motion" | "map"): Promise<void> {
    if (!(await this.page.locator("#settings-section").isVisible())) {
      await this.page.locator("#settings-button").click();
    }
    await this.backToSettingsList();
    await this.page.locator(`[data-setting="${part}"]`).click();
    await this.sees(this.page.locator(`#settings-${part}`));
  }

  /** On a phone a part covers the list, so its arrow goes back to the list first. */
  private async backToSettingsList(): Promise<void> {
    const arrow = this.page.locator("#settings-to-list");
    if (await arrow.isVisible()) {
      await arrow.click();
      await this.doesNotSee(arrow);
    }
  }

  /** Goes back to the screen Settings was opened from. */
  async leaveSettings(): Promise<void> {
    await this.backToSettingsList();
    await this.page.locator("#settings-back").click();
    await this.doesNotSee(this.page.locator("#settings-section"));
  }

  private get email(): string {
    return `${this.username}@example.com`;
  }

  private async isSignedIn(): Promise<void> {
    await this.sees(this.page.locator("#profile-username"), this.username);
    await this.page.locator("#account-dialog [data-close]").click();
  }
}
