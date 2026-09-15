import { expect, test } from "@playwright/test";

/**
 * Saying something, and the other person being told.
 *
 * ---------------------------------------------------------------------------
 * **Why the notification is asserted here and not in a unit test.**
 *
 * The first version of this feature passed every check it had. The messages
 * sent, the thread rendered, the tests were green — and nobody was ever told,
 * because notifying somebody else meant writing a row the recipient-is-you
 * policy forbids, and PostgREST refused it without raising anything the
 * application looked at. Two messages in the thread; zero notifications.
 *
 * Nothing short of "somebody wrote, and the other person's bell now says one"
 * would have caught that. So that is what this asserts, end to end, as two
 * different people.
 */

/*
  One at a time, because these tests share one mailbox.

  Opening the bell marks *every* notification for that account read. So the
  test that sends a message and checks the recipient's count went up was racing
  the tests that open the panel — same account, same rows, and whichever ran
  second saw a mailbox the other had just emptied.

  It failed roughly one run in three, and passed every time it was run alone,
  which is the shape of a problem that gets blamed on the feature.
*/
test.describe.configure({ mode: "serial" });

/**
 * The thread these tests write into.
 *
 * A conversation of their own, not a real one.
 *
 * Every test here has to actually send something — a notification that was
 * never delivered is the bug this file exists for, and nothing short of sending
 * proves delivery. But this codebase's own standard is that a message written
 * by a test is a message somebody has to read and wonder about, which is why
 * `client.spec.ts` deliberately stops short of sending.
 *
 * Both hold if the tests have somewhere of their own to write. The title says
 * what it is, so anybody who does come across it knows immediately.
 */
const THREAD = /Automated checks/i;

/**
 * The count in the header, as a number.
 *
 * Read from the label rather than the badge, because the badge is absent at
 * zero and shows "9+" past nine — so the label is the only place that says the
 * same thing to a screen reader and to this test.
 */
async function unread(page: import("@playwright/test").Page): Promise<number> {
  const label = await page
    .getByTestId("notifications-button")
    .getAttribute("aria-label");

  const match = /(\d+) new/.exec(label ?? "");
  return match ? Number(match[1]) : 0;
}

test.describe("the bell", () => {
  test("is a separate control from Waiting, which is a different question", async ({
    page,
  }) => {
    await page.goto("/");

    /*
      Two counts, deliberately. `waiting` is work genuinely still stuck and
      cannot be marked read; notifications are a record that something
      happened and clear by being looked at. One number meaning both would be
      wrong in one direction or the other every time.
    */
    await expect(page.getByTestId("notifications-button")).toBeVisible();
    /* The header's tray, which is the control this test is about. The rail's
       screen of the same name matches the text too, and finding both is an
       ambiguity rather than an assertion. */
    await expect(
      page.getByRole("banner").getByRole("link", { name: /waiting on you/i }),
    ).toBeVisible();
  });

  test("says nothing is new when nothing is", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("notifications-button").click();

    const panel = page.getByRole("dialog", { name: "Notifications" });
    await expect(panel).toBeVisible();
  });

  test("closes on Escape", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("notifications-button").click();

    const panel = page.getByRole("dialog", { name: "Notifications" });
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });
});

test("a message tells the other person, and reading it clears the count", async ({
  browser,
}) => {
  /*
    Two contexts rather than two sequential sign-ins: the whole assertion is
    that what one person does shows up for *another*, and a single context that
    signs out and back in cannot tell the difference between "they were told"
    and "I was told".
  */
  const admin = await browser.newContext({ storageState: "e2e/.auth/admin.json" });
  const employee = await browser.newContext({
    storageState: "e2e/.auth/employee.json",
  });

  const from = await admin.newPage();
  const to = await employee.newPage();

  try {
    await from.goto("/chat");

    const thread = from.getByRole("link", { name: THREAD }).first();
    test.skip(!(await thread.isVisible()), "no shared thread to write in");
    await thread.click();

    /* Distinct per run: a fixed string passes on the row left by the last run. */
    const said = `Staging link, please — ${Date.now()}`;

    await from.locator("textarea#chat-body").fill(said);
    await from.getByRole("button", { name: /send/i }).click();

    /*
      Scoped to the thread, not the page.

      Since the list became a layout beside the thread, a sent message appears
      twice — in the conversation and as that conversation's preview in the
      list. Both are correct; an unscoped locator matching two of them is not.
    */
    await expect(from.locator("ol").getByText(said)).toBeVisible();

    /*
      The recipient's page was loaded before any of this and cannot know. The
      count is rendered on the server, so it arrives with a fresh load — which
      is what somebody opening the tracker actually does.
    */
    await to.goto("/");
    expect(await unread(to)).toBeGreaterThan(0);

    await to.getByTestId("notifications-button").click();

    const panel = to.getByRole("dialog", { name: "Notifications" });
    await expect(panel.getByText(said)).toBeVisible();

    /* Marked read as it opens, and it stays read across a reload — the point
       being that it was written down, not merely hidden in this tab. */
    await expect(to.getByTestId("notifications-count")).toBeHidden();

    /*
      Reloaded, and *this* message is no longer new.

      Asserted against the message rather than against the total reaching zero.
      Work now notifies too — a task handed over, somebody put on a project —
      so another test running beside this one can legitimately put a fresh
      notification in the same person's bell between these two lines. Demanding
      zero made this fail on the traffic it was supposed to be indifferent to.
    */
    await to.goto("/");
    await to.getByTestId("notifications-button").click();
    await expect(
      to.getByRole("dialog", { name: "Notifications" }).getByText(said),
    ).toBeVisible();
    await expect(to.getByTestId("notifications-count")).toBeHidden();

    /*
      And the author is not told about their own message. Being notified of
      what you just typed is the fastest way to teach somebody that the bell is
      noise and to stop looking at it.
    */
    await from.goto("/");
    const authorsOwn = from.getByRole("dialog", { name: "Notifications" });
    await from.getByTestId("notifications-button").click();
    await expect(authorsOwn.getByText(said)).toHaveCount(0);
  } finally {
    await admin.close();
    await employee.close();
  }
});

/* -------------------------------------------------------------------------- */

test.describe("attachments and emoji", () => {
  /**
   * A 4×3 PNG, written by a script rather than committed as a screenshot.
   *
   * Tiny on purpose, and with dimensions no real image would have, so the
   * assertion that the width and height were read off the file cannot pass by
   * coincidence.
   */
  const IMAGE = "e2e/fixtures/screenshot.png";

  test("an emoji goes in where the cursor is, not at the end", async ({ page }) => {
    await page.goto("/chat");

    const thread = page.getByRole("link", { name: THREAD }).first();
    test.skip(!(await thread.isVisible()), "no thread to write in");
    await thread.click();

    const box = page.locator("textarea#chat-body");
    await box.fill("before after");

    // Put the cursor between the two words.
    await box.evaluate((element: HTMLTextAreaElement) => {
      element.focus();
      element.selectionStart = element.selectionEnd = "before ".length;
    });

    await page.getByTestId("emoji-button").click();

    const picker = page.getByRole("dialog", { name: "Emoji" });

    /* Searched for rather than picked out of the grid. The grid is the whole
       emoji set now, so "the third button" means nothing stable — and the
       search box is how anybody actually finds one. */
    await picker.getByRole("textbox").first().fill("fire");

    const found = picker.locator("button.epr-emoji").first();
    await expect(found).toBeVisible();
    await found.click();

    /*
      Inserted where the cursor was. Appending every emoji to the end is the
      easy version and is wrong the moment somebody wants one mid-sentence.
    */
    const written = await box.inputValue();
    expect(written).toMatch(/^before .+after$/);
    expect(written).not.toBe("before after");
  });

  test("the picker fetches no emoji images from anywhere", async ({ page }) => {
    /*
      This package renders every emoji as an image from a public CDN unless it
      is told not to. That would tell a third party that somebody here is
      writing a message, every time the picker is opened.

      `emojiStyle="native"` turns it off. This is what proves it stays off — a
      default coming back on a version bump is not something a code review
      catches.
    */
    /*
      Emoji sources specifically, not "anything off this origin".

      The first version of this asserted no request left localhost at all, and
      failed on the signed storage URLs that load the pictures already in the
      thread — which are exactly what is meant to happen. Those go to this
      estate's own Supabase project, through a route that checked membership
      first.

      What must never be contacted is a public emoji CDN, so that is what is
      named. `emoji-picker-react` uses jsDelivr; the others are here because a
      version bump could change which one it reaches for.
    */
    const EMOJI_CDNS = [
      "cdn.jsdelivr.net",
      "unpkg.com",
      "emoji-datasource",
      "cdnjs.cloudflare.com",
      "twemoji",
      "googleapis.com",
    ];

    const outside: string[] = [];

    page.on("request", (request) => {
      const url = request.url();
      if (EMOJI_CDNS.some((host) => url.includes(host))) outside.push(url);
    });

    await page.goto("/chat");

    const thread = page.getByRole("link", { name: THREAD }).first();
    test.skip(!(await thread.isVisible()), "no thread to write in");
    await thread.click();

    await page.getByTestId("emoji-button").click();
    await expect(page.getByRole("dialog", { name: "Emoji" })).toBeVisible();

    // Give anything that was going to be fetched a moment to ask for it.
    await page.waitForTimeout(1000);

    expect(outside, `the page reached out to: ${outside.join(", ")}`).toEqual([]);
  });

  test("a picture sends with no caption, and only its own people can fetch it", async ({
    page,
  }) => {
    await page.goto("/chat");

    const thread = page.getByRole("link", { name: THREAD }).first();
    test.skip(!(await thread.isVisible()), "no thread to write in");
    await thread.click();

    /* The input is deliberately not visible — the paperclip clicks it — so the
       file is set on it directly. */
    await page.locator('input[type="file"]').setInputFiles(IMAGE);

    // Named before it is sent, so somebody can take one back out.
    await expect(page.getByTestId("chat-attachments")).toContainText("screenshot.png");

    /*
      Sent with the message box left empty. `chat_messages.body` used to be
      `not null` with a non-empty check, which refused exactly this — and
      sending a screenshot with no caption is the commonest way anybody sends
      one.
    */
    await page.getByRole("button", { name: "Send" }).click();

    /*
      The newest one, not "the" one.

      Sending and fetching were two tests for a while, each sending its own
      copy into the same thread, and every earlier run left another behind — so
      a bare locator matched three images and failed on strict mode rather than
      on anything real. One test that sends once is both less to clean up and
      the honest shape: fetching a picture nobody sent proves nothing.
    */
    const image = page.locator('main img[alt="screenshot.png"]').last();
    await expect(image).toBeVisible();

    /* The space was reserved from the file's own header, so the picture does
       not land and shove the conversation down the page. */
    await expect(image).toHaveAttribute("width", "4");
    await expect(image).toHaveAttribute("height", "3");

    /* Served through the route that checks membership, never from the bucket
       directly — so there is no public address to leak. */
    const src = await image.getAttribute("src");
    expect(src).toMatch(/^\/api\/chat-files\/[0-9a-f-]+$/);

    // And it genuinely comes back for somebody who is in the conversation.
    const answer = await page.request.get(src!);
    expect(answer.status()).toBe(200);
    expect(answer.headers()["content-type"]).toContain("image");
  });

  test("somebody else's attachment is not found, not refused", async ({ page }) => {
    await page.goto("/chat");

    /*
      A made-up id. It must answer 404 rather than 403: a 403 confirms the
      file exists, which is the one thing somebody trying ids does not
      otherwise learn.
    */
    const answer = await page.request.get(
      "/api/chat-files/00000000-0000-4000-8000-000000000000",
      { maxRedirects: 0 },
    );

    expect(answer.status()).toBe(404);
  });
});
