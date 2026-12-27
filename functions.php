<?php
/**
 * Pixel Sloth theme setup.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const PIXELSLOTH_FONTS_URL = 'https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap';

add_action(
	'after_setup_theme',
	function () {
		add_theme_support( 'editor-styles' );
		add_theme_support( 'responsive-embeds' );
		add_theme_support( 'post-thumbnails' );
		add_editor_style( array( 'style.css', PIXELSLOTH_FONTS_URL ) );
	}
);

add_action(
	'wp_enqueue_scripts',
	function () {
		$version = wp_get_theme()->get( 'Version' );

		wp_enqueue_style( 'pixelsloth-fonts', PIXELSLOTH_FONTS_URL, array(), null );
		wp_enqueue_style( 'pixelsloth-style', get_stylesheet_uri(), array( 'pixelsloth-fonts' ), $version );
		wp_enqueue_script(
			'pixelsloth-js',
			get_theme_file_uri( 'assets/theme.js' ),
			array(),
			$version,
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);
	}
);

// Lets the CSS know JavaScript is running, so scroll animations never hide content if JS fails.
add_action(
	'wp_head',
	function () {
		echo "<script>document.documentElement.classList.add('js');</script>\n";
	},
	1
);

add_action(
	'wp_head',
	function () {
		echo '<meta name="theme-color" content="#0a0a0c">' . "\n";
	}
);

/**
 * Posts in the "Blog" category automatically use the Blog Article layout.
 * Every other post uses the Portfolio showcase layout.
 * (You can also pick the layout by hand in the post's settings under "Template".)
 */
add_filter(
	'single_template_hierarchy',
	function ( $templates ) {
		if ( is_singular( 'post' ) && has_category( 'blog' ) ) {
			array_unshift( $templates, 'single-blog.php' );
		}
		return $templates;
	}
);

/**
 * Keep the two kinds of posts apart.
 * - Portfolio grids hide posts in the "Blog" category.
 * - The Blog page shows only posts in the "Blog" category.
 * If no "Blog" category exists yet, nothing is filtered.
 */
add_filter(
	'query_loop_block_query_vars',
	function ( $query, $block ) {
		$class = isset( $block->parsed_block['attrs']['className'] ) ? $block->parsed_block['attrs']['className'] : '';
		$blog  = get_category_by_slug( 'blog' );

		if ( $blog && pixelsloth_is_portfolio_query_block( $block ) ) {
			$query['category__not_in'] = array_merge( isset( $query['category__not_in'] ) ? (array) $query['category__not_in'] : array(), array( $blog->term_id ) );
		}

		if ( false !== strpos( $class, 'ps-q-more' ) ) {
			$current = get_the_ID();
			if ( $current ) {
				$query['post__not_in'] = array_merge( isset( $query['post__not_in'] ) ? (array) $query['post__not_in'] : array(), array( $current ) );
			}
		}

		return $query;
	},
	10,
	2
);

add_action(
	'pre_get_posts',
	function ( $q ) {
		if ( is_admin() || ! $q->is_main_query() || ! $q->is_home() ) {
			return;
		}
		$blog = get_category_by_slug( 'blog' );
		if ( $blog ) {
			$q->set( 'cat', $blog->term_id );
		}
	}
);

/**
 * Portfolio items from a plugin (for example the Arter plugin).
 *
 * If a plugin registers its own public "portfolio" content type that has published items,
 * the Portfolio page, the home page "Creations" grid and the filter buttons use it.
 * If not, regular posts are used instead.
 */
function pixelsloth_portfolio_type() {
	static $type = null;
	if ( null !== $type ) {
		return $type;
	}
	$type  = '';
	$skip  = array( 'post', 'page', 'attachment', 'elementor_library', 'product' );
	$types = get_post_types( array( 'public' => true, '_builtin' => false ), 'names' );
	foreach ( array( 'portfolio', 'project', 'work', 'gallery' ) as $needle ) {
		foreach ( $types as $candidate ) {
			if ( in_array( $candidate, $skip, true ) || false === stripos( $candidate, $needle ) ) {
				continue;
			}
			$counts = wp_count_posts( $candidate );
			if ( isset( $counts->publish ) && (int) $counts->publish > 0 ) {
				$type = $candidate;
				break 2;
			}
		}
	}
	return $type;
}

function pixelsloth_portfolio_taxonomy() {
	$type = pixelsloth_portfolio_type();
	if ( ! $type ) {
		return 'category';
	}
	$taxes = get_object_taxonomies( $type, 'objects' );
	// Some portfolio plugins register their categories as not public (only shown in the admin),
	// so a taxonomy that is public OR has an admin screen counts.
	foreach ( array( 'public', 'show_ui' ) as $flag ) {
		foreach ( $taxes as $name => $tax ) {
			if ( $tax->$flag && $tax->hierarchical ) {
				return $name;
			}
		}
	}
	foreach ( array( 'public', 'show_ui' ) as $flag ) {
		foreach ( $taxes as $name => $tax ) {
			if ( $tax->$flag && 'post_tag' !== $name ) {
				return $name;
			}
		}
	}
	return 'category';
}

/**
 * Link for one portfolio category. When the category has no public page of its own,
 * it links to the Portfolio page filtered to that category (/portfolio/?pcat=slug).
 */
function pixelsloth_portfolio_term_link( $term ) {
	$tax = get_taxonomy( $term->taxonomy );
	if ( $tax && is_taxonomy_viewable( $tax ) ) {
		$link = get_term_link( $term );
		if ( ! is_wp_error( $link ) ) {
			return $link;
		}
	}
	return add_query_arg( 'pcat', $term->slug, home_url( '/portfolio/' ) );
}

/**
 * Order of the filter buttons on the Portfolio page, by category slug (1.12.7).
 * The first one is the "main" category: the Portfolio page opens on it.
 * Categories not listed here come after these, by name.
 */
function pixelsloth_portfolio_filter_order() {
	return apply_filters( 'pixelsloth_portfolio_filter_order', array( 'assets', 'armors', 'skins', 'gfx-renders' ) );
}

/** True on the Portfolio page itself (not the homepage or other grids). */
function pixelsloth_is_portfolio_page() {
	return is_page( 'portfolio' );
}

/**
 * The category being shown on the Portfolio page: the one picked with ?pcat=,
 * otherwise the main category. Other pages (like the homepage) get null, so they show everything.
 */
function pixelsloth_portfolio_current_pcat() {
	if ( ! pixelsloth_is_portfolio_page() ) {
		return null;
	}
	$tax  = pixelsloth_portfolio_taxonomy();
	$slug = empty( $_GET['pcat'] ) ? '' : sanitize_title( wp_unslash( $_GET['pcat'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$term = $slug ? get_term_by( 'slug', $slug, $tax ) : null;
	if ( ! $term || is_wp_error( $term ) ) {
		foreach ( pixelsloth_portfolio_filter_order() as $main ) {
			$term = get_term_by( 'slug', $main, $tax );
			if ( $term && ! is_wp_error( $term ) && $term->count > 0 ) {
				break;
			}
			$term = null;
		}
	}
	return ( $term && ! is_wp_error( $term ) ) ? $term : null;
}

/**
 * Remember which Query Loops are portfolio grids (class ps-q-portfolio on the Query block),
 * so their page numbers and next/previous links count portfolio items too, not blog posts.
 */
function pixelsloth_portfolio_query_ids( $add = null ) {
	static $ids = array();
	if ( null !== $add ) {
		$ids[] = (int) $add;
	}
	return $ids;
}
add_filter(
	'render_block_data',
	function ( $parsed ) {
		if ( isset( $parsed['blockName'] ) && 'core/query' === $parsed['blockName'] ) {
			$class = isset( $parsed['attrs']['className'] ) ? $parsed['attrs']['className'] : '';
			if ( false !== strpos( $class, 'ps-q-portfolio' ) && isset( $parsed['attrs']['queryId'] ) ) {
				pixelsloth_portfolio_query_ids( $parsed['attrs']['queryId'] );
			}
		}
		return $parsed;
	}
);
function pixelsloth_is_portfolio_query_block( $block ) {
	$class = isset( $block->parsed_block['attrs']['className'] ) ? $block->parsed_block['attrs']['className'] : '';
	if ( false !== strpos( $class, 'ps-q-portfolio' ) ) {
		return true;
	}
	return isset( $block->context['queryId'] ) && in_array( (int) $block->context['queryId'], pixelsloth_portfolio_query_ids(), true );
}

// Portfolio grids read from the plugin's portfolio items when they exist.
add_filter(
	'query_loop_block_query_vars',
	function ( $query, $block ) {
		$type = pixelsloth_portfolio_type();
		if ( ! pixelsloth_is_portfolio_query_block( $block ) ) {
			return $query;
		}
		if ( $type ) {
			$query['post_type'] = $type;
			unset( $query['category__not_in'] );
		}
		$pcat = pixelsloth_portfolio_current_pcat();
		if ( $pcat ) {
			$query['tax_query'] = array( array( 'taxonomy' => $pcat->taxonomy, 'field' => 'term_id', 'terms' => array( $pcat->term_id ), 'include_children' => false ) );
		}
		return $query;
	},
	20,
	2
);

// [ps_filters] : the category buttons above the portfolio grid.
add_shortcode(
	'ps_filters',
	function () {
		$tax   = pixelsloth_portfolio_taxonomy();
		$args  = array( 'taxonomy' => $tax, 'hide_empty' => true );
		$blog  = get_category_by_slug( 'blog' );
		if ( 'category' === $tax && $blog ) {
			$args['exclude'] = array( $blog->term_id );
		}
		$terms = get_terms( $args );
		$now   = pixelsloth_portfolio_current_pcat();
		$out   = '<div class="ps-filters">';
		if ( ! $now ) {
			// No main category found: keep an "All" button so the grid still has a home.
			$out .= '<p class="ps-pill-link is-current"><a href="' . esc_url( home_url( '/portfolio/' ) ) . '" aria-current="page">All</a></p>';
		}
		if ( ! is_wp_error( $terms ) && $terms ) {
			$order = array_flip( pixelsloth_portfolio_filter_order() );
			usort(
				$terms,
				function ( $a, $b ) use ( $order ) {
					$ia = isset( $order[ $a->slug ] ) ? $order[ $a->slug ] : 999;
					$ib = isset( $order[ $b->slug ] ) ? $order[ $b->slug ] : 999;
					return $ia === $ib ? strcasecmp( $a->name, $b->name ) : $ia - $ib;
				}
			);
			$out .= '<ul class="wp-block-categories-list wp-block-categories">';
			foreach ( $terms as $term ) {
				$here = $now && $now->term_id === $term->term_id;
				$out .= '<li' . ( $here ? ' class="is-current"' : '' ) . '><a href="' . esc_url( pixelsloth_portfolio_term_link( $term ) ) . '"' . ( $here ? ' aria-current="page"' : '' ) . '>' . esc_html( $term->name ) . '</a></li>';
			}
			$out .= '</ul>';
		}
		return $out . '</div>';
	}
);

// [ps_terms] : the category links for the current item (works for posts and plugin portfolio items).
add_shortcode(
	'ps_terms',
	function ( $atts ) {
		$atts  = shortcode_atts( array( 'class' => '' ), $atts );
		$post  = get_post();
		if ( ! $post ) {
			return '';
		}
		$tax   = 'post' === $post->post_type ? 'category' : pixelsloth_portfolio_taxonomy();
		$terms = get_the_terms( $post, $tax );
		if ( ! $terms || is_wp_error( $terms ) ) {
			return '';
		}
		$links = array();
		foreach ( $terms as $term ) {
			$link    = 'post' === $post->post_type ? get_term_link( $term ) : pixelsloth_portfolio_term_link( $term );
			$links[] = is_wp_error( $link ) ? esc_html( $term->name ) : '<a href="' . esc_url( $link ) . '" rel="tag">' . esc_html( $term->name ) . '</a>';
		}
		$class = trim( 'wp-block-post-terms ' . sanitize_html_class( $atts['class'] ) );
		return '<div class="' . esc_attr( $class ) . '">' . implode( ' ', $links ) . '</div>';
	}
);


/* ------------------------------------------------------------------
 * Staff page: only logged-in staff can open it.
 * ------------------------------------------------------------------ */

function pixelsloth_staff_cap() {
	return apply_filters( 'pixelsloth_staff_cap', 'edit_posts' );
}

function pixelsloth_is_staff_page() {
	if ( ! is_page() ) {
		return false;
	}
	return in_array( get_page_template_slug( get_queried_object_id() ), array( 'page-staff', 'page-staff-commissions', 'page-staff-shop' ), true );
}

// Visitors go to the login page; logged-in users without staff rights go to the home page.
add_action(
	'template_redirect',
	function () {
		if ( ! pixelsloth_is_staff_page() ) {
			return;
		}
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		nocache_headers();
		if ( ! is_user_logged_in() ) {
			auth_redirect();
		}
		if ( ! current_user_can( pixelsloth_staff_cap() ) ) {
			wp_safe_redirect( home_url( '/' ) );
			exit;
		}
	},
	1
);

// Keep the page out of search engines and out of the site's own search.
add_filter(
	'wp_robots',
	function ( $robots ) {
		if ( pixelsloth_is_staff_page() ) {
			$robots['noindex']  = true;
			$robots['nofollow'] = true;
		}
		return $robots;
	}
);

add_action(
	'pre_get_posts',
	function ( $q ) {
		if ( is_admin() || ! $q->is_main_query() || ! $q->is_search() ) {
			return;
		}
		$ids = get_posts(
			array(
				'post_type'      => 'page',
				'meta_key'       => '_wp_page_template',
				'meta_value'     => array( 'page-staff', 'page-staff-commissions', 'page-staff-shop' ),
				'meta_compare'   => 'IN',
				'fields'         => 'ids',
				'posts_per_page' => 5,
			)
		);
		if ( $ids ) {
			$q->set( 'post__not_in', array_merge( (array) $q->get( 'post__not_in' ), $ids ) );
		}
	}
);

// The "Staff" menu link only shows for logged-in staff.
add_filter(
	'render_block',
	function ( $content, $block ) {
		if ( 'core/navigation-link' === $block['blockName'] && isset( $block['attrs']['className'] ) && false !== strpos( $block['attrs']['className'], 'ps-staff-link' ) ) {
			if ( ! is_user_logged_in() || ! current_user_can( pixelsloth_staff_cap() ) ) {
				return '';
			}
			// Red number badge: commissions overdue, due today/tomorrow or new, plus drafts waiting.
			if ( function_exists( 'pixelsloth_staff_attention' ) ) {
				$a = pixelsloth_staff_attention();
				if ( $a['total'] > 0 ) {
					$tip   = $a['summary'];
					$badge = '<span class="ps-nav-badge' . ( $a['late'] ? ' is-late' : '' ) . '" title="' . esc_attr( $tip ) . '" aria-hidden="true">' . esc_html( $a['total'] > 9 ? '9+' : (string) $a['total'] ) . '</span><span class="screen-reader-text"> (' . esc_html( $tip ) . ')</span>';
					$content = preg_replace( '#</a>#', $badge . '</a>', $content, 1 );
				}
			}
		}
		return $content;
	},
	10,
	2
);

// The "Staff Login" link only shows to people who are not signed in. It opens the login page and returns to the Staff Hub.
add_filter(
	'render_block',
	function ( $content, $block ) {
		if ( 'core/navigation-link' === $block['blockName'] && isset( $block['attrs']['className'] ) && false !== strpos( $block['attrs']['className'], 'ps-login-link' ) ) {
			if ( is_user_logged_in() || pixelsloth_mine_visible() ) { // With My Packs on, the staff login is in the account menu.
				return '';
			}
			$url = esc_url( wp_login_url( pixelsloth_staff_url() ) );
			return preg_replace( '/href="[^"]*"/', 'href="' . $url . '"', $content, 1 );
		}
		return $content;
	},
	10,
	2
);

// Creates the "Staff" page once, so there is nothing to set up by hand.
add_action(
	'admin_init',
	function () {
		if ( get_option( 'pixelsloth_staff_page_done' ) || ! current_user_can( 'publish_pages' ) ) {
			return;
		}
		update_option( 'pixelsloth_staff_page_done', 1 );
		if ( get_page_by_path( 'staff' ) ) {
			return;
		}
		$id = wp_insert_post(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_title'   => 'Staff',
				'post_name'    => 'staff',
				'post_content' => '',
			)
		);
		if ( $id && ! is_wp_error( $id ) ) {
			update_post_meta( $id, '_wp_page_template', 'page-staff' );
		}
	}
);

// Creates the public "Commission Info" page once (/commission-info/).
add_action(
	'admin_init',
	function () {
		if ( get_option( 'pixelsloth_info_page_done' ) || ! current_user_can( 'publish_pages' ) ) {
			return;
		}
		update_option( 'pixelsloth_info_page_done', 1 );
		if ( get_page_by_path( 'commission-info' ) ) {
			return;
		}
		$id = wp_insert_post(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_title'   => 'Commission Info',
				'post_name'    => 'commission-info',
				'post_content' => '',
			)
		);
		if ( $id && ! is_wp_error( $id ) ) {
			update_post_meta( $id, '_wp_page_template', 'page-commission-info' );
		}
	}
);

// Creates the "Commissions" sub-page (a child of Staff) once.
add_action(
	'admin_init',
	function () {
		if ( get_option( 'pixelsloth_commissions_page_done' ) || ! current_user_can( 'publish_pages' ) ) {
			return;
		}
		$staff = get_page_by_path( 'staff' );
		if ( ! $staff ) {
			return; // Try again after the Staff page exists.
		}
		update_option( 'pixelsloth_commissions_page_done', 1 );
		if ( get_page_by_path( 'staff/commissions' ) ) {
			return;
		}
		$id = wp_insert_post(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_title'   => 'Commissions',
				'post_name'    => 'commissions',
				'post_parent'  => $staff->ID,
				'post_content' => '',
			)
		);
		if ( $id && ! is_wp_error( $id ) ) {
			update_post_meta( $id, '_wp_page_template', 'page-staff-commissions' );
		}
	}
);

// Any plugin portfolio type, even before it has published items (used for the "New Portfolio Item" button).
function pixelsloth_portfolio_type_any() {
	$skip = array( 'post', 'page', 'attachment', 'elementor_library', 'product' );
	$all  = get_post_types( array( 'public' => true, '_builtin' => false ), 'names' );
	foreach ( array( 'portfolio', 'project', 'work', 'gallery' ) as $needle ) {
		foreach ( $all as $candidate ) {
			if ( ! in_array( $candidate, $skip, true ) && false !== stripos( $candidate, $needle ) ) {
				return $candidate;
			}
		}
	}
	return '';
}

// "New Blog Post" opens the editor with the Blog category already ticked.
add_action(
	'wp_insert_post',
	function ( $post_id, $post ) {
		if ( 'auto-draft' !== $post->post_status || 'post' !== $post->post_type || empty( $_GET['ps_blog'] ) || ! current_user_can( 'edit_posts' ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		$term = get_category_by_slug( 'blog' );
		if ( ! $term ) {
			$new = wp_insert_term( 'Blog', 'category', array( 'slug' => 'blog' ) );
			if ( is_wp_error( $new ) ) {
				return;
			}
			$term_id = (int) $new['term_id'];
		} else {
			$term_id = (int) $term->term_id;
		}
		wp_set_post_categories( $post_id, array( $term_id ) );
	},
	10,
	2
);

// [ps_staff_hello]
add_shortcode(
	'ps_staff_hello',
	function () {
		$user = wp_get_current_user();
		$name = $user && $user->exists() ? $user->display_name : '';
		return '<p>' . ( $name ? 'Welcome back, ' . esc_html( $name ) . '. ' : '' ) . 'Everything you need to run the site, in one place.</p>';
	}
);

// [ps_staff_links group="create|manage"] : buttons that only show what the person is allowed to do.
add_shortcode(
	'ps_staff_links',
	function ( $atts ) {
		$atts = shortcode_atts( array( 'group' => 'create' ), $atts );
		if ( ! is_user_logged_in() ) {
			return '';
		}
		$cpt = pixelsloth_portfolio_type_any();
		$items = array();

		if ( 'create' === $atts['group'] ) {
			$items[] = array( '✍️', 'New Blog Post', 'Write an article. It is filed under Blog automatically.', admin_url( 'post-new.php?ps_blog=1' ), 'edit_posts' );
			$items[] = array( '🎨', 'New Portfolio Item', 'Add a new creation to the portfolio.', admin_url( $cpt ? 'post-new.php?post_type=' . $cpt : 'post-new.php' ), 'edit_posts' );
			$items[] = array( '📄', 'New Page', 'Build a new page.', admin_url( 'post-new.php?post_type=page' ), 'publish_pages' );
			$items[] = array( '🖼️', 'Upload Media', 'Add images and files to the library.', admin_url( 'media-new.php' ), 'upload_files' );
		} else {
			$items[] = array( '🎛️', 'Edit Site Design', 'Open the Site Editor: pages, header, footer, colors.', admin_url( 'site-editor.php' ), 'edit_theme_options' );
			$items[] = array( '📝', 'All Posts', 'Edit or delete blog posts.', admin_url( 'edit.php' ), 'edit_posts' );
			$items[] = array( '🗂️', 'All Portfolio Items', 'Edit or delete portfolio items.', admin_url( $cpt ? 'edit.php?post_type=' . $cpt : 'edit.php' ), 'edit_posts' );
			$items[] = array( '💬', 'Comments', 'Approve or remove comments.', admin_url( 'edit-comments.php' ), 'moderate_comments' );
			$items[] = array( '🔌', 'Plugins', 'Install and update plugins.', admin_url( 'plugins.php' ), 'activate_plugins' );
			$items[] = array( '🏠', 'WordPress Dashboard', 'The full admin area.', admin_url(), 'read' );
		}

		$out = '';
		foreach ( $items as $it ) {
			if ( ! current_user_can( $it[4] ) ) {
				continue;
			}
			$out .= '<a class="ps-card ps-tile" href="' . esc_url( $it[3] ) . '"><span class="ps-icon">' . $it[0] . '</span><span class="ps-tile-name">' . esc_html( $it[1] ) . '</span><span class="ps-tile-desc">' . esc_html( $it[2] ) . '</span><span class="ps-tile-go">Open &rarr;</span></a>';
		}
		$cols = 'create' === $atts['group'] ? 'ps-grid-4' : 'ps-grid-3';
		return $out ? '<div class="ps-grid ' . $cols . ' ps-tiles">' . $out . '</div>' : '';
	}
);

require_once get_theme_file_path( 'inc/portfolio-type.php' );
require_once get_theme_file_path( 'inc/staff-panels.php' );
require_once get_theme_file_path( 'inc/updater.php' );
require_once get_theme_file_path( 'inc/staff-board.php' );
require_once get_theme_file_path( 'inc/discord.php' );
require_once get_theme_file_path( 'inc/portfolio-extras.php' );
require_once get_theme_file_path( 'inc/visits.php' );
require_once get_theme_file_path( 'inc/site-alerts.php' );
require_once get_theme_file_path( 'inc/commission-bot.php' );
require_once get_theme_file_path( 'inc/bot-extras.php' );
require_once get_theme_file_path( 'inc/rgb-tool.php' );
require_once get_theme_file_path( 'inc/shop.php' );
require_once get_theme_file_path( 'inc/shop-pay.php' );
require_once get_theme_file_path( 'inc/shop-product.php' );
require_once get_theme_file_path( 'inc/shop-staff.php' );
require_once get_theme_file_path( 'inc/shop-mine.php' );
require_once get_theme_file_path( 'inc/menu-builder.php' );
require_once get_theme_file_path( 'inc/calendar-feed.php' );
require_once get_theme_file_path( 'inc/author-privacy.php' );

/**
 * Discord server invite. One link, set in the Staff Hub ("Discord server invite" in the Discord box, administrators only),
 * drives every Discord button and link on the site. Any older link (the personal profile, earlier invites, or the
 * invite written into the theme files) is swapped for the current one as the page is shown, so pages, posts and
 * Site Editor copies never need editing by hand when the invite changes.
 */
define( 'PIXELSLOTH_DISCORD_INVITE', 'https://discord.gg/Zqu8RWv3gf' );

function pixelsloth_discord_invite() {
	$u = get_option( 'pixelsloth_discord_invite', '' );
	return pixelsloth_discord_invite_code( $u ) ? $u : PIXELSLOTH_DISCORD_INVITE;
}

/** The invite code from a discord.gg / discord.com/invite link, or '' if it is not one. */
function pixelsloth_discord_invite_code( $u ) {
	return preg_match( '#^https://(?:www\.)?(?:discord\.gg|discord(?:app)?\.com/invite)/([A-Za-z0-9-]{2,40})/?$#i', trim( (string) $u ), $m ) ? $m[1] : '';
}

/** Every invite code the site has used, except the current one. */
function pixelsloth_discord_old_codes() {
	$codes = array( 'tdxnx3m2de', pixelsloth_discord_invite_code( PIXELSLOTH_DISCORD_INVITE ) );
	$past  = get_option( 'pixelsloth_discord_invite_old', array() );
	if ( is_array( $past ) ) {
		$codes = array_merge( $codes, $past );
	}
	$now = pixelsloth_discord_invite_code( pixelsloth_discord_invite() );
	return array_values( array_filter( array_unique( $codes ), function ( $c ) use ( $now ) {
		return $c && preg_match( '/^[A-Za-z0-9-]+$/', $c ) && strcasecmp( $c, $now );
	} ) );
}

/** Swaps any old Discord link in a piece of text or HTML for the current invite. */
function pixelsloth_discord_fix_links( $html ) {
	if ( ! is_string( $html ) || false === stripos( $html, 'discord' ) ) {
		return $html;
	}
	$alts = array( 'discord\.com/users/1363549814188544121' );
	foreach ( pixelsloth_discord_old_codes() as $c ) {
		$alts[] = '(?:discord\.gg|discord(?:app)?\.com/invite)/' . preg_quote( $c, '#' ) . '(?![A-Za-z0-9-])';
	}
	return preg_replace( '#(?:https?://)?(?:www\.)?(?:' . implode( '|', $alts ) . ')/?#i', pixelsloth_discord_invite(), $html );
}
add_filter( 'render_block', 'pixelsloth_discord_fix_links', 20 );

// A sale banner hides itself after the day in its "ps-ends-YYYY-MM-DD" class (site time zone), so it never shows an expired sale.
add_filter(
	'render_block',
	function ( $content, $block ) {
		$class = isset( $block['attrs']['className'] ) ? (string) $block['attrs']['className'] : '';
		if ( false !== strpos( $class, 'ps-sale-banner' ) && preg_match( '/ps-ends-(\d{4}-\d{2}-\d{2})/', $class, $m ) && wp_date( 'Y-m-d' ) > $m[1] ) {
			return '';
		}
		return $content;
	},
	10,
	2
);

// Page banners show a different pixel picture per page (1.12.18). This adds a ps-hero-icon-* class
// to <body>, chosen by page template or page address, so it works even if the page was saved in the Site Editor.
add_filter(
	'body_class',
	function ( $classes ) {
		$icon = '';
		if ( is_home() ) {
			$icon = 'blog';
		} elseif ( is_page() ) {
			$template = get_page_template_slug( get_queried_object_id() );
			$slug     = (string) get_post_field( 'post_name', get_queried_object_id() );
			$map      = array(
				'page-contact'           => 'contact',
				'page-portfolio'         => 'portfolio',
				'page-commission-info'   => 'commission',
				'page-staff'             => 'staff',
				'page-staff-commissions' => 'board',
				'page-staff-shop'        => 'shop',
				'page-rgb'               => 'rgb',
				'rgb'                    => 'rgb',
				'page-shop'              => 'shop',
				'shop'                   => 'shop',
				'page-my-packs'          => 'shop',
				'my-packs'               => 'shop',
				'page-menu-builder'      => 'menus',
				'menu-builder'           => 'menus',
				'contact'                => 'contact',
				'contact-me'             => 'contact',
				'portfolio'              => 'portfolio',
				'commission-info'        => 'commission',
				'staff'                  => 'staff',
				'blog'                   => 'blog',
			);
			if ( isset( $map[ $template ] ) ) {
				$icon = $map[ $template ];
			} elseif ( isset( $map[ $slug ] ) ) {
				$icon = $map[ $slug ];
			}
		} elseif ( is_search() ) {
			$icon = 'search';
		} elseif ( is_404() ) {
			$icon = 'error';
		} elseif ( is_archive() ) {
			$icon = 'archive';
		}
		if ( $icon ) {
			$classes[] = 'ps-hero-icon-' . $icon;
		}
		return $classes;
	}
);
