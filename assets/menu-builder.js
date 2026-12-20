/* PixelSloth Menu Builder (1.19.0). Used by the [ps_menu_builder] shortcode on /menu-builder/.
   A visual editor for DeluxeMenus GUI files that covers the options in the DeluxeMenus wiki
   (https://wiki.helpch.at/helpchat-plugins/deluxemenus).

   How it stores a menu: every menu and item keeps its options exactly as they appear in the .yml
   (menu.o and item.o), so options the editor has no field for are kept and exported unchanged.
   Item slots are kept apart as a list of numbers (item.s).

   Everything runs in the visitor's browser: menus are kept in localStorage, a texture pack in
   IndexedDB, and files are exported as .yml downloads. js-yaml (reading .yml) and JSZip (reading
   resource packs) are loaded by the shortcode. */
(function () {
	'use strict';

	var root = document.querySelector('[data-ps-mb]');
	if (!root) {
		return;
	}

	/* =====================================================================
	   Helpers
	   ===================================================================== */
	var $ = function (s) { return root.querySelector(s); };
	var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
	var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
	var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
	var isObj = function (v) { return v && typeof v === 'object' && !Array.isArray(v); };
	var LS = {
		get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
		set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('This browser is out of storage, so the latest change was not remembered. Export your menu to keep it.'); } }
	};
	function uniq(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
	function toSet(a) { var s = {}; a.forEach(function (x) { s[x] = 1; }); return s; }
	function flat(a) { return [].concat.apply([], a); }
	function range(n) { var a = []; for (var i = 0; i < n; i++) { a.push(i); } return a; }
	function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
	function pretty(m) { return String(m).toLowerCase().split('_').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); }
	var svg = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
	var I = {
		undo: svg('M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11'),
		redo: svg('m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13'),
		code: svg('m16 18 6-6-6-6M8 6l-6 6 6 6'),
		gear: svg('M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'),
		dl: svg('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'),
		up: svg('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12'),
		chev: svg('m6 9 6 6 6-6'),
		plus: svg('M12 5v14M5 12h14'),
		x: svg('M18 6 6 18M6 6l12 12'),
		search: svg('M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM21 21l-4.35-4.35'),
		grid: svg('M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z'),
		copy: svg('M9 9h11v11H9zM5 15H4V4h11v1'),
		trash: svg('M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6'),
		swap: svg('M7 16V4M3 8l4-4 4 4M17 8v12M21 16l-4 4-4-4'),
		check: svg('M20 6 9 17l-5-5'),
		minus: svg('M5 12h14'),
		fill: svg('M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18'),
		layers: svg('m12 2 10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5'),
		arrowUp: svg('M12 19V5M5 12l7-7 7 7'),
		arrowDown: svg('M12 5v14M19 12l-7 7-7-7'),
		info: svg('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01'),
		back: svg('m15 18-6-6 6-6'),
		next: svg('m9 18 6-6-6-6'),
		// Section icons (1.19.3)
		sBasics: svg('M3 3h18v18H3zM3 9h18M9 21V9'),
		sOpen: svg('m4 17 6-6-6-6M12 19h8'),
		sArgs: svg('M4 7V4h16v3M9 20h6M12 4v16'),
		sWho: svg('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'),
		sEvents: svg('M13 2 3 14h9l-1 8 10-12h-9l1-8z'),
		sGui: svg('M3 3h18v18H3zM21 15l-5-5L5 21M8.5 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z'),
		sLive: svg('M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5'),
		sText: svg('M4 6h16M4 12h16M4 18h10'),
		sClick: svg('m3 3 7.07 16.97 2.51-7.39 7.39-2.51z'),
		sNotes: svg('M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5'),
		sView: svg('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'),
		sLook: svg('m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z'),
		sColor: svg('M12 2.7l5.7 5.6a8 8 0 1 1-11.4 0z'),
		sModel: svg('M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8'),
		sPlace: svg('M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20')
	};

	/* =====================================================================
	   Minecraft data
	   ===================================================================== */
	var COLORS = { white: '#e9ecec', orange: '#f07613', magenta: '#bd44b3', light_blue: '#3aafd9', yellow: '#f8c527', lime: '#70b919', pink: '#ed8dac', gray: '#3e4447', light_gray: '#8e8e86', cyan: '#158991', purple: '#792aac', blue: '#35399d', brown: '#724728', green: '#546d1b', red: '#a12722', black: '#141519' };
	var CN = Object.keys(COLORS);
	var DYES = CN.map(function (c) { return c.toUpperCase(); });
	var BLOCKS = 'STONE GRANITE DIORITE ANDESITE DEEPSLATE COBBLESTONE MOSSY_COBBLESTONE STONE_BRICKS BRICKS GRASS_BLOCK DIRT SAND RED_SAND GRAVEL CLAY OAK_LOG SPRUCE_LOG BIRCH_LOG JUNGLE_LOG ACACIA_LOG DARK_OAK_LOG CHERRY_LOG MANGROVE_LOG OAK_PLANKS SPRUCE_PLANKS BIRCH_PLANKS JUNGLE_PLANKS ACACIA_PLANKS DARK_OAK_PLANKS CHERRY_PLANKS BAMBOO_PLANKS CRIMSON_PLANKS WARPED_PLANKS OAK_LEAVES BOOKSHELF CHEST ENDER_CHEST TRAPPED_CHEST BARREL CRAFTING_TABLE FURNACE BLAST_FURNACE SMOKER ANVIL GRINDSTONE ENCHANTING_TABLE BREWING_STAND CAULDRON BEACON HOPPER DROPPER DISPENSER OBSERVER PISTON TNT OBSIDIAN CRYING_OBSIDIAN BEDROCK GLOWSTONE SEA_LANTERN NETHERRACK SOUL_SAND MAGMA_BLOCK END_STONE PURPUR_BLOCK PRISMARINE QUARTZ_BLOCK SPONGE ICE PACKED_ICE BLUE_ICE SNOW_BLOCK SLIME_BLOCK HONEY_BLOCK HAY_BLOCK PUMPKIN CARVED_PUMPKIN JACK_O_LANTERN MELON CACTUS COAL_ORE IRON_ORE GOLD_ORE DIAMOND_ORE EMERALD_ORE REDSTONE_ORE LAPIS_ORE ANCIENT_DEBRIS COAL_BLOCK IRON_BLOCK GOLD_BLOCK DIAMOND_BLOCK EMERALD_BLOCK REDSTONE_BLOCK LAPIS_BLOCK NETHERITE_BLOCK AMETHYST_BLOCK COPPER_BLOCK GLASS GLASS_PANE TINTED_GLASS JUKEBOX NOTE_BLOCK COMMAND_BLOCK REPEATING_COMMAND_BLOCK CHAIN_COMMAND_BLOCK SPAWNER RESPAWN_ANCHOR LODESTONE CONDUIT SCAFFOLDING LADDER IRON_BARS CHAIN COBWEB SHROOMLIGHT SCULK SCULK_SENSOR BARRIER STRUCTURE_VOID LIGHT'.split(' ');
	var ITEMS = 'COAL CHARCOAL RAW_IRON RAW_GOLD IRON_INGOT GOLD_INGOT COPPER_INGOT NETHERITE_INGOT NETHERITE_SCRAP DIAMOND EMERALD LAPIS_LAZULI REDSTONE QUARTZ AMETHYST_SHARD GOLD_NUGGET IRON_NUGGET STICK STRING FEATHER GUNPOWDER BONE BONE_MEAL LEATHER PAPER BOOK WRITABLE_BOOK WRITTEN_BOOK ENCHANTED_BOOK KNOWLEDGE_BOOK MAP FILLED_MAP COMPASS RECOVERY_COMPASS CLOCK SPYGLASS NAME_TAG LEAD SADDLE BUCKET WATER_BUCKET LAVA_BUCKET MILK_BUCKET EXPERIENCE_BOTTLE GLASS_BOTTLE POTION SPLASH_POTION LINGERING_POTION ENDER_PEARL ENDER_EYE BLAZE_ROD BLAZE_POWDER GHAST_TEAR NETHER_STAR DRAGON_EGG DRAGON_BREATH TOTEM_OF_UNDYING SHULKER_SHELL HEART_OF_THE_SEA NAUTILUS_SHELL FIREWORK_ROCKET FIREWORK_STAR SLIME_BALL MAGMA_CREAM CLAY_BALL BRICK EGG SNOWBALL ARROW SPECTRAL_ARROW TIPPED_ARROW FLINT OAK_SIGN OAK_DOOR IRON_DOOR OAK_BUTTON STONE_BUTTON LEVER REDSTONE_TORCH TORCH SOUL_TORCH LANTERN SOUL_LANTERN CAMPFIRE BELL ARMOR_STAND ITEM_FRAME GLOW_ITEM_FRAME PAINTING FLOWER_POT MINECART CHEST_MINECART OAK_BOAT RAIL POWERED_RAIL MUSIC_DISC_CAT MUSIC_DISC_13 END_CRYSTAL GOAT_HORN BRUSH POPPY DANDELION BLUE_ORCHID SUNFLOWER ROSE_BUSH LILY_PAD VINE SUGAR_CANE BAMBOO KELP RED_MUSHROOM BROWN_MUSHROOM NETHER_WART OAK_SAPLING INK_SAC GLOW_INK_SAC FERMENTED_SPIDER_EYE SPIDER_EYE ROTTEN_FLESH RABBIT_FOOT PHANTOM_MEMBRANE PRISMARINE_SHARD ECHO_SHARD SHIELD ZOMBIE_SPAWN_EGG CREEPER_SPAWN_EGG PIG_SPAWN_EGG VILLAGER_SPAWN_EGG'.split(' ');
	var FOOD = 'APPLE GOLDEN_APPLE ENCHANTED_GOLDEN_APPLE BREAD CAKE COOKIE PUMPKIN_PIE CARROT GOLDEN_CARROT POTATO BAKED_POTATO BEETROOT MELON_SLICE SWEET_BERRIES GLOW_BERRIES COOKED_BEEF COOKED_PORKCHOP COOKED_CHICKEN COOKED_MUTTON COOKED_COD COOKED_SALMON BEEF PORKCHOP CHICKEN COD SALMON TROPICAL_FISH PUFFERFISH HONEY_BOTTLE SUGAR WHEAT WHEAT_SEEDS COCOA_BEANS MUSHROOM_STEW'.split(' ');
	var GEAR = 'BOW CROSSBOW TRIDENT MACE FISHING_ROD CARROT_ON_A_STICK SHEARS FLINT_AND_STEEL ELYTRA TURTLE_HELMET'.split(' ')
		.concat(flat(['WOODEN', 'STONE', 'IRON', 'GOLDEN', 'DIAMOND', 'NETHERITE'].map(function (t) { return ['SWORD', 'PICKAXE', 'AXE', 'SHOVEL', 'HOE'].map(function (x) { return t + '_' + x; }); })))
		.concat(flat(['LEATHER', 'CHAINMAIL', 'IRON', 'GOLDEN', 'DIAMOND', 'NETHERITE'].map(function (t) { return ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(function (x) { return t + '_' + x; }); })));
	var HEADS = 'PLAYER_HEAD SKELETON_SKULL WITHER_SKELETON_SKULL ZOMBIE_HEAD CREEPER_HEAD DRAGON_HEAD PIGLIN_HEAD'.split(' ');
	var COLOURED = flat(CN.map(function (c) { return ['WOOL', 'CONCRETE', 'TERRACOTTA', 'STAINED_GLASS', 'STAINED_GLASS_PANE', 'DYE', 'SHULKER_BOX', 'BANNER', 'CANDLE', 'BED', 'CARPET'].map(function (s) { return c.toUpperCase() + '_' + s; }); }));
	var BASEMATS = uniq([].concat(BLOCKS, COLOURED, ITEMS, GEAR, FOOD, HEADS));
	var MATS = BASEMATS.slice();
	var SET_BLOCK = toSet(BLOCKS.concat(COLOURED.filter(function (m) { return /_(WOOL|CONCRETE|TERRACOTTA|STAINED_GLASS|SHULKER_BOX|CARPET|BED)$/.test(m); })));
	var SET_FOOD = toSet(FOOD), SET_GEAR = toSet(GEAR), SET_HEADS = toSet(HEADS), HEADS_SET = HEADS.slice();
	var CATS = [['all', 'All'], ['recent', 'Recent'], ['glass', 'Glass'], ['blocks', 'Blocks'], ['items', 'Items'], ['gear', 'Tools & armor'], ['food', 'Food'], ['heads', 'Heads (HeadDB)'], ['models', 'Custom model items'], ['special', 'Heads & plugins']];
	function catOf(m) {
		if (/GLASS/.test(m)) { return 'glass'; }
		if (SET_HEADS[m] || /_(HEAD|SKULL)$/.test(m)) { return 'heads'; }
		if (SET_GEAR[m] || /_(SWORD|PICKAXE|AXE|SHOVEL|HOE|HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(m)) { return 'gear'; }
		if (SET_FOOD[m]) { return 'food'; }
		if (SET_BLOCK[m] || (TEX.size && TEX.has('block/' + m.toLowerCase()) && !TEX.has('item/' + m.toLowerCase())) || /_(LOG|PLANKS|ORE|BRICKS|SLAB|STAIRS|WALL|FENCE|BLOCK)$/.test(m)) { return 'blocks'; }
		return 'items';
	}
	/* Special material forms from the wiki (Item options > material). */
	var SPECIAL = [
		['head-', 'Player head by name', 'Player name, or %player_name% for the viewer', 'head-%player_name%'],
		['basehead-', 'Custom head (Value code)', 'Find a head on minecraft-heads.com and copy its Value code', ''],
		['texture-', 'Custom head (texture id)', 'The id after textures.minecraft.net/texture/', ''],
		['hdb-', 'HeadDatabase head', 'HeadDatabase id, e.g. 1234', ''],
		['itemsadder-', 'ItemsAdder item', 'namespace:item', ''],
		['oraxen-', 'Oraxen item', 'Oraxen item id', ''],
		['nexo-', 'Nexo item', 'Nexo item id', ''],
		['mmoitems-', 'MMOItems item', 'TYPE:ITEM_ID', ''],
		['executableitems-', 'ExecutableItems item', 'Item id', ''],
		['executableblocks-', 'ExecutableBlocks block', 'Block id', ''],
		['simpleitemgenerator-', 'SimpleItemGenerator item', 'Item id', ''],
		['placeholder-', 'Item from a placeholder', 'A placeholder that returns a material, e.g. %player_item_in_hand%', 'placeholder-%player_item_in_hand%']
	];
	var SPECIAL_FIXED = [['AIR', 'Empty (air)'], ['WATER_BOTTLE', 'Water bottle'], ['MAIN_HAND', 'Copy of the item in the player\'s main hand'], ['OFF_HAND', 'Copy of the item in the player\'s off hand'], ['ARMOR_HELMET', 'Copy of the player\'s helmet'], ['ARMOR_CHESTPLATE', 'Copy of the player\'s chestplate'], ['ARMOR_LEGGINGS', 'Copy of the player\'s leggings'], ['ARMOR_BOOTS', 'Copy of the player\'s boots']];

	var INV = [
		['CHEST', 'Chest (choose rows)', 0, 9], ['BARREL', 'Barrel', 27, 9], ['ENDER_CHEST', 'Ender chest', 27, 9], ['SHULKER_BOX', 'Shulker box', 27, 9],
		['HOPPER', 'Hopper', 5, 5], ['DISPENSER', 'Dispenser', 9, 3], ['DROPPER', 'Dropper', 9, 3], ['WORKBENCH', 'Crafting table', 10, 10],
		['FURNACE', 'Furnace', 3, 3], ['BLAST_FURNACE', 'Blast furnace', 3, 3], ['SMOKER', 'Smoker', 3, 3], ['BREWING', 'Brewing stand', 5, 5],
		['ANVIL', 'Anvil', 3, 3], ['GRINDSTONE', 'Grindstone', 3, 3], ['CARTOGRAPHY', 'Cartography table', 3, 3], ['LOOM', 'Loom', 4, 4],
		['ENCHANTING', 'Enchanting table', 2, 2], ['BEACON', 'Beacon', 1, 1], ['PLAYER', 'Player inventory', 36, 9]
	];
	var INVMAP = {};
	INV.forEach(function (x) { INVMAP[x[0]] = x; });

	var ITEM_FLAGS = [['HIDE_ENCHANTS', 'Enchantments'], ['HIDE_ATTRIBUTES', 'Attributes (damage, armor…)'], ['HIDE_UNBREAKABLE', '“Unbreakable” line'], ['HIDE_DESTROYS', '“Can break” list'], ['HIDE_PLACED_ON', '“Can be placed on” list'], ['HIDE_ADDITIONAL_TOOLTIP', 'Extra tooltip lines (potion effects, book info…)'], ['HIDE_DYE', 'Dye colour'], ['HIDE_ARMOR_TRIM', 'Armor trim'], ['HIDE_STORED_ENCHANTS', 'Stored enchantments (enchanted books)']];
	var POTIONS = 'SPEED SLOWNESS HASTE MINING_FATIGUE STRENGTH INSTANT_HEALTH INSTANT_DAMAGE JUMP_BOOST NAUSEA REGENERATION RESISTANCE FIRE_RESISTANCE WATER_BREATHING INVISIBILITY BLINDNESS NIGHT_VISION HUNGER WEAKNESS POISON WITHER HEALTH_BOOST ABSORPTION SATURATION GLOWING LEVITATION LUCK UNLUCK SLOW_FALLING CONDUIT_POWER DOLPHINS_GRACE BAD_OMEN HERO_OF_THE_VILLAGE DARKNESS'.split(' ');
	var PATTERNS = 'BASE STRIPE_BOTTOM STRIPE_TOP STRIPE_LEFT STRIPE_RIGHT STRIPE_CENTER STRIPE_MIDDLE STRIPE_DOWNRIGHT STRIPE_DOWNLEFT SMALL_STRIPES CROSS STRAIGHT_CROSS DIAGONAL_LEFT DIAGONAL_RIGHT DIAGONAL_UP_LEFT DIAGONAL_UP_RIGHT HALF_VERTICAL HALF_VERTICAL_RIGHT HALF_HORIZONTAL HALF_HORIZONTAL_BOTTOM SQUARE_BOTTOM_LEFT SQUARE_BOTTOM_RIGHT SQUARE_TOP_LEFT SQUARE_TOP_RIGHT TRIANGLE_BOTTOM TRIANGLE_TOP TRIANGLES_BOTTOM TRIANGLES_TOP CIRCLE RHOMBUS BORDER CURLY_BORDER BRICKS GRADIENT GRADIENT_UP CREEPER SKULL FLOWER MOJANG GLOBE PIGLIN FLOW GUSTER'.split(' ');
	var TRIM_MATS = 'AMETHYST COPPER DIAMOND EMERALD GOLD IRON LAPIS NETHERITE QUARTZ REDSTONE RESIN'.split(' ');
	var TRIM_PATS = 'SENTRY DUNE COAST WILD WARD EYE VEX TIDE SNOUT RIB SPIRE WAYFINDER SHAPER SILENCE RAISER HOST FLOW BOLT'.split(' ');
	var RARITY = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC'];
	var ENCHANTS = 'UNBREAKING EFFICIENCY SHARPNESS PROTECTION FORTUNE LOOTING SILK_TOUCH MENDING POWER INFINITY FLAME PUNCH SMITE BANE_OF_ARTHROPODS KNOCKBACK FIRE_ASPECT SWEEPING_EDGE FIRE_PROTECTION BLAST_PROTECTION PROJECTILE_PROTECTION FEATHER_FALLING RESPIRATION AQUA_AFFINITY THORNS DEPTH_STRIDER FROST_WALKER SOUL_SPEED SWIFT_SNEAK LUCK_OF_THE_SEA LURE LOYALTY IMPALING RIPTIDE CHANNELING MULTISHOT QUICK_CHARGE PIERCING DENSITY BREACH WIND_BURST BINDING_CURSE VANISHING_CURSE'.split(' ');

	var CC = { 0: '#000000', 1: '#0000aa', 2: '#00aa00', 3: '#00aaaa', 4: '#aa0000', 5: '#aa00aa', 6: '#ffaa00', 7: '#aaaaaa', 8: '#555555', 9: '#5555ff', a: '#55ff55', b: '#55ffff', c: '#ff5555', d: '#ff55ff', e: '#ffff55', f: '#ffffff' };
	var MMN = { 0: 'black', 1: 'dark_blue', 2: 'dark_green', 3: 'dark_aqua', 4: 'dark_red', 5: 'dark_purple', 6: 'gold', 7: 'gray', 8: 'dark_gray', 9: 'blue', a: 'green', b: 'aqua', c: 'red', d: 'light_purple', e: 'yellow', f: 'white' };
	var MM = {};
	Object.keys(MMN).forEach(function (k) { MM[MMN[k]] = k; });
	MM.grey = '7';
	MM.dark_grey = '8';
	var FMT = { l: ['bold', 'Bold', '<b>B</b>'], o: ['italic', 'Italic', '<i>I</i>'], n: ['underlined', 'Underline', '<u>U</u>'], m: ['strikethrough', 'Strikethrough', '<s>S</s>'], k: ['obfuscated', 'Scrambled text', '?#'], r: ['reset', 'Reset formatting', 'R'] };

	/* =====================================================================
	   Actions (wiki: Options & configurations > Actions)
	   [tag, friendly name, group, parts]   parts: list of [name, placeholder, kind]
	   ===================================================================== */
	var ACTIONS = [
		['message', 'Send the player a message', 'Messages', [['text', 'Message, e.g. &aWelcome!', 'fmt']]],
		['minimessage', 'Send a MiniMessage message', 'Messages', [['text', '<green>Welcome!', 'text']]],
		['broadcast', 'Message everyone online', 'Messages', [['text', 'Message for everyone', 'fmt']]],
		['minibroadcast', 'MiniMessage to everyone', 'Messages', [['text', '<gold>Message for everyone', 'text']]],
		['chat', 'Make the player say something', 'Messages', [['text', 'What the player says', 'text']]],
		['json', 'Send a JSON message', 'Messages', [['text', '{"text":"Hello"}', 'text']]],
		['jsonbroadcast', 'JSON message to everyone', 'Messages', [['text', '{"text":"Hello"}', 'text']]],
		['player', 'Run a command as the player', 'Commands', [['text', 'Command without /, e.g. spawn', 'text']]],
		['console', 'Run a command from the console', 'Commands', [['text', 'Command without /, e.g. give %player_name% diamond 1', 'text']]],
		['commandevent', 'Run a command (command event)', 'Commands', [['text', 'Command without /', 'text']]],
		['placeholder', 'Run a placeholder silently', 'Commands', [['text', '%placeholder%', 'text']]],
		['openguimenu', 'Open another menu', 'Menus', [['menu', 'Menu name, e.g. shop', 'text'], ['args', 'Arguments (optional)', 'text']]],
		['close', 'Close the menu', 'Menus', []],
		['refresh', 'Refresh the menu', 'Menus', []],
		['connect', 'Send to another server (BungeeCord)', 'Menus', [['text', 'Server name', 'text']]],
		['sound', 'Play a sound to the player', 'Sounds', [['sound', 'Sound, e.g. ENTITY_EXPERIENCE_ORB_PICKUP', 'text'], ['volume', 'Volume', 'num'], ['pitch', 'Pitch', 'num']]],
		['broadcastsound', 'Play a sound to everyone', 'Sounds', [['sound', 'Sound name', 'text'], ['volume', 'Volume', 'num'], ['pitch', 'Pitch', 'num']]],
		['broadcastsoundworld', 'Play a sound to everyone in the world', 'Sounds', [['sound', 'Sound name', 'text'], ['volume', 'Volume', 'num'], ['pitch', 'Pitch', 'num']]],
		['givemoney', 'Give money (Vault)', 'Rewards', [['text', 'Amount', 'num']]],
		['takemoney', 'Take money (Vault)', 'Rewards', [['text', 'Amount', 'num']]],
		['giveexp', 'Give experience', 'Rewards', [['amount', 'Amount', 'num'], ['levels', 'levels', 'lv']]],
		['takeexp', 'Take experience', 'Rewards', [['amount', 'Amount', 'num'], ['levels', 'levels', 'lv']]],
		['givepermission', 'Give a permission (Vault)', 'Rewards', [['text', 'permission.node', 'text']]],
		['takepermission', 'Take a permission (Vault)', 'Rewards', [['text', 'permission.node', 'text']]],
		['meta', 'Change stored player data (meta)', 'Data', [['op', '', 'metaop'], ['key', 'Key', 'text'], ['type', '', 'metatype'], ['value', 'Value', 'text']]]
	];
	var ACTMAP = {};
	ACTIONS.forEach(function (a) { ACTMAP[a[0]] = a; });
	var ACT_GROUPS = uniq(ACTIONS.map(function (a) { return a[2]; }));
	function parseAct(s) {
		s = String(s == null ? '' : s);
		var a = { t: '', v: '', delay: '', chance: '' };
		s = s.replace(/<delay=(\d+)>/i, function (m, d) { a.delay = d; return ''; }).replace(/<chance=(\d+(?:\.\d+)?)>/i, function (m, c) { a.chance = c; return ''; });
		var m = s.match(/^\s*\[([a-z_]+)\]\s?(.*)$/i);
		if (m) { a.t = m[1].toLowerCase(); a.v = m[2].trim(); } else { a.t = 'player'; a.v = s.trim(); }
		return a;
	}
	function actStr(a) { return '[' + a.t + ']' + (a.v !== '' ? ' ' + a.v : '') + (a.delay ? ' <delay=' + a.delay + '>' : '') + (a.chance !== '' && a.chance != null ? ' <chance=' + a.chance + '>' : ''); }
	function actParts(a) {
		var def = ACTMAP[a.t], parts = def ? def[3] : [['text', 'value', 'text']], out = {}, w;
		if (!parts.length) { return out; }
		if (a.t === 'openguimenu') { w = a.v.split(/\s+/); out.menu = w.shift() || ''; out.args = w.join(' '); }
		else if (/sound/.test(a.t)) { w = a.v.split(/\s+/); out.sound = w[0] || ''; out.volume = w[1] || ''; out.pitch = w[2] || ''; }
		else if (/exp$/.test(a.t)) { out.levels = /l$/i.test(a.v); out.amount = a.v.replace(/l$/i, ''); }
		else if (a.t === 'meta') { w = a.v.split(/\s+/); out.op = w[0] || 'set'; out.key = w[1] || ''; out.type = w[2] || 'STRING'; out.value = w.slice(3).join(' '); }
		else { out.text = a.v; }
		return out;
	}
	function joinParts(t, p) {
		if (t === 'openguimenu') { return [p.menu, p.args].filter(Boolean).join(' '); }
		if (/sound/.test(t)) { return [p.sound, p.volume || (p.pitch ? '1' : ''), p.pitch].filter(function (x) { return x !== '' && x != null; }).join(' '); }
		if (/exp$/.test(t)) { return (p.amount || '') + (p.levels && p.amount ? 'L' : ''); }
		if (t === 'meta') { return [p.op || 'set', p.key, p.type || 'STRING', p.value].filter(function (x) { return x !== '' && x != null; }).join(' '); }
		return p.text || '';
	}

	/* =====================================================================
	   Requirements (wiki: Options & configurations > Requirements)
	   fields: [key, label, kind, placeholder]
	   ===================================================================== */
	var IN = ['input', 'Value to check', 'text', 'Usually a placeholder, e.g. %player_world%'];
	var OUT = ['output', 'Compare it with', 'text', 'e.g. world_nether'];
	var REQS = {
		'has permission': ['Player has a permission', true, [['permission', 'Permission', 'text', 'e.g. vip.shop']]],
		'has permissions': ['Player has several permissions', true, [['permissions', 'Permissions, one per line', 'lines', 'rank.vip'], ['minimum', 'How many they need (empty = all)', 'num', '']]],
		'has money': ['Player has enough money (Vault)', true, [['amount', 'Amount', 'num', 'e.g. 250'], ['placeholder', 'Or use a placeholder for the amount', 'text', 'e.g. %shop_price%']]],
		'has item': ['Player has an item', true, [['material', 'Item (material)', 'text', 'e.g. DIAMOND'], ['amount', 'How many', 'num', '1'], ['name', 'Item name', 'text', 'optional'], ['name_contains', 'Name only has to contain it', 'bool'], ['name_ignorecase', 'Ignore capitals in the name', 'bool'], ['lore', 'Lore lines', 'lines', 'optional'], ['lore_contains', 'Lore only has to contain it', 'bool'], ['lore_ignorecase', 'Ignore capitals in the lore', 'bool'], ['modeldata', 'Model data', 'num', ''], ['data', 'Damage / data value', 'num', ''], ['strict', 'Exact match only (no extra name, lore or enchants)', 'bool'], ['armor', 'Also check armor slots', 'bool'], ['offhand', 'Also check the off hand', 'bool']]],
		'has meta': ['Player has stored data (meta)', true, [['key', 'Key', 'text', 'e.g. quests_done'], ['meta_type', 'Type', 'metatype'], ['value', 'Value (numbers: at least this much)', 'text', '']]],
		'has exp': ['Player has enough experience', true, [['amount', 'Amount', 'num', 'e.g. 30'], ['level', 'Count levels instead of points', 'bool']]],
		'is near': ['Player is near a location', true, [['location', 'Location', 'text', 'world,X,Y,Z e.g. world,0,64,0'], ['distance', 'Within this many blocks', 'num', '10']]],
		'string equals': ['Text is exactly…', true, [IN, OUT]],
		'string equals ignorecase': ['Text matches (ignoring capitals)', true, [IN, OUT]],
		'string contains': ['Text contains…', true, [IN, ['output', 'It must contain', 'text', '']]],
		'string length': ['Text length is between…', false, [IN, ['min', 'At least (letters)', 'num', ''], ['max', 'At most (letters)', 'num', '']]],
		'regex matches': ['Text matches a pattern (regex)', true, [IN, ['regex', 'Pattern', 'text', 'e.g. ^[a-zA-Z]{2,16}$']]],
		'is object': ['Text is a number, player or UUID', false, [IN, ['object', 'It must be', 'objtype']]],
		'>=': ['Number is at least…', true, [['input', 'Number to check', 'text', 'e.g. %player_level%'], ['output', 'At least', 'text', 'e.g. 10']]],
		'>': ['Number is more than…', true, [['input', 'Number to check', 'text', ''], ['output', 'More than', 'text', '']]],
		'<=': ['Number is at most…', true, [['input', 'Number to check', 'text', ''], ['output', 'At most', 'text', '']]],
		'<': ['Number is less than…', true, [['input', 'Number to check', 'text', ''], ['output', 'Less than', 'text', '']]],
		'==': ['Number equals…', true, [['input', 'Number to check', 'text', ''], ['output', 'Equals', 'text', '']]],
		'!=': ['Number is not…', true, [['input', 'Number to check', 'text', ''], ['output', 'Is not', 'text', '']]],
		'javascript': ['Custom check (JavaScript)', true, [['expression', 'Expression that is true or false', 'text', "e.g. '%vault_eco_balance%' >= 100"]]]
	};
	var REQ_ORDER = Object.keys(REQS);

	/* =====================================================================
	   Menus
	   ===================================================================== */
	function blank() { return { id: 'main_menu', o: { menu_title: '&8Main menu', open_command: 'menu', register_command: true, size: 27 }, items: [] }; }
	function mk(key, mat, slots, o) { return { key: key, s: [].concat(slots), o: Object.assign({ material: mat }, o || {}) }; }
	function border(size) { var r = size / 9; return range(size).filter(function (n) { var row = Math.floor(n / 9), c = n % 9; return row === 0 || row === r - 1 || c === 0 || c === 8; }); }
	function others(size, used) { return range(size).filter(function (n) { return used.indexOf(n) < 0; }); }
	var PRESETS = {
		main: function () {
			var s = blank();
			s.o.menu_title = '&8Server menu';
			s.items = [
				mk('warps', 'COMPASS', 11, { display_name: '&b&lWarps', lore: ['&7Travel around the server', '', '&eClick to open'], left_click_commands: ['[openguimenu] warps'] }),
				mk('shop', 'CHEST', 13, { display_name: '&6&lShop', lore: ['&7Buy blocks, tools and food', '', '&eClick to open'], click_commands: ['[openguimenu] shop'] }),
				mk('daily', 'CLOCK', 15, { display_name: '&e&lDaily reward', lore: ['&7Claim a crate key once a day', '', '&eClick to claim'], left_click_commands: ['[console] crate give %player_name% daily 1', '[message] &aYou claimed your daily reward!', '[close]'], left_click_requirement: { requirements: { has_rank: { type: 'has permission', permission: 'rewards.daily' } }, deny_commands: ['[message] &cYou can\'t claim this yet.'] } }),
				mk('close', 'BARRIER', 22, { display_name: '&cClose', click_commands: ['[close]'] }),
				mk('filler', 'GRAY_STAINED_GLASS_PANE', others(27, [11, 13, 15, 22]), { display_name: ' ' })
			];
			return s;
		},
		confirm: function () {
			var s = blank();
			s.id = 'confirm';
			s.o = { menu_title: '&8Are you sure?', open_command: [], size: 27 };
			s.items = [
				mk('confirm', 'LIME_CONCRETE', 11, { display_name: '&a&lConfirm', lore: ['&7This cannot be undone'], click_commands: ['[player] confirm', '[close]'] }),
				mk('info', 'PAPER', 13, { display_name: '&fAre you sure?', lore: ['&7Pick an option to continue'] }),
				mk('cancel', 'RED_CONCRETE', 15, { display_name: '&c&lCancel', click_commands: ['[close]'] }),
				mk('filler', 'BLACK_STAINED_GLASS_PANE', others(27, [11, 13, 15]), { display_name: ' ' })
			];
			return s;
		},
		shop: function () {
			var s = blank();
			s.id = 'shop';
			s.o = { menu_title: '&8Shop', open_command: 'shop', register_command: true, size: 45 };
			function buy(k, m, slot, label, price, give) {
				return mk(k, m, slot, { display_name: label, lore: ['&7Price: &a$' + price, '', '&eLeft-click to buy'], left_click_commands: ['[console] give %player_name% ' + give, '[takemoney] ' + price, '[message] &aBought ' + label.replace(/&./g, '')], left_click_requirement: { requirements: { money: { type: 'has money', amount: price } }, deny_commands: ['[message] &cYou need $' + price + ' for this.', '[sound] ENTITY_VILLAGER_NO 1 1'] } });
			}
			s.items = [
				buy('diamond', 'DIAMOND', 20, '&bDiamond', 250, 'diamond 1'),
				buy('iron', 'IRON_INGOT', 21, '&fIron ingot', 40, 'iron_ingot 1'),
				buy('gapple', 'GOLDEN_APPLE', 22, '&6Golden apple', 120, 'golden_apple 1'),
				buy('xp', 'EXPERIENCE_BOTTLE', 23, '&aBottle o\' enchanting', 15, 'experience_bottle 1'),
				buy('pearl', 'ENDER_PEARL', 24, '&5Ender pearl', 60, 'ender_pearl 1'),
				mk('back', 'ARROW', 40, { display_name: '&7Back', lore: ['&8Return to the main menu'], click_commands: ['[openguimenu] main_menu'] }),
				mk('border', 'RED_STAINED_GLASS_PANE', border(45).filter(function (n) { return n !== 40; }), { display_name: ' ' })
			];
			return s;
		},
		profile: function () {
			var s = blank();
			s.id = 'profile';
			s.o = { menu_title: '&8{target}\'s profile', open_command: 'profile', register_command: true, args: ['target'], args_usage_message: '&cUsage: /profile <player>', size: 27 };
			s.items = [
				mk('head', 'head-{target}', 13, { display_name: '&e{target}', lore: ['&7Level: &f%player_level%', '&7Online: &f%player_online%'] }),
				mk('close', 'BARRIER', 22, { display_name: '&cClose', click_commands: ['[close]'] })
			];
			return s;
		}
	};

	/* =====================================================================
	   Settings, storage and state
	   ===================================================================== */
	var KEY = 'ps_menu_builder';
	var S = Object.assign({ theme: 'dark', fmt: 'legacy', nums: true, keepPack: true, yaml: true, tips: true, heads3d: true }, LS.get(KEY + '_settings', {}));
	var recent = LS.get(KEY + '_recent', ['GRAY_STAINED_GLASS_PANE', 'BARRIER', 'ARROW', 'PLAYER_HEAD']);
	/* Custom model items (1.19.7): saved in this browser and shared by every menu.
	   Each is { id, name, mat, md (model_data), im (item_model), png (preview picture, optional) }. */
	var MODELS = LS.get(KEY + '_models', []);
	function saveModels() { LS.set(KEY + '_models', MODELS); }
	function modelKey(mat, md, im) {
		im = String(im == null ? '' : im).trim();
		if (im) { return 'im:' + im.toLowerCase(); }
		md = String(md == null ? '' : md).trim();
		return md !== '' ? 'md:' + String(mat || '').toUpperCase() + ':' + md : '';
	}
	function modelOf(o) {
		var k = modelKey(o.material, o.model_data, o.item_model);
		return k ? MODELS.filter(function (x) { return modelKey(x.mat, x.md, x.im) === k; })[0] || null : null;
	}
	function pngIcon(png, glow) { return '<span class="mb-ic mb-cmd' + (glow ? ' mb-glow' : '') + '" style="background-image:url(\'' + png + '\')"></span>'; }
	// The icon for a placed item: its custom model picture when one is saved, otherwise its material.
	function itemIcon(it, glow) { var m = modelOf(it.o); return m && m.png ? pngIcon(m.png, glow) : icon(it.o.material, glow); }
	var docs = [], cur = 0, state = null, sel = null, selKey = null, panel = 'menu', clip = null, qt = null, ctab = 'click', rtab = 'click';
	// Sidebar (1.19.3): a list of sections; clicking one shows just that section. null = the list.
	var page = { menu: null, slot: null };
	var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
	function newDoc(s) { var d = { id: uid(), s: s, past: [], future: [], last: JSON.stringify(s) }; docs.push(d); return d; }
	function persist() { LS.set(KEY + '_docs', { v: 2, active: docs[cur] ? docs[cur].id : '', docs: docs.map(function (d) { return { id: d.id, s: d.s }; }) }); }
	function saveS() { LS.set(KEY + '_settings', S); }

	/* =====================================================================
	   Textures
	   ===================================================================== */
	var TEX = new Map(), packInfo = null, packIcon = null, packFile = null, loading = '';
	var SITE_PACK = root.getAttribute('data-pack') || '', SITE_PACK_NAME = root.getAttribute('data-pack-name') || 'Site textures';
	function matName(mat) {
		var m = String(mat || '').toLowerCase();
		if (/^(basehead|head|hdb|texture)-/.test(m)) { return 'player_head'; }
		if (/^(itemsadder|oraxen|nexo|mmoitems|executableitems|executableblocks|simpleitemgenerator|placeholder)-/.test(m)) { return 'custom'; }
		if (/^(main_hand|off_hand|armor_)/.test(m)) { return 'custom'; }
		if (m === 'water_bottle') { return 'potion'; }
		return m;
	}
	function tex(mat) {
		if (!TEX.size) { return null; }
		var m = matName(mat);
		var b = m.replace(/_(slab|stairs|wall|fence|fence_gate)$/, '');
		var c = ['item/' + m, 'block/' + m, 'item/' + m + '_00', 'block/' + m + '_front', 'block/' + m + '_side', 'block/' + m + '_top'];
		if (/_pane$/.test(m)) { c.splice(1, 0, 'block/' + m.slice(0, -5)); }
		if (b !== m) { c.push('block/' + b, 'block/' + b + 's', 'block/' + b + '_planks'); }
		for (var i = 0; i < c.length; i++) { if (TEX.has(c[i])) { return TEX.get(c[i]); } }
		return null;
	}
	var KW = [['diamond', '#4fd6d0'], ['emerald', '#2fbf5b'], ['netherite', '#4a3f45'], ['gold', '#f2c230'], ['iron', '#cfcfcf'], ['copper', '#c46b3c'], ['redstone', '#d01b1b'], ['lapis', '#2747a8'], ['amethyst', '#9a64d8'], ['quartz', '#ece6dd'], ['coal', '#2a2a2a'], ['obsidian', '#1d1130'], ['dark_oak', '#4b321b'], ['spruce', '#7a5a35'], ['birch', '#d8c98a'], ['oak', '#b4905a'], ['cherry', '#e6a3b4'], ['deepslate', '#4d4d55'], ['stone', '#8c8c8c'], ['cobble', '#7d7d7d'], ['grass', '#6aa84f'], ['dirt', '#7a5233'], ['sand', '#e0d39a'], ['glass', '#bfe1ea'], ['barrier', '#d8262f'], ['water', '#3b6ee0'], ['lava', '#e8641c'], ['ender', '#2b8f7a'], ['nether', '#8a2b2b'], ['end_', '#e6e2a6'], ['slime', '#7ac36a'], ['honey', '#f0a92a'], ['book', '#9c5b2e'], ['paper', '#efe7cf'], ['map', '#e2d6ad'], ['bone', '#e6e1d1'], ['head', '#7d5a3c'], ['skull', '#cfcfc2'], ['tnt', '#d0392b'], ['apple', '#d13535'], ['bread', '#c9954a'], ['wheat', '#d6b25a'], ['compass', '#b0332e'], ['clock', '#e3b341'], ['arrow', '#9a8a74'], ['chest', '#b9842f'], ['experience', '#8fe34a'], ['potion', '#d94fb0'], ['pearl', '#1f6b5e'], ['star', '#f4f2d8'], ['bucket', '#c0c0c0'], ['leather', '#8b5a2b'], ['string', '#eeeeee'], ['feather', '#f4f4f4'], ['stick', '#8a6a3a'], ['sign', '#b4905a'], ['command', '#c57b3a'], ['custom', '#ef4a56'], ['air', '#2a2a30']];
	function phColor(mat) {
		var m = matName(mat), i, cols = ['light_blue', 'light_gray'].concat(CN);
		for (i = 0; i < cols.length; i++) { if (m === cols[i] || m.indexOf(cols[i] + '_') === 0) { return COLORS[cols[i]]; } }
		for (i = 0; i < KW.length; i++) { if (m.indexOf(KW[i][0]) >= 0) { return KW[i][1]; } }
		var h = 0;
		for (i = 0; i < m.length; i++) { h = (h * 31 + m.charCodeAt(i)) % 360; }
		return 'hsl(' + h + ' 42% 44%)';
	}
	function inkFor(c) { if (c.charAt(0) !== '#') { return '#fff'; } var n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#151515' : '#fff'; }
	function abbr(mat) {
		var raw = String(mat || ''), m = raw.toUpperCase();
		var pre = m.match(/^([A-Z]+)-/);
		if (pre) { return { HEAD: 'PH', BASEHEAD: 'PH', TEXTURE: 'PH', HDB: 'HD', ITEMSADDER: 'IA', ORAXEN: 'OX', NEXO: 'NX', MMOITEMS: 'MI', EXECUTABLEITEMS: 'EI', EXECUTABLEBLOCKS: 'EB', SIMPLEITEMGENERATOR: 'SG', PLACEHOLDER: '%' }[pre[1]] || '?'; }
		return m.split(/[_\-]/).filter(function (w) { return w && ['STAINED', 'BLOCK', 'OF', 'THE', 'ON', 'A'].indexOf(w) < 0; }).slice(0, 2).map(function (w) { return w.charAt(0); }).join('') || '?';
	}
	function matLabel(mat) {
		var m = String(mat || '');
		var sp = SPECIAL.filter(function (x) { return m.toLowerCase().indexOf(x[0]) === 0; })[0];
		if (sp) { return sp[1]; }
		var fx = SPECIAL_FIXED.filter(function (x) { return x[0] === m.toUpperCase(); })[0];
		return fx ? fx[1] : pretty(m);
	}
	/* Head pictures (1.19.2) come from mc-heads.net: a player name or a skin texture hash gives the face. */
	var HEAD_IMG = 'https://mc-heads.net/avatar/';
	// A skin texture id is drawn from the skin itself (face plus hat layer, cropped in CSS); a player name uses mc-heads.
	// 3D heads (1.19.9): a small CSS cube showing the front, top and side of the skin, like heads in the inventory.
	/* Old 64 x 32 skins often fill the hat area with solid black, which Minecraft ignores. Each skin's size is checked
	   once; for old ones the hat layer is left out. */
	var SKINSZ = {}, skinRedraw = null;
	function skinBg(url) {
		if (!SKINSZ[url]) {
			SKINSZ[url] = 'wait';
			var im = new Image();
			im.onload = function () { SKINSZ[url] = im.height <= 32 ? 'old' : 'new'; if (SKINSZ[url] === 'old') { clearTimeout(skinRedraw); skinRedraw = setTimeout(renderAll, 60); } };
			im.onerror = function () { SKINSZ[url] = 'new'; };
			im.src = url;
		}
		return SKINSZ[url] === 'old' ? 'background-image:url(\'' + url + '\');background-size:8em auto;background-position:var(--mb-base)' : 'background-image:url(\'' + url + '\'),url(\'' + url + '\')';
	}
	// Short material for tooltips and the item card: long head value codes become "basehead-eyJ0ZX… (custom head)" (1.19.11).
	function shortMat(m) {
		m = String(m == null ? '' : m);
		if (/^basehead-/i.test(m) && m.length > 24) { return m.slice(0, 18) + '… (custom head)'; }
		if (/^texture-/i.test(m) && m.length > 28) { return m.slice(0, 20) + '… (custom head)'; }
		return m.length > 48 ? m.slice(0, 46) + '…' : m;
	}
	function head3D(url, g) {
		var bg = skinBg(url);
		return '<span class="mb-ic mb-h3' + g + '"><span class="mb-cube"><i class="mb-cf" style="' + bg + '"></i><i class="mb-ct" style="' + bg + '"></i><i class="mb-cs" style="' + bg + '"></i></span></span>';
	}
	function headHTML(id, glow) {
		var g = glow ? ' mb-glow' : '';
		if (S.heads3d) { return head3D(/^[0-9a-f]{20,}$/.test(id) ? 'https://textures.minecraft.net/texture/' + id : 'https://mc-heads.net/skin/' + encodeURIComponent(id), g); }
		if (/^[0-9a-f]{20,}$/.test(id)) { var t = 'https://textures.minecraft.net/texture/' + id; return '<span class="mb-ic mb-skin' + g + '" style="' + skinBg(t) + '"></span>'; }
		return '<span class="mb-ic mb-head' + g + '" style="background-image:url(\'' + HEAD_IMG + encodeURIComponent(id) + '/64\')"></span>';
	}
	function headValue(hash) { return btoa('{"textures":{"SKIN":{"url":"http://textures.minecraft.net/texture/' + hash + '"}}}'); }
	function headId(mat) {
		var m = String(mat || ''), low = m.toLowerCase(), v;
		if (low.indexOf('head-') === 0) { v = m.slice(5); return /^[A-Za-z0-9_]{3,16}$/.test(v) ? v : 'MHF_Steve'; }
		if (low.indexOf('texture-') === 0) { v = m.slice(8); return /^[0-9a-f]{20,}$/i.test(v) ? v.toLowerCase() : null; }
		if (low.indexOf('basehead-') === 0) {
			v = m.slice(9).replace(/\s+/g, '');
			if (/^[0-9a-f]{40,}$/i.test(v)) { return v.toLowerCase(); }
			try {
				v = v.replace(/-/g, '+').replace(/_/g, '/');
				while (v.length % 4) { v += '='; }
				var url = JSON.parse(atob(v)).textures.SKIN.url;
				v = String(url).split('/').pop();
				return /^[0-9a-f]{20,}$/i.test(v) ? v.toLowerCase() : null;
			} catch (e) { return null; }
		}
		if (m.toUpperCase() === 'PLAYER_HEAD') { return 'MHF_Steve'; }
		return null;
	}
	/* Heads are written as basehead-<Value code> (1.19.9): DeluxeMenus reads it directly, no HeadDatabase plugin needed,
	   and the builder can draw it. hdb-<id> slots offer to switch to the value. */
	var HEAD_HELP = 'To get a head, find it on <a href="https://minecraft-heads.com/custom-heads" target="_blank" rel="noopener">minecraft-heads.com</a> and copy its <b>Value</b> code.';
	function hdbNum(mat) { var m = String(mat || '').match(/^hdb-(\d+)$/i); return m ? m[1] : null; }
	function parseHeadInput(v) {
		v = String(v || '').trim().replace(/^basehead-/i, '');
		var m = v.match(/textures\.minecraft\.net\/texture\/([0-9a-f]+)/i);
		if (m) { return m[1].toLowerCase(); }
		if (/^[0-9a-f]{40,}$/i.test(v)) { return v.toLowerCase(); }
		return v ? headId('basehead-' + v) : null;
	}
	// The material for a pasted Value code (kept as pasted), texture link or texture id. null if it is not a head.
	function headMat(v) {
		var hash = parseHeadInput(v);
		if (!hash) { return null; }
		var raw = String(v).trim().replace(/^basehead-/i, '').replace(/\s+/g, '');
		return 'basehead-' + (/^[A-Za-z0-9+/_=-]{40,}$/.test(raw) && !/^[0-9a-f]+$/i.test(raw) ? raw : headValue(hash));
	}
	function icon(mat, glow) {
		var hd = headId(mat);
		if (hd) { return headHTML(hd, glow); }
		var u = tex(mat), g = glow ? ' mb-glow' : '';
		if (u) { return '<span class="mb-ic' + g + '" style="background-image:url(\'' + u + '\')"></span>'; }
		var c = phColor(mat);
		return '<span class="mb-ic mb-ph' + g + '" style="background:' + c + ';color:' + inkFor(c) + '">' + esc(abbr(mat)) + '</span>';
	}

	/* =====================================================================
	   Colour code preview (legacy &, &#hex and MiniMessage)
	   ===================================================================== */
	function fmt(str, base) {
		var z = function () { return { c: base, b: 0, i: 0, u: 0, s: 0 }; };
		var st = z(), out = '';
		String(str == null ? '' : str).split(/(&#[0-9a-f]{6}|[&§][0-9a-fk-or]|<[^<>]+>)/i).forEach(function (p) {
			if (!p) { return; }
			var m = p.match(/^&#([0-9a-f]{6})$/i);
			if (m) { st = z(); st.c = '#' + m[1].toLowerCase(); return; }
			m = p.match(/^[&§]([0-9a-fk-or])$/i);
			if (m) {
				var k = m[1].toLowerCase();
				if (CC[k]) { st = z(); st.c = CC[k]; } else if (k === 'r') { st = z(); } else if (k !== 'k') { st[{ l: 'b', o: 'i', n: 'u', m: 's' }[k]] = 1; }
				return;
			}
			m = p.match(/^<(\/?)([^>]+)>$/);
			if (m) {
				var close = m[1], t = m[2].toLowerCase().trim(), name = t.split(':')[0];
				var flag = { b: 'b', bold: 'b', i: 'i', em: 'i', italic: 'i', u: 'u', underlined: 'u', st: 's', strikethrough: 's' }[name];
				if (flag) { st[flag] = close ? 0 : 1; return; }
				if (name === 'reset') { st = z(); return; }
				if (close) { if (MM[name] || name.charAt(0) === '#' || ['color', 'colour', 'c', 'gradient', 'rainbow'].indexOf(name) >= 0) { st.c = base; } return; }
				if (MM[name]) { st.c = CC[MM[name]]; return; }
				if (/^#[0-9a-f]{6}$/.test(name)) { st.c = name; return; }
				if (['color', 'colour', 'c', 'gradient'].indexOf(name) >= 0) { var v = t.split(':')[1] || ''; st.c = MM[v] ? CC[MM[v]] : (/^#[0-9a-f]{6}$/.test(v) ? v : st.c); return; }
				if (name === 'rainbow') { st.c = '#ff5555'; return; }
				if (/^(click|hover|insert|font|key|lang|newline|br|obf|obfuscated|shadow|transition|selector|score|nbt|pride|sprite|head)$/.test(name)) { return; }
			}
			var d = [st.u && 'underline', st.s && 'line-through'].filter(Boolean).join(' ');
			out += '<span style="color:' + st.c + ';' + (st.b ? 'font-weight:600;' : '') + (st.i ? 'font-style:italic;' : '') + (d ? 'text-decoration:' + d : '') + '">' + esc(p) + '</span>';
		});
		return out || '&nbsp;';
	}
	function lines(v) { return Array.isArray(v) ? v.map(String) : v == null || v === '' ? [] : String(v).split('\n'); }
	function loreHTML(l) { return lines(l).map(function (x) { return fmt(x, '#aa00aa'); }).join('<br>'); }

	/* =====================================================================
	   Menu helpers
	   ===================================================================== */
	function invType() { var t = String(state.o.inventory_type || 'CHEST').toUpperCase(); return INVMAP[t] ? t : 'CHEST'; }
	function dims() {
		var t = invType(), x = INVMAP[t];
		if (t === 'CHEST') { var size = Math.min(54, Math.max(9, Math.ceil((+state.o.size || 54) / 9) * 9)); return { cols: 9, count: size }; }
		return { cols: x[3], count: x[2] };
	}
	function prio(it) { var p = it.o.priority; return p === '' || p == null || isNaN(p) ? Infinity : +p; }
	function itemsAt(n) { return state.items.filter(function (i) { return i.s.indexOf(n) >= 0; }).sort(function (a, b) { return prio(a) - prio(b); }); }
	function itemAt(n) { return itemsAt(n)[0] || null; }
	function curItem() {
		if (sel == null) { return null; }
		var l = itemsAt(sel);
		return l.filter(function (i) { return i.key === selKey; })[0] || l[0] || null;
	}
	function fileName(s) { return ((s || state).id || 'menu') + '.yml'; }
	function uniqueKey(k, self) {
		k = String(k || 'item').replace(/[^A-Za-z0-9_\-]/g, '_') || 'item';
		var n = k, i = 2;
		while (state.items.some(function (it) { return it !== self && it.key === n; })) { n = k + '_' + (i++); }
		return n;
	}
	function parseSlots(t) {
		var out = [];
		String(t).split(/[,\s]+/).forEach(function (part) {
			var m = part.match(/^(\d+)\s*-\s*(\d+)$/);
			if (m) { var a = +m[1], b = +m[2], x; if (a > b) { x = a; a = b; b = x; } for (var n = a; n <= b && n - a < 200; n++) { out.push(n); } } else if (/^\d+$/.test(part)) { out.push(+part); }
		});
		return uniq(out);
	}
	function ranges(sl) {
		var out = [];
		for (var i = 0; i < sl.length;) {
			var j = i;
			while (j + 1 < sl.length && sl[j + 1] === sl[j] + 1) { j++; }
			if (j - i >= 2) { out.push(sl[i] + '-' + sl[j]); } else { for (var k = i; k <= j; k++) { out.push(sl[k]); } }
			i = j + 1;
		}
		return out;
	}
	function slotText(sl) { return ranges(sorted(sl)).join(', '); }
	function dropEmpty() { state.items = state.items.filter(function (i) { return i.s.length; }); }
	function takeSlot(n, keep) { state.items.forEach(function (it) { if (it !== keep) { it.s = it.s.filter(function (s) { return s !== n; }); } }); dropEmpty(); }
	function trimSlots() {
		var count = dims().count, lost = 0;
		state.items.forEach(function (it) { var b = it.s.length; it.s = it.s.filter(function (n) { return n < count; }); lost += b - it.s.length; });
		dropEmpty();
		if (sel != null && sel >= count) { sel = null; panel = 'menu'; }
		if (lost) { toast(lost + ' slot' + (lost > 1 ? 's' : '') + ' outside the new size were removed. Undo brings them back.'); }
	}
	function addRecent(m) { recent = [m].concat(recent.filter(function (x) { return x !== m; })).slice(0, 18); LS.set(KEY + '_recent', recent); }
	function glowing(it) { return !!(it.o.enchantment_glint_override === true || it.o.enchantments); }

	/* =====================================================================
	   YAML out
	   ===================================================================== */
	var MENU_ORDER = ['menu_title', 'open_command', 'register_command', 'args', 'args_usage_message', 'inventory_type', 'size', 'update_interval', 'open_requirement', 'open_commands', 'close_commands', 'parse_placeholders_after_arguments', 'arguments_support_placeholders'];
	var CLICK_KEYS = ['click', 'left_click', 'right_click', 'shift_left_click', 'shift_right_click', 'middle_click'];
	var ITEM_ORDER = ['material', 'slot', 'slots', 'priority', 'update', 'amount', 'dynamic_amount', 'damage', 'display_name', 'lore', 'lore_append_mode', 'rgb', 'potion_effects', 'banner_meta', 'base_color', 'trim_material', 'trim_pattern', 'light_level', 'enchantments', 'enchantment_glint_override', 'item_flags', 'hide_enchantments', 'hide_attributes', 'hide_unbreakable', 'hide_effects', 'unbreakable', 'hide_tooltip', 'rarity', 'model_data', 'model_data_component', 'item_model', 'tooltip_style', 'view_requirement']
		.concat(CLICK_KEYS.map(function (k) { return k + '_requirement'; }), CLICK_KEYS.map(function (k) { return k + '_commands'; }));
	function ordered(o, order) {
		var out = {};
		order.forEach(function (k) { if (o[k] !== undefined) { out[k] = o[k]; } });
		Object.keys(o).forEach(function (k) { if (out[k] === undefined && o[k] !== undefined) { out[k] = o[k]; } });
		return out;
	}
	function toDoc(s) {
		var m = clone(s.o);
		if (String(m.inventory_type || 'CHEST').toUpperCase() !== 'CHEST') { delete m.size; }
		var d = ordered(m, MENU_ORDER);
		d.items = {};
		s.items.forEach(function (it) {
			var o = clone(it.o), sl = sorted(it.s);
			delete o.slot;
			delete o.slots;
			if (sl.length === 1) { o.slot = sl[0]; } else if (sl.length) { o.slots = ranges(sl); }
			d.items[it.key] = ordered(o, ITEM_ORDER);
		});
		return d;
	}
	function yq(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
	function ys(v) {
		if (typeof v === 'number' || typeof v === 'boolean') { return String(v); }
		if (v == null) { return "''"; }
		var s = String(v);
		return /^[A-Za-z_][A-Za-z0-9_.\/-]*$/.test(s) && !/^(true|false|yes|no|on|off|null|y|n)$/i.test(s) ? s : yq(s);
	}
	function dump(o, ind) {
		ind = ind || '';
		var out = '';
		Object.keys(o).forEach(function (k) {
			var v = o[k], key = /^[A-Za-z0-9_\-]+$/.test(k) ? k : yq(k);
			if (Array.isArray(v)) { out += v.length ? ind + key + ':\n' + v.map(function (x) { return ind + '- ' + (x && typeof x === 'object' ? JSON.stringify(x) : ys(x)) + '\n'; }).join('') : ind + key + ': []\n'; }
			else if (isObj(v)) { out += Object.keys(v).length ? ind + key + ':\n' + dump(v, ind + '  ') : ind + key + ': {}\n'; }
			else { out += ind + key + ': ' + ys(v) + '\n'; }
		});
		return out;
	}
	/* Notes at the top of the file (1.19.6): kept as state.notes and written as '#' comment lines above the menu. */
	function notesText(n) {
		n = String(n == null ? '' : n).replace(/\s+$/, '');
		return n ? n.split('\n').map(function (l) { return l.trim() ? '# ' + l : '#'; }).join('\n') + '\n\n' : '';
	}
	function readNotes(t) {
		var out = [], ls = String(t).replace(/^\uFEFF/, '').split(/\r?\n/);
		for (var i = 0; i < ls.length; i++) {
			if (/^\s*#/.test(ls[i])) { out.push(ls[i].replace(/^\s*# ?/, '')); }
			else if (ls[i].trim()) { break; }
			else if (out.length) { break; } // a blank line ends the top block
		}
		return out.join('\n').replace(/\s+$/, '');
	}
	function yamlText() { return notesText(state.notes) + dump(toDoc(state)); }

	/* =====================================================================
	   YAML in
	   ===================================================================== */
	function fromDoc(d, id) {
		if (!isObj(d)) { throw new Error('that is not a DeluxeMenus menu file.'); }
		var s = { id: id || 'menu', o: {}, items: [] };
		Object.keys(d).forEach(function (k) { if (k !== 'items') { s.o[k] = d[k]; } });
		if (!INVMAP[String(s.o.inventory_type || 'CHEST').toUpperCase()]) { s.unknownType = s.o.inventory_type; }
		var items = isObj(d.items) ? d.items : {};
		Object.keys(items).forEach(function (key) {
			var o = items[key];
			if (!isObj(o)) { return; }
			var sl = [];
			if (o.slot != null) { sl = sl.concat(parseSlots(o.slot)); }
			if (o.slots != null) { [].concat(o.slots).forEach(function (x) { sl = sl.concat(parseSlots(x)); }); }
			var it = { key: key, s: uniq(sl), o: clone(o) };
			delete it.o.slot;
			delete it.o.slots;
			if (!it.s.length) { it.s = [0]; it.noSlot = true; }
			s.items.push(it);
		});
		return s;
	}

	/* =====================================================================
	   Undo, documents
	   ===================================================================== */
	function doc() { return docs[cur]; }
	function checkpoint() {
		clearTimeout(qt);
		var d = doc(), now = JSON.stringify(state);
		if (now !== d.last) { d.past.push(d.last); if (d.past.length > 200) { d.past.shift(); } d.future = []; d.last = now; persist(); }
	}
	function queueCp() { clearTimeout(qt); qt = setTimeout(checkpoint, 450); }
	function restore(j) { state = doc().s = JSON.parse(j); doc().last = j; if (sel != null && sel >= dims().count) { sel = null; panel = 'menu'; } persist(); renderAll(); }
	function undo() { checkpoint(); var d = doc(); if (!d.past.length) { toast('Nothing to undo'); return; } d.future.push(d.last); restore(d.past.pop()); }
	function redo() { var d = doc(); if (!d.future.length) { toast('Nothing to redo'); return; } d.past.push(d.last); restore(d.future.pop()); }
	function switchDoc(i) { checkpoint(); cur = i; state = docs[cur].s; sel = null; selKey = null; panel = 'menu'; persist(); renderAll(); }
	function openNew(s, msg) { checkpoint(); newDoc(s); switchDoc(docs.length - 1); if (msg) { toast(msg); } }

	/* =====================================================================
	   Paths into menu.o / item.o
	   ===================================================================== */
	function rootObj(r) { return r === 'm' ? state.o : (curItem() || {}).o; }
	function getP(r, path) { var o = rootObj(r); for (var i = 0; i < path.length; i++) { if (o == null) { return undefined; } o = o[path[i]]; } return o; }
	function setP(r, path, v) {
		var o = rootObj(r);
		if (!o) { return; }
		for (var i = 0; i < path.length - 1; i++) { if (!isObj(o[path[i]]) && !Array.isArray(o[path[i]])) { o[path[i]] = {}; } o = o[path[i]]; }
		var k = path[path.length - 1];
		if (v === undefined || v === '' || v === null || (Array.isArray(v) && !v.length && !/_commands$|^open_command$/.test(k))) { if (Array.isArray(o)) { o.splice(k, 1); } else { delete o[k]; } } else { o[k] = v; }
	}
	function attrP(r, path) { return ' data-r="' + r + '" data-p="' + esc(JSON.stringify(path)) + '"'; }
	function readP(el) { return { r: el.getAttribute('data-r'), p: JSON.parse(el.getAttribute('data-p')) }; }

	/* =====================================================================
	   Layout
	   ===================================================================== */
	function ddItem(cmd, label, extra) { return '<button type="button" role="menuitem" data-cmd="' + cmd + '"' + (extra || '') + '>' + label + '</button>'; }
	root.innerHTML =
		'<div class="mb-top">' +
			'<div class="mb-dd" data-dd="docs"><button type="button" class="mb-doc" data-ddb aria-haspopup="true" aria-expanded="false" title="Switch between your menus">' + I.grid + '<span class="mb-docname" data-docname></span>' + I.chev + '</button><div class="mb-pop mb-pop-docs" role="menu" data-docs></div></div>' +
			'<div class="mb-dd" data-dd="file"><button type="button" class="mb-tb" data-ddb aria-haspopup="true" aria-expanded="false">File</button><div class="mb-pop" role="menu">' +
				ddItem('new', 'New blank menu') +
				'<div class="mb-sub"><button type="button" class="mb-subh">New from a template</button><div class="mb-pop mb-pop2">' + ddItem('p-main', 'Server main menu') + ddItem('p-shop', 'Shop with prices') + ddItem('p-confirm', 'Yes / no confirm') + ddItem('p-profile', 'Player profile (/profile name)') + '</div></div>' +
				'<hr>' + ddItem('open', 'Open .yml file…<kbd>Ctrl O</kbd>') + ddItem('paste', 'Paste YAML…') + '<hr>' +
				'<div class="mb-sub"><button type="button" class="mb-subh">Export</button><div class="mb-pop mb-pop2">' + ddItem('export', '', ' data-expname') + ddItem('copy', 'Copy YAML to clipboard') + ddItem('copycfg', 'Copy the config.yml line') + '</div></div>' +
				'<hr>' + ddItem('dup', 'Duplicate this menu') + ddItem('del', 'Delete this menu') +
			'</div></div>' +
			'<div class="mb-dd" data-dd="edit"><button type="button" class="mb-tb" data-ddb aria-haspopup="true" aria-expanded="false">Edit</button><div class="mb-pop" role="menu">' +
				ddItem('undo', 'Undo<kbd>Ctrl Z</kbd>') + ddItem('redo', 'Redo<kbd>Ctrl Y</kbd>') + '<hr>' +
				ddItem('copyItem', 'Copy item<kbd>Ctrl C</kbd>') + ddItem('pasteItem', 'Paste item<kbd>Ctrl V</kbd>') + ddItem('clear', 'Empty the slot<kbd>Del</kbd>') + '<hr>' +
				ddItem('fill', 'Fill empty slots with glass') + ddItem('clearAll', 'Remove all items') +
			'</div></div>' +
			'<span class="mb-sp"></span>' +
			'<button type="button" class="mb-ib" data-cmd="undo" title="Undo (Ctrl Z)" aria-label="Undo">' + I.undo + '</button>' +
			'<button type="button" class="mb-ib" data-cmd="redo" title="Redo (Ctrl Y)" aria-label="Redo">' + I.redo + '</button>' +
			'<button type="button" class="mb-ib" data-cmd="yamlv" title="Show or hide the file" aria-label="Show or hide the file" data-yamlbtn>' + I.code + '</button>' +
			'<button type="button" class="mb-ib" data-cmd="settings" title="Settings and textures" aria-label="Settings">' + I.gear + '</button>' +
			'<button type="button" class="mb-btn mb-pri" data-cmd="export" title="Download the .yml file (Ctrl S)">' + I.dl + '<span>Export .yml</span></button>' +
		'</div>' +
		'<div class="mb-body">' +
			'<div class="mb-main"><section class="mb-canvas" aria-label="Menu preview">' +
				'<div class="mb-steps" data-steps><span><b>1</b>Click a slot</span><span><b>2</b>Choose an item</span><span><b>3</b>Name it and say what clicking does</span><span><b>4</b>Export the .yml</span><button type="button" class="mb-ib" data-cmd="hidetips" aria-label="Hide these steps">' + I.x + '</button></div>' +
				'<div class="mb-stage"><div class="mb-chest" data-chest><div class="mb-guiimg" data-guiimg></div><div class="mb-ctitle" data-ctitle></div><div class="mb-grid" data-grid role="grid" aria-label="Menu slots"></div></div></div>' +
				'<div class="mb-quick">' +
					'<div class="mb-step" data-rowstep><button type="button" data-cmd="rowsDown" aria-label="One row less">' + I.minus + '</button><span data-rows></span><button type="button" data-cmd="rowsUp" aria-label="One row more">' + I.plus + '</button></div>' +
					'<button type="button" class="mb-pill" data-cmd="fill">' + I.fill + 'Fill empty slots</button>' +
					'<button type="button" class="mb-pill" data-cmd="nums" data-numsbtn># Slot numbers</button>' +
					'<button type="button" class="mb-pill" data-cmd="heads3d" data-h3btn title="Show heads as 3D blocks or flat faces">' + I.sModel + '<span data-h3label></span></button>' +
				'</div>' +
				'<p class="mb-status" data-status></p>' +
				'<p class="mb-hint">Double-click a slot to choose its item. Drag items to move them, hold Alt to copy, right-click to empty a slot.</p></section>' +
				'<section class="mb-yaml" data-yamlbox aria-label="The .yml file"><div class="mb-yhead"><b data-yname></b><button type="button" class="mb-btn" data-cmd="copy">' + I.copy + 'Copy</button><button type="button" class="mb-btn" data-cmd="export">' + I.dl + 'Download</button></div><pre data-yaml></pre>' +
				'<div class="mb-yfoot"><b>Putting it on your server</b><ol><li>Put the file in <code>plugins/DeluxeMenus/gui_menus/</code></li><li>In DeluxeMenus\' <code>config.yml</code>, under <code>gui_menus:</code>, add <code data-cfg></code></li><li>Run <code>/dm reload</code>. A new registered command needs a <b>server restart</b>.</li></ol></div></section></div>' +
			'<aside class="mb-side" aria-label="Settings for the menu and the selected slot">' +
				'<div class="mb-tabs" role="tablist"><button type="button" role="tab" data-panel="menu">Menu settings</button><button type="button" role="tab" data-panel="slot" data-slottab>Slot</button></div>' +
				'<div class="mb-insp" data-insp></div>' +
			'</aside>' +
		'</div>' +
		'<dialog class="mb-dialog mb-picker" data-picker aria-label="Choose an item">' +
			'<div class="mb-psearch">' + I.search + '<input type="search" data-pq placeholder="Search, e.g. diamond, glass, head" autocomplete="off" spellcheck="false" aria-label="Search items"><button type="button" class="mb-ib" data-close aria-label="Close">' + I.x + '</button></div>' +
			'<div class="mb-chips" data-pcats></div>' +
			'<div class="mb-pgrid" data-pgrid></div>' +
		'</dialog>' +
		'<dialog class="mb-dialog" data-settings aria-label="Settings">' +
			'<div class="mb-dh"><h2>Settings</h2><button type="button" class="mb-ib" data-close aria-label="Close">' + I.x + '</button></div>' +
			'<div class="mb-db">' +
				'<span class="mb-label">Appearance</span><div class="mb-seg" data-seg="theme"><button type="button" data-v="dark">Dark</button><button type="button" data-v="light">Light</button></div>' +
				'<span class="mb-label">Colour buttons insert</span><div class="mb-seg" data-seg="fmt"><button type="button" data-v="legacy">&amp;a codes (works everywhere)</button><button type="button" data-v="mini">MiniMessage &lt;green&gt;</button></div>' +
				'<p class="mb-hint2">The preview understands both.</p>' +
				'<span class="mb-label">Item textures</span>' +
				'<p class="mb-hint2">' + (SITE_PACK ? 'This site already shows items with its own textures. You can load your <b>own resource pack</b> instead. ' : '') + 'Load a resource pack .zip and items show their real look. For the normal Minecraft look, pick your <b>Minecraft .jar</b> from <code>.minecraft/versions/&lt;version&gt;/</code>. <b>The file stays on your computer and is never uploaded.</b></p>' +
				'<div data-packbox></div>' +
				'<div class="mb-row"><label class="mb-btn mb-pri">' + I.up + 'Choose pack…<input type="file" data-packfile accept=".zip,.jar" hidden></label><button type="button" class="mb-btn mb-dng" data-packclear>Remove pack</button></div>' +
				'<label class="mb-chk"><input type="checkbox" data-keeppack> Remember the pack in this browser</label>' +
				'<span class="mb-label">Editor</span>' +
				'<label class="mb-chk"><input type="checkbox" data-setnums> Show slot numbers</label>' +
				'<label class="mb-chk"><input type="checkbox" data-settips> Show the 4 steps above the chest</label>' +
				'<p class="mb-hint2"><b>Your menus are saved in this browser only.</b> Export them to share with your team or put them on a server.</p>' +
			'</div>' +
		'</dialog>' +
		'<dialog class="mb-dialog" data-txt aria-label="Paste YAML">' +
			'<div class="mb-dh"><h2>Paste YAML</h2><button type="button" class="mb-ib" data-close aria-label="Close">' + I.x + '</button></div>' +
			'<div class="mb-db"><p class="mb-hint2">Paste the contents of a DeluxeMenus menu file. It opens as a <b>new menu</b>, and nothing you already have is changed.</p><label class="mb-label" for="mb-txtname">Menu name</label><input class="mb-f" id="mb-txtname" data-txtname value="menu"><textarea class="mb-f mb-code" data-txta spellcheck="false" aria-label="YAML"></textarea><div class="mb-row"><button type="button" class="mb-btn mb-pri" data-txtgo>Open as a new menu</button></div></div>' +
		'</dialog>' +
		'<dialog class="mb-dialog mb-small" data-ask aria-label="Confirm">' +
			'<div class="mb-dh"><h2 data-askh></h2></div><div class="mb-db"><p data-askp></p><div class="mb-row"><button type="button" class="mb-btn mb-dng" data-askyes>Delete</button><button type="button" class="mb-btn" data-close>Cancel</button></div></div>' +
		'</dialog>' +
		'<div class="mb-tip" data-tip></div><div class="mb-toast" data-toast role="status"></div>' +
		'<input type="file" data-openfile accept=".yml,.yaml,text/yaml" hidden>';

	var grid = $('[data-grid]'), insp = $('[data-insp]'), tip = $('[data-tip]'), toastEl = $('[data-toast]'), tt;
	function toast(m) { toastEl.textContent = m; toastEl.classList.add('is-on'); clearTimeout(tt); tt = setTimeout(function () { toastEl.classList.remove('is-on'); }, 3200); }

	/* =====================================================================
	   Rendering: grid and YAML
	   ===================================================================== */
	/* Custom GUI textures (1.19.2): a picture shown behind the slots, lined up on Minecraft's own grid.
	   The picture is kept in this browser (IndexedDB, one per menu) and is never written into the .yml. */
	var GUIIMG = {};
	function guiOf() {
		var u = state.ui || {}, g = GUIIMG[doc().id];
		// Line-up is shared by every menu (1.19.3): the picture's bottom-left corner sits on the menu's bottom-left corner,
		// moved by S.gx (right) and S.gy (up). All PixelSloth GUIs are the same size, so one setting fits them all.
		return u.gui && g ? { g: g, x: +S.gx || 0, y: +S.gy || 0, hide: u.hide !== false } : null;
	}
	function renderGui(d) {
		var cg = guiOf(), chest = $('[data-chest]'), gi = $('[data-guiimg]');
		chest.classList.toggle('mb-cgui', !!cg);
		chest.classList.toggle('mb-cgui-hide', !!(cg && cg.hide));
		if (!cg) { chest.style.margin = ''; return; }
		var slot = grid.firstElementChild ? grid.firstElementChild.getBoundingClientRect().width : 0;
		if (!slot) { requestAnimationFrame(function () { if (grid.firstElementChild && grid.firstElementChild.getBoundingClientRect().width) { renderGui(d); } }); return; }
		var k = slot / 18, g = cg.g, b = g.bbox || [0, 0, g.w, g.h];
		var w = 14 + d.cols * 18, h = 24 + Math.ceil(d.count / d.cols) * 18;
		// The anchor is the bottom-left corner of the menu part of a real chest screen, where the player's inventory begins:
		// 13 px below the last row (the preview's chest box stops 7 px below it).
		var ox = cg.x - b[0], oy = (h + 6) - b[3] - cg.y; // where the whole picture's top-left lands, in picture pixels from the menu's top-left
		gi.style.cssText = 'left:' + (ox * k) + 'px;top:' + (oy * k) + 'px;width:' + (g.w * k) + 'px;height:' + (g.h * k) + 'px;background-image:url(' + g.url + ')';
		chest.style.margin = Math.max(0, -(oy + b[1])) * k + 'px ' + Math.max(0, ox + b[2] - w) * k + 'px ' + Math.max(0, oy + b[3] - h) * k + 'px ' + Math.max(0, -(ox + b[0])) * k + 'px';
	}
	function readGui(file) {
		var fr = new FileReader();
		fr.onload = function () {
			var img = new Image();
			img.onload = function () {
				var c = document.createElement('canvas'), x, y, a, b = [img.width, img.height, 0, 0];
				c.width = img.width;
				c.height = img.height;
				var cx = c.getContext('2d');
				cx.drawImage(img, 0, 0);
				var px = cx.getImageData(0, 0, img.width, img.height).data;
				for (y = 0; y < img.height; y++) { for (x = 0; x < img.width; x++) { a = px[(y * img.width + x) * 4 + 3]; if (a > 10) { if (x < b[0]) { b[0] = x; } if (y < b[1]) { b[1] = y; } if (x + 1 > b[2]) { b[2] = x + 1; } if (y + 1 > b[3]) { b[3] = y + 1; } } } }
				if (b[2] <= b[0]) { b = [0, 0, img.width, img.height]; }
				var id = doc().id, g = { url: fr.result, w: img.width, h: img.height, bbox: b, name: file.name };
				GUIIMG[id] = g;
				idbPut('gui:' + id, g);
				var u = state.ui = Object.assign({}, state.ui || {});
				u.gui = true;
				if (u.hide == null) { u.hide = true; }
				checkpoint();
				renderAll();
				toast('Added ' + file.name + '. Use the arrows under “Line it up” if the slots are off.');
			};
			img.onerror = function () { toast('That file is not a picture this browser can open.'); };
			img.src = fr.result;
		};
		fr.readAsDataURL(file);
	}
	function nudge(k, label) {
		var v = S[k] || 0;
		return '<div><label class="mb-label" for="mb-' + k + '">' + label + '</label><div class="mb-nudge"><button type="button" class="mb-x" data-act="gnudge" data-k="' + k + '" data-d="-1" aria-label="Less">' + I.minus + '</button><input class="mb-f mb-n" id="mb-' + k + '" data-guinum="' + k + '" value="' + esc(v) + '" inputmode="numeric"><button type="button" class="mb-x" data-act="gnudge" data-k="' + k + '" data-d="1" aria-label="More">' + I.plus + '</button></div></div>';
	}
	/* Nexo glyph titles (1.19.4): a custom GUI is shown in-game by putting glyph placeholders at the start of the title,
	   e.g. '&f%nexo_crate_neg_shift%%nexo_advent26%'. The last placeholder is the picture; any before it are shifts. */
	// The start of the title may hold colour codes and MiniMessage tags such as <shift:-8> or <white> before the glyphs (1.19.10).
	var NEXO_RE = /^((?:&#[0-9a-f]{6}|&[0-9a-fk-or]|<[^<>]+>)*)((?:%nexo_[^%\s]+%)+)/i;
	function nexoParts(t) {
		t = String(t == null ? '' : t);
		var m = t.match(NEXO_RE);
		if (!m) { return null; }
		var ids = m[2].slice(1, -1).split('%%').map(function (x) { return x.replace(/^nexo_/i, ''); });
		return { pre: m[1], glyph: ids.pop(), shift: ids.join(' '), rest: t.slice(m[0].length) };
	}
	function nexoId(v) { return String(v || '').trim().replace(/^%|%$/g, '').replace(/^nexo_/i, '').replace(/[^A-Za-z0-9_\-:.]/g, ''); }
	function nexoTitle(glyph, shift, rest, pre) {
		glyph = nexoId(glyph);
		if (!glyph) { return rest; }
		var sh = String(shift || '').split(/[\s,]+/).map(nexoId).filter(Boolean).map(function (x) { return '%nexo_' + x + '%'; }).join('');
		return (pre != null ? pre : '&f') + sh + '%nexo_' + glyph + '%' + (rest || '');
	}
	// Every PixelSloth GUI uses the same shift glyph and '&f' colour, so only the glyph id is asked for (1.19.5).
	var NEXO_SHIFT = 'crate_neg_shift';
	function nexoForm() {
		var np = nexoParts(state.o.menu_title);
		var row = function (k, label, val, ph, pre, post) {
			return '<label class="mb-label" for="mb-nx-' + k + '">' + label + '</label><div class="mb-row mb-nxrow">' + (pre ? '<span class="mb-pre">' + pre + '</span>' : '') + '<input class="mb-f" id="mb-nx-' + k + '" data-nexo="' + k + '" value="' + esc(val) + '" placeholder="' + ph + '" spellcheck="false" autocomplete="off">' + (post ? '<span class="mb-pre">' + post + '</span>' : '') + '</div>';
		};
		return '<span class="mb-label mb-nxhead">In-game: Nexo glyph</span>' +
			help('DeluxeMenus shows a custom GUI through the <b>menu title</b>. Type your Nexo glyph id and it goes at the start of the title for you.') +
			row('glyph', 'Glyph id', np ? np.glyph : '', 'e.g. advent26', '%nexo_', '%') +
			help('Only the glyph id changes between menus. <b>The colour and shift glyph are filled in for you.</b>') +
			'<div class="mb-nxcode"><span>Title in the file</span><code data-nxcode>' + esc(state.o.menu_title || '') + '</code></div>';
	}
	function guiForm() {
		var u = state.ui || {}, g = GUIIMG[doc().id];
		return nexoForm() + '<span class="mb-label mb-nxhead">Preview picture</span>' + help('Upload the same picture so this preview looks like the game. <b>The picture itself is not saved in the .yml file.</b>') +
			(g ? '<div class="mb-guithumb"><img src="' + g.url + '" alt=""><div><b>' + esc(g.name) + '</b>' + g.w + ' × ' + g.h + ' px</div></div>' : '') +
			'<div class="mb-row"><label class="mb-btn' + (g ? '' : ' mb-pri') + '">' + I.up + (g ? 'Replace picture' : 'Upload a PNG') + '<input type="file" accept="image/png,image/*" data-guifile hidden></label>' + (g ? '<button type="button" class="mb-btn mb-dng" data-act="guiDel">Remove</button>' : '') + '</div>' +
			(g ? '<label class="mb-chk"><input type="checkbox" data-gui="gui"' + (u.gui ? ' checked' : '') + '><span>Show it in the preview</span></label>' +
				'<label class="mb-chk"><input type="checkbox" data-gui="hide"' + (u.hide !== false ? ' checked' : '') + '><span>Hide the normal slot squares<small>Your picture draws its own slots.</small></span></label>' +
				'<span class="mb-label">Line it up</span>' + help('Your picture is lined up from its <b>bottom-left corner</b>, so it stays in place whatever the menu size. Use the arrows to move it if the slots are off. <b>This setting is shared by all your menus</b>, so you only set it once.') +
				'<div class="mb-two">' + nudge('gx', 'Move right') + nudge('gy', 'Move up') + '</div>' + ((+S.gx || +S.gy) ? '<button type="button" class="mb-btn mb-ghost" data-act="gReset">Back to the bottom-left corner</button>' : '') : '');
	}
	/* The chest title: glyph placeholders are the picture, so the preview shows only the text after them. */
	// With a custom GUI picture on, everything that draws the picture in-game is hidden: glyph placeholders
	// (Nexo, Oraxen, ItemsAdder), <shift:…> tags and :font_image: codes. Only real title text is left.
	function guiTitle(t) {
		return String(t == null ? '' : t).replace(/%(?:nexo|oraxen|itemsadder|img)_[^%\s]+%/gi, '').replace(/<\/?(?:shift|font|glyph)[^<>]*>/gi, '').replace(/:[a-z0-9_-]+:/gi, '');
	}
	function titleHTML(t) {
		var np = nexoParts(t);
		if (guiOf()) { return fmt(guiTitle(np ? np.rest : t), '#404040'); }
		if (!np) { return fmt(t, '#404040'); }
		return (guiOf() ? '' : '<span class="mb-glyph" title="Shown in-game as your Nexo picture">' + I.sGui + esc(np.glyph) + '</span>') + fmt(np.rest, '#404040');
	}
	function renderGrid() {
		var d = dims(), html = '';
		$('[data-chest]').style.setProperty('--cols', d.cols);
		for (var n = 0; n < d.count; n++) {
			var l = itemsAt(n), it = l[0], amt = it ? +it.o.amount || 1 : 1;
			html += '<button type="button" class="mb-slot' + (sel === n ? ' is-on' : '') + '" data-n="' + n + '" draggable="' + (!!it) + '" aria-label="Slot ' + n + (it ? ', ' + esc(matLabel(it.o.material)) : ', empty') + '">' + (it ? itemIcon(it, glowing(it)) : '') + (amt > 1 ? '<i class="mb-amt">' + amt + '</i>' : '') + (l.length > 1 ? '<i class="mb-layers" title="' + l.length + ' items share this slot">' + l.length + '</i>' : '') + (S.nums ? '<em>' + n + '</em>' : '') + '</button>';
		}
		grid.innerHTML = html;
		$('[data-ctitle]').innerHTML = titleHTML(state.o.menu_title);
		var used = {};
		state.items.forEach(function (i) { i.s.forEach(function (n) { used[n] = 1; }); });
		var filled = Object.keys(used).filter(function (n) { return n < d.count; }).length;
		$('[data-status]').textContent = d.count + ' slots · ' + state.items.length + ' item' + (state.items.length === 1 ? '' : 's') + ' · ' + (d.count - filled) + ' empty';
		var t = invType();
		$('[data-rows]').textContent = t === 'CHEST' ? (d.count / 9) + ' row' + (d.count > 9 ? 's' : '') : INVMAP[t][1];
		$('[data-rowstep]').classList.toggle('is-off', t !== 'CHEST');
		$('[data-numsbtn]').classList.toggle('is-on', !!S.nums);
		$('[data-h3btn]').classList.toggle('is-on', !!S.heads3d);
		$('[data-h3label]').textContent = S.heads3d ? '3D heads' : '2D heads';
		$('[data-steps]').classList.toggle('is-hidden', !S.tips);
		renderGui(d);
	}
	function hl(y) { return esc(y).split('\n').map(function (l) { return /^\s*#/.test(l) ? '<span class="mb-yc">' + l + '</span>' : l.replace(/^(\s*)(- )?([A-Za-z0-9_\-]+):/, function (m, a, b, k) { return a + (b || '') + '<span class="mb-yk">' + k + '</span>:'; }); }).join('\n'); }
	function cfgLine() { return state.id + ':\n  file: ' + fileName(); }
	function renderYaml() {
		var f = fileName();
		$('[data-yaml]').innerHTML = hl(yamlText());
		$('[data-yname]').textContent = f;
		$('[data-cfg]').textContent = state.id + ': {file: ' + f + '}';
		$$('[data-expname]').forEach(function (b) { b.textContent = 'Download ' + f; });
		$('[data-docname]').textContent = f;
		$('[data-yamlbox]').classList.toggle('is-hidden', !S.yaml);
		$('[data-yamlbtn]').classList.toggle('is-on', !!S.yaml);
	}

	/* =====================================================================
	   Form building blocks
	   ===================================================================== */
	function uid2() { return 'mb' + Math.random().toString(36).slice(2, 9); }
	function acc(id, title, sub, body, count, ic, set) { return { id: id, title: title, sub: sub, body: body, count: count, ic: ic, set: set }; }
	function plain(t) { return String(t == null ? '' : t).replace(/&#[0-9a-f]{6}|[&\u00a7][0-9a-fk-orx]|<[^>]*>|\{#[0-9a-f]{6}\}/gi, '').trim(); }
	function clip2(t, n) { t = plain(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
	/* The list of sections, or one section with Back / Next. */
	function sections(kind, head, list, intro, pagePre) {
		var cur0 = page[kind], i = -1;
		list.forEach(function (x, n) { if (x.id === cur0) { i = n; } });
		if (i < 0) {
			page[kind] = null;
			return head + (intro ? '<p class="mb-secintro">' + intro + '</p>' : '') + '<div class="mb-seclist">' + list.map(function (x) {
				return '<button type="button" class="mb-sec' + (x.set ? ' is-set' : '') + '" data-sec="' + x.id + '"><span class="mb-secic">' + (I[x.ic] || I.gear) + '</span><span class="mb-sect"><b>' + x.title + '</b><small>' + x.sub + '</small></span>' +
					(x.count ? '<i class="mb-count">' + x.count + '</i>' : '') + I.next + '</button>';
			}).join('') + '</div>';
		}
		var x = list[i], nx = list[i + 1];
		return '<div class="mb-pagehead"><button type="button" class="mb-backbtn" data-sec="">' + I.back + '<span>' + (kind === 'menu' ? 'All menu settings' : 'All slot settings') + '</span></button>' +
			'<div class="mb-pagetitle"><span class="mb-secic">' + (I[x.ic] || I.gear) + '</span><h3>' + x.title + '</h3></div></div>' +
			(pagePre || '') + '<div class="mb-page">' + x.body + '</div>' +
			'<div class="mb-pagefoot"><button type="button" class="mb-btn" data-sec="">' + I.back + 'Back</button>' + (nx ? '<button type="button" class="mb-btn mb-nextbtn" data-sec="' + nx.id + '">Next: ' + nx.title + I.next + '</button>' : '') + '</div>';
	}
	function help(t) { return t ? '<p class="mb-hint2">' + t + '</p>' : ''; }
	function tb(id) {
		return '<div class="mb-tbar" data-for="' + id + '">' + Object.keys(CC).map(function (k) { return '<button type="button" class="mb-sw" style="background:' + CC[k] + '" data-ins="c:' + k + '" title="' + pretty(MMN[k]) + '" aria-label="' + pretty(MMN[k]) + '"></button>'; }).join('') +
			Object.keys(FMT).map(function (k) { return '<button type="button" data-ins="f:' + k + '" title="' + FMT[k][1] + '" aria-label="' + FMT[k][1] + '">' + FMT[k][2] + '</button>'; }).join('') +
			'<input type="color" id="' + id + '-hex" value="#ef4a56" aria-label="Pick any colour"><button type="button" data-ins="hex" title="Insert the picked colour">Hex</button></div>';
	}
	/* One field bound to a path. kind: text, num, bool, select, lines, fmt, fmtlines, color, list */
	function fld(r, path, kind, label, opts) {
		opts = opts || {};
		var v = getP(r, path), id = opts.id || uid2(), a = attrP(r, path), ph = opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '', out = '';
		if (kind === 'bool') {
			return '<label class="mb-chk"><input type="checkbox" id="' + id + '"' + a + ' data-kind="bool"' + (v === true || v === 'true' ? ' checked' : '') + '><span>' + label + (opts.help ? '<small>' + opts.help + '</small>' : '') + '</span></label>';
		}
		out += '<label class="mb-label" for="' + id + '">' + label + '</label>';
		if (kind === 'fmt' || kind === 'fmtlines') { out += tb(id); }
		if (kind === 'select') {
			var cur0 = v == null ? '' : String(v), has = false;
			out += '<select class="mb-f" id="' + id + '"' + a + ' data-kind="text"' + (opts.re ? ' data-re' : '') + '>' + (opts.none ? '<option value="">' + esc(opts.none) + '</option>' : '') + opts.list.map(function (o) {
				var val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : pretty(o);
				if (String(val) === cur0) { has = true; }
				return '<option value="' + esc(val) + '"' + (String(val) === cur0 ? ' selected' : '') + '>' + esc(lab) + '</option>';
			}).join('') + (!has && cur0 ? '<option selected value="' + esc(cur0) + '">' + esc(cur0) + '</option>' : '') + '</select>';
		} else if (kind === 'lines' || kind === 'fmtlines') {
			out += '<textarea class="mb-f mb-code" id="' + id + '"' + a + ' data-kind="lines"' + ph + (opts.pv ? ' data-pv="' + opts.pv + '"' : '') + '>' + esc(lines(v).join('\n')) + '</textarea>';
		} else if (kind === 'color') {
			var rgb = String(v || ''), hx = rgbHex(rgb);
			out += '<div class="mb-row"><input type="color" class="mb-color" value="' + hx + '" data-rgbpick="' + id + '" aria-label="Pick a colour"><input class="mb-f" id="' + id + '"' + a + ' data-kind="text" value="' + esc(rgb) + '" placeholder="R, G, B e.g. 38, 192, 210"></div>';
		} else {
			out += '<input class="mb-f" id="' + id + '"' + a + ' data-kind="' + (kind === 'num' ? 'num' : 'text') + '"' + (kind === 'num' ? ' type="number"' + (opts.min != null ? ' min="' + opts.min + '"' : '') + (opts.max != null ? ' max="' + opts.max + '"' : '') : '') + ph + (opts.change ? ' data-change' : '') + (opts.pv ? ' data-pv="' + opts.pv + '"' : '') + ' value="' + esc(v == null ? '' : v) + '">';
		}
		return out + help(opts.help);
	}
	function rgbHex(s) { var m = String(s).match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/); if (!m) { return '#ffffff'; } return '#' + [m[1], m[2], m[3]].map(function (x) { return ('0' + Math.min(255, +x).toString(16)).slice(-2); }).join(''); }
	function hexRgb(h) { var n = parseInt(h.slice(1), 16); return (n >> 16) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255); }

	/* A list of "[action] value" strings at a path. */
	function actOptions(t) {
		return ACT_GROUPS.map(function (g) { return '<optgroup label="' + g + '">' + ACTIONS.filter(function (a) { return a[2] === g; }).map(function (a) { return '<option value="' + a[0] + '"' + (a[0] === t ? ' selected' : '') + '>' + a[1] + '</option>'; }).join('') + '</optgroup>'; }).join('') + (ACTMAP[t] ? '' : '<option selected value="' + esc(t) + '">[' + esc(t) + ']</option>');
	}
	function actList(r, path, empty, addLabel) {
		var arr = lines(getP(r, path)), a = attrP(r, path);
		var rows = arr.map(function (s, i) {
			var x = parseAct(s), parts = ACTMAP[x.t] ? ACTMAP[x.t][3] : [['text', 'value', 'text']], pv = actParts(x);
			var inputs = parts.map(function (p) {
				var nm = p[0], k = p[2], val = pv[nm] == null ? '' : pv[nm];
				if (k === 'lv') { return '<label class="mb-chk mb-chk-in"><input type="checkbox" data-part="' + nm + '"' + (val ? ' checked' : '') + '> Levels</label>'; }
				if (k === 'metaop') { return '<select class="mb-f" data-part="op" aria-label="What to do">' + [['set', 'Set'], ['add', 'Add to'], ['subtract', 'Subtract from'], ['switch', 'Switch (true/false)'], ['remove', 'Remove']].map(function (o) { return '<option value="' + o[0] + '"' + (val === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; }
				if (k === 'metatype') { return '<select class="mb-f" data-part="type" aria-label="Data type">' + ['STRING', 'BOOLEAN', 'INTEGER', 'LONG', 'DOUBLE'].map(function (o) { return '<option' + (val === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>'; }
				return '<input class="mb-f' + (k === 'num' ? ' mb-n' : '') + '" data-part="' + nm + '" value="' + esc(val) + '" placeholder="' + esc(p[1]) + '" aria-label="' + esc(p[1]) + '"' + (k === 'num' ? ' inputmode="decimal"' : '') + '>';
			}).join('');
			return '<div class="mb-act" data-i="' + i + '"><div class="mb-acth"><span class="mb-num">' + (i + 1) + '</span><select class="mb-f" data-part="t" aria-label="What happens">' + actOptions(x.t) + '</select>' +
				'<button type="button" class="mb-x" data-act="mvAct" data-d="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + I.arrowUp + '</button><button type="button" class="mb-x" data-act="mvAct" data-d="1" aria-label="Move down"' + (i === arr.length - 1 ? ' disabled' : '') + '>' + I.arrowDown + '</button><button type="button" class="mb-x mb-x-dng" data-act="delAct" aria-label="Remove">' + I.trash + '</button></div>' +
				(inputs ? '<div class="mb-parts">' + inputs + '</div>' : '') +
				'<div class="mb-timing"><label>Wait <input class="mb-f mb-n" data-part="delay" value="' + esc(x.delay) + '" placeholder="0" inputmode="numeric" aria-label="Wait this many ticks first"> ticks first</label><label>Chance <input class="mb-f mb-n" data-part="chance" value="' + esc(x.chance) + '" placeholder="100" inputmode="decimal" aria-label="Chance in percent"> %</label></div></div>';
		}).join('');
		return '<div class="mb-acts"' + a + '>' + (rows || '<p class="mb-empty">' + (empty || 'Nothing happens yet.') + '</p>') + '<button type="button" class="mb-add" data-act="addAct">' + I.plus + (addLabel || 'Add an action') + '</button>' + (arr.length ? '<p class="mb-hint2">Actions run from <b>top to bottom</b>. <b>20 ticks = 1 second.</b></p>' : '') + '</div>';
	}

	/* A requirement block at a path: { requirements: {...}, deny_commands, success_commands, minimum_requirements, stop_at_success } */
	function reqBlock(r, path, o) {
		o = o || {};
		var b = getP(r, path), reqs = isObj(b) && isObj(b.requirements) ? b.requirements : {}, names = Object.keys(reqs), useMin = isObj(b) && b.minimum_requirements != null;
		var cards = names.map(function (name, i) {
			var q = reqs[name] || {}, t = String(q.type || 'has permission'), not = t.charAt(0) === '!', base = not ? t.slice(1).trim() : t, def = REQS[base];
			var p = path.concat(['requirements', name]), fields = def ? def[2] : Object.keys(q).filter(function (k) { return ['type', 'success_commands', 'deny_commands', 'optional'].indexOf(k) < 0; }).map(function (k) { return [k, k, 'text', '']; });
			var body = fields.map(function (f) {
				var fp = p.concat([f[0]]);
				if (f[2] === 'bool') { return fld(r, fp, 'bool', f[1]); }
				if (f[2] === 'lines') { return fld(r, fp, 'lines', f[1], { ph: f[3] }); }
				if (f[2] === 'metatype') { return fld(r, fp, 'select', f[1], { list: ['STRING', 'BOOLEAN', 'INTEGER', 'LONG', 'DOUBLE'], none: 'Choose…' }); }
				if (f[2] === 'objtype') { return fld(r, fp, 'select', f[1], { list: [['INT', 'A whole number'], ['DOUBLE', 'A number'], ['PLAYER', 'An online player'], ['UUID', 'A UUID']], none: 'Choose…' }); }
				return fld(r, fp, f[2] === 'num' ? 'text' : 'text', f[1], { ph: f[3] });
			}).join('');
			return '<div class="mb-req"><div class="mb-reqh"><span class="mb-num">' + (i + 1) + '</span><select class="mb-f" data-reqtype' + attrP(r, p) + ' aria-label="Type of check">' + REQ_ORDER.map(function (k) { return '<option value="' + esc(k) + '"' + (k === base ? ' selected' : '') + '>' + esc(REQS[k][0]) + '</option>'; }).join('') + (def ? '' : '<option selected value="' + esc(base) + '">' + esc(base) + '</option>') + '</select><button type="button" class="mb-x mb-x-dng" data-act="delReq"' + attrP(r, p) + ' aria-label="Remove this check">' + I.trash + '</button></div>' +
				body +
				(!def || def[1] ? '<label class="mb-chk"><input type="checkbox" data-reqnot' + attrP(r, p) + (not ? ' checked' : '') + '><span>Reverse it<small>Passes when this is <b>NOT</b> true, e.g. the player does not have the permission.</small></span></label>' : '') +
				(useMin ? fld(r, p.concat(['optional']), 'bool', 'Optional', { help: 'Counts toward “at least this many” instead of being required.' }) : '') +
				'<details class="mb-mini"><summary>Messages for this check</summary>' + '<span class="mb-label">If it passes</span>' + actList(r, p.concat(['success_commands']), 'Nothing extra happens.') + '<span class="mb-label">If it fails</span>' + actList(r, p.concat(['deny_commands']), 'Nothing extra happens.') + '</details></div>';
		}).join('');
		var out = '<div class="mb-reqs">' + (o.intro ? help(o.intro) : '') + (cards || '<p class="mb-empty">' + (o.empty || 'No checks. Everyone passes.') + '</p>') + '<button type="button" class="mb-add" data-act="addReq"' + attrP(r, path) + '>' + I.plus + 'Add a check</button>';
		if (names.length && !o.noLists) {
			out += '<span class="mb-label">If the player fails</span>' + actList(r, path.concat(['deny_commands']), 'Nothing happens. Tip: send a message so they know why.', 'Add what happens') +
				'<span class="mb-label">If the player passes</span>' + actList(r, path.concat(['success_commands']), 'Nothing extra happens.', 'Add what happens');
		}
		if (names.length > 1) {
			out += '<details class="mb-mini"><summary>Only need some of the checks?</summary>' + fld(r, path.concat(['minimum_requirements']), 'num', 'At least this many “optional” checks must pass', { min: 0, ph: 'empty = all must pass', help: 'Turn on <b>“Optional”</b> on the checks that count toward this number.' }) + fld(r, path.concat(['stop_at_success']), 'bool', 'Stop checking once enough have passed') + '</details>';
		}
		return out + '</div>';
	}

	/* =====================================================================
	   Menu settings panel
	   ===================================================================== */
	function argList() {
		var a = state.o.args;
		if (Array.isArray(a)) { return a.map(function (n) { return { name: String(n), req: null }; }); }
		if (isObj(a)) { return Object.keys(a).map(function (n) { return { name: n, req: isObj(a[n]) ? a[n] : null }; }); }
		return [];
	}
	function menuForm() {
		var o = state.o, t = invType(), cmds = Array.isArray(o.open_command) ? o.open_command.join(', ') : String(o.open_command == null ? '' : o.open_command);
		var basics = '<label class="mb-label" for="mb-m-id">File name</label><input class="mb-f" id="mb-m-id" data-mid data-change value="' + esc(state.id) + '">' + help('Saved as <b>' + esc(fileName()) + '</b>. This is also the name other menus use to open this one.') +
			fld('m', ['menu_title'], 'fmt', 'Title at the top of the menu', { id: 'mb-m-title', pv: 'mb-pv-title' }) + (nexoParts(o.menu_title) ? help('Starts with your custom GUI glyph. <b>Change the glyph under “Custom GUI texture”.</b>') : '') + '<div class="mb-pv mb-pv-title" id="mb-pv-title">' + fmt(o.menu_title, '#404040') + '</div>' +
			'<label class="mb-label" for="mb-m-type">Menu type</label><select class="mb-f" id="mb-m-type" data-mtype>' + INV.map(function (x) { return '<option value="' + x[0] + '"' + (t === x[0] ? ' selected' : '') + '>' + x[1] + (x[2] ? ' · ' + x[2] + ' slots' : '') + '</option>'; }).join('') + '</select>' +
			(state.unknownType ? help('The file used “' + esc(state.unknownType) + '”, which the editor does not know, so it shows a chest.') : '') +
			(t === 'CHEST' ? '<label class="mb-label" for="mb-m-rows">Size</label><select class="mb-f" id="mb-m-rows" data-mrows>' + [1, 2, 3, 4, 5, 6].map(function (r) { return '<option value="' + r + '"' + (dims().count === r * 9 ? ' selected' : '') + '>' + r + ' row' + (r > 1 ? 's' : '') + ' (' + r * 9 + ' slots)</option>'; }).join('') + '</select>' : help('Only <b>chests</b> can change size.'));
		var opening = '<label class="mb-label" for="mb-m-cmds">Commands that open it</label><input class="mb-f" id="mb-m-cmds" data-mcmds value="' + esc(cmds) + '" placeholder="e.g. menu, servermenu">' + help('Type them <b>without the /</b>. Separate several with <b>commas</b>. Leave empty if only other menus open this one.') +
			fld('m', ['register_command'], 'bool', 'Make it a real command', { help: 'Shows it in tab-complete and stops other plugins taking it over. <b>Needs a server restart.</b>' });
		var al = argList();
		var args = help('Arguments let players type extra words after the command, like <code>/profile Steve</code>. Use them in the menu as <code>{name}</code>. <b>The last one takes all remaining words.</b>') +
			(al.length ? al.map(function (x, i) { return '<div class="mb-argrow"><span class="mb-num">' + (i + 1) + '</span><input class="mb-f" data-argname="' + i + '" value="' + esc(x.name) + '" placeholder="name" aria-label="Argument name"><code>{' + esc(x.name) + '}</code><button type="button" class="mb-x mb-x-dng" data-act="delArg" data-i="' + i + '" aria-label="Remove argument">' + I.trash + '</button></div>' +
				'<details class="mb-mini"' + (x.req ? ' open' : '') + '><summary>Check what they type for {' + esc(x.name) + '}</summary>' + reqBlock('m', ['args', x.name], { intro: 'For example, make sure it is a real player name.', noLists: false }) + '</details>'; }).join('') : '<p class="mb-empty">No arguments.</p>') +
			'<button type="button" class="mb-add" data-act="addArg">' + I.plus + 'Add an argument</button>' +
			(al.length ? fld('m', ['args_usage_message'], 'fmt', 'Message when arguments are missing', { ph: '&cUsage: /profile <player>' }) + (o.register_command ? '' : help('Arguments work best with “Make it a real command” turned on.')) : '');
		var who = reqBlock('m', ['open_requirement'], { intro: '<b>Only players who pass these checks can open the menu.</b> Players with <code>deluxemenus.openrequirement.bypass.' + esc(state.id) + '</code> skip them.', empty: 'No checks. Anyone can open it.' });
		var events = '<span class="mb-label">When the menu opens</span>' + actList('m', ['open_commands'], 'Nothing happens.') +
			'<span class="mb-label">When the menu closes</span>' + actList('m', ['close_commands'], 'Nothing happens.') + help('Close actions only run when the menu is closed by a <b>“Close the menu”</b> action, <b>not when the player presses Esc</b>.');
		var live = fld('m', ['update_interval'], 'num', 'Refresh every (seconds)', { min: 1, ph: 'off', help: 'Items with <b>“Keep it updated”</b> turned on refresh their name and lore this often, so placeholders like balance stay current.' });
		var adv = fld('m', ['parse_placeholders_after_arguments'], 'bool', 'Read placeholders after arguments (old behaviour)', { help: 'Only for old menus that need it. Players could type placeholders into arguments.' }) +
			fld('m', ['arguments_support_placeholders'], 'bool', 'Let arguments contain placeholders', { help: '<b>Careful:</b> players could read other placeholders this way.' }) + otherKeys(o, MENU_ORDER);
		var nxp = nexoParts(o.menu_title);
		var cl = cmds.split(',').map(function (c) { return c.trim(); }).filter(Boolean), rq = countReqs(o.open_requirement), ev = lines(o.open_commands).length + lines(o.close_commands).length, gOn = !!(GUIIMG[doc().id] && (state.ui || {}).gui);
		var ti = invType() === 'CHEST' ? dims().count / 9 + ' rows' : (INV.filter(function (x) { return x[0] === invType(); })[0] || [0, 'Chest'])[1];
		return sections('menu', '', [
			acc('m-basics', 'Name, title and size', esc(clip2(o.menu_title, 26) || 'No title') + ' · ' + esc(ti), basics, 0, 'sBasics', true),
			acc('m-open', 'How players open it', cl.length ? esc(cl.map(function (c) { return '/' + c; }).join(', ')) : 'Only from other menus', opening, 0, 'sOpen', cl.length > 0),
			acc('m-args', 'Extra words after the command', al.length ? al.map(function (x) { return '{' + esc(x.name) + '}'; }).join(' ') : 'None', args, al.length, 'sArgs', al.length > 0),
			acc('m-who', 'Who can open it', rq ? rq + ' check' + (rq > 1 ? 's' : '') : 'Everyone', who, rq, 'sWho', rq > 0),
			acc('m-events', 'When it opens or closes', ev ? ev + ' action' + (ev > 1 ? 's' : '') : 'Nothing happens', events, ev, 'sEvents', ev > 0),
			acc('m-gui', 'Custom GUI texture', nxp ? 'Glyph ' + esc(nxp.glyph) + (gOn ? ' · preview on' : '') : gOn ? 'Preview on · ' + esc(GUIIMG[doc().id].name) : 'Off', guiForm(), 0, 'sGui', gOn || !!nxp),
			acc('m-live', 'Live updates', o.update_interval ? 'Every ' + esc(o.update_interval) + ' s' : 'Off', live, 0, 'sLive', !!o.update_interval),
			acc('m-notes', 'Notes at the top of the file', state.notes ? esc(clip2(String(state.notes).split('\n').filter(function (l) { return /[A-Za-z0-9]/.test(l); })[0] || 'Notes', 30)) : 'None', notesForm(), 0, 'sNotes', !!state.notes),
			acc('m-adv', 'Advanced', 'Rarely needed', adv, 0, 'gear', false)
		], 'Click the chest on the left to edit a slot, or pick a setting below.');
	}
	function notesForm() {
		return help('Written as <b># comment lines</b> at the top of the .yml file. DeluxeMenus ignores them. Use them for notes to your team, like a list of rewards.') +
			'<label class="mb-label" for="mb-notes">Notes</label><textarea class="mb-f mb-notes" id="mb-notes" data-notes rows="9" spellcheck="false" placeholder="e.g. Advent calendar 2026. Day 1: Frozenheart tag">' + esc(state.notes || '') + '</textarea>' +
			'<button type="button" class="mb-btn mb-wide" data-act="notesSum">' + I.sText + 'Make a reward summary from the items</button>' +
			help('Lists each item that runs commands when clicked, with its commands. <b>Replaces the notes above</b>, and Ctrl Z brings them back. Comments further down a file are not kept.');
	}
	/* One line per item that runs console or player commands when clicked; sounds and permission bookkeeping are left out. */
	function rewardSummary() {
		var rows = [];
		state.items.forEach(function (it) {
			var cmds = [];
			CLICK_KEYS.forEach(function (k) {
				lines(it.o[k + '_commands']).forEach(function (c) {
					var m = String(c).match(/^\s*\[(console|player)\]\s*(.+)$/i);
					if (m && !/\bplaysound\b|\bpermission (set|unset|settemp)\b/i.test(m[2])) { cmds.push(m[2].replace(/<(delay|chance)=[^>]*>/gi, '').trim()); }
				});
			});
			if (cmds.length) { rows.push(' ' + (plain(it.o.display_name) || it.key) + ': ' + cmds.join(' + ')); }
		});
		if (!rows.length) { return ''; }
		return '============ REWARD SUMMARY ============\n' + rows.join('\n') + '\n========================================';
	}
	function countReqs(b) { return isObj(b) && isObj(b.requirements) ? Object.keys(b.requirements).length : 0; }
	function otherKeys(o, known) {
		var extra = Object.keys(o).filter(function (k) { return known.indexOf(k) < 0 && ['material'].indexOf(k) < 0; });
		return extra.length ? '<span class="mb-label">Other settings kept from the file</span>' + help('The editor has no field for these, but keeps them and exports them unchanged: ' + extra.map(function (k) { return '<code>' + esc(k) + '</code>'; }).join(', ') + '.') : '';
	}

	/* =====================================================================
	   Slot panel
	   ===================================================================== */
	var ITEM_FIELDS_SHOWN = ITEM_ORDER.concat(['nbt_string', 'nbt_strings', 'nbt_int', 'nbt_ints', 'nbt_short', 'nbt_shorts', 'nbt_byte', 'nbt_bytes', 'data']);
	/* The Clicks section opens on a click type the item actually uses. Chosen again whenever the item being edited
	   changes (another slot, another version in the same slot, keyboard), so it never opens on an empty "Any click". */
	var ctabFor = null;
	function bestTab(it) {
		return CLICK_KEYS.filter(function (k) { return lines(it.o[k + '_commands']).length; })[0] ||
			CLICK_KEYS.filter(function (k) { return countReqs(it.o[k + '_requirement']); })[0] || 'click';
	}
	function itemForm(it) {
		if (ctabFor !== it) { ctab = bestTab(it); ctabFor = it; }
		var o = it.o, mat = String(o.material || ''), M = mat.toUpperCase(), layers = itemsAt(sel);
		var head = '', layersPage = '';
		if (layers.length > 1) {
			head += '<div class="mb-layersbar"><span class="mb-label">' + I.layers + ' ' + layers.length + ' items share slot ' + sel + '</span><div class="mb-layerlist">' + layers.map(function (l, i) {
				return '<button type="button" class="mb-layer' + (l === it ? ' is-on' : '') + '" data-act="layer" data-key="' + esc(l.key) + '"><span class="mb-ti">' + itemIcon(l, glowing(l)) + '</span><span><b>' + (i === 0 ? 'Shown first' : 'Then') + '</b><small>' + esc(l.key) + (l.o.priority != null && l.o.priority !== '' ? ' · priority ' + esc(l.o.priority) : '') + '</small></span></button>';
			}).join('') + '</div>';
			// On a section page the versions bar stays, without the help line, so you can switch versions in place.
			layersPage = head + '</div>';
			head += help('Players see the <b>first item whose “Who sees it” checks pass</b>. <b>Lower priority numbers come first.</b>') + '</div>';
		}
		head += '<div class="mb-card"><span class="mb-cardic">' + itemIcon(it, glowing(it)) + '</span><div class="mb-cardt"><b>' + esc((modelOf(o) && modelOf(o).name) || matLabel(mat)) + '</b><span title="' + esc(mat) + '">' + esc(shortMat(mat)) + (o.item_model ? ' · ' + esc(o.item_model) : o.model_data != null && o.model_data !== '' ? ' · model ' + esc(o.model_data) : '') + (it.s.length > 1 ? ' · in ' + it.s.length + ' slots' : '') + '</span></div>' +
			'<button type="button" class="mb-btn" data-act="pick">' + I.swap + 'Change</button><button type="button" class="mb-ib mb-ib-dng" data-act="delItem" title="Remove this item" aria-label="Remove this item">' + I.trash + '</button></div>';
		if (it.noSlot) { head += help('This item had no slot in the file, so it was put in slot 0.'); }
		var hn = hdbNum(mat);
		if (hn) {
			head += '<div class="mb-hdbbox"><label class="mb-label" for="mb-hdb">Use the head\'s Value code instead</label>' +
				'<p class="mb-hint2">' + HEAD_HELP + ' It works without the HeadDatabase plugin and shows the real head here.</p>' +
				'<div class="mb-row"><input class="mb-f" id="mb-hdb" data-hdbin placeholder="Paste the Value code (eyJ0ZXh0dXJlcy…)" spellcheck="false" autocomplete="off"><button type="button" class="mb-btn mb-pri" data-act="hdbSave">Use this head</button></div></div>';
		}

		var text = fld('i', ['display_name'], 'fmt', 'Name', { id: 'mb-i-name', pv: 'mb-pv-name', ph: '&6My item', help: 'Use a <b>single space</b> for no name, e.g. on glass fillers.' }) +
			fld('i', ['lore'], 'fmtlines', 'Description (lore), one line per line', { id: 'mb-i-lore', pv: 'mb-pv-lore', ph: '&7First line\n&7Second line' }) +
			'<div class="mb-pv" aria-label="What players see"><div id="mb-pv-name">' + fmt(o.display_name || matLabel(mat), '#ffffff') + '</div><div id="mb-pv-lore">' + loreHTML(o.lore) + '</div></div>' +
			fld('i', ['lore_append_mode'], 'select', 'If the item already has a description', { list: [['OVERRIDE', 'Replace it (default)'], ['TOP', 'Put mine above it'], ['BOTTOM', 'Put mine below it'], ['IGNORE', 'Keep the original, ignore mine']], none: 'Replace it (default)', help: 'Matters for items copied from the player, like main_hand.' });

		var clickCount = CLICK_KEYS.reduce(function (a, k) { return a + lines(o[k + '_commands']).length; }, 0);
		var cnames = { click: 'Any click', left_click: 'Left click', right_click: 'Right click', shift_left_click: 'Shift + left', shift_right_click: 'Shift + right', middle_click: 'Middle click' };
		var clicks = '<div class="mb-chips">' + CLICK_KEYS.map(function (k) { var n = lines(o[k + '_commands']).length; return '<button type="button" data-act="ctab" data-c="' + k + '" class="' + (ctab === k ? 'is-on' : '') + '">' + cnames[k] + (n ? ' · ' + n : '') + '</button>'; }).join('') + '</div>' +
			help(ctab === 'click' ? 'Runs on every kind of click.' : ctab === 'middle_click' ? 'Middle click was <b>removed in Minecraft 1.18 and newer</b>.' : 'Runs only on ' + cnames[ctab].toLowerCase() + '.') +
			actList('i', [ctab + '_commands'], 'Clicking does nothing yet.') +
			'<details class="mb-mini"' + (countReqs(o[ctab + '_requirement']) ? ' open' : '') + '><summary>Only let some players do this (' + cnames[ctab].toLowerCase() + ')</summary>' + reqBlock('i', [ctab + '_requirement'], { intro: 'The actions above <b>only run if the player passes these checks</b>.', empty: 'No checks. Everyone can click.' }) + '</details>';

		var viewCount = countReqs(o.view_requirement);
		var view = reqBlock('i', ['view_requirement'], { intro: 'The item is <b>only shown to players who pass these checks</b>. To show something else to everyone else, <b>add another item to this slot</b> below.', empty: 'No checks. Everyone sees it.', noLists: true }) +
			'<button type="button" class="mb-btn mb-wide" data-act="addLayer">' + I.layers + 'Add another item to this slot</button>' +
			fld('i', ['priority'], 'num', 'Priority', { min: 0, ph: 'none', help: 'When several items share a slot, <b>lower numbers are checked first</b> (0 is first).' });

		var look = fld('i', ['amount'], 'num', 'Stack size', { min: 1, max: 99, ph: '1' }) +
			fld('i', ['dynamic_amount'], 'text', 'Stack size from a placeholder', { ph: '%player_level%', help: 'Overrides the stack size with a number from a placeholder.' }) +
			fld('i', ['enchantment_glint_override'], 'bool', 'Shimmer (enchanted glow)', { help: '<b>Minecraft 1.20.5 and newer.</b> On older servers, add an enchantment below and hide it.' }) +
			fld('i', ['enchantments'], 'lines', 'Enchantments, one per line', { ph: 'unbreaking;1\nsharpness;5', help: 'Write them as <b>name;level</b>. Common names: ' + ENCHANTS.slice(0, 8).join(', ').toLowerCase() + '.' }) +
			'<span class="mb-label">Hide these lines from the tooltip</span>' + flagBoxes(o) +
			fld('i', ['hide_tooltip'], 'bool', 'Hide the whole tooltip', { help: '<b>Minecraft 1.20.5 and newer.</b>' }) +
			fld('i', ['rarity'], 'select', 'Rarity (default name colour)', { list: RARITY, none: 'Normal' }) +
			fld('i', ['unbreakable'], 'bool', 'Unbreakable') +
			fld('i', ['damage'], 'text', 'Damage (durability used)', { ph: 'e.g. 10 or a placeholder' });

		var special = specialFields(it, M);

		var models = fld('i', ['item_model'], 'text', 'Item model', { ph: 'minecraft:diamond or pack:my_model', help: 'Uses another model from a resource pack. <b>Minecraft 1.21.2 and newer.</b>' }) +
			fld('i', ['model_data'], 'num', 'Custom model data number', { min: 0, ph: 'e.g. 1001', help: 'For older resource packs. Replaced by the options below on <b>1.21.4 and newer</b>.' }) +
			'<span class="mb-label">Model data (1.21.4 and newer)</span>' +
			fld('i', ['model_data_component', 'strings'], 'lines', 'Strings, one per line', {}) +
			fld('i', ['model_data_component', 'floats'], 'lines', 'Numbers, one per line', {}) +
			fld('i', ['model_data_component', 'flags'], 'lines', 'Flags (true or false), one per line', {}) +
			fld('i', ['model_data_component', 'colors'], 'lines', 'Colours as R, G, B, one per line', {}) +
			modelPicForm(it) +
			fld('i', ['tooltip_style'], 'text', 'Tooltip style', { ph: 'minecraft:custom_tooltip', help: 'A custom tooltip background from a resource pack. <b>1.21.2 and newer.</b>' });

		var place = '<label class="mb-label" for="mb-i-slots">Slots</label><input class="mb-f" id="mb-i-slots" data-islots data-change value="' + esc(slotText(it.s)) + '">' + help('Show this same item in more slots, e.g. <code>0-8, 18, 26</code>.') +
			fld('i', ['update'], 'bool', 'Keep it updated', { help: 'Refreshes the name and lore using the menu\'s “Refresh every” setting.' }) +
			'<label class="mb-label" for="mb-i-key">Item id in the file</label><input class="mb-f" id="mb-i-key" data-ikey data-change value="' + esc(it.key) + '">' + help('Only used inside the file. <b>Must be unique.</b>') +
			'<label class="mb-label" for="mb-i-mat">Material code</label><input class="mb-f" id="mb-i-mat" data-imat data-change value="' + esc(mat) + '">';

		var nbt = help('Old way to add hidden data. <b>Does not work on 1.21.4 and newer.</b> Write each as <code>key:value</code>.') +
			[['nbt_strings', 'Text values'], ['nbt_ints', 'Whole numbers'], ['nbt_shorts', 'Short numbers'], ['nbt_bytes', 'Byte values']].map(function (x) { return fld('i', [x[0]], 'lines', x[1] + ', one per line', { ph: 'key:value' }); }).join('') +
			[['nbt_string', 'Single text value'], ['nbt_int', 'Single whole number']].map(function (x) { return fld('i', [x[0]], 'text', x[1], { ph: 'key:value' }); }).join('') +
			'<span class="mb-label">Old hide options</span>' + help('Replaced by the tooltip checkboxes above. Shown so old files keep working.') +
			fld('i', ['hide_enchantments'], 'bool', 'hide_enchantments') + fld('i', ['hide_attributes'], 'bool', 'hide_attributes') + fld('i', ['hide_unbreakable'], 'bool', 'hide_unbreakable') + fld('i', ['hide_effects'], 'bool', 'hide_effects') +
			otherKeys(o, ITEM_FIELDS_SHOWN);

		var loreN = lines(o.lore).length, lookBits = [];
		if (+o.amount > 1) { lookBits.push(o.amount + ' items'); }
		if (o.enchantment_glint_override || lines(o.enchantments).length) { lookBits.push('glowing'); }
		if (o.hide_tooltip) { lookBits.push('no tooltip'); }
		var hasModel = !!(o.item_model || o.model_data || o.model_data_component || o.tooltip_style);
		var list = [
			acc('i-text', 'Name and description', esc(clip2(o.display_name, 24) || 'No name yet') + (loreN ? ' · ' + loreN + ' line' + (loreN > 1 ? 's' : '') : ''), text, 0, 'sText', !!(o.display_name || loreN)),
			acc('i-clicks', 'What happens when clicked', clickCount ? clickCount + ' action' + (clickCount > 1 ? 's' : '') : 'Nothing yet', clicks, clickCount, 'sClick', clickCount > 0),
			acc('i-view', 'Who sees it', viewCount ? viewCount + ' check' + (viewCount > 1 ? 's' : '') : 'Everyone', view, viewCount, 'sView', viewCount > 0),
			acc('i-look', 'Look', lookBits.length ? esc(lookBits.join(', ')) : 'Stack size, glow, tooltip', look, 0, 'sLook', lookBits.length > 0)
		];
		if (special) { list.push(acc('i-special', 'Colours and extras', esc(matLabel(mat)), special, 0, 'sColor', !!(o.rgb || o.potion_effects || o.banner_meta || o.base_color || o.trim_material || o.light_level))); }
		list.push(acc('i-models', 'Custom models', hasModel ? 'Set' : 'For resource packs', models, 0, 'sModel', hasModel),
			acc('i-place', 'Position and id', 'Slot' + (it.s.length > 1 ? 's ' : ' ') + esc(clip2(slotText(it.s), 18)) + (o.update ? ' · updates' : ''), place, 0, 'sPlace', it.s.length > 1 || !!o.update),
			acc('i-adv', 'Advanced and old options', 'NBT, old hide options', nbt, 0, 'gear', false));
		return sections('slot', head, list, '', layersPage);
	}
	function modelPicForm(it) {
		var o = it.o, k = modelKey(o.material, o.model_data, o.item_model), m = modelOf(o);
		if (!k) { return '<span class="mb-label">Preview picture</span>' + help('Set a <b>model data number</b> or an <b>item model</b> above, then you can add a 16 × 16 picture so the preview shows your custom item.'); }
		return '<span class="mb-label">Preview picture</span><div class="mb-cmpng"><span class="mb-cmprev">' + itemIcon(it) + '</span><label class="mb-btn">' + I.up + (m && m.png ? 'Replace picture' : 'Add a 16 × 16 PNG') + '<input type="file" accept="image/png" data-mpng hidden></label>' +
			(m && m.png ? '<button type="button" class="mb-btn mb-dng" data-act="mpngDel">Remove</button>' : '') + '</div>' +
			help('Only for this preview. It is saved with your <b>custom model items</b>, so every slot using ' + esc(o.item_model ? o.item_model : o.material + ' with model data ' + o.model_data) + ' shows it.');
	}
	function saveModelPic(it, png) {
		var o = it.o, m = modelOf(o);
		if (!m) { m = { id: 'cm' + Date.now().toString(36), name: plain(o.display_name) || it.key, mat: String(o.material || 'PAPER').toUpperCase(), md: o.item_model ? '' : String(o.model_data), im: o.item_model ? String(o.item_model) : '' }; MODELS.unshift(m); }
		m.png = png;
		saveModels();
		renderAll();
	}
	function flagBoxes(o) {
		var cur0 = lines(o.item_flags).map(function (x) { return x.toUpperCase(); });
		var extra = cur0.filter(function (f) { return !ITEM_FLAGS.some(function (x) { return x[0] === f; }); });
		return '<div class="mb-flags">' + ITEM_FLAGS.map(function (f) { return '<label class="mb-chk mb-chk-in"><input type="checkbox" data-flag="' + f[0] + '"' + (cur0.indexOf(f[0]) >= 0 ? ' checked' : '') + '> ' + f[1] + '</label>'; }).join('') + '</div>' +
			(extra.length ? help('Also kept: ' + extra.map(esc).join(', ')) : '');
	}
	function specialFields(it, M) {
		var o = it.o, out = '';
		var isLeather = /^LEATHER_/.test(M), isPotion = /POTION$|^TIPPED_ARROW$/.test(M), isStar = M === 'FIREWORK_STAR', isBanner = /_BANNER$/.test(M), isShield = M === 'SHIELD', isArmor = /_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(M), isLight = M === 'LIGHT';
		if (isLeather || isPotion || isStar || o.rgb) { out += fld('i', ['rgb'], 'color', isLeather ? 'Leather colour' : isPotion ? 'Potion colour' : 'Colour', { help: isPotion ? 'Potions and tipped arrows also need an <b>effect below</b> for the colour to show.' : '' }); }
		if (isPotion || o.potion_effects) { out += fld('i', ['potion_effects'], 'lines', 'Potion effects, one per line', { ph: 'SPEED;600;1', help: 'Write as <b>EFFECT;duration in ticks;level from 0</b>. Effects: ' + POTIONS.slice(0, 10).join(', ') + '…' }); }
		if (isBanner || o.banner_meta) { out += fld('i', ['banner_meta'], 'lines', 'Banner patterns, one per line', { ph: 'RED;BASE\nWHITE;CREEPER', help: 'Write as <b>COLOUR;PATTERN</b>, bottom layer first. Patterns include ' + PATTERNS.slice(0, 8).join(', ') + '…' }); }
		if (isShield || isBanner || o.base_color) { out += fld('i', ['base_color'], 'select', isShield ? 'Shield colour' : 'Base colour (1.12 and older banners)', { list: DYES, none: 'None' }); }
		if (isArmor || o.trim_material || o.trim_pattern) { out += '<div class="mb-two">' + fld('i', ['trim_material'], 'select', 'Trim material', { list: TRIM_MATS, none: 'None' }) + fld('i', ['trim_pattern'], 'select', 'Trim pattern', { list: TRIM_PATS, none: 'None' }) + '</div>' + help('<b>Set both</b> for the trim to show.'); }
		if (isLight || o.light_level) { out += fld('i', ['light_level'], 'num', 'Light level', { min: 1, max: 15, ph: '1-15' }); }
		return out;
	}
	function renderInsp() {
		var it = curItem(), slotTab = $('[data-slottab]'), top = insp.scrollTop;
		slotTab.textContent = sel == null ? 'Slot' : 'Slot ' + sel;
		slotTab.disabled = sel == null;
		slotTab.title = sel == null ? 'Click a slot in the chest first' : '';
		$$('.mb-tabs [data-panel]').forEach(function (b) { var on = b.getAttribute('data-panel') === (sel == null ? 'menu' : panel); b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
		if (sel == null || panel === 'menu') { insp.innerHTML = menuForm(); }
		else if (!it) {
			insp.innerHTML = '<div class="mb-blank"><div class="mb-blankic">' + I.plus + '</div><h3>Slot ' + sel + ' is empty</h3><p class="mb-hint2">Choose the item players will see here.</p><button type="button" class="mb-btn mb-pri mb-big" data-act="pick">' + I.search + 'Choose an item</button>' +
				(clip ? '<button type="button" class="mb-btn" data-act="paste">' + I.copy + 'Paste ' + esc(matLabel(clip.o.material)) + '</button>' : '') +
				(recent.length ? '<span class="mb-label">Recently used</span><div class="mb-recent">' + recent.slice(0, 12).map(function (m) { return '<button type="button" class="mb-tile mb-tile-s" data-act="quick" data-m="' + esc(m) + '" title="' + esc(matLabel(m)) + '" aria-label="' + esc(matLabel(m)) + '">' + icon(m) + '</button>'; }).join('') + '</div>' : '') +
				'<button type="button" class="mb-btn mb-ghost" data-act="tomenu">Back to menu settings</button></div>';
		}
		else { insp.innerHTML = itemForm(it); }
		insp.scrollTop = top;
		fitSide();
	}
	/* No scrolling inside the sidebar (1.19.12): the sidebar is as tall as its content and only the page scrolls.
	   Text boxes grow with their text. A sidebar shorter than the window stays in view (sticky); a taller one
	   scrolls with the page until its bottom shows, then stays there, so every part of it can be reached. */
	var side = root.querySelector('.mb-side');
	function growBox(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }
	function stickPx() { return parseFloat(getComputedStyle(side).getPropertyValue('--mb-stickpx')) || 88; }
	function fitSide() {
		Array.prototype.forEach.call(insp.querySelectorAll('textarea.mb-f'), growBox);
		if (getComputedStyle(side).position !== 'sticky') { side.style.top = ''; return; }
		side.style.top = Math.min(stickPx(), window.innerHeight - side.offsetHeight - 16) + 'px';
	}
	// When a new section opens, make sure its top is in view.
	function showSideTop() {
		var r = side.getBoundingClientRect();
		if (r.top < stickPx() - 1) { window.scrollBy(0, r.top - stickPx()); }
	}
	window.addEventListener('resize', fitSide);
	function renderAll() { renderGrid(); renderInsp(); renderYaml(); }

	/* =====================================================================
	   Item picker
	   ===================================================================== */
	var picker = $('[data-picker]'), pcat = 'all', pickMode = 'set';
	/* HeadDB (1.19.2): the site passes on headdb.org's head list (see inc/menu-builder.php). */
	var HEADS_URL = root.getAttribute('data-heads') || '', HDB = null, headsState = '', hcat = 'all';
	var HCATS = [['all', 'All'], ['blocks', 'Blocks'], ['food', 'Food'], ['characters', 'Characters'], ['letters', 'Letters'], ['flags', 'Flags'], ['electronics', 'Electronics'], ['halloween', 'Halloween'], ['christmas', 'Christmas'], ['youtubers', 'YouTubers'], ['other', 'Other']];
	function loadHeads() {
		if (HDB || headsState === 'loading' || !HEADS_URL) { return; }
		headsState = 'loading';
		fetch(HEADS_URL).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (l) {
			HDB = Array.isArray(l) ? l.filter(function (h) { return Array.isArray(h) && /^[0-9a-f]{20,}$/.test(h[2]); }) : [];
			headsState = HDB.length ? 'ok' : 'empty';
			if (picker.open && pcat === 'heads') { renderPicker(); }
		}).catch(function () { headsState = 'error'; if (picker.open && pcat === 'heads') { renderPicker(); } });
	}
	function renderHeads() {
		var q = $('[data-pq]').value.trim().toLowerCase(), out = '<div class="mb-cmform mb-hpaste"><label class="mb-label" for="mb-hp">Paste a head</label><p class="mb-hint2">' + HEAD_HELP + '</p><div class="mb-row"><input class="mb-f" id="mb-hp" data-hpaste placeholder="Paste the Value code (eyJ0ZXh0dXJlcy…)" spellcheck="false" autocomplete="off"><button type="button" class="mb-btn mb-pri" data-hpastego>Use this head</button></div></div>';
		var vanilla = HEADS_SET.filter(function (m) { return !q || m.toLowerCase().indexOf(q.replace(/\s+/g, '_')) >= 0; });
		if (vanilla.length) { out += '<span class="mb-label mb-plabel">Minecraft heads</span>' + vanilla.map(function (m) { return '<button type="button" class="mb-tile" data-m="' + m + '" title="' + m + '"><span class="mb-ti">' + icon(m) + '</span><span class="mb-tl">' + esc(matLabel(m)) + '</span></button>'; }).join(''); }
		out += '<span class="mb-label mb-plabel">HeadDB heads <small>from headdb.org · work without the HeadDatabase plugin</small></span>';
		if (!HEADS_URL) { out += '<p class="mb-empty">The head list is only available on the website.</p>'; }
		else if (!HDB) { loadHeads(); out += '<p class="mb-empty">' + (headsState === 'error' ? 'Could not load the head list. Try again later.' : 'Loading heads…') + '</p>'; }
		else {
			out += '<div class="mb-hcats">' + HCATS.filter(function (c) { return c[0] === 'all' || HDB.some(function (h) { return h[1] === c[0]; }); }).map(function (c) { return '<button type="button" data-hcat="' + c[0] + '" class="' + (hcat === c[0] ? 'is-on' : '') + '">' + c[1] + '</button>'; }).join('') + '</div>';
			var l = HDB.filter(function (h) { return (hcat === 'all' || h[1] === hcat) && (!q || h[0].toLowerCase().indexOf(q) >= 0); }), shown = l.slice(0, 300);
			out += shown.map(function (h) { return '<button type="button" class="mb-tile" data-head="' + h[2] + '" title="' + esc(h[0]) + '"><span class="mb-ti">' + headHTML(h[2]) + '</span><span class="mb-tl">' + esc(h[0]) + '</span></button>'; }).join('') +
				(!l.length ? '<p class="mb-empty">No heads match “' + esc(q) + '”.</p>' : '') +
				(l.length > shown.length ? '<p class="mb-empty">' + (l.length - shown.length) + ' more. Search to narrow it down.</p>' : '');
		}
		out += '<p class="mb-empty mb-credit">Head pictures by <a href="https://mc-heads.net" target="_blank" rel="noopener">MCHeads</a>. Heads from <a href="https://headdb.org" target="_blank" rel="noopener">HeadDB</a>. For HeadDatabase plugin ids, use “Heads &amp; plugins”.</p>';
		$('[data-pgrid]').innerHTML = out;
	}
	var cmPng = '';
	function renderModels() {
		var q = $('[data-pq]').value.trim().toLowerCase();
		var l = MODELS.filter(function (x) { return !q || (x.name + ' ' + x.mat + ' ' + x.md + ' ' + x.im).toLowerCase().indexOf(q) >= 0; });
		$('[data-pgrid]').innerHTML = '<div class="mb-cmform">' +
			'<span class="mb-label">Add a custom model item</span>' +
			'<p class="mb-hint2">Saved in this browser and <b>shared by all your menus</b>, so you only add each item once.</p>' +
			'<div class="mb-cmgrid">' +
				'<div><label class="mb-label" for="mb-cm-name">Name (only for you)</label><input class="mb-f" id="mb-cm-name" data-cm="name" placeholder="e.g. Shop coin"></div>' +
				'<div><label class="mb-label" for="mb-cm-mat">Base item</label><input class="mb-f" id="mb-cm-mat" data-cm="mat" value="PAPER" spellcheck="false"></div>' +
				'<div><label class="mb-label" for="mb-cm-md">Model data number</label><input class="mb-f" id="mb-cm-md" data-cm="md" inputmode="numeric" placeholder="e.g. 1001"></div>' +
				'<div><label class="mb-label" for="mb-cm-im">or item model (1.21.2+)</label><input class="mb-f" id="mb-cm-im" data-cm="im" placeholder="e.g. pack:coin" spellcheck="false"></div>' +
			'</div>' +
			'<div class="mb-cmpng"><span class="mb-cmprev" data-cmprev>' + (cmPng ? pngIcon(cmPng) : icon('PAPER')) + '</span><label class="mb-btn">' + I.up + 'Preview picture (16 × 16 PNG)<input type="file" accept="image/png" data-cmfile hidden></label><span class="mb-hint2">Optional. Without one, the base item shows.</span></div>' +
			'<button type="button" class="mb-btn mb-pri" data-cmadd>' + I.plus + 'Save and place it</button>' +
		'</div>' +
		(l.length ? '<span class="mb-label mb-plabel">Your custom model items</span>' + l.map(function (x) {
			return '<div class="mb-cmtile"><button type="button" class="mb-tile mb-cmpick" data-cmpick="' + esc(x.id) + '" title="' + esc(x.mat + (x.im ? ' · ' + x.im : ' · model data ' + x.md)) + '"><span class="mb-ti">' + (x.png ? pngIcon(x.png) : icon(x.mat)) + '</span><span class="mb-tl">' + esc(x.name || x.im || x.md) + '</span><small>' + esc(x.im || 'data ' + x.md) + '</small></button><button type="button" class="mb-cmdel" data-cmdel="' + esc(x.id) + '" aria-label="Delete ' + esc(x.name || 'item') + '">' + I.x + '</button></div>';
		}).join('') : (MODELS.length ? '<p class="mb-empty">No saved items match “' + esc(q) + '”.</p>' : ''));
	}
	function readPng(file, done) {
		var fr = new FileReader();
		fr.onload = function () {
			var img = new Image();
			img.onload = function () { if (img.width > 64 || img.height > 64) { toast('That picture is ' + img.width + ' × ' + img.height + '. Use a small one, ideally 16 × 16.'); return; } done(fr.result, img.width === 16 && img.height === 16); };
			img.onerror = function () { toast('That file is not a picture this browser can open.'); };
			img.src = fr.result;
		};
		fr.readAsDataURL(file);
	}
	function placeModel(x) {
		var extra = { model_data: x.im ? undefined : +x.md, item_model: x.im || undefined };
		picker.close();
		if (pickMode === 'layer') { addLayer(x.mat, extra); } else { setMaterial(sel, x.mat, extra); }
	}
	function renderPicker() {
		var q = $('[data-pq]').value.trim().toUpperCase().replace(/\s+/g, '_');
		$('[data-pcats]').innerHTML = CATS.map(function (c) { return '<button type="button" data-pcat="' + c[0] + '" class="' + (pcat === c[0] ? 'is-on' : '') + '">' + c[1] + '</button>'; }).join('');
		if (pcat === 'heads') { renderHeads(); return; }
		if (pcat === 'models') { renderModels(); return; }
		if (pcat === 'special') {
			$('[data-pgrid]').innerHTML = '<div class="mb-special">' + SPECIAL.map(function (x, i) {
				return '<div class="mb-spec"><label class="mb-label" for="mb-sp-' + i + '">' + x[1] + '</label><div class="mb-row"><span class="mb-pre">' + x[0] + '</span><input class="mb-f" id="mb-sp-' + i + '" data-specin="' + i + '" placeholder="' + esc(x[2]) + '"' + (x[3] ? ' value="' + esc(x[3].slice(x[0].length)) + '"' : '') + '><button type="button" class="mb-btn" data-specgo="' + i + '">Use</button></div></div>';
			}).join('') + '<span class="mb-label">Special items</span><div class="mb-fixed">' + SPECIAL_FIXED.map(function (x) { return '<button type="button" class="mb-btn" data-m="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div></div>';
			return;
		}
		var l = pcat === 'recent' ? recent.slice() : pcat === 'all' ? MATS : MATS.filter(function (m) { return catOf(m) === pcat; });
		if (q) { l = l.filter(function (m) { return m.indexOf(q) >= 0; }); }
		var shown = l.slice(0, 400);
		$('[data-pgrid]').innerHTML = (q && MATS.indexOf(q) < 0 ? '<button type="button" class="mb-custom" data-m="' + esc(q) + '">' + I.plus + 'Use “' + esc(q) + '” as the material</button>' : '') +
			shown.map(function (m) { return '<button type="button" class="mb-tile" data-m="' + esc(m) + '" title="' + esc(m) + '"><span class="mb-ti">' + icon(m) + '</span><span class="mb-tl">' + esc(matLabel(m)) + '</span></button>'; }).join('') +
			(!shown.length && !q ? '<p class="mb-empty">Nothing here yet.</p>' : '') +
			(l.length > shown.length ? '<p class="mb-empty">' + (l.length - shown.length) + ' more. Search to narrow it down.</p>' : '');
	}
	function openPicker(mode) { if (sel == null) { toast('Click a slot first'); return; } pickMode = mode || 'set'; $('[data-pq]').value = ''; if (pcat === 'special' && mode !== 'special') { pcat = 'all'; } renderPicker(); picker.showModal(); $('[data-pq]').focus(); }
	function pick(m) {
		picker.close();
		if (pickMode === 'layer') { addLayer(m); return; }
		setMaterial(sel, m);
	}
	$('[data-pq]').addEventListener('input', function () { if (pcat === 'special') { pcat = 'all'; } renderPicker(); });
	$('[data-pgrid]').addEventListener('change', function (e) {
		if (!e.target.hasAttribute('data-cmfile')) { return; }
		var f = e.target.files[0];
		e.target.value = '';
		if (f) { readPng(f, function (url, exact) { cmPng = url; var pv = $('[data-cmprev]'); if (pv) { pv.innerHTML = pngIcon(url); } if (!exact) { toast('Added. It will be scaled to fit; 16 × 16 looks sharpest.'); } }); }
	});
	$('[data-pgrid]').addEventListener('click', function (e) {
		var del = e.target.closest('[data-cmdel]');
		if (del) {
			var id = del.getAttribute('data-cmdel'), x = MODELS.filter(function (m) { return m.id === id; })[0];
			confirmBox('Delete “' + (x && (x.name || x.im || x.md)) + '”?', 'It is removed from your saved items. Menus that already use it keep their model data.', function () { MODELS = MODELS.filter(function (m) { return m.id !== id; }); saveModels(); renderPicker(); renderAll(); });
			return;
		}
		var pk = e.target.closest('[data-cmpick]');
		if (pk) { var px = MODELS.filter(function (m) { return m.id === pk.getAttribute('data-cmpick'); })[0]; if (px) { placeModel(px); } return; }
		if (!e.target.closest('[data-cmadd]')) { return; }
		var v = function (k) { return ($('[data-cm="' + k + '"]').value || '').trim(); };
		var mat = (v('mat') || 'PAPER').toUpperCase().replace(/\s+/g, '_'), md = v('md'), im = v('im');
		if (md && !/^\d+$/.test(md)) { toast('The model data number must be a whole number.'); $('[data-cm="md"]').focus(); return; }
		if (!md && !im) { toast('Type a model data number or an item model.'); $('[data-cm="md"]').focus(); return; }
		var k = modelKey(mat, md, im), old = MODELS.filter(function (m) { return modelKey(m.mat, m.md, m.im) === k; })[0];
		var x = old || { id: 'cm' + Date.now().toString(36) };
		x.name = v('name') || x.name || ''; x.mat = mat; x.md = im ? '' : md; x.im = im; if (cmPng) { x.png = cmPng; } else if (!old) { x.png = ''; }
		if (!old) { MODELS.unshift(x); }
		saveModels();
		cmPng = '';
		placeModel(x);
		toast(old ? 'Updated your saved item and placed it.' : 'Saved to your custom model items and placed it.');
	});
	$('[data-pgrid]').addEventListener('click', function (e) {
		var c = e.target.closest('[data-hcat]');
		if (c) { hcat = c.getAttribute('data-hcat'); renderPicker(); return; }
		var h = e.target.closest('[data-head]');
		if (h) { pick('basehead-' + headValue(h.getAttribute('data-head'))); return; }
		if (e.target.closest('[data-hpastego]')) {
			var pm = headMat($('[data-hpaste]').value);
			if (!pm) { toast('That does not look like a head Value code. Copy the long code under “Value” on the head\'s page.'); $('[data-hpaste]').focus(); return; }
			pick(pm);
		}
	});
	$('[data-pq]').addEventListener('keydown', function (e) {
		if (e.key === 'Enter') { e.preventDefault(); var f = $('[data-pgrid] [data-m]'); if (f) { pick(f.getAttribute('data-m')); } }
		if (e.key === 'ArrowDown') { e.preventDefault(); var t = $('[data-pgrid] .mb-tile'); if (t) { t.focus(); } }
	});
	$('[data-pcats]').addEventListener('click', function (e) { var b = e.target.closest('[data-pcat]'); if (b) { pcat = b.getAttribute('data-pcat'); renderPicker(); } });
	$('[data-pgrid]').addEventListener('click', function (e) {
		var b = e.target.closest('[data-m]');
		if (b) { pick(b.getAttribute('data-m')); return; }
		var g = e.target.closest('[data-specgo]');
		if (g) {
			var i = +g.getAttribute('data-specgo'), x = SPECIAL[i], v = $('[data-specin="' + i + '"]').value.trim();
			if (!v) { $('[data-specin="' + i + '"]').focus(); return; }
			pick(x[0] + (x[0] === 'basehead-' ? v.replace(/\s+/g, '') : v));
		}
	});
	$('[data-pgrid]').addEventListener('keydown', function (e) {
		if (e.target.hasAttribute('data-hpaste') && e.key === 'Enter') { e.preventDefault(); $('[data-hpastego]').click(); return; }
		var sp = e.target.closest('[data-specin]');
		if (sp && e.key === 'Enter') { e.preventDefault(); $('[data-specgo="' + sp.getAttribute('data-specin') + '"]').click(); return; }
		var t = e.target.closest('.mb-tile');
		if (!t) { return; }
		var tiles = $$('[data-pgrid] .mb-tile'), i = tiles.indexOf(t), cols = Math.max(1, Math.round($('[data-pgrid]').clientWidth / t.offsetWidth));
		var mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
		if (mv) { e.preventDefault(); var n = tiles[i + mv]; if (n) { n.focus(); } else if (mv < 0) { $('[data-pq]').focus(); } }
	});

	/* =====================================================================
	   Edits
	   ===================================================================== */
	function keyFor(m) { return String(m).toLowerCase().replace(/^([a-z]+)-.*/, '$1').replace(/[^a-z0-9_]/g, '_'); }
	function applyExtra(o, extra) { if (extra) { Object.keys(extra).forEach(function (k) { if (extra[k] === undefined) { delete o[k]; } else { o[k] = extra[k]; } }); } }
	function setMaterial(n, m, extra) {
		var it = curItem();
		if (it && it.s.length > 1 && it.o.material !== m) {
			var c = clone(it);
			it.s = it.s.filter(function (s) { return s !== n; });
			c.s = [n];
			c.key = uniqueKey(keyFor(m));
			c.o.material = m;
			applyExtra(c.o, extra);
			state.items.push(c);
			selKey = c.key;
		} else if (it) {
			it.o.material = m;
			applyExtra(it.o, extra);
		} else {
			var ni = mk(uniqueKey(keyFor(m)), m, n);
			applyExtra(ni.o, extra);
			state.items.push(ni);
			selKey = ni.key;
		}
		addRecent(m);
		sel = n;
		panel = 'slot';
		checkpoint();
		renderAll();
	}
	function addLayer(m, extra) {
		var l = itemsAt(sel), maxP = 0;
		l.forEach(function (x, i) { if (x.o.priority == null || x.o.priority === '') { x.o.priority = i; } maxP = Math.max(maxP, +x.o.priority); });
		var ni = mk(uniqueKey(keyFor(m)), m, sel, { priority: maxP + 1 });
		applyExtra(ni.o, extra);
		state.items.push(ni);
		selKey = ni.key;
		addRecent(m);
		page.slot = 'i-view';
		checkpoint();
		renderAll();
		toast('Added. Give the first item a “Who sees it” check so some players see this one instead.');
	}
	function clearSlot(n, onlyCur) {
		var list = onlyCur ? [curItem()] : itemsAt(n);
		list.forEach(function (it) { if (it) { it.s = it.s.filter(function (s) { return s !== n; }); } });
		dropEmpty();
		selKey = null;
		checkpoint();
		renderAll();
	}
	function moveSlot(from, to, copy) {
		if (from === to) { return; }
		var src = itemsAt(from), dst = itemsAt(to);
		if (!src.length) { return; }
		if (copy) { takeSlot(to); src.forEach(function (it) { var c = clone(it); c.s = [to]; c.key = uniqueKey(it.key); state.items.push(c); }); }
		else {
			src.forEach(function (it) { it.s = it.s.map(function (s) { return s === from ? -1 : s; }); });
			dst.forEach(function (it) { it.s = it.s.map(function (s) { return s === to ? from : s; }); });
			src.forEach(function (it) { it.s = uniq(it.s.map(function (s) { return s === -1 ? to : s; })); });
		}
		sel = to;
		selKey = null;
		panel = 'slot';
		checkpoint();
		renderAll();
	}
	function setRows(r) { if (invType() !== 'CHEST') { return; } r = Math.min(6, Math.max(1, r)); if (r * 9 === dims().count) { return; } state.o.size = r * 9; trimSlots(); checkpoint(); renderAll(); }

	/* Generic field input */
	function fieldValue(el) {
		var kind = el.getAttribute('data-kind');
		if (kind === 'bool') { return el.checked ? true : undefined; }
		if (kind === 'num') { return el.value === '' ? undefined : (isNaN(el.value) ? el.value : Number(el.value)); }
		if (kind === 'lines') { var l = el.value.split('\n'); while (l.length && l[l.length - 1] === '') { l.pop(); } return l.length ? l : undefined; }
		var v = el.value;
		if (v !== '' && /^-?\d+(\.\d+)?$/.test(v) && el.tagName !== 'SELECT' && !/(display_name|menu_title|lore|args_usage_message|permission|material|input|output|value|key)$/.test(el.getAttribute('data-p'))) { return Number(v); }
		return v === '' ? undefined : v;
	}
	function updatePreview(el) {
		var pv = el.getAttribute('data-pv');
		if (!pv) { return; }
		var t = document.getElementById(pv);
		if (!t) { return; }
		if (pv === 'mb-pv-lore') { t.innerHTML = loreHTML(el.value.split('\n')); }
		else if (pv === 'mb-pv-name') { var it = curItem(); t.innerHTML = fmt(el.value || (it ? matLabel(it.o.material) : ''), '#ffffff'); }
		else { t.innerHTML = fmt(el.value, '#404040'); }
	}
	function writeAct(row) {
		var box = row.closest('.mb-acts'), pr = readP(box), arr = lines(getP(pr.r, pr.p)), i = +row.getAttribute('data-i');
		var t = row.querySelector('[data-part="t"]').value, parts = {};
		Array.prototype.forEach.call(row.querySelectorAll('[data-part]'), function (x) { parts[x.getAttribute('data-part')] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
		arr[i] = actStr({ t: t, v: joinParts(t, parts), delay: parts.delay, chance: parts.chance });
		setP(pr.r, pr.p, arr);
	}

	insp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.hasAttribute('data-hdbin')) { e.preventDefault(); var hb = insp.querySelector('[data-act="hdbSave"]'); if (hb) { hb.click(); } } });
	insp.addEventListener('input', function (e) {
		if (e.target.matches('textarea.mb-f')) { var h0 = side.offsetHeight; growBox(e.target); if (side.offsetHeight !== h0) { fitSide(); } }
		var el = e.target;
		if (el.hasAttribute('data-notes')) { state.notes = el.value; renderYaml(); queueCp(); return; }
		if (el.hasAttribute('data-nexo')) {
			// Keep a file's own shift glyph and any text after the picture; otherwise use the standard shift.
			var np0 = nexoParts(state.o.menu_title), gv = el.value;
			state.o.menu_title = nexoId(gv) ? nexoTitle(gv, np0 ? np0.shift : NEXO_SHIFT, np0 ? np0.rest : '', np0 ? np0.pre : null) : (np0 ? np0.rest : state.o.menu_title);
			var code = insp.querySelector('[data-nxcode]');
			if (code) { code.textContent = state.o.menu_title || ''; }
			renderGrid();
			renderYaml();
			queueCp();
			return;
		}
		if (el.hasAttribute('data-guinum')) { S[el.getAttribute('data-guinum')] = parseInt(el.value, 10) || 0; saveS(); renderGrid(); return; }
		var row = el.closest('.mb-act');
		if (row && el.getAttribute('data-part') !== 't') { writeAct(row); afterSoft(el); return; }
		if (el.hasAttribute('data-change') || el.hasAttribute('data-re') || el.hasAttribute('data-reqtype')) { return; }
		if (el.hasAttribute('data-argname')) { renameArg(+el.getAttribute('data-argname'), el.value, false); afterSoft(el); return; }
		if (el.hasAttribute('data-mcmds')) {
			var c = el.value.split(',').map(function (x) { return x.trim().replace(/^\//, ''); }).filter(Boolean);
			state.o.open_command = c.length === 0 ? [] : c.length === 1 ? c[0] : c;
			afterSoft(el);
			return;
		}
		if (el.hasAttribute('data-rgbpick')) { var tgt = document.getElementById(el.getAttribute('data-rgbpick')); tgt.value = hexRgb(el.value); tgt.dispatchEvent(new Event('input', { bubbles: true })); return; }
		if (el.hasAttribute('data-flag')) { return; }
		if (el.hasAttribute('data-reqnot')) { return; }
		if (el.hasAttribute('data-p')) {
			var pr = readP(el);
			setP(pr.r, pr.p, fieldValue(el));
			updatePreview(el);
			if (el.getAttribute('data-kind') === 'bool') { checkpoint(); renderGrid(); renderYaml(); return; }
			afterSoft(el);
		}
	});
	function afterSoft() { renderGrid(); renderYaml(); queueCp(); }
	insp.addEventListener('change', function (e) {
		var el = e.target, it = curItem();
		if (el.hasAttribute('data-mpng')) { var mf = el.files[0], mit = curItem(); el.value = ''; if (mf && mit) { readPng(mf, function (url) { saveModelPic(mit, url); toast('Picture added. Every slot using this model shows it.'); }); } return; }
		if (el.hasAttribute('data-guifile')) { var gf = el.files[0]; el.value = ''; if (gf) { readGui(gf); } return; }
		if (el.hasAttribute('data-gui')) { state.ui = Object.assign({}, state.ui || {}); state.ui[el.getAttribute('data-gui')] = el.checked; checkpoint(); renderGrid(); return; }
		if (el.hasAttribute('data-guinum')) { renderInsp(); return; }
		var row = el.closest('.mb-act');
		if (row && el.getAttribute('data-part') === 't') { writeAct(row); checkpoint(); renderInsp(); renderYaml(); return; }
		if (el.hasAttribute('data-argname')) { renameArg(+el.getAttribute('data-argname'), el.value, true); return; }
		if (el.hasAttribute('data-reqtype')) {
			var pr = readP(el), q = getP(pr.r, pr.p) || {}, not = String(q.type || '').charAt(0) === '!';
			var keep = { type: (not && REQS[el.value] && REQS[el.value][1] ? '!' : '') + el.value };
			if (q.success_commands) { keep.success_commands = q.success_commands; }
			if (q.deny_commands) { keep.deny_commands = q.deny_commands; }
			if (q.optional) { keep.optional = q.optional; }
			setP(pr.r, pr.p, keep);
			checkpoint(); renderInsp(); renderYaml();
			return;
		}
		if (el.hasAttribute('data-reqnot')) {
			var p2 = readP(el), q2 = getP(p2.r, p2.p) || {}, base = String(q2.type || 'has permission').replace(/^!\s*/, '');
			q2.type = (el.checked ? '!' : '') + base;
			checkpoint(); renderYaml();
			return;
		}
		if (el.hasAttribute('data-flag') && it) {
			var flags = lines(it.o.item_flags).map(function (x) { return x.toUpperCase(); }), f = el.getAttribute('data-flag');
			flags = flags.filter(function (x) { return x !== f; });
			if (el.checked) { flags.push(f); }
			if (flags.length) { it.o.item_flags = flags; } else { delete it.o.item_flags; }
			checkpoint(); renderYaml();
			return;
		}
		if (el.hasAttribute('data-mid')) { state.id = String(el.value).trim().replace(/\.ya?ml$/i, '').replace(/[^A-Za-z0-9_\-]/g, '_') || 'menu'; checkpoint(); renderAll(); return; }
		if (el.hasAttribute('data-mtype')) { if (el.value === 'CHEST') { delete state.o.inventory_type; if (!state.o.size) { state.o.size = 27; } } else { state.o.inventory_type = el.value; } delete state.unknownType; trimSlots(); checkpoint(); renderAll(); return; }
		if (el.hasAttribute('data-mrows')) { setRows(+el.value); return; }
		if (el.hasAttribute('data-islots') && it) {
			var count = dims().count, sl = parseSlots(el.value).filter(function (n) { return n < count; });
			if (!sl.length) { sl = [sel]; }
			it.s = sl;
			delete it.noSlot;
			if (sl.indexOf(sel) < 0) { sel = sl[0]; }
			checkpoint(); renderAll();
			return;
		}
		if (el.hasAttribute('data-ikey') && it) { it.key = uniqueKey(el.value, it); selKey = it.key; checkpoint(); renderAll(); return; }
		if (el.hasAttribute('data-imat') && it) { var m = el.value.trim().replace(/\s+/g, '_') || 'STONE'; if (!/-/.test(m)) { m = m.toUpperCase(); } it.o.material = m; addRecent(m); checkpoint(); renderAll(); return; }
		if (el.hasAttribute('data-p') && (el.hasAttribute('data-change') || el.tagName === 'SELECT')) {
			var p3 = readP(el);
			setP(p3.r, p3.p, fieldValue(el));
			checkpoint(); renderAll();
			return;
		}
		if (el.hasAttribute('data-p') || row) { checkpoint(); }
	});
	function renameArg(i, name, final) {
		name = String(name).trim().replace(/[^A-Za-z0-9_\-]/g, '');
		var al = argList();
		if (!al[i]) { return; }
		if (!name) { if (final) { renderInsp(); } return; }
		if (al.some(function (x, j) { return j !== i && x.name === name; })) { if (final) { toast('Each argument needs a different name'); renderInsp(); } return; }
		al[i].name = name;
		writeArgs(al);
		if (final) { checkpoint(); renderInsp(); }
	}
	function writeArgs(al) {
		if (!al.length) { delete state.o.args; delete state.o.args_usage_message; return; }
		if (al.some(function (x) { return x.req && countReqs(x.req); })) { var o = {}; al.forEach(function (x) { o[x.name] = x.req && countReqs(x.req) ? x.req : {}; }); state.o.args = o; }
		else { state.o.args = al.map(function (x) { return x.name; }); }
	}
	insp.addEventListener('click', function (e) {
		var b = e.target.closest('[data-sec]');
		if (!b) { return; }
		var kind = sel == null || panel === 'menu' ? 'menu' : 'slot', prev = page[kind], to = b.getAttribute('data-sec') || null;
		page[kind] = to;
		renderInsp();
		insp.scrollTop = 0;
		showSideTop();
		// Keep keyboard users in place: on a section, focus Back; back on the list, focus the section just left.
		var f = to ? insp.querySelector('.mb-backbtn') : insp.querySelector('.mb-sec[data-sec="' + prev + '"]');
		if (f) { f.focus({ preventScroll: true }); }
	});
	insp.addEventListener('click', function (e) {
		var b = e.target.closest('[data-act],[data-ins]');
		if (!b) { return; }
		if (b.hasAttribute('data-ins')) { insertCode(b); return; }
		var a = b.getAttribute('data-act'), it = curItem(), box, pr, arr, i;
		if (a === 'ctab') { ctab = b.getAttribute('data-c'); renderInsp(); return; }
		if (a === 'gnudge') {
			var gk = b.getAttribute('data-k');
			S[gk] = (+S[gk] || 0) + (+b.getAttribute('data-d')) * (e.shiftKey ? 9 : 1);
			saveS();
			renderGrid();
			renderInsp(); // shows the new number and the "Back to the bottom-left corner" button
			var gb = insp.querySelector('[data-act="gnudge"][data-k="' + gk + '"][data-d="' + b.getAttribute('data-d') + '"]');
			if (gb) { gb.focus({ preventScroll: true }); }
			return;
		}
		if (a === 'hdbSave') {
			var hin = insp.querySelector('[data-hdbin]'), nm = headMat(hin && hin.value), old = String(curItem().o.material).toLowerCase(), cnt = 0;
			if (!nm) { toast('That does not look like a head Value code. Copy the long code under “Value” on the head\'s page.'); if (hin) { hin.focus(); } return; }
			// Every item in this menu using the same hdb- id switches, so one menu never mixes two codes for one head.
			state.items.forEach(function (x) { if (String(x.o.material).toLowerCase() === old) { x.o.material = nm; cnt++; } });
			checkpoint();
			renderAll();
			toast('Switched ' + cnt + ' item' + (cnt > 1 ? 's' : '') + ' from ' + old + ' to the Value code.');
			return;
		}
		if (a === 'mpngDel') { var mm = modelOf(curItem().o); if (mm) { mm.png = ''; saveModels(); renderAll(); } return; }
		if (a === 'notesSum') {
			var sum = rewardSummary();
			if (!sum) { toast('No items run commands when clicked, so there is nothing to list yet.'); return; }
			state.notes = sum;
			checkpoint();
			renderInsp();
			renderYaml();
			toast('Summary added. Edit it any way you like.');
			return;
		}
		if (a === 'gReset') { S.gx = 0; S.gy = 0; saveS(); renderAll(); return; }
		if (a === 'guiDel') { delete GUIIMG[doc().id]; idbDel('gui:' + doc().id); state.ui = Object.assign({}, state.ui || {}, { gui: false }); checkpoint(); renderAll(); return; }
		if (a === 'pick') { openPicker('set'); return; }
		if (a === 'addLayer') { openPicker('layer'); return; }
		if (a === 'layer') { selKey = b.getAttribute('data-key'); renderInsp(); return; }
		if (a === 'quick') { setMaterial(sel, b.getAttribute('data-m')); return; }
		if (a === 'paste') { pasteItem(); return; }
		if (a === 'tomenu') { panel = 'menu'; renderInsp(); return; }
		if (a === 'delItem') { clearSlot(sel, true); toast('Removed. Ctrl Z brings it back.'); return; }
		if (a === 'addAct' || a === 'delAct' || a === 'mvAct') {
			box = b.closest('.mb-acts'); pr = readP(box); arr = lines(getP(pr.r, pr.p));
			if (a === 'addAct') { arr.push(/deny_commands$/.test(pr.p.join('.')) ? '[message] ' : /success_commands$/.test(pr.p.join('.')) ? '[message] ' : '[player] '); }
			else {
				i = +b.closest('.mb-act').getAttribute('data-i');
				if (a === 'delAct') { arr.splice(i, 1); }
				else { var d = +b.getAttribute('data-d'), j = i + d; if (j < 0 || j >= arr.length) { return; } var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
			}
			setP(pr.r, pr.p, arr.length ? arr : undefined);
			if (!arr.length && /_commands$/.test(pr.p[pr.p.length - 1]) && pr.p.length === 1) { setP(pr.r, pr.p, undefined); }
			checkpoint(); renderInsp(); renderYaml();
			if (a === 'addAct') { var rows = insp.querySelectorAll('.mb-acts[data-p="' + CSS.escape(JSON.stringify(pr.p)) + '"][data-r="' + pr.r + '"] .mb-act'); var last = rows[rows.length - 1]; if (last) { var inp = last.querySelector('input.mb-f'); if (inp) { inp.focus(); } } }
			return;
		}
		if (a === 'addReq') {
			pr = readP(b);
			var blk = getP(pr.r, pr.p);
			if (!isObj(blk)) { blk = {}; setP(pr.r, pr.p, blk); blk = getP(pr.r, pr.p); }
			if (!isObj(blk.requirements)) { blk.requirements = {}; }
			var n = 1;
			while (blk.requirements['check_' + n]) { n++; }
			blk.requirements['check_' + n] = { type: 'has permission' };
			if (pr.r === 'm' && pr.p[0] === 'args') { var al = argList(); writeArgs(al); }
			checkpoint(); renderInsp(); renderYaml();
			return;
		}
		if (a === 'delReq') {
			pr = readP(b);
			var parent = getP(pr.r, pr.p.slice(0, -1));
			if (parent) { delete parent[pr.p[pr.p.length - 1]]; }
			var blockPath = pr.p.slice(0, -2), blk2 = getP(pr.r, blockPath);
			if (isObj(blk2) && !Object.keys(blk2.requirements || {}).length) { setP(pr.r, blockPath, pr.r === 'm' && blockPath[0] === 'args' ? {} : undefined); }
			if (pr.r === 'm' && blockPath[0] === 'args') { writeArgs(argList()); }
			checkpoint(); renderInsp(); renderYaml();
			return;
		}
		if (a === 'addArg') {
			var al2 = argList(), nm = 'arg' + (al2.length + 1);
			while (al2.some(function (x) { return x.name === nm; })) { nm += '_'; }
			al2.push({ name: nm, req: null });
			writeArgs(al2);
			checkpoint(); renderInsp(); renderYaml();
			return;
		}
		if (a === 'delArg') { var al3 = argList(); al3.splice(+b.getAttribute('data-i'), 1); writeArgs(al3); checkpoint(); renderInsp(); renderYaml(); }
		void it;
	});
	function insertCode(b) {
		var id = b.closest('.mb-tbar').getAttribute('data-for'), el = document.getElementById(id);
		if (!el) { return; }
		var parts = b.getAttribute('data-ins').split(':'), kind = parts[0], c = parts[1], mini = S.fmt === 'mini', open, close = '';
		if (kind === 'hex') { var h = document.getElementById(id + '-hex').value; open = mini ? '<' + h + '>' : '&' + h; if (mini) { close = '</' + h + '>'; } }
		else if (kind === 'c') { open = mini ? '<' + MMN[c] + '>' : '&' + c; if (mini) { close = '</' + MMN[c] + '>'; } }
		else { open = mini ? '<' + FMT[c][0] + '>' : '&' + c; if (mini && c !== 'r') { close = '</' + FMT[c][0] + '>'; } }
		var s = el.selectionStart == null ? el.value.length : el.selectionStart, t = el.selectionEnd == null ? s : el.selectionEnd, v = el.value, mid = v.slice(s, t);
		el.value = v.slice(0, s) + open + mid + (mid ? close : '') + v.slice(t);
		el.focus();
		var pos = s + open.length + mid.length + (mid ? close.length : 0);
		el.setSelectionRange(pos, pos);
		el.dispatchEvent(new Event('input', { bubbles: true }));
	}

	/* =====================================================================
	   Side tabs, grid events
	   ===================================================================== */
	$('.mb-tabs').addEventListener('click', function (e) {
		var b = e.target.closest('[data-panel]');
		if (!b || b.disabled) { return; }
		panel = b.getAttribute('data-panel');
		renderInsp();
	});
	grid.addEventListener('click', function (e) {
		var s = e.target.closest('.mb-slot');
		if (!s) { return; }
		var n = +s.getAttribute('data-n');
		if (n !== sel) {
			selKey = null;
		}
		sel = n;
		panel = 'slot';
		renderGrid();
		renderInsp();
	});
	grid.addEventListener('dblclick', function (e) { if (e.target.closest('.mb-slot')) { openPicker('set'); } });
	grid.addEventListener('contextmenu', function (e) { var s = e.target.closest('.mb-slot'); if (!s || !itemAt(+s.getAttribute('data-n'))) { return; } e.preventDefault(); clearSlot(+s.getAttribute('data-n')); });
	grid.addEventListener('dragstart', function (e) { var s = e.target.closest('.mb-slot'); if (!s) { return; } e.dataTransfer.setData('text/plain', 'slot:' + s.getAttribute('data-n')); e.dataTransfer.effectAllowed = 'copyMove'; hideTip(); });
	grid.addEventListener('dragover', function (e) { var s = e.target.closest('.mb-slot'); if (!s) { return; } e.preventDefault(); $$('.mb-slot.is-drop').forEach(function (x) { if (x !== s) { x.classList.remove('is-drop'); } }); s.classList.add('is-drop'); });
	grid.addEventListener('dragleave', function (e) { var s = e.target.closest && e.target.closest('.mb-slot'); if (s) { s.classList.remove('is-drop'); } });
	grid.addEventListener('drop', function (e) {
		var s = e.target.closest('.mb-slot');
		if (!s) { return; }
		e.preventDefault();
		s.classList.remove('is-drop');
		var d = e.dataTransfer.getData('text/plain'), n = +s.getAttribute('data-n');
		if (d.indexOf('slot:') === 0) { moveSlot(+d.slice(5), n, e.altKey || e.ctrlKey); }
	});
	function hideTip() { tip.style.display = 'none'; }
	grid.addEventListener('pointermove', function (e) {
		var s = e.target.closest('.mb-slot'), it = s && itemAt(+s.getAttribute('data-n'));
		if (!it || e.pointerType === 'touch') { hideTip(); return; }
		if (tip.getAttribute('data-n') !== s.getAttribute('data-n') || tip.style.display !== 'block') {
			tip.setAttribute('data-n', s.getAttribute('data-n'));
			tip.innerHTML = '<div>' + fmt(it.o.display_name || matLabel(it.o.material), '#ffffff') + '</div>' + (it.o.lore ? '<div>' + loreHTML(it.o.lore) + '</div>' : '') + '<small>' + esc(shortMat(it.o.material)) + ' · slot ' + s.getAttribute('data-n') + '</small>';
			tip.style.display = 'block';
		}
		var w = tip.offsetWidth, h = tip.offsetHeight, x = e.clientX + 16, y = e.clientY - 10;
		if (x + w > innerWidth - 8) { x = e.clientX - w - 16; }
		if (y + h > innerHeight - 8) { y = innerHeight - h - 8; }
		tip.style.left = Math.max(8, x) + 'px';
		tip.style.top = Math.max(8, y) + 'px';
	});
	grid.addEventListener('pointerleave', hideTip);

	/* =====================================================================
	   Commands
	   ===================================================================== */
	function copyItem() { var it = curItem(); if (!it) { toast('Select an item to copy'); return; } clip = clone(it); toast('Copied ' + matLabel(it.o.material)); }
	function pasteItem() {
		if (!clip || sel == null) { toast(clip ? 'Select a slot to paste into' : 'Copy an item first'); return; }
		takeSlot(sel);
		var c = clone(clip);
		c.s = [sel];
		c.key = uniqueKey(clip.key);
		state.items.push(c);
		selKey = c.key;
		panel = 'slot';
		checkpoint();
		renderAll();
	}
	function fill() {
		var count = dims().count, used = {};
		state.items.forEach(function (i) { i.s.forEach(function (n) { used[n] = 1; }); });
		var empty = range(count).filter(function (n) { return !used[n]; });
		if (!empty.length) { toast('There are no empty slots'); return; }
		var m = recent.filter(function (r) { return /_PANE$/.test(r); })[0] || 'GRAY_STAINED_GLASS_PANE';
		var f = state.items.filter(function (i) { return /^filler/.test(i.key) && i.o.material === m; })[0];
		if (f) { f.s = f.s.concat(empty); } else { state.items.push(mk(uniqueKey('filler'), m, empty, { display_name: ' ' })); }
		checkpoint();
		renderAll();
		toast('Filled ' + empty.length + ' slots with ' + pretty(m));
	}
	function copyText(t, msg) {
		if (!navigator.clipboard) { toast('Copying is blocked here. Select the text and press Ctrl C.'); return; }
		navigator.clipboard.writeText(t).then(function () { toast(msg || 'Copied to the clipboard'); }, function () { toast('Copying was blocked. Select the text and press Ctrl C.'); });
	}
	function doExport() {
		checkpoint();
		var name = fileName(), a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([yamlText()], { type: 'text/yaml' }));
		a.download = name;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
		toast('Downloaded ' + name);
	}
	function importText(t, id) {
		try {
			if (!window.jsyaml) { throw new Error('the YAML reader did not load. Check your connection and reload the page.'); }
			var s = fromDoc(window.jsyaml.load(t), id), shared = 0, seen = {}, notes = readNotes(t);
			if (notes) { s.notes = notes; }
			s.items.forEach(function (it) { it.s.forEach(function (n) { if (seen[n]) { shared++; } seen[n] = 1; }); });
			openNew(s, 'Opened ' + s.id + '.yml with ' + s.items.length + ' items' + (shared ? '. Some slots hold more than one item (shown by priority).' : ''));
			return true;
		} catch (e) { toast('Could not read that file: ' + (e.message || e)); return false; }
	}
	var txt = $('[data-txt]'), ask = $('[data-ask]'), askYes = null;
	function confirmBox(h, p, cb) { $('[data-askh]').textContent = h; $('[data-askp]').textContent = p; askYes = cb; ask.showModal(); }
	$('[data-askyes]').addEventListener('click', function () { ask.close(); if (askYes) { askYes(); } });
	$('[data-txtgo]').addEventListener('click', function () { if (importText($('[data-txta]').value, ($('[data-txtname]').value || 'menu').replace(/[^A-Za-z0-9_\-]/g, '_'))) { txt.close(); } });
	$('[data-openfile]').addEventListener('change', function (e) {
		var f = e.target.files[0];
		e.target.value = '';
		if (!f) { return; }
		f.text().then(function (t) { importText(t, f.name.replace(/\.ya?ml$/i, '').replace(/[^A-Za-z0-9_\-]/g, '_')); });
	});
	var run = {
		'new': function () { openNew(blank(), 'New blank menu'); },
		'p-main': function () { openNew(PRESETS.main(), 'Added the main menu template'); },
		'p-confirm': function () { openNew(PRESETS.confirm(), 'Added the confirm template'); },
		'p-shop': function () { openNew(PRESETS.shop(), 'Added the shop template'); },
		'p-profile': function () { openNew(PRESETS.profile(), 'Added the profile template'); },
		open: function () { $('[data-openfile]').click(); },
		paste: function () { $('[data-txta]').value = ''; txt.showModal(); $('[data-txta]').focus(); },
		'export': doExport,
		copy: function () { copyText(yamlText()); },
		copycfg: function () { copyText(cfgLine(), 'Copied. Paste it under gui_menus: in config.yml'); },
		dup: function () { var s = clone(state), g = GUIIMG[doc().id]; s.id = s.id + '_copy'; openNew(s, 'Duplicated as ' + s.id + '.yml'); if (g) { GUIIMG[doc().id] = g; idbPut('gui:' + doc().id, g); renderGrid(); } },
		del: function () {
			confirmBox('Delete ' + fileName() + '?', 'This removes the menu from this browser. Export it first if you want to keep a copy.', function () {
				var name = fileName();
				idbDel('gui:' + docs[cur].id);
				delete GUIIMG[docs[cur].id];
				docs.splice(cur, 1);
				if (!docs.length) { newDoc(blank()); }
				cur = Math.min(cur, docs.length - 1);
				state = docs[cur].s;
				sel = null;
				panel = 'menu';
				persist();
				renderAll();
				toast('Deleted ' + name);
			});
		},
		undo: undo,
		redo: redo,
		copyItem: copyItem,
		pasteItem: pasteItem,
		clear: function () { if (sel != null) { clearSlot(sel); } },
		fill: fill,
		clearAll: function () { state.items = []; sel = null; panel = 'menu'; checkpoint(); renderAll(); toast('All items removed. Ctrl Z brings them back.'); },
		yamlv: function () { S.yaml = !S.yaml; saveS(); renderYaml(); },
		nums: function () { S.nums = !S.nums; saveS(); applyS(); renderGrid(); },
		heads3d: function () { S.heads3d = !S.heads3d; saveS(); renderAll(); toast(S.heads3d ? 'Heads show as 3D blocks.' : 'Heads show as flat faces.'); },
		hidetips: function () { S.tips = false; saveS(); applyS(); renderGrid(); },
		settings: function () { applyS(); renderPack(); $('[data-settings]').showModal(); },
		rowsDown: function () { setRows(dims().count / 9 - 1); },
		rowsUp: function () { setRows(dims().count / 9 + 1); }
	};

	/* Dropdowns */
	function closeDd() { $$('.mb-dd.is-open, .mb-sub.is-open').forEach(function (d) { d.classList.remove('is-open'); var b = d.querySelector('[data-ddb]'); if (b) { b.setAttribute('aria-expanded', 'false'); } }); }
	function renderDocs() {
		$('[data-docs]').innerHTML = '<span class="mb-poph">Your menus (saved in this browser)</span>' + docs.map(function (d, i) {
			var s = d.s, t = String(s.o.inventory_type || 'CHEST').toUpperCase();
			return '<button type="button" role="menuitem" data-doc="' + i + '" class="' + (i === cur ? 'is-on' : '') + '"><span class="mb-dic">' + icon((s.items[0] || { o: {} }).o.material || 'CHEST') + '</span><span class="mb-dt"><b>' + esc(fileName(s)) + '</b><small>' + s.items.length + ' items · ' + (t === 'CHEST' ? Math.ceil((+s.o.size || 54) / 9) + ' rows' : (INVMAP[t] ? INVMAP[t][1] : t)) + '</small></span>' + (i === cur ? I.check : '') + '</button>';
		}).join('') + '<hr>' + ddItem('new', I.plus + 'New menu') + ddItem('open', I.up + 'Open .yml file…');
	}
	$('.mb-top').addEventListener('click', function (e) {
		var ddb = e.target.closest('[data-ddb]'), cmd = e.target.closest('[data-cmd]'), sh = e.target.closest('.mb-subh'), dd = e.target.closest('[data-doc]');
		if (ddb) {
			var w = ddb.parentElement, was = w.classList.contains('is-open');
			closeDd();
			if (!was) { if (w.getAttribute('data-dd') === 'docs') { renderDocs(); } w.classList.add('is-open'); ddb.setAttribute('aria-expanded', 'true'); }
			return;
		}
		if (sh) { sh.parentElement.classList.toggle('is-open'); return; }
		if (dd) { closeDd(); switchDoc(+dd.getAttribute('data-doc')); return; }
		if (cmd) { closeDd(); if (run[cmd.getAttribute('data-cmd')]) { run[cmd.getAttribute('data-cmd')](); } }
	});
	$('.mb-main').addEventListener('click', function (e) { var cmd = e.target.closest('[data-cmd]'); if (cmd && run[cmd.getAttribute('data-cmd')]) { run[cmd.getAttribute('data-cmd')](); } });
	document.addEventListener('click', function (e) { if (!e.target.closest('.mb-dd')) { closeDd(); } });
	$$('.mb-dialog').forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-close]')) { d.close(); } }); });

	/* Keyboard */
	document.addEventListener('keydown', function (e) {
		if (root.querySelector('dialog[open]')) { return; }
		var typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable]');
		var k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey, inTool = root.contains(e.target) || e.target === document.body;
		if (!inTool) { return; }
		if (e.key === 'Escape') { closeDd(); if (!typing && sel != null) { sel = null; panel = 'menu'; renderGrid(); renderInsp(); } return; }
		if (mod && k === 's') { e.preventDefault(); doExport(); return; }
		if (mod && k === 'o') { e.preventDefault(); run.open(); return; }
		if (typing) { return; }
		if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) { redo(); } else { undo(); } return; }
		if (mod && k === 'y') { e.preventDefault(); redo(); return; }
		if (mod && k === 'c' && sel != null && !String(window.getSelection())) { copyItem(); return; }
		if (mod && k === 'v' && sel != null) { pasteItem(); return; }
		if ((e.key === 'Delete' || e.key === 'Backspace') && sel != null) { e.preventDefault(); clearSlot(sel); return; }
		if (e.key === 'Enter' && sel != null && e.target.closest && e.target.closest('.mb-slot')) { e.preventDefault(); openPicker('set'); return; }
		var d = dims(), mv = { arrowleft: -1, arrowright: 1, arrowup: -d.cols, arrowdown: d.cols }[k];
		if (mv && sel != null && e.target.closest && e.target.closest('.mb-grid')) {
			e.preventDefault();
			var n = sel + mv;
			if (n >= 0 && n < d.count) { sel = n; selKey = null; renderGrid(); renderInsp(); var b = grid.querySelector('[data-n="' + n + '"]'); if (b) { b.focus(); } }
		}
	});

	/* =====================================================================
	   Settings
	   ===================================================================== */
	function applyS() {
		root.setAttribute('data-theme', S.theme === 'light' ? 'light' : 'dark');
		$$('[data-seg] button').forEach(function (b) { b.classList.toggle('is-on', S[b.parentElement.getAttribute('data-seg')] === b.getAttribute('data-v')); });
		$('[data-setnums]').checked = !!S.nums;
		$('[data-keeppack]').checked = !!S.keepPack;
		$('[data-settips]').checked = !!S.tips;
	}
	$$('[data-seg]').forEach(function (g) { g.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) { return; } S[g.getAttribute('data-seg')] = b.getAttribute('data-v'); saveS(); applyS(); }); });
	$('[data-setnums]').addEventListener('change', function (e) { S.nums = e.target.checked; saveS(); applyS(); renderGrid(); });
	$('[data-settips]').addEventListener('change', function (e) { S.tips = e.target.checked; saveS(); applyS(); renderGrid(); });
	$('[data-keeppack]').addEventListener('change', function (e) { S.keepPack = e.target.checked; saveS(); if (!S.keepPack) { idbDel('pack'); } else if (packFile) { idbPut('pack', packFile); } });

	/* =====================================================================
	   Resource pack
	   ===================================================================== */
	function idb() { return new Promise(function (res, rej) { var r = indexedDB.open('ps_menu_builder', 1); r.onupgradeneeded = function () { r.result.createObjectStore('f'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
	function idbPut(k, v) { return idb().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction('f', 'readwrite'); t.objectStore('f').put(v, k); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); }).catch(function () {}); }
	function idbGet(k) { return idb().then(function (db) { return new Promise(function (res, rej) { var r = db.transaction('f').objectStore('f').get(k); r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }).catch(function () { return null; }); }
	function idbDel(k) { idb().then(function (db) { db.transaction('f', 'readwrite').objectStore('f').delete(k); }).catch(function () {}); }
	function clearTex() { TEX.forEach(function (u) { URL.revokeObjectURL(u); }); TEX.clear(); if (packIcon) { URL.revokeObjectURL(packIcon); } packIcon = null; }
	function renderPack() {
		var b = $('[data-packbox]');
		if (loading) { b.innerHTML = '<div class="mb-pack"><div><b>Loading…</b>' + esc(loading) + '</div></div>'; return; }
		b.innerHTML = packInfo ? '<div class="mb-pack">' + (packIcon ? '<img src="' + packIcon + '" alt="">' : '') + '<div><b>' + esc(packInfo.name) + '</b>' + esc(packInfo.desc) + (packInfo.desc ? '<br>' : '') + packInfo.count + ' textures, ' + packInfo.items + ' extra items in the picker</div></div>' : '<div class="mb-pack"><div><b>No pack loaded</b>Items show as coloured tiles with their initials.</div></div>';
		$('[data-packclear]').classList.toggle('is-hidden', !packInfo || packInfo.site);
		$('[data-packclear]').textContent = SITE_PACK ? 'Use the site textures' : 'Remove pack';
	}
	function loadPack(file, save, site) {
		if (!window.JSZip) { toast('The zip reader did not load. Check your connection and reload the page.'); return; }
		loading = 'Opening ' + file.name;
		renderPack();
		window.JSZip.loadAsync(file).then(function (zip) {
			var ents = [];
			zip.forEach(function (p, f) { var m = p.match(/^assets\/minecraft\/textures\/(item|block)\/([a-z0-9_]+)\.png$/); if (m && !f.dir) { ents.push([m[1] + '/' + m[2], f]); } });
			if (!ents.length) { throw new Error('no item or block textures were found in it.'); }
			clearTex();
			var i = 0;
			return ents.reduce(function (p, en) {
				return p.then(function () { return en[1].async('arraybuffer'); }).then(function (buf) {
					TEX.set(en[0], URL.createObjectURL(new Blob([buf], { type: 'image/png' })));
					if (++i % 200 === 0) { loading = 'Reading textures ' + i + ' of ' + ents.length; renderPack(); }
				});
			}, Promise.resolve()).then(function () {
				var meta = zip.file('pack.mcmeta'), icn = zip.file('pack.png');
				return Promise.all([meta ? meta.async('string') : '', icn ? icn.async('arraybuffer') : null]);
			}).then(function (r) {
				var desc = '';
				try { var dd = JSON.parse(r[0] || '{}').pack.description; desc = typeof dd === 'string' ? dd.replace(/§./g, '') : Array.isArray(dd) ? dd.map(function (x) { return x && x.text != null ? x.text : x; }).join('') : (dd && dd.text) || ''; } catch (e) { desc = ''; }
				if (r[1]) { packIcon = URL.createObjectURL(new Blob([r[1]], { type: 'image/png' })); }
				var names = ents.filter(function (en) { return en[0].indexOf('item/') === 0; }).map(function (en) { return en[0].slice(5).toUpperCase(); }).filter(function (n) { return !/_\d\d$/.test(n); });
				MATS = uniq(BASEMATS.concat(names));
				packInfo = { name: site ? SITE_PACK_NAME : file.name, desc: site ? 'Built into this site' : desc || (/\.jar$/i.test(file.name) ? 'Minecraft client textures' : ''), count: ents.length, items: MATS.length - BASEMATS.length, site: !!site };
				packFile = file;
				if (save && S.keepPack) { idbPut('pack', file); }
				loading = '';
				renderPack();
				renderAll();
				if (!site) { toast('Loaded ' + ents.length + ' textures'); }
			});
		}).catch(function (e) { loading = ''; renderPack(); toast('Could not load that pack: ' + (e.message || e)); });
	}
	$('[data-packfile]').addEventListener('change', function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) { loadPack(f, true); } });
	function loadSite() {
		if (!SITE_PACK || !window.fetch) { return; }
		loading = 'Downloading the site textures';
		renderPack();
		fetch(SITE_PACK).then(function (r) { if (!r.ok) { throw new Error('the site texture pack could not be downloaded.'); } return r.blob(); }).then(function (b) { loadPack(new File([b], 'site-pack.zip'), false, true); }).catch(function (e) { loading = ''; renderPack(); toast('Could not load the site textures: ' + (e.message || e)); });
	}
	$('[data-packclear]').addEventListener('click', function () { clearTex(); packInfo = null; packFile = null; MATS = BASEMATS.slice(); idbDel('pack'); renderPack(); renderAll(); if (SITE_PACK) { loadSite(); toast('Back to the site textures'); } else { toast('Textures removed'); } });

	/* =====================================================================
	   Start
	   ===================================================================== */
	var saved = LS.get(KEY + '_docs', null);
	if (saved && saved.v === 2 && Array.isArray(saved.docs)) {
		saved.docs.forEach(function (d) { if (d && d.s && isObj(d.s.o) && Array.isArray(d.s.items)) { var x = newDoc(d.s); x.id = d.id || x.id; } });
		docs.forEach(function (d, i) { if (d.id === saved.active) { cur = i; } });
	}
	if (!docs.length) { newDoc(PRESETS.main()); }
	state = docs[cur].s;
	applyS();
	renderAll();
	docs.forEach(function (d) { idbGet('gui:' + d.id).then(function (g) { if (g && g.url) { GUIIMG[d.id] = g; if (d === doc()) { renderAll(); } } }); });
	var rsz;
	window.addEventListener('resize', function () { clearTimeout(rsz); rsz = setTimeout(function () { if (guiOf()) { renderGui(dims()); } }, 120); });
	(S.keepPack ? idbGet('pack') : Promise.resolve(null)).then(function (f) { if (f) { loadPack(f, false); } else { loadSite(); } });
	window.psMenuBuilderTest = { toDoc: toDoc, fromDoc: fromDoc, dump: dump, get state() { return state; } };
}());
