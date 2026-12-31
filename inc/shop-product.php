<?php
/**
 * One page per pack: /shop/rank-tags-v2/ and so on.
 *
 * There are no extra WordPress pages for these. The Shop page answers these addresses too, and [ps_shop] prints the pack.
 * Pictures and longer text for each pack are below. Names, prices and short text are in inc/shop.php.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * pictures: 'art' = the moving picture from the shop, 'spin:name' = a big model that turns, anything else = a file in assets/shop.
 * lists:    what's in the pack. use: how to use it. notes: good to know before buying.
 * Changes from the staff shop page are added on top, unless $original is true.
 */
function pixelsloth_shop_details( $key, $original = false ) {
	$tags_use = function ( $glyph ) {
		return array(
			array( 'In chat', 'Type the tag\'s shortcut, such as <code>:OWNER:</code> or <code>:DIAMOND:</code>.' ),
			array( 'In a rank prefix, tab list or scoreboard', 'Use the Nexo tag, such as <code>&lt;glyph:' . $glyph . '&gt;</code>, anywhere Nexo glyphs work.' ),
			array( 'Choose who can use them', 'Every tag has its own permission, such as <code>nexo.chattags.owner</code>.' ),
		);
	};
	$tags_note = 'These are the tag pictures and their Nexo setup. You still need a rank plugin, such as LuckPerms, to give players their ranks.';
	$details   = array(
		'mini_me_plushies' => array(
			'about'    => array( 'Turn yourself, your staff or your regulars into plushies. Drop in a normal Minecraft skin file, and the plushie wears it. You don\'t need to model or draw anything.', 'Each plushie sits down with its legs out and can be placed in the world like furniture. Hats and jackets on the skin show up in 3D.' ),
			'pictures' => array( array( 'art', 'Plushies made from three different skins' ), array( 'more-plush-how.webp', 'A skin file goes in, a plushie comes out' ), array( 'spin:steve', 'A plushie from every side' ), array( 'more-plush-set.webp', 'The three examples and a blank plushie' ) ),
			'lists'    => array(
				array( '50 plushie slots', '25 with classic arms (like Steve) and 25 with slim arms (like Alex)' ),
				array( '3 examples', 'Astronaut, frog and robot. The other 47 are blank and ready for your skins' ),
				array( 'Files', 'Models, skin files, a ready-made Nexo config, an installation guide and a README' ),
				array( 'Need more than 50?', 'The README shows how to add more' ),
			),
			'use'      => array(
				array( 'Add a skin', 'Name the skin file after a slot, such as <code>classic_04.png</code>, and replace the blank one.' ),
				array( 'Reload', 'Type <code>/nexo reload</code>, then rejoin and accept the resource pack.' ),
				array( 'Get the plushie', 'Type <code>/nexo inventory</code> and pick it, or give one to a player with <code>/nexo give</code>.' ),
			),
			'folders'  => array( 'items', 'pack' ),
			'needs'    => 'Nexo plugin',
			'notes'    => array( 'Skins need to be 64x64. Older 64x32 skins have to be converted first.', 'The Steve plushie in the pictures shows what a skin looks like. It isn\'t one of the examples in the pack.' ),
		),
		'rank_tags_v2'  => array(
			'about'    => array( 'Give every rank on your server its own tag. There are 32 pixel art tags for your staff team, your players and your supporters, all drawn in one matching style.', 'Each tag has rounded ends, a dark outline and a dotted pixel fade on the right side.' ),
			'pictures' => array( array( 'art', 'All 32 rank tags' ), array( 'more-v2-chat.webp', 'Example of the tags in chat' ) ),
			'lists'    => array(
				array( '17 staff tags', 'Owner, Co-Owner, Manager, Admin, Sr. Mod, Mod, Jr. Mod, Helper, Trainee, Dev, Jr. Dev, Builder, Artist, Content, Events, Support, Staff' ),
				array( '9 player ranks', 'Member, VIP, MVP, Copper, Iron, Gold, Diamond, Emerald, Celestial' ),
				array( '6 community tags', 'Media, Booster, Partner, Veteran, Tester, Bot' ),
				array( 'Files', 'PNG pictures, a ready-made Nexo config and a README' ),
			),
			'use'      => $tags_use( 'tagglyph_owner' ),
			'folders'  => array( 'glyphs', 'pack' ),
			'needs'    => 'Nexo plugin',
			'notes'    => array( $tags_note ),
		),
		'wolf_armor'    => array(
			'about'    => array( 'Dress your players up as wolves. You get a full wolf armor set, plus a 3D wolf hat and wolf tail to go with it.' ),
			'pictures' => array( array( 'art', 'Wolf armor, hat and tail' ), array( 'spin:wolf', 'Wolf armor from every side' ), array( 'spin:hat', 'Wolf hat' ), array( 'spin:tail', 'Wolf tail' ), array( 'more-wolf-slots.webp', 'The armor in the inventory' ) ),
			'lists'    => array(
				array( 'Wolf armor', 'Helmet, chestplate, leggings and boots, each with its own item icon' ),
				array( 'Cosmetics', '3D wolf hat and 3D wolf tail' ),
				array( 'Files', 'Models, PNG textures, ready-made Nexo configs and a README' ),
			),
			'use'      => array( array( 'Get the items', 'Type <code>/nexo inventory</code> in game to find them all.' ) ),
			'folders'  => array( 'items', 'pack' ),
			'needs'    => 'Nexo plugin',
			'version'  => '1.21.4 or newer',
			'notes'    => array( 'The armor is as strong as chainmail. You can change that in the config files.' ),
		),
		'fantasy_armor' => array(
			'about'    => array( 'Three full armor sets with very different looks: a pink Flower set, a blue and steel Knight set, and a Golden set with a crown.' ),
			'pictures' => array( array( 'art', 'All three armor sets' ), array( 'spin:flower', 'Flower armor from every side' ), array( 'spin:knight', 'Knight armor from every side' ), array( 'spin:golden', 'Golden armor from every side' ), array( 'more-fantasy-slots.webp', 'The 12 item icons in the inventory' ) ),
			'lists'    => array(
				array( '3 armor sets', 'Flower, Knight and Golden, each with a helmet, chestplate, leggings and boots' ),
				array( '12 item icons', 'One for every armor piece' ),
				array( 'Files', 'PNG textures, ready-made Nexo configs and a README' ),
				array( 'Not using Nexo?', 'The plain textures are in their own folder, so you can set them up in another plugin' ),
			),
			'use'      => array( array( 'Get the armor', 'Type <code>/nexo inventory</code> in game to find every piece.' ) ),
			'folders'  => array( 'items', 'pack' ),
			'needs'    => 'Nexo plugin',
			'version'  => '1.21.4 or newer',
			'notes'    => array( 'The armor is as strong as chainmail. The README shows how to make it iron, diamond or netherite strength.' ),
		),
		'crate_keys'    => array(
			'about'    => array( 'Give every crate its own key. There are 10 crate keys in one matching style, so players can tell your crates apart by color.', 'Each key has a round, shaded handle and a wooden shaft. They\'re drawn at the classic 16x16 size, so they fit right in next to normal Minecraft items.' ),
			'pictures' => array( array( 'art', 'All 10 crate keys' ), array( 'more-keys-slots.webp', 'The keys in the inventory' ) ),
			'lists'    => array(
				array( '10 crate keys', 'Red, Orange, Yellow, Green, Aqua, Light Blue, Dark Blue, Purple, Pink and Silver' ),
				array( 'Names already set', 'Each key has its own name in game, such as Red Key' ),
				array( 'Files', 'PNG pictures, a ready-made Nexo config and a README' ),
			),
			'use'      => array(
				array( 'See them all', 'Type <code>/nexo inventory</code> in game.' ),
				array( 'With your crates', 'Pick a key as the key item in any crate plugin that supports Nexo items.' ),
			),
			'folders'  => array( 'items', 'pack' ),
			'needs'    => 'Nexo plugin',
			'notes'    => array( 'The pack has the key items only. It doesn\'t include crates or a crate plugin.' ),
		),
		'rank_tags'     => array(
			'about'    => array( 'Make your server\'s ranks easy to spot. There are 13 pixel art rank tags for your staff and players, each in its own color.', 'The lettering is bold and white with a bright border around every tag, so ranks stay readable even at chat size.' ),
			'pictures' => array( array( 'art', 'All 13 rank tags' ), array( 'more-v1-chat.webp', 'Example of the tags in chat' ) ),
			'lists'    => array(
				array( '8 staff tags', 'Owner, Admin, Mod, Helper, Dev, Jr. Dev, Builder, Content' ),
				array( '5 player ranks', 'Copper, Iron, Gold, Diamond, Celestial' ),
				array( 'Files', 'PNG pictures, a ready-made Nexo config and a README' ),
			),
			'use'      => $tags_use( 'owner_tag' ),
			'folders'  => array( 'glyphs', 'pack' ),
			'needs'    => 'Nexo plugin',
			'notes'    => array( $tags_note ),
		),
	);
	// Packs added on the staff shop page: the models from the pack that can be turned.
	$turns = array(
		'spirit_wolf_set' => array( array( 'spin:spirit-wolf', 'Wolf armor and hat from every side' ), array( 'spin:wolf-sword', 'Spirit Wolf sword' ), array( 'spin:wolf-shield', 'Spirit Wolf shield' ), array( 'spin:wolf-bow', 'Spirit Wolf bow' ), array( 'spin:wolf-backpack', 'Spirit Wolf backpack' ) ),
		'crystal_tools'   => array( array( 'spin:ruby-sword', 'Ruby sword' ), array( 'spin:sapphire-pickaxe', 'Sapphire pickaxe' ), array( 'spin:jade-axe', 'Jade axe' ), array( 'spin:topaz-bow', 'Topaz bow' ) ),
		'crate_pack'      => array( array( 'spin:crate-red', 'Red crate' ), array( 'spin:crate-yellow', 'Yellow crate' ), array( 'spin:crate-aqua', 'Aqua crate' ), array( 'spin:crate-purple', 'Purple crate, open' ), array( 'spin:crate-green', 'Green crate, open' ) ),
	);
	$pack = pixelsloth_shop_packs()[ $key ] ?? array();
	$more = $details[ $key ] ?? array(
		'about'    => array(),
		'pictures' => array_merge( array( array( 'art', $pack['name'] ?? '' ) ), $turns[ $key ] ?? array() ),
		'lists'    => array(),
		'use'      => array(),
		'folders'  => array( 'items', 'pack' ),
		'needs'    => 'Nexo plugin',
		'notes'    => array(),
	);
	$folders         = array_map( function ( $folder ) {
		return "<code>$folder</code>";
	}, $more['folders'] );
	$more['install'] = array( 'Download and unzip the pack.', 'Drag the ' . implode( ' and ', $folders ) . ' folders into your server\'s <code>plugins/Nexo</code> folder.', 'Restart your server.' );
	if ( $original ) {
		return $more;
	}

	foreach ( $pack['page'] ?? array() as $field => $text ) {
		if ( in_array( $field, array( 'needs', 'version' ), true ) ) {
			$more[ $field ] = $text;
			continue;
		}
		$list = array_values( array_filter( array_map( 'trim', preg_split( 'about' === $field ? '/\n\s*\n/' : '/\n/', $text ) ) ) );
		foreach ( in_array( $field, array( 'lists', 'use' ), true ) ? $list : array() as $i => $line ) { // "Title: text"
			$list[ $i ] = array_pad( array_map( 'trim', explode( ': ', $line, 2 ) ), 2, '' );
		}
		if ( 'use' === $field ) {
			foreach ( $list as $i => $line ) {
				$list[ $i ][1] = pixelsloth_shop_code( $line[1] );
			}
		} elseif ( 'install' === $field ) {
			$list = array_map( 'pixelsloth_shop_code', $list );
		}
		$more[ $field ] = $list;
	}
	foreach ( $pack['more'] ?? array() as $id ) {
		$caption = trim( wp_strip_all_tags( (string) wp_get_attachment_caption( $id ) ) ); // From the Media Library.
		$more['pictures'][] = array( "pic:$id", '' === $caption ? $pack['name'] : html_entity_decode( $caption, ENT_QUOTES ) );
	}
	return $more;
}

/** Turn `these marks` into code. The rest is made safe to show. */
function pixelsloth_shop_code( $text ) {
	return preg_replace( '/`([^`]+)`/', '<code>$1</code>', esc_html( $text ) );
}

/** The details of a pack the way they're typed in the edit window on the staff shop page. */
function pixelsloth_shop_details_text( $more ) {
	$plain = function ( $html ) {
		return html_entity_decode( str_replace( array( '<code>', '</code>' ), '`', $html ), ENT_QUOTES );
	};
	$pairs = function ( $list ) use ( $plain ) {
		return implode( "\n", array_map( function ( $line ) use ( $plain ) {
			return $line[0] . ( '' === $line[1] ? '' : ': ' . $plain( $line[1] ) );
		}, $list ) );
	};
	return array(
		'about'   => implode( "\n\n", $more['about'] ),
		'lists'   => $pairs( $more['lists'] ),
		'install' => implode( "\n", array_map( $plain, $more['install'] ) ),
		'use'     => $pairs( $more['use'] ),
		'notes'   => implode( "\n", $more['notes'] ),
		'needs'   => $more['needs'],
		'version' => $more['version'] ?? '',
	);
}

/** The address of a pack's page. */
function pixelsloth_shop_url( $key ) {
	return home_url( '/shop/' . str_replace( '_', '-', $key ) . '/' );
}

/** The pack this page is about, or an empty string on the main shop page. */
function pixelsloth_shop_current() {
	$key = str_replace( '-', '_', (string) get_query_var( 'ps_pack' ) );
	$pack = pixelsloth_shop_packs()[ $key ] ?? null;
	return $pack && ( empty( $pack['hidden'] ) || current_user_can( 'manage_options' ) ) ? $key : '';
}

/* ---------- Addresses ---------- */
add_filter(
	'query_vars',
	function ( $vars ) {
		$vars[] = 'ps_pack';
		return $vars;
	}
);
add_action(
	'init',
	function () {
		add_rewrite_rule( '^shop/([a-z0-9-]+)/?$', 'index.php?pagename=shop&ps_pack=$matches[1]', 'top' );
	},
	20
);
// WordPress keeps a saved list of addresses, and that list can miss new ones
// after an update. Add the pack pages whenever the list is read, so they always work.
add_filter(
	'option_rewrite_rules',
	function ( $rules ) {
		if ( ! is_array( $rules ) || ! $rules ) {
			return $rules;
		}
		return array( '^shop/([a-z0-9-]+)/?$' => 'index.php?pagename=shop&ps_pack=$matches[1]' ) + $rules;
	}
);
add_filter(
	'redirect_canonical',
	function ( $to ) {
		return pixelsloth_shop_current() ? false : $to;
	}
);
add_action(
	'wp',
	function () {
		if ( get_query_var( 'ps_pack' ) && ! pixelsloth_shop_current() && ! is_admin() ) {
			global $wp_query;
			$wp_query->set_404();
			status_header( 404 );
			nocache_headers();
		}
	}
);

/* ---------- Browser tab, search engines and share previews ---------- */
add_filter(
	'document_title_parts',
	function ( $parts ) {
		$key = pixelsloth_shop_current();
		if ( $key ) {
			$parts['title'] = pixelsloth_shop_packs()[ $key ]['name'] . ' – Pack Shop';
		}
		return $parts;
	}
);
add_filter(
	'get_canonical_url',
	function ( $url ) {
		$key = pixelsloth_shop_current();
		return $key ? pixelsloth_shop_url( $key ) : $url;
	}
);
add_filter(
	'pixelsloth_share',
	function ( $share ) {
		$key = pixelsloth_shop_current();
		if ( ! $key ) {
			return $share;
		}
		$pic = pixelsloth_shop_picture( $key );
		return array(
			'title' => pixelsloth_shop_packs()[ $key ]['name'] . ' | ' . get_bloginfo( 'name' ),
			'desc'  => pixelsloth_shop_packs()[ $key ]['text'],
			'url'   => pixelsloth_shop_url( $key ),
			'img'   => $pic[0],
			'w'     => $pic[1],
			'h'     => $pic[2],
		) + $share;
	}
);

/* ---------- The page ---------- */
// The page title bar shows the pack's name.
add_filter(
	'render_block',
	function ( $html, $block ) {
		if ( 'core/heading' !== $block['blockName'] || 1 !== ( $block['attrs']['level'] ?? 2 ) || ! pixelsloth_is_shop_page() || ! pixelsloth_shop_current() ) {
			return $html;
		}
		return preg_replace( '#>[^<]*</h1>#', '>' . esc_html( pixelsloth_shop_packs()[ pixelsloth_shop_current() ]['name'] ) . '</h1>', $html );
	},
	10,
	2
);
add_filter(
	'body_class',
	function ( $classes ) {
		if ( pixelsloth_shop_current() ) {
			$classes[] = 'ps-shop-product';
		}
		return $classes;
	}
);

function pixelsloth_shop_product( $key ) {
	$packs = pixelsloth_shop_packs();
	$pack  = $packs[ $key ];
	$more  = pixelsloth_shop_details( $key );
	$code  = array( 'code' => array() );

	// Pictures: one big, the rest as small buttons under it. Models that can be turned share one box, with arrows to flip between them.
	$slides = '';
	$thumbs = '';
	$models = array_values( array_filter( $more['pictures'], function ( $pic ) {
		return 0 === strpos( $pic[0], 'spin:' );
	} ) );
	$turned = false;
	foreach ( $more['pictures'] as $i => $pic ) {
		$cap = esc_html( $pic[1] );
		if ( 'art' === $pic[0] ) {
			$in    = pixelsloth_shop_art( $key );
			$small = str_replace( ' data-spin', '', $in );
		} elseif ( 0 === strpos( $pic[0], 'spin:' ) ) {
			if ( $turned ) {
				continue;
			}
			$turned = true;
			$count  = count( $models );
			$in     = '';
			foreach ( $models as $n => $model ) {
				$in .= '<div class="ps-art ps-art--' . esc_attr( $key ) . ' ps-art--one" data-name="' . esc_attr( $model[1] ) . '"' . ( $n ? ' hidden' : '' ) . '>' . pixelsloth_shop_spin( substr( $model[0], 5 ) ) . '<small>Drag to turn</small></div>';
			}
			if ( $count > 1 ) {
				$arrow = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="%s"/></svg>';
				$in    = '<div class="ps-flip">' . $in . '<button type="button" class="ps-flip-btn" data-step="-1" aria-label="Previous model">' . sprintf( $arrow, 'M15 5l-7 7 7 7' ) . '</button><button type="button" class="ps-flip-btn" data-step="1" aria-label="Next model">' . sprintf( $arrow, 'M9 5l7 7-7 7' ) . '</button></div>';
				$cap   = '<span class="ps-flip-cap" aria-live="polite"><span>' . $cap . '</span> <span>1 of ' . $count . '</span></span>';
			}
			$small = '<span class="ps-art ps-art--' . esc_attr( $key ) . ' ps-art--one">' . str_replace( ' data-spin', '', pixelsloth_shop_spin( substr( $pic[0], 5 ) ) ) . '</span>';
		} elseif ( 0 === strpos( $pic[0], 'pic:' ) ) {
			$id    = (int) substr( $pic[0], 4 );
			$in    = wp_get_attachment_image( $id, 'image/gif' === get_post_mime_type( $id ) ? 'full' : 'large', false, array( 'class' => 'ps-shot', 'alt' => $pic[1] ) );
			$small = wp_get_attachment_image( $id, 'medium', false, array( 'alt' => '' ) );
			if ( ! $in ) { // Deleted from the Media Library.
				continue;
			}
		} else {
			$in    = pixelsloth_shop_img( $pic[0], 'ps-shot', $pic[1] );
			$small = pixelsloth_shop_img( $pic[0] );
		}
		$slides .= '<figure' . ( $i ? ' hidden' : '' ) . '>' . ( $i ? $in : str_replace( ' loading="lazy"', '', $in ) ) . '<figcaption>' . $cap . '</figcaption></figure>';
		$thumbs .= '<button type="button" aria-label="' . esc_attr( 0 === strpos( $pic[0], 'spin:' ) && count( $models ) > 1 ? 'Models you can turn' : $pic[1] ) . '" aria-pressed="' . ( $i ? 'false' : 'true' ) . '">' . $small . '</button>';
	}

	$updates = array_reverse( $pack['updates'] ?? array() );
	$news    = '';
	foreach ( array_slice( array_filter( $updates, function ( $update ) {
		return '' !== $update['text'];
	} ), 0, 3 ) as $update ) {
		$news .= '<li><strong>Version ' . esc_html( $update['version'] ) . ', ' . esc_html( wp_date( 'j F Y', $update['time'] ) ) . '</strong><span>' . nl2br( esc_html( $update['text'] ) ) . '</span></li>';
	}

	$facts = array(
		'Version'    => $updates ? $updates[0]['version'] . ', ' . wp_date( 'j M Y', $updates[0]['time'] ) : '',
		'Works with' => $more['needs'],
		'Minecraft'  => $more['version'] ?? '',
		'You get'    => 'One zip file',
	);
	$rows  = '';
	foreach ( array_filter( $facts ) as $name => $value ) {
		$rows .= '<div><dt>' . esc_html( $name ) . '</dt><dd>' . esc_html( $value ) . '</dd></div>';
	}

	$about = '';
	foreach ( $more['about'] as $line ) {
		$about .= '<p>' . esc_html( $line ) . '</p>';
	}
	$inside = '';
	foreach ( $more['lists'] as $line ) {
		$inside .= '<li><strong>' . esc_html( $line[0] ) . '</strong><span>' . esc_html( $line[1] ) . '</span></li>';
	}
	$use = '';
	foreach ( $more['use'] as $line ) {
		$use .= '<li><strong>' . esc_html( $line[0] ) . '</strong><span>' . wp_kses( $line[1], $code ) . '</span></li>';
	}
	$notes = '';
	foreach ( $more['notes'] as $line ) {
		$notes .= '<li>' . esc_html( $line ) . '</li>';
	}

	$install = '';
	foreach ( $more['install'] as $line ) {
		$install .= '<li>' . wp_kses( $line, $code ) . '</li>';
	}
	$section = function ( $title, $in, $before = '', $after = '' ) {
		return '' === $in ? '' : '<section><h2>' . $title . '</h2>' . $before . $in . $after . '</section>';
	};

	$others = '';
	foreach ( array_slice( array_diff_key( pixelsloth_shop_listed(), array( $key => 1 ) ), 0, 3 ) as $other => $its ) {
		$others .= pixelsloth_shop_card( $other, $its, 'h3' );
	}

	return '<div class="ps-packtop"><a class="ps-back" href="' . esc_url( home_url( '/shop/' ) ) . '"><span aria-hidden="true">&larr;</span> All packs</a>' . pixelsloth_mine_link() . '</div>'
		. '<div class="ps-packpage ps-pack--' . esc_attr( $key ) . '" data-seen="' . esc_attr( $key ) . '" data-count="' . esc_url( rest_url( 'pixelsloth/v1/shop/seen' ) ) . '"' . pixelsloth_shop_glow( $pack ) . '>'
		. '<div class="ps-gallery"><div class="ps-stage">' . $slides . '</div><div class="ps-thumbs">' . $thumbs . '</div></div>'
		. '<aside class="ps-side"><p class="ps-pack-text">' . esc_html( $pack['text'] ) . '</p>' . pixelsloth_shop_price_html( $key, $pack ) . pixelsloth_shop_button( $key, $pack )
		. '<p class="ps-side-note">Pay with PayPal or a card. Your download is ready right after you pay.</p><dl>' . $rows . '</dl>'
		. '<a class="ps-discord" href="' . esc_url( pixelsloth_discord_invite() ) . '" target="_blank" rel="noopener">Questions? Ask on Discord</a></aside>'
		. '<div class="ps-info">' . $section( 'About this pack', $about ? $about : '<p>' . esc_html( $pack['text'] ) . '</p>' )
		. $section( 'What\'s included', $inside, '<ul class="ps-lines">', '</ul>' )
		. $section( 'What\'s new', $news, '<ul class="ps-lines">', '</ul>' )
		. $section( 'How to install', $install, '<ol class="ps-steps">', '</ol>' )
		. $section( 'How to use it', $use, '<ul class="ps-lines">', '</ul>' )
		. $section( 'Before you buy', ( $more['needs'] ? '<li>You need the ' . esc_html( $more['needs'] ) . ' installed and working' . ( 'fantasy_armor' === $key ? ', unless you set up the plain textures yourself' : '' ) . '.</li>' : '' ) . $notes . '<li>You can use and change the files for your own server. Please don\'t resell or share them.</li>', '<ul class="ps-dots">', '</ul>' ) . '</div></div>'
		. '<h2 class="ps-others">More packs</h2><div class="ps-packs">' . $others . '</div>';
}
