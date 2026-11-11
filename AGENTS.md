# VGC Team Builder

Shared source of truth for the user's Pokémon Champions roster. The user edits it in the browser UI; agents edit `data/roster.json` directly. The UI polls the file every ~1.5s and reloads when it changes, so both sides always see the same data.

- Run: `npm run dev` (http://localhost:5188, override with `PORT`). Zero dependencies.
- `npm run demo` serves a throwaway copy (http://localhost:5189) built from `data/roster.json` plus a mocked six-turn battle (Whimsicott, Tyranitar, Sylveon, Arcanine; added as a plan if none brings that four) played to the result step (unsaved, with every turn replayable), written to `data/demo/roster.json` (gitignored, rebuilt on every run). Use it to review UI changes without touching the real roster; `ROSTER_FILE` points the server at any roster file. `npm run demo -- --live` stops the mock at the start of turn 3 instead, to try logging a turn.
- The Battle page has Undo (button, Ctrl/⌘+Z) for battle, opponent and picked-plan changes, kept in the tab's memory only; it's cleared when someone else edits the file or a battle is saved.
- Open tabs reload themselves when files in `public/` change (unless you're typing), so the UI never keeps saving with old code.
- Battle math (type chart, stats, damage estimates, one-on-one duels, plan scoring) lives in `public/battle.js` as pure functions; the UI in `public/app.js` only adapts roster/meta data into fighters. Test it with `npm test` (Node's built-in runner, real `meta.json` + roster data). Add a test when you change scoring.
- "Best fit" on a game plan: each lineup member is dueled one-on-one against each opponent's usual Smogon set (damage, Speed, priority, Focus Sash/Sturdy, Intimidate, weather only when its setter is in the duel). Opponents are marked beaten with half HP or less lost / beaten / only with Tailwind / open. Lead pairs also score against the opponent's two most likely leads (plus a small penalty for leading a Tailwind setter into likely Fake Out). Ties go to the higher plan.
- The server refuses UI saves that would overwrite a newer file on disk (409), so agent edits are never clobbered.
- Every UI save snapshots the previous file into `data/history/` (at most one per minute, last 100 kept).

## Editing `data/roster.json` as an agent

- Set `"updatedBy": "agent"` and bump `"updatedAt"` (ISO string) whenever you edit.
- Keep the JSON valid and formatted with 2-space indentation.
- Each Pokémon has `current` (what's in-game now) and an optional `target` (planned changes). VP costs of a plan are computed by the UI from the diff between them, using `settings.costs`.
- `confirmed` tracks which `current` fields the user has verified. Anything not confirmed is an agent guess. When the user tells you a real value, set it in `current` and flip the matching `confirmed` flag to `true`. Never mark a guess as confirmed.
- `status`: `owned` | `home` (transferred from Pokémon HOME, free) | `trial` (7-day loan, can't be trained) | `candidate` (not recruited yet; adds `costs.recruit` to the plan).
- `team.members` is an ordered list of up to 6 Pokémon ids.
- `team.plans` holds bring-4 scenarios: `{ title, when, slots: [lead1, lead2, back1, back2], turn1 }` (slots are Pokémon ids). The Team overview page shows them as lineup cards; prefer adding a scenario over writing lineups into `team.notes`.
- `team.activePlan` is the index of the plan picked for the current battle (or `null`). `opponent` is the list of species names seen at team preview (e.g. `["Garchomp", "Corviknight"]`). With both set, the UI scores each plan against the opponent and shows a matchup grid.
- The Battle page walks through a match: team preview → pick your four (sets `team.activePlan`; Team overview only shows the plans) → their leads → battle → result. Its progress lives in `battle`: `{ step, leads, seen, field: { you, them }, fainted, hp, maxHp, status, turn, log, tailwind, theirTailwind, trickRoom, weather, mega, snapshots, result, note }`.
  - `leads` and `seen` are opponent species names; `field` is who is out right now (up to 2 per side: our ids, their species).
  - Pokémon are tagged `you:<id>` / `them:<species>`. `fainted` lists tags; `hp` maps tags to remaining HP % (missing = 100). The UI shows and takes our HP as real numbers (converted to %), theirs as %.
  - `maxHp` maps our tags to a max HP override (missing = the build's HP). `status` maps tags to `brn` / `par` / `psn` / `tox` / `slp` / `frz`. Paralysis halves Speed and burn halves Attack in the math.
  - `weather` is `null` or `{ kind: sun|rain|sand|snow, turns }` (5 turns). It goes up when a setter enters or a weather move is logged, ticks down at the end of a turn, and is the only weather the battle advice uses.
  - `turn` is the current turn number. `log` holds the moves in the order they happened: `{ turn, by, move, target?, dmg?: { <tag>: { drop, left } } }` (HP % lost and left). Their logged moves replace the guessed Smogon set in the advice. One entry per Pokémon per turn.
  - Our moves can be planned before the turn ("Use suggested" plans the advice in one tap): entries with `planned: true` sit at the end of the current turn's log (priority/Speed order) and have no effect yet. When one happens (✓, or the HP of what it aimed at drops) it loses the flag and moves right after the last thing that happened; ending the turn slots anything still planned in before the first logged move it beats on priority/Speed. Saved battles drop planned entries.
  - The turn card also takes typed notes ("glim toxic spikes, sylv protect, whim moonblast sylv 40, aero in for glim, gyara mega, sug, next"), parsed by `public/quicklog.js` (pure, tested in `test/quicklog.test.mjs`).
 - Camera: another device on the network opens `/capture.html` (the server prints the address), points a webcam at the TV and posts frames to `/api/capture/frame`. The server reads them with Apple Vision (`scripts/ocr.swift`, compiled into `.cache/` on first use, so macOS only) and `public/ocrlog.js` turns the battle text into the same notes ("my garchomp rock slide their gengar 57% their charizard 0%", tested in `test/ocrlog.test.mjs`). They wait in "From the camera" on the turn card until the user logs or dismisses them; nothing is written to the battle on its own. Notes live in server memory and reset on New battle. Over plain http the other device's browser needs `chrome://flags/#unsafely-treat-insecure-origin-as-secure` for the camera. `node scripts/ocr-events.mjs <ocr.jsonl>` replays recorded OCR output.
  - `mega` lists the tags that Mega Evolved (one per side). Before the battle their Pokémon count as Mega when most players use it, and ours when they hold their Mega Stone (also in plan scoring); in battle, a marked one uses its Mega form, and once one on that side is marked or a Pokémon has moved unmarked, the others use their normal form (base types, ability, stats and item).
  - `tailwind` / `theirTailwind` / `trickRoom` are turns left (0 = off; Tailwind starts at 4, Trick Room at 5, both counting the turn they're set) and tick down when a turn ends.
  - `snapshots` holds the state at the start of each turn (`{ turn, field, hp, status, fainted, weather, tailwind, theirTailwind, trickRoom }`, one per turn), taken when the battle starts, when a turn ends, and before a turn's first logged move. The turn tabs replay past turns from them; "Fix this turn" reopens one as it ended, with the later turns parked in `editing: { turn, saved, before }` (the whole battle as it was, and the fixed turn's original end state). Done (End turn while fixing) puts them back, carrying the fix's HP, status, fainted, Tailwind, Trick Room and weather differences forward. Don't edit a battle that has `editing` set.
  - When the user reports a live battle, you can update `battle` (including `log` and `hp`, and a snapshot when you end a turn) so the page follows along.
- `battles` is the battle log: `{ date, result: win|loss, score, plan, lineup, opponent, leads, brought, fainted, mega?, turns, note }` (`turns` is the battle's `log`). The UI appends to it when a battle is saved. Log finished battles here, not in `team.notes`.
- `public/meta.json` holds Smogon usage stats for Champions VGC: per species, its types, top moves (with type and %), abilities, items, how often it leads (`lead`, % of its games), its usual level-50 Speed (`speed`: slow / typical / fast), and how often it Mega Evolves (Megas are merged into the base species, since team preview shows the base form). The UI uses it for opponent autocomplete and to judge their likely attacks. Refresh monthly with `npm run meta`. When advising on a matchup, read the opponent's entries there instead of guessing sets.
- `inventory` holds owned held items, Mega Stones, and Training / Teammate Ticket counts. Item clause: no two team members may hold the same item.
- Trial Pokémon can carry `trialEndsOn` (YYYY-MM-DD); the sidebar shows days left.
- `mega` (optional) is the Mega form: `types`, `ability`, `baseStats`, and a PokéAPI `spriteId` (null falls back to the base sprite).

## Champions mechanics

- Level 50, IVs fixed. Stat points (SP) replace EVs: 66 total, max 32 per stat.
- HP = base + SP + 75. Other stats = floor((base + SP + 20) × nature), with nature 1.1 / 0.9 / 1.
- VP prices vary between sources; they live in `settings.costs` and are editable in the UI.
