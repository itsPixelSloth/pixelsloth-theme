<?php
/**
 * Portfolio content type and its categories (1.12.20).
 *
 * These used to come from the old "Arter Plugin" (left over from the site's previous theme).
 * The theme now registers them itself with exactly the same names and settings, so the
 * plugin can be deleted and every portfolio item, category, and link stays the same.
 *
 * While Arter Plugin is still active it registers them first (plugins load before the theme),
 * so the theme steps aside and nothing is registered twice.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'init',
	function () {
		if ( ! post_type_exists( 'portfolio' ) ) {
			register_post_type(
				'portfolio',
				array(
					'label'               => 'Portfolio',
					'description'         => 'Portfolio',
					'supports'            => array( 'title', 'editor', 'revisions', 'thumbnail', 'page-attributes', 'custom-fields' ),
					'taxonomies'          => array( 'portfolio_categories' ),
					'hierarchical'        => false,
					'show_in_rest'        => true,
					'public'              => true,
					'show_ui'             => true,
					'show_in_menu'        => true,
					'show_in_nav_menus'   => true,
					'show_in_admin_bar'   => true,
					'menu_position'       => 20,
					'menu_icon'           => 'dashicons-images-alt2',
					'can_export'          => true,
					'has_archive'         => false,
					'exclude_from_search' => true,
					'publicly_queryable'  => true,
					'capability_type'     => 'post',
					'rewrite'             => array( 'slug' => 'portfolio', 'with_front' => true ),
					'labels'              => array(
						'name'               => 'Portfolio',
						'singular_name'      => 'Portfolio',
						'menu_name'          => 'Portfolio',
						'all_items'          => 'All Portfolio',
						'view_item'          => 'View Portfolio',
						'add_new_item'       => 'Add New Portfolio',
						'add_new'            => 'New Portfolio',
						'edit_item'          => 'Edit Portfolio',
						'update_item'        => 'Update Portfolio',
						'search_items'       => 'Search Portfolio',
						'not_found'          => 'No portfolio found',
						'not_found_in_trash' => 'No portfolio found in Trash',
					),
				)
			);
		}

		if ( ! taxonomy_exists( 'portfolio_categories' ) ) {
			register_taxonomy(
				'portfolio_categories',
				array( 'portfolio' ),
				array(
					'label'             => 'Portfolio Categories',
					'hierarchical'      => true,
					'public'            => false,
					'show_ui'           => true,
					'show_in_rest'      => true,
					'show_in_nav_menus' => false,
					'show_admin_column' => true,
					'query_var'         => true,
					'rewrite'           => array( 'slug' => 'portfolio/category' ),
					'labels'            => array(
						'name'              => 'Portfolio Categories',
						'singular_name'     => 'Portfolio Categories',
						'search_items'      => 'Search Portfolio Category',
						'all_items'         => 'All Portfolio Category',
						'parent_item'       => 'Parent Portfolio Category',
						'parent_item_colon' => 'Parent Portfolio Category:',
						'edit_item'         => 'Edit Portfolio Category',
						'update_item'       => 'Update Portfolio Category',
						'add_new_item'      => 'Add New Portfolio Category',
						'new_item_name'     => 'New Portfolio Category Name',
						'menu_name'         => 'Portfolio Category',
					),
				)
			);
		}
	},
	10 // runs after Arter Plugin's own 'init' hook, so its copy (if still active) wins.
);

// After the plugin is removed, refresh the saved link rules once so /portfolio/item-name/
// addresses keep working (same as Settings → Permalinks → Save).
add_action(
	'init',
	function () {
		$plugin_active = function_exists( 'arter_register_portfolio' );
		$want          = $plugin_active ? 'plugin' : 'theme';
		if ( get_option( 'pixelsloth_portfolio_owner' ) !== $want ) {
			update_option( 'pixelsloth_portfolio_owner', $want, true );
			if ( 'theme' === $want ) {
				flush_rewrite_rules( false );
			}
		}
	},
	99
);
