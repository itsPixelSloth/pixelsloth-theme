<?php
/**
 * Staff Hub sidebar panels: server status, site at a glance, content queue,
 * quick-copy snippets, staff notes and recent activity.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function pixelsloth_mc_host() {
	return apply_filters( 'pixelsloth_mc_host', 'mc.cyt.gg' );
}

/** Live player count from the free mcsrvstat.us service (cached for a minute). */
function pixelsloth_mc_status() {
	$host = pixelsloth_mc_host();
	$key  = 'ps_mc_' . md5( $host );
	$hit  = get_transient( $key );
	if ( is_array( $hit ) ) {
		return $hit;
	}
	$out = array( 'ok' => false, 'online' => false, 'players' => 0, 'max' => 0, 'host' => $host );
	$res = wp_remote_get(
		'https://api.mcsrvstat.us/3/' . rawurlencode( $host ),
		array( 'timeout' => 4, 'user-agent' => 'PixelSlothStaffHub/1.0 (pixelsloth.net)' )
	);
	if ( ! is_wp_error( $res ) && 200 === wp_remote_retrieve_response_code( $res ) ) {
		$d = json_decode( wp_remote_retrieve_body( $res ), true );
		if ( is_array( $d ) && array_key_exists( 'online', $d ) ) {
			$out['ok']     = true;
			$out['online'] = ! empty( $d['online'] );
			if ( ! empty( $d['players'] ) && is_array( $d['players'] ) ) {
				$out['players'] = (int) ( isset( $d['players']['online'] ) ? $d['players']['online'] : 0 );
				$out['max']     = (int) ( isset( $d['players']['max'] ) ? $d['players']['max'] : 0 );
			}
		}
	}
	set_transient( $key, $out, $out['ok'] ? 60 : 20 );
	return $out;
}

function pixelsloth_staff_can() {
	return is_user_logged_in() && current_user_can( pixelsloth_staff_cap() );
}

function pixelsloth_default_snippets() {
	return array(
		array( 'label' => 'TikTok caption', 'text' => "The new pixelsloth.net is live! \xF0\x9F\xA6\xA5 Fresh look, same pixels. Custom Minecraft models, renders and asset packs, all in one place. Link in bio!" ),
		array( 'label' => 'Hashtags', 'text' => '#minecraft #blockbench #minecraftmodels #3dart #lowpoly #pixelart #portfolio #gamedev' ),
		array( 'label' => 'Website', 'text' => 'https://pixelsloth.net' ),
		array( 'label' => 'Email', 'text' => 'Hello@pixelsloth.net' ),
		array( 'label' => 'Discord', 'text' => pixelsloth_discord_invite() ),
		array( 'label' => 'Commission reply', 'text' => "Thanks for reaching out! Tell me what you need, the style you're after and your deadline, and I'll get back to you with a quote." ),
	);
}

function pixelsloth_default_commission_snippets() {
	return array(
		array( 'label' => 'Quote', 'text' => "Thanks for the details! Here's my quote: [price] for [what]. Estimated turnaround: [days] days. Let me know if you'd like to go ahead." ),
		array( 'label' => 'Need more details', 'text' => 'Could you send a few reference images and tell me the style, size and deadline you have in mind? Then I can get started.' ),
		array( 'label' => 'Started', 'text' => "Good news, I've started on your commission! I'll send a preview once the first version is ready." ),
		array( 'label' => 'Preview ready', 'text' => "Your preview is ready! Have a look and tell me if you'd like any changes." ),
		array( 'label' => 'Delivered', 'text' => 'All done! Your final files are attached. Thank you so much for commissioning me, and feel free to tag me when you use it!' ),
	);
}

/** Option name for the snippet list: "" = Staff Hub, "commission" = Commissions page. */
function pixelsloth_snippet_option( $scope ) {
	return 'commission' === $scope ? 'pixelsloth_commission_snippets' : 'pixelsloth_snippets';
}

function pixelsloth_snippets( $scope = '' ) {
	$s = get_option( pixelsloth_snippet_option( $scope ), null );
	if ( is_array( $s ) ) {
		// Saved snippets keep whatever Discord link they were saved with; show the current invite instead.
		foreach ( $s as $i => $row ) {
			if ( is_array( $row ) && isset( $row['text'] ) ) {
				$s[ $i ]['text'] = pixelsloth_discord_fix_links( $row['text'] );
			}
		}
		return $s;
	}
	return 'commission' === $scope ? pixelsloth_default_commission_snippets() : pixelsloth_default_snippets();
}

/** Post types shown in the queue and activity lists. */
function pixelsloth_staff_types() {
	$types = array( 'post' );
	$cpt   = pixelsloth_portfolio_type_any();
	if ( $cpt ) {
		$types[] = $cpt;
	}
	return $types;
}

function pixelsloth_type_label( $post ) {
	if ( 'post' === $post->post_type ) {
		return has_category( 'blog', $post ) ? 'Blog' : 'Post';
	}
	if ( 'page' === $post->post_type ) {
		return 'Page';
	}
	return 'Portfolio';
}


/** "3 hours ago" for the last edit, with a fallback if WordPress has no GMT time stored. */
function pixelsloth_edited_ago( $p ) {
	$ts = strtotime( $p->post_modified_gmt . ' UTC' );
	if ( ! $ts || $ts < 86400 ) {
		$ts = strtotime( $p->post_modified );
	}
	if ( ! $ts || $ts < 86400 ) {
		$ts = strtotime( $p->post_date );
	}
	return ( $ts && $ts > 86400 ) ? human_time_diff( $ts, time() ) . ' ago' : 'a while ago';
}

function pixelsloth_panel_box( $mod, $title, $body, $extra = '' ) {
	return '<div class="ps-box ps-box--' . esc_attr( $mod ) . '"' . $extra . '><div class="ps-box-head"><span class="ps-box-title">' . esc_html( $title ) . '</span></div>' . $body . '</div>';
}

function pixelsloth_empty( $text ) {
	return '<span class="ps-box-empty">' . esc_html( $text ) . '</span>';
}

add_shortcode(
	'ps_staff_panel',
	function ( $atts ) {
		if ( ! pixelsloth_staff_can() ) {
			return '';
		}
		$atts = shortcode_atts( array( 'type' => '' ), $atts );
		$extra = apply_filters( 'pixelsloth_staff_panel', '', $atts['type'] );
		if ( '' !== $extra ) {
			return $extra;
		}
		if ( 'discord' === $atts['type'] ) {
			return '';
		}
		$types = pixelsloth_staff_types();
		$cpt   = pixelsloth_portfolio_type_any();

		switch ( $atts['type'] ) {

			case 'server':
				$s = pixelsloth_mc_status();
				if ( ! $s['ok'] ) {
					$state = 'unknown'; $word = 'Unavailable'; $num = '–'; $of = 'players';
				} else {
					$state = $s['online'] ? 'on' : 'off';
					$word  = $s['online'] ? 'Online' : 'Offline';
					$num   = $s['online'] ? (string) $s['players'] : '0';
					$of    = $s['online'] && $s['max'] ? '/ ' . $s['max'] . ' players' : 'players';
				}
				return '<div class="ps-box ps-box--server" data-ps-mc="1"><div class="ps-box-head"><span class="ps-box-title">Server status</span><span class="ps-live"><i class="ps-dot is-' . esc_attr( $state ) . '"></i><b data-mc-word>' . esc_html( $word ) . '</b></span></div><div class="ps-big"><span class="ps-big-n" data-mc-num>' . esc_html( $num ) . '</span><span class="ps-big-of" data-mc-of>' . esc_html( $of ) . '</span></div><div class="ps-box-sub">' . esc_html( $s['host'] ) . '</div></div>';

			case 'glance':
				$count = function ( $type, $status ) {
					$c = wp_count_posts( $type );
					$n = 0;
					foreach ( (array) $status as $st ) {
						$n += isset( $c->$st ) ? (int) $c->$st : 0;
					}
					return $n;
				};
				$posts  = $count( 'post', 'publish' );
				$items  = $cpt ? $count( $cpt, 'publish' ) : null;
				$drafts = $count( 'post', array( 'draft', 'pending' ) ) + ( $cpt ? $count( $cpt, array( 'draft', 'pending' ) ) : 0 );
				$tile   = function ( $n, $label, $href = '' ) {
					$inner = '<b>' . esc_html( (string) $n ) . '</b><span>' . esc_html( $label ) . '</span>';
					return $href ? '<a class="ps-stat-i" href="' . esc_url( $href ) . '">' . $inner . '</a>' : '<div class="ps-stat-i">' . $inner . '</div>';
				};
				$html = $tile( $posts, 'Posts live', admin_url( 'edit.php' ) );
				if ( null !== $items ) {
					$html .= $tile( $items, 'Portfolio items', admin_url( 'edit.php?post_type=' . $cpt ) );
				}
				$html .= $tile( $drafts, 'Drafts waiting', admin_url( 'edit.php?post_status=draft&post_type=post' ) );
				$html .= $tile( pixelsloth_open_commissions(), 'Open commissions', pixelsloth_commissions_url() );
				$html .= $tile( pixelsloth_views_today(), 'Views today', ( class_exists( 'Jetpack' ) && current_user_can( 'manage_options' ) ) ? admin_url( 'admin.php?page=stats' ) : home_url( '/' ) );
				if ( current_user_can( 'update_plugins' ) ) {
					$up = 0;
					$pl = get_site_transient( 'update_plugins' );
					$th = get_site_transient( 'update_themes' );
					$co = get_site_transient( 'update_core' );
					$up += $pl && ! empty( $pl->response ) ? count( $pl->response ) : 0;
					$up += $th && ! empty( $th->response ) ? count( $th->response ) : 0;
					$up += $co && ! empty( $co->updates[0]->response ) && 'upgrade' === $co->updates[0]->response ? 1 : 0;
					$html .= $tile( $up, 'Updates waiting', admin_url( 'update-core.php' ) );
				}
				return pixelsloth_panel_box( 'glance', 'Site at a glance', '<div class="ps-stats">' . $html . '</div>' );

			case 'queue':
				$q = new WP_Query(
					array(
						'post_type'           => $types,
						'post_status'         => array( 'draft', 'pending', 'future' ),
						'posts_per_page'      => 24,
						'orderby'             => 'modified',
						'order'               => 'DESC',
												'ignore_sticky_posts' => true,
						'no_found_rows'       => true,
					)
				);
				$rows = '';
				$shown = 0;
				foreach ( $q->posts as $p ) {
					if ( $shown >= 6 || ! current_user_can( 'edit_post', $p->ID ) ) {
						continue;
					}
					$shown++;
					$link   = get_edit_post_link( $p->ID, '' );
					$sched  = 'future' === $p->post_status;
					$status = $sched ? 'Scheduled' : ( 'pending' === $p->post_status ? 'Pending' : 'Draft' );
					$when   = $sched ? 'Goes live ' . wp_date( 'M j, g:ia', strtotime( $p->post_date ) ) : 'Edited ' . pixelsloth_edited_ago( $p );
					$title  = get_the_title( $p ) ? get_the_title( $p ) : '(no title)';
					$rows  .= '<a class="ps-row" href="' . esc_url( $link ) . '"><span class="ps-row-main"><span class="ps-row-title">' . esc_html( $title ) . '</span><span class="ps-row-sub">' . esc_html( pixelsloth_type_label( $p ) . ' · ' . $when ) . '</span></span><span class="ps-badge ps-badge--' . ( $sched ? 'sched' : 'draft' ) . '">' . esc_html( $status ) . '</span></a>';
				}
				wp_reset_postdata();
				return pixelsloth_panel_box( 'queue', 'Content queue', $rows ? '<div class="ps-rows">' . $rows . '</div>' : pixelsloth_empty( 'No drafts or scheduled posts. Everything is published.' ) );

			case 'snippets':
				return pixelsloth_panel_box( 'snippets', 'Quick copy', '<div data-ps-snippets="' . esc_attr( wp_json_encode( array_values( pixelsloth_snippets() ) ) ) . '"></div>' );

			case 'csnippets':
				return pixelsloth_panel_box( 'snippets', 'Reply templates', '<div data-ps-snippets="' . esc_attr( wp_json_encode( array_values( pixelsloth_snippets( 'commission' ) ) ) ) . '" data-ps-scope="commission"></div>' );

			case 'due':
				$rows  = '';
				$items = array();
				foreach ( pixelsloth_commissions() as $c ) {
					if ( isset( $c['status'], $c['due'] ) && 'done' !== $c['status'] && $c['due'] ) {
						$items[] = $c;
					}
				}
				usort( $items, function ( $a, $b ) { return strcmp( $a['due'], $b['due'] ); } );
				$names = pixelsloth_commission_status_names();
				foreach ( array_slice( $items, 0, 6 ) as $c ) {
					$lab   = pixelsloth_due_label( $c['due'] );
					$late  = 0 === strpos( $lab, 'Overdue' );
					$who   = '';
					$rows .= '<div class="ps-row"><span class="ps-row-main"><span class="ps-row-title">' . esc_html( pixelsloth_commission_name( $c ) ) . '</span><span class="ps-row-sub">' . esc_html( $who . ( isset( $names[ $c['status'] ] ) ? $names[ $c['status'] ] : '' ) ) . '</span></span><span class="ps-badge' . ( $late ? ' ps-badge--late' : '' ) . '">' . esc_html( $lab ) . '</span></div>';
				}
				return pixelsloth_panel_box( 'due', 'Due soon', $rows ? '<div class="ps-rows">' . $rows . '</div>' : pixelsloth_empty( 'No deadlines set on open commissions.' ) );

			case 'cstats':
				$list  = pixelsloth_commissions();
				$month = wp_date( 'Y-m' );
				$fin   = 0;
				$seen  = array();
				foreach ( pixelsloth_commission_log() as $e ) {
					if ( isset( $e['t'], $e['status'], $e['at'] ) && 'moved' === $e['t'] && 'done' === $e['status'] && wp_date( 'Y-m', (int) $e['at'] ) === $month ) {
						$fin++;
					}
				}
				$days = array();
				foreach ( $list as $c ) {
					if ( isset( $c['status'], $c['at'], $c['created'] ) && 'done' === $c['status'] && $c['at'] > $c['created'] ) {
						$days[] = ( $c['at'] - $c['created'] ) / DAY_IN_SECONDS;
					}
				}
				$avg   = $days ? ( round( array_sum( $days ) / count( $days ) * 10 ) / 10 ) . 'd' : '–';
				$money = pixelsloth_commission_money();
				$tile  = function ( $n, $label ) {
					return '<div class="ps-stat-i"><b>' . esc_html( (string) $n ) . '</b><span>' . esc_html( $label ) . '</span></div>';
				};
				$html = $tile( pixelsloth_open_commissions(), 'Open' ) . $tile( count( pixelsloth_overdue_commissions() ), 'Overdue' ) . $tile( pixelsloth_money( $money['earned'] ), 'Earned this month' ) . $tile( pixelsloth_money( $money['open'] ), 'In the pipeline' ) . $tile( $fin, 'Finished this month' ) . $tile( $avg, 'Avg. turnaround' );
				return pixelsloth_panel_box( 'glance ps-box--cstats', 'Board stats', '<div class="ps-stats">' . $html . '</div>' );

			case 'clog':
				// Board history: the latest changes on the commission board, newest first.
				$rows = '';
				$names = pixelsloth_commission_status_names();
				foreach ( array_slice( pixelsloth_commission_log(), 0, 8 ) as $e ) {
					$t = isset( $e['t'] ) ? $e['t'] : '';
					switch ( $t ) {
						case 'added':
							$what = 'Added';
							break;
						case 'moved':
							$what = 'Moved to ' . ( isset( $e['status'], $names[ $e['status'] ] ) ? $names[ $e['status'] ] : 'another column' );
							break;
						case 'deleted':
							$what = 'Deleted';
							break;
						case 'cleared':
							$what = 'Done column archived';
							break;
						default:
							$what = 'Edited';
					}
					$name  = 'cleared' === $t ? 'Finished commissions' : ( isset( $e['title'] ) ? $e['title'] : 'Commission' );
					$sub   = $what . ' · ' . ( ! empty( $e['who'] ) ? $e['who'] . ' · ' : '' ) . human_time_diff( (int) $e['at'], time() ) . ' ago';
					$rows .= '<div class="ps-row"><span class="ps-row-main"><span class="ps-row-title">' . esc_html( $name ) . '</span><span class="ps-row-sub">' . esc_html( $sub ) . '</span></span></div>';
				}
				return pixelsloth_panel_box( 'clog', 'Board history', $rows ? '<div class="ps-rows">' . $rows . '</div>' : pixelsloth_empty( 'Changes to the board will show up here.' ) );

			case 'clients':
				// Clients: who you've worked for, newest activity first.
				$by = array();
				foreach ( pixelsloth_commissions() as $c ) {
					$name = isset( $c['client'] ) ? trim( $c['client'] ) : '';
					if ( '' === $name ) {
						continue;
					}
					$k = strtolower( $name );
					if ( ! isset( $by[ $k ] ) ) {
						$by[ $k ] = array( 'name' => $name, 'jobs' => 0, 'open' => 0, 'total' => 0.0, 'last' => 0 );
					}
					$by[ $k ]['jobs']++;
					if ( isset( $c['status'] ) && 'done' !== $c['status'] ) {
						$by[ $k ]['open']++;
					}
					$by[ $k ]['total'] += (float) ( isset( $c['price'] ) ? $c['price'] : 0 );
					$by[ $k ]['last']   = max( $by[ $k ]['last'], (int) ( isset( $c['at'] ) ? $c['at'] : 0 ) );
				}
				usort( $by, function ( $a, $b ) { return $b['last'] - $a['last']; } );
				$rows = '';
				foreach ( array_slice( $by, 0, 6 ) as $cl ) {
					$sub   = $cl['jobs'] . ( 1 === $cl['jobs'] ? ' commission' : ' commissions' ) . ( $cl['open'] ? ' · ' . $cl['open'] . ' open' : '' );
					$rows .= '<div class="ps-row"><span class="ps-row-main"><span class="ps-row-title">' . esc_html( $cl['name'] ) . '</span><span class="ps-row-sub">' . esc_html( $sub ) . '</span></span>' . ( $cl['total'] > 0 ? '<span class="ps-client-total">' . esc_html( pixelsloth_money( $cl['total'] ) ) . '</span>' : '' ) . '</div>';
				}
				return pixelsloth_panel_box( 'clients', 'Clients', $rows ? '<div class="ps-rows">' . $rows . '</div>' : pixelsloth_empty( 'Clients from the board will show up here.' ) );

			case 'cnotes':
				$n = get_option( 'pixelsloth_commission_notes', array() );
				$n = is_array( $n ) ? $n : array();
				$init = array(
					'text' => isset( $n['text'] ) ? $n['text'] : '',
					'by'   => isset( $n['by'] ) ? $n['by'] : '',
					'at'   => isset( $n['time'] ) ? human_time_diff( (int) $n['time'], time() ) . ' ago' : '',
				);
				return pixelsloth_panel_box( 'notes', 'Commission notes', '<div data-ps-notes="' . esc_attr( wp_json_encode( $init ) ) . '" data-ps-scope="commission"></div>' );

			case 'notes':
				$n = get_option( 'pixelsloth_staff_notes', array() );
				$n = is_array( $n ) ? $n : array();
				$init = array(
					'text' => isset( $n['text'] ) ? $n['text'] : '',
					'by'   => isset( $n['by'] ) ? $n['by'] : '',
					'at'   => isset( $n['time'] ) ? human_time_diff( (int) $n['time'], time() ) . ' ago' : '',
				);
				return pixelsloth_panel_box( 'notes', 'Staff notes', '<div data-ps-notes="' . esc_attr( wp_json_encode( $init ) ) . '"></div>' );

			case 'activity':
				$q = new WP_Query(
					array(
						'post_type'           => array_merge( $types, array( 'page' ) ),
						'post_status'         => array( 'publish', 'draft', 'pending', 'future' ),
						'posts_per_page'      => 24,
						'orderby'             => 'modified',
						'order'               => 'DESC',
												'ignore_sticky_posts' => true,
						'no_found_rows'       => true,
					)
				);
				$rows = '';
				$shown = 0;
				foreach ( $q->posts as $p ) {
					if ( $shown >= 6 || ! current_user_can( 'edit_post', $p->ID ) ) {
						continue;
					}
					$shown++;
					$uid   = (int) get_post_meta( $p->ID, '_edit_last', true );
					if ( ! $uid ) {
						$uid = (int) $p->post_author;
					}
					$user  = $uid ? get_userdata( $uid ) : false;
					$who   = $user ? $user->display_name : 'Someone';
					$title = get_the_title( $p ) ? get_the_title( $p ) : '(no title)';
					$rows .= '<a class="ps-row" href="' . esc_url( get_edit_post_link( $p->ID, '' ) ) . '"><span class="ps-row-main"><span class="ps-row-title">' . esc_html( $title ) . '</span><span class="ps-row-sub">' . esc_html( $who . ' · ' . pixelsloth_edited_ago( $p ) ) . '</span></span><span class="ps-badge">' . esc_html( pixelsloth_type_label( $p ) ) . '</span></a>';
				}
				wp_reset_postdata();
				return pixelsloth_panel_box( 'activity', 'Recent activity', $rows ? '<div class="ps-rows">' . $rows . '</div>' : pixelsloth_empty( 'Nothing edited yet.' ) );
		}
		return '';
	}
);

/* ------------------------- AJAX: notes, snippets, server status ------------------------- */

function pixelsloth_ajax_guard() {
	check_ajax_referer( 'ps_staff', 'nonce' );
	if ( ! current_user_can( pixelsloth_staff_cap() ) ) {
		wp_send_json_error( 'forbidden', 403 );
	}
}

add_action(
	'wp_ajax_ps_save_notes',
	function () {
		pixelsloth_ajax_guard();
		$text = isset( $_POST['text'] ) ? sanitize_textarea_field( wp_unslash( $_POST['text'] ) ) : '';
		$text = function_exists( 'mb_substr' ) ? mb_substr( $text, 0, 20000 ) : substr( $text, 0, 20000 );
		$user = wp_get_current_user();
		$scope = isset( $_POST['scope'] ) && 'commission' === $_POST['scope'] ? 'pixelsloth_commission_notes' : 'pixelsloth_staff_notes';
		update_option( $scope, array( 'text' => $text, 'by' => $user->display_name, 'time' => time() ), false );
		wp_send_json_success( array( 'by' => $user->display_name, 'at' => 'just now' ) );
	}
);

add_action(
	'wp_ajax_ps_save_snippets',
	function () {
		pixelsloth_ajax_guard();
		$raw  = isset( $_POST['data'] ) ? json_decode( wp_unslash( $_POST['data'] ), true ) : null;
		if ( ! is_array( $raw ) ) {
			wp_send_json_error( 'bad data', 400 );
		}
		$list = array();
		foreach ( array_slice( $raw, 0, 40 ) as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$label = isset( $row['label'] ) ? sanitize_text_field( $row['label'] ) : '';
			$text  = isset( $row['text'] ) ? sanitize_textarea_field( $row['text'] ) : '';
			if ( '' === $label && '' === $text ) {
				continue;
			}
			$list[] = array( 'label' => mb_substr( $label, 0, 80 ), 'text' => mb_substr( $text, 0, 2000 ) );
		}
		update_option( pixelsloth_snippet_option( isset( $_POST['scope'] ) ? sanitize_key( wp_unslash( $_POST['scope'] ) ) : '' ), $list, false );
		wp_send_json_success( $list );
	}
);

add_action(
	'wp_ajax_ps_mc_status',
	function () {
		pixelsloth_ajax_guard();
		wp_send_json_success( pixelsloth_mc_status() );
	}
);

// Give the page script its address and security token (only on the Staff page).
add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! pixelsloth_is_staff_page() || ! pixelsloth_staff_can() ) {
			return;
		}
		wp_add_inline_script(
			'pixelsloth-js',
			'window.PS_STAFF=' . wp_json_encode( array( 'ajax' => admin_url( 'admin-ajax.php' ), 'nonce' => wp_create_nonce( 'ps_staff' ) ) ) . ';',
			'before'
		);
	},
	20
);
