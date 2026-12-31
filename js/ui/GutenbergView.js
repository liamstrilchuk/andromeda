/**
 * Manages the Project Gutenberg discovery and search view.
 */
class GutenbergView {
	constructor(ui) {
		this.ui = ui;
	}

	/**
	 * Renders the Gutenberg catalog view or updates the list for a search query.
	 * @param {string} [search=""] - Search query string.
	 * @param {boolean} [isSearch=false] - True when updating an already-active Gutenberg tab.
	 */
	async render(search = "", isSearch = false) {
		let tab = null;
		let container = null;

		if (isSearch && this.ui.currentView === "gutenberg") {
			tab = {
				token: this.ui.tabTransitionToken,
				container: reader.util.loadElem(".container"),
				animateEnter: false
			};
			container = tab.container;
		} else {
			tab = await this.ui.prepareTabContainer("gutenberg", "Project Gutenberg – Andromeda");
			if (!tab) {
				return;
			}
			container = tab.container;
		}

		if (!isSearch || this.ui.currentView !== "gutenberg" || !container.querySelector(".libraryBooksHolder")) {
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

			searchButton.addEventListener("click", () => this.render(searchInput.value, true));
			searchInput.addEventListener("keydown", event => {
				if (event.key === "Enter") {
					this.render(searchInput.value, true);
				}
			});
		}

		const booksHolder = reader.util.loadElem(".libraryBooksHolder");
		if (isSearch && !this.ui.prefersReducedMotion()) {
			booksHolder.classList.add("is-switching");
			await this.ui.waitForTransition(booksHolder, 130);
		}

		const { filter, descending } = this.ui.libraryView;
		booksHolder.innerHTML = `
			<div class="libraryItem libraryHeader">
				<div class="libraryImage"></div>
				<div class="libraryTitle">Title
					${filter === "title"
						? `<img src="assets/up-arrow.png" class="librarySortIcon icon${descending}">`
						: ""}
				</div>
				<div class="libraryAuthor">Author
					${filter === "author"
						? `<img src="assets/up-arrow.png" class="librarySortIcon icon${descending}">`
						: ""}
				</div>
				<div class="librarySize">Downloads
					${filter === "size"
						? `<img src="assets/up-arrow.png" class="librarySortIcon icon${descending}">`
						: ""}
				</div>
			</div>
		`;

		if (tab.animateEnter) {
			await this.ui.finishTabEnter(tab.container, tab.token, tab.animateEnter);
		}

		const gutenberg = await reader.gutenberg.loadBooks("popular", search);
		if (tab.token !== this.ui.tabTransitionToken) {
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
		if (!this.ui.prefersReducedMotion()) {
			booksHolder.classList.remove("animate-items");
			void booksHolder.offsetWidth;
			booksHolder.classList.add("animate-items");
		}
	}
}
