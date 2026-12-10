import { type IStreamingSegmentInfo, type VideoRef, type VideoState } from "@roku-sdk/components";
import { useFocusActions } from "@roku-sdk/navigation";
import { createEffect, createSignal, on, onCleanup, onMount, Show } from "@roku-sdk/solid";

import { StatusPanel, type StatusState } from "../../components/status-panel";
import { clock, formatBitrate, formatMs } from "../../lib/format";
import { useAlive } from "../../lib/lifecycle";
import { defineScreen, type ScreenProps } from "../../lib/screen";
import { readResumePosition, saveResumePosition } from "../../lib/store";
import { PlayerOverlay } from "./player-overlay";
import { promptRegion, ResumePrompt } from "./resume-prompt";
import { KeySurface, SessionVideo, STREAM, surfaceId } from "./video";

const RESUME_THRESHOLD = 10;
const SEEK_SECONDS = 10;
const SKIP_SECONDS = 30;
const HIDE_AFTER_MS = 4000;
const SAVE_EVERY_MS = 10000;
const retryId: object = {};

type Mode = "starting" | "prompt" | "playing" | "error";

interface Rendition {
    width: number;
    height: number;
    bitrate: number;
}

function PlayerContent(props: ScreenProps) {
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
    let video: VideoRef | undefined;
    let startAt = 0;
    let sinceStart = clock();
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
        sinceStart = clock();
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

    // After an error the Video node goes on to report "finished", which must not clear the resume point.
    const onVideoState = (next: VideoState) => {
        if (mode() === "error") return;
        setState(next);
        if (next === "playing") {
            setSeekTarget(-1);
            if (firstFrameMs() < 0) setFirstFrameMs(sinceStart());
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
                if (active) return;
                const current = state();
                if (current === "playing" || current === "buffering") video?.pause();
                savePosition();
            },
            { defer: true }
        )
    );

    onMount(() => {
        void readResumePosition(STREAM.resumeKey).then(
            saved => {
                if (!alive()) return;
                if (saved > RESUME_THRESHOLD) {
                    setResumeFrom(saved);
                    setMode("prompt");
                } else {
                    startPlayback(0);
                }
            },
            () => {
                if (alive()) startPlayback(0);
            }
        );
    });

    const saveTimer = setInterval(() => {
        if (state() === "playing") savePosition();
    }, SAVE_EVERY_MS);
    onCleanup(() => {
        clearInterval(saveTimer);
        clearTimeout(hideTimer);
        // Saved before stopping: a stopped Video reports position 0.
        savePosition();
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
            <PlayerOverlay
                shown={overlayShown()}
                controlsShown={mode() === "playing"}
                metrics={metrics()}
                state={state()}
                seekTarget={seekTarget()}
                position={shownPosition()}
                duration={duration()}
            />
            <StatusPanel
                state={status()}
                message={statusMessage()}
                detail={mode() === "error" ? `${errorMsg()} (code ${errorCode()})` : ""}
                translation={[0, 420]}
                retryFocusId={retryId}
                onRetry={() => startPlayback(Math.floor(position()))}
            />
            <ResumePrompt
                visible={mode() === "prompt"}
                resumeFrom={resumeFrom()}
                onResume={() => startPlayback(resumeFrom())}
                onStartOver={() => startPlayback(0)}
            />
            <KeySurface onKey={onKey} />
        </group>
    );
}

export default defineScreen("TsPlayerScreen", { initialFocus: surfaceId }, PlayerContent);
