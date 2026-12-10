# Pokédex Lab: BrighterScript and TypeScript in one Roku channel

A proof-of-concept Roku channel in which every feature is built twice, once in
[BrighterScript](https://github.com/rokucommunity/brighterscript) and once in TypeScript
on Roku's [RSG 2.0 SDK](https://gitlab.com/rokudev/rsg-sdk), and both live in the same app.
The home screen opens either version of each feature, so the two can be compared on the
same device with the same data from [PokeAPI](https://pokeapi.co).

The app needs **Roku OS 16.0 or later**. It is sideloaded only: during the SDK's beta, an
app that contains TypeScript cannot be published to the Roku Streaming Store without
Roku's approval.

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

## Deep links

`contentId` is a National Pokédex number; `lang=ts` opens the TypeScript details screen.

```bash
curl -d '' "http://<roku-ip>:8060/launch/dev?contentId=25&mediaType=special&lang=ts"
```
