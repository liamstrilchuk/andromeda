class Interface {
	constructor(container, inputManager) {
		this.container = container;
		this.currentlyRendering = false;

		this.librarySearchTerm = "";
		this.libraryFormat = "grid";
		this.libraryFilter = "last-opened";
		this.libraryDescending = true;
		this.libraryStatusFilter = "all";

		this.currentView = "library";
		this.isTransitioning = false;
		this.tabTransitionToken = 0;
		this.pendingBookRender = false;
		
		inputManager.addListener("mousedown", this.onMouseDown.bind(this));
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

	async prepareTabContainer(viewName, title) {
		const token = ++this.tabTransitionToken;
		this.currentView = viewName;
		reader.util.setTitle(title);
		this.closeContextMenu(true);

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

		reader.util.loadElem("#navLibrary").addEventListener("click", () => {
			if (this.currentView !== "library") {
				this.createLibrary();
			}
		});

		reader.util.loadElem("#navGoals").addEventListener("click", () => {
			if (this.currentView !== "goals") {
				this.createGoals();
			}
		});

		reader.util.loadElem("#navGutenberg").addEventListener("click", () => {
			if (this.currentView !== "gutenberg") {
				this.createGutenberg();
			}
		});

		reader.util.loadElem("#navSettings").addEventListener("click", () => {
			if (this.currentView !== "settings") {
				this.createSettings();
			}
		});

		reader.util.loadElem("#navAbout").addEventListener("click", () => {
			if (this.currentView !== "about") {
				this.createAbout();
			}
		});
	}

	async createLibrary(options = {}) {
		reader.renderer.close();
		reader.util.loadAllElems(".bookmarkTooltip").forEach(e => e.remove());

		const isInitialOrReader = options.animateEnter || !this.container.querySelector(".mainHolder");
		let mainHolder = null;
		let container = null;
		let tab = null;

		if (isInitialOrReader) {
			this.tabTransitionToken++;
			this.currentView = "library";
			reader.util.setTitle("Your Library – Andromeda");
			this.resetContainer();
			mainHolder = this.container.querySelector(".mainHolder");
			if (options.animateEnter && mainHolder) {
				mainHolder.classList.add("view-transition", "view-enter-from-reader");
			}
			container = reader.util.loadElem(".container");
		} else {
			tab = await this.prepareTabContainer("library", "Your Library – Andromeda");
			if (!tab) {
				return;
			}
			container = tab.container;
		}

		this.libraryFormat = await reader.store.loadSetting("libraryFormat");
		if (tab && tab.token !== this.tabTransitionToken) {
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
								<span id="librarySortLabel">${sortLabels[this.libraryFilter] || "Last Opened"}</span>
								<svg class="librarySortChevron" viewBox="0 0 12 12" fill="none" aria-hidden="true">
									<path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
								</svg>
							</button>
							<div class="librarySortMenu" id="librarySortMenu" role="listbox">
								<button type="button" class="librarySortOption ${this.libraryFilter === "last-opened" ? "active" : ""}" data-value="last-opened" role="option">Last Opened</button>
								<button type="button" class="librarySortOption ${this.libraryFilter === "title" ? "active" : ""}" data-value="title" role="option">Title</button>
								<button type="button" class="librarySortOption ${this.libraryFilter === "author" ? "active" : ""}" data-value="author" role="option">Author</button>
								<button type="button" class="librarySortOption ${this.libraryFilter === "size" ? "active" : ""}" data-value="size" role="option">Size</button>
							</div>
						</div>
						<button class="buttonIcon" id="librarySortDirButton" title="Toggle sort direction" aria-label="Toggle sort direction">
							<img src="assets/up-arrow.png" class="buttonIconImage librarySortDirIcon icon${this.libraryDescending}">
						</button>
					</div>
					<button class="buttonIcon" id="libraryLayoutButton" title="Switch layout" aria-label="Switch layout">
						<img
							src="assets/${this.libraryFormat === "grid" ? "list" : "grid"}.png"
							class="buttonIconImage">
					</button>
					<button id="addButton">
						<img src="assets/plus.png" class="buttonIconImage">
						&nbsp;&nbsp;Add book
					</button>
				</div>
			</div>
			<div class="libraryStatusFilters" id="libraryStatusFilters">
				<button class="libraryFilterPill ${this.libraryStatusFilter === "all" ? "active" : ""}" data-status="all">All</button>
				<button class="libraryFilterPill ${this.libraryStatusFilter === "reading" ? "active" : ""}" data-status="reading">Reading</button>
				<button class="libraryFilterPill ${this.libraryStatusFilter === "unread" ? "active" : ""}" data-status="unread">Unread</button>
				<button class="libraryFilterPill ${this.libraryStatusFilter === "finished" ? "active" : ""}" data-status="finished">Finished</button>
			</div>
			<div class="libraryBooksHolder"></div>
		`;

		const searchInput = reader.util.loadElem(".librarySearchInput");
		searchInput.value = this.librarySearchTerm;
		searchInput.addEventListener("input", () => {
			this.librarySearchTerm = searchInput.value;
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
			this.libraryFilter = option.dataset.value;
			sortDropdown.classList.remove("open");
			sortTrigger.setAttribute("aria-expanded", "false");
			this.syncLibrarySortControls();
			this.renderBooks({ animateItems: true });
		});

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
			this.libraryDescending = !this.libraryDescending;
			this.syncLibrarySortControls();
			this.renderBooks({ animateItems: true });
		});

		const statusFilters = reader.util.loadElem("#libraryStatusFilters");
		statusFilters.addEventListener("click", event => {
			const pill = event.target.closest(".libraryFilterPill");
			if (!pill) {
				return;
			}
			this.libraryStatusFilter = pill.dataset.status;
			statusFilters.querySelectorAll(".libraryFilterPill").forEach(btn => {
				btn.classList.toggle("active", btn === pill);
			});
			this.renderBooks({ animateItems: true });
		});

		const layoutButton = reader.util.loadElem("#libraryLayoutButton");
		layoutButton.addEventListener("click", async () => {
			const booksHolder = reader.util.loadElem(".libraryBooksHolder");
			this.libraryFormat = this.libraryFormat === "list" ? "grid" : "list";
			layoutButton.querySelector("img").src = `assets/${this.libraryFormat === "grid" ? "list" : "grid"}.png`;
			await reader.store.updateSetting("libraryFormat", this.libraryFormat);

			if (booksHolder && !this.prefersReducedMotion()) {
				booksHolder.classList.add("is-switching");
				await this.waitForTransition(booksHolder, 130);
			}
			await this.renderBooks({ animateItems: true });
			if (booksHolder) {
				booksHolder.classList.remove("is-switching");
			}
		});

		const fileInput = reader.util.loadElem("#fileInput");
		fileInput.addEventListener("change", () => this.addBook(fileInput));

		const addButton = reader.util.loadElem("#addButton");
		addButton.addEventListener("click", () => fileInput.click());

		await this.renderBooks({ animateItems: !options.animateEnter });

		if (options.animateEnter && mainHolder) {
			await this.nextFrame();
			await this.nextFrame();
			mainHolder.classList.remove("view-enter-from-reader");
			await this.waitForTransition(mainHolder, 280);
			mainHolder.classList.remove("view-transition");
		} else if (tab) {
			await this.finishTabEnter(tab.container, tab.token, tab.animateEnter);
		}
	}

	async createGoals() {
		const tab = await this.prepareTabContainer("goals", "Reading Goals – Andromeda");
		if (!tab) {
			return;
		}

		const container = tab.container;
		container.innerHTML = `
			<h1 class="sectionHeading">Reading Goals</h1>
			<h2 class="settingsSectionTitle">Time Read by Day</h2>
			<div id="calendar">
				<div id="calendarTop">
					<div id="calendarLeft" title="Show previous month">
						<img src="assets/back.png" class="buttonIconImage">
					</div>
					<div id="calendarMonthName"></div>
					<div id="calendarRight" title="Show next month">
						<img src="assets/back.png" class="buttonIconImage">
					</div>
				</div>
				<div id="calendarContainer"></div>
				<div id="calendarTotalTime"></div>
			</div>
			<h2 class="settingsSectionTitle">Change Reading Goal</h2>
			<div id="readingGoalButtons">
				<div id="rgbLeft" title="Decrease reading goal">
					<img src="assets/minus.png" class="buttonIconImage">
				</div>
				<div id="rgbValue"></div>
				<div id="rgbRight" title="Increase reading goal">
					<img src="assets/plus2.png" class="buttonIconImage">
				</div>
			</div>
		`;

		const data = await reader.store.getReadingStats();
		if (tab.token !== this.tabTransitionToken) {
			return;
		}
		let goal = data.goal;
		const possibleGoals = [60, 300, 600, 900, 1800, 2700, 3600, 5400, 7200, 10800];

		const calendarContainer = reader.util.loadElem("#calendarContainer");
		const calendarMonthName = reader.util.loadElem("#calendarMonthName");
		const calendarTotalTime = reader.util.loadElem("#calendarTotalTime");
		const calendarLeft = reader.util.loadElem("#calendarLeft");
		const calendarRight = reader.util.loadElem("#calendarRight");
		const rgbValue = reader.util.loadElem("#rgbValue");

		const monthNames = [
			"January", "February", "March", "April", "May", "June",
			"July", "August", "September", "October", "November", "December"
		];
		const currentDate = new Date();

		const showNewMonth = (month, direction = 0) => {
			calendarMonthName.innerHTML = `${monthNames[month.getMonth()]} ${month.getFullYear()}`;
			calendarContainer.innerHTML = "";

			for (let row = 0; row < 6; row++) {
				calendarContainer.innerHTML += `
					<div class="calendarRow"></div>
				`;

				for (let col = 0; col < 7; col++) {
					calendarContainer.children[calendarContainer.children.length - 1].innerHTML += `
						<div class="calendarElem"></div>
					`;
				}
			}

			const calendarRows = reader.util.loadAllElems(".calendarRow");

			let dayCount = 0;
			let currentRow = 0;
			let totalTime = 0;
			let next;
			while (true) {
				next = new Date(month.getFullYear(), month.getMonth(), month.getDate() + dayCount++);

				if (next.getMonth() !== month.getMonth()) {
					break;
				}

				const elem = calendarRows[currentRow].children[next.getDay()];
				elem.classList.add("active");

				if (reader.util.getDateString(currentDate) === reader.util.getDateString(next)) {
					elem.classList.add("current");
				}

				if (next.getDay() === 6) {
					currentRow++;
				}

				const dateString = reader.util.getDateString(next);
				const timeSpent = data.days[dateString] || 0;
				const percentage = timeSpent / goal;
				const degrees = Math.min(360, Math.round(360 * percentage));
				const minutes = Math.round(timeSpent / 60);
				totalTime += timeSpent;

				elem.innerHTML += `
					<div class="calendarProgressOuter"></div>
					<div class="calendarProgressInner"></div>
					<div class="calendarProgressTooltip">
						${monthNames[next.getMonth()]} ${next.getDate()}, ${next.getFullYear()}:<br>
						${minutes} minute${minutes === 1 ? "" : "s"} read
					</div>
				`;

				elem.children[0].applyStyles({
					"background": `conic-gradient(#f800a6 ${degrees}deg, var(--background5) 0deg)`
				});

				elem.children[1].innerHTML += `${next.getDate()}`;
			}

			const hours = Math.floor(totalTime / 3600);
			const minutes = Math.floor(totalTime / 60) % 60;
			const seconds = Math.floor(totalTime) % 60;
			calendarTotalTime.innerHTML = `
				Total time spent reading:
				<span style="color: #8e00ff;">${hours} hour${hours === 1 ? "" : "s"}</span>,
				<span style="color: #f800a6;">${minutes} minute${minutes === 1 ? "" : "s"}</span>,
				<span style="color: #f50083;">${seconds} second${seconds === 1 ? "" : "s"}</span>
			`;

			calendarRows
				.filter((_, i) => i > currentRow || (i === currentRow && next.getDay() === 0))
				.forEach(e => e.remove());

			if (direction !== 0 && !this.prefersReducedMotion()) {
				const animClass = direction < 0 ? "calendar-enter-left" : "calendar-enter-right";
				calendarContainer.classList.remove("calendar-enter-left", "calendar-enter-right");
				calendarContainer.classList.add(animClass);
				requestAnimationFrame(() => {
					calendarContainer.classList.remove(animClass);
				});
			}
		}

		let currentlyShown = new Date(currentDate.getFullYear(), currentDate.getMonth());
		showNewMonth(currentlyShown);

		calendarLeft.addEventListener("click", () => {
			const newDate = new Date(currentlyShown.getFullYear(), currentlyShown.getMonth() - 1);

			if (newDate < new Date(2020, 0)) {
				return;
			}
			currentlyShown = newDate;
			showNewMonth(currentlyShown, -1);
		});

		calendarRight.addEventListener("click", () => {
			const newDate = new Date(currentlyShown.getFullYear(), currentlyShown.getMonth() + 1);

			if (newDate > new Date()) {
				return;
			}
			currentlyShown = newDate;
			showNewMonth(currentlyShown, 1);
		});

		const changeGoal = async (indexAdj) => {
			const possibleIndexes = possibleGoals
				.filter(e => goal <= e)
				.map(e => possibleGoals.indexOf(e));

			const currentIndex = possibleIndexes.length ? possibleIndexes[0] : 0;

			if (currentIndex + indexAdj >= possibleGoals.length || currentIndex + indexAdj < 0) {
				return;
			}

			goal = possibleGoals[currentIndex + indexAdj];
			await reader.store.setReadingGoal(goal);
			const minutes = Math.floor(goal / 60);
			rgbValue.innerHTML = `${minutes} minute${minutes === 1 ? "" : "s"}`;
			showNewMonth(currentlyShown);
		}

		reader.util.loadElem("#rgbLeft").addEventListener("click", () => changeGoal(-1));
		reader.util.loadElem("#rgbRight").addEventListener("click", () => changeGoal(1));
		await changeGoal(0);
		await this.finishTabEnter(tab.container, tab.token, tab.animateEnter);
	}

	syncLibrarySortControls() {
		const sortLabels = {
			"last-opened": "Last Opened",
			"title": "Title",
			"author": "Author",
			"size": "Size"
		};
		const sortLabel = document.querySelector("#librarySortLabel");
		if (sortLabel) {
			sortLabel.textContent = sortLabels[this.libraryFilter] || "Last Opened";
		}
		document.querySelectorAll("#librarySortMenu .librarySortOption").forEach(option => {
			option.classList.toggle("active", option.dataset.value === this.libraryFilter);
		});
		const sortDirIcon = document.querySelector(".librarySortDirIcon");
		if (sortDirIcon) {
			sortDirIcon.className = `buttonIconImage librarySortDirIcon icon${this.libraryDescending}`;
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
					<span>${this.getLength(item.size)}</span>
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
							<span>${this.getLength(item.size)}</span>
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

			container.classList.toggle("libraryGridBooksHolder", this.libraryFormat === "grid");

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
			if (this.libraryStatusFilter !== "all") {
				filteredBooks = filteredBooks.filter(item =>
					this.getBookStatus(positionsByTitle.get(item.title)) === this.libraryStatusFilter
				);
			}
			const library = this.sortBooks(filteredBooks);
			let allHTML = "";

		if (this.libraryFormat === "list") {
			for (const item of library) {
				const percentage = positionsByTitle.get(item.title) || 0;
				const author = item.attributes["Creator"] || "Unknown";
				const lastOpened = item.lastOpened
					? new Date(item.lastOpened)
						.toLocaleDateString(
							"en-US",
							{ year: "numeric", month: "long", day: "numeric" }
						)
					: "&mdash;";

				const itemHTML = `
					<div class="libraryImage">
						<img src="${item.cover}" draggable="false">
					</div>
					<div class="libraryTitle"><span>${item.title}</span></div>
					<div class="libraryAuthor"><span>${author}</span></div>
					<div class="librarySize">${this.getLength(item.size)}</div>
					<div class="libraryProgress">${Math.round(percentage)}%</div>
					<div class="libraryOpened"><span>${lastOpened}</span></div>
					<div class="libraryProgressBar">
						<div
							class="libraryProgressBarInside"
							style="width: ${Math.round(percentage * 100) / 100}%;"></div>
					</div>
				`;

				allHTML += `
					<div class="libraryItem libaryElement" title="${item.title}">
						${itemHTML}
					</div>
				`;
			}
		} else if (library.length > 0) {
			const showFeatured = !this.librarySearchTerm.trim() && this.libraryStatusFilter === "all" && library.length > 1;
			let featuredBook = null;

			if (showFeatured) {
				const sortedByOpened = [...library].sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0));
				featuredBook = sortedByOpened.find(b => this.getBookStatus(positionsByTitle.get(b.title)) === "reading")
					|| sortedByOpened[0];
			}

			if (featuredBook) {
				allHTML += this.renderFeaturedSectionHTML(featuredBook, positionsByTitle.get(featuredBook.title) || 0);
				allHTML += `<div class="libraryShelfHeader">All Books <span>(${library.length})</span></div>`;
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
			allHTML += `<div class="libraryShelfGrid">${cardsHTML}</div>`;
		}

		if (library.length === 0) {
			const hasFilters = this.librarySearchTerm.length > 0 || this.libraryStatusFilter !== "all";
			allHTML = `
				<div class="libraryItem libraryEmpty ${this.libraryFormat === "grid" ? "libraryEmptyCard" : ""}">
					<div class="libraryEmptyText">
						${books.length === 0
							? "Your library is empty. Add an EPUB book to get started."
							: hasFilters
								? "No books match your current search or filter."
								: "Your library is empty."}
					</div>
					<div class="libraryEmptyActions">
						${books.length === 0
							? `<button type="button" class="libraryEmptyBtn" id="libraryEmptyAddBtn">Add book</button>`
							: hasFilters
								? `<button type="button" class="libraryEmptyBtn" id="libraryEmptyClearBtn">Clear filters</button>`
								: ""}
					</div>
				</div>
			`;
		}

		if (this.libraryFormat === "list") {
			allHTML = `
				<div class="libraryItem libraryHeader">
					<div class="libraryImage"></div>
					<div class="libraryTitle">Title
						<img
							src="assets/up-arrow.png"
							class="librarySortIcon icon${this.libraryDescending} ${this.libraryFilter === "title" ? "current" : ""}">
					</div>
					<div class="libraryAuthor">Author
						<img
							src="assets/up-arrow.png"
							class="librarySortIcon icon${this.libraryDescending} ${this.libraryFilter === "author" ? "current" : ""}">
					</div>
					<div class="librarySize">Size
						<img
							src="assets/up-arrow.png"
							class="librarySortIcon icon${this.libraryDescending} ${this.libraryFilter === "size" ? "current" : ""}">
					</div>
					<div class="libraryProgress">Progress</div>
					<div class="libraryOpened">Last Opened
						<img
							src="assets/up-arrow.png"
							class="librarySortIcon icon${this.libraryDescending} ${this.libraryFilter === "last-opened" ? "current" : ""}">
					</div>
				</div>
			` + allHTML;
		}

		const prevTitles = new Set([...container.querySelectorAll(".libaryElement")].map(e => e.title));
		const wasEmpty = Boolean(container.querySelector(".libraryEmpty"));

		container.innerHTML = allHTML;

		if (options.animateItems && !this.prefersReducedMotion()) {
			container.classList.remove("animate-items");
			void container.offsetWidth;
			container.classList.add("animate-items");
		} else if (options.animateNewItems && !this.prefersReducedMotion()) {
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

		reader.util.loadAllElems(".libaryElement").forEach(elem => {
			elem.addEventListener("click", () => this.loadBook(elem.title));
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
					this.openInfoBox(card.title);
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
				this.librarySearchTerm = "";
				this.libraryStatusFilter = "all";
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

		if (this.libraryFormat === "list") {
			reader.util.loadElem(".libraryTitle").addEventListener("click", () => {
				this.libraryDescending = this.libraryFilter === "title" ? !this.libraryDescending : true;
				this.libraryFilter = "title";
				this.syncLibrarySortControls();
				this.renderBooks({ animateItems: true });
			});

			reader.util.loadElem(".libraryAuthor").addEventListener("click", () => {
				this.libraryDescending = this.libraryFilter === "author" ? !this.libraryDescending : true;
				this.libraryFilter = "author";
				this.syncLibrarySortControls();
				this.renderBooks({ animateItems: true });
			});

			reader.util.loadElem(".librarySize").addEventListener("click", () => {
				this.libraryDescending = this.libraryFilter === "size" ? !this.libraryDescending : true;
				this.libraryFilter = "size";
				this.syncLibrarySortControls();
				this.renderBooks({ animateItems: true });
			});

			reader.util.loadElem(".libraryOpened").addEventListener("click", () => {
				this.libraryDescending = this.libraryFilter === "last-opened" ? !this.libraryDescending : true;
				this.libraryFilter = "last-opened";
				this.syncLibrarySortControls();
				this.renderBooks({ animateItems: true });
			});
		}
		} finally {
			this.currentlyRendering = false;
			if (this.pendingBookRender) {
				this.pendingBookRender = false;
				this.renderBooks(options);
			}
		}
	}

	openBookContextMenu(event, title) {
		this.closeContextMenu(true);
		const contextMenu = reader.util.createElement("div", this.container, "contextMenu");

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

		if (!this.prefersReducedMotion()) {
			contextMenu.classList.add("menu-enter");
			requestAnimationFrame(() => {
				contextMenu.classList.remove("menu-enter");
			});
		}

		contextMenu.addEventListener("click", event => {
			if (!event.target.classList.contains("contextMenuItem")) {
				return;
			}

			if (event.target.id === "contextMenuOpen") {
				this.loadBook(title);
			}

			if (event.target.id === "contextMenuDetails") {
				this.openInfoBox(title);
			}

			if (event.target.id === "contextMenuDelete") {
				this.openDeleteDialog(title);
			}

			this.closeContextMenu();
		});
	}

	async closeContextMenu(immediate = false) {
		const menus = reader.util.loadAllElems(".contextMenu");
		if (!menus.length) {
			return;
		}
		if (immediate || this.prefersReducedMotion()) {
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
			await this.waitForTransition(menu, 130);
			menu.remove();
		}));
	}

	onMouseDown(event) {
		if (this.currentView !== "library") {
			return;
		}

		if (!event.target.className.includes("contextMenu")) {
			this.closeContextMenu();
		}
	}

	filterBooks(books) {
		const searchTerms = this.librarySearchTerm.toLowerCase().split(" ");

		return books.filter(book => {
			return searchTerms.every(term => {
				return `${book.title} ${book.attributes["Creator"] || ""}`
					.toLowerCase()
					.includes(term);
			});
		});
	}

	sortBooks(books) {
		switch (this.libraryFilter) {
			case "last-opened":
				books.sort((a, b) => {
					const openedA = a.lastOpened || 0;
					const openedB = b.lastOpened || 0;
					return this.libraryDescending ? openedB - openedA : openedA - openedB;
				});
				break;
			case "title":
				books.sort((a, b) => this.libraryDescending
					? b.title.localeCompare(a.title)
					: a.title.localeCompare(b.title));
				break;
			case "author":
				books.sort((a, b) => {
					const authorA = a.attributes["Creator"] || "Unknown";
					const authorB = b.attributes["Creator"] || "Unknown";
					return this.libraryDescending
						? authorB.localeCompare(authorA)
						: authorA.localeCompare(authorB);
				});
				break;
			case "size":
				books.sort((a, b) => this.libraryDescending
					? b.size - a.size
					: a.size - b.size);
				break;
		}

		return books;
	}

	async createGutenberg(search="", isSearch=false) {
		let tab = null;
		let container = null;

		if (isSearch && this.currentView === "gutenberg") {
			tab = { token: this.tabTransitionToken, container: reader.util.loadElem(".container"), animateEnter: false };
			container = tab.container;
		} else {
			tab = await this.prepareTabContainer("gutenberg", "Project Gutenberg – Andromeda");
			if (!tab) {
				return;
			}
			container = tab.container;
		}

		if (!isSearch || this.currentView !== "gutenberg" || !container.querySelector(".libraryBooksHolder")) {
			container.innerHTML = `
				<h1 class="sectionHeading">Project Gutenberg</h1>
				<div class="libraryControlsHolder">
					<div class="libraryControlsSection">
						<div class="librarySearchInputHolder">
							<img src="assets/browse.png" class="librarySearchInputIcon" draggable="false">
							<input
								class="librarySearchInput"
								placeholder="Search for title or author..."
								value="${search}">
						</div>
						<button id="gutenbergSearchButton">Search</button>
					</div>
				</div>
				<div class="libraryBooksHolder"></div>
			`;

			const searchButton = reader.util.loadElem("#gutenbergSearchButton");
			const searchInput = reader.util.loadElem(".librarySearchInput");

			searchButton.addEventListener("click", () => this.createGutenberg(searchInput.value, true));
			searchInput.addEventListener("keydown", event => {
				if (event.key === "Enter") {
					this.createGutenberg(searchInput.value, true);
				}
			});
		}

		const booksHolder = reader.util.loadElem(".libraryBooksHolder");
		if (isSearch && !this.prefersReducedMotion()) {
			booksHolder.classList.add("is-switching");
			await this.waitForTransition(booksHolder, 130);
		}
		booksHolder.innerHTML = `
			<div class="libraryItem libraryHeader">
				<div class="libraryImage"></div>
				<div class="libraryTitle">Title
					${this.libraryFilter === "title"
						? `<img src="assets/up-arrow.png" class="librarySortIcon icon${this.libraryDescending}">`
						: ""}
				</div>
				<div class="libraryAuthor">Author
					${this.libraryFilter === "author"
						? `<img src="assets/up-arrow.png" class="librarySortIcon icon${this.libraryDescending}">`
						: ""}
				</div>
				<div class="librarySize">Downloads
					${this.libraryFilter === "size"
						? `<img src="assets/up-arrow.png" class="librarySortIcon icon${this.libraryDescending}">`
						: ""}
				</div>
			</div>
		`;

		if (tab.animateEnter) {
			await this.finishTabEnter(tab.container, tab.token, tab.animateEnter);
		}

		const gutenberg = await reader.gutenberg.loadBooks("popular", search);
		if (tab.token !== this.tabTransitionToken) {
			return;
		}

		for (const item of gutenberg) {
			const bookElem = reader.util.createElement("div", booksHolder, "libraryItem libaryElement").setAttributes({
				title: item.title
			});

			const author = item.author || "Unknown";

			bookElem.innerHTML += `
				<div class="libraryImage">
					<img src="${item.cover}" draggable="false">
				</div>
				<div class="libraryTitle"><span>${item.title}</span></div>
				<div class="libraryAuthor"><span>${author}</span></div>
				<div class="librarySize">${item.downloads}</div>
				<div class="librarySize"></div>
				<div class="libraryOpened gutenbergDownloadHolder">
					<a href="${item.url}" target="_blank">
						<button class="gutenbergDownload">Download</button>
					</a>
				</div>
			`;
		}

		booksHolder.classList.remove("is-switching");
		if (!this.prefersReducedMotion()) {
			booksHolder.classList.remove("animate-items");
			void booksHolder.offsetWidth;
			booksHolder.classList.add("animate-items");
		}
	}

	async createSettings(container, isSmall=false) {
		const isReader = this.currentView === "reader";
		let tab = null;
		if (!container) {
			tab = await this.prepareTabContainer("settings", "Settings – Andromeda");
			if (!tab) {
				return;
			}
			container = tab.container;
		}

		const fontSize = await reader.store.loadSetting("fontSize");
		const lineHeight = await reader.store.loadSetting("lineSpacing");
		const maxWidth = await reader.store.loadSetting("maxWidth");
		const scrollingMode = await reader.store.loadSetting("scrollingMode");
		const font = await reader.store.loadSetting("font");
		const disableDrag = await reader.store.loadSetting("disableDrag");
		const disableStylesheets = await reader.store.loadSetting("disableStylesheets");
		if (tab && tab.token !== this.tabTransitionToken) {
			return;
		}

		container.innerHTML = `
			${isSmall ? "" : `<h1 class="sectionHeading">Settings</h1>`}
			<div class="settingsContainer">
				<div class="settingsSection">
					<div class="settingsSectionTitle">Theme</div>
					<div class="settingsSectionFlex">
						<div
							class="settingsTheme ${isReader ? "settingsThemeSmall" : ""}"
							id="settingsTheme-light">Light</div>
						<div
							class="settingsTheme ${isReader ? "settingsThemeSmall" : ""}"
							id="settingsTheme-sepia">Sepia</div>
						<div
							class="settingsTheme ${isReader ? "settingsThemeSmall" : ""}"
							id="settingsTheme-dark">Dark</div>
						<div
							class="settingsTheme ${isReader ? "settingsThemeSmall" : ""}"
							id="settingsTheme-night">Night</div>
						<div
							class="settingsTheme ${isReader ? "settingsThemeSmall" : ""}"
							id="settingsTheme-aurora">Aurora</div>
					</div>
				</div>
				<div class="settingsSection">
					<div class="settingsSectionTitle">Scrolling Mode</div>
					<div class="settingsSectionFlex">
						<div class="settingsTextOption scrollingModeOption">
							Paginated
							${scrollingMode === "paginated" ? `<img class="buttonIconImage" src="assets/check.png">` : ""}
						</div>
						<div class="settingsTextOption scrollingModeOption">
							Continuous
							${scrollingMode === "continuous" ? `<img class="buttonIconImage" src="assets/check.png">` : ""}
						</div>
					</div>
				</div>
				<div class="settingsSection">
					<div class="settingsSectionTitle">Font</div>
					<div class="settingsSectionFlex">
						<div class="settingsTextOption fontOption">
							Sans-serif
							${font === "sans-serif" ? `<img class="buttonIconImage" src="assets/check.png">` : ""}
						</div>
						<div class="settingsTextOption fontOption">
							Serif
							${font === "serif" ? `<img class="buttonIconImage" src="assets/check.png">` : ""}
						</div>
						<div class="settingsTextOption fontOption">
							Monospace
							${font === "monospace" ? `<img class="buttonIconImage" src="assets/check.png">` : ""}
						</div>
					</div>
				</div>
				<div class="settingsSection">
					<div class="settingsSectionTitle">Font Size</div>
					<input
						type="range"
						min="15"
						max="25"
						value="${fontSize}"
						step="1"
						class="settingsSlider"
						id="settingsFontSize">
					<div class="sliderTicks" id="fontSizeTicks"></div>
					<p id="fontSizeSample" style="font-size: ${fontSize}px;">
						The quick brown fox jumps over the lazy dog.
					</p>
				</div>
				<div class="settingsSection">
					<div class="settingsSectionTitle">Line Height</div>
					<input
						type="range"
						min="1.05"
						max="1.95"
						value="${lineHeight}"
						step="0.1"
						class="settingsSlider"
						id="settingsLineHeight">
					<div class="sliderTicks" id="lineHeightTicks"></div>
					<p style="line-height: ${lineHeight}em; max-width: 600px;" id="lineHeightSample">
						Lorem ipsum dolor sit amet, consectetur adipiscing elit. Proin vestibulum velit et pellentesque finibus.
						Sed volutpat purus pulvinar, molestie sem non, mattis nulla. Pellentesque fringilla condimentum tortor at consequat.
						Vivamus vitae sem ultricies, viverra leo a, congue nisi.
					</p>
				</div>
				<div class="settingsSection">
					<div class="settingsSectionTitle">Maximum Reader Width</div>
					<input
						type="range"
						min="1000"
						max="2000"
						value="${maxWidth}"
						step="100"
						class="settingsSlider"
						id="settingsMaxWidth">
					<div class="sliderTicks" id="maxWidthTicks"></div>
					<p id="maxWidthNum">${maxWidth} pixels</p>
				</div>
				<div class="settingsSection">
					<div class="settingsSectionTitle">Additional options</div>
					<div class="settingsSliderContainer">
						<div class="settingsSliderText">Disable drag to scroll</div>
						<div>
							<div class="settingsCheckSlider ${disableDrag ? "active" : ""}" data-prop="disableDrag">
								<div></div>
							</div>
						</div>
					</div>
					<div class="settingsSliderContainer">
						<div class="settingsSliderText">Disable custom book styles</div>
						<div>
							<div class="settingsCheckSlider ${disableStylesheets ? "active" : ""}" data-prop="disableStylesheets">
								<div></div>
							</div>
						</div>
					</div>
				</div>
			</div>
		`;

		const fontSizeTicks = reader.util.loadElem("#fontSizeTicks");
		for (let i = 15; i <= 25; i++) {
			reader.util.createElement("span", fontSizeTicks).setAttributes({ value: i });
		}

		const lineHeightTicks = reader.util.loadElem("#lineHeightTicks");
		for (let i = 1.05; i < 2.05; i += 0.1) {
			reader.util.createElement("span", lineHeightTicks).setAttributes({ value: i });
		}

		const maxWidthTicks = reader.util.loadElem("#maxWidthTicks");
		for (let i = 1000; i <= 2000; i += 100) {
			reader.util.createElement("span", maxWidthTicks).setAttributes({ value: i });
		}

		const themeElems = reader.util.loadAllElems(".settingsTheme");
		themeElems.forEach(elem => elem.addEventListener("click", async () => {
			await reader.store.updateSetting("theme", elem.id.split("-")[1]);
			this.loadTheme(elem.id.split("-")[1]);
		}));

		const fontSizeSlider = reader.util.loadElem("#settingsFontSize");
		fontSizeSlider.addEventListener("input", async () => {
			await reader.store.updateSetting("fontSize", fontSizeSlider.value);
			reader.util.loadElem("#fontSizeSample").style.fontSize = `${fontSizeSlider.value}px`;

			if (isReader) {
				reader.renderer.onResize(true);
			}
		});

		const lineHeightSlider = reader.util.loadElem("#settingsLineHeight");
		lineHeightSlider.addEventListener("input", async () => {
			await reader.store.updateSetting("lineSpacing", lineHeightSlider.value);
			reader.util.loadElem("#lineHeightSample").style.lineHeight = lineHeightSlider.value;

			if (isReader) {
				reader.renderer.onResize(true);
			}
		});

		const maxWidthSlider = reader.util.loadElem("#settingsMaxWidth");
		maxWidthSlider.addEventListener("input", async () => {
			await reader.store.updateSetting("maxWidth", maxWidthSlider.value);
			reader.util.loadElem("#maxWidthNum").innerText = `${maxWidthSlider.value} pixels`;

			if (isReader) {
				reader.renderer.onResize(true);
			}
		});

		const updateTextOptionCheck = (selector, selectedElem) => {
			container.querySelectorAll(selector).forEach(opt => {
				const existingCheck = opt.querySelector("img");
				if (existingCheck) {
					existingCheck.remove();
				}
			});
			const check = document.createElement("img");
			check.className = "buttonIconImage";
			check.src = "assets/check.png";
			selectedElem.appendChild(check);
		};

		container.querySelectorAll(".scrollingModeOption").forEach(elem => {
			elem.addEventListener("click", async () => {
				await reader.store.updateSetting("scrollingMode", elem.innerText.trim().toLowerCase());
				updateTextOptionCheck(".scrollingModeOption", elem);
				
				if (isReader) {
					reader.renderer.onResize(true);
				}
			});
		});

		container.querySelectorAll(".fontOption").forEach(elem => {
			elem.addEventListener("click", async () => {
				await reader.store.updateSetting("font", elem.innerText.trim().toLowerCase());
				updateTextOptionCheck(".fontOption", elem);
				
				if (isReader) {
					reader.renderer.onResize(true);
				}
			});
		});

		container.querySelectorAll(".settingsCheckSlider").forEach(elem => {
			elem.addEventListener("click", async () => {
				const active = ![...elem.classList].includes("active");
				active ? elem.classList.add("active") : elem.classList.remove("active");
				await reader.store.updateSetting(elem.dataset["prop"], active);

				if (isReader) {
					reader.renderer.onSettingChange();
				}
			});
		});

		if (tab) {
			await this.finishTabEnter(tab.container, tab.token, tab.animateEnter);
		}
	}

	async createAbout() {
		const tab = await this.prepareTabContainer("about", "About – Andromeda");
		if (!tab) {
			return;
		}

		const container = tab.container;

		container.innerHTML = `
			<div class="aboutContainer">
				<img src="assets/logo.png" class="aboutLogo" draggable="false">
				<div class="aboutTitle">Andromeda: EPUB Reader for Chrome</div>
				<div class="aboutSubTitle">Version ${reader.version}</div>
				<div class="aboutText">
					A completely free, <a href="https://github.com/liamstrilchuk/andromeda" target="_blank">open-source</a>
					ebook library for Chrome.
				</div>
				<div class="aboutText">
					Questions, comments, or suggestions? Add an issue on
					<a href="https://github.com/liamstrilchuk/andromeda/issues" target="_blank">this project's GitHub page</a>.
				</div>
				<div class="aboutText">Created by Liam Strilchuk</div>
			</div>
		`;

		await this.finishTabEnter(tab.container, tab.token, tab.animateEnter);
	}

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

		reader.util.loadElem("#overlayButtonBack").addEventListener(
			"click",
			() => this.closeReader()
		);
		reader.util.loadElem("#overlayButtonInfo").addEventListener(
			"click",
			() => this.openInfoBox(reader.renderer.book.title)
		);
		reader.util.loadElem("#overlayButtonSettings").addEventListener(
			"click",
			() => this.openSettingsBox()
		);
		reader.util.loadElem("#overlayButtonTOC").addEventListener(
			"click",
			() => this.openTOCBox(reader.renderer.book.tableOfContents)
		);
		reader.util.loadElem("#overlayButtonBookmarks").addEventListener(
			"click",
			() => this.openBookmarks()
		);

		return {
			reader: readerElem,
			overlay: readerOverlay
		};
	}

	loadTheme(theme) {
		// remove all existing theme stylesheets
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

	showBookLoading(fileName) {
		reader.util.loadAllElems("#bookLoadingContainer")
			.forEach(elem => elem.remove());

		const container = reader.util
			.createElement("div", this.container)
			.setAttributes({
				id: "bookLoadingContainer",
				role: "status",
				"aria-live": "polite"
			});

		const box = reader.util
			.createElement("div", container)
			.setAttributes({ id: "bookLoadingBox" });

		const titleElem = reader.util
			.createElement("div", box)
			.setAttributes({ id: "bookLoadingTitle" });
		titleElem.textContent = fileName ? fileName.replace(/\.epub$/i, "") : "Loading book...";

		const statusElem = reader.util
			.createElement("div", box)
			.setAttributes({ id: "bookLoadingStatus" });
		statusElem.textContent = "Preparing to load book...";

		const track = reader.util
			.createElement("div", box)
			.setAttributes({ id: "bookLoadingProgressTrack" });

		const bar = reader.util
			.createElement("div", track)
			.setAttributes({ id: "bookLoadingProgressBar" });
		bar.style.width = "0%";

		const detailElem = reader.util
			.createElement("div", box)
			.setAttributes({ id: "bookLoadingDetail" });
		detailElem.textContent = "0%";

		if (!this.prefersReducedMotion()) {
			container.classList.add("modal-enter");
			requestAnimationFrame(() => {
				container.classList.remove("modal-enter");
			});
		}
	}

	updateBookLoading({ title, status, progress, detail } = {}) {
		const container = this.container.querySelector("#bookLoadingContainer");
		if (!container || container.dataset.closing === "true") {
			return;
		}
		if (title) {
			const titleElem = container.querySelector("#bookLoadingTitle");
			if (titleElem) {
				titleElem.textContent = title;
			}
		}
		if (status) {
			const statusElem = container.querySelector("#bookLoadingStatus");
			if (statusElem) {
				statusElem.textContent = status;
			}
		}
		if (typeof progress === "number") {
			const bar = container.querySelector("#bookLoadingProgressBar");
			if (bar) {
				bar.style.width = `${Math.max(0, Math.min(100, progress))}%`;
			}
		}
		if (detail !== undefined) {
			const detailElem = container.querySelector("#bookLoadingDetail");
			if (detailElem) {
				detailElem.textContent = detail;
			}
		}
	}

	async hideBookLoading() {
		const container = this.container.querySelector("#bookLoadingContainer");
		if (!container || container.dataset.closing === "true") {
			return;
		}
		container.dataset.closing = "true";

		if (!this.prefersReducedMotion()) {
			container.classList.remove("modal-enter");
			container.classList.add("modal-exit");
			await this.waitForTransition(container, 180);
		}

		container.remove();
	}

	createInfoBox(html, title) {
		const existing = this.container.querySelector("#infoBoxContainer");
		let infoBoxContainer = existing && existing.dataset.closing !== "true" ? existing : null;
		let infoBox = infoBoxContainer ? infoBoxContainer.querySelector("#infoBox") : null;
		const isNew = !infoBoxContainer || !infoBox;

		if (isNew) {
			reader.util.loadAllElems("#infoBoxContainer")
				.forEach(elem => elem.remove());

			infoBoxContainer = reader.util
				.createElement("div", this.container)
				.setAttributes({ id: "infoBoxContainer" });

			infoBox = reader.util
				.createElement("div", infoBoxContainer)
				.setAttributes({ id: "infoBox" });

			infoBoxContainer.addEventListener("click", event => {
				if (event.target === infoBoxContainer) {
					this.closeInfoBox();
				}
			});
		}

		infoBox.innerHTML = `
			${title ? `<div class="infoBoxItem">
				<span class="infoBoxItemTitle">${title}</span>
				<span id="infoBoxButtonClose"><img src="assets/close.png" draggable="false"></span>
			</div>` : ""}${html}
		`;

		if (title) {
			infoBox.querySelector("#infoBoxButtonClose").addEventListener(
				"click",
				() => this.closeInfoBox()
			);
		}

		if (isNew && !this.prefersReducedMotion()) {
			infoBoxContainer.classList.add("modal-enter");
			requestAnimationFrame(() => {
				infoBoxContainer.classList.remove("modal-enter");
			});
		}
	}

	async closeInfoBox() {
		const infoBoxContainer = this.container.querySelector("#infoBoxContainer");
		if (!infoBoxContainer || infoBoxContainer.dataset.closing === "true") {
			return;
		}
		infoBoxContainer.dataset.closing = "true";

		if (!this.prefersReducedMotion()) {
			infoBoxContainer.classList.remove("modal-enter");
			infoBoxContainer.classList.add("modal-exit");
			await this.waitForTransition(infoBoxContainer, 180);
		}

		infoBoxContainer.remove();
	}

	async openBookmarks() {
		const title = reader.renderer.book.title;
		const bookmarks = (await reader.store.loadBookmarks(title))
			.sort((a, b) => a.chapter === b.chapter ? a.anchor - b.anchor : a.chapter - b.chapter);

		let html = bookmarks.length ? "" : `<div class="infoBoxItem">You have not added any bookmarks.</div>`;

		for (const bookmark of bookmarks) {
			const chapterName = reader.renderer.book.contents[bookmark.chapter].title || "Untitled chapter";
			const bookmarkId = `${bookmark.chapter}-${bookmark.anchor}`;

			html += `
				<div class="bookmarkItem" data-bid="${bookmarkId}">
					<div class="bookmarkHeader">
						<div class="bookmarkHeaderLeft">
							<img
								class="buttonIconImage"
								src="assets/${bookmark.annotation ? "note" : "bookmarks"}.png">
							<div class="bookmarkPosition">${chapterName}, Anchor ${bookmark.anchor}</div>
						</div>
						<div class="bookmarkHeaderRight">
							<div class="bookmarkControl bookmarkEdit" title="Edit annotation" data-bid="${bookmarkId}">
								<img class="buttonIconImage" src="assets/edit.png">
							</div>
							<div class="bookmarkControl bookmarkDelete" title="Delete bookmark" data-bid="${bookmarkId}">
								<img class="buttonIconImage" src="assets/trash.png">
							</div>
							<div class="bookmarkControl bookmarkGo" title="Go to position" data-bid="${bookmarkId}">
								<img class="buttonIconImage" id="goToBookmark" src="assets/up-arrow.png">
							</div>
						</div>
					</div>
					<div class="bookmarkText ${bookmark.annotation ? "" : "empty"}">
						${reader.util.sanitizeText(bookmark.annotation).replaceAll("\n", "<br>")}
					</div>
				</div>
			`;
		}

		const getBookmarkById = (id) => {
			const [ chapter, anchor ] = id.split("-").map(e => Number(e));

			return bookmarks.find(b => b.chapter === chapter && b.anchor === anchor);
		}

		this.createInfoBox(html, "Bookmarks and annotations");

		let isEditing = false;
		reader.util.loadAllElems(".bookmarkEdit").forEach(elem => {
			const bookmark = getBookmarkById(elem.dataset["bid"]);

			elem.addEventListener("click", () => {
				if (isEditing) {
					return;
				}
				isEditing = true;
				const timeOpened = new Date().getTime();
				const textContainer = reader.util
					.loadElem(`.bookmarkItem[data-bid="${elem.dataset["bid"]}"] .bookmarkText`);

				textContainer.innerHTML = `<textarea placeholder="Enter an annotation..."></textarea>`;
				const textarea = textContainer.querySelector("textarea");
				textarea.value = reader.util.sanitizeText(bookmark.annotation);
				textarea.focus();

				const clickListenerFunc = () => {
					if (new Date().getTime() - timeOpened > 100) {
						doneEditing();
					}
				};

				window.addEventListener("click", clickListenerFunc);

				const doneEditing = async () => {
					window.removeEventListener("click", clickListenerFunc);
					const newValue = reader.util
						.sanitizeText(textarea.value.trim());
					await reader.store.addBookmark(
						reader.renderer.book.title,
						bookmark.chapter, bookmark.anchor,
						newValue
					);
					this.openBookmarks();
					reader.renderer.addBookmarkHighlights();
				}

				textarea.addEventListener("keydown", event => {
					if (event.key.toLowerCase() === "escape" ||
						(event.key.toLowerCase() === "enter" && !event.shiftKey)) {
						doneEditing();
						event.preventDefault();
					}

					event.stopPropagation();
				});

				textarea.addEventListener("click", e => e.stopPropagation());
			});
		});

		reader.util.loadAllElems(".bookmarkDelete").forEach(elem => {
			const bookmark = getBookmarkById(elem.dataset["bid"]);

			elem.addEventListener("click", async () => {
				await reader.store.removeBookmark(
					reader.renderer.book.title,
					bookmark.chapter, bookmark.anchor
				);
				this.openBookmarks();
				reader.renderer.addBookmarkHighlights();
			});
		});

		reader.util.loadAllElems(".bookmarkGo").forEach(elem => {
			const bookmark = getBookmarkById(elem.dataset["bid"]);

			elem.addEventListener("click", async () => {
				await this.closeInfoBox();

				reader.renderer.position.chapter = bookmark.chapter;
				await reader.renderer.loadChapter(bookmark.anchor);
				reader.renderer.page = await reader.renderer.getPageFromAnchor(bookmark.anchor);
				reader.renderer.onResize();
			});
		});
	}

	async goToBookmark(chapter, anchor, openEditor) {
		await this.openBookmarks();

		const elem = reader.util.loadElem(`.bookmarkItem[data-bid="${chapter}-${anchor}"]`);
		elem.parentElement.scrollTo({ y: elem.scrollTop });
		elem.classList.add("selected");

		if (openEditor) {
			elem.querySelector(".bookmarkEdit").click();
		}
	}

	async openInfoBox(title) {
		const book = await reader.store.loadBook(title);

		let html = `
			<div class="infoBoxItem">
				<span class="infoBoxItemTitle small">Title</span>
				<span>${title}</span>
			</div>
		`;

		for (const [key, value] of Object.entries(book.attributes)) {
			html += `
				<div class="infoBoxItem">
					<span class="infoBoxItemTitle small">${key}</span>
					<span>${value}</span>
				</div>
			`;
		}

		this.createInfoBox(html, "Book information");
	}

	openTOCBox(toc) {
		const html = toc.length ? toc.map(item => `
			<div class="infoBoxItem tocElem" data-filename="${item.content}">
				<span style="margin-left: ${item.indentation * 20}px; pointer-events: none;">${item.title}</span>
			</div>
		`).join("") : `<div class="infoBoxItem">This book does not have a table of contents.</div>`;

		this.createInfoBox(html, "Table of contents");

		reader.util.loadAllElems(".tocElem").forEach(elem => {
			elem.addEventListener("click", event => {
				const chapter = reader.renderer.book.contents
					.find(item => item.filename === event.target.dataset.filename);

				if (chapter) {
					reader.renderer.position.chapter = reader.renderer.book.contents.indexOf(chapter);
					reader.renderer.loadChapter();
					this.closeInfoBox();
				}
			});
		});
	}

	openSettingsBox() {
		this.createInfoBox(`
			<div id="settingsInfoBox"></div>
		`, "Settings");

		this.createSettings(reader.util.loadElem("#settingsInfoBox"), true);
	}

	openDeleteDialog(title) {
		this.createInfoBox(`
			<div id="deleteDialog">
				<div id="deleteText">Are you sure you want to delete <i>${title}</i>?</div>
				<div id="deleteButtons">
					<button id="cancelDeleteButton">Cancel</button>
					<button id="deleteBookButton">Delete</button>
				</div>
			</div>
		`);

		reader.util.loadElem("#deleteBookButton").addEventListener("click", async () => {
			await reader.store.removeFromLibrary(title);
			await this.closeInfoBox();
			await this.renderBooks({ animateItems: true });
		});

		reader.util.loadElem("#cancelDeleteButton").addEventListener(
			"click",
			() => this.closeInfoBox()
		);
	}
}