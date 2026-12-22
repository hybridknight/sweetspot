export const IDLE_THROTTLE_DELAY_MS = 5_000;

export type ThrottleWebContents = {
	setBackgroundThrottling(allowed: boolean): void;
	isDestroyed(): boolean;
	on(event: "media-started-playing" | "media-paused", listener: () => void): unknown;
	once(event: "destroyed", listener: () => void): unknown;
	removeListener(event: "media-started-playing" | "media-paused" | "destroyed", listener: () => void): unknown;
};

/**
 * Keep YouTube Music unthrottled while audio is playing (and across brief track
 * transitions), then allow Chromium background throttling once playback stays idle.
 */
export function bindMediaBackgroundThrottling(
	contents: ThrottleWebContents,
	delayMs: number = IDLE_THROTTLE_DELAY_MS,
): () => void {
	let idleTimer: ReturnType<typeof setTimeout> | null = null;

	const clearIdleTimer = () => {
		if (idleTimer === null) return;
		clearTimeout(idleTimer);
		idleTimer = null;
	};

	const setThrottling = (allowed: boolean) => {
		if (contents.isDestroyed()) return;
		contents.setBackgroundThrottling(allowed);
	};

	const onPlaying = () => {
		clearIdleTimer();
		setThrottling(false);
	};

	const onPaused = () => {
		clearIdleTimer();
		idleTimer = setTimeout(() => {
			idleTimer = null;
			setThrottling(true);
		}, delayMs);
	};

	const cleanup = () => {
		clearIdleTimer();
		contents.removeListener("media-started-playing", onPlaying);
		contents.removeListener("media-paused", onPaused);
		contents.removeListener("destroyed", cleanup);
	};

	setThrottling(true);
	contents.on("media-started-playing", onPlaying);
	contents.on("media-paused", onPaused);
	contents.once("destroyed", cleanup);

	return cleanup;
}
