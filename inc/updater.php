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

/** Latest version number and branch found on GitHub (cached for an hour). */
function pixelsloth_remote_version( $force = false ) {
	$cached = get_transient( 'pixelsloth_remote_version' );
	if ( ! $force && is_array( $cached ) ) {
		return $cached;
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
	set_transient( 'pixelsloth_remote_version', $out, $out['version'] ? HOUR_IN_SECONDS : 15 * MINUTE_IN_SECONDS );
	return $out;
}

add_filter(
	'pre_set_site_transient_update_themes',
	function ( $transient ) {
		if ( ! is_object( $transient ) ) {
			return $transient;
		}
		$slug    = get_stylesheet();
		$current = wp_get_theme( $slug )->get( 'Version' );
		$remote  = pixelsloth_remote_version( ! empty( $_GET['force-check'] ) ); // phpcs:ignore WordPress.Security.NonceVerification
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
	}
);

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
