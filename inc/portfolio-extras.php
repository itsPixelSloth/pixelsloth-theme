<?php
/**
 * Portfolio extras: share previews (Open Graph), a second image on card hover,
 * and a "More like this" row on item pages.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* ---------- Share previews ---------- */
function pixelsloth_has_seo_plugin() {
	return defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' ) || defined( 'AIOSEO_VERSION' ) || defined( 'SEOPRESS_VERSION' ) || defined( 'THE_SEO_FRAMEWORK_VERSION' ) || defined( 'SLIM_SEO_VER' );
}

/*
 * Jetpack prints its own share tags, titles and descriptions too, which made two sets
 * on each page. Its set was written before the site was rebuilt and no longer matches.
 * Ours are tuned for this site, so switch Jetpack's off (unless an SEO plugin is in charge).
 */
function pixelsloth_no_jetpack_seo( $value ) {
	return pixelsloth_has_seo_plugin() ? $value : false;
}
add_filter( 'jetpack_enable_open_graph', 'pixelsloth_no_jetpack_seo', 99 );
add_filter( 'jetpack_seo_meta_tags_enabled', 'pixelsloth_no_jetpack_seo', 99 );
add_filter( 'jetpack_seo_custom_titles', 'pixelsloth_no_jetpack_seo', 99 );

/** What search engines and link previews say about the main pages. A page's own Excerpt (in the editor) wins over these. */
function pixelsloth_page_descriptions() {
	return array(
		'portfolio'       => 'Custom Minecraft models, armor sets, skins, emojis and renders made by PixelSloth Studio.',
		'commission-info' => 'How to order custom Minecraft models, skins and art from PixelSloth Studio, from first idea to finished files.',
		'contact'         => 'Get in touch with PixelSloth Studio about custom Minecraft models, skins, art or a pack you bought.',
		'shop'            => 'Ready-made Minecraft asset packs by PixelSloth Studio. Pay with PayPal and download right away.',
		'menu-builder'    => 'Free Minecraft menu builder. Design chest menus for your server in the browser.',
		'my-packs'        => 'Sign in with Discord to see the PixelSloth Studio packs you bought and download them again.',
	);
}

/** The portfolio category picked with a filter button (not the one the page opens on). */
function pixelsloth_picked_pcat() {
	$term = empty( $_GET['pcat'] ) ? null : pixelsloth_portfolio_current_pcat(); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	return $term && sanitize_title( wp_unslash( $_GET['pcat'] ) ) === $term->slug ? $term : null; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
}

/** The one true address of a list page (blog, categories, filtered portfolio), without tracking codes. Empty for other pages. */
function pixelsloth_list_url() {
	$url  = '';
	$term = get_queried_object();
	if ( is_home() ) {
		$url = is_front_page() ? home_url( '/' ) : get_permalink( (int) get_option( 'page_for_posts' ) );
	} elseif ( is_category() || is_tag() || is_tax() ) {
		$url = get_term_link( $term );
	} elseif ( is_author() ) {
		$url = get_author_posts_url( get_queried_object_id() );
	} elseif ( pixelsloth_is_portfolio_page() ) {
		$url  = get_permalink();
		$pcat = pixelsloth_picked_pcat();
		if ( $pcat && pixelsloth_portfolio_filter_order()[0] !== $pcat->slug ) {
			$url = add_query_arg( 'pcat', $pcat->slug, $url );
		}
	}
	if ( ! $url || is_wp_error( $url ) ) {
		return '';
	}
	if ( get_query_var( 'paged' ) > 1 ) {
		$url = user_trailingslashit( trailingslashit( $url ) . 'page/' . (int) get_query_var( 'paged' ) );
	}
	$n = pixelsloth_grid_page();
	return $n ? add_query_arg( $n[0], $n[1], $url ) : $url;
}

/** Grids with their own page numbers put them in the address as ?query-2-page=3. */
function pixelsloth_grid_page() {
	foreach ( $_GET as $key => $value ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( preg_match( '/^query-\d+-page$/', $key ) && (int) $value > 1 ) {
			return array( $key, (int) $value );
		}
	}
	return array();
}

add_filter(
	'get_canonical_url',
	function ( $url ) {
		return pixelsloth_is_portfolio_page() ? pixelsloth_list_url() : $url;
	}
);

// Name the picked category and the page number in the browser tab.
add_filter(
	'document_title_parts',
	function ( $parts ) {
		$pcat = pixelsloth_picked_pcat();
		if ( $pcat ) {
			$parts['title'] = $pcat->name;
		}
		$n = pixelsloth_grid_page();
		if ( $n && isset( $parts['title'] ) ) {
			$parts['title'] .= ' – Page ' . $n[1];
		}
		return $parts;
	}
);

/*
 * Discord and other apps also read WordPress's "embed" info, which names the
 * page's author (the bold line under the site name in a Discord preview).
 * Show the studio name there instead of a personal account name.
 */
add_filter(
	'oembed_response_data',
	function ( $data ) {
		$site                  = get_bloginfo( 'name' );
		$data['author_name']   = $site;
		$data['author_url']    = home_url( '/' );
		$data['provider_name'] = $site;
		return $data;
	},
	20
);

add_action(
	'wp_head',
	function () {
		if ( is_admin() || is_404() || is_search() || is_feed() || pixelsloth_is_staff_page() || pixelsloth_has_seo_plugin() ) {
			return;
		}
		$site  = get_bloginfo( 'name' );
		$title = $site;
		$desc  = get_bloginfo( 'description' );
		$url   = home_url( '/' );
		$img   = '';
		$type  = 'website';
		$w     = 0;
		$h     = 0;

		if ( is_singular() ) {
			$post = get_queried_object();
			$url  = get_permalink( $post );
			$pcat = pixelsloth_picked_pcat();
			if ( ! is_front_page() ) {
				$title = ( $pcat ? $pcat->name : get_the_title( $post ) ) . ' | ' . $site;
				$type  = 'post' === $post->post_type ? 'article' : 'website';
			}
			if ( pixelsloth_is_portfolio_page() ) {
				$url = pixelsloth_list_url();
			}
			if ( is_front_page() ) {
				$desc = 'Custom Minecraft models, armor sets, skins and art by PixelSloth Studio. See the portfolio, get a ready-made pack or order your own.';
			}
			if ( $pcat ) {
				$desc = $pcat->name . ' made by PixelSloth Studio.';
			} elseif ( has_excerpt( $post ) ) {
				$desc = wp_strip_all_tags( get_the_excerpt( $post ) );
			} elseif ( 'page' === $post->post_type && isset( pixelsloth_page_descriptions()[ $post->post_name ] ) ) {
				$desc = pixelsloth_page_descriptions()[ $post->post_name ];
			} elseif ( ! is_front_page() ) {
				$text = trim( preg_replace( '/\s+/', ' ', wp_strip_all_tags( strip_shortcodes( $post->post_content ) ) ) );
				if ( '' !== $text ) {
					$desc = wp_trim_words( $text, 30, '…' );
				}
			}
			if ( has_post_thumbnail( $post ) ) {
				$src = wp_get_attachment_image_src( get_post_thumbnail_id( $post ), 'large' );
				if ( $src ) {
					$img = $src[0];
					$w   = (int) $src[1];
					$h   = (int) $src[2];
				}
			} elseif ( preg_match( '/<img[^>]+src=["\']([^"\']+)["\']/i', $post->post_content, $m ) ) {
				$img = $m[1];
			}
		} elseif ( is_archive() || is_home() ) {
			$url = pixelsloth_list_url();
			if ( is_category() || is_tag() || is_tax() ) {
				$title = single_term_title( '', false ) . ' | ' . $site;
				$desc  = 'Posts about ' . single_term_title( '', false ) . ' from PixelSloth Studio.';
			} elseif ( is_home() ) {
				$title = 'Blog | ' . $site;
				$desc  = 'The stories behind PixelSloth Studio\'s Minecraft models, armor sets and skins, plus studio news.';
			} elseif ( is_author() ) {
				$title = 'Posts by ' . get_the_author_meta( 'display_name', get_queried_object_id() ) . ' | ' . $site;
			}
			if ( $url ) { // WordPress prints this line only on single pages.
				echo '<link rel="canonical" href="' . esc_url( $url ) . "\" />\n";
			} else {
				$url = home_url( '/' );
			}
		}

		if ( '' === $img ) { // Pages without a picture of their own use the Home page's featured image.
			$home = wp_get_attachment_image_src( (int) get_post_thumbnail_id( (int) get_option( 'page_on_front' ) ), 'full' );
			$img  = $home ? $home[0] : get_theme_file_uri( 'assets/share-default.jpg' );
			$w    = $home ? (int) $home[1] : 1200;
			$h    = $home ? (int) $home[2] : 630;
		}
		if ( '' === trim( (string) $desc ) ) {
			$desc = 'Custom Minecraft models, renders and asset packs.';
		}
		// Pack pages in the shop fill in their own.
		list( 'title' => $title, 'desc' => $desc, 'url' => $url, 'img' => $img, 'w' => $w, 'h' => $h ) = apply_filters( 'pixelsloth_share', compact( 'title', 'desc', 'url', 'img', 'w', 'h' ) );

		echo "\n<meta name=\"description\" content=\"" . esc_attr( $desc ) . "\" />\n";
		echo '<meta property="og:site_name" content="' . esc_attr( $site ) . "\" />\n";
		echo '<meta property="og:type" content="' . esc_attr( $type ) . "\" />\n";
		echo '<meta property="og:title" content="' . esc_attr( $title ) . "\" />\n";
		echo '<meta property="og:description" content="' . esc_attr( $desc ) . "\" />\n";
		echo '<meta property="og:url" content="' . esc_url( $url ) . "\" />\n";
		echo '<meta property="og:image" content="' . esc_url( $img ) . "\" />\n";
		if ( $w && $h ) {
			echo '<meta property="og:image:width" content="' . (int) $w . "\" />\n";
			echo '<meta property="og:image:height" content="' . (int) $h . "\" />\n";
		}
		echo "<meta name=\"twitter:card\" content=\"summary_large_image\" />\n";
		echo '<meta name="twitter:title" content="' . esc_attr( $title ) . "\" />\n";
		echo '<meta name="twitter:description" content="' . esc_attr( $desc ) . "\" />\n";
		echo '<meta name="twitter:image" content="' . esc_url( $img ) . "\" />\n";
	},
	5
);

/* ---------- Second image on card hover ---------- */
function pixelsloth_alt_image( $post_id ) {
	static $cache = array();
	if ( isset( $cache[ $post_id ] ) ) {
		return $cache[ $post_id ];
	}
	$cache[ $post_id ] = '';
	$content = get_post_field( 'post_content', $post_id );
	if ( ! $content ) {
		return '';
	}
	$thumb = (int) get_post_thumbnail_id( $post_id );
	$ids   = array();
	if ( preg_match_all( '/wp-image-(\d+)/', $content, $m ) ) {
		$ids = array_merge( $ids, array_map( 'intval', $m[1] ) );
	}
	if ( preg_match_all( '/"id":(\d+)/', $content, $m ) ) {
		$ids = array_merge( $ids, array_map( 'intval', $m[1] ) );
	}
	foreach ( array_unique( $ids ) as $id ) {
		if ( $id && $id !== $thumb && wp_attachment_is_image( $id ) ) {
			$u = wp_get_attachment_image_url( $id, 'large' );
			if ( $u ) {
				return $cache[ $post_id ] = $u;
			}
		}
	}
	return '';
}

add_filter(
	'render_block',
	function ( $html, $block, $instance ) {
		if ( 'core/post-featured-image' !== $block['blockName'] || empty( $block['attrs']['className'] ) ) {
			return $html;
		}
		$cls = $block['attrs']['className'];
		if ( false !== strpos( $cls, 'ps-showcase' ) ) {
			// Project page main picture: blurred copy behind it so the whole picture shows (1.12.6).
			$pid = isset( $instance->context['postId'] ) ? (int) $instance->context['postId'] : 0;
			$bg  = $pid ? get_the_post_thumbnail_url( $pid, 'medium' ) : '';
			if ( $bg && is_string( $html ) ) {
				$html = preg_replace( '/(<img[^>]*>)/', '<img class="ps-thumb-bg" src="' . esc_url( $bg ) . '" alt="" loading="lazy" decoding="async" aria-hidden="true">$1', $html, 1 );
			}
			return $html;
		}
		if ( false === strpos( $cls, 'ps-thumb' ) ) {
			return $html;
		}
		$id = isset( $instance->context['postId'] ) ? (int) $instance->context['postId'] : 0;
		if ( ! $id || ! is_string( $html ) || false === strpos( $html, '<img' ) ) {
			return $html;
		}
		// Soft blurred copy of the featured image behind it, so pictures that are not
		// square fill the square card without hard black bars (portfolio grids only, via CSS).
		$bg = get_the_post_thumbnail_url( $id, 'medium' );
		if ( $bg ) {
			$html = preg_replace( '/(<img[^>]*>)/', '<img class="ps-thumb-bg" src="' . esc_url( $bg ) . '" alt="" loading="lazy" decoding="async" aria-hidden="true">$1', $html, 1 );
		}
		// Second picture on hover is for portfolio cards only; blog cards just glow (1.12.11).
		$alt = ( 'portfolio' === get_post_type( $id ) ) ? pixelsloth_alt_image( $id ) : '';
		if ( ! $alt ) {
			return $html;
		}
		return preg_replace( '/(<img(?![^>]*ps-thumb-bg)[^>]*>)/', '$1<img class="ps-thumb-alt" src="' . esc_url( $alt ) . '" alt="" loading="lazy" decoding="async" aria-hidden="true">', $html, 1 );
	},
	10,
	3
);

/* ---------- More like this ---------- */
add_shortcode(
	'ps_related',
	function () {
		$post = get_post();
		if ( ! $post ) {
			return '';
		}
		$base = array(
			'post_type'           => $post->post_type,
			'post_status'         => 'publish',
			'posts_per_page'      => 3,
			'post__not_in'        => array( $post->ID ),
			'ignore_sticky_posts' => true,
			'no_found_rows'       => true,
		);
		$tax = 'post' === $post->post_type ? 'category' : pixelsloth_portfolio_taxonomy();
		$found = array();
		if ( $tax ) {
			$terms = wp_get_post_terms( $post->ID, $tax, array( 'fields' => 'ids' ) );
			if ( $terms && ! is_wp_error( $terms ) ) {
				$q = new WP_Query( array_merge( $base, array( 'tax_query' => array( array( 'taxonomy' => $tax, 'field' => 'term_id', 'terms' => $terms ) ) ) ) );
				$found = wp_list_pluck( $q->posts, 'ID' );
			}
		}
		if ( count( $found ) < 3 ) {
			$q     = new WP_Query( array_merge( $base, array( 'posts_per_page' => 3 - count( $found ), 'post__not_in' => array_merge( array( $post->ID ), $found ) ) ) );
			$found = array_merge( $found, wp_list_pluck( $q->posts, 'ID' ) );
		}
		wp_reset_postdata();
		if ( ! $found ) {
			return '';
		}
		$cards = '';
		foreach ( $found as $id ) {
			$img    = has_post_thumbnail( $id ) ? '<img class="ps-thumb-bg" src="' . esc_url( get_the_post_thumbnail_url( $id, 'medium' ) ) . '" alt="" loading="lazy" decoding="async" aria-hidden="true">' . get_the_post_thumbnail( $id, 'medium_large', array( 'loading' => 'lazy', 'alt' => '' ) ) : '<span class="ps-rel-none"></span>';
			$cards .= '<a class="ps-rel" href="' . esc_url( get_permalink( $id ) ) . '"><span class="ps-rel-img">' . $img . '</span><span class="ps-rel-t">' . esc_html( get_the_title( $id ) ) . '</span></a>';
		}
		return '<div class="ps-related"><span class="ps-eyebrow">Keep exploring</span><h2 class="ps-rel-h">More like this</h2><div class="ps-rel-grid">' . $cards . '</div></div>';
	}
);

/* ---------- "Made with" in the Details box (1.19.16) ----------
 * The template has "Blockbench" typed in. On portfolio items, show the item's own
 * "Made with: ..." line from its text instead; renders without one say Blender.
 * Done here so Site Editor copies of the template get it too. */
function pixelsloth_made_with( $post_id ) {
	$content = (string) get_post_field( 'post_content', $post_id );
	if ( preg_match( '/<strong>\s*Made with:?\s*<\/strong>:?([^<]+)/i', $content, $m ) ) {
		$tool = trim( html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' ) );
		if ( '' !== $tool ) {
			return $tool;
		}
	}
	$tax = pixelsloth_portfolio_taxonomy();
	if ( $tax && has_term( 'gfx-renders', $tax, $post_id ) ) {
		return 'Blender';
	}
	return '';
}

add_filter(
	'render_block_core/paragraph',
	function ( $html, $block ) {
		$cls = isset( $block['attrs']['className'] ) ? $block['attrs']['className'] : '';
		if ( ! in_array( 'ps-detail-value', explode( ' ', $cls ), true ) || 'Blockbench' !== trim( wp_strip_all_tags( $html ) ) || ! is_singular( 'portfolio' ) ) {
			return $html;
		}
		$tool = pixelsloth_made_with( get_queried_object_id() );
		return '' === $tool ? $html : str_replace( 'Blockbench', esc_html( $tool ), $html );
	},
	10,
	2
);

/* ---------- Blog posts in the portfolio layout ----------
 * Blog posts share the item page layout, where the links back say "Portfolio" and Details
 * says "Made with". Point blog posts to the Blog instead, and leave "Made with" out on news.
 * Done here so Site Editor copies of the template get it too. */
add_filter(
	'render_block',
	function ( $html, $block ) {
		$name = $block['blockName'] ?? '';
		if ( ! in_array( $name, array( 'core/paragraph', 'core/button', 'core/group' ), true ) || ! is_singular( 'post' ) ) {
			return $html;
		}
		$text = trim( wp_strip_all_tags( $html ) );
		if ( ( 'core/paragraph' === $name && 'Portfolio' === $text ) || ( 'core/button' === $name && 'Back to Portfolio' === $text ) ) {
			return str_replace( array( '/portfolio/', 'Portfolio' ), array( '/blog/', 'Blog' ), $html );
		}
		if ( 'core/group' === $name && 0 === strpos( $text, 'Made with' ) && false !== strpos( $block['attrs']['className'] ?? '', 'ps-detail-row' ) && ( has_category( 'social-updates' ) || has_tag( 'news' ) ) ) {
			return '';
		}
		return $html;
	},
	10,
	2
);

/* ---------- The logo in the header ----------
 * The picture has no description, so screen readers had nothing to say for the link around it. */
add_filter(
	'render_block_core/image',
	function ( $html, $block ) {
		if ( false === strpos( $block['attrs']['className'] ?? '', 'ps-logo' ) || false !== strpos( $html, 'aria-label' ) ) {
			return $html;
		}
		return preg_replace( '/<a /', '<a aria-label="' . esc_attr( get_bloginfo( 'name' ) . ' home' ) . '" ', $html, 1 );
	},
	10,
	2
);
