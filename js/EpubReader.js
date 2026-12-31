class EpubReader {
	constructor(container) {
		this.container = container;

		this.inputManager = new InputManager();
		this.store = new Store();
		this.util = new Util();
		this.renderer = new Renderer({});
		this.loader = new Loader({});
		this.interface = new Interface(this.container, this.inputManager);
		this.gutenberg = new Gutenberg();
		this.version = "1.1";
	}

	async init() {
		this.interface.loadTheme(await this.store.loadSetting("theme"));
		this.interface.createLibrary();
	}

	async fileLoaded(file) {
		this.bookLoaded(await this.loader.load(file));
	}

	async bookLoaded(book) {
		if (this.interface.isTransitioning) {
			return;
		}
		const position = await this.store.loadPosition(book.title);
		this.util.setTitle(book.title);
		
		await this.interface.openReaderTransition(book, position);
	}
}