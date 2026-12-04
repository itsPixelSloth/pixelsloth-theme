<?php
/**
 * Simple built-in page view counter (for the Staff Hub "Views today" tile).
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

function pixelsloth_views_today() {
	$data = get_option( 'pixelsloth_visits', array() );
	$d    = wp_date( 'Y-m-d' );
	return is_array( $data ) && isset( $data[ $d ] ) ? (int) $data[ $d ] : 0;
}
