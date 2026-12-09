<?php
/**
 * Discord bot extras: client testimonials, portfolio drafts from finished commissions,
 * and commission stats. All bot routes use the key from Settings > PixelSloth Bot.
 *
 * Testimonials live in the option "pixelsloth_testimonials" and show on the homepage
 * through [ps_testimonials]. New ones arrive as "pending" and appear only once approved
 * (in Discord, or under Settings > PixelSloth Bot).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* ======================================================================
 * Testimonials
 * ==================================================================== */

function pixelsloth_testimonials() {
	$list = get_option( 'pixelsloth_testimonials', null );
	if ( null === $list ) {
		// First run: start with the three reviews that were on the homepage.
		$now  = time();
		$list = array(
			array( 'id' => 't-joel', 'name' => 'Joel', 'role' => 'Purchased Skin', 'stars' => 5, 'status' => 'approved', 'at' => $now - 1, 'img' => 'https://pixelsloth.net/wp-content/uploads/2026/07/F456171F-844A-4A66-B760-122929069EE2.webp', 'text' => 'Sloth is really easy to communicate with, took all my feedback on board, and made every change I asked for without any issues. The final skin came out even better than I expected.' ),
			array( 'id' => 't-bab', 'name' => 'Build and Barter', 'role' => 'Server Owner', 'stars' => 5, 'status' => 'approved', 'at' => $now - 2, 'img' => 'https://pixelsloth.net/wp-content/uploads/2026/04/logo-750x750-1.png', 'text' => 'Sloth did an amazing job for Build and Barter. Everything from custom menus to server setup. Everything was delivered on time and exactly as requested. Communication was smooth, and he made the whole process effortless.' ),
			array( 'id' => 't-tmm', 'name' => 'The Mythic Mines', 'role' => 'Mythic Studios', 'stars' => 5, 'status' => 'approved', 'at' => $now - 3, 'img' => 'https://pixelsloth.net/wp-content/uploads/2026/04/TMM3.png', 'text' => 'Working with Sloth on this project has been fantastic. Custom GUI menus, server configuration, website design and creating custom mob models for Mythic Models, everything was amazing! Any feedback or tweaks were implemented quickly, and the quality of work exceeded expectations.' ),
		);
		update_option( 'pixelsloth_testimonials', $list, false );
	}
	return is_array( $list ) ? array_values( $list ) : array();
}

function pixelsloth_testimonials_save( $list ) {
	update_option( 'pixelsloth_testimonials', array_values( $list ), false );
}

/** Copy a reviewer's Discord avatar into the media library so it never breaks. */
function pixelsloth_testimonial_keep_image( $url, $name ) {
	if ( ! $url || 0 === strpos( $url, home_url() ) ) {
		return $url;
	}
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	$tmp = download_url( $url, 20 );
	if ( is_wp_error( $tmp ) ) {
		return $url; // keep the Discord link if the copy fails
	}
	$file = array( 'name' => sanitize_file_name( 'review-' . $name . '.png' ), 'tmp_name' => $tmp );
	$id   = media_handle_sideload( $file, 0, $name );
	if ( is_wp_error( $id ) ) {
		@unlink( $tmp ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		return $url;
	}
	$src = wp_get_attachment_image_url( $id, 'thumbnail' );
	return $src ? $src : wp_get_attachment_url( $id );
}

function pixelsloth_testimonial_set_status( $id, $status ) {
	$list = pixelsloth_testimonials();
	foreach ( $list as $i => $t ) {
		if ( $t['id'] !== $id ) {
			continue;
		}
		if ( 'delete' === $status ) {
			unset( $list[ $i ] );
		} else {
			if ( 'approved' === $status && empty( $t['img_kept'] ) ) {
				$list[ $i ]['img']      = pixelsloth_testimonial_keep_image( isset( $t['img'] ) ? $t['img'] : '', $t['name'] );
				$list[ $i ]['img_kept'] = 1;
			}
			$list[ $i ]['status'] = $status;
		}
		pixelsloth_testimonials_save( $list );
		return true;
	}
	return false;
}

/** [ps_testimonials count="3"] - the newest approved reviews, as homepage cards. */
add_shortcode(
	'ps_testimonials',
	function ( $atts ) {
		$atts  = shortcode_atts( array( 'count' => 3 ), $atts );
		$shown = array_filter( pixelsloth_testimonials(), function ( $t ) { return 'approved' === $t['status']; } );
		usort( $shown, function ( $a, $b ) { return (int) $b['at'] - (int) $a['at']; } );
		$out = '';
		foreach ( array_slice( $shown, 0, max( 1, (int) $atts['count'] ) ) as $t ) {
			$stars = max( 1, min( 5, (int) $t['stars'] ) );
			$out  .= '<div class="wp-block-group ps-card">'
				. '<p class="ps-stars">' . str_repeat( '★', $stars ) . str_repeat( '☆', 5 - $stars ) . '</p>'
				. '<p class="ps-quote">' . esc_html( $t['text'] ) . '</p>'
				. '<div class="wp-block-group ps-person">'
				. ( ! empty( $t['img'] ) ? '<figure class="wp-block-image size-thumbnail"><img src="' . esc_url( $t['img'] ) . '" alt="' . esc_attr( $t['name'] ) . '" loading="lazy"/></figure>' : '' )
				. '<div class="wp-block-group"><p class="ps-person-name">' . esc_html( $t['name'] ) . '</p>'
				. ( ! empty( $t['role'] ) ? '<p class="ps-person-role">' . esc_html( $t['role'] ) . '</p>' : '' )
				. '</div></div></div>';
		}
		return $out;
	}
);

/* ======================================================================
 * Bot routes
 * ==================================================================== */

/** Bot requests act as the first administrator (needed for uploads and drafts). */
function pixelsloth_bot_act_as_admin() {
	$admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'orderby' => 'ID', 'fields' => 'ID' ) );
	if ( $admins ) {
		wp_set_current_user( (int) $admins[0] );
	}
}

add_action(
	'rest_api_init',
	function () {
		$routes = array(
			'/bot/testimonial'         => 'pixelsloth_bot_testimonial_add',
			'/bot/testimonial/approve' => 'pixelsloth_bot_testimonial_approve',
			'/bot/portfolio-draft'     => 'pixelsloth_bot_portfolio_draft',
			'/bot/stats'               => 'pixelsloth_bot_stats',
		);
		foreach ( $routes as $route => $cb ) {
			register_rest_route(
				'pixelsloth/v1',
				$route,
				array(
					'methods'             => 'POST',
					'callback'            => $cb,
					'permission_callback' => 'pixelsloth_bot_check_key',
				)
			);
		}
	}
);

function pixelsloth_bot_testimonial_add( WP_REST_Request $r ) {
	$text = pixelsloth_mb_cut( sanitize_textarea_field( (string) $r->get_param( 'text' ) ), 600 );
	$name = pixelsloth_mb_cut( sanitize_text_field( (string) $r->get_param( 'name' ) ), 50 );
	if ( '' === trim( $text ) || '' === $name ) {
		return new WP_Error( 'pixelsloth_empty', 'A review needs a name and some text.', array( 'status' => 400 ) );
	}
	$list   = pixelsloth_testimonials();
	$item   = array(
		'id'     => 't-' . wp_generate_password( 10, false, false ),
		'name'   => $name,
		'role'   => pixelsloth_mb_cut( sanitize_text_field( (string) $r->get_param( 'role' ) ), 60 ),
		'stars'  => max( 1, min( 5, (int) $r->get_param( 'stars' ) ) ),
		'text'   => $text,
		'img'    => esc_url_raw( (string) $r->get_param( 'avatar' ) ),
		'status' => 'pending',
		'at'     => time(),
		'source' => 'discord',
	);
	$list[] = $item;
	pixelsloth_testimonials_save( array_slice( $list, -100 ) );
	return array( 'ok' => true, 'id' => $item['id'] );
}

function pixelsloth_bot_testimonial_approve( WP_REST_Request $r ) {
	pixelsloth_bot_act_as_admin();
	$id     = preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) $r->get_param( 'id' ) );
	$status = $r->get_param( 'approve' ) ? 'approved' : 'delete';
	if ( ! pixelsloth_testimonial_set_status( $id, $status ) ) {
		return new WP_Error( 'pixelsloth_missing', 'That review is no longer on the website.', array( 'status' => 404 ) );
	}
	return array( 'ok' => true, 'status' => $status );
}

function pixelsloth_bot_portfolio_draft( WP_REST_Request $r ) {
	pixelsloth_bot_act_as_admin();
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';

	$type    = pixelsloth_portfolio_type() ? pixelsloth_portfolio_type() : 'post';
	$title   = pixelsloth_mb_cut( sanitize_text_field( (string) $r->get_param( 'title' ) ), 120 );
	$service = pixelsloth_mb_cut( sanitize_text_field( (string) $r->get_param( 'service' ) ), 80 );
	$client  = pixelsloth_mb_cut( sanitize_text_field( (string) $r->get_param( 'client' ) ), 80 );

	$post_id = wp_insert_post(
		array(
			'post_type'   => $type,
			'post_status' => 'draft',
			'post_title'  => $title ? $title : ( $service ? $service : 'New commission' ),
		),
		true
	);
	if ( is_wp_error( $post_id ) ) {
		return $post_id;
	}

	$blocks = '';
	$first  = 0;
	$count  = 0;
	$files  = $r->get_file_params();
	foreach ( $files as $file ) {
		if ( empty( $file['tmp_name'] ) || ! empty( $file['error'] ) ) {
			continue;
		}
		$check = wp_check_filetype_and_ext( $file['tmp_name'], $file['name'] );
		if ( empty( $check['type'] ) || 0 !== strpos( $check['type'], 'image/' ) ) {
			continue;
		}
		$att = media_handle_sideload( array( 'name' => sanitize_file_name( $file['name'] ), 'tmp_name' => $file['tmp_name'] ), $post_id );
		if ( is_wp_error( $att ) ) {
			continue;
		}
		$first   = $first ? $first : $att;
		$count++;
		$url     = wp_get_attachment_url( $att );
		$blocks .= '<!-- wp:image {"id":' . (int) $att . ',"sizeSlug":"full","linkDestination":"none"} -->' . "\n"
			. '<figure class="wp-block-image size-full"><img src="' . esc_url( $url ) . '" alt="' . esc_attr( $title ) . '" class="wp-image-' . (int) $att . '"/></figure>' . "\n"
			. '<!-- /wp:image -->' . "\n\n";
	}
	$note = 'Custom ' . ( $service ? $service : 'commission' ) . ( $client ? ' made for ' . $client : '' ) . '.';
	wp_update_post(
		array(
			'ID'           => $post_id,
			'post_content' => '<!-- wp:paragraph -->' . "\n" . '<p>' . esc_html( $note ) . '</p>' . "\n" . '<!-- /wp:paragraph -->' . "\n\n" . $blocks,
		)
	);
	if ( $first ) {
		set_post_thumbnail( $post_id, $first );
	}
	// Tick a matching portfolio category if one already exists (never makes new ones).
	$tax = pixelsloth_portfolio_taxonomy();
	foreach ( array_filter( array( $r->get_param( 'category' ), $service ) ) as $guess ) {
		$term = get_term_by( 'name', $guess, $tax );
		if ( $term ) {
			wp_set_object_terms( $post_id, array( (int) $term->term_id ), $tax );
			break;
		}
	}
	return array(
		'ok'     => true,
		'id'     => $post_id,
		'images' => $count,
		'edit'   => admin_url( 'post.php?post=' . $post_id . '&action=edit' ),
	);
}

function pixelsloth_bot_stats() {
	$money  = pixelsloth_commission_money();
	$month  = wp_date( 'Y-m' );
	$since  = time() - 90 * DAY_IN_SECONDS;
	$open   = 0;
	$done_m = 0;
	$days   = array();
	$types  = array();
	$status = array( 'new' => 0, 'active' => 0, 'waiting' => 0 );
	foreach ( pixelsloth_commissions() as $c ) {
		$st = isset( $c['status'] ) ? $c['status'] : 'new';
		if ( 'done' !== $st ) {
			$open++;
			if ( isset( $status[ $st ] ) ) {
				$status[ $st ]++;
			}
		}
		$created = isset( $c['created'] ) ? (int) $c['created'] : 0;
		if ( 'done' === $st && ! empty( $c['done_at'] ) ) {
			if ( wp_date( 'Y-m', (int) $c['done_at'] ) === $month ) {
				$done_m++;
			}
			if ( (int) $c['done_at'] >= $since && $created ) {
				$days[] = max( 0, ( (int) $c['done_at'] - $created ) / DAY_IN_SECONDS );
			}
		}
		if ( $created >= $since ) {
			$t           = ! empty( $c['type'] ) ? $c['type'] : 'Other';
			$types[ $t ] = isset( $types[ $t ] ) ? $types[ $t ] + 1 : 1;
		}
	}
	arsort( $types );
	$pending = count( array_filter( pixelsloth_testimonials(), function ( $t ) { return 'pending' === $t['status']; } ) );
	return array(
		'ok'           => true,
		'earned_month' => $money['earned'],
		'open_value'   => $money['open'],
		'open_count'   => $open,
		'by_status'    => $status,
		'done_month'   => $done_m,
		'avg_days'     => $days ? round( array_sum( $days ) / count( $days ), 1 ) : null,
		'popular'      => array_slice( $types, 0, 3, true ),
		'reviews_wait' => $pending,
		'month_name'   => wp_date( 'F' ),
	);
}

/* ======================================================================
 * Settings > PixelSloth Bot: manage reviews
 * ==================================================================== */
add_action(
	'pixelsloth_bot_settings_after',
	function () {
		if ( isset( $_POST['ps_review'], $_POST['ps_review_do'] ) && check_admin_referer( 'pixelsloth_review' ) ) {
			$map = array( 'approve' => 'approved', 'hide' => 'hidden', 'delete' => 'delete' );
			$do  = sanitize_key( wp_unslash( $_POST['ps_review_do'] ) );
			if ( isset( $map[ $do ] ) ) {
				pixelsloth_testimonial_set_status( sanitize_text_field( wp_unslash( $_POST['ps_review'] ) ), $map[ $do ] );
				echo '<div class="notice notice-success"><p>Review updated.</p></div>';
			}
		}
		$list = pixelsloth_testimonials();
		usort( $list, function ( $a, $b ) { return (int) $b['at'] - (int) $a['at']; } );
		?>
		<h2 style="margin-top:2em">Testimonials</h2>
		<p>The homepage shows the 3 newest <strong>approved</strong> reviews. New reviews from Discord arrive as <em>pending</em> and can be approved in Discord or here.</p>
		<table class="widefat striped">
			<thead><tr><th>Review</th><th>Stars</th><th>Status</th><th>Actions</th></tr></thead>
			<tbody>
			<?php foreach ( $list as $t ) : ?>
				<tr>
					<td><strong><?php echo esc_html( $t['name'] ); ?></strong> <span style="color:#777"><?php echo esc_html( $t['role'] ); ?></span><br><?php echo esc_html( $t['text'] ); ?></td>
					<td><?php echo esc_html( str_repeat( '★', (int) $t['stars'] ) ); ?></td>
					<td><?php echo esc_html( ucfirst( $t['status'] ) ); ?></td>
					<td>
						<form method="post" style="display:flex;gap:4px;flex-wrap:wrap">
							<?php wp_nonce_field( 'pixelsloth_review' ); ?>
							<input type="hidden" name="ps_review" value="<?php echo esc_attr( $t['id'] ); ?>">
							<?php if ( 'approved' !== $t['status'] ) : ?>
								<button class="button button-primary" name="ps_review_do" value="approve">Show</button>
							<?php else : ?>
								<button class="button" name="ps_review_do" value="hide">Hide</button>
							<?php endif; ?>
							<button class="button" name="ps_review_do" value="delete" onclick="return confirm('Delete this review for good?');">Delete</button>
						</form>
					</td>
				</tr>
			<?php endforeach; ?>
			</tbody>
		</table>
		<?php
	}
);
