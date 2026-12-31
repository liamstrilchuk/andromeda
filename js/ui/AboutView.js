/**
 * Manages the About view displaying application version and project links.
 */
class AboutView {
	constructor(ui) {
		this.ui = ui;
	}

	async render() {
		const tab = await this.ui.prepareTabContainer("about", "About – Andromeda");
		if (!tab) {
			return;
		}

		tab.container.innerHTML = `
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

		await this.ui.finishTabEnter(tab.container, tab.token, tab.animateEnter);
	}
}
