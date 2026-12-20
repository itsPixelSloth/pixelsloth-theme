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
 *
 * Settings > Menu Builder (1.19.1) picks a resource pack .zip from the Media Library. Every visitor then
 * sees items with those textures, unless they load their own pack in the tool.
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

		$pack = pixelsloth_mb_pack();
		$attr = $pack ? ' data-pack="' . esc_url( $pack['url'] ) . '" data-pack-name="' . esc_attr( $pack['name'] ) . '"' : '';

		return '<div class="ps-mb" data-ps-mb' . $attr . '><noscript><p class="ps-mb-note">The menu builder needs JavaScript turned on.</p></noscript><p class="ps-mb-loading">Loading the menu builder…</p></div>';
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

/**
 * The site's texture pack for the builder, or null.
 *
 * @return array{url:string,name:string}|null
 */
function pixelsloth_mb_pack() {
	$id = (int) get_option( 'pixelsloth_mb_pack_id', 0 );
	$url = $id ? wp_get_attachment_url( $id ) : '';
	if ( ! $url ) {
		return null;
	}
	$name = trim( (string) get_option( 'pixelsloth_mb_pack_name', '' ) );
	return array(
		'url'  => $url,
		'name' => '' !== $name ? $name : get_the_title( $id ),
	);
}

/* ---------- Settings > Menu Builder (administrators): the texture pack everyone sees ---------- */
add_action(
	'admin_menu',
	function () {
		add_options_page( 'Menu Builder', 'Menu Builder', 'manage_options', 'pixelsloth-menu-builder', 'pixelsloth_mb_settings_page' );
	}
);

function pixelsloth_mb_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$notice = '';
	if ( isset( $_POST['pixelsloth_mb_save'] ) && check_admin_referer( 'pixelsloth_mb_settings' ) ) {
		$id = isset( $_POST['pixelsloth_mb_pack_id'] ) ? absint( $_POST['pixelsloth_mb_pack_id'] ) : 0;
		if ( $id && 'attachment' !== get_post_type( $id ) ) {
			$id = 0;
		}
		update_option( 'pixelsloth_mb_pack_id', $id );
		update_option( 'pixelsloth_mb_pack_name', isset( $_POST['pixelsloth_mb_pack_name'] ) ? sanitize_text_field( wp_unslash( $_POST['pixelsloth_mb_pack_name'] ) ) : '' );
		$notice = $id ? 'Saved. Visitors now see items with this pack.' : 'Saved. The builder shows plain coloured tiles until a visitor loads a pack.';
	}
	wp_enqueue_media();
	$id   = (int) get_option( 'pixelsloth_mb_pack_id', 0 );
	$url  = $id ? wp_get_attachment_url( $id ) : '';
	$name = (string) get_option( 'pixelsloth_mb_pack_name', '' );
	?>
	<div class="wrap">
		<h1>Menu Builder</h1>
		<?php if ( $notice ) : ?>
			<div class="notice notice-success"><p><?php echo esc_html( $notice ); ?></p></div>
		<?php endif; ?>
		<p>Pick a resource pack <code>.zip</code> so items in the <a href="<?php echo esc_url( home_url( '/menu-builder/' ) ); ?>">menu builder</a> look like real Minecraft items for everyone.<br>
		Only use a pack you made or have permission to share: visitors' browsers download it. Smaller is faster, so a pack with just <code>assets/minecraft/textures/item</code> and <code>block</code> is ideal.</p>
		<form method="post">
			<?php wp_nonce_field( 'pixelsloth_mb_settings' ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row">Texture pack</th>
					<td>
						<input type="hidden" name="pixelsloth_mb_pack_id" id="pixelsloth-mb-pack-id" value="<?php echo esc_attr( $id ); ?>">
						<p id="pixelsloth-mb-pack-file"><?php echo $url ? '<code>' . esc_html( basename( $url ) ) . '</code>' : 'No pack chosen.'; ?></p>
						<p><button type="button" class="button" id="pixelsloth-mb-pick">Choose or upload a .zip</button>
						<button type="button" class="button-link-delete" id="pixelsloth-mb-clear" style="margin-left:8px">Remove</button></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="pixelsloth-mb-pack-name">Name shown in the tool</label></th>
					<td><input type="text" class="regular-text" name="pixelsloth_mb_pack_name" id="pixelsloth-mb-pack-name" value="<?php echo esc_attr( $name ); ?>" placeholder="e.g. PixelSloth textures"></td>
				</tr>
			</table>
			<?php submit_button( 'Save', 'primary', 'pixelsloth_mb_save' ); ?>
		</form>
	</div>
	<script>
	( function () {
		var id = document.getElementById( 'pixelsloth-mb-pack-id' ), file = document.getElementById( 'pixelsloth-mb-pack-file' ), frame;
		document.getElementById( 'pixelsloth-mb-pick' ).addEventListener( 'click', function () {
			if ( ! frame ) {
				frame = wp.media( { title: 'Choose a resource pack .zip', button: { text: 'Use this pack' }, multiple: false } );
				frame.on( 'select', function () {
					var a = frame.state().get( 'selection' ).first().toJSON();
					id.value = a.id;
					file.innerHTML = '';
					var c = document.createElement( 'code' );
					c.textContent = a.filename || a.title;
					file.appendChild( c );
				} );
			}
			frame.open();
		} );
		document.getElementById( 'pixelsloth-mb-clear' ).addEventListener( 'click', function () { id.value = ''; file.textContent = 'No pack chosen.'; } );
	}() );
	</script>
	<?php
}
