<?php
/**
 * Theme updates from GitHub.
 *
 * Reads the "Version:" line of style.css in the GitHub repository. When it is higher than the
 * installed version, WordPress shows the usual "new version available" notice under
 * Dashboard > Updates, and the Update button installs it.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const PIXELSLOTH_GITHUB_REPO = 'itsPixelSloth/pixelsloth-theme';

/** Latest version number and branch found on GitHub (cached for half an hour). */
function pixelsloth_remote_version( $force = false, $cache_only = false ) {
	$cached = get_transient( 'pixelsloth_remote_version' );
	if ( ! $force && is_array( $cached ) ) {
		return $cached;
	}
	if ( $cache_only ) {
		return array( 'version' => '', 'branch' => '' );
	}
	$out = array( 'version' => '', 'branch' => '' );
	foreach ( array( 'main', 'master' ) as $branch ) {
		$res = wp_remote_get(
			'https://raw.githubusercontent.com/' . PIXELSLOTH_GITHUB_REPO . '/' . $branch . '/style.css',
			array( 'timeout' => 8, 'user-agent' => 'PixelSlothTheme/' . wp_get_theme( get_template() )->get( 'Version' ) )
		);
		if ( ! is_wp_error( $res ) && 200 === wp_remote_retrieve_response_code( $res ) && preg_match( '/^[ \t\/*#@]*Version:\s*(.+)$/mi', wp_remote_retrieve_body( $res ), $m ) ) {
			$out = array( 'version' => trim( $m[1] ), 'branch' => $branch );
			break;
		}
	}
	set_transient( 'pixelsloth_remote_version', $out, $out['version'] ? 10 * MINUTE_IN_SECONDS : 5 * MINUTE_IN_SECONDS );
	return $out;
}

$pixelsloth_offer = function ( $transient, $cache_only = false ) {
		if ( ! is_object( $transient ) ) {
			return $transient;
		}
		global $pagenow;
		$slug    = get_stylesheet();
		$current = wp_get_theme( $slug )->get( 'Version' );
		// On the Updates and Themes screens we may ask GitHub (at most every few minutes); elsewhere only use what we already know.
		if ( $cache_only && is_admin() && in_array( $pagenow, array( 'update-core.php', 'themes.php' ), true ) ) {
			$cache_only = false;
		}
		$remote = pixelsloth_remote_version( ! empty( $_GET['force-check'] ), $cache_only ); // phpcs:ignore WordPress.Security.NonceVerification
		if ( $cache_only && ! $remote['version'] ) {
			return $transient;
		}
		// WordPress.org may have an unrelated theme with the same short name. Never accept its offer.
		unset( $transient->response[ $slug ] );
		if ( $remote['version'] && $current && version_compare( $remote['version'], $current, '>' ) ) {
			$transient->response[ $slug ] = array(
				'theme'        => $slug,
				'new_version'  => $remote['version'],
				'url'          => 'https://github.com/' . PIXELSLOTH_GITHUB_REPO,
				'package'      => 'https://github.com/' . PIXELSLOTH_GITHUB_REPO . '/archive/refs/heads/' . $remote['branch'] . '.zip',
				'requires'     => '',
				'requires_php' => '',
			);
		}
		return $transient;
};
// When WordPress refreshes its update list, and also whenever the list is read (so a fresh GitHub version shows without waiting for the next refresh).
add_filter( 'pre_set_site_transient_update_themes', function ( $t ) use ( $pixelsloth_offer ) { return $pixelsloth_offer( $t, false ); } );
add_filter( 'site_transient_update_themes', function ( $t ) use ( $pixelsloth_offer ) { return $pixelsloth_offer( $t, true ); } );

/** GitHub names the unzipped folder "repo-branch"; WordPress needs it to match the installed theme folder. */
add_filter(
	'upgrader_source_selection',
	function ( $source, $remote_source, $upgrader, $hook_extra ) {
		if ( empty( $hook_extra['theme'] ) || get_stylesheet() !== $hook_extra['theme'] ) {
			return $source;
		}
		global $wp_filesystem;
		$wanted = trailingslashit( $remote_source ) . get_stylesheet();
		if ( untrailingslashit( $source ) === $wanted ) {
			return $source;
		}
		if ( $wp_filesystem && $wp_filesystem->move( untrailingslashit( $source ), $wanted, true ) ) {
			return trailingslashit( $wanted );
		}
		return new WP_Error( 'pixelsloth_rename', 'Could not prepare the downloaded theme folder.' );
	},
	10,
	4
);

/** Do not even tell WordPress.org that this theme is installed, so it can never offer a look-alike. */
add_filter(
	'http_request_args',
	function ( $args, $url ) {
		if ( false === strpos( $url, 'api.wordpress.org/themes/update-check' ) || empty( $args['body']['themes'] ) ) {
			return $args;
		}
		$themes = json_decode( $args['body']['themes'], true );
		if ( is_array( $themes ) ) {
			$slug = get_stylesheet();
			unset( $themes['themes'][ $slug ] );
			if ( isset( $themes['active'] ) && $themes['active'] === $slug ) {
				unset( $themes['active'] );
			}
			$args['body']['themes'] = wp_json_encode( $themes );
		}
		return $args;
	},
	5,
	2
);
