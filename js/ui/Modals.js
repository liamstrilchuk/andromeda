/**
 * Manages modal overlays: book loading progress, info box, bookmarks/annotations,
 * table of contents, compact reader settings, and delete confirmation.
 */
class Modals {
	constructor(ui) {
		this.ui = ui;
	}

	/**
	 * Displays the modal progress indicator while an EPUB file is being parsed and stored.
	 */
	showBookLoading(fileName) {
		reader.util.loadAllElems("#bookLoadingContainer")
			.forEach(elem => elem.remove());

		const container = reader.util
			.createElement("div", this.ui.container)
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

		if (!this.ui.prefersReducedMotion()) {
			container.classList.add("modal-enter");
			requestAnimationFrame(() => {
				container.classList.remove("modal-enter");
			});
		}
	}

	/**
	 * Updates text and progress bar state on the active book-loading modal.
	 */
	updateBookLoading({ title, status, progress, detail } = {}) {
		const container = this.ui.container.querySelector("#bookLoadingContainer");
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
		const container = this.ui.container.querySelector("#bookLoadingContainer");
		if (!container || container.dataset.closing === "true") {
			return;
		}
		container.dataset.closing = "true";

		if (!this.ui.prefersReducedMotion()) {
			container.classList.remove("modal-enter");
			container.classList.add("modal-exit");
			await this.ui.waitForTransition(container, 180);
		}

		container.remove();
	}

	/**
	 * Creates or updates the shared modal dialog container (#infoBoxContainer).
	 * @param {string} html - Inner HTML for the modal body.
	 * @param {string} [title] - Optional header title with a close button.
	 */
	createInfoBox(html, title) {
		const existing = this.ui.container.querySelector("#infoBoxContainer");
		let infoBoxContainer = existing && existing.dataset.closing !== "true" ? existing : null;
		let infoBox = infoBoxContainer ? infoBoxContainer.querySelector("#infoBox") : null;
		const isNew = !infoBoxContainer || !infoBox;

		if (isNew) {
			reader.util.loadAllElems("#infoBoxContainer")
				.forEach(elem => elem.remove());

			infoBoxContainer = reader.util
				.createElement("div", this.ui.container)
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

		if (isNew && !this.ui.prefersReducedMotion()) {
			infoBoxContainer.classList.add("modal-enter");
			requestAnimationFrame(() => {
				infoBoxContainer.classList.remove("modal-enter");
			});
		}
	}

	async closeInfoBox() {
		const infoBoxContainer = this.ui.container.querySelector("#infoBoxContainer");
		if (!infoBoxContainer || infoBoxContainer.dataset.closing === "true") {
			return;
		}
		infoBoxContainer.dataset.closing = "true";

		if (!this.ui.prefersReducedMotion()) {
			infoBoxContainer.classList.remove("modal-enter");
			infoBoxContainer.classList.add("modal-exit");
			await this.ui.waitForTransition(infoBoxContainer, 180);
		}

		infoBoxContainer.remove();
	}

	/**
	 * Opens the bookmarks & annotations modal for the currently open book.
	 */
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
			const [chapter, anchor] = id.split("-").map(e => Number(e));
			return bookmarks.find(b => b.chapter === chapter && b.anchor === anchor);
		};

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

				// Ignore the opening click event before treating window clicks as save-and-close.
				const clickListenerFunc = () => {
					if (new Date().getTime() - timeOpened > 100) {
						doneEditing();
					}
				};

				window.addEventListener("click", clickListenerFunc);

				const doneEditing = async () => {
					window.removeEventListener("click", clickListenerFunc);
					const newValue = reader.util.sanitizeText(textarea.value.trim());
					await reader.store.addBookmark(
						reader.renderer.book.title,
						bookmark.chapter,
						bookmark.anchor,
						newValue
					);
					this.openBookmarks();
					reader.renderer.addBookmarkHighlights();
				};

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
					bookmark.chapter,
					bookmark.anchor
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

		this.ui.settingsView.render(reader.util.loadElem("#settingsInfoBox"), true);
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
			await this.ui.libraryView.renderBooks({ animateItems: true });
		});

		reader.util.loadElem("#cancelDeleteButton").addEventListener(
			"click",
			() => this.closeInfoBox()
		);
	}
}
