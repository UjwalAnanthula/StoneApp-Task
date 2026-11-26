# Answers

- **Name:** Ujwal Ananthula

A few sentences each is plenty.

## 1. What did you need to research, and how did you do it?

I needed to learn how a countertop shop turns a drawing into a price. Consumer cost guides gave me price ranges. The most useful source was the help site for CounterGo, quoting software that real shops use, because it shows how a shop's price list is set up. What I learned:

- **Area:** counters are priced per square foot, installed. You measure to the front edge and round up. On an L or U, the corner square counts once. Sink and cooktop holes aren't subtracted, because that stone is wasted anyway.
- **Edges:** the edge shape is priced per linear foot, only on edges you can see. Edges against a wall cost nothing. A plain edge is included in the area price.
- **Items priced each:** sink and cooktop cutouts, faucet holes, rounded corners and seams. Most shops also have a minimum job charge.
- **Backsplash:** priced per square foot at the stone's rate, or per linear foot.
- **Slabs:** a quartz slab is about 120″ × 55″, so longer counters need a seam. L and U shapes are usually joined at a corner.

Links:
- https://countergohelp.moraware.com/article/1216-how-sq-footage-is-calculated (and the Price Lists section of the same help site)
- https://slabwise.com/guides/what-is-a-takeoff-for-a-countertop-fabrication-bid
- https://www.stonify.io/industry-knowledge/pricing-add-ons
- https://www.cambriausa.com/cambria-style/blog/what-to-know-about-quartz-surface-seams

## 2. How did you decide what to charge for, and how?

I charged for anything that changes the shop's cost or that the customer picks, in the same units shops use:

| Unit | Items |
|---|---|
| Per sq ft | Stone, installed (includes a plain edge); backsplash at the same rate |
| Per linear foot | Fancier edge shapes, on visible edges only |
| Each | Sink and cooktop cutouts, faucet holes, rounded or clipped corners, seams |
| Per job | Removing old counters (per sq ft), and a minimum charge |

The drawing provides the quantities. That's why each edge is marked as visible, against a wall, or against a wall with backsplash: it decides the edge and backsplash charges. A corner can only be rounded if both of its edges are visible. Seams are estimated from the slab size.

Areas round up to whole square feet and edges to whole feet, like shops do. The prices are mid-range numbers from published ranges, all in one file with sources (`frontend/src/model/priceList.ts`). Every line of the quote shows quantity × price, so a shop can check the math.

## 3. How did you use AI? Where did it help, and how did you lead it?

I used Claude Code (Anthropic's coding agent, in VS Code) for most of the hands-on work. I gave it the brief and the starter project, and asked it to study the project, research how shops charge, and build the solution. Then I used the app myself and steered it based on what I found.

- **Where it helped most:** learning an industry I didn't know. It found and summarized cost guides and CounterGo's help pages. It also wrote the shape geometry, the backend change, the React editor and the tests. It ran the .NET side in Docker, because I don't have the .NET SDK installed.
- **How I led it:**
  - While testing, I couldn't drag a sink from one leg of an L to the other. I asked for that fix, arrows to resize a counter on the drawing, and a 3D view.
  - I wrote a design brief: subtle and premium, the 2D drawing as the one source of truth, no pricing changes, and no backend changes without my approval.
  - I suggested two components: hold-to-delete, and a receipt printer for printing the bill. When the first version only copied the look, I asked for the real component.
  - I asked for a UX review from a shop owner's point of view. That led to the properties panel, warnings with one-click fixes, the pinned quote total and Undo messages.
  - From my own testing, I also asked for counters placed where they sit in the room, scrolling that doesn't jump between panels, sinks that can move toward the wall, and a second printout with the drawing and the quote.
- **Checking the work:** I asked for tests, screenshots and live testing in my browser instead of trusting the code. These caught real bugs:
  - An L got an extra seam.
  - On 135° corners, a seam went through the sink.
  - The drawing didn't resize when a job started empty.
  - Opening 3D for the first time reloaded the page.
  - Dragging a counter or sink stopped short of where you let go.
- **What I'd do differently:** make the key design decisions myself first (how shapes are modelled and what to charge for), then use the agent to build and test them.

## 4. What would you ask an industry expert to check or improve this?

- **Stone pricing:** do you price by the square foot, or by the slab with leftover pieces credited? I assumed square foot, with waste built into the price.
- **Seams:** where would you put the seams on the three samples, and do you charge for them?
- **Backsplash:** per square foot or per linear foot? Do side splashes cost extra?
- **Cutouts:** what does a sink cutout include (polishing, mounting, the first faucet hole)?
- **Rules I don't know:** how much overhang needs extra support, how close cutouts can be to seams and edges, and when an island needs a bigger slab.
- **Angled corners:** do corners that aren't 90° cost more to cut?
- **Prices:** are my default prices right for your market?

## 5. What did you leave out, and what would you work on next?

**Left out:**
- Bumpouts and curved edges.
- A different stone for each counter (for example, a contrasting island).
- Stone thickness (2 cm or 3 cm), built-up edges and waterfall ends.
- Planning how pieces fit on real slabs, and pricing per slab.
- Editing prices in the app; they live in code.
- Locking prices on a sent quote; quotes always use today's prices.
- Sales tax, outlet cutouts in the backsplash, and emailing the quote.

**Next:**
1. A price list each shop can edit, with prices locked once a quote is sent.
2. Bumpouts and curved edges.
3. A slab layout view, so seams and slab count come from real slab planning instead of a rule of thumb.
4. A different stone per counter.
5. Real sink and cooktop models and real stone photos in 3D. The code already has one place for each (`frontend/src/three/fixtures.ts` and `frontend/src/visual/stone.ts`).

## How to run it

From a fresh unzip, with Docker Desktop running:

```
docker compose up --build
```

Then open http://localhost:5173. Without Docker, you need the .NET 8 SDK and Node 20.19+. Run `dotnet run` in `backend/CounterQuote.Api`, and `npm install` then `npm run dev` in `frontend`.

The database is created on first run with three sample jobs.

Tests:
- Backend: `dotnet test` in `backend`, or `docker compose run --rm api dotnet test ..`.
- Frontend: `npm test` in `frontend`.

## What we should know to evaluate it

**How the editor works:** the drawing is in the middle. The right panel shows whatever you select. With nothing selected, it shows next steps, the counters, and the job's stone, edge and backsplash. The quote total stays at the bottom.

**Try first:** open *Sample: Kitchen*.
- Click an edge, corner, sink or counter. A small bar appears with the most common change, and the right panel shows all its settings.
- Select a counter and drag its arrows to resize it, or type sizes in the panel.
- Drag the sink along the counter or onto the other leg. Drag it into a corner and a warning appears, with a one-click fix.
- Change the stone or edge: the total briefly shows how much it changed.
- Switch to **3D** to see the same kitchen, with Angled, Front and Top views.
- Open **Print**. **Print bill** prints a receipt-style bill. **Print drawing and quote** prints a full page with the drawing, its sizes and the itemized quote.
- **Present** shows a clean view for the customer.

Then open *Sample: Angled kitchen* (135° corners), and create a new job.

**Easy to miss:**
- Counters sit where they are in the room. Drag one to move it; the gap to the nearest counter shows while you drag. Arrow keys nudge it 1″ (Shift: 1 ft).
- Sinks and cooktops can also move toward the wall, keeping 2″ of stone around them.
- Sizes accept fractions and feet: `25 1/2`, `25½`, `10' 6"`.
- Deleting a counter or sink can be undone from the message that appears. Deleting a job needs a press-and-hold.
- Press **?** for keyboard shortcuts. Ctrl+Z and Ctrl+Y undo and redo.
- Ctrl + scroll zooms the drawing, and dragging empty space moves it.
- Changes save automatically.

**Design notes:**
- **Saving:** the whole drawing is saved as one JSON column on `Job`. It's always loaded and saved as a whole, so separate tables would add work without benefit. Room positions (`x`, `y`) are optional, so older drawings still open.
- **Pricing:** prices are calculated in the browser from the drawing, so they update as you draw.
- **3D:** it's built from the same measurements as the drawing and the quote, so they can't disagree. It only loads when you open it, and the 2D drawing works without it.

**Known problems:**
- Seams are estimated with a simple rule.
- Prices are placeholders.
- In 3D, cabinets, sinks and cooktops are simple shapes.
- Undo history is lost when you reload the page.
- If two people edit the same job, the last save wins.

## Screenshots

- `screenshots/1-workspace.png`: the editor with a sink selected.
- `screenshots/2-3d-view.png`: the same kitchen in 3D.
- `screenshots/3-print-bill.png`: the Print dialog, with both print options.
- `screenshots/4-presentation.png`: the customer view.
- `screenshots/5-jobs.png`: the jobs list.
