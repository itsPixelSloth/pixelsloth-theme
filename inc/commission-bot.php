<?php
/**
 * Discord commission bot -> commission board.
 *
 * The PixelSloth Commissions Discord bot adds a card when a request is accepted and moves it
 * along (Waiting on client, Done) as the ticket progresses. It signs in with a secret key that an
 * administrator copies from Settings > PixelSloth Bot.
 *
 * POST /wp-json/pixelsloth/v1/bot/commission
 *   Header X-PixelSloth-Key: <key>   (or "key" in the JSON body)
 *   JSON: id (to update a card), client, title, type, contact, notes, price, status, paid, by
 *   Returns: { ok: true, id: "<card id>" }
 *
 * GET /wp-json/pixelsloth/v1/bot/commissions (same key): read-only copy of the board for the
 *   Desktop Work Tree app.
 *
 * POST /wp-json/pixelsloth/v1/bot/commission/delete (same key): JSON id, deletes that card (since 1.17.2).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function pixelsloth_bot_key() {
	return (string) get_option( 'pixelsloth_bot_key', '' );
}

function pixelsloth_bot_new_key() {
	$key = wp_generate_password( 48, false, false );
	update_option( 'pixelsloth_bot_key', $key, false );
	return $key;
}

function pixelsloth_bot_check_key( WP_REST_Request $request ) {
	$saved = pixelsloth_bot_key();
	$given = (string) $request->get_header( 'x_pixelsloth_key' );
	if ( '' === $given ) {
		$given = (string) $request->get_param( 'key' );
	}
	if ( '' === $saved || '' === $given || ! hash_equals( $saved, $given ) ) {
		return new WP_Error( 'pixelsloth_bad_key', 'Wrong or missing bot key.', array( 'status' => 401 ) );
	}
	return true;
}

/**
 * Keep this answer out of the host's page cache, for answers that aren't for everyone.
 *
 * The page cache goes by the address alone and doesn't follow "Cache-Control: no-store", so every
 * answer that depends on a key or a cookie has to call this.
 */
function pixelsloth_never_save() {
	if ( function_exists( 'batcache_cancel' ) ) {
		batcache_cancel();
	}
	if ( ! defined( 'DONOTCACHEPAGE' ) ) {
		define( 'DONOTCACHEPAGE', true ); // Other page caches look at this one.
	}
}

/** True for the theme's own answers for the bot, buyers and calendar apps. Only the head list is for everyone. */
function pixelsloth_private_route( WP_REST_Request $request ) {
	$route = strtolower( $request->get_route() );
	return 0 === strpos( $route, '/pixelsloth/v1/' ) && 0 !== strpos( $route, '/pixelsloth/v1/heads' );
}

// Runs before the key is checked, so "wrong key" answers aren't saved either (the bot could get one of those).
add_filter(
	'rest_pre_dispatch',
	function ( $result, $server, $request ) {
		if ( pixelsloth_private_route( $request ) ) {
			pixelsloth_never_save();
		}
		return $result;
	},
	10,
	3
);
add_filter(
	'rest_post_dispatch',
	function ( $response, $server, $request ) {
		if ( pixelsloth_private_route( $request ) ) {
			$response->header( 'Cache-Control', 'no-store, private' );
		}
		return $response;
	},
	10,
	3
);

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'pixelsloth/v1',
			'/bot/commission',
			array(
				'methods'             => 'POST',
				'callback'            => 'pixelsloth_bot_save_commission',
				'permission_callback' => 'pixelsloth_bot_check_key',
			)
		);
		// Read-only feed for the Desktop Work Tree app (same key as the bot). Changes nothing.
		register_rest_route(
			'pixelsloth/v1',
			'/bot/commissions',
			array(
				'methods'             => 'GET',
				'callback'            => 'pixelsloth_bot_list_commissions',
				'permission_callback' => 'pixelsloth_bot_check_key',
			)
		);
		// Delete one card (SlothOS desktop app). Logged like a delete on the board, so money history stays right.
		register_rest_route(
			'pixelsloth/v1',
			'/bot/commission/delete',
			array(
				'methods'             => 'POST',
				'callback'            => 'pixelsloth_bot_delete_commission',
				'permission_callback' => 'pixelsloth_bot_check_key',
			)
		);
		register_rest_route(
			'pixelsloth/v1',
			'/bot/ping',
			array(
				'methods'             => 'POST',
				'callback'            => function () {
					return array( 'ok' => true, 'site' => get_bloginfo( 'name' ) );
				},
				'permission_callback' => 'pixelsloth_bot_check_key',
			)
		);
	}
);

/**
 * Money earned per month (Y-m => dollars) from finished commissions, using the same rule as
 * pixelsloth_commission_money(): the newest event for each commission decides.
 */
function pixelsloth_commission_money_by_month() {
	$seen   = array();
	$months = array();
	foreach ( pixelsloth_commission_log() as $e ) {
		$id = isset( $e['id'] ) ? $e['id'] : '';
		if ( '' === $id || isset( $seen[ $id ] ) || ! in_array( isset( $e['t'] ) ? $e['t'] : '', array( 'added', 'moved', 'edited', 'deleted' ), true ) ) {
			continue;
		}
		$seen[ $id ] = true;
		if ( 'deleted' !== $e['t'] && isset( $e['status'] ) && 'done' === $e['status'] && ! empty( $e['at'] ) ) {
			$m            = wp_date( 'Y-m', (int) $e['at'] );
			$months[ $m ] = ( isset( $months[ $m ] ) ? $months[ $m ] : 0 ) + (float) ( isset( $e['price'] ) ? $e['price'] : 0 );
		}
	}
	krsort( $months );
	return $months;
}

/**
 * GET /wp-json/pixelsloth/v1/bot/commissions
 *   Header X-PixelSloth-Key: <key>
 *   Returns every card on the board plus the labels the board uses and the latest history,
 *   so the Desktop Work Tree app can show the same board. Read-only.
 *   Since 1.16.1 it also has money (this month + open), months (earned per month) and coins (CYT coin log + rate).
 *   Since 1.16.3 it also has stats: site views (Jetpack Stats when connected, else the theme's own counter).
 */
function pixelsloth_bot_list_commissions( WP_REST_Request $request ) {
	$response = rest_ensure_response(
		array(
			'ok'          => true,
			'site'        => get_bloginfo( 'name' ),
			'board_url'   => pixelsloth_commissions_url(),
			'statuses'    => pixelsloth_commission_status_names(),
			'steps'       => pixelsloth_commission_steps(),
			'types'       => pixelsloth_commission_types(),
			'commissions' => pixelsloth_commissions(),
			'log'         => array_slice( pixelsloth_commission_log(), 0, 40 ),
			'money'       => pixelsloth_commission_money(),
			'months'      => pixelsloth_commission_money_by_month(),
			'coins'       => function_exists( 'pixelsloth_cyt_payload' ) ? pixelsloth_cyt_payload() : null,
			'stats'       => function_exists( 'pixelsloth_site_stats' ) ? pixelsloth_site_stats() : null,
			'time'        => time(),
		)
	);
	$response->header( 'Cache-Control', 'no-store' );
	return $response;
}

/**
 * POST /wp-json/pixelsloth/v1/bot/commission/delete
 *   Header X-PixelSloth-Key: <key>
 *   JSON: id (card to delete)
 *   Returns: { ok: true, id } or 404 when no card has that id.
 */
function pixelsloth_bot_delete_commission( WP_REST_Request $request ) {
	$raw   = (array) $request->get_json_params();
	$id    = isset( $raw['id'] ) ? preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) $raw['id'] ) : '';
	$list  = array();
	$found = false;
	foreach ( pixelsloth_commissions() as $c ) {
		if ( '' !== $id && isset( $c['id'] ) && $c['id'] === $id ) {
			$found = true;
			pixelsloth_commission_log_add( 'deleted', pixelsloth_commission_name( $c ), '', $c );
		} else {
			$list[] = $c;
		}
	}
	if ( ! $found ) {
		return new WP_Error( 'pixelsloth_no_card', 'That commission is not on the board any more.', array( 'status' => 404 ) );
	}
	update_option( 'pixelsloth_commissions', $list, false );
	return array( 'ok' => true, 'id' => $id );
}

function pixelsloth_bot_save_commission( WP_REST_Request $request ) {
	$raw  = (array) $request->get_json_params();
	$list = pixelsloth_commissions();
	$id   = isset( $raw['id'] ) ? preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) $raw['id'] ) : '';
	$by   = isset( $raw['by'] ) && '' !== trim( (string) $raw['by'] ) ? pixelsloth_mb_cut( sanitize_text_field( $raw['by'] ), 60 ) : 'Discord bot';

	// Only the fields the bot sent are changed; everything else on the card stays as staff left it.
	$fields = array();
	if ( isset( $raw['client'] ) ) {
		$fields['client'] = pixelsloth_mb_cut( sanitize_text_field( $raw['client'] ), 80 );
	}
	if ( isset( $raw['title'] ) ) {
		$fields['title'] = pixelsloth_mb_cut( sanitize_text_field( $raw['title'] ), 120 );
	}
	if ( isset( $raw['contact'] ) ) {
		$fields['contact'] = pixelsloth_mb_cut( sanitize_text_field( $raw['contact'] ), 120 );
	}
	if ( isset( $raw['notes'] ) ) {
		$fields['notes'] = pixelsloth_mb_cut( sanitize_textarea_field( $raw['notes'] ), 1000 );
	}
	if ( isset( $raw['price'] ) ) {
		$fields['price'] = pixelsloth_clean_price( $raw['price'] );
	}
	if ( isset( $raw['type'] ) ) {
		$fields['type'] = in_array( $raw['type'], pixelsloth_commission_types(), true ) ? $raw['type'] : 'Other';
	}
	if ( isset( $raw['status'] ) && in_array( $raw['status'], pixelsloth_commission_statuses(), true ) ) {
		$fields['status'] = $raw['status'];
	}
	if ( isset( $raw['paid'] ) ) {
		$fields['paid'] = ! empty( $raw['paid'] ) ? 1 : 0;
	}
	if ( isset( $raw['due'] ) ) {
		$fields['due'] = preg_match( '/^\d{4}-\d{2}-\d{2}$/', (string) $raw['due'] ) ? (string) $raw['due'] : '';
	}
	if ( isset( $raw['steps'] ) && is_array( $raw['steps'] ) ) {
		$steps_in        = array_values( $raw['steps'] );
		$fields['steps'] = array();
		foreach ( pixelsloth_commission_steps() as $i => $unused ) {
			$fields['steps'][] = ! empty( $steps_in[ $i ] ) ? 1 : 0;
		}
	}

	$GLOBALS['pixelsloth_actor'] = $by;

	foreach ( $list as $i => $c ) {
		if ( $id && isset( $c['id'] ) && $c['id'] === $id ) {
			$old_status = isset( $c['status'] ) ? $c['status'] : 'new';
			$item       = array_merge( $c, $fields );
			$item['by'] = $by;
			$item['at'] = time();
			if ( 'done' === $item['status'] && 'done' !== $old_status ) {
				$item['done_at'] = time();
			}
			if ( 'done' !== $item['status'] ) {
				$item['archived'] = 0;
			}
			$list[ $i ] = $item;
			update_option( 'pixelsloth_commissions', array_values( $list ), false );
			pixelsloth_commission_log_add( $old_status !== $item['status'] ? 'moved' : 'edited', pixelsloth_commission_name( $item ), $item['status'], $item );
			return array( 'ok' => true, 'id' => $id );
		}
	}

	// New card (also used when the card was deleted from the board by hand).
	if ( count( $list ) >= 300 ) {
		return new WP_Error( 'pixelsloth_full', 'The board is full. Delete some archived commissions first.', array( 'status' => 400 ) );
	}
	$item = array_merge(
		array(
			'client'  => '',
			'title'   => '',
			'status'  => 'new',
			'due'     => '',
			'price'   => '',
			'contact' => '',
			'notes'   => '',
			'type'    => '',
			'paid'    => 0,
			'steps'   => array_fill( 0, count( pixelsloth_commission_steps() ), 0 ),
		),
		$fields
	);
	if ( '' === $item['client'] && '' === $item['title'] ) {
		return new WP_Error( 'pixelsloth_empty', 'Add a client or a description.', array( 'status' => 400 ) );
	}
	$item['archived'] = 0;
	$item['by']       = $by;
	$item['at']       = time();
	$item['id']       = wp_generate_uuid4();
	$item['created']  = time();
	if ( 'done' === $item['status'] ) {
		$item['done_at'] = time();
	}
	$list[] = $item;
	update_option( 'pixelsloth_commissions', array_values( $list ), false );
	pixelsloth_commission_log_add( 'added', pixelsloth_commission_name( $item ), $item['status'], $item );
	return array( 'ok' => true, 'id' => $item['id'] );
}

/* ---------- Settings > PixelSloth Bot (administrators): copy or replace the key ---------- */
add_action(
	'admin_menu',
	function () {
		add_options_page( 'PixelSloth Bot', 'PixelSloth Bot', 'manage_options', 'pixelsloth-bot', 'pixelsloth_bot_settings_page' );
	}
);

function pixelsloth_bot_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$notice = '';
	if ( isset( $_POST['pixelsloth_bot_new'] ) && check_admin_referer( 'pixelsloth_bot_key' ) ) {
		pixelsloth_bot_new_key();
		$notice = 'New key made. Paste it into the bot\'s config.py and restart the bot - the old key no longer works.';
	}
	$key = pixelsloth_bot_key();
	if ( '' === $key ) {
		$key = pixelsloth_bot_new_key();
	}
	?>
	<div class="wrap">
		<h1>PixelSloth Bot</h1>
		<?php if ( $notice ) : ?>
			<div class="notice notice-success"><p><?php echo esc_html( $notice ); ?></p></div>
		<?php endif; ?>
		<p>The PixelSloth Commissions Discord bot uses these to add accepted commissions to the Staff Hub board.<br>
		Copy both into the bot's <code>config.py</code>. Keep the key secret - anyone with it can add cards to your board.</p>
		<table class="form-table" role="presentation">
			<tr>
				<th scope="row">WEBSITE_URL</th>
				<td><input type="text" class="regular-text code" readonly value="<?php echo esc_attr( untrailingslashit( home_url() ) ); ?>" onclick="this.select()"></td>
			</tr>
			<tr>
				<th scope="row">WEBSITE_KEY</th>
				<td><input type="text" class="large-text code" readonly value="<?php echo esc_attr( $key ); ?>" onclick="this.select()"></td>
			</tr>
		</table>
		<form method="post">
			<?php wp_nonce_field( 'pixelsloth_bot_key' ); ?>
			<p><button type="submit" name="pixelsloth_bot_new" value="1" class="button" onclick="return confirm('Make a new key? The bot will stop updating the board until you paste the new key into config.py.');">Make a new key</button></p>
		</form>
		<?php do_action( 'pixelsloth_bot_settings_after' ); ?>
	</div>
	<?php
}
