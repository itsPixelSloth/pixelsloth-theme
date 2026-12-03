<?php
/**
 * The WordPress login screen, styled to match the site.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'login_enqueue_scripts',
	function () {
		wp_enqueue_style( 'pixelsloth-fonts', PIXELSLOTH_FONTS_URL, array(), null );
		$css = '
body.login {
	--r: #ef4a56; --rl: #ff8a93; --rd: #b81f2d;
	background-color: #0a0a0c;
	background-image:
		radial-gradient(900px 520px at 85% -10%, rgba(239,74,86,.28), transparent 60%),
		radial-gradient(700px 420px at 0% 110%, rgba(239,74,86,.16), transparent 60%),
		linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px),
		linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
	background-size: auto, auto, 30px 30px, 30px 30px;
	background-attachment: fixed;
	color: #f4f4f5;
	font-family: "Space Grotesk", system-ui, sans-serif;
	min-height: 100vh;
}
.login h1 a {
	background-image: url(' . esc_url( get_theme_file_uri( 'assets/logo.png' ) ) . ');
	background-size: cover; background-position: center;
	width: 104px; height: 104px; border-radius: 50%;
	border: 3px solid var(--r);
	box-shadow: 0 0 40px rgba(239,74,86,.45);
	margin: 0 auto 1.4rem;
	transition: transform .3s ease, box-shadow .3s ease;
}
.login h1 a:hover, .login h1 a:focus { transform: scale(1.05); box-shadow: 0 0 55px rgba(239,74,86,.65); }
#login { width: 360px; max-width: calc(100% - 2rem); padding: 7vh 0 2rem; }
.login form {
	background: #16161a; border: 1px solid rgba(255,255,255,.08); border-radius: 20px;
	box-shadow: 0 30px 80px -30px rgba(239,74,86,.35); padding: 1.6rem 1.6rem 1.8rem; margin-top: 0;
}
.login label { color: #a1a1aa; font-size: .85rem; font-weight: 500; }
.login form .input, .login input[type=text], .login input[type=password] {
	background: #0f0f12; color: #f4f4f5; border: 1px solid rgba(255,255,255,.12); border-radius: 12px;
	box-shadow: none; font-size: 1rem; padding: .55rem .8rem; margin-top: .35rem;
}
.login form .input:focus, .login input[type=text]:focus, .login input[type=password]:focus {
	border-color: var(--r); box-shadow: 0 0 0 3px rgba(239,74,86,.25); outline: 0;
}
.login .button.wp-hide-pw { color: #a1a1aa; }
.login .button.wp-hide-pw:hover, .login .button.wp-hide-pw:focus { color: var(--rl); background: transparent; border-color: transparent; box-shadow: none; }
.login input[type=checkbox] { background: #0f0f12; border-color: rgba(255,255,255,.2); }
.login input[type=checkbox]:checked::before { filter: invert(1) hue-rotate(310deg) saturate(3); }
.login .forgetmenot label { color: #a1a1aa; }
.login .button-primary {
	width: 100%; float: none; margin-top: 1rem; min-height: 44px; border: 0; border-radius: 12px;
	background: linear-gradient(135deg, #ff5b67, var(--r)); color: #fff; font-weight: 700; font-size: 1rem;
	text-shadow: none; box-shadow: 0 10px 30px -10px rgba(239,74,86,.7); transition: transform .2s ease, box-shadow .2s ease;
}
.login .button-primary:hover, .login .button-primary:focus {
	background: linear-gradient(135deg, #ff6d78, #f2535f); color: #fff; transform: translateY(-1px);
	box-shadow: 0 14px 34px -10px rgba(239,74,86,.85);
}
.login .submit { margin: 0; }
.login .forgetmenot { float: none; margin: 1rem 0 0; }
.login #nav, .login #backtoblog { text-align: center; padding: 0; margin: 1.1rem 0 0; }
.login #nav a, .login #backtoblog a, .login .privacy-policy-page-link a { color: #a1a1aa; text-decoration: none; transition: color .2s ease; }
.login #nav a:hover, .login #backtoblog a:hover, .login .privacy-policy-page-link a:hover { color: var(--rl); }
.login .message, .login .success, .login #login_error, .notice {
	background: #16161a; color: #f4f4f5; border: 1px solid rgba(255,255,255,.08); border-left: 4px solid var(--r);
	border-radius: 12px; box-shadow: none; margin-bottom: 1rem;
}
.login #login_error a, .login .message a { color: var(--rl); }
.login .language-switcher { margin-top: 1rem; }
.login .language-switcher label, .login .language-switcher .dashicons { color: #a1a1aa; }
.login .language-switcher select { background: #0f0f12; color: #f4f4f5; border-color: rgba(255,255,255,.12); border-radius: 8px; }
.login .language-switcher input.button { background: transparent; color: var(--rl); border-color: rgba(239,74,86,.4); }
.login .privacy-policy-page-link { margin: 1rem 0 0; }
@media (prefers-reduced-motion: reduce) { .login h1 a, .login .button-primary { transition: none; } }
';
		wp_register_style( 'pixelsloth-login', false, array(), null );
		wp_enqueue_style( 'pixelsloth-login' );
		wp_add_inline_style( 'pixelsloth-login', $css );
	}
);

add_filter( 'login_headerurl', function () { return home_url( '/' ); } );
add_filter( 'login_headertext', function () { return get_bloginfo( 'name' ); } );

// Show the site name under the logo is not needed; keep the page title tidy.
add_filter(
	'login_title',
	function ( $title ) {
		return str_replace( 'WordPress', get_bloginfo( 'name' ), $title );
	}
);
