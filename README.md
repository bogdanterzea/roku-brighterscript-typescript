# Pokédex Lab: BrighterScript and TypeScript in one Roku channel

A proof-of-concept Roku channel in which every feature is built twice, once in
[BrighterScript](https://github.com/rokucommunity/brighterscript) and once in TypeScript on
Roku's [RSG 2.0 SDK](https://gitlab.com/rokudev/rsg-sdk), and both live in the same app. The
home screen opens either version of each feature, so the two can be compared on the same device
with the same data from [PokeAPI](https://pokeapi.co).

![The home screen: each feature has a BrighterScript and a TypeScript button](docs/screenshots/home.jpg)

![The details screen in BrighterScript (left) and TypeScript (right)](docs/screenshots/details-side-by-side.jpg)

> **Status.** Roku OS 16.0 or later only. Sideload only: while the RSG 2.0 SDK is in beta, an app
> that contains TypeScript cannot be published to the Roku Streaming Store, beta channels
> included, without Roku's approval.

## Contents

- [What is in the app](#what-is-in-the-app)
- [Set up a machine](#set-up-a-machine)
- [Run it on a Roku](#run-it-on-a-roku)
- [Everyday commands](#everyday-commands)
- [Testing on the device](#testing-on-the-device)
- [How the two languages share one app](#how-the-two-languages-share-one-app)
- [Repository layout](#repository-layout)
- [Adding a feature](#adding-a-feature)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)
- [Credits](#credits)

## What is in the app

| Feature | BrighterScript | TypeScript |
|---|---|---|
| Pokédex grid | MarkupGrid, ContentNode paging, shared API worker task | FlexGrid with every row known up front, pages fetched near focus |
| Browse rails | RowList with row titles, lazy rows, Timer-driven hero | FlexGrid rows with the row-titles plugin, Tween hero |
| Pokémon details | Parallel requests, interpolated stat bars, one virtual focus chain | Promises, Tween stat bars, FocusBoundary regions |
| Search | DynamicMiniKeyboard, Timer debounce, cached index | DynamicMiniKeyboard, debounced signal, memoised filter |
| Favorites | roRegistrySection | getRegistry(): the same section and JSON |
| Dialogs | Standard dialogs on `scene.dialog`, a StdDlg-composed dialog, a hand-made overlay | StandardDialog components, StdDlg intrinsics, a ModalBoundary overlay |
| Lists & settings | LabelList, CheckList, RadioButtonList | The same native lists, focused through `gainFocus` |
| Video player | Video node, custom overlay, seeking, resume | `<video>` with a VideoContentNode, the same overlay |
| Motion | Animation and field interpolators | Tween and the animation intrinsics |
| Benchmarks | roTimespan | performance.now() |
| Device & app | roDeviceInfo, roAppInfo, roAppMemoryMonitor | getDeviceInfo(), getAppInfo(), getAppMemoryMonitor() |

Two more screens mix the languages on purpose:

- **Battle arena:** a BrighterScript screen drives a BrighterScript fighter and a TypeScript
  fighter through identical fields, and measures a field round trip to each.
- **Mixed grid:** a TypeScript screen drives a native MarkupGrid whose cells are the BrighterScript
  `PokemonCard`.

Favorites, settings, benchmark results and the video's resume position live in one registry
section that both languages read and write.

## Set up a machine

You need:

| Tool | Version | Install |
|---|---|---|
| Node.js | 24 or later (`.nvmrc`) | `nvm install && nvm use`, or `brew install node@24` |
| pnpm | 11 | `corepack enable` (ships with Node), or `npm install -g pnpm@11` |
| mksquashfs | any | macOS `brew install squashfs`; Debian/Ubuntu `sudo apt install squashfs-tools` |
| A Roku | Roku OS 16.0+ | developer mode enabled (below) |

Homebrew's `node@24` is keg-only, so put it first on your PATH:
`export PATH="$(brew --prefix node@24)/bin:$PATH"`.

Then install the dependencies:

```bash
git clone https://github.com/bogdanterzea/roku-brighterscript-typescript.git
cd roku-brighterscript-typescript
pnpm install
npx rk setup --install-cli   # optional: puts a fast `rk` on your PATH
```

### Enable developer mode on the Roku

1. On the Roku remote press **Home ×3, Up ×2, Right, Left, Right, Left, Right**.
2. Note the IP address shown, enable the installer and set a developer password.
3. Check it from your machine: `curl http://<roku-ip>:8060/query/device-info` shows
   `<developer-enabled>true</developer-enabled>` and a `<software-version>` of 16.0 or later.

### Register the Roku with the SDK tooling

```bash
rk device add <roku-ip> --name my-roku --password-stdin   # prompts for the developer password
rk device set-active my-roku
```

The device and its password are stored in `~/roku-dev-config.json`, outside the repository.

## Run it on a Roku

```bash
pnpm dev
```

This compiles the BrighterScript half with `bsc`, type-checks and bundles the TypeScript half with
`rk`, sideloads the package and launches it. The first build also generates the TypeScript
declarations for the SDK's XML components.

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm dev` | BrighterScript build, TypeScript type check and bundle, sideload, launch |
| `pnpm dev:release` | The same with the minified, release-shaped bundle |
| `pnpm build:bs` | BrighterScript only; must report no errors and no warnings |
| `rk dev --no-sideload` | Full build into `dist-dev/` without a device |
| `rk dev --no-build` | Sideload the last build again |
| `pnpm build` | Production build into `dist-build/` |
| `pnpm test` | Jest unit tests |
| `pnpm check` | `bsc`, TypeScript type check, `bslint` and `eslint` |
| `pnpm clean` | Remove every build output |

## Testing on the device

Launch parameters open any screen directly and inject failures, so each state can be reached
without clicking through the app:

```bash
ROKU=<roku-ip>
# Open any screen
curl -d '' "http://$ROKU:8060/launch/dev?screen=TsSearchScreen"
# Make the next N network requests fail in both API clients, to see error states and Try again
curl -d '' "http://$ROKU:8060/launch/dev?screen=BsGridScreen&failRequests=1"
# Deep links: contentId is a National Pokédex number, lang=ts opens the TypeScript screen
curl -d '' "http://$ROKU:8060/launch/dev?contentId=25&mediaType=special&lang=ts"
# The same deep link while the app is already running
curl -d '' "http://$ROKU:8060/input?contentId=25&mediaType=special"
```

| To | Use |
|---|---|
| Press a remote key | `curl -d '' http://$ROKU:8060/keypress/Select` (also Up, Down, Left, Right, Back, Home, Play, Rev, Fwd) |
| Take a screenshot | `rk ecp capture-screen --output screen.png` |
| Read the device log | `nc $ROKU 8085` (TypeScript `console.log` lines are prefixed `[TS]`) |
| See the focused node | `curl http://$ROKU:8060/query/app-ui` and look for `focused="true"` |
| Check video playback | `curl http://$ROKU:8060/query/media-player` (the video plane is not in screenshots) |

Before calling a change done, open each affected screen in both languages, press Back to return,
and open it again from the screen it is normally reached from; for anything that loads data, try
it once with `failRequests=1` and press OK on Try again.

## How the two languages share one app

```
brighterscript/  →  bsc  →  build/pkg/  ┐
                                        ├→  rk  →  dist-dev/pkg-dir/  →  sideload
src/  →  rk (tsc + esbuild)  →  index.js┘
```

1. `bsc` compiles `brighterscript/` into `build/pkg/`, a classic Roku package layout.
2. `rk` copies `build/pkg/` into its bundle unchanged (it is the SDK's `staticAssetsDir`, set in
   `roku-config.ts`), then adds the TypeScript bundle and `ts_path` to the manifest.
3. On the device, `main.bs` starts the BrighterScript `AppScene`. The TypeScript bundle runs on its
   own Hermes thread and registers each screen with `registerAnchorNode`, so to the host a
   TypeScript screen is just another node name for `CreateObject("roSGNode", …)`.

The host does not know which language a screen is written in. Every screen shares these fields:

| Field | Direction | Meaning |
|---|---|---|
| `params` | host → screen | What to show, such as `{ id: 25 }`; arrives after the node is created |
| `isActive` | host → screen | `false` while another screen covers this one |
| `navigate` | screen → host | `{ component, params }`: open another screen |
| `closeRequested` | screen → host | Close this screen |
| `toast` | screen → host | Show a short message |

TypeScript screens extend `FocusBoundaryBase` and also take `keyEvent` and `focusActive` and report
`handledKeys`, which is how the SDK routes remote keys into TypeScript. A key a screen does not
claim bubbles up to the host, so Back works the same way for both languages.

Data comes from PokeAPI through two clients with the same behaviour: requests to the same URL are
joined, results are cached (150 entries) and cut down to what a screen draws before they reach it.
BrighterScript uses one long-lived Task (`PokeApiWorker`); TypeScript calls `fetch` directly,
because Hermes already runs off the render thread.

## Repository layout

```
brighterscript/
  manifest                         channel manifest (rk adds ts_path)
  source/main.bs                   entry point: creates AppScene, forwards roInput deep links
  source/shared/                   Api, Poke (URLs + shapers), Store (registry), Theme, Ui, Routes
  components/app/AppScene          the host: screen stack, Back, deep links, focus guard, testing params
  components/base/LabScreen        the screen contract every BrighterScript screen extends
  components/api/                  PokeApiWorker task and its ApiTicket
  components/home/                 the home screen
  components/widgets/              LabButton, ScreenHeader, StatusPanel, PokemonCard, MiniCard, TypeChips, Toast
  components/screens/<feature>/    Bs<Feature>Screen.xml/.bs, plus files of the same component the screen
                                   imports (BrowseHero.bs, PlayerOverlay.bs…); screens/hybrid holds the mixed screens
  images/                          icons, splash, backdrop, spinner
src/
  index.ts                         registers every TypeScript screen as an anchor node
  lib/screen.tsx                   defineScreen(): the screen contract and its root focus boundary
  lib/                             PokeAPI client and shapers (poke), registry (store), theme, format,
                                   effects, lifecycle (useHost, useAlive), with Jest tests beside them
  components/                      the TypeScript twins of the widgets, plus pokemon-grid (what the
                                   four FlexGrid screens share) and dialog-palette
  screens/<feature>/               <feature>-screen.tsx and the files it is split into
  runtime/                         TsRuntimeBridge: values from the host to the TypeScript runtime
docs/screenshots/                  images for this README
roku-config.ts                     rk configuration (staticAssetsDir = build/pkg)
bsconfig.json, bslint.json         BrighterScript compiler and linter configuration
```

Generated and git-ignored: `build/`, `dist-dev/`, `dist-build/`, `*.xml.d.ts`, `.roku/`, `.agents/`.

## Adding a feature

1. `brighterscript/components/screens/<feature>/Bs<Feature>Screen.xml` extending `LabScreen`, and its
   `.bs` with `import` lines for the shared namespaces it uses.
2. `src/screens/<feature>/<feature>-screen.tsx`: `export default defineScreen("Ts<Feature>Screen",
   { initialFocus, navigation }, Content)` (from `src/lib/screen.tsx`), where `Content` receives
   `{ inputs, outputs }` and renders inside the screen's focus boundary.
3. Register the TypeScript screen in `src/index.ts`, and add a row to `Routes.features()` in
   `brighterscript/source/shared/Routes.bs`, naming the techniques each version uses.
4. Give both versions the same layout, copy and behaviour, a loading state, an error state with
   Try again, and a real measurement in the header's metrics chip.
5. `pnpm check && pnpm test`, then test on the device as described above.

`CLAUDE.md` holds the conventions and the platform quirks the code relies on.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Needs Node.js 24 or later` | Run `nvm use`, or put `node@24` first on your PATH |
| `Missing prerequisite: mksquashfs` | Install squashfs (see the setup table) |
| `rk dev` exits saying no device is active | `rk device add …` then `rk device set-active …` |
| Sideload fails with 401 | Wrong developer password: `rk device update my-roku --password-stdin` |
| Type errors inside `node_modules/@roku-sdk` on a fresh clone | Build once (`rk dev --no-sideload`); it generates the XML type declarations |
| A screen opens as a "… is not built yet" toast | The component name does not exist: check the XML `name` or the `registerAnchorNode` call |
| The app shows nothing after a change | Read the device log (`nc <roku-ip> 8085`); a BrightScript crash prints `BrightScript Micro Debugger` |
| `bsc` reports `Unknown roSGNode 'Effect'` | bsc does not know Roku OS 16's Effect node; put `' bs:disable-next-line: 1128` on the line above |

## Known limitations

- **Sideload only** while the RSG 2.0 SDK is in beta.
- **No Pokémon cries:** PokeAPI serves them only as OGG, which Roku's Audio node cannot play.
- **One non-PokeAPI resource:** the video player streams the public Big Buck Bunny HLS test stream.
- **TypeScript timings are pessimistic:** a sideloaded build runs JavaScript; published apps run
  Hermes bytecode compiled by Roku at publishing.

## Credits

Data and artwork from [PokeAPI](https://pokeapi.co) and its sprite repository. Pokémon and
Pokémon character names are trademarks of Nintendo, Creatures and Game Freak; this is an
unofficial technical test. *Big Buck Bunny* is © Blender Foundation, CC BY 3.0.
