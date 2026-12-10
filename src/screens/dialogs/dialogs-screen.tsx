import {
    StandardDialog,
    StandardKeyboardDialog,
    StandardMessageDialog,
    StandardPinPadDialog,
    StandardProgressDialog
} from "@roku-sdk/components";
import { FocusBoundary, ModalBoundary, useFocusActions, useModal } from "@roku-sdk/navigation";
import { createEffect, createSignal, For, Show } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { clock, formatMs } from "../../lib/format";
import { useAlive, useHost } from "../../lib/lifecycle";
import { numberLabel, pokeApi, POKEDEX_SIZE, urls } from "../../lib/poke";
import { defineScreen, type ScreenProps } from "../../lib/screen";
import { colors } from "../../lib/theme";
import { type DialogKind, INITIAL_RESULT, type KindId, KINDS, PIKACHU, type Result, STARTERS } from "./dialog-kinds";
import { healId, PokemonCenterOverlay } from "./pokemon-center-overlay";
import { ResultPanel } from "./result-panel";

const PROGRESS_COUNT = 10;
const HISTORY_ROWS = 3;
const CORRECT_PIN = "1234";
const PIN_PROMPT = ["Enter the four-digit PIN. (It is 1234.)"];
const TOAST_TEXT = "Pikachu used Thunderbolt! It's super effective.";

const menuRegion: object = {};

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

function DialogsContent(props: ScreenProps) {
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

    // Seen on Roku OS 16.0.4: after Back closes a dialog it reports opened once more while it is
    // torn down, which would count a second dialog and time it from the original press.
    const onOpened = () => {
        if (settled) return;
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
                <PokemonCenterOverlay onChoice={finishOverlay} />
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

export default defineScreen("TsDialogsScreen", { initialFocus: menuRegion }, DialogsContent);
