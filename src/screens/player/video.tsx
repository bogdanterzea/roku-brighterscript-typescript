import {
    type IStreamingSegmentInfo,
    VideoContentNode,
    type VideoRef,
    VideoSeekMode,
    type VideoState
} from "@roku-sdk/components";
import { onPress, useFocusable } from "@roku-sdk/navigation";
import { onMount } from "@roku-sdk/solid";

// The only resource in the app that does not come from PokeAPI, which has no video.
export const STREAM = {
    title: "Big Buck Bunny",
    url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    streamFormat: "hls",
    resumeKey: "big-buck-bunny"
} as const;

export const surfaceId: object = {};

// Holds focus while the video plays and turns the remote's playback keys into player actions.
// Back is left to bubble, so the host pops this screen as it does every other.
export function KeySurface(props: { onKey: (key: string) => void }) {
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
            options: press("options")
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
export function SessionVideo(props: SessionVideoProps) {
    let video: VideoRef | undefined;
    const content = (
        <VideoContentNode
            title={STREAM.title}
            url={STREAM.url}
            streamFormat={STREAM.streamFormat}
            playStart={props.startAt}
        />
    );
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
            content={content}
        />
    );
}
