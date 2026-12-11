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

/**
 * Site stats for the Desktop Work Tree app (added to the bot feed in 1.16.3).
 * Uses Jetpack Stats when it's connected (same numbers as the Jetpack Stats page),
 * otherwise the theme's own daily counter. Cached for 15 minutes so the app never slows the site.
 */
function pixelsloth_site_stats() {
	$cached = get_transient( 'pixelsloth_app_site_stats' );
	if ( is_array( $cached ) ) {
		return $cached;
	}
	$out = array( 'source' => 'theme', 'days' => array(), 'top' => array(), 'referrers' => array(), 'countries' => array() );
	$num = function ( $v ) { return is_numeric( $v ) ? (int) $v : null; };
	if ( class_exists( '\Automattic\Jetpack\Stats\WPCOM_Stats' ) ) {
		try {
			$api = new \Automattic\Jetpack\Stats\WPCOM_Stats();
			$arr = function ( $r ) { return ( ! $r || is_wp_error( $r ) ) ? array() : json_decode( wp_json_encode( $r ), true ); };
			$s   = $arr( $api->get_stats() );
			if ( isset( $s['stats'] ) ) {
				$out['source']         = 'jetpack';
				$out['today']          = $num( $s['stats']['views_today'] ?? null );
				$out['yesterday']      = $num( $s['stats']['views_yesterday'] ?? null );
				$out['visitors_today'] = $num( $s['stats']['visitors_today'] ?? null );
				$out['all_time']       = $num( $s['stats']['views'] ?? null );
				$out['best_day']       = isset( $s['stats']['views_best_day'] ) ? array( 'date' => (string) $s['stats']['views_best_day'], 'views' => $num( $s['stats']['views_best_day_total'] ?? null ) ) : null;
				$out['followers']      = $num( $s['stats']['followers_blog'] ?? null );
			}
			if ( method_exists( $api, 'get_visits' ) ) {
				$v = $arr( $api->get_visits( array( 'unit' => 'day', 'quantity' => 30 ) ) );
				$fields = isset( $v['fields'] ) ? array_flip( (array) $v['fields'] ) : array();
				foreach ( (array) ( $v['data'] ?? array() ) as $row ) {
					$out['days'][] = array( 'date' => (string) $row[0], 'views' => (int) ( $row[ $fields['views'] ?? 1 ] ?? 0 ), 'visitors' => (int) ( $row[ $fields['visitors'] ?? 2 ] ?? 0 ) );
				}
			}
			$week = array( 'period' => 'day', 'num' => 7, 'summarize' => 1 );
			if ( method_exists( $api, 'get_top_posts' ) ) {
				$t = $arr( $api->get_top_posts( $week ) );
				foreach ( array_slice( (array) ( $t['summary']['postviews'] ?? array() ), 0, 6 ) as $p ) {
					$out['top'][] = array( 'title' => wp_strip_all_tags( (string) ( $p['title'] ?? '' ) ), 'url' => (string) ( $p['href'] ?? '' ), 'views' => (int) ( $p['views'] ?? 0 ) );
				}
			}
			if ( method_exists( $api, 'get_referrers' ) ) {
				$r = $arr( $api->get_referrers( $week ) );
				foreach ( array_slice( (array) ( $r['summary']['groups'] ?? array() ), 0, 6 ) as $g ) {
					$out['referrers'][] = array( 'name' => (string) ( $g['name'] ?? $g['group'] ?? '' ), 'views' => (int) ( $g['total'] ?? 0 ) );
				}
			}
			if ( method_exists( $api, 'get_views_by_country' ) ) {
				$c = $arr( $api->get_views_by_country( $week ) );
				$info = (array) ( $c['country-info'] ?? array() );
				foreach ( array_slice( (array) ( $c['summary']['views'] ?? array() ), 0, 5 ) as $g ) {
					$code = (string) ( $g['country_code'] ?? '' );
					$out['countries'][] = array( 'name' => (string) ( $info[ $code ]['country_full'] ?? $code ), 'views' => (int) ( $g['views'] ?? 0 ) );
				}
			}
		} catch ( \Throwable $e ) {
			$out['source'] = 'theme';
		}
	}
	if ( 'theme' === $out['source'] || ! $out['days'] ) {
		$data = get_option( 'pixelsloth_visits', array() );
		if ( is_array( $data ) ) {
			ksort( $data );
			$out['days'] = array();
			foreach ( $data as $d => $n ) {
				$out['days'][] = array( 'date' => (string) $d, 'views' => (int) $n );
			}
		}
		if ( 'theme' === $out['source'] ) {
			$out['today']     = pixelsloth_views_today_local();
			$out['yesterday'] = (int) ( $data[ wp_date( 'Y-m-d', time() - DAY_IN_SECONDS ) ] ?? 0 );
		}
	}
	set_transient( 'pixelsloth_app_site_stats', $out, 15 * MINUTE_IN_SECONDS );
	return $out;
}
