<?php
/**
 * Site alerts: slim banners under the homepage "Services" heading (sales, announcements).
 * Staff create, edit and delete them from the "Site alerts" box on the Staff Hub.
 * Each alert has an optional start date and an optional end date (site time zone, both days included).
 */

defined( 'ABSPATH' ) || exit;

const PIXELSLOTH_ALERTS_OPTION = 'pixelsloth_site_alerts';

/** All saved alerts. The first time, it starts with the holiday sale that was already on the site. */
function pixelsloth_alerts() {
	$list = get_option( PIXELSLOTH_ALERTS_OPTION, null );
	if ( ! is_array( $list ) ) {
		$list = array(
			array(
				'id'    => 'holiday-2026',
				'tag'   => 'Holiday Sale',
				'text'  => 'Through **December 25th**, all prices are **50% off**!',
				'start' => '',
				'end'   => '2026-12-25',
				'by'    => '',
				'time'  => time(),
			),
		);
		update_option( PIXELSLOTH_ALERTS_OPTION, $list, false );
	}
	return $list;
}

/** "live", "scheduled" or "ended" for today's date. */
function pixelsloth_alert_status( $a, $today = null ) {
	$today = $today ? $today : wp_date( 'Y-m-d' );
	if ( ! empty( $a['end'] ) && $today > $a['end'] ) {
		return 'ended';
	}
	if ( ! empty( $a['start'] ) && $today < $a['start'] ) {
		return 'scheduled';
	}
	return 'live';
}

/** Alerts for the Staff Hub, with their status; live first, then scheduled, then ended. Ended ones are cleared after 14 days. */
function pixelsloth_alerts_for_staff() {
	$today  = wp_date( 'Y-m-d' );
	$cutoff = wp_date( 'Y-m-d', time() - 14 * DAY_IN_SECONDS );
	$all    = pixelsloth_alerts();
	$keep   = array_values( array_filter( $all, function ( $a ) use ( $cutoff ) { return empty( $a['end'] ) || $a['end'] >= $cutoff; } ) );
	if ( count( $keep ) !== count( $all ) ) {
		update_option( PIXELSLOTH_ALERTS_OPTION, $keep, false );
	}
	$order = array( 'live' => 0, 'scheduled' => 1, 'ended' => 2 );
	$out   = array();
	foreach ( $keep as $a ) {
		$a['status'] = pixelsloth_alert_status( $a, $today );
		$out[]       = $a;
	}
	usort(
		$out,
		function ( $x, $y ) use ( $order ) {
			if ( $order[ $x['status'] ] !== $order[ $y['status'] ] ) {
				return $order[ $x['status'] ] - $order[ $y['status'] ];
			}
			return strcmp( $x['end'] ? $x['end'] : '9999', $y['end'] ? $y['end'] : '9999' );
		}
	);
	return $out;
}

/* ---------- Seasonal effects (snow, hearts, fireworks...) that play inside the banner ---------- */

/** Effect choices for the Staff Hub dropdown. Staff pick one per alert; new and older alerts start with no effect. */
function pixelsloth_alert_effects() {
	return array(
		'none'      => 'No effect',
		'snow'      => 'Falling snow',
		'hearts'    => 'Floating hearts',
		'fireworks' => 'Fireworks',
		'confetti'  => 'Confetti',
		'clovers'   => 'Four-leaf clovers',
		'flowers'   => 'Spring petals',
		'leaves'    => 'Autumn leaves',
		'bats'      => 'Spooky bats',
	);
}

/** The effect chosen for an alert ("none" for no effect). */
function pixelsloth_alert_effect_now( $a ) {
	return isset( $a['fx'] ) && isset( pixelsloth_alert_effects()[ $a['fx'] ] ) ? $a['fx'] : 'none';
}

/** Message text with **double stars** turned into red highlighted words. */
function pixelsloth_alert_text_html( $text ) {
	return preg_replace( '/\*\*(.+?)\*\*/s', '<strong>$1</strong>', esc_html( $text ) );
}

/** The banners that are live today. */
function pixelsloth_alerts_html() {
	$html = '';
	foreach ( pixelsloth_alerts() as $a ) {
		if ( 'live' !== pixelsloth_alert_status( $a ) || '' === trim( $a['text'] ) ) {
			continue;
		}
		$tag   = '' !== trim( $a['tag'] ) ? '<span class="ps-sale-tag">' . esc_html( $a['tag'] ) . '</span> ' : '';
		$fx    = pixelsloth_alert_effect_now( $a );
		$fx    = 'none' !== $fx ? ' data-ps-fx="' . esc_attr( $fx ) . '"' : '';
		$html .= '<div class="wp-block-group ps-sale-banner"' . $fx . '><p>' . $tag . pixelsloth_alert_text_html( $a['text'] ) . '</p></div>';
	}
	return $html;
}

// Show live alerts under the homepage "Services" heading. Done here (not in the homepage template) so it also works
// when the homepage was saved in the Site Editor.
add_filter(
	'render_block',
	function ( $content, $block ) {
		static $done = false;
		if ( $done || 'core/group' !== $block['blockName'] || ! is_front_page() ) {
			return $content;
		}
		$class = isset( $block['attrs']['className'] ) ? (string) $block['attrs']['className'] : '';
		if ( false === strpos( $class, 'ps-section-head' ) || ! preg_match( '#<h2[^>]*>\s*Services\s*</h2>#i', $content ) ) {
			return $content;
		}
		$done = true;
		return $content . pixelsloth_alerts_html();
	},
	10,
	2
);

/* ---------- Staff Hub section (main column, right after the "Create" buttons) ---------- */

function pixelsloth_alerts_panel() {
	return '<h2 class="wp-block-heading ps-staff-title">Site alerts</h2><div class="ps-alerts-main" data-ps-alerts="' . esc_attr( wp_json_encode( pixelsloth_alerts_for_staff() ) ) . '" data-ps-today="' . esc_attr( wp_date( 'Y-m-d' ) ) . '" data-ps-fx-list="' . esc_attr( wp_json_encode( pixelsloth_alert_effects() ) ) . '"></div>';
}

// Added after the "Create" buttons' output rather than as its own block, so it appears even if the Staff page was saved in the Site Editor.
add_filter(
	'do_shortcode_tag',
	function ( $output, $tag, $attr ) {
		static $done = false;
		if ( $done || 'ps_staff_links' !== $tag || ! is_array( $attr ) || empty( $attr['group'] ) || 'create' !== $attr['group'] || ! pixelsloth_staff_can() ) {
			return $output;
		}
		$done = true;
		return $output . pixelsloth_alerts_panel();
	},
	10,
	3
);

/** Tell the staff Discord channel (if "Logins and site edits" alerts are on). */
function pixelsloth_alerts_discord( $title, $a ) {
	if ( ! function_exists( 'pixelsloth_discord_send' ) ) {
		return;
	}
	$when = array();
	if ( ! empty( $a['start'] ) ) {
		$when[] = 'Starts ' . wp_date( 'M j', strtotime( $a['start'] . ' 12:00' ) );
	}
	$when[] = ! empty( $a['end'] ) ? 'Ends ' . wp_date( 'M j', strtotime( $a['end'] . ' 12:00' ) ) : 'No end date';
	$who    = function_exists( 'pixelsloth_discord_who' ) ? pixelsloth_discord_who() : wp_get_current_user()->display_name;
	pixelsloth_discord_send( 'activity', $title, $who . ': ' . ( $a['tag'] ? '[' . $a['tag'] . '] ' : '' ) . str_replace( '**', '', $a['text'] ) . "\n" . implode( ' · ', $when ) );
}

function pixelsloth_alert_valid_date( $d ) {
	return '' === $d || ( preg_match( '/^\d{4}-\d{2}-\d{2}$/', $d ) && checkdate( (int) substr( $d, 5, 2 ), (int) substr( $d, 8, 2 ), (int) substr( $d, 0, 4 ) ) );
}

add_action(
	'wp_ajax_ps_alert_save',
	function () {
		pixelsloth_ajax_guard();
		$in = isset( $_POST['data'] ) ? json_decode( wp_unslash( $_POST['data'] ), true ) : null;
		if ( ! is_array( $in ) ) {
			wp_send_json_error( 'Could not read the alert. Try again.', 400 );
		}
		$a = array(
			'id'    => isset( $in['id'] ) ? sanitize_key( $in['id'] ) : '',
			'tag'   => mb_substr( sanitize_text_field( isset( $in['tag'] ) ? $in['tag'] : '' ), 0, 30 ),
			'text'  => mb_substr( sanitize_text_field( isset( $in['text'] ) ? $in['text'] : '' ), 0, 200 ),
			'start' => isset( $in['start'] ) ? sanitize_text_field( $in['start'] ) : '',
			'end'   => isset( $in['end'] ) ? sanitize_text_field( $in['end'] ) : '',
			'fx'    => isset( $in['fx'] ) && is_string( $in['fx'] ) && isset( pixelsloth_alert_effects()[ $in['fx'] ] ) ? $in['fx'] : 'none',
		);
		if ( '' === trim( $a['text'] ) ) {
			wp_send_json_error( 'Write a message for the alert.', 400 );
		}
		if ( ! pixelsloth_alert_valid_date( $a['start'] ) || ! pixelsloth_alert_valid_date( $a['end'] ) ) {
			wp_send_json_error( 'One of the dates is not valid.', 400 );
		}
		if ( $a['start'] && $a['end'] && $a['end'] < $a['start'] ) {
			wp_send_json_error( 'The end date is before the start date.', 400 );
		}
		$a['by']   = wp_get_current_user()->display_name;
		$a['time'] = time();
		$list      = pixelsloth_alerts();
		$found     = false;
		foreach ( $list as $i => $old ) {
			if ( $a['id'] && $old['id'] === $a['id'] ) {
				$list[ $i ] = $a;
				$found      = true;
			}
		}
		if ( ! $found ) {
			if ( count( $list ) >= 20 ) {
				wp_send_json_error( 'That is a lot of alerts! Delete an old one first.', 400 );
			}
			$a['id'] = 'a' . strtolower( wp_generate_password( 8, false ) );
			$list[]  = $a;
		}
		update_option( PIXELSLOTH_ALERTS_OPTION, $list, false );
		pixelsloth_alerts_discord( $found ? '📢 Site alert edited' : '📢 Site alert created', $a );
		wp_send_json_success( pixelsloth_alerts_for_staff() );
	}
);

add_action(
	'wp_ajax_ps_alert_delete',
	function () {
		pixelsloth_ajax_guard();
		$id   = isset( $_POST['id'] ) ? sanitize_key( wp_unslash( $_POST['id'] ) ) : '';
		$list = pixelsloth_alerts();
		$gone = null;
		foreach ( $list as $i => $a ) {
			if ( $a['id'] === $id ) {
				$gone = $a;
				unset( $list[ $i ] );
			}
		}
		update_option( PIXELSLOTH_ALERTS_OPTION, array_values( $list ), false );
		if ( $gone && 'ended' !== pixelsloth_alert_status( $gone ) ) {
			pixelsloth_alerts_discord( '🗑️ Site alert deleted', $gone );
		}
		wp_send_json_success( pixelsloth_alerts_for_staff() );
	}
);
