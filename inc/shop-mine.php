<?php
/**
 * My Packs (/my-packs/, templates/page-my-packs.html): buyers sign in with Discord and download everything they bought.
 *
 * Buyers don't get a WordPress account. After Discord says who they are, their browser gets a random code in a cookie,
 * and this site remembers which Discord account that code belongs to.
 *
 * A pack belongs to someone when:
 *   - they were signed in when they bought it here, or added the order later with its order number (order meta _ps_buyer), or
 *   - they bought it from the Discord bot, which sends its list of buyers here (option pixelsloth_bot_buyers).
 *
 * WordPress.com shows visitors saved copies of pages, so the page itself is the same for everyone.
 * Everything personal is fetched by assets/account.js with POST requests, which are never saved.
 *
 * assets/account.js: signing in, the account menu in the header, and adding packs bought in this browser. assets/shop-mine.js: the page.
 */

defined( 'ABSPATH' ) || exit;

const PIXELSLOTH_BUYER_COOKIE = 'ps_buyer';
const PIXELSLOTH_BUYER_DAYS   = 30; // How long someone stays signed in.

/** Are the Discord keys filled in? */
function pixelsloth_mine_ready() {
	$set = pixelsloth_shop_settings();
	return $set['discord_id'] && $set['discord_secret'];
}

/** Can this visitor see My Packs and the links to it? Until it's turned on, only administrators can. */
function pixelsloth_mine_visible() {
	return pixelsloth_mine_ready() && ( pixelsloth_shop_settings()['mine'] || current_user_can( 'manage_options' ) );
}

function pixelsloth_mine_url() {
	return home_url( '/my-packs/' );
}

/** Where Discord sends people back to. This exact address has to be in the Discord app's settings. */
function pixelsloth_mine_redirect() {
	return rest_url( 'pixelsloth/v1/buyer/back' );
}

/* ---------- Who is signed in ---------- */

function pixelsloth_buyer_cookie( $name, $value, $seconds ) {
	setcookie(
		$name,
		$value,
		array(
			'expires'  => time() + $seconds,
			'path'     => '/',
			'secure'   => is_ssl(),
			'httponly' => true,  // Scripts on the page can't read it.
			'samesite' => 'Lax', // Other websites can't send requests with it.
		)
	);
}

/** The name this site keeps a sign-in under. Only a scrambled copy of the code is saved. */
function pixelsloth_buyer_session() {
	$code = isset( $_COOKIE[ PIXELSLOTH_BUYER_COOKIE ] ) ? sanitize_text_field( wp_unslash( $_COOKIE[ PIXELSLOTH_BUYER_COOKIE ] ) ) : '';
	return preg_match( '/^[a-f0-9]{64}$/', $code ) ? 'ps_buyer_' . hash( 'sha256', $code ) : '';
}

/** The signed-in buyer: array( id, name ), or null. The ID is their Discord account's number. */
function pixelsloth_buyer() {
	$session = pixelsloth_buyer_session();
	$buyer   = $session ? get_transient( $session ) : null;
	return is_array( $buyer ) && ! empty( $buyer['id'] ) ? $buyer : null;
}

/* ---------- What they own ---------- */

/** Everything a buyer owns: pack => array( time bought, order ID or 0 when it came from the Discord bot ). */
function pixelsloth_buyer_packs( $id ) {
	$own = array();
	foreach ( pixelsloth_bot_buyers()[ $id ] ?? array() as $order ) {
		$own[ $order['pack'] ] = array( max( $order['time'], $own[ $order['pack'] ][0] ?? 0 ), 0 );
	}
	foreach ( pixelsloth_buyer_orders( $id ) as $order ) {
		if ( (int) get_post_meta( $order->ID, '_ps_until', true ) ) { // 0 = turned off on the staff shop page.
			$own[ get_post_meta( $order->ID, '_ps_pack', true ) ] = array( get_post_time( 'U', true, $order ), $order->ID );
		}
	}
	return array_intersect_key( $own, pixelsloth_shop_packs() );
}

/** A buyer's website orders, oldest first. */
function pixelsloth_buyer_orders( $id ) {
	return get_posts(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'numberposts' => -1,
			'order'       => 'ASC',
			'meta_key'    => '_ps_buyer', // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'  => $id, // phpcs:ignore WordPress.DB.SlowDBQuery
		)
	);
}

/** Everything a buyer paid for, newest first, for the purchase history. */
function pixelsloth_buyer_history( $id ) {
	$packs = pixelsloth_shop_packs();
	$list  = array();
	foreach ( pixelsloth_bot_buyers()[ $id ] ?? array() as $order ) {
		$list[] = array(
			'time'   => $order['time'],
			'name'   => $packs[ $order['pack'] ]['name'] ?? $order['name'],
			'price'  => $order['price'],
			'number' => $order['id'],
			'from'   => 'Discord',
			'note'   => '',
		);
	}
	foreach ( pixelsloth_buyer_orders( $id ) as $order ) {
		$list[] = array(
			'time'   => (int) get_post_time( 'U', true, $order ),
			'name'   => $packs[ get_post_meta( $order->ID, '_ps_pack', true ) ]['name'] ?? $order->post_title,
			'price'  => get_post_meta( $order->ID, '_ps_amount', true ),
			'number' => pixelsloth_shop_number( $order ),
			'from'   => 'Website',
			'note'   => ! (int) get_post_meta( $order->ID, '_ps_until', true ) ? 'Turned off' : ( 'test' === get_post_meta( $order->ID, '_ps_mode', true ) ? 'Test' : '' ),
		);
	}
	usort(
		$list,
		function ( $a, $b ) {
			return $b['time'] <=> $a['time'];
		}
	);
	foreach ( $list as $i => $row ) {
		$list[ $i ]['date']  = wp_date( 'j M Y', $row['time'] );
		$list[ $i ]['price'] = (float) $row['price'] > 0 ? '$' . number_format( (float) $row['price'], 2 ) : 'Free';
	}
	return $list;
}

/** Buyers from the Discord bot: Discord ID => list of array( pack, name, time, price, id ). */
function pixelsloth_bot_buyers() {
	$saved = get_option( 'pixelsloth_bot_buyers', array() );
	return is_array( $saved ) ? $saved : array();
}

/** What the page shows for a signed-in buyer. */
function pixelsloth_buyer_answer( $buyer, $said = '' ) {
	$packs = pixelsloth_shop_packs();
	$got   = (array) get_option( 'pixelsloth_buyer_' . $buyer['id'], array() );
	$list  = array();
	foreach ( pixelsloth_buyer_packs( $buyer['id'] ) as $key => $mine ) {
		$updates = $packs[ $key ]['updates'] ?? array();
		$last    = end( $updates );
		$list[]  = array(
			'key'     => $key,
			'name'    => $packs[ $key ]['name'],
			'img'     => pixelsloth_shop_picture( $key )[0],
			'page'    => empty( $packs[ $key ]['hidden'] ) ? pixelsloth_shop_url( $key ) : '',
			'bought'  => wp_date( 'j M Y', $mine[0] ),
			'from'    => $mine[1] ? 'website' : 'discord',
			'version' => $last ? $last['version'] . ', ' . wp_date( 'j M Y', $last['time'] ) : '',
			// New since they last downloaded it here, or since they bought it.
			'fresh'   => $last && $last['time'] > max( $mine[0], (int) ( $got[ $key ] ?? 0 ) ),
			'news'    => $last ? $last['text'] : '',
			'zip'     => pixelsloth_shop_file( $key ) ? add_query_arg( array( 'action' => 'ps_my_zip', 'pack' => $key ), admin_url( 'admin-post.php' ) ) : '',
			'time'    => $mine[0],
		);
	}
	usort(
		$list,
		function ( $a, $b ) {
			return $b['time'] <=> $a['time'];
		}
	);
	return array( 'in' => true, 'name' => $buyer['name'], 'packs' => $list, 'orders' => pixelsloth_buyer_history( $buyer['id'] ), 'said' => $said );
}

/* ---------- Requests from the page ---------- */

/** Only accept requests that come from this website's own pages. */
function pixelsloth_buyer_same_site( WP_REST_Request $request ) {
	$from = wp_parse_url( (string) $request->get_header( 'origin' ), PHP_URL_HOST );
	return ! $request->get_header( 'origin' ) || wp_parse_url( home_url(), PHP_URL_HOST ) === $from;
}

/** Answers here are personal, so nothing may keep a copy. */
function pixelsloth_buyer_private( $data, $status = 200, $headers = array() ) {
	return new WP_REST_Response( $data, $status, $headers + array( 'Cache-Control' => 'no-store, private' ) );
}

add_action(
	'rest_api_init',
	function () {
		foreach ( array( 'me', 'login', 'claim', 'out' ) as $step ) {
			register_rest_route(
				'pixelsloth/v1',
				'/buyer/' . $step,
				array(
					'methods'             => 'POST',
					'callback'            => 'pixelsloth_buyer_' . $step,
					'permission_callback' => 'pixelsloth_buyer_same_site',
				)
			);
		}
		register_rest_route(
			'pixelsloth/v1',
			'/buyer/back',
			array(
				'methods'             => 'GET',
				'callback'            => 'pixelsloth_buyer_back',
				'permission_callback' => '__return_true', // Checks the code from Discord itself.
			)
		);
		register_rest_route(
			'pixelsloth/v1',
			'/bot/pack-buyers',
			array(
				'methods'             => 'POST',
				'callback'            => 'pixelsloth_bot_save_buyers',
				'permission_callback' => 'pixelsloth_bot_check_key',
			)
		);
	}
);

function pixelsloth_buyer_me() {
	$buyer = pixelsloth_buyer();
	return pixelsloth_buyer_private( $buyer ? pixelsloth_buyer_answer( $buyer ) : array( 'in' => false ) );
}

/** Sign in, step 1: send back the address of Discord's own sign-in page. */
function pixelsloth_buyer_login( WP_REST_Request $request ) {
	if ( ! pixelsloth_mine_ready() ) {
		return pixelsloth_shop_error( 'off', 'Signing in isn\'t set up yet.', 503 );
	}
	// Discord sends this code back. If it doesn't match the cookie, someone else started this sign-in.
	$state = bin2hex( random_bytes( 20 ) );
	pixelsloth_buyer_cookie( 'ps_buyer_state', $state, 10 * MINUTE_IN_SECONDS );
	// The page to go back to afterwards. Only pages of this website: it's always added behind this site's own address.
	$back = (string) $request['back'];
	if ( preg_match( '#^/(?![/\\\\])[\w\-./?=&]{0,200}$#', $back ) ) {
		set_transient( 'ps_buyer_go_' . $state, $back, 10 * MINUTE_IN_SECONDS );
	}
	return pixelsloth_buyer_private(
		array(
			'url' => 'https://discord.com/oauth2/authorize?' . http_build_query(
				array(
					'response_type' => 'code',
					'client_id'     => pixelsloth_shop_settings()['discord_id'],
					'scope'         => 'identify', // Name and account number. No email, messages or servers.
					'redirect_uri'  => pixelsloth_mine_redirect(),
					'state'         => $state,
				),
				'',
				'&',
				PHP_QUERY_RFC3986
			),
		)
	);
}

/** Sign in, step 2: the buyer is back from Discord. Ask Discord who they are and remember them. */
function pixelsloth_buyer_back( WP_REST_Request $request ) {
	$state = isset( $_COOKIE['ps_buyer_state'] ) ? sanitize_text_field( wp_unslash( $_COOKIE['ps_buyer_state'] ) ) : '';
	$back  = $state ? get_transient( 'ps_buyer_go_' . $state ) : '';
	delete_transient( 'ps_buyer_go_' . $state );
	$go = function ( $how ) use ( $back ) {
		return pixelsloth_buyer_private( null, 302, array( 'Location' => add_query_arg( 'signin', $how, $back ? home_url( $back ) : pixelsloth_mine_url() ) ) );
	};
	pixelsloth_buyer_cookie( 'ps_buyer_state', '', -DAY_IN_SECONDS );
	if ( '' === $state || ! hash_equals( $state, (string) $request['state'] ) ) {
		return $go( 'again' );
	}
	if ( ! $request['code'] ) { // They pressed Cancel.
		return $go( 'cancelled' );
	}
	$set = pixelsloth_shop_settings();
	$res = wp_remote_post(
		'https://discord.com/api/oauth2/token',
		array(
			'timeout' => 20,
			'body'    => array(
				'client_id'     => $set['discord_id'],
				'client_secret' => $set['discord_secret'],
				'grant_type'    => 'authorization_code',
				'code'          => (string) $request['code'],
				'redirect_uri'  => pixelsloth_mine_redirect(),
			),
		)
	);
	$token = is_wp_error( $res ) ? '' : ( json_decode( wp_remote_retrieve_body( $res ), true )['access_token'] ?? '' );
	if ( ! $token ) {
		return $go( 'failed' );
	}
	$res  = wp_remote_get(
		'https://discord.com/api/users/@me',
		array(
			'timeout' => 20,
			'headers' => array( 'Authorization' => 'Bearer ' . $token ),
		)
	);
	$user = is_wp_error( $res ) || 200 !== wp_remote_retrieve_response_code( $res ) ? array() : (array) json_decode( wp_remote_retrieve_body( $res ), true );
	$id   = (string) ( $user['id'] ?? '' );
	if ( ! preg_match( '/^\d{15,21}$/', $id ) ) {
		return $go( 'failed' );
	}
	// The Discord token isn't needed any more, so it isn't kept.
	$name = trim( sanitize_text_field( (string) ( $user['global_name'] ?? '' ) ) );
	$name = '' === $name ? sanitize_text_field( (string) ( $user['username'] ?? '' ) ) : $name;
	$code = bin2hex( random_bytes( 32 ) );
	set_transient( 'ps_buyer_' . hash( 'sha256', $code ), array( 'id' => $id, 'name' => $name ), PIXELSLOTH_BUYER_DAYS * DAY_IN_SECONDS );
	pixelsloth_buyer_cookie( PIXELSLOTH_BUYER_COOKIE, $code, PIXELSLOTH_BUYER_DAYS * DAY_IN_SECONDS );
	return $go( 'ok' );
}

function pixelsloth_buyer_out() {
	$session = pixelsloth_buyer_session();
	if ( $session ) {
		delete_transient( $session );
	}
	pixelsloth_buyer_cookie( PIXELSLOTH_BUYER_COOKIE, '', -DAY_IN_SECONDS );
	return pixelsloth_buyer_private( array( 'in' => false ) );
}

/** Add an older website order, with its order number, its PayPal receipt number or its download link. */
function pixelsloth_buyer_claim( WP_REST_Request $request ) {
	$buyer = pixelsloth_buyer();
	if ( ! $buyer ) {
		return pixelsloth_shop_error( 'signin', 'Please sign in again first.', 401 );
	}
	if ( pixelsloth_shop_too_many( 'claim' ) ) {
		return pixelsloth_shop_error( 'busy', 'That\'s a lot of tries. Please wait 10 minutes.', 429 );
	}
	$order = pixelsloth_shop_find_order( trim( (string) $request['number'] ) );
	if ( ! $order ) {
		return pixelsloth_shop_error( 'order', 'I couldn\'t find an order with that number. Check it for typos, or message me on Discord and I\'ll add it for you.', 404 );
	}
	if ( ! (int) get_post_meta( $order->ID, '_ps_until', true ) ) {
		return pixelsloth_shop_error( 'order', 'That order was turned off. Message me on Discord if that\'s a mistake.', 403 );
	}
	add_post_meta( $order->ID, '_ps_buyer', $buyer['id'], true ); // Does nothing when the order already has an owner.
	if ( get_post_meta( $order->ID, '_ps_buyer', true ) !== $buyer['id'] ) {
		return pixelsloth_shop_error( 'order', 'That order is already in someone else\'s My Packs. If it\'s yours, message me on Discord.', 409 );
	}
	update_post_meta( $order->ID, '_ps_buyer_name', wp_slash( $buyer['name'] ) );
	return pixelsloth_buyer_private( pixelsloth_buyer_answer( $buyer, $order->post_title . ' is in your packs now.' ) );
}

/** Find a website order by what a buyer typed. */
function pixelsloth_shop_find_order( $typed ) {
	if ( false !== strpos( $typed, 'ps_shop_zip' ) ) { // A download link.
		parse_str( (string) wp_parse_url( $typed, PHP_URL_QUERY ), $link );
		$order = get_post( absint( $link['order'] ?? 0 ) );
		$key   = isset( $link['key'] ) && is_string( $link['key'] ) ? $link['key'] : '';
		return $order && 'ps_shop_order' === $order->post_type && '' !== $key && hash_equals( (string) get_post_meta( $order->ID, '_ps_key', true ), $key ) ? $order : null;
	}
	$number = preg_replace( '/[^A-Z0-9]/', '', strtoupper( $typed ) );
	if ( strlen( $number ) < 12 || strlen( $number ) > 36 ) {
		return null;
	}
	$mine  = 14 === strlen( $number ) && 0 === strpos( $number, 'PS' );
	$found = get_posts(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'numberposts' => 1,
			'meta_key'    => $mine ? '_ps_code' : '_ps_capture', // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'  => $mine ? 'PS-' . implode( '-', str_split( substr( $number, 2 ), 4 ) ) : $number, // phpcs:ignore WordPress.DB.SlowDBQuery
		)
	);
	return $found ? $found[0] : null;
}

/** A new order number, like PS-7KQM-X2FD-9HTR. Buyers see it after paying and as "Invoice ID" in their PayPal email. */
function pixelsloth_shop_new_code() {
	$letters = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // Without 0, O, 1 and I, which look alike.
	$code    = '';
	for ( $i = 0; $i < 12; $i++ ) {
		$code .= $letters[ random_int( 0, 31 ) ];
	}
	return 'PS-' . implode( '-', str_split( $code, 4 ) );
}

/** The Discord bot sends its whole list of buyers. It replaces the list from last time. */
function pixelsloth_bot_save_buyers( WP_REST_Request $request ) {
	$orders = $request['orders'];
	if ( ! is_array( $orders ) ) {
		return new WP_Error( 'ps_shop_buyers', 'The list of orders is missing.', array( 'status' => 400 ) );
	}
	$names = array();
	$packs = pixelsloth_shop_packs();
	foreach ( $packs as $key => $pack ) {
		$names[ strtolower( $pack['name'] ) ] = $key;
	}
	$list    = array();
	$unknown = array();
	foreach ( $orders as $order ) {
		$user = isset( $order['user'] ) ? (string) $order['user'] : '';
		$key  = isset( $order['pack'] ) ? sanitize_key( (string) $order['pack'] ) : '';
		$name = isset( $order['name'] ) ? sanitize_text_field( (string) $order['name'] ) : $key;
		if ( ! preg_match( '/^\d{15,21}$/', $user ) ) {
			continue;
		}
		if ( ! isset( $packs[ $key ] ) ) { // The bot can have its own short name for a pack.
			$key = $names[ strtolower( $name ) ] ?? '';
		}
		if ( '' === $key ) { // Still shows in the purchase history, but there's no zip here to download.
			$unknown[ $name ] = $name;
		}
		$list[ $user ][] = array(
			'pack'  => $key,
			'name'  => $name,
			'time'  => absint( $order['time'] ?? 0 ),
			'price' => number_format( (float) ( $order['price'] ?? 0 ), 2, '.', '' ),
			'id'    => sanitize_text_field( (string) ( $order['id'] ?? '' ) ),
		);
	}
	update_option( 'pixelsloth_bot_buyers', $list, false );
	return pixelsloth_buyer_private( array( 'buyers' => count( $list ), 'unknown' => array_values( $unknown ) ) );
}

/* ---------- Downloading ---------- */

function pixelsloth_buyer_send_zip() {
	pixelsloth_never_save();
	nocache_headers();
	$buyer = pixelsloth_buyer();
	if ( ! $buyer ) {
		wp_safe_redirect( pixelsloth_mine_url() );
		exit;
	}
	$key = sanitize_key( wp_unslash( $_GET['pack'] ?? '' ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- only downloads the buyer's own pack.
	$own = pixelsloth_buyer_packs( $buyer['id'] );
	if ( ! isset( $own[ $key ] ) ) {
		wp_die( 'This pack isn\'t in your packs. <a href="' . esc_url( pixelsloth_mine_url() ) . '">Go to My Packs</a>', 'My Packs', array( 'response' => 403 ) );
	}
	if ( ! pixelsloth_shop_file( $key ) ) {
		wp_die( 'The zip is missing right now. <a href="' . esc_url( pixelsloth_discord_invite() ) . '">Message me on Discord</a> and I\'ll sort it out.', 'My Packs', array( 'response' => 503 ) );
	}
	$got         = (array) get_option( 'pixelsloth_buyer_' . $buyer['id'], array() );
	$got[ $key ] = time();
	update_option( 'pixelsloth_buyer_' . $buyer['id'], $got, false );
	if ( $own[ $key ][1] ) {
		update_post_meta( $own[ $key ][1], '_ps_downloads', 1 + (int) get_post_meta( $own[ $key ][1], '_ps_downloads', true ) );
	}
	pixelsloth_shop_stream_zip( $key );
}
add_action( 'admin_post_ps_my_zip', 'pixelsloth_buyer_send_zip' );
add_action( 'admin_post_nopriv_ps_my_zip', 'pixelsloth_buyer_send_zip' );

/* ---------- The page ---------- */

/** Make the page the first time. Updating it also clears the saved copy visitors see. */
function pixelsloth_mine_refresh_page() {
	$page = get_page_by_path( 'my-packs' );
	if ( $page ) {
		wp_update_post( array( 'ID' => $page->ID ) );
	} elseif ( pixelsloth_mine_ready() ) {
		wp_insert_post(
			array(
				'post_type'   => 'page',
				'post_status' => 'publish',
				'post_title'  => 'My Packs',
				'post_name'   => 'my-packs',
			)
		);
	}
}

add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! pixelsloth_mine_visible() ) {
			if ( is_page( 'my-packs' ) ) {
				pixelsloth_shop_assets();
			}
			return;
		}
		$version = wp_get_theme()->get( 'Version' );
		$when    = array( 'strategy' => 'defer', 'in_footer' => true );
		wp_enqueue_style( 'pixelsloth-account', get_theme_file_uri( 'assets/account.css' ), array( 'pixelsloth-style' ), $version );
		wp_enqueue_script( 'pixelsloth-account', get_theme_file_uri( 'assets/account.js' ), array(), $version, $when );
		wp_add_inline_script(
			'pixelsloth-account',
			'window.psAccountData = ' . wp_json_encode(
				array(
					'api'     => rest_url( 'pixelsloth/v1/buyer/' ),
					'mine'    => pixelsloth_mine_url(),
					'shop'    => home_url( '/shop/' ),
					'discord' => pixelsloth_discord_invite(),
					'staff'   => is_user_logged_in() ? '' : wp_login_url( pixelsloth_staff_url() ),
				)
			) . ';',
			'before'
		);
		if ( is_page( 'my-packs' ) ) {
			wp_enqueue_style( 'pixelsloth-shop', get_theme_file_uri( 'assets/shop.css' ), array( 'pixelsloth-style' ), $version );
			wp_enqueue_script( 'pixelsloth-shop-mine', get_theme_file_uri( 'assets/shop-mine.js' ), array( 'pixelsloth-account' ), $version, $when );
		}
	}
);

// The account button goes at the end of the header, also when the header was saved in the Site Editor. assets/account.js fills its menu.
add_filter(
	'render_block_core/group',
	function ( $html, $block ) {
		if ( false === strpos( $block['attrs']['className'] ?? '', 'ps-header-inner' ) || ! pixelsloth_mine_visible() ) {
			return $html;
		}
		$button = '<div class="ps-acct"><button type="button" class="ps-acct-btn" aria-expanded="false" aria-controls="ps-acct-menu"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10" cy="6.5" r="3.5"/><path d="M3.5 17.5c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/></g></svg><span class="ps-acct-name">Sign in</span></button><div class="ps-acct-menu" id="ps-acct-menu" hidden></div></div>';
		return preg_replace( '#</div>\s*$#', $button . '</div>', $html, 1 );
	},
	10,
	2
);

add_filter(
	'wp_robots',
	function ( $robots ) {
		return is_page( 'my-packs' ) ? array( 'noindex' => true ) + $robots : $robots;
	}
);

add_shortcode(
	'ps_my_packs',
	function () {
		if ( ! pixelsloth_mine_visible() ) {
			return '<div class="ps-shop-soon"><span class="ps-sloth" data-mood="wave"></span><h2>My Packs opens soon</h2><p>Lost a pack you bought? Message me on Discord and I\'ll get it back to you.</p><a class="wp-element-button" href="' . esc_url( pixelsloth_discord_invite() ) . '">Join the Discord</a></div>';
		}
		$note = pixelsloth_shop_settings()['mine'] ? '' : '<p class="ps-shop-note">Only you can see this page. <a href="' . esc_url( pixelsloth_shop_staff_url() ) . '#my-packs">Turn it on for everyone on your staff shop page</a></p>';
		return $note . '<div class="ps-mine" aria-live="polite"><p class="ps-mine-wait">Getting your packs...</p><noscript>This page needs JavaScript.</noscript></div>';
	}
);

/** The My packs button on the shop pages. */
function pixelsloth_mine_link() {
	return pixelsloth_mine_visible() ? '<a class="ps-mine-link" href="' . esc_url( pixelsloth_mine_url() ) . '">My Packs</a>' : '';
}

// The shop's "What if I lose my files?" answer. Done here so it also works if the Shop page was saved in the Site Editor.
add_filter(
	'render_block_core/details',
	function ( $html ) {
		if ( false === strpos( $html, 'What if I lose my files?' ) || ! pixelsloth_mine_visible() ) {
			return $html;
		}
		return preg_replace( '#</summary>.*</details>#s', '</summary><p>Go to <a href="' . esc_url( pixelsloth_mine_url() ) . '">My Packs</a> and sign in with Discord. You can download everything you bought there, always in the newest version. If something is missing, message me in <a href="' . esc_url( pixelsloth_discord_invite() ) . '">my Discord</a>.</p></details>', $html );
	}
);
