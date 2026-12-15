<?php
/**
 * Private calendar feed for the SlothOS desktop app (since 1.18.0).
 *
 * SlothOS sends its task and commission due dates here; your phone subscribes to a secret link
 * and shows them in its calendar app. The link only works with the secret token in it.
 *
 * POST /wp-json/pixelsloth/v1/bot/calendar   (header X-PixelSloth-Key, the same key as the bot)
 *   JSON: events [{uid, title, date (Y-m-d), notes}], alarm (bool), reset (bool: makes a new link)
 *   Returns: { ok: true, url: "<https feed link>", count: N }
 *
 * GET /wp-json/pixelsloth/v1/calendar?t=<token>   ->  text/calendar (iCalendar)
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function pixelsloth_calendar_token( $reset = false ) {
	$t = (string) get_option( 'pixelsloth_calendar_token', '' );
	if ( $reset || '' === $t ) {
		$t = wp_generate_password( 40, false, false );
		update_option( 'pixelsloth_calendar_token', $t, false );
	}
	return $t;
}

function pixelsloth_calendar_url() {
	return add_query_arg( 't', pixelsloth_calendar_token(), rest_url( 'pixelsloth/v1/calendar' ) );
}

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'pixelsloth/v1',
			'/bot/calendar',
			array(
				'methods'             => 'POST',
				'callback'            => 'pixelsloth_calendar_save',
				'permission_callback' => 'pixelsloth_bot_check_key',
			)
		);
		register_rest_route(
			'pixelsloth/v1',
			'/calendar',
			array(
				'methods'             => 'GET',
				'callback'            => 'pixelsloth_calendar_serve',
				'permission_callback' => '__return_true', // the secret token in the link is the lock, checked below
			)
		);
	}
);

function pixelsloth_calendar_save( WP_REST_Request $r ) {
	$in     = $r->get_param( 'events' );
	$events = array();
	if ( is_array( $in ) ) {
		foreach ( array_slice( $in, 0, 2000 ) as $e ) {
			if ( ! is_array( $e ) ) {
				continue;
			}
			$date = isset( $e['date'] ) ? (string) $e['date'] : '';
			$uid  = isset( $e['uid'] ) ? preg_replace( '/[^A-Za-z0-9._@-]/', '', (string) $e['uid'] ) : '';
			if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $date ) || '' === $uid ) {
				continue;
			}
			$events[] = array(
				'uid'   => substr( $uid, 0, 120 ),
				'title' => pixelsloth_mb_cut( sanitize_text_field( isset( $e['title'] ) ? (string) $e['title'] : '' ), 200 ),
				'date'  => $date,
				'notes' => pixelsloth_mb_cut( sanitize_textarea_field( isset( $e['notes'] ) ? (string) $e['notes'] : '' ), 2000 ),
			);
		}
	}
	update_option(
		'pixelsloth_calendar',
		array(
			'events'  => $events,
			'alarm'   => (bool) $r->get_param( 'alarm' ),
			'updated' => time(),
		),
		false
	);
	if ( $r->get_param( 'reset' ) ) {
		pixelsloth_calendar_token( true );
	}
	return array(
		'ok'    => true,
		'url'   => pixelsloth_calendar_url(),
		'count' => count( $events ),
	);
}

function pixelsloth_ics_escape( $s ) {
	return str_replace( array( '\\', ';', ',', "\r\n", "\n" ), array( '\\\\', '\\;', '\\,', '\\n', '\\n' ), (string) $s );
}

function pixelsloth_ics_fold( $line ) {
	$out = '';
	while ( strlen( $line ) > 74 ) {
		$cut = 74;
		// don't split a multi-byte character
		while ( $cut > 0 && ( ord( $line[ $cut ] ) & 0xC0 ) === 0x80 ) {
			$cut--;
		}
		$out .= substr( $line, 0, $cut ) . "\r\n ";
		$line = substr( $line, $cut );
	}
	return $out . $line;
}

function pixelsloth_calendar_serve( WP_REST_Request $r ) {
	$saved = (string) get_option( 'pixelsloth_calendar_token', '' );
	$given = (string) $r->get_param( 't' );
	if ( '' === $saved || '' === $given || ! hash_equals( $saved, $given ) ) {
		return new WP_Error( 'pixelsloth_bad_link', 'This calendar link is not valid.', array( 'status' => 404 ) );
	}
	$cal   = get_option( 'pixelsloth_calendar', array() );
	$stamp = gmdate( 'Ymd\THis\Z', isset( $cal['updated'] ) ? (int) $cal['updated'] : time() );
	$lines = array(
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//PixelSloth//SlothOS//EN',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		'X-WR-CALNAME:SlothOS',
		'X-APPLE-CALENDAR-COLOR:#EF4A56',
		'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
		'X-PUBLISHED-TTL:PT15M',
	);
	foreach ( ( isset( $cal['events'] ) ? $cal['events'] : array() ) as $e ) {
		$d    = str_replace( '-', '', $e['date'] );
		$next = gmdate( 'Ymd', strtotime( $e['date'] . ' 12:00:00 UTC +1 day' ) );
		$lines[] = 'BEGIN:VEVENT';
		$lines[] = 'UID:' . $e['uid'] . '@pixelsloth.net';
		$lines[] = 'DTSTAMP:' . $stamp;
		$lines[] = 'DTSTART;VALUE=DATE:' . $d;
		$lines[] = 'DTEND;VALUE=DATE:' . $next;
		$lines[] = 'SUMMARY:' . pixelsloth_ics_escape( $e['title'] );
		if ( '' !== $e['notes'] ) {
			$lines[] = 'DESCRIPTION:' . pixelsloth_ics_escape( $e['notes'] );
		}
		$lines[] = 'TRANSP:TRANSPARENT';
		if ( ! empty( $cal['alarm'] ) ) {
			$lines[] = 'BEGIN:VALARM';
			$lines[] = 'ACTION:DISPLAY';
			$lines[] = 'DESCRIPTION:' . pixelsloth_ics_escape( $e['title'] );
			$lines[] = 'TRIGGER;RELATED=START:PT9H';
			$lines[] = 'END:VALARM';
		}
		$lines[] = 'END:VEVENT';
	}
	$lines[] = 'END:VCALENDAR';
	$body    = implode( "\r\n", array_map( 'pixelsloth_ics_fold', $lines ) ) . "\r\n";

	nocache_headers();
	header( 'Content-Type: text/calendar; charset=utf-8' );
	header( 'Content-Disposition: inline; filename="slothos.ics"' );
	header( 'X-Robots-Tag: noindex' );
	header( 'X-LiteSpeed-Cache-Control: no-cache' );
	echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- iCalendar text, escaped above
	exit;
}
