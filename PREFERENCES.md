# Abolbeil Tools: preferences and decisions

What the owner has asked for, and the rules every change to Abolbeil Tools
(pyRevit extension) and abolbeil.com must follow. Read this before changing
anything.

Last updated: 18 December 2026, version 2.22.0.

---

## 1. How we work

- **Always update.** Every change to the extension is:
  1. given a version bump in `version.txt`;
  2. built as `releases/Abolbeil-Tools-X.Y.Z.zip`;
  3. copied as `Abolbeil-Tools.extension.zip` too;
  4. recorded in `abolbeil-tools-version.json` (version, zip, SHA-256, short notes);
  5. committed and pushed to `abolbeil/website` (GitHub Pages, abolbeil.com).
- **One repo only:** everything lives in the website repo `abolbeil/website`. There is no separate extension repo.
- **Check the deploy:** after pushing, wait a few minutes and confirm that abolbeil.com serves the new version JSON.
- **Others push too:** pull before branching (for example, PressureSimulator pages arrive from other sessions). Branch, then fast-forward `main`, never force-push.
- **Commit trailers:**
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01ESZkkSzaTFc7QxSZxsYrF3
  ```
- **Beta label:** new tools are marked **Beta** on the website until they are proven in Revit.
- **Proven in Revit (Beta removed, 2.18.3):** Link Down / Link Up and Match Link Settings, confirmed in Revit by the owner on 17 December 2026. Still beta: Macros, Typical Level QA, Safe Sync.
- **Test before release.** Revit isn't available in the build environment, so test with mocks, simulations and a browser. Say plainly what is still unverified in Revit.

## 2. Revit and pyRevit

- **Revit versions:** 2024, 2025 and 2026, plus newer ones. The owner works in Revit 2024.3.
- **Engine:** pyRevit 7.x, using its standard IronPython 2.7 engine on every version. No CPython-only code.
- **Removed APIs:** Revit 2026 removed `ElementId.IntegerValue` and `ElementId(int)`. Always use the helpers `eid_int()` and `make_eid()`, which use `.Value` and `Int64`.
- **.NET 8 (Revit 2025+):** set `UseShellExecute = True` when opening folders or files.
- **IronPython rules:**
  - Wrap every CLR property read in `try/except`.
  - Don't use `sorted(key=lambda x: x.Name)` on CLR objects.
  - No `float('inf')`, no `u''` literals.
  - Use `getattr(Enum, 'None')`.
- **Transactions:** one Undo step per command, using a TransactionGroup with skip-and-report transactions.
- **Heavy models:**
  - Keep work bounded (time and element limits).
  - Ask before long jobs (more than 10 views) and show a progress bar with Cancel.
  - Never run anything at Revit start-up.

### pyRevit hook names

Hook files in `hooks/` must use pyRevit's own names, not Revit's event names. pyRevit tries to load every file there and logs "Failed registering hook script" for a name it doesn't know (that happened in 2.17.0 to 2.18.0). Use for example `doc-changed`, `doc-opened`, `doc-closing`, `doc-saving`, `doc-saved`, **`doc-syncing`** (before Synchronize with Central, can cancel it) and **`doc-synced`** (after it), `view-activated`. When a hook is renamed, add its old path to `OBSOLETE_FILES` in `lib/abolbeil_update.py` so updates delete it.

## 3. View templates: the BIM team rule

- **Never change a view template by default.** The BIM team relies on them.
- **VV on a view whose template controls the setting:** apply it inside **Temporary View Properties**. If that isn't possible, skip the view with a message.
- **Template edits recorded in Manage › View Templates:** these are saved as **TEMPLATE** steps. Playback asks before changing any template, with Skip and Cancel options.
- **Match Link Settings and the copy step:** a view whose template controls Revit Links is skipped.
- **Always tell apart:**
  - VV on the view;
  - VV in Temporary View Properties;
  - editing a view template;
  - another view.

## 4. Macros (Record / Play / Builder)

- **What's recorded:** model changes (properties, types, VV, links, worksets, view range, Temporary View Properties), not mouse or keyboard input.
- **Underlay and the Revit Links Halftone column:** Revit's API can't read or set them. The recorder offers a "copy the Revit Links tab from this view" step instead.
- **"All links at once"** is saved as one "all Revit links" step, so it works in other projects.
- **Revit Links tick box:** it hides the link *type* row, so playback sets the type row (instances as a fallback).
- **Which view a macro applies to:**
  - views selected in the Project Browser (or viewports on a sheet);
  - none selected: the active view (for example, an open section);
  - several selected: a ticked list asks which;
  - a section, elevation or callout mark picked in the plan: asks "this view or the picked one". The mark is matched to the view that owns it (GetDependentElements), never by name alone.
- **Views that aren't active:** temporary-mode steps change them **directly** (fast, the owner's preference). Only if the check afterwards shows Revit ignored it, the view is opened briefly, changed, and the starting view and tabs are restored. Temporary-mode steps are verified afterwards. Temporary View Properties counts as on if any of three Revit signals says so (IsTemporaryViewPropertiesModeEnabled, TemporaryViewModes, GetTemporaryViewPropertiesId): mode switched on by an add-in can show up in only some. OFF is always sent.
- **Step library (71 step types):** the second part lives in `lib/abolbeil_steps.py`. Keep only steps the recorder can catch when done by hand (renumber, split, align tags, remove duplicate tags, sheet parameter, sheet revision: see `rec_start` / `rec_extra` / `rec_finish`), plus Builder-only checks (slope, untagged, warnings) and "continue?". Don't add steps that can't be recorded (the user removed select-by, elevation/invert, disconnect, spot elevations, PNG/IFC export and ask-a-value in 2.21.0). Never reuse a kind name the recorder already makes (2.20.0 broke recorded filter steps by reusing `vg_filter_add`). No ready-made macros: the user removed them in 2.21.4 (unchanged copies are deleted from the macros folder; edited ones or ones on a key stay). Grow the RECORDER, not pre-built macros or Builder-only steps: `rec_hand` maps hand actions 1:1 to existing play steps (pin, hide elements, tags placed, insulation, text notes, duplicate / rename of the active view, Modify > Copy with the exact distance only when unambiguous, Delete of the selection, Paste Aligned to Selected Levels / Current View (only when every copy sits exactly above / below an original), Override Graphics by Element (from the selection), Unhide Elements, Tag All Not Tagged). Known limits: Move / Rotate / Mirror / Align (no 'before' state in DocumentChanged), drawing, free paste, UI-only actions (selection, zoom, temporary hide / isolate). If the recorder can't be sure, it records nothing rather than guess. `abolbeil_actions` routes unknown kinds to `abolbeil_steps`; add new kinds to its kind lists. **Safety rule:** a step that changes elements the macro found by itself asks first when more than 10 would change. **Recording rule (user, 2.21.1):** the recorder saves what the user really did. Anything it infers (renumber from typed numbers: two choices, Number in order / Leave it out, never "same value on all" because numbers are IDs; the team numbers in **Identification Number**, the default parameter; stacks / DPs are numbered by picking runs (`select_path`: two clicks per run, first + last pipe, Esc ends; one number per run; only the route between the clicks, because FVM stacks combine into drainage at the transfer level); split every N from equal cuts, align / dedupe from tag moves or deletes) is a `suggest` step, asked at Stop; No or closing keeps the literal action. Never add steps the user didn't do or confirm, and never delete elements the user hasn't seen without showing the count and asking (tag_dedupe asks per view). New bulk-changing steps must respect the same idea.
- **Toggle macros:** the same key turns it back.
- **Key slots** Macro Key 1–9 (`SLOT_COUNT = 9`, one button each so every key can have a Revit shortcut); macros can be exported and imported.

## 5. Linked Models panel (folder `Links.panel`)

- **Link Down / Link Up:** "Quick Out of Strata / In Strata".
  - **Out of strata:** this level or one level **down** only.
  - **In strata:** this level or one level **up** only.
  - The locked button greys out in every scenario.
- **HOME** = the linked plan the view shows before pressing anything (By host view → matching level number, e.g. LEVEL 10 → A10).
- **Multi-building links (A/B):** stay in the chosen building, never jump.
- **Temporary View Properties:** the switch happens inside them.
- **In / out of strata** is asked once per view **Sub-Discipline**, taken from the view-name code:

  | Code | Sub-Discipline |
  |---|---|
  | PS | Pressure (water) |
  | PE | Penetration |
  | FCP | Fire Collar Plan |
  | GS | Gravity |
  | SC | Schematics |
  | IP | Irrigation |
  | CP | Coverage Plan (fire hose reel throw) |

  An unknown `CODE_1234_` prefix counts as its own Sub-Discipline. Otherwise the Sub-Discipline parameter is used.
- **Linked models to switch:** asked once per project (Shift+Click to change).
- **Match Link Settings:** copies Revit Links visibility, Underlay and Halftone from a source view to the selected views. It's a trick (copy the whole tab, then put back each view's own Display Settings at once), fully automatic: **each view keeps its own linked view** (Level 2 stays on the Level 2 linked plan). It asks **"also tick the same linked models?"**: yes = ticks follow the source and By host view rows follow too, By linked view rows keep each level's own XA view; no = only Underlay and Halftone (Revit's copy also carries the ticks, so each view's own ticks are put back straight away). No manual backup or restore. The source list puts the **active view** first, then the last used, and only lists views of the same kind as the targets. Nothing else changes, and it's one Undo step.

## 5a. Typical Levels panel (folder `Typical Levels.panel`, beta)

- **Typical Level QA** came from the standalone TypicalQA extension (lib package `lib/typicalqa`, buttons **Reference CAD** and **Clear Reference**). The standalone version is retired: users delete `TypicalQA.extension`.
- **Reference CAD:** exports the reference view (a throwaway duplicate) to DWG and links it view-only into each target view, coloured. Everything it adds is named `QAREF_`.
- **Clear Reference** removes every `QAREF_` overlay, link type, colour override and temp drawing.
- **Hooks** `doc-opened.py` (purges leftovers) and `doc-syncing.py` (keeps them out of central) ship in `hooks/` and run even if the tool is not chosen, so leftovers from a colleague's model are still caught. Both do one cheap collector pass and import `typicalqa` only when a `QAREF_` overlay exists.
- More than 10 target views: asks first, then a pyRevit progress bar with Cancel; views already done stay done (one Undo).
- A view whose template controls V/G is coloured inside **Temporary View Properties** (house rule 3). The views the tool turned purple are remembered per user (`temp_views` in its prefs.json), and Clear Reference puts only those back to normal, once no overlay is left. A view that was already purple keeps its border; the report says its colour goes when it is restored.
- The sync hook offers to **stop the sync** (the event is cancellable) when overlays are left; it stays quiet while Safe Sync syncs (AppDomain flag `ABOLBEIL_SAFE_SYNC`).

## 5b. Sync panel (folder `Sync.panel`, beta)

- **Safe Sync is one click and asks nothing in the normal case** (owner's decision). A window opens only when something needs the user; otherwise one toast.
- Order (`lib/abolbeil_sync.py`): pause a macro recording (recording.json moved to `recording.json.safesync`, put back in `finally`) -> close open views except the active one (setting, on by default) -> remove `QAREF_` overlays (any borrowed by others: sync anyway, name the owner) -> purple-border views: record a V/G snapshot (`am.vg_snapshot`), the temporary template id and Link Down/Up memory, take the border off -> count warnings -> sync -> put the border back (temporary template if there was one), re-apply `am.vg_diff(now, recorded)` with `am.apply_view_step`, restore link memory, refresh buttons -> reopen views -> resume recording -> result.
- Views are always put back, even if the sync fails or is cancelled.
- Sync: save local before and after, relinquish (setting), comment from `abolbeil_synclog` (tools that ran since the last sync, from transaction names in doc-changed), lock callback gives up after 3 minutes (`CentralModelContentionException` -> plain message).
- Warnings: counted per **warning type** (`GetFailureDefinitionId().Guid`), never per message text: Revit puts element names in the text ("CW 1000: ..."), which gave 11,000+ entries (1.8 MB) in 2.18.0-2.18.8. The baseline lives in `sync_warnings.json`, which no hook reads; `sync_state.json` (read by doc-changed on every change) must stay tiny. Additions are listed, never blocking.
- Tabs: `UIView.Close()` can say no without an error; Safe Sync checks its result and which tabs are still open, and names any kept-open tab in the result and in errors.log. Revit doesn't repaint during a sync, so after closing tabs Safe Sync lets the window repaint once (WPF dispatcher at Background priority, WinForms DoEvents as fallback; the plan itself is not redrawn) - owner's decision, so users see the tabs close.
- Hooks: `doc-changed` notes tool names and shows the reminder toast (workshared only, at most every 30 minutes, default after 45 minutes); `doc-opened` starts the reminder clock; `doc-synced` resets it after any successful sync. The sync hook stays quiet while Safe Sync syncs (AppDomain flag `ABOLBEIL_SAFE_SYNC`).
- Shift+Click: comment (prefilled) and settings: close/reopen views (on, owner's decision), reminder (on), give back what I borrowed (on).
- Wording rule: say "purple border" next to "Temporary View Properties".
- Can't be brought back: Underlay (API), "Custom" link display settings.

## 6. Names

- **Change Level Reference** has a **Use active view's level** button (greyed out for views with no level).
- **"Change Level Reference"**, not "Fix Level": on the button, in windows, the Undo step and the website. The folder stays `Fix Level.pushbutton`.
- **Panel title "Linked Models"**; the strata tool is called "Quick Out of Strata / In Strata".
- **About is always the last panel** on the Abolbeil tab.
- **Panels with a display title** (`title:` in their `bundle.yaml`, e.g. Links.panel → "Linked Models"): list them in the tab layout under **both** the folder name and the title. pyRevit matches the title; an unmatched panel jumps to the end, after About.
- **Never rename a released tool's folder or `id`.** Keyboard shortcuts and saved choices depend on them. Only titles may change.

## 7. Updates

- **Auto-updater (built in, silent):**
  1. waits until Revit is ready, plus 1 minute;
  2. downloads in the background, then installs while Revit is idle;
  3. checks SHA-256, rolls back on failure, uses a lock file;
  4. checks at most every 6 hours.
- **After installing:** ask **Reload pyRevit now / Later**.
- **Scope:** updates the whole extension (Piping, Levels, Macros, Linked Models, About).
- **Git installs** are left alone.

## 8. Choosing tools

- **Website picker:** "Choose your tools" downloads only the ticked tools. All ticked gives the normal full zip.
- **In Revit:** **About › Choose Tools** changes the choice later.
- **Files:**
  - `selection.json` in the extension folder holds `tools` (chosen) and `known` (tools that existed then). Updates keep it.
  - `tools.json` lists the optional tools. Each tool has an `id`, a `name`, a `panel`, and either `button`, `buttons` or neither (which means the whole panel), plus `beta`, `about` and `about_ar`.
  - The website reads the same list as `abolbeil-tools-list.json`. Copy it with each release.
- **New tools:**
  - Users with everything get them automatically.
  - Users with their own set are asked once (**Add to my ribbon / Not now**).
- **Always installed:** `lib`, `hooks`, `startup.py` and the About panel. A tool may only import from `lib`.
- **Current optional tools:** Change Pipe Type, Multi Pipe Draw, Change Level Reference, Macros, Quick Out of Strata / In Strata, Match Link Settings, Typical Level QA (beta, id `typical_qa`, whole `Typical Levels` panel), Safe Sync (beta, id `safe_sync`, whole `Sync` panel).

## 9. Website (abolbeil.com)

- **Languages:** bilingual. English at the root, Arabic in `ar/`. Arabic text wraps English terms in `<bdi>`.
- **Demos:** vanilla JS/SVG, no frameworks. External libraries come only from cdnjs (JSZip for the picker).
- **Checks:** no page errors, no sideways scroll on mobile. Look at both languages after layout changes.

## 10. Where the tools keep settings (per user)

In `%APPDATA%\pyRevit\AbolbeilMacros\`:

| File | What |
|---|---|
| `macros\*.json` | saved macros |
| `key_slots.json` | Macro Key 1–9 assignments |
| `quick_macro.txt` | macro run by Play Quick |
| `recording.json` | recording in progress |
| `snapshots\` | VV snapshots used while recording |
| `link_settings.json` | per project: linked models, in/out of strata per Sub-Discipline, building |
| `link_memory.json` | Link Down/Up position per view and link |
| `match_links_last.json` | last source view of Match Link Settings, per project |
| `safe_sync.json` | Safe Sync settings (close views, reminder, give back) |
| `sync_state.json` | per model: tools run since the last sync, last sync/open time (read by a hook: keep it tiny) |
| `sync_warnings.json` | per model: warnings by type after the last Safe Sync |
| `errors.log` | errors for troubleshooting |
| `play.log` | one line per played view: which views, temporary mode before/after |

Typical Level QA keeps its per-project choices in `%APPDATA%\QuestTypicalQA\prefs.json` and temporary drawings in `%TEMP%\QuestTypicalQA\` (kept from the standalone tool so existing choices survive). Updater state and log are kept in the updater's own folder. Multi Pipe Draw keeps `_prefs.json` next to its script, so removing the tool resets it.
