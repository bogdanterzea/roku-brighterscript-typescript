import {
    type IStreamingSegmentInfo,
    Tween,
    VideoContentNode,
    type VideoRef,
    VideoSeekMode,
    type VideoState
} from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { FocusBoundary, onPress, RootFocusBoundary, useFocusable, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel, type StatusState } from "../../components/status-panel";
import { Text } from "../../components/text";
import { deviceDrawsEffects, sharedEffect } from "../../lib/effects";
import { useAlive, useHost } from "../../lib/lifecycle";
import { screenDescriptor } from "../../lib/screen";
import { readResumePosition, saveResumePosition } from "../../lib/store";
import { colors, formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsPlayerScreen");
type Inputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[0];
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];

// The only resource in the app that does not come from PokeAPI, which has no video.
const STREAM = {
    title: "Big Buck Bunny",
    url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    streamFormat: "hls",
    resumeKey: "big-buck-bunny"
} as const;

const RESUME_THRESHOLD = 10;
const SEEK_SECONDS = 10;
const SKIP_SECONDS = 30;
const HIDE_AFTER_MS = 4000;
const SAVE_EVERY_MS = 10000;
const TRACK_X = 96;
const TRACK_WIDTH = 1728;

const HINTS = [
    { key: "OK", label: "Play or pause", x: 0, keyWidth: 64 },
    { key: "LEFT / RIGHT", label: "Seek 10 s", x: 272, keyWidth: 168 },
    { key: "REW / FWD", label: "Seek 30 s", x: 598, keyWidth: 136 },
    { key: "BACK", label: "Leave", x: 892, keyWidth: 88 }
];

const surfaceId: object = {};
const promptRegion: object = {};
const resumeId: object = {};
const retryId: object = {};
// Empty on purpose: the root moves focus only through setFocus, never on a directional key.
const noNavigation = new Map<object, Record<string, object>>();

type Mode = "starting" | "prompt" | "playing" | "error";

interface Rendition {
    width: number;
    height: number;
    bitrate: number;
}

function formatClock(seconds: number): string {
    const whole = Math.max(0, Math.floor(seconds));
    const remainder = whole % 60;
    return `${Math.floor(whole / 60)}:${remainder < 10 ? "0" : ""}${remainder}`;
}

function formatBitrate(bitsPerSecond: number): string {
    return `${(Math.floor(bitsPerSecond / 100000) / 10).toFixed(1)} Mbps`;
}

// Holds focus while the video plays and turns every remote key into a player action.
function KeySurface(props: { onKey: (key: string) => void }) {
    const press = (key: string) => onPress(() => props.onKey(key));
    const { ref } = useFocusable({
        focusId: surfaceId,
        onKey: {
            OK: press("OK"),
            play: press("play"),
            left: press("left"),
            right: press("right"),
            rewind: press("rewind"),
            fastforward: press("fastforward"),
            up: press("up"),
            down: press("down"),
            replay: press("replay"),
            options: press("options"),
            back: press("back")
        }
    });
    return <group ref={ref} />;
}

interface SessionVideoProps {
    session: number;
    startAt: number;
    onReady: (video: VideoRef) => void;
    onState: (state: VideoState) => void;
    onPosition: (seconds: number) => void;
    onDuration: (seconds: number) => void;
    onSegment: (segment: IStreamingSegmentInfo) => void;
    onErrorMsg: (message: string) => void;
    onErrorCode: (code: number) => void;
}

// One Video node per playback session. `play` is sent once the node is mounted: written as a
// `control="play"` prop at creation it was ignored on Roku OS 16.0.4 and the node stayed in state
// "none". The bridge delivers position and duration in milliseconds; seek and playStart take seconds.
function SessionVideo(props: SessionVideoProps) {
    let video: VideoRef | undefined;
    onMount(() => {
        if (video === undefined) return;
        props.onReady(video);
        video.play();
    });
    return (
        <video
            id={`video-${props.session}`}
            onState={props.onState}
            onPosition={milliseconds => props.onPosition(milliseconds / 1000)}
            onDuration={milliseconds => props.onDuration(milliseconds / 1000)}
            onStreamingSegment={props.onSegment}
            onErrorMsg={props.onErrorMsg}
            onErrorCode={props.onErrorCode}
            ref={node => (video = node as VideoRef)}
            width={1920}
            height={1080}
            enableUI={false}
            seekMode={VideoSeekMode.Accurate}
            notificationInterval={0.5}
            content={
                <VideoContentNode
                    title={STREAM.title}
                    url={STREAM.url}
                    streamFormat={STREAM.streamFormat}
                    playStart={props.startAt}
                />
            }
        />
    );
}

function PlayerContent(props: { inputs: Inputs; outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();
    const [mode, setMode] = createSignal<Mode>("starting");
    const [session, setSession] = createSignal(0);
    const [state, setState] = createSignal<VideoState>("none");
    const [position, setPosition] = createSignal(0);
    const [duration, setDuration] = createSignal(0);
    const [seekTarget, setSeekTarget] = createSignal(-1);
    const [overlayShown, setOverlayShown] = createSignal(true);
    const [resumeFrom, setResumeFrom] = createSignal(0);
    const [firstFrameMs, setFirstFrameMs] = createSignal(-1);
    const [rendition, setRendition] = createSignal<Rendition | undefined>(undefined);
    const [errorMsg, setErrorMsg] = createSignal("");
    const [errorCode, setErrorCode] = createSignal(0);
    const [overlay, setOverlay] = createSignal<DomNode | undefined>(undefined);
    let video: VideoRef | undefined;
    let startAt = 0;
    let startedAt = 0;
    let leaving = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    const shownPosition = () => (seekTarget() >= 0 ? seekTarget() : position());

    const scheduleHide = () => {
        clearTimeout(hideTimer);
        if (mode() !== "playing" || state() !== "playing") return;
        hideTimer = setTimeout(() => {
            if (mode() === "playing" && state() === "playing") setOverlayShown(false);
        }, HIDE_AFTER_MS);
    };

    const showOverlay = () => {
        setOverlayShown(true);
        scheduleHide();
    };

    const startPlayback = (fromSeconds: number) => {
        startAt = fromSeconds;
        startedAt = performance.now();
        setPosition(fromSeconds);
        setSeekTarget(-1);
        setFirstFrameMs(-1);
        setState("none");
        setMode("playing");
        // A new session mounts a new Video node, so a retry starts from a clean player.
        setSession(session() + 1);
        showOverlay();
    };

    const savePosition = () => {
        if (mode() !== "playing" || state() === "finished") return;
        void saveResumePosition(STREAM.resumeKey, Math.floor(shownPosition()));
    };

    // Saved before stopping: a stopped Video reports position 0.
    const leave = () => {
        if (leaving) return;
        savePosition();
        leaving = true;
        clearTimeout(hideTimer);
        video?.stop();
    };

    // After an error the Video node goes on to report "finished", which must not clear the resume point.
    const onVideoState = (next: VideoState) => {
        if (mode() === "error") return;
        setState(next);
        if (next === "playing") {
            setSeekTarget(-1);
            if (firstFrameMs() < 0) setFirstFrameMs(performance.now() - startedAt);
        } else if (next === "finished") {
            setPosition(0);
            void saveResumePosition(STREAM.resumeKey, 0);
        } else if (next === "error") {
            setMode("error");
            clearTimeout(hideTimer);
            setOverlayShown(true);
            return;
        }
        showOverlay();
    };

    const onPosition = (seconds: number) => {
        setPosition(seconds);
        if (seekTarget() >= 0 && Math.abs(seconds - seekTarget()) < 2) setSeekTarget(-1);
    };

    // Segments report the rendition being played, so the chip follows adaptive bitrate switches.
    const onSegment = (segment: IStreamingSegmentInfo) => {
        if (segment.width > 0)
            setRendition({ width: segment.width, height: segment.height, bitrate: segment.segBitrateBps });
    };

    const togglePause = () => {
        const current = state();
        if (current === "playing" || current === "buffering") video?.pause();
        else if (current === "paused") video?.resume();
        else if (current === "finished") startPlayback(0);
    };

    // Presses arrive faster than the player reports its new position, so they add up on the target.
    const seekBy = (seconds: number) => {
        const current = state();
        if (duration() <= 0 || !(current === "playing" || current === "paused" || current === "buffering")) return;
        const target = Math.min(Math.max(shownPosition() + seconds, 0), duration() - 1);
        setSeekTarget(target);
        video?.seekTo(target);
    };

    const onKey = (key: string) => {
        if (key === "back") {
            leave();
            host.close();
            return;
        }
        if (mode() !== "playing") return;
        showOverlay();
        if (key === "OK" || key === "play") togglePause();
        else if (key === "left") seekBy(-SEEK_SECONDS);
        else if (key === "right") seekBy(SEEK_SECONDS);
        else if (key === "rewind") seekBy(-SKIP_SECONDS);
        else if (key === "fastforward") seekBy(SKIP_SECONDS);
    };

    createEffect(
        on(mode, current => {
            if (current === "prompt") focus.setFocus(promptRegion);
            else if (current === "error") focus.setFocus(retryId);
            else focus.setFocus(surfaceId);
        })
    );

    createEffect(
        on(
            () => props.inputs.isActive ?? false,
            active => {
                if (active || leaving) return;
                const current = state();
                if (current === "playing" || current === "buffering") video?.pause();
                savePosition();
            },
            { defer: true }
        )
    );

    onMount(() => {
        void readResumePosition(STREAM.resumeKey).then(saved => {
            if (!alive()) return;
            if (saved > RESUME_THRESHOLD) {
                setResumeFrom(saved);
                setMode("prompt");
            } else {
                startPlayback(0);
            }
        });
    });

    const saveTimer = setInterval(() => {
        if (state() === "playing") savePosition();
    }, SAVE_EVERY_MS);
    onCleanup(() => {
        clearInterval(saveTimer);
        clearTimeout(hideTimer);
        video?.stop();
    });

    const status = (): StatusState => {
        if (mode() === "error") return "error";
        if (mode() !== "playing") return "hidden";
        return state() === "buffering" || state() === "none" ? "loading" : "hidden";
    };
    const statusMessage = () => {
        if (mode() === "error") return "The stream did not play";
        return firstFrameMs() < 0 ? "Starting the stream…" : "Buffering…";
    };
    const metrics = () => {
        const parts: string[] = [];
        if (firstFrameMs() >= 0) parts.push(`first frame in ${formatMs(firstFrameMs())}`);
        const current = rendition();
        if (current !== undefined) {
            parts.push(`${current.width}×${current.height}`);
            if (current.bitrate > 0) parts.push(formatBitrate(current.bitrate));
        }
        return parts.join("  ·  ");
    };
    const stateText = () => {
        const current = state();
        if (seekTarget() >= 0) return `Seeking to ${formatClock(seekTarget())}`;
        if (current === "playing") return "Playing";
        if (current === "paused") return "Paused";
        if (current === "buffering") return "Buffering";
        if (current === "finished") return "Finished  ·  OK plays it again";
        return "Starting";
    };
    const stateColor = () => {
        const current = state();
        if (seekTarget() >= 0 || current === "paused") return colors.pokeYellow;
        if (current === "playing") return colors.success;
        return colors.textMuted;
    };
    const fraction = () => (duration() > 0 ? Math.min(shownPosition() / duration(), 1) : 0);

    // The gradient is drawn over the node's own colour, so the scrims are transparent where effects
    // draw; elsewhere they keep a flat translucent fill. Angle 180 runs top to bottom.
    const effectsDraw = deviceDrawsEffects();
    const topShade = (
        <effect gradientStyle="linear" gradientColors={["0x080A18F2", "0x080A1800"]} gradientAngle={180} />
    );
    const bottomShade = (
        <effect gradientStyle="linear" gradientColors={["0x080A1800", "0x080A18F2"]} gradientAngle={180} />
    );
    const bar = sharedEffect("bar-5", () => <effect borderRadius={5} />);
    const knob = sharedEffect("circle-14", () => <effect borderRadius={14} />);
    const dot = sharedEffect("circle-8", () => <effect borderRadius={8} />);
    const keyChip = sharedEffect("chip-10", () => <effect borderRadius={10} />);
    const panel = sharedEffect("panel-32-stroke", () => (
        <effect borderRadius={32} borderWidth={2} borderColor={colors.stroke} />
    ));

    return (
        <group>
            <Show when={session()} keyed>
                {currentSession => (
                    <SessionVideo
                        session={currentSession}
                        startAt={startAt}
                        onReady={node => (video = node)}
                        onState={onVideoState}
                        onPosition={onPosition}
                        onDuration={setDuration}
                        onSegment={onSegment}
                        onErrorMsg={setErrorMsg}
                        onErrorCode={setErrorCode}
                    />
                )}
            </Show>
            <group ref={node => setOverlay(node as DomNode)}>
                <rectangle
                    width={1920}
                    height={300}
                    color={effectsDraw ? "0x080A1800" : "0x080A1899"}
                    effect={topShade}
                />
                <ScreenHeader
                    title={STREAM.title}
                    subtitle="video intrinsic + VideoContentNode  ·  overlay driven by signals  ·  resume via getRegistry()"
                    metrics={metrics()}
                />
                <group visible={mode() === "playing"}>
                    <rectangle
                        translation={[0, 680]}
                        width={1920}
                        height={400}
                        color={effectsDraw ? "0x080A1800" : "0x080A18B3"}
                        effect={bottomShade}
                    />
                    <rectangle translation={[96, 828]} width={16} height={16} color={stateColor()} effect={dot} />
                    <Text text={stateText()} size={28} bold translation={[126, 816]} height={40} vertAlign="center" />
                    <rectangle
                        translation={[TRACK_X, 880]}
                        width={TRACK_WIDTH}
                        height={10}
                        color="0xFFFFFF33"
                        effect={bar}
                    />
                    <rectangle
                        translation={[TRACK_X, 880]}
                        width={TRACK_WIDTH * fraction()}
                        height={10}
                        color={colors.pokeYellow}
                        effect={bar}
                    />
                    <rectangle
                        translation={[TRACK_X + TRACK_WIDTH * fraction() - 14, 871]}
                        width={28}
                        height={28}
                        color="0xFFFFFFFF"
                        effect={knob}
                    />
                    <Text text={formatClock(shownPosition())} size={24} translation={[96, 910]} />
                    <Text
                        text={duration() > 0 ? formatClock(duration()) : "-:--"}
                        size={24}
                        color={colors.textMuted}
                        translation={[1524, 910]}
                        width={300}
                        horizAlign="right"
                    />
                    <group translation={[96, 984]}>
                        <For each={HINTS}>
                            {hint => (
                                <>
                                    <rectangle
                                        translation={[hint.x, 0]}
                                        width={hint.keyWidth}
                                        height={40}
                                        color="0xFFFFFF26"
                                        effect={keyChip}
                                    />
                                    <Text
                                        text={hint.key}
                                        size={20}
                                        bold
                                        translation={[hint.x, 0]}
                                        width={hint.keyWidth}
                                        height={40}
                                        horizAlign="center"
                                        vertAlign="center"
                                    />
                                    <Text
                                        text={hint.label}
                                        size={24}
                                        color={colors.textMuted}
                                        translation={[hint.x + hint.keyWidth + 12, 0]}
                                        height={40}
                                        vertAlign="center"
                                    />
                                </>
                            )}
                        </For>
                    </group>
                </group>
            </group>
            <Tween
                targetNode={overlay}
                field="opacity"
                targetValue={overlayShown() ? 1 : 0}
                duration={0.25}
                easeFunction="outQuad"
            />
            <StatusPanel
                state={status()}
                message={statusMessage()}
                detail={mode() === "error" ? `${errorMsg()} (code ${errorCode()})` : ""}
                translation={[0, 420]}
                retryFocusId={retryId}
                onRetry={() => startPlayback(Math.floor(position()))}
            />
            <group translation={[580, 380]} visible={mode() === "prompt"}>
                <rectangle width={760} height={320} color={colors.surface} effect={panel} />
                <Text text="RESUME" size={22} bold color={colors.pokeYellow} translation={[48, 44]} />
                <Text text="Pick up where you left off?" size={34} bold translation={[48, 78]} />
                <Text
                    text="Saved on this Roku and shared by both versions"
                    size={24}
                    color={colors.textMuted}
                    translation={[48, 130]}
                />
                <FocusBoundary focusId={promptRegion} navigation="horizontal" initialFocus={resumeId}>
                    <PillButton
                        focusId={resumeId}
                        text={`Resume from ${formatClock(resumeFrom())}`}
                        width={340}
                        translation={[48, 208]}
                        onSelect={() => startPlayback(resumeFrom())}
                    />
                    <PillButton
                        text="Start over"
                        width={260}
                        translation={[412, 208]}
                        onSelect={() => startPlayback(0)}
                    />
                </FocusBoundary>
            </group>
            <KeySurface onKey={onKey} />
        </group>
    );
}

const TsPlayerScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={surfaceId}
        navigationMap={noNavigation}
    >
        <PlayerContent inputs={inputs} outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsPlayerScreen);
