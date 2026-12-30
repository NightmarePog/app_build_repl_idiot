# Frontend design brief

Based on PID/IDOS line timetables, SBB and DB Navigator trip views, and TfL/Citymapper departure boards.

## One visual language
- **Paper** (light card, line-coloured top band) is for timetables you read: the line diagram and the line timetable.
- **Board** (`.board-surface`, always dark, brand green times) is for live state: stop departures and trip status.
- Line colour comes only from the API (`--line`, `--line-ink`, `--line-stroke`) and marks plates, rails, terminus tags and the active direction.

## How every page says what it is
- `PageHeader`: a type tag (LINKA / ZASTÁVKA / SPOJ), then the name in the h1. Line and trip pages put the line plate in front of the name.
- `BackLink`: the same back link above every detail page.
- Every section starts with `.section-title` (small caps and a rule): Trasa, Jízdní řád, Vybavení zastávky, Jízdní řád spoje.
- Words go where the data is, so the page needs no legend: `výchozí`/`konečná` tags next to the terminus names, `příj./odj.` on split times, `odjezd`/`příjezd` on the board, column headers above the diagram and the trip timeline.

## Pages
- **Linka**: one "Směr jízdy" switch controls the whole page. Trasa and Jízdní řád sit side by side at 1024px and wider, and stack on phones.
- **Zastávka**: title and photo, then the "Odjezdy" board (it does not repeat the name; "Nyní" clock), then equipment and lines.
- **Spoj**: the "Stav spoje" board card says in words what the bus is doing now (stands / runs between / leaves in / done), with a progress bar from boarding stop to the terminus. The timeline lists the times, so the card does not repeat them as flaps. The "Dál z konečné" section is shown only when there is somewhere to continue.
- **Administrace** (`/admin`, linked from the header of every passenger page and found by the search): the paper card with the brand band, never a board. The overview has the lines first, then what to check (one large "Všechno v pořádku" when there is nothing) beside the passengers' map, where a stop opens its form. Section navigation, the account and logout stay in one column beside the content (above it on phones). Every section is an `AdminList`: search, count, table; the record's name opens its form, and the notice after saving links to the passenger page. Forms share `AdminForm`, `Field` and `ConfirmDialog`: an error stands under its field, the message above the buttons says why nothing was saved, and the safe answer of a dialog has focus. Logging out asks first too, in the brand colour: red is for what cannot be taken back. A place on the map is picked by a click, a drag or by typing coordinates; its pin is orange, so it is never mistaken for a transfer stop or a line. A line's page holds its two routes, Tam and Zpět; the stops of a route are ordered by dragging or by buttons, on the strip map passengers know. A route with trips says before anything is typed that its stops are fixed and what to delete first. The timetable of a trip is one table along the same strip map: the first departure fills in the other stops from an existing trip, midnight is recognised from the times and named at the stop where it falls, and every error stands under its stop. Passenger pages left open catch up on their own: whoever comes back to the window gets current data without a reload, and keeps the old one when the server does not answer.

## Tokens (app.css)
- Type: `--fs-*` only. Weights: `--weight-regular`, `--weight-semibold`, `--weight-strong`, `--font-display-weight`.
- Shape and elevation: `--radius-pill`, `--shadow-sm`, `--shadow-pop`, `--shadow-raised`, `--ring-halo`.
- Motion: `--motion-fast|normal|slow|xslow`, `--motion-stagger` for list entry, `--loop-fast|pulse|slow` for loops. Everything respects `prefers-reduced-motion`.
