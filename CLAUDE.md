# TW-Calc-Script

UserScript for the browser game The-West. Setup, build, lint, commit and release rules are in [CONTRIBUTING.md](./CONTRIBUTING.md).

## Game source

The game's client code is a local reference in `context/The-West_en_DK/tw2game.en_DK.js` (en_DK world, saved 2026-12-27).
Check it before you patch a game function, add a type to `src/@types/the-west/index.d.ts` or debug a break after a game update.

-   It is **git-ignored and must never be committed**: it is InnoGames' proprietary code and this repository is public.
-   It exists only in the main checkout, not in git worktrees. From a worktree: `"$(git rev-parse --git-common-dir)/../context"`.
-   It is a snapshot, the live game may be newer. It is read-only reference, never import it or copy from it into `src/`.
-   It is 2.4 MB with very long lines, so do not read it whole. Search for a symbol and cut the output:
    `grep -noE "Quest\.render=.{0,300}" <file>`
-   Texts are already translated in the file (each locale has its own build), so never match on them.
-   Two styles of definition: `west.define('west.wof.WheelofFortune', base, {...})` for classes, plain globals
    (`Bag={...}`, `Quest.render=function`) for the rest.

## What we use from the game

Game globals we read are typed in `TheWestWindow` (`src/@types/the-west/index.d.ts`). The typings are handwritten and partial;
if they disagree with the game source, the game source is right.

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
| `ItemUse.doIt`                                    | `src/components/chests/chests.ts`               | export chest contents                         |

-   `ItemUse.doIt` is patched by editing its source text: it needs the `EventHandler.signal('item_used'` call and the local names
    `itemId` and `res` to stay in the function.
-   `west.wof.*` may not exist at startup, so `wof-patch.ts` polls until it does.

Game requests we send:

| Request                                        | Used in                                       |
| ---------------------------------------------- | --------------------------------------------- |
| `Ajax.get('map', 'get_minimap')`               | `src/components/nearest-jobs/nearest-jobs.ts` |
| `Ajax.remoteCallMode('job', 'job')`            | `src/components/nearest-jobs/nearest-jobs.ts` |
| `Ajax.remoteCall('crafting', 'start_craft')`   | `src/components/craft/craft-view.ts`          |
| `game.php` crafting window                     | `src/components/craft/craft-service.ts`       |
| `game.php?window=building_<shop>&town_id=<id>` | `src/components/quests/quests.ts`             |
| `game.php?window=duel&action=search_op`        | `src/components/duel-bar/duel-bar.ts`         |
