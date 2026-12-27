/* My Packs: signing in with Discord, the list of bought packs and adding older orders. The PHP side is inc/shop-mine.php. */
( function () {
	var root = document.querySelector( '.ps-mine' );
	if ( ! root ) { return; }

	// Ask this site's server something. Resolves with its answer, or rejects with a message to show.
	function ask( step, data ) {
		return fetch( root.dataset.api + step, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify( data || {} ) } ).then( function ( r ) {
			return r.json().then( function ( j ) {
				if ( ! r.ok ) { throw { code: j.code, text: j.message }; }
				return j;
			} );
		} ).catch( function ( e ) {
			throw e.text ? e : { text: 'I couldn\'t reach the website. Check your internet and try again.' };
		} );
	}

	// Make an element. Text always goes in as plain text, never as HTML.
	function el( tag, name, text, inside ) {
		var e = document.createElement( tag );
		if ( name ) { e.className = name; }
		if ( text ) { e.textContent = text; }
		( inside || [] ).forEach( function ( x ) { if ( x ) { e.append( x ); } } );
		return e;
	}
	function link( href, name, text ) {
		var a = el( 'a', name, text );
		a.href = href;
		return a;
	}
	function discord( text ) {
		var a = link( root.dataset.discord, '', text );
		a.target = '_blank';
		a.rel = 'noopener';
		return a;
	}
	function sloth( mood ) {
		var s = el( 'span', 'ps-sloth' );
		s.dataset.mood = mood;
		return s;
	}
	function say( spot, text, good ) {
		spot.textContent = text;
		spot.className = 'ps-mine-said' + ( good ? ' is-good' : '' );
	}

	// Packs bought in this browser (saved by assets/shop.js).
	function here() {
		try { return Object.values( JSON.parse( localStorage.getItem( 'ps-packs' ) ) || {} ); } catch ( e ) { return []; }
	}

	/* ---------- Signed out ---------- */

	function signedOut( text ) {
		var b = el( 'button', 'ps-discord ps-mine-in', 'Sign in with Discord' ), said = el( 'p', 'ps-mine-said' );
		b.type = 'button';
		said.setAttribute( 'role', 'alert' );
		if ( text ) { say( said, text ); }
		b.addEventListener( 'click', function () {
			b.disabled = true;
			ask( 'login' ).then( function ( r ) { location.href = r.url; }, function ( e ) {
				b.disabled = false;
				say( said, e.text );
			} );
		} );
		root.replaceChildren( el( 'div', 'ps-mine-hi', '', [
			sloth( 'wave' ),
			el( 'h2', '', 'All your packs in one place' ),
			el( 'p', '', 'Sign in to download the packs you bought here or in my Discord server, always in the newest version.' ),
			b, said,
			el( 'p', 'ps-mine-small', 'I only get your Discord name and account number. I can\'t see your email, messages or servers.' )
		] ) );
	}

	/* ---------- Signed in ---------- */

	function card( p ) {
		var img = el( 'img' ), about = 'Bought ' + p.bought + ( p.from === 'discord' ? ' on Discord' : '' );
		img.src = p.img;
		img.alt = '';
		img.loading = 'lazy';
		var get = p.zip ? link( p.zip, 'wp-element-button ps-pack-btn', 'Download' ) : el( 'p', 'ps-mine-small', 'The zip is missing right now. Message me on Discord.' );
		if ( p.zip ) {
			get.setAttribute( 'aria-label', 'Download ' + p.name );
			get.addEventListener( 'click', function () {
				var badge = get.closest( 'li' ).querySelector( '.ps-pack-badge' );
				if ( badge ) { badge.remove(); }
			} );
		}
		return el( 'li', 'ps-mine-pack', '', [
			img,
			el( 'div', 'ps-mine-about', '', [
				el( 'h3', '', '', [ document.createTextNode( p.name + ' ' ), p.fresh ? el( 'span', 'ps-pack-badge', 'New version' ) : null ] ),
				el( 'p', 'ps-mine-small', about + ( p.version ? '. Newest version: ' + p.version : '' ) ),
				p.news ? el( 'details', '', '', [ el( 'summary', '', 'What\'s new' ), el( 'p', 'ps-mine-news', p.news ) ] ) : null
			] ),
			el( 'div', 'ps-mine-do', '', [ get, p.page ? link( p.page, 'ps-mine-help', 'How to install' ) : null ] )
		] );
	}

	function signedIn( me, note ) {
		var out = el( 'button', 'ps-mine-out', 'Sign out' ), said = el( 'p', 'ps-mine-said' ), have = me.packs.map( function ( p ) { return p.key; } );
		out.type = 'button';
		out.addEventListener( 'click', function () {
			out.disabled = true;
			ask( 'out' ).then( function () { signedOut(); }, function ( e ) {
				out.disabled = false;
				say( said, e.text );
			} );
		} );
		said.setAttribute( 'role', 'status' );
		if ( me.said || note ) { say( said, me.said || note, !! me.said ); }

		function claim( number, b, spot ) {
			b.disabled = true;
			ask( 'claim', { number: number } ).then( function ( r ) { signedIn( r ); }, function ( e ) {
				if ( e.code === 'ps_shop_signin' ) { signedOut( e.text ); return; }
				b.disabled = false;
				say( spot, e.text );
			} );
		}

		// Packs bought in this browser before signing in.
		var found = here().filter( function ( s ) { return s.url && have.indexOf( s.pack ) < 0; } ).map( function ( s ) {
			var b = el( 'button', 'wp-element-button', 'Add to My Packs' ), spot = el( 'p', 'ps-mine-said' );
			b.type = 'button';
			b.addEventListener( 'click', function () { claim( s.url, b, spot ); } );
			return el( 'div', 'ps-mine-found', '', [ el( 'p', '', '', [ document.createTextNode( 'You bought ' ), el( 'b', '', s.name ), document.createTextNode( ' in this browser.' ) ] ), b, spot ] );
		} );

		// Any other order.
		var input = el( 'input', 'ps-field' ), add = el( 'button', 'wp-element-button', 'Add pack' ), spot = el( 'p', 'ps-mine-said' ), label = el( 'label', '', 'Order number' );
		input.id = 'ps-mine-number';
		input.placeholder = 'PS-XXXX-XXXX-XXXX';
		input.required = true;
		input.autocomplete = 'off';
		input.spellcheck = false;
		input.maxLength = 400;
		label.htmlFor = input.id;
		spot.setAttribute( 'role', 'alert' );
		var form = el( 'form', '', '', [ label, el( 'div', 'ps-mine-row', '', [ input, add ] ), spot ] );
		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			claim( input.value, add, spot );
		} );
		var help = el( 'p', 'ps-mine-small', 'Your order number is on the thank-you window after you pay, and in your PayPal email as the Invoice ID. The download link works too. Can\'t find it? ' );
		help.append( discord( 'Message me on Discord' ), '.' );
		var more = el( 'details', 'ps-mine-add', '', [ el( 'summary', '', 'Missing a pack you bought on this website?' ), help, form ] );
		more.open = ! me.packs.length && ! found.length;

		root.replaceChildren.apply( root, [
			el( 'div', 'ps-mine-top', '', [ el( 'p', '', '', [ document.createTextNode( 'Signed in as ' ), el( 'b', '', me.name ) ] ), out ] ),
			said
		].concat( found, me.packs.length ? el( 'ul', 'ps-mine-packs', '', me.packs.map( card ) ) : el( 'div', 'ps-mine-hi', '', [
			sloth( 'idle' ),
			el( 'h2', '', 'No packs here yet' ),
			el( 'p', '', 'Packs you buy while you\'re signed in show up here by themselves.' ),
			link( root.dataset.shop, 'wp-element-button', 'Go to the shop' )
		] ), more ) );
	}

	/* ---------- Start ---------- */

	var why = {
		cancelled: 'You didn\'t finish signing in. Press the button to try again.',
		failed: 'Discord didn\'t answer the way I expected. Please try again.',
		again: 'That sign-in took too long or came from another tab. Please try again.'
	}[ new URLSearchParams( location.search ).get( 'signin' ) ];
	if ( location.search ) { history.replaceState( null, '', location.pathname ); }

	function start() {
		ask( 'me' ).then( function ( me ) {
			if ( me.in ) { signedIn( me ); } else { signedOut( why ); }
		}, function ( e ) {
			var b = el( 'button', 'wp-element-button', 'Try again' );
			b.type = 'button';
			b.addEventListener( 'click', start );
			root.replaceChildren( el( 'div', 'ps-mine-hi', '', [ sloth( 'idle' ), el( 'h2', '', 'That didn\'t load' ), el( 'p', '', e.text ), b ] ) );
		} );
	}
	start();
	// Coming back with the browser's Back button can show an old list, also after signing out.
	window.addEventListener( 'pageshow', function ( e ) { if ( e.persisted ) { start(); } } );
}() );
