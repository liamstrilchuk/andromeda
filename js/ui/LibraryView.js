/**
 * Manages the Library view: search, status/sort filtering, grid/list layout,
 * featured book banner, book cards, and right-click context menu.
 */
class LibraryView {
	constructor(ui) {
		this.ui = ui;
		this.currentlyRendering = false;
		this.pendingBookRender = false;

		this.searchTerm = "";
		this.format = "grid";
		this.filter = "last-opened";
		this.descending = true;
		this.statusFilter = "all";
	}

	/**
	 * Renders the Library tab shell, binds control listeners, and populates books.
	 * @param {Object} [options]
	 * @param {boolean} [options.animateEnter] - True when returning from the reader view.
	 */
	async render(options = {}) {
		reader.renderer.close();
		reader.util.loadAllElems(".bookmarkTooltip").forEach(e => e.remove());

		const isInitialOrReader = options.animateEnter || !this.ui.container.querySelector(".mainHolder");
		let mainHolder = null;
		let container = null;
		let tab = null;

		if (isInitialOrReader) {
			this.ui.tabTransitionToken++;
			this.ui.currentView = "library";
			reader.util.setTitle("Your Library – Andromeda");
			this.ui.resetContainer();
			mainHolder = this.ui.container.querySelector(".mainHolder");
			if (options.animateEnter && mainHolder) {
				mainHolder.classList.add("view-transition", "view-enter-from-reader");
			}
			container = reader.util.loadElem(".container");
		} else {
			tab = await this.ui.prepareTabContainer("library", "Your Library – Andromeda");
			if (!tab) {
				return;
			}
			container = tab.container;
		}

		this.format = await reader.store.loadSetting("libraryFormat");
		if (tab && tab.token !== this.ui.tabTransitionToken) {
			return;
		}

		const sortLabels = {
			"last-opened": "Last Opened",
			"title": "Title",
			"author": "Author",
			"size": "Size"
		};

		container.innerHTML = `
			<h1 class="sectionHeading">Your Library</h1>
			<div class="libraryControlsHolder">
				<div class="libraryControlsSection">
					<div class="librarySearchInputHolder">
						<img src="assets/browse.png" class="librarySearchInputIcon" draggable="false">
						<input class="librarySearchInput" placeholder="Search by title or author...">
					</div>
				</div>
				<div class="libraryControlsSection">
					<div class="librarySortControl">
						<div class="librarySortDropdown" id="librarySortDropdown">
							<button type="button" id="librarySortTrigger" class="librarySortTrigger" aria-haspopup="listbox" aria-expanded="false">
								<span id="librarySortLabel">${sortLabels[this.filter] || "Last Opened"}</span>
								<svg class="librarySortChevron" viewBox="0 0 12 12" fill="none" aria-hidden="true">
									<path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
								</svg>
							</button>
							<div class="librarySortMenu" id="librarySortMenu" role="listbox">
								<button type="button" class="librarySortOption ${this.filter === "last-opened" ? "active" : ""}" data-value="last-opened" role="option">Last Opened</button>
								<button type="button" class="librarySortOption ${this.filter === "title" ? "active" : ""}" data-value="title" role="option">Title</button>
								<button type="button" class="librarySortOption ${this.filter === "author" ? "active" : ""}" data-value="author" role="option">Author</button>
								<button type="button" class="librarySortOption ${this.filter === "size" ? "active" : ""}" data-value="size" role="option">Size</button>
							</div>
						</div>
						<button class="buttonIcon" id="librarySortDirButton" title="Toggle sort direction" aria-label="Toggle sort direction">
							<img src="assets/up-arrow.png" class="buttonIconImage librarySortDirIcon icon${this.descending}">
						</button>
					</div>
					<button class="buttonIcon" id="libraryLayoutButton" title="Switch layout" aria-label="Switch layout">
						<img
							src="assets/${this.format === "grid" ? "list" : "grid"}.png"
							class="buttonIconImage">
					</button>
					<button id="addButton">
						<img src="assets/plus.png" class="buttonIconImage">
						&nbsp;&nbsp;Add book
					</button>
				</div>
			</div>
			<div class="libraryStatusFilters" id="libraryStatusFilters">
				<button class="libraryFilterPill ${this.statusFilter === "all" ? "active" : ""}" data-status="all">All</button>
				<button class="libraryFilterPill ${this.statusFilter === "reading" ? "active" : ""}" data-status="reading">Reading</button>
				<button class="libraryFilterPill ${this.statusFilter === "unread" ? "active" : ""}" data-status="unread">Unread</button>
				<button class="libraryFilterPill ${this.statusFilter === "finished" ? "active" : ""}" data-status="finished">Finished</button>
			</div>
			<div class="libraryBooksHolder"></div>
		`;

		this.bindLibraryControls();

		await this.renderBooks({ animateItems: !options.animateEnter });

		if (options.animateEnter && mainHolder) {
			await this.ui.nextFrame();
			await this.ui.nextFrame();
			mainHolder.classList.remove("view-enter-from-reader");
			await this.ui.waitForTransition(mainHolder, 280);
			mainHolder.classList.remove("view-transition");
		} else if (tab) {
			await this.ui.finishTabEnter(tab.container, tab.token, tab.animateEnter);
		}
	}

	/**
	 * Wires up search, sort dropdown, status pills, layout toggle, and add-book input.
	 */
	bindLibraryControls() {
		const searchInput = reader.util.loadElem(".librarySearchInput");
		searchInput.value = this.searchTerm;
		searchInput.addEventListener("input", () => {
			this.searchTerm = searchInput.value;
			this.renderBooks({ animateNewItems: true });
		});

		const sortDropdown = reader.util.loadElem("#librarySortDropdown");
		const sortTrigger = reader.util.loadElem("#librarySortTrigger");
		const sortMenu = reader.util.loadElem("#librarySortMenu");

		sortTrigger.addEventListener("click", event => {
			event.stopPropagation();
			const isOpen = sortDropdown.classList.toggle("open");
			sortTrigger.setAttribute("aria-expanded", String(isOpen));
		});

		sortMenu.addEventListener("click", event => {
			const option = event.target.closest(".librarySortOption");
			if (!option) {
				return;
			}
			this.filter = option.dataset.value;
			sortDropdown.classList.remove("open");
			sortTrigger.setAttribute("aria-expanded", "false");
			this.syncSortControls();
			this.renderBooks({ animateItems: true });
		});

		// Close the sort dropdown when clicking outside, provided it is still in the DOM.
		document.addEventListener("click", event => {
			if (!sortDropdown.isConnected) {
				return;
			}
			if (!sortDropdown.contains(event.target)) {
				sortDropdown.classList.remove("open");
				sortTrigger.setAttribute("aria-expanded", "false");
			}
		});

		const sortDirButton = reader.util.loadElem("#librarySortDirButton");
		sortDirButton.addEventListener("click", () => {
			this.descending = !this.descending;
			this.syncSortControls();
			this.renderBooks({ animateItems: true });
		});

		const statusFilters = reader.util.loadElem("#libraryStatusFilters");
		statusFilters.addEventListener("click", event => {
			const pill = event.target.closest(".libraryFilterPill");
			if (!pill) {
				return;
			}
			this.statusFilter = pill.dataset.status;
			statusFilters.querySelectorAll(".libraryFilterPill").forEach(btn => {
				btn.classList.toggle("active", btn === pill);
			});
			this.renderBooks({ animateItems: true });
		});

		const layoutButton = reader.util.loadElem("#libraryLayoutButton");
		layoutButton.addEventListener("click", async () => {
			const booksHolder = reader.util.loadElem(".libraryBooksHolder");
			this.format = this.format === "list" ? "grid" : "list";
			layoutButton.querySelector("img").src = `assets/${this.format === "grid" ? "list" : "grid"}.png`;
			await reader.store.updateSetting("libraryFormat", this.format);

			if (booksHolder && !this.ui.prefersReducedMotion()) {
				booksHolder.classList.add("is-switching");
				await this.ui.waitForTransition(booksHolder, 130);
			}
			await this.renderBooks({ animateItems: true });
			if (booksHolder) {
				booksHolder.classList.remove("is-switching");
			}
		});

		const fileInput = reader.util.loadElem("#fileInput");
		fileInput.addEventListener("change", () => this.ui.addBook(fileInput));

		const addButton = reader.util.loadElem("#addButton");
		addButton.addEventListener("click", () => fileInput.click());
	}

	/**
	 * Synchronizes the sort dropdown label, active option, and direction icon with current state.
	 */
	syncSortControls() {
		const sortLabels = {
			"last-opened": "Last Opened",
			"title": "Title",
			"author": "Author",
			"size": "Size"
		};
		const sortLabel = document.querySelector("#librarySortLabel");
		if (sortLabel) {
			sortLabel.textContent = sortLabels[this.filter] || "Last Opened";
		}
		document.querySelectorAll("#librarySortMenu .librarySortOption").forEach(option => {
			option.classList.toggle("active", option.dataset.value === this.filter);
		});
		const sortDirIcon = document.querySelector(".librarySortDirIcon");
		if (sortDirIcon) {
			sortDirIcon.className = `buttonIconImage librarySortDirIcon icon${this.descending}`;
		}
	}

	getBookStatus(percentage) {
		if (percentage >= 99) {
			return "finished";
		}
		if (percentage > 0) {
			return "reading";
		}
		return "unread";
	}

	formatRelativeOpened(timestamp) {
		if (!timestamp) {
			return "Not opened yet";
		}
		return new Date(timestamp).toLocaleDateString(
			"en-US",
			{ year: "numeric", month: "short", day: "numeric" }
		);
	}

	renderGridCardHTML(item, percentage) {
		const author = item.attributes["Creator"] || "Unknown";
		const roundedPct = Math.round(percentage);
		const clampedWidth = Math.max(0, Math.min(100, Math.round(percentage * 100) / 100));
		const status = this.getBookStatus(percentage);

		let statusBadge = "";
		if (status === "finished") {
			statusBadge = `<span class="libraryBookBadge libraryBookBadge--finished">Finished</span>`;
		} else if (status === "reading") {
			statusBadge = `<span class="libraryBookBadge libraryBookBadge--reading">${roundedPct}%</span>`;
		} else {
			statusBadge = `<span class="libraryBookBadge libraryBookBadge--unread">Unread</span>`;
		}

		return `
			<div class="libraryBookCoverWrap">
				<img src="${item.cover}" draggable="false" alt="${item.title}">
				<div class="libraryBookSpine"></div>
				${statusBadge}
				<button class="libraryCardInfoBtn" type="button" title="Book details" aria-label="Book details">
					<img src="assets/info.png" class="buttonIconImage" draggable="false">
				</button>
				${percentage > 0 ? `
					<div class="libraryCardProgressTrack">
						<div class="libraryCardProgressFill" style="width: ${clampedWidth}%;"></div>
					</div>
				` : ""}
			</div>
			<div class="libraryBookMeta">
				<div class="libraryGridTitle"><span>${item.title}</span></div>
				<div class="libraryGridAuthor"><span>${author}</span></div>
				<div class="libraryGridSubmeta">
					<span>${this.ui.getLength(item.size)}</span>
					<span>${item.lastOpened ? this.formatRelativeOpened(item.lastOpened) : "New"}</span>
				</div>
			</div>
		`;
	}

	renderFeaturedSectionHTML(item, percentage) {
		const author = item.attributes["Creator"] || "Unknown";
		const roundedPct = Math.round(percentage);
		const clampedWidth = Math.max(0, Math.min(100, Math.round(percentage * 100) / 100));
		const isInProgress = percentage > 0 && percentage < 99;
		const eyebrow = isInProgress ? "Continue Reading" : "Recently Opened";
		const ctaLabel = isInProgress ? "Continue Reading" : "Open Book";

		return `
			<div class="libraryFeaturedSection">
				<div class="libraryFeaturedCard libaryElement" title="${item.title}">
					<div class="libraryFeaturedCoverWrap">
						<img src="${item.cover}" draggable="false" alt="${item.title}">
						<div class="libraryBookSpine"></div>
					</div>
					<div class="libraryFeaturedBody">
						<div class="libraryFeaturedEyebrow">${eyebrow}</div>
						<div class="libraryFeaturedTitle">${item.title}</div>
						<div class="libraryFeaturedAuthor">by ${author}</div>
						<div class="libraryFeaturedMeta">
							<span>${this.ui.getLength(item.size)}</span>
							<span class="libraryMetaDot">&middot;</span>
							<span>${this.formatRelativeOpened(item.lastOpened)}</span>
						</div>
						<div class="libraryFeaturedProgressRow">
							<div class="libraryFeaturedProgressTrack">
								<div class="libraryFeaturedProgressFill" style="width: ${clampedWidth}%;"></div>
							</div>
							<span class="libraryFeaturedProgressText">${roundedPct}% complete</span>
						</div>
						<div class="libraryFeaturedActions">
							<button class="libraryFeaturedPrimaryBtn" type="button">${ctaLabel}</button>
							<button class="libraryFeaturedSecondaryBtn libraryCardInfoBtn" type="button">
								<img src="assets/info.png" class="buttonIconImage" draggable="false">
								Details
							</button>
						</div>
					</div>
				</div>
			</div>
		`;
	}

	/**
	 * Loads, filters, sorts, and renders the books list or grid.
	 * Uses a coalescing flag so rapid input events never interleave async renders.
	 */
	async renderBooks(options = {}) {
		if (this.currentlyRendering) {
			this.pendingBookRender = true;
			return;
		}
		this.currentlyRendering = true;
		try {
			const container = reader.util.loadElem(".libraryBooksHolder");
			if (!container) {
				return;
			}

			container.classList.toggle("libraryGridBooksHolder", this.format === "grid");

			const books = await reader.store.loadLibrary();
			const positionsByTitle = new Map();
			for (const item of books) {
				const position = await reader.store.loadPosition(item.title);
				positionsByTitle.set(item.title, position.percentage || 0);
			}

			const statusFiltersElem = document.querySelector("#libraryStatusFilters");
			if (statusFiltersElem) {
				statusFiltersElem.style.display = books.length > 0 ? "flex" : "none";
			}

			let filteredBooks = this.filterBooks(books);
			if (this.statusFilter !== "all") {
				filteredBooks = filteredBooks.filter(item =>
					this.getBookStatus(positionsByTitle.get(item.title)) === this.statusFilter
				);
			}
			const library = this.sortBooks(filteredBooks);
			let allHTML = "";

			if (this.format === "list") {
				allHTML = this.renderListHTML(library, positionsByTitle);
			} else if (library.length > 0) {
				allHTML = this.renderGridHTML(library, positionsByTitle);
			}

			if (library.length === 0) {
				allHTML = this.renderEmptyStateHTML(books.length === 0);
			}

			if (this.format === "list") {
				allHTML = this.renderListHeaderHTML() + allHTML;
			}

			const prevTitles = new Set([...container.querySelectorAll(".libaryElement")].map(e => e.title));
			const wasEmpty = Boolean(container.querySelector(".libraryEmpty"));

			container.innerHTML = allHTML;

			this.applyBookListAnimation(container, options, prevTitles, wasEmpty);
			this.bindRenderedBookEvents(container);
		} finally {
			this.currentlyRendering = false;
			if (this.pendingBookRender) {
				this.pendingBookRender = false;
				this.renderBooks(options);
			}
		}
	}

	renderListHeaderHTML() {
		return `
			<div class="libraryItem libraryHeader">
				<div class="libraryImage"></div>
				<div class="libraryTitle">Title
					<img
						src="assets/up-arrow.png"
						class="librarySortIcon icon${this.descending} ${this.filter === "title" ? "current" : ""}">
				</div>
				<div class="libraryAuthor">Author
					<img
						src="assets/up-arrow.png"
						class="librarySortIcon icon${this.descending} ${this.filter === "author" ? "current" : ""}">
				</div>
				<div class="librarySize">Size
					<img
						src="assets/up-arrow.png"
						class="librarySortIcon icon${this.descending} ${this.filter === "size" ? "current" : ""}">
				</div>
				<div class="libraryProgress">Progress</div>
				<div class="libraryOpened">Last Opened
					<img
						src="assets/up-arrow.png"
						class="librarySortIcon icon${this.descending} ${this.filter === "last-opened" ? "current" : ""}">
				</div>
			</div>
		`;
	}

	renderListHTML(library, positionsByTitle) {
		let html = "";
		for (const item of library) {
			const percentage = positionsByTitle.get(item.title) || 0;
			const author = item.attributes["Creator"] || "Unknown";
			const lastOpened = item.lastOpened
				? new Date(item.lastOpened).toLocaleDateString(
					"en-US",
					{ year: "numeric", month: "long", day: "numeric" }
				)
				: "&mdash;";

			html += `
				<div class="libraryItem libaryElement" title="${item.title}">
					<div class="libraryImage">
						<img src="${item.cover}" draggable="false">
					</div>
					<div class="libraryTitle"><span>${item.title}</span></div>
					<div class="libraryAuthor"><span>${author}</span></div>
					<div class="librarySize">${this.ui.getLength(item.size)}</div>
					<div class="libraryProgress">${Math.round(percentage)}%</div>
					<div class="libraryOpened"><span>${lastOpened}</span></div>
					<div class="libraryProgressBar">
						<div
							class="libraryProgressBarInside"
							style="width: ${Math.round(percentage * 100) / 100}%;"></div>
					</div>
				</div>
			`;
		}
		return html;
	}

	renderGridHTML(library, positionsByTitle) {
		let html = "";
		const showFeatured = !this.searchTerm.trim() && this.statusFilter === "all" && library.length > 1;
		let featuredBook = null;

		if (showFeatured) {
			const sortedByOpened = [...library].sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0));
			featuredBook = sortedByOpened.find(b => this.getBookStatus(positionsByTitle.get(b.title)) === "reading")
				|| sortedByOpened[0];
		}

		if (featuredBook) {
			html += this.renderFeaturedSectionHTML(featuredBook, positionsByTitle.get(featuredBook.title) || 0);
			html += `<div class="libraryShelfHeader">All Books <span>(${library.length})</span></div>`;
		}

		let cardsHTML = "";
		for (const item of library) {
			const percentage = positionsByTitle.get(item.title) || 0;
			cardsHTML += `
				<div class="libraryGridItem libraryGridCard libaryElement" title="${item.title}">
					${this.renderGridCardHTML(item, percentage)}
				</div>
			`;
		}
		html += `<div class="libraryShelfGrid">${cardsHTML}</div>`;
		return html;
	}

	renderEmptyStateHTML(isLibraryEmpty) {
		const hasFilters = this.searchTerm.length > 0 || this.statusFilter !== "all";
		return `
			<div class="libraryItem libraryEmpty ${this.format === "grid" ? "libraryEmptyCard" : ""}">
				<div class="libraryEmptyText">
					${isLibraryEmpty
						? "Your library is empty. Add an EPUB book to get started."
						: hasFilters
							? "No books match your current search or filter."
							: "Your library is empty."}
				</div>
				<div class="libraryEmptyActions">
					${isLibraryEmpty
						? `<button type="button" class="libraryEmptyBtn" id="libraryEmptyAddBtn">Add book</button>`
						: hasFilters
							? `<button type="button" class="libraryEmptyBtn" id="libraryEmptyClearBtn">Clear filters</button>`
							: ""}
				</div>
			</div>
		`;
	}

	applyBookListAnimation(container, options, prevTitles, wasEmpty) {
		if (options.animateItems && !this.ui.prefersReducedMotion()) {
			container.classList.remove("animate-items");
			// Force reflow so re-adding animate-items restarts the CSS animation.
			void container.offsetWidth;
			container.classList.add("animate-items");
		} else if (options.animateNewItems && !this.ui.prefersReducedMotion()) {
			container.classList.remove("animate-items");
			container.querySelectorAll(".libaryElement").forEach(elem => {
				if (!prevTitles.has(elem.title)) {
					elem.classList.add("item-enter");
				}
			});
			const emptyElem = container.querySelector(".libraryEmpty");
			if (emptyElem && !wasEmpty) {
				emptyElem.classList.add("item-enter");
			}
		} else {
			container.classList.remove("animate-items");
		}
	}

	bindRenderedBookEvents(container) {
		reader.util.loadAllElems(".libaryElement").forEach(elem => {
			elem.addEventListener("click", () => this.ui.loadBook(elem.title));
			elem.addEventListener("contextmenu", event => {
				event.preventDefault();
				this.openBookContextMenu(event, elem.title);
			});
		});

		container.querySelectorAll(".libraryCardInfoBtn").forEach(btn => {
			btn.addEventListener("click", event => {
				event.stopPropagation();
				const card = btn.closest(".libaryElement");
				if (card) {
					this.ui.openInfoBox(card.title);
				}
			});
		});

		const emptyAddBtn = container.querySelector("#libraryEmptyAddBtn");
		if (emptyAddBtn) {
			emptyAddBtn.addEventListener("click", () => {
				const fileInput = document.querySelector("#fileInput");
				if (fileInput) {
					fileInput.click();
				}
			});
		}

		const emptyClearBtn = container.querySelector("#libraryEmptyClearBtn");
		if (emptyClearBtn) {
			emptyClearBtn.addEventListener("click", () => {
				this.searchTerm = "";
				this.statusFilter = "all";
				const searchInput = document.querySelector(".librarySearchInput");
				if (searchInput) {
					searchInput.value = "";
				}
				document.querySelectorAll("#libraryStatusFilters .libraryFilterPill").forEach(btn => {
					btn.classList.toggle("active", btn.dataset.status === "all");
				});
				this.renderBooks({ animateItems: true });
			});
		}

		if (this.format === "list") {
			const headerColumns = [
				[".libraryTitle", "title"],
				[".libraryAuthor", "author"],
				[".librarySize", "size"],
				[".libraryOpened", "last-opened"]
			];

			for (const [selector, filterKey] of headerColumns) {
				reader.util.loadElem(selector).addEventListener("click", () => {
					this.descending = this.filter === filterKey ? !this.descending : true;
					this.filter = filterKey;
					this.syncSortControls();
					this.renderBooks({ animateItems: true });
				});
			}
		}
	}

	openBookContextMenu(event, title) {
		this.closeContextMenu(true);
		const contextMenu = reader.util.createElement("div", this.ui.container, "contextMenu");

		contextMenu.innerHTML = `
			<div class="contextMenuTitle">${title}</div>
			<div class="contextMenuItem" id="contextMenuOpen">Open</div>
			<div class="contextMenuItem" id="contextMenuDetails">Details</div>
			<div class="contextMenuItem contextMenuDelete" id="contextMenuDelete">Delete</div>
		`;

		contextMenu.style.left = `${event.clientX}px`;
		if (event.clientY + contextMenu.clientHeight > window.innerHeight) {
			contextMenu.style.top = `${event.clientY - contextMenu.clientHeight}px`;
			contextMenu.classList.add("context-flip-y");
		} else {
			contextMenu.style.top = `${event.clientY}px`;
		}

		if (!this.ui.prefersReducedMotion()) {
			contextMenu.classList.add("menu-enter");
			requestAnimationFrame(() => {
				contextMenu.classList.remove("menu-enter");
			});
		}

		contextMenu.addEventListener("click", clickEvent => {
			if (!clickEvent.target.classList.contains("contextMenuItem")) {
				return;
			}

			if (clickEvent.target.id === "contextMenuOpen") {
				this.ui.loadBook(title);
			} else if (clickEvent.target.id === "contextMenuDetails") {
				this.ui.openInfoBox(title);
			} else if (clickEvent.target.id === "contextMenuDelete") {
				this.ui.openDeleteDialog(title);
			}

			this.closeContextMenu();
		});
	}

	async closeContextMenu(immediate = false) {
		const menus = reader.util.loadAllElems(".contextMenu");
		if (!menus.length) {
			return;
		}
		if (immediate || this.ui.prefersReducedMotion()) {
			menus.forEach(elem => elem.remove());
			return;
		}
		await Promise.all(menus.map(async menu => {
			if (menu.dataset.closing === "true") {
				return;
			}
			menu.dataset.closing = "true";
			menu.classList.remove("menu-enter");
			menu.classList.add("menu-exit");
			await this.ui.waitForTransition(menu, 130);
			menu.remove();
		}));
	}

	onMouseDown(event) {
		if (this.ui.currentView !== "library") {
			return;
		}

		if (!event.target.className.includes("contextMenu")) {
			this.closeContextMenu();
		}
	}

	filterBooks(books) {
		const searchTerms = this.searchTerm.toLowerCase().split(" ");

		return books.filter(book => {
			return searchTerms.every(term => {
				return `${book.title} ${book.attributes["Creator"] || ""}`
					.toLowerCase()
					.includes(term);
			});
		});
	}

	sortBooks(books) {
		switch (this.filter) {
			case "last-opened":
				books.sort((a, b) => {
					const openedA = a.lastOpened || 0;
					const openedB = b.lastOpened || 0;
					return this.descending ? openedB - openedA : openedA - openedB;
				});
				break;
			case "title":
				books.sort((a, b) => this.descending
					? b.title.localeCompare(a.title)
					: a.title.localeCompare(b.title));
				break;
			case "author":
				books.sort((a, b) => {
					const authorA = a.attributes["Creator"] || "Unknown";
					const authorB = b.attributes["Creator"] || "Unknown";
					return this.descending
						? authorB.localeCompare(authorA)
						: authorA.localeCompare(authorB);
				});
				break;
			case "size":
				books.sort((a, b) => this.descending
					? b.size - a.size
					: a.size - b.size);
				break;
		}

		return books;
	}
}
