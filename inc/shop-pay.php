<?php
/**
 * Pack shop: PayPal payments, zip downloads and sales. The page where the shop is managed is in inc/shop-staff.php.
 *
 * How a purchase works:
 *   1. The buyer presses Pay. This site asks PayPal for an order, using the price saved here (never one sent by the browser).
 *   2. The buyer pays on PayPal's own page and comes back to /shop/.
 *   3. This site tells PayPal to take the payment, checks the amount, saves the sale and shows the download button.
 * If the buyer never comes back, PayPal doesn't take the money.
 *
 * The zips are uploaded on the staff shop page. Never put them in the theme: its code is public on GitHub.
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
			'discord_id'     => '', // For signing in on My Packs (inc/shop-mine.php).
			'discord_secret' => '',
			'mine'           => false, // Is My Packs on for everyone?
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
	if ( ! $sale || ! pixelsloth_shop_visible() || pixelsloth_is_staff_page() ) {
		return false;
	}
	return ! empty( $sale['everywhere'] ) || pixelsloth_is_shop_page();
}

add_action(
	'wp_enqueue_scripts',
	function () {
		if ( pixelsloth_shop_popup_here() || pixelsloth_is_shop_page() ) {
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
			$link  = home_url( '/shop/' );
		} else {
			$title = $packs[ $sale['pack'] ]['name'] . ' sale';
			$text  = 'Now <b>$' . esc_html( pixelsloth_shop_price( $sale['pack'] ) ) . '</b> <s>$' . esc_html( $packs[ $sale['pack'] ]['price'] ) . '</s>';
			$link  = pixelsloth_shop_url( $sale['pack'] );
		}
		if ( ! empty( $sale['end'] ) ) {
			$text .= esc_html( ' until ' . wp_date( 'M j', strtotime( $sale['end'] . ' 12:00' ) ) );
		}
		// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- $text is escaped above.
		echo '<aside class="ps-pop" hidden data-sale="' . esc_attr( substr( md5( wp_json_encode( $sale ) ), 0, 8 ) ) . '" data-off="' . esc_attr( $sale['percent'] . '% off' ) . '" aria-label="Shop sale"><div class="ps-pop-say"><span class="ps-pop-off">' . esc_html( $sale['percent'] ) . '%<small>off</small></span>'
			. '<div class="ps-pop-text"><strong>' . esc_html( $title ) . '</strong><span>' . $text . '</span></div>'
			. '<a class="wp-element-button" href="' . esc_url( $link ) . '">Get the deal</a><button type="button" class="ps-pop-x" aria-label="Close"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>'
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

/** The number to show a buyer. Orders from before 1.25.0 only have PayPal's receipt number. */
function pixelsloth_shop_number( $order ) {
	$code = get_post_meta( $order->ID, '_ps_code', true );
	return $code ? $code : get_post_meta( $order->ID, '_ps_capture', true );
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
		'number'  => pixelsloth_shop_number( $order ),
		'mine'    => '' !== get_post_meta( $order->ID, '_ps_buyer', true ),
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

/** At most 20 tries in 10 minutes per visitor, so nobody can flood PayPal through the site or guess order numbers. */
function pixelsloth_shop_too_many( $what = 'try' ) {
	$ip   = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
	$name = 'ps_shop_' . $what . '_' . substr( wp_hash( $ip ), 0, 16 );
	$n    = (int) get_transient( $name );
	set_transient( $name, $n + 1, 10 * MINUTE_IN_SECONDS );
	return $n >= 20;
}

/** Step 1: make a PayPal order and send back the address of its payment page. */
function pixelsloth_shop_start( WP_REST_Request $request ) {
	$key   = sanitize_key( (string) $request['pack'] );
	$packs = pixelsloth_shop_packs();
	if ( ! isset( $packs[ $key ] ) || ! empty( $packs[ $key ]['hidden'] ) || ! pixelsloth_shop_can_buy( $key ) ) {
		return pixelsloth_shop_error( 'closed', 'This pack isn\'t for sale right now.', 403 );
	}
	if ( pixelsloth_shop_too_many() ) {
		return pixelsloth_shop_error( 'busy', 'That\'s a lot of tries. Please wait 10 minutes.', 429 );
	}
	$price = pixelsloth_shop_price( $key );
	if ( (string) $request['price'] !== $price ) {
		return pixelsloth_shop_error( 'price', 'The price just changed to $' . $price . '. Refresh the page and try again.', 409 );
	}
	$buyer = pixelsloth_buyer();
	if ( $buyer && isset( pixelsloth_buyer_packs( $buyer['id'] )[ $key ] ) ) {
		return pixelsloth_shop_error( 'owned', 'You already own this pack. You can download it in My Packs any time.', 409 );
	}
	$code = pixelsloth_shop_new_code();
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
					'invoice_id'  => $code, // The buyer sees this one in their PayPal email.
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
				set_transient( 'ps_shop_new_' . $res[1]['id'], array( $key, $price, $mode, $code, $buyer ), DAY_IN_SECONDS );
				if ( 'live' === $mode && ! current_user_can( 'manage_options' ) ) {
					pixelsloth_shop_count( $key, 'pay' );
				}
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
	$code  = $new[3] ?? '';
	$buyer = $new[4] ?? pixelsloth_buyer(); // Signed in with Discord? Then it goes in their My Packs.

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
	if ( ! add_option( 'ps_shop_lock_' . $id, time(), '', false ) ) {
		sleep( 1 );
		$order = pixelsloth_shop_order( $id );
		if ( $order ) {
			return pixelsloth_shop_receipt( $order );
		}
		// If the first one stopped halfway, someone who paid would be stuck. After a minute, one new try may take over.
		global $wpdb;
		$took_over = $wpdb->query( $wpdb->prepare( "UPDATE $wpdb->options SET option_value = %d WHERE option_name = %s AND option_value + 0 < %d", time(), 'ps_shop_lock_' . $id, time() - MINUTE_IN_SECONDS ) );
		if ( ! $took_over ) {
			return pixelsloth_shop_error( 'retry', 'Almost there. Wait a minute, then press Try again.', 503 );
		}
	}
	$post = wp_insert_post(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'post_name'   => strtolower( $id ),
			'post_title'  => pixelsloth_shop_packs()[ $key ]['name'] ?? $key,
			'meta_input'  => array(
				'_ps_pack'    => $key,
				'_ps_amount'  => $price,
				'_ps_capture' => sanitize_text_field( $paid['id'] ),
				'_ps_mode'    => $mode,
				'_ps_key'     => bin2hex( random_bytes( 20 ) ),
				'_ps_until'   => time() + PIXELSLOTH_SHOP_DAYS * DAY_IN_SECONDS,
			) + ( $code ? array( '_ps_code' => $code ) : array() )
			+ ( $buyer ? array( '_ps_buyer' => $buyer['id'], '_ps_buyer_name' => wp_slash( $buyer['name'] ) ) : array() ),
		)
	);
	delete_option( 'ps_shop_lock_' . $id );
	if ( ! $post ) {
		return pixelsloth_shop_error( 'retry', 'Your payment went through, but the download isn\'t ready. Press Try again.', 503 );
	}
	pixelsloth_shop_discord( $key, $price, $mode, $paid['id'], $code );
	return pixelsloth_shop_receipt( get_post( $post ) );
}

/** Post the sale in the staff Discord channel, next to the website updates. Gold, with the pack's picture, so it stands out. */
function pixelsloth_shop_discord( $key, $price, $mode, $receipt, $code = '' ) {
	$dc = pixelsloth_discord_settings();
	if ( ! pixelsloth_discord_valid_url( $dc['url'] ) || empty( $dc['events']['sales'] ) ) {
		return;
	}
	$pack  = pixelsloth_shop_packs()[ $key ] ?? array( 'name' => $key );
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
							'url'         => pixelsloth_shop_url( $key ),
							'description' => $test ? 'This is what a real sale will look like.' : '🎉 Nice work! That\'s **' . $month[0] . '** sold this month, **$' . number_format( $month[1], 2 ) . '** in total.',
							'color'       => 0xFFC439,
							'fields'      => array_merge(
								$code ? array( array( 'name' => 'Order number', 'value' => '`' . $code . '`' ) ) : array(),
								array( array( 'name' => 'PayPal receipt', 'value' => '`' . $receipt . '`' ) )
							),
							'image'       => array( 'url' => pixelsloth_shop_picture( $key )[0] ),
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
	pixelsloth_never_save();
	// phpcs:disable WordPress.Security.NonceVerification.Recommended -- the long key in the link is the check.
	$order = get_post( absint( $_GET['order'] ?? 0 ) );
	$key   = sanitize_text_field( wp_unslash( $_GET['key'] ?? '' ) );
	// phpcs:enable
	$help = ' <a href="' . esc_url( pixelsloth_discord_invite() ) . '">Message me on Discord</a> with your order number and I\'ll sort it out.';
	if ( ! $order || 'ps_shop_order' !== $order->post_type || '' === $key || ! hash_equals( (string) get_post_meta( $order->ID, '_ps_key', true ), $key ) ) {
		wp_die( 'This download link isn\'t right.' . wp_kses_post( $help ), 'Pack Shop', array( 'response' => 403 ) );
	}
	if ( time() > (int) get_post_meta( $order->ID, '_ps_until', true ) ) {
		wp_die( 'This download link has ended.' . wp_kses_post( $help ), 'Pack Shop', array( 'response' => 410 ) );
	}
	$pack = get_post_meta( $order->ID, '_ps_pack', true );
	if ( ! pixelsloth_shop_file( $pack ) ) {
		wp_die( 'The zip is missing right now.' . wp_kses_post( $help ), 'Pack Shop', array( 'response' => 503 ) );
	}
	update_post_meta( $order->ID, '_ps_downloads', 1 + (int) get_post_meta( $order->ID, '_ps_downloads', true ) );
	pixelsloth_shop_stream_zip( $pack );
}
add_action( 'admin_post_ps_shop_zip', 'pixelsloth_shop_send_zip' );
add_action( 'admin_post_nopriv_ps_shop_zip', 'pixelsloth_shop_send_zip' );

/** Send a pack's zip to the browser. Whoever calls this has already checked that the visitor may have it. */
function pixelsloth_shop_stream_zip( $pack ) {
	$path = pixelsloth_shop_file( $pack );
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
