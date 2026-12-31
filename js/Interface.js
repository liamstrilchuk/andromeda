/**
 * Top-level UI coordinator. Manages navigation tabs, reader open/close transitions,
 * theme loading, and delegates individual views and modals to dedicated modules.
 */
class Interface {
	constructor(container, inputManager) {
		this.container = container;
		this.currentView = "library";
		this.isTransitioning = false;
		this.tabTransitionToken = 0;

		this.libraryView = new LibraryView(this);
		this.goalsView = new GoalsView(this);
		this.gutenbergView = new GutenbergView(this);
		this.settingsView = new SettingsView(this);
		this.aboutView = new AboutView(this);
		this.modals = new Modals(this);

		inputManager.addListener("mousedown", event => this.libraryView.onMouseDown(event));
	}

	updateNavActiveState() {
		const navMap = {
			library: "#navLibrary",
			goals: "#navGoals",
			gutenberg: "#navGutenberg",
			settings: "#navSettings",
			about: "#navAbout"
		};

		this.container.querySelectorAll(".navigationBarItem").forEach(elem => {
			elem.classList.remove("currentNavItem");
		});

		const activeSelector = navMap[this.currentView];
		if (activeSelector) {
			const activeElem = this.container.querySelector(activeSelector);
			if (activeElem) {
				activeElem.classList.add("currentNavItem");
			}
		}
	}

	/**
	 * Transitions out the current tab content and prepares the shared .container for a new tab.
	 * Returns null if another tab navigation superseded this one during the exit animation.
	 */
	async prepareTabContainer(viewName, title) {
		const token = ++this.tabTransitionToken;
		this.currentView = viewName;
		reader.util.setTitle(title);
		this.libraryView.closeContextMenu(true);

		const existingMain = this.container.querySelector(".mainHolder");
		const existingContainer = this.container.querySelector(".container");

		if (existingMain && existingContainer) {
			this.updateNavActiveState();
			if (!this.prefersReducedMotion()) {
				existingContainer.classList.remove("tab-enter");
				existingContainer.classList.add("tab-transition", "tab-exit");
				await this.waitForTransition(existingContainer, 140);
				if (token !== this.tabTransitionToken) {
					return null;
				}
				existingContainer.classList.remove("tab-exit");
				existingContainer.classList.add("tab-enter");
			}
			existingContainer.scrollTop = 0;
			return {
				container: existingContainer,
				token,
				animateEnter: !this.prefersReducedMotion()
			};
		}

		this.resetContainer();
		return {
			container: reader.util.loadElem(".container"),
			token,
			animateEnter: false
		};
	}

	async finishTabEnter(container, token, animateEnter) {
		if (!container) {
			return;
		}
		if (!animateEnter || token !== this.tabTransitionToken) {
			container.classList.remove("tab-enter", "tab-transition");
			return;
		}
		await this.nextFrame();
		if (token !== this.tabTransitionToken) {
			return;
		}
		container.classList.remove("tab-enter");
		await this.waitForTransition(container, 220);
		if (token === this.tabTransitionToken) {
			container.classList.remove("tab-transition");
		}
	}

	/**
	 * Rebuilds the main navigation shell (sidebar + .container) from scratch.
	 */
	resetContainer() {
		this.container.applyStyles({
			"height": "100%"
		});
		this.container.clear();
		this.container.innerHTML = `
			<input style="display: none" type="file" accept=".epub" id="fileInput">
			<div class="mainHolder">
				<div class="navigationBar">
					<div class="navigationBarTitle">
						<img src="assets/logo.png" draggable="false">
						<span>Andromeda</span>
					</div>
					<div
						class="navigationBarItem ${this.currentView === "library" ? "currentNavItem" : ""}"
						id="navLibrary">Your Library</div>
					<div
						class="navigationBarItem ${this.currentView === "goals" ? "currentNavItem" : ""}"
						id="navGoals">Reading Goals</div>
					<div
						class="navigationBarItem ${this.currentView === "gutenberg" ? "currentNavItem" : ""}"
						id="navGutenberg">Project Gutenberg</div>
					<div
						class="navigationBarItem ${this.currentView === "settings" ? "currentNavItem" : ""}"
						id="navSettings">Settings</div>
					<div
						class="navigationBarItem ${this.currentView === "about" ? "currentNavItem" : ""}"
						id="navAbout">About</div>
				</div>
				<div class="container"></div>
			</div>
		`;

		const navRoutes = [
			["#navLibrary", "library", () => this.createLibrary()],
			["#navGoals", "goals", () => this.createGoals()],
			["#navGutenberg", "gutenberg", () => this.createGutenberg()],
			["#navSettings", "settings", () => this.createSettings()],
			["#navAbout", "about", () => this.createAbout()]
		];

		for (const [selector, view, handler] of navRoutes) {
			reader.util.loadElem(selector).addEventListener("click", () => {
				if (this.currentView !== view) {
					handler();
				}
			});
		}
	}

	// View delegation methods
	createLibrary(options = {}) { return this.libraryView.render(options); }
	createGoals() { return this.goalsView.render(); }
	createGutenberg(search = "", isSearch = false) { return this.gutenbergView.render(search, isSearch); }
	createSettings(container, isSmall = false) { return this.settingsView.render(container, isSmall); }
	createAbout() { return this.aboutView.render(); }

	// Modal delegation methods
	showBookLoading(fileName) { return this.modals.showBookLoading(fileName); }
	updateBookLoading(data) { return this.modals.updateBookLoading(data); }
	hideBookLoading() { return this.modals.hideBookLoading(); }
	createInfoBox(html, title) { return this.modals.createInfoBox(html, title); }
	closeInfoBox() { return this.modals.closeInfoBox(); }
	openBookmarks() { return this.modals.openBookmarks(); }
	goToBookmark(chapter, anchor, openEditor) { return this.modals.goToBookmark(chapter, anchor, openEditor); }
	openInfoBox(title) { return this.modals.openInfoBox(title); }
	openTOCBox(toc) { return this.modals.openTOCBox(toc); }
	openSettingsBox() { return this.modals.openSettingsBox(); }
	openDeleteDialog(title) { return this.modals.openDeleteDialog(title); }

	/**
	 * Replaces the main shell with the reader viewport and overlay controls.
	 */
	createReader() {
		this.currentView = "reader";
		if (reader.renderer.readerStylesheet) {
			reader.renderer.readerStylesheet.remove();
		}
		this.container.clear();

		const readerElem = reader.util.createElement("div", this.container).setAttributes({ id: "reader" });
		const readerOverlay = reader.util.createElement("div", this.container).setAttributes({ id: "readerOverlay" });

		readerOverlay.innerHTML = `
			<div id="readerOverlayTop">
				<div id="readerOverlayTopLeft">
					<button class="overlayButton" id="overlayButtonBack" title="Back to library">
						<img src="assets/back.png">
					</button>
				</div>
				<div id="readerOverlayTopText"></div>
				<div id="readerOverlayTopRight">
					<button class="overlayButton" id="overlayButtonBookmarks" title="Bookmarks">
						<img src="assets/bookmarks.png">
					</button>
					<button class="overlayButton" id="overlayButtonTOC" title="Table of contents">
						<img src="assets/list.png">
					</button>
					<button class="overlayButton" id="overlayButtonInfo" title="Book information">
						<img src="assets/info2.png">
					</button>
					<button class="overlayButton" id="overlayButtonSettings" title="Settings">
						<img src="assets/text-font.png">
					</button>
				</div>
			</div>
			<div id="readerOverlayBottom">
				<div id="overlayProgress">
					<div id="progressMarker"></div>
				</div>
			</div>
			<div id="readerOverlaySmall">
				<div></div>
			</div>
			<div id="readerLoading">
				<div id="loadingAnimation"></div>
			</div>
			<div id="overlayTooltip"></div>
			<div id="escapeHoldIndicator" aria-live="polite">
				<div id="escapeHoldText">Hold Escape to exit</div>
				<div id="escapeHoldTrack">
					<div id="escapeHoldProgress"></div>
				</div>
			</div>
			<div id="readerOverlayLeft"></div>
			<div id="readerOverlayRight"></div>
		`;

		reader.util.loadElem("#overlayButtonBack").addEventListener("click", () => this.closeReader());
		reader.util.loadElem("#overlayButtonInfo").addEventListener("click", () => this.openInfoBox(reader.renderer.book.title));
		reader.util.loadElem("#overlayButtonSettings").addEventListener("click", () => this.openSettingsBox());
		reader.util.loadElem("#overlayButtonTOC").addEventListener("click", () => this.openTOCBox(reader.renderer.book.tableOfContents));
		reader.util.loadElem("#overlayButtonBookmarks").addEventListener("click", () => this.openBookmarks());

		return {
			reader: readerElem,
			overlay: readerOverlay
		};
	}

	loadTheme(theme) {
		reader.util.loadAllElems("link")
			.filter(elem => /css\/theme-\w+?.css/.test(elem.href))
			.forEach(elem => elem.remove());

		reader.util.loadStylesheet(`css/theme-${theme}.css`);
	}

	getLength(count) {
		const kilobytes = Math.ceil(count / 1000);
		if (kilobytes >= 1000) {
			const megabytes = kilobytes / 1000;
			return `${Math.round(megabytes * 10) / 10} MB`;
		}
		return `${kilobytes} KB`;
	}

	prefersReducedMotion() {
		return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}

	nextFrame() {
		return new Promise(resolve => requestAnimationFrame(() => resolve()));
	}

	waitForTransition(element, fallbackMs) {
		if (!element || this.prefersReducedMotion()) {
			return Promise.resolve();
		}

		return new Promise(resolve => {
			let settled = false;
			const finish = () => {
				if (settled) {
					return;
				}
				settled = true;
				element.removeEventListener("transitionend", onEnd);
				window.clearTimeout(timer);
				resolve();
			};
			const onEnd = event => {
				if (event.target === element && event.propertyName === "opacity") {
					finish();
				}
			};
			element.addEventListener("transitionend", onEnd);
			const timer = window.setTimeout(finish, fallbackMs);
		});
	}

	async openReaderTransition(book, position) {
		if (this.isTransitioning) {
			return;
		}

		this.isTransitioning = true;
		this.container.classList.add("is-transitioning");
		reader.util.loadAllElems(".contextMenu").forEach(elem => elem.remove());

		try {
			const reducedMotion = this.prefersReducedMotion();
			const mainHolder = this.container.querySelector(".mainHolder");

			if (!reducedMotion && mainHolder) {
				mainHolder.classList.add("view-transition", "view-exit-to-reader");
				await this.waitForTransition(mainHolder, 220);
			}

			const elements = this.createReader();
			reader.renderer.container = elements.reader;
			reader.renderer.overlay = elements.overlay;

			if (!reducedMotion) {
				elements.reader.classList.add("view-transition", "view-enter-from-library");
				elements.overlay.classList.add("view-transition", "view-enter-from-library");
			}

			await reader.renderer.load(book, position);

			if (!reducedMotion) {
				await this.nextFrame();
				await this.nextFrame();
				elements.reader.classList.remove("view-enter-from-library");
				elements.overlay.classList.remove("view-enter-from-library");
				await this.waitForTransition(elements.reader, 280);
				elements.reader.classList.remove("view-transition");
				elements.overlay.classList.remove("view-transition");
			}
		} finally {
			this.container.classList.remove("is-transitioning");
			this.isTransitioning = false;
		}
	}

	async closeReader() {
		if (this.isTransitioning || this.currentView !== "reader") {
			return;
		}

		this.isTransitioning = true;
		this.container.classList.add("is-transitioning");
		reader.renderer.close();
		reader.util.loadAllElems(".bookmarkTooltip").forEach(e => e.remove());
		reader.util.loadAllElems("#infoBoxContainer").forEach(e => e.remove());

		try {
			const reducedMotion = this.prefersReducedMotion();
			const readerElem = this.container.querySelector("#reader");
			const overlayElem = this.container.querySelector("#readerOverlay");

			if (!reducedMotion && readerElem) {
				readerElem.classList.add("view-transition", "view-exit-to-library");
				if (overlayElem) {
					overlayElem.classList.add("view-transition", "view-exit-to-library");
				}
				await this.waitForTransition(readerElem, 220);
			}

			await this.createLibrary({ animateEnter: !reducedMotion });
		} finally {
			this.container.classList.remove("is-transitioning");
			this.isTransitioning = false;
		}
	}

	async loadBook(title) {
		if (this.isTransitioning) {
			return;
		}
		reader.bookLoaded(await reader.store.loadBook(title));
	}

	addBook(input) {
		if (!input.files || !input.files[0]) {
			return;
		}
		const file = input.files[0];
		input.value = "";
		reader.fileLoaded(file);
	}
}
