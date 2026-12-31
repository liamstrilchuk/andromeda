/**
 * Handles the hold-Escape-to-exit gesture in the reader view,
 * including the progress indicator animation and text-editing guards.
 */
class EscapeHoldController {
	constructor({ duration = 500, onComplete, onDismissModal, isTransitioning }) {
		this.duration = duration;
		this.onComplete = onComplete;
		this.onDismissModal = onDismissModal;
		this.isTransitioning = isTransitioning;

		this.active = false;
		this.startTime = 0;
		this.timer = null;
		this.frame = null;
		this.exitTriggered = false;
	}

	isEditingText() {
		const active = document.activeElement;
		if (!active) {
			return false;
		}
		const tag = active.tagName.toLowerCase();
		return tag === "textarea" || tag === "input" || active.isContentEditable;
	}

	reset() {
		this.cancel();
		this.exitTriggered = false;
	}

	onKeyDown(event) {
		if (event.key !== "Escape") {
			return;
		}
		if (event.repeat || this.active || this.exitTriggered || this.isTransitioning()) {
			return;
		}
		if (this.isEditingText()) {
			return;
		}

		// Close any open modal before starting the reader exit hold gesture.
		const infobox = reader.util.loadElem("#infoBoxContainer");
		if (infobox) {
			this.onDismissModal();
			return;
		}

		this.start();
	}

	onKeyUp(event) {
		if (event.key === "Escape") {
			this.cancel();
		}
	}

	start() {
		this.active = true;
		this.startTime = performance.now();

		const indicator = reader.util.loadElem("#escapeHoldIndicator");
		const progress = reader.util.loadElem("#escapeHoldProgress");
		if (indicator) {
			indicator.classList.add("visible");
		}
		if (progress) {
			progress.style.width = "0%";
		}

		const updateProgress = () => {
			if (!this.active) {
				return;
			}
			if (this.isEditingText()) {
				this.cancel();
				return;
			}
			const elapsed = performance.now() - this.startTime;
			const ratio = Math.min(elapsed / this.duration, 1);
			if (progress) {
				progress.style.width = `${ratio * 100}%`;
			}
			if (ratio >= 1) {
				this.complete();
				return;
			}
			this.frame = window.requestAnimationFrame(updateProgress);
		};

		this.frame = window.requestAnimationFrame(updateProgress);
		this.timer = window.setTimeout(() => {
			if (this.active) {
				this.complete();
			}
		}, this.duration);
	}

	cancel() {
		if (!this.active && !this.timer && !this.frame) {
			return;
		}
		this.active = false;
		if (this.timer) {
			window.clearTimeout(this.timer);
			this.timer = null;
		}
		if (this.frame) {
			window.cancelAnimationFrame(this.frame);
			this.frame = null;
		}
		const indicator = reader.util.loadElem("#escapeHoldIndicator");
		const progress = reader.util.loadElem("#escapeHoldProgress");
		if (indicator) {
			indicator.classList.remove("visible");
		}
		if (progress) {
			progress.style.width = "0%";
		}
	}

	complete() {
		if (!this.active || this.exitTriggered) {
			return;
		}
		this.exitTriggered = true;
		this.cancel();
		this.onComplete();
	}
}
