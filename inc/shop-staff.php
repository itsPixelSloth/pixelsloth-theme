<?php
/**
 * Shop page for staff: /staff/shop/ (templates/page-staff-shop.html). Administrators only.
 *
 * Everything about the pack shop in one place: open or close it, add and edit packs, sales, stats, orders and PayPal keys.
 * Every form is sent by assets/shop-staff.js to pixelsloth_shop_staff_ajax(), which answers with a list of messages.
 */

defined( 'ABSPATH' ) || exit;

/* ---------- The page itself ---------- */

/** The address of the staff shop page. Makes the page the first time. */
function pixelsloth_shop_staff_url() {
	$page  = get_page_by_path( 'staff/shop' );
	$staff = get_page_by_path( 'staff' );
	if ( ! $page && $staff && current_user_can( 'manage_options' ) ) {
		$id = wp_insert_post(
			array(
				'post_type'   => 'page',
				'post_status' => 'publish',
				'post_title'  => 'Shop',
				'post_name'   => 'shop',
				'post_parent' => $staff->ID,
			)
		);
		if ( $id ) {
			update_post_meta( $id, '_wp_page_template', 'page-staff-shop' );
			$page = get_post( $id );
		}
	}
	return $page ? get_permalink( $page ) : home_url( '/staff/shop/' );
}

add_action(
	'admin_init',
	function () {
		if ( current_user_can( 'manage_options' ) && ! wp_doing_ajax() ) {
			pixelsloth_shop_staff_url();
		}
	}
);

function pixelsloth_shop_is_staff_page() {
	return is_page() && 'page-staff-shop' === get_page_template_slug( get_queried_object_id() );
}

// The shop has PayPal keys and money in it, so other staff go back to the Staff Hub.
add_action(
	'template_redirect',
	function () {
		if ( pixelsloth_shop_is_staff_page() && ! current_user_can( 'manage_options' ) ) {
			wp_safe_redirect( home_url( '/staff/' ) );
			exit;
		}
	},
	2
);

add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! pixelsloth_shop_is_staff_page() || ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$version = wp_get_theme()->get( 'Version' );
		wp_enqueue_style( 'pixelsloth-shop-staff', get_theme_file_uri( 'assets/shop-staff.css' ), array( 'pixelsloth-style' ), $version );
		wp_enqueue_script( 'pixelsloth-shop-staff', get_theme_file_uri( 'assets/shop-staff.js' ), array(), $version, array( 'strategy' => 'defer', 'in_footer' => true ) );
	}
);

// Dashboard > Pack Shop opens the staff page.
add_action(
	'admin_menu',
	function () {
		$hook = add_menu_page( 'Pack Shop', 'Pack Shop', 'manage_options', 'pixelsloth-shop', '__return_null', 'dashicons-cart', 26 );
		add_action(
			'load-' . $hook,
			function () {
				wp_safe_redirect( pixelsloth_shop_staff_url() );
				exit;
			}
		);
	}
);

// WordPress adds its own paragraphs to shortcode text, which would break the forms. So the content goes in after that.
add_shortcode(
	'ps_staff_shop',
	function () {
		return current_user_can( 'manage_options' ) ? '<div data-ps-staffshop></div>' : '';
	}
);
add_filter(
	'do_shortcode_tag',
	function ( $output, $tag, $attr ) {
		static $done = false;
		// The Staff Hub box goes after the "Create" buttons, so it appears even if the Staff page was saved in the Site Editor.
		if ( $done || 'ps_staff_links' !== $tag || ! is_array( $attr ) || 'create' !== ( $attr['group'] ?? '' ) || ! current_user_can( 'manage_options' ) ) {
			return $output;
		}
		$done = true;
		return $output . '<div data-ps-shopbox></div>';
	},
	20,
	3
);
add_filter(
	'render_block_core/shortcode',
	function ( $html ) {
		foreach ( array( 'staffshop' => 'pixelsloth_shop_staff_page', 'shopbox' => 'pixelsloth_shop_hub_box' ) as $name => $make ) {
			$spot = '<div data-ps-' . $name . '></div>';
			if ( false !== strpos( $html, $spot ) && current_user_can( 'manage_options' ) ) {
				$html = str_replace( $spot, $make(), $html );
			}
		}
		return $html;
	},
	20
);

/* ---------- Counting looks ---------- */

// assets/shop.js tells the site when someone opens a pack's page. Saved copies of a page never reach PHP, so this can't be counted there.
add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'pixelsloth/v1',
			'/shop/seen',
			array(
				'methods'             => 'POST',
				'permission_callback' => '__return_true', // Only adds one to a number.
				'callback'            => function ( WP_REST_Request $request ) {
					$key = sanitize_key( (string) $request['pack'] );
					if ( isset( pixelsloth_shop_packs()[ $key ] ) && 'open' === pixelsloth_shop_settings()['status'] && ! pixelsloth_is_bot_request() ) {
						$ip   = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
						$name = 'ps_shop_seen_' . substr( wp_hash( $ip . $key ), 0, 16 );
						if ( ! get_transient( $name ) ) { // The same visitor counts once every 6 hours.
							set_transient( $name, 1, 6 * HOUR_IN_SECONDS );
							pixelsloth_shop_count( $key, 'seen' );
						}
					}
					return array( 'ok' => true );
				},
			)
		);
	}
);

/** Add one to this month's number for a pack. $what is "seen" (opened its page) or "pay" (pressed Pay with PayPal). */
function pixelsloth_shop_count( $key, $what ) {
	$all   = get_option( 'pixelsloth_shop_seen', array() );
	$month = wp_date( 'Y-m' );

	$all[ $month ][ $key ][ $what ] = 1 + (int) ( $all[ $month ][ $key ][ $what ] ?? 0 );
	krsort( $all );
	update_option( 'pixelsloth_shop_seen', array_slice( $all, 0, 12, true ), false );
}

/* ---------- Stats ---------- */

/** Real sales, newest first: list of array( pack, name, amount, month like "2026-12" ). */
function pixelsloth_shop_sales() {
	$list = array();
	foreach (
		get_posts(
			array(
				'post_type'   => 'ps_shop_order',
				'post_status' => 'private',
				'numberposts' => -1,
				'meta_key'    => '_ps_mode', // phpcs:ignore WordPress.DB.SlowDBQuery
				'meta_value'  => 'live', // phpcs:ignore WordPress.DB.SlowDBQuery
			)
		) as $order
	) {
		$list[] = array(
			'pack'   => get_post_meta( $order->ID, '_ps_pack', true ),
			'name'   => $order->post_title,
			'amount' => (float) get_post_meta( $order->ID, '_ps_amount', true ),
			'month'  => substr( $order->post_date, 0, 7 ),
		);
	}
	return $list;
}

function pixelsloth_shop_money( $amount ) {
	return '$' . number_format( (float) $amount, 2 );
}

/** One list of names with bars. Rows: array( name, number for the bar, text on the right ). */
function pixelsloth_shop_bars( $title, $rows, $empty ) {
	$out = '<div class="ps-ins-card"><h4>' . esc_html( $title ) . '</h4>';
	if ( ! $rows ) {
		return $out . '<div class="ps-ins-empty">' . esc_html( $empty ) . '</div></div>';
	}
	$max = max( array_column( $rows, 1 ) );
	foreach ( $rows as $row ) {
		$out .= '<div class="ps-ins-hbar"><div class="ps-ins-hbar-top"><span>' . esc_html( $row[0] ) . '</span><b>' . esc_html( $row[2] ) . '</b></div><div class="ps-ins-htrack"><i style="width:' . (int) max( 3, 100 * $row[1] / max( 1, $max ) ) . '%"></i></div></div>';
	}
	return $out . '</div>';
}

function pixelsloth_shop_stats_html( $sales ) {
	$packs  = pixelsloth_shop_packs();
	$months = array();
	$first  = new DateTimeImmutable( wp_date( 'Y-m-01' ) );
	for ( $i = 5; $i >= 0; $i-- ) {
		$day                              = $first->modify( "-$i months" );
		$months[ $day->format( 'Y-m' ) ] = array( $day->format( 'M' ), $day->format( 'F Y' ), 0, 0 );
	}
	$by  = array();
	$sum = 0;
	foreach ( $sales as $sale ) {
		$sum += $sale['amount'];
		if ( isset( $months[ $sale['month'] ] ) ) {
			++$months[ $sale['month'] ][2];
			$months[ $sale['month'] ][3] += $sale['amount'];
		}
		$name        = $packs[ $sale['pack'] ]['name'] ?? $sale['name'];
		$by[ $name ] = array( $name, 1 + ( $by[ $name ][1] ?? 0 ), $sale['amount'] + ( $by[ $name ][2] ?? 0 ) );
	}
	usort(
		$by,
		function ( $a, $b ) {
			return $b[2] <=> $a[2];
		}
	);
	$best = array();
	foreach ( array_slice( $by, 0, 6 ) as $row ) {
		$best[] = array( $row[0], $row[2], $row[1] . ' sold, ' . pixelsloth_shop_money( $row[2] ) );
	}

	// From looking to buying, this month.
	$seen   = get_option( 'pixelsloth_shop_seen', array() )[ wp_date( 'Y-m' ) ] ?? array();
	$looks  = array_sum( array_column( $seen, 'seen' ) );
	$pays   = array_sum( array_column( $seen, 'pay' ) );
	$popular = array();
	foreach ( $seen as $key => $row ) {
		if ( isset( $packs[ $key ] ) && ! empty( $row['seen'] ) ) {
			$popular[] = array( $packs[ $key ]['name'], $row['seen'], $row['seen'] . ( 1 === $row['seen'] ? ' look' : ' looks' ) );
		}
	}
	usort(
		$popular,
		function ( $a, $b ) {
			return $b[1] <=> $a[1];
		}
	);

	$now  = array_values( $months )[5];
	$last = array_values( $months )[4];
	$tile = function ( $big, $label, $note ) {
		return '<div class="ps-ins-tile"><b>' . esc_html( $big ) . '</b><span>' . esc_html( $label ) . '</span><small>' . esc_html( $note ) . '</small></div>';
	};
	$top  = max( 1, max( array_column( $months, 3 ) ) );
	$cols = '';
	foreach ( $months as $key => $m ) {
		$cols .= '<div class="ps-ins-col' . ( wp_date( 'Y-m' ) === $key ? ' is-now' : '' ) . '" title="' . esc_attr( $m[1] . ': ' . pixelsloth_shop_money( $m[3] ) . ' from ' . $m[2] . ' sold' ) . '"><span class="ps-ins-val">' . ( $m[3] ? esc_html( pixelsloth_shop_money( $m[3] ) ) : '' ) . '</span><div class="ps-ins-track"><i class="ps-ins-bar" style="height:' . (int) ( $m[3] ? max( 4, 100 * $m[3] / $top ) : 0 ) . '%"></i></div><span class="ps-ins-lab">' . esc_html( $m[0] ) . '</span></div>';
	}

	return '<section class="ps-insights" id="stats" aria-label="Shop stats"><div class="ps-ins-head"><h3 class="ps-ins-title">Stats</h3><span class="ps-ins-sub">Website sales with real money, before PayPal fees</span></div>'
		. '<div class="ps-ins-tiles">'
		. $tile( (string) $now[2], 'sold this month', $last[2] . ' last month' )
		. $tile( pixelsloth_shop_money( $now[3] ), 'earned this month', pixelsloth_shop_money( $last[3] ) . ' last month' )
		. $tile( $sales ? pixelsloth_shop_money( $sum / count( $sales ) ) : '–', 'average sale', count( $sales ) . ' sold in total' )
		. $tile( (string) $looks, 'looked at a pack this month', $pays . ' went on to PayPal' )
		. '</div><div class="ps-ins-row"><div class="ps-ins-card ps-ins-card--wide"><h4>Earned per month</h4><div class="ps-ins-cols">' . $cols . '</div></div>'
		. pixelsloth_shop_bars( 'Best sellers', $best, 'No sales yet' )
		. pixelsloth_shop_bars( 'Most looked at this month', array_slice( $popular, 0, 6 ), 'Nobody has opened a pack page yet' )
		. '</div></section>';
}

/* ---------- Box on the Staff Hub ---------- */

function pixelsloth_shop_hub_box() {
	$set   = pixelsloth_shop_settings();
	$sales = pixelsloth_shop_sales();
	$month = array_filter(
		$sales,
		function ( $sale ) {
			return wp_date( 'Y-m' ) === $sale['month'];
		}
	);
	return '<h2 class="wp-block-heading ps-staff-title" id="pack-shop">Pack shop</h2><div class="ps-shopbox"><p><b>' . esc_html( array( 'closed' => 'Closed', 'test' => 'Testing', 'open' => 'Open' )[ $set['status'] ] ) . '</b><span>' . count( $month ) . ' sold this month, ' . esc_html( pixelsloth_shop_money( array_sum( array_column( $month, 'amount' ) ) ) ) . '</span></p>'
		. '<a class="wp-element-button" href="' . esc_url( pixelsloth_shop_staff_url() ) . '">Manage the shop</a></div>';
}

/* ---------- The page: parts ---------- */

/** One form. What it does is in the hidden "do" field. */
function pixelsloth_shop_form( $do, $inside, $class = '' ) {
	return '<form class="' . esc_attr( $class ) . '" data-shop-form method="post" autocomplete="off"><input type="hidden" name="do" value="' . esc_attr( $do ) . '">' . $inside . '<div class="ps-ss-said" role="status"></div></form>';
}

/** One labelled box in a form. $more is extra HTML for the input. */
function pixelsloth_shop_field( $label, $name, $value = '', $more = '', $hint = '', $wide = false ) {
	$id = 'ps-f-' . $name;
	$in = 'area' === $more
		? '<textarea class="ps-field" id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '" rows="4">' . esc_textarea( $value ) . '</textarea>'
		: '<input class="ps-field" id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '" value="' . esc_attr( $value ) . '" ' . $more . '>';
	return '<div class="ps-ss-f' . ( $wide || 'area' === $more ? ' is-wide' : '' ) . '"><label for="' . esc_attr( $id ) . '">' . esc_html( $label ) . '</label>' . $in . ( $hint ? '<small>' . esc_html( $hint ) . '</small>' : '' ) . '</div>';
}

/** What the edit window needs to know about a pack. */
function pixelsloth_shop_pack_form_data( $key, $pack ) {
	$file = pixelsloth_shop_file( $key ) ? pixelsloth_shop_settings()['files'][ $key ] : null;
	$pics = array();
	foreach ( $pack['more'] ?? array() as $id ) {
		$pics[] = array( $id, (string) wp_get_attachment_image_url( $id, 'medium' ) );
	}
	return array(
		'key'     => $key,
		'custom'  => ! empty( $pack['custom'] ),
		'own'     => ! empty( $pack['picture'] ),
		'picture' => pixelsloth_shop_picture( $key )[0],
		'zip'     => $file ? $file['name'] . ' (' . size_format( $file['size'] ) . ', ' . wp_date( 'j M Y', $file['time'] ) . ')' : '',
		'pics'    => $pics,
		'new'     => ! empty( $pack['badge'] ),
		'hidden'  => ! empty( $pack['hidden'] ),
		'fields'  => array(
			'name'   => $pack['name'],
			'price'  => $pack['price'],
			'text'   => $pack['text'],
			'inside' => implode( "\n", $pack['inside'] ),
		) + pixelsloth_shop_details_text( pixelsloth_shop_details( $key ) ),
	);
}

function pixelsloth_shop_staff_page() {
	$set    = pixelsloth_shop_settings();
	$packs  = pixelsloth_shop_packs();
	$sales  = pixelsloth_shop_sales();
	$sold   = array_count_values( array_column( $sales, 'pack' ) );
	$month  = wp_date( 'F' );
	$now    = array_filter(
		$sales,
		function ( $sale ) {
			return wp_date( 'Y-m' ) === $sale['month'];
		}
	);
	$listed = count( pixelsloth_shop_listed() );
	$strip  = '';
	foreach ( array(
		array( count( $now ), 'sold in ' . $month ),
		array( pixelsloth_shop_money( array_sum( array_column( $now, 'amount' ) ) ), 'earned in ' . $month ),
		array( count( $sales ), 'sold in total' ),
		array( pixelsloth_shop_money( array_sum( array_column( $sales, 'amount' ) ) ), 'earned in total' ),
		array( $listed, 1 === $listed ? 'pack in the shop' : 'packs in the shop' ),
	) as $s ) {
		$strip .= '<div class="ps-cstat"><b>' . esc_html( $s[0] ) . '</b><span>' . esc_html( $s[1] ) . '</span></div>';
	}

	// Open or closed.
	$status = '';
	foreach ( array(
		'closed' => array( 'Closed', 'Only you see it' ),
		'test'   => array( 'Testing', 'Only you, play money' ),
		'open'   => array( 'Open', 'Everyone, real money' ),
	) as $value => $label ) {
		$status .= '<button type="submit" name="status" value="' . $value . '" aria-pressed="' . ( $set['status'] === $value ? 'true' : 'false' ) . '"><b>' . $label[0] . '</b><small>' . $label[1] . '</small></button>';
	}

	// Packs.
	$rows = '';
	foreach ( $packs as $key => $pack ) {
		$price = pixelsloth_shop_price( $key );
		$state = ! empty( $pack['hidden'] ) ? array( 'off', 'Hidden' ) : ( pixelsloth_shop_file( $key ) ? array( 'on', 'For sale' ) : array( 'soon', 'Needs a zip' ) );
		$n     = $sold[ $key ] ?? 0;
		$last  = $pack['updates'] ?? array();
		$last  = end( $last );
		$rows .= '<li class="ps-ss-pack" data-key="' . esc_attr( $key ) . '" data-pack="' . esc_attr( wp_json_encode( pixelsloth_shop_pack_form_data( $key, $pack ) ) ) . '">'
			. '<img src="' . esc_url( pixelsloth_shop_picture( $key )[0] ) . '" alt="" loading="lazy" width="64" height="64">'
			. '<div class="ps-ss-name"><b>' . esc_html( $pack['name'] ) . '</b><span class="ps-ss-pill is-' . $state[0] . '">' . $state[1] . '</span>' . ( $last ? '<small>Version ' . esc_html( $last['version'] ) . ', ' . esc_html( wp_date( 'j M Y', $last['time'] ) ) . '</small>' : '' ) . '</div>'
			. '<div class="ps-ss-price"><b>$' . esc_html( $price ) . '</b>' . ( $price !== $pack['price'] ? '<s>$' . esc_html( $pack['price'] ) . '</s>' : '' ) . '</div>'
			. '<div class="ps-ss-sold">' . (int) $n . ' sold</div>'
			. '<div class="ps-ss-do"><button type="button" class="ps-mini" data-move="-1" aria-label="Move ' . esc_attr( $pack['name'] ) . ' up">&uarr;</button><button type="button" class="ps-mini" data-move="1" aria-label="Move ' . esc_attr( $pack['name'] ) . ' down">&darr;</button><a class="ps-mini" href="' . esc_url( pixelsloth_shop_url( $key ) ) . '" target="_blank">View</a><button type="button" class="ps-mini" data-new>New version</button><button type="button" class="ps-mini ps-mini--hot" data-edit>Edit</button></div></li>';
	}

	// Sale.
	$sale    = array_merge( array( 'pack' => '', 'percent' => 20, 'start' => '', 'end' => '', 'everywhere' => true ), $set['sale'] );
	$options = '<option value="">Nothing</option><option value="all"' . selected( $sale['pack'], 'all', false ) . '>Every pack</option>';
	foreach ( $packs as $key => $pack ) {
		$options .= '<option value="' . esc_attr( $key ) . '"' . selected( $sale['pack'], $key, false ) . '>' . esc_html( $pack['name'] ) . '</option>';
	}
	$sale_form = '<div class="ps-ss-grid"><div class="ps-ss-f"><label for="ps-f-sale_pack">On sale</label><select class="ps-field" id="ps-f-sale_pack" name="sale_pack">' . $options . '</select></div>'
		. pixelsloth_shop_field( 'Percent off', 'sale_percent', $sale['percent'], 'type="number" min="1" max="90"' )
		. pixelsloth_shop_field( 'First day (optional)', 'sale_start', $sale['start'], 'type="date"' )
		. pixelsloth_shop_field( 'Last day (optional)', 'sale_end', $sale['end'], 'type="date"' )
		. '<label class="ps-ss-check is-wide"><input type="checkbox" name="sale_everywhere" value="1"' . checked( ! empty( $sale['everywhere'] ), true, false ) . '> Show the sloth on every page, not just the shop</label></div>'
		. '<button type="submit" class="ps-mini ps-mini--hot">Save sale</button>';

	// PayPal.
	$keys = '';
	foreach ( array( 'live' => 'Real money (Live)', 'test' => 'Play money (Sandbox)' ) as $mode => $label ) {
		$keys .= '<fieldset><legend>' . $label . '</legend>'
			. pixelsloth_shop_field( 'Client ID', $mode . '_id', $set[ $mode . '_id' ], 'type="text" spellcheck="false" autocomplete="off"' )
			. pixelsloth_shop_field( 'Secret', $mode . '_secret', '', 'type="password" autocomplete="new-password" placeholder="' . ( $set[ $mode . '_secret' ] ? 'Saved. Leave empty to keep it.' : '' ) . '"' ) . '</fieldset>';
	}
	$keys = '<p>You get these at <a href="https://developer.paypal.com/dashboard/applications" target="_blank" rel="noopener">developer.paypal.com</a>, under Apps &amp; Credentials. Never share the secret with anyone.</p><div class="ps-ss-keys">' . $keys . '</div><button type="submit" class="ps-mini ps-mini--hot">Save keys</button>';

	// My Packs.
	$back = pixelsloth_mine_redirect();
	$mine = '<p>Buyers sign in with Discord on <a href="' . esc_url( pixelsloth_mine_url() ) . '" target="_blank">My Packs</a> and download everything they bought. It needs a free Discord app:</p><ol>'
		. '<li>Go to <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">discord.com/developers/applications</a> and press New Application. Buyers see its name, so call it PixelSloth Studio.</li>'
		. '<li>Open OAuth2 on the left. Under Redirects, add this address and save: <code>' . esc_html( $back ) . '</code> <button type="button" class="ps-mini" data-copy="' . esc_attr( $back ) . '">Copy address</button></li>'
		. '<li>On that same page, copy the Client ID and the Client Secret into the boxes below. Never share the secret with anyone.</li></ol><div class="ps-ss-grid">'
		. pixelsloth_shop_field( 'Client ID', 'discord_id', $set['discord_id'], 'type="text" inputmode="numeric" spellcheck="false" autocomplete="off"' )
		. pixelsloth_shop_field( 'Client Secret', 'discord_secret', '', 'type="password" autocomplete="new-password" placeholder="' . ( $set['discord_secret'] ? 'Saved. Leave empty to keep it.' : '' ) . '"' )
		. '<label class="ps-ss-check is-wide"><input type="checkbox" name="mine" value="1"' . checked( ! empty( $set['mine'] ), true, false ) . '> Show My Packs to everyone. While this is off, only you see it.</label></div>'
		. '<button type="submit" class="ps-mini ps-mini--hot">Save</button>';

	return '<div class="ps-ss" data-ajax="' . esc_url( admin_url( 'admin-ajax.php' ) ) . '" data-nonce="' . esc_attr( wp_create_nonce( 'ps_shop_staff' ) ) . '" data-install="' . esc_attr( pixelsloth_shop_details_text( pixelsloth_shop_details( '' ) )['install'] ) . '">'
		. '<div class="ps-cstrip">' . $strip . '</div>'
		. pixelsloth_shop_form( 'status', $status, 'ps-ss-status' )
		. '<section class="ps-ss-box" id="packs"><div class="ps-ss-head"><h2>Packs</h2><a class="ps-mini" href="' . esc_url( home_url( '/shop/' ) ) . '" target="_blank">See the shop</a><button type="button" class="ps-mini ps-mini--hot" data-add>+ Add a pack</button></div><p class="ps-ss-tip">Changed a pack? Drag its new zip onto it here. The website, past buyers and the Discord shop all get it.</p><ol class="ps-ss-packs">' . $rows . '</ol><div class="ps-ss-said" data-order-said role="status"></div></section>'
		. pixelsloth_shop_stats_html( $sales )
		. '<div class="ps-ss-two"><section class="ps-ss-box" id="sale"><div class="ps-ss-head"><h2>Sale</h2></div>' . pixelsloth_shop_form( 'sale', $sale_form ) . '</section>'
		. pixelsloth_shop_orders_html() . '</div>'
		. '<details class="ps-ss-box" id="paypal"><summary>PayPal keys</summary>' . pixelsloth_shop_form( 'keys', $keys ) . '</details>'
		. '<details class="ps-ss-box" id="my-packs"' . ( pixelsloth_mine_ready() ? '' : ' open' ) . '><summary>My Packs and Discord sign-in</summary>' . pixelsloth_shop_form( 'mine', $mine ) . '</details>'
		. pixelsloth_shop_pack_window() . pixelsloth_shop_update_window() . '</div>';
}

function pixelsloth_shop_orders_html() {
	$orders = get_posts(
		array(
			'post_type'   => 'ps_shop_order',
			'post_status' => 'private',
			'numberposts' => 200,
		)
	);
	$out    = '<section class="ps-ss-box" id="orders"><div class="ps-ss-head"><h2>Orders</h2>' . ( $orders ? '<input type="search" class="ps-field" data-find placeholder="Search orders" aria-label="Search orders">' : '' ) . '</div>';
	if ( ! $orders ) {
		return $out . '<p class="ps-ss-empty">No orders yet. They show up here after someone buys a pack.</p></section>';
	}
	$out .= '<p class="ps-ss-tip">To help a buyer, search for their order number, then copy their download link and send it to them. Refunded someone? Turn their link off. That takes the pack out of their My Packs too.</p><ul class="ps-ss-orders">';
	foreach ( $orders as $order ) {
		$on      = time() < (int) get_post_meta( $order->ID, '_ps_until', true );
		$receipt = get_post_meta( $order->ID, '_ps_capture', true );
		$times   = (int) get_post_meta( $order->ID, '_ps_downloads', true );
		$code    = get_post_meta( $order->ID, '_ps_code', true );
		$until   = (int) get_post_meta( $order->ID, '_ps_until', true );
		$buyer   = get_post_meta( $order->ID, '_ps_buyer', true ) ? get_post_meta( $order->ID, '_ps_buyer_name', true ) : '';
		$out    .= '<li data-text="' . esc_attr( strtolower( $order->post_title . ' ' . $code . ' ' . $receipt . ' ' . $buyer ) ) . '"><div><b>' . esc_html( $order->post_title ) . '</b> <span>$' . esc_html( get_post_meta( $order->ID, '_ps_amount', true ) ) . ( 'test' === get_post_meta( $order->ID, '_ps_mode', true ) ? ' <i class="ps-ss-pill is-off">Test</i>' : '' ) . '</span>'
			. '<small>' . esc_html( get_the_date( 'j M Y, g:ia', $order ) ) . ', downloaded ' . $times . ( 1 === $times ? ' time' : ' times' ) . ( $buyer ? ', in <b>' . esc_html( $buyer ) . '</b>’s My Packs' : '' ) . '</small>' . ( $code ? '<code>' . esc_html( $code ) . '</code> ' : '' ) . '<code>' . esc_html( $receipt ) . '</code></div>'
			. '<div class="ps-ss-do">' . ( $on ? '<button type="button" class="ps-mini" data-copy="' . esc_attr( pixelsloth_shop_download_url( $order ) ) . '">Copy link</button>' : '' )
			. '<button type="button" class="ps-mini" data-link="' . (int) $order->ID . '" data-on="' . ( $on ? '' : '1' ) . '">' . ( $on ? 'Turn link off' : 'Turn link on' ) . '</button>'
			. ( $until && ! $on ? '<button type="button" class="ps-mini" data-link="' . (int) $order->ID . '" data-on="">Stop downloads</button>' : '' )
			. ( $buyer ? '<button type="button" class="ps-mini" data-unlink="' . (int) $order->ID . '">Take out of My Packs</button>' : '' ) . '</div></li>';
	}
	return $out . '</ul><p class="ps-ss-empty" data-none hidden>No order matches that.</p></section>';
}

/** The window for adding or editing a pack. assets/shop-staff.js fills it in. */
function pixelsloth_shop_pack_window() {
	$form = '<input type="hidden" name="key" value=""><div class="ps-ss-grid">'
		. pixelsloth_shop_field( 'Name', 'name', '', 'type="text" maxlength="60" required' )
		. pixelsloth_shop_field( 'Price in dollars', 'price', '', 'type="number" step="0.01" min="0.5" max="500" required' )
		. pixelsloth_shop_field( 'Short text for the card', 'text', '', 'type="text" maxlength="200" required', 'One or two sentences.', true )
		. '<div class="ps-ss-f ps-ss-file"><label for="ps-f-picture">Thumbnail</label><img data-picture alt="" hidden><input type="file" id="ps-f-picture" name="picture" accept=".png,.jpg,.jpeg,.gif,.webp"><small data-picture-hint></small><label class="ps-ss-check" data-moving hidden><input type="checkbox" name="picture_off" value="1"> Go back to the moving picture</label></div>'
		. '<div class="ps-ss-f ps-ss-file"><label for="ps-f-zip">Zip buyers get</label><p data-zip></p><input type="file" id="ps-f-zip" name="zip" accept=".zip"><small>Past buyers get the new zip too.</small></div>'
		. pixelsloth_shop_field( 'Short points on the card, one per line', 'inside', '', 'area', 'Like "32 rank tags" or "Set up for Nexo".' )
		. '<label class="ps-ss-check"><input type="checkbox" name="new" value="1"> Show a "New" label</label><label class="ps-ss-check"><input type="checkbox" name="hidden" value="1"> Hide it from the shop</label></div>'
		. '<details class="ps-ss-more"><summary>The pack\'s own page</summary><p>Everything here is optional. Put `these marks` around commands and file names.</p><div class="ps-ss-grid">'
		. pixelsloth_shop_field( 'About this pack', 'about', '', 'area', 'Leave an empty line between paragraphs.' )
		. pixelsloth_shop_field( 'What\'s included, one per line', 'lists', '', 'area', 'Write "Title: text", like "10 crate keys: Red, Orange and Yellow".' )
		. pixelsloth_shop_field( 'How to install, one step per line', 'install', '', 'area' )
		. pixelsloth_shop_field( 'How to use it, one per line', 'use', '', 'area', 'Write "Title: text".' )
		. pixelsloth_shop_field( 'Good to know before buying, one per line', 'notes', '', 'area' )
		. pixelsloth_shop_field( 'Works with', 'needs', '', 'type="text" maxlength="60"' )
		. pixelsloth_shop_field( 'Minecraft version (optional)', 'version', '', 'type="text" maxlength="60" placeholder="1.21.4 or newer"' )
		. '<div class="ps-ss-f is-wide ps-ss-file"><label for="ps-f-more">Extra pictures</label><div class="ps-ss-pics" data-pics></div><input type="file" id="ps-f-more" name="more[]" accept=".png,.jpg,.jpeg,.gif,.webp" multiple></div>'
		. '</div></details>'
		. '<div class="ps-ss-bar"><button type="submit" class="ps-mini ps-mini--hot">Save pack</button><button type="button" class="ps-mini" data-close>Cancel</button><button type="button" class="ps-mini ps-mini--danger" data-delete hidden>Delete pack</button></div>';
	return '<dialog class="ps-ss-win" aria-labelledby="ps-ss-title"><h2 id="ps-ss-title"></h2>' . pixelsloth_shop_form( 'pack', $form ) . '</dialog>';
}

/** The small window for a new version of a pack. */
function pixelsloth_shop_update_window() {
	$form = '<input type="hidden" name="key" value=""><div class="ps-ss-grid"><div class="ps-ss-f is-wide ps-ss-file"><label for="ps-f-newzip">New zip</label><input type="file" id="ps-f-newzip" name="zip" accept=".zip" required></div>'
		. pixelsloth_shop_field( 'What\'s new? (optional)', 'whatsnew', '', 'area', 'Shows on the pack\'s page. One thing per line.' ) . '</div>'
		. '<div class="ps-ss-bar"><button type="submit" class="ps-mini ps-mini--hot">Update pack</button><button type="button" class="ps-mini" data-close>Cancel</button></div>';
	return '<dialog class="ps-ss-win ps-ss-win--new" aria-labelledby="ps-ss-newtitle"><h2 id="ps-ss-newtitle"></h2>' . pixelsloth_shop_form( 'update', $form ) . '</dialog>';
}

/* ---------- Saving ---------- */

add_action(
	'wp_ajax_ps_shop_staff',
	function () {
		if ( ! current_user_can( 'manage_options' ) || ! check_ajax_referer( 'ps_shop_staff', 'nonce', false ) ) {
			wp_send_json( array( 'said' => array( array( 'error', 'Please refresh the page and try again.' ) ) ), 403 );
		}
		$post = wp_unslash( $_POST );
		$do   = sanitize_key( $post['do'] ?? '' );
		$jobs = array(
			'status' => 'pixelsloth_shop_save_status',
			'sale'   => 'pixelsloth_shop_save_sale',
			'keys'   => 'pixelsloth_shop_save_keys',
			'pack'   => 'pixelsloth_shop_save_pack',
			'update' => 'pixelsloth_shop_save_update',
			'delete' => 'pixelsloth_shop_delete_pack',
			'order'  => 'pixelsloth_shop_save_order',
			'link'   => 'pixelsloth_shop_save_link',
			'unlink' => 'pixelsloth_shop_save_unlink',
			'mine'   => 'pixelsloth_shop_save_mine',
		);
		$said = isset( $jobs[ $do ] ) ? $jobs[ $do ]( $post ) : array( array( 'error', 'I don\'t know that button.' ) );
		pixelsloth_shop_refresh_page();
		if ( 'mine' === $do ) {
			pixelsloth_mine_refresh_page();
		}
		wp_send_json( array( 'said' => $said, 'ok' => ! in_array( 'error', array_column( $said, 0 ), true ) ) );
	}
);

/** One line of text from a form. */
function pixelsloth_shop_line( $post, $name ) {
	return isset( $post[ $name ] ) && is_string( $post[ $name ] ) ? trim( sanitize_text_field( $post[ $name ] ) ) : '';
}

/** Several lines of text from a form. Things like <glyph:owner> stay as typed, so this text is always escaped when shown. */
function pixelsloth_shop_lines( $post, $name ) {
	return isset( $post[ $name ] ) && is_string( $post[ $name ] ) ? trim( preg_replace( '/[^\P{C}\n]/u', '', wp_check_invalid_utf8( $post[ $name ] ) ) ) : '';
}

function pixelsloth_shop_save_status( $post ) {
	$status = pixelsloth_shop_line( $post, 'status' );
	if ( ! in_array( $status, array( 'closed', 'test', 'open' ), true ) ) {
		return array( array( 'error', 'Pick closed, testing or open.' ) );
	}
	$why = 'closed' === $status ? '' : pixelsloth_shop_not_ready( $status );
	if ( $why ) {
		return array( array( 'error', $why ) );
	}
	$set           = pixelsloth_shop_settings();
	$set['status'] = $status;
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	return array( array( 'success', 'The shop is ' . array( 'closed' => 'closed', 'test' => 'in test mode', 'open' => 'open' )[ $status ] . '.' ) );
}

/** What still has to be done before the shop can open, or an empty string when it's ready. */
function pixelsloth_shop_not_ready( $status ) {
	$set  = pixelsloth_shop_settings();
	$mode = 'open' === $status ? 'live' : 'test';
	$name = 'live' === $mode ? 'real money' : 'play money';
	if ( ! $set[ $mode . '_id' ] || ! $set[ $mode . '_secret' ] ) {
		return 'Add your ' . $name . ' PayPal keys at the bottom of this page first.';
	}
	if ( ! array_filter( array_map( 'pixelsloth_shop_file', array_keys( pixelsloth_shop_listed() ) ) ) ) {
		return 'Add a zip to at least one pack first.';
	}
	return is_wp_error( pixelsloth_shop_paypal_token( $mode ) ) ? 'PayPal didn\'t accept your ' . $name . ' keys. Check them at the bottom of this page.' : '';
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

function pixelsloth_shop_save_sale( $post ) {
	$pack = pixelsloth_shop_line( $post, 'sale_pack' );
	$sale = array(
		'pack'       => 'all' === $pack || isset( pixelsloth_shop_packs()[ $pack ] ) ? $pack : '',
		'percent'    => absint( pixelsloth_shop_line( $post, 'sale_percent' ) ),
		'start'      => pixelsloth_shop_line( $post, 'sale_start' ),
		'end'        => pixelsloth_shop_line( $post, 'sale_end' ),
		'everywhere' => ! empty( $post['sale_everywhere'] ),
	);
	if ( ! pixelsloth_alert_valid_date( $sale['start'] ) || ! pixelsloth_alert_valid_date( $sale['end'] ) || ( $sale['start'] && $sale['end'] && $sale['end'] < $sale['start'] ) ) {
		return array( array( 'error', 'The dates don\'t work. The last day has to be after the first day.' ) );
	}
	if ( $sale['pack'] && ( $sale['percent'] < 1 || $sale['percent'] > 90 ) ) {
		return array( array( 'error', 'Pick between 1 and 90 percent off.' ) );
	}
	$set         = pixelsloth_shop_settings();
	$set['sale'] = $sale;
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	return array( array( 'success', $sale['pack'] ? 'Sale saved.' : 'Saved. Nothing is on sale.' ) );
}

function pixelsloth_shop_save_keys( $post ) {
	$set = pixelsloth_shop_settings();
	foreach ( array( 'live', 'test' ) as $mode ) {
		$set[ $mode . '_id' ] = pixelsloth_shop_line( $post, $mode . '_id' );
		if ( '' !== pixelsloth_shop_line( $post, $mode . '_secret' ) ) { // Left empty = keep the saved one.
			$set[ $mode . '_secret' ] = pixelsloth_shop_line( $post, $mode . '_secret' );
		}
		if ( '' === $set[ $mode . '_id' ] ) {
			$set[ $mode . '_secret' ] = '';
		}
	}
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	$said = array( array( 'success', 'Keys saved.' ) );
	foreach ( array( 'live' => 'real money', 'test' => 'play money' ) as $mode => $name ) {
		if ( $set[ $mode . '_id' ] && $set[ $mode . '_secret' ] ) {
			$said[] = is_wp_error( pixelsloth_shop_paypal_token( $mode ) )
				? array( 'error', 'PayPal didn\'t accept your ' . $name . ' keys. Copy both again and make sure they come from the ' . ( 'live' === $mode ? 'Live' : 'Sandbox' ) . ' side.' )
				: array( 'success', 'PayPal accepted your ' . $name . ' keys.' );
		}
	}
	return $said;
}

function pixelsloth_shop_save_link( $post ) {
	$order = get_post( absint( $post['order'] ?? 0 ) );
	if ( ! $order || 'ps_shop_order' !== $order->post_type ) {
		return array( array( 'error', 'I can\'t find that order.' ) );
	}
	$on = ! empty( $post['on'] );
	update_post_meta( $order->ID, '_ps_until', $on ? time() + PIXELSLOTH_SHOP_DAYS * DAY_IN_SECONDS : 0 );
	return array( array( 'success', $on ? 'That link works for another ' . PIXELSLOTH_SHOP_DAYS . ' days.' : 'That link is turned off, and the pack can\'t be downloaded from My Packs either.' ) );
}

/** Take an order out of someone's My Packs, for when the wrong person added it. */
function pixelsloth_shop_save_unlink( $post ) {
	$order = get_post( absint( $post['order'] ?? 0 ) );
	if ( ! $order || 'ps_shop_order' !== $order->post_type ) {
		return array( array( 'error', 'I can\'t find that order.' ) );
	}
	delete_post_meta( $order->ID, '_ps_buyer' );
	delete_post_meta( $order->ID, '_ps_buyer_name' );
	return array( array( 'success', 'Done. The right buyer can add it to their My Packs now.' ) );
}

/** The Discord keys for signing in on My Packs, and whether everyone can see it. */
function pixelsloth_shop_save_mine( $post ) {
	$set               = pixelsloth_shop_settings();
	$set['discord_id'] = pixelsloth_shop_line( $post, 'discord_id' );
	if ( '' !== pixelsloth_shop_line( $post, 'discord_secret' ) ) { // Left empty = keep the saved one.
		$set['discord_secret'] = pixelsloth_shop_line( $post, 'discord_secret' );
	}
	if ( '' === $set['discord_id'] ) {
		$set['discord_secret'] = '';
	}
	$wants = ! empty( $post['mine'] );
	$works = false;
	$said  = array( array( 'success', 'Keys saved.' ) );
	if ( $set['discord_id'] && $set['discord_secret'] ) {
		$res   = wp_remote_post(
			'https://discord.com/api/oauth2/token',
			array(
				'timeout' => 20,
				// phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- this is how Discord wants the keys sent.
				'headers' => array( 'Authorization' => 'Basic ' . base64_encode( $set['discord_id'] . ':' . $set['discord_secret'] ) ),
				'body'    => array( 'grant_type' => 'client_credentials', 'scope' => 'identify' ),
			)
		);
		$works = ! is_wp_error( $res ) && 200 === wp_remote_retrieve_response_code( $res );
		if ( ! $works ) {
			$said[] = array( 'error', is_wp_error( $res ) || wp_remote_retrieve_response_code( $res ) >= 429 ? 'Discord didn\'t answer. Wait a minute and press Save again.' : 'Discord didn\'t accept the keys. Copy the Client ID and Client Secret again.' );
		}
	} elseif ( $wants ) {
		$said[] = array( 'error', 'Fill in both Discord keys before you turn My Packs on.' );
	}
	$set['mine'] = $wants && ( $works || ( $set['mine'] && $set['discord_secret'] ) );
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	if ( $works ) {
		$said[] = array( 'success', $set['mine'] ? 'Discord accepted the keys. My Packs is on for everyone.' : 'Discord accepted the keys. Only you can see My Packs for now.' );
	}
	return $said;
}

function pixelsloth_shop_save_order( $post ) {
	$saved          = pixelsloth_shop_saved();
	$saved['order'] = array_values( array_intersect( array_map( 'sanitize_key', explode( ',', pixelsloth_shop_line( $post, 'keys' ) ) ), array_keys( pixelsloth_shop_packs() ) ) );
	update_option( 'pixelsloth_shop_packs', $saved, false );
	return array( array( 'success', 'Order saved.' ) );
}

/** Keep an uploaded zip in a folder with a secret name. Returns an error message, or an empty string when it worked. */
function pixelsloth_shop_keep_zip( $key, $file ) {
	$zip = ! $file['error'] && is_uploaded_file( $file['tmp_name'] ) ? file_get_contents( $file['tmp_name'], false, null, 0, 4 ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions
	if ( "PK\x03\x04" !== $zip ) {
		return 'The zip didn\'t upload as a zip file.';
	}
	$set = pixelsloth_shop_settings();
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
		return 'The zip couldn\'t be saved.';
	}
	$old                  = pixelsloth_shop_file( $key );
	$set['files'][ $key ] = array(
		'path' => $path,
		'name' => sanitize_file_name( $file['name'] ),
		'size' => filesize( $path ),
		'time' => time(),
		'sha1' => sha1_file( $path ),
	);
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	if ( $old ) {
		wp_delete_file( $old );
	}
	return '';
}

/** Put an uploaded picture in the Media Library. Returns its ID, or an error message. */
function pixelsloth_shop_keep_picture( $file, $title ) {
	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	$types = array( 'png' => 'image/png', 'jpg|jpeg' => 'image/jpeg', 'gif' => 'image/gif', 'webp' => 'image/webp' );
	$id    = media_handle_sideload( $file, 0, $title, array( 'test_form' => false, 'mimes' => $types ) );
	return is_wp_error( $id ) ? 'The picture didn\'t upload: ' . $id->get_error_message() : $id;
}

/** The main color of a picture as "r, g, b", made bright enough to glow around the pack. */
function pixelsloth_shop_color( $id ) {
	$path = get_attached_file( $id );
	$img  = function_exists( 'imagecreatefromstring' ) && $path ? @imagecreatefromstring( (string) file_get_contents( $path ) ) : false; // phpcs:ignore
	if ( ! $img ) {
		return '';
	}
	$small = imagecreatetruecolor( 12, 12 );
	imagecopyresampled( $small, $img, 0, 0, 0, 0, 12, 12, imagesx( $img ), imagesy( $img ) );
	$sum = array( 0, 0, 0 );
	for ( $i = 0; $i < 12; $i++ ) { // The edges show the background color best.
		foreach ( array( array( $i, 0 ), array( $i, 11 ), array( 0, $i ), array( 11, $i ) ) as $at ) {
			$c = imagecolorat( $small, $at[0], $at[1] );
			$sum[0] += $c >> 16 & 255;
			$sum[1] += $c >> 8 & 255;
			$sum[2] += $c & 255;
		}
	}
	$top = max( 1, max( $sum ) );
	return implode( ', ', array_map( function ( $v ) use ( $top ) {
		return (int) round( 40 + 215 * $v / $top );
	}, $sum ) );
}

/** The files of one form field, as a list. */
function pixelsloth_shop_uploads( $name ) {
	$in  = $_FILES[ $name ] ?? null; // phpcs:ignore WordPress.Security
	$out = array();
	if ( $in ) {
		foreach ( (array) $in['name'] as $i => $file ) {
			if ( '' !== $file ) {
				$out[] = array(
					'name'     => $file,
					'tmp_name' => ( (array) $in['tmp_name'] )[ $i ],
					'error'    => ( (array) $in['error'] )[ $i ],
					'size'     => ( (array) $in['size'] )[ $i ],
				);
			}
		}
	}
	return $out;
}

/** Add a pack, or save changes to one. */
function pixelsloth_shop_save_pack( $post ) {
	$packs = pixelsloth_shop_packs();
	$key   = sanitize_key( $post['key'] ?? '' );
	$new   = '' === $key;
	$name  = pixelsloth_shop_line( $post, 'name' );
	$price = (float) pixelsloth_shop_line( $post, 'price' );
	$text  = pixelsloth_shop_line( $post, 'text' );
	if ( ! $new && ! isset( $packs[ $key ] ) ) {
		return array( array( 'error', 'I can\'t find that pack. Refresh the page and try again.' ) );
	}
	if ( '' === $name || '' === $text ) {
		return array( array( 'error', 'Fill in the name and the short text.' ) );
	}
	if ( $price < 0.5 || $price > 500 ) {
		return array( array( 'error', 'The price must be between $0.50 and $500.' ) );
	}
	foreach ( $packs as $other => $pack ) {
		if ( $other !== $key && strtolower( $pack['name'] ) === strtolower( $name ) ) {
			return array( array( 'error', 'Another pack already has that name.' ) );
		}
	}
	$picture = pixelsloth_shop_uploads( 'picture' );
	if ( $new && ! $picture ) {
		return array( array( 'error', 'Add a thumbnail.' ) );
	}
	if ( $new ) {
		$sold = get_posts( array( 'post_type' => 'ps_shop_order', 'post_status' => 'private', 'numberposts' => -1, 'fields' => 'ids' ) );
		$used = array_merge( array_keys( $packs ), array( 'all' ) );
		foreach ( $sold as $id ) {
			$used[] = get_post_meta( $id, '_ps_pack', true );
		}
		$start = trim( substr( preg_replace( '/[^a-z0-9]+/', '_', strtolower( remove_accents( $name ) ) ), 0, 40 ), '_' );
		$start = '' === $start ? 'pack' : $start;
		$key   = $start;
		for ( $n = 2; in_array( $key, $used, true ); $n++ ) {
			$key = $start . '_' . $n;
		}
	}

	// Check the files before anything is saved.
	$saved = pixelsloth_shop_saved();
	$mine  = $saved['packs'][ $key ] ?? array();
	if ( $picture ) {
		$id = pixelsloth_shop_keep_picture( $picture[0], $name );
		if ( ! is_int( $id ) ) {
			return array( array( 'error', $id ) );
		}
		$mine['picture'] = $id;
		$mine['color']   = pixelsloth_shop_color( $id );
	} elseif ( ! empty( $post['picture_off'] ) && empty( $mine['custom'] ) ) {
		unset( $mine['picture'], $mine['color'] );
	}
	$said = array();
	$zip  = pixelsloth_shop_uploads( 'zip' );
	if ( $zip ) {
		$why = pixelsloth_shop_keep_zip( $key, $zip[0] );
		if ( $why ) {
			$said[] = array( 'error', $why . ' Everything else is saved.' );
		}
	}
	$keep         = array_map( 'absint', explode( ',', pixelsloth_shop_line( $post, 'keep' ) ) );
	$mine['more'] = array_values( array_intersect( $mine['more'] ?? array(), $keep ) );
	foreach ( pixelsloth_shop_uploads( 'more' ) as $file ) {
		$id = pixelsloth_shop_keep_picture( $file, $name );
		if ( is_int( $id ) ) {
			$mine['more'][] = $id;
		} else {
			$said[] = array( 'error', $file['name'] . ': ' . $id );
		}
	}

	if ( $new ) {
		$mine['custom'] = true;
		$saved['order'] = array_merge( array( $key ), array_keys( $packs ) );
	}
	$mine['name']   = $name;
	$mine['text']   = $text;
	$mine['inside'] = array_values( array_filter( array_map( 'trim', explode( "\n", pixelsloth_shop_lines( $post, 'inside' ) ) ) ) );
	$mine['badge']  = empty( $post['new'] ) ? '' : 'New';
	$mine['hidden'] = ! empty( $post['hidden'] );

	// Text that's still the same as in the theme isn't saved, so theme updates can improve it.
	foreach ( pixelsloth_shop_packs( true )[ $key ] ?? array() as $field => $value ) {
		if ( isset( $mine[ $field ] ) && $mine[ $field ] === $value ) {
			unset( $mine[ $field ] );
		}
	}
	$mine['page'] = array();
	$normal       = pixelsloth_shop_details_text( pixelsloth_shop_details( $key, true ) );
	foreach ( array_keys( $normal ) as $field ) {
		$value = pixelsloth_shop_lines( $post, $field );
		if ( $value !== $normal[ $field ] ) {
			$mine['page'][ $field ] = $value;
		}
	}
	$saved['packs'][ $key ] = $mine;
	update_option( 'pixelsloth_shop_packs', $saved, false );

	$set                   = pixelsloth_shop_settings();
	$set['prices'][ $key ] = number_format( $price, 2, '.', '' );
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	array_unshift( $said, array( 'success', $name . ( $new ? ' is added.' : ' is saved.' ) . ( pixelsloth_shop_file( $key ) ? '' : ' It says "Coming soon" until you add its zip.' ) ) );
	return $said;
}

/** A new version of a pack: swap its zip and note what's new. The version goes up by itself: 1.1, 1.2 and so on. */
function pixelsloth_shop_save_update( $post ) {
	$key  = sanitize_key( $post['key'] ?? '' );
	$pack = pixelsloth_shop_packs()[ $key ] ?? null;
	$zip  = pixelsloth_shop_uploads( 'zip' );
	if ( ! $pack || ! $zip ) {
		return array( array( 'error', $pack ? 'Choose the new zip first.' : 'I can\'t find that pack. Refresh the page and try again.' ) );
	}
	if ( pixelsloth_shop_file( $key ) && ! $zip[0]['error'] && sha1_file( $zip[0]['tmp_name'] ) === sha1_file( pixelsloth_shop_file( $key ) ) ) {
		return array( array( 'error', 'That\'s the same zip the shop already has, so nothing changed.' ) );
	}
	$first = ! pixelsloth_shop_file( $key );
	$why   = pixelsloth_shop_keep_zip( $key, $zip[0] );
	if ( $why ) {
		return array( array( 'error', $why ) );
	}
	if ( $first ) {
		return array( array( 'success', $pack['name'] . ' has its zip now, so people can buy it.' ) );
	}
	$saved   = pixelsloth_shop_saved();
	$updates = $pack['updates'] ?? array();
	$version = '1.' . ( count( $updates ) + 1 );

	$updates[] = array(
		'version' => $version,
		'time'    => time(),
		'text'    => pixelsloth_shop_lines( $post, 'whatsnew' ),
	);
	$saved['packs'][ $key ]['updates'] = $updates;
	update_option( 'pixelsloth_shop_packs', $saved, false );
	return array( array( 'success', $pack['name'] . ' is updated to version ' . $version . '. New buyers and everyone who already bought it get this zip.' ) );
}

/* ---------- For the Discord bot, so a new zip only has to be added here ---------- */

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'pixelsloth/v1',
			'/bot/packs',
			array(
				'methods'             => 'GET',
				'permission_callback' => 'pixelsloth_bot_check_key',
				'callback'            => function () {
					$list = array();
					foreach ( pixelsloth_shop_packs() as $key => $pack ) {
						$path = pixelsloth_shop_file( $key );
						if ( $path ) {
							$file    = pixelsloth_shop_settings()['files'][ $key ];
							$updates = $pack['updates'] ?? array();
							$last    = end( $updates );
							$list[]  = array(
								'key'     => $key,
								'name'    => $pack['name'],
								'size'    => (int) filesize( $path ),
								'time'    => (int) $file['time'],
								'sha1'    => $file['sha1'] ?? sha1_file( $path ),
								'version' => $last ? $last['version'] : '',
							);
						}
					}
					$answer = new WP_REST_Response( $list );
					$answer->header( 'Cache-Control', 'no-store, private' );
					return $answer;
				},
			)
		);
		register_rest_route(
			'pixelsloth/v1',
			'/bot/pack-zip',
			array(
				'methods'             => 'GET',
				'permission_callback' => 'pixelsloth_bot_check_key',
				'callback'            => function ( WP_REST_Request $request ) {
					$path = pixelsloth_shop_file( sanitize_key( (string) $request['pack'] ) );
					if ( ! $path ) {
						return new WP_Error( 'ps_shop_zip', 'That pack has no zip.', array( 'status' => 404 ) );
					}
					while ( ob_get_level() ) {
						ob_end_clean();
					}
					header( 'Content-Type: application/zip' );
					header( 'Content-Length: ' . filesize( $path ) );
					header( 'Cache-Control: no-store, private' );
					readfile( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions
					exit;
				},
			)
		);
	}
);

/** Delete a pack that was added here. Packs people bought can only be hidden, so their downloads keep working. */
function pixelsloth_shop_delete_pack( $post ) {
	$key   = sanitize_key( $post['key'] ?? '' );
	$saved = pixelsloth_shop_saved();
	if ( empty( $saved['packs'][ $key ]['custom'] ) ) {
		return array( array( 'error', 'This pack is part of the website\'s theme. Hide it instead.' ) );
	}
	if ( get_posts( array( 'post_type' => 'ps_shop_order', 'post_status' => 'private', 'numberposts' => 1, 'meta_key' => '_ps_pack', 'meta_value' => $key ) ) ) { // phpcs:ignore WordPress.DB.SlowDBQuery
		return array( array( 'error', 'People have bought this pack and still need to download it. Hide it instead.' ) );
	}
	foreach ( pixelsloth_bot_buyers() as $own ) {
		if ( in_array( $key, array_column( $own, 'pack' ), true ) ) {
			return array( array( 'error', 'People have bought this pack on Discord and can still download it here. Hide it instead.' ) );
		}
	}
	$name = $saved['packs'][ $key ]['name'];
	$file = pixelsloth_shop_file( $key );
	unset( $saved['packs'][ $key ] );
	$saved['order'] = array_values( array_diff( $saved['order'], array( $key ) ) );
	update_option( 'pixelsloth_shop_packs', $saved, false );
	$set = pixelsloth_shop_settings();
	unset( $set['files'][ $key ], $set['prices'][ $key ] );
	if ( ( $set['sale']['pack'] ?? '' ) === $key ) {
		$set['sale']['pack'] = '';
	}
	update_option( PIXELSLOTH_SHOP_OPTION, $set, false );
	if ( $file ) {
		wp_delete_file( $file );
	}
	return array( array( 'success', $name . ' is deleted.' ) );
}
