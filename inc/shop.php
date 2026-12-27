<?php
/**
 * Pack shop page (/shop/, templates/page-shop.html).
 *
 * [ps_shop] prints one card per pack, the how-to strip and the checkout window.
 * Payments, downloads and sales are in inc/shop-pay.php. Each pack's own page is in inc/shop-product.php.
 * The packs that come with the theme are below. Packs can also be added and changed on /staff/shop/ (inc/shop-staff.php), and those changes win.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Packs and changes saved on the staff shop page: packs (key => what's different) and order (list of keys). */
function pixelsloth_shop_saved() {
	$saved = get_option( 'pixelsloth_shop_packs', array() );
	return array_merge( array( 'packs' => array(), 'order' => array() ), is_array( $saved ) ? $saved : array() );
}

/** The public shop page or a pack's page. The staff shop page also has "shop" as its address, so it's left out here. */
function pixelsloth_is_shop_page() {
	return is_page( 'shop' ) && ! pixelsloth_is_staff_page();
}

/** The packs people can see in the shop. */
function pixelsloth_shop_listed() {
	return array_filter(
		pixelsloth_shop_packs(),
		function ( $pack ) {
			return empty( $pack['hidden'] );
		}
	);
}

/** Every pack, hidden ones too. $original leaves out the changes made on the staff shop page. */
function pixelsloth_shop_packs( $original = false ) {
	$packs = array(
		'mini_me_plushies' => array(
			'name'   => 'Mini Me Plushies',
			'price'  => '3.99',
			'badge'  => 'New',
			'text'   => 'Turn any Minecraft skin into a plushie for your server. No modeling needed.',
			'inside' => array( '50 plushie slots', 'Any 64x64 skin', 'Set up for Nexo' ),
		),
		'rank_tags_v2' => array(
			'name'   => 'Rank Tags V2',
			'price'  => '3.99',
			'badge'  => 'New',
			'text'   => 'A rank tag for everyone on your server, from Owner and Admin to VIP, Media and Booster.',
			'inside' => array( '32 rank tags', 'Set up for Nexo' ),
		),
		'wolf_armor'    => array(
			'name'   => 'Wolf Armor & Cosmetics',
			'price'  => '3.99',
			'text'   => 'A wolf themed armor set, plus a wolf hat and wolf tail to match.',
			'inside' => array( 'Full armor set', 'Wolf hat', 'Wolf tail', 'Set up for Nexo' ),
		),
		'fantasy_armor' => array(
			'name'   => 'Fantasy Armor Pack',
			'price'  => '3.99',
			'text'   => 'Three full armor sets for your server: Flower, Knight and Golden.',
			'inside' => array( '3 full armor sets', '12 item icons', 'Set up for Nexo' ),
		),
		'crate_keys'    => array(
			'name'   => 'Crate Key Pack',
			'price'  => '1.99',
			'text'   => '10 matching pixel art crate keys in 10 colors.',
			'inside' => array( '10 crate keys', 'Set up for Nexo' ),
		),
		'rank_tags'     => array(
			'name'   => 'In-Game Rank Pack',
			'price'  => '1.99',
			'text'   => '13 clean pixel art rank tags for your staff and players.',
			'inside' => array( '13 rank tags', 'Set up for Nexo' ),
		),
	);
	if ( $original ) {
		return $packs;
	}
	$saved = pixelsloth_shop_saved();
	foreach ( $saved['packs'] as $key => $mine ) {
		if ( isset( $packs[ $key ] ) || ! empty( $mine['custom'] ) ) {
			$packs[ $key ] = array_merge( $packs[ $key ] ?? array( 'price' => '0.00' ), $mine );
		}
	}
	// Prices changed on the staff shop page win over the ones above.
	foreach ( pixelsloth_shop_settings()['prices'] as $key => $price ) {
		if ( isset( $packs[ $key ] ) ) {
			$packs[ $key ]['price'] = $price;
		}
	}
	// New packs from a theme update come first, then the order picked on the staff shop page.
	$first = array_diff_key( $packs, array_flip( $saved['order'] ) );
	return $saved['order'] ? $first + array_replace( array_intersect_key( array_flip( $saved['order'] ), $packs ), array_diff_key( $packs, $first ) ) : $packs;
}

/** Load the shop's styles and script. */
function pixelsloth_shop_assets() {
	$version = wp_get_theme()->get( 'Version' );
	wp_enqueue_style( 'pixelsloth-shop', get_theme_file_uri( 'assets/shop.css' ), array( 'pixelsloth-style' ), $version );
	wp_enqueue_script( 'pixelsloth-shop', get_theme_file_uri( 'assets/shop.js' ), pixelsloth_mine_visible() ? array( 'pixelsloth-account' ) : array(), $version, array( 'strategy' => 'defer', 'in_footer' => true ) );
}

/** The address of a file in the theme. Browsers keep files for a year. The mark at the end comes from the file itself, so they fetch it again only when it changed. */
function pixelsloth_shop_asset( $file ) {
	static $marks = array();
	if ( ! isset( $marks[ $file ] ) ) {
		$marks[ $file ] = substr( md5_file( get_theme_file_path( $file ) ), 0, 8 );
	}
	return add_query_arg( 'ver', $marks[ $file ], get_theme_file_uri( $file ) );
}

/** One picture from assets/shop. */
function pixelsloth_shop_img( $file, $class = '', $alt = '' ) {
	return '<img class="' . esc_attr( $class ) . '" src="' . esc_url( pixelsloth_shop_asset( 'assets/shop/' . $file ) ) . '" alt="' . esc_attr( $alt ) . '" loading="lazy" decoding="async" draggable="false">';
}

/** A pack's picture for the checkout, share previews and Discord: array( address, width, height ). */
function pixelsloth_shop_picture( $key ) {
	$id = pixelsloth_shop_packs()[ $key ]['picture'] ?? 0;
	if ( $id ) {
		$img = wp_get_attachment_image_src( $id, 'image/gif' === get_post_mime_type( $id ) ? 'full' : 'large' );
		if ( $img ) {
			return array( $img[0], $img[1], $img[2] );
		}
	}
	$file = is_file( get_theme_file_path( "assets/shop/$key.webp" ) ) ? "assets/shop/$key.webp" : 'assets/share-default.jpg';
	$size = getimagesize( get_theme_file_path( $file ) );
	return array( pixelsloth_shop_asset( $file ), $size[0], $size[1] );
}

/** The style that gives an added pack its own color. */
function pixelsloth_shop_glow( $pack ) {
	return empty( $pack['color'] ) ? '' : ' style="--a: ' . esc_attr( $pack['color'] ) . '"';
}

/** A model that turns on its own and can be dragged round. 16 pictures side by side in one file. */
function pixelsloth_shop_spin( $name, $class = '' ) {
	$size = getimagesize( get_theme_file_path( 'assets/shop/spin-' . $name . '.webp' ) );
	return '<span class="ps-spin ' . esc_attr( trim( 'is-' . $name . ' ' . $class ) ) . '" style="--ar:' . (int) ( $size[0] / 16 ) . '/' . (int) $size[1] . '" data-spin aria-hidden="true">' . pixelsloth_shop_img( 'spin-' . $name . '.webp' ) . '</span>';
}

/** The moving picture for a pack: the real items on a coloured frame. */
function pixelsloth_shop_art( $key ) {
	$pack = pixelsloth_shop_packs()[ $key ];
	if ( ! empty( $pack['picture'] ) || ! empty( $pack['custom'] ) ) {
		// An uploaded thumbnail. A square one is shown whole, with a blurred copy filling the sides.
		$pic  = pixelsloth_shop_picture( $key );
		$back = empty( $pack['picture'] ) ? '' : wp_get_attachment_image_url( $pack['picture'], 'medium' );
		$wide = $pic[2] && $pic[1] / $pic[2] > 1.4 && $pic[1] / $pic[2] < 1.6;
		return '<div class="ps-art ps-art--pic">' . ( $wide || ! $back ? '' : '<img class="ps-art-back" src="' . esc_url( $back ) . '" alt="" loading="lazy" decoding="async" draggable="false">' ) . '<img src="' . esc_url( $pic[0] ) . '" alt="" loading="lazy" decoding="async" draggable="false"' . ( $wide ? ' class="is-wide"' : '' ) . '></div>';
	}
	$rows = function ( $prefix, $count ) {
		$out = '';
		for ( $i = 0; $i < $count; $i++ ) {
			$size = getimagesize( get_theme_file_path( "assets/shop/$prefix-$i.webp" ) );
			$out .= '<img src="' . esc_url( pixelsloth_shop_asset( "assets/shop/$prefix-$i.webp" ) ) . '" alt="" loading="lazy" decoding="async" draggable="false" style="--w:' . round( $size[0] / 5.3, 1 ) . ';--i:' . $i . '">';
		}
		return $out;
	};
	switch ( $key ) {
		case 'rank_tags_v2':
			$in = '<span class="ps-rows">' . $rows( 'v2', 8 ) . '</span>' . pixelsloth_shop_img( 'title-v2.webp', 'ps-art-title' );
			break;
		case 'rank_tags':
			$in = '<span class="ps-rows">' . $rows( 'v1', 4 ) . '</span>' . pixelsloth_shop_img( 'title-v1.webp', 'ps-art-title' );
			break;
		case 'crate_keys':
			$in = '<span class="ps-keys">' . $rows( 'key', 10 ) . '</span>' . pixelsloth_shop_img( 'title-keys.webp', 'ps-art-title' );
			break;
		case 'wolf_armor':
			$in = '<span class="ps-models">' . pixelsloth_shop_spin( 'hat', 'is-small' ) . pixelsloth_shop_spin( 'wolf' ) . pixelsloth_shop_spin( 'tail', 'is-small' ) . '</span>' . pixelsloth_shop_img( 'title-wolf.webp', 'ps-art-title' );
			break;
		case 'mini_me_plushies':
			$in = '<span class="ps-models">' . pixelsloth_shop_spin( 'frog', 'is-small' ) . pixelsloth_shop_spin( 'steve' ) . pixelsloth_shop_spin( 'robot', 'is-small' ) . '</span>' . pixelsloth_shop_img( 'title-plushies.webp', 'ps-art-title' );
			break;
		default:
			$in = '<span class="ps-models">' . pixelsloth_shop_spin( 'flower' ) . pixelsloth_shop_spin( 'knight' ) . pixelsloth_shop_spin( 'golden' ) . '</span>' . pixelsloth_shop_img( 'title-fantasy.webp', 'ps-art-title' );
	}
	return '<div class="ps-art ps-art--' . esc_attr( $key ) . '">' . $in . '</div>';
}

/** The price, with the old price crossed out during a sale. */
function pixelsloth_shop_price_html( $key, $pack ) {
	$price = pixelsloth_shop_price( $key );
	return '<p class="ps-price">$' . esc_html( $price ) . ( $price !== $pack['price'] ? ' <s>$' . esc_html( $pack['price'] ) . '</s>' : '' ) . '</p>';
}

/** The Buy now button. It opens the checkout window (assets/shop.js). */
function pixelsloth_shop_button( $key, $pack ) {
	return '<button type="button" class="wp-element-button ps-pack-btn" data-pack="' . esc_attr( $key ) . '" data-name="' . esc_attr( $pack['name'] ) . '" data-price="' . esc_attr( pixelsloth_shop_price( $key ) ) . '" data-img="' . esc_url( pixelsloth_shop_picture( $key )[0] ) . '"' . ( pixelsloth_shop_can_buy( $key ) ? '>Buy now' : ' disabled>Coming soon' ) . '</button>';
}

/** One pack in the grid. The whole box links to the pack's page. */
function pixelsloth_shop_card( $key, $pack, $tag = 'h2' ) {
	$list = '';
	foreach ( $pack['inside'] as $line ) {
		$list .= '<li>' . esc_html( $line ) . '</li>';
	}
	return '<article class="ps-pack ps-pack--' . esc_attr( $key ) . '" id="' . esc_attr( str_replace( '_', '-', $key ) ) . '"' . pixelsloth_shop_glow( $pack ) . '>' . pixelsloth_shop_art( $key )
		. '<div class="ps-pack-body"><' . $tag . ' class="ps-pack-name"><a href="' . esc_url( pixelsloth_shop_url( $key ) ) . '">' . esc_html( $pack['name'] ) . '</a>' . ( empty( $pack['badge'] ) ? '' : ' <span class="ps-pack-badge">' . esc_html( $pack['badge'] ) . '</span>' ) . '</' . $tag . '>'
		. '<p class="ps-pack-text">' . esc_html( $pack['text'] ) . '</p><ul class="ps-checks">' . $list . '</ul>'
		. '<div class="ps-pack-buy">' . pixelsloth_shop_price_html( $key, $pack ) . '<span class="ps-pack-more" aria-hidden="true">More details</span>' . pixelsloth_shop_button( $key, $pack ) . '</div></div></article>';
}

/** The checkout window. */
function pixelsloth_shop_window() {
	return '<dialog class="ps-buy" data-api="' . esc_url( rest_url( 'pixelsloth/v1/shop/' ) ) . '" data-nonce="' . ( is_user_logged_in() ? esc_attr( wp_create_nonce( 'wp_rest' ) ) : '' ) . '" data-discord="' . esc_url( pixelsloth_discord_invite() ) . '" data-mine="' . ( pixelsloth_mine_visible() ? esc_url( pixelsloth_mine_url() ) : '' ) . '" aria-labelledby="ps-buy-title"><button type="button" class="ps-buy-x" aria-label="Close">&times;</button><div class="ps-buy-in"></div></dialog>';
}

add_shortcode(
	'ps_shop',
	function () {
		pixelsloth_shop_assets();
		if ( ! pixelsloth_shop_visible() ) {
			return '<div class="ps-shop-soon"><span class="ps-sloth" data-mood="wave"></span><h2>The shop opens soon</h2><p>I\'m still stocking the shelves. Join my Discord to hear when it opens.</p><a class="wp-element-button" href="' . esc_url( pixelsloth_discord_invite() ) . '">Join the Discord</a></div>';
		}
		$status = pixelsloth_shop_settings()['status'];
		$packs  = pixelsloth_shop_listed();

		$out = 'open' === $status ? '' : '<p class="ps-shop-note">' . ( 'test' === $status ? 'Test mode: only you can see this page, and PayPal uses play money.' : 'The shop is closed. Only you can see this page.' ) . ' <a href="' . esc_url( pixelsloth_shop_staff_url() ) . '">Change it on your staff shop page</a></p>';
		if ( pixelsloth_shop_current() ) {
			return $out . pixelsloth_shop_product( pixelsloth_shop_current() ) . pixelsloth_shop_window();
		}

		// The packs.
		$link = pixelsloth_mine_link();
		$out .= ( $link ? '<p class="ps-mine-bar">Bought something before? ' . $link . '</p>' : '' ) . '<div class="ps-packs">';
		$n = 0;
		foreach ( $packs as $key => $pack ) {
			$card = pixelsloth_shop_card( $key, $pack );
			$out .= $n++ < 3 ? str_replace( ' loading="lazy"', '', $card ) : $card; // The first row loads right away, the rest when it's scrolled to.
		}
		// Custom work sits in the last box.
		$out .= '<article class="ps-pack ps-pack--custom"><div class="ps-art ps-art--custom"><span class="ps-sloth" data-mood="wave"></span>' . pixelsloth_shop_img( 'title-custom.webp', 'ps-art-title' ) . '</div>'
			. '<div class="ps-pack-body"><h2>Want your own?</h2><p class="ps-pack-text">I make custom models, armor, skins and tags to match your server.</p>'
			. '<div class="ps-pack-buy"><a class="ps-discord" href="' . esc_url( pixelsloth_discord_invite() ) . '" target="_blank" rel="noopener"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 2h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-5l-5 4v-4H4a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm2 5.2v2.6h2.4V7.2zm5.6 0v2.6H14V7.2z"/></svg>Discord</a><a class="wp-element-button ps-pack-btn" href="' . esc_url( home_url( '/commission-info/' ) ) . '">How to order</a></div></div></article></div>';

		// How it works.
		$out .= '<ol class="ps-how">';
		foreach ( array(
			array( 'bag', 'Pick your pack', 'Press Buy now on the one you like.' ),
			array( 'coin', 'Pay with PayPal', 'Use your account, or a debit or credit card.' ),
			array( 'down', 'Download it', 'Your zip is ready right here on the page.' ),
		) as $step ) {
			$out .= '<li>' . pixelsloth_shop_img( 'i-' . $step[0] . '.png' ) . '<div><strong>' . esc_html( $step[1] ) . '</strong><span>' . esc_html( $step[2] ) . '</span></div></li>';
		}
		$out .= '</ol>';

		return $out . pixelsloth_shop_window();
	}
);
