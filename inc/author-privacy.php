<?php
/**
 * Author address privacy.
 *
 * WordPress builds author page addresses (/author/<name>/) from each account's login name. On this site the login
 * name is also part of a private email address, so the theme gives every account a public name made from its
 * Display name instead (for example "PixelSloth" becomes /author/pixelsloth/).
 *
 * - Every author link the site prints points to the public name.
 * - The public address opens the normal author page.
 * - The old address (with the login name) forwards to the new one, so old links keep working without showing it.
 * - The login name is also removed from page classes, from the public user list in the REST API and from Jetpack's visit counter.
 *
 * To change the public name, change the account's "Display name publicly as" in Users → Profile.
 * If the display name is empty or is the login name itself, the address becomes /author/member-<id>/.
 *
 * @package PixelSloth
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Public slug for a user: display name without spaces, made safe for an address.
 *
 * @param WP_User|int $user User object or ID.
 * @return string
 */
function pixelsloth_author_public_slug( $user ) {
	if ( ! $user instanceof WP_User ) {
		$user = get_userdata( (int) $user );
	}
	if ( ! $user ) {
		return '';
	}
	$map = pixelsloth_author_slug_map();
	return isset( $map[ $user->ID ] ) ? $map[ $user->ID ] : 'member-' . $user->ID;
}

/**
 * Map of user ID => public slug for everyone who could have an author page. Built once per page load.
 *
 * @return array
 */
function pixelsloth_author_slug_map() {
	static $map = null;
	if ( null !== $map ) {
		return $map;
	}
	$map   = array();
	$taken = array();
	$users = get_users(
		array(
			'fields'  => array( 'ID', 'user_login', 'user_nicename', 'user_email', 'display_name' ),
			'orderby' => 'ID',
			'order'   => 'ASC',
			'number'  => 500,
		)
	);
	foreach ( $users as $u ) {
		$slug    = sanitize_title( str_replace( ' ', '', (string) $u->display_name ) );
		$private = array_filter(
			array(
				strtolower( (string) $u->user_login ),
				strtolower( (string) $u->user_nicename ),
				sanitize_title( (string) $u->user_login ),
				sanitize_title( strstr( (string) $u->user_email, '@', true ) ),
			)
		);
		$looks_private = '' === $slug || in_array( $slug, $private, true ) || false !== strpos( (string) $u->display_name, '@' );
		if ( $looks_private || preg_match( '/^member-\d+$/', $slug ) ) {
			$slug = 'member-' . $u->ID;
		}
		if ( isset( $taken[ $slug ] ) ) {
			$slug .= '-' . $u->ID;
		}
		$taken[ $slug ]   = true;
		$map[ (int) $u->ID ] = $slug;
	}
	return $map;
}

/**
 * Author links use the public slug.
 */
add_filter(
	'author_link',
	function ( $link, $author_id, $author_nicename ) {
		$slug = pixelsloth_author_public_slug( (int) $author_id );
		if ( '' === $slug || '' === (string) $author_nicename || $slug === $author_nicename ) {
			return $link;
		}
		global $wp_rewrite;
		if ( $wp_rewrite && $wp_rewrite->get_author_permastruct() ) {
			return home_url( user_trailingslashit( str_replace( '%author%', $slug, $wp_rewrite->get_author_permastruct() ) ) );
		}
		return $link;
	},
	10,
	3
);

/**
 * Incoming requests: /author/<public slug>/ opens that user's page; /author/<login name>/ is flagged so it can be
 * forwarded to the public address.
 */
add_filter(
	'request',
	function ( $vars ) {
		if ( empty( $vars['author_name'] ) || is_admin() ) {
			return $vars;
		}
		$asked = sanitize_title( $vars['author_name'] );
		$map   = pixelsloth_author_slug_map();
		$id    = array_search( $asked, $map, true );
		if ( false !== $id ) {
			$user = get_userdata( (int) $id );
			if ( $user ) {
				$vars['author_name'] = $user->user_nicename;
			}
			return $vars;
		}
		$user = get_user_by( 'slug', $asked );
		if ( $user && isset( $map[ $user->ID ] ) && $map[ $user->ID ] !== $user->user_nicename ) {
			$GLOBALS['pixelsloth_author_forward'] = (int) $user->ID;
		}
		return $vars;
	}
);

add_action(
	'template_redirect',
	function () {
		if ( empty( $GLOBALS['pixelsloth_author_forward'] ) ) {
			return;
		}
		$url = get_author_posts_url( (int) $GLOBALS['pixelsloth_author_forward'] );
		$paged = (int) get_query_var( 'paged' );
		if ( $paged > 1 ) {
			$url = trailingslashit( $url ) . user_trailingslashit( 'page/' . $paged, 'paged' );
		}
		wp_safe_redirect( $url, 301 );
		exit;
	},
	1
);

/**
 * Page classes: drop "author-<login name>" (the numeric "author-1" class stays).
 */
add_filter(
	'body_class',
	function ( $classes ) {
		if ( ! is_author() ) {
			return $classes;
		}
		$user = get_queried_object();
		if ( $user instanceof WP_User ) {
			$bad     = 'author-' . sanitize_html_class( $user->user_nicename, $user->ID );
			$classes = array_values( array_diff( $classes, array( $bad ) ) );
			$classes[] = 'author-' . sanitize_html_class( pixelsloth_author_public_slug( $user ) );
		}
		return $classes;
	}
);

add_filter(
	'comment_class',
	function ( $classes, $css_class, $comment_id, $comment ) {
		if ( $comment && ! empty( $comment->user_id ) ) {
			$user = get_userdata( (int) $comment->user_id );
			if ( $user ) {
				$bad     = 'comment-author-' . sanitize_html_class( $user->user_nicename, $user->ID );
				$classes = array_values( array_diff( $classes, array( $bad ) ) );
				$classes[] = 'comment-author-' . sanitize_html_class( pixelsloth_author_public_slug( $user ) );
			}
		}
		return $classes;
	},
	10,
	4
);

/**
 * Jetpack Stats writes the author's name into the page code of author pages.
 */
add_filter(
	'jetpack_stats_footer_js_data',
	function ( $data ) {
		if ( ! empty( $data['arch_author'] ) ) {
			$user                = get_user_by( 'slug', $data['arch_author'] );
			$data['arch_author'] = $user ? pixelsloth_author_public_slug( $user ) : '';
		}
		return $data;
	}
);

/**
 * Public REST user list (/wp-json/wp/v2/users): show the public slug instead of the login name to anyone who
 * can't manage users.
 */
add_filter(
	'rest_prepare_user',
	function ( $response, $user ) {
		if ( current_user_can( 'list_users' ) ) {
			return $response;
		}
		$data = $response->get_data();
		if ( isset( $data['slug'] ) ) {
			$data['slug'] = pixelsloth_author_public_slug( $user );
			$response->set_data( $data );
		}
		return $response;
	},
	10,
	2
);

/**
 * REST searches by slug (?slug=...) use the public slug too, so the login name can't be confirmed that way.
 */
add_filter(
	'rest_user_query',
	function ( $args, $request ) {
		if ( current_user_can( 'list_users' ) || empty( $args['nicename__in'] ) ) {
			return $args;
		}
		$map  = pixelsloth_author_slug_map();
		$real = array();
		foreach ( (array) $args['nicename__in'] as $asked ) {
			$id = array_search( sanitize_title( $asked ), $map, true );
			if ( false !== $id ) {
				$u = get_userdata( (int) $id );
				if ( $u ) {
					$real[] = $u->user_nicename;
				}
			}
		}
		$args['nicename__in'] = $real ? $real : array( 'ps-no-such-user-' . wp_generate_password( 8, false ) );
		return $args;
	},
	10,
	2
);
