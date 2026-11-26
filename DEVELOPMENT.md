# Working in this project

A .NET API with a SQLite database, and a React + TypeScript frontend. The task is in `README.md`.

## Where things are

```
backend/CounterQuote.Api/
  Models/        what is stored; one class per table
  Data/          AppDbContext: one DbSet per table
  Migrations/    generated database changes; don't edit by hand
  Controllers/   the API; returns the models directly
  Program.cs     startup; applies migrations, adds two sample jobs
backend/CounterQuote.Api.Tests/   xUnit tests on an in-memory SQLite database
frontend/src/
  api.ts         types and calls to the API
  model/         no React here: the drawing, geometry, price list and quote
    types.ts       the saved Drawing: pieces made of legs, edges, corners, cutouts
    geometry.ts    legs -> outline, edges, corners, cutout positions, seams, apron notches
    quote.ts       takeoff (measure the drawing) and priceQuote (apply the price list)
    quoteGroups.ts how the quote's lines are grouped on screen (display only)
    priceList.ts   materials, edge profiles, cutouts and other prices, with sources
    model.test.ts  vitest tests for all of the above
    issues.ts      problems with a drawing, how to fix them, and one-click fixes (no effect on price)
    placement.ts   where counters sit in the room: placing new ones, rotating in place, gaps between them
  components/
    DrawingCanvas.tsx  the 2D plan: selection, dragging, resize handles, zoom and pan, highlights
    canvas/            dimension lines, sink/cooktop symbols, handles, context bar, add-counter menu, view maths
    inspector/         the right panel: job, counter, edge, corner and sink properties, quote summary
    workspace/         editor toolbar and keyboard shortcuts
    Bill.tsx           the bill and the Print dialog (bill, or drawing and quote)
    PrintSheet.tsx     the full printout: plan with dimensions and the itemized quotation
    ui/                icons, sections, menus, toasts, hold-to-confirm, receipt printer, error boundary
  three/         the 3D view (three.js, loaded only when opened)
    buildModel.ts  the scene, built from the same takeoff as the plan
    fixtures.ts    one builder per sink/cooktop type; where real GLB models plug in
  visual/stone.ts  the stone texture used by swatches, the plan and the 3D view
  styles/        design tokens and styles (base, components, workspace, pages, print)
  pages/         one file per screen; useJobEditor (state, undo, autosave), shortcuts, and
                 editorContext (what the editor's panels share: selection, issues, actions)
  main.tsx       routes
data/app.db      the database, created on first run
```

The drawing is saved whole as JSON in `Job.Drawing`. Prices are worked out in the browser from the drawing, so the price updates as you draw and nothing about pricing is stored. The 2D plan, the 3D view and the quote all read the same takeoff, so there's only one model of the counters.

The web app runs on port 5173 and the API on 5080. Vite sends `/api` to the API. Try API calls at http://localhost:5080/swagger.

## Commands

| Task | Where | Command |
|---|---|---|
| Run the API | `backend/CounterQuote.Api` | `dotnet run` |
| Run the web app | `frontend` | `npm install`, then `npm run dev` |
| Run the tests | `backend` | `dotnet test` |
| Run the frontend tests | `frontend` | `npm test` |
| Check the frontend | `frontend` | `npm run build` |
| Change the database | `backend/CounterQuote.Api` | `dotnet tool restore`, then `dotnet ef migrations add <Name>` |

With Docker instead, from the project folder: `docker compose up --build`, `docker compose run --rm api dotnet test ..`, `docker compose run --rm api dotnet ef migrations add <Name>`, `docker compose restart api`. Changes in `frontend/src` show up by themselves. After adding an npm package, run `docker compose up --build` again.

## Changing what gets saved

The database is SQLite, in `data/app.db`. To add a field:

1. Add the property to the class in `Models/`. A required field needs a default value, so existing rows stay valid.
2. Create a migration.
   - Without Docker: stop the API (Windows locks its files while it runs), then from `backend/CounterQuote.Api` run `dotnet tool restore` and `dotnet ef migrations add <Name>`.
   - With Docker: from the project folder run `docker compose run --rm api dotnet ef migrations add <Name>`. No need to stop it.
3. Add the field to the type in `frontend/src/api.ts`, then use it in the screen.
4. Run the tests. They fail if a model change has no migration.
5. Start the API again (`docker compose restart api` with Docker). It applies the migration and keeps saved data.

For a new table: add a class in `Models/`, add a `DbSet` in `Data/AppDbContext.cs`, then do the same. `JobsController` handles only the job itself, so related tables need changes there:

- Reading: replace `FindAsync` with a query that uses `.Include(...)`.
- Updating: `SetValues` skips lists, so add, change and remove the related rows yourself.
- In the related class, keep `JobId` and leave out a `Job` property, which would make the JSON loop.

`PUT` replaces the whole job, so send every field.

Never change the database structure by hand; always use a migration.

To look at the data, open `data/app.db` in DB Browser for SQLite (https://sqlitebrowser.org). To start over, stop the app and delete every file in `data` that starts with `app.db`.
