/**
 * Manages the Reading Goals view: monthly reading-time calendar and daily goal controls.
 */
class GoalsView {
	constructor(ui) {
		this.ui = ui;
	}

	async render() {
		const tab = await this.ui.prepareTabContainer("goals", "Reading Goals – Andromeda");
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
		if (tab.token !== this.ui.tabTransitionToken) {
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
				calendarContainer.innerHTML += `<div class="calendarRow"></div>`;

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

			// Trim trailing empty week rows that belong to the next month.
			calendarRows
				.filter((_, i) => i > currentRow || (i === currentRow && next.getDay() === 0))
				.forEach(e => e.remove());

			if (direction !== 0 && !this.ui.prefersReducedMotion()) {
				const animClass = direction < 0 ? "calendar-enter-left" : "calendar-enter-right";
				calendarContainer.classList.remove("calendar-enter-left", "calendar-enter-right");
				calendarContainer.classList.add(animClass);
				requestAnimationFrame(() => {
					calendarContainer.classList.remove(animClass);
				});
			}
		};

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
		};

		reader.util.loadElem("#rgbLeft").addEventListener("click", () => changeGoal(-1));
		reader.util.loadElem("#rgbRight").addEventListener("click", () => changeGoal(1));
		await changeGoal(0);
		await this.ui.finishTabEnter(tab.container, tab.token, tab.animateEnter);
	}
}
