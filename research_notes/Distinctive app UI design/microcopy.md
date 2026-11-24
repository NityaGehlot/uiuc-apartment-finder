# UI microcopy: cutting text, labels versus instructions, and empty, loading, and error states (2025–2026)

Target: a UIUC student apartment-finder web app (map, filters, compare table, class commute times, roommates, chat). Researched 2026-11-23. Several cornerstone sources are older (NN/g 2008, 2019, 2021, 2023) but are still the guidance their publishers host and, where noted, have been reviewed recently.

## What do content design guides say about cutting words (sentence case, front-loading, one job per element, avoiding instructions when the UI can show it, removing "Click here to…")?

### Takeaway
The guides agree. Write fewer words, put the key word first, use sentence case with no end punctuation on titles and labels, start with a verb, and use plain common words. Every element should say what it does or where it goes, so generic "click here" and "learn more" links are out. People read only about a fifth of a page, so anything that isn't load-bearing is effectively invisible, and it still costs attention.

### Cited Findings
- Users read about 20% of the words on an average page. 28% is the ceiling even if they spend the whole visit reading. Half the text is read only on pages of 111 words or fewer (Nielsen, 2008, based on Weinreich et al.) — [NN/g: How Little Do Users Read?](https://www.nngroup.com/articles/how-little-do-users-read/)
- Microsoft (page updated 2026): "Shorter is always better." Example: "If you're ready to purchase Office 365 for your organization, contact your Microsoft account representative" becomes "Ready to buy? Contact us." — [Microsoft Style Guide: Top 10 tips](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice)
- Microsoft: "Lead with what's most important. Front-load keywords for scanning. Make customer choices and next steps obvious." — [Microsoft Style Guide](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice)
- Microsoft: "Give customers just enough information to make decisions confidently. Prune every excess word." — [Microsoft Style Guide](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice)
- Microsoft: default to sentence-style capitalization, never Title Case ("Join Us Online" becomes "Join us online"). No period or colon at the end of titles, headings, or UI titles. — [Microsoft Style Guide](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice)
- Microsoft: start most statements with a verb. Cut "you can" and weak openers like "there is" and "there are." Example: "You can access Office apps across your devices…" becomes "Store files online, access them from all your devices, and share them…" — [Microsoft Style Guide](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice)
- Microsoft, "Write like you speak": "Invalid ID" becomes "You need an ID that looks like this: someone@example.com." In other words, show the expected format instead of naming the fault. — [Microsoft Style Guide](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice)
- GOV.UK: split sentences over 25 words, and keep paragraphs to 5 sentences or fewer. Use short common words ("buy" not "purchase," "help" not "assist," "about" not "approximately"). Words ending in "-ion" and "-ment" make sentences longer. Use the words users themselves use. — [GOV.UK: Clear language](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/)
- GOV.UK: even highly literate users prefer plain English because they understand it faster. In one legal study, 80% preferred clearly written sentences, and the preference grew with complexity. — [GOV.UK: Clear language](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/)
- GOV.UK advises against negative contractions ("can't," "don't") because some users misread them. — [GOV.UK: Clear language](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/). This conflicts with [Microsoft](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice), which encourages contractions (its examples are positive ones like "it's" and "you're").
- GOV.UK-derived guidance recommends writing for a reading age of about 9, even for specialist audiences. — [Home Office design system: Readability](https://design.homeoffice.gov.uk/accessibility/written-content/readability). A secondary source traces the 25-word guidance to the Service Design Manual. — [Inside GOV.UK blog, 2014](https://insidegovuk.blog.gov.uk/2014/08/04/sentence-length-why-25-words-is-our-limit/)
- Mailchimp: links should describe the action or destination. Avoid "click here" and "learn more." Don't rely on layout cues like "in the sidebar," because the layout changes on mobile. — [Mailchimp: Writing for accessibility](https://styleguide.mailchimp.com/writing-for-accessibility/)
- Polaris (Shopify): use sentence case for buttons, headings, and card titles. Buttons lead with a strong verb, take no articles and no punctuation, and filler words like "View" or "Go" are often unnecessary. Use verb + noun to name the object ("Add product"), or a bare verb when the context is clear. — [Polaris grammar and mechanics](https://polaris.shopify.com/content/grammar-and-mechanics); [Polaris common actions](https://polaris.shopify.com/patterns/common-actions/best-practices); [Shopify app content guidelines](https://shopify.dev/docs/apps/design/content) (via search excerpts; pages now redirect to shopify.dev)
- Podmajersky's *Strategic Writing for UX* (O'Reilly, 2019) proposes a "voice chart." It records product principles, concepts to emphasize, vocabulary, verbosity preferences, grammar, and punctuation and capitalization rules, so writers decide copy by rule rather than by taste. — [O'Reilly: Strategic Writing for UX](https://www.oreilly.com/library/view/strategic-writing-for/9781492049388/); [summary of chart contents](https://sobrief-staging.onrender.com/books/strategic-writing-for-ux) (secondary)

### Inferences
- Rules for the app (synthesized from the sources above):
  1. Sentence case everywhere. No periods on labels, headings, buttons, or chips.
  2. Front-load the noun or number the user scans for: "7 min walk to Siebel," not "Walking time to your classes: about 7 minutes."
  3. One job per element. A heading names the thing, a button does the thing, and helper text exists only if the field would be misfilled without it.
  4. If the UI can show it (an icon, a pin color, a disabled state, a format example), don't also describe it in a sentence.
  5. Cut "Click here to," "You can," "Please," "Note:," "This section shows…," and "Simply…".
- Before/after examples for this app (illustrative, not from sources):
  - "Click here to add an apartment you are considering" becomes **Add apartment**
  - "This table compares the apartments you've saved side by side." (above the compare table) becomes *delete it*; the heading **Compare** is enough
  - "Use the filters below to narrow down the list of apartments by price, bedrooms, and distance." becomes *delete it*; the filter labels show this
  - "Walking time from this apartment to each of your classes (estimated using OpenStreetMap data)" becomes **Walk to class**, with the data source in a footnote or tooltip if it's kept at all
  - "Upload your class schedule (.ics file) so we can calculate commute times" becomes **Import schedule (.ics)**
- Pick one rule on contractions and apply it consistently. A casual student audience suits Microsoft's friendly contractions, but keep GOV.UK's warning in mind for "can't" in error text.

### Gaps
- I couldn't load Google Material 3's UX-writing pages (they rendered empty to the fetcher), so Material's guidance isn't quoted directly.
- I couldn't fetch the full Polaris pages because they redirect to shopify.dev. The Polaris rules above come from search excerpts, and one older exception (Save, Close, Cancel, and OK may be bare verbs) came from an old README.

## How should buttons, toggles, filter labels, table headers, and tooltips be worded? When is helper text justified?

### Takeaway
Buttons get one to three words, verb first, saying exactly what happens ("Save apartment," not "OK" or "Submit"). Labels are short nouns that stay visible. Placeholders never replace labels. Helper text is justified only when the user would otherwise get the input wrong (format, constraint, why we ask), and it must stay on screen rather than in a tooltip. Tooltips are for non-essential help on unlabeled icons. They must not repeat the label or hold information needed to finish a task.

### Cited Findings
- Atlassian: call-to-action labels use an imperative verb, one or two words ("Save," "Remove," "Create"). Avoid vague labels like "OK." Offer a dismiss or cancel when there's a choice. — [Atlassian: Error messages](https://atlassian.design/foundations/content/designing-messages/error-messages); [Atlassian: Empty state](https://atlassian.design/foundations/content/designing-messages/empty-state)
- Polaris: icon-only actions should have a tooltip worded as verb + noun. — [Polaris common actions](https://polaris.shopify.com/patterns/common-actions/best-practices) (via search excerpt)
- NN/g: put labels outside fields so essential information is always visible. Placeholder text is for supplementary information only, and not all screen readers read it. — [NN/g: Placeholders in form fields](https://www.nngroup.com/articles/form-design-placeholders/) (via search excerpt)
- W3C WAI: placeholder text doesn't replace a label and isn't broadly supported by assistive technology. — [W3C WAI: Form instructions](https://www.w3.org/WAI/tutorials/forms/instructions)
- Splunk: placeholders are acceptable only for non-critical content, such as an example value. Sprout Social: by default, inputs should have no placeholder. Helper text should be tied to its field with `aria-describedby`. — [Splunk: Field components](https://help.splunk.com/splunk-style-guide/ui-text-guidelines/field-components); [Sprout Seeds: Forms](https://seeds.sproutsocial.com/patterns/forms); [Calgary: Form accessibility](https://summit-prd-cdn.calgary.ca/components/forms-overview/form-accessibility.html) (via search excerpts)
- NN/g tooltips (2019): use them for unfamiliar fields or unlabeled icons. Don't use them for task-critical information (password rules), to repeat the label (Sprint's "Add new line" tooltip on an "Add new line" button), or when there's nothing genuinely helpful to say. Apply them consistently to every icon in a set, support keyboard focus as well as hover, and remember that touch devices have no hover. Core test: "If the information is necessary to complete a task, keep it on the screen." — [NN/g: Tooltip guidelines](https://www.nngroup.com/articles/tooltip-guidelines/)
- Mailchimp: label inputs clearly, mark required fields, and keep forms short. — [Mailchimp: Writing for accessibility](https://styleguide.mailchimp.com/writing-for-accessibility/)

### Inferences
- Before/after examples for this app (illustrative):
  - Button "Submit" becomes **Save apartment**. "OK" on a delete confirm becomes **Remove**. "Click to compare" becomes **Compare (3)**
  - Toggle "Show only apartments that allow pets" becomes **Pets allowed**. A toggle label names the condition when it's on. It isn't a sentence.
  - Filter "Maximum monthly rent per person in dollars" becomes **Max rent** with a "$/bed" unit inside the field. "Number of bedrooms" becomes **Beds**. "Walking distance to classes" becomes **Walk to class** with values like "≤10 min"
  - Table headers "Monthly Rent Per Bedroom" becomes **Rent/bed**. "Estimated Walking Time" becomes **Walk**. "Square Footage" becomes **Sq ft**. Put units in the header, not repeated in every cell ("Walk (min)" with cells "7," "12"), or in the cells, not both.
  - Tooltip on a map-pin color legend "This pin is light blue because…" becomes a visible key: **Under 10 min · 10–20 · 20+**
  - Justified helper text: under the .ics upload, "From Course Explorer or Google Calendar." Under the roommate username field, "Letters, numbers, and _ only." Unjustified helper text: "Enter your email address" under a field labeled Email.
- The app has a map and will run on phones, so treat hover tooltips as optional extras. Anything important needs a visible label (per the NN/g touch caveat).

### Gaps
- No source found gives a numeric character limit for table headers or filter chips. The "1–3 words" figure for headers is an inference by analogy with Atlassian's CTA rule.

## How should empty states, loading states, and error messages be written (what happened, what to do next, no apologies or vagueness)?

### Takeaway
Empty state: a short headline naming the state, one sentence on why it's empty or what to do, and one verb-led button. Never show "No results" while data is still loading. Loading: show nothing for waits under 1 second, a spinner for one module, a skeleton for a full page, and a progress bar with a time estimate for anything over 10 seconds. Errors: place them next to the cause and give the specific problem plus the fix in one or two sentences. Use plain words with no codes, no blame, no "invalid," and no "please," "sorry," or "oops" except for severe failures.

### Cited Findings
- NN/g empty states (2021): don't leave containers blank, because users can't tell loading from failure from no results. Don't show "No records" while still loading. Use empty states to teach in context (DataDog: "Star your favorites to list them here"), and give a direct path such as a Create button. A weak example says what to do but not how. — [NN/g: Designing empty states](https://www.nngroup.com/articles/empty-state-interface-design/)
- Atlassian empty state: the headline is a few words, sentence case, no end punctuation. The body is one or two short sentences explaining why it's empty and where to go next, without repeating the headline. The CTA is a one- or two-word imperative that matches the headline. Atlassian's bad example: "Oops! There are currently no items to display. Please try again later or contact your administrator for more information." Good: "No open reviews" / "Everything assigned to you is done. New requests will show up here." / "Browse projects." — [Atlassian: Empty state](https://atlassian.design/foundations/content/designing-messages/empty-state)
- Atlassian error messages: an optional title of three or four words that doesn't say what to do and isn't repeated in the body. The body is one or two sentences covering the reason, what to do, and what happens if they don't act. Don't invent a cause: if it's unknown, say something went wrong and give a next step. Put the most likely cause or simplest fix first and a backup in the second sentence. Avoid "please" and "sorry" ("sorry" makes an error seem more severe, and "please" makes a required step sound optional) except for severe, irreparable cases. Use "you" rather than "we." Avoid technical details. — [Atlassian: Error messages](https://atlassian.design/foundations/content/designing-messages/error-messages)
- Atlassian: an error reports a problem that already happened. A warning flags one that might happen. — [Atlassian: Error messages](https://atlassian.design/foundations/content/designing-messages/error-messages)
- NN/g error messages (2023): place the error near its source and use redundant indicators (text, icon, and color, never color alone). Match severity to the display (inline or toast for minor, modal only for blocking). Don't flag errors too early, so leaving a field empty isn't an error. Use plain language and hide codes. Be concise and specific, because "An error occurred" is useless. Offer a remedy. Don't blame the user or use words like "invalid," "illegal," or "incorrect," and skip humor. Preserve the user's input and suggest fixes. Apologies and novelty are reserved for rare catastrophic failures. — [NN/g: Error-message guidelines](https://www.nngroup.com/articles/error-message-guidelines/)
- Primer (GitHub): an empty area caused by failure should summarize the error, e.g. "Repositories could not be loaded due to a system error." — [Primer: Empty states](https://primer.style/design/ui-patterns/empty-states) (via search excerpt)
- NN/g skeleton screens (2023, reviewed September 2026): under 1 second, no indicator is needed. Spinners suit roughly 2–10 seconds and a single module. Skeletons suit full-page loads under 10 seconds. Over 10 seconds, use a progress bar with an explicit duration estimate. Avoid frame-only skeletons, which look broken. — [NN/g: Skeleton screens 101](https://www.nngroup.com/articles/skeleton-screens/)

### Inferences
- Before/after examples for this app (illustrative):
  - Empty saved list: "You haven't saved any apartments yet. To save an apartment, go to the map and click on a pin, then click the heart button in the popup." becomes **No saved apartments** / "Tap ♥ on any listing to compare it here." / [**Browse map**]
  - Empty search: "No results found for your search query. Please try different filters." becomes **No matches** / "Try a higher max rent or more walk time." / [**Clear filters**]
  - Empty compare: **Pick 2 to compare** / [**Go to saved**]
  - Empty chat: **No messages yet** / "Say hi to your roommate match."
  - Commute column before a schedule is imported: "N/A" or "—", with no explanation, becomes a single link in the column, **Import schedule**, instead of blank cells
  - Loading: "Loading apartments, please wait… this may take a few seconds while we fetch data from the server" becomes a skeleton of listing cards with no text. A slow route calculation shows "Finding walking routes…" plus a spinner on that column only.
  - Error: "Error: Firestore permission-denied (code 7)" becomes **Couldn't save. Check your connection and try again.** [**Retry**]
  - Error: "Invalid username" becomes "Usernames can use letters, numbers, and _." or "That username is taken. Try **nitya_g2**."
  - Error: "Oops! Something went wrong 😢 Sorry about that!" becomes "Prices didn't load. Showing last saved prices from Oct 30."
- The compare table and the map each have all four states (loading, empty, populated, error), and each needs its own copy. Leaving one blank is the most common leftover.

### Gaps
- None of the sources found give word-level copy for loading text. NN/g's skeleton article explicitly gives none. The "verb + -ing + object…" pattern ("Finding routes…") is common practice but uncited here.

## How do real estate and map apps (Zillow, Redfin, Airbnb, Google Maps) keep listing cards and filter panels terse (e.g. "$1,200/bed · 2 bd · 7 min walk")?

### Takeaway
I found little authoritative, citable documentation of these apps' card microcopy. The citable facts are Airbnb's 2025 move to show the total price up front, and Zillow's 2023 redesign aimed at making key facts easier to find. The shorthand style ("2 bd / 3 ba") is widespread in the industry. One designer's case study recommends hiding a missing value instead of showing "N/A."

### Cited Findings
- Airbnb (April 2025) made total-price display (all fees before taxes) the global default. Before that, many guests first saw the base nightly rate, and a toggle switched to the total. The change was linked to FTC junk-fee rules effective May 12, 2025. — [Airbnb Newsroom](https://news.airbnb.com/total-price-display-is-now-standard-globally); [Skift, 2025-04-21](https://skift.com/2025/04/21/airbnb-makes-total-price-display-standard-on-listings-worldwide/)
- Zillow's 2023 property-page redesign (its biggest in 5 years) used a wider, single-scroll format to make key facts like square footage, lot size, and home type easier to find. — [Zillow press release, 2023-10-23](https://zillow.mediaroom.com/2023-10-23-Zillow-unveils-a-new-look-for-property-pages,-their-biggest-redesign-in-5-years)
- Real estate shorthand "2 BD/3 BA" is conventional (noted in an agent-advice blog). — [dotloop blog](https://www.dotloop.com/blog/writing-great-real-estate-listings/)
- A listing-card case study says a card should convey price, location, and key specs at a glance without overloading, and hides a missing square-footage value rather than showing "N/A." This is one designer's portfolio, not a standard. — [Contra case study](https://contra.com/p/l3WQWYZU-real-estate-web-design-and-development)

### Inferences
- The researcher observed (not sourced) that Zillow, Redfin, Apartments.com, and Google Maps all use a price-first line followed by middot- or bar-separated specs with abbreviated units ("bd," "ba," "sqft," "min"). The pattern for this app:
  - Line 1, the scan target, bold: **$1,150/bed**
  - Line 2: **2 bd · 2 ba · 0.4 mi**
  - Line 3, the app's unique value: **7 min walk to class** (or "🚶 7 min · 🚌 12 min")
  - Line 4, muted: address or building name
- Before/after: "Monthly Rent: $1,150 per bedroom per month (utilities not included) | Bedrooms: 2 | Bathrooms: 2 | Distance from Main Quad: 0.4 miles" becomes "$1,150/bed · 2 bd · 2 ba · 0.4 mi", with utilities shown as a small "+ utilities" tag only when relevant.
- Following Airbnb's direction, the per-person price should be the honest one students compare on. If fees exist, the card price should include them or say so in two words ("+ fees").
- Filter panel: label chips with the value, not the field name, once set ("≤ $1,200," "2+ bd," "≤ 10 min"). Use a single **Clear all**, and **Show 24 places** as the apply button so the count gives feedback.

### Gaps
- I found no official Zillow, Redfin, Airbnb, or Google Maps content-design guidelines for cards or filters. The pattern descriptions above are the researcher's observations and are marked as inferences. A live teardown with screenshots would firm this up.
- Google Maps's own wording conventions for travel time ("7 min," "12 min walk") weren't sourced.

## How to audit an existing app for development leftovers, redundant labels, and explanation paragraphs?

### Takeaway
No source offers a ready-made "microcopy audit" checklist. However, the rules above become a mechanical pass: list every string, then delete or shorten anything that repeats a label, explains what the UI already shows, exceeds the length budgets, uses banned words, or exposes internals (codes, data sources, debug notes).

### Cited Findings
- Microsoft: give just enough information to decide, and "prune every excess word." — [Microsoft Style Guide](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice)
- Atlassian length budgets: title of three or four words, body of one or two sentences, CTA of one or two words. Don't repeat the title in the body. — [Atlassian: Error messages](https://atlassian.design/foundations/content/designing-messages/error-messages); [Atlassian: Empty state](https://atlassian.design/foundations/content/designing-messages/empty-state)
- NN/g: tooltips that repeat the label, or appear on only some icons, are errors. — [NN/g: Tooltip guidelines](https://www.nngroup.com/articles/tooltip-guidelines/)
- NN/g: hide error codes and jargon. — [NN/g: Error-message guidelines](https://www.nngroup.com/articles/error-message-guidelines/)
- GOV.UK: sentences of at most 25 words and paragraphs of at most 5 sentences. Prefer plain words. — [GOV.UK: Clear language](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/)
- Podmajersky's voice chart (vocabulary, verbosity, capitalization rules) gives an objective standard to audit against, instead of taste. — [O'Reilly: Strategic Writing for UX](https://www.oreilly.com/library/view/strategic-writing-for/9781492049388/)

### Inferences
- Suggested audit procedure for this codebase (TypeScript plus HTML):
  1. **Extract every user-facing string.** Grep `src/` for `textContent`, `innerHTML`, `placeholder=`, `title=`, `aria-label`, `alert(`, `confirm(`, and template literals inside render functions. Put them in one list grouped by screen.
  2. **Flag development leftovers.** Look for "TODO," "test," "debug," "lorem," "(beta)," "(WIP)," "N/A," "undefined," "null," "NaN," raw error objects or codes, file or field names ("listings.json," "Firecrawl," "Firestore"), data-source notes, and coordinates. Delete them, or move data-source credits to an About or footnote.
  3. **Flag explanation paragraphs.** Any text block over about 15 words above or below a control is a candidate. Ask whether the control or its label already shows this. If yes, delete it. If no, can a better label do the job? Keep it only if a first-time user would misuse the control without it.
  4. **Flag redundancy.** A heading repeated as a body sentence, a tooltip equal to its button text, a unit repeated in both the header and every cell, or "Compare" appearing three times on one screen.
  5. **Apply the mechanical rules.** Use sentence case, no periods on labels, verb-first buttons, and no "click here," "please," "sorry," "oops," "simply," "you can," or "invalid."
  6. **Check all four states per screen** (loading, empty, populated, error) for the map, search list, saved, compare, roommates, and chat. Write copy for each using the budgets above.
  7. **Check that it's consistent.** Pick one term per concept and use it everywhere: "saved" or "favorites," "walk" or "commute," "bed" or "bedroom," "roommate" or "match."
  8. **Test it.** Ask a classmate to use a screen without explanation and note every place they hesitate. Hesitation marks where a label is wrong. The fix is a better label, not more text.
- A grep-based lint (a small test asserting that no rendered string contains "TODO," "undefined," "NaN," "Click here," or "Please") would fit the project's test-first standing correction and stop leftovers from coming back.

### Gaps
- I found no published, authoritative "UX copy audit checklist" from NN/g, GOV.UK, or the design systems. The procedure above is synthesized from their rules.
- I didn't find a source for Kinneret Yifrah's *Microcopy: The Complete Guide* within the tool budget.
