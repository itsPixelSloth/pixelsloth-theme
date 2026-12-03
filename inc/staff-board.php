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

add_shortcode(
	'ps_staff_board',
	function () {
		if ( ! pixelsloth_staff_can() ) {
			return '';
		}
		return '<div class="ps-board-ui" data-ps-board="' . esc_attr( wp_json_encode( pixelsloth_commissions() ) ) . '"></div>';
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
			'contact' => pixelsloth_mb_cut( isset( $raw['contact'] ) ? sanitize_text_field( $raw['contact'] ) : '', 120 ),
			'notes'   => pixelsloth_mb_cut( isset( $raw['notes'] ) ? sanitize_textarea_field( $raw['notes'] ) : '', 1000 ),
		);
		if ( '' === $item['client'] && '' === $item['title'] ) {
			wp_send_json_error( 'Add a client or a description.', 400 );
		}
		$user         = wp_get_current_user();
		$item['by']   = $user->display_name;
		$item['at']   = time();
		$found        = false;
		foreach ( $list as $i => $c ) {
			if ( $id && isset( $c['id'] ) && $c['id'] === $id ) {
				$item['id']      = $id;
				$item['created'] = isset( $c['created'] ) ? $c['created'] : time();
				$list[ $i ]      = $item;
				$found           = true;
				break;
			}
		}
		if ( ! $found ) {
			if ( count( $list ) >= 300 ) {
				wp_send_json_error( 'The board is full. Clear some finished commissions first.', 400 );
			}
			$item['id']      = wp_generate_uuid4();
			$item['created'] = time();
			$list[]          = $item;
		}
		update_option( 'pixelsloth_commissions', array_values( $list ), false );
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
		$list = array();
		foreach ( pixelsloth_commissions() as $c ) {
			if ( ! isset( $c['status'] ) || 'done' !== $c['status'] ) {
				$list[] = $c;
			}
		}
		update_option( 'pixelsloth_commissions', $list, false );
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
