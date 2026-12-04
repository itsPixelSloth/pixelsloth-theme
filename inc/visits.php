<?php
/**
 * Staff Hub "Views today" tile: shows Jetpack Stats when available, with a simple built-in counter as backup.
 * Counts normal visitor page loads; skips staff, bots, admin, feeds and previews.
 */
defined( 'ABSPATH' ) || exit;

function pixelsloth_is_bot_request() {
	$ua = isset( $_SERVER['HTTP_USER_AGENT'] ) ? strtolower( (string) $_SERVER['HTTP_USER_AGENT'] ) : '';
	if ( '' === $ua ) {
		return true;
	}
	return (bool) preg_match( '/bot|crawl|spider|slurp|facebookexternalhit|discord|preview|monitor|uptime|curl|wget|python|headless|lighthouse|pingdom|jetpack/i', $ua );
}

add_action( 'template_redirect', function () {
	if ( is_admin() || is_feed() || is_robots() || is_trackback() || is_preview() || is_404() || is_customize_preview() ) {
		return;
	}
	if ( 'GET' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
		return;
	}
	if ( is_user_logged_in() && current_user_can( pixelsloth_staff_cap() ) ) {
		return;
	}
	if ( pixelsloth_is_bot_request() ) {
		return;
	}
	$today = wp_date( 'Y-m-d' );
	$data  = get_option( 'pixelsloth_visits', array() );
	if ( ! is_array( $data ) ) {
		$data = array();
	}
	$data[ $today ] = isset( $data[ $today ] ) ? (int) $data[ $today ] + 1 : 1;
	if ( count( $data ) > 30 ) {
		krsort( $data );
		$data = array_slice( $data, 0, 30, true );
	}
	update_option( 'pixelsloth_visits', $data, false );
}, 20 );

/** Today's views from the theme's own counter (only used when Jetpack Stats can't be reached). */
function pixelsloth_views_today_local() {
	$data = get_option( 'pixelsloth_visits', array() );
	$d    = wp_date( 'Y-m-d' );
	return is_array( $data ) && isset( $data[ $d ] ) ? (int) $data[ $d ] : 0;
}

/**
 * Today's views from Jetpack Stats, so the Staff Hub matches the Jetpack Stats page
 * (Jetpack filters out bots much better). Asked at most every 5 minutes; returns null if unavailable.
 */
function pixelsloth_views_today_jetpack() {
	if ( ! class_exists( '\Automattic\Jetpack\Stats\WPCOM_Stats' ) ) {
		return null;
	}
	$key    = 'pixelsloth_jp_views_' . wp_date( 'Ymd' );
	$cached = get_transient( $key );
	if ( false !== $cached ) {
		return 'none' === $cached ? null : (int) $cached;
	}
	$views = null;
	try {
		$res = ( new \Automattic\Jetpack\Stats\WPCOM_Stats() )->get_stats();
		if ( ! is_wp_error( $res ) && $res ) {
			$res = json_decode( wp_json_encode( $res ), true );
			if ( isset( $res['stats']['views_today'] ) && is_numeric( $res['stats']['views_today'] ) ) {
				$views = (int) $res['stats']['views_today'];
			}
		}
	} catch ( \Throwable $e ) {
		$views = null;
	}
	// On failure, wait a minute before asking again instead of slowing every page load.
	set_transient( $key, null === $views ? 'none' : $views, null === $views ? MINUTE_IN_SECONDS : 5 * MINUTE_IN_SECONDS );
	return $views;
}

/** Number shown on the Staff Hub "Views today" tile: Jetpack's count, or the theme's own count as a backup. */
function pixelsloth_views_today() {
	$jp = pixelsloth_views_today_jetpack();
	return null !== $jp ? $jp : pixelsloth_views_today_local();
}
