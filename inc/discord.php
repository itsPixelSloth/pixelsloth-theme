<?php
/**
 * Staff Hub: Discord alerts through a channel webhook.
 * Events: commission changes, due-date reminders, published posts, staff logins and site edits.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function pixelsloth_discord_event_names() {
	return array(
		'commission' => 'Commission changes',
		'due'        => 'Due-date reminders',
		'posts'      => 'New published posts',
		'activity'   => 'Logins and site edits',
		'sales'      => 'Pack shop sales',
	);
}

function pixelsloth_discord_settings() {
	$o = get_option( 'pixelsloth_discord', array() );
	$o = is_array( $o ) ? $o : array();
	$d = array(
		'url'    => '',
		'purl'   => '',
		'events' => array( 'commission' => 1, 'due' => 1, 'posts' => 1, 'activity' => 1, 'sales' => 1 ),
	);
	$o = array_merge( $d, $o );
	if ( ! is_array( $o['events'] ) ) {
		$o['events'] = array();
	}
	$o['events'] += $d['events']; // Kinds added later start switched on.
	return $o;
}

function pixelsloth_discord_valid_url( $u ) {
	return (bool) preg_match( '#^https://(?:(?:ptb|canary)\.)?(?:discord|discordapp)\.com/api/webhooks/\d+/[A-Za-z0-9_\-]+$#', (string) $u );
}

function pixelsloth_discord_public( $s ) {
	$ok = pixelsloth_discord_valid_url( $s['url'] );
	return array(
		'connected' => $ok,
		'hint'      => $ok ? '…' . substr( $s['url'], -4 ) : '',
		'events'    => array_map( 'intval', $s['events'] ),
		'pconnected' => pixelsloth_discord_valid_url( $s['purl'] ),
		'phint'     => pixelsloth_discord_valid_url( $s['purl'] ) ? '…' . substr( $s['purl'], -4 ) : '',
		'invite'    => pixelsloth_discord_invite(),
	);
}

/**
 * WordPress hands back titles with some characters written as HTML codes (a dash becomes &#8211;).
 * Browsers turn those back into characters but Discord shows them as they are, so undo it here (1.19.16).
 */
function pixelsloth_discord_text( $t ) {
	return html_entity_decode( (string) $t, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
}

/**
 * Posts one message (an "embed") to the channel. Returns true when it was handed to Discord.
 * Mentions are switched off so text from the board can never ping @everyone.
 */
function pixelsloth_discord_send( $event, $title, $desc = '', $fields = array(), $color = 0xEF4A56, $link = '', $wait = false ) {
	$s = pixelsloth_discord_settings();
	if ( ! pixelsloth_discord_valid_url( $s['url'] ) ) {
		return false;
	}
	if ( $event && empty( $s['events'][ $event ] ) ) {
		return false;
	}
	if ( ! $wait ) {
		$key = 'ps_dc_' . md5( $title . '|' . $desc );
		if ( get_transient( $key ) ) {
			return false;
		}
		set_transient( $key, 1, 8 );
	}
	$embed = array(
		'title'     => pixelsloth_mb_cut( pixelsloth_discord_text( $title ), 250 ),
		'color'     => $color,
		'timestamp' => gmdate( 'c' ),
		'footer'    => array( 'text' => 'PixelSloth staff' ),
	);
	if ( '' !== $desc ) {
		$embed['description'] = pixelsloth_mb_cut( pixelsloth_discord_text( $desc ), 1800 );
	}
	if ( $link ) {
		$embed['url'] = $link;
	}
	$f = array();
	foreach ( array_slice( $fields, 0, 10 ) as $name => $value ) {
		if ( '' === (string) $value ) {
			continue;
		}
		$f[] = array( 'name' => pixelsloth_mb_cut( pixelsloth_discord_text( $name ), 250 ), 'value' => pixelsloth_mb_cut( pixelsloth_discord_text( $value ), 1000 ), 'inline' => true );
	}
	if ( $f ) {
		$embed['fields'] = $f;
	}
	$res = wp_remote_post(
		$s['url'],
		array(
			'timeout'  => $wait ? 10 : 3,
			'blocking' => $wait,
			'headers'  => array( 'Content-Type' => 'application/json' ),
			'body'     => wp_json_encode(
				array(
					'username'         => 'PixelSloth Staff',
					'allowed_mentions' => array( 'parse' => array() ),
					'embeds'           => array( $embed ),
				)
			),
		)
	);
	if ( ! $wait ) {
		return ! is_wp_error( $res );
	}
	if ( is_wp_error( $res ) ) {
		return $res->get_error_message();
	}
	$code = (int) wp_remote_retrieve_response_code( $res );
	return ( $code >= 200 && $code < 300 ) ? true : 'Discord answered with code ' . $code . '.';
}

function pixelsloth_discord_who() {
	$u = wp_get_current_user();
	return $u && $u->exists() ? $u->display_name : 'Someone';
}

/* ---------- Commission changes ---------- */
function pixelsloth_discord_commission( $e, $item ) {
	$type = isset( $e['t'] ) ? $e['t'] : '';
	if ( ! in_array( $type, array( 'added', 'moved', 'deleted', 'cleared' ), true ) ) {
		return;
	}
	$names  = pixelsloth_commission_status_names();
	$status = isset( $e['status'], $names[ $e['status'] ] ) ? $names[ $e['status'] ] : '';
	$title  = isset( $e['title'] ) ? $e['title'] : 'Commission';
	$who    = isset( $e['who'] ) && $e['who'] ? $e['who'] : 'Someone';
	$fields = array();
	if ( ! empty( $item['due'] ) ) {
		$fields['Due'] = pixelsloth_due_label( $item['due'] );
	}
	if ( ! empty( $item['price'] ) ) {
		$fields['Price'] = pixelsloth_money( $item['price'] );
	}
	switch ( $type ) {
		case 'added':
			pixelsloth_discord_send( 'commission', '➕ New commission: ' . $title, $who . ' added it to the board' . ( $status ? ' (' . $status . ')' : '' ) . '.', $fields, 0x57F287, pixelsloth_commissions_url() );
			break;
		case 'moved':
			pixelsloth_discord_send( 'commission', ( 'done' === $e['status'] ? '✅ ' : '🔄 ' ) . $title . ' → ' . $status, $who . ' moved it.', $fields, array( 'new' => 0x3BA5F5, 'active' => 0xF5A524, 'waiting' => 0xA970FF, 'done' => 0x57F287 )[ $e['status'] ] ?? 0x3BA5F5, pixelsloth_commissions_url() );
			break;
		case 'deleted':
			pixelsloth_discord_send( 'commission', '🗑️ Commission removed: ' . $title, $who . ' removed it from the board.', array(), 0xED4245, pixelsloth_commissions_url() );
			break;
		case 'cleared':
			pixelsloth_discord_send( 'commission', '🗄️ Finished commissions archived', $who . ' moved the Done column to the archive.', array(), 0x99AAB5, pixelsloth_commissions_url() );
			break;
	}
}

/* ---------- Due-date reminder (once a morning) ---------- */
add_action(
	'init',
	function () {
		$s    = pixelsloth_discord_settings();
		$want = pixelsloth_discord_valid_url( $s['url'] ) && ! empty( $s['events']['due'] );
		$next = wp_next_scheduled( 'pixelsloth_discord_due' );
		if ( $want && ! $next ) {
			$t = new DateTime( 'today 09:00', wp_timezone() );
			if ( $t->getTimestamp() <= time() ) {
				$t->modify( '+1 day' );
			}
			wp_schedule_single_event( $t->getTimestamp(), 'pixelsloth_discord_due' ); // One morning at a time, so it stays at 9 when the clocks change.
		} elseif ( ! $want && $next ) {
			wp_clear_scheduled_hook( 'pixelsloth_discord_due' );
		}
	}
);

add_action(
	'pixelsloth_discord_due',
	function () {
		wp_clear_scheduled_hook( 'pixelsloth_discord_due' ); // The next page load plans tomorrow's.
		$today = wp_date( 'Y-m-d' );
		if ( get_option( 'pixelsloth_discord_last_due' ) === $today ) {
			return;
		}
		$rows = array();
		foreach ( pixelsloth_commissions() as $c ) {
			if ( isset( $c['status'], $c['due'] ) && 'done' !== $c['status'] && $c['due'] && $c['due'] <= $today ) {
				$rows[] = $c;
			}
		}
		if ( ! $rows ) {
			return;
		}
		usort( $rows, function ( $a, $b ) { return strcmp( $a['due'], $b['due'] ); } );
		$lines = array();
		foreach ( array_slice( $rows, 0, 15 ) as $c ) {
			$lines[] = '• ' . pixelsloth_commission_name( $c ) . ' · ' . pixelsloth_due_label( $c['due'] );
		}
		update_option( 'pixelsloth_discord_last_due', $today, false );
		pixelsloth_discord_send( 'due', '⏰ Commissions due today or overdue', implode( "\n", $lines ), array(), 0xFF6B35, pixelsloth_commissions_url() );
	}
);

/* ---------- New published posts ---------- */
add_action(
	'transition_post_status',
	function ( $new, $old, $post ) {
		if ( 'publish' !== $new || 'publish' === $old || wp_is_post_revision( $post ) || ! in_array( $post->post_type, pixelsloth_staff_types(), true ) ) {
			return;
		}
		$title = get_the_title( $post ) ? get_the_title( $post ) : '(no title)';
		pixelsloth_discord_send( 'posts', '📝 Published: ' . $title, pixelsloth_discord_who() . ' published a new ' . strtolower( pixelsloth_type_label( $post ) ) . '.', array( 'Type' => pixelsloth_type_label( $post ) ), 0x5865F2, get_permalink( $post ) );
	},
	10,
	3
);

/* ---------- Staff logins and site edits ---------- */
add_action(
	'wp_login',
	function ( $login, $user ) {
		if ( ! user_can( $user, pixelsloth_staff_cap() ) ) {
			return;
		}
		$key = 'ps_dc_login_' . (int) $user->ID;
		if ( get_transient( $key ) ) {
			return;
		}
		set_transient( $key, 1, 6 * HOUR_IN_SECONDS );
		pixelsloth_discord_send( 'activity', '🔑 ' . $user->display_name . ' logged in', 'Signed in to the website.', array(), 0x2DD4BF );
	},
	10,
	2
);

add_action(
	'post_updated',
	function ( $id, $after, $before ) {
		if ( 'publish' !== $after->post_status || 'publish' !== $before->post_status || wp_is_post_revision( $id ) || ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) ) {
			return;
		}
		if ( ! in_array( $after->post_type, array_merge( pixelsloth_staff_types(), array( 'page' ) ), true ) ) {
			return;
		}
		$key = 'ps_dc_edit_' . (int) $id;
		if ( get_transient( $key ) ) {
			return;
		}
		set_transient( $key, 1, 30 * MINUTE_IN_SECONDS );
		$title = get_the_title( $id ) ? get_the_title( $id ) : '(no title)';
		pixelsloth_discord_send( 'activity', '✏️ Updated: ' . $title, pixelsloth_discord_who() . ' edited a published ' . strtolower( pixelsloth_type_label( $after ) ) . '.', array(), 0xEB459E, get_permalink( $id ) );
	},
	10,
	3
);

add_action(
	'upgrader_process_complete',
	function ( $upgrader, $extra ) {
		if ( empty( $extra['action'] ) || 'update' !== $extra['action'] || empty( $extra['type'] ) ) {
			return;
		}
		$names = array();
		if ( 'theme' === $extra['type'] ) {
			$slugs = isset( $extra['themes'] ) ? (array) $extra['themes'] : ( isset( $extra['theme'] ) ? array( $extra['theme'] ) : array() );
			foreach ( $slugs as $slug ) {
				$t       = wp_get_theme( $slug );
				$names[] = $t->exists() ? $t->get( 'Name' ) . ' ' . $t->get( 'Version' ) : $slug;
			}
		} elseif ( 'plugin' === $extra['type'] ) {
			$files = isset( $extra['plugins'] ) ? (array) $extra['plugins'] : ( isset( $extra['plugin'] ) ? array( $extra['plugin'] ) : array() );
			foreach ( $files as $file ) {
				$names[] = dirname( $file ) && '.' !== dirname( $file ) ? dirname( $file ) : basename( $file, '.php' );
			}
		} elseif ( 'core' === $extra['type'] ) {
			$names[] = 'WordPress';
		}
		if ( ! $names ) {
			return;
		}
		pixelsloth_discord_send( 'activity', '⬆️ Site update installed', pixelsloth_discord_who() . ' updated: ' . implode( ', ', array_slice( $names, 0, 8 ) ), array(), 0xFEE75C );
	},
	10,
	2
);

/* ---------- Settings box (administrators only) ---------- */
add_filter(
	'pixelsloth_staff_panel',
	function ( $html, $type ) {
		if ( 'discord' !== $type ) {
			return $html;
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			return '';
		}
		return pixelsloth_panel_box( 'discord', 'Discord invite link and alerts', '<div data-ps-discord="' . esc_attr( wp_json_encode( pixelsloth_discord_public( pixelsloth_discord_settings() ) ) ) . '"></div>' );
	},
	10,
	2
);

add_action(
	'wp_ajax_ps_discord_save',
	function () {
		pixelsloth_ajax_guard();
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Only administrators can change this.', 403 );
		}
		$s = pixelsloth_discord_settings();
		if ( ! empty( $_POST['clear'] ) ) {
			$s['url'] = '';
		} elseif ( isset( $_POST['url'] ) && '' !== trim( (string) wp_unslash( $_POST['url'] ) ) ) {
			$url = trim( (string) wp_unslash( $_POST['url'] ) );
			if ( ! pixelsloth_discord_valid_url( $url ) ) {
				wp_send_json_error( 'That does not look like a Discord webhook link. It starts with https://discord.com/api/webhooks/', 400 );
			}
			$s['url'] = $url;
		}
		$ev = isset( $_POST['events'] ) ? json_decode( wp_unslash( $_POST['events'] ), true ) : array();
		foreach ( array_keys( pixelsloth_discord_event_names() ) as $k ) {
			$s['events'][ $k ] = ! empty( $ev[ $k ] ) ? 1 : 0;
		}
		update_option( 'pixelsloth_discord', $s, false );
		wp_send_json_success( pixelsloth_discord_public( $s ) );
	}
);

/* Server invite link used by every Discord button on the site (see pixelsloth_discord_invite() in functions.php). */
add_action(
	'wp_ajax_ps_discord_invite_save',
	function () {
		pixelsloth_ajax_guard();
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Only administrators can change this.', 403 );
		}
		$url = trim( (string) wp_unslash( isset( $_POST['invite'] ) ? $_POST['invite'] : '' ) );
		if ( '' !== $url && ! preg_match( '#^https?://#i', $url ) ) {
			$url = 'https://' . $url;
		}
		$url  = preg_replace( '#^http://#i', 'https://', $url );
		$code = pixelsloth_discord_invite_code( $url );
		if ( ! $code ) {
			wp_send_json_error( 'That does not look like a Discord invite link. It looks like https://discord.gg/abc123', 400 );
		}
		$url = 'https://discord.gg/' . $code;
		$was = pixelsloth_discord_invite_code( pixelsloth_discord_invite() );
		if ( strcasecmp( $was, $code ) ) {
			$past   = get_option( 'pixelsloth_discord_invite_old', array() );
			$past   = is_array( $past ) ? $past : array();
			$past[] = $was;
			update_option( 'pixelsloth_discord_invite_old', array_slice( array_values( array_unique( $past ) ), -30 ), false );
		}
		update_option( 'pixelsloth_discord_invite', $url, true );
		wp_send_json_success( pixelsloth_discord_public( pixelsloth_discord_settings() ) );
	}
);

add_action(
	'wp_ajax_ps_discord_test',
	function () {
		pixelsloth_ajax_guard();
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Only administrators can do this.', 403 );
		}
		$r = pixelsloth_discord_send( '', '✅ Test from your website', pixelsloth_discord_who() . ' sent a test message from the Staff Hub. Alerts are working.', array(), 0x57F287, home_url( '/' ), true );
		if ( true === $r ) {
			wp_send_json_success( 'Sent! Check your Discord channel.' );
		}
		wp_send_json_error( is_string( $r ) ? $r : 'Add a webhook link first.', 400 );
	}
);

/* ---------- New portfolio items go to the public #portfolio channel (its own webhook) ---------- */
function pixelsloth_discord_portfolio_send( $post, $wait = false, $intro = '🎨 New in the portfolio!' ) {
	$s = pixelsloth_discord_settings();
	if ( ! pixelsloth_discord_valid_url( $s['purl'] ) ) {
		return false;
	}
	$post  = get_post( $post );
	$title = get_the_title( $post ) ? get_the_title( $post ) : 'New creation';
	$embed = array(
		'title'     => pixelsloth_mb_cut( pixelsloth_discord_text( $title ), 250 ),
		'url'       => get_permalink( $post ),
		'color'     => 0xEF4A56,
		'timestamp' => gmdate( 'c' ),
		'footer'    => array( 'text' => 'pixelsloth.net' ),
	);
	$txt = trim( wp_strip_all_tags( has_excerpt( $post ) ? get_the_excerpt( $post ) : strip_shortcodes( $post->post_content ) ) );
	$txt = trim( preg_replace( '/\s+/', ' ', $txt ) );
	if ( '' !== $txt ) {
		$embed['description'] = pixelsloth_mb_cut( pixelsloth_discord_text( $txt ), 300 );
	}
	$img = get_the_post_thumbnail_url( $post, 'large' );
	if ( $img ) {
		$embed['image'] = array( 'url' => $img );
	}
	$terms = get_the_terms( $post, pixelsloth_portfolio_taxonomy() );
	if ( $terms && ! is_wp_error( $terms ) ) {
		$embed['fields'] = array( array( 'name' => 'Category', 'value' => pixelsloth_mb_cut( pixelsloth_discord_text( implode( ', ', wp_list_pluck( $terms, 'name' ) ) ), 200 ), 'inline' => true ) );
	}
	$res = wp_remote_post(
		$s['purl'],
		array(
			'timeout'  => $wait ? 10 : 3,
			'blocking' => $wait,
			'headers'  => array( 'Content-Type' => 'application/json' ),
			'body'     => wp_json_encode(
				array(
					'username'         => 'PixelSloth',
					'content'          => $intro,
					'allowed_mentions' => array( 'parse' => array() ),
					'embeds'           => array( $embed ),
				)
			),
		)
	);
	if ( ! $wait ) {
		return ! is_wp_error( $res );
	}
	if ( is_wp_error( $res ) ) {
		return $res->get_error_message();
	}
	$code = (int) wp_remote_retrieve_response_code( $res );
	return ( $code >= 200 && $code < 300 ) ? true : 'Discord answered with code ' . $code . '.';
}

function pixelsloth_discord_portfolio_maybe( $post ) {
	$post = get_post( $post );
	$cpt  = pixelsloth_portfolio_type_any();
	if ( ! $post || ! $cpt || $cpt !== $post->post_type || 'publish' !== $post->post_status || wp_is_post_revision( $post ) ) {
		return;
	}
	if ( get_post_meta( $post->ID, '_ps_discord_shared', true ) || ! pixelsloth_discord_valid_url( pixelsloth_discord_settings()['purl'] ) ) {
		return;
	}
	update_post_meta( $post->ID, '_ps_discord_shared', time() ); // once per item, ever
	pixelsloth_discord_portfolio_send( $post );
}

// Runs after the editor has saved the image and categories too, so the card is complete.
add_action(
	'wp_after_insert_post',
	function ( $id, $post, $update, $before ) {
		if ( $before && 'publish' === $before->post_status ) {
			return;
		}
		pixelsloth_discord_portfolio_maybe( $post );
	},
	20,
	4
);

// Scheduled items publish through a different path.
add_action(
	'transition_post_status',
	function ( $new, $old, $post ) {
		if ( 'future' === $old && 'publish' === $new ) {
			pixelsloth_discord_portfolio_maybe( $post );
		}
	},
	20,
	3
);

add_action(
	'wp_ajax_ps_discord_portfolio_save',
	function () {
		pixelsloth_ajax_guard();
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Only administrators can change this.', 403 );
		}
		$s = pixelsloth_discord_settings();
		if ( ! empty( $_POST['clear'] ) ) {
			$s['purl'] = '';
		} else {
			$url = isset( $_POST['url'] ) ? trim( (string) wp_unslash( $_POST['url'] ) ) : '';
			if ( '' === $url ) {
				wp_send_json_error( 'Paste the webhook link for your #portfolio channel first.', 400 );
			}
			if ( ! pixelsloth_discord_valid_url( $url ) ) {
				wp_send_json_error( 'That does not look like a Discord webhook link. It starts with https://discord.com/api/webhooks/', 400 );
			}
			$s['purl'] = $url;
		}
		update_option( 'pixelsloth_discord', $s, false );
		wp_send_json_success( pixelsloth_discord_public( $s ) );
	}
);

add_action(
	'wp_ajax_ps_discord_portfolio_test',
	function () {
		pixelsloth_ajax_guard();
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Only administrators can do this.', 403 );
		}
		$q = new WP_Query( array( 'post_type' => pixelsloth_portfolio_type_any() ?: 'post', 'posts_per_page' => 1, 'post_status' => 'publish', 'meta_key' => '_thumbnail_id', 'no_found_rows' => true ) );
		if ( ! $q->posts ) {
			wp_send_json_error( 'Publish a portfolio item first, then I can send it as a test.', 400 );
		}
		$r = pixelsloth_discord_portfolio_send( $q->posts[0], true );
		if ( true === $r ) {
			wp_send_json_success( 'Sent your latest portfolio item as a test. Check #portfolio.' );
		}
		wp_send_json_error( is_string( $r ) ? $r : 'Add a webhook link first.', 400 );
	}
);

// Repost every published portfolio item, oldest first, a few per request (1.12.9).
// The Staff Hub button calls this again with the next offset until it says done.
add_action(
	'wp_ajax_ps_discord_portfolio_repost_all',
	function () {
		pixelsloth_ajax_guard();
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Only administrators can do this.', 403 );
		}
		if ( ! pixelsloth_discord_valid_url( pixelsloth_discord_settings()['purl'] ) ) {
			wp_send_json_error( 'Connect the #portfolio webhook first.', 400 );
		}
		@set_time_limit( 60 ); // phpcs:ignore
		$offset = isset( $_POST['offset'] ) ? max( 0, (int) $_POST['offset'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Missing
		$batch  = 5;
		$q      = new WP_Query( array( 'post_type' => pixelsloth_portfolio_type_any() ?: 'post', 'posts_per_page' => $batch, 'offset' => $offset, 'post_status' => 'publish', 'orderby' => array( 'date' => 'ASC', 'ID' => 'ASC' ), 'no_found_rows' => true ) );
		$sent   = 0;
		foreach ( $q->posts as $p ) {
			$r = pixelsloth_discord_portfolio_send( $p, true, '🎨 From the portfolio' );
			if ( true !== $r ) {
				wp_send_json_error( 'Posted ' . ( $offset + $sent ) . ', then stopped: ' . ( is_string( $r ) ? $r : 'Discord did not accept it.' ), 400 );
			}
			update_post_meta( $p->ID, '_ps_discord_shared', time() );
			$sent++;
			usleep( 1300000 ); // stay under Discord's rate limit
		}
		wp_send_json_success( array( 'sent' => $sent, 'next' => $offset + $sent, 'done' => count( $q->posts ) < $batch ) );
	}
);

// Lets staff create items through the editor or REST API already marked as shared,
// so they do not post on publish (used when adding many items before a full repost).
add_action(
	'init',
	function () {
		$type = pixelsloth_portfolio_type_any();
		if ( ! $type ) {
			return;
		}
		add_post_type_support( $type, 'custom-fields' ); // the REST API only accepts meta when this is on
		register_post_meta(
			$type,
			'_ps_discord_shared',
			array(
				'type'          => 'integer',
				'single'        => true,
				'show_in_rest'  => true,
				'auth_callback' => function () {
					return current_user_can( 'edit_posts' );
				},
			)
		);
	},
	20
);

// One-time helper: posts the latest portfolio items (oldest first) so a new channel is not empty.
add_action(
	'wp_ajax_ps_discord_portfolio_backfill',
	function () {
		pixelsloth_ajax_guard();
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Only administrators can do this.', 403 );
		}
		if ( ! pixelsloth_discord_valid_url( pixelsloth_discord_settings()['purl'] ) ) {
			wp_send_json_error( 'Connect the #portfolio webhook first.', 400 );
		}
		@set_time_limit( 90 ); // phpcs:ignore
		$q     = new WP_Query( array( 'post_type' => pixelsloth_portfolio_type_any() ?: 'post', 'posts_per_page' => 10, 'post_status' => 'publish', 'orderby' => 'date', 'order' => 'DESC', 'no_found_rows' => true ) );
		$posts = array_reverse( $q->posts );
		$sent  = 0;
		$skip  = 0;
		foreach ( $posts as $p ) {
			if ( get_post_meta( $p->ID, '_ps_discord_shared', true ) ) {
				$skip++;
				continue;
			}
			$r = pixelsloth_discord_portfolio_send( $p, true, '🎨 From the portfolio' );
			if ( true !== $r ) {
				wp_send_json_error( ( $sent ? 'Posted ' . $sent . ', then stopped: ' : '' ) . ( is_string( $r ) ? $r : 'Discord did not accept it.' ), 400 );
			}
			update_post_meta( $p->ID, '_ps_discord_shared', time() );
			$sent++;
			usleep( 1300000 ); // stay under Discord's rate limit
		}
		$msg = 'Posted ' . $sent . ' item' . ( 1 === $sent ? '' : 's' ) . ' to #portfolio.';
		if ( $skip ) {
			$msg .= ' ' . $skip . ' already shared, skipped.';
		}
		wp_send_json_success( $msg );
	}
);
