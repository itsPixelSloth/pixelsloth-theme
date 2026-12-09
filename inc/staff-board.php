<?php
/**
 * Staff Hub: shared commission board (New / In progress / Waiting on client / Done).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function pixelsloth_commission_statuses() {
	return array( 'new', 'active', 'waiting', 'done' );
}

function pixelsloth_commissions() {
	$list = get_option( 'pixelsloth_commissions', array() );
	return is_array( $list ) ? array_values( $list ) : array();
}

function pixelsloth_open_commissions() {
	$n = 0;
	foreach ( pixelsloth_commissions() as $c ) {
		if ( isset( $c['status'] ) && 'done' !== $c['status'] ) {
			$n++;
		}
	}
	return $n;
}

function pixelsloth_mb_cut( $s, $len ) {
	return function_exists( 'mb_substr' ) ? mb_substr( $s, 0, $len ) : substr( $s, 0, $len );
}

/** Kinds of job a commission can be (shown as a small label on each card). */
function pixelsloth_commission_types() {
	return array( 'Skin', 'Custom Model', 'Cosmetic', 'Armor', 'Tool & Armor Pack', 'Render', 'Sprite / 2D', 'Discord Art', 'Glyph tag', 'Other' );
}

/** Progress steps shown as a small checklist on each card. */
function pixelsloth_commission_steps() {
	return array( 'Designed', 'Sent For Review', 'Revised', 'Finished' );
}

function pixelsloth_commission_status_names() {
	return array( 'new' => 'New', 'active' => 'In progress', 'waiting' => 'Waiting on client', 'done' => 'Done' );
}

/** Address of the Commissions page (a child of the Staff page). */
function pixelsloth_commissions_url() {
	$page = get_page_by_path( 'staff/commissions' );
	return $page ? get_permalink( $page ) : home_url( '/staff/commissions/' );
}

function pixelsloth_staff_url() {
	$page = get_page_by_path( 'staff' );
	return $page ? get_permalink( $page ) : home_url( '/staff/' );
}

/** Short history of board changes (newest first, last 40). */
function pixelsloth_commission_log() {
	$log = get_option( 'pixelsloth_commission_log', array() );
	return is_array( $log ) ? $log : array();
}

function pixelsloth_commission_log_add( $type, $title, $status = '', $item = array() ) {
	$log   = pixelsloth_commission_log();
	$u     = wp_get_current_user();
	$entry = array(
		't'      => $type,
		'title'  => pixelsloth_mb_cut( (string) $title, 120 ),
		'status' => $status,
		'who'    => ! empty( $GLOBALS['pixelsloth_actor'] ) ? (string) $GLOBALS['pixelsloth_actor'] : ( $u && $u->exists() ? $u->display_name : '' ),
		'at'     => time(),
		'id'     => isset( $item['id'] ) ? $item['id'] : '',
		'price'  => isset( $item['price'] ) ? $item['price'] : '',
	);
	array_unshift( $log, $entry );
	update_option( 'pixelsloth_commission_log', array_slice( $log, 0, 300 ), false );
	if ( function_exists( 'pixelsloth_discord_commission' ) ) {
		pixelsloth_discord_commission( $entry, $item );
	}
}

/** Prices are kept as plain numbers ("25" or "12.5"). Empty means no price yet. */
function pixelsloth_clean_price( $v ) {
	$v = preg_replace( '/[^0-9.]/', '', (string) $v );
	if ( '' === $v || ! is_numeric( $v ) ) {
		return '';
	}
	$n = min( 999999, round( (float) $v, 2 ) );
	return (string) $n;
}

function pixelsloth_money( $v ) {
	$n = (float) $v;
	return '$' . ( floor( $n ) === $n ? number_format( $n, 0 ) : number_format( $n, 2 ) );
}

/** Money for the current month from finished commissions (newest event per commission decides). Also what is still open. */
function pixelsloth_commission_money() {
	$month = wp_date( 'Y-m' );
	$seen  = array();
	$earn  = 0.0;
	foreach ( pixelsloth_commission_log() as $e ) {
		$id = isset( $e['id'] ) ? $e['id'] : '';
		if ( '' === $id || isset( $seen[ $id ] ) || ! in_array( isset( $e['t'] ) ? $e['t'] : '', array( 'added', 'moved', 'edited', 'deleted' ), true ) ) {
			continue;
		}
		$seen[ $id ] = true;
		if ( 'deleted' !== $e['t'] && isset( $e['status'] ) && 'done' === $e['status'] && wp_date( 'Y-m', (int) $e['at'] ) === $month ) {
			$earn += (float) ( isset( $e['price'] ) ? $e['price'] : 0 );
		}
	}
	$open = 0.0;
	foreach ( pixelsloth_commissions() as $c ) {
		if ( isset( $c['status'] ) && 'done' !== $c['status'] ) {
			$open += (float) ( isset( $c['price'] ) ? $c['price'] : 0 );
		}
	}
	return array( 'earned' => $earn, 'open' => $open );
}

function pixelsloth_commission_name( $c ) {
	$client = ! empty( $c['client'] ) ? $c['client'] : '';
	$what   = ! empty( $c['title'] ) ? $c['title'] : ( ! empty( $c['type'] ) ? $c['type'] : '' );
	if ( $client && $what ) {
		return $client . ' · ' . $what;
	}
	if ( $client || $what ) {
		return $client ? $client : $what;
	}
	return 'Commission';
}

/** Open commissions that are past their due date. */
function pixelsloth_overdue_commissions() {
	$today = wp_date( 'Y-m-d' );
	$out   = array();
	foreach ( pixelsloth_commissions() as $c ) {
		if ( isset( $c['status'], $c['due'] ) && 'done' !== $c['status'] && $c['due'] && $c['due'] < $today ) {
			$out[] = $c;
		}
	}
	return $out;
}

/**
 * What the red number on the "Staff" menu link counts: open commissions that are
 * overdue, due today or due tomorrow, commissions still in the New column, and
 * blog/portfolio drafts waiting. Each commission counts once. Returns the total and a short breakdown for the hover text.
 */
function pixelsloth_staff_attention() {
	$today    = wp_date( 'Y-m-d' );
	$tomorrow = wp_date( 'Y-m-d', time() + DAY_IN_SECONDS );
	$n        = array( 'overdue' => 0, 'today' => 0, 'tomorrow' => 0, 'new' => 0, 'drafts' => 0 );
	foreach ( pixelsloth_commissions() as $c ) {
		if ( ! isset( $c['status'] ) || 'done' === $c['status'] ) {
			continue;
		}
		$due = isset( $c['due'] ) ? (string) $c['due'] : '';
		if ( $due && $due < $today ) {
			$n['overdue']++;
		} elseif ( $due && $due === $today ) {
			$n['today']++;
		} elseif ( $due && $due === $tomorrow ) {
			$n['tomorrow']++;
		} elseif ( 'new' === $c['status'] ) {
			$n['new']++;
		}
	}
	$types = function_exists( 'pixelsloth_staff_types' ) ? pixelsloth_staff_types() : array( 'post' );
	foreach ( $types as $type ) {
		$counts = wp_count_posts( $type );
		$n['drafts'] += ( isset( $counts->draft ) ? (int) $counts->draft : 0 ) + ( isset( $counts->pending ) ? (int) $counts->pending : 0 );
	}
	$parts = array();
	if ( $n['overdue'] ) {
		$parts[] = $n['overdue'] . ' overdue';
	}
	if ( $n['today'] ) {
		$parts[] = $n['today'] . ' due today';
	}
	if ( $n['tomorrow'] ) {
		$parts[] = $n['tomorrow'] . ' due tomorrow';
	}
	if ( $n['new'] ) {
		$parts[] = $n['new'] . ' new to start';
	}
	if ( $n['drafts'] ) {
		$parts[] = $n['drafts'] . ' draft' . ( 1 === $n['drafts'] ? '' : 's' ) . ' waiting';
	}
	return array(
		'total'   => array_sum( $n ),
		'late'    => $n['overdue'] > 0,
		'summary' => implode( ', ', $parts ),
	);
}

/** "Today", "Tomorrow", "Overdue 2d", or "Mon, Dec 8". */
function pixelsloth_due_label( $due ) {
	$today = strtotime( wp_date( 'Y-m-d' ) . ' 12:00:00 UTC' );
	$d     = strtotime( $due . ' 12:00:00 UTC' );
	$diff  = (int) round( ( $d - $today ) / DAY_IN_SECONDS );
	if ( $diff < 0 ) {
		return 'Overdue ' . abs( $diff ) . 'd';
	}
	if ( 0 === $diff ) {
		return 'Today';
	}
	if ( 1 === $diff ) {
		return 'Tomorrow';
	}
	return wp_date( 'D, M j', $d );
}

function pixelsloth_event_text( $e ) {
	$name = isset( $e['title'] ) ? $e['title'] : 'Commission';
	$names = pixelsloth_commission_status_names();
	switch ( isset( $e['t'] ) ? $e['t'] : '' ) {
		case 'added':
			return $name . ' added';
		case 'moved':
			return $name . ' → ' . ( isset( $names[ $e['status'] ] ) ? $names[ $e['status'] ] : 'moved' );
		case 'deleted':
			return $name . ' removed';
		case 'cleared':
			return 'Finished commissions archived';
	}
	return $name . ' edited';
}

add_shortcode(
	'ps_staff_board',
	function () {
		if ( ! pixelsloth_staff_can() ) {
			return '';
		}
		return '<div class="ps-board-ui" data-ps-board="' . esc_attr( wp_json_encode( pixelsloth_commissions() ) ) . '" data-ps-types="' . esc_attr( wp_json_encode( pixelsloth_commission_types() ) ) . '" data-ps-steps="' . esc_attr( wp_json_encode( pixelsloth_commission_steps() ) ) . '" data-ps-coins="' . esc_attr( wp_json_encode( pixelsloth_cyt_payload() ) ) . '"></div>';
	}
);

add_action(
	'wp_ajax_ps_commission_save',
	function () {
		pixelsloth_ajax_guard();
		$raw = isset( $_POST['data'] ) ? json_decode( wp_unslash( $_POST['data'] ), true ) : null;
		if ( ! is_array( $raw ) ) {
			wp_send_json_error( 'bad data', 400 );
		}
		$list   = pixelsloth_commissions();
		$id     = isset( $raw['id'] ) ? preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) $raw['id'] ) : '';
		$status = isset( $raw['status'] ) && in_array( $raw['status'], pixelsloth_commission_statuses(), true ) ? $raw['status'] : 'new';
		$due    = isset( $raw['due'] ) && preg_match( '/^\d{4}-\d{2}-\d{2}$/', (string) $raw['due'] ) ? $raw['due'] : '';
		$item   = array(
			'client'  => pixelsloth_mb_cut( isset( $raw['client'] ) ? sanitize_text_field( $raw['client'] ) : '', 80 ),
			'title'   => pixelsloth_mb_cut( isset( $raw['title'] ) ? sanitize_text_field( $raw['title'] ) : '', 120 ),
			'status'  => $status,
			'due'     => $due,
			'price'   => pixelsloth_clean_price( isset( $raw['price'] ) ? $raw['price'] : '' ),
			'contact' => pixelsloth_mb_cut( isset( $raw['contact'] ) ? sanitize_text_field( $raw['contact'] ) : '', 120 ),
			'notes'   => pixelsloth_mb_cut( isset( $raw['notes'] ) ? sanitize_textarea_field( $raw['notes'] ) : '', 1000 ),
			'type'    => isset( $raw['type'] ) && in_array( $raw['type'], pixelsloth_commission_types(), true ) ? $raw['type'] : '',
			'paid'    => ! empty( $raw['paid'] ) ? 1 : 0,
			'steps'   => array(),
		);
		$steps_in = isset( $raw['steps'] ) && is_array( $raw['steps'] ) ? array_values( $raw['steps'] ) : array();
		foreach ( pixelsloth_commission_steps() as $i => $unused ) {
			$item['steps'][] = ! empty( $steps_in[ $i ] ) ? 1 : 0;
		}
		// Finished commissions can be moved to the archive; moving one out of Done brings it back.
		$item['archived'] = 'done' === $status && ! empty( $raw['archived'] ) ? 1 : 0;
		if ( '' === $item['client'] && '' === $item['title'] ) {
			wp_send_json_error( 'Add a client or a description.', 400 );
		}
		$user         = wp_get_current_user();
		$item['by']   = $user->display_name;
		$item['at']   = time();
		$found        = false;
		$log_type     = 'edited';
		foreach ( $list as $i => $c ) {
			if ( $id && isset( $c['id'] ) && $c['id'] === $id ) {
				$item['id']      = $id;
				$item['created'] = isset( $c['created'] ) ? $c['created'] : time();
				if ( 'done' === $item['status'] ) {
					$was_done        = isset( $c['status'], $c['done_at'] ) && 'done' === $c['status'];
					$unarchived      = ! empty( $raw['restore'] ) || ( ! empty( $c['archived'] ) && empty( $item['archived'] ) );
					// Keep the original finish date, unless the item is being brought back out of the archive.
					$item['done_at'] = $was_done && ! $unarchived ? $c['done_at'] : time();
				}
				if ( isset( $c['status'] ) && $c['status'] !== $item['status'] ) {
					$log_type = 'moved';
				}
				$list[ $i ]      = $item;
				$found           = true;
				break;
			}
		}
		if ( ! $found ) {
			if ( count( $list ) >= 300 ) {
				wp_send_json_error( 'The board is full. Delete some archived commissions first.', 400 );
			}
			$item['id']      = wp_generate_uuid4();
			$item['created'] = time();
			if ( 'done' === $item['status'] ) {
				$item['done_at'] = time();
			}
			$list[]          = $item;
			$log_type        = 'added';
		}
		update_option( 'pixelsloth_commissions', array_values( $list ), false );
		pixelsloth_commission_log_add( $log_type, pixelsloth_commission_name( $item ), $item['status'], $item );
		wp_send_json_success( array_values( $list ) );
	}
);

add_action(
	'wp_ajax_ps_commission_delete',
	function () {
		pixelsloth_ajax_guard();
		$id   = isset( $_POST['id'] ) ? preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) wp_unslash( $_POST['id'] ) ) : '';
		$list = array();
		foreach ( pixelsloth_commissions() as $c ) {
			if ( ! isset( $c['id'] ) || $c['id'] !== $id ) {
				$list[] = $c;
			} else {
				pixelsloth_commission_log_add( 'deleted', pixelsloth_commission_name( $c ), '', $c );
			}
		}
		update_option( 'pixelsloth_commissions', $list, false );
		wp_send_json_success( $list );
	}
);

add_action(
	'wp_ajax_ps_commission_clear_done',
	function () {
		pixelsloth_ajax_guard();
		$list    = array();
		$cleared = 0;
		foreach ( pixelsloth_commissions() as $c ) {
			if ( isset( $c['status'] ) && 'done' === $c['status'] && empty( $c['archived'] ) ) {
				$c['archived'] = 1;
				if ( empty( $c['done_at'] ) ) {
					$c['done_at'] = isset( $c['at'] ) ? $c['at'] : time();
				}
				$cleared++;
			}
			$list[] = $c;
		}
		update_option( 'pixelsloth_commissions', $list, false );
		if ( $cleared ) {
			pixelsloth_commission_log_add( 'cleared', 'Finished' );
		}
		wp_send_json_success( $list );
	}
);

add_action(
	'wp_ajax_ps_commission_list',
	function () {
		pixelsloth_ajax_guard();
		wp_send_json_success( pixelsloth_commissions() );
	}
);

/** [ps_staff_commission_row]: the slim summary strip on the Staff Hub. */
add_shortcode(
	'ps_staff_commission_row',
	function () {
		if ( ! pixelsloth_staff_can() ) {
			return '';
		}
		$list    = pixelsloth_commissions();
		$open    = pixelsloth_open_commissions();
		$overdue = count( pixelsloth_overdue_commissions() );
		$tomorrow = wp_date( 'Y-m-d', time() + DAY_IN_SECONDS );
		$soon    = array();
		foreach ( $list as $c ) {
			if ( isset( $c['status'], $c['due'] ) && 'done' !== $c['status'] && $c['due'] && $c['due'] >= wp_date( 'Y-m-d' ) && $c['due'] <= $tomorrow ) {
				$soon[] = $c;
			}
		}
		usort( $soon, function ( $a, $b ) { return strcmp( $a['due'], $b['due'] ); } );

		$ev = '';
		foreach ( array_slice( $soon, 0, 2 ) as $c ) {
			$ev .= '<span class="ps-ev ps-ev--warn"><i class="ps-ev-dot"></i><span class="ps-ev-t">' . esc_html( pixelsloth_commission_name( $c ) . ' due ' . strtolower( pixelsloth_due_label( $c['due'] ) ) ) . '</span></span>';
		}
		foreach ( array_slice( pixelsloth_commission_log(), 0, 3 ) as $e ) {
			$meta = trim( ( ! empty( $e['who'] ) ? $e['who'] . ' · ' : '' ) . human_time_diff( (int) $e['at'], time() ) . ' ago' );
			$ev  .= '<span class="ps-ev"><i class="ps-ev-dot"></i><span class="ps-ev-t">' . esc_html( pixelsloth_event_text( $e ) ) . '</span><span class="ps-ev-m">' . esc_html( $meta ) . '</span></span>';
		}
		if ( '' === $ev ) {
			$ev = '<span class="ps-ev ps-ev--none">No commission activity yet. Add the first one on the board.</span>';
		}
		$sub = $overdue ? '<span class="ps-crow-late">' . esc_html( $overdue . ' overdue' ) . '</span>' : '<span>Nothing overdue</span>';

		return '<div class="ps-crow"><div class="ps-crow-sum"><span class="ps-crow-label">Commissions</span><b>' . esc_html( (string) $open ) . ' open</b>' . $sub . '</div><div class="ps-crow-events">' . $ev . '</div><a class="ps-mini ps-mini--hot ps-crow-go" href="' . esc_url( pixelsloth_commissions_url() ) . '">Open board &rarr;</a></div>';
	}
);

/** [ps_staff_back]: link from the Commissions page back to the Hub. */
add_shortcode(
	'ps_staff_back',
	function () {
		if ( ! pixelsloth_staff_can() ) {
			return '';
		}
		return '<a class="ps-back" href="' . esc_url( pixelsloth_staff_url() ) . '">&larr; Staff Hub</a>';
	}
);

/*
 * CYT coins log (1.15.3): coins CraftYourTown pays each week, kept apart from commissions.
 * Option pixelsloth_cyt_coins: list of { id, coins, date (Y-m-d), note, by, at }.
 * Option pixelsloth_cyt_rate: dollars per 1,000 coins (store value, for an estimate only).
 */
function pixelsloth_cyt_coins() {
	$list = get_option( 'pixelsloth_cyt_coins', array() );
	return is_array( $list ) ? array_values( $list ) : array();
}

function pixelsloth_cyt_rate() {
	$r = get_option( 'pixelsloth_cyt_rate', '' );
	return '' === $r ? 7.33 : (float) $r; // 15,000 coins = $109.99 on the CYT store.
}

function pixelsloth_cyt_payload() {
	return array( 'list' => pixelsloth_cyt_coins(), 'rate' => pixelsloth_cyt_rate() );
}

add_action(
	'wp_ajax_ps_coins_save',
	function () {
		pixelsloth_ajax_guard();
		$id    = isset( $_POST['id'] ) ? preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) wp_unslash( $_POST['id'] ) ) : '';
		$coins = isset( $_POST['coins'] ) ? (int) preg_replace( '/[^0-9]/', '', (string) wp_unslash( $_POST['coins'] ) ) : 0;
		$date  = isset( $_POST['date'] ) ? (string) wp_unslash( $_POST['date'] ) : '';
		$note  = isset( $_POST['note'] ) ? pixelsloth_mb_cut( sanitize_text_field( wp_unslash( $_POST['note'] ) ), 120 ) : '';
		if ( $coins <= 0 || $coins > 100000000 ) {
			wp_send_json_error( 'Type how many coins you got.', 400 );
		}
		if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $date ) ) {
			$date = wp_date( 'Y-m-d' );
		}
		$list  = pixelsloth_cyt_coins();
		$entry = array( 'coins' => $coins, 'date' => $date, 'note' => $note, 'by' => wp_get_current_user()->display_name, 'at' => time() );
		$found = false;
		foreach ( $list as $i => $e ) {
			if ( $id && isset( $e['id'] ) && $e['id'] === $id ) {
				$entry['id'] = $id;
				$list[ $i ]  = $entry;
				$found       = true;
				break;
			}
		}
		if ( ! $found ) {
			if ( count( $list ) >= 1000 ) {
				$list = array_slice( $list, -999 );
			}
			$entry['id'] = wp_generate_uuid4();
			$list[]      = $entry;
		}
		update_option( 'pixelsloth_cyt_coins', array_values( $list ), false );
		wp_send_json_success( pixelsloth_cyt_payload() );
	}
);

add_action(
	'wp_ajax_ps_coins_delete',
	function () {
		pixelsloth_ajax_guard();
		$id   = isset( $_POST['id'] ) ? preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) wp_unslash( $_POST['id'] ) ) : '';
		$list = array();
		foreach ( pixelsloth_cyt_coins() as $e ) {
			if ( ! isset( $e['id'] ) || $e['id'] !== $id ) {
				$list[] = $e;
			}
		}
		update_option( 'pixelsloth_cyt_coins', $list, false );
		wp_send_json_success( pixelsloth_cyt_payload() );
	}
);

add_action(
	'wp_ajax_ps_coins_rate',
	function () {
		pixelsloth_ajax_guard();
		$r = isset( $_POST['rate'] ) ? (float) wp_unslash( $_POST['rate'] ) : 0;
		if ( $r <= 0 || $r > 1000 ) {
			wp_send_json_error( 'Type the dollars for 1,000 coins, like 7.33', 400 );
		}
		update_option( 'pixelsloth_cyt_rate', round( $r, 4 ), false );
		wp_send_json_success( pixelsloth_cyt_payload() );
	}
);
