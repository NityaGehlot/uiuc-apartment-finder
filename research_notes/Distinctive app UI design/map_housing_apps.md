# Map-centric and housing app UI patterns (Zillow, Redfin, Apartments.com, Airbnb, Google Maps, Citymapper, Transit)

Scope: patterns a UIUC student apartment-finder web app (map of ~500 buildings, filters, compare table, class-schedule commute times by walk/bike/drive/MTD bus, roommate groups and chat) can borrow. Researched 2026-11-23. Several primary pages (zillow.com/news, androidauthority.com) returned 403 to automated fetch, so some findings rest on search-result snippets; those are flagged.

## Map + list layouts (split view vs. bottom sheet, price pins, clustering, selected-pin cards, sync, mobile vs. desktop)

### Takeaway
On desktop, put a split view first: the list and an interactive map side by side, with the list redrawing as the map moves, and filters in a horizontal bar so neither panel gets squeezed. Show pins in two tiers: full price "pill" pins for the most relevant listings and small unlabeled dots for the rest. On mobile, NN/g says to default to the list with an easy-to-find map toggle, because small pins are hard to tap.

### Cited Findings
- Baymard recommends a "Split View" with listings and an interactive map side by side on the page, not an overlay. Zooming the map should narrow the listings, and users should be able to see the list update as they move the map. — [Baymard, accommodations split view](https://baymard.com/blog/accommodations-split-view)
- In Baymard's testing, 95% of users engaged with the map in Hilton's default Split View. On sites that defaulted to a list view with no map (70% of OTA and large hotel sites), 65% of users never used a map. — [Baymard](https://baymard.com/blog/accommodations-split-view)
- Failure modes Baymard observed: Expedia's list ignored the user's map zoom, and 75% of users who zoomed and went back to the list saw unfiltered results. IHG's browser Back reset the whole search. Booking.com squeezed filters and listings into two narrow columns beside the map, leaving "insufficient space" for listing details. — [Baymard](https://baymard.com/blog/accommodations-split-view)
- Horizontal filter and sort bars (Plum Guide) left most of the screen to the map and list, and users preferred them to a vertical sidebar. — [Baymard](https://baymard.com/blog/accommodations-split-view)
- Airbnb uses two pin tiers. "Regular oval pins" show the price and go to the listings most likely to be booked. "Mini-pins" are smaller ovals with no price and get about 8x fewer clicks. On desktop, an 18-result grid on the left needs a pin on the right for every result, so the tiering steers attention without removing pins. — [Airbnb Tech Blog, Improving Search Ranking for Maps](https://airbnb.tech/?p=683); [arXiv 2407.00091](https://arxiv.org/abs/2407.00091)
- Airbnb release notes (2021) list map auto-refresh as you pan, "sticky" pins that no longer flicker while panning or zooming, map icons for attractions, and a fullscreen map option on desktop. — [Airbnb 2021 release](https://airbnb.com/2021)
- On Zillow's iOS and Android map, Showcase (premium) listings show a large hero image directly on the map, while other listings appear as a "price dot". Zillow also added "enhanced visuals on search maps" for apartment buildings with richer listings. (From search snippets; the pages returned 403 to fetch.) — [Zillow Showcase spring update](https://www.zillow.com/news/zillow-showcase-spring-update-new-agent-features/); [Zillow, rental search has evolved](https://www.zillowgroup.com/news/rental-search-has-evolved)
- NN/g, on mobile: offering a map toggle is good practice, but the list should be the default view. In testing, users had trouble scrolling past an embedded map, and small pins on touchscreens often fail, so users give up on the map. NN/g suggests a link that collapses the map. — [NN/g, mobile maps and locations](https://www.nngroup.com/articles/mobile-maps-locations/)
- Baymard found the opposite risk too: when the list is the default, users often never find the "Map View" link, so the toggle has to be clearly labeled. (From a search snippet.) — [Baymard map listing example](https://baymard.com/ecommerce-design-examples/map-listings/10418-Hyatt)

### Inferences
- For about 500 buildings on desktop, split the view roughly 40/60 between list and map. Show the visible-in-map list with a count ("42 buildings in this area"), and make it update on pan and zoom, or offer a "Search this area" control.
- Use price pills (for example "$850") for buildings that match the filters, and plain dots for non-matches or buildings with no price, to mirror Airbnb's tiers. Non-matches could be greyed out rather than hidden, so the map keeps its shape.
- Keep pins from flickering (Airbnb's "sticky pins"). Keep the selected pin raised and styled differently, such as an inverted color, and make hovering a list card highlight its pin and the reverse. The hover sync is a widely seen pattern, but I found no source that documents it, so it is inference here.
- On mobile, put a list/map toggle in a fixed spot, or use a bottom sheet over the map. Use large tap targets, and show a compact card when a pin is selected.
- Save the map position and filters in the URL or state, so Back doesn't reset the search (the IHG failure).

### Gaps
- I found no primary source on how Zillow, Redfin or Airbnb do clustering at low zoom, or on their mobile bottom-sheet behavior. Both are widely seen in the apps but are undocumented in the sources I could reach.
- The Zillow news pages returned 403, so I could not read the details of the rental map visuals.
- I found no NN/g article specifically about desktop split map/list views. The NN/g citation covers mobile location search.

## Filters (chip bars vs. side panels, how many up front, match counts, clearing)

### Takeaway
Use a horizontal filter bar of a few key filters (price, beds, and so on) plus an "All filters" or "More" panel. Show the filters in force as removable chips with an "x" and a "Clear all", and show result counts.

### Cited Findings
- A horizontal filter and sort bar keeps the map and list large. Users preferred Plum Guide's horizontal bars over a vertical sidebar. — [Baymard](https://baymard.com/blog/accommodations-split-view)
- Baymard: show an "applied filters" overview above the list, above the sidebar, or below a horizontal toolbar. Let users remove each one with an "x", and offer "Clear all" next to them. Users liked removing filters by clicking them in the overview. 28% of benchmarked sites show no such overview. — [Baymard, how to design applied filters](https://baymard.com/research-articles/how-to-design-applied-filters)
- On mobile, show applied filters as a horizontally scrolling row with the last item cut off or faded to hint at more. Don't show only a count ("4 Filters Applied") without the filters themselves. — [Baymard](https://baymard.com/research-articles/how-to-design-applied-filters)
- Include the filter type ("Beds: 2") when the value alone is ambiguous, in smaller secondary styling. — [Baymard](https://baymard.com/research-articles/how-to-design-applied-filters)
- Baymard lists "show result counts next to each filter option" as a best practice. Filter state should survive back navigation. Sites should allow multiple selections within one filter group (14–15% of sites don't). — [Baymard filter UI best practices](https://baymard.com/learn/ecommerce-filter-ui); [Baymard multi-select](https://baymard.com/research-articles/allow-applying-of-multiple-filter-values)
- Commute filters are an established housing-app filter. Zillow has a commute time filter, Realtor.com's iOS app filters by commute with rush-hour and off-peak options, and Apartments.com advertises a "Plan Your Commute" tool plus drawing a custom search area on the map. — [Zillow commute time filter](https://www.zillowgroup.com/news/zillows-commute-time-filter); [Inman on Realtor.com](https://www.inman.com/2019/07/01/realtor-coms-ios-app-will-allow-users-to-filter-by-commute); [Apartments.com App Store listing](https://apps.apple.com/us/app/-/id319836632)
- A vendor case study says CoStar's portals, Apartments.com's parent company, let renters enter a location, travel mode and maximum commute time, then see the reachable area on an isochrone map. This is vendor-authored, so treat it with caution. — [TravelTime case study](https://traveltime.com/case-study/costar-property-portals)

### Inferences
- Up front, show about 4–5 pills: Price, Beds, "Walk to classes ≤ X min", Pets or Furnished, and More. Put everything else in a panel. An open pill should show its current value ("$600–900"), not only a label.
- A distinctive filter for this app would be "Max walk to my classes" based on the student's own schedule. It is the student version of Zillow's and Realtor.com's commute filter.
- Show a live count on the panel's apply button ("Show 37 buildings"). It is a common pattern, but no source above confirms it for these particular apps.

### Gaps
- I could not confirm the exact current filter bars of Zillow, Redfin or Apartments.com in 2025–2026 from primary sources.
- I found no source measuring how result counts affect filter use.

## Listing cards and detail panels (what appears first, photos, typography, facts formatting, save)

### Takeaway
Housing apps lead with the photo, then price in large bold type, then a terse facts line (beds · baths · sqft), then the address. The heart or save button sits on the photo's corner. Zillow's 2023 detail-page redesign moved desktop to a wider layout that avoids scrolling.

### Cited Findings
- In October 2023 Zillow redesigned its property pages, its biggest overhaul in five years. On desktop, the redesign "does away with scrolling" and uses a wider layout. — [Zillow press release, Oct 23 2023](https://zillow.mediaroom.com/2023-10-23-Zillow-unveils-a-new-look-for-property-pages,-their-biggest-redesign-in-5-years); [OnlineMarketplaces](https://onlinemarketplaces.com/articles/zillows-listing-pages-get-biggest-overhaul-in-five-years)
- Zillow Showcase listings use a large hero image on the map to stand out from the price dots, which shows that photo-forward treatment is used to signal richer listings. — [Zillow Showcase update](https://www.zillow.com/news/zillow-showcase-spring-update-new-agent-features/)
- In Baymard's testing, the Booking.com column that was too narrow left too little room for listing details, and ad bugs covered the price. Card width matters. — [Baymard](https://baymard.com/blog/accommodations-split-view)

### Inferences
- A card order for this app: photo or floor-plan thumbnail with a save heart in the corner, then the price range ("$725–1,100/mo" in bold, the largest text), then "Studio–3 bd · 0.4 mi", then the building name and address, then a commute row ("12 min walk to your classes").
- Use tabular or monospaced figures for prices and times so columns line up in the list and the compare table.
- A detail panel can slide over the list column on desktop instead of opening a new page, so the map stays visible.

### Gaps
- I could not reach primary design write-ups giving card typography or spacing details for Zillow, Redfin or Apartments.com.

## Comparing saved places (favorites, collaboration, comparison)

### Takeaway
Redfin turns favorites into named lists shared with a "search partner" who can edit and comment, and it explicitly targets renters with roommates. Zillow's "Homes to Compare" puts up to five homes side by side in a single chart with 70+ attributes.

### Cited Findings
- Redfin Favorites Lists (Jan 31, 2023): when you favorite a home, you are asked to create a new list or add it to an existing one, with up to 100 lists. You can name a "search partner" who instantly gets your lists, can edit them, and can comment on favorited homes. Renters can use lists to track apartments and share them with a roommate or partner. — [Redfin News](https://www.redfin.com/news/?p=75751); [Inman](https://inman.com/2023/01/31/redfin-builds-on-app-feature-with-favorites-lists-for-buyers-renters)
- Redfin Shared Search (2015) let users save, share and comment on favorite homes with a co-buyer, agent, friends or family. — [Redfin blog 2015](https://www.redfin.com/blog/2015/04/redfin-shared-search-makes-it-easy-for-spouses-agents-and-parents-to-work-together-on-a-house-hunt.html)
- Zillow Homes to Compare (Mar 2022): select up to five homes and see more than 70 details, including price, square footage, lot size, condition, style and interior features, side by side on one screen, on the app and the website. — [Zillow press release](https://zillow.mediaroom.com/2022-03-03-Zillows-new-side-by-side-comparison-tool-helps-home-shoppers-make-faster,-smarter-decisions-to-find-a-home-they-love)
- A search snippet says Zillow's comparison chart can be shared by text, email or copied link. — [Zillow Learn](https://www.zillow.com/learn/home-comparison-tool-zillow-app)
- Zillow added a SharePlay collaborative search with Apple. I found no detail on it. — [Inman tag page](https://www.inman.com/tag/shareplay/)

### Inferences
- Cap the compare table at about five columns, following Zillow, with sticky row labels and the building's photo and name as column headers. Highlight the best value in each row, such as the cheapest price or shortest walk. No source says whether Zillow highlights differences.
- Use Redfin's model for roommate groups: a shared list everyone in the group can add to, with per-building comments or reactions. Chat could link to buildings in the list.

### Gaps
- I couldn't confirm whether Zillow's compare chart highlights differences, or how Airbnb Wishlists handle collaboration in 2025–2026. Airbnb's collaborative wishlists with notes are not covered in the sources I reached.
- I found nothing on whether Apartments.com offers a comparison table.

## Commute/transit UI (multiple modes, route lines, leave-by, line badges, walking legs)

### Takeaway
Transit apps show departures as big, glanceable times on cards colored with the agency's real route colors and numbers. Citymapper and Google Maps let you compare modes and pick a departure. A clear "Leave at / Arrive by" control matters, and Citymapper is criticized for hiding it.

### Cited Findings
- Transit 6.0 made ETA cards central. Departure times grew from 18-point to 60-point type. Cards group alerts, crowding, accessibility, cancellations, branch lines and alternatives, and users can tap a specific departure to choose another trip. — [ITS UK repost of Transit 6.0 post](https://www.its-uk.org/?p=21219); [Transit 6.0 quick start](https://help.transitapp.com/article/546-transit-6-0-quick-start-guide)
- Transit shows lines with their real-world colors and route numbers, taken from the agency's GTFS `routes.txt`. In light mode the colors match the agency's exactly. — [Transit, how Transit displays GTFS data](https://resources.transitapp.com/article/456-how-transit-displays-gtfs-data); [MacStories review](https://www.macstories.net/reviews/transit-beautifully-displays-public-transport-routes-around-you/)
- Transit's home screen is a list of nearby lines sorted by next departure. Each card shows the next departure time, line, stop and direction in large text. (Older review.) — [MacStories](https://www.macstories.net/reviews/transit-beautifully-displays-public-transport-routes-around-you/)
- Google Maps: in Directions, choose the Transit tab at the top, then set mode and route preferences under Options. Alternate departures can be chosen if you miss one. "Leave" and "Arrive" settings sit in tabs on mobile and in a drop-down under the location fields on the web. — [Google Maps Help, departures](https://support.google.com/maps/answer/6142130?hl=en); [Google Maps Help, traffic and transit](https://support.google.com/maps/answer/7382999?hl=en)
- An Android Authority report on Google Maps' transit navigation overhaul mentions an "Other trip options" chip that re-runs the search with all travel modes. Its date is unconfirmed, and the page returned 403. — [Android Authority](https://www.androidauthority.com/google-maps-public-transport-navigation-overhaul-3601498/)
- Google Maps added step-by-step transit navigation that tells you when to get off. — [Google blog](https://www.blog.google/products/maps/never-miss-your-stop-again-step-step-directions-transit-navigation/)
- Citymapper (2026 critique): a "Get Me Somewhere" search bar with Home, Work and Places shortcuts, and mode icons for bus, rail, ferry and walk. Route preference filters include Classic, Walk Less, Turbo and Price, with Step-Free as a main control. During a trip it shows live countdowns, stop counts and a "Get off now" prompt. The reviewer criticized the low-contrast "Leave: Now" button hidden in the top right, and suggested a "Leave at / Arrive by" toggle at the start of planning. — [Pratt IXD critique, Feb 2026](https://ixd.prattsi.org/2026/02/design-critique-citymapper-ios-app/)
- A transit-map practice from an agency (VTA): line color and thickness show frequency, and lines don't overlap so routes are easy to follow. — [VTA blog](https://vta.org/blog/information-upgrades-coming-new-transit-service)

### Inferences
- For each building, show a commute strip of mode chips: 🚶 walk, 🚲 bike, 🚗 drive and 🚌 MTD bus, each with minutes, with the fastest highlighted. Bus chips should carry an MTD route badge in the route's official GTFS color and number (for example a "22 Illini" badge), following Transit's practice. Emoji here only stand for icons; use SVG icons in the real UI.
- Draw route lines by mode: dotted grey for walking legs, solid route-colored lines for buses, and perhaps a dashed green for bike. Dotted walking legs and colored transit legs are standard in Google Maps and Citymapper, but no source above confirms this, so it is inference.
- Base "Leave by" on the class schedule: "Leave by 9:42 for CS 124 at 10:00 (Siebel)". Put the leave-at/arrive-by control up front, avoiding Citymapper's criticized pattern.
- Make the next departure time the largest text on a bus card, as Transit does.

### Gaps
- I could not fetch primary Citymapper blog posts on its route-result layout, such as the comparison of modes with times and prices or its "rain safe" and "Get Me Somewhere" history.
- I found no 2025–2026 official Google description of the current multi-mode tab layout.

## What makes Citymapper and Transit visually distinctive

### Takeaway
Citymapper is known for a signature bright green, a soft rounded sans (Proxima Nova Soft), an arrow mark, per-city illustrations, and witty touches. Transit is known for "bright lights, big font": huge ETAs, bold real route colors, a custom rounded humanist font (Puffin Transit), a "Neon Dark Mode" that takes its tints from route colors, and a playful, pun-filled tone.

### Cited Findings
- Citymapper adopted Proxima Nova Soft as its identity typeface in late 2013. — [Fonts In Use](https://www.fontsinuse.com/uses/11754/citymapper-identity-2013)
- Citymapper's signature color is bright green, used throughout the app, and the logo is an arrow-like mark suggesting forward motion. The brand also put the green on its real Smartbus vehicles. (Design-gallery and brand-overview sources, somewhat interpretive.) — [DesignRush](https://www.designrush.com/best-designs/logo/citymapper-clean-arrow-symbol); [madegooddesigns](https://madegooddesigns.com/?p=109558)
- Citymapper creates illustrations for each city it covers, and buttons for third-party services take that partner's brand color. (From a search snippet; the page later returned 404.) — [Anthony Hobday, attention to detail](https://anthonyhobday.com/sideprojects/attentiontodetail/citymapper.html)
- Citymapper's UX includes small icons and gamification touches. — [Econsultancy](https://econsultancy.com/six-features-to-appreciate-about-citymappers-ux/)
- Transit 6.0 replaced Interstate with Puffin, a rounded humanist sans by Bold Monday, customized as "Puffin Transit" with quieter 3 and 4 glyphs. Colors are "bigger, bolder, and bubblier", continuing "bright lights, big font". A "Neon Dark Mode" uses midnight tones derived programmatically from local route colors. Dark mode is used by over 50% of users, about 75% after sunset. The release uses city-inspired palettes and a playful "love letter to transit" tone with puns. — [ITS UK repost of Transit 6.0](https://www.its-uk.org/?p=21219); [Product Hunt, Transit 6.0](https://www.producthunt.com/p/transit-bus-subway-times/transit-6-0)

### Inferences
- What a UIUC app can borrow: one confident signature color, possibly from Illini orange and blue, used sparingly against neutral UI. A rounded sans for friendliness, such as Nunito, which a brand-guide page uses as a stand-in for Proxima Nova Soft. Very large numerals for the one figure that matters, minutes to class. Real MTD route colors for bus badges. A light, local tone in empty states and microcopy, with Champaign-Urbana references.
- A dark mode whose accents come from the app's route and brand colors would echo Transit's Neon Dark Mode.

### Gaps
- I found no official Citymapper brand guidelines with hex values, and no 2024–2026 Citymapper design blog posts.
- I couldn't reach the original Transit blog post on Medium or transitapp.com; the ITS UK repost was used instead.
