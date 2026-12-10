import {
    StandardDialog,
    StandardKeyboardDialog,
    StandardMessageDialog,
    StandardPinPadDialog,
    StandardProgressDialog
} from "@roku-sdk/components";
import { FocusBoundary, ModalBoundary, RootFocusBoundary, useFocusActions, useModal } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createEffect, createSignal, For, Show } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { sharedEffect } from "../../lib/effects";
import { clock, useAlive, useHost } from "../../lib/lifecycle";
import { numberLabel, pokeApi, POKEDEX_SIZE, urls } from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { colors, formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsDialogsScreen");
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];

const PIKACHU = 25;
const PROGRESS_COUNT = 10;
const HISTORY_ROWS = 3;
const CORRECT_PIN = "1234";
const PIN_PROMPT = ["Enter the four-digit PIN. (It is 1234.)"];
const TOAST_TEXT = "Pikachu used Thunderbolt! It's super effective.";

type KindId = "message" | "confirm" | "keyboard" | "pin" | "progress" | "starter" | "overlay" | "toast";

interface DialogKind {
    id: KindId;
    label: string;
    artId: number;
    backOutcome: string;
    about: string;
    focusId: object;
}

interface Result {
    title: string;
    outcome: string;
    detail: string;
    artId: number;
}

const KINDS: DialogKind[] = [
    {
        id: "message",
        label: "Message",
        artId: PIKACHU,
        backOutcome: "You pressed Back.",
        about: "A native message dialog with a title, a paragraph and one OK button. Back closes it too.",
        focusId: {}
    },
    {
        id: "confirm",
        label: "Confirm",
        artId: PIKACHU,
        backOutcome: "You backed out. Pikachu stays on your team.",
        about: "Two buttons and a decision. The result tells a button press apart from Back.",
        focusId: {}
    },
    {
        id: "keyboard",
        label: "Keyboard",
        artId: PIKACHU,
        backOutcome: "You backed out. No nickname saved.",
        about: "A native keyboard dialog. What you typed is read back when you press Save.",
        focusId: {}
    },
    {
        id: "pin",
        label: "PIN pad",
        artId: 0,
        backOutcome: "You backed out. The door stays locked.",
        about: "A four-digit PIN pad. 1234 opens the door; anything else shows Wrong PIN and lets you try again.",
        focusId: {}
    },
    {
        id: "progress",
        label: "Progress",
        artId: 0,
        backOutcome: "You backed out while the requests were still running.",
        about: "A progress dialog that stays up while 10 Pokémon load in parallel, then closes itself.",
        focusId: {}
    },
    {
        id: "starter",
        label: "Choose your starter",
        artId: 0,
        backOutcome: "You backed out. No starter chosen.",
        about: "A dialog composed from parts: a title, three action cards in an item group, a side card with artwork, and two buttons.",
        focusId: {}
    },
    {
        id: "overlay",
        label: "Custom overlay",
        artId: 113,
        backOutcome: "You pressed Back. The overlay closed and the key went no further.",
        about: "Not a native dialog: a scrim, a rounded panel and two buttons drawn by the screen. It holds focus until you choose or press Back.",
        focusId: {}
    },
    {
        id: "toast",
        label: "Toast",
        artId: PIKACHU,
        backOutcome: "",
        about: "A short message drawn by the host scene, not by this screen. There is nothing to dismiss.",
        focusId: {}
    }
];

const STARTERS = [
    { id: 1, name: "Bulbasaur", type: "Grass" },
    { id: 4, name: "Charmander", type: "Fire" },
    { id: 7, name: "Squirtle", type: "Water" }
];

const INITIAL_RESULT: Result = {
    title: "Nothing yet",
    outcome: "Open a dialog on the left. What you choose, and how long the dialog stayed open, shows up here.",
    detail: "",
    artId: 0
};

const menuRegion: object = {};
const healId: object = {};

const dialogPalette = () => (
    <rsgPalette
        colors={{
            dialogBackgroundColor: colors.surface,
            dialogTextColor: colors.text,
            dialogItemColor: colors.text,
            dialogSecondaryTextColor: colors.textMuted,
            dialogSecondaryItemColor: colors.textMuted,
            dialogFocusColor: colors.pokeYellow,
            dialogFocusItemColor: colors.textOnFocus,
            dialogFootprintColor: "0xFFFFFF1F",
            dialogInputFieldColor: colors.surfaceRaised
        }}
    />
);

// Reports which menu button holds focus; it has to sit inside the menu's own boundary.
function MenuFocusWatcher(props: { onFocus: (kind: DialogKind) => void }) {
    const actions = useFocusActions();
    createEffect(() => {
        const focusedId = actions.focusedId();
        const kind = KINDS.find(entry => entry.focusId === focusedId);
        if (kind !== undefined) props.onFocus(kind);
    });
    return null;
}

function ResultPanel(props: { result: Result; about: string; history: string[] }) {
    const panel = sharedEffect("rounded-28", () => <effect borderRadius={28} />);
    const halo = sharedEffect("circle-144", () => <effect borderRadius={144} />);
    return (
        <group translation={[696, 214]}>
            <rectangle width={1128} height={790} color={colors.surface} effect={panel} />
            <Text text="RESULT" size={22} bold color={colors.pokeYellow} translation={[48, 40]} />
            <Text text={props.result.title} size={44} bold width={700} translation={[48, 80]} />
            <Text text={props.result.outcome} size={28} width={700} wrap maxLines={3} translation={[48, 150]} />
            <Text text={props.result.detail} size={24} color={colors.textMuted} width={700} translation={[48, 280]} />
            <rectangle translation={[792, 40]} width={288} height={288} color="0xFFFFFF14" effect={halo} />
            <poster
                translation={[806, 54]}
                width={260}
                height={260}
                loadWidth={260}
                loadHeight={260}
                loadDisplayMode="scaleToFit"
                failedBitmapUri="pkg:/images/placeholder.png"
                opacity={props.result.artId > 0 ? 1 : 0.35}
                uri={props.result.artId > 0 ? urls.artwork(props.result.artId) : "pkg:/images/pokeball.png"}
            />
            <rectangle translation={[48, 368]} width={1032} height={2} color={colors.stroke} />
            <Text text="ABOUT THIS DIALOG" size={22} bold color={colors.pokeYellow} translation={[48, 400]} />
            <Text text={props.about} size={28} width={1032} wrap maxLines={3} translation={[48, 440]} />
            <rectangle translation={[48, 578]} width={1032} height={2} color={colors.stroke} />
            <Text text="EARLIER" size={22} bold color={colors.pokeYellow} translation={[48, 610]} />
            <Show
                when={props.history.length > 0}
                fallback={
                    <Text
                        text="Earlier results appear here."
                        size={24}
                        color={colors.textFaint}
                        translation={[48, 650]}
                    />
                }
            >
                <For each={props.history}>
                    {(line, index) => (
                        <Text
                            text={line}
                            size={24}
                            color={colors.textMuted}
                            width={1032}
                            translation={[48, 650 + index() * 40]}
                        />
                    )}
                </For>
            </Show>
        </group>
    );
}

function CenterOverlay(props: { onChoice: (choice: "heal" | "decline") => void }) {
    const rounded = sharedEffect("rounded-32", () => <effect borderRadius={32} />);
    return (
        <group translation={[460, 310]}>
            <rectangle width={1000} height={460} color={colors.surfaceRaised} effect={rounded} />
            <poster translation={[56, 56]} width={88} height={88} uri="pkg:/images/pokeball.png" />
            <Text text="Welcome to the Pokémon Center" size={40} bold width={776} translation={[176, 60]} />
            <Text
                text="Shall we heal your Pokémon? It only takes a moment."
                size={28}
                width={776}
                wrap
                maxLines={3}
                translation={[176, 128]}
            />
            <Text
                text="Back closes this overlay without reaching the screen behind it."
                size={24}
                color={colors.textMuted}
                width={776}
                translation={[176, 236]}
            />
            <PillButton
                focusId={healId}
                text="Heal them"
                width={300}
                translation={[176, 340]}
                onSelect={() => props.onChoice("heal")}
            />
            <PillButton
                text="No thanks"
                width={300}
                translation={[500, 340]}
                onSelect={() => props.onChoice("decline")}
            />
        </group>
    );
}

function DialogsContent(props: { outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    // Called here, where the nearest boundary is the root that holds both the menu and the overlay.
    const overlay = useModal();
    const [open, setOpen] = createSignal<KindId | null>(null);
    const [focusedKind, setFocusedKind] = createSignal(KINDS[0]);
    const [result, setResult] = createSignal(INITIAL_RESULT);
    const [history, setHistory] = createSignal<string[]>([]);
    const [metrics, setMetrics] = createSignal("");
    const [pinMessage, setPinMessage] = createSignal(PIN_PROMPT);
    const [pin, setPin] = createSignal("");
    const [starter, setStarter] = createSignal(0);
    let active = KINDS[0];
    let settled = true;
    let sincePress = clock();
    let openFor = clock();
    let nativeCount = 0;
    let lastResult: Result | undefined;
    let nickname = "";
    let pinAttempts = 0;
    let progressRun = 0;
    // One palette node for every dialog. Built inside a dialog's props, it was rebuilt whenever
    // any of them changed, once per PIN digit.
    const palette = dialogPalette();

    const record = (next: Result) => {
        const previous = lastResult;
        if (previous !== undefined) {
            setHistory(lines => [`${previous.title}: ${previous.outcome}`, ...lines].slice(0, HISTORY_ROWS));
        }
        lastResult = next;
        setResult(next);
    };

    const settle = (outcome: string, how: string, artId: number) => {
        if (settled) return;
        settled = true;
        record({ title: active.label, outcome, detail: `Open for ${formatMs(openFor())}  ·  ${how}`, artId });
    };

    // Unmounting a dialog closes it natively and retires its onWasClosed, so a button
    // press is reported here and never twice.
    const closeWith = (outcome: string, artId: number) => {
        settle(outcome, "closed with a button", artId);
        setOpen(null);
    };

    const onClosed = () => {
        settle(active.backOutcome, "closed with Back", active.artId);
        progressRun++;
        setOpen(null);
    };

    const onOpened = () => {
        nativeCount++;
        setMetrics(`${active.label} on screen in ${formatMs(sincePress())}  ·  native dialog #${nativeCount}`);
    };

    const startProgress = async () => {
        const run = ++progressRun;
        const first = Math.floor(Math.random() * (POKEDEX_SIZE - PROGRESS_COUNT + 1)) + 1;
        const ids = Array.from({ length: PROGRESS_COUNT }, (_, index) => first + index);
        const elapsed = clock();
        const caught = await Promise.all(
            ids.map(id =>
                pokeApi.pokemon(id).then(
                    loaded => loaded.data.id,
                    () => 0
                )
            )
        );
        if (!alive() || run !== progressRun) return;
        const loadedIds = caught.filter(id => id > 0);
        const failed = PROGRESS_COUNT - loadedIds.length;
        const took = formatMs(elapsed());
        const outcome =
            failed === 0
                ? `Caught ${loadedIds.length} Pokémon, ${numberLabel(first)} to ${numberLabel(first + PROGRESS_COUNT - 1)}, in ${took}.`
                : `Caught ${loadedIds.length} of ${PROGRESS_COUNT} Pokémon in ${took}. ${failed} did not load.`;
        setMetrics(`${PROGRESS_COUNT} requests in parallel  ·  done in ${took}`);
        settle(
            outcome,
            "closed itself when the last request finished",
            loadedIds.length > 0 ? Math.min(...loadedIds) : 0
        );
        setOpen(null);
    };

    const openKind = (kind: DialogKind) => {
        active = kind;
        sincePress = clock();
        if (kind.id === "toast") {
            host.toast(TOAST_TEXT);
            record({
                title: kind.label,
                outcome: `The host scene showed: ${TOAST_TEXT}`,
                detail: "Drawn by the host, not this screen  ·  no focus taken",
                artId: kind.artId
            });
            return;
        }
        settled = false;
        openFor = clock();
        if (kind.id === "overlay") {
            overlay.open();
            return;
        }
        nickname = "";
        pinAttempts = 0;
        setPinMessage(PIN_PROMPT);
        setPin("");
        setStarter(0);
        setOpen(kind.id);
        if (kind.id === "progress") void startProgress();
    };

    const onPinButton = (index: number) => {
        if (index !== 0) {
            closeWith("Cancelled. The door stays locked.", 0);
            return;
        }
        pinAttempts++;
        if (pin() === CORRECT_PIN) {
            closeWith(`PIN accepted on attempt ${pinAttempts}. The door opens.`, 0);
            return;
        }
        setPinMessage([`Wrong PIN (attempt ${pinAttempts}). Try again.`]);
        setPin("");
    };

    const onKeyboardButton = (index: number) => {
        const typed = nickname.trim();
        if (index !== 0) closeWith("Cancelled. No nickname saved.", PIKACHU);
        else if (typed === "") closeWith("No nickname entered. Pikachu keeps its name.", PIKACHU);
        else closeWith(`Pikachu is now called "${typed}".`, PIKACHU);
    };

    const onStarterButton = (index: number) => {
        const chosen = STARTERS[starter()];
        if (index === 1) closeWith(`You chose ${chosen.name}! A great first partner.`, chosen.id);
        else closeWith("Cancelled. No starter chosen.", 0);
    };

    const finishOverlay = (choice: "heal" | "decline" | "back") => {
        if (choice === "heal")
            settle("You chose Heal them. Your team is back to full health.", "closed with a button", active.artId);
        else if (choice === "decline")
            settle("You chose No thanks. Come back any time.", "closed with a button", active.artId);
        else settle(active.backOutcome, "closed with Back", active.artId);
        overlay.close();
    };

    return (
        <group>
            <ScreenHeader
                title="Dialogs"
                subtitle="Standard*Dialog components  ·  StdDlg intrinsics in JSX  ·  RsgPalette  ·  ModalBoundary + useModal overlay"
                metrics={metrics()}
            />
            <Text text="OPEN A DIALOG" size={22} bold color={colors.pokeYellow} translation={[96, 214]} />
            <group translation={[96, 262]}>
                <FocusBoundary focusId={menuRegion} navigation="vertical" initialFocus={KINDS[0].focusId}>
                    <MenuFocusWatcher onFocus={setFocusedKind} />
                    <For each={KINDS}>
                        {(kind, index) => (
                            <PillButton
                                focusId={kind.focusId}
                                text={kind.label}
                                width={520}
                                translation={[0, index() * 84]}
                                onSelect={() => openKind(kind)}
                            />
                        )}
                    </For>
                </FocusBoundary>
            </group>
            <ResultPanel result={result()} about={focusedKind().about} history={history()} />

            <ModalBoundary
                show={overlay.isOpen()}
                focusId={overlay.focusId}
                initialFocus={healId}
                navigation="horizontal"
                dim={colors.scrim}
                onDismiss={() => finishOverlay("back")}
            >
                <CenterOverlay onChoice={finishOverlay} />
            </ModalBoundary>

            <Show when={open() === "message"}>
                <StandardMessageDialog
                    onOpened={onOpened}
                    onButtonSelected={() => closeWith("You pressed OK.", PIKACHU)}
                    onWasClosed={onClosed}
                    palette={palette}
                    title="A wild Pikachu appeared!"
                    message={[
                        "Pikachu stores electricity in the pouches on its cheeks. When it is angry, it lets it all out at once."
                    ]}
                    buttons={["OK"]}
                />
            </Show>
            <Show when={open() === "confirm"}>
                <StandardMessageDialog
                    onOpened={onOpened}
                    onButtonSelected={index =>
                        index === 0
                            ? closeWith("You chose Keep. Pikachu stays on your team.", PIKACHU)
                            : closeWith("You chose Release. Bye bye, Pikachu!", PIKACHU)
                    }
                    onWasClosed={onClosed}
                    palette={palette}
                    title="Release Pikachu?"
                    message={["Pikachu will go back to the wild. This cannot be undone."]}
                    buttons={["Keep", "Release"]}
                />
            </Show>
            <Show when={open() === "keyboard"}>
                <StandardKeyboardDialog
                    onOpened={onOpened}
                    onText={text => {
                        nickname = text;
                    }}
                    onButtonSelected={onKeyboardButton}
                    onWasClosed={onClosed}
                    palette={palette}
                    title="Nickname your Pokémon"
                    message={["What should Pikachu be called?"]}
                    buttons={["Save", "Cancel"]}
                />
            </Show>
            <Show when={open() === "pin"}>
                <StandardPinPadDialog
                    onOpened={onOpened}
                    onPin={setPin}
                    onButtonSelected={onPinButton}
                    onWasClosed={onClosed}
                    palette={palette}
                    title="Pokémon Center PIN"
                    message={pinMessage()}
                    buttons={["OK", "Cancel"]}
                    pin={pin()}
                />
            </Show>
            <Show when={open() === "progress"}>
                <StandardProgressDialog
                    onOpened={onOpened}
                    onWasClosed={onClosed}
                    palette={palette}
                    title="Filling your Pokédex"
                    message={`Catching ${PROGRESS_COUNT} Pokémon…`}
                />
            </Show>
            <Show when={open() === "starter"}>
                <StandardDialog
                    onOpened={onOpened}
                    onButtonSelected={onStarterButton}
                    onWasClosed={onClosed}
                    palette={palette}
                >
                    <stdDlgTitleArea primaryTitle="Choose your starter" />
                    <stdDlgContentArea>
                        <stdDlgTextItem text="Professor Oak has three Pokémon. Which one comes with you?" />
                        <stdDlgItemGroup selectedIndex={starter()}>
                            <For each={STARTERS}>
                                {(entry, index) => (
                                    <stdDlgActionCardItem
                                        onSelected={() => setStarter(index())}
                                        iconType="radiobutton"
                                        iconStatus={starter() === index()}
                                    >
                                        {/* A stdDlgTextItem inside an action card draws nothing on Roku OS 16; a simpleLabel does. */}
                                        <simpleLabel
                                            text={`${entry.name}  ·  ${entry.type}`}
                                            color={colors.text}
                                            fontUri="font:SystemFontFile"
                                            fontSize={30}
                                        />
                                    </stdDlgActionCardItem>
                                )}
                            </For>
                        </stdDlgItemGroup>
                    </stdDlgContentArea>
                    <stdDlgSideCardArea width={320}>
                        <poster
                            translation={[20, 20]}
                            width={280}
                            height={280}
                            loadWidth={280}
                            loadHeight={280}
                            loadDisplayMode="scaleToFit"
                            uri={urls.artwork(STARTERS[starter()].id)}
                        />
                    </stdDlgSideCardArea>
                    <stdDlgButtonArea>
                        <stdDlgButton text="Cancel" />
                        <stdDlgButton text="Choose" />
                    </stdDlgButtonArea>
                </StandardDialog>
            </Show>
        </group>
    );
}

const TsDialogsScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={menuRegion}
    >
        <DialogsContent outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsDialogsScreen);
