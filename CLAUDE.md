# Working on Pokédex Lab

A Roku channel where every feature exists twice, in BrighterScript (`brighterscript/`) and in
TypeScript on Roku's RSG 2.0 SDK (`src/`), inside one app. Read `README.md` for setup, the
architecture and the repository layout; this file holds the rules and the platform behaviour the
code depends on.

## Rules

- **Parity.** A feature's BrighterScript and TypeScript screens have the same layout, copy and
  behaviour; only the implementation differs. Change both, or say why one differs. Keep the
  techniques listed for the feature in `brighterscript/source/shared/Routes.bs` true.
- **Clean builds.** `pnpm build:bs` reports no errors and no warnings (bslint runs inside bsc);
  `rk dev --no-sideload` passes its type check; `npx eslint "src/**/*.{ts,tsx}"` and `pnpm test`
  pass. `pnpm check` runs all of them except the tests.
- **Device-verified.** A UI change is not done until it has been seen on a Roku: open the screen
  in both languages, press Back, reopen it from where it is normally reached, and for anything
  that loads data run it once with `failRequests=1` and press OK on Try again.
- **Comments only for a non-obvious why:** a platform quirk, an API oddity, a deliberate
  workaround. No file-top summaries on screens, no comments that restate the code, no section
  banners. Name things for what they hold; no single-letter names except loop indices.
- **No secrets in the repo.** The Roku's developer password lives in `~/roku-dev-config.json`.
- **Commits:** imperative subject in sentence case without a prefix (`Fix the grid's focus ring`),
  a body that says what changed and why.

## Commands

```bash
pnpm install
pnpm dev                     # bsc + rk build + sideload + launch
pnpm build:bs                # BrighterScript only
rk dev --no-sideload         # full build, no device
rk dev --no-build            # sideload the last build again
pnpm test                    # Jest
pnpm check                   # bsc, type check, bslint, eslint
pnpm rk update-ai-context --yes   # Roku's SDK skills into .agents/ (git-ignored); read them
```

Roku's own guidance for the TypeScript SDK is in `.agents/skills/roku-sdk-*/SKILL.md` after that
last command, and the SDK sources with their TSDoc are in `node_modules/@roku-sdk/*/src/`. Read
them before using an SDK API you have not used in this repo.

## On the device

| Need | How |
|---|---|
| Open any screen | launch parameter `screen=<Component>`, e.g. `curl -d '' "http://<ip>:8060/launch/dev?screen=TsGridScreen"` |
| Error states | `failRequests=N`: the next N network requests fail in both clients |
| Deep link | `contentId=<1..1025>&mediaType=special`, plus `lang=ts` for the TypeScript screen |
| Keys | `curl -d '' http://<ip>:8060/keypress/<Key>` |
| Log | `nc <ip> 8085`; BrightScript crashes print `BrightScript Micro Debugger` |
| Focus | `curl http://<ip>:8060/query/app-ui`, look for `focused="true"` |
| Video | `curl http://<ip>:8060/query/media-player`; the video plane is never in screenshots |

## How the pieces fit

- `AppScene` (BrighterScript) owns the screen stack and the Back key for every screen. It creates
  BrighterScript screens and TypeScript anchor nodes the same way, with `CreateObject`.
- Screen contract: `params`, `isActive` in; `navigate`, `closeRequested`, `toast` out. BrighterScript
  screens extend `LabScreen`; TypeScript screens are `defineScreen(name, { initialFocus, navigation },
  Content)` from `src/lib/screen.tsx`, and `Content` gets `{ inputs, outputs }` (`useHost(outputs)` for
  open/close/toast). The host also sets `closed` on a BrighterScript screen just before removing it;
  TypeScript screens get `onCleanup`.
- Data: BrighterScript screens call `request(url, shape, "callback", context)` (from `LabScreen`; it
  wraps `Api.request` and drops the tickets when the screen closes). TypeScript calls `pokeApi.*`
  and checks `useAlive()` before writing a result into a signal.
- Storage: `Store` (BrighterScript) and `src/lib/store.ts` share one registry section and the same
  JSON. Keep every key lowercase: BrighterScript's `FormatJson` writes unquoted literal keys in
  lowercase.
- Values from the host to the TypeScript runtime go through `TsRuntimeBridge` (`src/runtime/`).

## BrighterScript: behaviour to know

- BrightScript is case-insensitive, and inside a namespace bsc resolves a bare name to a sibling
  namespace member before a local. A `const FOO` and a function `foo()`, or a parameter or local
  variable named like a sibling function (`settings` in `Store`, `colors` in `Theme`), silently
  become references to that function: `Store.saveSettings` once wrote nothing and
  `Theme.dialogPalette` crashed. Never reuse a sibling's name, in any case.
- Reserved words cannot be identifiers: `next`, `step`, `run`, `stop`, `end`, `then`, `goto`.
- bsc 0.73 does not know Roku OS 16's `Effect` node: `' bs:disable-next-line: 1128` alone on the
  line above `CreateObject("roSGNode", "Effect")`; use `Ui.effect()` / `Ui.round()` instead.
- A node-typed field fires its observer again whenever a field of the node it points at changes
  (the API worker marks tickets `accepted` because of this).
- A write made inside an observer callback that would fire that same callback again is dropped,
  not queued. Defer it with a short Timer.
- A Task observes its fields only once its thread runs; anything written before is missed. The API
  worker reads its fields at start-up and drains a backlog of early tickets.
- An array read from a `nodearray` field is fixed-size: copy it before `Push`.
- `setFocus(true)` on a node already in the focus chain does nothing. `LabScreen.focusOn(m.top)`
  releases a focused child first.
- MarkupGrid clips items to its bounds unless `itemClippingRect` makes room for a scaled focus ring;
  RowList ignores `itemClippingRect` (the browse screen wraps cards in a margin component), and
  keeps `focusPercent` 1 on each row's last card (gate the ring on `rowHasFocus`).
- `Float.ToStr()` drops a trailing `.0`: format durations with `Ui.formatMs` / `Ui.oneDecimal`.
  Template strings compile to `bslib_toString` calls; keep them out of tight loops.

## TypeScript: behaviour to know

- Read anchor inputs and props only inside reactive scopes (`createMemo`, `createEffect`, JSX).
  The component body runs once, untracked; never destructure props.
- Use `<For>`, not `.map()`, for anything focusable.
- A native SceneGraph leaf (MarkupGrid, keyboard, LabelList…) inside a TypeScript screen registers
  with `useFocusable` and binds `gainFocus={isFocused() && isActive}`. Without the `isActive` gate a
  covered screen can pull real focus back; the host also re-checks focus 250 ms after each push/pop.
- Omitting `navigation` on a `FocusBoundary` disables arrow-key movement; set it explicitly.
- The SDK's `FocusBoundaryBaseShim` claims every key, Back included, while `handledKeys` is empty,
  and a focus tree reports `{}` whenever the focused leaf claims nothing (a native grid with real
  focus). `defineScreen` substitutes a placeholder key so Back always reaches the host; keep that.
- Writing `null` to an anchor output throws on Roku OS 16.0.4; reset an Object output to `{}`.
- Shared pieces: `src/lib/format.ts` (durations, timecodes, bitrates, `clock()`),
  `src/components/pokemon-grid.ts` (focus strategy, highlight, open-on-select for the FlexGrid
  screens), `src/components/dialog-palette.tsx` (pass one node to every native dialog).
- Build node-valued props (fonts, effects, palettes, content nodes) once, outside the expression that
  reads signals, or they are rebuilt on every change. Effects come from the helpers in
  `src/lib/effects.ts`; one Effect node can back many nodes.
- `createEffect(on(...))` at the very top of an anchor node did not run on the device in
  `TsRuntimeBridge`; a plain `createEffect` did.
- `fetch` resolves on HTTP errors (check `ok`); parse with `JSON.parse(await response.text())`
  (`response.json()` throws outside the promise on bad JSON). The firmware negotiates gzip itself.
  The first request after launch pays TLS setup, so `main()` warms the connection.
- No `timer` intrinsic (use `setTimeout`, cleared in `onCleanup`); `Tween` has no `repeat`.
- Video: `onPosition` / `onDuration` are milliseconds, `seek` / `playStart` seconds; call `play()`
  after mount rather than setting `control="play"` at creation.
- FlexGrid needs `width` and `height` for its focus strategy to scroll; a cell's `focused()` follows
  the grid's position even when the grid lacks focus.
- `getTSHeapInfo()` returns BigInts.

## Out of scope

The Roku Streaming Store will not take this app while the SDK is in beta. PokeAPI's cries are OGG,
which Roku cannot play. The video player's Big Buck Bunny stream is the only non-PokeAPI resource.
