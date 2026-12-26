<?php
/**
 * Pack shop: PayPal payments, zip downloads, sales and the "Pack Shop" page in the dashboard.
 *
 * How a purchase works:
 *   1. The buyer presses Pay. This site asks PayPal for an order, using the price saved here (never one sent by the browser).
 *   2. The buyer pays on PayPal's own page and comes back to /shop/.
 *   3. This site tells PayPal to take the payment, checks the amount, saves the sale and shows the download button.
 * If the buyer never comes back, PayPal doesn't take the money.
 *
 * The zips are uploaded on the Pack Shop page. Never put them in the theme: its code is public on GitHub.
 */

defined( 'ABSPATH' ) || exit;

const PIXELSLOTH_SHOP_OPTION = 'pixelsloth_shop';
const PIXELSLOTH_SHOP_DAYS   = 30; // How long a download link works.

/* ---------- Settings, prices and sales ---------- */

function pixelsloth_shop_settings() {
	$saved = get_option( PIXELSLOTH_SHOP_OPTION, array() );
	return array_merge(
		array(
			'status'      => 'closed', // closed, test or open.
			'live_id'     => '',
			'live_secret' => '',
			'test_id'     => '',
			'test_secret' => '',
			'dir'         => '',
			'files'       => array(), // pack => array( path, name, size, time ).
			'prices'      => array(),
			'sale'        => array(), // pack (or "all"), percent, start, end, everywhere.
		),
		is_array( $saved ) ? $saved : array()
	);
}

/** Which PayPal the shop talks to right now: "test" (play money) or "live". */
function pixelsloth_shop_mode() {
	return 'open' === pixelsloth_shop_settings()['status'] ? 'live' : 'test';
}

/** Can this visitor see the shop? While it's closed or being tested, only administrators can. */
function pixelsloth_shop_visible() {
	return 'open' === pixelsloth_shop_settings()['status'] || current_user_can( 'manage_options' );
}

/** The zip for a pack, or an empty string. */
function pixelsloth_shop_file( $key ) {
	$set  = pixelsloth_shop_settings();
	$path = isset( $set['files'][ $key ] ) ? $set['files'][ $key ]['path'] : '';
	return $path && is_file( $path ) ? $path : '';
}

/** Can this pack be bought right now by this visitor? */
function pixelsloth_shop_can_buy( $key ) {
	$set  = pixelsloth_shop_settings();
	$mode = pixelsloth_shop_mode();
	return 'closed' !== $set['status'] && pixelsloth_shop_visible() && $set[ $mode . '_id' ] && $set[ $mode . '_secret' ] && pixelsloth_shop_file( $key );
}

/** The sale that's running today, or null. */
function pixelsloth_shop_sale() {
	$sale = pixelsloth_shop_settings()['sale'];
	$now  = wp_date( 'Y-m-d' );
	if ( empty( $sale['pack'] ) || empty( $sale['percent'] ) || ( ! empty( $sale['start'] ) && $now < $sale['start'] ) || ( ! empty( $sale['end'] ) && $now > $sale['end'] ) ) {
		return null;
	}
	return $sale;
}

/** The price someone pays today, like "3.19". */
function pixelsloth_shop_price( $key ) {
	$price = (float) pixelsloth_shop_packs()[ $key ]['price'];
	$sale  = pixelsloth_shop_sale();
	if ( $sale && in_array( $sale['pack'], array( 'all', $key ), true ) ) {
		$price = $price * ( 100 - $sale['percent'] ) / 100;
	}
	return number_format( $price, 2, '.', '' );
}

/* ---------- The sloth that shows the sale in the corner ---------- */

function pixelsloth_shop_popup_here() {
	$sale = pixelsloth_shop_sale();
	if ( ! $sale || ! pixelsloth_shop_visible() || is_page( array( 'staff', 'staff-commissions' ) ) ) {
		return false;
	}
	return ! empty( $sale['everywhere'] ) || is_page( 'shop' );
}

add_action(
	'wp_enqueue_scripts',
	function () {
		if ( pixelsloth_shop_popup_here() || is_page( 'shop' ) ) {
			pixelsloth_shop_assets();
		}
	}
);

add_action(
	'wp_footer',
	function () {
		if ( ! pixelsloth_shop_popup_here() ) {
			return;
		}
		$sale  = pixelsloth_shop_sale();
		$packs = pixelsloth_shop_packs();
		if ( 'all' === $sale['pack'] ) {
			$title = 'Pack shop sale';
			$text  = esc_html( 'Every pack is ' . $sale['percent'] . '% off' );
			$link  = '';
		} else {
			$title = $packs[ $sale['pack'] ]['name'] . ' sale';
			$text  = 'Now <b>$' . esc_html( pixelsloth_shop_price( $sale['pack'] ) ) . '</b> <s>$' . esc_html( $packs[ $sale['pack'] ]['price'] ) . '</s>';
			$link  = '#' . str_replace( '_', '-', $sale['pack'] );
		}
		if ( ! empty( $sale['end'] ) ) {
			$text .= esc_html( ' until ' . wp_date( 'M j', strtotime( $sale['end'] . ' 12:00' ) ) );
		}
		// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- $text is escaped above.
		echo '<aside class="ps-pop" hidden data-sale="' . esc_attr( substr( md5( wp_json_encode( $sale ) ), 0, 8 ) ) . '" data-off="' . esc_attr( $sale['percent'] . '% off' ) . '" aria-label="Shop sale"><div class="ps-pop-say"><span class="ps-pop-off">' . esc_html( $sale['percent'] ) . '%<small>off</small></span>'
			. '<div class="ps-pop-text"><strong>' . esc_html( $title ) . '</strong><span>' . $text . '</span></div>'
			. '<a class="wp-element-button" href="' . esc_url( home_url( '/shop/' ) . $link ) . '">Get the deal</a><button type="button" class="ps-pop-x" aria-label="Close"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>'
			. '<button type="button" class="ps-pop-sloth" aria-label="Show the sale" aria-expanded="true"><span class="ps-sloth" data-mood="wave"></span></button></aside>';
		// phpcs:enable
	},
	5
);

/* ---------- Talking to PayPal ---------- */

/** One PayPal request. Returns array( http code, decoded answer ), or a WP_Error when PayPal can't be reached. */
function pixelsloth_shop_paypal( $mode, $method, $path, $body = null, $request_id = '' ) {
	$token = pixelsloth_shop_paypal_token( $mode );
	if ( is_wp_error( $token ) ) {
		return $token;
	}
	$headers = array(
		'Authorization' => 'Bearer ' . $token,
		'Content-Type'  => 'application/json',
		'Prefer'        => 'return=representation',
	);
	if ( $request_id ) {
		$headers['PayPal-Request-Id'] = $request_id;
	}
	$res = wp_remote_request(
		pixelsloth_shop_paypal_host( $mode ) . $path,
		array(
			'method'  => $method,
			'timeout' => 30,
			'headers' => $headers,
			'body'    => null === $body ? null : wp_json_encode( $body ),
		)
	);
	if ( is_wp_error( $res ) ) {
		return $res;
	}
	return array( wp_remote_retrieve_response_code( $res ), (array) json_decode( wp_remote_retrieve_body( $res ), true ) );
}

function pixelsloth_shop_paypal_host( $mode ) {
	return 'live' === $mode ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

function pixelsloth_shop_paypal_token( $mode ) {
	$set   = pixelsloth_shop_settings();
	$id    = $set[ $mode . '_id' ];
	$cache = 'ps_shop_token_' . $mode . '_' . substr( md5( $id . $set[ $mode . '_secret' ] ), 0, 10 );
	$token = get_transient( $cache );
	if ( $token ) {
		return $token;
	}
	$res = wp_remote_post(
		pixelsloth_shop_paypal_host( $mode ) . '/v1/oauth2/token',
		array(
			'timeout' => 20,
			// phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- this is how PayPal wants the keys sent.
			'headers' => array( 'Authorization' => 'Basic ' . base64_encode( $id . ':' . $set[ $mode . '_secret' ] ) ),
			'body'    => array( 'grant_type' => 'client_credentials' ),
		)
	);
	if ( is_wp_error( $res ) ) {
		return $res;
	}
	$data = json_decode( wp_remote_retrieve_body( $res ), true );
	if ( empty( $data['access_token'] ) ) {
		return new WP_Error( 'ps_shop_keys', 'PayPal didn\'t accept the keys.' );
	}
	set_transient( $cache, $data['access_token'], max( 60, (int) $data['expires_in'] - 300 ) );
	return $data['access_token'];
}

/* ---------- Sales that were made ---------- */

add_action(
	'init',
	function () {
		register_post_type(
			'ps_shop_order',
			array(
				'public'       => false,
				'show_ui'      => false,
				'show_in_rest' => false,
				'can_export'   => false,
				'supports'     => array( 'title' ),
			)
		);
	}
);

/** Find a saved sale by its PayPal order number. */
function pixelsloth_shop_order( $paypal_id ) {
	$found = get_posts(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'name'        => strtolower( $paypal_id ),
			'numberposts' => 1,
		)
	);
	return $found ? $found[0] : null;
}

function pixelsloth_shop_download_url( $order ) {
	return add_query_arg(
		array(
			'action' => 'ps_shop_zip',
			'order'  => $order->ID,
			'key'    => get_post_meta( $order->ID, '_ps_key', true ),
		),
		admin_url( 'admin-post.php' )
	);
}

/** What the browser needs to show the "thank you" window. */
function pixelsloth_shop_receipt( $order ) {
	$pack  = get_post_meta( $order->ID, '_ps_pack', true );
	$packs = pixelsloth_shop_packs();
	return array(
		'ok'      => true,
		'pack'    => $pack,
		'name'    => isset( $packs[ $pack ] ) ? $packs[ $pack ]['name'] : $order->post_title,
		'price'   => get_post_meta( $order->ID, '_ps_amount', true ),
		'receipt' => get_post_meta( $order->ID, '_ps_capture', true ),
		'url'     => pixelsloth_shop_download_url( $order ),
		'until'   => (int) get_post_meta( $order->ID, '_ps_until', true ),
	);
}

/* ---------- Buying ---------- */

add_action(
	'rest_api_init',
	function () {
		foreach ( array( 'start', 'finish' ) as $step ) {
			register_rest_route(
				'pixelsloth/v1',
				'/shop/' . $step,
				array(
					'methods'             => 'POST',
					'callback'            => 'pixelsloth_shop_' . $step,
					'permission_callback' => '__return_true', // Anyone can buy. Each step does its own checks.
				)
			);
		}
	}
);

function pixelsloth_shop_error( $code, $text, $status = 400 ) {
	return new WP_Error( 'ps_shop_' . $code, $text, array( 'status' => $status ) );
}

/** At most 20 tries in 10 minutes per visitor, so nobody can flood PayPal through the site. */
function pixelsloth_shop_too_many() {
	$ip   = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
	$name = 'ps_shop_try_' . substr( wp_hash( $ip ), 0, 16 );
	$n    = (int) get_transient( $name );
	set_transient( $name, $n + 1, 10 * MINUTE_IN_SECONDS );
	return $n >= 20;
}

/** Step 1: make a PayPal order and send back the address of its payment page. */
function pixelsloth_shop_start( WP_REST_Request $request ) {
	$key   = sanitize_key( (string) $request['pack'] );
	$packs = pixelsloth_shop_packs();
	if ( ! isset( $packs[ $key ] ) || ! pixelsloth_shop_can_buy( $key ) ) {
		return pixelsloth_shop_error( 'closed', 'This pack isn\'t for sale right now.', 403 );
	}
	if ( pixelsloth_shop_too_many() ) {
		return pixelsloth_shop_error( 'busy', 'That\'s a lot of tries. Please wait 10 minutes.', 429 );
	}
	$price = pixelsloth_shop_price( $key );
	if ( (string) $request['price'] !== $price ) {
		return pixelsloth_shop_error( 'price', 'The price just changed to $' . $price . '. Refresh the page and try again.', 409 );
	}
	$mode = pixelsloth_shop_mode();
	$page = home_url( '/shop/' );
	$res  = pixelsloth_shop_paypal(
		$mode,
		'POST',
		'/v2/checkout/orders',
		array(
			'intent'         => 'CAPTURE',
			'purchase_units' => array(
				array(
					'custom_id'   => $key,
					'description' => $packs[ $key ]['name'] . ' (digital download)',
					'amount'      => array(
						'currency_code' => 'USD',
						'value'         => $price,
					),
				),
			),
			'payment_source' => array(
				'paypal' => array(
					'experience_context' => array(
						'brand_name'                => 'PixelSloth Studio',
						'shipping_preference'       => 'NO_SHIPPING',
						'user_action'               => 'PAY_NOW',
						'payment_method_preference' => 'IMMEDIATE_PAYMENT_REQUIRED',
						'return_url'                => add_query_arg( 'ps_paid', '1', $page ),
						'cancel_url'                => add_query_arg( 'ps_paid', '0', $page ),
					),
				),
			),
		),
		wp_generate_uuid4()
	);
	if ( ! is_wp_error( $res ) && ! empty( $res[1]['id'] ) ) {
		foreach ( (array) ( $res[1]['links'] ?? array() ) as $link ) {
			if ( in_array( $link['rel'], array( 'payer-action', 'approve' ), true ) ) {
				// Remember the price and mode, so step 2 can check them even if the price or the shop changes meanwhile.
				set_transient( 'ps_shop_new_' . $res[1]['id'], array( $key, $price, $mode ), DAY_IN_SECONDS );
				return array( 'url' => $link['href'] );
			}
		}
	}
	return pixelsloth_shop_error( 'paypal', 'PayPal didn\'t answer. You haven\'t been charged, so please try again in a minute.', 502 );
}

/** Step 2: the buyer is back from PayPal. Take the payment, save the sale and send the download link. */
function pixelsloth_shop_finish( WP_REST_Request $request ) {
	$id = strtoupper( (string) $request['order'] );
	if ( ! preg_match( '/^[A-Z0-9]{10,36}$/', $id ) ) {
		return pixelsloth_shop_error( 'order', 'I couldn\'t find that payment.', 404 );
	}
	$order = pixelsloth_shop_order( $id );
	if ( $order ) { // The page was refreshed.
		return pixelsloth_shop_receipt( $order );
	}
	$new = get_transient( 'ps_shop_new_' . $id );
	if ( ! is_array( $new ) ) {
		return pixelsloth_shop_error( 'order', 'I couldn\'t find that payment. If you were charged, message me on Discord.', 404 );
	}
	if ( pixelsloth_shop_too_many() ) {
		return pixelsloth_shop_error( 'retry', 'That\'s a lot of tries. Wait 10 minutes, then press Try again.', 429 );
	}
	list( $key, $price, $mode ) = $new;

	$res = pixelsloth_shop_paypal( $mode, 'POST', '/v2/checkout/orders/' . $id . '/capture', new stdClass(), 'capture-' . $id );
	if ( ! is_wp_error( $res ) && 422 === $res[0] ) {
		$issue = $res[1]['details'][0]['issue'] ?? '';
		if ( 'ORDER_NOT_APPROVED' === $issue || 'PAYER_ACTION_REQUIRED' === $issue ) {
			return pixelsloth_shop_error( 'unpaid', 'The payment wasn\'t finished, so you haven\'t been charged.', 402 );
		}
		if ( 'INSTRUMENT_DECLINED' === $issue ) {
			return pixelsloth_shop_error( 'declined', 'PayPal said no to that card or account. You haven\'t been charged. Please try another way to pay.', 402 );
		}
		if ( 'ORDER_ALREADY_CAPTURED' === $issue ) {
			$res = pixelsloth_shop_paypal( $mode, 'GET', '/v2/checkout/orders/' . $id );
		}
	}
	if ( is_wp_error( $res ) || $res[0] >= 400 ) {
		return pixelsloth_shop_error( 'retry', 'PayPal is slow to answer. Press Try again. You won\'t be charged twice.', 502 );
	}

	$paid = $res[1]['purchase_units'][0]['payments']['captures'][0] ?? array();
	if ( ( $paid['status'] ?? '' ) === 'PENDING' ) {
		return pixelsloth_shop_error( 'pending', 'PayPal is still checking your payment. Message me on Discord and I\'ll get your pack to you.', 402 );
	}
	if ( ( $paid['status'] ?? '' ) !== 'COMPLETED' || ( $paid['amount']['value'] ?? '' ) !== $price || ( $paid['amount']['currency_code'] ?? '' ) !== 'USD' ) {
		return pixelsloth_shop_error( 'amount', 'Something looks off with that payment. Message me on Discord and I\'ll sort it out.', 402 );
	}

	// Two tabs can get here at once: only the first one saves the sale.
	if ( ! add_option( 'ps_shop_lock_' . $id, 1, '', false ) ) {
		sleep( 1 );
		$order = pixelsloth_shop_order( $id );
		return $order ? pixelsloth_shop_receipt( $order ) : pixelsloth_shop_error( 'retry', 'Almost there. Press Try again.', 503 );
	}
	$post = wp_insert_post(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'post_name'   => strtolower( $id ),
			'post_title'  => pixelsloth_shop_packs()[ $key ]['name'],
			'meta_input'  => array(
				'_ps_pack'    => $key,
				'_ps_amount'  => $price,
				'_ps_capture' => sanitize_text_field( $paid['id'] ),
				'_ps_mode'    => $mode,
				'_ps_key'     => bin2hex( random_bytes( 20 ) ),
				'_ps_until'   => time() + PIXELSLOTH_SHOP_DAYS * DAY_IN_SECONDS,
			),
		)
	);
	delete_option( 'ps_shop_lock_' . $id );
	if ( ! $post ) {
		return pixelsloth_shop_error( 'retry', 'Your payment went through, but the download isn\'t ready. Press Try again.', 503 );
	}
	pixelsloth_shop_discord( $key, $price, $mode, $paid['id'] );
	return pixelsloth_shop_receipt( get_post( $post ) );
}

/** Post the sale in the staff Discord channel, next to the website updates. Gold, with the pack's picture, so it stands out. */
function pixelsloth_shop_discord( $key, $price, $mode, $receipt ) {
	$dc = pixelsloth_discord_settings();
	if ( ! pixelsloth_discord_valid_url( $dc['url'] ) || empty( $dc['events']['sales'] ) ) {
		return;
	}
	$pack  = pixelsloth_shop_packs()[ $key ];
	$test  = 'test' === $mode;
	$month = pixelsloth_shop_totals( wp_date( 'Y-m-01 00:00:00' ) );
	wp_remote_post(
		$dc['url'],
		array(
			'timeout'  => 3,
			'blocking' => false,
			'headers'  => array( 'Content-Type' => 'application/json' ),
			'body'     => wp_json_encode(
				array(
					'username'         => 'PixelSloth Shop',
					'content'          => $test ? '# 🧪 Test sale, play money' : '# 💰 A pack just sold!',
					'allowed_mentions' => array( 'parse' => array() ),
					'embeds'           => array(
						array(
							'title'       => $pack['name'] . ' for $' . $price,
							'url'         => home_url( '/shop/#' . str_replace( '_', '-', $key ) ),
							'description' => $test ? 'This is what a real sale will look like.' : '🎉 Nice work! That\'s **' . $month[0] . '** sold this month, **$' . number_format( $month[1], 2 ) . '** in total.',
							'color'       => 0xFFC439,
							'fields'      => array(
								array(
									'name'  => 'PayPal receipt',
									'value' => '`' . $receipt . '`',
								),
							),
							'image'       => array( 'url' => get_theme_file_uri( "assets/shop/$key.webp" ) ),
							'timestamp'   => gmdate( 'c' ),
							'footer'      => array( 'text' => 'Website shop' ),
						),
					),
				)
			),
		)
	);
}

/* ---------- Downloading ---------- */

function pixelsloth_shop_send_zip() {
	// phpcs:disable WordPress.Security.NonceVerification.Recommended -- the long key in the link is the check.
	$order = get_post( absint( $_GET['order'] ?? 0 ) );
	$key   = sanitize_text_field( wp_unslash( $_GET['key'] ?? '' ) );
	// phpcs:enable
	$help = ' <a href="' . esc_url( pixelsloth_discord_invite() ) . '">Message me on Discord</a> with your PayPal receipt and I\'ll sort it out.';
	if ( ! $order || 'ps_shop_order' !== $order->post_type || '' === $key || ! hash_equals( (string) get_post_meta( $order->ID, '_ps_key', true ), $key ) ) {
		wp_die( 'This download link isn\'t right.' . wp_kses_post( $help ), 'Pack Shop', array( 'response' => 403 ) );
	}
	if ( time() > (int) get_post_meta( $order->ID, '_ps_until', true ) ) {
		wp_die( 'This download link has ended.' . wp_kses_post( $help ), 'Pack Shop', array( 'response' => 410 ) );
	}
	$pack = get_post_meta( $order->ID, '_ps_pack', true );
	$path = pixelsloth_shop_file( $pack );
	if ( ! $path ) {
		wp_die( 'The zip is missing right now.' . wp_kses_post( $help ), 'Pack Shop', array( 'response' => 503 ) );
	}
	update_post_meta( $order->ID, '_ps_downloads', 1 + (int) get_post_meta( $order->ID, '_ps_downloads', true ) );
	while ( ob_get_level() ) {
		ob_end_clean();
	}
	nocache_headers();
	header( 'Content-Type: application/zip' );
	header( 'X-Content-Type-Options: nosniff' );
	header( 'X-Robots-Tag: noindex' );
	header( 'Content-Disposition: attachment; filename="' . sanitize_file_name( pixelsloth_shop_settings()['files'][ $pack ]['name'] ) . '"' );
	header( 'Content-Length: ' . filesize( $path ) );
	readfile( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_readfile
	exit;
}
add_action( 'admin_post_ps_shop_zip', 'pixelsloth_shop_send_zip' );
add_action( 'admin_post_nopriv_ps_shop_zip', 'pixelsloth_shop_send_zip' );

/* ---------- The Shop link in the menu only shows once the shop is open ---------- */
add_filter(
	'render_block_core/navigation-link',
	function ( $html, $block ) {
		$url = $block['attrs']['url'] ?? '';
		return preg_match( '#^(' . preg_quote( home_url(), '#' ) . ')?/shop/?$#', $url ) && ! pixelsloth_shop_visible() ? '' : $html;
	},
	10,
	2
);

/* ---------- Dashboard > Pack Shop (administrators) ---------- */
add_action(
	'admin_menu',
	function () {
		add_menu_page( 'Pack Shop', 'Pack Shop', 'manage_options', 'pixelsloth-shop', 'pixelsloth_shop_page', 'dashicons-cart', 26 );
	}
);

/** Save the Staff Hub box: open or closed, prices and the sale. Returns a list of array( "success" or "error", message ). */
function pixelsloth_shop_save_daily( $post ) {
	$set  = pixelsloth_shop_settings();
	$said = array();
	$text = function ( $name ) use ( $post ) {
		return isset( $post[ $name ] ) && is_string( $post[ $name ] ) ? trim( sanitize_text_field( $post[ $name ] ) ) : '';
	};
	foreach ( pixelsloth_shop_packs() as $key => $pack ) {
		$price = (float) $text( 'price_' . $key );
		if ( $price >= 0.5 && $price <= 500 ) {
			$set['prices'][ $key ] = number_format( $price, 2, '.', '' );
		} else {
			$said[] = array( 'error', $pack['name'] . ': the price must be between $0.50 and $500, so I kept the old one.' );
		}
	}

	$sale = array(
		'pack'       => 'all' === $text( 'sale_pack' ) || isset( pixelsloth_shop_packs()[ $text( 'sale_pack' ) ] ) ? $text( 'sale_pack' ) : '',
		'percent'    => absint( $text( 'sale_percent' ) ),
		'start'      => $text( 'sale_start' ),
		'end'        => $text( 'sale_end' ),
		'everywhere' => ! empty( $post['sale_everywhere'] ),
	);
	if ( ! pixelsloth_alert_valid_date( $sale['start'] ) || ! pixelsloth_alert_valid_date( $sale['end'] ) || ( $sale['start'] && $sale['end'] && $sale['end'] < $sale['start'] ) ) {
		$said[] = array( 'error', 'The sale dates don\'t work, so I kept the old sale. The last day has to be after the first day.' );
	} elseif ( $sale['pack'] && ( $sale['percent'] < 1 || $sale['percent'] > 90 ) ) {
		$said[] = array( 'error', 'Pick between 1 and 90 percent off. I kept the old sale.' );
	} else {
		$set['sale'] = $sale;
	}

	$status = $text( 'status' );
	if ( in_array( $status, array( 'test', 'open' ), true ) ) {
		$why = pixelsloth_shop_not_ready( $status );
		if ( $why ) {
			$said[] = array( 'error', $why );
			$status = $set['status'];
		}
	} else {
		$status = 'closed';
	}
	$set['status'] = $status;
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	pixelsloth_shop_refresh_page();
	array_unshift( $said, array( 'success', 'Saved. The shop is ' . array( 'closed' => 'closed', 'test' => 'in test mode', 'open' => 'open' )[ $status ] . '.' ) );
	return $said;
}

/** What still has to be done before the shop can open, or an empty string when it's ready. */
function pixelsloth_shop_not_ready( $status ) {
	$set  = pixelsloth_shop_settings();
	$mode = 'open' === $status ? 'live' : 'test';
	$name = 'live' === $mode ? 'real money' : 'play money';
	if ( ! $set[ $mode . '_id' ] || ! $set[ $mode . '_secret' ] ) {
		return 'Add your ' . $name . ' PayPal keys in the shop setup first.';
	}
	if ( ! array_filter( array_map( 'pixelsloth_shop_file', array_keys( pixelsloth_shop_packs() ) ) ) ) {
		return 'Add at least one zip in the shop setup first.';
	}
	$token = pixelsloth_shop_paypal_token( $mode );
	return is_wp_error( $token ) ? 'PayPal didn\'t accept your ' . $name . ' keys. Check them in the shop setup.' : '';
}

/** Make the Shop page the first time. Updating it also clears the saved copy visitors see. */
function pixelsloth_shop_refresh_page() {
	$page = get_page_by_path( 'shop' );
	if ( $page ) {
		wp_update_post( array( 'ID' => $page->ID ) );
		return;
	}
	wp_insert_post(
		array(
			'post_type'   => 'page',
			'post_status' => 'publish',
			'post_title'  => 'Shop',
			'post_name'   => 'shop',
		)
	);
}

/** Save the dashboard page: PayPal keys and zips. */
function pixelsloth_shop_save() {
	// phpcs:disable WordPress.Security.NonceVerification.Missing -- checked by pixelsloth_shop_page().
	$set  = pixelsloth_shop_settings();
	$said = array();
	$post = wp_unslash( $_POST );
	$text = function ( $name ) use ( $post ) {
		return isset( $post[ $name ] ) && is_string( $post[ $name ] ) ? trim( sanitize_text_field( $post[ $name ] ) ) : '';
	};

	foreach ( array( 'live', 'test' ) as $mode ) {
		$set[ $mode . '_id' ] = $text( $mode . '_id' );
		if ( '' !== $text( $mode . '_secret' ) ) { // Left empty = keep the saved one.
			$set[ $mode . '_secret' ] = $text( $mode . '_secret' );
		}
		if ( '' === $set[ $mode . '_id' ] ) {
			$set[ $mode . '_secret' ] = '';
		}
	}
	foreach ( pixelsloth_shop_packs() as $key => $pack ) {
		$file = $_FILES[ 'zip_' . $key ] ?? array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		if ( empty( $file['name'] ) ) {
			continue;
		}
		$zip = ! $file['error'] && is_uploaded_file( $file['tmp_name'] ) ? file_get_contents( $file['tmp_name'], false, null, 0, 4 ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions
		if ( "PK\x03\x04" !== $zip ) {
			$said[] = array( 'error', $pack['name'] . ': that file didn\'t upload as a zip, so I kept the old one.' );
			continue;
		}
		if ( ! $set['dir'] ) {
			$set['dir'] = 'ps-packs-' . bin2hex( random_bytes( 12 ) );
		}
		$dir = trailingslashit( wp_upload_dir()['basedir'] ) . $set['dir'];
		wp_mkdir_p( $dir );
		if ( ! is_file( $dir . '/index.html' ) ) {
			file_put_contents( $dir . '/index.html', '' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		}
		$path = $dir . '/' . $key . '-' . bin2hex( random_bytes( 12 ) ) . '.zip';
		if ( ! move_uploaded_file( $file['tmp_name'], $path ) ) {
			$said[] = array( 'error', $pack['name'] . ': the zip couldn\'t be saved.' );
			continue;
		}
		$old                  = pixelsloth_shop_file( $key );
		$set['files'][ $key ] = array(
			'path' => $path,
			'name' => sanitize_file_name( $file['name'] ),
			'size' => filesize( $path ),
			'time' => time(),
		);
		if ( $old ) {
			wp_delete_file( $old );
		}
		$said[] = array( 'success', $pack['name'] . ': new zip saved. Past buyers get this one too.' );
	}

	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	foreach ( array( 'live' => 'real money', 'test' => 'play money' ) as $mode => $name ) {
		if ( $set[ $mode . '_id' ] && $set[ $mode . '_secret' ] ) {
			$said[] = is_wp_error( pixelsloth_shop_paypal_token( $mode ) )
				? array( 'error', 'PayPal didn\'t accept your ' . $name . ' keys. Copy both again and make sure they come from the ' . ( 'live' === $mode ? 'Live' : 'Sandbox' ) . ' side.' )
				: array( 'success', 'PayPal accepted your ' . $name . ' keys.' );
		}
	}
	pixelsloth_shop_refresh_page();
	array_unshift( $said, array( 'success', 'Saved.' ) );
	return $said;
	// phpcs:enable
}

function pixelsloth_shop_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$said = array();
	if ( isset( $_POST['ps_shop_save'] ) && check_admin_referer( 'ps_shop' ) ) {
		$said = pixelsloth_shop_save();
	} elseif ( isset( $_POST['ps_shop_link'] ) && check_admin_referer( 'ps_shop' ) ) {
		$order = get_post( absint( $_POST['ps_shop_link'] ) );
		if ( $order && 'ps_shop_order' === $order->post_type ) {
			$on = ! empty( $_POST['ps_shop_on'] );
			update_post_meta( $order->ID, '_ps_until', $on ? time() + PIXELSLOTH_SHOP_DAYS * DAY_IN_SECONDS : 0 );
			$said[] = array( 'success', $on ? 'That download link works for another ' . PIXELSLOTH_SHOP_DAYS . ' days.' : 'That download link is turned off.' );
		}
	}
	$set    = pixelsloth_shop_settings();
	$orders = get_posts(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'numberposts' => 100,
		)
	);
	?>
	<div class="wrap">
		<h1>Pack Shop setup</h1>
		<?php foreach ( $said as $note ) : ?>
			<div class="notice notice-<?php echo esc_attr( $note[0] ); ?>"><p><?php echo esc_html( $note[1] ); ?></p></div>
		<?php endforeach; ?>
		<p><a href="<?php echo esc_url( home_url( '/shop/' ) ); ?>" target="_blank">See your shop page</a> | <a href="<?php echo esc_url( home_url( '/staff/#pack-shop' ) ); ?>">Prices, sales and opening the shop are in your Staff Hub</a></p>
		<form method="post" enctype="multipart/form-data" autocomplete="off">
			<?php wp_nonce_field( 'ps_shop' ); ?>
			<h2>Packs</h2>
			<table class="widefat striped" style="max-width:900px">
				<thead><tr><th>Pack</th><th>Zip buyers get</th><th>Add or replace the zip</th></tr></thead>
				<tbody>
				<?php foreach ( pixelsloth_shop_packs() as $key => $pack ) : ?>
					<tr>
						<td><strong><?php echo esc_html( $pack['name'] ); ?></strong></td>
						<td><?php echo pixelsloth_shop_file( $key ) ? esc_html( $set['files'][ $key ]['name'] . ' (' . size_format( $set['files'][ $key ]['size'] ) . ', ' . wp_date( 'j M Y', $set['files'][ $key ]['time'] ) . ')' ) : 'None yet, so it says "Coming soon"'; ?></td>
						<td><input type="file" accept=".zip" name="zip_<?php echo esc_attr( $key ); ?>" aria-label="<?php echo esc_attr( $pack['name'] ); ?> zip"></td>
					</tr>
				<?php endforeach; ?>
				</tbody>
			</table>

			<h2>PayPal keys</h2>
			<p>You get these at <a href="https://developer.paypal.com/dashboard/applications" target="_blank" rel="noopener">developer.paypal.com</a>, under Apps &amp; Credentials. Never share the secret with anyone.</p>
			<table class="form-table" role="presentation">
				<?php foreach ( array( 'live' => 'Real money (Live)', 'test' => 'Play money (Sandbox)' ) as $mode => $label ) : ?>
					<tr><th scope="row"><?php echo esc_html( $label ); ?></th><td>
						<p><label>Client ID<br><input type="text" class="large-text code" name="<?php echo esc_attr( $mode ); ?>_id" value="<?php echo esc_attr( $set[ $mode . '_id' ] ); ?>" autocomplete="off" spellcheck="false"></label></p>
						<p><label>Secret<br><input type="password" class="large-text code" name="<?php echo esc_attr( $mode ); ?>_secret" value="" autocomplete="new-password" placeholder="<?php echo $set[ $mode . '_secret' ] ? 'Saved. Leave this empty to keep it.' : ''; ?>"></label></p>
					</td></tr>
				<?php endforeach; ?>
			</table>
			<p><button type="submit" name="ps_shop_save" value="1" class="button button-primary button-hero">Save</button></p>
		</form>

		<h2>Sales</h2>
		<?php if ( ! $orders ) : ?>
			<p>No sales yet.</p>
		<?php else : ?>
			<p>The newest 100. To help a buyer, match the number on their PayPal receipt and send them the link.</p>
			<table class="widefat striped">
				<thead><tr><th>Date</th><th>Pack</th><th>Paid</th><th>PayPal receipt</th><th>Downloads</th><th>Download link</th><th></th></tr></thead>
				<tbody>
				<?php
				foreach ( $orders as $order ) :
					$on = time() < (int) get_post_meta( $order->ID, '_ps_until', true );
					?>
					<tr>
						<td><?php echo esc_html( get_the_date( 'j M Y, g:ia', $order ) ); ?></td>
						<td><?php echo esc_html( $order->post_title ); ?></td>
						<td>$<?php echo esc_html( get_post_meta( $order->ID, '_ps_amount', true ) . ( 'test' === get_post_meta( $order->ID, '_ps_mode', true ) ? ' (test)' : '' ) ); ?></td>
						<td><code><?php echo esc_html( get_post_meta( $order->ID, '_ps_capture', true ) ); ?></code></td>
						<td><?php echo esc_html( (int) get_post_meta( $order->ID, '_ps_downloads', true ) ); ?></td>
						<td><?php if ( $on ) : ?><input type="text" readonly class="code" style="width:100%" value="<?php echo esc_attr( pixelsloth_shop_download_url( $order ) ); ?>" onclick="this.select()" aria-label="Download link"><?php else : ?>Off<?php endif; ?></td>
						<td><form method="post"><?php wp_nonce_field( 'ps_shop' ); ?><input type="hidden" name="ps_shop_on" value="<?php echo $on ? '' : '1'; ?>"><button class="button" name="ps_shop_link" value="<?php echo esc_attr( $order->ID ); ?>"><?php echo $on ? 'Turn off' : 'Turn back on'; ?></button></form></td>
					</tr>
				<?php endforeach; ?>
				</tbody>
			</table>
		<?php endif; ?>
	</div>
	<?php
}

/* ---------- Staff Hub box (administrators): open or closed, prices, sale and how it's selling ---------- */

add_action(
	'admin_post_ps_shop_daily',
	function () {
		if ( ! current_user_can( 'manage_options' ) || ! check_admin_referer( 'ps_shop_daily' ) ) {
			wp_die( 'Only administrators can change the shop.', '', array( 'response' => 403 ) );
		}
		set_transient( 'ps_shop_said_' . get_current_user_id(), pixelsloth_shop_save_daily( wp_unslash( $_POST ) ), MINUTE_IN_SECONDS );
		wp_safe_redirect( home_url( '/staff/?shop=' . time() . '#pack-shop' ) );
		exit;
	}
);

/** Real sales since a date (site time zone): array( how many, dollars ). */
function pixelsloth_shop_totals( $since ) {
	$ids = get_posts(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'numberposts' => -1,
			'fields'      => 'ids',
			'date_query'  => $since ? array( array( 'after' => $since, 'inclusive' => true ) ) : array(),
			'meta_key'    => '_ps_mode', // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'  => 'live', // phpcs:ignore WordPress.DB.SlowDBQuery
		)
	);
	$sum = 0;
	foreach ( $ids as $id ) {
		$sum += (float) get_post_meta( $id, '_ps_amount', true );
	}
	return array( count( $ids ), $sum );
}

function pixelsloth_shop_panel() {
	$set  = pixelsloth_shop_settings();
	$sale = array_merge( array( 'pack' => '', 'percent' => 20, 'start' => '', 'end' => '', 'everywhere' => true ), $set['sale'] );
	$name = 'ps_shop_said_' . get_current_user_id();
	$said = get_transient( $name );
	delete_transient( $name );
	ob_start();
	?>
	<h2 class="wp-block-heading ps-staff-title" id="pack-shop">Pack shop</h2>
	<form class="ps-shopbox" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
		<input type="hidden" name="action" value="ps_shop_daily">
		<?php wp_nonce_field( 'ps_shop_daily' ); ?>
		<?php foreach ( $said ? $said : array() as $note ) : ?>
			<p class="ps-shopbox-note is-<?php echo esc_attr( $note[0] ); ?>" role="status"><?php echo esc_html( $note[1] ); ?></p>
		<?php endforeach; ?>
		<fieldset class="ps-shopbox-status">
			<legend>Is the shop open?</legend>
			<?php
			foreach ( array(
				'closed' => array( 'Closed', 'Only you see it' ),
				'test'   => array( 'Testing', 'Only you, play money' ),
				'open'   => array( 'Open', 'Everyone, real money' ),
			) as $value => $label ) :
				?>
				<label><input type="radio" name="status" value="<?php echo esc_attr( $value ); ?>" <?php checked( $set['status'], $value ); ?>><span><b><?php echo esc_html( $label[0] ); ?></b><small><?php echo esc_html( $label[1] ); ?></small></span></label>
			<?php endforeach; ?>
		</fieldset>
		<fieldset class="ps-shopbox-grid">
			<legend>Sale</legend>
			<label><span>On sale</span><select name="sale_pack">
				<option value="">Nothing</option>
				<option value="all" <?php selected( $sale['pack'], 'all' ); ?>>Every pack</option>
				<?php foreach ( pixelsloth_shop_packs() as $key => $pack ) : ?>
					<option value="<?php echo esc_attr( $key ); ?>" <?php selected( $sale['pack'], $key ); ?>><?php echo esc_html( $pack['name'] ); ?></option>
				<?php endforeach; ?>
			</select></label>
			<label><span>Percent off</span><input type="number" name="sale_percent" min="1" max="90" value="<?php echo esc_attr( $sale['percent'] ); ?>"></label>
			<label><span>First day (optional)</span><input type="date" name="sale_start" value="<?php echo esc_attr( $sale['start'] ); ?>"></label>
			<label><span>Last day (optional)</span><input type="date" name="sale_end" value="<?php echo esc_attr( $sale['end'] ); ?>"></label>
			<label class="ps-shopbox-wide"><input type="checkbox" name="sale_everywhere" value="1" <?php checked( ! empty( $sale['everywhere'] ) ); ?>> Show the sloth on every page, not just the shop</label>
		</fieldset>
		<fieldset class="ps-shopbox-grid">
			<legend>Website prices</legend>
			<?php foreach ( pixelsloth_shop_packs() as $key => $pack ) : ?>
				<label><span><?php echo esc_html( $pack['name'] . ( pixelsloth_shop_file( $key ) ? '' : ' (no zip yet)' ) ); ?></span><input type="number" step="0.01" min="0.5" max="500" name="price_<?php echo esc_attr( $key ); ?>" value="<?php echo esc_attr( $pack['price'] ); ?>"></label>
			<?php endforeach; ?>
		</fieldset>
		<?php
		$month = pixelsloth_shop_totals( wp_date( 'Y-m-01 00:00:00' ) );
		$all   = pixelsloth_shop_totals( '' );
		?>
		<p class="ps-shopbox-sold"><b><?php echo esc_html( $month[0] ); ?></b> sold this month ($<?php echo esc_html( number_format( $month[1], 2 ) ); ?>), <b><?php echo esc_html( $all[0] ); ?></b> in total ($<?php echo esc_html( number_format( $all[1], 2 ) ); ?>). Before PayPal fees.</p>
		<div class="ps-shopbox-go">
			<button type="submit" class="wp-element-button">Save shop</button>
			<a href="<?php echo esc_url( home_url( '/shop/' ) ); ?>">See the shop</a>
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=pixelsloth-shop' ) ); ?>">Zips, PayPal keys and sales list</a>
		</div>
	</form>
	<?php
	return ob_get_clean();
}

// Added after the "Create" buttons like the Site alerts box, so it appears even if the Staff page was saved in the Site Editor.
add_filter(
	'do_shortcode_tag',
	function ( $output, $tag, $attr ) {
		static $done = false;
		if ( $done || 'ps_staff_links' !== $tag || ! is_array( $attr ) || 'create' !== ( $attr['group'] ?? '' ) || ! current_user_can( 'manage_options' ) ) {
			return $output;
		}
		$done = true;
		return $output . '<div data-ps-shopbox></div>';
	},
	20,
	3
);

// WordPress adds its own paragraphs to shortcode text, which would break the form. So the box goes in after that.
add_filter(
	'render_block_core/shortcode',
	function ( $html ) {
		return false !== strpos( $html, '<div data-ps-shopbox></div>' ) && current_user_can( 'manage_options' ) ? str_replace( '<div data-ps-shopbox></div>', pixelsloth_shop_panel(), $html ) : $html;
	},
	20
);
