<?php
/**
 * DeluxeMenus menu builder (1.19.0).
 *
 * [ps_menu_builder] shows a visual editor for DeluxeMenus GUI menus (Minecraft plugin configs).
 * Everything happens in the visitor's browser (assets/menu-builder.js): menus are kept in that
 * browser's storage and exported as .yml downloads. Nothing is uploaded or saved on the site.
 * The page at /menu-builder/ uses templates/page-menu-builder.html, which holds this shortcode.
 *
 * js-yaml reads .yml files and JSZip reads resource packs; both come from cdnjs.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_shortcode(
	'ps_menu_builder',
	function () {
		$ver = wp_get_theme()->get( 'Version' );
		wp_enqueue_script( 'pixelsloth-js-yaml', 'https://cdnjs.cloudflare.com/ajax/libs/js-yaml/4.1.0/js-yaml.min.js', array(), '4.1.0', array( 'strategy' => 'defer', 'in_footer' => true ) );
		wp_enqueue_script( 'pixelsloth-jszip', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', array(), '3.10.1', array( 'strategy' => 'defer', 'in_footer' => true ) );
		wp_enqueue_script(
			'pixelsloth-menu-builder',
			get_theme_file_uri( 'assets/menu-builder.js' ),
			array( 'pixelsloth-js-yaml', 'pixelsloth-jszip' ),
			$ver,
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);

		return '<div class="ps-mb" data-ps-mb><noscript><p class="ps-mb-note">The menu builder needs JavaScript turned on.</p></noscript><p class="ps-mb-loading">Loading the menu builder…</p></div>';
	}
);

// Creates the public "Menu Builder" page once (/menu-builder/).
add_action(
	'admin_init',
	function () {
		if ( get_option( 'pixelsloth_menu_builder_page_done' ) || ! current_user_can( 'publish_pages' ) ) {
			return;
		}
		update_option( 'pixelsloth_menu_builder_page_done', 1 );
		if ( get_page_by_path( 'menu-builder' ) ) {
			return;
		}
		$id = wp_insert_post(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_title'   => 'Menu Builder',
				'post_name'    => 'menu-builder',
				'post_content' => '',
			)
		);
		if ( $id && ! is_wp_error( $id ) ) {
			update_post_meta( $id, '_wp_page_template', 'page-menu-builder' );
		}
	}
);
