/**
 * Manages the Settings view (both the full Settings tab and the compact reader settings modal).
 */
class SettingsView {
	constructor(ui) {
		this.ui = ui;
	}

	/**
	 * Renders reader and appearance settings into the given container or the main Settings tab.
	 * @param {HTMLElement} [container] - Target container when embedded inside a modal.
	 * @param {boolean} [isSmall=false] - True when rendered inside the compact reader settings box.
	 */
	async render(container, isSmall = false) {
		const isReader = this.ui.currentView === "reader";
		let tab = null;
		if (!container) {
			tab = await this.ui.prepareTabContainer("settings", "Settings – Andromeda");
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
		if (tab && tab.token !== this.ui.tabTransitionToken) {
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
			const theme = elem.id.split("-")[1];
			await reader.store.updateSetting("theme", theme);
			this.ui.loadTheme(theme);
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
			await this.ui.finishTabEnter(tab.container, tab.token, tab.animateEnter);
		}
	}
}
