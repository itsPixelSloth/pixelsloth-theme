<?php
/**
 * Old addresses of portfolio items and blog posts that were merged into sets in December 2026.
 * Google, Discord and Facebook still send people to them, so they open the set the item is in now.
 * Old items without a new home aren't listed and keep showing the "not found" page.
 *
 * To add one: 'last part of the old address' => 'last part of the portfolio item's address'.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function pixelsloth_old_links() {
	return array(
		'adding-style-and-whimsy-to-your-world-maid-themed-armor-bundle' => 'maid-armor',
		'animated-pride-wings'                       => 'pride-cosmetics',
		'bamboo-painting'                            => 'vertical-paintings',
		'christmas-armors'                           => 'santa-armor',
		'christmas-paintings'                        => 'horizontal-paintings',
		'crate-key-variety-pack'                     => 'crate-key-bundle',
		'creative-paper-print'                       => 'sloth-plushies',
		'freedom-armor'                              => 'independence-armor',
		'frog-painting-bundle'                       => 'vertical-paintings',
		'galactic-armor-set'                         => 'trooper-armor',
		'glizzy-costume'                             => '4th-of-july-cosmetics',
		'honey-bee-armor'                            => 'bee-armor',
		'in-game-ranks'                              => 'in-game-rank-pack',
		'july'                                       => '4th-of-july-cosmetics',
		'july-4th-plushie-bundle'                    => '4th-of-july-cosmetics',
		'july-4th-rug-pack'                          => '4th-of-july-cosmetics',
		'july-4th-rugs'                              => '4th-of-july-cosmetics',
		'july-4th-sloth'                             => 'sloth-plushies',
		'july-4th-sloth-plushie'                     => 'sloth-plushies',
		'july-4th-teddy'                             => 'teddy-bear-plushies',
		'mob-eggs-painting'                          => 'vertical-paintings',
		'panda-armor-bundle'                         => 'panda-armor',
		'pride-love-rug'                             => 'pride-cosmetics',
		'pride-sloth-plushie'                        => 'pride-cosmetics',
		'rank-icons'                                 => 'in-game-rank-pack',
		'rank-icons-bundle'                          => 'in-game-rank-pack',
		'royal-armor-bundle'                         => 'valentines-armor',
		'safari-tool-set-minecraft-assets'           => 'safari-tool-skins',
		'sakura-minecraft-painting'                  => 'horizontal-paintings',
		'sakura-themed-mc-painting'                  => 'horizontal-paintings',
		'summer-decor-bundle'                        => 'summer-cosmetics',
		'summer-rug-bundle-custom-minecraft-assets'  => 'summer-cosmetics',
		'summer-rugs-minecraft-decor'                => 'summer-cosmetics',
		'valentines-heart-painting'                  => 'vertical-paintings',
		'valentines-painting'                        => 'vertical-paintings',
		'wolf-armor-bundle'                          => 'pride-furry-armor',
		'wolf-armor-cosmetic-bundle'                 => 'pride-furry-armor',
	);
}

add_action(
	'template_redirect',
	function () {
		if ( ! is_404() ) {
			return;
		}
		$path = (string) wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ?? '' ), PHP_URL_PATH ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		if ( ! preg_match( '#^/(?:portfolio|\d{4}/\d{2}/\d{2})/([^/]+)/?$#', $path, $m ) ) {
			return;
		}
		$slug = rtrim( preg_replace( '/%[0-9a-f]{2}/i', '', $m[1] ), '-' ); // One old address ends in emojis.
		$new  = pixelsloth_old_links()[ $slug ] ?? '';
		$post = $new ? get_page_by_path( $new, OBJECT, 'portfolio' ) : null;
		if ( $post && 'publish' === $post->post_status ) {
			wp_safe_redirect( get_permalink( $post ), 301 );
			exit;
		}
	},
	5 // Before WordPress guesses an address of its own.
);
