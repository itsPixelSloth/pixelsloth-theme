<?php
/**
 * RGB text generator (1.17.0).
 *
 * [ps_rgb_tool] shows a gradient text maker for Minecraft chat, nicknames and plugin configs.
 * Everything happens in the visitor's browser (assets/rgb-tool.js); nothing is saved on the site.
 * The page at /rgb/ uses templates/page-rgb.html, which holds this shortcode.
 *
 * The template uses an HTML block (not a Shortcode block) so wpautop never adds stray paragraphs.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_shortcode(
	'ps_rgb_tool',
	function () {
		pixelsloth_page_style( 'rgb-tool' );
		wp_enqueue_script(
			'pixelsloth-rgb-tool',
			get_theme_file_uri( 'assets/rgb-tool.js' ),
			array(),
			wp_get_theme()->get( 'Version' ),
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);

		$formats = array(
			'mm'       => 'MiniMessage gradient',
			'mm-each'  => 'MiniMessage, every letter',
			'hex'      => '&#RRGGBB (Essentials, CMI, most plugins)',
			'bukkit'   => '&x&R&R&G&G&B&B (Spigot style)',
			'section'  => '§x§R§R§G§G§B§B (configs and MOTD)',
			'json'     => 'Vanilla JSON (/tellraw)',
		);
		$options = '';
		foreach ( $formats as $value => $label ) {
			$options .= '<option value="' . esc_attr( $value ) . '">' . esc_html( $label ) . '</option>';
		}

		$styles = array(
			'bold'          => 'Bold',
			'italic'        => 'Italic',
			'underline'     => 'Underline',
			'strikethrough' => 'Strike',
		);
		$checks = '';
		foreach ( $styles as $key => $label ) {
			$checks .= '<label class="ps-rgb-chip"><input type="checkbox" data-style="' . esc_attr( $key ) . '"><span>' . esc_html( $label ) . '</span></label>';
		}

		$html  = '<div class="ps-rgb" data-ps-rgb>';
		$html .= '<noscript><p class="ps-rgb-note">This tool needs JavaScript turned on.</p></noscript>';

		// Preview.
		$html .= '<div class="ps-rgb-preview-wrap"><span class="ps-rgb-label">Preview</span><div class="ps-rgb-preview" data-rgb-preview aria-live="polite"></div></div>';

		// Controls.
		$html .= '<div class="ps-rgb-grid">';
		$html .= '<div class="ps-rgb-panel">';
		$html .= '<label class="ps-rgb-label" for="ps-rgb-text">Your text</label>';
		$html .= '<input type="text" id="ps-rgb-text" class="ps-rgb-text" data-rgb-text maxlength="200" value="PixelSloth Studio" placeholder="Type something" autocomplete="off" spellcheck="false">';
		$html .= '<div class="ps-rgb-chips" role="group" aria-label="Text style">' . $checks . '</div>';
		$html .= '<label class="ps-rgb-label" for="ps-rgb-format">Output format</label>';
		$html .= '<select id="ps-rgb-format" class="ps-rgb-select" data-rgb-format>' . $options . '</select>';
		$html .= '<p class="ps-rgb-hint" data-rgb-hint></p>';
		$html .= '</div>';

		$html .= '<div class="ps-rgb-panel">';
		$html .= '<div class="ps-rgb-row"><span class="ps-rgb-label">Colors</span><span class="ps-rgb-tools"><button type="button" class="ps-rgb-mini" data-rgb-act="reverse" title="Flip the order">Flip</button><button type="button" class="ps-rgb-mini" data-rgb-act="random" title="Random colors">Random</button><button type="button" class="ps-rgb-mini" data-rgb-act="add" title="Add a color">+ Add</button></span></div>';
		$html .= '<div class="ps-rgb-bar" data-rgb-bar></div>';
		$html .= '<div class="ps-rgb-stops" data-rgb-stops></div>';
		$html .= '<span class="ps-rgb-label">Presets</span>';
		$html .= '<div class="ps-rgb-presets" data-rgb-presets></div>';
		$html .= '</div>';
		$html .= '</div>';

		// Output.
		$html .= '<div class="ps-rgb-out-wrap"><div class="ps-rgb-row"><span class="ps-rgb-label">Output</span><span class="ps-rgb-count" data-rgb-count></span></div>';
		$html .= '<button type="button" class="ps-rgb-out" data-rgb-out title="Click to copy"><code data-rgb-code></code><span class="ps-rgb-copied" data-rgb-copied>Copied!</span></button>';
		$html .= '<div class="ps-rgb-actions"><button type="button" class="ps-rgb-copy" data-rgb-act="copy">Copy</button><button type="button" class="ps-rgb-mini" data-rgb-act="share">Copy link to these colors</button></div>';
		$html .= '</div>';

		$html .= '</div>';

		return $html;
	}
);
