# Pokédex Lab: BrighterScript and TypeScript in one Roku channel

A proof-of-concept Roku channel in which every feature is built twice, once in
[BrighterScript](https://github.com/rokucommunity/brighterscript) and once in TypeScript
on Roku's [RSG 2.0 SDK](https://gitlab.com/rokudev/rsg-sdk), and both live in the same app.
The home screen opens either version of each feature, so the two can be compared on the
same device with the same data from [PokeAPI](https://pokeapi.co).

The app needs **Roku OS 16.0 or later**. It is sideloaded only: during the SDK's beta, an
app that contains TypeScript cannot be published to the Roku Streaming Store without
Roku's approval.

## What is in the app

| Feature | BrighterScript | TypeScript |
|---|---|---|
| Pokédex grid | MarkupGrid, ContentNode paging, shared API worker task | FlexGrid with every row known up front, pages fetched near focus |
| Browse rails | RowList with lazy rows, Timer-driven hero | FlexGrid rows, Tween crossfade hero |
| Pokémon details | Parallel tickets, interpolated stat bars, virtual focus chain | Promises, Tween stat bars, FocusBoundary regions |
| Search | MiniKeyboard, Timer debounce, cached index | DynamicMiniKeyboard, debounced signal, memo filter |
| Favorites | roRegistrySection | getRegistry(): the same section and JSON |
| Dialogs | StandardMessage/Keyboard/PinPad/Progress dialogs, custom overlay | StandardDialog family, ModalBoundary overlay |
| Lists & settings | LabelList, CheckList, RadioButtonList | The same native lists, driven from TypeScript |
| Video player | Video node, custom overlay, resume | `<video>` with VideoContentNode, same overlay |
| Motion | Animation and field interpolators | Tween and animation intrinsics |
| Benchmarks | roTimespan | performance.now() |
| Device & app | roDeviceInfo, roAppInfo, roAppMemoryMonitor | getDeviceInfo(), getAppInfo(), getAppMemoryMonitor() |

Two screens mix the languages on purpose:

- **Battle arena**: a BrighterScript screen hosting a BrighterScript fighter and a TypeScript
  fighter with identical fields. It also measures a field round trip to each.
- **Mixed grid**: a TypeScript screen driving a native MarkupGrid whose cells are the
  BrighterScript `PokemonCard`.

## How the two languages share one app

```
brighterscript/   BrighterScript source: the app shell, the host scene and every BrighterScript screen
src/              TypeScript source: every TypeScript screen, registered as SDK anchor nodes
build/pkg/        bsc output (generated). roku-config.ts points the SDK's staticAssetsDir here
dist-dev/         rk output (generated): the package that is sideloaded
```

1. `bsc` compiles `brighterscript/` into `build/pkg/`, a classic Roku package layout.
2. `rk` copies `build/pkg/` into its bundle unchanged, then adds the TypeScript bundle
   (`source/compiled/index.js`) and `ts_path` to the manifest.
3. On the device, `main.bs` starts the BrighterScript `AppScene`. The TypeScript bundle runs on
   its own thread and registers each screen with `registerAnchorNode`, so to the host a
   TypeScript screen is just another node name for `CreateObject("roSGNode", …)`.

The host knows nothing about which language a screen is written in. Every screen shares the
same fields:

| Field | Direction | Meaning |
|---|---|---|
| `params` | host to screen | What to show, such as `{ id: 25 }` |
| `isActive` | host to screen | `false` while another screen covers this one |
| `navigate` | screen to host | `{ component, params }`: open another screen |
| `closeRequested` | screen to host | Close this screen |
| `toast` | screen to host | Show a short message |

TypeScript screens extend `FocusBoundaryBase` and also take `keyEvent` / `focusActive` and
report `handledKeys`, which is how the SDK routes remote keys into TypeScript. A key a screen
does not claim bubbles up to the host, so Back works the same way on both kinds of screen.

## Repository map

```
brighterscript/
  source/main.bs                 entry point: creates AppScene, forwards roInput deep links
  source/shared/                 Api, Poke (URLs + shapers), Store (registry), Theme, Ui, Routes
  components/app/AppScene        the host: screen stack, Back, deep links, focus guard
  components/base/LabScreen      the screen contract every BrighterScript screen extends
  components/api/                PokeApiWorker task and its ApiTicket
  components/widgets/            LabButton, ScreenHeader, StatusPanel, PokemonCard, MiniCard, TypeChips, Toast
  components/screens/<feature>/  Bs*Screen per feature, plus the hybrid demos
src/
  index.ts                       registers every TypeScript screen as an anchor node
  lib/                           poke (client + shapers), store, theme, screen contract, lifecycle, effects
  components/                    the TypeScript twins of the widgets
  screens/<feature>/             Ts*Screen per feature
```

## Requirements

- Node.js 24 or later and pnpm 11
- `mksquashfs` (`brew install squashfs`), which `rk` uses to build the sideload package
- A Roku device on Roku OS 16.0+ with developer mode enabled

## Getting started

```bash
pnpm install
rk device add <roku-ip> --name my-roku --password-stdin   # stores the device outside the repo
rk device set-active my-roku
pnpm dev                                                   # bsc, then rk build + sideload
```

| Script | What it does |
|---|---|
| `pnpm dev` | Compile BrighterScript, build the TypeScript bundle, sideload and launch |
| `pnpm dev:release` | The same with a minified, release-shaped bundle |
| `pnpm build` | Production build into `dist-build/` |
| `pnpm check` | BrighterScript compile, TypeScript type check and both linters |

`pnpm rk update-ai-context --yes` installs the SDK's AI-assistant skills into `.agents/`
(git-ignored).

## Opening a screen directly

During development, `screen=<component>` opens any screen on launch:

```bash
curl -d '' "http://<roku-ip>:8060/launch/dev?screen=TsSearchScreen"
```

## Deep links

`contentId` is a National Pokédex number; `lang=ts` opens the TypeScript details screen.

```bash
curl -d '' "http://<roku-ip>:8060/launch/dev?contentId=25&mediaType=special&lang=ts"
```
