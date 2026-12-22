import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindMediaBackgroundThrottling, IDLE_THROTTLE_DELAY_MS } from "./backgroundThrottling";

function createMockContents() {
	const emitter = new EventEmitter();
	let destroyed = false;
	const setBackgroundThrottling = vi.fn();

	return {
		emitter,
		setBackgroundThrottling,
		destroy() {
			destroyed = true;
			emitter.emit("destroyed");
		},
		contents: {
			setBackgroundThrottling,
			isDestroyed: () => destroyed,
			on: emitter.on.bind(emitter),
			once: emitter.once.bind(emitter),
			removeListener: emitter.removeListener.bind(emitter),
		},
	};
}

describe("bindMediaBackgroundThrottling", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("starts throttled, unthrottles on play, and re-throttles after the idle grace period", () => {
		vi.useFakeTimers();
		const { contents, emitter, setBackgroundThrottling } = createMockContents();

		const dispose = bindMediaBackgroundThrottling(contents);
		expect(setBackgroundThrottling).toHaveBeenLastCalledWith(true);

		emitter.emit("media-started-playing");
		expect(setBackgroundThrottling).toHaveBeenLastCalledWith(false);

		emitter.emit("media-paused");
		vi.advanceTimersByTime(IDLE_THROTTLE_DELAY_MS - 1);
		expect(setBackgroundThrottling).toHaveBeenLastCalledWith(false);

		vi.advanceTimersByTime(1);
		expect(setBackgroundThrottling).toHaveBeenLastCalledWith(true);

		dispose();
	});

	it("cancels pending idle throttling when the next track starts playing", () => {
		vi.useFakeTimers();
		const { contents, emitter, setBackgroundThrottling } = createMockContents();

		const dispose = bindMediaBackgroundThrottling(contents);
		emitter.emit("media-started-playing");
		emitter.emit("media-paused");

		vi.advanceTimersByTime(IDLE_THROTTLE_DELAY_MS / 2);
		emitter.emit("media-started-playing");
		vi.advanceTimersByTime(IDLE_THROTTLE_DELAY_MS * 2);

		expect(setBackgroundThrottling).toHaveBeenLastCalledWith(false);
		dispose();
	});

	it("stops touching webContents after destroyed", () => {
		vi.useFakeTimers();
		const { contents, emitter, setBackgroundThrottling, destroy } = createMockContents();

		bindMediaBackgroundThrottling(contents);
		emitter.emit("media-started-playing");
		emitter.emit("media-paused");
		setBackgroundThrottling.mockClear();

		destroy();
		vi.advanceTimersByTime(IDLE_THROTTLE_DELAY_MS * 2);
		expect(setBackgroundThrottling).not.toHaveBeenCalled();
	});
});
