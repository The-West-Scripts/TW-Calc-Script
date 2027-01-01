# TW-Calc-Script

UserScript for the browser game The-West. Setup, build, lint, commit and release rules are in [CONTRIBUTING.md](./CONTRIBUTING.md).

## Coding conventions

Apply these rules to new or modified code.

### Leave the code better than you found it

Fix related bugs and simplify the code you touch. Keep cleanup local and [verify the result](#tests).
If a change would duplicate a game rule in a view, extend the existing service or helper instead.

### Control flow

- Write code that reads top to bottom in execution order.
- Prefer early returns for guard clauses. Keep the main path flat and avoid unnecessary nesting.
- Use ternaries only for simple choices. Replace nested or complex ternaries with clear conditionals.

### Block comments

Put a short comment immediately above each logical block so a reader can follow the flow from the comments alone.
Explain the purpose of the step and why a special case needs different handling. Don't paraphrase the syntax.

In nested loops, comment each level, including each `forEach` callback. Explain what one iteration represents and
how it contributes to the result. For example, when looking up crafting recipes by product:

```ts
// Products can come from any profession, so include every profession's recipes.
for (const professionRecipes of Object.values(recipes)) {
    // Index each recipe by its output so a product link can open the right recipe.
    for (const recipeId of professionRecipes) {
        const productId = this.window.ItemManager.get(recipeId).craftitem;
        productRecipe[productId] = recipeId;
    }
}
```

### Tests

Run the smallest check that would catch the failure. Reuse existing coverage. Add or extend a test only for a
meaningful risk the suite would miss. Check wording or layout directly; test behavior such as falling back to
English when a translation is missing. For a regression, confirm the test fails before the fix and passes after it.

In every new or modified test, put `// assemble`, `// act`, and `// assert` immediately above the setup, action,
and checks, respectively. Use that exact lowercase spelling and order, with a blank line between blocks.
Repeat `// act` and `// assert` at each checkpoint and `// assemble` when the setup changes. If a fixture supplies
all the setup, name it under `// assemble`.

## Game source

The game's client code is a reference in `context/The-West/tw2game.en_DK.js` (en_DK world, saved 2026-12-27).
Check it before you patch a game function, add a type to `src/@types/the-west/index.d.ts` or debug a break after a game update.

- It is context only, **not part of the build**, and it is InnoGames' code (see [context/README.md](./context/README.md)).
- It is a snapshot, the live game may be newer. It is read-only reference, never import it or copy from it into `src/`.
- It is 2.4 MB with very long lines, so do not read it whole. Search for a symbol and cut the output:
  `grep -noE "Quest\.render=.{0,300}" <file>`
- Texts are already translated in the file (each locale has its own build), so never match on them.
- Two styles of definition: `west.define('west.wof.WheelofFortune', base, {...})` for classes, plain globals
  (`Bag={...}`, `Quest.render=function`) for the rest.

## What we use from the game

Game globals we read are typed in `TheWestWindow` (`src/@types/the-west/index.d.ts`). The typings are handwritten and partial;
if they disagree with the game source, the game source is right.

`Game.loaded` signals configuration only. Normal startup also waits for jQuery, a positive `Character.playerId`
and `#ui_menubar`. Keep `src/components/updater/recovery.ts` first in `src/index.ts`, independent of app initialization.
If the normal updater hasn't started after five seconds, recovery checks once jQuery, world, locale and player ID are
available. Both paths share `TWCalc_updaterCallback` so late startup can join a pending check or apply an
already received cache reset without prompting twice. The shared check retries once if the first request fails
without a reply, even if normal startup never runs. A jQuery `parsererror` after the service called the callback
is not a failure. Recovery uses a clickable download link because accepting a browser confirmation does not
give `window.open` a user gesture.

Game functions we override (these break first when the game changes):

| Game function                                     | Patched in                                      | Why                                           |
| ------------------------------------------------- | ----------------------------------------------- | --------------------------------------------- |
| `west.gui.Plusminusfield.prototype.setEnabled`    | `src/tw2-patch.ts`                              | sets `enabled` and returns the field          |
| `Crafting.updateResources`                        | `src/tw2-patch.ts`                              | skip when the character window is not open    |
| `Bag.updateChanges`                               | `src/components/craft/craft-service.ts`         | refresh the craft window on inventory changes |
| `JobList.dropsItem`, `JobList.getJobsIdsByItemId` | `src/components/nearest-jobs/job-list-patch.ts` | include hidden job products                   |
| `Quest.getMinimapLink`, `Quest.render`            | `src/components/quests/quests-patch.ts`         | extra links in the quest window               |
| `west.wof.WheelofFortune.prototype.process`       | `src/components/tombola/wof-patch.ts`           | export tombola spins                          |
| `west.wof.WofDotdCardgameWindow.requestData`      | `src/components/tombola/wof-patch.ts`           | export Day of the Dead spins                  |

- `src/components/chests/chests.ts` observes `Ajax.remoteCall('itemuse', 'use_item')` via a jQuery JSON prefilter.
  It reads `data.item_id` from the original options and defers exporting `msg.effects` until the game's inventory callback finishes.
- `NearestJobs` shares the `jqXHR` returned by `Ajax.get('map', 'get_minimap')` so pending job starts run in click order.
- `west.wof.*` may not exist at startup, so `wof-patch.ts` polls until it does.

Game requests we send:

| Request                                        | Used in                                       |
| ---------------------------------------------- | --------------------------------------------- |
| `Ajax.get('map', 'get_minimap')`               | `src/components/nearest-jobs/nearest-jobs.ts` |
| `Ajax.remoteCallMode('job', 'job')`            | `src/components/nearest-jobs/nearest-jobs.ts` |
| `Ajax.remoteCall('crafting', 'start_craft')`   | `src/components/craft/craft-view.ts`          |
| `game.php` crafting window                     | `src/components/craft/craft-service.ts`       |
| `game.php?window=building_<shop>&town_id=<id>` | `src/components/quests/quests.ts`             |
| `game.php?window=duel&action=search_op`        | `src/components/duel-bar/duel-bar.ts`         |
